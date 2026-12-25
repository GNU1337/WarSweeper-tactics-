class ChiptuneAudio {
  private ctx: AudioContext | null = null;
  private muted = false;

  setMuted(muted: boolean) {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  unlock() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'square',
    gainLevel = 0.045,
    slideTo?: number,
    delay = 0
  ) {
    if (this.muted) return;
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + duration);
    }
    gain.gain.setValueAtTime(gainLevel, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  playDig() {
    this.tone(175, 0.07, 'triangle', 0.06, 85);
  }

  playFlag() {
    this.tone(520, 0.055, 'square', 0.032, 690);
  }

  playBuild() {
    this.tone(190, 0.07, 'square', 0.04, 120);
    this.tone(330, 0.09, 'square', 0.04, 420, 0.065);
  }

  playCoin() {
    this.tone(740, 0.06, 'square', 0.035);
    this.tone(1040, 0.11, 'square', 0.035, undefined, 0.055);
  }

  playHit() {
    this.tone(150, 0.06, 'sawtooth', 0.035, 65);
  }

  playArrow() {
    this.tone(680, 0.05, 'triangle', 0.025, 290);
  }

  playUpgrade() {
    this.tone(392, 0.07, 'square', 0.04);
    this.tone(523, 0.07, 'square', 0.04, undefined, 0.07);
    this.tone(659, 0.13, 'square', 0.045, undefined, 0.14);
  }

  playDragonWarning() {
    this.tone(155, 0.22, 'sawtooth', 0.065, 110);
    this.tone(130, 0.3, 'sawtooth', 0.065, 82, 0.22);
  }

  playWeather() {
    this.tone(330, 0.09, 'sine', 0.03, 440);
  }

  playVictory() {
    this.tone(523, 0.1, 'square', 0.045);
    this.tone(659, 0.1, 'square', 0.045, undefined, 0.1);
    this.tone(784, 0.12, 'square', 0.045, undefined, 0.2);
    this.tone(1046, 0.28, 'square', 0.05, undefined, 0.32);
  }

  playDefeat() {
    this.tone(294, 0.16, 'sawtooth', 0.045, 240);
    this.tone(220, 0.2, 'sawtooth', 0.045, 175, 0.16);
    this.tone(146, 0.36, 'sawtooth', 0.05, 80, 0.36);
  }
}

export const soundFX = new ChiptuneAudio();
