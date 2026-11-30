// Recette native locale uniquement. Ne relaie aucune requête vers un service extérieur.
// Node 22 : node --experimental-strip-types scripts/official-submission-fixture-server.mjs
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { OFFICIAL_SUBMISSION_FIXTURE_HTML } from '../src/services/official-submission-fixture.ts';

const client = `
const form = document.getElementById('fixture-form');
const input = (name) => form.querySelector('[name="' + name + '"]');
const platform = /Android/.test(navigator.userAgent) ? 'android' : 'ios';
const scenario = new URLSearchParams(location.search).get('scenario') || 'success';
form.method = 'post'; form.enctype = 'multipart/form-data';
form.action = '/elements/add?scenario=' + scenario;
const report = () => {
  const state = {
    platform, scenario,
    latitude: Number(input('element[geo][latitude]').value),
    longitude: Number(input('element[geo][longitude]').value),
    marker: window.map?.marker?.getLatLng(),
    address: Boolean(input('element[fullAddress]').value),
    title: Boolean(input('element[name]').value),
    postalCode: input('data[fixture_arrondissement]').value,
    date: input('data[fixture_2026_date]').value,
    identity: Boolean(input('data[fixture_identity_2026]').value),
    email: Boolean(input('data[fixture_email_2026]').value),
    consent: document.getElementById('fixture-consent-2026').checked,
    files: Array.from(form.querySelectorAll('.new-file-fields-list input[type=file]')).filter(f => f.files.length === 1).length,
  };
  fetch('/__events?state=' + encodeURIComponent(JSON.stringify(state)));
  document.getElementById('fixture-state').textContent =
    'GPS ' + state.latitude + ', ' + state.longitude + ' · ' + state.files + '/2 photos · ' + (state.consent ? 'règlement coché' : 'règlement non coché');
};
document.getElementById('fixture-test-identity').onclick = () => {
  for (const year of ['1970', '2026']) {
    input('data[fixture_identity_' + year + ']').value = 'Recette locale Paris GO';
    input('data[fixture_email_' + year + ']').value = 'recette@example.invalid';
  }
  report();
};
document.getElementById('fixture-report').onclick = report;
let reverseCallback;
window.jQuery = () => ({ off() { reverseCallback = undefined; }, one(_event, callback) { reverseCallback = callback; } });
const lat = input('element[geo][latitude]');
const lng = input('element[geo][longitude]');
const locate = (point) => {
  lat.value = String(point[0]); lng.value = String(point[1]);
  lat.setAttribute('value', lat.value); lng.setAttribute('value', lng.value);
  input('element[fullAddress]').value = '';
  for (const [key, value] of Object.entries({streetNumber:'4',streetAddress:'Place de l’Hôtel de Ville',postalCode:'75004',addressLocality:'Paris',addressCountry:'FR'})) {
    input('element[address][' + key + ']').value = value;
  }
  document.getElementById('address-found-text').textContent = '4 Place de l’Hôtel de Ville, 75004 Paris';
  document.getElementById('address-found-container').hidden = false;
  setTimeout(() => { const callback = reverseCallback; reverseCallback = undefined; callback?.(); report(); }, 30);
};
window.map = {
  center: [0,0], marker: undefined,
  setView(point) { this.center = point; },
  eachLayer(callback) { if (this.marker) callback(this.marker); },
};
document.querySelector('.leaflet-control-draggable-marker').onclick = () => {
  const marker = { options: {draggable:true}, point: window.map.center,
    getLatLng() { return {lat:this.point[0],lng:this.point[1]}; },
    setLatLng(point) { this.point = point; },
    fire() { locate(this.point); },
  };
  window.map.marker = marker; marker.fire();
};
document.getElementById('choose-address-btn').onclick = () => {
  input('element[fullAddress]').value = document.getElementById('address-found-text').textContent;
  document.getElementById('address-found-container').hidden = true;
  report();
};
document.getElementById('fixture-move-marker').onclick = () => {
  window.map.marker?.setLatLng([48.857, 2.353]); window.map.marker?.fire();
};
window.checkAndSend = () => {
  document.getElementById('fixture-error')?.remove();
  report();
  const complete = input('element[fullAddress]').value
    && Number(lat.value) && Number(lng.value)
    && input('data[fixture_identity_2026]').value && input('data[fixture_email_2026]').value
    && document.getElementById('fixture-consent-2026').checked
    && Array.from(form.querySelectorAll('.new-file-fields-list input[type=file]')).filter(f=>f.files.length===1).length === 2;
  if (!complete) {
    const error = document.createElement('p'); error.id='fixture-error'; error.className='form-error error';
    error.textContent='Vérifiez la localisation, les photos, les informations et le règlement.';
    document.getElementById('fixture-toolbar').appendChild(error); return;
  }
  // Même nettoyage que le client tiers : le template vide n'est pas une pièce jointe.
  form.querySelectorAll('input[type=file]').forEach(control => { if (!control.files.length) control.remove(); });
  // Même sélection trop large que checkAndSend officiel : le bridge doit bloquer /login.
  document.querySelectorAll('form').forEach(candidate => candidate.submit());
};
form.addEventListener('submit', event => { event.preventDefault(); window.checkAndSend(); });
setTimeout(report, 1500);
`;

