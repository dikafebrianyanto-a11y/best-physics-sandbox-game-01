// tools.js — the build toolbar's tools.
//
// Each tool turns mouse gestures into parts: drag to lay a beam, rope or
// spring; click to drop a wheel, ball or crate; click to detonate a bomb,
// pin a joint or erase a whole shape. The controller owns the drag state
// and the ghost preview the renderer draws.
var SY = window.SY || (window.SY = {});

SY.TOOLS = [
  { id: 'grab', name: 'Grab', key: '1', hint: 'Drag any part around' },
  { id: 'beam', name: 'Beam', key: '2', hint: 'Drag to lay a beam' },
  { id: 'rope', name: 'Rope', key: '3', hint: 'Drag to hang a rope' },
  { id: 'spring', name: 'Spring', key: '4', hint: 'Drag to stretch a spring' },
  { id: 'wheel', name: 'Wheel', key: '5', hint: 'Click to drop a free wheel' },
  { id: 'motor', name: 'Motor wheel', key: '6', hint: 'Click to drop a driving wheel' },
  { id: 'ball', name: 'Ball', key: '7', hint: 'Click to drop a heavy ball' },
  { id: 'crate', name: 'Crate', key: '8', hint: 'Click to drop a crate' },
  { id: 'bomb', name: 'Bomb', key: '9', hint: 'Click to detonate' },
  { id: 'pin', name: 'Pin', key: '0', hint: 'Click a joint to pin or unpin it' },
  { id: 'erase', name: 'Eraser', key: 'E', hint: 'Click a part to remove it' },
];

SY.ToolController = class ToolController {
  /**
   * `game` carries {world, rng, audio, material, challenge, notePartBuilt}.
   */
  constructor(game) {
    this.game = game;
    this.current = 'beam';
    this.dragging = false;
    this.startX = 0;
    this.startY = 0;
    this.mouseX = 0;
    this.mouseY = 0;
    this.grabbed = null;
    this.ghost = null;
  }

  select(toolId) {
    if (!SY.TOOLS.some((t) => t.id === toolId)) return;
    this.current = toolId;
    this.dragging = false;
    this.grabbed = null;
    this.ghost = null;
  }

  /** Nearest particle within `radius` px of (x, y), or null. */
  nearestParticle(x, y, radius) {
    let best = null;
    let bestD = radius;
    for (const p of this.game.world.particles) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  onDown(x, y) {
    const game = this.game;
    const world = game.world;
    this.dragging = true;
    this.startX = x;
    this.startY = y;
    this.mouseX = x;
    this.mouseY = y;
    switch (this.current) {
      case 'grab': {
        const p = this.nearestParticle(x, y, 30);
        if (p) {
          this.grabbed = p;
          p.px = p.x;
          p.py = p.y;
        }
        break;
      }
      case 'beam':
      case 'rope':
      case 'spring':
        this.ghost = { kind: this.current, x1: x, y1: y, x2: x, y2: y };
        break;
      case 'wheel':
        SY.makeWheel(world, x, y, 20, 0);
        game.notePartBuilt();
        game.audio.pop();
        break;
      case 'motor':
        SY.makeWheel(world, x, y, 20, 1);
        game.notePartBuilt();
        game.audio.pop();
        break;
      case 'ball':
        SY.makeBall(world, x, y, 20);
        game.notePartBuilt();
        game.audio.pop();
        break;
      case 'crate':
        SY.makeCrate(world, x, y, 44, 'crate');
        game.notePartBuilt();
        game.audio.pop();
        break;
      case 'bomb':
        world.explode(x, y, 170, 16, game.rng);
        game.audio.boom();
        break;
      case 'pin': {
        const p = this.nearestParticle(x, y, 26);
        if (p) {
          if (p.pinned) {
            p.pinned = false;
            p.invMass = SY.massFor(p.material, 40);
          } else {
            SY.makePin(world, p);
          }
          game.audio.click();
        }
        break;
      }
      case 'erase': {
        const p = this.nearestParticle(x, y, 34);
        if (p && p.group) {
          world.removeGroup(p.group);
          game.audio.click();
        }
        break;
      }
      default:
        break;
    }
  }

  onMove(x, y) {
    this.mouseX = x;
    this.mouseY = y;
    if (this.grabbed) {
      this.grabbed.x = x;
      this.grabbed.y = y;
      this.grabbed.px = x;
      this.grabbed.py = y;
      return;
    }
    if (!this.dragging) {
      this.updateHoverGhost(x, y);
      return;
    }
    if (this.ghost) {
      this.ghost.x2 = x;
      this.ghost.y2 = y;
    }
  }

  /** A faint preview circle that follows the cursor for click-to-place tools. */
  updateHoverGhost(x, y) {
    const place = { wheel: 20, motor: 20, ball: 20, crate: 22 };
    const r = place[this.current];
    this.ghost = r ? { kind: this.current, x, y, r } : null;
  }

  onUp(x, y) {
    const game = this.game;
    const world = game.world;
    this.dragging = false;
    if (this.grabbed) {
      this.grabbed = null;
      return;
    }
    if (!this.ghost) return;
    const g = this.ghost;
    this.ghost = null;
    if (g.kind === 'beam' || g.kind === 'rope' || g.kind === 'spring') {
      const len = Math.hypot(g.x2 - g.x1, g.y2 - g.y1);
      if (len < 16) return;
      if (g.kind === 'beam') SY.makeBeam(world, g.x1, g.y1, g.x2, g.y2, game.material);
      else if (g.kind === 'rope') SY.makeRope(world, g.x1, g.y1, g.x2, g.y2);
      else SY.makeSpring(world, g.x1, g.y1, g.x2, g.y2);
      game.notePartBuilt();
      game.audio.pop();
    }
  }
};
