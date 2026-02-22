# TradeArena QA Test Cases

## Scope
- API testing
- WebSocket real-time behavior
- UI flows
- Responsive and cross-browser checks
- Error handling and negative scenarios

## Preconditions
- Server running on `http://localhost:4000`
- Web running on `http://localhost:5173`
- DB seeded (`npm run seed`)
- Test user: `alice / pass1234`

## API Test Cases

| ID | Title | Steps | Expected Result |
|---|---|---|---|
| API-001 | Login with valid credentials | POST `/api/auth/login` with alice/pass1234 | `200`, token returned |
| API-002 | Login with invalid password | POST `/api/auth/login` wrong password | `401` AUTH_INVALID |
| API-003 | Register new user | POST `/api/auth/register` unique username | `201`, user + token |
| API-004 | Register duplicate username | POST `/api/auth/register` existing username | `409` CONFLICT |
| API-005 | Access `/api/me` with token | GET `/api/me` with Bearer token | `200`, current user |
| API-006 | Access `/api/me` without token | GET `/api/me` no header | `401` AUTH_REQUIRED |
| API-007 | Market snapshot auth required | GET `/api/market/snapshot` without token | `401` |
| API-008 | Market snapshot success | GET `/api/market/snapshot` with token | `200`, BTC/ETH present |
| API-009 | Create trading session | POST `/api/matches` | `201`, status `LOBBY` |
| API-010 | Start trading session from LOBBY | POST `/api/matches/:id/start` | `200`, status `ACTIVE` |
| API-011 | Start trading session twice | Call `/start` again | `409` state error |
| API-012 | End trading session from ACTIVE | POST `/api/matches/:id/end` | `200`, status `ENDED`, pnl set |
| API-013 | End trading session from LOBBY | End before start | `409` state error |
| API-014 | Place MARKET order valid | POST `/api/orders` type MARKET in ACTIVE trading session | `201`, status `FILLED` |
| API-015 | Place LIMIT order valid | POST `/api/orders` type LIMIT with price | `201`, status `OPEN` |
| API-016 | Place order inactive trading session | Place order in LOBBY/ENDED trading session | `409` |
| API-017 | Order quantity below min | quantity `0.0009` | `422` validation |
| API-018 | Order quantity above max | quantity `100.1` | `422` validation |
| API-019 | LIMIT order missing price | type LIMIT without price | `422` validation |
| API-020 | LIMIT price precision overflow | price with >2 decimals | `422` validation |
| API-021 | Unknown symbol | symbol `DOGE` | `404` unknown symbol |
| API-022 | List orders pagination default | GET `/api/orders` | `200`, pagination fields |
| API-023 | List orders by status | GET `/api/orders?status=OPEN` | Only OPEN records |
| API-024 | Cancel OPEN order | DELETE `/api/orders/:id` for OPEN | `200`, status CANCELLED |
| API-025 | Cancel FILLED order | DELETE FILLED | `409` |
| API-026 | Cancel already cancelled order | DELETE same id again | `200`, `idempotent: true` |
| API-027 | Duplicate clientOrderId | Create 2 orders same clientOrderId | second `409` |
| API-028 | Leaderboard pagination | GET `/api/leaderboard?page=1&limit=2` | `200`, page/limit/total valid |
| API-029 | Achievements list | GET `/api/achievements` | `200`, list returned |
| API-030 | Claim unlocked achievement | POST `/api/achievements/claim` unlocked id | `200`, claimed true |
| API-031 | Claim same achievement twice | Claim again | `200`, idempotent behavior |
| API-032 | Claim not unlocked achievement | claim random/non-unlocked id | `404` |
| API-033 | Rate limit headers exist | Flood requests until threshold | headers present, `429` after limit |

## WebSocket Test Cases

