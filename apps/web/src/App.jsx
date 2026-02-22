import { useEffect, useMemo, useRef, useState } from 'react';
import { apiRequest } from './lib/api';
import { createMarketSocket } from './lib/ws';

const initialOrder = {
	symbol: 'BTC',
	side: 'BUY',
	type: 'MARKET',
	quantity: '0.01',
	price: '',
	stopLoss: ''
};

function App() {
	const [authMode, setAuthMode] = useState('login');
	const [username, setUsername] = useState('alice');
	const [password, setPassword] = useState('pass1234');
	const [token, setToken] = useState('');
	const [user, setUser] = useState(null);
	const [error, setError] = useState('');
	const [snapshot, setSnapshot] = useState([]);
	const [match, setMatch] = useState(null);
	const [orders, setOrders] = useState([]);
	const [leaderboard, setLeaderboard] = useState([]);
	const [achievements, setAchievements] = useState([]);
	const [orderForm, setOrderForm] = useState(initialOrder);
	const [latencyMs, setLatencyMs] = useState(null);
	const [wsStatus, setWsStatus] = useState('DISCONNECTED');
	const [retries, setRetries] = useState(0);
	const [pnlLive, setPnlLive] = useState(0);
	const wsRef = useRef(null);
	const reconnectTimer = useRef(null);
	const seqRef = useRef(new Map());
	const msgIdRef = useRef(new Set());
	const reconnectAttempt = useRef(0);

	const canTrade = match?.status === 'ACTIVE';

	const priceBySymbol = useMemo(() => {
		return snapshot.reduce((acc, item) => {
			acc[item.symbol] = item.price;
			return acc;
		}, {});
	}, [snapshot]);

	async function doAuth() {
		setError('');
		try {
			const endpoint = authMode === 'login' ? '/api/auth/login' : '/api/auth/register';
			const result = await apiRequest(endpoint, 'POST', null, { username, password });
			setToken(result.token);
			setUser(result.user);
		} catch (e) {
			setError(e.message);
		}
	}

	async function loadCoreData(currentToken) {
		const [market, lb, ach] = await Promise.all([
			apiRequest('/api/market/snapshot', 'GET', currentToken),
			apiRequest('/api/leaderboard?season=S1&page=1&limit=10', 'GET', currentToken),
			apiRequest('/api/achievements', 'GET', currentToken)
		]);

		setSnapshot(market.data);
		setLeaderboard(lb.data);
		setAchievements(ach.data);
	}

	async function refreshOrders(matchId) {
		if (!matchId) return;
		const result = await apiRequest(`/api/orders?matchId=${matchId}&page=1&limit=20`, 'GET', token);
		setOrders(result.data);
	}

	function connectWs(currentToken) {
		if (wsRef.current) wsRef.current.close();

		wsRef.current = createMarketSocket(currentToken, {
			onOpen: (socket) => {
				reconnectAttempt.current = 0;
				setWsStatus('CONNECTED');
				socket.send(JSON.stringify({ type: 'PING', payload: { clientTs: Date.now() } }));
			},
			onClose: () => {
				setWsStatus('DISCONNECTED');
				if (!currentToken) return;
				const nextAttempt = reconnectAttempt.current + 1;
				reconnectAttempt.current = nextAttempt;
				setRetries(nextAttempt);
				const backoff = Math.min(1000 * 2 ** (nextAttempt - 1), 8000);
				reconnectTimer.current = setTimeout(() => connectWs(currentToken), backoff);
			},
			onError: (e) => setError(e.message),
			onMessage: (msg) => {
				if (msg.type === 'PONG' && msg.payload?.clientTs) {
					setLatencyMs(Date.now() - msg.payload.clientTs);
					return;
				}

				if (msg.type === 'MARKET_SNAPSHOT') {
					setSnapshot(msg.payload || []);
					return;
				}

				if (msg.type !== 'PRICE_TICK') return;

				setSnapshot((prev) => {
					const merged = [...prev];
					for (const tick of msg.payload || []) {
						if (!tick?.symbol || !tick?.messageId) continue;
						if (msgIdRef.current.has(tick.messageId)) continue;
						msgIdRef.current.add(tick.messageId);
						if (msgIdRef.current.size > 1000) {
							msgIdRef.current = new Set(Array.from(msgIdRef.current).slice(-500));
						}

						const lastSeq = seqRef.current.get(tick.symbol) || 0;
						if ((tick.sequence || 0) <= lastSeq) continue;
						seqRef.current.set(tick.symbol, tick.sequence);

						const idx = merged.findIndex((m) => m.symbol === tick.symbol);
						if (idx >= 0) merged[idx] = tick;
						else merged.push(tick);
					}
					return merged;
				});
			}
		});
	}

	useEffect(() => {
		if (!token) return;

		loadCoreData(token).catch((e) => setError(e.message));
		connectWs(token);

		return () => {
			if (wsRef.current) wsRef.current.close();
			if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
		};
	}, [token]);

	useEffect(() => {
		if (!match?.id || !token) return;
		refreshOrders(match.id).catch((e) => setError(e.message));
	}, [match?.id, token]);

	useEffect(() => {
		if (!match || match.status !== 'ACTIVE') {
			setPnlLive(match?.pnl || 0);
			return;
		}

		const calc = orders
			.filter((o) => o.status === 'FILLED')
			.reduce((sum, order) => {
				const current = Number(priceBySymbol[order.symbol] || order.price || 0);
				const sign = order.side === 'BUY' ? 1 : -1;
				return sum + sign * (current - Number(order.price || current)) * Number(order.quantity);
			}, 0);
		setPnlLive(Number(calc.toFixed(2)));
	}, [orders, match, priceBySymbol]);

	async function createMatch() {
		setError('');
		try {
			const result = await apiRequest('/api/matches', 'POST', token, { season: 'S1' });
			setMatch(result.match);
			setOrders([]);
		} catch (e) {
			setError(e.message);
		}
	}

	async function startMatch() {
		if (!match) return;
		setError('');
		try {
			const result = await apiRequest(`/api/matches/${match.id}/start`, 'POST', token);
			setMatch(result.match);
		} catch (e) {
			setError(e.message);
		}
	}

	async function endMatch() {
		if (!match) return;
		setError('');
		try {
			const result = await apiRequest(`/api/matches/${match.id}/end`, 'POST', token);
			setMatch(result.match);
			await loadCoreData(token);
		} catch (e) {
			setError(e.message);
		}
	}

	async function placeOrder() {
		if (!match) return;
		setError('');
		try {
			await apiRequest('/api/orders', 'POST', token, {
				matchId: match.id,
				symbol: orderForm.symbol,
				side: orderForm.side,
				type: orderForm.type,
				quantity: Number(orderForm.quantity),
				price: orderForm.type === 'LIMIT' ? Number(orderForm.price) : undefined,
				stopLoss: orderForm.stopLoss ? Number(orderForm.stopLoss) : undefined,
				clientOrderId: crypto.randomUUID()
			});
			await refreshOrders(match.id);
		} catch (e) {
			setError(e.message);
		}
	}

	async function cancelOrder(id) {
		setError('');
		try {
			await apiRequest(`/api/orders/${id}`, 'DELETE', token);
			await refreshOrders(match?.id);
		} catch (e) {
			setError(e.message);
		}
	}

	async function claimAchievement(achievementId) {
		setError('');
		try {
			await apiRequest('/api/achievements/claim', 'POST', token, { achievementId });
			const refreshed = await apiRequest('/api/achievements', 'GET', token);
			setAchievements(refreshed.data);
		} catch (e) {
			setError(e.message);
		}
	}

	if (!token) {
		return (
			<div className="container">
				<h1>TradeArena</h1>
				<div className="card">
					<div className="row">
						<button onClick={() => setAuthMode('login')}>Login</button>
						<button onClick={() => setAuthMode('register')}>Register</button>
					</div>
					<div className="row">
						<input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="username" />
						<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="password" />
						<button onClick={doAuth}>{authMode === 'login' ? 'Login' : 'Register'}</button>
					</div>
					{error ? <p className="small">Error: {error}</p> : null}
				</div>
			</div>
		);
	}

	return (
		<div className="container">
			<h1>TradeArena Dashboard</h1>
			<p className="small">
				User: {user?.username} | WS: {wsStatus} | Retry: {retries} | Latency: {latencyMs ?? '-'}ms
			</p>
			{error ? <div className="card">Error: {error}</div> : null}

			<div className="card">
				<h3>Trading Session Lobby</h3>
				<div className="row">
					<button onClick={createMatch}>Create Trading Session</button>
					<button disabled={!match || match.status !== 'LOBBY'} onClick={startMatch}>Start Trading Session</button>
					<button disabled={!match || match.status !== 'ACTIVE'} onClick={endMatch}>End Trading Session</button>
					<span className="badge">State: {match?.status || 'NONE'}</span>
					<span className="badge">PnL: {match?.status === 'ACTIVE' ? pnlLive : match?.pnl || 0}</span>
				</div>
			</div>

			<div className="grid">
				<div className="card">
					<h3>Live Prices</h3>
					<table className="table">
						<thead>
							<tr>
								<th>Symbol</th>
								<th>Price</th>
								<th>Seq</th>
							</tr>
						</thead>
						<tbody>
							{snapshot.map((item) => (
								<tr key={item.symbol}>
									<td>{item.symbol}</td>
									<td>{item.price}</td>
									<td>{item.sequence ?? '-'}</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>

				<div className="card">
					<h3>Place Order</h3>
					<div className="row">
						<select value={orderForm.symbol} onChange={(e) => setOrderForm({ ...orderForm, symbol: e.target.value })}>
							<option>BTC</option>
							<option>ETH</option>
						</select>
						<select value={orderForm.side} onChange={(e) => setOrderForm({ ...orderForm, side: e.target.value })}>
							<option>BUY</option>
							<option>SELL</option>
						</select>
						<select value={orderForm.type} onChange={(e) => setOrderForm({ ...orderForm, type: e.target.value })}>
							<option>MARKET</option>
							<option>LIMIT</option>
						</select>
						<input
							value={orderForm.quantity}
							onChange={(e) => setOrderForm({ ...orderForm, quantity: e.target.value })}
							placeholder="quantity"
						/>
						{orderForm.type === 'LIMIT' ? (
							<input value={orderForm.price} onChange={(e) => setOrderForm({ ...orderForm, price: e.target.value })} placeholder="price" />
						) : null}
						<input
							value={orderForm.stopLoss}
							onChange={(e) => setOrderForm({ ...orderForm, stopLoss: e.target.value })}
							placeholder="stop-loss (optional)"
						/>
						<button disabled={!canTrade} onClick={placeOrder}>Place</button>
					</div>
					<p className="small">Trading only in ACTIVE state.</p>
				</div>
			</div>

			<div className="grid">
				<div className="card">
					<h3>Orders</h3>
					<table className="table">
						<thead>
							<tr>
								<th>ID</th>
								<th>Symbol</th>
								<th>Side</th>
								<th>Type</th>
								<th>Status</th>
								<th>Action</th>
							</tr>
						</thead>
						<tbody>
							{orders.map((order) => (
								<tr key={order.id}>
									<td>{order.id}</td>
									<td>{order.symbol}</td>
									<td>{order.side}</td>
									<td>{order.type}</td>
									<td>{order.status}</td>
									<td>
										<button disabled={order.status !== 'OPEN'} onClick={() => cancelOrder(order.id)}>Cancel</button>
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>

				<div className="card">
					<h3>Leaderboard</h3>
					<table className="table">
						<thead>
							<tr>
								<th>User</th>
								<th>Best PnL</th>
								<th>Wins</th>
							</tr>
						</thead>
						<tbody>
							{leaderboard.map((entry) => (
								<tr key={`${entry.user_id}-${entry.season}`}>
									<td>{entry.username}</td>
									<td>{entry.best_pnl}</td>
									<td>{entry.wins}</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			</div>

			<div className="card">
				<h3>Achievements</h3>
				<table className="table">
					<thead>
						<tr>
							<th>Name</th>
							<th>Threshold</th>
							<th>Unlocked</th>
							<th>Claimed</th>
							<th></th>
						</tr>
					</thead>
					<tbody>
						{achievements.map((a) => (
							<tr key={a.id}>
								<td>{a.name}</td>
								<td>{a.threshold}</td>
								<td>{a.unlocked_at ? 'YES' : 'NO'}</td>
								<td>{a.claimed ? 'YES' : 'NO'}</td>
								<td>
									<button disabled={!a.unlocked_at || a.claimed} onClick={() => claimAchievement(a.id)}>Claim</button>
								</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>
		</div>
	);
}

export default App;
