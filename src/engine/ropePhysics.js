const TWO_PI = Math.PI * 2;

export const SPEED_PRESETS = {
  slowest: { label: '아주 천천히', rpm: 40 },
  slow: { label: '천천히', rpm: 54 },
  normal: { label: '보통', rpm: 72 },
  fast: { label: '빠르게', rpm: 92 },
};

export function getZoneForX(centerX) {
  if (centerX < 0.34) return 'left_wait';
  if (centerX > 0.66) return 'right_exit';
  return 'center_jump';
}

export class RopePhysicsEngine {
  constructor() {
    this.mode = 'single'; // 'single' | 'double' | 'crisscross' | 'longrope'
    this.submode = 'standard';
    this.speedKey = 'slow';
    this.turnMode = 'auto'; // 'auto' | 'wrist'

    this.running = true;
    this.state = 'spinning'; // 'spinning' | 'snagged' | 'paused'
    this.theta = 1.65 * Math.PI; // start behind back rising overhead
    this.prevTheta = this.theta;
    this.totalRevolutions = 0;

    // Snag state
    this.snagTimer = 0;
    this.snagDuration = 1.15;
    this.lastSnag = null;
    this.whooshPlayedThisTurn = false;

    // Scoring
    this.jumps = 0;
    this.combo = 0;
    this.bestCombo = 0;

    // Double-under state
    this.drillBeat = 0; // 0 = 1st single, 1 = 2nd single, 2 = double-under!
    this.doubleSpinActive = false;
    this.doublePassIndex = 0; // 0 idle, 1 awaiting 1st pass, 2 awaiting 2nd pass
    this.doublePass1AirborneId = -1;
    this.doublePass1TimeMs = 0;
    this.doubleCooldown = 0;

    // Crisscross state
    this.crossTurnIndex = 0; // alternating: even = open, odd = X-cross

    // Long-rope entry state
    this.prevZone = 'left_wait';
    this.longEntryState = 'waiting'; // 'waiting' | 'inside' | 'exit_ready' | 'completed'
    this.longInsideJumps = 0;
    this.longTargetJumps = 3;

    // Diagnostic readout cache
    this.requiredClearance = 0.042;
    this.isDoubleTurnNow = false;
    this.expectsCrossNow = false;
    this.lastEvent = null;
  }

  setMode(mode, submode = null) {
    this.mode = mode;
    if (submode) {
      this.submode = submode;
    } else if (mode === 'double') {
      this.submode = 'drill';
    } else if (mode === 'crisscross') {
      this.submode = 'alt';
    } else if (mode === 'longrope') {
      this.submode = 'inplace';
    } else {
      this.submode = 'standard';
    }
    this.resetCycle();
  }

  setSubmode(submode) {
    this.submode = submode;
    this.resetCycle();
  }

  setSpeed(speedKey) {
    if (SPEED_PRESETS[speedKey]) {
      this.speedKey = speedKey;
    }
  }

  setTurnMode(turnMode) {
    this.turnMode = turnMode === 'wrist' ? 'wrist' : 'auto';
  }

  resetCycle() {
    this.state = 'spinning';
    this.theta = 1.65 * Math.PI;
    this.prevTheta = this.theta;
    this.snagTimer = 0;
    this.lastSnag = null;
    this.whooshPlayedThisTurn = false;
    this.drillBeat = 0;
    this.doubleSpinActive = false;
    this.doublePassIndex = 0;
    this.doublePass1AirborneId = -1;
    this.doubleCooldown = 0;
    this.crossTurnIndex = 0;
    this.prevZone = 'left_wait';
    this.longEntryState = 'waiting';
    this.longInsideJumps = 0;
    this.combo = 0;
    this._refreshExpectations(0.5);
  }

  resetScores() {
    this.jumps = 0;
    this.combo = 0;
    this.bestCombo = 0;
  }

