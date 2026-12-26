import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';

export class PoseTracker {
  constructor() {
    this.landmarker = null;
    this.isReady = false;
    this.isInitializing = false;
    this.lastVideoTime = -1;

    // Adaptive calibration baseline
    this.groundY = 0.84;
    this.standingShoulderY = 0.32;
    this.standingHipY = 0.56;
    this.bodyHeight = 0.62;
    this.calibrated = false;
    this.stillSinceMs = 0;

    // Temporal motion state
    this.prevCenterY = null;
    this.prevTimeMs = 0;
    this.prevLeftWrist = null;
    this.prevRightWrist = null;
    this.wristSpinEnergy = 0;

    this.isAirborne = false;
    this.airborneId = 0;
    this.takeoffTimeMs = 0;
    this.peakTimeMs = 0;
    this.peakClearance = 0;
    this.lastLandTimeMs = 0;
    this.smoothedVelY = 0;

    // EMA buffers
    this.smoothLeftClear = 0;
    this.smoothRightClear = 0;
    this.smoothCenterX = 0.5;
    this.smoothCrossRatio = -0.65;
  }

  async init() {
    if (this.isReady) return true;
    if (this.isInitializing) return false;
    this.isInitializing = true;

    try {
      const vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
      try {
        this.landmarker = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: '/mediapipe/pose_landmarker_lite.task',
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numPoses: 1,
          minPoseDetectionConfidence: 0.45,
          minPosePresenceConfidence: 0.45,
          minTrackingConfidence: 0.45,
        });
      } catch {
        this.landmarker = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: '/mediapipe/pose_landmarker_lite.task',
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numPoses: 1,
          minPoseDetectionConfidence: 0.45,
          minPosePresenceConfidence: 0.45,
          minTrackingConfidence: 0.45,
        });
      }
      this.isReady = true;
      return true;
    } finally {
      this.isInitializing = false;
    }
  }

  requestRecalibrate() {
    this.calibrated = false;
    this.stillSinceMs = 0;
  }

  detect(videoEl, nowMs) {
    if (!this.isReady || !this.landmarker || !videoEl || videoEl.readyState < 2) {
      return this._emptyState('waiting', nowMs);
    }

    if (videoEl.currentTime === this.lastVideoTime) {
      return null;
    }
    this.lastVideoTime = videoEl.currentTime;

    let result;
    try {
      result = this.landmarker.detectForVideo(videoEl, nowMs);
    } catch {
      return this._emptyState('error', nowMs);
    }

    if (!result || !result.landmarks || result.landmarks.length === 0) {
      this.wristSpinEnergy *= 0.9;
      return this._emptyState('no_person', nowMs);
    }

    const raw = result.landmarks[0];
    // Mirror X so screen coordinates behave like a real mirror
    const lm = raw.map((p) => ({
      x: 1 - p.x,
      y: p.y,
      z: p.z,
      visibility: p.visibility ?? 0.8,
    }));

    const nose = lm[0];
    const leftShoulder = lm[11];
    const rightShoulder = lm[12];
    const leftElbow = lm[13];
    const rightElbow = lm[14];
    const leftWrist = lm[15];
    const rightWrist = lm[16];
    const leftHip = lm[23];
    const rightHip = lm[24];
    const leftKnee = lm[25];
    const rightKnee = lm[26];
    const leftAnkle = lm[27];
    const rightAnkle = lm[28];
    const leftHeel = lm[29];
    const rightHeel = lm[30];
    const leftToe = lm[31];
    const rightToe = lm[32];

    const shoulderMidX = (leftShoulder.x + rightShoulder.x) / 2;
    const shoulderMidY = (leftShoulder.y + rightShoulder.y) / 2;
    const hipMidX = (leftHip.x + rightHip.x) / 2;
    const hipMidY = (leftHip.y + rightHip.y) / 2;
    const shoulderWidth = Math.max(0.08, Math.abs(rightShoulder.x - leftShoulder.x));

    // Check lower-body visibility
    const lowerVis = Math.min(
      Math.max(leftAnkle.visibility, leftToe.visibility, leftHeel.visibility),
      Math.max(rightAnkle.visibility, rightToe.visibility, rightHeel.visibility)
    );
    const trackingMode = lowerVis >= 0.38 ? 'full_body' : 'upper_body';

    const leftFootY = Math.max(leftAnkle.y, leftHeel.y, leftToe.y);
    const rightFootY = Math.max(rightAnkle.y, rightHeel.y, rightToe.y);
    const footFloorSample = Math.max(leftFootY, rightFootY);

    const dt = this.prevTimeMs > 0 ? Math.max(0.008, (nowMs - this.prevTimeMs) / 1000) : 0.033;
    const refBodyY = trackingMode === 'full_body' ? (hipMidY * 0.55 + ((leftFootY + rightFootY) / 2) * 0.45) : shoulderMidY;
    const rawVelY = this.prevCenterY !== null ? (this.prevCenterY - refBodyY) / dt : 0; // positive = moving UP
    this.smoothedVelY = this.smoothedVelY * 0.6 + rawVelY * 0.4;
    this.prevCenterY = refBodyY;
    this.prevTimeMs = nowMs;

    // Initial calibration or slow adaptive baseline when standing still
    const torsoHeight = Math.max(0.14, Math.abs(hipMidY - shoulderMidY));
    const estBodyHeight =
      trackingMode === 'full_body'
        ? Math.max(0.32, Math.abs(footFloorSample - Math.min(nose.y, shoulderMidY - torsoHeight * 0.4)))
        : Math.max(0.45, torsoHeight * 3.15);

    if (!this.calibrated) {
      this.standingShoulderY = shoulderMidY;
      this.standingHipY = hipMidY;
      this.bodyHeight = estBodyHeight;
      this.groundY = trackingMode === 'full_body' ? footFloorSample : Math.min(0.95, shoulderMidY + torsoHeight * 2.3);
      this.calibrated = true;
    } else if (Math.abs(this.smoothedVelY) < 0.06 && !this.isAirborne) {
      if (this.stillSinceMs === 0) this.stillSinceMs = nowMs;
      if (nowMs - this.stillSinceMs > 520) {
        const rate = 0.04;
        this.standingShoulderY = this.standingShoulderY * (1 - rate) + shoulderMidY * rate;
        this.standingHipY = this.standingHipY * (1 - rate) + hipMidY * rate;
        this.bodyHeight = this.bodyHeight * (1 - rate) + estBodyHeight * rate;
        if (trackingMode === 'full_body') {
          this.groundY = this.groundY * (1 - rate) + footFloorSample * rate;
        } else {
          this.groundY = Math.min(0.96, this.standingShoulderY + torsoHeight * 2.3);
        }
      }
    } else {
      this.stillSinceMs = 0;
    }

    // Foot clearance normalized by bodyHeight
    let rawLeftClear = 0;
    let rawRightClear = 0;
    if (trackingMode === 'full_body') {
      rawLeftClear = Math.max(0, (this.groundY - leftFootY) / this.bodyHeight);
      rawRightClear = Math.max(0, (this.groundY - rightFootY) / this.bodyHeight);
    } else {
      const upperLift = Math.max(0, (this.standingShoulderY - shoulderMidY) / this.bodyHeight);
      rawLeftClear = upperLift;
      rawRightClear = upperLift;
    }

    this.smoothLeftClear = this.smoothLeftClear * 0.42 + rawLeftClear * 0.58;
    this.smoothRightClear = this.smoothRightClear * 0.42 + rawRightClear * 0.58;
    const avgClearance = (this.smoothLeftClear + this.smoothRightClear) / 2;

    // Airborne state machine for double-under & early/late diagnosis
    const airborneEnter = 0.028;
    const airborneExit = 0.018;
    if (!this.isAirborne && avgClearance >= airborneEnter) {
      this.isAirborne = true;
      this.airborneId += 1;
      this.takeoffTimeMs = nowMs;
      this.peakTimeMs = nowMs;
      this.peakClearance = avgClearance;
    } else if (this.isAirborne) {
      if (avgClearance >= this.peakClearance) {
        this.peakClearance = avgClearance;
        this.peakTimeMs = nowMs;
      }
      if (avgClearance <= airborneExit && this.smoothedVelY <= 0.02) {
        this.isAirborne = false;
        this.lastLandTimeMs = nowMs;
      }
    }

    // Mirror X convention: anatomical leftWrist sits left (lower X) when open,
    // rightWrist sits right (higher X) when open.
    // Wait: MediaPipe index 15 = person's anatomical LEFT hand. Facing camera mirrored:
    // Person's LEFT hand moves to RIGHT side of screen (higher X) when open!
    // So in mirrored view: open => rightWrist.x < leftWrist.x => (rightWrist.x - leftWrist.x) < 0.
    // Handle both conventions cleanly by measuring relative to shoulder side:
    const leftSideDir = Math.sign(leftShoulder.x - rightShoulder.x) || 1;
    // Signed distance indicating how far each wrist crossed past the opposite side relative to shoulders:
    const rawCrossRatio = ((rightWrist.x - leftWrist.x) * leftSideDir) / shoulderWidth;
    this.smoothCrossRatio = this.smoothCrossRatio * 0.45 + rawCrossRatio * 0.55;

    let armState = 'open';
    if (this.smoothCrossRatio > 0.16) {
      armState = 'crossed';
    } else if (this.smoothCrossRatio >= -0.15) {
      armState = 'narrow';
    } else {
      armState = 'open';
    }

    // Wrist spin energy for optional wrist-turn mode
    let wristSpeed = 0;
    if (this.prevLeftWrist && this.prevRightWrist) {
      const dl = Math.hypot(leftWrist.x - this.prevLeftWrist.x, leftWrist.y - this.prevLeftWrist.y);
      const dr = Math.hypot(rightWrist.x - this.prevRightWrist.x, rightWrist.y - this.prevRightWrist.y);
      wristSpeed = (dl + dr) / (2 * dt);
    }
    this.prevLeftWrist = { x: leftWrist.x, y: leftWrist.y };
    this.prevRightWrist = { x: rightWrist.x, y: rightWrist.y };
    const instantEnergy = Math.min(1.6, wristSpeed / 0.85);
    this.wristSpinEnergy = Math.max(instantEnergy, this.wristSpinEnergy * 0.91);

    const rawCenterX = (shoulderMidX + hipMidX) / 2;
    this.smoothCenterX = this.smoothCenterX * 0.6 + rawCenterX * 0.4;

    return {
      source: 'camera',
      hasPerson: true,
      trackingMode,
      status: trackingMode === 'full_body' ? 'ok' : 'upper_body',
      centerX: Math.min(0.92, Math.max(0.08, this.smoothCenterX)),
      groundY: this.groundY,
      bodyHeight: this.bodyHeight,
      shoulderWidth,
      crossRatio: this.smoothCrossRatio,
      armState,
      wristSpinEnergy: this.wristSpinEnergy,
      verticalVelocity: this.smoothedVelY,
      isAirborne: this.isAirborne,
      airborneId: this.airborneId,
      takeoffTimeMs: this.takeoffTimeMs,
      peakTimeMs: this.peakTimeMs,
      peakClearance: this.peakClearance,
      lastLandTimeMs: this.lastLandTimeMs,
      leftFoot: {
        x: leftToe.x,
        y: leftFootY,
        clearance: this.smoothLeftClear,
      },
      rightFoot: {
        x: rightToe.x,
        y: rightFootY,
        clearance: this.smoothRightClear,
      },
      joints: {
        head: { x: nose.x, y: nose.y },
        leftShoulder: { x: leftShoulder.x, y: leftShoulder.y },
        rightShoulder: { x: rightShoulder.x, y: rightShoulder.y },
        leftElbow: { x: leftElbow.x, y: leftElbow.y },
        rightElbow: { x: rightElbow.x, y: rightElbow.y },
        leftWrist: { x: leftWrist.x, y: leftWrist.y },
        rightWrist: { x: rightWrist.x, y: rightWrist.y },
        leftHip: { x: leftHip.x, y: leftHip.y },
        rightHip: { x: rightHip.x, y: rightHip.y },
        leftKnee: { x: leftKnee.x, y: leftKnee.y },
        rightKnee: { x: rightKnee.x, y: rightKnee.y },
        leftAnkle: { x: leftAnkle.x, y: leftAnkle.y },
        rightAnkle: { x: rightAnkle.x, y: rightAnkle.y },
      },
    };
  }

  _emptyState(status, nowMs) {
    return {
      source: 'camera',
      hasPerson: false,
      trackingMode: 'none',
      status,
      centerX: this.smoothCenterX,
      groundY: this.groundY,
      bodyHeight: this.bodyHeight,
      shoulderWidth: 0.14,
      crossRatio: -0.65,
      armState: 'open',
      wristSpinEnergy: 0,
      verticalVelocity: 0,
      isAirborne: false,
      airborneId: this.airborneId,
      takeoffTimeMs: this.takeoffTimeMs,
      peakTimeMs: this.peakTimeMs,
      peakClearance: this.peakClearance,
      lastLandTimeMs: this.lastLandTimeMs || nowMs,
      leftFoot: { x: this.smoothCenterX - 0.04, y: this.groundY, clearance: 0 },
      rightFoot: { x: this.smoothCenterX + 0.04, y: this.groundY, clearance: 0 },
      joints: null,
    };
  }

  dispose() {
    if (this.landmarker) {
      try {
        this.landmarker.close();
      } catch {
        // ignore
      }
      this.landmarker = null;
    }
    this.isReady = false;
  }
}
