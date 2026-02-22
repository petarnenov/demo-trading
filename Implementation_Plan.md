Demo Project Spec за QA практика (Trading/Gaming)

Ти си Senior QA + Tech Lead. Опиши имплементацията на demo проект за упражняване на умения по тестване за Mid Manual QA Engineer в домейн Trading/Gaming.

1) Цел и обхват

Създай проект “TradeArena” – браузърна игра с trading елементи и real-time събития.

Реално време: live price feed през WebSocket

Gameplay: потребителят прави действия “Buy/Sell” в рамките на “trading session” (напр. 3 минути)

Сървърът симулира пазарни цени и изчислява PnL

Има leaderboard и achievements

Има REST API за login, профил, trading sessions, ордери, история и leaderboard

Данните се пазят в SQLite

Проектът трябва да е достатъчно реалистичен, за да поддържа:

Manual testing техники (BVA, EP, decision tables, state transitions)

Real-time QA (latency, reconnection, ordering, stale data, duplicates)

API testing (валидиране на JSON, статус кодове, error handling, pagination, rate limiting)

Cross-browser/device проблеми (responsive UI + Safari quirks)

Debugging през DevTools (Network XHR/Fetch + WS frames + Console)

Basic automated tests (Jest) за API и за няколко critical UI flows (може с React Testing Library)

2) Архитектура (дай ясно описание) - монорепо

Опиши архитектурата front-end / back-end / database:

Frontend: Vite + React

Backend: Node + Express

DB: SQLite (schema + migrations/seed)

Real-time: WebSocket server (може ws библиотека) + клиент в React

Auth: token-based (напр. JWT в header Authorization)

Среда: dev/stage (локално), seed данни, фиктивни потребители

1) Основни функционалности (да са конкретни и testable)

Опиши екрани и user journeys:

Login/Register

Dashboard с live price widget (реално време)

“Trading Session Lobby” → Start trading session → Active trading session → End trading session (state machine)

Place order (market/limit + optional stop-loss)

Orders panel (open/filled/cancelled)

PnL panel (updates in real-time)

Leaderboard (live or refresh)

Achievements (trigger conditions)

За всяка функционалност добави:

Ясни acceptance criteria

Edge cases и negative scenarios (примерно)

Какви грешки може да върне API-то и как UI реагира

4) WebSocket поведение (супер детайлно)

Опиши WebSocket contract/frames:

Handshake и auth (например token при connect)

Message types (пример: PRICE_TICK, MATCH_STATE, ORDER_ACK, ERROR, PING/PONG)

Формат на payload (JSON schema examples)

Правила за ordering (sequence id / timestamp)

Дедупликация (message id)

“Stale data” логика (ако tick е стар – игнор)

Reconnection strategy:

exponential backoff

max retries

resubscribe to channels

recover state (request snapshot via REST или WS message)

Latency measurement (client timestamps, server timestamps)

Добави сценарии за QA които ще са видими в DevTools WS tab:

network throttling → reconnection

кратко прекъсване → duplicate ticks → UI да не “скача”

out-of-order ticks → UI да използва sequence/timestamp

race condition: order изпратен при reconnect

concurrent updates: price tick докато се изчислява PnL

5) REST API (дай endpoint-и, валидиране, типични грешки)

Опиши API contract с примерни endpoints:

Auth

POST /api/auth/register

POST /api/auth/login

GET /api/me

Market

GET /api/market/snapshot

GET /api/market/symbols

Trading Session (Match API)

POST /api/matches

POST /api/matches/:id/start

POST /api/matches/:id/end

GET /api/matches/:id

Orders

POST /api/orders

GET /api/orders?matchId=&status=&page=&limit=

DELETE /api/orders/:id (cancel)

Leaderboard

GET /api/leaderboard?season=&page=&limit=

Achievements

GET /api/achievements

POST /api/achievements/claim

За всеки endpoint дай:

request/response примери

status codes (200/201/400/401/403/404/409/422/429/500)

validation rules (BVA: min/max количества, price precision, символи)

pagination + rate limiting

idempotency (пример: cancel order)

6) SQLite schema (таблици + ключове)

Опиши таблици и връзки (минимум):

users

matches

orders

price_ticks (optional, може само последни N)

leaderboard_entries

achievements + user_achievements

Добави seed data:

3–5 тестови потребители

2 символа (BTC, ETH) + стартови цени

няколко завършени мача и ордери

7) QA “готовност”: вградени бъгове/капанчета (важно!)

В спецификацията включи умишлено 10–15 реалистични дефекта/риска, които QA да може да намери, например:

UI показва stale price при reconnect

rounding bug при PnL (floating precision)

leaderboard не се обновява коректно при равен резултат (tie-break)

race condition: order status остава “pending”

API връща 200 вместо 201 при create

Safari viewport height issue (sticky footer overlap)

при throttling – двойно изпращане на order (duplicate)

pagination bug (page=0 vs page=1)

rate limit headers липсват

WebSocket message без sequence id → out-of-order визуализация

Опиши как QA може да ги провокира.

8) Инструменти и локално стартиране

Дай инструкции:

npm install / npm run dev за фронтенд

npm run server за backend

env vars (PORT, JWT_SECRET, DB_PATH)

как да се seed-не DB

как да се пуснат Jest тестове

Postman collection (описание какво съдържа)

9) Минимална automation част (Jest)

Опиши какви тестове да има:

API tests: login, create trading session, place order, cancel order, leaderboard pagination

Unit tests за валидатори (quantity/price граници)

(по желание) UI tests със React Testing Library за 1–2 critical flows

10) Deliverables

Накрая изброй deliverables, които проектът трябва да даде на QA кандидата:

Test plan (risk-based)

30+ test cases (вкл. WS + API + responsive)

Bug reports (с evidence: screenshots/WS frames/console logs)

Postman collection + environments

Basic Jest suite

Compatibility matrix (Chrome/Firefox/Safari + mobile breakpoints)

Стил и формат на отговора

Пиши структурирано (секции, bullet-и, таблици при нужда)

Дай конкретни JSON примери за WS frames и REST responses

Включи state diagram описание (текстово) за trading session lifecycle

Всичко да е описано така, че dev да може да го имплементира 1:1 без да гадае.