  _refreshExpectations(centerX) {
    const baseReq = 0.042;
    if (this.mode === 'longrope') {
      const distPenalty = 0.14 * Math.pow(Math.abs(centerX - 0.5) / 0.25, 2);
      this.requiredClearance = Math.min(0.24, baseReq + distPenalty);
    } else {
      this.requiredClearance = baseReq;
    }

    this.expectsCrossNow =
      this.mode === 'crisscross' &&
      (this.submode === 'continuous' || this.crossTurnIndex % 2 === 1);

    this.isDoubleTurnNow =
      this.mode === 'double' &&
      (this.submode === 'continuous' || this.drillBeat === 2);
  }

  getCadenceLabel() {
    if (this.mode === 'double') {
      if (this.submode === 'continuous') return '연속 2단 도전! 높~이 뛰어요 🔥';
      if (this.drillBeat === 0) return '박자 1/3: 가볍게 1단! (하나)';
      if (this.drillBeat === 1) return '박자 2/3: 가볍게 1단! (둘)';
      return '박자 3/3: 지금 높~이! 2단 쌩쌩! 🔥';
    }
    if (this.mode === 'crisscross') {
      if (this.submode === 'continuous') return '연속 엑스자! 손을 반대쪽 주머니로 🙅';
      return this.crossTurnIndex % 2 === 1
        ? '이번 차례: X자로 깊숙이 교차! 🙅'
        : '이번 차례: 팔을 활짝 벌려 기본! 👐';
    }
    if (this.mode === 'longrope') {
      if (this.submode === 'inplace') return '중앙 배(낮은 곳)에 서서 리듬 점프!';
      if (this.longEntryState === 'waiting') return '줄이 바닥을 탁 치고 올라갈 때 오른쪽으로 쏙!';
      if (this.longEntryState === 'inside') {
        const left = Math.max(0, this.longTargetJumps - this.longInsideJumps);
        return `나이스 입장! 중앙에서 ${left}번 더 폴짝!`;
      }
      return '성공! 이제 오른쪽 골인존으로 쏙 빠져나와요! 🏁';
    }
    return '';
  }

