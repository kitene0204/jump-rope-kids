export class StageRenderer {
  constructor(canvas, videoEl) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.videoEl = videoEl;
    this.width = 960;
    this.height = 540;
    this.dpr = 1;

    this.popups = [];
    this.particles = [];
    this.showTimingRing = true;
    this.hitFlashTimer = 0;
    this.hitFlashLocation = null;
    this.hitFlashPoint = null;
  }

  resize(width, height) {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.width = Math.max(320, Math.floor(width));
    this.height = Math.max(200, Math.floor(height));
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  setShowTimingRing(show) {
    this.showTimingRing = Boolean(show);
  }

  spawnPopup(text, color = '#138a57', normX = 0.5, normY = 0.34, size = 28) {
    this.popups.push({
      text,
      color,
      x: normX * this.width,
      y: normY * this.height,
      vy: -56,
      life: 1.0,
      maxLife: 1.0,
      size,
    });
  }

  spawnBurst(normX = 0.5, normY = 0.45, count = 18, palette = null) {
    const colors = palette || ['#ff6b3d', '#ffb703', '#2ec4b6', '#219ebc', '#ff4d6d'];
    const ox = normX * this.width;
    const oy = normY * this.height;
    for (let i = 0; i < count; i += 1) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = 110 + Math.random() * 190;
      this.particles.push({
        x: ox,
        y: oy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 90,
        size: 5 + Math.random() * 5,
        color: colors[i % colors.length],
        life: 0.75 + Math.random() * 0.35,
        maxLife: 1.1,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 8,
      });
    }
  }

  triggerSnagFlash(hitLocation, normX, normY) {
    this.hitFlashTimer = 0.95;
    this.hitFlashLocation = hitLocation;
    this.hitFlashPoint = { x: normX, y: normY };
  }

  updateEffects(dtSec) {
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dtSec);
    }

    for (let i = this.popups.length - 1; i >= 0; i -= 1) {
      const p = this.popups[i];
      p.y += p.vy * dtSec;
      p.vy *= 0.96;
      p.life -= dtSec;
      if (p.life <= 0) this.popups.splice(i, 1);
    }

    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const pt = this.particles[i];
      pt.x += pt.vx * dtSec;
      pt.y += pt.vy * dtSec;
      pt.vy += 420 * dtSec;
      pt.rot += pt.vrot * dtSec;
      pt.life -= dtSec;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
  }

  render({ inputMode, pose, physics, timeMs }) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    ctx.clearRect(0, 0, w, h);

    // 1. Background (Mirrored Webcam OR Illustrated Sunlit Schoolyard)
    const groundYNorm = pose ? pose.groundY : 0.84;
    if (inputMode === 'camera' && this.videoEl && this.videoEl.readyState >= 2) {
      this._drawMirroredVideo(ctx, w, h);
      this._drawFloorMatOverlay(ctx, w, h, groundYNorm);
    } else {
      this._drawSchoolyard(ctx, w, h, groundYNorm, timeMs);
    }

    // 2. Long-rope entry zones
    if (physics.mode === 'longrope' && physics.submode === 'enter') {
      this._drawLongRopeZones(ctx, w, h, groundYNorm, physics, pose);
    }

    // 3. Shrinking Floor Timing Ring
    const targetXNorm =
      physics.mode === 'longrope' && physics.submode === 'enter'
        ? 0.5
        : pose
          ? pose.centerX
          : 0.5;
    if (this.showTimingRing) {
      this._drawTimingRing(ctx, w, h, targetXNorm, groundYNorm, physics);
    }

    // 4. Depth-sorted rope — BACK half (theta > PI or rising behind player)
    const ropeIsFront = physics.theta <= Math.PI;
    if (!ropeIsFront) {
      this._drawRopeLayer(ctx, w, h, pose, physics, 'back', timeMs);
    }

    // 5. Long-rope turners (virtual friends on left & right)
    if (physics.mode === 'longrope') {
      this._drawLongRopeTurners(ctx, w, h, groundYNorm, physics.theta, physics.state === 'snagged');
    }

    // 6. Player / Simulator Character & Pose Guidance
    if (pose && pose.hasPerson) {
      if (inputMode === 'simulator') {
        this._drawSimulatorKid(ctx, w, h, pose, physics);
      } else {
        this._drawCameraPoseOverlay(ctx, w, h, pose, physics);
      }
      this._drawFootClearanceHalos(ctx, w, h, pose, physics);
      if (physics.expectsCrossNow) {
        this._drawWaistCrossGuide(ctx, w, h, pose);
      }
    } else if (inputMode === 'camera') {
      this._drawCameraEmptyHint(ctx, w, h);
    }

    // 7. Depth-sorted rope — FRONT half (theta <= PI, passing in front / across floor)
    if (ropeIsFront) {
      this._drawRopeLayer(ctx, w, h, pose, physics, 'front', timeMs);
    }

    // 8. Snag impact ripple highlight
    if (this.hitFlashTimer > 0 && this.hitFlashPoint) {
      this._drawSnagRipple(ctx, w, h);
    }

    // 9. Particles & Popups
    this._drawParticles(ctx);
    this._drawPopups(ctx);
  }

  _drawMirroredVideo(ctx, w, h) {
    const vid = this.videoEl;
    const vw = vid.videoWidth || w;
    const vh = vid.videoHeight || h;
    const scale = Math.max(w / vw, h / vh);
    const dw = vw * scale;
    const dh = vh * scale;
    const dx = (w - dw) / 2;
    const dy = (h - dh) / 2;

    ctx.save();
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(vid, dx, dy, dw, dh);
    ctx.restore();

    // Subtle soft contrast veil for kid-friendly visual legibility
    ctx.fillStyle = 'rgba(255, 249, 238, 0.08)';
    ctx.fillRect(0, 0, w, h);
  }

  _drawFloorMatOverlay(ctx, w, h, groundYNorm) {
    const gy = groundYNorm * h;
    ctx.save();
    ctx.fillStyle = 'rgba(255, 247, 230, 0.24)';
    ctx.beginPath();
    ctx.moveTo(w * 0.14, gy - h * 0.03);
    ctx.lineTo(w * 0.86, gy - h * 0.03);
    ctx.lineTo(w * 0.96, h);
    ctx.lineTo(w * 0.04, h);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 190, 64, 0.72)';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.moveTo(w * 0.1, gy);
    ctx.lineTo(w * 0.9, gy);
    ctx.stroke();
    ctx.restore();
  }

  _drawSchoolyard(ctx, w, h, groundYNorm, timeMs) {
    const horizon = h * 0.62;
    // Warm sunlit sky
    const sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, '#72c5f2');
    sky.addColorStop(0.6, '#b8e4fa');
    sky.addColorStop(1, '#fff0cc');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, horizon);

    // Sun glow
    const sunX = w * 0.86;
    const sunY = h * 0.18;
    const sunGlow = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, 96);
    sunGlow.addColorStop(0, 'rgba(255, 244, 179, 0.95)');
    sunGlow.addColorStop(0.5, 'rgba(255, 224, 130, 0.45)');
    sunGlow.addColorStop(1, 'rgba(255, 224, 130, 0)');
    ctx.fillStyle = sunGlow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 96, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe169';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 28, 0, Math.PI * 2);
    ctx.fill();

    // Drifting soft clouds
    const drift = (timeMs * 0.008) % (w + 200);
    this._drawCloud(ctx, ((w * 0.18 + drift * 0.45) % (w + 180)) - 90, h * 0.22, 1.0);
    this._drawCloud(ctx, ((w * 0.62 + drift * 0.28) % (w + 180)) - 90, h * 0.16, 0.8);

    // Rolling hills & distant schoolyard trees
    ctx.fillStyle = '#8ec97e';
    ctx.beginPath();
    ctx.moveTo(0, horizon);
    ctx.quadraticCurveTo(w * 0.25, horizon - h * 0.08, w * 0.55, horizon);
    ctx.quadraticCurveTo(w * 0.8, horizon - h * 0.07, w, horizon);
    ctx.lineTo(w, h * 0.72);
    ctx.lineTo(0, h * 0.72);
    ctx.closePath();
    ctx.fill();

    // Small schoolhouse silhouette
    const sx = w * 0.1;
    const sy = horizon - h * 0.05;
    ctx.fillStyle = '#fdf4e3';
    ctx.fillRect(sx, sy, 86, 48);
    ctx.fillStyle = '#e06642';
    ctx.beginPath();
    ctx.moveTo(sx - 8, sy + 2);
    ctx.lineTo(sx + 43, sy - 24);
    ctx.lineTo(sx + 94, sy + 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#7ec8e3';
    ctx.fillRect(sx + 14, sy + 14, 16, 16);
    ctx.fillRect(sx + 36, sy + 14, 16, 16);
    ctx.fillRect(sx + 58, sy + 14, 16, 16);

    // Warm wooden/clay athletic court floor
    const floor = ctx.createLinearGradient(0, horizon, 0, h);
    floor.addColorStop(0, '#f3d8a7');
    floor.addColorStop(0.55, '#e8be7d');
    floor.addColorStop(1, '#d9a45f');
    ctx.fillStyle = floor;
    ctx.fillRect(0, horizon, w, h - horizon);

    // Ground mat under jump area
    const gy = groundYNorm * h;
    ctx.fillStyle = '#fff5e0';
    ctx.beginPath();
    ctx.roundRect(w * 0.12, gy - 20, w * 0.76, h - gy + 36, 26);
    ctx.fill();
    ctx.strokeStyle = '#e2ae64';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Soft white court edge stripe
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, horizon + 6);
    ctx.lineTo(w, horizon + 6);
    ctx.stroke();

    // Decorative green turf strip
    ctx.fillStyle = '#6db866';
    ctx.fillRect(0, horizon - 3, w, 9);

    // Trees
    this._drawTree(ctx, w * 0.28, horizon - 4, 0.9);
    this._drawTree(ctx, w * 0.74, horizon - 4, 1.0);
    this._drawTree(ctx, w * 0.92, horizon - 4, 0.78);
  }

  _drawCloud(ctx, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.arc(24, -8, 28, 0, Math.PI * 2);
    ctx.arc(52, -2, 22, 0, Math.PI * 2);
    ctx.arc(26, 8, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawTree(ctx, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.fillStyle = '#8b5e3c';
    ctx.fillRect(-5, -24, 10, 26);
    ctx.fillStyle = '#53a351';
    ctx.beginPath();
    ctx.arc(0, -34, 20, 0, Math.PI * 2);
    ctx.arc(-12, -26, 13, 0, Math.PI * 2);
    ctx.arc(12, -26, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawLongRopeZones(ctx, w, h, groundYNorm, physics) {
    const gy = groundYNorm * h;
    const zones = [
      {
        start: 0.08,
        end: 0.34,
        label: '출발 대기존',
        fill: 'rgba(62, 160, 232, 0.16)',
        stroke: '#2b82c9',
      },
      {
        start: 0.34,
        end: 0.66,
        label: `중앙 점프존 (${physics.longInsideJumps}/${physics.longTargetJumps})`,
        fill:
          physics.longEntryState === 'inside'
            ? 'rgba(38, 179, 108, 0.22)'
            : 'rgba(255, 183, 3, 0.18)',
        stroke: physics.longEntryState === 'inside' ? '#1c9b5d' : '#d68910',
      },
      {
        start: 0.66,
        end: 0.92,
        label: '통과 골인존 🏁',
        fill:
          physics.longEntryState === 'exit_ready'
            ? 'rgba(28, 176, 104, 0.28)'
            : 'rgba(255, 107, 61, 0.14)',
        stroke: physics.longEntryState === 'exit_ready' ? '#168d53' : '#e05d35',
      },
    ];

    zones.forEach((z) => {
      const x = z.start * w;
      const zw = (z.end - z.start) * w;
      ctx.save();
      ctx.fillStyle = z.fill;
      ctx.strokeStyle = z.stroke;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.roundRect(x + 4, gy - 32, zw - 8, h - gy + 24, 14);
      ctx.fill();
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.font = '700 13px "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = z.stroke;
      ctx.fillText(z.label, x + zw / 2, gy + (h - gy) * 0.62);
      ctx.restore();
    });
  }

  _drawTimingRing(ctx, w, h, centerXNorm, groundYNorm, physics) {
    const cx = centerXNorm * w;
    const cy = groundYNorm * h;
    const th = physics.theta;

    // Normalize proximity to theta = PI
    const inFront = th >= 0.08 * Math.PI && th <= 1.08 * Math.PI;
    const progress = inFront ? Math.min(1, Math.max(0, (th - 0.08 * Math.PI) / (0.92 * Math.PI))) : 0;
    const isSweet = th >= 0.78 * Math.PI && th <= 1.05 * Math.PI;

    const baseRx = Math.min(82, w * 0.075);
    const baseRy = baseRx * 0.28;

    ctx.save();
    // Static inner target ring
    ctx.strokeStyle = isSweet ? '#149a5d' : 'rgba(255, 107, 61, 0.8)';
    ctx.lineWidth = isSweet ? 5 : 3.5;
    ctx.fillStyle = isSweet ? 'rgba(38, 196, 129, 0.28)' : 'rgba(255, 183, 3, 0.14)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, baseRx * 0.56, baseRy * 0.56, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Shrinking outer timing ring as rope sweeps toward floor
    if (inFront && physics.state === 'spinning') {
      const scale = 1.65 - progress * 1.09; // 1.65 -> 0.56
      ctx.strokeStyle = isSweet ? '#0fa968' : progress > 0.6 ? '#f59e0b' : '#38a1e8';
      ctx.lineWidth = isSweet ? 5 : 3.5;
      ctx.beginPath();
      ctx.ellipse(cx, cy, baseRx * scale, baseRy * scale, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (isSweet && physics.state === 'spinning') {
      ctx.font = '400 17px "Jua", "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#0d7a49';
      ctx.fillText('지금 폴짝!', cx, cy + baseRy * 1.4 + 14);
    }
    ctx.restore();
  }

  _drawSimulatorKid(ctx, w, h, pose, physics) {
    const j = pose.joints;
    const p = (pt) => ({ x: pt.x * w, y: pt.y * h });

    const head = p(j.head);
    const ls = p(j.leftShoulder);
    const rs = p(j.rightShoulder);
    const le = p(j.leftElbow);
    const re = p(j.rightElbow);
    const lw = p(j.leftWrist);
    const rw = p(j.rightWrist);
    const lh = p(j.leftHip);
    const rh = p(j.rightHip);
    const lk = p(j.leftKnee);
    const rk = p(j.rightKnee);
    const la = p(j.leftAnkle);
    const ra = p(j.rightAnkle);

    const headR = Math.max(20, h * 0.056);
    const snagged = physics.state === 'snagged';
    const isAir = pose.isAirborne;

    ctx.save();
    // Soft ground shadow shrinking with altitude
    const shadowScale = Math.max(0.42, 1 - pose.leftFoot.clearance * 3.5);
    ctx.fillStyle = 'rgba(46, 54, 72, 0.22)';
    ctx.beginPath();
    ctx.ellipse(
      pose.centerX * w,
      pose.groundY * h,
      Math.max(26, w * 0.044) * shadowScale,
      9 * shadowScale,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Legs (sporty navy shorts & socks)
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const drawLeg = (hip, knee, ankle, shoeColor) => {
      // Leg skin
      ctx.strokeStyle = '#ffcfb0';
      ctx.lineWidth = Math.max(10, headR * 0.42);
      ctx.beginPath();
      ctx.moveTo(hip.x, hip.y);
      ctx.lineTo(knee.x, knee.y);
      ctx.lineTo(ankle.x, ankle.y);
      ctx.stroke();

      // White sock near ankle
      const sockX = knee.x + (ankle.x - knee.x) * 0.72;
      const sockY = knee.y + (ankle.y - knee.y) * 0.72;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(11, headR * 0.44);
      ctx.beginPath();
      ctx.moveTo(sockX, sockY);
      ctx.lineTo(ankle.x, ankle.y);
      ctx.stroke();

      // Sneaker
      ctx.fillStyle = shoeColor;
      ctx.strokeStyle = '#223047';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(ankle.x - headR * 0.48, ankle.y - 4, headR * 0.96, headR * 0.44, 9);
      ctx.fill();
      ctx.stroke();
      // Shoe sole
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(ankle.x - headR * 0.42, ankle.y + headR * 0.25, headR * 0.84, 4);
    };

    const leftShoeColor =
      snagged && physics.lastSnag?.hitLocation === 'left_foot' ? '#e63946' : '#ff6b3d';
    const rightShoeColor =
      snagged && physics.lastSnag?.hitLocation === 'right_foot' ? '#e63946' : '#ff6b3d';

    drawLeg(rh, rk, ra, rightShoeColor);
    drawLeg(lh, lk, la, leftShoeColor);

    // Shorts
    ctx.fillStyle = '#26466d';
    ctx.beginPath();
    ctx.moveTo(rs.x + (rh.x - rs.x) * 0.8, rh.y - 12);
    ctx.lineTo(ls.x + (lh.x - ls.x) * 0.8, lh.y - 12);
    ctx.lineTo(lh.x + 10, lh.y + 20);
    ctx.lineTo(pose.centerX * w + 2, lh.y + 10);
    ctx.lineTo(rh.x - 10, rh.y + 20);
    ctx.closePath();
    ctx.fill();

    // Cheerful t-shirt torso (rounded shoulders)
    ctx.fillStyle = '#1f9d72';
    ctx.strokeStyle = '#156f50';
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.roundRect(
      rs.x - 10,
      rs.y - 4,
      ls.x - rs.x + 20,
      lh.y - rs.y + 4,
      [18, 18, 10, 10]
    );
    ctx.fill();
    ctx.stroke();

    // Star badge on shirt
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(pose.centerX * w, (rs.y + rh.y) * 0.48, headR * 0.28, 0, Math.PI * 2);
    ctx.fill();

    // Arms & Hands
    const drawArm = (shoulder, elbow, wrist, handColor) => {
      ctx.strokeStyle = '#1f9d72';
      ctx.lineWidth = Math.max(10, headR * 0.4);
      ctx.beginPath();
      ctx.moveTo(shoulder.x, shoulder.y + 3);
      ctx.lineTo(elbow.x, elbow.y);
      ctx.stroke();

      ctx.strokeStyle = '#ffcfb0';
      ctx.lineWidth = Math.max(8.5, headR * 0.34);
      ctx.beginPath();
      ctx.moveTo(elbow.x, elbow.y);
      ctx.lineTo(wrist.x, wrist.y);
      ctx.stroke();

      // Hand
      ctx.fillStyle = handColor;
      ctx.beginPath();
      ctx.arc(wrist.x, wrist.y, headR * 0.24, 0, Math.PI * 2);
      ctx.fill();
    };

    drawArm(rs, re, rw, '#ffcfb0');
    drawArm(ls, le, lw, '#ffcfb0');

    // Neck & Head
    ctx.fillStyle = '#ffcfb0';
    ctx.fillRect(head.x - headR * 0.22, head.y + headR * 0.65, headR * 0.44, headR * 0.52);

    ctx.beginPath();
    ctx.arc(head.x, head.y, headR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d99e7d';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Hair tuft / sporty bob
    ctx.fillStyle = '#33261d';
    ctx.beginPath();
    ctx.arc(head.x, head.y - headR * 0.14, headR * 1.02, Math.PI * 0.95, Math.PI * 2.05);
    ctx.fill();
    // Side hair curls bouncing in air
    const bounceY = isAir ? -5 : 0;
    ctx.beginPath();
    ctx.arc(head.x - headR * 0.95, head.y - headR * 0.1 + bounceY, headR * 0.28, 0, Math.PI * 2);
    ctx.arc(head.x + headR * 0.95, head.y - headR * 0.1 + bounceY, headR * 0.28, 0, Math.PI * 2);
    ctx.fill();

    // Headband (bright coral)
    ctx.fillStyle = '#ff6b3d';
    ctx.beginPath();
    ctx.roundRect(head.x - headR * 0.98, head.y - headR * 0.52, headR * 1.96, headR * 0.24, 6);
    ctx.fill();

    // Rosy cheeks
    ctx.fillStyle = 'rgba(255, 117, 130, 0.45)';
    ctx.beginPath();
    ctx.ellipse(head.x - headR * 0.5, head.y + headR * 0.2, headR * 0.18, headR * 0.11, 0, 0, Math.PI * 2);
    ctx.ellipse(head.x + headR * 0.5, head.y + headR * 0.2, headR * 0.18, headR * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();

    // Eyes
    ctx.fillStyle = '#1f2937';
    if (snagged) {
      // Surprised cute >< eyes
      ctx.strokeStyle = '#1f2937';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(head.x - headR * 0.45, head.y - headR * 0.08);
      ctx.lineTo(head.x - headR * 0.22, head.y + headR * 0.04);
      ctx.lineTo(head.x - headR * 0.45, head.y + headR * 0.14);
      ctx.moveTo(head.x + headR * 0.45, head.y - headR * 0.08);
      ctx.lineTo(head.x + headR * 0.22, head.y + headR * 0.04);
      ctx.lineTo(head.x + headR * 0.45, head.y + headR * 0.14);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(head.x - headR * 0.34, head.y + headR * 0.02, headR * 0.11, 0, Math.PI * 2);
      ctx.arc(head.x + headR * 0.34, head.y + headR * 0.02, headR * 0.11, 0, Math.PI * 2);
      ctx.fill();
      // Eye sparkle
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(head.x - headR * 0.38, head.y - headR * 0.02, headR * 0.04, 0, Math.PI * 2);
      ctx.arc(head.x + headR * 0.3, head.y - headR * 0.02, headR * 0.04, 0, Math.PI * 2);
      ctx.fill();
    }

    // Mouth
    ctx.strokeStyle = '#6d352d';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    if (snagged) {
      ctx.arc(head.x, head.y + headR * 0.4, headR * 0.13, 0, Math.PI * 2);
    } else if (isAir) {
      ctx.arc(head.x, head.y + headR * 0.28, headR * 0.22, 0.12 * Math.PI, 0.88 * Math.PI);
    } else {
      ctx.arc(head.x, head.y + headR * 0.24, headR * 0.18, 0.18 * Math.PI, 0.82 * Math.PI);
    }
    ctx.stroke();
    ctx.restore();
  }

  _drawCameraPoseOverlay(ctx, w, h, pose) {
    if (!pose.joints) return;
    const j = pose.joints;
    const pairs = [
      ['leftShoulder', 'rightShoulder'],
      ['leftShoulder', 'leftElbow'],
      ['leftElbow', 'leftWrist'],
      ['rightShoulder', 'rightElbow'],
      ['rightElbow', 'rightWrist'],
      ['leftShoulder', 'leftHip'],
      ['rightShoulder', 'rightHip'],
      ['leftHip', 'rightHip'],
      ['leftHip', 'leftKnee'],
      ['leftKnee', 'leftAnkle'],
      ['rightHip', 'rightKnee'],
      ['rightKnee', 'rightAnkle'],
    ];

    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    pairs.forEach(([a, b]) => {
      if (j[a] && j[b]) {
        ctx.beginPath();
        ctx.moveTo(j[a].x * w, j[a].y * h);
        ctx.lineTo(j[b].x * w, j[b].y * h);
        ctx.stroke();
      }
    });

    // Highlight wrist handles
    [j.leftWrist, j.rightWrist].forEach((pt) => {
      if (!pt) return;
      ctx.fillStyle = pose.armState === 'crossed' ? '#16a34a' : '#ff6b3d';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(pt.x * w, pt.y * h, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
    ctx.restore();
  }

  _drawCameraEmptyHint(ctx, w, h) {
    ctx.save();
    ctx.fillStyle = 'rgba(24, 38, 61, 0.65)';
    ctx.beginPath();
    ctx.roundRect(w * 0.25, h * 0.36, w * 0.5, 96, 20);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = '400 22px "Jua", "Noto Sans KR", sans-serif';
    ctx.fillText('카메라 중앙에 전신이 보이게 서주세요!', w * 0.5, h * 0.36 + 44);
    ctx.font = '500 14px "Noto Sans KR", sans-serif';
    ctx.fillStyle = '#ffe599';
    ctx.fillText('발끝까지 보이면 더 정확해요 (좁은 방은 상체 점프도 자동 인식!)', w * 0.5, h * 0.36 + 72);
    ctx.restore();
  }

  _drawFootClearanceHalos(ctx, w, h, pose, physics) {
    const req = physics.requiredClearance;
    const drawFootHalo = (foot, isHit) => {
      const x = foot.x * w;
      const y = foot.y * h;
      const clear = foot.clearance >= req;
      ctx.save();
      if (isHit) {
        ctx.fillStyle = 'rgba(230, 57, 70, 0.48)';
        ctx.strokeStyle = '#e63946';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(x, y, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (clear) {
        ctx.fillStyle = 'rgba(28, 176, 104, 0.3)';
        ctx.strokeStyle = '#159959';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    };

    const hitLoc = physics.state === 'snagged' ? physics.lastSnag?.hitLocation : null;
    drawFootHalo(pose.leftFoot, hitLoc === 'left_foot' || hitLoc === 'both_feet');
    drawFootHalo(pose.rightFoot, hitLoc === 'right_foot' || hitLoc === 'both_feet');
  }

  _drawWaistCrossGuide(ctx, w, h, pose) {
    if (!pose.joints) return;
    const hipY = ((pose.joints.leftHip.y + pose.joints.rightHip.y) / 2) * h;
    const cx = pose.centerX * w;
    const half = Math.max(36, pose.shoulderWidth * w * 0.65);

    const crossed = pose.armState === 'crossed';
    ctx.save();
    ctx.strokeStyle = crossed ? 'rgba(20, 160, 96, 0.85)' : 'rgba(245, 158, 11, 0.85)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.setLineDash(crossed ? [] : [8, 6]);
    ctx.beginPath();
    ctx.moveTo(cx - half, hipY - 26);
    ctx.lineTo(cx + half, hipY + 26);
    ctx.moveTo(cx + half, hipY - 26);
    ctx.lineTo(cx - half, hipY + 26);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.font = '400 15px "Jua", "Noto Sans KR", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = crossed ? '#0f7a49' : '#b45309';
    ctx.fillText(crossed ? '완벽한 X자 교차!' : '손을 여기로 깊숙이 X자!', cx, hipY - 38);
    ctx.restore();
  }

  _drawLongRopeTurners(ctx, w, h, groundYNorm, theta, snagged) {
    const gy = groundYNorm * h;
    const armAngle = theta;
    const drawTurner = (x, shirtColor, facingRight) => {
      const shoulderY = gy - h * 0.27;
      const headY = shoulderY - h * 0.08;
      const handX = x + (facingRight ? 26 : -26) + Math.cos(armAngle) * 18 * (facingRight ? 1 : -1);
      const handY = shoulderY + 12 - Math.sin(armAngle) * 24;

      ctx.save();
      // Shadow
      ctx.fillStyle = 'rgba(46, 54, 72, 0.2)';
      ctx.beginPath();
      ctx.ellipse(x, gy, 24, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      // Legs
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - 8, gy - h * 0.14);
      ctx.lineTo(x - 10, gy - 4);
      ctx.moveTo(x + 8, gy - h * 0.14);
      ctx.lineTo(x + 10, gy - 4);
      ctx.stroke();

      // Torso
      ctx.fillStyle = shirtColor;
      ctx.beginPath();
      ctx.roundRect(x - 20, shoulderY, 40, h * 0.14, 12);
      ctx.fill();

      // Head
      ctx.fillStyle = '#ffcfb0';
      ctx.beginPath();
      ctx.arc(x, headY, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3b2c20';
      ctx.beginPath();
      ctx.arc(x, headY - 4, 22, Math.PI * 0.9, Math.PI * 2.1);
      ctx.fill();

      // Smile
      ctx.strokeStyle = '#6d352d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x + (facingRight ? 4 : -4), headY + 4, 7, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.stroke();

      // Turning arm
      ctx.strokeStyle = shirtColor;
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(x + (facingRight ? 10 : -10), shoulderY + 10);
      ctx.lineTo(handX, handY);
      ctx.stroke();
      ctx.fillStyle = snagged ? '#e63946' : '#ffcfb0';
      ctx.beginPath();
      ctx.arc(handX, handY, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      return { x: handX, y: handY };
    };

    this._lastLeftTurnerHand = drawTurner(w * 0.08, '#3b82f6', true);
    this._lastRightTurnerHand = drawTurner(w * 0.92, '#f97316', false);
  }

  _drawRopeLayer(ctx, w, h, pose, physics, layer) {
    const theta = physics.theta;
    const isBack = layer === 'back';
    const snagged = physics.state === 'snagged';
    const groundY = (pose ? pose.groundY : 0.84) * h;

    // Anchor coordinates
    let ax, ay, bx, by, cx, apexY;
    if (physics.mode === 'longrope') {
      const lh = this._lastLeftTurnerHand || { x: w * 0.11, y: groundY - h * 0.25 };
      const rh = this._lastRightTurnerHand || { x: w * 0.89, y: groundY - h * 0.25 };
      ax = lh.x;
      ay = lh.y;
      bx = rh.x;
      by = rh.y;
      cx = w * 0.5;
      const topY = h * 0.1;
      // cos(theta) = +1 at top overhead (0), -1 at bottom floor (PI)
      const swingCos = Math.cos(theta);
      apexY = (topY + groundY) * 0.5 - swingCos * ((groundY - topY) * 0.5);
    } else {
      const j = pose?.joints;
      if (j && j.leftWrist && j.rightWrist) {
        ax = j.rightWrist.x * w;
        ay = j.rightWrist.y * h;
        bx = j.leftWrist.x * w;
        by = j.leftWrist.y * h;
      } else {
        cx = (pose ? pose.centerX : 0.5) * w;
        ax = cx - 80;
        bx = cx + 80;
        ay = groundY - h * 0.26;
        by = ay;
      }
      cx = pose ? pose.centerX * w : w * 0.5;
      const topY = Math.max(24, (pose?.joints?.head?.y ?? 0.24) * h - h * 0.16);
      const swingCos = Math.cos(theta);
      apexY = (topY + groundY) * 0.5 - swingCos * ((groundY - topY) * 0.5);
    }

    // Dynamic depth stroke width & motion color
    const depth = 0.5 + 0.5 * Math.sin(theta); // +1 front, 0 back
    const baseWidth =
      physics.mode === 'longrope'
        ? isBack
          ? 7
          : 11
        : isBack
          ? 4.5
          : 6.5 + depth * 2;
    const isDoubleFast = physics.doubleSpinActive;
    const ropeColor = snagged
      ? '#e63946'
      : isDoubleFast
        ? '#ff5400'
        : physics.mode === 'longrope'
          ? isBack
            ? 'rgba(217, 70, 56, 0.58)'
            : '#e04f3e'
          : isBack
            ? 'rgba(255, 107, 61, 0.52)'
            : '#ff6b3d';

    // Handle graphics on personal ropes
    if (physics.mode !== 'longrope' && !isBack) {
      this._drawHandle(ctx, ax, ay);
      this._drawHandle(ctx, bx, by);
    }

    // Draw kinked/caught rope during snag
    if (snagged) {
      const hitX = (pose ? pose.centerX : 0.5) * w;
      const hitY =
        physics.lastSnag?.hitLocation === 'shoulder'
          ? groundY - h * 0.34
          : physics.lastSnag?.hitLocation === 'arms'
            ? groundY - h * 0.25
            : groundY - 10;

      ctx.save();
      ctx.strokeStyle = '#e63946';
      ctx.lineWidth = baseWidth;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo(hitX - 35, (ay + hitY) * 0.5 + 24, hitX, hitY);
      ctx.quadraticCurveTo(hitX + 35, (by + hitY) * 0.5 + 24, bx, by);
      ctx.stroke();

      // Cute springy wrap arc
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(hitX, hitY, 18, 0.2, Math.PI * 1.4);
      ctx.stroke();
      ctx.restore();
      return;
    }

    // Figure-8 crossed rope rendering when wrists cross!
    const crossed = physics.mode !== 'longrope' && pose && pose.armState !== 'open';
    ctx.save();
    ctx.lineCap = 'round';

    if (crossed) {
      const crossX = (ax + bx) / 2;
      const crossY = (ay + by) / 2 + 12;
      // Draw subtle trail ribbon
      if (!isBack && isDoubleFast) {
        ctx.strokeStyle = 'rgba(255, 183, 3, 0.35)';
        ctx.lineWidth = baseWidth * 2;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo(crossX, crossY, cx, apexY - 14);
        ctx.quadraticCurveTo(crossX, crossY, bx, by);
        ctx.stroke();
      }
      // Loop width shrinks if hands are merely 'narrow'
      const loopSpread = pose.armState === 'crossed' ? 0.92 : 0.48;
      const midApexX = cx;
      const ctrlOffset = Math.max(46, Math.abs(bx - ax) * 0.65) * loopSpread + 60;

      ctx.strokeStyle = ropeColor;
      ctx.lineWidth = baseWidth;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.bezierCurveTo(crossX - ctrlOffset * 0.3, crossY + 28, midApexX - ctrlOffset, apexY, midApexX, apexY);
      ctx.bezierCurveTo(midApexX + ctrlOffset, apexY, crossX + ctrlOffset * 0.3, crossY + 28, bx, by);
      ctx.stroke();

      // Highlight crossing knot
      if (!isBack) {
        ctx.fillStyle = pose.armState === 'crossed' ? '#16a34a' : '#f59e0b';
        ctx.beginPath();
        ctx.arc(crossX, crossY - 6, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Motion ribbon trail in front
      if (!isBack) {
        const lagTheta = theta - 0.24;
        const topY = physics.mode === 'longrope' ? h * 0.1 : Math.max(24, (pose?.joints?.head?.y ?? 0.24) * h - h * 0.16);
        const lagApex = (topY + groundY) * 0.5 - Math.cos(lagTheta) * ((groundY - topY) * 0.5);
        ctx.strokeStyle = isDoubleFast ? 'rgba(255, 160, 0, 0.38)' : 'rgba(255, 183, 3, 0.22)';
        ctx.lineWidth = baseWidth * (isDoubleFast ? 2.1 : 1.45);
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo(cx, lagApex, bx, by);
        ctx.stroke();
      }

      // Main catenary / arc strand
      const controlY = apexY * 2 - (ay + by) * 0.5;
      ctx.strokeStyle = ropeColor;
      ctx.lineWidth = baseWidth;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo(cx, controlY, bx, by);
      ctx.stroke();

      // Crisp inner stripe on rope
      if (!isBack) {
        ctx.strokeStyle = 'rgba(255, 240, 179, 0.72)';
        ctx.lineWidth = Math.max(1.8, baseWidth * 0.26);
        ctx.setLineDash([12, 14]);
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo(cx, controlY, bx, by);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    ctx.restore();
  }

  _drawHandle(ctx, x, y) {
    ctx.save();
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#ff6b3d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x - 6, y - 10, 12, 20, 5);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  _drawSnagRipple(ctx, w, h) {
    const prog = 1 - this.hitFlashTimer / 0.95;
    const x = this.hitFlashPoint.x * w;
    const y = this.hitFlashPoint.y * h;
    ctx.save();
    ctx.strokeStyle = `rgba(230, 57, 70, ${Math.max(0, 1 - prog)})`;
    ctx.lineWidth = 6 * (1 - prog * 0.5);
    ctx.beginPath();
    ctx.arc(x, y, 16 + prog * 54, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  _drawParticles(ctx) {
    this.particles.forEach((pt) => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, pt.life / pt.maxLife));
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rot);
      ctx.fillStyle = pt.color;
      ctx.fillRect(-pt.size / 2, -pt.size / 2, pt.size, pt.size * 0.65);
      ctx.restore();
    });
  }

  _drawPopups(ctx) {
    this.popups.forEach((p) => {
      ctx.save();
      const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
      ctx.globalAlpha = alpha;
      ctx.font = `400 ${p.size}px "Jua", "Noto Sans KR", sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#ffffff';
      ctx.strokeText(p.text, p.x, p.y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
      ctx.restore();
    });
  }
}
