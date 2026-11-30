import assert from 'node:assert/strict';
import test from 'node:test';
import { ESLint } from 'eslint';

const eslint = new ESLint();
const lint = async (code, filePath) => (await eslint.lintText(code, { filePath }))[0];

test('le lint racine reconnaît les globales Jest et Node seulement dans leurs contextes', async () => {
  const jest = await lint("test('fixture', () => { expect(Buffer.from('a')).toBeDefined(); });", '__tests__/lint-fixture.test.js');
  assert.equal(jest.errorCount, 0, JSON.stringify(jest.messages));
  const node = await lint("console.log(Buffer.from('a'));", 'scripts/lint-fixture.mjs');
  assert.equal(node.errorCount, 0, JSON.stringify(node.messages));
  const commonjs = await lint('console.log(__dirname);', 'scripts/lint-fixture.cjs');
  assert.equal(commonjs.errorCount, 0, JSON.stringify(commonjs.messages));
  const esm = await lint('console.log(__dirname);', 'scripts/lint-fixture.mjs');
  assert.ok(esm.messages.some((message) => message.ruleId === 'no-undef'));
  const app = await lint("describe('fixture', () => { console.log(Buffer.from('a')); });", 'src/lint-fixture.js');
  assert.ok(app.messages.some((message) => message.ruleId === 'no-undef' && message.message.includes('describe')));
  assert.ok(app.messages.some((message) => message.ruleId === 'no-undef' && message.message.includes('Buffer')));
});

test('le lint racine exclut l’éditeur autonome et les sorties générées, mais couvre l’app et les tests', async () => {
  for (const path of ['store-screenshots/src/app/page.tsx', '.expo/cache/generated.js', 'dist/generated.js', 'web-build/generated.js', 'ios/generated.js', 'android/generated.js']) {
    assert.equal(await eslint.isPathIgnored(path), true, path);
  }
  for (const path of ['src/screens/home/index.tsx', 'scripts/ingest-observatoire.mjs', 'tests/official-prefill.test.mjs', '__tests__/about.test.js']) {
    assert.equal(await eslint.isPathIgnored(path), false, path);
  }
});

test('les règles des hooks restent actives sur le code applicatif', async () => {
  const app = await lint("import { useState } from 'react'; export function Probe({ active }) { if (active) useState(0); return null; }", 'src/lint-fixture.jsx');
  assert.ok(app.messages.some((message) => message.ruleId === 'react-hooks/rules-of-hooks'));
});