  step(dtSec, nowMs, pose) {
    const events = [];
    const dt = Math.min(0.05, Math.max(0.001, dtSec));
    const centerX = pose ? pose.centerX : 0.5;
    this._refreshExpectations(centerX);

    if (!this.running) {
      return events;
    }

    // Hands-free snag recovery
    if (this.state === 'snagged') {
      this.snagTimer -= dt;
      if (this.snagTimer <= 0) {
        this.state = 'spinning';
        this.theta = 1.65 * Math.PI;
        this.prevTheta = this.theta;
        this.whooshPlayedThisTurn = false;
        this.lastSnag = null;
        this.doubleSpinActive = false;
        this.doublePassIndex = 0;
        this.doublePass1AirborneId = -1;
        if (this.mode === 'longrope' && this.submode === 'enter') {
          this.longEntryState = 'waiting';
          this.longInsideJumps = 0;
        }
        events.push({ type: 'recovered' });
      }
      return events;
    }

    // Track zone transitions in long-rope entry mode
    const currZone = getZoneForX(centerX);
    if (this.mode === 'longrope' && this.submode === 'enter' && pose?.hasPerson) {
      if (this.prevZone === 'left_wait' && currZone === 'center_jump') {
        // Check if rope is sweeping DOWN in front (overhead/shoulder snag!)
        if (this.theta >= 0.28 * Math.PI && this.theta <= 0.92 * Math.PI) {
          this._triggerSnag(events, {
            hitLocation: 'shoulder',
            reason: 'entry_overhead',
            title: '앗, 내려오는 큰 줄에 어깨가 걸렸어요!',
            detail: '줄이 바닥을 "탁!" 치고 위로 올라갈 때 쏙 들어가 봐요.',
            voice: '내려오는 줄에 걸렸어요. 바닥을 치고 올라갈 때 들어가요!',
          });
          this.prevZone = currZone;
          return events;
        }
        this.longEntryState = 'inside';
        this.longInsideJumps = 0;
        events.push({
          type: 'entry_success',
          title: '나이스 입장! 🎉',
          detail: `중앙 점프존에서 ${this.longTargetJumps}번 뛰어봐요!`,
          voice: '나이스 입장! 중앙에서 세 번 뛰어봐요!',
        });
      } else if (
        (this.longEntryState === 'exit_ready' || this.longInsideJumps >= this.longTargetJumps) &&
        currZone === 'right_exit' &&
        this.prevZone !== 'right_exit'
      ) {
        this.jumps += 1;
        this.combo += 1;
        this.bestCombo = Math.max(this.bestCombo, this.combo);
        this.longEntryState = 'waiting';
        this.longInsideJumps = 0;
        events.push({
          type: 'longrope_run_complete',
          title: '긴줄 통과 대성공!! 🏆',
          detail: '줄에 한 번도 안 걸리고 멋지게 들어갔다 나왔어요!',
          voice: '긴줄 통과 대성공! 정말 멋져요!',
          combo: this.combo,
          jumps: this.jumps,
        });
      }
    }
    this.prevZone = currZone;

    // Compute angular speed omega (rad/s)
    const preset = SPEED_PRESETS[this.speedKey] || SPEED_PRESETS.slow;
    let rpm = preset.rpm;
    if (this.turnMode === 'wrist' && this.mode !== 'longrope' && pose?.source === 'camera') {
      const energy = pose.wristSpinEnergy || 0;
      rpm = energy > 0.14 ? preset.rpm * Math.min(1.35, Math.max(0.55, energy)) : preset.rpm * 0.2;
    }

    let omega = (rpm / 60) * TWO_PI;

    // Mode-specific angular velocity shaping
    if (this.mode === 'longrope') {
      // Heavy pendulum feel: slower at top peak, faster rushing toward floor
      omega *= 1 + 0.18 * Math.sin(this.theta);
    } else if (this.mode === 'double') {
      // Even at slow/slowest base rhythms, the whip phase must spin fast enough
      // for two passes to physically fit inside one high-jump airtime (~0.60s usable).
      const minPass1Omega = (128 / 60) * TWO_PI; // ~0.47s / rev
      const minPass2Omega = (158 / 60) * TWO_PI; // ~0.38s / rev
      if (this.submode === 'continuous') {
        if (this.doublePassIndex === 2) {
          this.doubleSpinActive = true;
          omega = Math.max(omega * 2.45, minPass2Omega);
        } else if (this.theta >= 1.82 * Math.PI || this.theta < 0.16 * Math.PI) {
          // Brief recovery at the top between double-unders
          omega *= 0.85;
          this.doubleSpinActive = true;
        } else {
          // Double-revolution whip speed
          this.doubleSpinActive = true;
          omega = pose?.isAirborne
            ? Math.max(omega * 2.3, minPass2Omega)
            : Math.max(omega * 2.15, minPass1Omega);
        }
      } else if (this.drillBeat === 2) {
        // 1-1-2 drill: on beat 3, kick into double-speed once rope starts dropping overhead
        if (this.doublePassIndex === 2) {
          this.doubleSpinActive = true;
          omega = Math.max(omega * 2.5, minPass2Omega);
        } else if (this.theta >= 0.08 * Math.PI) {
          this.doubleSpinActive = true;
          omega = pose?.isAirborne
            ? Math.max(omega * 2.3, minPass2Omega)
            : Math.max(omega * 2.15, minPass1Omega);
        } else if (pose?.isAirborne) {
          this.doubleSpinActive = true;
          omega = Math.max(omega * 2.3, minPass2Omega);
        }
      } else {
        this.doubleSpinActive = false;
      }
    }

    this.prevTheta = this.theta;
    this.theta += omega * dt;

    // Whoosh sound cue as rope whips down in front
    if (!this.whooshPlayedThisTurn && this.prevTheta < 0.55 * Math.PI && this.theta >= 0.55 * Math.PI) {
      this.whooshPlayedThisTurn = true;
      events.push({ type: 'whoosh', intensity: this.doubleSpinActive ? 1.5 : 1.0 });
    }

    // Wrap 2*pi
    if (this.theta >= TWO_PI) {
      this.theta -= TWO_PI;
      this.whooshPlayedThisTurn = false;
      this.totalRevolutions += 1;
    }

    // Floor sweep collision check when crossing theta = PI
    const crossedFloor = this.prevTheta < Math.PI && this.theta >= Math.PI;
    if (crossedFloor) {
      this._handleFloorSweep(events, nowMs, pose, currZone);
    }

    return events;
  }

