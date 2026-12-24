// @vitest-environment happy-dom
//
// (31) The play screen itself, mounted: real rules and content, real presses; only the WebGL board is stood in for.
// Each test asks what the player can *see*, which is what was lost when the lines moved into the drawer (30).

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAPS, mapFor } from '../../../content';
import { createMatch, orderOptions, viewFor } from '../../../rules';
import { key, label, neighbors, parseKey } from '../../../shared/hex';
import type { ClientMsg, ServerMsg } from '../../../shared/protocol';
import type { GameState, Hex, Order, Unit } from '../../../shared/types';
import type { App } from '../screen';

const board = vi.hoisted(() => ({ tap: null as null | ((hex: unknown, unit: unknown) => void), marks: [] as { kind: string }[] }));
vi.mock('../../render', () => ({
  START_SCALE: 28,
  createBoard: () => ({
    setView() {}, setMarks(m: { kind: string }[]) { board.marks = m; }, play: () => Promise.resolve(),
    onHexTap(cb: (hex: unknown, unit: unknown) => void) { board.tap = cb; }, focus() {}, resize() {}, dispose() {},
  }),
}));
vi.mock('../../render/kits', () => ({ makeKit: () => ({}), kitFromUrl: () => 'diorama' }));
vi.mock('../../render/kits/lowpoly', () => ({ loadKitFonts: () => Promise.resolve() }));

const { playScreen } = await import('./play');

const seats = [0, 1].map((seat) => ({ seat, name: ['Ann', 'Bob'][seat], connected: true, ready: false, out: false }));
const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

let state: GameState;
let unmount: () => void;
let sent: ClientMsg[];
let root: HTMLElement;
let setLine: (online: boolean) => void;
const heard = new Map<string, ((m: never) => void)[]>();

const say = async (m: ServerMsg) => { for (const cb of heard.get(m.t) ?? []) cb(m as never); await settle(); };
const q = <T extends HTMLElement>(sel: string): T | null => root.querySelector<T>(sel);
/** What stands over the board now, or null. */
const over = (): string | null => { const t = q('.play-toast')!; return t.hidden ? null : t.textContent; };
const rust = (): boolean => q('.play-toast')!.classList.contains('danger');
const chitOf = (kind: string) => q<HTMLButtonElement>(`.chit[data-kind="${kind}"]`)!;
const own = (type: string): Unit => state.units.find((u) => u.owner === 0 && u.type === type)!;
const pick = (u: Unit) => q<HTMLButtonElement>(`.play-pip[data-unit="${u.id}"]`)!.click();
const tap = (hex: Hex) => board.tap!(hex, state.units.find((u) => u.owner === 0 && key(u.pos) === key(hex)) ?? null);
const farHex = (): Hex => parseKey(Object.keys(state.map.cells).at(-1)!);

async function mount(scores = [0, 0], orders: Order[] | null = null): Promise<void> {
  state = { ...createMatch(mapFor(2) ?? Object.values(MAPS)[0], [
    { player: 0, units: ['rifleman', 'rifleman', 'engineer', 'gunner'] },
    { player: 1, units: ['rifleman', 'rifleman'] },
  ]), scores };
  sent = [];
  heard.clear();
  root = document.createElement('div');
  document.body.replaceChildren(root);
  const app = {
    seat: 0, host: true, go: () => {},
    data: { t: 'plan', view: viewFor(state, 0), seats, timer: null, orders, purchases: null },
    net: {
      send: (m: ClientMsg) => { sent.push(m); },
      on: (t: string, cb: (m: never) => void) => { heard.set(t, [...(heard.get(t) ?? []), cb]); return () => {}; },
      onStatus: (cb: (on: boolean) => void) => { setLine = cb; cb(true); },
    },
  } as unknown as App;
  unmount = playScreen.mount(root, app);
  await settle();
}

beforeEach(async () => { vi.useFakeTimers(); sessionStorage.clear(); await mount(); });
afterEach(() => { unmount(); vi.useRealTimers(); });

