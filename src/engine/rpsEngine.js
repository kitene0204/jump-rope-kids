export const RPS_CHOICES = {
  scissors: {
    id: 'scissors',
    name: '가위',
    emoji: '✌️',
    footTitle: '발 앞뒤로 벌리기',
    footDesc: '한 발은 앞으로, 다른 발은 뒤로 가위처럼 벌려요!',
    colorClass: 'is-scissors',
  },
  rock: {
    id: 'rock',
    name: '바위',
    emoji: '✊',
    footTitle: '두 발 모으기',
    footDesc: '두 발을 바위처럼 단단하게 딱 모아 뛰어요!',
    colorClass: 'is-rock',
  },
  paper: {
    id: 'paper',
    name: '보',
    emoji: '🖐️',
    footTitle: '두 발 좌우로 벌리기',
    footDesc: '두 발을 양옆으로 활짝 보자기처럼 벌려요!',
    colorClass: 'is-paper',
  },
};

export const RPS_CHOICE_IDS = ['scissors', 'rock', 'paper'];

export const RPS_SPEEDS = {
  slow: { id: 'slow', label: '느리게', bpm: 76, beatsPerChange: 2 },
  normal: { id: 'normal', label: '보통', bpm: 102, beatsPerChange: 2 },
  fast: { id: 'fast', label: '빠르게', bpm: 130, beatsPerChange: 2 },
};

export class RpsJumpEngine {
  constructor() {
    this.speedKey = 'normal';
    this.durationSec = 30; // 30, 60, or 0 (unlimited)
    this.flashEnabled = true;

    this.running = false;
    this.remainingSec = this.durationSec;
    this.elapsedSec = 0;
    this.beatAccumulator = 0;
    this.beatInCycle = 0; // 1..beatsPerChange
    this.totalBeats = 0;
    this.changeCount = 0;

    this.currentChoice = 'rock';
    this.nextChoice = this._pickNextChoice('rock');
  }

  _pickNextChoice(excludeId) {
    const candidates = RPS_CHOICE_IDS.filter((id) => id !== excludeId);
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  getSpeedConfig() {
    return RPS_SPEEDS[this.speedKey] || RPS_SPEEDS.normal;
  }

  getBeatIntervalSec() {
    return 60 / this.getSpeedConfig().bpm;
  }

  setSpeed(speedKey) {
    if (RPS_SPEEDS[speedKey]) {
      this.speedKey = speedKey;
    }
  }

  setDuration(sec) {
    this.durationSec = Number(sec) || 0;
    if (!this.running) {
      this.remainingSec = this.durationSec;
    }
  }

  setFlashEnabled(enabled) {
    this.flashEnabled = Boolean(enabled);
  }

  start() {
    if (this.durationSec > 0 && this.remainingSec <= 0) {
      this.reset();
    }
    this.running = true;
    this.beatAccumulator = 0;
    // Trigger immediate first beat on start
    const events = [];
    this._triggerBeat(events, true);
    return events;
  }

  stop() {
    this.running = false;
  }

  reset() {
    this.running = false;
    this.remainingSec = this.durationSec;
    this.elapsedSec = 0;
    this.beatAccumulator = 0;
    this.beatInCycle = 0;
    this.totalBeats = 0;
    this.changeCount = 0;
    this.currentChoice = RPS_CHOICE_IDS[Math.floor(Math.random() * RPS_CHOICE_IDS.length)];
    this.nextChoice = this._pickNextChoice(this.currentChoice);
  }

  step(dtSec) {
    const events = [];
    if (!this.running) return events;

    const dt = Math.min(0.1, Math.max(0, dtSec));
    this.elapsedSec += dt;

    if (this.durationSec > 0) {
      this.remainingSec = Math.max(0, this.remainingSec - dt);
      if (this.remainingSec <= 0) {
        this.running = false;
        events.push({
          type: 'rps_finish',
          changeCount: this.changeCount,
          totalBeats: this.totalBeats,
        });
        return events;
      }
    }

    const beatInterval = this.getBeatIntervalSec();
    this.beatAccumulator += dt;
    if (this.beatAccumulator >= beatInterval) {
      this.beatAccumulator -= beatInterval;
      this._triggerBeat(events, false);
    }

    return events;
  }

  _triggerBeat(events, isInitial) {
    const cfg = this.getSpeedConfig();
    this.totalBeats += 1;

    if (isInitial || this.beatInCycle >= cfg.beatsPerChange || this.beatInCycle === 0) {
      this.beatInCycle = 1;
      if (!isInitial) {
        this.currentChoice = this.nextChoice;
        this.nextChoice = this._pickNextChoice(this.currentChoice);
      }
      this.changeCount += 1;
      events.push({
        type: 'rps_beat',
        isAccent: true,
        changed: true,
        choice: RPS_CHOICES[this.currentChoice],
        nextChoice: RPS_CHOICES[this.nextChoice],
        beatInCycle: this.beatInCycle,
        beatsPerChange: cfg.beatsPerChange,
        changeCount: this.changeCount,
      });
    } else {
      this.beatInCycle += 1;
      events.push({
        type: 'rps_beat',
        isAccent: false,
        changed: false,
        choice: RPS_CHOICES[this.currentChoice],
        nextChoice: RPS_CHOICES[this.nextChoice],
        beatInCycle: this.beatInCycle,
        beatsPerChange: cfg.beatsPerChange,
        changeCount: this.changeCount,
      });
    }
  }
}
