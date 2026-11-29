// TUMBLEYARD — game loop, mode/challenge state machine, scoring, wiring.
import { World, makeBody, mulberry32 } from './physics.js';
import { bodyProps } from './materials.js';
import { buildFreePlay, buildLevel, LEVELS, GROUND_Y } from './levels.js';
import { Renderer } from './render.js';
import { Sfx } from './audio.js';
import { Input } from './input.js';
import { Ui, TOOLS } from './ui.js';
import { applyShot } from './shots.js';

window.onerror = (msg) => { document.title = 'ERROR: ' + msg; };

const DT = 1 / 120;
const params = new URLSearchParams(location.search);
const SHOT = Number(params.get('shot') || 0);

class Game {
  constructor() {
    this.ui = new Ui(this);
    this.canvas = this.ui.canvas;
    this.renderer = new Renderer(this.canvas);
    this.sfx = new Sfx();
    this.world = new World({ seed: 20261129 });
    this.mode = 'free';
    this.levelState = null;
    this.tool = 'grab';
    this.material = 'wood';
    this.paused = false;
    this.slowmo = false;
    this.gravity = 900;
    this.score = 0;
    this.stars = { bridge: 0, tower: 0, knockdown: 0, bucket: 0 };
    this.totalStars = 0;
    this.mouse = { x: 0, y: 0, down: false };
    this.drag = null;       // {body, mx, my, ox, oy}
    this.ghost = null;
    this.ghostAngle = 0;
    this.ropeStart = null;  // {body, x, y}
    this.selected = null;
    this.holdTimer = 0;
    this.won = false;
    this.shotAction = null;
    this.frames = 0;
    this.acc = 0;
    this.last = performance.now();
    this.input = new Input(this.canvas, this);
    this.setMode('free', true);
    if (SHOT >= 1 && SHOT <= 4) applyShot(this, SHOT);
    this.ui.setStars(0);
    requestAnimationFrame((t) => this.loop(t));
  }

  // ---------- modes ----------
  setMode(id, silent) {
    this.mode = id;
    this.world = new World({ seed: 20261129 });
    this.drag = null; this.ropeStart = null; this.selected = null;
    this.won = false; this.holdTimer = 0; this.shotAction = null;
    this.ui.hideBanner();
    if (id === 'free') {
      this.levelState = buildFreePlay(this.world);
    } else {
      this.levelState = buildLevel(this.world, id);
    }
    this.ui.setActiveTab(id);
    this.updatePartsHud();
    if (!silent) this.sfx.click();
  }
  resetLevel() { this.setMode(this.mode); this.sfx.click(); }
  nextLevel() {
    const order = ['bridge', 'tower', 'knockdown', 'bucket'];
    const i = order.indexOf(this.mode);
    this.setMode(i >= 0 && i < order.length - 1 ? order[i + 1] : 'free');
  }

  // ---------- tools ----------
  selectTool(id) { this.tool = id; this.ui.selectTool(id); this.ropeStart = null; this.ghost = null; this.sfx.click(); }
  selectToolByIndex(i) {
    const t = TOOLS[i];
    if (t) this.selectTool(t.id);
  }
  togglePause() { this.paused = !this.paused; this.ui.setPaused(this.paused); }
  toggleSlowmo() { this.slowmo = !this.slowmo; this.ui.setSlowmo(this.slowmo); }
  toggleMute() { this.sfx.setMuted(!this.sfx.muted); this.ui.setMuted(this.sfx.muted); }
  toggleHelp() { this.ui.helpEl.classList.contains('hidden') ? this.ui.showHelp() : this.ui.hideHelp(); }
  closeHelp() { this.ui.hideHelp(); }
  setGravity(v) { this.gravity = v; this.world.gravity = v; }
  shake(amount) { this.renderer.addShake(amount); }
  clearDynamic() {
    for (const b of this.world.bodies) if (!b.static) b.dead = true;
    this.world.joints = [];
    this.sfx.click();
  }
  earthquake() {
    for (const b of this.world.bodies) {
      if (b.static || b.invMass === 0) continue;
      b.vx += (Math.random() - 0.5) * 500;
      b.vy -= Math.random() * 200;
      b.angVel += (Math.random() - 0.5) * 6;
    }
    this.renderer.addShake(12);
    this.sfx.thud(0.9);
  }

  partsText() {
    if (this.mode === 'free') return '∞ parts — free play';
    const p = this.levelState?.partsLeft || {};
    return Object.entries(p).map(([k, v]) => `${k}: ${v}`).join(' · ') || 'No parts left';
  }
  updatePartsHud() { this.ui.setParts(this.partsText()); this.ui.setScore(this.score); }

