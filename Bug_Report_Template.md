# Bug Report Template (TradeArena)

## 1) Summary
- **Bug ID:** `BUG-XXX`
- **Title:** кратко и конкретно
- **Module:** Auth / Trading Session / Orders / WS / Leaderboard / Achievements / UI
- **Type:** Functional / UI / API / WebSocket / Performance / Compatibility
- **Severity:** Blocker / Critical / Major / Minor / Trivial
- **Priority:** P0 / P1 / P2 / P3
- **Status:** New / In Progress / Ready for Retest / Closed

## 2) Environment
- **Build/Commit:**
- **Backend URL:**
- **Frontend URL:**
- **Browser + Version:**
- **OS + Version:**
- **Viewport/Device:**
- **Network Profile:** Normal / Slow 3G / Offline toggle / Custom latency
- **Test Account:**

## 3) Preconditions
1. 
2. 
3. 

## 4) Steps to Reproduce
1. 
2. 
3. 
4. 

## 5) Actual Result
- Какво реално се случва.

## 6) Expected Result
- Какво трябва да се случва според изискванията.

## 7) Evidence
- **Screenshot(s):**
- **Video (optional):**
- **Console logs:**
- **Network logs (XHR/Fetch):**
- **WebSocket frames:**
  - `type:`
  - `sequence:`
  - `messageId:`
  - `serverTs:`
- **Request/Response payload:**

## 8) Impact / Risk
- Бизнес влияние:
- Потребителско влияние:
- Риск за регресия:

## 9) Frequency
- Always / Often / Intermittent / Once
- Репродуцируемост: `x/y` опита

## 10) Scope Check
- Засегнати браузъри:
- Засегнати роли/потребители:
- Засегнати среди: dev/stage

## 11) Suggested Area for Fix (optional)
- Предполагаем слой: Frontend / Backend / DB / WS contract
- Вероятна root-cause зона:

## 12) Retest Notes (QA)
- **Retest build:**
- **Retest date:**
- **Result:** Pass / Fail
- **Regression checks:**

---

## Quick Filled Example

- **Bug ID:** `BUG-017`
- **Title:** Duplicate order appears after reconnect during throttling
- **Module:** Orders / WS
- **Severity:** Major
- **Priority:** P1

**Preconditions**
1. User logged in as `alice`.
2. Trading session in `ACTIVE` state.
3. DevTools Network set to `Slow 3G`.

**Steps**
1. Click `Place` on LIMIT order.
2. Toggle Offline for 2 sec, then back Online.
3. Observe Orders table.

**Actual**
- Two rows created with same payload (different server IDs).

**Expected**
- Single order due to idempotency via `clientOrderId`.

**Evidence**
- WS reconnect frame with timestamp
- POST `/api/orders` shown twice in Network tab
- Screenshot of duplicate rows
