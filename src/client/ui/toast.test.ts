import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createToast, dwell } from './toast';

const line = (text: string, danger = false) => ({ text, danger });

describe('the line over the board', () => {
  let up: string | null = null;
  let shows = 0;
  const make = () => createToast((l) => { up = l.text; shows++; }, () => { up = null; });
  beforeEach(() => { vi.useFakeTimers(); up = null; shows = 0; });
  afterEach(() => { vi.useRealTimers(); });

  it('shows what was said, long enough to read, and then goes', () => {
    const t = make();
    t.offer(line('F3: woods.'), 1);
    expect(up).toBe('F3: woods.');
    vi.advanceTimersByTime(3_900);
    expect(up).toBe('F3: woods.');
    vi.advanceTimersByTime(200);
    expect(up).toBeNull();
    expect(dwell('x'.repeat(100))).toBe(7_500);
    expect(dwell('x'.repeat(500))).toBe(9_000);
  });

  it('says nothing for a redraw, and the same thing again for a second tap', () => {
    const t = make();
    t.offer(line('Round 1.'), 0);              // nobody has said anything yet
    expect(up).toBeNull();
    t.offer(line('F3: woods.'), 1);
    t.offer(line('F3: woods.'), 1);
    expect(shows).toBe(1);
    vi.advanceTimersByTime(5_000);
    t.offer(line('F3: woods.'), 1);
    expect(up).toBeNull();
    t.offer(line('F3: woods.'), 2);
    expect(up).toBe('F3: woods.');
  });

  it('shows a warning that turns up by itself, once while it stands', () => {
    const t = make();
    t.offer(line('Signal lost.', true), 0);
    expect(up).toBe('Signal lost.');
    vi.advanceTimersByTime(5_000);
    t.offer(line('Signal lost.', true), 0);
    expect(up).toBeNull();
    t.offer(line('Hale holds.'), 0);
    t.offer(line('Signal lost.', true), 0);
    expect(up).toBe('Signal lost.');
  });

  it('leaves the last line to run out when the next thing has nothing to say', () => {
    const t = make();
    t.offer(line('Supply: you +1.'), 1);
    t.offer(line('Hale holds.'), 1);
    expect(up).toBe('Supply: you +1.');
  });

  it('holds a question until it is answered', () => {
    const t = make();
    t.offer(line('What goes up at C2?'), 1, true);
    vi.advanceTimersByTime(60_000);
    t.offer(line('What goes up at C2?'), 1, true);
    expect(up).toBe('What goes up at C2?');
    t.offer(line('Hale holds.'), 1);
    expect(up).toBeNull();
  });

  it('counts a line read in the drawer as read', () => {
    const t = make();
    t.offer(line('F3: woods.'), 1);
    t.putAway(line('Hale down.', true), 2);
    expect(up).toBeNull();
    t.offer(line('Hale down.', true), 2);
    expect(up).toBeNull();
  });
});
