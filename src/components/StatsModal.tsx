import { useEffect, useState } from 'react';
import { fetchPlayerStats, restoreTransfer, type PlayerProfile } from '../game/api.ts';
import { buildAchievements, readLocalProgress } from '../game/achievements.ts';
import { copyText, formatClock } from '../game/share.ts';
import { formatTransferCode } from '../../shared/transfer.ts';
import { prefectureById } from '../../shared/prefectures.ts';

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
    onToast(ok ? '引継ぎコードをコピーしたよ' : 'コピーできなかった');
  }

  async function onRestore() {
    setBusy(true);
    try {
      const next = await restoreTransfer(codeInput);
      setProfile(next);
      onRestored(next.playerId, next.prefectureId);
      onToast('戦績を引き継いだよ');
      setCodeInput('');
    } catch {
      onToast('そのコードは見つからなかった');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-back" data-testid="stats-modal" role="dialog" aria-modal="true" aria-label="戦績・実績">
      <div className="modal-card">
        <p className="kicker">マイ戦績・実績</p>
        <h2>戦績・実績</h2>
        {error ? <p>通信できないみたい。あとでまた開いてね。</p> : null}
        {!profile && !error ? <p>よみこみ中…</p> : null}
        {profile ? (
          <>
            <p className="fine">{prefecture ? `${prefecture.name}の代表` : '都道府県はまだ未登録'}</p>
            <div className="stat-grid">
              <div>
                <b>{profile.totalClears}</b>
                <span>通算クリア</span>
              </div>
              <div>
                <b>{profile.totalAttempts}</b>
                <span>挑戦数</span>
              </div>
              <div>
                <b>{profile.bestClearMs == null ? '—' : formatClock(profile.bestClearMs)}</b>
                <span>最速タイム</span>
              </div>
              <div>
                <b>{profile.currentStreakDays}</b>
                <span>連続クリア</span>
              </div>
            </div>
            <p className="fine">
              本日 {profile.todayCleared ? 'クリア済み' : 'まだ'} · 挑戦 {profile.todayAttempts} · 最長 {profile.maxStreakDays}日
            </p>
            <div className="badge-grid">
              {badges.map((badge) => (
                <div key={badge.id} className={`badge ${badge.unlocked ? 'on' : ''}`}>
                  <strong>{badge.name}</strong>
                  <small>{badge.unlocked ? '解除済み' : badge.detail}</small>
                </div>
              ))}
            </div>
            <h3>データ引継ぎ</h3>
            <p className="fine">機種変更やキャッシュ削除の前に、このコードを控えておこう。</p>
            <div className="transfer-row">
              <code data-testid="transfer-code">{formatTransferCode(profile.transferCode)}</code>
              <button type="button" className="choice" onClick={() => void onCopy()}>
                コピー
              </button>
            </div>
            <div className="transfer-row">
              <input
                value={codeInput}
                placeholder="XXXX-XXXX"
                aria-label="引継ぎコード"
                onChange={(event) => setCodeInput(event.target.value)}
              />
              <button type="button" className="choice" disabled={busy} onClick={() => void onRestore()}>
                引き継ぐ
              </button>
            </div>
          </>
        ) : null}
        <button type="button" className="choice" onClick={onClose}>
          とじる
        </button>
      </div>
    </div>
  );
}
