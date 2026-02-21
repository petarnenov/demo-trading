import { config } from './config.js';

const buckets = new Map();

export function rateLimit(req, res, next) {
	const key = req.ip || 'local';
	const now = Date.now();
	const current = buckets.get(key) || { count: 0, start: now };

	if (now - current.start > config.rateLimitWindowMs) {
		current.count = 0;
		current.start = now;
	}

	current.count += 1;
	buckets.set(key, current);

	const remaining = Math.max(0, config.rateLimitMax - current.count);
	res.setHeader('X-RateLimit-Limit', String(config.rateLimitMax));
	res.setHeader('X-RateLimit-Remaining', String(remaining));
	res.setHeader('X-RateLimit-Reset', String(current.start + config.rateLimitWindowMs));

	if (current.count > config.rateLimitMax) {
		return res.status(429).json({ error: 'RATE_LIMIT', message: 'Too many requests' });
	}

	return next();
}
