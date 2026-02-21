export function validateOrderPayload(body) {
	const errors = [];
	const sideValues = ['BUY', 'SELL'];
	const typeValues = ['MARKET', 'LIMIT'];

	if (!body.matchId || Number(body.matchId) <= 0) errors.push('matchId must be a positive integer');
	if (!body.symbol || !/^[A-Z]{3,5}$/.test(body.symbol)) errors.push('symbol must be uppercase 3-5 letters');
	if (!sideValues.includes(body.side)) errors.push('side must be BUY or SELL');
	if (!typeValues.includes(body.type)) errors.push('type must be MARKET or LIMIT');

	const quantity = Number(body.quantity);
	if (Number.isNaN(quantity) || quantity < 0.001 || quantity > 100) {
		errors.push('quantity must be between 0.001 and 100');
	}

	if (body.type === 'LIMIT') {
		const price = Number(body.price);
		if (Number.isNaN(price) || price <= 0 || price > 2_000_000) {
			errors.push('price must be positive and below 2000000 for LIMIT orders');
		}
		if (String(body.price).includes('.') && String(body.price).split('.')[1].length > 2) {
			errors.push('price precision max 2 decimals');
		}
	}

	if (body.stopLoss !== undefined && body.stopLoss !== null) {
		const stop = Number(body.stopLoss);
		if (Number.isNaN(stop) || stop <= 0) {
			errors.push('stopLoss must be positive when provided');
		}
	}

	return errors;
}
