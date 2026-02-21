import express from 'express';
import cors from 'cors';
import { randomUUID } from 'node:crypto';
import { db, paginate } from './db.js';
import { authMiddleware, signToken } from './auth.js';
import { validateOrderPayload } from './validation.js';
import { rateLimit } from './rateLimit.js';

const app = express();

app.use(cors());
app.use(express.json());
app.use(rateLimit);

function getCurrentPrice(symbol) {
	const row = db.prepare('SELECT last_price FROM market_symbols WHERE symbol = ?').get(symbol);
	return row ? Number(row.last_price) : null;
}

function calculatePnl(matchId) {
	const rows = db.prepare('SELECT side, quantity, price, symbol, status FROM orders WHERE match_id = ? AND status = ?').all(matchId, 'FILLED');
	let pnl = 0;
	for (const row of rows) {
		const currentPrice = getCurrentPrice(row.symbol) || Number(row.price) || 0;
		const execution = Number(row.price) || currentPrice;
		const sign = row.side === 'BUY' ? 1 : -1;
		pnl += sign * (currentPrice - execution) * Number(row.quantity);
	}
	return Number(pnl.toFixed(2));
}

function updateLeaderboard(userId, season, pnl) {
	const existing = db.prepare('SELECT * FROM leaderboard_entries WHERE user_id = ? AND season = ?').get(userId, season);
	if (!existing) {
		db.prepare('INSERT INTO leaderboard_entries(user_id, season, best_pnl, wins) VALUES(?, ?, ?, ?)').run(
			userId,
			season,
			pnl,
			pnl > 0 ? 1 : 0
		);
		return;
	}

	const best = Math.max(existing.best_pnl, pnl);
	const wins = existing.wins + (pnl > 0 ? 1 : 0);
	db.prepare('UPDATE leaderboard_entries SET best_pnl = ?, wins = ?, updated_at = datetime(\'now\') WHERE id = ?').run(best, wins, existing.id);
}

function unlockAchievements(userId, pnl) {
	const achievements = db.prepare('SELECT * FROM achievements').all();
	for (const ach of achievements) {
		if (pnl < ach.threshold) continue;
		const existing = db.prepare('SELECT * FROM user_achievements WHERE user_id = ? AND achievement_id = ?').get(userId, ach.id);
		if (!existing) {
			db.prepare('INSERT INTO user_achievements(user_id, achievement_id, unlocked_at) VALUES(?, ?, datetime(\'now\'))').run(userId, ach.id);
		}
	}
}

app.get('/health', (_, res) => {
	res.status(200).json({ ok: true });
});

app.post('/api/auth/register', (req, res) => {
	const { username, password } = req.body || {};
	if (!username || username.length < 3 || username.length > 20) {
		return res.status(422).json({ error: 'VALIDATION', message: 'username must be 3-20 chars' });
	}
	if (!password || password.length < 6) {
		return res.status(422).json({ error: 'VALIDATION', message: 'password must be at least 6 chars' });
	}

	try {
		const insert = db.prepare('INSERT INTO users(username, password) VALUES(?, ?)').run(username, password);
		const user = db.prepare('SELECT id, username FROM users WHERE id = ?').get(insert.lastInsertRowid);
		const token = signToken(user);
		return res.status(201).json({ user, token });
	} catch {
		return res.status(409).json({ error: 'CONFLICT', message: 'Username already exists' });
	}
});

app.post('/api/auth/login', (req, res) => {
	const { username, password } = req.body || {};
	const user = db.prepare('SELECT id, username, password FROM users WHERE username = ?').get(username);
	if (!user || user.password !== password) {
		return res.status(401).json({ error: 'AUTH_INVALID', message: 'Wrong credentials' });
	}
	const token = signToken(user);
	return res.status(200).json({ user: { id: user.id, username: user.username }, token });
});

app.get('/api/me', authMiddleware, (req, res) => {
	res.status(200).json({ user: req.user });
});

app.get('/api/market/snapshot', authMiddleware, (_, res) => {
	const symbols = db.prepare('SELECT symbol, last_price as price, updated_at FROM market_symbols ORDER BY symbol ASC').all();
	res.status(200).json({ data: symbols, count: symbols.length });
});

