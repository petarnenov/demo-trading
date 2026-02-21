import request from 'supertest';
import app from '../src/app.js';
import '../src/seed.js';

describe('TradeArena API', () => {
	let token;
	let matchId;
	let orderId;

	test('login works', async () => {
		const res = await request(app).post('/api/auth/login').send({ username: 'alice', password: 'pass1234' });
		expect(res.statusCode).toBe(200);
		expect(res.body.token).toBeDefined();
		token = res.body.token;
	});

	test('create and start match', async () => {
		const created = await request(app)
			.post('/api/matches')
			.set('Authorization', `Bearer ${token}`)
			.send({ season: 'S1' });

		expect(created.statusCode).toBe(201);
		matchId = created.body.match.id;

		const started = await request(app)
			.post(`/api/matches/${matchId}/start`)
			.set('Authorization', `Bearer ${token}`);

		expect(started.statusCode).toBe(200);
		expect(started.body.match.status).toBe('ACTIVE');
	});

	test('place and cancel limit order', async () => {
		const placed = await request(app)
			.post('/api/orders')
			.set('Authorization', `Bearer ${token}`)
			.send({
				matchId,
				symbol: 'BTC',
				side: 'BUY',
				type: 'LIMIT',
				quantity: 0.01,
				price: 62000,
				clientOrderId: 'jest-order-1'
			});

		expect(placed.statusCode).toBe(201);
		expect(placed.body.order.status).toBe('OPEN');
		orderId = placed.body.order.id;

		const cancelled = await request(app)
			.delete(`/api/orders/${orderId}`)
			.set('Authorization', `Bearer ${token}`);

		expect(cancelled.statusCode).toBe(200);
		expect(cancelled.body.order.status).toBe('CANCELLED');
	});

	test('leaderboard pagination', async () => {
		const res = await request(app)
			.get('/api/leaderboard?page=1&limit=2&season=S1')
			.set('Authorization', `Bearer ${token}`);

		expect(res.statusCode).toBe(200);
		expect(res.body.page).toBe(1);
		expect(res.body.limit).toBe(2);
		expect(Array.isArray(res.body.data)).toBe(true);
	});

	test('API-033 rate limit headers exist and 429 after limit', async () => {
		const maxAttempts = 200;
		let hit429 = false;

		for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
			const res = await request(app).get('/health');

			expect(res.headers['x-ratelimit-limit']).toBeDefined();
			expect(res.headers['x-ratelimit-remaining']).toBeDefined();
			expect(res.headers['x-ratelimit-reset']).toBeDefined();

			if (res.statusCode === 429) {
				hit429 = true;
				break;
			}
		}

		expect(hit429).toBe(true);
	});
});
