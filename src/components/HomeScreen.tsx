import { useEffect, useState } from 'react';
import { fetchLeaderboard, type Leaderboard } from '../game/api.ts';
import { ICONS, TileGlyph, DarumaMascot } from '../game/icons.tsx';
import { formatJstDateLabel, jstDateString } from '../../shared/jst.ts';
import { prefectureById } from '../../shared/prefectures.ts';
import { LegalFooter } from './LegalPages.tsx';
import { MuteButton } from './MuteButton.tsx';

function rateLabel(attempts: number, clearRate: number): string {
  if (attempts <= 0) return '計測中';
  return `${(clearRate * 100).toFixed(1)}%`;
}

export function HomeScreen({
  prefectureId,
  muted,
  streamer,
  refreshToken,
  onToggleMute,
  onToggleStreamer,
  onPlay,
  onRanking,
  onStats,
  onGuide,
  onChangePrefecture,
  onOpenLegal,
  savedRun,
  onResume,
  onPlayFresh,
}: {
  prefectureId: string;
  muted: boolean;
  streamer: boolean;
  refreshToken: number;
  onToggleMute: () => void;
  onToggleStreamer: () => void;
  onPlay: () => void;
  onRanking: () => void;
  onStats: () => void;
  onGuide: () => void;
  onChangePrefecture: () => void;
  onOpenLegal: (path: string) => void;
  savedRun: boolean;
  onResume: () => void;
  onPlayFresh: () => void;
}) {
  const [board, setBoard] = useState<Leaderboard | null>(null);
  const [offline, setOffline] = useState(false);
  const today = formatJstDateLabel(jstDateString());
  const mine = prefectureById(prefectureId);

  useEffect(() => {
    let cancel = false;
    const load = () => {
      fetchLeaderboard()
        .then((next) => {
          if (cancel) return;
          setBoard(next);
          setOffline(false);
        })
        .catch(() => {
          if (!cancel) setOffline(true);
        });
    };
    load();
    const timer = window.setInterval(load, 15000);
    return () => {
      cancel = true;
      window.clearInterval(timer);
    };
  }, [refreshToken]);

  const daily = board?.global.daily;
  const top = (board?.prefectures ?? []).filter((row) => row.dailyClears > 0).slice(0, 5);
  const ticker = top.length
    ? top.map((row) => `${row.dailyRank}位 ${row.short} ${row.dailyClears}クリア`).join('    ·    ')
    : '本日はまだクリアなし。最初の県民、待ってるよ';
  const parade = [...ICONS, ...ICONS];

  return (
    <section className="screen home" data-testid="home-screen">
      <div className="topbar">
        <MuteButton muted={muted} onClick={onToggleMute} />
        <div className="brand-mini">
          鬼ムズ！<span>47</span>
        </div>
        <button type="button" className="icon-btn" aria-label="ランキング" data-testid="leaderboard-button" onClick={onRanking}>
          順位
        </button>
      </div>
      <div className="shop-sign">
        <p className="eyebrow">99%が第2ステージで詰む!?</p>
        <h1>鬼ムズ！</h1>
        <p className="subhead">47都道府県 3マッチ</p>
        <div className="stamp">
          毎日
          <br />
          更新
        </div>
      </div>
      <p className="tagline">毎日更新・都道府県対抗パズル</p>
      <div className="parade" aria-hidden="true">
        <div className="parade-track">
          {parade.map((icon, index) => (
            <span className="parade-tile" key={`${icon.id}-${index}`}>
              <TileGlyph type={index % ICONS.length} />
            </span>
          ))}
        </div>
      </div>
      <div className="hero-row">
        <DarumaMascot />
        <div className="rate-card">
          <div className="rate-label">
            <span className="live-dot" />
            本日のクリア率
          </div>
          <strong data-testid="clear-rate">{offline ? '—' : rateLabel(daily?.attempts ?? 0, daily?.clearRate ?? 0)}</strong>
          <small>
            {today} ・ {offline ? 'オフラインでも遊べるよ' : `${daily?.clears ?? 0}クリア / ${daily?.attempts ?? 0}挑戦`}
          </small>
        </div>
      </div>
      <div className="ticker" data-testid="ticker">
        <div className="ticker-track">
          <span>{ticker}</span>
          <span>{ticker}</span>
        </div>
      </div>
      {savedRun ? (
        <>
          <button type="button" className="play-btn" data-testid="resume-button" onClick={onResume}>
            つづきから遊ぶ
          </button>
          <button type="button" className="choice" data-testid="play-button" onClick={onPlayFresh}>
            最初から挑戦
          </button>
        </>
      ) : (
        <button type="button" className="play-btn" data-testid="play-button" onClick={onPlay}>
          今日の挑戦をはじめる
        </button>
      )}
      <div className="home-actions">
        <button type="button" className="choice" onClick={onRanking}>
          都道府県ランキング
        </button>
        <button type="button" className="choice" data-testid="stats-button" onClick={onStats}>
          戦績・実績
        </button>
      </div>
      <button type="button" className="choice guide" data-testid="guide-button" onClick={onGuide}>
        配信歓迎・収益化OK
      </button>
      <button type="button" className="pref-chip" onClick={onChangePrefecture}>
        {mine?.name ?? '都道府県'}の代表として挑戦中 ▾
      </button>
      <div className="streamer-row">
        <label className="switch">
          <input
            type="checkbox"
            data-testid="streamer-toggle"
            checked={streamer}
            onChange={onToggleStreamer}
          />
          配信モード
        </label>
      </div>
      <p className="rules">上のタイルをどかさないと下は取れない。トレイは7マス、同じ絵が3つで消える。0:00（日本時間）に全国の問題が入れ替わるよ。</p>
      <LegalFooter onNavigate={onOpenLegal} />
    </section>
  );
}
