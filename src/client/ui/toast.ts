// The line over the board: what the game has just told the player, for as long as it takes to read.
//
// The screen offers it a line every time it redraws, which is often, and mostly for no reason of the player's.
// `said` counts the times something was said: a line is shown when that number has moved (so the same answer to
// a second tap is shown again), or when a new warning turns up by itself (the signal lost, a man under fire).

import type { Line } from './lines';

export interface Toast {
  /** The line as things stand. `hold`: it asks for something, so it stays until it no longer does. */
  offer(line: Line, said: number, hold?: boolean): void;
  /** Something else shows the lines now (the drawer is open): put this one away, and count it as read. */
  putAway(line: Line, said: number): void;
  stop(): void;
}

/** Long enough to read: four seconds, more for a long line, never more than nine. */
export const dwell = (text: string): number => Math.min(9_000, Math.max(4_000, 1_500 + text.length * 60));

export function createToast(show: (line: Line) => void, hide: () => void): Toast {
  let last = 0;                    // `said` when a line was last dealt with
  let warned = '';                 // the warning that stands, shown once
  let held = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const clear = (): void => { if (timer) clearTimeout(timer); timer = null; };
  const away = (): void => { clear(); held = false; hide(); };
  const note = (line: Line, said: number): void => { last = said; warned = line.danger ? line.text : ''; };

  return {
    offer(line, said, hold = false) {
      const fresh = said !== last || (line.danger && line.text !== warned);
      note(line, said);
      if (fresh) {
        clear();
        held = hold;
        show(line);
        if (!hold) timer = setTimeout(away, dwell(line.text));
      } else if (held && !hold) away();
    },
    putAway(line, said) { note(line, said); away(); },
    stop: clear,
  };
}
