// main.js — Senja Yard's game loop, HUD wiring and screenshot mode.
//
// The game runs on a fixed 1/60 s timestep so the simulation is identical
// on every machine. `?shot=<name>&seed=<n>` builds one of the fixed scenes,
// steps it a fixed number of times and freezes on a single rendered frame:
// that is how the entry's screenshots are taken, straight from this code.
var SY = window.SY || (window.SY = {});

SY.Game = class Game {
  constructor() {
    this.canvas = document.getElementById('game');
    this.world = new SY.World(SY.WORLD_W, SY.WORLD_H);
    this.renderer = new SY.Renderer(this.canvas);
    this.audio = new SY.Audio();
    this.rng = SY.makeRng(20261129);
    this.material = 'wood';
    this.paused = false;
    this.challengeId = 'sandbox';
    this.challenge = null;
    this.sceneGroupEnd = 1;
    this.stars = this.loadStars();
    this.tools = new SY.ToolController(this);
    this.input = new SY.Input(this.canvas, this.tools, {
      unlockAudio: () => this.audio.unlock(),
      onToolSelected: (id) => this.syncToolbar(),
      togglePause: () => this.togglePause(),
      resetScene: () => this.resetScene(),
      clearBuilt: () => this.clearBuilt(),
      toggleGravity: () => this.toggleGravity(),
      toggleMaterial: () => this.toggleMaterial(),
      dropBall: () => this.dropBall(),
      toggleHelp: () => this.toggleHelp(),
      testChallenge: () => this.testChallenge(),
    });
    this.buildToolbar();
    this.buildChrome();
    this.setChallenge('sandbox');
    this.syncToolbar();
  }

  // -- persistence -------------------------------------------------------
  loadStars() {
    try {
      const raw = window.localStorage.getItem('senja-yard-stars');
      return raw ? JSON.parse(raw) : {};
    } catch (err) {
      return {};
    }
  }

  saveStars() {
    try {
      window.localStorage.setItem('senja-yard-stars', JSON.stringify(this.stars));
    } catch (err) {
      /* Storage unavailable: stars just do not persist. */
    }
  }

  totalStars() {
    return Object.values(this.stars).reduce((a, b) => a + b, 0);
  }

  // -- scenes and challenges ---------------------------------------------
  setChallenge(id) {
    this.challengeId = id;
    if (id === 'sandbox') {
      SY.buildYardScene(this.world, this.rng);
      this.challenge = null;
      this.sceneGroupEnd = this.world.nextGroup;
      this.setMessage('Free sandbox — build anything. Drag beams, drop wheels, light a bomb.');
    } else {
      this.challenge = new SY.ChallengeRun(id, this.world, this.rng);
      this.sceneGroupEnd = this.world.nextGroup;
      this.setMessage(this.challenge.message);
    }
    this.hideBanner();
    this.syncChallengeUI();
  }

  resetScene() {
    this.setChallenge(this.challengeId);
    this.audio.click();
  }

  /** Remove only what the player built, keeping the scene's own parts. */
  clearBuilt() {
    const built = this.world.shapes.filter((s) => s.id >= this.sceneGroupEnd);
    for (const s of built) this.world.removeGroup(s.id);
    this.audio.click();
    if (this.challenge) this.challenge.partsUsed = 0;
  }

  notePartBuilt() {
    if (this.challenge) this.challenge.notePartBuilt();
    this.syncChallengeUI();
  }

  testChallenge() {
    if (this.challenge) {
      this.challenge.startTest(this.world);
      this.audio.click();
    }
  }

  dropBall() {
    if (!this.challenge || this.challenge.id !== 'tower') return;
    const ok = this.challenge.dropBall(this.world, this.tools.mouseX || 940);
    if (ok) this.audio.pop();
  }

  toggleGravity() {
    this.world.gravity = this.world.gravity > 0 ? -650 : 900;
    this.setMessage(this.world.gravity > 0 ? 'Gravity: down.' : 'Gravity: up — everything floats!');
    this.audio.click();
  }

  toggleMaterial() {
    this.material = this.material === 'wood' ? 'steel' : 'wood';
    this.setMessage('Beam material: ' + SY.MATERIALS[this.material].label + '.');
    this.syncToolbar();
  }

  togglePause() {
    this.paused = !this.paused;
    document.getElementById('btn-pause').textContent = this.paused ? '▶ Resume' : '⏸ Pause';
  }

  toggleHelp() {
    const help = document.getElementById('help');
    help.classList.toggle('hidden');
  }

  // -- HUD ---------------------------------------------------------------
  buildToolbar() {
    const bar = document.getElementById('toolbar');
    for (const tool of SY.TOOLS) {
      const btn = document.createElement('button');
      btn.className = 'tool';
      btn.id = 'tool-' + tool.id;
      btn.title = tool.hint + '  [' + tool.key + ']';
      btn.innerHTML =
        '<span class="tool-icon">' + SY.TOOL_ICONS[tool.id] + '</span>' +
        '<span class="tool-name">' + tool.name + '</span>' +
        '<span class="tool-key">' + tool.key + '</span>';
      btn.addEventListener('click', () => {
        this.tools.select(tool.id);
        this.syncToolbar();
        this.audio.unlock();
        this.audio.click();
      });
      bar.appendChild(btn);
    }
    // Beam material switch, under the tools.
    const mat = document.createElement('button');
    mat.className = 'tool material';
    mat.id = 'btn-material';
    mat.title = 'Swap beam material between wood and steel  [M]';
    mat.addEventListener('click', () => this.toggleMaterial());
    bar.appendChild(mat);
  }

  buildChrome() {
    const select = document.getElementById('challenge-select');
    for (const c of SY.CHALLENGES) {
      const opt = document.createElement('option');
      opt.value = c.id;
      opt.textContent = c.name;
      select.appendChild(opt);
    }
    select.addEventListener('change', () => {
      this.setChallenge(select.value);
      this.audio.unlock();
      this.audio.click();
    });
    const bind = (id, fn) => {
      document.getElementById(id).addEventListener('click', () => {
        this.audio.unlock();
        fn();
      });
    };
    bind('btn-test', () => this.testChallenge());
    bind('btn-reset', () => this.resetScene());
    bind('btn-clear', () => this.clearBuilt());
    bind('btn-demo', () => this.setChallenge('sandbox'));
    bind('btn-pause', () => this.togglePause());
    bind('btn-gravity', () => this.toggleGravity());
    bind('btn-sound', () => {
      this.audio.muted = !this.audio.muted;
      document.getElementById('btn-sound').textContent = this.audio.muted ? '🔇 Muted' : '🔊 Sound';
    });
    bind('btn-help', () => this.toggleHelp());
    bind('btn-close-help', () => this.toggleHelp());
    bind('btn-drop-ball', () => this.dropBall());
  }

  syncToolbar() {
    for (const tool of SY.TOOLS) {
      const btn = document.getElementById('tool-' + tool.id);
      if (btn) btn.classList.toggle('active', this.tools.current === tool.id);
    }
    const mat = document.getElementById('btn-material');
    if (mat) {
      mat.innerHTML =
        '<span class="tool-icon">' + (this.material === 'wood' ? '▬' : '▬') + '</span>' +
        '<span class="tool-name">Beam: ' + SY.MATERIALS[this.material].label + '</span>' +
        '<span class="tool-key">M</span>';
      mat.classList.toggle('steel', this.material === 'steel');
    }
    const hint = document.getElementById('tool-hint');
    if (hint) {
      const tool = SY.TOOLS.find((t) => t.id === this.tools.current);
      hint.textContent = tool ? tool.name + ' — ' + tool.hint : '';
    }
  }

  syncChallengeUI() {
    const select = document.getElementById('challenge-select');
    if (select) select.value = this.challengeId;
    const starsEl = document.getElementById('stars');
    if (starsEl) starsEl.textContent = '★ ' + this.totalStars();
    const partsEl = document.getElementById('parts');
    if (partsEl) {
      partsEl.textContent = this.challenge ? 'Parts: ' + this.challenge.partsUsed : 'Parts: —';
    }
    const testBtn = document.getElementById('btn-test');
    if (testBtn) testBtn.classList.toggle('hidden', this.challengeId !== 'bridge');
    const dropBtn = document.getElementById('btn-drop-ball');
    if (dropBtn) {
      dropBtn.classList.toggle('hidden', this.challengeId !== 'tower');
      if (this.challenge && this.challenge.setup) {
        dropBtn.textContent = '⬇ Drop ball (' + this.challenge.setup.ballsLeft + ' left)  [B]';
      }
    }
    const progress = document.getElementById('progress');
    if (progress && this.challenge) {
      progress.style.width = Math.round(this.challenge.progress * 100) + '%';
    }
  }

  setMessage(text) {
    const el = document.getElementById('message');
    if (el) el.textContent = text;
  }

  showBanner(text, won) {
    const banner = document.getElementById('banner');
    banner.textContent = text;
    banner.className = won ? 'won' : 'lost';
    banner.classList.remove('hidden');
  }

  hideBanner() {
    const banner = document.getElementById('banner');
    if (banner) banner.classList.add('hidden');
  }

  // -- loop ---------------------------------------------------------------
  stepFrame(dt) {
    this.world.step(dt);
    // Impact feedback: dust puffs and thumps, from the sim's own events.
    for (const ev of this.world.events) {
      if (ev.strength > 0.35) this.world.spawnDust(ev.x, ev.y, ev.strength);
      if (ev.strength > 0.5) this.audio.thump(ev.strength);
    }
    if (this.challenge) {
      const status = this.challenge.update(this.world, dt);
      if (status.done && !this.challenge.celebrated) {
        this.challenge.celebrated = true;
        this.stars[this.challenge.id] = Math.max(
          this.stars[this.challenge.id] || 0,
          this.challenge.stars || 1,
        );
        this.saveStars();
        this.audio.chime();
        this.showBanner(status.message, true);
      } else if (this.challenge.state === 'lost' && !this.challenge.announced) {
        this.challenge.announced = true;
        this.showBanner(status.message, false);
      } else if (this.challenge.state === 'playing' || this.challenge.state === 'testing') {
        this.setMessage(status.message);
      }
      this.syncChallengeUI();
    }
  }

  frame() {
    if (this.paused) {
      this.draw();
      return;
    }
    // Fixed-step accumulator: at most 5 steps a frame, then draw.
    const now = performance.now();
    if (!this.lastTime) this.lastTime = now;
    let elapsed = Math.min(100, now - this.lastTime);
    this.lastTime = now;
    this.accumulator = (this.accumulator || 0) + elapsed;
    const stepMs = 1000 / 60;
    let n = 0;
    while (this.accumulator >= stepMs && n < 5) {
      this.stepFrame(1 / 60);
      this.accumulator -= stepMs;
      n++;
    }
    if (n === 5) this.accumulator = 0;
    this.draw();
  }

  draw() {
    const goal = this.challenge && this.challenge.setup ? this.challenge.setup.goal : null;
    this.renderer.draw(this.world, { ghost: this.tools.ghost, goal });
  }

  run() {
    const loop = () => {
      this.frame();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  // -- screenshot mode ----------------------------------------------------
  runShot(name, seed) {
    const scene = SY.SHOT_SCENES[name];
    if (!scene) {
      document.getElementById('message').textContent = 'Unknown shot: ' + name;
      return;
    }
    this.rng = SY.makeRng(seed);
    scene.build(this.world, this.rng);
    for (let i = 0; i < scene.steps; i++) this.world.step(1 / 60);
    this.draw();
    // Draw once more on the next frame so headless capture always sees it.
    requestAnimationFrame(() => this.draw());
    window.__senjaShotDone = true;
  }
};

/** Small glyphs for the toolbar buttons (no emoji, no images). */
SY.TOOL_ICONS = {
  grab: '✥',
  beam: '━',
  rope: '〰',
  spring: '∿',
  wheel: '◉',
  motor: '◎',
  ball: '●',
  crate: '▣',
  bomb: '✹',
  pin: '✚',
  erase: '⌫',
};

// -- boot -----------------------------------------------------------------
(function bootSenjaYard() {
  const game = new SY.Game();
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (shot) {
    const seed = parseInt(params.get('seed') || '20261129', 10);
    document.getElementById('toolbar').style.display = 'block';
    game.runShot(shot, seed);
  } else {
    const challenge = params.get('challenge');
    if (challenge && SY.CHALLENGES.some((c) => c.id === challenge)) game.setChallenge(challenge);
    game.run();
  }
  window.__senjaYard = game;
})();
