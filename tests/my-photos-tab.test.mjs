import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('Mes photos est un onglet, avec une pastille seulement quand une photo attend un geste', () => {
  const tabs = read('src/components/app-tabs.tsx');
  assert.match(tabs, /name="photos"/);
  assert.doesNotMatch(tabs, /name="about"/);
  // Rendue sous condition : sous iOS 18, une pastille masquée affichait encore « 0 ».
  assert.match(tabs, /awaiting > 0 \? <NativeTabs\.Trigger\.Badge>/);
  assert.ok(existsSync(new URL('../src/app/(tabs)/photos.tsx', import.meta.url)));
});

test('À propos devient une feuille et l’ancienne adresse du carnet renvoie vers l’onglet', () => {
  assert.ok(!existsSync(new URL('../src/app/(tabs)/about.tsx', import.meta.url)));
  assert.match(read('src/app/_layout.tsx'), /name="about"\s+options=\{\{ presentation: 'modal'/);
  assert.match(read('src/app/fieldbook.tsx'), /<Redirect href=\{\{ pathname: '\/photos', params \}\} \/>/);
});
