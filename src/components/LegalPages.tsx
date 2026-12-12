import type { LegalRoute } from '../game/legal.ts';
import { useI18n, type MessageKey } from '../i18n.ts';
import { LangButton } from './LangButton.tsx';

const CONTACT_EMAIL = import.meta.env?.VITE_CONTACT_EMAIL?.trim() ?? '';

export function LegalFooter({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { t } = useI18n();
  const links: { href: string; label: MessageKey }[] = [
    { href: '/privacy', label: 'footerPrivacy' },
    { href: '/terms', label: 'footerTerms' },
    { href: '/contact', label: 'footerContact' },
  ];
  return (
    <footer className="legal-footer">
      {links.map((link, index) => (
        <span key={link.href}>
          {index > 0 ? <span aria-hidden="true"> · </span> : null}
          <a
            href={link.href}
            onClick={(event) => {
              event.preventDefault();
              onNavigate(link.href);
            }}
          >
            {t(link.label)}
          </a>
        </span>
      ))}
    </footer>
  );
}

export function LegalPage({ route, onHome }: { route: LegalRoute; onHome: () => void }) {
  const { t } = useI18n();
  return (
    <article className="screen legal-page" data-testid={`legal-${route}`}>
      <div className="topbar">
        <button type="button" className="text-btn" onClick={onHome}>
          {t('backHome')}
        </button>
        <LangButton />
      </div>
      {route === 'privacy' ? <PrivacyBody /> : null}
      {route === 'terms' ? <TermsBody /> : null}
      {route === 'contact' ? <ContactBody /> : null}
    </article>
  );
}

function PrivacyBody() {
  const { t } = useI18n();
  return (
    <>
      <h1>{t('privacyH1')}</h1>
      <p>{t('privacyP1')}</p>
      <h2>{t('privacyH2Ads')}</h2>
      <p>{t('privacyP2')}</p>
      <p>{t('privacyP2App')}</p>
      <p>
        {t('privacyP3a')}
        <a href="https://adssettings.google.com/" target="_blank" rel="noopener noreferrer">
          https://adssettings.google.com/
        </a>
        {t('privacyP3b')}
        <a href="https://policies.google.com/technologies/ads" target="_blank" rel="noopener noreferrer">
          https://policies.google.com/technologies/ads
        </a>
        {t('privacyP3c')}
      </p>
      <h2>{t('privacyH2Local')}</h2>
      <p>{t('privacyP4')}</p>
      <ul>
        <li>{t('privacyLi1')}</li>
        <li>{t('privacyLi2')}</li>
        <li>{t('privacyLi3')}</li>
      </ul>
      <h2>{t('privacyH2Rank')}</h2>
      <p>{t('privacyP5')}</p>
      <h2>{t('privacyH2Rev')}</h2>
      <p>{t('privacyP6')}</p>
    </>
  );
}

function TermsBody() {
  const { t } = useI18n();
  return (
    <>
      <h1>{t('termsH1')}</h1>
      <p>{t('termsP1')}</p>
      <h2>{t('termsH2Ban')}</h2>
      <p>{t('termsP2')}</p>
      <h2>{t('termsH2Stream')}</h2>
      <p>{t('termsP3')}</p>
      <h2>{t('termsH2Disc')}</h2>
      <p>{t('termsP4')}</p>
    </>
  );
}

function ContactBody() {
  const { t } = useI18n();
  return (
    <>
      <h1>{t('contactH1')}</h1>
      <p>{t('contactOwner')}</p>
      <h2>{t('contactH2')}</h2>
      {CONTACT_EMAIL ? (
        <p>
          {t('contactMail')}
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
        </p>
      ) : (
        <p>{t('contactUnset')}</p>
      )}
      <p>{t('contactX')}</p>
    </>
  );
}
