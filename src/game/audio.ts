const MELODY = [392, 440, 494, 392, 587, 494, 440, 330, 392, 440, 494, 587, 494, 392, 349, 330];

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private muted = false;
  private ducked = false;
  private bgmOn = false;
  private nextTime = 0;
  private noteIndex = 0;
  private timer = 0;
  private unlockBound = false;

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyGain();
    if (muted) this.stopBgm();
    else if (this.ctx) this.startBgm();
  }

  /** Unmute from a user gesture and play a short chime so sound is obviously back. */
  unmuteAndChime(): void {
    this.muted = false;
    this.ensure();
    this.playSilentUnlock();
    this.applyGain();
    this.chime();
    this.startBgm();
  }

  duck(on: boolean): void {
    this.ducked = on;
    this.applyGain();
  }

  unlock(): void {
    this.ensure();
    if (!this.muted) this.startBgm();
  }

  tap(): void {
    this.noise(0.05, 980, 0.22);
    this.tone(186, 0.07, 'sine', 0.07);
  }

  deny(): void {
    this.tone(140, 0.08, 'square', 0.03);
  }

  clear(combo = 1): void {
    const base = 523.25 * 2 ** (Math.min(combo, 6) / 12);
    [0, 4, 7].forEach((semi, index) => {
      this.tone(base * 2 ** (semi / 12), 0.16, 'triangle', 0.07, index * 0.055);
    });
  }

  swoosh(): void {
    const ctx = this.ensure();
    if (!ctx || !this.master || this.muted) return;
    const duration = 0.22;
    const sampleCount = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.7;
    const gain = ctx.createGain();
    gain.gain.value = 0.12;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    const t = ctx.currentTime;
    filter.frequency.setValueAtTime(420, t);
    filter.frequency.exponentialRampToValueAtTime(2200, t + duration);
    gain.gain.setValueAtTime(0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + duration);
    source.start(t);
    source.stop(t + duration);
  }

  fail(): void {
    this.slide(280, 70, 0.42, 'sawtooth', 0.05);
    this.tone(98, 0.28, 'square', 0.03, 0.05);
  }

  stageClear(): void {
    [523, 659, 784].forEach((freq, index) => this.tone(freq, 0.18, 'triangle', 0.07, index * 0.08));
  }

  victory(): void {
    [523, 659, 784, 1046].forEach((freq, index) => this.tone(freq, 0.26, 'triangle', 0.08, index * 0.11));
    this.tone(1318, 0.3, 'sine', 0.04, 0.46);
  }

  private ensure(): AudioContext {
    if (!this.ctx) {
      const ctx = new AudioContext();
      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.9;
      master.connect(ctx.destination);
      this.ctx = ctx;
      this.master = master;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
    return this.ctx;
  }

  /** iOS Safari only unlocks Web Audio from a gesture, and resume() must not be gated. */
  installGlobalUnlock(): void {
    if (this.unlockBound || typeof window === 'undefined') return;
    this.unlockBound = true;
    const events = ['touchend', 'click', 'pointerup', 'keydown'] as const;
    const onUnlock = () => {
      const ctx = this.ensure();
      this.playSilentUnlock();
      const detach = () => {
        if (ctx.state !== 'running') return;
        for (const name of events) window.removeEventListener(name, onUnlock);
      };
      if (ctx.state === 'suspended') void ctx.resume().then(detach).catch(() => undefined);
      else detach();
    };
    for (const name of events) window.addEventListener(name, onUnlock);
  }

  private playSilentUnlock(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    try {
      source.start();
    } catch {
      /* A second start on the same node is ignored. */
    }
  }

  chime(): void {
    const wasMuted = this.muted;
    this.muted = false;
    this.tone(523.25, 0.08, 'triangle', 0.08);
    this.tone(659.25, 0.12, 'triangle', 0.07, 0.09);
    this.muted = wasMuted;
  }

  private applyGain(): void {
    if (!this.ctx || !this.master) return;
    const target = this.muted ? 0 : this.ducked ? 0.05 : 0.9;
    this.master.gain.setTargetAtTime(target, this.ctx.currentTime, 0.03);
  }

  private tone(freq: number, duration: number, type: OscillatorType, amount: number, delay = 0): void {
    const ctx = this.ensure();
    if (!this.master || this.muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.value = amount;
    osc.connect(gain);
    gain.connect(this.master);
    const start = ctx.currentTime + delay;
    gain.gain.setValueAtTime(amount, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  private slide(from: number, to: number, duration: number, type: OscillatorType, amount: number): void {
    const ctx = this.ensure();
    if (!this.master || this.muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    gain.gain.value = amount;
    osc.connect(gain);
    gain.connect(this.master);
    const start = ctx.currentTime;
    osc.frequency.setValueAtTime(from, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, to), start + duration);
    gain.gain.setValueAtTime(amount, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  private noise(duration: number, freq: number, amount: number): void {
    const ctx = this.ensure();
    if (!this.master || this.muted) return;
    const sampleCount = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount) ** 1.4;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 0.9;
    const gain = ctx.createGain();
    gain.gain.value = amount;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start();
    source.stop(ctx.currentTime + duration);
  }

  private startBgm(): void {
    if (this.bgmOn || this.muted || !this.ctx) return;
    this.bgmOn = true;
    this.nextTime = this.ctx.currentTime + 0.05;
    this.pump();
  }

  private stopBgm(): void {
    this.bgmOn = false;
    window.clearTimeout(this.timer);
  }

  private pump = (): void => {
    if (!this.bgmOn || !this.ctx || !this.master) return;
    const horizon = this.ctx.currentTime + 0.45;
    while (this.nextTime < horizon) {
      this.tone(MELODY[this.noteIndex % MELODY.length], 0.18, 'triangle', 0.035, Math.max(0, this.nextTime - this.ctx.currentTime));
      this.noteIndex += 1;
      this.nextTime += 0.26;
    }
    this.timer = window.setTimeout(this.pump, 120);
  };
}

export const audio = new AudioEngine();
