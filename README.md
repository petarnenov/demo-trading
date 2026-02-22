# TradeArena (QA Demo Project)

TradeArena е demo платформа за QA практика в Trading/Gaming домейн с real-time пазарен feed, trading sessions, ордери, PnL, achievements и leaderboard.

## 1) Архитектура (монорепо)

- Frontend: `apps/web` (Vite + React)
- Backend: `apps/server` (Node + Express)
- DB: SQLite (`apps/server/data/tradearena.db`)
- Real-time: WebSocket endpoint `/ws`
- Auth: JWT Bearer token

## 2) Trading Session lifecycle (state machine)

Text diagram:

`LOBBY -> ACTIVE -> ENDED`

Rules:
- `POST /api/matches` създава trading session в `LOBBY`
- `POST /api/matches/:id/start` е валиден само от `LOBBY`
- `POST /api/matches/:id/end` е валиден само от `ACTIVE`
- Order placement е позволен само в `ACTIVE`

## 3) WebSocket contract

Connection:
- URL: `ws://localhost:4000/ws?token=<JWT>`
- Invalid/missing token => `ERROR` + close

Message types:
- `CONNECTED`
- `MARKET_SNAPSHOT`
- `PRICE_TICK`
- `PING`
- `PONG`
- `ERROR`

Example `PRICE_TICK` frame:

```json
{
  "type": "PRICE_TICK",
  "payload": [
    {
      "symbol": "BTC",
      "price": 65123.42,
      "sequence": 101,
      "serverTs": 1761000000123,
      "messageId": "2cb51495-45e0-4f0a-a4bb-30b98c4d5bf8"
    }
  ],
  "serverTs": 1761000000123
}
```

Ordering + dedupe + stale handling:
- `sequence` нараства per symbol
- `messageId` е уникален за dedupe
- Клиентът игнорира duplicate `messageId`
- Клиентът игнорира tick ако `sequence <= lastSequence`

Reconnection strategy (клиент):
- Exponential backoff: 1s, 2s, 4s, 8s
- Auto reconnect при close
- След reconnect се получава `MARKET_SNAPSHOT`
- Клиентът изпраща `PING` за измерване на latency

## 4) REST API endpoints

### Auth
- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/me`

### Market
- `GET /api/market/snapshot`
- `GET /api/market/symbols`

### Trading Session (Match API)
- `POST /api/matches`
- `POST /api/matches/:id/start`
- `POST /api/matches/:id/end`
- `GET /api/matches/:id`

### Orders
- `POST /api/orders`
- `GET /api/orders?matchId=&status=&page=&limit=`
- `DELETE /api/orders/:id`

### Leaderboard
- `GET /api/leaderboard?season=&page=&limit=`

### Achievements
- `GET /api/achievements`
- `POST /api/achievements/claim`

Common status codes:
- `200`, `201`
- `400`, `401`, `403`, `404`, `409`, `422`, `429`, `500`

Validation highlights:
- `quantity`: `0.001` to `100`
- `symbol`: `[A-Z]{3,5}`
- LIMIT `price`: `>0`, `<=2000000`, max precision 2 decimals

Idempotency examples:
- Duplicate `clientOrderId` при create order => `409`
- Cancel вече cancel-нат order => `200` + `idempotent: true`

## 5) SQLite schema

Core tables:
- `users`
- `market_symbols`
- `matches`
- `orders`
- `price_ticks`
- `leaderboard_entries`
- `achievements`
- `user_achievements`

Seed data:
- 5 users (`alice`, `bob`, `charlie`, `diana`, `eve`)
- symbols: `BTC`, `ETH`
- sample finished trading sessions + orders
- leaderboard + achievement unlocks

## 6) QA traps (умишлени дефекти/рискове)

1. PnL rounding може да даде разлика при гранични floating стойности.
2. Leaderboard tie-break е само по `updated_at`, не по wins.
3. LIMIT orders остават `OPEN` (без matching engine) и могат да изглеждат „забили“.
4. WS reconnect не пази история на всички missed ticks (само snapshot).
5. Client dedupe set се trim-ва и при много дълга сесия може да позволи повторение.
6. `GET /orders` не валидира enum стойността на `status` достатъчно строго.
7. При много чести reconnect-и може да има race между close/reopen.
8. UI няма hard refresh на leaderboard в реално време (refresh е при end trading session).
9. Client latency е one-shot при open, не е периодичен average.
10. Ако `crypto.randomUUID` липсва в стар браузър, place order ще fail-не.
11. Safari viewport може да има scroll overlap в по-малки височини.
12. Rate limit е per IP in-memory (не е distributed-safe).

Как да се провокират:
- DevTools > Network > Throttling (Slow 3G / Offline toggle)
- WS tab: проверка на sequence/messageId ред
- Повторни cancel/create с един и същ `clientOrderId`
- Бързи start/end действия за state conflicts

## 7) Локално стартиране

1. Install: `npm install`
2. Seed DB: `npm run seed`
3. Start backend + frontend паралелно (от root): `npm run dev`

Забележка: `npm run dev` автоматично чисти заети dev портове (`4000`, `5173`, `5174`) преди старт.
При нужда можеш ръчно: `npm run clean:ports`

По избор (само един service):
- само backend: `npm run dev:server`
- само frontend: `npm run dev:web`

Server env vars (`apps/server/.env`):
- `PORT` (default `4000`)
- `JWT_SECRET` (default `dev-secret`)
- `DB_PATH` (default `apps/server/data/tradearena.db`)

## 8) Тестове

- Backend API suite:
  - `npm run test -w apps/server`
- Frontend critical UI flow:
  - `npm run test -w apps/web`

Покритие (минимум):
- API: login, create/start trading session, place/cancel order, leaderboard pagination
- UI: login -> dashboard flow

## 9) Postman collection

Колекция: `postman/TradeArena.postman_collection.json`
Environment: `postman/TradeArena.postman_environment.json`

Съдържа:
- Auth requests
- Market snapshot
- Trading session create/start/end
- Order create/list/cancel
- Leaderboard
- Achievements list/claim

### Newman (CLI) run

1. Инсталирай зависимостите:
  - `npm install`
2. Стартирай backend:
  - `npm run seed`
  - `npm run server`
3. В нов terminal пусни колекцията:
  - `npm run postman:run` (само основния flow)
  - `npm run postman:api-tests` (само API тестове вкл. rate limit)
4. За HTML отчет:
  - `npm run postman:run:report`
  - `npm run postman:api-tests:report`
  - Отчетите се записват в `reports/newman/`

Пример с override на `baseUrl`:
- `npx newman run postman/TradeArena.postman_collection.json -e postman/TradeArena.postman_environment.json --env-var baseUrl=http://localhost:4000 --folder 'Main Flow'`

Забележка: `Auth - Login` автоматично записва JWT в `token` (collection/environment variable), така че следващите заявки работят без ръчно copy/paste.

## 10) QA deliverables (за кандидат)

- Risk-based test plan
- 30+ test cases (API + WS + responsive)
- Bug reports със screenshots / WS frames / console logs
- Postman collection + environment
- Basic Jest/Vitest suite
- Browser compatibility matrix (Chrome/Firefox/Safari + mobile breakpoints)

Подготвен файл с тест кейсове: `Test_Cases.md`.
Подготвен файл с bug report шаблон: `Bug_Report_Template.md`.
