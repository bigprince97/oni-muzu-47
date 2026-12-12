export type LegalRoute = 'privacy' | 'terms' | 'contact';

const ROUTES: Record<string, LegalRoute> = {
  '/privacy': 'privacy',
  '/privacy/': 'privacy',
  '/terms': 'terms',
  '/terms/': 'terms',
  '/contact': 'contact',
  '/contact/': 'contact',
};

export function legalRouteFromPath(pathname: string): LegalRoute | null {
  return ROUTES[pathname] ?? null;
}
