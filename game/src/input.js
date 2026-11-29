// TUMBLEYARD — input: mouse, wheel, keys. Canvas coordinates are scaled
// from the displayed size back into the 1280x720 logical world.
export class Input {
  constructor(canvas, game) {
    this.canvas = canvas;
    this.game = game;
    this.mouse = { x: 0, y: 0, down: false };
    canvas.addEventListener('mousedown', (e) => this.onDown(e));
    canvas.addEventListener('mousemove', (e) => this.onMove(e));
    window.addEventListener('mouseup', (e) => this.onUp(e));
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.game.onWheel(e.deltaY); }, { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => this.onKey(e));
  }
  toWorld(e) {
    const r = this.canvas.getBoundingClientRect();
    const sx = 1280 / r.width, sy = 720 / r.height;
    return { x: (e.clientX - r.left) * sx, y: (e.clientY - r.top) * sy };
  }
  onDown(e) {
    const p = this.toWorld(e);
    this.mouse = { x: p.x, y: p.y, down: true };
    this.game.onPointerDown(p.x, p.y, e.button);
  }
  onMove(e) {
    const p = this.toWorld(e);
    this.mouse.x = p.x; this.mouse.y = p.y;
    this.game.mouse = this.mouse;
    this.game.onPointerMove(p.x, p.y);
  }
  onUp(e) {
    const p = this.toWorld(e);
    this.mouse.down = false;
    this.game.onPointerUp(p.x, p.y);
  }
  onKey(e) {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
    const k = e.key;
    if (k >= '1' && k <= '9') this.game.selectToolByIndex(Number(k) - 1);
    else if (k === '0') this.game.selectTool('erase');
    else if (k === ' ') { e.preventDefault(); this.game.togglePause(); }
    else if (k === 'r' || k === 'R') this.game.resetLevel();
    else if (k === 'Escape') this.game.closeHelp();
    else if (k === 'm' || k === 'M') this.game.toggleMute();
  }
}
