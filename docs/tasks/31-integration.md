# 31 — Integration: what 26–30 left loose

## Overview
A review on 2026-12-24 played the real client and found the rules and server sound and the client's newest parts
not joined up. Agreed with the user, then built:

- **Every line is said over the board.** Since 30 only warnings were; answers to taps, aiming help, the build
  question and the round's report went to the closed drawer. Now each shows for four to nine seconds by its length;
  a question (which work? fire on your own?) stays until answered. It lies at the far end of the board from the
  selected man. Nothing is said for a mere redraw. "Out of reach" and "not a marked hex" are warnings, as 30 said.
- **The diorama draws the works** (`kits/diorama/works.ts`): parapets along the hex's own edges, outside a dug-in
  man's round ring, so a work shows with a man in it; the nest has a log roof with its label on it; wire has the
  map's sign (crosses on a line) drawn on the ground.
- **An objective's letter clears the roof** of a house it stands in, and the pole no longer crosses it. Both kits.
- **Phones:** the chits carry their words; the tray names the man's trade; the light is not cut off when a timer
  runs; the keys for the works fit beside the lever.

## Interfaces
```ts
// src/client/ui/toast.ts
createToast(show: (line: Line) => void, hide: () => void): Toast
interface Toast { offer(line: Line, said: number, hold?: boolean): void; putAway(line: Line, said: number): void; stop(): void }
// `said` counts the times something was said; the screen's `tell(line | null)` moves it.

// src/client/render/kit.ts
objective(obj, owner, terrainAt?: (hex: Hex) => TerrainId | undefined): THREE.Object3D
```

## Checked
`play.test.ts` mounts the real screen (happy-dom, a dev dependency; only the WebGL board is stood in for).
The real client was driven in Chromium on 1280 × 720, 390 × 844, 844 × 390 and 667 × 375 with a timer.

## Not checked
A real phone, and its frame rate. A hit or a casualty in a live match (the manual's lessons play them on the real board).
