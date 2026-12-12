import { useEffect, useState } from 'react';
import { fetchLeaderboard, type Leaderboard } from '../game/api.ts';
import { ICONS, TileGlyph, DarumaMascot } from '../game/icons.tsx';
import { jstDateString } from '../../shared/jst.ts';
import { prefectureById } from '../../shared/prefectures.ts';
import { formatDateLabel, useI18n } from '../i18n.ts';
import { LangButton } from './LangButton.tsx';
import { LegalFooter } from './LegalPages.tsx';
import { MuteButton } from './MuteButton.tsx';

function rateLabel(attempts: number, clearRate: number, measuring: string): string {
  if (attempts <= 0) return measuring;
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
  const { lang, t } = useI18n();
  const [board, setBoard] = useState<Leaderboard | null>(null);
  const [offline, setOffline] = useState(false);
  const today = formatDateLabel(lang, jstDateString());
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
    ? top.map((row) => t('tickerItem', { rank: row.dailyRank, name: row.short, clears: row.dailyClears })).join('    ·    ')
    : t('tickerEmpty');
  const parade = [...ICONS, ...ICONS];

  return (
    <section className="screen home" data-testid="home-screen">
      <div className="topbar">
        <div className="top-cluster">
          <MuteButton muted={muted} onClick={onToggleMute} />
          <LangButton />
        </div>
        <div className="brand-mini">
          {t('brand')}
          <span>47</span>
        </div>
        <button type="button" className="icon-btn" aria-label={t('rankAria')} data-testid="leaderboard-button" onClick={onRanking}>
          {t('rankShort')}
        </button>
      </div>
      <div className="shop-sign">
        <p className="eyebrow">{t('eyebrow')}</p>
        <h1>{t('gameTitle')}</h1>
        <p className="subhead">{t('subhead')}</p>
        <div className="stamp">
          {t('stampDaily')}
          <br />
          {t('stampUpdate')}
        </div>
      </div>
      <p className="tagline">{t('tagline')}</p>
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
            {t('clearRate')}
          </div>
          <strong data-testid="clear-rate">{offline ? '—' : rateLabel(daily?.attempts ?? 0, daily?.clearRate ?? 0, t('measuring'))}</strong>
          <small>
            {today} ・ {offline ? t('offlinePlay') : t('clearsOf', { clears: daily?.clears ?? 0, attempts: daily?.attempts ?? 0 })}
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
            {t('resume')}
          </button>
          <button type="button" className="choice" data-testid="play-button" onClick={onPlayFresh}>
            {t('restart')}
          </button>
        </>
      ) : (
        <button type="button" className="play-btn" data-testid="play-button" onClick={onPlay}>
          {t('play')}
        </button>
      )}
      <div className="home-actions">
        <button type="button" className="choice" onClick={onRanking}>
          {t('leaderboard')}
        </button>
        <button type="button" className="choice" data-testid="stats-button" onClick={onStats}>
          {t('stats')}
        </button>
      </div>
      <button type="button" className="choice guide" data-testid="guide-button" onClick={onGuide}>
        {t('guideBtn')}
      </button>
      <button type="button" className="pref-chip" onClick={onChangePrefecture}>
        {t('prefChip', { name: mine?.name ?? t('prefFallback') })}
      </button>
      <div className="streamer-row">
        <label className="switch">
          <input
            type="checkbox"
            data-testid="streamer-toggle"
            checked={streamer}
            onChange={onToggleStreamer}
          />
          {t('streamer')}
        </label>
      </div>
      <p className="rules">{t('rules')}</p>
      <LegalFooter onNavigate={onOpenLegal} />
    </section>
  );
}
