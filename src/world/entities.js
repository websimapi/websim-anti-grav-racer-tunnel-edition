export class Player {
  constructor() {
    // Vertical placement in normalized [0..1] of screen
    this.yNorm = 0.5;
    this.yVel = 0;

    // Forward speed
    this.baseSpeed = 28;   // standing cruising speed
    this.maxSpeed = 90;    // full crouch
    this.forwardSpeed = this.baseSpeed;

    // Jump
    this.onGroundY = 0.5;  // nominal track center
    this.jumpVel = -2.4;   // initial upward velocity in normalized units/sec (negative goes up)
    this.gravity = 7.5;    // normalized units/sec^2 pulling back down
    this.isJumping = false;
    this.coyote = 0;       // small buffer to allow late jump
    this.coyoteMax = 0.08;

    // Stabilization
    this.stab = 2.8;       // pull towards input target
    this.drag = 4.0;

    // Post-collision penalty
    this.collisionPenalty = 0;
    this.collisionRecover = 10; // speed units per sec

    // Sound callbacks
    this.onJump = () => {};
    this.onHit = () => {};
  }

  reset() {
    this.yNorm = 0.5;
    this.yVel = 0;
    this.forwardSpeed = this.baseSpeed;
    this.isJumping = false;
    this.coyote = 0;
    this.collisionPenalty = 0;
  }

  updateFromInput(inp, dt) {
    // Speed from crouch/stand
    const targetSpeed = this.baseSpeed + (this.maxSpeed - this.baseSpeed) * inp.crouchDepth - 12 * inp.standLevel;
    // Apply collision penalty but recover smoothly
    const penalty = this.collisionPenalty;
    if (penalty > 0) {
      const recover = this.collisionRecover * dt;
      this.collisionPenalty = Math.max(0, penalty - recover);
    }
    const finalTarget = Math.max(10, targetSpeed - this.collisionPenalty);
    // Smooth to target for responsiveness without jitter
    const lerp = (a, b, t) => a + (b - a) * t;
    this.forwardSpeed = lerp(this.forwardSpeed, finalTarget, 1 - Math.exp(-6 * dt));

    // Vertical control track follows input yNorm (like staying on lane) unless jumping
    if (!this.isJumping) {
      const targetY = inp.yNorm;
      const acc = (targetY - this.yNorm) * this.stab * 6;
      this.yVel += acc * dt;
      // damping
      this.yVel *= Math.max(0, 1 - this.drag * dt);
      this.yNorm += this.yVel * dt;
    } else {
      // Airborne physics: maintain yVel under gravity, but still allow slight influence
      const airControl = 0.6;
      const acc = (inp.yNorm - this.yNorm) * this.stab * airControl;
      this.yVel += acc * dt;
      this.yVel += this.gravity * dt; // gravity pulls down (positive)
      this.yNorm += this.yVel * dt;
      // Land when close to input lane
      if (this.yNorm >= inp.yNorm - 0.005 && this.yVel > 0) {
        this.isJumping = false;
        this.coyote = this.coyoteMax; // small buffer window for immediate re-jump if necessary
        this.yVel = 0;
      }
    }

    // Clamp within track
    this.yNorm = Math.max(0.02, Math.min(0.98, this.yNorm));

    // Jump trigger: respect reduced sensitivity; do not alter forward speed
    if (inp.jump && (this.coyote > 0 || !this.isJumping)) {
      this.isJumping = true;
      this.yVel = this.jumpVel; // strong upward kick
      this.coyote = 0;
      this.onJump();
    }

    // Update coyote timer
    this.coyote = Math.max(0, this.coyote - dt);
  }

  onCollision() {
    // Reduce speed but do not stop; small knock in position for feedback
    this.collisionPenalty = Math.min(30, this.collisionPenalty + 14);
    this.yVel += (Math.random() - 0.5) * 0.6;
    this.onHit();
  }

  stabilize(dt) {
    // If not jumping, gently attract to input to counter slow drift
    if (!this.isJumping) {
      // No-op: handled in updateFromInput
    }
  }
}