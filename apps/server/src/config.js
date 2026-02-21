import dotenv from 'dotenv';

dotenv.config();

export const config = {
	port: Number(process.env.PORT || 4000),
	jwtSecret: process.env.JWT_SECRET || 'dev-secret',
	dbPath: process.env.DB_PATH || 'apps/server/data/tradearena.db',
	wsPingIntervalMs: 10000,
	wsPriceIntervalMs: 1000,
	rateLimitWindowMs: 60_000,
	rateLimitMax: 90
};
