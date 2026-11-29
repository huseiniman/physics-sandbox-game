// TUMBLEYARD — canvas 2D renderer: procedural textures, particles, parallax.
import { boxVerts } from './physics.js';
import { MATERIALS } from './materials.js';
import { GROUND_Y } from './levels.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.shake = 0;
    this.time = 0;
    this.clouds = [];
    for (let i = 0; i < 7; i++) {
      this.clouds.push({ x: (i * 197) % 1280, y: 40 + (i * 53) % 140, s: 0.6 + (i % 3) * 0.35, v: 4 + i });
    }
  }
  addShake(amount) { this.shake = Math.min(18, this.shake + amount); }

  draw(world, game) {
    const ctx = this.ctx;
    this.time += 1 / 60;
    ctx.save();
    if (this.shake > 0.3) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
      this.shake *= 0.88;
    } else this.shake = 0;
    this.drawSky(ctx);
    this.drawHills(ctx);
    // Flag line (Tower Up)
    if (game.levelState && game.levelState.flagY) {
      const fy = game.levelState.flagY;
      ctx.strokeStyle = 'rgba(255,60,60,0.85)';
      ctx.setLineDash([10, 8]);
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(60, fy); ctx.lineTo(1220, fy); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#e33'; ctx.font = 'bold 16px sans-serif';
      ctx.fillText('🚩 FLAG LINE — build above this!', 70, fy - 10);
    }
    // Ropes
    for (const j of world.joints) {
      ctx.strokeStyle = '#7a5a2e'; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(j.a.x + (j.ax || 0), j.a.y + (j.ay || 0));
      ctx.lineTo(j.b.x + (j.bx || 0), j.b.y + (j.by || 0));
      ctx.stroke();
    }
    // Bodies
    for (const b of world.bodies) this.drawBody(ctx, b, game);
    // Particles
    for (const p of world.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
    // Mouse spring line
    if (game.drag && game.drag.body) {
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(game.drag.body.x, game.drag.body.y);
      ctx.lineTo(game.drag.mx, game.drag.my); ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(game.drag.mx, game.drag.my, 5, 0, Math.PI * 2); ctx.fill();
    }
    // Placement ghost
    if (game.ghost) this.drawGhost(ctx, game);
    // Rope preview
    if (game.ropeStart) {
      ctx.strokeStyle = 'rgba(255,220,120,0.9)'; ctx.lineWidth = 3; ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.moveTo(game.ropeStart.x, game.ropeStart.y);
      ctx.lineTo(game.mouse.x, game.mouse.y); ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.restore();
  }

  drawSky(ctx) {
    const g = ctx.createLinearGradient(0, 0, 0, 720);
    g.addColorStop(0, '#7ec8f7'); g.addColorStop(0.55, '#bfe6fb'); g.addColorStop(1, '#ffe9b0');
    ctx.fillStyle = g; ctx.fillRect(-20, -20, 1320, 760);
    // Sun with a soft halo
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath(); ctx.arc(1120, 90, 42, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,217,77,0.35)';
    ctx.beginPath(); ctx.arc(1120, 90, 58, 0, Math.PI * 2); ctx.fill();
    // Clouds (parallax drift)
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (const c of this.clouds) {
      c.x += c.v * 0.016; if (c.x > 1360) c.x = -160;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, 55 * c.s, 20 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(c.x + 35 * c.s, c.y + 6, 40 * c.s, 16 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(c.x - 35 * c.s, c.y + 6, 38 * c.s, 15 * c.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  drawHills(ctx) {
    ctx.fillStyle = '#8fbf6f';
    ctx.beginPath(); ctx.moveTo(0, 620);
    ctx.quadraticCurveTo(300, 540, 640, 610);
    ctx.quadraticCurveTo(950, 660, 1280, 580);
    ctx.lineTo(1280, 720); ctx.lineTo(0, 720); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#79ac5c';
    ctx.beginPath(); ctx.moveTo(0, 660);
    ctx.quadraticCurveTo(420, 600, 800, 650);
    ctx.quadraticCurveTo(1050, 680, 1280, 640);
    ctx.lineTo(1280, 720); ctx.lineTo(0, 720); ctx.closePath(); ctx.fill();
  }

  drawBody(ctx, b, game) {
    const m = MATERIALS[b.material] || MATERIALS.wood;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    if (b.type === 'circle') {
      ctx.fillStyle = b.color || m.color;
      ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = m.dark; ctx.lineWidth = 2; ctx.stroke();
      if (b.material === 'bomb') {
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(-b.r * 0.3, -b.r * 0.3, b.r * 0.18, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(0, -b.r); ctx.quadraticCurveTo(b.r * 0.5, -b.r * 1.5, b.r * 0.7, -b.r * 1.1); ctx.stroke();
        ctx.fillStyle = '#ffdd55';
        ctx.beginPath(); ctx.arc(b.r * 0.7, -b.r * 1.1, 4, 0, Math.PI * 2); ctx.fill();
      } else if (b.material === 'rubber') {
        // spokes
        ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(b.r * 0.8, 0); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-b.r * 0.4, b.r * 0.7); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-b.r * 0.4, -b.r * 0.7); ctx.stroke();
      } else if (b.material === 'metal') {
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.beginPath(); ctx.arc(-b.r * 0.3, -b.r * 0.3, b.r * 0.3, 0, Math.PI * 2); ctx.fill();
      }
      if (b.label === 'cart') { /* cart body drawn as box */ }
    } else {
      const w = b.w, h = b.h;
      ctx.fillStyle = b.color || m.color;
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.strokeStyle = m.dark; ctx.lineWidth = 2; ctx.strokeRect(-w / 2, -h / 2, w, h);
      if (b.material === 'wood') {
        ctx.strokeStyle = 'rgba(120,70,20,0.55)'; ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-w / 2 + 4, 0);
        ctx.bezierCurveTo(-w / 4, -h / 6, w / 4, h / 6, w / 2 - 4, 0);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-w / 2 + 4, h / 4);
        ctx.lineTo(w / 2 - 4, h / 4);
        ctx.stroke();
        // nails
        ctx.fillStyle = '#5a3a14';
        ctx.beginPath(); ctx.arc(-w / 2 + 8, -h / 2 + 7, 2.5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(w / 2 - 8, h / 2 - 7, 2.5, 0, Math.PI * 2); ctx.fill();
      } else if (b.material === 'metal') {
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        for (const [nx, ny] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          ctx.beginPath(); ctx.arc(nx * (w / 2 - 8), ny * (h / 2 - 8), 3, 0, Math.PI * 2); ctx.fill();
        }
        ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-w / 2 + 6, -h / 2 + 6); ctx.lineTo(w / 2 - 6, -h / 2 + 6); ctx.stroke();
      } else if (b.material === 'stone') {
        ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(-w / 4, -h / 2); ctx.lineTo(-w / 6, h / 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(w / 4, -h / 2); ctx.lineTo(w / 6, h / 2); ctx.stroke();
      } else if (b.material === 'glass') {
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.beginPath(); ctx.moveTo(-w / 2 + 4, h / 2 - 4); ctx.lineTo(-w / 6, -h / 2 + 4); ctx.lineTo(w / 6, -h / 2 + 4); ctx.lineTo(-w / 2 + 14, h / 2 - 4); ctx.closePath(); ctx.fill();
      }
      if (b.label === 'cart') {
        ctx.fillStyle = '#2b6cb0';
        ctx.fillRect(-w / 2 + 8, -h / 2 + 6, w - 16, 12);
        ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('CART', 0, 2);
        // Wheels drawn on the cart (separate wheel bodies used to explode the solver)
        ctx.fillStyle = '#222';
        ctx.beginPath(); ctx.arc(-w / 2 + 12, h / 2 - 2, 9, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(w / 2 - 12, h / 2 - 2, 9, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#888';
        ctx.beginPath(); ctx.arc(-w / 2 + 12, h / 2 - 2, 3.5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(w / 2 - 12, h / 2 - 2, 3.5, 0, Math.PI * 2); ctx.fill();
      }
    }
    // Pin marker
    if (b.pinned) {
      ctx.fillStyle = '#e33';
      ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(0, 0, 2.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    // Selection highlight (world space)
    if (game.selected === b) {
      ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 3; ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.arc(b.x, b.y, (b.type === 'circle' ? b.r : Math.max(b.w, b.h) / 2) + 6, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  drawGhost(ctx, game) {
    const g = game.ghost;
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.translate(g.x, g.y); ctx.rotate(g.angle || 0);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#333'; ctx.lineWidth = 2;
    if (g.shape === 'circle') { ctx.beginPath(); ctx.arc(0, 0, g.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    else { ctx.fillRect(-g.w / 2, -g.h / 2, g.w, g.h); ctx.strokeRect(-g.w / 2, -g.h / 2, g.w, g.h); }
    ctx.restore();
  }
}
