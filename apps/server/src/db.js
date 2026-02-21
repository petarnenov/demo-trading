import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { config } from './config.js';

const resolvedPath = config.dbPath;
mkdirSync(dirname(resolvedPath), { recursive: true });

export const db = new Database(resolvedPath);

db.pragma('journal_mode = WAL');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS market_symbols (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  symbol TEXT NOT NULL UNIQUE,
  base_price REAL NOT NULL,
  last_price REAL NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS matches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('LOBBY', 'ACTIVE', 'ENDED')),
  started_at TEXT,
  ended_at TEXT,
  pnl REAL NOT NULL DEFAULT 0,
  season TEXT NOT NULL DEFAULT 'S1',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY(user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  match_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  symbol TEXT NOT NULL,
  side TEXT NOT NULL CHECK(side IN ('BUY', 'SELL')),
  type TEXT NOT NULL CHECK(type IN ('MARKET', 'LIMIT')),
  quantity REAL NOT NULL,
  price REAL,
  stop_loss REAL,
  status TEXT NOT NULL CHECK(status IN ('OPEN', 'FILLED', 'CANCELLED', 'PENDING')),
  client_order_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(client_order_id),
  FOREIGN KEY(match_id) REFERENCES matches(id),
  FOREIGN KEY(user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS price_ticks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  symbol TEXT NOT NULL,
  price REAL NOT NULL,
  sequence INTEGER NOT NULL,
  message_id TEXT NOT NULL UNIQUE,
  server_ts INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS leaderboard_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  season TEXT NOT NULL,
  best_pnl REAL NOT NULL,
  wins INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, season),
  FOREIGN KEY(user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS achievements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  threshold REAL NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS user_achievements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  achievement_id INTEGER NOT NULL,
  claimed INTEGER NOT NULL DEFAULT 0,
  unlocked_at TEXT,
  claimed_at TEXT,
  UNIQUE(user_id, achievement_id),
  FOREIGN KEY(user_id) REFERENCES users(id),
  FOREIGN KEY(achievement_id) REFERENCES achievements(id)
);
`);

export function paginate(page = 1, limit = 10) {
	const p = Math.max(1, Number(page) || 1);
	const l = Math.min(100, Math.max(1, Number(limit) || 10));
	return {
		page: p,
		limit: l,
		offset: (p - 1) * l
	};
}
