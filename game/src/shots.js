// TUMBLEYARD — deterministic staged demo scenes for screenshots (?shot=1..4).
// LESSON LEARNED: under --virtual-time-budget the headless shell runs an
// unpredictable number of rAF frames, so a scene must already look right at
// ~0.1 s of sim time. Each shot is therefore a STATIC tableau (pinned
// pieces, pre-scattered debris) that reads as mid-action from the first
// frame; timed explosions are kept only as a bonus if more sim time runs.
// NOTE: always re-read game.world AFTER setMode — setMode replaces the
// world, so a reference captured before it points at a discarded world.
import { addBox, addBall, addPlank, ground, GROUND_Y } from './levels.js';
import { makeBody } from './physics.js';
import { bodyProps } from './materials.js';

function tumble(world, body, x, y, angle) {
  body.x = x; body.y = y; body.angle = angle;
  body.vx = 0; body.vy = 0; body.angVel = 0;
}

export function applyShot(game, shot) {
  game.setMode('free', true);
  if (shot === 1) {
    // Cart mid-crossing on a raised plank bridge over the chasm. The bridge
    // is pinned and raised so the gap reads clearly; the cart rests on it.
    game.setMode('bridge', true);
    const world = game.world;
    const bridgeY = GROUND_Y - 70; // 590: planks float above the chasm
    for (let i = 0; i < 4; i++) {
      const p = addPlank(world, 610 + i * 52, bridgeY, 130, 0);
      world.pin(p, p.x, p.y);
    }
    const cart = world.bodies.find(b => b.label === 'cart');
    if (cart) {
      cart.x = 672; cart.y = bridgeY - 29; cart.vx = 0; cart.vy = 0;
      cart.friction = 0.05;
    }
    game.shotAction = { at: 99, done: false, fn: () => {} };
  } else if (shot === 2) {
    // Tower mid-collapse: lower rows standing, upper rows already toppled
    // into a debris pile at the base, bomb perched on the ruin.
    const world = game.world;
    for (let row = 0; row < 6; row++) {
      for (let i = 0; i < 3; i++) {
        addBox(world, 400 + (i - 1) * 64, GROUND_Y - 25 - row * 52, 60, 48, row % 2 ? 'wood' : 'stone');
      }
    }
    // Topple the top two rows into a scattered pile at the base.
    const tops = world.bodies.filter(b => !b.static && b.y < GROUND_Y - 200 && Math.abs(b.x - 400) < 120);
    const pile = [
      [300, GROUND_Y - 24, 0.5], [340, GROUND_Y - 24, -0.3], [490, GROUND_Y - 24, 0.9],
      [520, GROUND_Y - 24, -0.6], [315, GROUND_Y - 70, 1.2], [505, GROUND_Y - 70, -1.1],
    ];
    tops.forEach((b, i) => { const p = pile[i % pile.length]; tumble(world, b, p[0], p[1], p[2]); });
    const bomb = addBall(world, 400, GROUND_Y - 25 - 3 * 52 - 40, 20, 'bomb', { bomb: true, fuse: 0 });
    bomb.label = 'shotbomb';
    game.shotAction = {
      at: 1.2, done: false,
      fn: () => { world.explode(400, GROUND_Y - 300, 200, 900); game.shake(14); },
    };
  } else if (shot === 3) {
    // Castle demolition: left half already knocked down onto the platform,
    // right half still standing, bombs in place.
    game.setMode('knockdown', true);
    const world = game.world;
    const start = game.levelState.start || [];
    const fallen = [
      [430, GROUND_Y - 40, 0.7], [480, GROUND_Y - 30, -0.4], [540, GROUND_Y - 55, 1.3],
      [400, GROUND_Y - 90, -1.0], [560, GROUND_Y - 28, 0.2], [880, GROUND_Y - 30, -0.8],
    ];
    start.slice(0, 6).forEach((rec, i) => {
      const p = fallen[i % fallen.length];
      tumble(world, rec.body, p[0], p[1], p[2]);
    });
    addBall(world, 470, GROUND_Y - 60, 20, 'bomb', { bomb: true, fuse: 0 });
    addBall(world, 830, GROUND_Y - 120, 20, 'bomb', { bomb: true, fuse: 0 });
    game.shotAction = {
      at: 0.9, done: false,
      fn: () => {
        world.explode(480, GROUND_Y - 180, 190, 950);
        world.explode(820, GROUND_Y - 220, 190, 950);
        game.shake(16);
      },
    };
  } else if (shot === 4) {
    // Tall tower reaching past the flag line + pinned bucket-run ramps.
    // Tapered pyramid (3-2-1) so it stands on its own.
    game.setMode('tower', true);
    const world = game.world;
    const widths = [3, 3, 2, 2, 2, 2, 1, 1, 1];
    widths.forEach((n, row) => {
      for (let i = 0; i < n; i++) {
        addBox(world, 420 + (i - (n - 1) / 2) * 62,
          GROUND_Y - 25 - row * 52, 58, 48, row % 2 ? 'wood' : 'metal');
      }
    });
    addBall(world, 420, GROUND_Y - 25 - 9 * 52 - 12, 18, 'rubber');
    // Ramps pinned so they hold their angle for the capture
    const r1 = addPlank(world, 900, 420, 220, 0.5);
    world.pin(r1, r1.x, r1.y);
    const r2 = addPlank(world, 1080, 520, 220, -0.4);
    world.pin(r2, r2.x, r2.y);
    addBall(world, 845, 372, 20, 'rubber');
    game.shotAction = { at: 99, done: false, fn: () => {} };
  }
}
