import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AUDIO_WATCH_MS,
  AudioEngine,
  audioDebugEnabled,
  contextNeedsRebuild,
  contextNeedsResume,
  realignSchedule,
  requestPlaybackSession,
  shouldRebuildAfterWatch,
} from '../src/game/audio.ts';

type FakeCtx = AudioContext & {
  resumeCalls: number;
  createdGains: { gain: { value: number } }[];
  starts: number;
};

function writable(ctx: FakeCtx): { state: string; currentTime: number; resumeCalls: number } {
  return ctx as unknown as { state: string; currentTime: number; resumeCalls: number };
}

function fakeContext(state = 'suspended'): FakeCtx {
  const ctx = {
    state,
    currentTime: 0,
    sampleRate: 44100,
    destination: {},
    resumeCalls: 0,
    starts: 0,
    createdGains: [] as { gain: { value: number } }[],
    onstatechange: null as (() => void) | null,
    resume() {
      ctx.resumeCalls += 1;
      if (ctx.state === 'closed') return Promise.reject(new Error('closed'));
      ctx.state = 'running';
      ctx.onstatechange?.();
      return Promise.resolve();
    },
    createGain() {
      const gain = {
        value: 1,
        setTargetAtTime(value: number) {
          gain.value = value;
        },
        setValueAtTime(value: number) {
          gain.value = value;
        },
        exponentialRampToValueAtTime() {},
      };
      const node = { gain, connect() {} };
      ctx.createdGains.push(node);
      return node;
    },
    createOscillator() {
      return {
        type: 'sine',
        frequency: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {},
        start() {
          ctx.starts += 1;
        },
        stop() {},
      };
    },
    createBuffer() {
      return { getChannelData: () => new Float32Array(8) };
    },
    createBufferSource() {
      return {
        buffer: null,
        connect() {},
        start() {
          ctx.starts += 1;
        },
        stop() {},
      };
    },
    createBiquadFilter() {
      return {
        type: 'bandpass',
        frequency: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        Q: { value: 1 },
        connect() {},
      };
    },
  };
  return ctx as unknown as FakeCtx;
}

test('an interrupted context is resumed, and a closed one is rebuilt', async () => {
  assert.equal(contextNeedsResume('interrupted'), true);
  assert.equal(contextNeedsResume('suspended'), true);
  assert.equal(contextNeedsResume('running'), false);
  assert.equal(contextNeedsRebuild('closed'), true);

  const first = fakeContext('interrupted');
  const second = fakeContext('suspended');
  const contexts = [first, second];
  let built = 0;
  const engine = new AudioEngine(() => contexts[built++] as AudioContext);

  await engine.unlock();
  assert.ok(first.resumeCalls >= 1);
  assert.equal(first.state, 'running');

  writable(first).state = 'interrupted';
  writable(first).resumeCalls = 0;
  await engine.unlock();
  assert.ok(first.resumeCalls >= 1);
  assert.equal(first.state, 'running');
  assert.equal(built, 1);

  writable(first).state = 'closed';
  await engine.tap();
  await engine.unlock();
  assert.equal(built, 2);
  assert.equal(second.state, 'running');
  assert.ok(second.resumeCalls >= 1);
  assert.notEqual(second.createdGains[0]?.gain.value, 0);
});

test('foreground return realigns BGM instead of flushing the missed notes', async () => {
  const ctx = fakeContext();
  const engine = new AudioEngine(() => ctx as AudioContext);
  engine.setMuted(false);
  await engine.unlock();
  const scheduled = ctx.starts;
  assert.ok(scheduled > 0 && scheduled < 8);

  writable(ctx).currentTime = 40;
  writable(ctx).state = 'interrupted';
  await engine.handleForeground();
  const added = ctx.starts - scheduled;
  assert.equal(ctx.state, 'running');
  assert.ok(added > 0 && added < 8, `scheduled ${added} notes after a 40s gap`);
  assert.equal(realignSchedule(0, 40), 40.05);
  assert.equal(realignSchedule(40.1, 40), 40.1);
});

