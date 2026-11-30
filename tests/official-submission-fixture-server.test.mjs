import assert from 'node:assert/strict';
import test from 'node:test';
import { parseHTML } from 'linkedom';
import { createOfficialSubmissionFixtureServer } from '../scripts/official-submission-fixture-server.mjs';
import { buildOfficialSubmissionLifecycleScript } from '../src/services/official-submission-lifecycle.ts';

test('HTTP 500 avec formulaire : aucun deuxième POST avant reprise explicite, login jamais envoyé', async () => {
  const server = createOfficialSubmissionFixtureServer({ responseDelayMs: 0 });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const pending = [];
  const page = (html, id, unresolved) => {
    const { document } = parseHTML(html);
    assert.ok(document.querySelector('form#fixture-form'));
    assert.ok(document.querySelector('form[name="login"]'));
    const window = {
      HTMLFormElement: { prototype: { submit() {
        const path = this.getAttribute('action');
        const body = new FormData();
        body.set('element[geo][latitude]', '48.857');
        body.set('element[geo][longitude]', '2.349');
        pending.push(fetch(origin + path, { method: 'POST', body }));
      } } },
      addEventListener() {}, ReactNativeWebView: { postMessage() {} },
    };
    const form = document.querySelector('#fixture-form');
    form.setAttribute('action', '/elements/add?scenario=http500');
    Function('window', 'document', buildOfficialSubmissionLifecycleScript(id, unresolved))(window, document);
    return () => document.querySelectorAll('form').forEach(candidate => window.HTMLFormElement.prototype.submit.call(candidate));
  };
  try {
    const html = await (await fetch(origin + '/elements/add?scenario=http500')).text();
    const first = page(html, 'first', false);
    first(); first();
    assert.equal(pending.length, 1);
    const response = await pending[0];
    assert.equal(response.status, 500);
    const errorHtml = await response.text();
    assert.match(errorHtml, /Erreur 500 simulée/);
    const after500 = page(errorHtml, 'after500', true);
    after500(); after500();
    assert.equal(pending.length, 1);
    let stats = await (await fetch(origin + '/__stats')).json();
    assert.equal(stats.submissions.length, 1);
    assert.deepEqual(stats.unexpectedWrites, []);
    // Un nouveau document déverrouillé n'est fourni par le natif qu'après confirmation humaine.
    page(errorHtml, 'confirmed-retry', false)();
    assert.equal(pending.length, 2);
    await pending[1];
    stats = await (await fetch(origin + '/__stats')).json();
    assert.equal(stats.submissions.length, 2);
    assert.deepEqual(stats.unexpectedWrites, []);
  } finally { await new Promise(resolve => server.close(resolve)); }
});