  _handleFloorSweep(events, nowMs, pose, currZone) {
    // Always tap the floor sound
    events.push({ type: 'floor_tap' });

    if (!pose || !pose.hasPerson) {
      return;
    }

    // Long rope entry mode: waiting safely in left/right zone skips collision
    if (this.mode === 'longrope' && this.submode === 'enter') {
      const outside = Math.abs(pose.centerX - 0.5) > 0.22;
      if (outside) {
        if (currZone === 'left_wait') {
          events.push({
            type: 'entry_cue',
            title: '바닥 탁! 지금 들어가요!',
            detail: '줄이 올라갈 때 오른쪽으로 쏙 이동해 보세요.',
          });
        }
        return;
      }
    }

    const req = this.requiredClearance;
    const leftClear = pose.leftFoot.clearance;
    const rightClear = pose.rightFoot.clearance;
    const leftOk = leftClear >= req;
    const rightOk = rightClear >= req;

    // 1. Crisscross arm-cross check on X-turns
    if (this.expectsCrossNow) {
      if (pose.armState === 'open') {
        this._triggerSnag(events, {
          hitLocation: 'arms',
          reason: 'uncrossed',
          title: '엑스자 차례예요! 팔을 교차해 주세요',
          detail: '양손을 배 앞에서 X자로 깊숙이 교차해야 줄이 안 걸려요!',
          voice: '엑스자 차례예요! 양손을 반대쪽 주머니로 쏙!',
        });
        return;
      }
      if (pose.armState === 'narrow') {
        this._triggerSnag(events, {
          hitLocation: 'arms',
          reason: 'narrow_cross',
          title: '손이 가운데서 멈춰 고리가 좁아요!',
          detail: '양손목을 반대쪽 골반 옆까지 조금만 더 깊게 교차해 보세요.',
          voice: '고리가 좁아요! 손을 더 깊숙이 교차해 봐요.',
        });
        return;
      }
    }

    // 2. Foot clearance check
    if (!leftOk || !rightOk) {
      if (this.mode === 'double' && this.doublePassIndex === 2) {
        this._triggerSnag(events, {
          hitLocation: 'both_feet',
          reason: 'double_second_hit',
          title: '1회전은 넘었는데 두 번째 줄에 걸렸어요!',
          detail: '조금 더 높이 점프하고 공중에서 무릎을 살짝 당겨 봐요!',
          voice: '두 번째 줄에 걸렸어요! 더 높이 점프해 봐요!',
        });
        return;
      }

      if (leftOk && !rightOk && rightClear < req * 0.65) {
        this._triggerSnag(events, {
          hitLocation: 'right_foot',
          reason: 'one_foot',
          title: '앗, 오른발이 줄에 걸렸어요!',
          detail: '두 발을 자석처럼 나란히 모아서 동시에 폴짝 뛰어봐요.',
          voice: '오른발이 걸렸어요! 두 발을 모아 뛰어봐요.',
        });
        return;
      }

      if (rightOk && !leftOk && leftClear < req * 0.65) {
        this._triggerSnag(events, {
          hitLocation: 'left_foot',
          reason: 'one_foot',
          title: '앗, 왼발이 줄에 걸렸어요!',
          detail: '두 발을 자석처럼 나란히 모아서 동시에 폴짝 뛰어봐요.',
          voice: '왼발이 걸렸어요! 두 발을 모아 뛰어봐요.',
        });
        return;
      }

      if (pose.lastLandTimeMs > 0 && nowMs - pose.lastLandTimeMs < 380) {
        this._triggerSnag(events, {
          hitLocation: 'both_feet',
          reason: 'too_early',
          title: '조금 일찍 뛰었어요!',
          detail: '줄이 눈앞으로 내려오고 바닥 원이 초록색일 때 점프해 보세요.',
          voice: '조금 일찍 뛰었어요! 줄을 보고 뛰어봐요.',
        });
        return;
      }

      if (pose.verticalVelocity > 0.04) {
        this._triggerSnag(events, {
          hitLocation: 'both_feet',
          reason: 'too_late',
          title: '조금 늦었어요!',
          detail: '바닥 타이밍 원이 완전히 모이기 직전에 폴짝 출발!',
          voice: '조금 늦었어요! 조금만 빨리 뛰어봐요.',
        });
        return;
      }

      if (Math.max(leftClear, rightClear) > req * 0.35) {
        const extraHint =
          this.mode === 'longrope' && Math.abs(pose.centerX - 0.5) > 0.14
            ? '줄 가장자리는 높아요! 정중앙에 서서 뛰어보세요.'
            : '박자는 아주 좋았어요! 무릎을 살짝 굽혔다 조금 더 높이 폴짝!';
        this._triggerSnag(events, {
          hitLocation: 'both_feet',
          reason: 'too_low',
          title: '조금 낮아서 발끝에 스쳤어요!',
          detail: extraHint,
          voice: '조금만 더 높이 폴짝 뛰어봐요!',
        });
        return;
      }

      this._triggerSnag(events, {
        hitLocation: 'both_feet',
        reason: 'no_jump',
        title: '줄에 발이 걸렸어요!',
        detail: '바닥 타이밍 원이 초록색으로 모일 때 두 발로 폴짝 뛰어보세요.',
        voice: '줄에 걸렸어요! 다시 같이 뛰어요.',
      });
      return;
    }

    // 3. Cleared floor sweep! Handle mode-specific scoring
    const timingOffsetMs = Math.max(
      -220,
      Math.min(220, Math.round(nowMs - (pose.peakTimeMs || nowMs)))
    );
    const absOffset = Math.abs(timingOffsetMs);
    const rating = absOffset <= 75 ? 'PERFECT' : absOffset <= 145 ? 'GOOD' : 'CLOSE';

    if (this.mode === 'double' && this.isDoubleTurnNow) {
      if (this.doublePassIndex < 2) {
        // First pass in a double-under revolution!
        this.doublePassIndex = 2;
        this.doublePass1AirborneId = pose.airborneId;
        this.doublePass1TimeMs = nowMs;
        events.push({
          type: 'double_pass_1',
          title: '1회전 통과! 계속 떠 있어요!',
          detail: '발 떼고 그대로! 두 번째 줄이 곧 지나가요!',
        });
        return;
      }

      // Second pass! Ensure continuous single jump
      if (pose.airborneId !== this.doublePass1AirborneId) {
        this._triggerSnag(events, {
          hitLocation: 'both_feet',
          reason: 'double_two_bounces',
          title: '중간에 바닥을 밟았어요!',
          detail: '한 번 높이 점프하는 동안 줄이 두 번 지나가야 2단 넘기예요!',
          voice: '한 번 높이 점프할 때 두 번 돌려야 해요!',
        });
        return;
      }

      // True Double-Under Success!
      this.doublePassIndex = 0;
      this.doubleSpinActive = false;
      this.doublePass1AirborneId = -1;
      if (this.submode === 'drill') {
        this.drillBeat = 0;
      }
      this.jumps += 1;
      this.combo += 1;
      this.bestCombo = Math.max(this.bestCombo, this.combo);
      events.push({
        type: 'clear',
        isDouble: true,
        rating,
        timingOffsetMs,
        title: '2단 쌩쌩이 대성공! 🔥',
        detail: '공중에서 한 번에 두 바퀴를 멋지게 넘었어요!',
        voice: '우와! 2단 넘기 성공!',
        combo: this.combo,
        jumps: this.jumps,
      });
      return;
    }

    // Standard single / alternating drill / crisscross / longrope clear
    const openTurnWarn =
      this.mode === 'crisscross' &&
      this.submode === 'alt' &&
      !this.expectsCrossNow &&
      pose.armState === 'crossed';

    this.jumps += 1;
    this.combo += 1;
    this.bestCombo = Math.max(this.bestCombo, this.combo);

    if (this.mode === 'double' && this.submode === 'drill') {
      this.drillBeat = Math.min(2, this.drillBeat + 1);
    } else if (this.mode === 'crisscross' && this.submode === 'alt') {
      this.crossTurnIndex += 1;
    } else if (this.mode === 'longrope' && this.submode === 'enter') {
      this.longInsideJumps += 1;
      if (this.longInsideJumps >= this.longTargetJumps) {
        this.longEntryState = 'exit_ready';
      }
    }

    const title =
      this.mode === 'crisscross' && this.expectsCrossNow
        ? '엑스자 점프 성공! 🙅✨'
        : this.mode === 'longrope' && this.longEntryState === 'exit_ready'
          ? '통과 준비 완료! 오른쪽으로 쏙!'
          : rating === 'PERFECT'
            ? '퍼펙트! 🌟'
            : rating === 'GOOD'
              ? '나이스 점프! 👍'
              : '좋아요! 통과!';

    const detail = openTurnWarn
      ? '이번엔 팔을 활짝 벌려 기본으로 뛰는 차례예요!'
      : this.mode === 'double' && this.submode === 'drill' && this.drillBeat === 2
        ? '다음 박자는 2단 넘기! 높이 점프할 준비!'
        : this.mode === 'longrope' && this.longEntryState === 'exit_ready'
          ? '세 번 다 뛰었어요! 오른쪽 골인존으로 빠져나오세요!'
          : rating === 'PERFECT'
            ? '줄 타이밍과 점프 최고점이 딱 맞았어요!'
            : timingOffsetMs < 0
              ? '아주 살짝 일찍 뛰었어요. 그래도 깔끔하게 통과!'
              : '아주 살짝 늦게 뛰었어요. 그래도 깔끔하게 통과!';

    events.push({
      type: 'clear',
      isDouble: false,
      isCross: this.mode === 'crisscross' && this.expectsCrossNow,
      rating,
      timingOffsetMs,
      title,
      detail,
      warn: openTurnWarn,
      voice:
        this.mode === 'longrope' && this.longEntryState === 'exit_ready'
          ? '좋아요! 이제 오른쪽으로 쏙 나오세요!'
          : this.mode === 'double' && this.submode === 'drill' && this.drillBeat === 2
            ? '다음은 높이! 2단 쌩쌩!'
            : this.combo === 3 || this.combo === 10
              ? `${this.combo}번 연속 성공!`
              : '',
      combo: this.combo,
      jumps: this.jumps,
    });
  }

  _triggerSnag(events, info) {
    this.state = 'snagged';
    this.snagTimer = this.snagDuration;
    this.combo = 0;
    this.doubleSpinActive = false;
    this.doublePassIndex = 0;
    this.doublePass1AirborneId = -1;
    if (this.mode === 'double' && this.submode === 'drill') {
      this.drillBeat = 0;
    }
    this.lastSnag = info;
    events.push({
      type: 'snag',
      ...info,
    });
  }
}
