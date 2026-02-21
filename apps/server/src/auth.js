import jwt from 'jsonwebtoken';
import { config } from './config.js';
import { db } from './db.js';

export function signToken(user) {
	return jwt.sign({ userId: user.id, username: user.username }, config.jwtSecret, { expiresIn: '6h' });
}

export function authMiddleware(req, res, next) {
	const authHeader = req.headers.authorization || '';
	const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
	if (!token) {
		return res.status(401).json({ error: 'AUTH_REQUIRED', message: 'Missing token' });
	}

	try {
		const payload = jwt.verify(token, config.jwtSecret);
		const user = db.prepare('SELECT id, username FROM users WHERE id = ?').get(payload.userId);
		if (!user) {
			return res.status(401).json({ error: 'AUTH_INVALID', message: 'User no longer exists' });
		}
		req.user = user;
		return next();
	} catch {
		return res.status(401).json({ error: 'AUTH_INVALID', message: 'Invalid token' });
	}
}
