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

test('checkAndSend ne soumet jamais le login caché avec le dépôt, quel que soit l’ordre des formulaires', () => {
  for (const loginFirst of [true, false]) {
    const login = '<form action="/login" hidden><input name="username"></form>';
    const element = '<form name="element" action="/elements/add"><input name="element[name]"></form>';
    const { document } = parseHTML(`<html><body>${loginFirst ? login + element : element + login}</body></html>`);
    const sent = [];
    const messages = [];
    const window = {
      HTMLFormElement: { prototype: { submit() { sent.push(this.getAttribute('action')); } } },
      ReactNativeWebView: { postMessage: value => messages.push(JSON.parse(value)) },
      addEventListener() {},
    };
    Function('window', 'document', buildOfficialSubmissionLifecycleScript('8'))(window, document);
    // Même sélection que $("form").submit() dans checkAndSend du site actuel.
    const checkAndSend = () => document.querySelectorAll('form').forEach(form => {
      const event = new document.defaultView.Event('submit', { bubbles: true, cancelable: true });
      form.dispatchEvent(event);
      if (!event.defaultPrevented) window.HTMLFormElement.prototype.submit.call(form);
    });
    checkAndSend();
    checkAndSend();
    assert.deepEqual(sent, ['/elements/add']);
    assert.deepEqual(messages, [{ type: 'submission-started', documentId: '8' }]);
  }
});

test('un nouveau document conserve la tentative non résolue, une réinjection ne la rouvre pas', () => {
  const sent = [], messages = [];
  const page = (documentId, unresolved) => {
    const listeners = {};
    const window = {
      HTMLFormElement: { prototype: { submit() { sent.push(documentId); } } },
      ReactNativeWebView: { postMessage: value => messages.push(JSON.parse(value)) },
      addEventListener() {},
    };
    const document = { addEventListener: (name, handler) => { listeners[name] = handler; } };
    const form = { matches: () => true };
    const inject = blocked => Function('window', 'document', buildOfficialSubmissionLifecycleScript(documentId, blocked))(window, document);
    inject(unresolved);
    return { window, form, listeners, inject, submit: () => window.HTMLFormElement.prototype.submit.call(form) };
  };
  const first = page('1', false);
  first.submit(); first.submit();
  const after500 = page('2', true);
  after500.submit();
  after500.inject(false);
  after500.submit();
  let blocked = false;
  after500.listeners.submit({ target: after500.form, preventDefault() { blocked = true; }, stopImmediatePropagation() {} });
  assert.equal(blocked, true);
  assert.deepEqual(sent, ['1']);
  assert.deepEqual(messages, [{ type: 'submission-started', documentId: '1' }]);
  // Seul le natif, après confirmation humaine, monte un nouveau document déverrouillé.
  page('3', false).submit();
  assert.deepEqual(sent, ['1', '3']);
});
