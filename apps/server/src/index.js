import { createServer } from 'node:http';
import app from './app.js';
import { config } from './config.js';
import { attachWebSocket } from './wsEngine.js';

const server = createServer(app);
attachWebSocket(server);

server.listen(config.port, () => {
	console.log(`TradeArena server listening on :${config.port}`);
});
