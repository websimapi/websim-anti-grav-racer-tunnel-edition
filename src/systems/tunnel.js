// Procedural tunnel generation and obstacle scheduling.
// World units: z increases away from camera. We render [0..viewDepth]

export class Tunnel {
  constructor() {
    this.viewDepth = 80;
    this.segSpacing = 1.0;   // distance between rings
    this.speedToScroll = 0.8; // how much forward speed translates to z scrolling
    this.renderSegments = [];
    this._zHead = 0; // tracks how far we've advanced
    this._rng = mulberry32(1337);
    this._obstacleTimer = 0;
    this._obstacleInterval = 1.2; // seconds between obstacle opportunities
    this._difficulty = 0.0; // increases over time
  }

  reset() {
    this.renderSegments.length = 0;
    this._zHead = 0;
    this._rng = mulberry32((Math.random() * 1e9) | 0);
    this._obstacleTimer = 0;
    this._difficulty = 0;
    // Pre-fill segments
    for (let i = 0; i < this.viewDepth; i++) {
      this.renderSegments.push(this._makeSeg(i));
    }
  }

  _makeSeg(z) {
    return {
      z,                               // 0..viewDepth (near..far for renderer)
      seed: this._rng(),
      obstacle: null,
      checked: false
    };
  }

  update(dt, forwardSpeed) {
    // Scroll head by speed
    const dz = forwardSpeed * this.speedToScroll * dt;
    this._zHead += dz;

    // When head advances by >= segSpacing, recycle nearest segment to far end
    while (this._zHead >= this.segSpacing) {
      this._zHead -= this.segSpacing;
      // Pop nearest (z small) and push far
      const seg = this.renderSegments.shift();
      const lastZ = this.renderSegments[this.renderSegments.length - 1]?.z ?? 0;
      const newZ = lastZ + 1;
      // Reuse object for GC friendliness
      seg.z = newZ;
      seg.seed = this._rng();
      seg.obstacle = null;
      seg.checked = false;
      this.renderSegments.push(seg);
    }

    // Recompute z positions relative to camera 0..viewDepth
    // Keep contiguous 1 spacing
    const baseZ = Math.floor(this._zHead);
    const frac = this._zHead - baseZ;
    for (let i = 0; i < this.renderSegments.length; i++) {
      // Remap z so nearest ring is z = frac
      const seg = this.renderSegments[i];
      seg.z = i + frac;
    }

    // Difficulty ramps up slowly with distance/time
    this._difficulty = Math.min(1, this._difficulty + dt * 0.03);

    // Schedule obstacles
    this._obstacleTimer -= dt;
    if (this._obstacleTimer <= 0) {
      this._obstacleTimer = 0.9 + (1.2 - 0.7 * this._difficulty); // slightly faster spawn later
      // Choose a target segment a bit far so it can be seen
      const idx = Math.min(this.renderSegments.length - 1, Math.floor( this.renderSegments.length * 0.7 + Math.random() * 6 ));
      const seg = this.renderSegments[idx];
      if (!seg.obstacle) {
        const gapSize = 0.22 + (0.25 * (1 - this._difficulty)); // smaller gap later
        const gapCenter = 0.25 + Math.random() * 0.5; // avoid extremes
        seg.obstacle = {
          gapMin: Math.max(0.05, gapCenter - gapSize * 0.5),
          gapMax: Math.min(0.95, gapCenter + gapSize * 0.5),
          z: seg.z
        };
        seg.checked = false;
      }
    }
  }

  peekUpcomingObstacle() {
    // Find closest obstacle ahead
    for (let i = 0; i < this.renderSegments.length; i++) {
      const seg = this.renderSegments[i];
      if (seg.obstacle) return seg;
    }
    return null;
  }
}

// Simple fast PRNG
function mulberry32(a) {
  return function() {
    let t = a += 0x6D2B79F5;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  }
}

