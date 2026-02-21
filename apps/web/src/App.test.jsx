import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from './App';

class MockWebSocket {
	static OPEN = 1;
	constructor() {
		this.readyState = MockWebSocket.OPEN;
		setTimeout(() => this.onopen?.(), 0);
	}
	send() { }
	close() {
		this.onclose?.();
	}
}

describe('App critical flow', () => {
	beforeEach(() => {
		global.WebSocket = MockWebSocket;

		global.fetch = vi.fn((url) => {
			if (String(url).includes('/api/auth/login')) {
				return Promise.resolve({
					ok: true,
					json: async () => ({ token: 't1', user: { id: 1, username: 'alice' } })
				});
			}

			if (String(url).includes('/api/market/snapshot')) {
				return Promise.resolve({ ok: true, json: async () => ({ data: [{ symbol: 'BTC', price: 65000 }] }) });
			}

			if (String(url).includes('/api/leaderboard')) {
				return Promise.resolve({ ok: true, json: async () => ({ data: [] }) });
			}

			if (String(url).includes('/api/achievements')) {
				return Promise.resolve({ ok: true, json: async () => ({ data: [] }) });
			}

			return Promise.resolve({ ok: true, json: async () => ({ data: [] }) });
		});
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('logs in and shows dashboard', async () => {
		render(<App />);

		const loginButtons = screen.getAllByText('Login');
		fireEvent.click(loginButtons[1]);

		await waitFor(() => {
			expect(screen.getByText('TradeArena Dashboard')).toBeInTheDocument();
		});
	});
});
