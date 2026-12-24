// @vitest-environment happy-dom
//
// (32) The line itself: `connect` on fake timers, with a stand-in for the browser's WebSocket.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { connect } from './net';
import type { Net } from './net';

class FakeSocket {
  static OPEN = 1;
  static all: FakeSocket[] = [];
  readyState = 0;
  sent: { t: string }[] = [];
  answers = true;                       // a live line: every ping gets its pong
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: string }) => void) | null = null;
  onclose: ((ev: { code: number }) => void) | null = null;
  constructor() { FakeSocket.all.push(this); }
  send(s: string): void {
    const m = JSON.parse(s) as { t: string };
    this.sent.push(m);
    if (m.t === 'ping' && this.answers) this.say({ t: 'pong' });
  }
  close(): void { this.readyState = 2; }                          // a dead line: the close never completes
  open(): void { this.readyState = 1; this.onopen?.(); }
  say(m: unknown): void { this.onmessage?.({ data: JSON.stringify(m) }); }
  drop(): void { this.readyState = 3; this.onclose?.({ code: 1006 }); }
  get pings(): number { return this.sent.filter((m) => m.t === 'ping').length; }
}

const socks = FakeSocket.all;
let net: Net;
let line: boolean[];
let visible: (state: 'visible' | 'hidden') => void;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('WebSocket', FakeSocket);
  localStorage.clear();
  socks.length = 0;
  line = [];
  let onChange = (): void => {};
  let state = 'visible';
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => state as DocumentVisibilityState);
  vi.spyOn(document, 'addEventListener').mockImplementation((_t: string, cb: unknown) => { onChange = cb as () => void; });
  vi.spyOn(window, 'addEventListener').mockImplementation(() => {});
  visible = (s) => { state = s; onChange(); };
  net = connect('test');
  net.onStatus((on) => line.push(on));
});
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('the heartbeat (32)', () => {
  it('pings every two seconds, and pong keeps the line without reaching a listener', () => {
    const heard = vi.fn();
    net.on('pong', heard);
    socks[0].open();
    vi.advanceTimersByTime(60_000);
    expect(socks).toHaveLength(1);
    expect(socks[0].pings).toBe(30);
    expect(heard).not.toHaveBeenCalled();
    expect(line).toEqual([true]);
  });

  it('takes any message for life', () => {
    socks[0].open();
    socks[0].answers = false;
    for (let i = 0; i < 10; i++) { vi.advanceTimersByTime(3_000); socks[0].say({ t: 'seats', seats: [] }); }
    expect(socks).toHaveLength(1);
  });

  it('hangs up on a silent open socket within seven seconds and dials again, deaf to the old one', () => {
    socks[0].open();
    vi.advanceTimersByTime(10_000);
    socks[0].answers = false;
    vi.advanceTimersByTime(3_000);
    expect(line).toEqual([true]);
    vi.advanceTimersByTime(4_000);
    expect(socks).toHaveLength(2);
    expect(line).toEqual([true, false]);
    socks[1].open();
    const heard = vi.fn();
    net.on('error', heard);
    socks[0].say({ t: 'error', message: 'late' });
    socks[0].drop();
    vi.advanceTimersByTime(10_000);
    expect(heard).not.toHaveBeenCalled();
    expect(socks).toHaveLength(2);
    expect(line).toEqual([true, false, true]);
  });

  it('gives up a dial that is stuck, and backs off between dials', () => {
    vi.advanceTimersByTime(4_000);
    expect(socks).toHaveLength(1);
    vi.advanceTimersByTime(2_000);
    expect(socks).toHaveLength(2);
    vi.advanceTimersByTime(60_000);
    expect(socks.length).toBeGreaterThan(6);
    expect(socks.length).toBeLessThan(12);        // at least five seconds each, and up to three between
    socks.at(-1)!.open();
    expect(line.at(-1)).toBe(true);
  });

  it('keeps to the back-off when dials are refused', () => {
    socks[0].open();
    socks[0].drop();
    for (let i = 0; i < 200; i++) { vi.advanceTimersByTime(100); if (socks.at(-1)!.readyState === 0) socks.at(-1)!.drop(); }
    expect(socks.length).toBeLessThan(12);        // 20 seconds: 0.25, 0.5, 1, 2, then every 3
  });

  it('raises no alarm when the look itself was late, and gives the line a full five seconds from there', () => {
    socks[0].open();
    vi.advanceTimersByTime(4_000);
    socks[0].answers = false;
    const before = socks[0].pings;
    vi.setSystemTime(Date.now() + 20_000);        // the page was busy: no timer ran
    vi.advanceTimersByTime(1_000);
    expect(socks[0].pings).toBe(before + 1);      // asked at once
    vi.advanceTimersByTime(4_000);
    expect(socks).toHaveLength(1);
    vi.advanceTimersByTime(2_000);
    expect(socks).toHaveLength(2);                // it was dead after all
  });

  it('raises no alarm in a hidden page, nor at once when it is shown again', () => {
    socks[0].open();
    socks[0].answers = false;
    visible('hidden');
    vi.advanceTimersByTime(2_500);
    const before = socks[0].pings;
    visible('visible');
    expect(socks[0].pings).toBe(before + 1);
    vi.advanceTimersByTime(4_000);
    expect(socks).toHaveLength(1);
    socks[0].answers = true;
    vi.advanceTimersByTime(20_000);
    expect(socks).toHaveLength(1);
    socks[0].answers = false;
    visible('hidden');
    vi.advanceTimersByTime(60_000);
    expect(socks).toHaveLength(1);
  });
});
