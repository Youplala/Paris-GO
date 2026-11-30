import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
import { buildOfficialSubmissionLifecycleScript } from '../src/services/official-submission-lifecycle.ts';

import { parseHTML } from 'linkedom';

globalThis.__DEV__ = true;
const { buildOfficialDryRunScript, describeDryRunReport } = await import('../src/services/official-dry-run.ts');

function page() {
  const { window, document } = parseHTML(`<html><body>
    <form name="element" action="/elements/add" method="post">
      <input name="element[name]" value="Avenue Ledru-Rollin" />
      <input name="element[email]" required value="" />
      <textarea name="element[description]">Photo de test</textarea>
      <input type="checkbox" name="element[consent]" checked />
      <input type="submit" name="send" />
    </form></body></html>`);
  // linkedom range les propriétés inconnues de window sur globalThis : on repart d'une page vierge.
  delete globalThis.__parisGoDryRun;
  const messages = [];
  const sent = [];
  window.ReactNativeWebView = { postMessage: (value) => messages.push(JSON.parse(value)) };
  // linkedom crée une classe par accès : on fixe celle des formulaires réels de la page.
  const FormClass = document.querySelector('form').constructor;
  Object.defineProperty(window, 'HTMLFormElement', { value: FormClass, configurable: true });
  FormClass.prototype.submit = () => sent.push('form');
  window.fetch = async () => { sent.push('fetch'); return {}; };
  function FakeXHR() {}
  FakeXHR.prototype.open = function () {};
  FakeXHR.prototype.send = function () { sent.push('xhr'); };
  window.XMLHttpRequest = FakeXHR;
  const context = vm.createContext({ window, document, setTimeout, Promise, String, Boolean, Array, Error, JSON });
  return { window, document, messages, sent, run: () => vm.runInContext(buildOfficialDryRunScript(), context),
    guard: () => vm.runInContext(buildOfficialSubmissionLifecycleScript('fixture'), context) };
}

test('dépôt à blanc et verrou ensemble : un seul rapport du dépôt, aucun envoi du login caché', () => {
  const { window, document, messages, sent, run, guard } = page();
  delete window.__parisGoSubmissionGuard;
  document.body.insertAdjacentHTML('beforeend', '<form action="/login" hidden></form>');
  run(); guard();
  for (let i = 0; i < 2; i++) document.querySelectorAll('form').forEach(form => window.HTMLFormElement.prototype.submit.call(form));
  assert.deepEqual(sent, []);
  assert.equal(messages.filter(message => message.type === 'dry-run-blocked').length, 1);
  assert.ok(messages.find(message => message.type === 'dry-run-blocked').report.fields.some(field => field.name === 'element[name]'));
});

test('form.submit() du site est intercepté et décrit, rien ne part', () => {
  const { window, document, messages, sent, run } = page();
  run();
  run(); // idempotent
  // GoGoCarto appelle form.submit() : la méthode du prototype, que linkedom n'expose pas sur l'instance.
  window.HTMLFormElement.prototype.submit.call(document.querySelector('form'));
  assert.deepEqual(sent, []);
  assert.equal(messages.length, 1);
  const { report } = messages[0];
  assert.equal(messages[0].type, 'dry-run-blocked');
  assert.equal(report.via, 'form');
  assert.ok(report.fields.some((field) => field.name === 'element[name]' && field.filled));
  assert.deepEqual(report.invalid, ['element[email]']);
});

test('les requêtes d’écriture sont bloquées, les lectures passent', async () => {
  const { window, messages, sent, run } = page();
  run();
  let rejected = false;
  try { await window.fetch('/elements/add', { method: 'POST' }); } catch { rejected = true; }
  assert.equal(rejected, true);
  await window.fetch('/geocode?q=paris');
  const xhr = new window.XMLHttpRequest();
  xhr.open('POST', '/upload');
  xhr.send();
  assert.deepEqual(sent, ['fetch']);
  assert.deepEqual(messages.map((message) => message.report.via), ['fetch', 'xhr']);
});

test('le compte rendu dit clairement que rien n’est parti', () => {
  const text = describeDryRunReport({
    via: 'form',
    fields: [{ name: 'element[name]', filled: true, preview: 'Avenue' }, { name: 'element[email]', filled: false, preview: '' }],
    files: [{ name: 'element[images][]', fileName: 'paris-go-2026.jpg', size: 2_100_000, type: 'image/jpeg' }],
    invalid: ['element[email]'],
    alsoBlocked: ['xhr /login'],
  });
  assert.match(text, /Aussi bloqué : xhr \/login/);
  assert.match(text, /^Le formulaire a passé les vérifications du site/);
  assert.match(text, /Rien n’a été envoyé à l’Observatoire\./);
  assert.match(text, /Photos jointes : 1/);
  assert.match(text, /2,1 Mo/);
  assert.match(text, /Obligatoires encore vides : element\[email\]/);
});

test('le dépôt à blanc ne s’allume qu’en développement, par variable explicite', async () => {
  const source = await readFile(new URL('../src/services/official-dry-run.ts', import.meta.url), 'utf8');
  assert.match(source, /__DEV__ && process\.env\.EXPO_PUBLIC_OFFICIAL_SUBMISSION_DRY_RUN === '1'/);
  const screen = await readFile(new URL('../src/screens/official-submission/index.tsx', import.meta.url), 'utf8');
  assert.match(screen, /navigationType === 'formsubmit'\) return false/);
  assert.match(screen, /if \(message\.type === 'submission-started' \|\| message\.type === 'success'\) return;/);
});