test('gesture listeners stay installed and a hidden interruption waits for a gesture', async () => {
  const ctx = fakeContext();
  const listeners = new Map<string, Array<() => void>>();
  const target = {
    addEventListener(name: string, fn: () => void) {
      const list = listeners.get(name) ?? [];
      list.push(fn);
      listeners.set(name, list);
    },
    removeEventListener(name: string, fn: () => void) {
      listeners.set(name, (listeners.get(name) ?? []).filter((entry) => entry !== fn));
    },
  };
  const previousWindow = globalThis.window;
  const previousDocument = globalThis.document;
  Object.assign(globalThis, {
    window: target,
    document: { visibilityState: 'visible', addEventListener: target.addEventListener, removeEventListener: target.removeEventListener },
  });
  try {
    const engine = new AudioEngine(() => ctx as AudioContext);
    engine.installGlobalUnlock();
    assert.ok((listeners.get('pointerdown') ?? []).length >= 1);
    assert.ok((listeners.get('pageshow') ?? []).length === 1);
    await engine.unlock();
    assert.equal((listeners.get('click') ?? []).length, 1);

    writable(ctx).state = 'interrupted';
    writable(ctx).resumeCalls = 0;
    Object.assign(globalThis.document, { visibilityState: 'hidden' });
    (ctx.onstatechange as (() => void) | null)?.();
    assert.equal(ctx.resumeCalls, 0);

    Object.assign(globalThis.document, { visibilityState: 'visible' });
    listeners.get('visibilitychange')?.[0]?.();
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.ok(ctx.resumeCalls >= 1);
  } finally {
    Object.assign(globalThis, { window: previousWindow, document: previousDocument });
  }
});

test('a gesture calls resume() and a silent buffer before the handler returns', () => {
  const ctx = fakeContext('suspended');
  const engine = new AudioEngine(() => ctx as AudioContext);
  let resumeDuring = 0;
  let startsDuring = 0;
  const gesture = () => {
    engine.tap();
    resumeDuring = ctx.resumeCalls;
    startsDuring = ctx.starts;
  };
  gesture();
  assert.ok(resumeDuring >= 1, 'resume() must run on the gesture stack, not in a microtask');
  assert.ok(startsDuring >= 1, 'a silent buffer must start in the same gesture');
  assert.equal(shouldRebuildAfterWatch('running', 1, 1), true);
  assert.equal(shouldRebuildAfterWatch('running', 1, 1.4), false);
  assert.equal(shouldRebuildAfterWatch('interrupted', 1, 2), true);
  assert.equal(audioDebugEnabled(''), false);
  assert.equal(audioDebugEnabled('?audiodebug=1'), true);
  assert.equal(audioDebugEnabled('?audiodebug=0'), false);
});

test('a running clock that does not advance is rebuilt on the next gesture', async () => {
  const frozen = fakeContext('running');
  const fresh = fakeContext('suspended');
  const contexts = [frozen, fresh];
  let built = 0;
  const engine = new AudioEngine(() => contexts[built++] as AudioContext);
  await engine.unlock();
  assert.equal(built, 1);
  assert.equal(frozen.state, 'running');
  await new Promise((resolve) => setTimeout(resolve, AUDIO_WATCH_MS + 40));
  assert.equal(built, 1, 'the dead context waits for the next gesture');
  await engine.unlock();
  assert.equal(built, 2);
  assert.equal(fresh.state, 'running');
  assert.equal(engine.debugSnapshot().lastResume, 'rebuilt');
  const afterRecover = fresh.starts;
  assert.ok(afterRecover > 1, 'BGM is playing on the new context');
  engine.tap();
  assert.ok(fresh.starts > afterRecover, 'the next effect plays after the rebuild');
});

test('a cue that starts while resume is still pending leaves BGM and the next cue audible', async () => {
  const ctx = fakeContext('suspended');
  const gate: { open: (() => void) | null } = { open: null };
  ctx.resume = () => {
    ctx.resumeCalls += 1;
    return new Promise<void>((resolve) => {
      gate.open = () => {
        writable(ctx).state = 'running';
        resolve();
      };
    });
  };
  const engine = new AudioEngine(() => ctx as AudioContext);
  let calls = 0;
  const gesture = () => {
    engine.tap();
    calls = ctx.resumeCalls;
  };
  gesture();
  assert.equal(calls, 1);
  assert.ok(ctx.starts >= 1);
  const during = ctx.starts;
  gate.open?.();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(ctx.state, 'running');
  assert.ok(ctx.starts > during, 'BGM continues once resume settles');
  const after = ctx.starts;
  engine.tap();
  assert.ok(ctx.starts > after, 'the next effect plays');
});

test('playback audio session is requested when the platform has one', () => {
  const session = { type: 'auto' };
  requestPlaybackSession({ audioSession: session });
  assert.equal(session.type, 'playback');
  assert.doesNotThrow(() => requestPlaybackSession(undefined));
  assert.doesNotThrow(() =>
    requestPlaybackSession({
      get audioSession(): { type: string } {
        throw new Error('unsupported');
      },
    }),
  );
});
