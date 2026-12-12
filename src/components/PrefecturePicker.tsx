import { PREFECTURES, REGIONS } from '../../shared/prefectures.ts';
import { regionLabel, useI18n } from '../i18n.ts';
import { LangButton } from './LangButton.tsx';

export function PrefecturePicker({
  currentId,
  onSelect,
  onBack,
}: {
  currentId: string | null;
  onSelect: (id: string) => void;
  onBack?: () => void;
}) {
  const { lang, t } = useI18n();
  return (
    <section className="screen pref-screen" data-testid="prefecture-screen">
      <div className="topbar">
        {onBack ? (
          <button type="button" className="text-btn" onClick={onBack}>
            {t('pickBack')}
          </button>
        ) : (
          <span />
        )}
        <LangButton />
      </div>
      <h1>{t('pickTitle')}</h1>
      <p className="lead">{t('pickLead')}</p>
      <div className="pref-scroll">
        {REGIONS.map((region) => (
          <section key={region.id}>
            <h2 className="region-name">{regionLabel(lang, region.id)}</h2>
            <div className="pref-grid">
              {PREFECTURES.filter((prefecture) => prefecture.region === region.id).map((prefecture) => (
                <button
                  key={prefecture.id}
                  type="button"
                  data-prefecture={prefecture.id}
                  className={prefecture.id === currentId ? 'on' : ''}
                  aria-label={prefecture.name}
                  onClick={() => onSelect(prefecture.id)}
                >
                  {prefecture.short}
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </section>
  );
}
