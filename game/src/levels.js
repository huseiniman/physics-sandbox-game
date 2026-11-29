// TUMBLEYARD — level builders + challenge rules. All coordinates are in the
// 1280x720 logical world. Ground top is y=660.
import { makeBody } from './physics.js';
import { bodyProps } from './materials.js';

export const WORLD_W = 1280, WORLD_H = 720, GROUND_Y = 660;

export function ground(world, x, y, w, h) {
  const g = makeBody({ type: 'box', x, y, w, h, material: 'stone', static: true, color: '#5d7a4a' });
  g.label = 'ground';
  return world.add(g);
}
export function addBox(world, x, y, w, h, material, opts = {}) {
  const p = bodyProps(material);
  const b = makeBody({ type: 'box', x, y, w, h, material, ...p, ...opts });
  return world.add(b);
}
export function addBall(world, x, y, r, material, opts = {}) {
  const p = bodyProps(material);
  const b = makeBody({ type: 'circle', x, y, r, material, ...p, ...opts });
  return world.add(b);
}
export function addPlank(world, x, y, w, angle = 0) {
  const p = bodyProps('wood');
  const b = makeBody({ type: 'box', x, y, w, h: 14, material: 'wood', angle, ...p });
  return world.add(b);
}

function baseWalls(world) {
  ground(world, WORLD_W / 2, GROUND_Y + 30, WORLD_W, 60);
  // side walls (invisible-ish, keep things in)
  const l = makeBody({ type: 'box', x: -20, y: 360, w: 40, h: 720, material: 'stone', static: true });
  const r = makeBody({ type: 'box', x: WORLD_W + 20, y: 360, w: 40, h: 720, material: 'stone', static: true });
  world.add(l); world.add(r);
}

export function buildFreePlay(world) {
  baseWalls(world);
  // Pre-built tower (left)
  const mats = ['wood', 'stone', 'wood', 'metal'];
  for (let row = 0; row < 5; row++) {
    for (let i = 0; i < 3 - Math.min(row, 2); i++) {
      addBox(world, 180 + i * 62 - (row % 2) * 20, GROUND_Y - 25 - row * 52,
        58, 48, mats[(row + i) % mats.length]);
    }
  }
  // Seesaw (centre): plank pinned at its middle on a stone fulcrum
  addBox(world, 640, GROUND_Y - 20, 60, 40, 'stone');
  const seesaw = addPlank(world, 640, GROUND_Y - 55, 260, 0.08);
  world.pin(seesaw, 640, GROUND_Y - 55);
  addBall(world, 560, GROUND_Y - 120, 22, 'rubber');
  addBall(world, 720, GROUND_Y - 120, 22, 'rubber');
  // Domino row (right of centre)
  for (let i = 0; i < 8; i++) {
    addBox(world, 820 + i * 42, GROUND_Y - 35, 12, 70, 'wood');
  }
  addBall(world, 790, GROUND_Y - 60, 18, 'metal');
  // A wheel and glass panes resting ON the ground (panes dropped from
  // mid-air used to shatter on landing — impact > 420 px/s)
  addBall(world, 1080, GROUND_Y - 40, 38, 'rubber');
  addBox(world, 1140, GROUND_Y - 4, 90, 8, 'glass');
  addBox(world, 1230, GROUND_Y - 4, 90, 8, 'glass');
  return { name: 'Free Play', desc: 'Build, smash and experiment. No limits!' };
}

