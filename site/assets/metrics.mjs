const count = new Intl.NumberFormat('fr-FR');
const percent = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 1 });
const isCount = (value) => Number.isSafeInteger(value) && value >= 0;

export function renderMetrics(document, metrics) {
  if (!metrics) return;
  for (const element of document.querySelectorAll('[data-metric]')) {
    const value = metrics[element.dataset.metric];
    if (isCount(value)) element.textContent = count.format(value);
  }
  const { recaptures, archivePhotos } = metrics;
  if (isCount(recaptures) && isCount(archivePhotos) && archivePhotos > 0) {
    document.getElementById('pct').textContent = percent.format(recaptures / archivePhotos);
  }
}
