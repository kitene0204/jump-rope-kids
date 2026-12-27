import './styles/index.css';
import { AudioCoach } from './engine/audioCoach.js';
import { PoseTracker } from './engine/poseTracker.js';
import { SimulatorCharacter } from './engine/simulatorCharacter.js';
import { RopePhysicsEngine, getZoneForX } from './engine/ropePhysics.js';
import { StageRenderer } from './render/stageRenderer.js';
import { RpsJumpEngine, RPS_CHOICES } from './engine/rpsEngine.js';
import { MusicStepEngine } from './engine/musicStepEngine.js';
import { MUSIC_STEPS, DIFFICULTY_META } from './data/musicSteps.js';

const RPS_FOOT_SVGS = {
  scissors: `
    <svg viewBox="0 0 140 96" width="136" height="92" fill="none" aria-hidden="true">
      <line x1="70" y1="8" x2="70" y2="88" stroke="#cbd5e1" stroke-width="2" stroke-dasharray="4 4"/>
      <ellipse cx="52" cy="27" rx="13" ry="20" fill="#0ea5e9" stroke="#0369a1" stroke-width="3"/>
      <text x="52" y="32" text-anchor="middle" fill="#fff" font-size="11" font-weight="900">앞</text>
      <ellipse cx="88" cy="69" rx="13" ry="20" fill="#38bdf8" stroke="#0369a1" stroke-width="3"/>
      <text x="88" y="74" text-anchor="middle" fill="#fff" font-size="11" font-weight="900">뒤</text>
    </svg>
  `,
  rock: `
    <svg viewBox="0 0 140 96" width="136" height="92" fill="none" aria-hidden="true">
      <line x1="70" y1="8" x2="70" y2="88" stroke="#cbd5e1" stroke-width="2" stroke-dasharray="4 4"/>
      <ellipse cx="55" cy="48" rx="13" ry="22" fill="#f97316" stroke="#c2410c" stroke-width="3"/>
      <ellipse cx="85" cy="48" rx="13" ry="22" fill="#fb923c" stroke="#c2410c" stroke-width="3"/>
      <path d="M34 48H41M99 48H106" stroke="#c2410c" stroke-width="3" stroke-linecap="round"/>
    </svg>
  `,
  paper: `
    <svg viewBox="0 0 140 96" width="136" height="92" fill="none" aria-hidden="true">
      <line x1="70" y1="8" x2="70" y2="88" stroke="#cbd5e1" stroke-width="2" stroke-dasharray="4 4"/>
      <ellipse cx="32" cy="48" rx="13" ry="22" fill="#10b981" stroke="#047857" stroke-width="3"/>
      <ellipse cx="108" cy="48" rx="13" ry="22" fill="#34d399" stroke="#047857" stroke-width="3"/>
      <path d="M52 48H88M52 48L59 42M52 48L59 54M88 48L81 42M88 48L81 54" stroke="#047857" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  `,
};

