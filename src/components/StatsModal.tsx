import { useEffect, useState } from 'react';
import { fetchPlayerStats, restoreTransfer, type PlayerProfile } from '../game/api.ts';
import { buildAchievements, readLocalProgress } from '../game/achievements.ts';
import { copyText, formatClock } from '../game/share.ts';
import { formatTransferCode } from '../../shared/transfer.ts';
import { prefectureById } from '../../shared/prefectures.ts';
import { useI18n, type MessageKey } from '../i18n.ts';

const BADGE_TEXT: Record<string, { name: MessageKey; detail: MessageKey }> = {
  first: { name: 'badge_first', detail: 'badge_first_d' },
  'first-clear': { name: 'badge_first_clear', detail: 'badge_first_clear_d' },
  streak: { name: 'badge_streak', detail: 'badge_streak_d' },
  speed: { name: 'badge_speed', detail: 'badge_speed_d' },
  grit: { name: 'badge_grit', detail: 'badge_grit_d' },
  clean: { name: 'badge_clean', detail: 'badge_clean_d' },
  food: { name: 'badge_food', detail: 'badge_food_d' },
  ace: { name: 'badge_ace', detail: 'badge_ace_d' },
};

export function StatsModal({
  playerId,
  onClose,
  onRestored,
  onToast,
}: {
  playerId: string;
  onClose: () => void;
  onRestored: (playerId: string, prefectureId: string | null) => void;
  onToast: (message: string) => void;
}) {
  const { t } = useI18n();
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [error, setError] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [busy, setBusy] = useState(false);
  const local = readLocalProgress();

  useEffect(() => {
    let cancel = false;
    fetchPlayerStats(playerId)
      .then((next) => {
        if (!cancel) setProfile(next);
      })
      .catch(() => {
        if (!cancel) setError(true);
      });
    return () => {
      cancel = true;
    };
  }, [playerId]);

  const badges = profile ? buildAchievements(profile, local) : [];
  const prefecture = profile?.prefectureId ? prefectureById(profile.prefectureId) : undefined;

  async function onCopy() {
    if (!profile) return;
    const ok = await copyText(formatTransferCode(profile.transferCode));
    onToast(ok ? t('toastCodeCopied') : t('toastCopyFail'));
  }

  async function onRestore() {
    setBusy(true);
    try {
      const next = await restoreTransfer(codeInput);
      setProfile(next);
      onRestored(next.playerId, next.prefectureId);
      onToast(t('toastRestored'));
      setCodeInput('');
    } catch {
      onToast(t('toastCodeMissing'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-back" data-testid="stats-modal" role="dialog" aria-modal="true" aria-label={t('statsAria')}>
      <div className="modal-card">
        <p className="kicker">{t('statsKicker')}</p>
        <h2>{t('statsTitle')}</h2>
        {error ? <p>{t('statsOffline')}</p> : null}
        {!profile && !error ? <p>{t('statsLoading')}</p> : null}
        {profile ? (
          <>
            <p className="fine">{prefecture ? t('statsRep', { name: prefecture.name }) : t('statsNoPref')}</p>
            <div className="stat-grid">
              <div>
                <b>{profile.totalClears}</b>
                <span>{t('statClears')}</span>
              </div>
              <div>
                <b>{profile.totalAttempts}</b>
                <span>{t('statAttempts')}</span>
              </div>
              <div>
                <b>{profile.bestClearMs == null ? '—' : formatClock(profile.bestClearMs)}</b>
                <span>{t('statBest')}</span>
              </div>
              <div>
                <b>{profile.currentStreakDays}</b>
                <span>{t('statStreak')}</span>
              </div>
            </div>
            <p className="fine">
              {t('statsToday', {
                state: profile.todayCleared ? t('todayDone') : t('todayNot'),
                attempts: profile.todayAttempts,
                max: profile.maxStreakDays,
              })}
            </p>
            <div className="badge-grid">
              {badges.map((badge) => {
                const text = BADGE_TEXT[badge.id];
                return (
                  <div key={badge.id} className={`badge ${badge.unlocked ? 'on' : ''}`}>
                    <strong>{text ? t(text.name) : badge.name}</strong>
                    <small>{badge.unlocked ? t('unlocked') : text ? t(text.detail) : badge.detail}</small>
                  </div>
                );
              })}
            </div>
            <h3>{t('transferTitle')}</h3>
            <p className="fine">{t('transferHint')}</p>
            <div className="transfer-row">
              <code data-testid="transfer-code">{formatTransferCode(profile.transferCode)}</code>
              <button type="button" className="choice" onClick={() => void onCopy()}>
                {t('copy')}
              </button>
            </div>
            <div className="transfer-row">
              <input
                value={codeInput}
                placeholder="XXXX-XXXX"
                aria-label={t('transferAria')}
                onChange={(event) => setCodeInput(event.target.value)}
              />
              <button type="button" className="choice" disabled={busy} onClick={() => void onRestore()}>
                {t('transferDo')}
              </button>
            </div>
          </>
        ) : null}
        <button type="button" className="choice" onClick={onClose}>
          {t('close')}
        </button>
      </div>
    </div>
  );
}
