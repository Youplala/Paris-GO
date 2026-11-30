import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('la page d’une reprise partage d’un seul geste, sans feuille de choix', async () => {
  const station = await read('src/screens/station/index.tsx');
  assert.doesNotMatch(station, /Le lien Paris GO/);
  assert.doesNotMatch(station, /setShareMenuVisible/);
  assert.match(station, /useComparisonShare\(\)/);
  assert.match(station, /shareMessage\(/);
});

test('Mes photos et la revue partagent la carte avant/après avec le texte', async () => {
  for (const path of ['src/screens/fieldbook/index.tsx', 'src/screens/review/index.tsx']) {
    const source = await read(path);
    assert.doesNotMatch(source, /expo-sharing/, path);
    assert.match(source, /comparisonShare\.share\(/, path);
    assert.match(source, /shareMessage\(\{[^}]*mine: true/, path);
  }
});

test('la carte garde les crédits de chaque photo', async () => {
  const card = await read('src/components/comparison-share-card.tsx');
  assert.match(card, /beforeCredit/);
  assert.match(card, /afterCredit/);
  assert.match(card, /1080/);
});
