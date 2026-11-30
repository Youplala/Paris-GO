/**
 * Le site restaure son dernier brouillon global depuis localStorage. À l'ouverture, repartir
 * des valeurs HTML du serveur empêche d'associer une nouvelle photo au GPS du dépôt précédent.
 * Réinjecter les scripts ensuite ne touche jamais aux modifications de la personne.
 */
export function buildOfficialFormSessionScript() {
  return `
    (() => {
      if (window.__parisGoFormSessionReady) return;
      const form = document.querySelector('form[name="element"], form#fixture-form');
      if (!form) return;
      window.__parisGoFormSessionReady = true;
      form.querySelectorAll('input, textarea, select').forEach((control) => {
        if (control.type === 'file' || control.type === 'submit' || control.type === 'button') return;
        // La taxonomie et les métadonnées cachées sont gérées par le site, pas par le brouillon.
        if (control.closest?.('#field-taxonomy, .taxonomy-picker-container')) return;
        if (control.type === 'hidden' && !/^element\\[(geo|address)\\]/.test(control.name || '')) return;
        if (control.tagName === 'SELECT') return;
        if (control.type === 'checkbox' || control.type === 'radio') {
          control.checked = control.hasAttribute('checked');
        } else {
          control.value = control.defaultValue ?? control.getAttribute('value') ?? '';
        }
      });
    })(); true;
  `;
}

/** Le reçu ne reçoit jamais les scripts de préremplissage ni les octets des photos. */
export function buildOfficialReceiptScript() {
  return `
    (() => {
      const inspect = () => {
        const receipt = document.querySelector('.flash-message.success, .alert-success');
        if (!receipt?.textContent?.trim()) return;
        window.ReactNativeWebView?.postMessage(JSON.stringify({ type: 'success' }));
      };
      inspect();
      if (!window.__parisGoReceiptObserver) {
        window.__parisGoReceiptObserver = new MutationObserver(inspect);
        window.__parisGoReceiptObserver.observe(document.documentElement, { childList: true, subtree: true });
      }
    })(); true;
  `;
}

/**
 * GoGoCarto valide via checkAndSend puis jQuery appelle form.submit(), sans événement DOM
 * submit. Le verrou doit donc couvrir aussi cette méthode native. Il ne lance aucun envoi.
 */
export function buildOfficialSubmissionLifecycleScript(documentId: string, unresolvedAttempt = false) {
  return `
    (() => {
      if (window.__parisGoSubmissionGuard) {
        // Une réinjection peut fermer le verrou, jamais annuler une tentative existante.
        window.__parisGoSubmissionGuard.sending ||= ${unresolvedAttempt};
        window.__parisGoSubmissionGuard.documentId = ${JSON.stringify(documentId)};
        return;
      }
      const guard = { sending: ${unresolvedAttempt}, documentId: ${JSON.stringify(documentId)} };
      window.__parisGoSubmissionGuard = guard;
      const isOfficialForm = (form) => form?.matches?.('form[name="element"], form#fixture-form');
      // checkAndSend du site fait $("form").submit() : le login caché est sélectionné aussi.
      // Seul le dépôt est autorisé dans ce document, y compris avant que son envoi commence.
      const isOtherForm = (form) => !isOfficialForm(form)
        && Boolean(document.querySelector?.('form[name="element"], form#fixture-form'));
      const send = (message) => window.ReactNativeWebView?.postMessage(JSON.stringify(message));
      const start = () => {
        if (guard.sending) return false;
        guard.sending = true;
        send({ type: 'submission-started', documentId: guard.documentId });
        return true;
      };
      const prototype = window.HTMLFormElement.prototype;
      const submit = prototype.submit;
      prototype.submit = function () {
        if (isOtherForm(this)) return;
        if (isOfficialForm(this) && !start()) return;
        return submit.apply(this, arguments);
      };
      document.addEventListener('submit', (event) => {
        if (isOtherForm(event.target) || (isOfficialForm(event.target) && guard.sending)) {
          event.preventDefault();
          event.stopImmediatePropagation();
        }
      }, true);
      window.addEventListener('submit', (event) => {
        if (isOfficialForm(event.target) && !event.defaultPrevented) start();
      });
      // Le bouton du site est type=button : une erreur de validation ne produit pas de submit.
      document.addEventListener('click', (event) => {
        const button = event.target?.closest?.('#element-form-submit-btn');
        if (!button) return;
        if (guard.sending) {
          event.preventDefault();
          event.stopImmediatePropagation();
          return;
        }
        window.setTimeout(() => {
          if (guard.sending) return;
          const invalid = Array.from(document.querySelectorAll('.error, .invalid'))
            .find((node) => node.getClientRects().length > 0);
          if (!invalid) return;
          document.documentElement.classList.remove('paris-go-compact');
          invalid.scrollIntoView({ block: 'center' });
          send({ type: 'form-error', message: 'Vérifiez les champs signalés dans le formulaire, la localisation et le règlement.' });
        }, 0);
      }, true);
    })(); true;
  `;
}
