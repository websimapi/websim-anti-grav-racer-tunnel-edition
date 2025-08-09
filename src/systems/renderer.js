// Canvas 2D tunnel renderer optimized for fill operations.
// Draws perspective rings and glow lines, obstacles, player craft, and speed streaks.

export class Renderer {
  constructor(ctx) {
    this.ctx = ctx;
    this.w = ctx.canvas.width;
    this.h = ctx.canvas.height;
    this.dpr = 1;

    // Visual parameters
    this.bgGrad = null;
    this.view = {
      fov: 1.0,      // perspective factor
      viewDepth: 80, // number of segments to draw
    };
  }

  setSize(w, h, dpr) {
    this.w = w; this.h = h; this.dpr = dpr;
    // Background gradient cache
    const g = this.ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#07121a');
    g.addColorStop(0.6, '#04070c');
    g.addColorStop(1, '#03060a');
    this.bgGrad = g;

    // Update fov based on aspect
    const aspect = w / Math.max(1, h);
    this.view.fov = 0.9 + Math.min(0.6, aspect * 0.15);
  }

  render(tunnel, player) {
    const ctx = this.ctx;
    const w = this.w, h = this.h;

    // Clear background
    ctx.fillStyle = this.bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Center of tunnel in screen space
    const cx = w * 0.5;
    const cy = h * 0.52;

    // Draw tunnel rings back-to-front for correct overlap
    const segments = tunnel.renderSegments;
    const maxZ = tunnel.viewDepth;
    const fov = this.view.fov;

    // Faint centerline glow
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(56,212,255,0.12)';
    ctx.lineWidth = Math.max(1, 2 * this.dpr);
    ctx.beginPath();
    ctx.moveTo(0, cy);
    ctx.lineTo(w, cy);
    ctx.stroke();
    ctx.restore();

    // Draw obstacles and rings
    for (let i = segments.length - 1; i >= 0; i--) {
      const seg = segments[i];
      // Perspective scale
      const t = seg.z / maxZ;
      const scale = 1 / (1 + t * fov * 2.2);
      const radiusX = w * 0.40 * scale;
      const radiusY = h * 0.30 * scale;

      // Ring body
      const alpha = 0.15 + 0.85 * (1 - t);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.beginPath();
      ctx.ellipse(0, 0, radiusX, radiusY, 0, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(120,180,255,${0.08 + 0.18 * (1 - t)})`;
      ctx.lineWidth = Math.max(1, 2 * this.dpr);
      ctx.stroke();

      // Animated energy streaks around ring
      const streaks = 6;
      const glow = Math.max(0.02, 0.08 * (1 - t));
      for (let s = 0; s < streaks; s++) {
        const ang = (seg.seed * 13.37 + s * 1.047 + seg.z * 0.1) % (Math.PI * 2);
        const lx = Math.cos(ang) * radiusX;
        const ly = Math.sin(ang) * radiusY;
        ctx.beginPath();
        ctx.moveTo(lx * 0.88, ly * 0.88);
        ctx.lineTo(lx, ly);
        ctx.strokeStyle = `rgba(56,212,255,${glow})`;
        ctx.lineWidth = Math.max(1, 2 * this.dpr);
        ctx.stroke();
      }

      // Obstacles on this ring
      if (seg.obstacle) {
        const obs = seg.obstacle;
        // Represent obstacle as a thick bar across the ring with a vertical gap
        // Compute gap bounds in ring local space
        const gapMin = obs.gapMin; // 0..1
        const gapMax = obs.gapMax;
        // Convert gap to Y in local ellipse
        const yMin = (gapMin - 0.5) * 2 * radiusY;
        const yMax = (gapMax - 0.5) * 2 * radiusY;

        // Draw blocked regions above and below the gap
        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        const bandThickness = Math.max(6 * scale * this.dpr, 2 * this.dpr);
        ctx.strokeStyle = `rgba(255,90,120,${0.25 + 0.4 * (1 - t)})`;
        ctx.lineWidth = bandThickness;

        // Top band
        ctx.beginPath();
        ctx.moveTo(-radiusX, yMin);
        ctx.lineTo(radiusX, yMin);
        ctx.stroke();
        // Bottom band
        ctx.beginPath();
        ctx.moveTo(-radiusX, yMax);
        ctx.lineTo(radiusX, yMax);
        ctx.stroke();

        // Pulsing glow edges
        ctx.strokeStyle = `rgba(255,170,200,${0.10 + 0.25 * (1 - t)})`;
        ctx.lineWidth = bandThickness * 0.5;
        ctx.beginPath(); ctx.moveTo(-radiusX, yMin); ctx.lineTo(radiusX, yMin); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-radiusX, yMax); ctx.lineTo(radiusX, yMax); ctx.stroke();

        ctx.restore();
      }

      ctx.restore();
    }

    // Player craft (camera behind, we show craft silhouette slightly in front)
    const py = cy + (player.yNorm - 0.5) * (h * 0.5);
    const craftScale = 1.0;
    this._drawPlayerCraft(cx, py, craftScale, player);

    // Speed streaks based on forwardSpeed
    this._drawSpeedFX(player.forwardSpeed);

    // Vignette for depth
    this._drawVignette();
  }

  _drawPlayerCraft(cx, cy, s, player) {
    const ctx = this.ctx;
    const speedT = Math.min(1, (player.forwardSpeed - player.baseSpeed) / (player.maxSpeed - player.baseSpeed));
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(s, s);

    // Glow
    ctx.shadowColor = 'rgba(56,212,255,0.6)';
    ctx.shadowBlur = 24 * this.dpr;

    // Body
    ctx.beginPath();
    ctx.moveTo(-28, 10);
    ctx.lineTo(0, -26);
    ctx.lineTo(28, 10);
    ctx.quadraticCurveTo(0, 18, -28, 10);
    ctx.fillStyle = `rgba(30,150,220,0.85)`;
    ctx.fill();

    // Acceleration fins
    ctx.beginPath();
    ctx.moveTo(-18, 10);
    ctx.lineTo(-8, 26 + speedT * 18);
    ctx.lineTo(0, 16);
    ctx.closePath();
    ctx.fillStyle = `rgba(56,212,255,${0.35 + 0.5 * speedT})`;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(18, 10);
    ctx.lineTo(8, 26 + speedT * 18);
    ctx.lineTo(0, 16);
    ctx.closePath();
    ctx.fillStyle = `rgba(155,92,255,${0.35 + 0.5 * speedT})`;
    ctx.fill();

    // Engine trail
    ctx.beginPath();
    ctx.moveTo(-8, 18); ctx.lineTo(0, 42 + speedT * 28); ctx.lineTo(8, 18);
    ctx.closePath();
    ctx.fillStyle = `rgba(56,212,255,${0.18 + 0.35 * speedT})`;
    ctx.fill();

    ctx.restore();
  }

  _drawSpeedFX(speed) {
    const ctx = this.ctx;
    const w = this.w, h = this.h;
    const t = Math.min(1, (speed - 20) / 60);
    if (t <= 0) return;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const lines = Math.floor(16 + 44 * t);
    ctx.strokeStyle = `rgba(56,212,255,${0.05 + 0.12 * t})`;
    ctx.lineWidth = Math.max(1, this.dpr);
    for (let i = 0; i < lines; i++) {
      const x = Math.random() * w;
      const len = (30 + Math.random() * 120) * (0.3 + t);
      const y = Math.random() * h;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + len);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawVignette() {
    const ctx = this.ctx;
    const w = this.w, h = this.h;
    const g = ctx.createRadialGradient(w/2, h/2, Math.min(w,h)*0.35, w/2, h/2, Math.max(w,h)*0.7);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(0,0,w,h);
  }
}

