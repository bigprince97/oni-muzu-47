import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { jstDateString } from '../../shared/jst.ts';
import { formatDateLabel, getLang, translate, useI18n } from '../i18n.ts';
import { prefectureById } from '../../shared/prefectures.ts';
import { postRun } from '../game/api.ts';
import { addTilesCleared, markNoReviveClear } from '../game/achievements.ts';
import { liveRewardedAdsEnabled, requestRewardedAd } from '../game/ads.ts';
import { STAGE2_SAVE_VERSION, clearStage2Save, writeStage2Save, type Stage2Save } from '../game/checkpoint.ts';
import { MATCH_SHAKE_MS, pulseMatchHaptic, shouldShake, tileShakePx, trayShakePx } from '../game/match-shake.ts';
import { CLEAR_TOTAL_MS, arrangeTray, ghostsForMatch, visibleGhosts, type TrayGhost } from '../game/tray-clear.ts';
import {
  FLY_MS,
  clearDelayForFly,
  destinationSlot,
  flyMotion,
  prefersReducedMotion,
  visibleFlies,
  type FlyRect,
  type TileFly,
} from '../game/tile-fly.ts';
import { audio } from '../game/audio.ts';
import { TileGlyph, iconName } from '../game/icons.tsx';
import { generateStage1, generateStage2 } from '../game/level.ts';
import {
  createGame,
  isBlocked,
  outcome,
  returnHolding,
  shuffleBoard,
  tilesRemaining,
  undoMove,
  yankThree,
  pickTile,
  revive,
  type GameState,
  type StepResult,
  type TrayItem,
} from '../game/logic.ts';
import { buildShareText, buildTweetIntent, copyText, formatClock } from '../game/share.ts';
import { Board } from './Board.tsx';
import { LangButton } from './LangButton.tsx';
import { MuteButton } from './MuteButton.tsx';
import { AdOverlay, ResultModal } from './Overlays.tsx';

function readRect(element: Element | null): FlyRect | null {
  if (!element) return null;
  const rect = element.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
}

function FlyLayer({ flies }: { flies: readonly TileFly[] }) {
  const started = useRef(new Set<string>());

  useLayoutEffect(() => {
    for (const fly of flies) {
      if (started.current.has(fly.id)) continue;
      const node = document.querySelector<HTMLElement>(`[data-fly-id="${fly.id}"]`);
      if (!node) continue;
      const target = fly.holdId
        ? document.getElementById(fly.holdId)
        : document.querySelector<HTMLElement>(`[data-slot="${fly.slot}"]`);
      const dest = readRect(target);
      if (!dest || fly.from.width <= 0) continue;
      started.current.add(fly.id);
      const motion = flyMotion(fly.from, dest);
      node.animate(motion.keyframes, { duration: motion.duration, fill: motion.fill });
    }
  }, [flies]);

  if (flies.length === 0 || typeof document === 'undefined') return null;
  return createPortal(
    <div className="fly-layer" data-testid="fly-layer">
      {flies.map((fly) => (
        <div
          key={fly.id}
          className="fly-tile"
          data-testid="fly-tile"
          data-fly-id={fly.id}
          data-type={fly.type}
          style={{
            width: fly.from.width,
            height: fly.from.height,
            transform: `translate3d(${fly.from.left}px, ${fly.from.top}px, 0) scale(1)`,
          }}
        >
          <TileGlyph type={fly.type} />
        </div>
      ))}
    </div>,
    document.body,
  );
}

