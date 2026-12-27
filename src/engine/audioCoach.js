export class AudioCoach {
  constructor() {
    this.ctx = null;
    this.sfxEnabled = true;
    this.voiceEnabled = true;
    this.lastSpokenAt = 0;
    this.lastSpokenText = '';
    this.noiseBuffer = null;
  }

  unlock() {
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this.noiseBuffer = this._createNoiseBuffer(0.25);
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    } catch {
      // Ignore Web Audio errors in restricted sandboxes
    }
  }

  _createNoiseBuffer(durationSec) {
    if (!this.ctx) return null;
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  setSfxEnabled(enabled) {
    this.sfxEnabled = Boolean(enabled);
  }

  setVoiceEnabled(enabled) {
    this.voiceEnabled = Boolean(enabled);
    if (!this.voiceEnabled && typeof window !== 'undefined' && window.speechSynthesis) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  playWhoosh(intensity = 1) {
    if (!this.sfxEnabled || !this.ctx || !this.noiseBuffer) return;
    try {
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      const clamped = Math.min(2, Math.max(0.5, intensity));
      filter.frequency.setValueAtTime(340 * clamped, now);
      filter.frequency.exponentialRampToValueAtTime(1150 * clamped, now + 0.08);
      filter.frequency.exponentialRampToValueAtTime(280 * clamped, now + 0.17);
      filter.Q.value = 1.6;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.075 * Math.min(1.4, clamped), now + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(now);
      src.stop(now + 0.19);
    } catch {
      // ignore
    }
  }

  playFloorTap() {
    if (!this.sfxEnabled || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.055);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.065);
    } catch {
      // ignore
    }
  }

  playJump(isHigh = false) {
    if (!this.sfxEnabled || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      const base = isHigh ? 310 : 250;
      const peak = isHigh ? 660 : 480;
      osc.frequency.setValueAtTime(base, now);
      osc.frequency.exponentialRampToValueAtTime(peak, now + (isHigh ? 0.16 : 0.11));

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.075, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + (isHigh ? 0.18 : 0.13));

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.2);
    } catch {
      // ignore
    }
  }

  playSuccess(combo = 1, isPerfect = false, isDouble = false) {
    if (!this.sfxEnabled || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const stepOffset = Math.min(combo - 1, 7) % 8;
      const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];
      const root = scale[stepOffset] || 392.0;
      const notes = isDouble
        ? [root, root * 1.25, root * 1.5, root * 2]
        : isPerfect
          ? [root, root * 1.25, root * 1.5]
          : [root, root * 1.25];

      notes.forEach((freq, idx) => {
        const start = now + idx * 0.045;
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(isPerfect ? 0.11 : 0.085, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);

        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(start);
        osc.stop(start + 0.24);
      });
    } catch {
      // ignore
    }
  }

  playSnag() {
    if (!this.sfxEnabled || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(195, now);
      osc.frequency.exponentialRampToValueAtTime(118, now + 0.14);
      osc.frequency.exponentialRampToValueAtTime(142, now + 0.24);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.28);
    } catch {
      // ignore
    }
  }

  playMilestone() {
    if (!this.sfxEnabled || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const chord = [523.25, 659.25, 783.99, 1046.5];
      chord.forEach((freq, idx) => {
        const start = now + idx * 0.075;
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.12, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.34);

        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(start);
        osc.stop(start + 0.36);
      });
    } catch {
      // ignore
    }
  }

  playBeat(isAccent = false) {
    if (!this.sfxEnabled || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = isAccent ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(isAccent ? 784 : 440, now);
      osc.frequency.exponentialRampToValueAtTime(isAccent ? 587 : 330, now + 0.07);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(isAccent ? 0.16 : 0.085, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.1);
    } catch {
      // ignore
    }
  }

  playMusicBeat(beatIndex = 0, totalBeats = 8) {
    if (!this.sfxEnabled || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const pos = beatIndex % totalBeats;
      const isDownbeat = pos === 0;
      const isCueBeat = pos === totalBeats - 1;

      // Kick drum on even beats
      if (pos % 2 === 0) {
        const kick = this.ctx.createOscillator();
        kick.type = 'sine';
        kick.frequency.setValueAtTime(isDownbeat ? 155 : 132, now);
        kick.frequency.exponentialRampToValueAtTime(48, now + 0.11);

        const kickGain = this.ctx.createGain();
        kickGain.gain.setValueAtTime(isDownbeat ? 0.18 : 0.12, now);
        kickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

        kick.connect(kickGain);
        kickGain.connect(this.ctx.destination);
        kick.start(now);
        kick.stop(now + 0.13);
      }

      // Crisp hi-hat / shaker on odd beats
      if (pos % 2 === 1 && this.noiseBuffer) {
        const hat = this.ctx.createBufferSource();
        hat.buffer = this.noiseBuffer;

        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(4200, now);

        const hatGain = this.ctx.createGain();
        hatGain.gain.setValueAtTime(0.055, now);
        hatGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

        hat.connect(hp);
        hp.connect(hatGain);
        hatGain.connect(this.ctx.destination);
        hat.start(now);
        hat.stop(now + 0.06);
      }

      // Bright marimba/synth melody pulse
      const melody = [523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 659.25, 880.0];
      const noteFreq = melody[pos % melody.length];
      const synth = this.ctx.createOscillator();
      synth.type = isDownbeat || isCueBeat ? 'triangle' : 'sine';
      synth.frequency.setValueAtTime(noteFreq, now);

      const synthGain = this.ctx.createGain();
      synthGain.gain.setValueAtTime(0.001, now);
      synthGain.gain.linearRampToValueAtTime(isDownbeat ? 0.11 : isCueBeat ? 0.095 : 0.06, now + 0.01);
      synthGain.gain.exponentialRampToValueAtTime(0.001, now + (isDownbeat ? 0.18 : 0.12));

      synth.connect(synthGain);
      synthGain.connect(this.ctx.destination);
      synth.start(now);
      synth.stop(now + 0.2);
    } catch {
      // ignore
    }
  }

  playSessionFinish() {
    if (!this.sfxEnabled || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((freq, idx) => {
        const start = now + idx * 0.085;
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.13, start + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.36);

        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(start);
        osc.stop(start + 0.38);
      });
    } catch {
      // ignore
    }
  }

  speak(text, { priority = false } = {}) {
    if (!this.voiceEnabled || !text) return;
    if (typeof window === 'undefined' || !window.speechSynthesis) return;

    const nowMs = performance.now();
    const minInterval = priority ? 900 : 2100;
    if (!priority && nowMs - this.lastSpokenAt < minInterval) return;
    if (text === this.lastSpokenText && nowMs - this.lastSpokenAt < 3200) return;

    try {
      if (priority) {
        window.speechSynthesis.cancel();
      } else if (window.speechSynthesis.speaking) {
        return;
      }

      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'ko-KR';
      utter.rate = 1.05;
      utter.pitch = 1.08;
      utter.volume = 0.92;
      window.speechSynthesis.speak(utter);

      this.lastSpokenAt = nowMs;
      this.lastSpokenText = text;
    } catch {
      // ignore SpeechSynthesis errors
    }
  }
}
