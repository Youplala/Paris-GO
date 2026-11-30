const OFFICIAL_ORIGIN = 'https://observatoire-photo.paris';
export const OFFICIAL_FIXTURE_ORIGIN = 'http://127.0.0.1:8791';

export type OfficialPageKind = 'form' | 'success' | 'receipt' | 'blank' | 'untrusted';

export function officialPageKind(value: string, fixtureEnabled = false): OfficialPageKind {
  if (value === 'about:blank') return 'blank';
  if (fixtureEnabled) {
    // En recette, même la production est interdite : seules les pages locales peuvent charger.
    return value.startsWith(`${OFFICIAL_FIXTURE_ORIGIN}/`)
      ? officialPageKind(value.replace(OFFICIAL_FIXTURE_ORIGIN, OFFICIAL_ORIGIN))
      : 'untrusted';
  }
  try {
    const url = new URL(value);
    const authority = value.match(/^https:\/\/([^/?#]+)/i)?.[1]?.toLowerCase();
    if (
      url.origin !== OFFICIAL_ORIGIN ||
      authority !== 'observatoire-photo.paris' ||
      url.username ||
      url.password ||
      url.port
    ) {
      return 'untrusted';
    }
    const pathname = url.pathname.replace(/\/+$/, '') || '/';
    if (pathname === '/elements/add') return 'form';
    if (pathname === '/elements/added') return 'success';
    // GoGoCarto (bouton backtomap) renvoie vers la fiche après persistance du dépôt.
    // Cette destination peut porter un reçu, mais son URL seule ne prouve aucun succès.
    if (pathname === '/map' && /^#\/fiche\/element\/[a-zA-Z0-9_-]+$/.test(url.hash)) return 'receipt';
  } catch {
    // Toute URL ambiguë reste hors de la frontière de confiance.
  }
  return 'untrusted';
}

export function isAllowedOfficialNavigation(value: string, fixtureEnabled = false) {
  const kind = officialPageKind(value, fixtureEnabled);
  return kind === 'form' || kind === 'success' || kind === 'receipt' || (fixtureEnabled && kind === 'blank');
}

export function officialContributionId(value: string, fixtureEnabled = false): string | undefined {
  if (officialPageKind(value, fixtureEnabled) !== 'receipt') return undefined;
  return new URL(value).hash.match(/^#\/fiche\/element\/([a-zA-Z0-9_-]+)$/)?.[1];
}

export function shouldInjectOfficialScripts(value: string, fixtureEnabled = false) {
  const kind = officialPageKind(value, fixtureEnabled);
  return kind === 'form' || (fixtureEnabled && kind === 'blank');
}

export function acceptsOfficialBridgeMessage(value: string, fixtureEnabled = false) {
  return shouldInjectOfficialScripts(value, fixtureEnabled);
}