function TraySlots({
  tray,
  ghosts,
  slotMemory,
  hiddenUids,
}: {
  tray: readonly TrayItem[];
  ghosts: readonly TrayGhost[];
  slotMemory: { current: Map<string, number> };
  hiddenUids: ReadonlySet<string>;
}) {
  const positions = useRef(new Map<string, DOMRect>());
  const arranged = arrangeTray(tray, ghosts, Date.now(), slotMemory.current);
  slotMemory.current = arranged.slotOf;
  const bySlot = new Map<number, TrayItem>();
  for (const item of tray) {
    const slot = arranged.slotOf.get(item.uid);
    if (slot != null) bySlot.set(slot, item);
  }
  const ghostBySlot = new Map<number, TrayGhost>();
  for (const ghost of visibleGhosts(ghosts, Date.now())) ghostBySlot.set(ghost.slot, ghost);
  const layoutKey = [...arranged.slotOf.entries()].map(([uid, slot]) => `${uid}:${slot}`).join('|');

  useLayoutEffect(() => {
    const nodes = document.querySelectorAll<HTMLElement>('[data-tray-uid]');
    const next = new Map<string, DOMRect>();
    nodes.forEach((node) => {
      const uid = node.dataset.trayUid;
      if (!uid) return;
      const rect = node.getBoundingClientRect();
      const prev = positions.current.get(uid);
      if (prev) {
        const dx = prev.left - rect.left;
        const dy = prev.top - rect.top;
        if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
          node.animate(
            [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }],
            { duration: 90, easing: 'ease-out' },
          );
        }
      }
      next.set(uid, rect);
    });
    positions.current = next;
  }, [layoutKey]);

  return (
    <div className="tray" data-testid="tray" data-clearing-count={ghostBySlot.size}>
      {Array.from({ length: 7 }, (_, index) => {
        const item = bySlot.get(index);
        const ghost = ghostBySlot.get(index);
        return (
          <div key={index} className={`slot ${index === 6 && tray.length === 6 ? 'last-chance' : ''}`} data-slot={index}>
            {item ? (
              <div
                className={`tray-tile${hiddenUids.has(item.uid) ? ' in-flight' : ''}`}
                data-tray-uid={item.uid}
                data-type={item.type}
              >
                <TileGlyph type={item.type} />
              </div>
            ) : null}
            {ghost ? (
              <div className={`tray-ghost-anchor ${arranged.raised.has(ghost.uid) ? 'raised' : ''}`}>
                <div
                  className={`tray-ghost-shake${ghost.shakePx ? ' match-shake' : ''}`}
                  style={
                    ghost.shakePx
                      ? {
                          animationDelay: `${ghost.delayMs ?? 0}ms`,
                          ['--shake' as string]: `${ghost.shakePx}px`,
                          ['--shake-ms' as string]: `${MATCH_SHAKE_MS}ms`,
                        }
                      : undefined
                  }
                >
                  <div
                    className={`tray-ghost${hiddenUids.has(ghost.uid) ? ' inbound' : ''}`}
                    data-testid="tray-ghost"
                    data-type={ghost.type}
                    data-slot={ghost.slot}
                    style={{
                      ['--clear-ms' as string]: `${CLEAR_TOTAL_MS}ms`,
                      ['--clear-delay' as string]: `${ghost.delayMs ?? 0}ms`,
                    }}
                  >
                    <TileGlyph type={ghost.type} />
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

type Phase = 'play' | 'stage1clear' | 'win' | 'over' | 'ad';
type Bit = { id: number; x: number; y: number; dx: number; dy: number; color: string };

function gameFromSave(save: Stage2Save): GameState {
  return {
    stage: 2,
    tiles: save.tiles.map((tile) => ({ ...tile })),
    tray: save.tray.map((item) => ({ ...item })),
    holding: save.holding.map((item) => ({ ...item })),
    powers: { ...save.powers },
    reviveAvailable: save.reviveAvailable,
    undoSnapshot: null,
    moves: save.moves,
    recordHistory: true,
  };
}

function bumpAttempt(): number {
  const next = Number(sessionStorage.getItem('om47_attempts') || '0') + 1;
  sessionStorage.setItem('om47_attempts', String(next));
  return next;
}

export function GameScreen({
  playerId,
  prefectureId,
  muted,
  streamer,
  onToggleMute,
  onExit,
  onToast,
  onOpenRanking,
  resume = null,
}: {
  playerId: string;
  prefectureId: string;
  muted: boolean;
  streamer: boolean;
  onToggleMute: () => void;
  onExit: () => void;
  onToast: (message: string) => void;
  onOpenRanking: () => void;
  resume?: Stage2Save | null;
}) {
  const [game, setGame] = useState<GameState>(() => (resume ? gameFromSave(resume) : createGame(generateStage1(), 1)));
  const [phase, setPhase] = useState<Phase>('play');
  const [runId, setRunId] = useState<string | null>(resume?.runId ?? null);
  const [attempt, setAttempt] = useState(0);
  const [puzzleDate, setPuzzleDate] = useState(resume?.date ?? jstDateString);
  const [startedAt, setStartedAt] = useState(() => (resume ? Date.now() - resume.elapsedMs : Date.now()));
  const [now, setNow] = useState(() => Date.now());
  const [frozen, setFrozen] = useState<number | null>(null);
  const [shakeId, setShakeId] = useState<string | null>(null);
  const [shuffling, setShuffling] = useState(false);
  const [ghosts, setGhosts] = useState<TrayGhost[]>([]);
  const [flies, setFlies] = useState<TileFly[]>([]);
  const [trayThud, setTrayThud] = useState<{ id: number; delay: number; px: number } | null>(null);
  const [floater, setFloater] = useState<{ id: number; text: string } | null>(null);
  const { lang, t } = useI18n();
  const [bits, setBits] = useState<Bit[]>([]);
  const [rate, setRate] = useState<number | null>(null);

  const gameRef = useRef(game);
  const phaseRef = useRef(phase);
  const shufflingRef = useRef(false);
  const runRef = useRef(runId);
  runRef.current = runId;
  const toastRef = useRef(onToast);
  toastRef.current = onToast;
  const startedRef = useRef(startedAt);
  const mounted = useRef(true);
  const comboRef = useRef(0);
  const lastMatchRef = useRef(0);
  const slotMemory = useRef(new Map<string, number>());
  const ghostsRef = useRef<TrayGhost[]>([]);
  const fliesRef = useRef<TileFly[]>([]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      audio.duck(false);
    };
  }, []);

  useEffect(() => {
    if (phase !== 'play') return;
    const timer = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(timer);
  }, [phase, runId]);

  useEffect(() => {
    if (!runId) return;
    let cancel = false;
    void (async () => {
      try {
        const response = await postRun({ playerId, prefectureId, runId, event: 'start' });
        if (cancel) return;
        setRate(response.global.daily.attempts > 0 ? response.global.daily.clearRate : null);
        if (response.reason === 'limit') toastRef.current(translate(getLang(), 'toastLimit'));
      } catch {
        if (!cancel) toastRef.current(translate(getLang(), 'toastOffline'));
      }
    })();
    return () => {
      cancel = true;
    };
  }, [runId, playerId, prefectureId]);

  const elapsed = frozen ?? now - startedAt;
  const prefecture = prefectureById(prefectureId);
  const share = buildShareText({
    prefectureName: prefecture?.name ?? t('prefFallback'),
    won: phase === 'win',
    remaining: tilesRemaining(game),
    elapsedMs: elapsed,
    stage: game.stage,
    clearRate: rate,
    dateLabel: formatDateLabel(lang, puzzleDate),
    lang,
  });
  const tweetUrl = buildTweetIntent(share.text, window.location.origin);

  function spawnBurst(kind: 'match' | 'win') {
    const root = document.getElementById('root')?.getBoundingClientRect();
    const anchor = document.querySelector('[data-testid="tray"]')?.getBoundingClientRect();
    if (!root || !anchor) return;
    const count = kind === 'win' ? 28 : 14;
    const next: Bit[] = Array.from({ length: count }, (_, index) => ({
      id: Date.now() + index,
      x: anchor.left - root.left + Math.random() * anchor.width,
      y: anchor.top - root.top + 12,
      dx: (Math.random() - 0.5) * (kind === 'win' ? 220 : 140),
      dy: -30 - Math.random() * (kind === 'win' ? 160 : 90),
      color: ['#ffd23f', '#e23b2f', '#fff', '#7dce8a', '#ff8a3d', '#7eb6ff'][index % 6],
    }));
    setBits(next);
    window.setTimeout(() => setBits([]), 560);
  }

  async function report(event: 'clear' | 'fail', remaining: number, elapsedMs: number) {
    const id = runRef.current;
    if (!id) return;
    try {
      const response = await postRun({
        playerId,
        prefectureId,
        runId: id,
        event,
        remaining,
        elapsedMs,
      });
      setRate(response.global.daily.attempts > 0 ? response.global.daily.clearRate : null);
    } catch {
      /* The round is still saved locally in the UI. */
    }
  }

  function commit(next: GameState) {
    gameRef.current = next;
    setGame(next);
  }

  function setPhaseNow(next: Phase) {
    phaseRef.current = next;
    setPhase(next);
  }

  function resetMotion() {
    shufflingRef.current = false;
    setGhosts([]);
    ghostsRef.current = [];
    setFlies([]);
    fliesRef.current = [];
    slotMemory.current = new Map();
    setShuffling(false);
    setFloater(null);
  }

  function restartStage1() {
    resetMotion();
    const time = Date.now();
    startedRef.current = time;
    setStartedAt(time);
    setNow(time);
    setFrozen(null);
    commit(createGame(generateStage1(), 1));
    setPhaseNow('play');
    comboRef.current = 0;
  }

  function startStage2() {
    const date = jstDateString();
    let tiles;
    try {
      tiles = generateStage2(date);
    } catch {
      onToast(t('toastGenFail'));
      return;
    }
    resetMotion();
    const time = Date.now();
    startedRef.current = time;
    setStartedAt(time);
    setNow(time);
    setFrozen(null);
    setPuzzleDate(date);
    const id = crypto.randomUUID();
    runRef.current = id;
    setRunId(id);
    setAttempt(bumpAttempt());
    const next = createGame(tiles, 2);
    commit(next);
    setPhaseNow('play');
    comboRef.current = 0;
    lastMatchRef.current = 0;
    remember(next, date);
  }

  function noteClear(step: StepResult) {
    if (step.matched.length === 0) return;
    const now = Date.now();
    const delay = clearDelayForFly(Boolean(step.placed && fliesRef.current.some((fly) => fly.uid === step.placed?.uid)));
    const stamp = Date.now();
    const combo = stamp - lastMatchRef.current < 4500 ? comboRef.current + 1 : 1;
    comboRef.current = combo;
    lastMatchRef.current = stamp;
    const shake = shouldShake(prefersReducedMotion()) ? tileShakePx(combo) : 0;
    if (shake > 0) {
      const thud = { id: stamp, delay, px: trayShakePx(combo) };
      setTrayThud(thud);
      window.setTimeout(() => {
        if (!mounted.current) return;
        setTrayThud((current) => (current?.id === stamp ? null : current));
      }, delay + MATCH_SHAKE_MS);
    }
    const buzz = () => {
      if (!mounted.current) return;
      pulseMatchHaptic(combo);
    };
    if (delay > 0) window.setTimeout(buzz, delay);
    else buzz();
    const born = ghostsForMatch(step.presentationTray, step.matched, ghostsRef.current, slotMemory.current, now).map(
      (ghost) => ({ ...ghost, startedAt: now + delay, delayMs: delay, shakePx: shake || undefined }),
    );
    const nextGhosts = [...visibleGhosts(ghostsRef.current, now), ...born];
    ghostsRef.current = nextGhosts;
    setGhosts(nextGhosts);
    window.setTimeout(() => {
      if (!mounted.current) return;
      setGhosts((prev) => {
        const alive = visibleGhosts(prev, Date.now());
        ghostsRef.current = alive;
        return alive;
      });
    }, CLEAR_TOTAL_MS + delay);
    setFloater({ id: stamp, text: combo >= 2 ? t('combo', { n: combo }) : t('matched') });
    audio.clear(combo);
    spawnBurst('match');
    addTilesCleared(step.matched.length);
  }

  function remember(state: GameState, date = puzzleDate) {
    if (state.stage !== 2 || !runRef.current) return;
    const today = jstDateString();
    if (date !== today || outcome(state) !== 'playing') {
      clearStage2Save(localStorage);
      return;
    }
    writeStage2Save(
      localStorage,
      {
        version: STAGE2_SAVE_VERSION,
        date,
        runId: runRef.current,
        tiles: state.tiles,
        tray: state.tray,
        holding: state.holding,
        powers: state.powers,
        reviveAvailable: state.reviveAvailable,
        moves: state.moves,
        elapsedMs: Math.max(0, Date.now() - startedRef.current),
      },
      today,
    );
  }

  function settle(step: StepResult) {
    const result = outcome(step.state);
    if (result === 'playing') return;
    const spent = Date.now() - startedRef.current;
    setFrozen(spent);
    if (result === 'win') {
      if (step.state.stage === 1) {
        audio.stageClear();
        setPhaseNow('stage1clear');
      } else {
        if (step.state.reviveAvailable) markNoReviveClear();
        audio.victory();
        spawnBurst('win');
        setPhaseNow('win');
        clearStage2Save(localStorage);
        void report('clear', 0, spent);
      }
      return;
    }
    audio.fail();
    setPhaseNow('over');
    if (step.state.stage === 2) {
      clearStage2Save(localStorage);
      void report('fail', tilesRemaining(step.state), spent);
    }
  }

  function rememberFlies(born: TileFly[]) {
    if (born.length === 0) return;
    const now = born[0]?.startedAt ?? Date.now();
    const next = [...visibleFlies(fliesRef.current, now), ...born];
    fliesRef.current = next;
    setFlies(next);
    window.setTimeout(() => {
      if (!mounted.current) return;
      setFlies((prev) => {
        const alive = visibleFlies(prev, Date.now());
        fliesRef.current = alive;
        return alive;
      });
    }, FLY_MS);
  }

  function launchFly(fly: TileFly | null) {
    if (!fly || prefersReducedMotion()) return;
    rememberFlies([fly]);
  }

  /** Logical tray drops a finished triple before the next tap is applied. */
  function applyStep(step: StepResult, from: FlyRect | null) {
    const placed = step.placed;
    const slot = placed
      ? destinationSlot(step.presentationTray, placed.uid, ghostsRef.current, slotMemory.current, Date.now())
      : 0;
    commit(step.state);
    audio.tap();
    if (placed) navigator.vibrate?.(12);
    if (placed && from) {
      launchFly({
        id: placed.uid,
        uid: placed.uid,
        type: placed.type,
        from,
        slot,
        holdId: null,
        startedAt: Date.now(),
      });
    }
    noteClear(step);
    settle(step);
    if (outcome(step.state) === 'playing') remember(step.state);
  }

  function onPick(id: string) {
    if (phaseRef.current !== 'play' || shufflingRef.current) return;
    const current = gameRef.current;
    const tile = current.tiles.find((entry) => entry.id === id);
    if (!tile || tile.removed) return;
    if (isBlocked(tile, current.tiles)) {
      audio.deny();
      setShakeId(id);
      window.setTimeout(() => setShakeId((currentId) => (currentId === id ? null : currentId)), 220);
      return;
    }
    const from = readRect(document.getElementById(`tile-${id}`));
    const step = pickTile(current, id);
    if (step.error) return;
    applyStep(step, from);
  }

  function onHolding(uid: string) {
    if (phaseRef.current !== 'play' || shufflingRef.current) return;
    const from = readRect(document.getElementById(`hold-${uid}`));
    const step = returnHolding(gameRef.current, uid);
    if (step.error) return;
    applyStep(step, from);
  }

  function launchTowardHold(items: readonly TrayItem[], froms: readonly (FlyRect | null)[]) {
    if (prefersReducedMotion()) return;
    const now = Date.now();
    const born: TileFly[] = [];
    items.forEach((item, index) => {
      const from = froms[index];
      if (!from) return;
      born.push({
        id: `${item.uid}-hold-${now}`,
        uid: item.uid,
        type: item.type,
        from,
        slot: null,
        holdId: `hold-${item.uid}`,
        startedAt: now,
      });
    });
    rememberFlies(born);
  }

  function onYank() {
    if (phaseRef.current !== 'play' || shufflingRef.current) return;
    if (gameRef.current.stage === 1) return onToast(t('toastStage2'));
    if (!gameRef.current.powers.yank) return onToast(t('toastYankUsed'));
    const step = yankThree(gameRef.current);
    if (step.error === 'empty') return onToast(t('toastTrayEmpty'));
    const moving = gameRef.current.tray.slice(0, 3);
    const froms = moving.map((item) => readRect(document.querySelector(`[data-tray-uid="${item.uid}"]`)));
    audio.swoosh();
    commit(step.state);
    launchTowardHold(moving, froms);
    remember(step.state);
  }

  function onUndo() {
    if (shufflingRef.current && phaseRef.current === 'play') return;
    if (gameRef.current.stage === 1) return onToast(t('toastStage2'));
    const step = undoMove(gameRef.current);
    if (step.error === 'used') return onToast(t('toastUndoUsed'));
    if (step.error) return onToast(t('toastNoUndo'));
    audio.swoosh();
    ghostsRef.current = [];
    setGhosts([]);
    fliesRef.current = [];
    setFlies([]);
    slotMemory.current = new Map();
    commit(step.state);
    if (phaseRef.current === 'over') {
      setPhaseNow('play');
      setFrozen(null);
    }
    remember(step.state);
  }

  function onShuffle() {
    if (phaseRef.current !== 'play' || shufflingRef.current) return;
    if (gameRef.current.stage === 1) return onToast(t('toastStage2'));
    if (!gameRef.current.powers.shuffle) return onToast(t('toastShuffleUsed'));
    const step = shuffleBoard(gameRef.current);
    if (step.error) return onToast(t('toastNoTiles'));
    shufflingRef.current = true;
    setShuffling(true);
    audio.swoosh();
    commit(step.state);
    remember(step.state);
    window.setTimeout(() => {
      shufflingRef.current = false;
      if (mounted.current) setShuffling(false);
    }, 480);
  }

  function grantRevive() {
    const step = revive(gameRef.current);
    if (step.error) {
      setPhaseNow('over');
      onToast(t('toastNoRevive'));
      return;
    }
    const moving = gameRef.current.tray.slice(0, 3);
    const froms = moving.map((item) => readRect(document.querySelector(`[data-tray-uid="${item.uid}"]`)));
    audio.swoosh();
    commit(step.state);
    launchTowardHold(moving, froms);
    setPhaseNow('play');
    setFrozen(null);
    remember(step.state);
  }

  function onRevive() {
    if (!gameRef.current.reviveAvailable || phaseRef.current !== 'over') return;
    if (liveRewardedAdsEnabled()) {
      void requestRewardedAd().then((rewarded) => {
        if (!mounted.current) return;
        if (!rewarded) {
          setPhaseNow('over');
          return;
        }
        grantRevive();
      });
      return;
    }
    audio.duck(true);
    setPhaseNow('ad');
  }

  async function onAdFinished() {
    try {
      const rewarded = await requestRewardedAd();
      if (!rewarded) {
        setPhaseNow('over');
        return;
      }
      grantRevive();
    } finally {
      audio.duck(false);
    }
  }

  async function onCopy() {
    const ok = await copyText(share.text);
    onToast(ok ? t('toastCopied') : t('toastCopyFail'));
  }

  const powersLocked = game.stage === 1;
  const rateLabel = rate == null ? t('measuring') : `${(rate * 100).toFixed(1)}%`;
  const detail =
    phase === 'win'
      ? t('detailWin', { name: prefecture?.name ?? '', time: formatClock(elapsed) })
      : phase === 'stage1clear'
        ? t('detailStage1')
        : t('detailLose', { name: prefecture?.name ?? '', n: tilesRemaining(game) });

  return (
    <section className="screen game" data-testid="game-screen" data-phase={phase}>
      <div className="game-top">
        <button type="button" className="text-btn" onClick={onExit}>
          {t('quit')}
        </button>
        <div className={`stage-pill ${game.stage === 1 ? 'easy' : ''}`} data-testid="stage-label">
          <em>{game.stage === 1 ? t('stage1') : t('stage2')}</em>
          <span>{game.stage === 1 ? t('tutorial') : formatDateLabel(lang, puzzleDate)}</span>
        </div>
        <div className="top-cluster">
          <LangButton />
          <MuteButton muted={muted} onClick={onToggleMute} />
        </div>
      </div>
      {streamer && game.stage === 2 ? (
        <div className="rec-bar" data-testid="streamer-hud">
          <span className="rec-dot">REC</span>
          <span>{t('recAttempt', { n: attempt })}</span>
          <span>{formatClock(elapsed)}</span>
          <span>{t('remaining', { n: tilesRemaining(game) })}</span>
        </div>
      ) : (
        <div className="status-row">
          <span>{formatClock(elapsed)}</span>
          <span>{t('remaining', { n: tilesRemaining(game) })}</span>
        </div>
      )}
      <p className="coach">
        {game.stage === 1
          ? game.moves === 0
            ? t('coachTap')
            : t('coachMatch')
          : game.moves === 0
            ? t('coachBlocked')
            : t('coachStacks')}
      </p>
      <Board
        tiles={game.tiles}
        shuffling={shuffling}
        hint={game.stage === 1 && game.moves === 0}
        shakeId={shakeId}
        onPick={onPick}
      />
      <div className="holding">
        <span className="holding-label">{t('holding')}</span>
        <div className="holding-row">
          {game.holding.length === 0 ? <span className="hold-empty">{t('holdEmpty')}</span> : null}
          {game.holding.map((item) => (
            <button
              key={item.uid}
              id={`hold-${item.uid}`}
              type="button"
              className={`hold-tile${flies.some((fly) => fly.uid === item.uid) ? ' in-flight' : ''}`}
              aria-label={t('holdBack', { name: iconName(item.type, lang) })}
              onPointerDown={(event: PointerEvent<HTMLButtonElement>) => {
                if (event.pointerType === 'mouse' && event.button !== 0) return;
                onHolding(item.uid);
              }}
            >
              <TileGlyph type={item.type} />
            </button>
          ))}
        </div>
      </div>
      <div
        className={`tray-wrap ${game.tray.length >= 6 ? 'danger' : ''} ${trayThud ? 'match-shake' : ''}`}
        style={
          trayThud
            ? {
                animationDelay: `${trayThud.delay}ms`,
                ['--shake' as string]: `${trayThud.px}px`,
                ['--shake-ms' as string]: `${MATCH_SHAKE_MS}ms`,
              }
            : undefined
        }
      >
        {floater ? (
          <div key={floater.id} className="combo-pop">
            {floater.text}
          </div>
        ) : null}
        <TraySlots
          tray={game.tray}
          ghosts={ghosts}
          slotMemory={slotMemory}
          hiddenUids={new Set(flies.map((fly) => fly.uid))}
        />
      </div>
      <div className="powers">
        <button type="button" className={`power yank ${powersLocked || !game.powers.yank ? 'used' : ''}`} data-testid="power-yank" onClick={onYank}>
          {t('powerYank')}
          <small>{t('powerYankSub')}</small>
        </button>
        <button type="button" className={`power undo ${powersLocked || !game.powers.undo ? 'used' : ''}`} data-testid="power-undo" onClick={onUndo}>
          {t('powerUndo')}
          <small>{t('powerUndoSub')}</small>
        </button>
        <button
          type="button"
          className={`power shuffle ${powersLocked || !game.powers.shuffle ? 'used' : ''}`}
          data-testid="power-shuffle"
          onClick={onShuffle}
        >
          {t('powerShuffle')}
          <small>{t('powerShuffleSub')}</small>
        </button>
      </div>
      {phase === 'stage1clear' || phase === 'win' || phase === 'over' ? (
        <ResultModal
          mode={phase === 'stage1clear' ? 'stage1' : phase === 'win' ? 'win' : 'lose'}
          title={phase === 'stage1clear' ? t('stage1Title') : share.title}
          detail={detail}
          rateLabel={rateLabel}
          tweetUrl={tweetUrl}
          canRevive={game.reviveAvailable}
          canUndo={game.powers.undo && Boolean(game.undoSnapshot)}
          onContinue={startStage2}
          onRevive={onRevive}
          onUndo={onUndo}
          onRetry={game.stage === 1 ? restartStage1 : startStage2}
          onCopy={() => void onCopy()}
          onRanking={onOpenRanking}
          onHome={onExit}
        />
      ) : null}
      {phase === 'ad' ? <AdOverlay onComplete={() => void onAdFinished()} /> : null}
      <FlyLayer flies={flies} />
      <div className="bits">
        {bits.map((bit) => (
          <span
            key={bit.id}
            className="bit"
            style={{
              left: bit.x,
              top: bit.y,
              background: bit.color,
              ['--dx' as string]: `${bit.dx}px`,
              ['--dy' as string]: `${bit.dy}px`,
            }}
          />
        ))}
      </div>
    </section>
  );
}
