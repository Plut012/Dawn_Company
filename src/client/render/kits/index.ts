// Which visual kit a board is drawn with. `diorama` (26–29) is the game's kit; the older `lowpoly` is still there,
// asked for in the URL: `?kit=lowpoly`.

import type { VisualKit } from '../kit';
import { dioramaKit } from './diorama';
import { lowpolyKit } from './lowpoly';

export type KitId = 'lowpoly' | 'diorama';

/** The kit a URL's query asks for: `?kit=lowpoly`; anything else, or nothing, is `diorama`. */
export function kitFromUrl(search?: string): KitId {
  const query = search ?? (typeof location === 'undefined' ? '' : location.search);
  return new URLSearchParams(query).get('kit') === 'lowpoly' ? 'lowpoly' : 'diorama';
}

/** A new kit: one per board. */
export function makeKit(id: KitId): VisualKit {
  return id === 'diorama' ? dioramaKit() : lowpolyKit();
}
