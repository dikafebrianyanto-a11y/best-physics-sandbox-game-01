// input.js — mouse and keyboard for Senja Yard.
//
// The canvas is 1280x720 internally and scales to the window, so every
// pointer position is mapped back into world coordinates. Keyboard
// shortcuts mirror the toolbar: 1-0 and E pick tools, Space pauses,
// R resets the scene, C clears what was built, G flips gravity,
// M swaps beam material, B drops a tower ball, H opens help.
var SY = window.SY || (window.SY = {});

SY.Input = class Input {
  /**
   * `game` carries {canvas, tools, audio, onKey(action), onPointerDown(x,y)}.
   * `actions` maps action names to game callbacks.
   */
  constructor(canvas, tools, actions) {
    this.canvas = canvas;
    this.tools = tools;
    this.actions = actions;
    this.mouseDown = false;
    this.attach();
  }

  toWorld(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const sx = SY.WORLD_W / rect.width;
    const sy = SY.WORLD_H / rect.height;
    return {
      x: (clientX - rect.left) * sx,
      y: (clientY - rect.top) * sy,
    };
  }

  attach() {
    const canvas = this.canvas;
    canvas.addEventListener('pointerdown', (e) => {
      this.actions.unlockAudio();
      this.mouseDown = true;
      canvas.setPointerCapture(e.pointerId);
      const p = this.toWorld(e.clientX, e.clientY);
      this.tools.onDown(p.x, p.y);
    });
    canvas.addEventListener('pointermove', (e) => {
      const p = this.toWorld(e.clientX, e.clientY);
      this.tools.onMove(p.x, p.y);
    });
    canvas.addEventListener('pointerup', (e) => {
      if (!this.mouseDown) return;
      this.mouseDown = false;
      const p = this.toWorld(e.clientX, e.clientY);
      this.tools.onUp(p.x, p.y);
    });
    canvas.addEventListener('pointercancel', () => {
      this.mouseDown = false;
      this.tools.grabbed = null;
      this.tools.dragging = false;
      this.tools.ghost = null;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
      const key = e.key.toLowerCase();
      const tool = SY.TOOLS.find((t) => t.key.toLowerCase() === key);
      if (tool) {
        this.tools.select(tool.id);
        this.actions.onToolSelected(tool.id);
        return;
      }
      switch (key) {
        case ' ':
          e.preventDefault();
          this.actions.togglePause();
          break;
        case 'r':
          this.actions.resetScene();
          break;
        case 'c':
          this.actions.clearBuilt();
          break;
        case 'g':
          this.actions.toggleGravity();
          break;
        case 'm':
          this.actions.toggleMaterial();
          break;
        case 'b':
          this.actions.dropBall();
          break;
        case 'h':
          this.actions.toggleHelp();
          break;
        case 't':
          this.actions.testChallenge();
          break;
        default:
          break;
      }
    });
  }
};