app.get('/api/market/symbols', authMiddleware, (_, res) => {
	const symbols = db.prepare('SELECT symbol FROM market_symbols ORDER BY symbol ASC').all();
	res.status(200).json({ data: symbols.map((s) => s.symbol) });
});

app.post('/api/matches', authMiddleware, (req, res) => {
	const season = req.body?.season || 'S1';
	const insert = db.prepare('INSERT INTO matches(user_id, status, season) VALUES(?, ?, ?)').run(req.user.id, 'LOBBY', season);
	const match = db.prepare('SELECT * FROM matches WHERE id = ?').get(insert.lastInsertRowid);
	return res.status(201).json({ match });
});

app.post('/api/matches/:id/start', authMiddleware, (req, res) => {
	const matchId = Number(req.params.id);
	const match = db.prepare('SELECT * FROM matches WHERE id = ?').get(matchId);
	if (!match) return res.status(404).json({ error: 'NOT_FOUND', message: 'Match not found' });
	if (match.user_id !== req.user.id) return res.status(403).json({ error: 'FORBIDDEN', message: 'Not your match' });
	if (match.status !== 'LOBBY') return res.status(409).json({ error: 'STATE', message: 'Only LOBBY can be started' });

	db.prepare('UPDATE matches SET status = ?, started_at = datetime(\'now\') WHERE id = ?').run('ACTIVE', matchId);
	const updated = db.prepare('SELECT * FROM matches WHERE id = ?').get(matchId);
	return res.status(200).json({ match: updated });
});

app.post('/api/matches/:id/end', authMiddleware, (req, res) => {
	const matchId = Number(req.params.id);
	const match = db.prepare('SELECT * FROM matches WHERE id = ?').get(matchId);
	if (!match) return res.status(404).json({ error: 'NOT_FOUND', message: 'Match not found' });
	if (match.user_id !== req.user.id) return res.status(403).json({ error: 'FORBIDDEN', message: 'Not your match' });
	if (match.status !== 'ACTIVE') return res.status(409).json({ error: 'STATE', message: 'Only ACTIVE can be ended' });

	const pnl = calculatePnl(matchId);
	db.prepare('UPDATE matches SET status = ?, ended_at = datetime(\'now\'), pnl = ? WHERE id = ?').run('ENDED', pnl, matchId);
	updateLeaderboard(req.user.id, match.season, pnl);
	unlockAchievements(req.user.id, pnl);

	const updated = db.prepare('SELECT * FROM matches WHERE id = ?').get(matchId);
	return res.status(200).json({ match: updated });
});

app.get('/api/matches/:id', authMiddleware, (req, res) => {
	const matchId = Number(req.params.id);
	const match = db.prepare('SELECT * FROM matches WHERE id = ?').get(matchId);
	if (!match) return res.status(404).json({ error: 'NOT_FOUND', message: 'Match not found' });
	if (match.user_id !== req.user.id) return res.status(403).json({ error: 'FORBIDDEN', message: 'Not your match' });

	const pnlLive = match.status === 'ACTIVE' ? calculatePnl(match.id) : match.pnl;
	return res.status(200).json({ match: { ...match, pnlLive } });
});

