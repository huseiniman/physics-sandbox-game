// TUMBLEYARD — DOM UI: toolbar, mode tabs, HUD, help overlay.
export const TOOLS = [
  { id: 'grab', label: '✋ Grab', key: '1' },
  { id: 'ball', label: '⚽ Ball', key: '2' },
  { id: 'box', label: '🧱 Box', key: '3' },
  { id: 'plank', label: '🪵 Plank', key: '4' },
  { id: 'wheel', label: '🛞 Wheel', key: '5' },
  { id: 'rope', label: '🪢 Rope', key: '6' },
  { id: 'bomb', label: '💣 Bomb', key: '7' },
  { id: 'wreck', label: '🔨 Wrecking Ball', key: '8' },
  { id: 'pin', label: '📌 Pin / Unpin', key: '9' },
  { id: 'erase', label: '🧽 Eraser', key: '0' },
];

export class Ui {
  constructor(game) {
    this.game = game;
    this.build();
  }
  build() {
    const app = document.getElementById('app');
    // Top bar
    const top = document.createElement('div');
    top.id = 'topbar';
    top.innerHTML = `
      <div class="brand">🎢 TUMBLEYARD</div>
      <div id="tabs"></div>
      <div id="hud">
        <span id="hud-stars">⭐ 0 / 12</span>
        <span id="hud-score">Score 0</span>
        <span id="hud-parts"></span>
      </div>
      <button id="btn-help" class="tbtn">?</button>
      <button id="btn-mute" class="tbtn">🔊</button>
    `;
    app.appendChild(top);
    // Toolbar (left)
    const bar = document.createElement('div');
    bar.id = 'toolbar';
    for (const t of TOOLS) {
      const b = document.createElement('button');
      b.className = 'tool'; b.dataset.tool = t.id; b.textContent = t.label;
      b.title = `Shortcut ${t.key}`;
      b.addEventListener('click', () => this.game.selectTool(t.id));
      bar.appendChild(b);
    }
    const matLabel = document.createElement('div');
    matLabel.className = 'mat-label'; matLabel.textContent = 'Material (balls & boxes):';
    bar.appendChild(matLabel);
    const mat = document.createElement('select');
    mat.id = 'material';
    for (const m of ['wood', 'metal', 'stone', 'rubber', 'glass']) {
      const o = document.createElement('option');
      o.value = m; o.textContent = m[0].toUpperCase() + m.slice(1);
      mat.appendChild(o);
    }
    mat.addEventListener('change', () => { this.game.material = mat.value; });
    bar.appendChild(mat);
    const actions = [
      ['pause', '⏸ Pause', () => this.game.togglePause()],
      ['slowmo', '🐢 Slow-mo', () => this.game.toggleSlowmo()],
      ['quake', '🌋 Earthquake', () => this.game.earthquake()],
      ['clear', '🧹 Clear', () => this.game.clearDynamic()],
      ['reset', '🔄 Reset', () => this.game.resetLevel()],
    ];
    for (const [id, label, fn] of actions) {
      const b = document.createElement('button');
      b.className = 'tool action'; b.id = 'act-' + id; b.textContent = label;
      b.addEventListener('click', fn);
      bar.appendChild(b);
    }
    const grav = document.createElement('div');
    grav.className = 'grav';
    grav.innerHTML = `<label>Gravity <span id="grav-val">900</span></label>
      <input id="grav-slider" type="range" min="0" max="2000" step="50" value="900">`;
    bar.appendChild(grav);
    grav.querySelector('#grav-slider').addEventListener('input', (e) => {
      const v = Number(e.target.value);
      this.game.setGravity(v);
      grav.querySelector('#grav-val').textContent = v;
    });
    app.appendChild(bar);
    // Canvas wrap
    const wrap = document.createElement('div');
    wrap.id = 'canvas-wrap';
    const canvas = document.createElement('canvas');
    canvas.id = 'game'; canvas.width = 1280; canvas.height = 720;
    wrap.appendChild(canvas);
    const banner = document.createElement('div');
    banner.id = 'banner'; banner.className = 'hidden';
    wrap.appendChild(banner);
    const help = document.createElement('div');
    help.id = 'help'; help.className = 'hidden';
    help.innerHTML = `
      <div class="help-card">
        <h2>How to play Tumbleyard</h2>
        <p>Build anything, then smash it. Drag with the Grab tool, or spawn balls, boxes, planks, wheels, ropes and bombs.</p>
        <ul>
          <li><b>1–0</b> select tool · <b>Space</b> pause · <b>R</b> reset · <b>M</b> mute</li>
          <li><b>Mouse wheel</b> rotates the piece you are placing</li>
          <li><b>Rope</b>: drag from one body to another to tie them together</li>
          <li><b>Pin</b>: click a body to pin it in place; click again to release</li>
          <li><b>Wrecking Ball</b>: click to drop a huge steel ball</li>
          <li>Wood planks break on hard hits. Glass shatters. Bombs explode on impact or after 3 s.</li>
          <li>Challenges: earn up to 3 stars each — 12 stars total!</li>
        </ul>
        <button id="help-close">Got it!</button>
      </div>`;
    wrap.appendChild(help);
    app.appendChild(wrap);
    document.getElementById('btn-help').addEventListener('click', () => this.game.toggleHelp());
    document.getElementById('help-close').addEventListener('click', () => this.game.closeHelp());
    document.getElementById('btn-mute').addEventListener('click', () => this.game.toggleMute());
    this.canvas = canvas;
    this.banner = banner;
    this.helpEl = help;
    this.tabsEl = document.getElementById('tabs');
    this.renderTabs();
    this.selectTool('grab');
  }
  renderTabs() {
    const tabs = [['free', '🏖️ Free Play'], ['bridge', '🌉 Bridge'], ['tower', '🗼 Tower'], ['knockdown', '💣 Knock Down'], ['bucket', '🪣 Bucket Run']];
    this.tabsEl.innerHTML = '';
    for (const [id, label] of tabs) {
      const b = document.createElement('button');
      b.className = 'tab'; b.dataset.mode = id; b.textContent = label;
      b.addEventListener('click', () => this.game.setMode(id));
      this.tabsEl.appendChild(b);
    }
  }
  setActiveTab(id) {
    for (const b of this.tabsEl.querySelectorAll('.tab')) {
      b.classList.toggle('active', b.dataset.mode === id);
    }
  }
  selectTool(id) {
    for (const b of document.querySelectorAll('#toolbar .tool[data-tool]')) {
      b.classList.toggle('active', b.dataset.tool === id);
    }
  }
  setStars(n) { document.getElementById('hud-stars').textContent = `⭐ ${n} / 12`; }
  setScore(n) { document.getElementById('hud-score').textContent = `Score ${n}`; }
  setParts(text) { document.getElementById('hud-parts').textContent = text; }
  setPaused(paused) {
    const b = document.getElementById('act-pause');
    if (b) b.textContent = paused ? '▶ Resume' : '⏸ Pause';
  }
  setSlowmo(on) {
    const b = document.getElementById('act-slowmo');
    if (b) b.classList.toggle('active', on);
  }
  setMuted(muted) {
    document.getElementById('btn-mute').textContent = muted ? '🔇' : '🔊';
  }
  showBanner(html, showNext) {
    this.banner.innerHTML = html + (showNext ? ' <button id="banner-next">Next ▶</button>' : '');
    this.banner.classList.remove('hidden');
    const next = document.getElementById('banner-next');
    if (next) next.addEventListener('click', () => this.game.nextLevel());
  }
  hideBanner() { this.banner.classList.add('hidden'); }
  showHelp() { this.helpEl.classList.remove('hidden'); }
  hideHelp() { this.helpEl.classList.add('hidden'); }
}