function formatClock(sec) {
  const safe = Math.max(0, Math.ceil(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const MODE_META = {
  single: {
    label: '개인 줄넘기',
    submodes: [],
    lessons: [
      '팔꿈치를 옆구리에 가볍게 붙이고 손목만 동글게 돌려요.',
      '바닥 타이밍 원이 초록색으로 모일 때 두 발을 모아 폴짝!',
      '높이 뛸 필요 없어요! 발뒤꿈치로 톡톡 가볍게 리듬을 타요.',
    ],
  },
  double: {
    label: '2단 넘기',
    submodes: [
      { id: 'drill', domId: 'submode-double-drill', label: '1-1-2 배움 리듬' },
      { id: 'continuous', domId: 'submode-double-cont', label: '연속 2단 도전' },
    ],
    lessons: [
      '처음엔 "하나(1단) - 둘(1단) - 셋(2단 쌩!)" 리듬으로 익혀요.',
      '2단 박자에는 무릎을 살짝 당겨 평소보다 높~이 점프해요!',
      '공중에 떠 있는 한 번의 점프 동안 줄이 두 번 지나가면 성공!',
    ],
  },
  crisscross: {
    label: '엑스자 넘기',
    submodes: [
      { id: 'alt', domId: 'submode-x-alt', label: '열고 → 엑스 번갈아' },
      { id: 'continuous', domId: 'submode-x-cont', label: '연속 엑스자' },
    ],
    lessons: [
      '줄이 머리 위를 넘어올 때 양손을 배 앞에서 X자로 교차해요.',
      '손이 배 가운데서 멈추면 고리가 좁아요! 반대쪽 주머니까지 깊숙이!',
      '교차한 손은 아래쪽 엉덩이 높이로 두어야 발이 안 걸려요.',
    ],
  },
  longrope: {
    label: '긴줄넘기',
    submodes: [
      { id: 'inplace', domId: 'submode-long-inplace', label: '제자리 긴줄' },
      { id: 'enter', domId: 'submode-long-enter', label: '타이밍 맞춰 들어가기' },
    ],
    lessons: [
      '줄 가장자리는 높고 위험해요! 항상 가운데 낮은 배 부분에서 뛰어요.',
      '들어가기 모드는 줄이 바닥을 "탁!" 치고 올라갈 때 오른쪽으로 쏙!',
      '중앙에서 3번 신나게 뛴 뒤, 오른쪽 골인존으로 빠져나오면 대성공!',
    ],
  },
  rps: {
    label: '가위바위보 뛰기',
    submodes: [],
    lessons: [
      '가위(✌️)가 뜨면 두 발을 앞뒤로 가위처럼 벌리며 착지해요.',
      '바위(✊)는 두 발을 딱 모으고, 보(🖐️)는 두 발을 좌우로 넓게 벌려요!',
      '소리와 화면 깜빡임 박자에 맞춰 다음 예고를 보며 신나게 바꿔봐요!',
    ],
  },
  music: {
    label: '음악줄넘기',
    submodes: [],
    lessons: [
      '아래 스텝 도감에서 난이도별 동작을 먼저 살펴보고 원하는 스텝을 눌러봐요.',
      '음악 연습 시작을 누르면 4박자 또는 8박자마다 다음 스텝으로 자동 전환돼요.',
      '오른쪽 위 "다음 스텝" 예고를 미리 보고 박자 1에 맞춰 동작을 바꿔봐요!',
    ],
  },
};

const ZONE_LABELS = {
  left_wait: '출발 대기존',
  center_jump: '중앙 점프존',
  right_exit: '통과 골인존',
};

const ARM_LABELS = {
  open: '팔 벌림 👐',
  narrow: '좁은 교차 (더 깊게!)',
  crossed: '깊은 X자 교차! 🙅',
};

class JumpRopeApp {
  constructor() {
    this.audio = new AudioCoach();
    this.poseTracker = new PoseTracker();
    this.simulator = new SimulatorCharacter();
    this.physics = new RopePhysicsEngine();
    this.rpsEngine = new RpsJumpEngine();
    this.musicEngine = new MusicStepEngine();

    this.activeMode = 'single'; // 'single' | 'double' | 'crisscross' | 'longrope' | 'rps' | 'music'
    this.inputMode = 'simulator'; // 'simulator' | 'camera'
    this.hasStarted = false;
    this.mediaStream = null;
    this.bannerTimer = null;
    this.rpsFlashTimer = null;
    this.musicFlashTimer = null;
    this.lastFrameMs = performance.now();

    // Per-mode mission stamp progress { single: [b,b,b], ... }
    this.stamps = this._loadStamps();

    this._bindElements();
    this.renderer = new StageRenderer(this.canvas, this.videoEl);
    this._bindEvents();
    this._handleResize();

    this._renderModeUI();
    this._renderStamps();
    this._renderRpsUI();
    this._renderMusicUI();
    this._renderMusicCatalog();
    this._updateInputButtons();
    this._updateSimPadVisibility();
    this._updatePlayButton();

    this.rafId = requestAnimationFrame((ts) => this._loop(ts));
  }

  _loadStamps() {
    const empty = {
      single: [false, false, false],
      double: [false, false, false],
      crisscross: [false, false, false],
      longrope: [false, false, false],
      rps: [false, false, false],
      music: [false, false, false],
    };
    try {
      const raw = localStorage.getItem('jump_rope_kids_stamps_v1');
      if (!raw) return empty;
      const parsed = JSON.parse(raw);
      return { ...empty, ...parsed };
    } catch {
      return empty;
    }
  }

  _saveStamps() {
    try {
      localStorage.setItem('jump_rope_kids_stamps_v1', JSON.stringify(this.stamps));
    } catch {
      // ignore storage errors
    }
  }

  _bindElements() {
    this.stageContainer = document.getElementById('stage-container');
    this.videoEl = document.getElementById('webcam-video');
    this.canvas = document.getElementById('stage-canvas');

    this.welcomeOverlay = document.getElementById('welcome-overlay');
    this.cameraNotice = document.getElementById('camera-notice');
    this.cameraNoticeTitle = document.getElementById('camera-notice-title');
    this.cameraNoticeText = document.getElementById('camera-notice-text');
    this.floatingError = document.getElementById('floating-camera-error');
    this.floatingErrorTitle = document.getElementById('floating-error-title');
    this.floatingErrorDesc = document.getElementById('floating-error-desc');

    this.stageHud = document.querySelector('.stage-hud');
    this.submodeBar = document.getElementById('submode-bar');
    this.cadencePill = document.getElementById('cadence-pill');
    this.statJumps = document.getElementById('stat-jumps');
    this.statCombo = document.getElementById('stat-combo');
    this.statBest = document.getElementById('stat-best');

    this.coachingBanner = document.getElementById('coaching-banner');
    this.coachingBannerTitle = document.getElementById('coaching-banner-title');
    this.coachingBannerSub = document.getElementById('coaching-banner-sub');

    this.modeButtons = Array.from(document.querySelectorAll('.mode-tab'));
    this.standardDock = document.getElementById('standard-dock');
    this.speedButtons = Array.from(document.querySelectorAll('#standard-dock .speed-btn'));

    this.btnSfxToggle = document.getElementById('btn-sfx-toggle');
    this.btnVoiceToggle = document.getElementById('btn-voice-toggle');
    this.btnStartCamera = document.getElementById('btn-start-camera');
    this.btnStartSim = document.getElementById('btn-start-sim');
    this.btnNoticeSim = document.getElementById('btn-notice-sim');
    this.btnFloatingSim = document.getElementById('btn-floating-sim');

    this.btnPlayToggle = document.getElementById('btn-play-toggle');
    this.btnInputCamera = document.getElementById('btn-input-camera');
    this.btnInputSim = document.getElementById('btn-input-sim');
    this.btnTurnMode = document.getElementById('btn-turn-mode');
    this.btnRingToggle = document.getElementById('btn-ring-toggle');
    this.btnCalibrate = document.getElementById('btn-calibrate');

    this.simControls = document.getElementById('sim-controls');
    this.btnSimJump = document.getElementById('btn-sim-jump');
    this.btnSimHighJump = document.getElementById('btn-sim-highjump');
    this.btnSimCross = document.getElementById('btn-sim-cross');
    this.btnSimLeft = document.getElementById('btn-sim-left');
    this.btnSimRight = document.getElementById('btn-sim-right');

    // RPS mode elements
    this.rpsStage = document.getElementById('rps-stage');
    this.rpsDock = document.getElementById('rps-dock');
    this.rpsTimeEl = document.getElementById('rps-time');
    this.rpsCountEl = document.getElementById('rps-count');
    this.rpsNextPreviewEl = document.getElementById('rps-next-preview');
    this.rpsCardEl = document.getElementById('rps-card');
    this.rpsEmojiEl = document.getElementById('rps-emoji');
    this.rpsNameEl = document.getElementById('rps-name');
    this.rpsFootSvgEl = document.getElementById('rps-foot-svg');
    this.rpsFootTitleEl = document.getElementById('rps-foot-title');
    this.rpsFootDescEl = document.getElementById('rps-foot-desc');
    this.rpsBeatDotsEl = document.getElementById('rps-beat-dots');
    this.rpsStatusTextEl = document.getElementById('rps-status-text');
    this.btnRpsToggle = document.getElementById('btn-rps-toggle');
    this.btnRpsReset = document.getElementById('btn-rps-reset');
    this.btnRpsFlash = document.getElementById('btn-rps-flash');
    this.rpsSpeedButtons = Array.from(document.querySelectorAll('.rps-speed-btn'));
    this.rpsDurationButtons = Array.from(document.querySelectorAll('.rps-duration-btn'));

    // Music mode elements
    this.musicStage = document.getElementById('music-stage');
    this.musicDock = document.getElementById('music-dock');
    this.musicCatalogPanel = document.getElementById('music-catalog-panel');
    this.musicTimeEl = document.getElementById('music-time');
    this.musicCompletedEl = document.getElementById('music-completed');
    this.musicBpmBadgeEl = document.getElementById('music-bpm-badge');
    this.musicNextPreviewEl = document.getElementById('music-next-preview');
    this.musicStepCardEl = document.getElementById('music-step-card');
    this.musicStepDiffEl = document.getElementById('music-step-diff');
    this.musicStepBeatLabelEl = document.getElementById('music-step-beat-label');
    this.musicStepEmojiEl = document.getElementById('music-step-emoji');
    this.musicStepNameEl = document.getElementById('music-step-name');
    this.musicStepDescEl = document.getElementById('music-step-desc');
    this.musicStepTipEl = document.getElementById('music-step-tip');
    this.musicBeatDotsEl = document.getElementById('music-beat-dots');
    this.musicStatusTextEl = document.getElementById('music-status-text');
    this.btnMusicToggle = document.getElementById('btn-music-toggle');
    this.btnMusicReset = document.getElementById('btn-music-reset');
    this.btnMusicFlash = document.getElementById('btn-music-flash');
    this.musicSpeedButtons = Array.from(document.querySelectorAll('.music-speed-btn'));
    this.musicDurationButtons = Array.from(document.querySelectorAll('.music-duration-btn'));
    this.musicBeatsButtons = Array.from(document.querySelectorAll('.music-beats-btn'));
    this.musicFilterButtons = Array.from(document.querySelectorAll('.music-filter-btn'));
    this.musicStepGridEl = document.getElementById('music-step-grid');

    // Coach sidebar
    this.monitorCard = document.getElementById('monitor-card');
    this.diagnosisCard = document.getElementById('diagnosis-card');
    this.badgeTracking = document.getElementById('badge-tracking');
    this.badgeArms = document.getElementById('badge-arms');
    this.badgeZone = document.getElementById('badge-zone');
    this.meterClearanceText = document.getElementById('meter-clearance-text');
    this.meterClearanceFill = document.getElementById('meter-clearance-fill');
    this.meterThresholdLine = document.getElementById('meter-threshold-line');
    this.footLeftStatus = document.getElementById('foot-left-status');
    this.footRightStatus = document.getElementById('foot-right-status');

    this.diagnosisBadge = document.getElementById('diagnosis-badge');
    this.diagnosisBody = document.querySelector('.diagnosis-body');
    this.diagnosisTitle = document.getElementById('diagnosis-title');
    this.diagnosisDetail = document.getElementById('diagnosis-detail');
    this.timingNeedle = document.getElementById('timing-needle');

    this.lessonModeLabel = document.getElementById('lesson-mode-label');
    this.lessonList = document.getElementById('lesson-list');
    this.missionProgressLabel = document.getElementById('mission-progress-label');
    this.stampEls = [
      document.getElementById('stamp-1'),
      document.getElementById('stamp-2'),
      document.getElementById('stamp-3'),
    ];
  }

  _bindEvents() {
    window.addEventListener('resize', () => this._handleResize());
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => this._handleResize());
      ro.observe(this.stageContainer);
    }

    // Welcome entry buttons
    this.btnStartSim.addEventListener('click', () => {
      this.audio.unlock();
      this.startSimulatorMode();
    });
    this.btnNoticeSim.addEventListener('click', () => {
      this.audio.unlock();
      this.startSimulatorMode();
    });
    this.btnFloatingSim.addEventListener('click', () => {
      this.audio.unlock();
      this.startSimulatorMode();
    });
    this.btnStartCamera.addEventListener('click', () => {
      this.audio.unlock();
      this.startCameraMode(true);
    });

    // Mode tabs
    this.modeButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.unlock();
        this.switchMode(btn.dataset.mode);
      });
    });

    // Audio toggles
    this.btnSfxToggle.addEventListener('click', () => {
      this.audio.unlock();
      const next = !this.audio.sfxEnabled;
      this.audio.setSfxEnabled(next);
      this.btnSfxToggle.classList.toggle('is-on', next);
      this.btnSfxToggle.setAttribute('aria-pressed', String(next));
      this.btnSfxToggle.textContent = next ? '효과음 켜짐' : '효과음 꺼짐';
    });

    this.btnVoiceToggle.addEventListener('click', () => {
      this.audio.unlock();
      const next = !this.audio.voiceEnabled;
      this.audio.setVoiceEnabled(next);
      this.btnVoiceToggle.classList.toggle('is-on', next);
      this.btnVoiceToggle.setAttribute('aria-pressed', String(next));
      this.btnVoiceToggle.textContent = next ? '음성 코칭 켜짐' : '음성 코칭 꺼짐';
    });

    // Control dock
    this.btnPlayToggle.addEventListener('click', () => {
      this.audio.unlock();
      this.physics.running = !this.physics.running;
      this._updatePlayButton();
    });

    this.btnInputCamera.addEventListener('click', () => {
      this.audio.unlock();
      this.startCameraMode(false);
    });
    this.btnInputSim.addEventListener('click', () => {
      this.audio.unlock();
      this.startSimulatorMode();
    });

    this.btnTurnMode.addEventListener('click', () => {
      this.audio.unlock();
      const next = this.physics.turnMode === 'auto' ? 'wrist' : 'auto';
      this.physics.setTurnMode(next);
      this.btnTurnMode.textContent =
        next === 'auto' ? '🔄 박자 자동 회전' : '✋ 손목으로 줄 돌리기';
      this.btnTurnMode.classList.toggle('is-toggled', next === 'wrist');
      this._showBanner(
        next === 'auto' ? '박자 자동 회전 모드' : '손목으로 줄 돌리기 모드',
        next === 'auto'
          ? '일정한 속도로 줄이 돌아 박자 연습에 좋아요!'
          : '웹캠 앞에서 손목을 빙글빙글 돌리면 줄이 따라 돌아요!',
        'info',
        2100
      );
    });

    this.speedButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.unlock();
        this.physics.setSpeed(btn.dataset.speed);
        this.speedButtons.forEach((b) => b.classList.toggle('is-active', b === btn));
      });
    });

    this.btnRingToggle.addEventListener('click', () => {
      const next = !this.renderer.showTimingRing;
      this.renderer.setShowTimingRing(next);
      this.btnRingToggle.classList.toggle('is-toggled', next);
      this.btnRingToggle.setAttribute('aria-pressed', String(next));
      this.btnRingToggle.textContent = next ? '🎯 바닥 타이밍 원 켜짐' : '🎯 바닥 타이밍 원 꺼짐';
    });

    this.btnCalibrate.addEventListener('click', () => {
      this.audio.unlock();
      this.poseTracker.requestRecalibrate();
      this.simulator.resetPosition(
        this.physics.mode === 'longrope' && this.physics.submode === 'enter' ? 0.22 : 0.5
      );
      this._showBanner('키·바닥 다시 맞추기!', '잠깐 편하게 똑바로 서 있으면 높이를 새로 맞춰요.', 'info', 1800);
    });

    // Simulator controls
    this.btnSimJump.addEventListener('click', () => {
      this.audio.unlock();
      this._simJump('normal');
    });
    this.btnSimHighJump.addEventListener('click', () => {
      this.audio.unlock();
      this._simJump('high');
    });
    this.btnSimCross.addEventListener('click', () => {
      this.audio.unlock();
      this._simToggleCross();
    });
    this.btnSimLeft.addEventListener('click', () => {
      this.audio.unlock();
      this.simulator.nudgeHorizontal(-1);
    });
    this.btnSimRight.addEventListener('click', () => {
      this.audio.unlock();
      this.simulator.nudgeHorizontal(1);
    });

    // RPS mode controls
    this.btnRpsToggle.addEventListener('click', () => {
      this.audio.unlock();
      this._toggleRpsRun();
    });
    this.btnRpsReset.addEventListener('click', () => {
      this.audio.unlock();
      this.rpsEngine.reset();
      this._renderRpsUI();
    });
    this.btnRpsFlash.addEventListener('click', () => {
      const next = !this.rpsEngine.flashEnabled;
      this.rpsEngine.setFlashEnabled(next);
      this.btnRpsFlash.classList.toggle('is-toggled', next);
      this.btnRpsFlash.setAttribute('aria-pressed', String(next));
      this.btnRpsFlash.textContent = next ? '✨ 박자 깜빡임 켜짐' : '✨ 박자 깜빡임 꺼짐';
    });
    this.rpsSpeedButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.unlock();
        this.rpsEngine.setSpeed(btn.dataset.rpsSpeed);
        this.rpsSpeedButtons.forEach((b) => b.classList.toggle('is-active', b === btn));
        this._renderRpsUI();
      });
    });
    this.rpsDurationButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.unlock();
        this.rpsEngine.setDuration(Number(btn.dataset.duration));
        this.rpsDurationButtons.forEach((b) => b.classList.toggle('is-active', b === btn));
        this._renderRpsUI();
      });
    });

    // Music mode controls
    this.btnMusicToggle.addEventListener('click', () => {
      this.audio.unlock();
      this._toggleMusicRun();
    });
    this.btnMusicReset.addEventListener('click', () => {
      this.audio.unlock();
      this.musicEngine.reset();
      this._renderMusicUI();
      this._renderMusicCatalog();
    });
    this.btnMusicFlash.addEventListener('click', () => {
      const next = !this.musicEngine.flashEnabled;
      this.musicEngine.setFlashEnabled(next);
      this.btnMusicFlash.classList.toggle('is-toggled', next);
      this.btnMusicFlash.setAttribute('aria-pressed', String(next));
      this.btnMusicFlash.textContent = next ? '✨ 박자 깜빡임 켜짐' : '✨ 박자 깜빡임 꺼짐';
    });
    this.musicSpeedButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.unlock();
        this.musicEngine.setSpeed(btn.dataset.musicSpeed);
        this.musicSpeedButtons.forEach((b) => b.classList.toggle('is-active', b === btn));
        this._renderMusicUI();
      });
    });
    this.musicDurationButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.unlock();
        this.musicEngine.setDuration(Number(btn.dataset.musicDuration));
        this.musicDurationButtons.forEach((b) => b.classList.toggle('is-active', b === btn));
        this._renderMusicUI();
      });
    });
    this.musicBeatsButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.unlock();
        this.musicEngine.setBeatsPerStep(Number(btn.dataset.musicBeats));
        this.musicBeatsButtons.forEach((b) => b.classList.toggle('is-active', b === btn));
        this._renderMusicUI();
      });
    });
    this.musicFilterButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.unlock();
        this.musicEngine.setDifficultyFilter(btn.dataset.filter);
        this.musicFilterButtons.forEach((b) => b.classList.toggle('is-active', b === btn));
        this._renderMusicUI();
        this._renderMusicCatalog();
      });
    });

    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (this.activeMode === 'rps') {
        if (e.code === 'Space') {
          e.preventDefault();
          this.audio.unlock();
          this._toggleRpsRun();
        }
        return;
      }
      if (this.activeMode === 'music') {
        if (e.code === 'Space') {
          e.preventDefault();
          this.audio.unlock();
          this._toggleMusicRun();
        }
        return;
      }
      if (!this.hasStarted || this.inputMode !== 'simulator') return;
      if (e.code === 'Space' || e.code === 'ArrowUp') {
        e.preventDefault();
        this.audio.unlock();
        this._simJump('normal');
        this._flashKeyBtn(this.btnSimJump);
      } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyW') {
        e.preventDefault();
        this.audio.unlock();
        this._simJump('high');
        this._flashKeyBtn(this.btnSimHighJump);
      } else if (e.code === 'KeyX') {
        e.preventDefault();
        this.audio.unlock();
        this._simToggleCross();
        this._flashKeyBtn(this.btnSimCross);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        this.simulator.setHorizontalInput(-1);
        this.btnSimLeft.classList.add('is-pressed');
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        this.simulator.setHorizontalInput(1);
        this.btnSimRight.classList.add('is-pressed');
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'ArrowLeft') {
        this.simulator.setHorizontalInput(0);
        this.btnSimLeft.classList.remove('is-pressed');
      } else if (e.code === 'ArrowRight') {
        this.simulator.setHorizontalInput(0);
        this.btnSimRight.classList.remove('is-pressed');
      }
    });
  }

  _flashKeyBtn(el) {
    el.classList.add('is-pressed');
    setTimeout(() => el.classList.remove('is-pressed'), 140);
  }

  _simJump(kind) {
    if (!this.physics.running) {
      this.physics.running = true;
      this._updatePlayButton();
    }
    const ok = this.simulator.triggerJump(kind, performance.now());
    if (ok) {
      this.audio.playJump(kind === 'high');
    }
  }

  _simToggleCross() {
    const crossed = this.simulator.toggleCross();
    this.btnSimCross.classList.toggle('is-active', crossed);
    this.btnSimCross.setAttribute('aria-pressed', String(crossed));
    this.btnSimCross.querySelector('strong').textContent = crossed
      ? '팔 엑스자 유지 중 (X)'
      : '팔 엑스자 교차';
  }

  _handleResize() {
    const rect = this.stageContainer.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      this.renderer.resize(rect.width, rect.height);
    }
  }

  startSimulatorMode() {
    this._stopCameraStream();
    this.inputMode = 'simulator';
    this.hasStarted = true;
    this.welcomeOverlay.hidden = true;
    this.cameraNotice.hidden = true;
    this.floatingError.hidden = true;
    this.physics.running = true;
    this._updateInputButtons();
    this._updateSimPadVisibility();
    this._updatePlayButton();
    this._resetPositionForMode();
    this._showBanner(
      '연습 캐릭터 모드 시작!',
      '바닥 원이 초록색으로 모일 때 Space 또는 [폴짝! 점프]를 눌러봐요!',
      'info',
      2500
    );
  }

  async startCameraMode(fromWelcome) {
    this.floatingError.hidden = true;
    this.cameraNotice.hidden = true;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this._showCameraError(
        '이 화면에서는 웹캠 장치를 열 수 없어요',
        '카메라가 없는 환경이거나 보안 권한이 필요해요. 연습 캐릭터 모드로 같은 물리 엔진과 타이밍을 먼저 체험해 보세요!',
        fromWelcome
      );
      return;
    }

    try {
      this._showBanner('카메라와 AI 모션 인식을 켜고 있어요...', '잠시만 기다려 주세요!', 'info', 2200);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });

      this._stopCameraStream();
      this.mediaStream = stream;
      this.videoEl.srcObject = stream;
      await this.videoEl.play().catch(() => {});

      await this.poseTracker.init();

      this.inputMode = 'camera';
      this.hasStarted = true;
      this.welcomeOverlay.hidden = true;
      this.physics.running = true;
      this.poseTracker.requestRecalibrate();
      this._updateInputButtons();
      this._updateSimPadVisibility();
      this._updatePlayButton();
      this._showBanner('웹캠 연결 성공! 📷', '전신이 보이게 한두 걸음 뒤로 서서 폴짝 뛰어봐요!', 'success', 2600);
    } catch (err) {
      this._stopCameraStream();
      const name = err?.name || '';
      const msg =
        name === 'NotAllowedError' || name === 'PermissionDeniedError'
          ? '브라우저에서 카메라 권한이 거부되었어요. 주소창 왼쪽 자물쇠에서 카메라를 허용하거나, 연습 캐릭터 모드로 바로 연습해 보세요!'
          : name === 'NotFoundError' || name === 'DevicesNotFoundError'
            ? '연결된 웹캠을 찾지 못했어요. 카메라를 연결하시거나 연습 캐릭터 모드로 재미있게 박자를 익혀보세요!'
            : '카메라 또는 모션 인식 모델을 여는 중 문제가 생겼어요. 연습 캐릭터 모드로 바로 체험해 볼 수 있어요.';
      this._showCameraError('카메라를 열 수 없어요', msg, fromWelcome);
    }
  }

  _showCameraError(title, text, fromWelcome) {
    if (fromWelcome || !this.hasStarted) {
      this.cameraNoticeTitle.textContent = title;
      this.cameraNoticeText.textContent = text;
      this.cameraNotice.hidden = false;
    } else {
      if (this.bannerTimer) {
        clearTimeout(this.bannerTimer);
        this.bannerTimer = null;
      }
      this.coachingBanner.hidden = true;
      this.physics.running = false;
      this._updatePlayButton();
      this.floatingErrorTitle.textContent = title;
      this.floatingErrorDesc.textContent = text;
      this.floatingError.hidden = false;
      this.badgeTracking.textContent = '카메라 없음';
      this.badgeTracking.className = 'status-chip is-warn';
    }
  }

  _stopCameraStream() {
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((t) => t.stop());
      this.mediaStream = null;
    }
    this.videoEl.srcObject = null;
  }

  _isSpecialMode(mode = this.activeMode) {
    return mode === 'rps' || mode === 'music';
  }

  switchMode(mode) {
    if (!MODE_META[mode]) return;

    // Pause special engines when leaving them
    if (this.activeMode === 'rps' && mode !== 'rps') {
      this.rpsEngine.stop();
    }
    if (this.activeMode === 'music' && mode !== 'music') {
      this.musicEngine.stop();
    }

    this.activeMode = mode;

    if (!this._isSpecialMode(mode)) {
      this.physics.setMode(mode);
      this.physics.resetScores();
      this.simulator.setCross(false);
      this.btnSimCross.classList.remove('is-active');
      this.btnSimCross.setAttribute('aria-pressed', 'false');
      this.btnSimCross.querySelector('strong').textContent = '팔 엑스자 교차';
      this._resetPositionForMode();
      this._updateScoresUI();
      this._setDiagnosis(
        'ready',
        `${MODE_META[mode].label} 준비 완료!`,
        MODE_META[mode].lessons[0],
        0
      );
    } else if (mode === 'rps') {
      this._renderRpsUI();
    } else if (mode === 'music') {
      this._renderMusicUI();
      this._renderMusicCatalog();
    }

    this._renderModeUI();
    this._updateSimPadVisibility();
    this._renderStamps();
  }

  _resetPositionForMode() {
    if (this.physics.mode === 'longrope' && this.physics.submode === 'enter') {
      this.simulator.resetPosition(0.2);
    } else {
      this.simulator.resetPosition(0.5);
    }
  }

  _renderModeUI() {
    const mode = this.activeMode;
    const meta = MODE_META[mode];
    const isSpecial = this._isSpecialMode(mode);

    this.modeButtons.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.mode === mode);
    });

    // Show/hide dedicated stages and docks
    this.stageHud.hidden = isSpecial;
    this.rpsStage.hidden = mode !== 'rps';
    this.rpsDock.hidden = mode !== 'rps';
    this.musicStage.hidden = mode !== 'music';
    this.musicDock.hidden = mode !== 'music';
    this.musicCatalogPanel.hidden = mode !== 'music';
    this.standardDock.hidden = isSpecial;

    // Hide welcome overlay during special modes; restore if not yet started in standard modes
    this.welcomeOverlay.hidden = isSpecial ? true : this.hasStarted;

    // Show/hide webcam/rope-specific sidebar cards
    this.monitorCard.hidden = isSpecial;
    this.diagnosisCard.hidden = isSpecial;

    // Turn mode button only meaningful on personal rope modes
    this.btnTurnMode.hidden = isSpecial || mode === 'longrope';

    // Highlight movement pair in long rope enter mode
    const highlightMove = mode === 'longrope' && this.physics.submode === 'enter';
    this.btnSimLeft.classList.toggle('is-highlighted', highlightMove);
    this.btnSimRight.classList.toggle('is-highlighted', highlightMove);

    // Populate submode buttons
    this.submodeBar.innerHTML = '';
    if (!isSpecial) {
      meta.submodes.forEach((sm) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.id = sm.domId;
        btn.className = `submode-btn ${this.physics.submode === sm.id ? 'is-active' : ''}`;
        btn.textContent = sm.label;
        btn.addEventListener('click', () => {
          this.audio.unlock();
          this.physics.setSubmode(sm.id);
          this.physics.resetScores();
          this._resetPositionForMode();
          this._renderModeUI();
          this._updateScoresUI();
        });
        this.submodeBar.appendChild(btn);
      });
    }

    // Lesson instructions
    this.lessonModeLabel.textContent = meta.label;
    this.lessonList.innerHTML = '';
    meta.lessons.forEach((text, i) => {
      const li = document.createElement('li');
      const num = document.createElement('span');
      num.className = 'lesson-num';
      num.textContent = String(i + 1);
      const span = document.createElement('span');
      span.textContent = text;
      li.appendChild(num);
      li.appendChild(span);
      this.lessonList.appendChild(li);
    });
  }

  _updateInputButtons() {
    this.btnInputCamera.classList.toggle('is-active', this.inputMode === 'camera');
    this.btnInputSim.classList.toggle('is-active', this.inputMode === 'simulator');
  }

  _updateSimPadVisibility() {
    this.simControls.hidden = this._isSpecialMode() || this.inputMode !== 'simulator';
  }

  _updatePlayButton() {
    this.btnPlayToggle.textContent = this.physics.running ? '⏸ 잠깐 멈춤' : '▶ 줄 돌리기';
    this.btnPlayToggle.classList.toggle('is-accent', this.physics.running);
  }

  _updateScoresUI() {
    this.statJumps.textContent = String(this.physics.jumps);
    this.statCombo.textContent = String(this.physics.combo);
    this.statBest.textContent = String(this.physics.bestCombo);
  }

  _renderStamps() {
    const mode = this.activeMode;
    const arr = this.stamps[mode] || [false, false, false];
    const titles =
      mode === 'rps'
        ? ['5회 도전', '15회 도전', '30회 도전']
        : mode === 'music'
          ? ['스텝 3개', '스텝 8개', '스텝 16개']
          : ['첫 성공', '연속 3회', '연속 10회'];

    let earnedCount = 0;
    this.stampEls.forEach((el, idx) => {
      const earned = Boolean(arr[idx]);
      if (earned) earnedCount += 1;
      el.classList.toggle('is-earned', earned);
      el.querySelector('.stamp-circle').textContent = earned ? '★' : '☆';
      el.querySelector('.stamp-title').textContent = titles[idx];
    });
    this.missionProgressLabel.textContent = `${earnedCount} / 3`;
  }

  _checkMilestones() {
    const mode = this.physics.mode;
    const arr = this.stamps[mode];
    if (!arr) return;
    let newlyEarned = false;

    if (!arr[0] && this.physics.jumps >= 1) {
      arr[0] = true;
      newlyEarned = true;
    }
    if (!arr[1] && this.physics.combo >= 3) {
      arr[1] = true;
      newlyEarned = true;
    }
    if (!arr[2] && this.physics.combo >= 10) {
      arr[2] = true;
      newlyEarned = true;
    }

    if (newlyEarned) {
      this._saveStamps();
      this._renderStamps();
      this.audio.playMilestone();
      this.renderer.spawnBurst(0.5, 0.38, 28);
      this.renderer.spawnPopup('도장 쾅! ⭐', '#d97706', 0.5, 0.25, 32);
    }
  }

  _setDiagnosis(kind, title, detail, timingOffsetMs = 0) {
    this.diagnosisTitle.textContent = title;
    this.diagnosisDetail.textContent = detail;

    this.diagnosisBody.classList.remove('is-ok', 'is-snag', 'is-warn');
    this.diagnosisBadge.className = 'status-chip';

    if (kind === 'ok') {
      this.diagnosisBody.classList.add('is-ok');
      this.diagnosisBadge.classList.add('is-ok');
      this.diagnosisBadge.textContent = '통과!';
    } else if (kind === 'snag') {
      this.diagnosisBody.classList.add('is-snag');
      this.diagnosisBadge.classList.add('is-snag');
      this.diagnosisBadge.textContent = '줄 걸림';
    } else if (kind === 'warn') {
      this.diagnosisBody.classList.add('is-warn');
      this.diagnosisBadge.classList.add('is-warn');
      this.diagnosisBadge.textContent = '자세 팁';
    } else {
      this.diagnosisBadge.textContent = '준비';
    }

    // Needle position: -200ms -> 8%, 0ms -> 50%, +200ms -> 92%
    const pct = Math.max(8, Math.min(92, 50 + (timingOffsetMs / 200) * 42));
    this.timingNeedle.style.left = `${pct}%`;
  }

  _showBanner(title, sub, kind = 'info', durationMs = 1600) {
    if (!this.floatingError.hidden) return;
    this.coachingBannerTitle.textContent = title;
    this.coachingBannerSub.textContent = sub || '';
    this.coachingBanner.className = 'coaching-banner';
    if (kind === 'success') this.coachingBanner.classList.add('is-success');
    if (kind === 'warn') this.coachingBanner.classList.add('is-warn');
    if (kind === 'snag') this.coachingBanner.classList.add('is-snag');
    this.coachingBanner.hidden = false;

    if (this.bannerTimer) clearTimeout(this.bannerTimer);
    this.bannerTimer = setTimeout(() => {
      this.coachingBanner.hidden = true;
    }, durationMs);
  }

  _updateMonitorUI(pose) {
    if (!pose || !pose.hasPerson) {
      this.badgeTracking.textContent = this.inputMode === 'camera' ? '사람 찾는 중' : '대기 중';
      this.badgeTracking.className = 'status-chip is-warn';
      return;
    }

    if (this.inputMode === 'simulator') {
      this.badgeTracking.textContent = '연습 캐릭터';
      this.badgeTracking.className = 'status-chip is-sky';
    } else if (pose.trackingMode === 'full_body') {
      this.badgeTracking.textContent = '전신 인식 중';
      this.badgeTracking.className = 'status-chip is-ok';
    } else {
      this.badgeTracking.textContent = '상체 점프 인식';
      this.badgeTracking.className = 'status-chip is-warn';
    }

    this.badgeArms.textContent = ARM_LABELS[pose.armState] || '팔 벌림';
    this.badgeZone.textContent = ZONE_LABELS[getZoneForX(pose.centerX)] || '중앙 점프존';

    const maxClear = Math.max(pose.leftFoot.clearance, pose.rightFoot.clearance);
    const pctDisplay = Math.round(maxClear * 100);
    this.meterClearanceText.textContent = `${pctDisplay}%`;

    const fillPct = Math.min(100, (maxClear / 0.18) * 100);
    const reqPct = Math.min(92, Math.max(12, (this.physics.requiredClearance / 0.18) * 100));
    this.meterClearanceFill.style.width = `${fillPct}%`;
    this.meterClearanceFill.classList.toggle('is-clear', maxClear >= this.physics.requiredClearance);
    this.meterThresholdLine.style.left = `${reqPct}%`;

    const req = this.physics.requiredClearance;
    const hitLoc = this.physics.state === 'snagged' ? this.physics.lastSnag?.hitLocation : null;

    const updateFoot = (el, foot, isSnagged) => {
      el.classList.remove('is-air', 'is-snag');
      const stateText = el.querySelector('.foot-state');
      if (isSnagged) {
        el.classList.add('is-snag');
        stateText.textContent = '걸림!';
      } else if (foot.clearance >= req) {
        el.classList.add('is-air');
        stateText.textContent = '통과 높이';
      } else if (foot.clearance > 0.015) {
        stateText.textContent = '살짝 뜸';
      } else {
        stateText.textContent = '바닥';
      }
    };

    updateFoot(this.footLeftStatus, pose.leftFoot, hitLoc === 'left_foot' || hitLoc === 'both_feet');
    updateFoot(this.footRightStatus, pose.rightFoot, hitLoc === 'right_foot' || hitLoc === 'both_feet');

    // Cadence guidance pill inside stage HUD
    const cadence = this.physics.getCadenceLabel();
    if (cadence) {
      this.cadencePill.textContent = cadence;
      this.cadencePill.hidden = false;
    } else {
      this.cadencePill.hidden = true;
    }
  }

  _processEvents(events, pose) {
    events.forEach((ev) => {
      if (ev.type === 'whoosh') {
        this.audio.playWhoosh(ev.intensity);
      } else if (ev.type === 'floor_tap') {
        this.audio.playFloorTap();
      } else if (ev.type === 'double_pass_1') {
        this.audio.playWhoosh(1.7);
        this.renderer.spawnPopup('1회전 통과!', '#f59e0b', pose.centerX, 0.36, 26);
        this._showBanner(ev.title, ev.detail, 'warn', 900);
      } else if (ev.type === 'entry_cue') {
        this._showBanner(ev.title, ev.detail, 'info', 950);
      } else if (ev.type === 'entry_success') {
        this.audio.playSuccess(1, true, false);
        this.renderer.spawnPopup('입장 성공! 🎉', '#149a5d', pose.centerX, 0.34, 28);
        this._showBanner(ev.title, ev.detail, 'success', 1700);
        if (ev.voice) this.audio.speak(ev.voice, { priority: true });
      } else if (ev.type === 'longrope_run_complete') {
        this.audio.playMilestone();
        this._updateScoresUI();
        this._checkMilestones();
        this.renderer.spawnBurst(pose.centerX, 0.42, 26);
        this.renderer.spawnPopup('통과 대성공! 🏆', '#149a5d', 0.5, 0.3, 34);
        this._setDiagnosis('ok', ev.title, ev.detail, 0);
        this._showBanner(ev.title, ev.detail, 'success', 2400);
        if (ev.voice) this.audio.speak(ev.voice, { priority: true });
      } else if (ev.type === 'clear') {
        this.audio.playSuccess(ev.combo, ev.rating === 'PERFECT', ev.isDouble);
        this._updateScoresUI();
        this._checkMilestones();
        this.renderer.spawnPopup(
          ev.isDouble ? '2단 쌩쌩! 🔥' : ev.isCross ? 'X자 성공! ✨' : ev.rating === 'PERFECT' ? '퍼펙트! 🌟' : '좋아요!',
          ev.isDouble ? '#e85d04' : '#149a5d',
          pose.centerX,
          0.22,
          ev.isDouble ? 32 : 28
        );
        if (ev.isDouble || ev.rating === 'PERFECT') {
          this.renderer.spawnBurst(pose.centerX, 0.46, ev.isDouble ? 22 : 12);
        }
        this._setDiagnosis(ev.warn ? 'warn' : 'ok', ev.title, ev.detail, ev.timingOffsetMs);
        if (ev.isDouble || ev.warn || this.physics.longEntryState === 'exit_ready') {
          this._showBanner(ev.title, ev.detail, ev.warn ? 'warn' : 'success', 1500);
        }
        if (ev.voice) this.audio.speak(ev.voice);
      } else if (ev.type === 'snag') {
        this.audio.playSnag();
        this._updateScoresUI();
        const hitY =
          ev.hitLocation === 'shoulder'
            ? pose.groundY - 0.34
            : ev.hitLocation === 'arms'
              ? pose.groundY - 0.25
              : pose.groundY - 0.03;
        this.renderer.triggerSnagFlash(ev.hitLocation, pose.centerX, hitY);
        this.renderer.spawnPopup('앗, 걸렸어요!', '#e63946', pose.centerX, 0.22, 28);
        const offsetHint =
          ev.reason === 'too_early' ? -165 : ev.reason === 'too_late' ? 165 : 0;
        this._setDiagnosis('snag', ev.title, ev.detail, offsetHint);
        this._showBanner(ev.title, ev.detail, 'snag', 1750);
        if (ev.voice) this.audio.speak(ev.voice, { priority: true });
      }
    });
  }

  _toggleRpsRun() {
    if (this.rpsEngine.running) {
      this.rpsEngine.stop();
      this._renderRpsUI();
    } else {
      const events = this.rpsEngine.start();
      this._processRpsEvents(events);
      this._renderRpsUI();
    }
  }

  _triggerRpsFlash(isAccent) {
    if (!this.rpsEngine.flashEnabled) return;
    this.rpsStage.classList.remove('is-beat-flash', 'is-beat-flash-soft');
    void this.rpsStage.offsetWidth;
    this.rpsStage.classList.add(isAccent ? 'is-beat-flash' : 'is-beat-flash-soft');
    if (isAccent) {
      this.rpsCardEl.classList.add('is-pop');
    }
    if (this.rpsFlashTimer) clearTimeout(this.rpsFlashTimer);
    this.rpsFlashTimer = setTimeout(() => {
      this.rpsStage.classList.remove('is-beat-flash', 'is-beat-flash-soft');
      this.rpsCardEl.classList.remove('is-pop');
    }, 150);
  }

  _processRpsEvents(events) {
    events.forEach((ev) => {
      if (ev.type === 'rps_beat') {
        this.audio.playBeat(ev.isAccent);
        this._triggerRpsFlash(ev.isAccent);
        if (ev.changed) {
          this.audio.speak(ev.choice.name, { priority: true });
          this._checkSpecialMilestones('rps', ev.changeCount, [5, 15, 30]);
        }
        this._renderRpsUI();
      } else if (ev.type === 'rps_finish') {
        this.audio.playSessionFinish();
        this.audio.speak(`완료! 총 ${ev.changeCount}번 바꿨어요. 정말 잘했어요!`, { priority: true });
        this._renderRpsUI();
        this.rpsStatusTextEl.textContent = `🎉 끝! 총 ${ev.changeCount}번 가위바위보 뛰기 완료!`;
      }
    });
  }

  _renderRpsUI() {
    const eng = this.rpsEngine;
    const choice = RPS_CHOICES[eng.currentChoice] || RPS_CHOICES.rock;
    const nextChoice = RPS_CHOICES[eng.nextChoice] || RPS_CHOICES.scissors;

    this.rpsTimeEl.textContent = eng.durationSec > 0 ? formatClock(eng.remainingSec) : '자유';
    this.rpsCountEl.textContent = String(eng.changeCount);
    this.rpsNextPreviewEl.textContent = `${nextChoice.emoji} ${nextChoice.name}`;

    this.rpsCardEl.classList.remove('is-scissors', 'is-rock', 'is-paper');
    this.rpsCardEl.classList.add(choice.colorClass);
    this.rpsEmojiEl.textContent = choice.emoji;
    this.rpsNameEl.textContent = choice.name;
    this.rpsFootSvgEl.innerHTML = RPS_FOOT_SVGS[choice.id] || '';
    this.rpsFootTitleEl.textContent = choice.footTitle;
    this.rpsFootDescEl.textContent = choice.footDesc;

    const cfg = eng.getSpeedConfig();
    const dots = this.rpsBeatDotsEl.querySelectorAll('.beat-dot');
    dots.forEach((dot, i) => {
      const active = eng.running && eng.beatInCycle === i + 1;
      dot.classList.toggle('is-active', active);
    });

    this.btnRpsToggle.textContent = eng.running ? '⏹ 정지' : '▶ 시작하기';
    this.btnRpsToggle.classList.toggle('is-start', !eng.running);
    this.btnRpsToggle.classList.toggle('is-stop', eng.running);

    if (eng.running) {
      this.rpsStatusTextEl.textContent = `${cfg.label} (${cfg.bpm} BPM) · 박자 ${eng.beatInCycle}/${cfg.beatsPerChange}`;
    } else if (eng.durationSec > 0 && eng.remainingSec <= 0) {
      this.rpsStatusTextEl.textContent = `🎉 시간 종료! 총 ${eng.changeCount}회 완료!`;
    } else {
      this.rpsStatusTextEl.textContent = '시작하기(또는 Space)를 누르면 박자에 맞춰 바뀌어요!';
    }
  }

  _toggleMusicRun() {
    if (this.musicEngine.running) {
      this.musicEngine.stop();
      this._renderMusicUI();
    } else {
      const events = this.musicEngine.start();
      this._processMusicEvents(events);
      this._renderMusicUI();
      this._renderMusicCatalog();
    }
  }

  _triggerMusicFlash(isDownbeat) {
    if (!this.musicEngine.flashEnabled) return;
    this.musicStage.classList.remove('is-beat-flash', 'is-beat-flash-soft');
    void this.musicStage.offsetWidth;
    this.musicStage.classList.add(isDownbeat ? 'is-beat-flash' : 'is-beat-flash-soft');
    if (isDownbeat) {
      this.musicStepCardEl.classList.add('is-pop');
    }
    if (this.musicFlashTimer) clearTimeout(this.musicFlashTimer);
    this.musicFlashTimer = setTimeout(() => {
      this.musicStage.classList.remove('is-beat-flash', 'is-beat-flash-soft');
      this.musicStepCardEl.classList.remove('is-pop');
    }, 150);
  }

  _processMusicEvents(events) {
    events.forEach((ev) => {
      if (ev.type === 'music_beat') {
        const beatIdx0 = ev.beatInStep - 1;
        this.audio.playMusicBeat(beatIdx0, ev.beatsPerStep);
        this._triggerMusicFlash(ev.beatInStep === 1);
        if (ev.stepChanged) {
          this.audio.speak(ev.step.name, { priority: true });
          this._checkSpecialMilestones('music', ev.completedSteps, [3, 8, 16]);
          this._renderMusicCatalog();
        }
        this._renderMusicUI();
      } else if (ev.type === 'music_finish') {
        this.audio.playSessionFinish();
        this.audio.speak(`음악줄넘기 연습 완료! ${ev.completedSteps}개 스텝을 멋지게 뛰었어요!`, {
          priority: true,
        });
        this._renderMusicUI();
        this.musicStatusTextEl.textContent = `🎉 연습 완료! 총 ${ev.completedSteps}개 스텝을 완주했어요!`;
      }
    });
  }

  _renderMusicUI() {
    const eng = this.musicEngine;
    const step = eng.getCurrentStep();
    const nextStep = eng.getNextStep();
    const diffMeta = DIFFICULTY_META[step.difficulty] || DIFFICULTY_META.beginner;
    const speedCfg = eng.getSpeedConfig();

    this.musicTimeEl.textContent = eng.durationSec > 0 ? formatClock(eng.remainingSec) : '자유';
    this.musicCompletedEl.textContent = String(eng.completedSteps);
    this.musicBpmBadgeEl.textContent = String(speedCfg.bpm);
    this.musicNextPreviewEl.textContent = `${nextStep.emoji} ${nextStep.name}`;

    this.musicStepDiffEl.textContent = diffMeta.label;
    this.musicStepDiffEl.className = `diff-badge ${diffMeta.badgeClass}`;
    this.musicStepBeatLabelEl.textContent = eng.running
      ? `${eng.beatInStep} / ${eng.beatsPerStep} 박자`
      : `${eng.beatsPerStep}박자 전환 준비`;

    this.musicStepEmojiEl.textContent = step.emoji;
    this.musicStepNameEl.textContent = step.name;
    this.musicStepDescEl.textContent = step.shortDesc;
    this.musicStepTipEl.textContent = `💡 ${step.tip}`;

    // Rebuild beat dots if count changed
    if (this.musicBeatDotsEl.children.length !== eng.beatsPerStep) {
      this.musicBeatDotsEl.innerHTML = '';
      for (let i = 1; i <= eng.beatsPerStep; i += 1) {
        const dot = document.createElement('span');
        dot.className = `beat-dot ${i === 1 ? 'is-accent' : ''}`;
        dot.textContent = String(i);
        this.musicBeatDotsEl.appendChild(dot);
      }
    }
    Array.from(this.musicBeatDotsEl.children).forEach((dot, idx) => {
      dot.classList.toggle('is-active', eng.running && eng.beatInStep === idx + 1);
    });

    this.btnMusicToggle.textContent = eng.running ? '⏹ 정지' : '▶ 음악 연습 시작';
    this.btnMusicToggle.classList.toggle('is-start', !eng.running);
    this.btnMusicToggle.classList.toggle('is-stop', eng.running);

    if (eng.running) {
      this.musicStatusTextEl.textContent = `${speedCfg.label} · ${eng.beatsPerStep}박자마다 다음 스텝으로 바뀌어요`;
    } else if (eng.durationSec > 0 && eng.remainingSec <= 0) {
      this.musicStatusTextEl.textContent = `🎉 시간 종료! 총 ${eng.completedSteps}개 스텝 완료!`;
    } else {
      this.musicStatusTextEl.textContent = '시작하기(또는 Space)를 누르면 음악 박자에 맞춰 스텝이 바뀌어요!';
    }
  }

  _renderMusicCatalog() {
    const filter = this.musicEngine.difficultyFilter;
    const currentStepId = this.musicEngine.getCurrentStep()?.id;
    const steps =
      filter === 'all' ? MUSIC_STEPS : MUSIC_STEPS.filter((s) => s.difficulty === filter);

    this.musicStepGridEl.innerHTML = '';
    steps.forEach((step) => {
      const diff = DIFFICULTY_META[step.difficulty] || DIFFICULTY_META.beginner;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `step-card ${step.id === currentStepId ? 'is-current' : ''}`;
      card.dataset.stepId = step.id;
      card.innerHTML = `
        <div class="step-card-top">
          <span class="step-card-title"><span>${step.emoji}</span><span>${step.name}</span></span>
          <span class="diff-badge ${diff.badgeClass}">${diff.label}</span>
        </div>
        <p class="step-card-desc">${step.shortDesc}</p>
      `;
      card.addEventListener('click', () => {
        this.audio.unlock();
        this.musicEngine.selectStepById(step.id);
        this._renderMusicUI();
        this._renderMusicCatalog();
      });
      this.musicStepGridEl.appendChild(card);
    });
  }

  _checkSpecialMilestones(mode, count, thresholds) {
    const arr = this.stamps[mode];
    if (!arr) return;
    let newlyEarned = false;
    thresholds.forEach((th, idx) => {
      if (!arr[idx] && count >= th) {
        arr[idx] = true;
        newlyEarned = true;
      }
    });
    if (newlyEarned) {
      this._saveStamps();
      this._renderStamps();
      this.audio.playMilestone();
    }
  }

  _loop(nowMs) {
    const dtSec = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;

    if (this.activeMode === 'rps') {
      if (this.rpsEngine.running) {
        const events = this.rpsEngine.step(dtSec);
        this._processRpsEvents(events);
        if (this.rpsEngine.durationSec > 0) {
          this.rpsTimeEl.textContent = formatClock(this.rpsEngine.remainingSec);
        }
      }
      this.rafId = requestAnimationFrame((ts) => this._loop(ts));
      return;
    }

    if (this.activeMode === 'music') {
      if (this.musicEngine.running) {
        const events = this.musicEngine.step(dtSec);
        this._processMusicEvents(events);
        if (this.musicEngine.durationSec > 0) {
          this.musicTimeEl.textContent = formatClock(this.musicEngine.remainingSec);
        }
      }
      this.rafId = requestAnimationFrame((ts) => this._loop(ts));
      return;
    }

    let pose = null;
    if (this.inputMode === 'camera') {
      const detected = this.poseTracker.detect(this.videoEl, nowMs);
      if (detected) {
        this._cachedCameraPose = detected;
      }
      pose = this._cachedCameraPose || this.poseTracker._emptyState('waiting', nowMs);
    } else {
      pose = this.simulator.update(dtSec, nowMs, this.physics.running && this.physics.state === 'spinning');
    }

    if (this.hasStarted) {
      const events = this.physics.step(dtSec, nowMs, pose);
      this._processEvents(events, pose);
    }

    this.renderer.updateEffects(dtSec);
    this.renderer.render({
      inputMode: this.inputMode,
      pose,
      physics: this.physics,
      timeMs: nowMs,
    });
    this._updateMonitorUI(pose);

    this.rafId = requestAnimationFrame((ts) => this._loop(ts));
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new JumpRopeApp();
});
