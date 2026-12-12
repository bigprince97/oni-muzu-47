import { LANG_MARK, useI18n } from '../i18n.ts';

export function LangButton() {
  const { lang, t, cycle } = useI18n();
  return (
    <button type="button" className="icon-btn lang-btn" data-testid="lang-toggle" aria-label={t('langSwitch')} onClick={cycle}>
      {LANG_MARK[lang]}
    </button>
  );
}
