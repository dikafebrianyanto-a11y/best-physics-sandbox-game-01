// render.js — draws Senja Yard on the canvas.
//
// Everything on screen is drawn from the world state each frame: the dusk
// sky, the ground and platforms, every beam, rope, spring, crate, ball and
// wheel, plus dust and explosion effects. The draw is a pure function of
// the world and the view (ghost preview, goal, selection), so a screenshot
// scene renders identically every time.
var SY = window.SY || (window.SY = {});

SY.Renderer = class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    // Clouds and hills are fixed decorations, placed once from a fixed seed.
    const rng = SY.makeRng(20261129);
    this.clouds = [];
    for (let i = 0; i < 7; i++) {
      this.clouds.push({ x: rng.range(0, 1280), y: rng.range(40, 190), s: rng.range(0.6, 1.5) });
    }
    this.hills = [];
    for (let x = 0; x <= 1280; x += 40) {
      this.hills.push({ x, y: 640 - 60 - Math.sin(x * 0.004) * 34 - Math.sin(x * 0.013 + 2) * 14 });
    }
  }

  /** Draw the whole scene. `view` carries ghost, goal and selection. */
  draw(world, view) {
    const ctx = this.ctx;
    const W = SY.WORLD_W;
    const H = SY.WORLD_H;
    ctx.save();
    // Screen shake: a decaying offset driven by world time, so it is stable.
    if (world.shake > 0.2) {
      const s = world.shake;
      ctx.translate(Math.sin(world.time * 91) * s * 0.5, Math.cos(world.time * 113) * s * 0.5);
    }
    this.drawSky(ctx, W, H);
    this.drawStatics(ctx, world);
    this.drawConstraints(ctx, world);
    this.drawShapes(ctx, world);
    this.drawParticles(ctx, world);
    this.drawEffects(ctx, world);
    if (view && view.goal) this.drawGoal(ctx, view.goal, world.time);
    if (view && view.ghost) this.drawGhost(ctx, view.ghost);
    ctx.restore();
  }

  drawSky(ctx, W, H) {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#2b2d5c');
    sky.addColorStop(0.45, '#7b4b7a');
    sky.addColorStop(0.72, '#e07856');
    sky.addColorStop(1, '#ffb703');
    ctx.fillStyle = sky;
    ctx.fillRect(-20, -20, W + 40, H + 40);
    // Low sun with a warm glow.
    const sunX = 1050;
    const sunY = 470;
    const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 190);
    glow.addColorStop(0, 'rgba(255, 214, 120, 0.9)');
    glow.addColorStop(0.4, 'rgba(255, 150, 80, 0.35)');
    glow.addColorStop(1, 'rgba(255, 150, 80, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
    ctx.fillStyle = '#ffd678';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 46, 0, Math.PI * 2);
    ctx.fill();
    // Clouds drifting on fixed tracks.
    ctx.fillStyle = 'rgba(255, 205, 180, 0.5)';
    for (const c of this.clouds) {
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, 70 * c.s, 16 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(c.x + 40 * c.s, c.y + 6, 46 * c.s, 12 * c.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Distant hills.
    ctx.fillStyle = '#4a3560';
    ctx.beginPath();
    ctx.moveTo(-20, SY.GROUND_Y);
    for (const p of this.hills) ctx.lineTo(p.x, p.y + 40);
    ctx.lineTo(W + 20, SY.GROUND_Y);
    ctx.closePath();
    ctx.fill();
  }

  drawStatics(ctx, world) {
    for (const s of world.statics) {
      if (s.material === 'ground') {
        // Dirt body with a grass lip on top.
        ctx.fillStyle = '#6b4a2f';
        ctx.fillRect(Math.min(s.x1, s.x2), SY.GROUND_Y, Math.abs(s.x2 - s.x1), SY.WORLD_H - SY.GROUND_Y);
        ctx.fillStyle = '#5c7a4a';
        ctx.fillRect(Math.min(s.x1, s.x2), SY.GROUND_Y - 6, Math.abs(s.x2 - s.x1), 10);
        ctx.fillStyle = '#7a5a38';
        for (let x = Math.min(s.x1, s.x2) + 30; x < Math.max(s.x1, s.x2); x += 90) {
          ctx.fillRect(x, SY.GROUND_Y + 22, 26, 5);
          ctx.fillRect(x + 40, SY.GROUND_Y + 48, 18, 5);
        }
        continue;
      }
      if (s.material === 'cliff' || s.material === 'platform') {
        ctx.strokeStyle = s.material === 'cliff' ? '#8a6a4f' : '#7a5a38';
        ctx.lineWidth = s.material === 'cliff' ? 14 : 10;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(s.x1, s.y1);
        ctx.lineTo(s.x2, s.y2);
        ctx.stroke();
        ctx.strokeStyle = '#5c7a4a';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(s.x1, s.y1 - 6);
        ctx.lineTo(s.x2, s.y2 - 6);
        ctx.stroke();
        continue;
      }
      // Walls and ramps: solid dark planks.
      ctx.strokeStyle = '#4a3b2e';
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
      ctx.strokeStyle = '#6b543a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    }
  }

  drawConstraints(ctx, world) {
    for (const c of world.constraints) {
      if (c.broken) continue;
      const a = c.a;
      const b = c.b;
      if (c.kind === 'rope') {
        ctx.strokeStyle = '#c9a86a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      } else if (c.kind === 'spring') {
        this.drawSpring(ctx, a, b);
      } else {
        const mat = SY.MATERIALS[c.material] || SY.MATERIALS.wood;
        const w = c.material === 'steel' ? 7 : 9;
        ctx.strokeStyle = mat.edge;
        ctx.lineWidth = w + 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.strokeStyle = mat.fill;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        // Wood grain down the middle; rivets on steel.
        if (c.material === 'steel') {
          ctx.fillStyle = '#e8edf2';
          const mx = (a.x + b.x) / 2;
          const my = (a.y + b.y) / 2;
          ctx.beginPath();
          ctx.arc(mx, my, 2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.strokeStyle = mat.grain;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
    }
  }

  drawSpring(ctx, a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const coils = 7;
    ctx.strokeStyle = '#c9d1d9';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    for (let i = 1; i < coils; i++) {
      const t = i / coils;
      const off = i % 2 === 0 ? 9 : -9;
      ctx.lineTo(a.x + dx * t + nx * off, a.y + dy * t + ny * off);
    }
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  drawShapes(ctx, world) {
    for (const shape of world.shapes) {
      if (shape.kind === 'crate') this.drawCrate(ctx, shape);
      else if (shape.kind === 'ball') this.drawBall(ctx, shape);
      else if (shape.kind === 'wheel') this.drawWheel(ctx, shape);
    }
  }

  drawCrate(ctx, shape) {
    const pts = shape.particles;
    if (pts.length < 4) return;
    // A shattered crate (a blast snapped its edges) draws as debris:
    // four small planks at the corners instead of one impossible quad.
    const size = shape.size || 44;
    let intact = true;
    for (let i = 0; i < 4; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % 4];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      if (d < size * 0.4 || d > size * 1.8) intact = false;
    }
    if (!intact) {
      ctx.fillStyle = '#c98f4e';
      ctx.strokeStyle = '#7a5230';
      ctx.lineWidth = 2;
      for (const p of pts) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle || 0);
        ctx.fillRect(-7, -7, 14, 14);
        ctx.strokeRect(-7, -7, 14, 14);
        ctx.restore();
      }
      return;
    }
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fillStyle = '#c98f4e';
    ctx.fill();
    ctx.strokeStyle = '#7a5230';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Cross planks and corner bolts.
    ctx.strokeStyle = '#a9713a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.lineTo(pts[2].x, pts[2].y);
    ctx.moveTo(pts[1].x, pts[1].y);
    ctx.lineTo(pts[3].x, pts[3].y);
    ctx.stroke();
    ctx.fillStyle = '#5d3a1c';
    for (const p of pts) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawBall(ctx, shape) {
    const p = shape.particles[0];
    const r = shape.radius || p.radius;
    const grad = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.35, r * 0.1, p.x, p.y, r);
    grad.addColorStop(0, '#ff8fa3');
    grad.addColorStop(0.6, '#ef476f');
    grad.addColorStop(1, '#a4133c');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7f1d3a';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.arc(p.x - r * 0.35, p.y - r * 0.4, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }

  drawWheel(ctx, shape) {
    const p = shape.particles[0];
    const r = shape.radius || p.radius;
    ctx.fillStyle = '#23253a';
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#12131f';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Hub and spokes, rotating with travel.
    ctx.fillStyle = '#9aa5b1';
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#5d6b7a';
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      const a = p.angle + (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + Math.cos(a) * r * 0.85, p.y + Math.sin(a) * r * 0.85);
      ctx.stroke();
    }
    if (shape.motor) {
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawParticles(ctx, world) {
    // Joint dots on beam ends and pins, so structures read as built things.
    for (const p of world.particles) {
      if (p.radius > 0) continue;
      if (p.pinned) {
        ctx.fillStyle = '#ffd166';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#8a6a1f';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }

  drawEffects(ctx, world) {
    for (const e of world.effects) {
      const alpha = Math.max(0, e.life / e.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = e.color;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.size * (0.5 + alpha * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawGoal(ctx, goal, time) {
    const pulse = 1 + Math.sin(time * 3) * 0.06;
    const r = goal.r * pulse;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 209, 102, 0.95)';
    ctx.lineWidth = 5;
    ctx.setLineDash([14, 10]);
    ctx.beginPath();
    ctx.arc(goal.x, goal.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255, 209, 102, 0.18)';
    ctx.beginPath();
    ctx.arc(goal.x, goal.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GOAL', goal.x, goal.y - r - 10);
    ctx.restore();
  }

  drawGhost(ctx, ghost) {
    ctx.save();
    ctx.globalAlpha = 0.65;
    ctx.setLineDash([8, 6]);
    if (ghost.kind === 'beam' || ghost.kind === 'rope' || ghost.kind === 'spring') {
      ctx.strokeStyle = ghost.kind === 'rope' ? '#c9a86a' : '#ffd166';
      ctx.lineWidth = ghost.kind === 'beam' ? 9 : 3;
      ctx.beginPath();
      ctx.moveTo(ghost.x1, ghost.y1);
      ctx.lineTo(ghost.x2, ghost.y2);
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(ghost.x, ghost.y, ghost.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 209, 102, 0.25)';
      ctx.fill();
    }
    ctx.restore();
  }
};
