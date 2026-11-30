import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import { CONTRIBUTION_LOCATION_NOTICE } from '../src/constants/legal.ts';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('la revue et le menu Mes photos informent avant d’ouvrir le formulaire', async () => {
  assert.match(CONTRIBUTION_LOCATION_NOTICE, /À l’ouverture.*géocodeur.*position de la photo.*si disponible/);
  assert.match(CONTRIBUTION_LOCATION_NOTICE, /Vous validez l’envoi/);
  const review = await read('src/screens/review/index.tsx');
  assert.match(review, /styles\.help\}>\{CONTRIBUTION_LOCATION_NOTICE\}/);
  assert.match(review, /publicationStatus === 'uncertain'.*CONTRIBUTION_LOCATION_NOTICE/);
  const fieldbook = await read('src/screens/fieldbook/index.tsx');
  assert.match(fieldbook, /menu\.open\([\s\S]*?contribution && status !== 'published' \? CONTRIBUTION_LOCATION_NOTICE/);
});

test('la politique et les notes de publication décrivent le géocodage avant validation', async () => {
  for (const path of ['docs/CONFIDENTIALITE.md', 'docs/PUBLICATION.md', 'docs/app-review/REPONSE-APP-STORE-CONNECT.md']) {
    const text = await read(path);
    assert.match(text, /Nominatim/, path);
    assert.match(text, /geo\.api\.gouv\.fr\/communes/, path);
    assert.doesNotMatch(text, /restent sur votre appareil tant que vous n’envoyez|without metadata|sans métadonnées/, path);
  }
});

test('les politiques Markdown et HTML alignent le géocodage avant validation et les profils ICC', async () => {
  for (const path of ['docs/CONFIDENTIALITE.md', 'site/confidentialite/index.html']) {
    const text = await read(path);
    assert.match(text, /Nominatim/, path);
    assert.match(text, /geo\.api\.gouv\.fr/, path);
    assert.ok(text.split(/<\/p>|\n\s*\n/).some(paragraph =>
      /dès (?:son |cette |l[’'])?ouverture/i.test(paragraph)
      && /avant (?:la validation|l’envoi final)/i.test(paragraph)), path);
    assert.match(text, /profils de couleur[\s\S]{0,30}ICC/, path);
    assert.doesNotMatch(text, /restent sur votre appareil tant que vous n’envoyez|sans aucune métadonnée/, path);
  }
});
