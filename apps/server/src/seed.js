import { db } from './db.js';

db.exec(`
DELETE FROM user_achievements;
DELETE FROM achievements;
DELETE FROM leaderboard_entries;
DELETE FROM orders;
DELETE FROM matches;
DELETE FROM price_ticks;
DELETE FROM market_symbols;
DELETE FROM users;
`);

const users = [
	['alice', 'pass1234'],
	['bob', 'pass1234'],
	['charlie', 'pass1234'],
	['diana', 'pass1234'],
	['eve', 'pass1234']
];

for (const [username, password] of users) {
	db.prepare('INSERT INTO users(username, password) VALUES(?, ?)').run(username, password);
}

db.prepare('INSERT INTO market_symbols(symbol, base_price, last_price) VALUES(?, ?, ?)').run('BTC', 65000, 65000);
db.prepare('INSERT INTO market_symbols(symbol, base_price, last_price) VALUES(?, ?, ?)').run('ETH', 3200, 3200);

const alice = db.prepare('SELECT id FROM users WHERE username = ?').get('alice');
const bob = db.prepare('SELECT id FROM users WHERE username = ?').get('bob');

const m1 = db.prepare('INSERT INTO matches(user_id, status, season, started_at, ended_at, pnl) VALUES(?, ?, ?, datetime(\'now\',\'-10 minute\'), datetime(\'now\',\'-7 minute\'), ?)').run(alice.id, 'ENDED', 'S1', 125.45).lastInsertRowid;
const m2 = db.prepare('INSERT INTO matches(user_id, status, season, started_at, ended_at, pnl) VALUES(?, ?, ?, datetime(\'now\',\'-8 minute\'), datetime(\'now\',\'-5 minute\'), ?)').run(bob.id, 'ENDED', 'S1', 74.8).lastInsertRowid;

db.prepare('INSERT INTO orders(match_id, user_id, symbol, side, type, quantity, price, status, client_order_id) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?)').run(m1, alice.id, 'BTC', 'BUY', 'MARKET', 0.05, 64980, 'FILLED', 'seed-alice-1');
db.prepare('INSERT INTO orders(match_id, user_id, symbol, side, type, quantity, price, status, client_order_id) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?)').run(m2, bob.id, 'ETH', 'SELL', 'MARKET', 1.2, 3210, 'FILLED', 'seed-bob-1');

db.prepare('INSERT INTO leaderboard_entries(user_id, season, best_pnl, wins) VALUES(?, ?, ?, ?)').run(alice.id, 'S1', 125.45, 2);
db.prepare('INSERT INTO leaderboard_entries(user_id, season, best_pnl, wins) VALUES(?, ?, ?, ?)').run(bob.id, 'S1', 74.8, 1);

db.prepare('INSERT INTO achievements(code, name, description, threshold) VALUES(?, ?, ?, ?)').run('P10', 'Profit 10', 'Finish a match with pnl >= 10', 10);
db.prepare('INSERT INTO achievements(code, name, description, threshold) VALUES(?, ?, ?, ?)').run('P100', 'Profit 100', 'Finish a match with pnl >= 100', 100);

const p10 = db.prepare('SELECT id FROM achievements WHERE code = ?').get('P10');
const p100 = db.prepare('SELECT id FROM achievements WHERE code = ?').get('P100');

db.prepare('INSERT INTO user_achievements(user_id, achievement_id, claimed, unlocked_at, claimed_at) VALUES(?, ?, 1, datetime(\'now\',\'-6 minute\'), datetime(\'now\',\'-5 minute\'))').run(alice.id, p10.id);
db.prepare('INSERT INTO user_achievements(user_id, achievement_id, claimed, unlocked_at, claimed_at) VALUES(?, ?, 0, datetime(\'now\',\'-4 minute\'), NULL)').run(alice.id, p100.id);

console.log('TradeArena seed completed');