  consumePart(kind) {
    if (this.mode === 'free') return true;
    const p = this.levelState?.partsLeft;
    if (!p || !(kind in p)) return false;
    if (p[kind] <= 0) return false;
    p[kind]--;
    this.updatePartsHud();
    return true;
  }

  // ---------- pointer ----------
  bodyAt(x, y) {
    let best = null, bestD = Infinity;
    for (const b of this.world.bodies) {
      if (b.static && b.label === 'ground') continue;
      let d;
      if (b.type === 'circle') d = Math.hypot(b.x - x, b.y - y) - b.r;
      else {
        const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
        const lx = (x - b.x) * c - (y - b.y) * s, ly = (x - b.x) * s + (y - b.y) * c;
        d = Math.max(Math.abs(lx) - b.w / 2, Math.abs(ly) - b.h / 2);
      }
      if (d < 8 && d < bestD) { best = b; bestD = d; }
    }
    return best;
  }
  onPointerDown(x, y, button) {
    this.sfx.ensure();
    if (button === 2) { this.selectTool('grab'); return; }
    const b = this.bodyAt(x, y);
    switch (this.tool) {
      case 'grab':
        if (b && !b.static) {
          this.drag = { body: b, mx: x, my: y };
          this.selected = b;
        } else this.selected = null;
        break;
      case 'ball': this.spawnAt('ball', x, y); break;
      case 'box': this.spawnAt('box', x, y); break;
      case 'plank': this.spawnAt('plank', x, y); break;
      case 'wheel': this.spawnAt('wheel', x, y); break;
      case 'bomb': this.spawnAt('bomb', x, y); break;
      case 'wreck': {
        const p = bodyProps('metal');
        const wb = makeBody({ type: 'circle', x, y, r: 55, material: 'metal', ...p });
        this.world.add(wb); this.sfx.pop(); this.renderer.addShake(4);
        break;
      }
      case 'rope':
        if (b) {
          if (!this.ropeStart) this.ropeStart = { body: b, x, y };
          else {
            this.makeRope(this.ropeStart.body, b);
            this.ropeStart = null;
          }
        }
        break;
      case 'pin':
        if (b) {
          if (b.pinned) this.world.unpin(b); else this.world.pin(b, b.x, b.y);
          this.sfx.click();
        }
        break;
      case 'erase':
        if (b && !b.static) { b.dead = true; this.sfx.pop(); }
        break;
    }
  }
  onPointerMove(x, y) {
    if (this.drag) { this.drag.mx = x; this.drag.my = y; }
    this.updateGhost(x, y);
  }
  onPointerUp(x, y) {
    if (this.drag) { this.drag = null; }
  }
  onWheel(deltaY) {
    this.ghostAngle += (deltaY > 0 ? 1 : -1) * Math.PI / 12;
  }
  updateGhost(x, y) {
    const t = this.tool;
    if (t === 'ball') this.ghost = { shape: 'circle', x, y, r: 22 };
    else if (t === 'wheel') this.ghost = { shape: 'circle', x, y, r: 34 };
    else if (t === 'bomb') this.ghost = { shape: 'circle', x, y, r: 20 };
    else if (t === 'box') this.ghost = { shape: 'box', x, y, w: 56, h: 56, angle: this.ghostAngle };
    else if (t === 'plank') this.ghost = { shape: 'box', x, y, w: 130, h: 14, angle: this.ghostAngle };
    else this.ghost = null;
  }
  spawnAt(kind, x, y) {
    if (this.mode !== 'free') {
      const need = kind === 'plank' ? 'plank' : kind === 'bomb' ? 'bomb' : 'box';
      if (!this.consumePart(need)) { this.sfx.click(); return; }
    }
    const mat = kind === 'bomb' ? 'bomb' : this.material;
    const p = bodyProps(mat);
    let b;
    if (kind === 'ball') b = makeBody({ type: 'circle', x, y, r: 22, material: mat, ...p });
    else if (kind === 'wheel') b = makeBody({ type: 'circle', x, y, r: 34, material: 'rubber', ...bodyProps('rubber') });
    else if (kind === 'bomb') b = makeBody({ type: 'circle', x, y, r: 20, material: 'bomb', ...p, bomb: true, fuse: 3 });
    else if (kind === 'plank') b = makeBody({ type: 'box', x, y, w: 130, h: 14, angle: this.ghostAngle, material: 'wood', ...bodyProps('wood') });
    else b = makeBody({ type: 'box', x, y, w: 56, h: 56, angle: this.ghostAngle, material: mat, ...p });
    this.world.add(b);
    this.sfx.pop();
  }
  makeRope(a, b) {
    if (a === b) return;
    // Chain of small link bodies between the two anchor bodies.
    const dx = b.x - a.x, dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    const links = Math.max(2, Math.min(10, Math.round(dist / 34)));
    let prev = a;
    let prevOff = { x: 0, y: 0 };
    for (let i = 1; i <= links; i++) {
      const t = i / (links + 1);
      const lx = a.x + dx * t, ly = a.y + dy * t;
      const link = makeBody({ type: 'circle', x: lx, y: ly, r: 6, material: 'metal', ...bodyProps('metal') });
      this.world.add(link);
      this.world.addDistanceJoint(prev, link, prevOff.x, prevOff.y, 0, 0, dist / (links + 1));
      prev = link; prevOff = { x: 0, y: 0 };
    }
    this.world.addDistanceJoint(prev, b, 0, 0, 0, 0, dist / (links + 1));
    this.sfx.snap();
  }

