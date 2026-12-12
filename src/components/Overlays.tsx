import { useEffect, useRef, useState } from 'react';
import type { Leaderboard } from '../game/api.ts';
import { fetchLeaderboard } from '../game/api.ts';
import { isNativeApp } from '../game/platform.ts';
import { useI18n } from '../i18n.ts';

function percent(rate: number, attempts: number): string {
  if (attempts <= 0) return '—';
  return `${(rate * 100).toFixed(1)}%`;
}

export function LeaderboardModal({
  prefectureId,
  onClose,
}: {
  prefectureId: string;
  onClose: () => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const [board, setBoard] = useState<Leaderboard | null>(null);
  const [scope, setScope] = useState<'daily' | 'total'>('daily');
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancel = false;
    fetchLeaderboard()
      .then((next) => {
        if (!cancel) setBoard(next);
      })
      .catch(() => {
        if (!cancel) setError(true);
      });
    return () => {
      cancel = true;
    };
  }, []);

  useEffect(() => {
    const list = listRef.current;
    const row = list?.querySelector<HTMLElement>('[data-mine="1"]');
    if (!list || !row) return;
    list.scrollTop = Math.max(0, row.offsetTop - list.clientHeight / 2 + row.clientHeight / 2);
  }, [board, scope]);

  const { t } = useI18n();
  const rows = [...(board?.prefectures ?? [])].sort((a, b) => (scope === 'daily' ? a.dailyRank - b.dailyRank : a.totalRank - b.totalRank));

  return (
    <div className="modal-back" data-testid="leaderboard" role="dialog" aria-modal="true" aria-label={t('lbAria')}>
      <div className="modal-card">
        <p className="kicker">
          {board ? t('lbMatch', { month: Number(board.date.slice(5, 7)), day: Number(board.date.slice(8, 10)) }) : t('lbLoading')}
        </p>
        <h2>{t('lbTitle')}</h2>
        <p className="stat-line">
          {t('clearRate')}{' '}
          {board ? percent(board.global.daily.clearRate, board.global.daily.attempts) : '…'}
          <small>
            {' '}
            （{board?.global.daily.clears ?? 0}/{board?.global.daily.attempts ?? 0}）
          </small>
        </p>
        <div className="rank-tabs">
          <button type="button" className={scope === 'daily' ? 'on' : ''} onClick={() => setScope('daily')}>
            {t('tabToday')}
          </button>
          <button type="button" className={scope === 'total' ? 'on' : ''} onClick={() => setScope('total')}>
            {t('tabTotal')}
          </button>
        </div>
        {error ? <p>{t('lbOffline')}</p> : null}
        <div className="rank-list" ref={listRef}>
          {rows.map((row) => {
            const mine = row.id === prefectureId;
            const rank = scope === 'daily' ? row.dailyRank : row.totalRank;
            const clears = scope === 'daily' ? row.dailyClears : row.totalClears;
            const attempts = scope === 'daily' ? row.dailyAttempts : row.totalAttempts;
            const rate = scope === 'daily' ? row.dailyClearRate : row.totalClearRate;
            return (
              <div key={row.id} className={`rank-row ${mine ? 'mine' : ''}`} data-mine={mine ? '1' : '0'}>
                <b>{rank}</b>
                <span>
                  {row.short}
                  {mine ? t('lbYou') : ''}
                  <br />
                  <small>{t('clearsOf', { clears, attempts })}</small>
                </span>
                <strong>{percent(rate, attempts)}</strong>
              </div>
            );
          })}
        </div>
        <button type="button" className="choice" onClick={onClose}>
          {t('close')}
        </button>
      </div>
    </div>
  );
}

