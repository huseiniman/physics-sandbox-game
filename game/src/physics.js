// TUMBLEYARD — custom 2D rigid-body physics, written from scratch.
// Circles + oriented boxes, SAT collisions, sequential impulses, joints.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function randRange(rng, lo, hi) { return lo + rng() * (hi - lo); }

let _nextId = 1;
export function makeBody(opts) {
  const b = {
    id: _nextId++,
    type: opts.type || 'circle', // 'circle' | 'box'
    x: opts.x || 0, y: opts.y || 0,
    vx: 0, vy: 0, angle: opts.angle || 0, angVel: 0,
    r: opts.r || 16,           // circle radius
    w: opts.w || 32, h: opts.h || 32, // box size
    material: opts.material || 'wood',
    density: opts.density ?? 1,
    restitution: opts.restitution ?? 0.2,
    friction: opts.friction ?? 0.5,
    static: !!opts.static,
    pinned: null,              // {x,y} world point or null
    hp: opts.hp ?? Infinity,   // breakable threshold bookkeeping
    breakable: !!opts.breakable,
    breakImpulse: opts.breakImpulse ?? 900,
    bomb: !!opts.bomb,
    fuse: opts.fuse ?? 0,
    dead: false,
    sleep: 0,
    color: opts.color || null,
    label: opts.label || null,
    userData: opts.userData || {},
  };
  if (b.type === 'circle') {
    b.mass = Math.PI * b.r * b.r * b.density * 0.001;
    b.inertia = 0.5 * b.mass * b.r * b.r;
  } else {
    b.mass = b.w * b.h * b.density * 0.001;
    b.inertia = b.mass * (b.w * b.w + b.h * b.h) / 12;
  }
  if (b.static) { b.mass = 0; b.inertia = 0; }
  b.invMass = b.mass > 0 ? 1 / b.mass : 0;
  b.invInertia = b.inertia > 0 ? 1 / b.inertia : 0;
  return b;
}

export function boxVerts(b) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  const hw = b.w / 2, hh = b.h / 2;
  const pts = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
  return pts.map(([px, py]) => ({ x: b.x + px * c - py * s, y: b.y + px * s + py * c }));
}
export function boxAxes(b) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  return [{ x: c, y: s }, { x: -s, y: c }];
}
function projectVerts(verts, ax) {
  let mn = Infinity, mx = -Infinity;
  for (const v of verts) { const d = v.x * ax.x + v.y * ax.y; if (d < mn) mn = d; if (d > mx) mx = d; }
  return [mn, mx];
}
function closestPointOnBox(b, px, py) {
  const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
  const dx = px - b.x, dy = py - b.y;
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  const qx = clamp(lx, -b.w / 2, b.w / 2), qy = clamp(ly, -b.h / 2, b.h / 2);
  const wc = Math.cos(b.angle), ws = Math.sin(b.angle);
  return { x: b.x + qx * wc - qy * ws, y: b.y + qx * ws + qy * wc, local: [lx, ly] };
}

export class World {
  constructor(opts = {}) {
    this.gravity = opts.gravity ?? 900; // px/s^2
    this.bodies = [];
    this.joints = [];      // {kind:'distance', a, b, ax, ay, bx, by, rest, stiff}
    this.particles = [];   // {x,y,vx,vy,life,maxLife,size,color,grav}
    this.events = [];      // {kind:'impact'|'break'|'explode'|'shatter', x,y,impulse,...}
    this.time = 0;
    this.rng = mulberry32(opts.seed ?? 1337);
    this.maxImpact = 0;
  }
  add(body) { this.bodies.push(body); return body; }
  remove(body) { body.dead = true; }
  addDistanceJoint(a, b, ax, ay, bx, by, rest) {
    const j = { kind: 'distance', a, b, ax, ay, bx, by, rest: rest ?? 0, stiff: 1 };
    this.joints.push(j); return j;
  }
  pin(body, x, y) { body.pinned = { x, y }; }
  unpin(body) { body.pinned = null; }

