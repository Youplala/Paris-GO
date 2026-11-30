import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { parseHTML } from 'linkedom';
import { renderMetrics } from '../site/assets/metrics.mjs';

const html = await readFile(new URL('../site/index.html', import.meta.url), 'utf8');

test('regenerated metrics replace the landing counts and percentage without changing the HTML', () => {
  const { document } = parseHTML(html);
  renderMetrics(document, { archivePhotos: 25_000, recaptures: 6_000, contributors: 321 });
  const count = (id) => document.querySelector(`[data-metric="${id}"]`).textContent.replace(/\s/g, '');
  assert.equal(count('archivePhotos'), '25000');
  assert.equal(count('recaptures'), '6000');
  assert.equal(count('contributors'), '321');
  assert.equal(document.getElementById('pct').textContent.replace(/\s/g, ''), '24%');
});

test('missing metrics leave the corresponding HTML fallbacks and valid zero counts still render', () => {
  const { document } = parseHTML(html);
  const pct = document.getElementById('pct');
  const initialPercent = pct.textContent;
  const archive = document.querySelector('[data-metric="archivePhotos"]');
  const initialArchive = archive.textContent;
  renderMetrics(document, { archivePhotos: null, recaptures: 0, contributors: '321' });
  assert.equal(archive.textContent, initialArchive);
  assert.equal(pct.textContent, initialPercent);
  assert.equal(document.querySelector('[data-metric="recaptures"]').textContent, '0');
});