describe('the play screen tells the player what it knows', () => {
  it('starts a round quietly', () => {
    expect(over()).toBeNull();
    expect(q('.play-drawer')!.hidden).toBe(true);
  });

  it('answers a tap on a hex over the board, and again when it is tapped again', () => {
    const hex = farHex();
    tap(hex);
    expect(over()).toContain(`${label(hex)}: `);
    expect(rust()).toBe(false);
    vi.advanceTimersByTime(10_000);
    expect(over()).toBeNull();
    tap(hex);
    expect(over()).toContain(`${label(hex)}: `);
  });

  it('says how to aim, and warns when a hex is out of reach or not marked', () => {
    pick(own('rifleman'));
    chitOf('move').click();
    expect(over()).toMatch(/^Move, up to 2: tap a marked hex/);
    tap(farHex());
    expect(over()).toBe(`${label(farHex())} is out of reach for ${own('rifleman').name}.`);
    expect(rust()).toBe(true);
    pick(own('engineer'));
    chitOf('special').click();
    tap(farHex());
    expect(over()).toContain('is not a marked hex for build');
  });

  it('keeps the build question up, with the supply there is, until it is answered', async () => {
    unmount();
    await mount([6, 0]);
    const eng = own('engineer');
    pick(eng);
    chitOf('special').click();
    const target = parseKey(orderOptions(viewFor(state, 0), eng.id).special[0]);
    tap(target);
    vi.advanceTimersByTime(30_000);
    expect(over()).toContain(`what goes up at ${label(target)}?`);
    expect(over()).toContain('(6 left now)');
    const keys = [...root.querySelectorAll<HTMLButtonElement>('.play-work')];
    expect(keys.map((k) => k.disabled)).toEqual([false, expect.any(Boolean), true]);     // sandbags yes, a nest at 12 no
    keys[0].click();
    expect(over()).toContain('6 supply when it goes up');
  });

  it('says it at the far end of the board from the man in hand', () => {
    const u = own('gunner');
    pick(u);
    expect(over()).toContain(u.name);
    expect(q('.play-toast')!.classList.contains('low')).toBe(u.pos.r < state.map.rows / 2);
  });

  it('leaves the lines to the drawer while it is open', () => {
    tap(farHex());
    q<HTMLButtonElement>('.play-rail-key')!.click();
    expect(over()).toBeNull();
    expect(q('.play-strip')!.textContent).toContain(label(farHex()));
    q<HTMLButtonElement>('.play-rail-key')!.click();
    expect(over()).toBeNull();
  });

  it('tells the round over the board as it plays, and leaves the last word up into the next plan', async () => {
    const view = { ...viewFor(state, 0), round: 2, scores: [1, 1] };
    await say({ t: 'resolve', view, seats, timer: null, events: [
      { t: 'score', player: 0, objective: 'W', value: 1 }, { t: 'score', player: 1, objective: 'X', value: 1 },
    ] } as unknown as ServerMsg);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(q('.play-readouts .readout b')!.textContent).toBe(`2/${view.maxRounds}`);
    expect(over()).toBe('Supply: you +1, Bob +1.');
  });

  it('shows a rejected order', async () => {
    await say({ t: 'rejected', errors: [{ unit: own('gunner').id, reason: 'no such hex' }] } as ServerMsg);
    expect(over()).toBe(`${own('gunner').name}: rejected, no such hex.`);
    expect(rust()).toBe(true);
  });
});

describe('orders that need a second look', () => {
  it('holds the warning that a burst covers his own until it is ordered by a second tap', () => {
    const u = own('gunner');
    const near = state.units.filter((x) => x.owner === 0 && x !== u);
    const hex = orderOptions(viewFor(state, 0), u.id).fire.map(parseKey)
      .find((h) => near.some((x) => key(x.pos) === key(h) || neighbors(h).some((n) => key(n) === key(x.pos))))!;
    pick(u);
    chitOf('fire').click();
    tap(hex);
    vi.advanceTimersByTime(30_000);
    expect(over()).toContain(`Tap ${label(hex)} again to order it.`);
    expect(rust()).toBe(true);
    tap(hex);
    q<HTMLButtonElement>('.play .lever')!.click();
    expect(sent.at(-1)).toMatchObject({ t: 'orders', orders: [{ unit: u.id, kind: 'fire', target: hex }] });
  });

  it('buys a man back from his card, and sends it with the orders', async () => {
    const man = own('rifleman');
    const view = viewFor(state, 0);
    view.scores = [20, 0];
    view.units = view.units.map((u) => (u.id === man.id ? { ...u, status: 'down', returnRound: 5 } : u));
    await say({ t: 'plan', view, seats, timer: null, orders: null, purchases: null });
    q<HTMLButtonElement>('.play-rail-key')!.click();
    q<HTMLButtonElement>(`[data-buy="${man.id}"]`)!.click();
    expect(q('.play-strip')!.textContent).toMatch(/bought back for \d+ supply/);
    expect(Number(q('.play-rail-supply')!.textContent)).toBeLessThan(20);
    q<HTMLButtonElement>('.play .lever')!.click();
    expect(sent.at(-1)).toMatchObject({ t: 'orders', purchases: [{ kind: 'return', unit: man.id }] });
  });
});