export const LEVELS = [
  {
    id: 'bridge', name: 'Bridge the Gap', icon: '🌉',
    desc: 'Span the chasm with planks and get the cart to the far side. Fewer planks = more stars.',
    parts: { plank: 6 },
    build(world) {
      ground(world, 300, GROUND_Y + 30, 600, 60);
      ground(world, 1010, GROUND_Y + 30, 540, 60);
      // Cart on the left edge (wheels are drawn on the cart itself — separate
      // wheel bodies wedged under the box used to explode the solver)
      const cart = addBox(world, 420, GROUND_Y - 30, 70, 44, 'metal');
      cart.label = 'cart';
  // Starter planks lying nearby (kept apart, and clear of the cart's
  // footprint — a spawn overlap there used to eject the cart)
  addPlank(world, 170, GROUND_Y - 8, 120, 0);
  addPlank(world, 300, GROUND_Y - 8, 120, 0);
      return { cart, startX: 420 };
    },
    check(world, s) {
      const cart = world.bodies.find(b => b.label === 'cart');
      if (!cart) return { done: false, progress: 0 };
      const crossed = cart.x > 980 && cart.y < GROUND_Y + 40;
      const used = 6 - (s.partsLeft.plank ?? 0);
      const stars = crossed ? (used <= 4 ? 3 : used <= 5 ? 2 : 1) : 0;
      return { done: crossed, stars, progress: Math.min(1, Math.max(0, (cart.x - 420) / 560)) };
    },
  },
  {
    id: 'tower', name: 'Tower Up', icon: '🗼',
    desc: 'Build a tower that reaches the flag line and stands for 5 seconds. 12 parts.',
    parts: { box: 8, plank: 4 },
    build(world) {
      baseWalls(world);
      // Flag line marker (visual only, drawn by renderer from state)
      return { flagY: 220, holdTimer: 0 };
    },
    check(world, s) {
      const tops = world.bodies.filter(b => !b.static && b.label !== 'ground');
      let highest = Infinity;
      for (const b of tops) {
        const top = b.type === 'circle' ? b.y - b.r : b.y - Math.max(b.w, b.h) / 2;
        if (top < highest) highest = top;
      }
      const reached = highest <= 220;
      return { done: false, stars: 0, progress: reached ? 1 : Math.min(1, Math.max(0, (GROUND_Y - highest) / (GROUND_Y - 220))), reached, highest };
    },
  },
  {
    id: 'knockdown', name: 'Knock It Down', icon: '💣',
    desc: 'Demolish the castle with 3 bombs. Score = how much of it falls off its platform.',
    parts: { bomb: 3 },
    build(world) {
      baseWalls(world);
      // Platform (static — the castle's base)
      const plat = addBox(world, 640, GROUND_Y - 15, 520, 30, 'stone', { static: true });
      // Castle: pyramid of blocks
      const start = [];
      const rows = [5, 4, 3, 2, 1];
      rows.forEach((n, row) => {
        for (let i = 0; i < n; i++) {
          const b = addBox(world, 640 + (i - (n - 1) / 2) * 62, GROUND_Y - 60 - row * 52,
            58, 48, row % 2 ? 'wood' : 'stone');
          start.push({ body: b, x: b.x, y: b.y });
        }
      });
      addBox(world, 640, GROUND_Y - 60 - 5 * 52, 120, 16, 'wood'); // roof
      return { start, total: start.length + 1 };
    },
    check(world, s) {
      if (!s.start) return { done: false, progress: 0, stars: 0 };
      let fallen = 0;
      for (const rec of s.start) {
        if (rec.body.dead) { fallen++; continue; }
        if (Math.hypot(rec.body.x - rec.x, rec.body.y - rec.y) > 90) fallen++;
      }
      const pct = fallen / s.start.length;
      const stars = pct >= 0.9 ? 3 : pct >= 0.6 ? 2 : pct >= 0.3 ? 1 : 0;
      return { done: pct >= 0.9, stars, progress: pct, pct };
    },
  },
  {
    id: 'bucket', name: 'Bucket Run', icon: '🪣',
    desc: 'Guide the ball into the bucket using ramps. You have 5 planks and 2 boxes.',
    parts: { plank: 5, box: 2 },
    build(world) {
      baseWalls(world);
      // Ball start platform (top-left, static — it floats in mid-air)
      addBox(world, 120, 220, 140, 20, 'stone', { static: true });
      const ball = addBall(world, 120, 180, 20, 'rubber');
      ball.label = 'runball';
      // Bucket (right, on the ground): U-shape of STATIC boxes — dynamic
      // boxes sunk into the ground would be ejected by the solver.
      addBox(world, 1060, GROUND_Y - 55, 16, 90, 'metal', { static: true });
      addBox(world, 1160, GROUND_Y - 55, 16, 90, 'metal', { static: true });
      addBox(world, 1110, GROUND_Y - 5, 116, 16, 'metal', { static: true });
      return { ball, bucket: { x0: 1068, x1: 1152, y: GROUND_Y - 20 } };
    },
    check(world, s) {
      const ball = world.bodies.find(b => b.label === 'runball');
      if (!ball) return { done: false, progress: 0, stars: 0 };
      const inBucket = ball.x > 1070 && ball.x < 1150 && ball.y > GROUND_Y - 90 && ball.y < GROUND_Y + 10;
      const used = (5 - (s.partsLeft.plank ?? 0)) + (2 - (s.partsLeft.box ?? 0));
      const stars = inBucket ? (used <= 3 ? 3 : used <= 5 ? 2 : 1) : 0;
      return { done: inBucket, stars, progress: inBucket ? 1 : Math.min(1, Math.max(0, (ball.x - 120) / 990)) };
    },
  },
];

export function buildLevel(world, id) {
  const lvl = LEVELS.find(l => l.id === id);
  if (!lvl) return null;
  const state = lvl.build(world);
  state.levelId = id;
  state.partsLeft = { ...(lvl.parts || {}) };
  return state;
}
