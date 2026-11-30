import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';

import { SITE_URL, PRIVACY_POLICY_URL } from '../src/constants/legal.ts';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('les liens partagés et la confidentialité pointent vers le site public Paris GO', () => {
  assert.equal(SITE_URL, 'https://youplala.github.io/Paris-GO/');
  assert.equal(PRIVACY_POLICY_URL, `${SITE_URL}confidentialite/`);
});

test('À propos et les requêtes BHVP utilisent les constantes du site public', async () => {
  const about = await read('src/screens/about/index.tsx');
  assert.match(about, /url: SITE_URL/);
  assert.match(about, /url: PRIVACY_POLICY_URL/);
  const bhvp = await read('src/services/bhvp-images.ts');
  assert.match(bhvp, /\$\{SITE_URL\}/);
});

test('aucun lien mobile ni document du candidat ne pointe vers l’ancienne base Pages', async () => {
  const paths = [
    'docs/PUBLICATION.md', 'docs/CONFIDENTIALITE.md',
    ...(await readdir(new URL('../docs/app-review/', import.meta.url))).map((name) => `docs/app-review/${name}`),
  ];
  for (const name of await readdir(new URL('../src/', import.meta.url), { recursive: true })) {
    if (/\.[jt]sx?$/.test(name)) paths.push(`src/${name}`);
  }
  for (const path of paths) {
    assert.doesNotMatch(await read(path), /https:\/\/youplala\.github\.io\/reprise(?:\/|\b)/, path);
  }
});

test('les textes de publication ne promettent plus les anciens repères ni une vidéo déjà faite', async () => {
  for (const path of [
    'docs/PUBLICATION.md', 'docs/CONFIDENTIALITE.md',
    'docs/app-review/REPONSE-APP-STORE-CONNECT.md', 'docs/app-review/SCRIPT-ENREGISTREMENT.md',
  ]) {
    assert.doesNotMatch(await read(path), /repères d’inclinaison|tilt guides|motion permission|build (?:11|12)\b|1\.0\.0 \((?:11|12)\)/i, path);
  }
});