  // ---------- loop ----------
  loop(t) {
    requestAnimationFrame((tt) => this.loop(tt));
    let dtMs = Math.min(100, t - this.last);
    this.last = t;
    if (this.slowmo) dtMs *= 0.35;
    this.acc += dtMs / 1000;
    let steps = 0;
    while (this.acc >= DT && steps < 12) {
      if (!this.paused) {
        this.applyDrag();
        this.world.step(DT);
        this.handleEvents();
        this.checkChallenge();
        if (this.shotAction && !this.shotAction.done && this.world.time >= this.shotAction.at) {
          this.shotAction.done = true;
          this.shotAction.fn();
        }
      }
      this.acc -= DT; steps++;
    }
    this.renderer.draw(this.world, this);
    this.frames++;
    if (this.frames === 120) document.title = 'READY';
  }
  applyDrag() {
    if (!this.drag || !this.drag.body || this.drag.body.dead) return;
    const b = this.drag.body;
    // Spring toward the cursor: stiff enough to lift bodies, soft enough
    // to feel like a hand rather than a teleport.
    const k = 0.12;
    const tx = (this.drag.mx - b.x) * k, ty = (this.drag.my - b.y) * k;
    b.vx += tx * 8; b.vy += ty * 8;
    b.vx *= 0.9; b.vy *= 0.9;
    b.angVel *= 0.9;
  }
  handleEvents() {
    const evs = this.world.events.splice(0);
    for (const e of evs) {
      if (e.kind === 'impact') {
        this.sfx.thud(Math.min(1, e.impulse / 900));
        if (e.impulse > 700) this.renderer.addShake(Math.min(8, e.impulse / 150));
        this.score += Math.round(e.impulse / 50);
      } else if (e.kind === 'break') {
        this.sfx.snap(); this.score += 25;
      } else if (e.kind === 'shatter') {
        this.sfx.snap(); this.score += 15;
      } else if (e.kind === 'explode') {
        this.sfx.boom(); this.renderer.addShake(14); this.score += 50;
      }
    }
    this.ui.setScore(this.score);
  }
  checkChallenge() {
    if (this.mode === 'free' || this.won || !this.levelState) return;
    const lvl = LEVELS.find(l => l.id === this.mode);
    if (!lvl) return;
    const res = lvl.check(this.world, this.levelState);
    if (this.mode === 'tower') {
      // Must hold above the flag line for 5 s
      if (res.reached) {
        this.holdTimer += DT;
        if (this.holdTimer >= 5) {
          this.winChallenge(3);
        }
      } else this.holdTimer = 0;
      return;
    }
    if (res.done) this.winChallenge(res.stars || 1);
  }
  winChallenge(stars) {
    this.won = true;
    const prev = this.stars[this.mode] || 0;
    this.stars[this.mode] = Math.max(prev, stars);
    this.totalStars = Object.values(this.stars).reduce((a, b) => a + b, 0);
    this.score += stars * 500;
    this.ui.setStars(this.totalStars);
    this.ui.setScore(this.score);
    this.sfx.chime();
    const names = { bridge: 'Bridge the Gap', tower: 'Tower Up', knockdown: 'Knock It Down', bucket: 'Bucket Run' };
    this.ui.showBanner(
      `<h2>🎉 ${names[this.mode]} complete!</h2><p>${'⭐'.repeat(stars)}${'☆'.repeat(3 - stars)} — ${stars} star${stars === 1 ? '' : 's'}</p><p>Total: ${this.totalStars} / 12 stars</p>`,
      true);
  }
}

const game = new Game();
// Debug/test handle (read-only introspection for automated play-tests).
window.__tumbleyard = game;