describe('the tray', () => {
  it('names the selected man\'s trade, and says when he is pinned', async () => {
    pick(own('engineer'));
    expect(q('.play-who')!.textContent).toBe(`${own('engineer').name} · Engineer`);
    const view = viewFor(state, 0);
    view.units = view.units.map((u) => (u.id === own('gunner').id ? { ...u, status: 'pinned', pinnedRound: 1 } : u));
    await say({ t: 'plan', view, seats, timer: null, orders: null, purchases: null });
    pick(own('gunner'));
    expect(q('.play-who')!.textContent).toMatch(/ · Machine gunner · pinned$/);
  });
});

describe('Set (30)', () => {
  const step = (u: Unit): Hex => neighbors(u.pos).find((h) => orderOptions(viewFor(state, 0), u.id).move.includes(key(h))
    && !state.units.some((x) => key(x.pos) === key(h)))!;

  it.each(['the chit', 'Enter', 'the route\'s end'])('closes aiming by %s, and the order stands', (how) => {
    const u = state.units.filter((x) => x.owner === 0).find((x) => step(x))!;
    pick(u);
    chitOf('move').click();
    const to = step(u);
    tap(to);
    expect(chitOf('set')).not.toBeNull();
    if (how === 'the chit') chitOf('set').click();
    else if (how === 'Enter') window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    else tap(to);
    expect(chitOf('set')).toBeNull();
    expect(board.marks.some((m) => m.kind === 'path')).toBe(true);
    expect(over()).toContain(`Move ${label(to)}`);
    q<HTMLButtonElement>('.play .lever')!.click();
    expect(sent.at(-1)).toMatchObject({ t: 'orders', orders: [{ unit: u.id, kind: 'move', path: [to] }] });
  });

  it('takes a teammate\'s hex as a destination while aiming, and picks him after', () => {
    const [a, b] = state.units.filter((x) => x.owner === 0).flatMap((x) => state.units
      .filter((y) => y.owner === 0 && y !== x && neighbors(x.pos).some((h) => key(h) === key(y.pos))).map((y) => [x, y]))[0];
    pick(a);
    chitOf('move').click();
    tap(b.pos);
    expect(over()).toContain(`if ${b.name} has left it`);
    chitOf('set').click();
    tap(b.pos);
    expect(q('.play-pip.selected')!.dataset.unit).toBe(b.id);
  });
});