| ID | Title | Steps | Expected Result |
|---|---|---|---|
| WS-001 | WS connect with valid token | Open `/ws?token=<valid>` | `CONNECTED` frame |
| WS-002 | WS connect without token | Open `/ws` | `ERROR` then close |
| WS-003 | Initial market snapshot | Connect and observe first frames | `MARKET_SNAPSHOT` arrives |
| WS-004 | PRICE_TICK format | Observe tick frame | fields: symbol, price, sequence, serverTs, messageId |
| WS-005 | Sequence monotonicity | Track sequence per symbol | strictly increasing |
| WS-006 | Duplicate handling | Simulate duplicate frame replay | UI must not double-update |
| WS-007 | Out-of-order handling | Inject lower sequence tick | UI ignores stale tick |
| WS-008 | Ping/Pong latency | Send `PING` with clientTs | `PONG` returns, latency calculated |
| WS-009 | Reconnect after offline | DevTools Offline 5s then online | reconnect happens with backoff |
| WS-010 | Snapshot after reconnect | After reconnect observe frames | fresh `MARKET_SNAPSHOT` received |
| WS-011 | Rapid reconnect race | toggle offline/online repeatedly | no app crash, status updates |
| WS-012 | Concurrent updates | place orders while ticks stream | UI remains consistent |

## UI Functional Test Cases

| ID | Title | Steps | Expected Result |
|---|---|---|---|
| UI-001 | Login flow | Login with alice | Dashboard rendered |
| UI-002 | Register flow | Register new user | Logged in automatically |
| UI-003 | Create trading session button | Click Create Trading Session | State badge `LOBBY` |
| UI-004 | Start trading session transition | Click Start Trading Session | State badge `ACTIVE` |
| UI-005 | End trading session transition | Click End Trading Session | State badge `ENDED`, PnL fixed |
| UI-006 | Place MARKET order in ACTIVE | Fill form and submit | new order appears as FILLED |
| UI-007 | Place LIMIT order in ACTIVE | Set type LIMIT + price | new order appears as OPEN |
| UI-008 | Cancel OPEN order | Click Cancel button | status becomes CANCELLED |
| UI-009 | Disable trading outside ACTIVE | in LOBBY/ENDED | Place button disabled |
| UI-010 | Leaderboard render | Load dashboard | rows visible with users/pnl |
| UI-011 | Achievements claim button | claim unlocked item | claimed updates to YES |
| UI-012 | Error toast/section | force invalid request | Error message displayed |

## Responsive / Cross-browser Cases

| ID | Title | Steps | Expected Result |
|---|---|---|---|
| RWD-001 | Desktop layout | width >= 1280 | two-column sections visible |
| RWD-002 | Tablet layout | width ~ 768 | grid collapses appropriately |
| RWD-003 | Mobile layout | width 390 | no clipped controls, usable form |
| RWD-004 | Safari viewport | iOS Safari or simulator | no footer/control overlap |
| RWD-005 | Firefox rendering | latest Firefox | tables/forms usable, no broken styles |
| RWD-006 | Chrome rendering | latest Chrome | baseline behavior correct |

## Targeted Defect Discovery Scenarios

1. Trigger stale-price risk:
   - Disconnect 3-5 sec, reconnect, compare latest tick vs shown price.
2. Trigger rounding bug:
   - Place small fractional quantities and compare manual pnl calculation.
3. Trigger tie-break issue:
   - Seed equal `best_pnl` for two users and verify ranking order.
4. Trigger pending/open status confusion:
   - Place LIMIT order and verify it remains OPEN without fills.
5. Trigger page boundary issue:
   - Call leaderboard/orders with `page=0`, verify handling.
6. Trigger duplicate order risk:
   - Retry same create order rapidly with same `clientOrderId`.

## Evidence Checklist per Bug Report
- API request/response payload
- Status code and headers
- WS frame excerpt (`sequence`, `messageId`, `serverTs`)
- Browser + version
- Repro steps and expected vs actual
- Screenshot or short recording
