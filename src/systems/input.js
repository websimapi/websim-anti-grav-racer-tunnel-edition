// Unified vertical input with calibration and reduced jump sensitivity.
// Sources: pointer (mouse/touch) primary, with optional DeviceOrientation where supported.

export class Input {
  constructor(target, calibratingEl) {
    this.target = target;
    this.calibratingEl = calibratingEl;
    this.viewport = { w: 1, h: 1, dpr: 1 };

    // Raw values
    this.rawY = 0.5; // normalized [0..1] of viewport height
    this.prevRawY = 0.5;
    this.velY = 0; // normalized units per second

    // Calibration
    this.baseline = 0.5;
    this.crouchRange = 0.25; // how far below baseline to count as full crouch
    this.jumpThresholdVel = -1.5; // strong upward flick velocity (neg = up)
    this.jumpCooldown = 0.22; // seconds between jumps
    this.jumpTimer = 0;

    // Smoothing
    this.filter = 0.22; // exponential smoothing factor for input position

    // Interaction state
    this.activePointerId = null;
    this.isPointerActive = false;

    // Device Orientation state
    this.orientation = {
      active: false,
      hasPermission: false,
      beta: 90, // Tilt front-to-back, initial guess
      baselineBeta: 90,
      range: 30, // degrees of tilt for full control range (+/- 15)
    };

    this._bindEvents();
  }

  async requestOrientationPermission() {
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      try {
        const permission = await DeviceOrientationEvent.requestPermission();
        if (permission === 'granted') {
          this.orientation.hasPermission = true;
          return true;
        }
      } catch (e) {
        console.warn('DeviceOrientation permission request failed.', e);
        this.orientation.hasPermission = false;
      }
      return this.orientation.hasPermission;
    }
    // For non-iOS 13+ devices, permission is not needed, assume granted if API exists.
    if (typeof DeviceOrientationEvent !== 'undefined') {
        this.orientation.hasPermission = true;
    }
    return this.orientation.hasPermission;
  }

  setViewportSize(w, h, dpr) {
    this.viewport = { w, h, dpr };
  }

  _bindEvents() {
    // Pointer events
    this.target.addEventListener('pointerdown', (e) => {
      this.target.setPointerCapture(e.pointerId);
      this.activePointerId = e.pointerId;
      this.isPointerActive = true;
      this._updateFromEvent(e);
    }, { passive: true });

    this.target.addEventListener('pointermove', (e) => {
      if (this.activePointerId == null || e.pointerId !== this.activePointerId) return;
      this._updateFromEvent(e);
    }, { passive: true });

    const end = (e) => {
      if (e.pointerId !== this.activePointerId) return;
      this.isPointerActive = false;
      this.activePointerId = null;
    };
    this.target.addEventListener('pointerup', end, { passive: true });
    this.target.addEventListener('pointercancel', end, { passive: true });

    // Wheel support as fallback (scroll to move)
    this._wheelY = 0.5;
    this.target.addEventListener('wheel', (e) => {
      e.preventDefault();
      this._wheelY += Math.sign(e.deltaY) * 0.03;
      this._wheelY = Math.max(0, Math.min(1, this._wheelY));
      if (!this.isPointerActive) {
        this.rawY = this._wheelY;
      }
    }, { passive: false });

    // Device Orientation
    window.addEventListener('deviceorientation', (e) => {
        if (!e.beta || !this.orientation.active) return;
        this.orientation.beta = e.beta;
    }, true);
  }

  _updateFromEvent(e) {
    const rect = this.target.getBoundingClientRect();
    const ny = (e.clientY - rect.top) / Math.max(1, rect.height);
    // Some smoothing right at event
    this.rawY = ny;
  }

  async calibrate() {
    // Show calibrating UI
    this.calibratingEl.classList.remove('hidden');

    // Attempt to get orientation permission and activate if successful
    const orientationOK = await this.requestOrientationPermission();
    if (orientationOK) {
        this.orientation.active = true;
    }

    // Collect samples for 900ms to establish baseline "standing" height.
    const samplesY = [];
    const samplesBeta = [];
    const start = performance.now();
    const duration = 900;
    let now = start;
    let lastY = this.rawY;
    let lastBeta = this.orientation.beta;

    return new Promise((resolve) => {
      const collect = () => {
        now = performance.now();
        const t = now - start;
        // Lightly smooth incoming during calibration
        lastY = lastY * 0.8 + this.rawY * 0.2;
        samplesY.push(lastY);

        if (this.orientation.active) {
          lastBeta = lastBeta * 0.8 + this.orientation.beta * 0.2;
          samplesBeta.push(lastBeta);
        }

        if (t < duration) {
          requestAnimationFrame(collect);
        } else {
          // Use the median to resist outliers
          samplesY.sort((a, b) => a - b);
          const midY = samplesY[Math.floor(samplesY.length / 2)];
          this.baseline = midY;

          if (this.orientation.active && samplesBeta.length > 0) {
            samplesBeta.sort((a, b) => a - b);
            this.orientation.baselineBeta = samplesBeta[Math.floor(samplesBeta.length / 2)];
          }

          // Adaptive crouch range based on viewport (min 0.18)
          this.crouchRange = Math.max(0.18, Math.min(0.35, 0.33));
          this.calibratingEl.classList.add('hidden');
          resolve();
        }
      };
      requestAnimationFrame(collect);
    });
  }

  sample(dt) {
    // If orientation is active and no pointer is down, use tilt controls.
    if (this.orientation.active && !this.isPointerActive) {
        const deltaBeta = this.orientation.beta - this.orientation.baselineBeta;
        const halfRange = this.orientation.range / 2;
        // Map tilt to a value from -1 (up) to 1 (down)
        const tiltNorm = Math.max(-1, Math.min(1, deltaBeta / halfRange));
        // Convert to 0..1 range where down is > 0.5
        this.rawY = 0.5 + tiltNorm * 0.5;
    }

    // Exponential smoothing for stability
    const smoothedY = this.prevRawY * (1 - this.filter) + this.rawY * this.filter;
    const v = (smoothedY - this.prevRawY) / Math.max(dt, 1e-5); // units per sec normalized
    this.prevRawY = smoothedY;

    // Jump detection: require strong upward velocity AND significant upward displacement from baseline
    // Upward means decreasing Y
    this.jumpTimer -= dt;
    let jump = false;
    const upwardDisplacement = (this.baseline - smoothedY); // positive if above baseline
    if (this.jumpTimer <= 0 && v < this.jumpThresholdVel && upwardDisplacement > 0.08) {
      jump = true;
      this.jumpTimer = this.jumpCooldown;
    }

    // Crouch amount: deeper (rawY > baseline) -> more speed
    let crouchDepth = (smoothedY - this.baseline) / this.crouchRange;
    crouchDepth = Math.max(0, Math.min(1, crouchDepth));

    // Stand amount: how far above baseline
    let standLevel = (this.baseline - smoothedY) / this.crouchRange;
    standLevel = Math.max(0, Math.min(1, standLevel));

    // Vertical position target normalized 0..1 for player tracking
    const yNorm = Math.max(0, Math.min(1, smoothedY));

    return {
      yNorm,
      crouchDepth,
      standLevel,
      jump,
      yVelocity: v
    };
  }
}