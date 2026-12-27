import { MUSIC_STEPS } from '../data/musicSteps.js';

export const MUSIC_SPEEDS = {
  slow: { id: 'slow', label: '느리게 (96 BPM)', bpm: 96 },
  normal: { id: 'normal', label: '보통 (116 BPM)', bpm: 116 },
  fast: { id: 'fast', label: '빠르게 (136 BPM)', bpm: 136 },
};

export class MusicStepEngine {
  constructor() {
    this.speedKey = 'normal';
    this.difficultyFilter = 'all'; // 'all' | 'beginner' | 'intermediate' | 'advanced'
    this.beatsPerStep = 8; // 4 or 8
    this.durationSec = 60; // 60, 120, or 0 (unlimited)
    this.flashEnabled = true;

    this.running = false;
    this.remainingSec = this.durationSec;
    this.beatAccumulator = 0;
    this.beatInStep = 0; // 1..beatsPerStep
    this.totalBeats = 0;
    this.completedSteps = 0;

    this.currentIndex = 0;
  }

  getFilteredSteps() {
    if (this.difficultyFilter === 'all') {
      return MUSIC_STEPS;
    }
    const filtered = MUSIC_STEPS.filter((s) => s.difficulty === this.difficultyFilter);
    return filtered.length > 0 ? filtered : MUSIC_STEPS;
  }

  getCurrentStep() {
    const list = this.getFilteredSteps();
    return list[this.currentIndex % list.length];
  }

  getNextStep() {
    const list = this.getFilteredSteps();
    return list[(this.currentIndex + 1) % list.length];
  }

  getSpeedConfig() {
    return MUSIC_SPEEDS[this.speedKey] || MUSIC_SPEEDS.normal;
  }

  getBeatIntervalSec() {
    return 60 / this.getSpeedConfig().bpm;
  }

  setSpeed(speedKey) {
    if (MUSIC_SPEEDS[speedKey]) {
      this.speedKey = speedKey;
    }
  }

  setDifficultyFilter(filter) {
    this.difficultyFilter = filter;
    this.currentIndex = 0;
    this.beatInStep = 0;
  }

  setBeatsPerStep(beats) {
    this.beatsPerStep = beats === 4 ? 4 : 8;
    if (this.beatInStep > this.beatsPerStep) {
      this.beatInStep = 1;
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

  selectStepById(stepId) {
    const list = this.getFilteredSteps();
    const idx = list.findIndex((s) => s.id === stepId);
    if (idx >= 0) {
      this.currentIndex = idx;
      this.beatInStep = this.running ? 1 : 0;
      this.beatAccumulator = 0;
      return true;
    }
    // If step is outside current filter, reset filter to 'all' and select it
    const allIdx = MUSIC_STEPS.findIndex((s) => s.id === stepId);
    if (allIdx >= 0) {
      this.difficultyFilter = 'all';
      this.currentIndex = allIdx;
      this.beatInStep = this.running ? 1 : 0;
      this.beatAccumulator = 0;
      return true;
    }
    return false;
  }

  start() {
    if (this.durationSec > 0 && this.remainingSec <= 0) {
      this.reset();
    }
    this.running = true;
    this.beatAccumulator = 0;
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
    this.beatAccumulator = 0;
    this.beatInStep = 0;
    this.totalBeats = 0;
    this.completedSteps = 0;
    this.currentIndex = 0;
  }

  step(dtSec) {
    const events = [];
    if (!this.running) return events;

    const dt = Math.min(0.1, Math.max(0, dtSec));
    if (this.durationSec > 0) {
      this.remainingSec = Math.max(0, this.remainingSec - dt);
      if (this.remainingSec <= 0) {
        this.running = false;
        events.push({
          type: 'music_finish',
          completedSteps: this.completedSteps,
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
    this.totalBeats += 1;
    let stepChanged = false;

    if (isInitial || this.beatInStep === 0) {
      this.beatInStep = 1;
      stepChanged = true;
    } else if (this.beatInStep >= this.beatsPerStep) {
      this.beatInStep = 1;
      this.currentIndex = (this.currentIndex + 1) % this.getFilteredSteps().length;
      this.completedSteps += 1;
      stepChanged = true;
    } else {
      this.beatInStep += 1;
    }

    events.push({
      type: 'music_beat',
      beatInStep: this.beatInStep,
      beatsPerStep: this.beatsPerStep,
      stepChanged,
      step: this.getCurrentStep(),
      nextStep: this.getNextStep(),
      completedSteps: this.completedSteps,
      totalBeats: this.totalBeats,
    });
  }
}
