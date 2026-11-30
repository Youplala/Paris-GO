/* Paris GO — page d'accueil : paires avant/après, grille vivante, récit de l'app, mini-quiz.
   Données : assets/data/vitrine.json, généré par scripts/build-game-data.mjs depuis le snapshot. */
import { renderMetrics } from './metrics.mjs';

(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const fmt = new Intl.NumberFormat('fr-FR');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const BUCKETS = [
    { key: 'untouched', label: 'Aucune photo refaite', color: 'rgba(204, 72, 28, 0.55)' },
    { key: 'started', label: 'Commencé', color: '#f0b642' },
    { key: 'halfway', label: 'Bien avancé', color: '#4f8a6b' },
    { key: 'complete', label: 'Terminé', color: '#153953' },
  ];
  /** Mêmes seuils que l'écran Bilan de l'app (src/utils/community-stats.ts). */
  const bucketOf = (photos, done) => {
    const r = photos ? done / photos : 0;
    if (r <= 0) return 0;
    if (r < 0.25) return 1;
    if (r < 1) return 2;
    return 3;
  };

  let data = null;
  let prefix = 'https://i0.wp.com/';
  const img = (path, w) => prefix + path + '?ssl=1&w=' + w;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const capitalise = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const width = () => Math.min(1600, Math.round(Math.max(window.innerWidth * 0.6, 600) * Math.min(window.devicePixelRatio || 1, 2) / 100) * 100);
  const shuffle = (list) => {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  // ---------- Comparateur ----------
  function bindCompare(root, range) {
    const set = (v) => { root.style.setProperty('--split', v + '%'); range.value = v; };
    range.addEventListener('input', () => { root.dataset.touched = '1'; set(+range.value); });
    // Sur ordinateur, la ligne suit la souris : on balaie les années comme une lampe torche.
    if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
      root.addEventListener('pointermove', (e) => {
        if (range.disabled) return;
        const r = root.getBoundingClientRect();
        root.dataset.touched = '1';
        set(Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100)));
      });
    }
    return set;
  }
  function wiggle(root, set) {
    if (reducedMotion) return set(50);
    delete root.dataset.touched;
    const keys = [[0, 50], [700, 80], [1600, 20], [2400, 50]];
    const start = performance.now() + 500;
    root.dataset.animation = String(start);
    const step = (t) => {
      const e = t - start;
      if (root.dataset.touched || root.dataset.animation !== String(start)) return;
      if (e < 0) return requestAnimationFrame(step);
      let k = keys.length - 1;
      for (let i = 1; i < keys.length; i++) if (e < keys[i][0]) { k = i; break; }
      const [t0, v0] = keys[k - 1], [t1, v1] = keys[k];
      const p = Math.min(1, (e - t0) / (t1 - t0));
      set(v0 + (v1 - v0) * (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2));
      if (e < keys[keys.length - 1][0]) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // ---------- Hero ----------
  const heroSet = bindCompare($('hero-compare'), $('hero-range'));
  let heroQueue = [];
  let heroPhoto;
  function loadPhoto(id, src, alt) {
    const image = $(id);
    image.hidden = true;
    image.alt = alt;
    return new Promise((resolve) => {
      const fail = () => {
        clearTimeout(timeout);
        image.onload = null;
        image.onerror = null;
        resolve(false);
      };
      const timeout = setTimeout(fail, 12000);
      image.onload = () => { clearTimeout(timeout); image.hidden = false; resolve(true); };
      image.onerror = fail;
      image.src = src;
    });
  }
  function credit(photo) {
    return '1970 · ' + esc(photo.author1970) + ', BHVP'
      + (photo.callNumber ? ' · ' + esc(photo.callNumber) : '')
      + '<br>Aujourd’hui · ' + esc(photo.author || 'Contributeur anonyme') + ', Observatoire photo participatif';
  }
  async function showHero() {
    if (!heroQueue.length) heroQueue = shuffle(data.pairs);
    const p = heroPhoto = heroQueue.pop();
    const range = $('hero-range');
    const next = $('hero-next');
    const caption = $('hero-caption');
    range.disabled = true;
    next.disabled = true;
    $('hero-full').disabled = true;
    caption.textContent = 'Chargement du comparatif…';
    const [before, after] = await Promise.all([
      loadPhoto('hero-before', img(p.before, width()), 'En 1970 : ' + p.place),
      loadPhoto('hero-after', img(p.after, width()), 'Aujourd’hui : ' + p.place),
    ]);
    next.disabled = false;
    if (!before || !after) {
      heroSet(before ? 100 : 0);
      caption.textContent = 'Le comparatif est incomplet. Essayez une autre rue.';
      return;
    }
    caption.innerHTML = '<b>' + esc(capitalise(p.place || 'Paris')) + '</b><br>' + credit(p);
    range.disabled = false;
    $('hero-full').disabled = false;
    wiggle($('hero-compare'), heroSet);
  }
  $('hero-next').addEventListener('click', showHero);
  const viewerSplit = bindCompare($('landing-viewer-compare'), $('landing-viewer-range'));
  $('hero-full').addEventListener('click', () => {
    const viewer = $('landing-viewer');
    $('landing-viewer-title').textContent = capitalise(heroPhoto.place || 'Paris');
    $('landing-viewer-credit').innerHTML = credit(heroPhoto);
    $('landing-viewer-before').src = $('hero-before').src;
    $('landing-viewer-before').alt = $('hero-before').alt;
    $('landing-viewer-after').src = $('hero-after').src;
    $('landing-viewer-after').alt = $('hero-after').alt;
    viewerSplit(+$('hero-range').value);
    viewer.showModal();
  });

  // ---------- Grille ----------
  function drawGrid() {
    const svg = $('grid-svg');
    const sq = data.squares;
    let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
    for (const q of sq) { w = Math.min(w, q[0]); s = Math.min(s, q[1]); e = Math.max(e, q[2]); n = Math.max(n, q[3]); }
    const kx = Math.cos(((s + n) / 2) * Math.PI / 180);
    const scale = 1000 / ((e - w) * kx);
    const H = (n - s) * scale;
    svg.setAttribute('viewBox', '0 0 1000 ' + H.toFixed(1));
    const cx = 500, cy = H / 2;
    const counts = [0, 0, 0, 0];
    const frag = document.createDocumentFragment();
    for (const q of sq) {
      const b = bucketOf(q[4], q[5]);
      counts[b]++;
      const x = (q[0] - w) * kx * scale, y = (n - q[3]) * scale;
      const rw = (q[2] - q[0]) * kx * scale, rh = (q[3] - q[1]) * scale;
      const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      r.setAttribute('x', x.toFixed(1)); r.setAttribute('y', y.toFixed(1));
      r.setAttribute('width', rw.toFixed(1)); r.setAttribute('height', rh.toFixed(1));
      r.setAttribute('fill', BUCKETS[b].color);
      r.dataset.p = q[4]; r.dataset.d = q[5];
      const dist = Math.hypot(x + rw / 2 - cx, y + rh / 2 - cy);
      r.style.transitionDelay = Math.round(dist * 1.4) + 'ms';
      frag.appendChild(r);
    }
    svg.appendChild(frag);
    $('legend').innerHTML = BUCKETS.map((b, i) => '<li><i style="background:' + b.color + '"></i>' + b.label + '<b>' + fmt.format(counts[i]) + '</b></li>').join('');
    if (data.generatedAt) $('grid-date').textContent = 'Relevé du ' + new Date(data.generatedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) + '.';

    const fig = svg.closest('.grid-map');
    if (!reducedMotion && 'IntersectionObserver' in window) {
      fig.classList.add('pre');
      const io = new IntersectionObserver((entries) => {
        if (entries.some((en) => en.isIntersecting)) { fig.classList.remove('pre'); io.disconnect(); }
      }, { threshold: 0.25 });
      io.observe(fig);
    }
    const tip = $('grid-tip');
    const squares = [...svg.querySelectorAll('rect')];
    let hot = null;
    let selected = -1;
    const hide = () => {
      tip.hidden = true;
      hot?.classList.remove('hot');
    };
    const show = (r, clientX, clientY) => {
      hide();
      hot = r;
      r.classList.add('hot');
      const p = +r.dataset.p, d = +r.dataset.d;
      tip.textContent = fmt.format(d) + ' sur ' + fmt.format(p) + ' photo' + (p > 1 ? 's' : '') + ' refaite' + (d > 1 ? 's' : '');
      const box = fig.getBoundingClientRect();
      tip.hidden = false;
      const left = Math.max(tip.offsetWidth / 2, Math.min(box.width - tip.offsetWidth / 2, clientX - box.left));
      tip.style.left = left + 'px';
      tip.style.top = Math.max(tip.offsetHeight + 12, clientY - box.top) + 'px';
    };
    const showPointer = (event) => {
      const square = event.target.closest('rect');
      if (square) show(square, event.clientX, event.clientY);
      else hide();
    };
    svg.addEventListener('pointermove', (event) => { if (event.pointerType !== 'touch') showPointer(event); });
    svg.addEventListener('click', showPointer);
    svg.addEventListener('pointerleave', (event) => { if (event.pointerType !== 'touch') hide(); });
    svg.addEventListener('blur', hide);
    svg.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') hide();
      const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key];
      if (!step || !squares.length) return;
      event.preventDefault();
      selected = (selected + step + squares.length) % squares.length;
      const square = squares[selected];
      const rect = square.getBoundingClientRect();
      show(square, rect.x + rect.width / 2, rect.y + rect.height / 2);
    });
  }

  // ---------- Récit de l'application ----------
  function bindStory() {
    const screens = [...document.querySelectorAll('.phone .screen')];
    const steps = [...document.querySelectorAll('.step')];
    if (!('IntersectionObserver' in window)) return steps.forEach((s) => s.classList.add('is-active'));
    const io = new IntersectionObserver((entries) => {
      for (const en of entries) {
        if (!en.isIntersecting) continue;
        steps.forEach((s) => s.classList.toggle('is-active', s === en.target));
        screens.forEach((sc) => sc.classList.toggle('is-active', sc.dataset.screen === en.target.dataset.screen));
      }
    }, { rootMargin: '-45% 0px -45% 0px' });
    steps.forEach((s) => io.observe(s));
    steps[0].classList.add('is-active');
  }

  // ---------- Mini-quiz ----------
  const quizSet = bindCompare($('quiz-compare'), $('quiz-range'));
  function label(place) {
    const m = /^\s*(?:\d+\s*(?:bis|ter)?\s*,?\s*)?([^,]+?)\s*(?:,\s*(75\d{3}))?(?:\s+Paris)?\s*$/i.exec(place || '');
    const street = capitalise(((m && m[1]) || place || 'Paris').trim());
    let arr = '';
    if (m && m[2]) {
      let k = parseInt(m[2].slice(2), 10);
      if (k === 116) k = 16;
      arr = k === 1 ? '1er' : k + 'e';
    }
    return { street, arr };
  }
  async function newQuiz() {
    const pool = shuffle(data.pairs);
    const answer = pool[0];
    const a = label(answer.place);
    const choices = [answer];
    for (const p of pool.slice(1)) {
      const l = label(p.place);
      if (l.street !== a.street && (!a.arr || l.arr !== a.arr) && choices.every((c) => label(c.place).street !== l.street)) choices.push(p);
      if (choices.length === 3) break;
    }
    const cmp = $('quiz-compare');
    cmp.classList.add('locked');
    $('quiz-range').disabled = true;
    quizSet(100);
    $('quiz-credit').textContent = '';
    $('quiz-q').textContent = 'Chargement de la photo…';
    $('quiz-after-row').hidden = true;
    const box = $('quiz-choices');
    box.innerHTML = '';
    const before = await loadPhoto('quiz-before', img(answer.before, 1000), 'Photographie de Paris prise en 1970');
    if (!before) {
      $('quiz-q').textContent = 'Cette photo est indisponible. Essayez une autre rue.';
      $('quiz-after-row').hidden = false;
      return;
    }
    const after = loadPhoto('quiz-after', img(answer.after, 1000), 'La même rue aujourd’hui');
    $('quiz-credit').textContent = '1970 · ' + answer.author1970 + ', BHVP';
    $('quiz-q').textContent = 'Où a été prise cette photo ?';
    for (const c of shuffle(choices)) {
      const l = label(c.place);
      const b = document.createElement('button');
      b.type = 'button';
      b.innerHTML = esc(l.street) + (l.arr ? '<small>' + l.arr + '</small>' : '');
      b.addEventListener('click', async () => {
        const ok = c === answer;
        [...box.children].forEach((x) => { x.disabled = true; });
        b.classList.add(ok ? 'right' : 'wrong');
        if (!ok) [...box.children].find((x) => x.dataset.answer)?.classList.add('right');
        const title = ok ? 'Bien vu !' : 'C’était ' + a.street + '.';
        const pairReady = await after;
        $('quiz-q').textContent = title + (pairReady ? ' Glissez pour voir la rue aujourd’hui.' : ' La photo d’aujourd’hui est indisponible.');
        if (pairReady) {
          $('quiz-credit').innerHTML = credit(answer);
          cmp.classList.remove('locked');
          $('quiz-range').disabled = false;
          wiggle(cmp, quizSet);
        }
        $('quiz-after-row').hidden = false;
      });
      if (c === answer) b.dataset.answer = '1';
      box.appendChild(b);
    }
  }
  $('quiz-next').addEventListener('click', newQuiz);

  // ---------- Chargement ----------
  fetch('assets/data/vitrine.json', { signal: AbortSignal.timeout(12000) })
    .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
    .then((json) => {
      renderMetrics(document, json?.metrics);
      if (!json?.pairs?.length || !json.squares?.length) throw new Error('Vitrine incomplète');
      data = json;
      prefix = json.imagePrefix || prefix;
      showHero();
      drawGrid();
      newQuiz();
    })
    .catch(() => {
      $('hero-caption').textContent = 'Le comparatif est temporairement indisponible.';
      $('grid-date').textContent = 'La grille est temporairement indisponible.';
      $('quiz-q').textContent = 'L’échauffement est temporairement indisponible.';
    });
  bindStory();
})();
