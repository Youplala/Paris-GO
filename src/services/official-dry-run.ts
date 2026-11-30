/**
 * Dépôt à blanc (développement uniquement) : le vrai formulaire de l'Observatoire se charge, les
 * photos s'y joignent comme d'habitude, mais l'envoi final est intercepté dans la page et rien ne
 * part. Sert à rejouer le parcours complet sans créer de contribution réelle.
 *
 * Activé seulement si `__DEV__` ET `EXPO_PUBLIC_OFFICIAL_SUBMISSION_DRY_RUN=1` au lancement de
 * Metro : un build de production ne peut pas l'allumer.
 */
export const OFFICIAL_SUBMISSION_DRY_RUN =
  __DEV__ && process.env.EXPO_PUBLIC_OFFICIAL_SUBMISSION_DRY_RUN === '1';

export type DryRunField = { name: string; filled: boolean; preview?: string; required?: boolean };
export type DryRunFile = { name: string; fileName: string; size: number; type: string };
export type DryRunReport = {
  via: 'form' | 'fetch' | 'xhr';
  url?: string;
  /** Requêtes d'écriture bloquées pendant la même tentative (ex. le /login vide du site). */
  alsoBlocked?: string[];
  fields: DryRunField[];
  files: DryRunFile[];
  invalid: string[];
};

/**
 * Script idempotent, injecté avant le contenu puis à chaque fin de chargement. Il bloque toutes
 * les voies d'envoi : `form.submit()` (utilisé par GoGoCarto), `requestSubmit`, l'événement
 * submit, et toute requête fetch / XHR autre que GET ou HEAD.
 */
export function buildOfficialDryRunScript() {
  return `
    (() => {
      if (window.__parisGoDryRun) return;
      window.__parisGoDryRun = true;
      const post = (message) => window.ReactNativeWebView?.postMessage(JSON.stringify(message));
      const isRequired = (control) => Boolean(control.required || control.hasAttribute?.('required'));
      const describe = (form) => {
        const fields = [];
        const files = [];
        const invalid = [];
        const controls = form ? Array.from(form.querySelectorAll('input, textarea, select')) : [];
        for (const control of controls) {
          const name = control.name || control.id || '';
          if (!name || ['submit', 'button', 'reset'].includes(control.type)) continue;
          // Jetons techniques du site : du bruit dans le compte rendu.
          if (/_token|csrf/i.test(name)) continue;
          if (control.type === 'file') {
            for (const file of Array.from(control.files || [])) {
              files.push({ name, fileName: file.name, size: file.size, type: file.type });
            }
            if (isRequired(control) && !(control.files && control.files.length)) invalid.push(name);
            continue;
          }
          if ((control.type === 'checkbox' || control.type === 'radio') && !control.checked) continue;
          const value = String(control.value ?? '').trim();
          if (control.type === 'hidden' && !value) continue;
          fields.push({ name, filled: value.length > 0, preview: value.slice(0, 60), required: isRequired(control) });
          if (isRequired(control) && !value) invalid.push(name);
        }
        return { fields, files, invalid };
      };
      const block = (via, form, url) => {
        post({ type: 'dry-run-blocked', report: { via, url, ...describe(form) } });
      };
      const prototype = window.HTMLFormElement.prototype;
      prototype.submit = function () { block('form', this); };
      prototype.requestSubmit = function () { block('form', this); };
      // Annulé dès la capture (rien ne peut le relancer), mais les autres écouteurs s'exécutent
      // encore : le compte rendu attend qu'ils aient fini pour montrer le formulaire tel qu'envoyé.
      window.addEventListener('submit', (event) => {
        event.preventDefault();
        const form = event.target;
        setTimeout(() => block('form', form), 0);
      }, true);
      const isWrite = (method) => !['GET', 'HEAD'].includes(String(method || 'GET').toUpperCase());
      const originalFetch = window.fetch;
      if (originalFetch) {
        window.fetch = function (input, init) {
          const method = (init && init.method) || (input && input.method);
          if (isWrite(method)) {
            const url = typeof input === 'string' ? input : input && input.url;
            block('fetch', document.querySelector('form[name="element"]'), url);
            return Promise.reject(new Error('Paris GO : envoi bloqué (dépôt à blanc)'));
          }
          return originalFetch.apply(this, arguments);
        };
      }
      const open = window.XMLHttpRequest && window.XMLHttpRequest.prototype.open;
      const send = window.XMLHttpRequest && window.XMLHttpRequest.prototype.send;
      if (open && send) {
        window.XMLHttpRequest.prototype.open = function (method, url) {
          this.__parisGoWrite = isWrite(method);
          this.__parisGoUrl = url;
          return open.apply(this, arguments);
        };
        window.XMLHttpRequest.prototype.send = function () {
          if (this.__parisGoWrite) {
            block('xhr', document.querySelector('form[name="element"]'), this.__parisGoUrl);
            return;
          }
          return send.apply(this, arguments);
        };
      }
    })(); true;
  `;
}

const kb = (size: number) =>
  size >= 1_000_000 ? `${(size / 1_000_000).toFixed(1).replace('.', ',')} Mo` : `${Math.round(size / 1000)} Ko`;

/** Le compte rendu montré après l'interception : ce qui serait parti, sans rien envoyer. */
export function describeDryRunReport(report: DryRunReport): string {
  const filled = report.fields.filter((field) => field.filled);
  const lines = [
    report.via === 'form'
      ? 'Le formulaire a passé les vérifications du site : l’envoi final a été intercepté. Rien n’a été envoyé à l’Observatoire.'
      : 'Rien n’a été envoyé à l’Observatoire.',
    '',
    `Photos jointes : ${report.files.length}`,
    ...report.files.map((file) => `· ${file.fileName} (${file.type || 'type inconnu'}, ${kb(file.size)})`),
    '',
    `Champs remplis : ${filled.length} sur ${report.fields.length}`,
    ...filled.slice(0, 12).map((field) => `· ${field.name} : ${field.preview}`),
  ];
  if (report.invalid.length) lines.push('', `Obligatoires encore vides : ${report.invalid.join(', ')}`);
  if (report.via !== 'form') lines.push('', `Requête bloquée (${report.via}) : ${report.url ?? '?'}`);
  if (report.alsoBlocked?.length) lines.push('', `Aussi bloqué : ${report.alsoBlocked.join(', ')}`);
  return lines.join('\n');
}
