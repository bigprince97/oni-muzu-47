import { PREFECTURES, REGIONS } from '../../shared/prefectures.ts';

export function PrefecturePicker({
  currentId,
  onSelect,
  onBack,
}: {
  currentId: string | null;
  onSelect: (id: string) => void;
  onBack?: () => void;
}) {
  return (
    <section className="screen pref-screen" data-testid="prefecture-screen">
      {onBack ? (
        <div className="topbar">
          <button type="button" className="text-btn" onClick={onBack}>
            戻る
          </button>
        </div>
      ) : null}
      <h1>どの県の代表？</h1>
      <p className="lead">クリア率で全国対抗。タップですぐ登録、あとから変えられるよ。</p>
      <div className="pref-scroll">
        {REGIONS.map((region) => (
          <section key={region.id}>
            <h2 className="region-name">{region.name}</h2>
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
