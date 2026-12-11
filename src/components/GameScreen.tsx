import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { formatJstDateLabel, jstDateString } from '../../shared/jst.ts';
import { prefectureById } from '../../shared/prefectures.ts';
import { postRun } from '../game/api.ts';
import { addTilesCleared, markNoReviveClear } from '../game/achievements.ts';
import { liveRewardedAdsEnabled, requestRewardedAd } from '../game/ads.ts';
import { clearStage2Save, writeStage2Save, type Stage2Save } from '../game/checkpoint.ts';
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
} from '../game/logic.ts';
import { buildShareText, buildTweetIntent, copyText, formatClock } from '../game/share.ts';
import { Board } from './Board.tsx';
import { MuteButton } from './MuteButton.tsx';
import { AdOverlay, ResultModal } from './Overlays.tsx';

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
  const [clearing, setClearing] = useState<Set<string>>(new Set());
  const [floater, setFloater] = useState<{ id: number; text: string } | null>(null);
  const [fly, setFly] = useState<{ uid: string; from: DOMRect } | null>(null);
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
  const positions = useRef(new Map<string, DOMRect>());

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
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
        if (response.reason === 'limit') toastRef.current('今日はたくさん挑戦したね。記録はここまで！');
      } catch {
        if (!cancel) toastRef.current('通信できないけど、プレイはできるよ');
      }
    })();
    return () => {
      cancel = true;
    };
  }, [runId, playerId, prefectureId]);

  useLayoutEffect(() => {
    if (!fly) return;
    const node = document.querySelector<HTMLElement>(`[data-tray-uid="${fly.uid}"]`);
    if (!node) return;
    const to = node.getBoundingClientRect();
    const dx = fly.from.left + fly.from.width / 2 - (to.left + to.width / 2);
    const dy = fly.from.top + fly.from.height / 2 - (to.top + to.height / 2);
    const scale = fly.from.width / Math.max(to.width, 1);
    node.animate(
      [
        { transform: `translate(${dx}px, ${dy}px) scale(${scale})` },
        { transform: 'translate(0, 0) scale(1)' },
      ],
      { duration: 260, easing: 'cubic-bezier(.18,.8,.24,1)' },
    );
  }, [fly]);

  useLayoutEffect(() => {
    const nodes = document.querySelectorAll<HTMLElement>('[data-tray-uid]');
    const next = new Map<string, DOMRect>();
    nodes.forEach((node) => {
      const uid = node.dataset.trayUid;
      if (!uid) return;
      const rect = node.getBoundingClientRect();
      const prev = positions.current.get(uid);
      if (prev && fly?.uid !== uid) {
        const dx = prev.left - rect.left;
        const dy = prev.top - rect.top;
        if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
          node.animate(
            [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }],
            { duration: 180, easing: 'cubic-bezier(.2,.8,.2,1)' },
          );
        }
      }
      next.set(uid, rect);
    });
    positions.current = next;
  }, [game.tray, fly]);

  const elapsed = frozen ?? now - startedAt;
  const prefecture = prefectureById(prefectureId);
  const share = buildShareText({
    prefectureName: prefecture?.name ?? '都道府県',
    won: phase === 'win',
    remaining: tilesRemaining(game),
    elapsedMs: elapsed,
    stage: game.stage,
    clearRate: rate,
    dateLabel: formatJstDateLabel(puzzleDate),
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
    setClearing(new Set());
    setFly(null);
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
      onToast('問題の準備に失敗した。もう一回タップして');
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
    const ids = step.matched.map((item) => item.uid);
    setClearing((prev) => {
      const next = new Set(prev);
      for (const id of ids) next.add(id);
      return next;
    });
    window.setTimeout(() => {
      if (!mounted.current) return;
      setClearing((prev) => {
        const next = new Set(prev);
        for (const id of ids) next.delete(id);
        return next;
      });
    }, 280);
    const stamp = Date.now();
    const combo = stamp - lastMatchRef.current < 4500 ? comboRef.current + 1 : 1;
    comboRef.current = combo;
    lastMatchRef.current = stamp;
    setFloater({ id: stamp, text: combo >= 2 ? `コンボ ×${combo}` : '3つ揃った！' });
    audio.clear(combo);
    spawnBurst('match');
    addTilesCleared(step.matched.length);
    navigator.vibrate?.([12, 30, 12]);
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

  /** Logical tray drops a finished triple before the next tap is applied. */
  function applyStep(step: StepResult, from?: DOMRect) {
    commit(step.state);
    audio.tap();
    if (step.placed) navigator.vibrate?.(12);
    if (from && step.placed && step.matched.length === 0) setFly({ uid: step.placed.uid, from });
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
    const from = document.getElementById(`tile-${id}`)?.getBoundingClientRect();
    const step = pickTile(current, id);
    if (step.error) return;
    applyStep(step, from);
  }

  function onHolding(uid: string) {
    if (phaseRef.current !== 'play' || shufflingRef.current) return;
    const from = document.getElementById(`hold-${uid}`)?.getBoundingClientRect();
    const step = returnHolding(gameRef.current, uid);
    if (step.error) return;
    applyStep(step, from);
  }

  function onYank() {
    if (phaseRef.current !== 'play' || shufflingRef.current) return;
    if (gameRef.current.stage === 1) return onToast('第2ステージで使えるよ');
    if (!gameRef.current.powers.yank) return onToast('3枚退避はもう使ったよ');
    const step = yankThree(gameRef.current);
    if (step.error === 'empty') return onToast('トレイが空だよ');
    audio.swoosh();
    commit(step.state);
    remember(step.state);
  }

  function onUndo() {
    if (shufflingRef.current && phaseRef.current === 'play') return;
    if (gameRef.current.stage === 1) return onToast('第2ステージで使えるよ');
    const step = undoMove(gameRef.current);
    if (step.error === 'used') return onToast('1手戻すはもう使ったよ');
    if (step.error) return onToast('戻せる手がまだないよ');
    audio.swoosh();
    setClearing(new Set());
    commit(step.state);
    if (phaseRef.current === 'over') {
      setPhaseNow('play');
      setFrozen(null);
    }
    remember(step.state);
  }

  function onShuffle() {
    if (phaseRef.current !== 'play' || shufflingRef.current) return;
    if (gameRef.current.stage === 1) return onToast('第2ステージで使えるよ');
    if (!gameRef.current.powers.shuffle) return onToast('シャッフルはもう使ったよ');
    const step = shuffleBoard(gameRef.current);
    if (step.error) return onToast('入れ替えるタイルがないよ');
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
      onToast('退避できるタイルがなかった');
      return;
    }
    audio.swoosh();
    commit(step.state);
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
    const rewarded = await requestRewardedAd();
    audio.duck(false);
    if (!rewarded) {
      setPhaseNow('over');
      return;
    }
    grantRevive();
  }

  async function onCopy() {
    const ok = await copyText(share.text);
    onToast(ok ? 'コピーしたよ' : 'コピーできなかった');
  }

  const powersLocked = game.stage === 1;
  const rateLabel = rate == null ? '計測中' : `${(rate * 100).toFixed(1)}%`;
  const detail =
    phase === 'win'
      ? `${prefecture?.name ?? ''} ・ ${formatClock(elapsed)} でクリア`
      : phase === 'stage1clear'
        ? '余裕だった？ 本番はここからだよ。'
        : `${prefecture?.name ?? ''} ・ 残り${tilesRemaining(game)}枚`;

  return (
    <section className="screen game" data-testid="game-screen" data-phase={phase}>
      <div className="game-top">
        <button type="button" className="text-btn" onClick={onExit}>
          やめる
        </button>
        <div className={`stage-pill ${game.stage === 1 ? 'easy' : ''}`} data-testid="stage-label">
          <em>{game.stage === 1 ? '第1ステージ' : '第2ステージ'}</em>
          <span>{game.stage === 1 ? 'チュートリアル' : formatJstDateLabel(puzzleDate)}</span>
        </div>
        <MuteButton muted={muted} onClick={onToggleMute} />
      </div>
      {streamer && game.stage === 2 ? (
        <div className="rec-bar" data-testid="streamer-hud">
          <span className="rec-dot">REC</span>
          <span>挑戦 #{attempt}</span>
          <span>{formatClock(elapsed)}</span>
          <span>残り {tilesRemaining(game)}</span>
        </div>
      ) : (
        <div className="status-row">
          <span>{formatClock(elapsed)}</span>
          <span>残り {tilesRemaining(game)}</span>
        </div>
      )}
      <p className="coach">
        {game.stage === 1
          ? game.moves === 0
            ? '光ってるラーメンを3つタッチしてみて'
            : '同じ絵が3つ揃うと、ポンッと消えるよ'
          : game.moves === 0
            ? '光ってないタイルは、まだ取れないよ'
            : '横と下の山は、一番上だけが見えてる'}
      </p>
      <Board
        tiles={game.tiles}
        shuffling={shuffling}
        hint={game.stage === 1 && game.moves === 0}
        shakeId={shakeId}
        onPick={onPick}
      />
      <div className="holding">
        <span className="holding-label">一時退避</span>
        <div className="holding-row">
          {game.holding.length === 0 ? <span className="hold-empty">空き</span> : null}
          {game.holding.map((item) => (
            <button
              key={item.uid}
              id={`hold-${item.uid}`}
              type="button"
              className="hold-tile"
              aria-label={`${iconName(item.type)}をトレイに戻す`}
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
      <div className={`tray-wrap ${game.tray.length >= 6 ? 'danger' : ''}`}>
        {floater ? (
          <div key={floater.id} className="combo-pop">
            {floater.text}
          </div>
        ) : null}
        <div className="tray" data-testid="tray" data-clearing-count={clearing.size}>
          {Array.from({ length: 7 }, (_, index) => {
            const item = game.tray[index];
            return (
              <div key={item?.uid ?? `empty-${index}`} className={`slot ${index === 6 && game.tray.length === 6 ? 'last-chance' : ''}`} data-slot={index}>
                {item ? (
                  <div
                    className="tray-tile"
                    data-tray-uid={item.uid}
                    data-type={item.type}
                  >
                    <TileGlyph type={item.type} />
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
      <div className="powers">
        <button type="button" className={`power yank ${powersLocked || !game.powers.yank ? 'used' : ''}`} data-testid="power-yank" onClick={onYank}>
          3枚退避
          <small>とりだし</small>
        </button>
        <button type="button" className={`power undo ${powersLocked || !game.powers.undo ? 'used' : ''}`} data-testid="power-undo" onClick={onUndo}>
          1手戻す
          <small>アンドゥ</small>
        </button>
        <button
          type="button"
          className={`power shuffle ${powersLocked || !game.powers.shuffle ? 'used' : ''}`}
          data-testid="power-shuffle"
          onClick={onShuffle}
        >
          シャッフル
          <small>絵柄チェンジ</small>
        </button>
      </div>
      {phase === 'stage1clear' || phase === 'win' || phase === 'over' ? (
        <ResultModal
          mode={phase === 'stage1clear' ? 'stage1' : phase === 'win' ? 'win' : 'lose'}
          title={phase === 'stage1clear' ? 'かんたん過ぎた？' : share.title}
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
