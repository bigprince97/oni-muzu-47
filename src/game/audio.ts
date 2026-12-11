const MELODY = [392, 440, 494, 392, 587, 494, 440, 330, 392, 440, 494, 587, 494, 392, 349, 330];

const GESTURES = ['touchstart', 'touchend', 'click', 'pointerup', 'keydown', 'pointerdown'] as const;

/** How long after a gesture we wait to see whether the audio clock actually moves. */
export const AUDIO_WATCH_MS = 400;

export type AudioDebugSnapshot = {
  state: string;
  currentTime: number;
  advancing: boolean;
  lastResume: string;
};

export function audioDebugEnabled(search: string): boolean {
  return new URLSearchParams(search).get('audiodebug') === '1';
}

/**
 * A few hundred milliseconds after a gesture, the clock must have moved.
 * `running` with a frozen clock, or any other state, means the context is dead
 * and the next gesture should build a new one.
 */
export function shouldRebuildAfterWatch(state: string, startTime: number, laterTime: number): boolean {
  if (state !== 'running') return true;
  return laterTime <= startTime;
}

type AudioSessionHost = Navigator & { audioSession?: { type: string } };

export function requestPlaybackSession(host: { audioSession?: { type: string } } | null | undefined): void {
  try {
    if (host?.audioSession) host.audioSession.type = 'playback';
  } catch {
    /* audioSession is missing or read-only on older iOS. */
  }
}

function ctxState(ctx: AudioContext): string {
  return ctx.state as string;
}

function schedule(fn: () => void, ms: number): ReturnType<typeof setTimeout> {
  const timer = setTimeout(fn, ms);
  if (typeof timer === 'object' && timer && 'unref' in timer) timer.unref();
  return timer;
}

/** Suspended and iOS `interrupted` both need resume(). Closed contexts must be rebuilt. */
export function contextNeedsResume(state: string): boolean {
  return state === 'suspended' || state === 'interrupted';
}

export function contextNeedsRebuild(state: string): boolean {
  return state === 'closed';
}

/**
 * If the BGM clock fell behind while the page was hidden, jump to "now".
 * Catching up would schedule every skipped note in one burst.
 */
