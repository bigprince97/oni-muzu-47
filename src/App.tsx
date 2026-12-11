import { useEffect, useState } from 'react';
import { prefectureById } from '../shared/prefectures.ts';
import { savePlayer } from './game/api.ts';
import { initAds, syncAdSound } from './game/ads.ts';
import { audio } from './game/audio.ts';
import { legalRouteFromPath, type LegalRoute } from './game/legal.ts';
import { GameScreen } from './components/GameScreen.tsx';
import { HomeScreen } from './components/HomeScreen.tsx';
import { LegalPage } from './components/LegalPages.tsx';
import { GuideModal, LeaderboardModal } from './components/Overlays.tsx';
import { PrefecturePicker } from './components/PrefecturePicker.tsx';

type Screen = 'pref' | 'home' | 'game';

function playerId(): string {
  const key = 'om47_player';
  const existing = localStorage.getItem(key);
  if (existing) return existing;
  const created = crypto.randomUUID();
  localStorage.setItem(key, created);
  return created;
}

export function App() {
  const [id] = useState(playerId);
  const [prefectureId, setPrefectureId] = useState(() => localStorage.getItem('om47_pref') ?? '');
  const [screen, setScreen] = useState<Screen>(() => (localStorage.getItem('om47_pref') ? 'home' : 'pref'));
  const [muted, setMuted] = useState(() => localStorage.getItem('om47_mute') === '1');
  const [streamer, setStreamer] = useState(() => localStorage.getItem('om47_streamer') === '1');
  const [ranking, setRanking] = useState(false);
  const [guide, setGuide] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);
  const [legal, setLegal] = useState<LegalRoute | null>(() => legalRouteFromPath(window.location.pathname));

  useEffect(() => {
    audio.setMuted(muted);
    localStorage.setItem('om47_mute', muted ? '1' : '0');
    initAds(muted);
    syncAdSound(muted);
  }, [muted]);

  useEffect(() => {
    const onPop = () => setLegal(legalRouteFromPath(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    const unlock = () => audio.unlock();
    window.addEventListener('pointerdown', unlock);
    return () => window.removeEventListener('pointerdown', unlock);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 1700);
    return () => window.clearTimeout(timer);
  }, [toast]);

  function openLegal(path: string) {
    const route = legalRouteFromPath(path);
    if (!route) return;
    window.history.pushState({ legal: route }, '', path);
    setLegal(route);
  }

  function closeLegal() {
    window.history.pushState({}, '', '/');
    setLegal(null);
  }

  function choosePrefecture(nextId: string) {
    localStorage.setItem('om47_pref', nextId);
    setPrefectureId(nextId);
    setScreen('home');
    const name = prefectureById(nextId)?.name ?? '都道府県';
    setToast(`${name}で登録したよ`);
    void savePlayer(id, nextId).catch(() => undefined);
  }

  if (legal) {
    return <LegalPage route={legal} onHome={closeLegal} />;
  }

  return (
    <>
      {screen === 'pref' ? (
        <PrefecturePicker
          currentId={prefectureId || null}
          onSelect={choosePrefecture}
          onBack={prefectureId ? () => setScreen('home') : undefined}
        />
      ) : null}
      {screen === 'home' ? (
        <HomeScreen
          prefectureId={prefectureId}
          muted={muted}
          streamer={streamer}
          refreshToken={refreshToken}
          onToggleMute={() => setMuted((value) => !value)}
          onToggleStreamer={() => {
            setStreamer((value) => {
              localStorage.setItem('om47_streamer', value ? '0' : '1');
              return !value;
            });
          }}
          onPlay={() => setScreen('game')}
          onRanking={() => setRanking(true)}
          onGuide={() => setGuide(true)}
          onChangePrefecture={() => setScreen('pref')}
          onOpenLegal={openLegal}
        />
      ) : null}
      {screen === 'game' ? (
        <GameScreen
          playerId={id}
          prefectureId={prefectureId}
          muted={muted}
          streamer={streamer}
          onToggleMute={() => setMuted((value) => !value)}
          onExit={() => {
            setScreen('home');
            setRefreshToken((value) => value + 1);
          }}
          onToast={setToast}
          onOpenRanking={() => setRanking(true)}
        />
      ) : null}
      {ranking ? <LeaderboardModal prefectureId={prefectureId} onClose={() => setRanking(false)} /> : null}
      {guide ? <GuideModal onClose={() => setGuide(false)} /> : null}
      {toast ? <div className="toast">{toast}</div> : null}
    </>
  );
}
