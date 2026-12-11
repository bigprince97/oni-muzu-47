import { useEffect, useRef, useState } from 'react';
import type { Leaderboard } from '../game/api.ts';
import { fetchLeaderboard } from '../game/api.ts';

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

  const rows = [...(board?.prefectures ?? [])].sort((a, b) => (scope === 'daily' ? a.dailyRank - b.dailyRank : a.totalRank - b.totalRank));

  return (
    <div className="modal-back" data-testid="leaderboard" role="dialog" aria-modal="true" aria-label="都道府県ランキング">
      <div className="modal-card">
        <p className="kicker">{board ? `${Number(board.date.slice(5, 7))}月${Number(board.date.slice(8, 10))}日の対戦` : 'よみこみ中'}</p>
        <h2>47都道府県ランキング</h2>
        <p className="stat-line">
          本日のクリア率{' '}
          {board ? percent(board.global.daily.clearRate, board.global.daily.attempts) : '…'}
          <small>
            {' '}
            （{board?.global.daily.clears ?? 0}/{board?.global.daily.attempts ?? 0}）
          </small>
        </p>
        <div className="rank-tabs">
          <button type="button" className={scope === 'daily' ? 'on' : ''} onClick={() => setScope('daily')}>
            本日
          </button>
          <button type="button" className={scope === 'total' ? 'on' : ''} onClick={() => setScope('total')}>
            通算
          </button>
        </div>
        {error ? <p>通信できないみたい。ゲームはそのまま遊べるよ。</p> : null}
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
                  {mine ? ' ・あなた' : ''}
                  <br />
                  <small>
                    {clears}クリア / {attempts}挑戦
                  </small>
                </span>
                <strong>{percent(rate, attempts)}</strong>
              </div>
            );
          })}
        </div>
        <button type="button" className="choice" onClick={onClose}>
          とじる
        </button>
      </div>
    </div>
  );
}

export function GuideModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal-back" data-testid="guide-modal" role="dialog" aria-modal="true" aria-label="配信ガイドライン">
      <div className="modal-card guide">
        <p className="kicker">配信者・VTuberのみなさんへ</p>
        <h2>配信歓迎・収益化OK</h2>
        <p>YouTube、Twitch、TikTok、ニコニコ、VTuber配信でのプレイ・実況・切り抜き、ぜんぶ歓迎です。</p>
        <p>スーパーチャット、メンバーシップ、ギフティングなどの収益化もOK。画面にゲームが映っていても大丈夫です。</p>
        <p>できれば概要欄に「鬼ムズ！47都道府県 3マッチ」と入れてもらえると嬉しいです。任意です。</p>
        <p>今日の問題は全国共通なので、解き順を全部ネタバレすると当日の挑戦が少し楽になります。盤面のチラ見せやリアクションはむしろ大歓迎。</p>
        <p>ゲーム本体を有料アプリや広告サイトとして再配布するのはご遠慮ください。本編は全年齢です。</p>
        <button type="button" className="play-btn" onClick={onClose}>
          わかった、配信する！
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

  return (
    <div className="modal-back" data-testid="ad-overlay" role="dialog" aria-modal="true" aria-label="広告サンプル">
      <div className="modal-card ad-card">
        <div className="ad-label">広告サンプル · 報酬枠</div>
        <div className="ad-fake">
          <div>
            <strong>コンビニの新作スイーツ</strong>
            <p>3秒見ると、トレイから3枚退避して再開できるよ。</p>
          </div>
        </div>
        <div className="ad-count">あと {left} 秒</div>
        <div className="ad-bar">
          <span style={{ width: `${((3 - left) / 3) * 100}%` }} />
        </div>
        <p className="fine">ここが広告SDKの差し込み口です。スキップはできません。</p>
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
  return (
    <div className="modal-back" data-testid="result-modal" role="dialog" aria-modal="true">
      <div className="modal-card">
        <p className="kicker">{mode === 'win' ? 'ステージクリア' : mode === 'stage1' ? '第1ステージクリア' : 'ゲームオーバー'}</p>
        <h2 className="roast">{title}</h2>
        <p className="stat-line">{detail}</p>
        <p className="fine">本日のクリア率 {rateLabel}</p>
        <div className="stack-btns">
          {mode === 'stage1' ? (
            <button type="button" className="play-btn" data-testid="continue-stage2" onClick={onContinue}>
              本日の鬼ムズへ進む
            </button>
          ) : null}
          {mode === 'lose' && canRevive ? (
            <button type="button" className="play-btn" data-testid="revive-button" onClick={onRevive}>
              動画を見て復活（広告枠）
            </button>
          ) : null}
          {mode === 'lose' && canUndo ? (
            <button type="button" className="choice" onClick={onUndo}>
              1手戻す
            </button>
          ) : null}
          {mode !== 'stage1' ? (
            <a className="x-btn" data-testid="share-x" href={tweetUrl} target="_blank" rel="noopener noreferrer">
              Xで結果をポスト
            </a>
          ) : null}
          {mode !== 'stage1' ? (
            <button type="button" className="choice" data-testid="retry-button" onClick={onRetry}>
              もう一回挑戦
            </button>
          ) : null}
          {mode !== 'stage1' ? (
            <button type="button" className="ghost-btn" data-testid="copy-share" onClick={onCopy}>
              テキストをコピー
            </button>
          ) : null}
          <button type="button" className="ghost-btn" onClick={onRanking}>
            ランキングを見る
          </button>
          <button type="button" className="text-link" onClick={onHome}>
            ホームへ
          </button>
        </div>
      </div>
    </div>
  );
}