export function realignSchedule(nextTime: number, currentTime: number, lead = 0.05): number {
  if (nextTime < currentTime - 0.3) return currentTime + lead;
  return nextTime;
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private muted = false;
  private ducked = false;
  private bgmOn = false;
  private nextTime = 0;
  private noteIndex = 0;
  private timer: ReturnType<typeof setTimeout> | 0 = 0;
  private unlockBound = false;
  private resumeTask: Promise<void> | null = null;
  private resumeCtx: AudioContext | null = null;
  /** Set inside a gesture so a cue can be scheduled before resume() settles. */
  private resumedThisTurn = false;
  /** `running` whose currentTime is not moving, or a resume that never came back. */
  private stalled = false;
  private rebuiltThisGesture = false;
  private clockAdvanced = false;
  private lastResume = 'none';
  private watchCtx: AudioContext | null = null;
  private watchPending = false;
  private readonly createContext: () => AudioContext;

  constructor(createContext?: () => AudioContext) {
    this.createContext = createContext ?? (() => new AudioContext());
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyGain();
    if (muted) this.stopBgm();
    else if (this.ctx) this.startBgm();
  }

  /** Unmute from a user gesture and play a short chime so sound is obviously back. */
  unmuteAndChime(): void {
    this.muted = false;
    this.prepareGesture();
    this.applyGain();
    this.chime();
    void this.whenResumed().then(() => {
      if (this.muted) return;
      this.realignBgm();
    });
  }

  duck(on: boolean): void {
    this.ducked = on;
    this.applyGain();
  }

  unlock(): Promise<void> {
    this.prepareGesture();
    return this.whenResumed().then(() => {
      if (this.muted || this.stalled) return;
      this.realignBgm();
    });
  }

  debugSnapshot(): AudioDebugSnapshot {
    const ctx = this.ctx;
    return {
      state: ctx ? ctxState(ctx) : 'none',
      currentTime: ctx?.currentTime ?? 0,
      advancing: this.clockAdvanced,
      lastResume: this.lastResume,
    };
  }

  /** Tab/app became visible again, including a back-forward cache restore. */
  handleForeground(): Promise<void> {
    if (this.muted || !this.ctx) return Promise.resolve();
    if (this.stalled) return Promise.resolve();
    return this.resumeSync(false).then(() => {
      if (!this.ctx || this.muted || this.stalled) return;
      if (contextNeedsRebuild(ctxState(this.ctx)) || ctxState(this.ctx) !== 'running') {
        this.stalled = true;
        return;
      }
      this.realignBgm();
      this.armWatchdog();
    });
  }

  tap(): void {
    this.noise(0.05, 980, 0.22, true);
    this.tone(186, 0.07, 'sine', 0.07, 0, true);
  }

  deny(): void {
    this.tone(140, 0.08, 'square', 0.03, 0, true);
  }

  clear(combo = 1): void {
    const base = 523.25 * 2 ** (Math.min(combo, 6) / 12);
    [0, 4, 7].forEach((semi, index) => {
      this.tone(base * 2 ** (semi / 12), 0.16, 'triangle', 0.07, index * 0.055, true);
    });
  }

  swoosh(): void {
    const ctx = this.prepareGesture();
    if (!this.master || !this.audible(ctx, true)) return;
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
    try {
      source.start(t);
      source.stop(t + duration);
    } catch {
      /* A missed cue must not strand the context. The next tap still plays. */
    }
  }

  fail(): void {
    this.slide(280, 70, 0.42, 'sawtooth', 0.05, true);
    this.tone(98, 0.28, 'square', 0.03, 0.05, true);
  }

  stageClear(): void {
    [523, 659, 784].forEach((freq, index) => this.tone(freq, 0.18, 'triangle', 0.07, index * 0.08, true));
  }

  victory(): void {
    [523, 659, 784, 1046].forEach((freq, index) => this.tone(freq, 0.26, 'triangle', 0.08, index * 0.11, true));
    this.tone(1318, 0.3, 'sine', 0.04, 0.46, true);
  }

  private ensure(): AudioContext {
    if (!this.ctx || contextNeedsRebuild(ctxState(this.ctx))) this.rebuild();
    const state = ctxState(this.ctx!);
    if (contextNeedsResume(state)) void this.resumeSync(false);
    return this.ctx!;
  }

  /** Rebuild a dead context, then resume and start a silent buffer before returning. */
  private prepareGesture(): AudioContext {
    this.preferPlaybackSession();
    const dead = !this.ctx || this.stalled || contextNeedsRebuild(ctxState(this.ctx));
    if (dead) {
      this.rebuild();
      this.stalled = false;
      this.rebuiltThisGesture = true;
      this.clockAdvanced = false;
    } else {
      this.rebuiltThisGesture = false;
    }
    this.resumeSync(true);
    this.armWatchdog();
    return this.ctx!;
  }

  private audible(ctx: AudioContext, gesture: boolean): boolean {
    if (!this.master || this.muted || this.stalled) return false;
    if (ctxState(ctx) === 'running') return true;
    if (gesture && this.resumedThisTurn) return true;
    return false;
  }

  private whenResumed(): Promise<void> {
    return this.resumeTask ?? Promise.resolve();
  }

  private rebuild(): AudioContext {
    const keepMusic = this.bgmOn && !this.muted;
    this.bgmOn = false;
    clearTimeout(this.timer);
    if (this.ctx) this.ctx.onstatechange = null;
    const ctx = this.createContext();
    const master = ctx.createGain();
    master.connect(ctx.destination);
    this.ctx = ctx;
    this.master = master;
    this.watchState(ctx);
    this.preferPlaybackSession();
    this.applyGain();
    if (keepMusic) {
      this.bgmOn = true;
      this.nextTime = ctx.currentTime + 0.05;
      if (ctxState(ctx) === 'running') this.pump();
      else this.timer = schedule(this.pump, 200);
    }
    return ctx;
  }

  private watchState(ctx: AudioContext): void {
    ctx.onstatechange = () => {
      if (this.ctx !== ctx) return;
      const state = ctxState(ctx);
      if (contextNeedsRebuild(state)) {
        this.stalled = true;
        return;
      }
      if (!contextNeedsResume(state)) return;
      if (!this.isPageVisible()) return;
      void this.resumeSync(false);
    };
  }

  /**
   * Call `ctx.resume()` on this stack frame. iOS Safari ignores a resume that
   * was pushed onto a microtask, because that is no longer inside the gesture.
   */
  private resumeSync(fromGesture: boolean): Promise<void> {
    if (!this.ctx || contextNeedsRebuild(ctxState(this.ctx))) this.rebuild();
    const ctx = this.ctx;
    if (!ctx) return Promise.resolve();
    if (fromGesture && !this.resumedThisTurn) {
      this.resumedThisTurn = true;
      queueMicrotask(() => {
        this.resumedThisTurn = false;
      });
      this.playSilentUnlock();
    }
    const state = ctxState(ctx);
    if (this.resumeTask && this.resumeCtx === ctx && contextNeedsResume(state)) return this.resumeTask;
    if (!fromGesture && state === 'running') {
      this.lastResume = 'ok';
      return Promise.resolve();
    }
    if (!fromGesture && !contextNeedsResume(state) && state !== 'running') {
      this.failResume();
      return Promise.resolve();
    }
    const rebuilt = this.rebuiltThisGesture;
    let pending: Promise<void>;
    try {
      pending = ctx.resume();
    } catch {
      this.failResume();
      return Promise.resolve();
    }
    this.noteResume(ctx, pending, rebuilt);
    return this.resumeTask ?? Promise.resolve();
  }

  private noteResume(ctx: AudioContext, pending: Promise<void>, rebuilt: boolean): void {
    this.resumeCtx = ctx;
    this.lastResume = 'pending';
    let finish = () => {};
    const tracked = new Promise<void>((resolve) => {
      finish = resolve;
    });
    this.resumeTask = tracked;
    void Promise.resolve(pending)
      .then(() => {
        if (this.ctx !== ctx) return;
        const state = ctxState(ctx);
        if (contextNeedsResume(state) || contextNeedsRebuild(state)) {
          this.failResume();
          return;
        }
        this.lastResume = rebuilt ? 'rebuilt' : 'ok';
        if (!this.muted && !this.stalled) this.realignBgm();
      })
      .catch(() => {
        this.failResume();
      })
      .finally(() => {
        if (this.resumeTask === tracked) this.resumeTask = null;
        finish();
      });
  }

  private failResume(): void {
    this.lastResume = 'failed';
    this.stalled = true;
  }

  /** One check per context. Later taps must not postpone it, or a frozen clock hides behind rapid clicks. */
  private armWatchdog(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    if (this.watchPending && this.watchCtx === ctx) return;
    this.watchCtx = ctx;
    this.watchPending = true;
    const started = ctx.currentTime;
    schedule(() => {
      if (this.watchCtx === ctx) this.watchPending = false;
      if (this.ctx !== ctx) return;
      const state = ctxState(ctx);
      const advanced = ctx.currentTime > started;
      this.clockAdvanced = state === 'running' && advanced;
      if (shouldRebuildAfterWatch(state, started, ctx.currentTime)) this.stalled = true;
      else this.stalled = false;
    }, AUDIO_WATCH_MS);
  }

  /** Keep listening after the first unlock. iOS can interrupt the context again. */
  installGlobalUnlock(): void {
    if (this.unlockBound || typeof window === 'undefined') return;
    this.unlockBound = true;
    this.preferPlaybackSession();
    const onGesture = () => {
      void this.unlock();
    };
    for (const name of GESTURES) window.addEventListener(name, onGesture, true);
    window.addEventListener('pageshow', () => {
      void this.handleForeground();
    });
    window.addEventListener('focus', () => {
      void this.handleForeground();
    });
    document.addEventListener('visibilitychange', () => {
      if (this.isPageVisible()) void this.handleForeground();
    });
  }

  private isPageVisible(): boolean {
    if (typeof document === 'undefined') return true;
    return document.visibilityState !== 'hidden';
  }

  private preferPlaybackSession(): void {
    const nav = typeof navigator === 'undefined' ? undefined : (navigator as AudioSessionHost);
    requestPlaybackSession(nav);
  }

  private playSilentUnlock(): void {
    const ctx = this.ctx;
    if (!ctx || contextNeedsRebuild(ctxState(ctx))) return;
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
    this.tone(523.25, 0.08, 'triangle', 0.08, 0, true);
    this.tone(659.25, 0.12, 'triangle', 0.07, 0.09, true);
    this.muted = wasMuted;
  }

  private applyGain(): void {
    if (!this.ctx || !this.master) return;
    const target = this.muted ? 0 : this.ducked ? 0.05 : 0.9;
    this.master.gain.setTargetAtTime(target, this.ctx.currentTime, 0.03);
  }

  private tone(freq: number, duration: number, type: OscillatorType, amount: number, delay = 0, gesture = false): void {
    const ctx = gesture ? this.prepareGesture() : this.ensure();
    if (!this.master || !this.audible(ctx, gesture)) return;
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
    try {
      osc.start(start);
      osc.stop(start + duration + 0.02);
    } catch {
      /* See swoosh: a missed cue must not strand the context. */
    }
  }

  private slide(from: number, to: number, duration: number, type: OscillatorType, amount: number, gesture = false): void {
    const ctx = gesture ? this.prepareGesture() : this.ensure();
    if (!this.master || !this.audible(ctx, gesture)) return;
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
    try {
      osc.start(start);
      osc.stop(start + duration + 0.02);
    } catch {
      /* See swoosh: a missed cue must not strand the context. */
    }
  }

  private noise(duration: number, freq: number, amount: number, gesture = false): void {
    const ctx = gesture ? this.prepareGesture() : this.ensure();
    if (!this.master || !this.audible(ctx, gesture)) return;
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
    try {
      source.start();
      source.stop(ctx.currentTime + duration);
    } catch {
      /* A missed cue must not strand the context. The next tap still plays. */
    }
  }

  private startBgm(): void {
    if (this.bgmOn || this.muted || !this.ctx || this.stalled) return;
    this.bgmOn = true;
    this.nextTime = this.ctx.currentTime + 0.05;
    this.pump();
  }

  private realignBgm(): void {
    if (!this.ctx || this.muted) return;
    if (ctxState(this.ctx) !== 'running') return;
    if (!this.bgmOn) {
      this.startBgm();
      return;
    }
    clearTimeout(this.timer);
    this.nextTime = realignSchedule(this.nextTime, this.ctx.currentTime);
    this.pump();
  }

  private stopBgm(): void {
    this.bgmOn = false;
    clearTimeout(this.timer);
  }

  private pump = (): void => {
    if (!this.bgmOn || !this.ctx || !this.master) return;
    if (this.stalled || ctxState(this.ctx) !== 'running') {
      if (!this.stalled) void this.resumeSync(false);
      this.timer = schedule(this.pump, 250);
      return;
    }
    this.nextTime = realignSchedule(this.nextTime, this.ctx.currentTime);
    const horizon = this.ctx.currentTime + 0.45;
    while (this.nextTime < horizon) {
      this.tone(MELODY[this.noteIndex % MELODY.length], 0.18, 'triangle', 0.035, Math.max(0, this.nextTime - this.ctx.currentTime));
      this.noteIndex += 1;
      this.nextTime += 0.26;
    }
    this.timer = schedule(this.pump, 120);
  };
}

export const audio = new AudioEngine();
