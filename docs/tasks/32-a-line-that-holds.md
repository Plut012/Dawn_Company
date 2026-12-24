# 32 — A line that holds

## Goal
On weak Wi-Fi a phone notices a dead line within about five seconds, gets back by itself, and loses no orders.
Agreed with the user on 2026-12-24. Read `docs/vision.md` (the network parts) and, in `docs/tasks/00-plan.md`, *Protocol*.

## Why
- A half-open socket looks open to the browser. The client has no heartbeat, so it may sit on a dead line, and what it
  sends there is lost without a word. (The server pings, but a page cannot see those.)
- On a reconnect the server sends `plan` with the orders it holds, and `plan()` in `src/client/ui/screens/play.ts`
  puts them over the player's newer ones. A lever pulled on a dead line is lost the same way.

## Scope
**1. Heartbeat** (`src/client/net.ts`, `src/server/main.ts`, `src/shared/protocol.ts`)
- The client sends `ping` every 2 s on an open socket; the server answers `pong` in `main.ts`, before the room: it
  works without a seat, and never reaches `Room` or the match log. `pong` is not handed to the screens' listeners.
- Any message counts as life. Nothing heard for 5 s: hang up and dial again. A socket still connecting after 5 s is
  given up the same way. Once dialling fails, the existing back-off holds; do not hammer.
- **No false alarms.** Timers are throttled in a hidden page, and a slow phone may block for seconds building the
  board. When the check itself ran late, or the page was hidden, send a fresh `ping` and give it a full 5 s.
- An old socket's late events must not touch the new one (the existing `ws !== sock` guards).

**2. The player's own orders win** (`src/client/ui/screens/play.ts`)
- When a `plan` arrives for the round this mounted screen is already planning (same `draftSignature`), the screen's
  draft and buy-backs are the newest there are, including an order taken back. Keep them, and leave the selection
  and any half-made aim alone. Take the timer, seats and view from the message.
- Then make the server agree: lever down here and seat not ready there → send `orders`; lever up here and seat ready
  there → send `recall`, then the draft; lever up in both → send the draft.
- Everything else stays as it is: a fresh mount or a page reload takes what the server holds, and a `plan` for
  another round starts that round. Orders for a round that has passed are never sent.
- Reuse one path for this; no second store of "unsent" things.

**3. Docs:** update *Protocol* in the plan (the messages, the heartbeat, who wins on a reconnect), and any line in
the plan that says otherwise.

## Out
Replaying a round missed while away; the server's own 15 s ping; edits made just before a full page reload while
offline; compression; anything in `dev.sh` (33).

## Interfaces
```ts
// src/shared/protocol.ts
ClientMsg  | { t: 'ping' }
ServerMsg  | { t: 'pong' }
```
`Net` in `src/client/net.ts` is unchanged.

## Check
- Unit tests with fake timers and a stand-in WebSocket: a silent open socket is redialled within about 7 s; a stuck
  connect is given up; a late timer raises no alarm; `pong` keeps the line.
- `play.test.ts`: a same-round `plan` holding older orders keeps the newer draft and sends it; each lever case; a
  removed order stays removed; another round's `plan` still starts that round.
- `server.test.ts`: `ping` gets `pong` with and without a seat.
- **For real:** a browser on the real server through a small TCP proxy that can go silent without closing (keep it in
  the scratchpad). Mid-round, silence it, change an order, let it back: the page says the signal is lost, returns by
  itself, and the server holds the new order. If no browser can be driven, do it with the real `net.ts` and say so.
- `npm test`, `npm run typecheck`, `npm run build`.
