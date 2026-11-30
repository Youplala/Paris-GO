import assert from 'node:assert/strict';
import test from 'node:test';
import { parseHTML } from 'linkedom';
import { buildOfficialFormSessionScript, buildOfficialReceiptScript, buildOfficialSubmissionLifecycleScript } from '../src/services/official-submission-lifecycle.ts';
import { isAllowedOfficialNavigation, officialPageKind, shouldInjectOfficialScripts } from '../src/services/official-navigation.ts';

test('un nouveau formulaire ne reprend ni le GPS ni le consentement d’un autre brouillon', () => {
  const controls = [
    { type: 'hidden', name: 'element[geo][latitude]', defaultValue: '0', value: '48.99' },
    { type: 'text', defaultValue: '', value: 'Ancienne adresse' },
    { type: 'checkbox', checked: true, hasAttribute: () => false },
    { type: 'hidden', name: 'options-values', defaultValue: '[]', value: '[4]' },
  ];
  const form = { querySelectorAll: () => controls };
  const window = {};
  const document = { querySelector: () => form };
  const run = () => Function('window', 'document', buildOfficialFormSessionScript())(window, document);
  run();
  assert.equal(controls[0].value, '0');
  assert.equal(controls[1].value, '');
  assert.equal(controls[2].checked, false);
  assert.equal(controls[3].value, '[4]');
  controls[1].value = 'Adresse corrigée à la main';
  run();
  assert.equal(controls[1].value, 'Adresse corrigée à la main');
});

test('le retour backtomap est un reçu à inspecter, jamais une preuve de succès ni une cible de photos', () => {
  const url = 'https://observatoire-photo.paris/map#/fiche/element/1abc';
  assert.equal(isAllowedOfficialNavigation(url), true);
  assert.equal(officialPageKind(url), 'receipt');
  assert.equal(shouldInjectOfficialScripts(url), false);
  for (const invalid of [url.replace('paris/map', 'paris.evil/map'), url.replace('/1abc', '/'), url.replace('/1abc', '/1abc/other')]) {
    assert.equal(isAllowedOfficialNavigation(invalid), false);
  }
});

test('le reçu exige le message de succès du serveur, pas le texte des aides cachées', () => {
  const { window, document } = parseHTML('<html><body><div hidden>Merci pour votre contribution</div></body></html>');
  const messages = [];
  window.ReactNativeWebView = { postMessage: value => messages.push(JSON.parse(value)) };
  const run = () => Function('window', 'document', 'MutationObserver', buildOfficialReceiptScript())(window, document, class { observe() {} });
  run();
  assert.equal(messages.length, 0);
  document.body.innerHTML = '<div class="flash-message success">Photo enregistrée</div>';
  run();
  assert.deepEqual(messages, [{ type: 'success' }]);
});

test('le chemin jQuery → méthode native submit ne peut envoyer qu’une fois, même après réinjection', () => {
  const messages = [];
  let sent = 0;
  const listeners = {};
  const window = {
    HTMLFormElement: { prototype: { submit() { sent++; } } },
    ReactNativeWebView: { postMessage: value => messages.push(JSON.parse(value)) },
    addEventListener() {},
  };
  const document = { addEventListener: (name, handler) => { listeners[name] = handler; } };
  const run = () => Function('window', 'document', buildOfficialSubmissionLifecycleScript('7'))(window, document);
  const form = { matches: () => true };
  run();
  window.HTMLFormElement.prototype.submit.call(form);
  run();
  window.HTMLFormElement.prototype.submit.call(form);
  assert.equal(sent, 1);
  assert.deepEqual(messages, [{ type: 'submission-started', documentId: '7' }]);
  let blocked = false;
  listeners.submit({ target: form, preventDefault() { blocked = true; }, stopImmediatePropagation() {} });
  assert.equal(blocked, true);
});
