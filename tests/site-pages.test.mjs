import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const site = path.join(root, 'site');
const pagesUrl = new URL('https://youplala.github.io/Paris-GO/');
const pages = [
  ['/', 'index.html'],
  ['/support/', 'support/index.html'],
  ['/confidentialite/', 'confidentialite/index.html'],
  ['/conditions/', 'conditions/index.html'],
  ['/sources/', 'sources/index.html'],
  ['/play/', 'play/index.html'],
  ['/daily/', 'daily/index.html'],
];

function read(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), 'utf8');
}

test('publie toutes les pages requises par la fiche App Store', () => {
  for (const [route, relativePath] of pages) {
    const html = read(`site/${relativePath}`);
    assert.match(html, /<html lang="fr">/);
    assert.match(html, /<meta name="viewport"/);
    assert.match(html, /<title>[^<]+<\/title>/);
    const publicUrl = new URL(route.slice(1), pagesUrl).href;
    assert.ok(html.includes(`<meta property="og:url" content="${publicUrl}">`), publicUrl);
    const canonical = route === '/daily/' ? new URL('play/', pagesUrl).href : publicUrl;
    assert.ok(html.includes(`<link rel="canonical" href="${canonical}">`), canonical);
  }
});

test('résout chaque lien interne vers un fichier du site', () => {
  for (const relativePath of [...pages.map(([, file]) => file), '404.html']) {
    const html = read(`site/${relativePath}`);
    const links = [...html.matchAll(/(?:href|src)="([^"#?]+)"/g)]
      .map((match) => match[1])
      .filter((link) => link.startsWith(pagesUrl.href) || !/^(?:https?:|mailto:|tel:)/.test(link))
      .map((link) => link.replace(pagesUrl.origin, ''));
    const pageDirectory = path.dirname(path.join(site, relativePath));
    for (const link of links) {
      const candidate = link.startsWith(pagesUrl.pathname)
        ? path.join(site, decodeURIComponent(link.slice(pagesUrl.pathname.length)))
        : path.resolve(pageDirectory, decodeURIComponent(link));
      const resolved = link.endsWith('/') ? path.join(candidate, 'index.html') : candidate;
      assert.ok(fs.existsSync(resolved), `${relativePath}: ${link} ne résout pas vers ${resolved}`);
    }
  }
});

test('la confidentialité décrit le traitement local et le dépôt tiers manuel', () => {
  const privacy = read('site/confidentialite/index.html');
  assert.match(privacy, /sans compte/);
  assert.match(privacy, /photothèque en ajout uniquement/);
  assert.match(privacy, /sélecteur privé du système transmet uniquement la photo sélectionnée/);
  assert.match(privacy, /La date et le GPS sont conservés séparément/);
  assert.match(privacy, /si votre version de Paris GO propose l’import/);
  assert.match(privacy, /JPEG, PNG et HEIC/);
  assert.match(privacy, /sélecteur masque la localisation/);
  assert.match(privacy, /EXIF, XMP, IPTC et des commentaires/);
  assert.match(privacy, /profils de couleur ICC/);
  assert.match(privacy, /Nominatim.*geo\.api\.gouv\.fr/);
  assert.match(privacy, /avant la validation.*géocodage dès l’ouverture/);
  assert.match(privacy, /sans notification push/);
  assert.match(privacy, /Le commentaire reste libre/);
  assert.match(privacy, /Photo refaite avec Paris GO/);
  assert.match(privacy, /ajoutée lors de l’envoi/);
  assert.match(privacy, /confirmation de réception est distincte de la publication/);
  assert.match(privacy, /maps\/documentation\/android-sdk\/play-data-disclosure/);
  assert.match(privacy, /Aucun dépôt n’est automatique/);
  assert.match(privacy, /transmises directement à l’Observatoire/);
  assert.match(privacy, /OpenStreetMap/);
  assert.match(privacy, /Automattic/);
  assert.match(privacy, /mailto:eliebrosset@gmail\.com/);
});

test('propose un canal d’assistance privé', () => {
  const support = read('site/support/index.html');
  assert.match(support, /mailto:eliebrosset@gmail\.com/);
  assert.match(support, /Assistance privée/);
});

test('plan du site, robots et partage utilisent les URL publiques', () => {
  const sitemap = read('site/sitemap.xml');
  for (const [route] of pages) {
    assert.ok(sitemap.includes(`<loc>${new URL(route.slice(1), pagesUrl)}</loc>`), route);
  }
  assert.ok(read('site/robots.txt').includes(`Sitemap: ${new URL('sitemap.xml', pagesUrl)}`));
  assert.ok(read('site/play/game.js').includes(pagesUrl.href));
  for (const file of [...pages.map(([, name]) => name), '404.html', 'robots.txt', 'sitemap.xml', 'play/game.js']) {
    assert.doesNotMatch(read('site/' + file), /youplala\.github\.io\/reprise\/|(?:src|href)="\/reprise\//i);
  }
});

test('les métadonnées Apple partagent une base commune pour le site', () => {
  const info = JSON.parse(read('store.config.json')).apple.info['fr-FR'];
  const marketing = new URL(info.marketingUrl);
  assert.equal(marketing.origin, pagesUrl.origin);
  assert.equal(info.supportUrl, new URL('support/', marketing).href);
  assert.equal(info.privacyPolicyUrl, new URL('confidentialite/', marketing).href);
});

test('le workflow publie uniquement le répertoire statique site', () => {
  const workflow = read('.github/workflows/pages.yml');
  assert.match(workflow, /pages: write/);
  assert.match(workflow, /id-token: write/);
  assert.match(workflow, /path: site/);
  assert.match(workflow, /node scripts\/build-game-data\.mjs/);
  assert.match(workflow, /actions\/deploy-pages@v4/);
});
