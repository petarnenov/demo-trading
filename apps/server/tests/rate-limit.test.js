import request from 'supertest';
import app from '../src/app.js';

describe('API-033 Rate Limit', () => {
	test('rate limit headers exist on every request', async () => {
		const res = await request(app).get('/health');

		expect(res.headers['x-ratelimit-limit']).toBeDefined();
		expect(res.headers['x-ratelimit-remaining']).toBeDefined();
		expect(res.headers['x-ratelimit-reset']).toBeDefined();
		expect(res.statusCode).toBe(200);
	});

	test('returns 429 after exceeding rate limit threshold', async () => {
		const maxAttempts = 200;
		let hit429 = false;

		for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
			const res = await request(app).get('/health');

			// Validate headers on each request
			expect(res.headers['x-ratelimit-limit']).toBeDefined();
			expect(res.headers['x-ratelimit-remaining']).toBeDefined();
			expect(res.headers['x-ratelimit-reset']).toBeDefined();

			if (res.statusCode === 429) {
				hit429 = true;
				expect(res.body.error).toBe('RATE_LIMIT');
				break;
			}
		}

		expect(hit429).toBe(true);
	});
});
