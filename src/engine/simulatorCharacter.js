export class SimulatorCharacter {
  constructor() {
    this.groundY = 0.84;
    this.bodyHeight = 0.56;
    this.shoulderWidth = 0.12;

    this.centerX = 0.5;
    this.targetX = 0.5;
    this.moveInputDir = 0;

    // Vertical jump physics (normalized clearance fraction of bodyHeight)
    this.clearance = 0;
    this.velClear = 0;
    this.crouchAmount = 0;
    this.gravity = 3.2; // bodyHeights / s^2

    // Arm crossing animation (-0.75 open -> +0.46 deep X)
    this.crossTarget = false;
    this.crossProgress = 0; // 0 = open, 1 = deep X

    // Airtime tracking (identical schema to PoseTracker)
    this.isAirborne = false;
    this.airborneId = 0;
    this.takeoffTimeMs = 0;
    this.peakTimeMs = 0;
    this.peakClearance = 0;
    this.lastLandTimeMs = 0;

    // Subtle simulated wrist spin pulse
    this.wristSpinPhase = 0;
  }

  resetPosition(centerX = 0.5) {
    this.centerX = centerX;
    this.targetX = centerX;
    this.clearance = 0;
    this.velClear = 0;
    this.crouchAmount = 0;
    this.isAirborne = false;
  }

  triggerJump(kind = 'normal', nowMs = performance.now()) {
    // Allow tiny coyote buffering near landing so kids feel crisp control
    if (this.clearance > 0.035 && this.velClear > -0.25) return false;
    // Normal: ~0.44s airtime, ~0.095 peak clearance
    // High (2단용): ~0.68s airtime, ~0.165 peak clearance
    const takeoffVel = kind === 'high' ? 1.09 : 0.78;
    this.velClear = takeoffVel;
    this.clearance = Math.max(this.clearance, 0.008);
    this.crouchAmount = 0.85;
    this.isAirborne = true;
    this.airborneId += 1;
    this.takeoffTimeMs = nowMs;
    this.peakTimeMs = nowMs;
    this.peakClearance = this.clearance;
    return true;
  }

  setCross(crossed) {
    this.crossTarget = Boolean(crossed);
  }

  toggleCross() {
    this.crossTarget = !this.crossTarget;
    return this.crossTarget;
  }

  nudgeHorizontal(dir) {
    // Step smoothly toward zone centers on button taps
    const step = 0.14 * dir;
    this.targetX = Math.min(0.84, Math.max(0.16, this.targetX + step));
  }

  setHorizontalInput(dir) {
    this.moveInputDir = dir;
  }

  update(dtSec, nowMs, ropeSpinning = true) {
    const dt = Math.min(0.05, Math.max(0.001, dtSec));

    // Horizontal motion (long rope enter mode)
    if (this.moveInputDir !== 0) {
      this.targetX = Math.min(0.84, Math.max(0.16, this.targetX + this.moveInputDir * 0.52 * dt));
    }
    this.centerX += (this.targetX - this.centerX) * Math.min(1, dt * 11);

    // Vertical jump projectile physics
    if (this.clearance > 0 || this.velClear > 0) {
      this.clearance += this.velClear * dt;
      this.velClear -= this.gravity * dt;

      if (this.clearance >= this.peakClearance) {
        this.peakClearance = this.clearance;
        this.peakTimeMs = nowMs;
      }

      if (this.clearance <= 0) {
        this.clearance = 0;
        this.velClear = 0;
        if (this.isAirborne) {
          this.isAirborne = false;
          this.lastLandTimeMs = nowMs;
          this.crouchAmount = 0.65;
        }
      }
    }

    this.crouchAmount = Math.max(0, this.crouchAmount - dt * 4.2);

    // Smooth wrist crossing interpolation (~0.14s)
    const targetProg = this.crossTarget ? 1 : 0;
    const crossRate = dt / 0.14;
    if (this.crossProgress < targetProg) {
      this.crossProgress = Math.min(1, this.crossProgress + crossRate);
    } else if (this.crossProgress > targetProg) {
      this.crossProgress = Math.max(0, this.crossProgress - crossRate);
    }

    const crossRatio = -0.75 + this.crossProgress * 1.21; // -0.75 -> +0.46
    let armState = 'open';
    if (crossRatio > 0.16) armState = 'crossed';
    else if (crossRatio >= -0.15) armState = 'narrow';

    if (ropeSpinning) {
      this.wristSpinPhase += dt * 7.2;
    }

    // Build virtual articulated joints matching PoseTracker coordinate space
    const liftPx = this.clearance * this.bodyHeight;
    const crouchDip = this.crouchAmount * 0.032;
    const ankleY = this.groundY - liftPx;
    const kneeTuck = this.clearance > 0.08 ? (this.clearance - 0.06) * 0.45 : 0;
    const hipY = ankleY - 0.23 + crouchDip + kneeTuck * 0.1;
    const shoulderY = hipY - 0.19;
    const headY = shoulderY - 0.088;

    const cx = this.centerX;
    const hs = this.shoulderWidth / 2;

    const wristSpinX = Math.cos(this.wristSpinPhase) * 0.008;
    const wristSpinY = Math.sin(this.wristSpinPhase) * 0.014;

    // Right wrist goes toward left pocket when crossing; left wrist goes toward right pocket
    const openSpread = hs + 0.06;
    const crossedReach = hs + 0.035;
    const wristBaseY = hipY + 0.03 + wristSpinY;

    // Screen-left side = anatomical right hand in mirror
    const rightWristX = cx - openSpread + this.crossProgress * (openSpread + crossedReach) + wristSpinX;
    const leftWristX = cx + openSpread - this.crossProgress * (openSpread + crossedReach) - wristSpinX;
    const rightWristY = wristBaseY + this.crossProgress * 0.02;
    const leftWristY = wristBaseY - this.crossProgress * 0.008;

    const kneeBendX = this.crouchAmount * 0.026 + (this.clearance > 0.05 ? 0.02 : 0);
    const kneeY = (hipY + ankleY) / 2 + crouchDip * 0.4 - kneeTuck * 0.22;

    const elbowSpread = 0.095 - this.crossProgress * 0.038;

    return {
      source: 'simulator',
      hasPerson: true,
      trackingMode: 'full_body',
      status: 'ok',
      centerX: cx,
      groundY: this.groundY,
      bodyHeight: this.bodyHeight,
      shoulderWidth: this.shoulderWidth,
      crossRatio,
      armState,
      wristSpinEnergy: 1.0,
      verticalVelocity: this.velClear * this.bodyHeight,
      isAirborne: this.isAirborne,
      airborneId: this.airborneId,
      takeoffTimeMs: this.takeoffTimeMs,
      peakTimeMs: this.peakTimeMs,
      peakClearance: this.peakClearance,
      lastLandTimeMs: this.lastLandTimeMs,
      crouchAmount: this.crouchAmount,
      leftFoot: { x: cx + 0.026, y: ankleY, clearance: this.clearance },
      rightFoot: { x: cx - 0.026, y: ankleY, clearance: this.clearance },
      joints: {
        head: { x: cx, y: headY },
        leftShoulder: { x: cx + hs, y: shoulderY },
        rightShoulder: { x: cx - hs, y: shoulderY },
        leftElbow: { x: cx + elbowSpread, y: shoulderY + 0.115 },
        rightElbow: { x: cx - elbowSpread, y: shoulderY + 0.115 },
        leftWrist: { x: leftWristX, y: leftWristY },
        rightWrist: { x: rightWristX, y: rightWristY },
        leftHip: { x: cx + 0.038, y: hipY },
        rightHip: { x: cx - 0.038, y: hipY },
        leftKnee: { x: cx + 0.034 + kneeBendX, y: kneeY },
        rightKnee: { x: cx - 0.034 - kneeBendX, y: kneeY },
        leftAnkle: { x: cx + 0.026, y: ankleY },
        rightAnkle: { x: cx - 0.026, y: ankleY },
      },
    };
  }
}
