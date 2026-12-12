import { useEffect, useRef, useState } from 'react';
import { audio, audioDebugEnabled, type AudioDebugSnapshot } from '../game/audio.ts';

/** Visible only for `?audiodebug=1`, so a phone screenshot can show why sound died. */
export function AudioDebug() {
  const enabled = audioDebugEnabled(window.location.search);
  const [snap, setSnap] = useState<AudioDebugSnapshot | null>(null);
  const [clock, setClock] = useState('…');
  const previous = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const tick = () => {
      const next = audio.debugSnapshot();
      const seen = previous.current;
      if (next.advancing || (seen != null && next.currentTime > seen)) setClock('advancing');
      else if (seen != null) setClock('stuck');
      previous.current = next.currentTime;
      setSnap(next);
    };
    tick();
    const id = window.setInterval(tick, 300);
    return () => window.clearInterval(id);
  }, [enabled]);

  if (!enabled || !snap) return null;
  return (
    <aside className="audio-debug" data-testid="audio-debug">
      <div>state: {snap.state}</div>
      <div>clock: {clock} ({snap.currentTime.toFixed(2)}s)</div>
      <div>resume: {snap.lastResume}</div>
    </aside>
  );
}
