import assert from 'node:assert/strict';
import test from 'node:test';

import {
  acceptsOfficialBridgeMessage,
  isAllowedOfficialNavigation,
  officialPageKind,
  officialContributionId,
  shouldInjectOfficialScripts,
} from '../src/services/official-navigation.ts';

test('le suivi extrait uniquement l’identifiant d’un reçu sur l’origine autorisée', () => {
  assert.equal(officialContributionId('https://observatoire-photo.paris/map#/fiche/element/1abc-Z_9'), '1abc-Z_9');
  assert.equal(officialContributionId('https://observatoire-photo.paris/elements/added'), undefined);
  assert.equal(officialContributionId('https://evil.example/map#/fiche/element/1abc'), undefined);
  assert.equal(officialContributionId('https://observatoire-photo.paris/map#/fiche/element/1abc/other'), undefined);
  assert.equal(officialContributionId('http://127.0.0.1:8791/map#/fiche/element/local-1'), undefined);
  assert.equal(officialContributionId('http://127.0.0.1:8791/map#/fiche/element/local-1', true), 'local-1');
});

test('le mode recette autorise la boucle locale exacte et bloque aussi la production', () => {
  const local = 'http://127.0.0.1:8791/elements/add';
  assert.equal(isAllowedOfficialNavigation(local), false);
  assert.equal(isAllowedOfficialNavigation(local, true), true);
  assert.equal(shouldInjectOfficialScripts(local, true), true);
  assert.equal(isAllowedOfficialNavigation('https://observatoire-photo.paris/elements/add', true), false);
  assert.equal(isAllowedOfficialNavigation('http://127.0.0.1:8792/elements/add', true), false);
  assert.equal(isAllowedOfficialNavigation('http://127.0.0.1:8791.evil/elements/add', true), false);
});

test('la frontière WebView accepte uniquement le formulaire et sa confirmation exacts', () => {
  assert.equal(officialPageKind('https://observatoire-photo.paris/elements/add'), 'form');
  assert.equal(officialPageKind('https://observatoire-photo.paris/elements/add?draft=1'), 'form');
  assert.equal(officialPageKind('https://observatoire-photo.paris/elements/added'), 'success');
  assert.equal(officialPageKind('about:blank'), 'blank');

  for (const url of [
    'https://evil.observatoire-photo.paris/elements/add',
    'https://observatoire-photo.paris/map',
    'https://observatoire-photo.paris/other',
    'https://observatoire-photo.paris:443/elements/add',
    'https://user@observatoire-photo.paris/elements/add',
    'http://observatoire-photo.paris/elements/add',
  ]) {
    assert.equal(officialPageKind(url), 'untrusted', url);
    assert.equal(isAllowedOfficialNavigation(url), false, url);
  }
});

test('les scripts et messages natifs restent liés au formulaire de confiance', () => {
  assert.equal(shouldInjectOfficialScripts('https://observatoire-photo.paris/elements/add'), true);
  assert.equal(acceptsOfficialBridgeMessage('https://observatoire-photo.paris/elements/add'), true);
  assert.equal(shouldInjectOfficialScripts('https://observatoire-photo.paris/elements/added'), false);
  assert.equal(acceptsOfficialBridgeMessage('https://observatoire-photo.paris/elements/added'), false);
  assert.equal(shouldInjectOfficialScripts('about:blank'), false);
  assert.equal(shouldInjectOfficialScripts('about:blank', true), true);
  assert.equal(acceptsOfficialBridgeMessage('about:blank', true), true);
});