export function GuideModal({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  return (
    <div className="modal-back" data-testid="guide-modal" role="dialog" aria-modal="true" aria-label={t('guideAria')}>
      <div className="modal-card guide">
        <p className="kicker">{t('guideKicker')}</p>
        <h2>{t('guideTitle')}</h2>
        <p>{t('guideP1')}</p>
        <p>{t('guideP2')}</p>
        <p>{t('guideP3')}</p>
        <p>{t('guideP4')}</p>
        <p>{t('guideP5')}</p>
        <button type="button" className="play-btn" onClick={onClose}>
          {t('guideOk')}
        </button>
      </div>
    </div>
  );
}

export function AdOverlay({ onComplete }: { onComplete: () => void }) {
  const [left, setLeft] = useState(3);
  const done = useRef(false);

  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    const started = Date.now();
    const timer = window.setInterval(() => {
      const elapsed = Date.now() - started;
      const remain = Math.max(0, 3 - Math.floor(elapsed / 1000));
      setLeft(remain);
      if (elapsed >= 3000 && !done.current) {
        done.current = true;
        window.clearInterval(timer);
        onCompleteRef.current();
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, []);

  const { t } = useI18n();
  return (
    <div className="modal-back" data-testid="ad-overlay" role="dialog" aria-modal="true" aria-label={t('adAria')}>
      <div className="modal-card ad-card">
        <div className="ad-label">{t('adLabel')}</div>
        <div className="ad-fake">
          <div>
            <strong>{t('adTitle')}</strong>
            <p>{t('adBody')}</p>
          </div>
        </div>
        <div className="ad-count">{t('adLeft', { n: left })}</div>
        <div className="ad-bar">
          <span style={{ width: `${((3 - left) / 3) * 100}%` }} />
        </div>
        <p className="fine">{t('adFine')}</p>
      </div>
    </div>
  );
}

export function ResultModal({
  mode,
  title,
  detail,
  rateLabel,
  tweetUrl,
  canRevive,
  canUndo,
  onContinue,
  onRevive,
  onUndo,
  onRetry,
  onCopy,
  onRanking,
  onHome,
}: {
  mode: 'stage1' | 'win' | 'lose';
  title: string;
  detail: string;
  rateLabel: string;
  tweetUrl: string;
  canRevive: boolean;
  canUndo: boolean;
  onContinue: () => void;
  onRevive: () => void;
  onUndo: () => void;
  onRetry: () => void;
  onCopy: () => void;
  onRanking: () => void;
  onHome: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className="modal-back" data-testid="result-modal" role="dialog" aria-modal="true">
      <div className="modal-card">
        <p className="kicker">{mode === 'win' ? t('kickerWin') : mode === 'stage1' ? t('kickerStage1') : t('kickerLose')}</p>
        <h2 className="roast">{title}</h2>
        <p className="stat-line">{detail}</p>
        <p className="fine">{t('todayRateLine', { rate: rateLabel })}</p>
        <div className="stack-btns">
          {mode === 'stage1' ? (
            <button type="button" className="play-btn" data-testid="continue-stage2" onClick={onContinue}>
              {t('continueStage2')}
            </button>
          ) : null}
          {mode === 'lose' && canRevive ? (
            <button type="button" className="play-btn" data-testid="revive-button" onClick={onRevive}>
              {t(isNativeApp() ? 'reviveApp' : 'revive')}
            </button>
          ) : null}
          {mode === 'lose' && canUndo ? (
            <button type="button" className="choice" onClick={onUndo}>
              {t('powerUndo')}
            </button>
          ) : null}
          {mode !== 'stage1' ? (
            <a className="x-btn" data-testid="share-x" href={tweetUrl} target="_blank" rel="noopener noreferrer">
              {t('shareX')}
            </a>
          ) : null}
          {mode !== 'stage1' ? (
            <button type="button" className="choice" data-testid="retry-button" onClick={onRetry}>
              {t('retry')}
            </button>
          ) : null}
          {mode !== 'stage1' ? (
            <button type="button" className="ghost-btn" data-testid="copy-share" onClick={onCopy}>
              {t('copyText')}
            </button>
          ) : null}
          <button type="button" className="ghost-btn" onClick={onRanking}>
            {t('seeRanking')}
          </button>
          <button type="button" className="text-link" onClick={onHome}>
            {t('home')}
          </button>
        </div>
      </div>
    </div>
  );
}
