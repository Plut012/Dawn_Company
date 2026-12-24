// The diorama's works (31): what an engineer puts up, in the same sacking, timber and steel as everything else.
//
// A man in a work stands on his base (0.64 to its rim) and is often dug in (a round ring of bags at 0.72), and
// the work must still be seen with both there. So a work follows the hex, not the man: its parapet runs along
// the hex's own edges, outside his ring and higher than it, and a six-sided wall is not taken for a round hole.
// - sandbags: a breastwork, three courses, along the two southern edges and turned a little way up the sides;
// - nest: the same round all six, open at the north-west where the crew goes in, with a log roof over the back;
// - wire: three belts of coiled barbed wire on pickets, and the map's own sign for it (crosses on a line) drawn
//   on the ground, since wire this thin is lost at the board's opening scale.
// Sight lines, as for the houses (a thing y high hides the ground 0.7 y to its north): the front parapet hides
// neither the man's mark nor his base's front, and the roof stops short of the mark of a man in the hex behind.
// The ground is trodden earth. One opaque geometry each, one draw call, wholly covered by the board's veil.

import * as THREE from 'three';
import type { Hex } from '../../../../shared/types';
import { label } from '../../../../shared/hex';
import { TOKENS, layFlat, text } from '../lowpoly/parts';
import type { Look } from './look';
import { hexStream } from './noise';
import { Sculpt, v } from './sculpt';
import { LEVEL, groundTile, levelOf } from './tiles';

const BURLAP = ['#b8a67c', '#a8966c', '#c4b48c', '#9c8d68'];
const LOG = ['#6b5540', '#5c4936', '#77604a'];
const STEEL = '#8b8a86';
const RUSTED = '#7d5f4c';

const RIM = 0.9;            // the parapet's line: a hex of this circumradius, inside the grid
const COURSE = 0.075;       // a course of bags
const BAG = 0.21;           // a bag's length along the wall
const TUFTS = 14;           // what grass is left

type Rnd = () => number;
const pickOf = (rnd: Rnd, from: string[]): string => from[Math.floor(rnd() * from.length)];
/** Corner i of a hex of radius r, corner 0 to the south, then counter-clockwise seen from above (east, north, west). */
const corner = (i: number, r: number): THREE.Vector3 => v(r * Math.sin((i * Math.PI) / 3), 0, r * Math.cos((i * Math.PI) / 3));

/** Bags laid from a to b, `courses` high; each course breaks joint with the one below and is drawn in at its ends. */
function parapet(s: Sculpt, rnd: Rnd, a: THREE.Vector3, b: THREE.Vector3, courses: number): void {
  const along = b.clone().sub(a);
  const yaw = Math.atan2(-along.z, along.x);
  const n = Math.max(1, Math.round(along.length() / BAG));
  for (let c = 0; c < courses; c++) {
    const count = c % 2 === 0 ? n : Math.max(1, n - 1);
    for (let i = 0; i < count; i++) {
      const t = (i + (c % 2 === 0 ? 0.5 : 1)) / n;
      const shade = 0.82 + rnd() * 0.3;
      const g = new THREE.SphereGeometry(1, 8, 6).scale(BAG * 0.56, COURSE * 0.62, 0.075)
        .rotateY(yaw + (rnd() - 0.5) * 0.2)
        .translate(a.x + along.x * t, COURSE * (c + 0.5), a.z + along.z * t);
      s.add(g, pickOf(rnd, BURLAP), 1, 0, () => shade);
    }
  }
}

/** The part of the hex's edge from corner i to corner i + 1 between fractions t0 and t1. */
function edge(i: number, t0 = 0, t1 = 1): [THREE.Vector3, THREE.Vector3] {
  const a = corner(i, RIM);
  const b = corner(i + 1, RIM);
  return [a.clone().lerp(b, t0), a.clone().lerp(b, t1)];
}

function sandbags(s: Sculpt, rnd: Rnd): void {
  parapet(s, rnd, ...edge(0), 3);
  parapet(s, rnd, ...edge(5), 3);
  parapet(s, rnd, ...edge(1, 0, 0.5), 2);
  parapet(s, rnd, ...edge(4, 0.5, 1), 2);
}

