import { randomUUID } from 'node:crypto';
import { WebSocketServer } from 'ws';
import jwt from 'jsonwebtoken';
import { config } from './config.js';
import { db } from './db.js';

const priceState = new Map();
const clientState = new Map();

function initPriceState() {
	const symbols = db.prepare('SELECT symbol, last_price FROM market_symbols').all();
	for (const row of symbols) {
		priceState.set(row.symbol, {
			symbol: row.symbol,
			price: Number(row.last_price),
			sequence: 0,
			lastMessageId: null,
			serverTs: Date.now()
		});
	}
}

function generateNextPrice(price) {
	const randomFactor = (Math.random() - 0.5) * 0.01;
	return Math.max(1, Number((price * (1 + randomFactor)).toFixed(2)));
}

function safeSend(ws, payload) {
	if (ws.readyState === ws.OPEN) {
		ws.send(JSON.stringify(payload));
	}
}

function broadcast(wss, payloadBuilder) {
	wss.clients.forEach((ws) => {
		if (ws.readyState !== ws.OPEN) return;
		const state = clientState.get(ws);
		if (!state?.authenticated) return;
		const payload = payloadBuilder(state);
		safeSend(ws, payload);
	});
}

function sendSnapshot(ws) {
	const snapshot = [...priceState.values()].map((item) => ({
		symbol: item.symbol,
		price: item.price,
		sequence: item.sequence,
		serverTs: item.serverTs,
		messageId: item.lastMessageId
	}));

	safeSend(ws, {
		type: 'MARKET_SNAPSHOT',
		payload: snapshot,
		serverTs: Date.now()
	});
}

export function attachWebSocket(server) {
	initPriceState();
	const wss = new WebSocketServer({ server, path: '/ws' });

	wss.on('connection', (ws, req) => {
		const token = new URL(req.url, 'http://localhost').searchParams.get('token');
		if (!token) {
			safeSend(ws, { type: 'ERROR', payload: { code: 'AUTH_REQUIRED', message: 'Token is required' } });
			ws.close();
			return;
		}

		try {
			const payload = jwt.verify(token, config.jwtSecret);
			clientState.set(ws, {
				authenticated: true,
				userId: payload.userId,
				lastSequenceBySymbol: new Map(),
				messageIds: new Set()
			});
			safeSend(ws, { type: 'CONNECTED', payload: { userId: payload.userId }, serverTs: Date.now() });
			sendSnapshot(ws);
		} catch {
			safeSend(ws, { type: 'ERROR', payload: { code: 'AUTH_INVALID', message: 'Invalid token' } });
			ws.close();
			return;
		}

		ws.on('message', (raw) => {
			let msg;
			try {
				msg = JSON.parse(raw.toString());
			} catch {
				safeSend(ws, { type: 'ERROR', payload: { code: 'BAD_JSON', message: 'Invalid JSON message' } });
				return;
			}

			if (msg.type === 'PING') {
				safeSend(ws, {
					type: 'PONG',
					payload: { clientTs: msg.payload?.clientTs || null },
					serverTs: Date.now()
				});
				return;
			}

			if (msg.type === 'RESUBSCRIBE') {
				sendSnapshot(ws);
			}
		});

		ws.on('close', () => {
			clientState.delete(ws);
		});
	});

	setInterval(() => {
		for (const state of priceState.values()) {
			state.sequence += 1;
			state.price = generateNextPrice(state.price);
			state.serverTs = Date.now();
			state.lastMessageId = randomUUID();

			db.prepare('UPDATE market_symbols SET last_price = ?, updated_at = datetime(\'now\') WHERE symbol = ?').run(state.price, state.symbol);
			db.prepare(
				'INSERT INTO price_ticks(symbol, price, sequence, message_id, server_ts) VALUES(?, ?, ?, ?, ?)'
			).run(state.symbol, state.price, state.sequence, state.lastMessageId, state.serverTs);

			db.prepare('DELETE FROM price_ticks WHERE id NOT IN (SELECT id FROM price_ticks ORDER BY id DESC LIMIT 500)').run();
		}

		broadcast(wss, () => ({
			type: 'PRICE_TICK',
			payload: [...priceState.values()].map((item) => ({
				symbol: item.symbol,
				price: item.price,
				sequence: item.sequence,
				serverTs: item.serverTs,
				messageId: item.lastMessageId
			})),
			serverTs: Date.now()
		}));
	}, config.wsPriceIntervalMs);

	setInterval(() => {
		broadcast(wss, () => ({ type: 'PING', payload: {}, serverTs: Date.now() }));
	}, config.wsPingIntervalMs);

	return wss;
}