function formHtml() {
  let html = OFFICIAL_SUBMISSION_FIXTURE_HTML.replace(/<script>[\s\S]*?<\/script>/, '');
  html = html.replace('min-width: 720px', 'min-width: 0px').replace('min-width: 840px', 'min-width: 0px');
  html = html.replaceAll('fixture-address', 'input-address').replaceAll('fixture-latitude', 'input-latitude').replaceAll('fixture-longitude', 'input-longitude');
  html = html.replace('<form class=', `<aside id="fixture-toolbar"><strong>RECETTE LOCALE · 127.0.0.1</strong>
    <button type="button" id="fixture-test-identity">Infos fictives</button>
    <button type="button" id="fixture-report">Contrôler les champs</button>
    <label for="fixture-consent-2026">Accepter le règlement (recette locale)</label><p id="fixture-state"></p></aside><form class=`);
  html = html.replace('<h2>Localisation</h2>', `<h2>Localisation</h2><div class="fixture-map">
    <button type="button" class="leaflet-control-draggable-marker">Repère officiel simulé</button>
    <button type="button" id="fixture-move-marker">Déplacer le repère</button>
    <div id="address-found-container" hidden><p id="address-found-text"></p><button type="button" id="choose-address-btn">Choisir ce point précis</button></div></div>`);
  const parts = ['streetNumber', 'streetAddress', 'postalCode', 'addressLocality', 'addressCountry'];
  html = html.replace('</form>', parts.map(key => `<input type="hidden" id="input-${key}" name="element[address][${key}]" />`).join('') + '</form>');
  html = html.replace('id="fixture-submit" type="submit"', 'id="element-form-submit-btn" type="button" onclick="checkAndSend()"');
  html = html.replace('</head>', `<style>#fixture-toolbar{padding:10px;border:2px solid #cc481c;border-radius:12px}#fixture-toolbar button{margin:6px 0;width:auto;font-size:13px;padding:6px 10px}#fixture-state{font-size:12px}.fixture-map{border:1px solid #ddd;padding:8px;border-radius:12px}#element-form-submit-btn{position:fixed;bottom:8px;left:16px;width:calc(100% - 32px);z-index:100}body{padding-bottom:80px}</style></head>`);
  return html.replace('</body>', `<script>${client}</script></body>`);
}

export function createOfficialSubmissionFixtureServer({ responseDelayMs } = {}) {
  const records = [], events = [], unexpectedWrites = [];
  return createServer(async (request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1:8791');
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Content-Security-Policy', "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; form-action 'self'");
    if (url.pathname === '/__stats') {
      response.setHeader('Content-Type', 'application/json');
      response.end(JSON.stringify({ submissions: records, events, unexpectedWrites })); return;
    }
    if (url.pathname === '/__events') {
      try { events.push(JSON.parse(url.searchParams.get('state'))); } catch {}
      response.end('ok'); return;
    }
    if (url.pathname === '/elements/add' && request.method === 'POST') {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const body = Buffer.concat(chunks).toString('latin1');
      const field = (name) => body.split(`name="${name}"`)[1]?.split('\r\n\r\n')[1]?.split('\r\n')[0];
      const record = {
        platform: /Android/.test(request.headers['user-agent'] ?? '') ? 'android' : 'ios',
        scenario: url.searchParams.get('scenario'),
        latitude: Number(field('element[geo][latitude]')),
        longitude: Number(field('element[geo][longitude]')),
        files: (body.match(/filename="[^"]+"/g) ?? []).length,
        receivedAt: new Date().toISOString(),
      };
      records.push(record);
      console.log(JSON.stringify({ localSubmission: records.length, ...record }));
      await new Promise(resolve => setTimeout(resolve, responseDelayMs ?? (record.scenario === 'slow' ? 50_000 : 3000)));
      if (record.scenario === 'http500') {
        response.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
        // Une vraie erreur peut renvoyer le formulaire complet dans un nouveau document.
        response.end(formHtml().replace('<body>', '<body><p class="form-error error" role="alert">Erreur 500 simulée localement : vérifiez la réception avant tout nouvel envoi.</p>')); return;
      }
      response.writeHead(303, { Location: `/map#/fiche/element/local-${records.length}` }); response.end(); return;
    }
    if (!['GET', 'HEAD'].includes(request.method)) {
      unexpectedWrites.push({ method: request.method, path: url.pathname });
    }
    response.setHeader('Content-Type', 'text/html; charset=utf-8');
    if (url.pathname === '/map') {
      response.end('<!doctype html><html lang="fr"><body><div class="flash-message success">Contribution enregistrée — reçu local de test.</div></body></html>'); return;
    }
    if (url.pathname === '/elements/add') { response.end(formHtml()); return; }
    response.statusCode = 404; response.end('Not found');
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createOfficialSubmissionFixtureServer().listen(8791, '127.0.0.1', () => console.log('Fixture locale uniquement : http://127.0.0.1:8791/elements/add'));
}