const ROOF_Y = 0.4;
function nest(s: Sculpt, rnd: Rnd): void {
  for (const i of [0, 1, 4, 5]) parapet(s, rnd, ...edge(i), 3);
  parapet(s, rnd, ...edge(2), 4);                    // north-east; the north-west side is the way in
  parapet(s, rnd, ...edge(3, 0.65, 1), 4);
  // The roof: logs from side to side over the back, on two bearers and four posts.
  for (const x of [-0.5, 0.5]) {
    s.limb(v(x, ROOF_Y - 0.035, -0.4), v(x, ROOF_Y - 0.035, -0.72), 0.03, 0.03, pickOf(rnd, LOG), 0.95, 0, false);
    for (const z of [-0.42, -0.68]) s.limb(v(x, 0, z), v(x, ROOF_Y - 0.03, z), 0.03, 0.028, pickOf(rnd, LOG), 0.95, 0, false);
  }
  for (let i = 0; i < 6; i++) {
    const z = -0.38 - i * 0.068;
    const half = Math.min(0.64, (1 + z) * Math.sqrt(3) - 0.02) - rnd() * 0.04;      // inside the hex's north corner
    s.limb(v(-half, ROOF_Y, z), v(half, ROOF_Y + (rnd() - 0.5) * 0.012, z), 0.036, 0.034, pickOf(rnd, LOG), 0.95);
  }
}

/** Where the belts of wire lie, north to south. */
export const BELTS = [-0.36, 0.06, 0.46];
function wire(s: Sculpt, rnd: Rnd): void {
  for (const z of BELTS) {
    const half = Math.min(0.78, (1 - Math.abs(z)) * Math.sqrt(3) - 0.06);
    const turns = Math.round(half * 2 / 0.13);
    const phase = rnd() * Math.PI * 2;
    const coil = Array.from({ length: turns * 9 + 1 }, (_, i) => {
      const t = i / (turns * 9);
      const a = phase + t * turns * Math.PI * 2;
      return v(-half + t * half * 2, 0.115 + Math.sin(a) * 0.11, z + Math.cos(a) * 0.1);
    });
    for (let i = 0; i + 1 < coil.length; i++) s.limb(coil[i], coil[i + 1], 0.0085, 0.0085, i % 7 === 0 ? RUSTED : STEEL, 0.5, 0.5, false);
    for (const x of [-half, 0, half]) {
      const lean = (rnd() - 0.5) * 0.05;
      s.limb(v(x, 0, z), v(x + lean, 0.3, z), 0.017, 0.014, RUSTED, 0.7, 0.3, false);
    }
  }
}

// The map's sign for wire: a line with crosses on it, in paper, flat on the ground between the belts.
let signGeo: THREE.BufferGeometry | null = null;
function sign(): THREE.BufferGeometry {
  if (signGeo) return signGeo;
  const shapes: THREE.Shape[] = [];
  const bar = (x: number, z: number, length: number, turn: number) => {
    const [c, sn] = [Math.cos(turn), Math.sin(turn)];
    const at = (u: number, w: number): [number, number] => [x + u * c - w * sn, z + u * sn + w * c];
    const shape = new THREE.Shape();
    shape.moveTo(...at(-length / 2, -0.016)).lineTo(...at(length / 2, -0.016)).lineTo(...at(length / 2, 0.016)).lineTo(...at(-length / 2, 0.016));
    shapes.push(shape);
  };
  bar(0, 0, 1.3, 0);
  for (const x of [-0.44, 0, 0.44]) for (const turn of [Math.PI / 4, -Math.PI / 4]) bar(x, 0, 0.26, turn);
  signGeo = layFlat(new THREE.ShapeGeometry(shapes));
  return signGeo;
}

const MAKE: Record<string, (s: Sculpt, rnd: Rnd) => void> = { sandbags, wire, nest };

/** Has this kit a work of this name? */
export const isWork = (terrain: string): boolean => Object.hasOwn(MAKE, terrain);

/** A hex with a work on it, at a level. */
export function workTile(look: Look, terrain: string, elevation: number, hex: Hex): THREE.Object3D {
  const top = levelOf(elevation) * LEVEL;
  // The nest's roof is where its label would lie on the ground: it is stencilled on the roof, as a house's is.
  const tile = groundTile(look, elevation, hex, 'yard', TUFTS, terrain === 'nest' ? null : -0.7);
  const s = new Sculpt();
  MAKE[terrain](s, hexStream(hex));
  const work = new THREE.Mesh(s.build(), look.paint);
  work.position.y = top;
  work.castShadow = true;
  work.receiveShadow = true;
  work.name = 'work';
  tile.add(work);
  if (terrain === 'wire') {
    const drawn = new THREE.Mesh(sign(), look.drawn(TOKENS.paper, 0.45));
    drawn.position.set(0, top + 0.01, 0.26);
    drawn.name = 'sign';
    tile.add(drawn);
  }
  if (terrain === 'nest') {
    const name = text(label(hex), 0.36, TOKENS.paper, 0.8);
    if (name) {
      layFlat(name.geometry);
      (name.material as THREE.Material).toneMapped = false;
      name.position.set(0, top + ROOF_Y + 0.05, -0.56);
      tile.add(name);
    }
  }
  return tile;
}