  explode(x, y, radius, power) {
    this.events.push({ kind: 'explode', x, y, impulse: power });
    for (let i = 0; i < 26; i++) {
      const a = this.rng() * Math.PI * 2, sp = randRange(this.rng, 60, 420);
      this.spawnParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp - 80,
        randRange(this.rng, 0.3, 0.8), randRange(this.rng, 3, 7),
        ['#ff9d00', '#ff5a00', '#ffd23e', '#888'][i % 4], 300);
    }
    for (let i = 0; i < 14; i++) {
      const a = this.rng() * Math.PI * 2, sp = randRange(this.rng, 20, 160);
      this.spawnParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp - 40,
        randRange(this.rng, 0.6, 1.4), randRange(this.rng, 6, 12), '#555', 120);
    }
    for (const b of this.bodies) {
      if (b.static || b.invMass === 0) continue;
      const dx = b.x - x, dy = b.y - y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < radius) {
        const f = (1 - d / radius) * power;
        // f is an impulse (mass * speed): velocity change is f * invMass.
        // (An earlier draft multiplied by 60 here and blasted bodies clean
        // through the floor at ~20000 px/s.)
        b.vx += (dx / d) * f * b.invMass;
        b.vy += (dy / d) * f * b.invMass - 120;
        b.angVel += (this.rng() - 0.5) * 8;
        if (b.breakable && f > b.breakImpulse * 0.4) this.breakBody(b);
        else if (b.material === 'glass' && f > 120) this.shatter(b);
      }
    }
  }
  spawnParticle(x, y, vx, vy, life, size, color, grav) {
    this.particles.push({ x, y, vx, vy, life, maxLife: life, size, color, grav: grav ?? 500 });
  }
  burstDust(x, y, n, color) {
    for (let i = 0; i < n; i++) {
      const a = this.rng() * Math.PI * 2, sp = randRange(this.rng, 20, 140);
      this.spawnParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp,
        randRange(this.rng, 0.25, 0.6), randRange(this.rng, 2, 5), color || '#cbb98a', 400);
    }
  }
  breakBody(b) {
    if (b.dead || !b.breakable) return;
    b.dead = true;
    this.events.push({ kind: 'break', x: b.x, y: b.y, impulse: b.breakImpulse });
    this.burstDust(b.x, b.y, 10, '#b08954');
    // Split a box into two halves along its long axis; a circle becomes 3 debris chunks.
    if (b.type === 'box') {
      const long = b.w >= b.h;
      const nw = long ? b.w / 2 : b.w, nh = long ? b.h : b.h / 2;
      const off = long ? b.w / 4 : b.h / 4;
      const c = Math.cos(b.angle), s = Math.sin(b.angle);
      for (const sgn of [-1, 1]) {
        const ox = long ? c * off * sgn : -s * off * sgn;
        const oy = long ? s * off * sgn : c * off * sgn;
        const half = makeBody({
          type: 'box', x: b.x + ox, y: b.y + oy, angle: b.angle,
          w: nw, h: nh, material: 'wood', density: b.density,
          restitution: 0.15, friction: 0.6, breakable: false, hp: Infinity,
        });
        half.vx = b.vx + (this.rng() - 0.5) * 120; half.vy = b.vy - 40;
        half.angVel = b.angVel + (this.rng() - 0.5) * 6;
        this.add(half);
      }
    } else {
      for (let i = 0; i < 3; i++) {
        const chunk = makeBody({
          type: 'circle', x: b.x + randRange(this.rng, -8, 8), y: b.y + randRange(this.rng, -8, 8),
          r: Math.max(4, b.r / 2.2), material: 'wood', density: b.density,
          restitution: 0.2, friction: 0.6,
        });
        chunk.vx = b.vx + randRange(this.rng, -140, 140); chunk.vy = b.vy - 60;
        this.add(chunk);
      }
    }
  }
  shatter(b) {
    if (b.dead) return;
    b.dead = true;
    this.events.push({ kind: 'shatter', x: b.x, y: b.y, impulse: 300 });
    for (let i = 0; i < 12; i++) {
      const a = this.rng() * Math.PI * 2, sp = randRange(this.rng, 40, 220);
      this.spawnParticle(b.x, b.y, Math.cos(a) * sp, Math.sin(a) * sp,
        randRange(this.rng, 0.4, 0.9), randRange(this.rng, 2, 4), '#bfe8ff', 600);
    }
  }

  step(dt) {
    this.time += dt;
    const g = this.gravity;
    for (const b of this.bodies) {
      if (b.dead || b.static) continue;
      if (b.pinned) { b.x = b.pinned.x; b.y = b.pinned.y; b.vx = 0; b.vy = 0; b.angVel = 0; continue; }
      b.vy += g * dt;
      b.vx *= 0.999; b.vy *= 0.9995; b.angVel *= 0.995;
      b.x += b.vx * dt; b.y += b.vy * dt; b.angle += b.angVel * dt;
      if (b.bomb && b.fuse > 0) {
        b.fuse -= dt;
        if (b.fuse <= 0) { this.explode(b.x, b.y, 170, 900); b.dead = true; }
      }
    }
    // Joints (distance) — position projection, a few passes.
    for (let it = 0; it < 3; it++) {
      for (const j of this.joints) {
        if (j.a.dead || j.b.dead) continue;
        const ax = j.a.x + (j.ax || 0), ay = j.a.y + (j.ay || 0);
        const bx = j.b.x + (j.bx || 0), by = j.b.y + (j.by || 0);
        const dx = bx - ax, dy = by - ay;
        const d = Math.hypot(dx, dy) || 0.0001;
        const diff = (d - j.rest) / d;
        const wa = j.a.invMass, wb = j.b.invMass, wsum = wa + wb;
        if (wsum === 0) continue;
        const corr = diff * 0.5 * j.stiff;
        if (wa > 0) { j.a.x += dx * corr * (wa / wsum); j.a.y += dy * corr * (wa / wsum); }
        if (wb > 0) { j.b.x -= dx * corr * (wb / wsum); j.b.y -= dy * corr * (wb / wsum); }
      }
    }
    // Collisions
    const contacts = [];
    const bs = this.bodies;
    for (let i = 0; i < bs.length; i++) {
      const A = bs[i]; if (A.dead) continue;
      for (let k = i + 1; k < bs.length; k++) {
        const B = bs[k]; if (B.dead) continue;
        if (A.static && B.static) continue;
        if (A.invMass === 0 && B.invMass === 0) continue;
        const c = this.collide(A, B);
        if (c) contacts.push(c);
      }
    }
    // Sequential impulses
    for (let it = 0; it < 10; it++) {
      for (const c of contacts) this.solveContact(c);
    }
    // Baumgarte positional correction + impact events
    for (const c of contacts) {
      const { A, B, nx, ny, pen, px, py } = c;
      const totalInv = A.invMass + B.invMass;
      if (totalInv === 0) continue;
      const percent = 0.6, slop = 0.5;
      const corr = Math.max(pen - slop, 0) / totalInv * percent;
      if (A.invMass > 0) { A.x -= nx * corr * A.invMass; A.y -= ny * corr * A.invMass; }
      if (B.invMass > 0) { B.x += nx * corr * B.invMass; B.y += ny * corr * B.invMass; }
      if (c.impact > 60) {
        this.maxImpact = Math.max(this.maxImpact, c.impact);
        if (c.impact > 260 && this.events.filter(e => e.kind === 'impact').length < 6) {
          this.events.push({ kind: 'impact', x: px, y: py, impulse: c.impact });
        }
        // Break / shatter on hard hits
        for (const b of [A, B]) {
          if (!b.dead && b.breakable && c.impact > b.breakImpulse) this.breakBody(b);
          else if (!b.dead && b.material === 'glass' && c.impact > 420) this.shatter(b);
          else if (!b.dead && b.bomb && c.impact > 380) { this.explode(b.x, b.y, 170, 900); b.dead = true; }
        }
      }
    }
    // Cleanup dead bodies + joints, update particles
    this.bodies = this.bodies.filter(b => !b.dead);
    this.joints = this.joints.filter(j => !j.a.dead && !j.b.dead);
    for (const p of this.particles) {
      p.life -= dt; p.vy += p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    }
    this.particles = this.particles.filter(p => p.life > 0);
  }

  collide(A, B) {
    if (A.type === 'circle' && B.type === 'circle') return this.circleCircle(A, B);
    if (A.type === 'circle' && B.type === 'box') { const c = this.circleBox(A, B); if (c) { c.A = B; c.B = A; c.nx = -c.nx; c.ny = -c.ny; return c; } return null; }
    if (A.type === 'box' && B.type === 'circle') return this.circleBox(B, A);
    return this.boxBox(A, B);
  }
  circleCircle(A, B) {
    const dx = B.x - A.x, dy = B.y - A.y;
    const d2 = dx * dx + dy * dy, rsum = A.r + B.r;
    if (d2 >= rsum * rsum || d2 === 0) return null;
    const d = Math.sqrt(d2);
    return { A, B, nx: dx / d, ny: dy / d, pen: rsum - d, px: A.x + dx * 0.5, py: A.y + dy * 0.5, impact: 0, jn: 0, jt: 0 };
  }
  circleBox(C, Bx) {
    const cp = closestPointOnBox(Bx, C.x, C.y);
    const dx = C.x - cp.x, dy = C.y - cp.y;
    const d2 = dx * dx + dy * dy;
    if (d2 >= C.r * C.r) return null;
    let nx, ny, pen, px, py;
    if (d2 > 0.0001) {
      const d = Math.sqrt(d2); nx = dx / d; ny = dy / d; pen = C.r - d; px = cp.x; py = cp.y;
    } else {
      // Circle centre inside box: push out along smallest penetration axis.
      const axes = boxAxes(Bx);
      const lx = cp.local[0], ly = cp.local[1];
      const pxPen = Bx.w / 2 - Math.abs(lx), pyPen = Bx.h / 2 - Math.abs(ly);
      if (pxPen < pyPen) { const s = lx >= 0 ? 1 : -1; nx = axes[0].x * s; ny = axes[0].y * s; pen = pxPen + C.r; }
      else { const s = ly >= 0 ? 1 : -1; nx = axes[1].x * s; ny = axes[1].y * s; pen = pyPen + C.r; }
      px = C.x; py = C.y;
    }
    return { A: Bx, B: C, nx, ny, pen, px, py, impact: 0, jn: 0, jt: 0 };
  }
  boxBox(A, B) {
    const va = boxVerts(A), vb = boxVerts(B);
    const axes = [...boxAxes(A), ...boxAxes(B)];
    let minOverlap = Infinity, bestAx = null;
    for (const ax of axes) {
      const [mnA, mxA] = projectVerts(va, ax);
      const [mnB, mxB] = projectVerts(vb, ax);
      const ov = Math.min(mxA, mxB) - Math.max(mnA, mnB);
      if (ov <= 0) return null;
      if (ov < minOverlap) { minOverlap = ov; bestAx = ax; }
    }
    // Normal points from A to B
    let nx = bestAx.x, ny = bestAx.y;
    if ((B.x - A.x) * nx + (B.y - A.y) * ny < 0) { nx = -nx; ny = -ny; }
    // Contact point: average of the vertices of either box that lie inside
    // the other (1 px tolerance, so exactly-touching faces count). That lands
    // on the real contact patch — e.g. the plank's bottom edge on the ground.
    // (Two earlier drafts were wrong here: centre-midpoint spun boxes on the
    // wide ground, and closest-point-to-centre picked a corner 30 px off.)
    const vertsA = boxVerts(A), vertsB = boxVerts(B);
    const pts = [];
    const inside = (b, px, py) => {
      const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
      const dx = px - b.x, dy = py - b.y;
      const lx = dx * c - dy * s, ly = dx * s + dy * c;
      return Math.abs(lx) <= b.w / 2 + 1 && Math.abs(ly) <= b.h / 2 + 1;
    };
    for (const v of vertsA) if (inside(B, v.x, v.y)) pts.push(v);
    for (const v of vertsB) if (inside(A, v.x, v.y)) pts.push(v);
    let px, py;
    if (pts.length > 0) {
      px = pts.reduce((s, v) => s + v.x, 0) / pts.length;
      py = pts.reduce((s, v) => s + v.y, 0) / pts.length;
    } else {
      const cpA = closestPointOnBox(A, B.x, B.y);
      const cpB = closestPointOnBox(B, A.x, A.y);
      px = (cpA.x + cpB.x) / 2; py = (cpA.y + cpB.y) / 2;
    }
    return { A, B, nx, ny, pen: minOverlap, px, py, impact: 0, jn: 0, jt: 0 };
  }
  solveContact(c) {
    const { A, B } = c;
    const rxA = c.px - A.x, ryA = c.py - A.y;
    const rxB = c.px - B.x, ryB = c.py - B.y;
    const vxA = A.vx - A.angVel * ryA, vyA = A.vy + A.angVel * rxA;
    const vxB = B.vx - B.angVel * ryB, vyB = B.vy + B.angVel * rxB;
    const rvx = vxB - vxA, rvy = vyB - vyA;
    const vn = rvx * c.nx + rvy * c.ny;
    const e = Math.min(A.restitution, B.restitution);
    const rnA = rxA * c.ny - ryA * c.nx, rnB = rxB * c.ny - ryB * c.nx;
    const kn = A.invMass + B.invMass + rnA * rnA * A.invInertia + rnB * rnB * B.invInertia;
    if (kn === 0) return;
    let jn = -(vn) / kn;
    if (vn < -20) jn = -(vn + Math.max(0, -vn * e * 0.2)) / kn; // slight restitution kick
    // Impact severity is the approach speed (px/s), not the raw impulse:
    // impulse scales with mass, so using it would make heavy bodies break
    // everything they touch.
    c.impact = Math.max(c.impact, Math.abs(vn));
    const jnAcc = clamp(c.jn + jn, 0, Infinity);
    const dj = jnAcc - c.jn; c.jn = jnAcc;
    const ix = c.nx * dj, iy = c.ny * dj;
    if (A.invMass > 0) { A.vx -= ix * A.invMass; A.vy -= iy * A.invMass; A.angVel -= A.invInertia * (rxA * iy - ryA * ix); }
    if (B.invMass > 0) { B.vx += ix * B.invMass; B.vy += iy * B.invMass; B.angVel += B.invInertia * (rxB * iy - ryB * ix); }
    // Friction
    const tx = -c.ny, ty = c.nx;
    const vt = rvx * tx + rvy * ty;
    const rtA = rxA * ty - ryA * tx, rtB = rxB * ty - ryB * tx;
    const kt = A.invMass + B.invMass + rtA * rtA * A.invInertia + rtB * rtB * B.invInertia;
    if (kt === 0) return;
    const mu = Math.sqrt(A.friction * B.friction);
    let jt = -vt / kt;
    const maxF = mu * c.jn;
    const jtAcc = clamp(c.jt + jt, -maxF, maxF);
    const djt = jtAcc - c.jt; c.jt = jtAcc;
    const fx = tx * djt, fy = ty * djt;
    if (A.invMass > 0) { A.vx -= fx * A.invMass; A.vy -= fy * A.invMass; A.angVel -= A.invInertia * (rxA * fy - ryA * fx); }
    if (B.invMass > 0) { B.vx += fx * B.invMass; B.vy += fy * B.invMass; B.angVel += B.invInertia * (rxB * fy - ryB * fx); }
  }
}
