import { Renderer } from './renderer.js';
import { Input } from './input.js';
import { Tunnel } from './tunnel.js';
import { Player } from '../world/entities.js';
import { Sound } from './sound.js';

export class Game {
  constructor(canvas, calibratingEl, sound) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
    this.renderer = new Renderer(this.ctx);
    this.input = new Input(canvas, calibratingEl);
    this.tunnel = new Tunnel();
    this.player = new Player();
    this.sound = sound;

    this.state = 'loading'; // loading -> running
    this.lastTime = 0;
    this.dtAccum = 0;
    this.fixedDt = 1000 / 120; // 120 Hz simulation for stability
    this.dpr = 1;

    // Pass sound handlers to player
    this.player.onJump = () => this.sound.play('jump');
    this.player.onHit = () => this.sound.play('hit');
  }

  async init() {
    // Calibrate baseline only after explicit start
    await this.input.calibrate();
    // Initialize systems that depend on screen size
    this.renderer.setSize(this.canvas.width, this.canvas.height, this.dpr);
    this.tunnel.reset();
    this.player.reset();
    this.state = 'running';
  }

  run() {
    const loop = (t) => {
      if (this.state !== 'running') return;
      if (!this.lastTime) this.lastTime = t;
      const dt = Math.min(50, t - this.lastTime); // clamp
      this.lastTime = t;
      this.dtAccum += dt;

      // Step simulation at fixed rate
      while (this.dtAccum >= this.fixedDt) {
        this.update(this.fixedDt / 1000);
        this.dtAccum -= this.fixedDt;
      }
      // Render
      this.renderer.render(this.tunnel, this.player);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  update(dt) {
    // Read input
    const inp = this.input.sample(dt);

    // Update player physics from input
    this.player.updateFromInput(inp, dt);

    // Advance tunnel world based on player forward speed
    this.tunnel.update(dt, this.player.forwardSpeed);

    // Collision detection: obstacles at z in front of player crossing center
    // Simplified: each obstacle defines a safe vertical range to pass
    const obs = this.tunnel.peekUpcomingObstacle();
    if (obs && obs.z < this.tunnel.viewDepth * 0.1) {
      // Check only once per obstacle as it passes the player
      if (!obs.checked) {
        obs.checked = true;
        const y = this.player.yNorm;
        if (y < obs.obstacle.gapMin || y > obs.obstacle.gapMax) {
          // On collision, apply speed penalty and minor knock
          this.player.onCollision();
        }
      }
    }

    // Slight automatic recentering when not crouching to help control
    this.player.stabilize(dt);
  }

  onResize(w, h, dpr) {
    this.dpr = dpr;
    this.renderer.setSize(w, h, dpr);
    this.input.setViewportSize(w, h, dpr);
  }
}