app.post('/api/orders', authMiddleware, (req, res) => {
	const errors = validateOrderPayload(req.body || {});
	if (errors.length) {
		return res.status(422).json({ error: 'VALIDATION', details: errors });
	}

	const { matchId, symbol, side, type, quantity, price, stopLoss, clientOrderId } = req.body;
	const match = db.prepare('SELECT * FROM matches WHERE id = ?').get(Number(matchId));
	if (!match) return res.status(404).json({ error: 'NOT_FOUND', message: 'Match not found' });
	if (match.user_id !== req.user.id) return res.status(403).json({ error: 'FORBIDDEN', message: 'Not your match' });
	if (match.status !== 'ACTIVE') return res.status(409).json({ error: 'STATE', message: 'Match not active' });

	const marketPrice = getCurrentPrice(symbol);
	if (!marketPrice) return res.status(404).json({ error: 'NOT_FOUND', message: 'Unknown symbol' });

	const executionPrice = type === 'MARKET' ? marketPrice : Number(price);
	const status = type === 'MARKET' ? 'FILLED' : 'OPEN';

	try {
		const insert = db.prepare(
			`INSERT INTO orders(match_id, user_id, symbol, side, type, quantity, price, stop_loss, status, client_order_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
		).run(match.id, req.user.id, symbol, side, type, Number(quantity), executionPrice, stopLoss ?? null, status, clientOrderId ?? randomUUID());

		const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(insert.lastInsertRowid);
		return res.status(201).json({ order });
	} catch {
		return res.status(409).json({ error: 'IDEMPOTENCY_CONFLICT', message: 'Duplicate clientOrderId' });
	}
});

app.get('/api/orders', authMiddleware, (req, res) => {
	const { matchId, status, page, limit } = req.query;
	const p = paginate(page, limit);
	const params = [req.user.id];
	const where = ['user_id = ?'];

	if (matchId) {
		where.push('match_id = ?');
		params.push(Number(matchId));
	}
	if (status) {
		where.push('status = ?');
		params.push(String(status).toUpperCase());
	}

	const whereSql = where.join(' AND ');
	const rows = db
		.prepare(`SELECT * FROM orders WHERE ${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?`)
		.all(...params, p.limit, p.offset);

	const total = db.prepare(`SELECT COUNT(*) as count FROM orders WHERE ${whereSql}`).get(...params).count;
	return res.status(200).json({ data: rows, page: p.page, limit: p.limit, total });
});

app.delete('/api/orders/:id', authMiddleware, (req, res) => {
	const id = Number(req.params.id);
	const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
	if (!order) return res.status(404).json({ error: 'NOT_FOUND', message: 'Order not found' });
	if (order.user_id !== req.user.id) return res.status(403).json({ error: 'FORBIDDEN', message: 'Not your order' });
	if (order.status === 'CANCELLED') return res.status(200).json({ order, idempotent: true });
	if (order.status === 'FILLED') return res.status(409).json({ error: 'STATE', message: 'Filled order cannot be cancelled' });

	db.prepare('UPDATE orders SET status = ?, updated_at = datetime(\'now\') WHERE id = ?').run('CANCELLED', id);
	const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
	return res.status(200).json({ order: updated });
});

app.get('/api/leaderboard', authMiddleware, (req, res) => {
	const season = req.query.season || 'S1';
	const p = paginate(req.query.page, req.query.limit);
	const rows = db
		.prepare(
			`SELECT le.*, u.username
      FROM leaderboard_entries le
      JOIN users u ON u.id = le.user_id
      WHERE le.season = ?
      ORDER BY le.best_pnl DESC, le.updated_at ASC
      LIMIT ? OFFSET ?`
		)
		.all(season, p.limit, p.offset);

	const total = db.prepare('SELECT COUNT(*) as count FROM leaderboard_entries WHERE season = ?').get(season).count;
	return res.status(200).json({ data: rows, page: p.page, limit: p.limit, total });
});

app.get('/api/achievements', authMiddleware, (req, res) => {
	const rows = db
		.prepare(
			`SELECT a.id, a.code, a.name, a.description, a.threshold, ua.claimed, ua.unlocked_at, ua.claimed_at
       FROM achievements a
       LEFT JOIN user_achievements ua ON ua.achievement_id = a.id AND ua.user_id = ?
       ORDER BY a.id ASC`
		)
		.all(req.user.id);

	res.status(200).json({ data: rows });
});

app.post('/api/achievements/claim', authMiddleware, (req, res) => {
	const achievementId = Number(req.body?.achievementId);
	if (!achievementId) {
		return res.status(422).json({ error: 'VALIDATION', message: 'achievementId required' });
	}

	const ua = db
		.prepare('SELECT * FROM user_achievements WHERE user_id = ? AND achievement_id = ?')
		.get(req.user.id, achievementId);

	if (!ua) {
		return res.status(404).json({ error: 'NOT_FOUND', message: 'Achievement not unlocked' });
	}

	if (ua.claimed) {
		return res.status(200).json({ claimed: true, idempotent: true });
	}

	db.prepare('UPDATE user_achievements SET claimed = 1, claimed_at = datetime(\'now\') WHERE id = ?').run(ua.id);
	const updated = db.prepare('SELECT * FROM user_achievements WHERE id = ?').get(ua.id);
	return res.status(200).json({ claimed: true, item: updated });
});

export default app;