describe('back on the line (32)', () => {
  /** The server's `plan` for the round, with what it holds and whether the seat is ready there. */
  const back = async (orders: Order[] | null, ready = false, view = viewFor(state, 0)): Promise<void> => {
    await say({ t: 'plan', view, seats: seats.map((s) => (s.seat === 0 ? { ...s, ready } : s)), timer: 60_000, orders, purchases: null });
    vi.advanceTimersByTime(1_000);
  };
  const pull = () => q<HTMLButtonElement>('.play .lever')!.click();
  const ambush = (u: Unit): Order => ({ unit: u.id, kind: 'ambush' });
  const order = (u: Unit) => { pick(u); chitOf('ambush').click(); };
  const cut = () => { vi.advanceTimersByTime(1_000); setLine(false); sent.length = 0; };
  const types = () => sent.map((m) => m.t);

  it('keeps the newer draft over the older one the server holds, and sends it', async () => {
    order(own('gunner'));
    cut();
    order(own('rifleman'));
    setLine(true);
    await back([ambush(own('gunner'))]);
    expect(root.querySelectorAll('.play-pip.ordered')).toHaveLength(2);
    expect(sent).toEqual([{ t: 'draft', orders: expect.arrayContaining([ambush(own('gunner')), ambush(own('rifleman'))]), purchases: [] }]);
    expect(q('.play-readouts')!.textContent).toContain('0:59');
  });

  it('keeps an order taken back taken back', async () => {
    order(own('gunner'));
    cut();
    chitOf('hold').click();
    setLine(true);
    await back([ambush(own('gunner'))]);
    expect(q('.play-pip.ordered')).toBeNull();
    expect(sent).toEqual([{ t: 'draft', orders: [], purchases: [] }]);
  });

  it('keeps a buy-back the server never heard of', async () => {
    const man = own('rifleman');
    const view = viewFor(state, 0);
    view.scores = [20, 0];
    view.units = view.units.map((u) => (u.id === man.id ? { ...u, status: 'down', returnRound: 5 } : u));
    await back(null, false, view);
    cut();
    q<HTMLButtonElement>('.play-rail-key')!.click();
    q<HTMLButtonElement>(`[data-buy="${man.id}"]`)!.click();
    setLine(true);
    await back(null, false, view);
    expect(sent).toEqual([{ t: 'draft', orders: [], purchases: [{ kind: 'return', unit: man.id }] }]);
  });

  it('leaves the man in hand and a half-made aim alone', async () => {
    const u = own('engineer');
    pick(u);
    chitOf('move').click();
    cut();
    setLine(true);
    await back(null);
    expect(q('.play-pip.selected')!.dataset.unit).toBe(u.id);
    expect(chitOf('set')).not.toBeNull();
    expect(board.marks.some((m) => m.kind === 'options')).toBe(true);
  });

  it('lever down here, up there: sends the orders', async () => {
    order(own('gunner'));
    cut();
    pull();
    setLine(true);
    await back([ambush(own('gunner'))], false);
    expect(sent).toEqual([{ t: 'orders', orders: [ambush(own('gunner'))], purchases: [] }]);
    expect(q('.play .lever')!.getAttribute('aria-checked')).toBe('true');
  });

  it('lever up here, down there: takes it back, then sends the draft', async () => {
    order(own('gunner'));
    pull();
    cut();
    pull();
    order(own('rifleman'));
    setLine(true);
    await back([ambush(own('gunner'))], true);
    expect(types()).toEqual(['recall', 'draft']);
    expect(sent[1]).toMatchObject({ orders: expect.arrayContaining([ambush(own('rifleman'))]) });
    expect(q('.play .lever')!.getAttribute('aria-checked')).toBe('false');
  });

  it('lever down in both, but the orders changed under it: the server gets the new ones', async () => {
    order(own('gunner'));
    pull();
    cut();
    pull();
    order(own('rifleman'));
    pull();
    setLine(true);
    await back([ambush(own('gunner'))], true);
    expect(types()).toEqual(['orders']);
    expect(sent[0]).toMatchObject({ orders: expect.arrayContaining([ambush(own('rifleman'))]) });
  });

  it('starts another round as the server has it, and sends it nothing from the round that passed', async () => {
    order(own('gunner'));
    cut();
    order(own('rifleman'));
    setLine(true);
    order(state.units.filter((u) => u.owner === 0 && u.type === 'rifleman')[1]);     // the line is up, but which round it is has not been said yet
    pull();
    vi.advanceTimersByTime(1_000);
    await back([ambush(own('gunner'))], false, { ...viewFor(state, 0), round: 2 });
    expect(sent).toEqual([]);
    expect(root.querySelectorAll('.play-pip.ordered')).toHaveLength(1);
    expect(q('.play .lever')!.getAttribute('aria-checked')).toBe('false');
  });

  it('says the signal is lost, over an old answer, and stops saying so when it is back', async () => {
    tap(farHex());
    cut();
    expect(over()).toMatch(/^Signal lost/);
    setLine(true);
    expect(over()).not.toMatch(/Signal lost/);
    await back(null);
    expect(over()).not.toMatch(/Signal lost/);
  });

  it('a fresh screen takes what the server holds, over its own saved draft', async () => {
    const held = [ambush(own('gunner'))];
    order(own('rifleman'));
    unmount();
    await mount([0, 0], held);
    vi.advanceTimersByTime(1_000);
    expect(q('.play-pip.ordered')!.dataset.unit).toBe(own('gunner').id);
    expect(root.querySelectorAll('.play-pip.ordered')).toHaveLength(1);
    expect(sent).toEqual([]);
  });
});
