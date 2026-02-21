import { API_BASE } from './api';

export function createMarketSocket(token, handlers) {
	const wsBase = API_BASE.replace('http', 'ws');
	const socket = new WebSocket(`${wsBase}/ws?token=${encodeURIComponent(token)}`);

	socket.onmessage = (event) => {
		try {
			const msg = JSON.parse(event.data);
			handlers.onMessage?.(msg);
		} catch {
			handlers.onError?.(new Error('Invalid WS frame'));
		}
	};

	socket.onerror = () => handlers.onError?.(new Error('WebSocket error'));
	socket.onclose = () => handlers.onClose?.();
	socket.onopen = () => handlers.onOpen?.(socket);

	return socket;
}
