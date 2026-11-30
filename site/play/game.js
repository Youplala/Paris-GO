/* Parisdle — le jeu de Paris GO
   Une photo de 1970, une carte d'aujourd'hui : posez votre repère.
   Données : photos.json, généré par scripts/build-game-data.mjs depuis le snapshot public.
   Tout reste dans le navigateur : scores, réglages et parties sont dans localStorage. */
import { dailyPhotos, dayNumber, distanceMetres, isDailyDate, parisDate, parisMidnight, ROUNDS, spread } from './daily.mjs';
import { DEFAULT_SETTINGS, HINT_FULL_COST, HINT_PEEK_COST, MAX_POINTS, normalizeGameStorage, readGameStorage } from './storage.mjs';
import { distanceToSquare, missionPool, nearestPointInSquare, photoSequence, squareCenter, squareContains, squareFeature } from './mission.mjs';

(() => {
  'use strict';

  const GAME_NAME = 'Parisdle';
  /** Le maximum dans ce rayon, puis décroissance douce : trouver le bon quartier rapporte déjà. */
  const PERFECT_RADIUS = 25;
  const DECAY_METRES = 1600;
  const SITE_URL = 'https://youplala.github.io/Paris-GO/';
  const FICHE_URL = 'https://observatoire-photo.paris/map#/fiche/';
  const STORE_KEY = 'parisgo-jeu-v1';
  const PARIS = [[2.2242, 48.8156], [2.4699, 48.9022]];
  const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';

  const $ = (id) => document.getElementById(id);
  const maplibregl = window.maplibregl;
  const fmtInt = new Intl.NumberFormat('fr-FR');
  const fmtKm = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Calculs ----------
  function pointsFor(d) {
    if (d == null) return 0;
    if (d <= PERFECT_RADIUS) return MAX_POINTS;
    return Math.round(MAX_POINTS * Math.exp(-(d - PERFECT_RADIUS) / DECAY_METRES));
  }
  function formatDistance(m) {
    if (m == null) return '—';
    return m < 1000 ? Math.round(m) + ' m' : fmtKm.format(m / 1000) + ' km';
  }
  function tier(r) {
    if (r.d != null && r.d <= 50) return 5;
    if (r.pts >= 4000) return 4;
    if (r.pts >= 2500) return 3;
    if (r.pts >= 1000) return 2;
    return 1;
  }
  const EMOJI = { 5: '🎯', 4: '🟩', 3: '🟨', 2: '🟧', 1: '🟥' };
  const STAMP = { 5: 'Dans le mille', 4: 'Bien vu', 3: 'Pas loin', 2: 'Dans le coin', 1: 'Perdu' };
  /** Environ 80 m par minute de marche. */
  function walkLabel(d) {
    if (d == null) return '';
    const min = Math.round(d / 80);
    if (min < 1) return 'à deux pas';
    if (min >= 90) return 'à ' + fmtKm.format(min / 60) + '\u00a0h à pied';
    return 'à ' + min + '\u00a0min à pied';
  }
  function verdict(total) {
    if (total >= 21000) return 'Flâneur légendaire.';
    if (total >= 15000) return 'Un œil de Parisien.';
    if (total >= 9000) return 'Bon promeneur.';
    if (total >= 4000) return 'Touriste averti.';
    return 'Perdu dans le métro.';
  }
  function arrondissementNumber(place) {
    const m = /\b75(\d{3})\b/.exec(place || '');
    if (!m) return null;
    let n = parseInt(m[1], 10);
    if (n === 116) n = 16;
    return n >= 1 && n <= 20 ? n : null;
  }
  const arrLabel = (n) => (n === 1 ? '1er' : n + 'e');

  // ---------- Dates de Paris ----------
  function frenchDate(date) {
    return new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(date + 'T12:00:00Z'));
  }
  function untilParisMidnight() {
    const left = Math.max(0, Math.floor((parisMidnight() - Date.now()) / 1000));
    return Math.floor(left / 3600) + ' h ' + String(Math.floor((left % 3600) / 60)).padStart(2, '0');
  }

  // ---------- Tirages ----------
  function shuffle(list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  function freePick(settings) {
    let pool = allPhotos;
    let minSpread = 1200;
    if (settings.area === 'quartier') {
      pool = allPhotos.filter((p) => p.arr === settings.arr);
      minSpread = 200;
    }
    const recent = new Set(store.seen);
    const eligibleMissions = missionPool(missions, settings.area === 'quartier' ? settings.arr : null);
    const freshMissions = eligibleMissions.filter((p) => !recent.has(p.id));
    const mission = shuffle(freshMissions.length ? freshMissions : eligibleMissions)[0];
    const count = mission ? ROUNDS - 1 : ROUNDS;
    const fresh = pool.filter((p) => !recent.has(p.id));
    const picked = spread(shuffle(fresh.length >= count * 3 ? fresh : pool), count, minSpread);
    return photoSequence(picked.length >= count ? picked : shuffle(pool), mission, ROUNDS);
  }

  // ---------- Stockage local ----------
  let storageRepaired = false;
  let storageUnavailable = false;
  function load() {
    if (storageUnavailable) return null;
    const { data, repaired } = readGameStorage(() => localStorage.getItem(STORE_KEY));
    storageRepaired ||= repaired;
    return data;
  }
  const store = load() ?? normalizeGameStorage({}).data;
  function save(changes) {
    Object.assign(store, load(), changes);
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(store));
    } catch {
      storageUnavailable = true;
    }
  }
  function reportStorageRepair() {
    if (!storageRepaired) return;
    toast('Certaines données locales étaient illisibles. Les données valides ont été conservées.');
    storageRepaired = false;
  }

  // ---------- Images ----------
  let imagePrefix = 'https://i0.wp.com/';
  const imageUrl = (path, width) => imagePrefix + path + '?ssl=1&w=' + width;
  const photoWidth = () => Math.min(2000, Math.round(Math.max(window.innerWidth * 0.75, 700) * Math.min(window.devicePixelRatio || 1, 2) / 100) * 100);
  function preload(path, width) {
    const img = new Image();
    img.decoding = 'async';
    img.src = imageUrl(path, width);
  }

  // ---------- Carte : OpenFreeMap, sans clé ni traçage, aux teintes de l'app ----------
  let map;
  try {
    map = new maplibregl.Map({
      container: 'map',
      style: STYLE_URL,
      bounds: PARIS,
      fitBoundsOptions: { padding: 20 },
      maxBounds: [[2.05, 48.72], [2.64, 48.99]],
      minZoom: 10.5,
      maxZoom: 18.5,
      dragRotate: false,
      pitchWithRotate: false,
      attributionControl: false,
      locale: {
        'NavigationControl.ZoomIn': 'Zoomer sur le plan',
        'NavigationControl.ZoomOut': 'Dézoomer sur le plan',
        'AttributionControl.ToggleAttribution': 'Afficher les crédits de la carte',
      },
    });
  } catch {
    setStateOnLoadError('La carte ne peut pas s’ouvrir dans ce navigateur.');
    return;
  }
  let mapReady = false;
  let mapFailed = false;
  const mapStatus = $('map-status');
  $('map').appendChild(mapStatus);
  function showMapError() {
    clearTimeout(mapLoadId);
    mapFailed = true;
    mapReady = false;
    mapStatus.hidden = false;
    setAction('Carte indisponible', false);
  }
  map.on('error', () => {
    if (!mapReady && !styleReady) showMapError();
  });
  let mapLoadId = setTimeout(showMapError, 12000);
  map.on('idle', () => {
    if (!styleReady || mapFailed || mapReady) return;
    clearTimeout(mapLoadId);
    mapReady = true;
    updateAction();
    if (document.body.dataset.state === 'guess') startTimer();
  });
  $('map-retry').addEventListener('click', () => {
    mapFailed = false;
    styleReady = false;
    mapStatus.hidden = true;
    mapLoadId = setTimeout(showMapError, 12000);
    map.setStyle(STYLE_URL, { diff: false });
    updateAction();
  });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
  map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');
  map.on('webglcontextlost', showMapError);
  map.once('load', () => document.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'));
  new ResizeObserver(() => {
    map.resize();
    if (document.body.dataset.state === 'end' && atlasPoints.length) fitAtlas(0);
  }).observe($('map'));

  const PAINT = {
    background: { 'background-color': '#f4f1ec' },
    water: { 'fill-color': '#b8cfd9' },
    waterway: { 'line-color': '#b8cfd9' },
    park: { 'fill-color': '#dce7d4', 'fill-opacity': 1 },
    landcover_wood: { 'fill-color': '#dce7d4' },
    landuse_residential: { 'fill-color': '#efebe3' },
    building: { 'fill-color': '#e6dfd3', 'fill-outline-color': '#ddd5c8' },
    highway_minor: { 'line-color': '#fffdf9' },
    highway_major_inner: { 'line-color': '#ffffff' },
    highway_major_casing: { 'line-color': '#ddd5c8' },
  };
  let labelLayers = [];
  let styleReady = false;
  let contestSquares = [];
  let gridFeatures = [];
  let contestGridVisible = false;
  let activeSquares = [];
  let lineFeatures = [];
  const featureCollection = (features) => ({ type: 'FeatureCollection', features });
  map.on('style.load', () => {
    for (const [id, paint] of Object.entries(PAINT)) {
      if (!map.getLayer(id)) continue;
      for (const [k, v] of Object.entries(paint)) {
        try { map.setPaintProperty(id, k, v); } catch { /* propriété absente */ }
      }
    }
    labelLayers = [];
    for (const layer of map.getStyle().layers) {
      if (layer.type !== 'symbol') continue;
      labelLayers.push(layer.id);
      if (!/shield/.test(layer.id)) {
        try { map.setLayoutProperty(layer.id, 'text-field', ['coalesce', ['get', 'name:fr'], ['get', 'name']]); } catch { /* sans texte */ }
      }
      try {
        map.setPaintProperty(layer.id, 'text-color', layer.id.startsWith('water') ? '#4d6f80' : '#405561');
        map.setPaintProperty(layer.id, 'text-halo-color', '#f4f1ec');
      } catch { /* sans texte */ }
    }
    map.addSource('lines', { type: 'geojson', data: featureCollection(lineFeatures) });
    map.addLayer({
      id: 'lines', type: 'line', source: 'lines',
      filter: ['==', ['geometry-type'], 'LineString'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['case', ['==', ['get', 'kind'], 'selected'], '#a83516', '#0d2a3c'],
        'line-opacity': ['case', ['==', ['get', 'kind'], 'other'], 0.55, 1],
        'line-width': ['match', ['get', 'kind'], 'selected', 3, 'other', 2, 2.5],
        'line-dasharray': [0.1, 3],
      },
    });
    map.addLayer({
      id: 'recap-guesses', type: 'circle', source: 'lines',
      filter: ['==', ['geometry-type'], 'Point'],
      paint: {
        'circle-radius': ['case', ['==', ['get', 'kind'], 'selected'], 5.5, 3.5],
        'circle-color': ['case', ['==', ['get', 'kind'], 'selected'], '#a83516', '#365364'],
        'circle-stroke-width': 1.5,
        'circle-stroke-color': '#fffdf9',
      },
    });
    map.addSource('contest-grid', { type: 'geojson', data: featureCollection([]) });
    map.addLayer({
      id: 'contest-grid', type: 'line', source: 'contest-grid',
      paint: { 'line-color': '#315a71', 'line-opacity': ['interpolate', ['linear'], ['zoom'], 11, 0.19, 14, 0.43] },
    });
    map.addSource('contest-focus', { type: 'geojson', data: featureCollection([]) });
    const squareColor = ['match', ['get', 'kind'], 'guess', '#163d5a', '#b74723'];
    map.addLayer({ id: 'contest-fill', type: 'fill', source: 'contest-focus', paint: { 'fill-color': squareColor, 'fill-opacity': 0.23 } });
    map.addLayer({ id: 'contest-outline', type: 'line', source: 'contest-focus', paint: { 'line-color': squareColor, 'line-width': 2.5 } });
    styleReady = true;
    setContestGrid(contestGridVisible);
    setActiveSquares(activeSquares);
    applyLabels();
  });
  let labelsHidden = false;
  function setLabelsHidden(hidden) {
    labelsHidden = hidden;
    applyLabels();
  }
  function applyLabels() {
    if (!styleReady) return;
    for (const id of labelLayers) {
      try { map.setLayoutProperty(id, 'visibility', labelsHidden ? 'none' : 'visible'); } catch { /* couche absente */ }
    }
  }
  function setLines(pairs, selected = null) {
    lineFeatures = pairs.flatMap((pair, index) => {
      if (!pair) return [];
      const [a, b] = pair;
      const start = [a.lon, a.lat];
      const properties = { kind: selected == null ? 'round' : index === selected ? 'selected' : 'other' };
      const line = { type: 'Feature', properties, geometry: { type: 'LineString', coordinates: [start, [b.lon, b.lat]] } };
      if (selected == null) return [line];
      return [line, { type: 'Feature', properties, geometry: { type: 'Point', coordinates: start } }];
    });
    if (styleReady) map.getSource('lines')?.setData(featureCollection(lineFeatures));
  }
  function setContestGrid(visible) {
    contestGridVisible = visible;
    if (styleReady) map.getSource('contest-grid')?.setData(featureCollection(visible ? gridFeatures : []));
  }
  function setActiveSquares(squares) {
    activeSquares = squares;
    if (styleReady) map.getSource('contest-focus')?.setData(featureCollection(squares));
  }
  const pickedSquare = (guess) => guess && contestSquares.find((bounds) => squareContains(bounds, guess));

  let markers = [];
  function addPin(kind, at, opts = {}) {
    const el = document.createElement('div');
    el.className = 'pin-wrap';
    el.innerHTML = (opts.label ? '<span class="pin-label ' + kind + '">' + esc(opts.label) + '</span>' : '')
      + (opts.pulse ? '<span class="pulse"></span>' : '')
      + '<span class="pin pin-' + kind + ' pin-drop"></span>';
    const marker = new maplibregl.Marker({ element: el, anchor: 'bottom', draggable: !!opts.draggable }).setLngLat([at.lon, at.lat]).addTo(map);
    markers.push(marker);
    return marker;
  }
  function clearMap() {
    markers.forEach((m) => m.remove());
    markers = [];
    setLines([]);
    setContestGrid(false);
    setActiveSquares([]);
  }
  function fitTo(points, maxZoom, { duration = 900, reserveZoom = false } = {}) {
    const b = new maplibregl.LngLatBounds();
    points.forEach((p) => b.extend([p.lon, p.lat]));
    const box = $('map').getBoundingClientRect();
    const pad = Math.max(40, Math.min(90, Math.round(Math.min(box.width, box.height) * 0.16)));
    const padding = reserveZoom ? { top: pad, bottom: pad, left: pad, right: Math.max(94, pad) } : pad;
    map.fitBounds(b, { padding, maxZoom, duration: reducedMotion ? 0 : duration });
  }
  function resetView(duration = 600) {
    map.fitBounds(PARIS, { padding: 20, duration: reducedMotion ? 0 : duration });
  }
  /** La carte est un seul nœud déplacé d'un écran à l'autre. */
  function mountMap(slotId) {
    const slot = $(slotId);
    if ($('map').parentElement !== slot) slot.appendChild($('map'));
    map.getCanvas().setAttribute('aria-label', slotId === 'slot-dock'
      ? 'Plan de Paris. Flèches pour déplacer la carte, Entrée pour ' + (current()?.bounds ? 'choisir le carré' : 'poser le repère') + ', Espace pour valider.'
      : 'Plan de Paris avec les emplacements révélés.');
    requestAnimationFrame(() => map.resize());
  }

  // ---------- État ----------
  let allPhotos = [];
  let missions = [];
  let lobbyPhoto;
  let photosById = new Map();
  let arrCounts = new Map();
  const game = {
    kind: 'free', date: '', settings: null, photos: [], index: 0, rounds: [],
    guess: null, guessMarker: null, hintCost: 0, hintOpen: false, opponent: null,
  };
  let timerId = null;
  let blinkId = null;

  const setState = (s) => { document.body.dataset.state = s; };
  const current = () => game.photos[game.index];
  const total = () => game.rounds.reduce((s, r) => s + r.pts, 0);
  const isDaily = () => game.kind === 'daily';
  const playKey = () => game.kind === 'challenge' ? location.search : 'free';
  const stateSlot = () => game.kind === 'challenge' ? 'challenge' : 'active';
  const setNotice = (message = '') => {
    $('lobby-notice').textContent = message;
    $('lobby-notice').hidden = !message;
  };

  // ---------- Lobby ----------
  function renderSettings() {
    const s = store.settings;
    document.querySelectorAll('[data-setting]').forEach((b) => {
      const v = b.dataset.setting === 'timer' ? +b.dataset.value : b.dataset.value;
      const selected = s[b.dataset.setting] === v;
      b.setAttribute('aria-checked', String(selected));
      b.tabIndex = selected ? 0 : -1;
    });
    document.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(!!s.modes[b.dataset.mode])));
    $('arr-wrap').hidden = s.area !== 'quartier';
    $('arr-select').value = String(s.arr);
    const active = describeSettings(s).filter((label) => label !== 'Sans chrono' && label !== 'Tout Paris');
    $('free-summary').textContent = active.length ? active.join(' · ') : 'Tout Paris';
  }
  function describeSettings(s) {
    const chips = [s.timer ? s.timer + ' s par manche' : 'Sans chrono', s.area === 'quartier' ? arrLabel(s.arr) + ' arrondissement' : 'Tout Paris'];
    if (s.modes.blink) chips.push('Éclair');
    if (s.modes.mono) chips.push('Noir et blanc');
    if (s.modes.nozoom) chips.push('Sans loupe');
    if (s.modes.nolabels) chips.push('Sans noms');
    return chips;
  }
  function openLobby() {
    stopTimers();
    $('home-btn').disabled = false;
    setNotice();
    store.days = load()?.days ?? store.days;
    clearMap();
    setLabelsHidden(false);
    mountMap('slot-dock');
    setState('lobby');
    $('mode-label').textContent = '';
    renderSettings();
    showLobbyPair();
    const recent = (load() ?? store).active;
    $('resume-btn').hidden = recent?.key !== 'free';

    const today = parisDate();
    const n = dayNumber(today);
    $('daily-kicker').textContent = 'Partie du jour n°' + n;
    const saved = store.days[today];
    const done = saved && saved.rounds && saved.rounds.length >= ROUNDS;
    const started = saved && !done;
    if (done) {
      const sum = saved.rounds.reduce((s, r) => s + r.pts, 0);
      $('daily-title').textContent = fmtInt.format(sum) + ' pts  ' + saved.rounds.map((r) => EMOJI[tier(r)]).join('');
      $('daily-status').textContent = 'Revoir ma partie · la suivante dans ' + untilParisMidnight();
    } else if (started) {
      $('daily-title').textContent = 'Partie en cours';
      $('daily-status').textContent = 'Reprendre à la manche ' + (saved.rounds.length + 1) + '/' + ROUNDS + ' →';
    } else {
      $('daily-title').textContent = '5 vues à retrouver';
      $('daily-status').textContent = 'Jouer →';
    }

    const list = $('archive-list');
    list.innerHTML = '';
    for (let i = 1; i <= 14; i++) {
      const date = parisDate(-i);
      if (dayNumber(date) < 1) break;
      const rec = store.days[date];
      const sum = rec && rec.rounds && rec.rounds.length >= ROUNDS ? rec.rounds.reduce((s, r) => s + r.pts, 0) : null;
      const li = document.createElement('li');
      li.innerHTML = '<button type="button">n°' + dayNumber(date) + '<small>' + esc(frenchDate(date)) + ' · ' + (sum == null ? 'à jouer' : fmtInt.format(sum) + ' pts') + '</small></button>';
      li.querySelector('button').addEventListener('click', () => startDaily(date));
      list.appendChild(li);
    }
    $('archive-details').hidden = !list.children.length;
    $('record').textContent = store.best ? 'Votre record : ' + fmtInt.format(store.best) + ' pts' : '';
    reportStorageRepair();
  }

  /** Le slider de l'accueil : une vraie paire avant/après, qui se balance une fois pour inviter à glisser. */
  function showLobbyPair() {
    const pair = lobbyPhoto = shuffle(allPhotos)[0];
    $('lob-full').disabled = false;
    const cmp = $('lobby-compare');
    showComparison(cmp, pair, 'lob-before', 'lob-after', 'lob-range');
    $('lob-caption').innerHTML = '<b>' + esc(capitalise(pair.place || 'Paris')) + '</b> · 1970 : ' + esc(pair.author1970) + ', BHVP · aujourd’hui : ' + esc(pair.author || 'anonyme') + ', Observatoire photo participatif';
    const set = (v) => { cmp.style.setProperty('--split', v + '%'); $('lob-range').value = v; };
    if (reducedMotion) return set(50);
    const keys = [[0, 50], [700, 82], [1600, 18], [2400, 50]];
    const start = performance.now() + 400;
    const step = (t) => {
      const e = t - start;
      if (e < 0) return requestAnimationFrame(step);
      let k = keys.length - 1;
      for (let i = 1; i < keys.length; i++) if (e < keys[i][0]) { k = i; break; }
      const [t0, v0] = keys[k - 1], [t1, v1] = keys[k];
      const p = Math.min(1, (e - t0) / (t1 - t0));
      const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      set(v0 + (v1 - v0) * ease);
      if (e < keys[keys.length - 1][0] && !cmp.dataset.touched) requestAnimationFrame(step);
    };
    delete cmp.dataset.touched;
    requestAnimationFrame(step);
  }

  // ---------- Démarrage ----------
  function startDaily(date) {
    store.days = load()?.days ?? store.days;
    const saved = store.days[date];
    game.kind = 'daily';
    game.date = date;
    game.settings = DEFAULT_SETTINGS;
    game.opponent = null;
    game.photos = dailyPhotos(date, photosById, saved?.ids);
    game.rounds = saved?.rounds?.slice() ?? [];
    game.index = game.rounds.length;
    if (game.index >= ROUNDS) finish(true);
    else startRound(saved?.progress);
    reportStorageRepair();
  }
  function startFree(photos, settings, challenge, opponent, saved) {
    if (photos.length < ROUNDS) {
      setNotice('Il manque des photos dans ce secteur. Choisissez un autre terrain.');
      return;
    }
    game.kind = challenge ? 'challenge' : 'free';
    game.date = parisDate();
    game.settings = structuredClone(settings);
    game.opponent = opponent;
    game.photos = photos;
    game.rounds = saved?.rounds?.slice() ?? [];
    game.index = game.rounds.length;
    if (game.index >= ROUNDS) finish(true);
    else startRound(saved?.progress);
    reportStorageRepair();
  }
  function resumeFree() {
    const saved = (load() ?? store).active;
    if (saved?.key !== 'free') return;
    const photos = saved.ids.map((id) => photosById.get(id) ?? { id, unavailable: true });
    startFree(photos, saved.settings, false, null, saved);
  }

  // ---------- Manche ----------
  function modeLabel() {
    if (isDaily()) return dayNumber(game.date) === dayNumber(parisDate()) ? 'Partie du jour n°' + dayNumber(game.date) : 'Archives · n°' + dayNumber(game.date);
    const chips = describeSettings(game.settings).filter((c) => c !== 'Sans chrono' && c !== 'Tout Paris');
    return (game.kind === 'challenge' ? 'Défi' : 'Partie libre') + (chips.length ? ' · ' + chips.join(', ') : '');
  }
  function startRound(progress) {
    stopTimers();
    const photo = current();
    const { blink, mono, nozoom, nolabels } = game.settings.modes;
    game.guess = photo.bounds && !pickedSquare(progress?.guess) ? null : progress?.guess ?? null;
    game.guessMarker = null;
    game.hintCost = photo.bounds ? 0 : progress?.hintCost ?? 0;
    game.hintOpen = progress?.hintOpen ?? false;
    game.hintReady = false;
    game.deadline = progress?.deadline ?? null;
    game.blinkEnds = progress?.blinkEnds ?? null;
    document.body.classList.toggle('mono', mono);
    document.body.classList.toggle('nozoom', nozoom);
    $('photo-viewport').tabIndex = nozoom ? -1 : 0;

    clearMap();
    setLabelsHidden(nolabels);
    mountMap('slot-dock');
    setState('guess');
    setContestGrid(!!photo.bounds);
    const missionOutsideArea = photo.bounds && game.settings.area === 'quartier' && photo.arr !== game.settings.arr;
    $('dock-title').textContent = missionOutsideArea ? 'Mission terrain · Tout Paris' : photo.bounds ? 'Mission terrain · carré de 250 m' : 'Plan de Paris';
    $('action-btn').textContent = photo.bounds ? 'Valider ce carré' : 'Valider ce point';
    document.querySelector('.result').scrollTop = 0;
    window.scrollTo(0, 0);
    resetView(0);
    $('mode-label').textContent = modeLabel();
    $('hud-timer-wrap').hidden = true;
    renderHud();
    $('mount-n').textContent = 'N° ' + (game.index + 1);
    game.stripX = progress?.stripX ?? (0.14 + Math.random() * 0.48);
    $('now-strip').hidden = true;
    $('hint-text').hidden = true;
    $('hint-full-btn').hidden = true;
    $('hint-full-btn').disabled = false;
    $('now-img').onload = null;
    $('now-img').onerror = null;

    const stage = $('stage');
    stage.classList.remove('loaded', 'blinked', 'photo-failed', 'hint-full');
    $('now-strip').classList.remove('wipe');
    resetZoom();
    const img = $('photo');
    img.classList.remove('ready');
    $('photo-error').hidden = true;
    $('hint-btn').hidden = true;
    $('hint-btn').disabled = false;
    $('credit-guess').innerHTML = photo.unavailable ? '' : 'Photographie de 1970 · <b>' + esc(photo.author1970) + '</b> · Bibliothèque historique de la Ville de Paris';
    const onError = () => {
      if (current() !== photo || document.body.dataset.state !== 'guess') return;
      stopTimers();
      stage.classList.add('photo-failed');
      $('photo-error').hidden = false;
      $('photo-error-message').textContent = photo.unavailable ? 'Cette photo ne figure plus au catalogue.' : 'La photo n’a pas pu se charger.';
      $('photo-retry').hidden = !!photo.unavailable;
      updateAction();
    };
    clearTimeout(game.loadId);
    img.onload = () => {
      if (current() !== photo || document.body.dataset.state !== 'guess') return;
      clearTimeout(game.loadId);
      img.classList.add('ready');
      stage.classList.remove('photo-failed');
      stage.classList.add('loaded');
      $('photo-error').hidden = true;
      $('hint-btn').hidden = !photo.after || blink;
      renderHint();
      if (photo.after && !blink && game.hintOpen) unlockHint(game.hintCost);
      if (blink) {
        const ends = Date.now() + 3000;
        blinkId = setTimeout(() => stage.classList.add('blinked'), Math.max(0, (progress?.blinkEnds ?? ends) - Date.now()));
        game.blinkEnds = progress?.blinkEnds ?? ends;
        persistProgress();
      }
      if (game.guess) showGuess();
      updateAction();
      startTimer();
    };
    img.onerror = onError;
    if (photo.unavailable) {
      img.removeAttribute('src');
      onError();
    } else {
      game.loadId = setTimeout(onError, 12000);
      img.src = imageUrl(photo.before, photoWidth());
    }
    updateAction();
    persistProgress();
    const next = game.photos[game.index + 1];
    if (next?.before) preload(next.before, photoWidth());
    if (photo.after) preload(photo.after, photoWidth());
    $('mode-label').focus({ preventScroll: true });
  }
  function setAction(label, enabled) {
    const button = $('action-btn');
    const instruction = $('dock-instruction');
    button.hidden = !enabled;
    button.disabled = !enabled;
    instruction.hidden = enabled;
    if (instruction.textContent !== label) instruction.textContent = label;
  }
  function updateAction() {
    const stage = $('stage');
    if (!mapReady) setAction(mapFailed ? 'Plan indisponible' : 'Chargement du plan…', false);
    else if (!stage.classList.contains('loaded')) {
      setAction(stage.classList.contains('photo-failed') ? 'Photo indisponible' : 'Chargement de la photo…', false);
    } else {
      setAction(current()?.bounds ? 'Zoomez, puis choisissez un carré.' : 'Posez votre repère', !!game.guess);
    }
  }
  function placeGuess(lngLat) {
    if (document.body.dataset.state !== 'guess' || !mapReady || !$('stage').classList.contains('loaded')) return;
    const guess = { lat: lngLat.lat, lon: lngLat.lng };
    const square = current().bounds && pickedSquare(guess);
    if (current().bounds && !square) {
      toast('Sélectionnez un carré du concours sur le plan.');
      return;
    }
    game.guess = square ? squareCenter(square) : guess;
    showGuess();
    updateAction();
    persistProgress();
  }
  function showGuess() {
    const bounds = current().bounds && pickedSquare(game.guess);
    if (bounds) {
      setActiveSquares([squareFeature(bounds, 'guess')]);
      return;
    }
    const { lon, lat } = game.guess;
    if (game.guessMarker) {
      game.guessMarker.setLngLat([lon, lat]);
      return;
    }
    game.guessMarker = addPin('guess', game.guess, { draggable: true });
    game.guessMarker.on('dragend', () => {
      const position = game.guessMarker.getLngLat();
      game.guess = { lat: position.lat, lon: position.lng };
      persistProgress();
    });
  }
  function renderHint() {
    const open = game.hintReady && game.hintOpen;
    const full = game.hintCost === HINT_FULL_COST;
    const button = $('hint-btn');
    button.setAttribute('aria-expanded', String(open));
    $('hint-label').textContent = game.hintCost
      ? (open ? 'Masquer l’indice' : 'Réafficher l’indice')
      : 'Aperçu actuel';
    $('hint-price').hidden = game.hintCost > 0;
    $('hint-full-btn').hidden = button.hidden || game.hintCost !== HINT_PEEK_COST;
    $('stage').classList.toggle('hint-full', open && full);
    $('now-strip').hidden = !open;
    $('hint-year').textContent = full ? 'Aujourd’hui · photo entière' : 'Aujourd’hui';
    $('mount-era').textContent = open && full ? 'Paris · Aujourd’hui' : 'Paris · 1970';
    layoutMount();
    if (open) layoutStrip();
  }
  /** Une photo indisponible ne peut pas déclencher une nouvelle pénalité. */
  function unlockHint(cost) {
    const photo = current();
    const button = $('hint-btn');
    if (document.body.dataset.state !== 'guess' || button.disabled || button.hidden || !photo.after) return;
    const upgrade = $('hint-full-btn');
    const strip = $('now-strip');
    const status = $('hint-text');
    const returnFocus = cost === HINT_FULL_COST && document.activeElement === upgrade;
    const apply = () => {
      game.hintCost = Math.max(game.hintCost, cost);
      game.hintReady = true;
      game.hintOpen = true;
      button.disabled = false;
      upgrade.disabled = false;
      status.hidden = true;
      renderHint();
      strip.classList.remove('wipe');
      void strip.offsetWidth;
      strip.classList.add('wipe');
      if (returnFocus) button.focus({ preventScroll: true });
      persistProgress();
    };
    if (game.hintReady) {
      apply();
      return;
    }

    button.disabled = true;
    upgrade.disabled = true;
    const img = $('now-img');
    const settle = (ready) => {
      clearTimeout(game.hintLoadId);
      img.onload = null;
      img.onerror = null;
      if (current() !== photo || document.body.dataset.state !== 'guess') return;
      if (ready) {
        apply();
        return;
      }
      game.hintOpen = false;
      button.disabled = false;
      upgrade.disabled = false;
      status.hidden = false;
      status.textContent = 'Photo d’aujourd’hui indisponible. Aucun point supplémentaire déduit.';
      renderHint();
      persistProgress();
    };
    game.hintLoadId = setTimeout(() => settle(false), 8000);
    img.onload = () => settle(true);
    img.onerror = () => settle(false);
    img.src = imageUrl(photo.after, photoWidth());
  }
  function useHint() {
    if (!game.hintReady) return unlockHint(game.hintCost || HINT_PEEK_COST);
    game.hintOpen = !game.hintOpen;
    renderHint();
    persistProgress();
  }

  /** Le cadre de diapositive suit l'image, quelle que soit sa taille affichée. */
  function layoutMount() {
    const photo = $('photo');
    const mount = $('mount');
    if (!photo.clientWidth) return;
    Object.assign(mount.style, {
      left: photo.offsetLeft + 'px',
      width: photo.offsetWidth + 'px',
      top: photo.offsetTop + photo.clientTop + photo.clientHeight + 'px',
    });
  }
  function layoutStrip() {
    const strip = $('now-strip');
    const photo = $('photo');
    if (!photo.clientWidth) return;
    const left = photo.offsetLeft + photo.clientLeft;
    const top = photo.offsetTop + photo.clientTop;
    const w = photo.clientWidth;
    const h = photo.clientHeight;
    const full = game.hintCost === HINT_FULL_COST;
    const x = full ? 0 : Math.round(w * Math.min(game.stripX, 0.62));
    const sw = full ? w : Math.round(w * 0.38);
    Object.assign(strip.style, { left: left + x + 'px', top: top + 'px', width: sw + 'px', height: h + 'px' });
    Object.assign($('now-img').style, { left: -x + 'px', width: w + 'px', height: h + 'px' });
  }

  function renderHud() {
    $('hud-round').textContent = Math.min(game.index + 1, ROUNDS) + '/' + ROUNDS;
    $('hud-score').textContent = fmtInt.format(total());
    [...$('progress-marks').children].forEach((mark, index) => {
      const round = game.rounds[index];
      mark.className = round ? 't' + tier(round) : index === game.index ? 'now' : '';
    });
  }

  // ---------- Chrono et mode Éclair ----------
  function startTimer() {
    const seconds = game.settings?.timer;
    if (!seconds || timerId || !mapReady || !$('stage').classList.contains('loaded')) return;
    const wrap = $('hud-timer-wrap');
    wrap.hidden = false;
    if (!game.deadline) {
      game.deadline = Date.now() + seconds * 1000;
      persistProgress();
    }
    const tick = () => {
      const left = Math.max(0, Math.ceil((game.deadline - Date.now()) / 1000));
      $('hud-timer').textContent = left;
      wrap.classList.toggle('low', left <= 10);
      if (left === 0) validate(true);
    };
    timerId = setInterval(tick, 250);
    tick();
  }
  function stopTimers() {
    clearInterval(timerId);
    clearTimeout(blinkId);
    clearTimeout(game.loadId);
    clearTimeout(game.hintLoadId);
    timerId = null;
    blinkId = null;
  }

  // ---------- Validation et révélation ----------
  function validate(timeUp) {
    if (document.body.dataset.state !== 'guess') return;
    if (!game.guess && !timeUp) return;
    recordRound(timeUp ? 'time' : '');
  }
  function recordRound(reason) {
    if (document.body.dataset.state !== 'guess') return;
    const lockName = STORE_KEY + ':' + game.date;
    const expectedPhoto = current();
    const record = () => {
      if (document.body.dataset.state !== 'guess' || current() !== expectedPhoto) return;
      if (isDaily() && syncDaily()) return;
      commitRound(reason);
    };
    if (isDaily() && navigator.locks?.request) navigator.locks.request(lockName, record).catch(record);
    else record();
  }
  function syncDaily() {
    const saved = load()?.days?.[game.date];
    if (!saved || saved.rounds.length <= game.rounds.length) return false;
    startDaily(game.date);
    toast('Votre partie a été avancée dans un autre onglet.');
    return true;
  }
  function commitRound(reason) {
    stopTimers();
    const photo = current();
    const guess = reason === 'photo' ? null : game.guess;
    const d = guess ? (photo.bounds ? distanceToSquare(guess, photo.bounds) : distanceMetres(guess, photo)) : null;
    const maximum = photo.bounds && d > 0 ? MAX_POINTS - 1 : MAX_POINTS;
    const pts = Math.max(0, Math.min(maximum, pointsFor(d)) - game.hintCost);
    const round = {
      id: photo.id,
      d: d == null ? null : Math.round(d),
      pts,
      hint: game.hintCost > 0,
      hintCost: game.hintCost,
      reason,
      guess,
    };
    game.rounds.push(round);
    persistProgress(false);
    reveal(photo, round);
  }
  function reveal(photo, round) {
    setState('reveal');
    renderHud();
    setLabelsHidden(false);
    mountMap('slot-result');
    const mission = !!photo.bounds;
    const hit = mission && round.guess && squareContains(photo.bounds, round.guess);
    clearMap();
    $('slot-result').hidden = !!photo.unavailable;
    $('res-links').hidden = !!photo.unavailable || mission;
    $('res-links').open = false;
    $('res-full').hidden = !!photo.unavailable || mission;
    if (!photo.unavailable) {
      const guessed = round.guess;
      const truth = mission ? squareCenter(photo.bounds) : photo;
      if (mission) {
        const selected = pickedSquare(guessed);
        if (guessed && !hit) setLines([[guessed, nearestPointInSquare(guessed, photo.bounds)]]);
        setActiveSquares([
          ...(selected && !hit ? [squareFeature(selected, 'guess')] : []),
          squareFeature(photo.bounds, 'answer'),
        ]);
      } else {
        if (guessed) {
          setLines([[guessed, truth]]);
          addPin('guess', guessed, { label: 'Vous' });
        }
        addPin('truth', truth, { label: '1970', pulse: true });
      }
      setTimeout(() => {
        if (document.body.dataset.state === 'reveal' && current() === photo) fitTo(guessed ? [guessed, truth] : [truth], mission ? 15.8 : guessed ? 17 : 15.5);
      }, 60);
    }

    $('res-kicker').textContent = 'Manche ' + (game.index + 1) + ' / ' + ROUNDS + (photo.arr ? ' · ' + arrLabel(photo.arr) + ' arrondissement' : '');
    $('res-place').textContent = photo.unavailable ? 'Photo retirée' : photoTitle(photo);
    const headline = $('res-headline');
    headline.hidden = round.d != null;
    headline.textContent = round.reason === 'photo' ? 'Photo indisponible · manche passée.'
      : mission ? 'Temps écoulé · aucun carré choisi.' : 'Temps écoulé · aucun repère posé.';

    const compare = $('compare');
    $('result-photo').hidden = !!photo.unavailable || mission;
    $('res-credits').hidden = !!photo.unavailable || mission;
    $('mission-reveal').hidden = !mission;
    if (mission) {
      $('mission-photo').src = imageUrl(photo.before, photoWidth());
      $('mission-credit').textContent = archiveCredit(photo);
      $('mission-app').href = appStationLink(photo);
      $('mission-source').href = photo.source;
    } else if (!photo.unavailable) {
      fillGoMenu($('res-go'), photo);
      $('res-fiche').href = FICHE_URL + encodeURIComponent(photo.id);
      showComparison(compare, photo, 'cmp-before', 'cmp-after', 'range');
      sweepCompare();
      $('res-credits').innerHTML = '1970 · <b>' + esc(photo.author1970) + '</b> · Bibliothèque historique de la Ville de Paris'
        + (photo.callNumber ? ' <span class="cote">' + esc(photo.callNumber) + '</span>' : '')
        + '<br>Aujourd’hui · <b>' + esc(photo.author || 'Contributeur anonyme') + '</b> · Observatoire photo participatif des paysages parisiens';
    }

    $('sc-distance-label').textContent = mission ? 'Carré' : 'Distance';
    $('sc-distance').textContent = hit ? 'Trouvé' : formatDistance(round.d);
    $('sc-walk').textContent = mission ? (round.d != null && !hit ? 'du carré' : '') : walkLabel(round.d);
    const stamp = $('sc-stamp');
    stamp.textContent = round.reason === 'photo' ? 'Manche passée' : round.d == null ? 'Temps écoulé'
      : mission ? (hit ? 'Carré trouvé' : 'Hors du carré') : STAMP[tier(round)];
    stamp.className = 'stamp t' + (round.d == null ? 0 : tier(round));
    void stamp.offsetWidth;
    stamp.classList.add('in');
    countUp($('sc-points'), round.pts, (v) => fmtInt.format(Math.round(v)), 900);
    $('sc-points-max').textContent = round.hintCost ? '−' + fmtInt.format(round.hintCost) + ' pts d’indice' : '/ 5 000';
    $('sc-total').textContent = fmtInt.format(total());
    $('sc-total-max').textContent = '/ ' + fmtInt.format((game.index + 1) * MAX_POINTS);
    const last = game.index === ROUNDS - 1;
    $('next-btn').textContent = last ? 'Voir mon parcours' : 'Manche suivante';
    $('res-place').focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  function next() {
    if (document.body.dataset.state !== 'reveal') return;
    if (game.index === ROUNDS - 1) return finish(false);
    game.index++;
    startRound();
  }

  function photoTitle(photo) {
    return photo.bounds ? 'Carré n° ' + photo.squareName : capitalise(photo.place || 'Paris');
  }
  function archiveCredit(photo) {
    return '1970 · ' + photo.author1970 + ' · Bibliothèque historique de la Ville de Paris'
      + (photo.callNumber ? ' · ' + photo.callNumber : '');
  }
  function appStationLink(photo) {
    return 'reprise://station/' + encodeURIComponent(photo.squareId) + '?frame=' + photo.frame;
  }

  // ---------- Y aller ----------
  /** Itinéraire à pied jusqu'au point de vue : chacun choisit son appli, rien n'est ouvert sans clic. */
  function goLinks(photo) {
    const point = photo.bounds ? squareCenter(photo.bounds) : photo;
    const ll = point.lat + ',' + point.lon;
    const name = encodeURIComponent(photoTitle(photo));
    return [
      ['Plans', 'https://maps.apple.com/?daddr=' + ll + '&dirflg=w&q=' + name],
      ['Google Maps', 'https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=' + ll],
      ['Citymapper', 'https://citymapper.com/directions?endcoord=' + ll + '&endname=' + name],
    ];
  }
  function fillGoMenu(details, photo) {
    details.open = false;
    details.querySelector('.go-list').innerHTML = goLinks(photo)
      .map(([label, href]) => '<a href="' + esc(href) + '" target="_blank" rel="noopener">' + label + ' ↗</a>').join('');
  }

  // ---------- Fin ----------
  function roundProgress() {
    const { guess, hintCost, hintOpen, stripX, deadline, blinkEnds } = game;
    return { guess, hintCost, hintOpen, stripX, deadline, blinkEnds };
  }
  function persistProgress(inProgress = true) {
    const latest = load() ?? store;
    const record = {
      ids: game.photos.map(({ id }) => id),
      rounds: game.rounds,
      progress: inProgress ? roundProgress() : null,
    };
    if (isDaily()) {
      const days = latest.days ?? store.days;
      if ((days[game.date]?.rounds.length ?? 0) > game.rounds.length) return;
      save({ days: { ...days, [game.date]: record } });
    } else {
      save({ [stateSlot()]: { ...record, key: playKey(), settings: game.settings } });
    }
  }
  function finish(replay) {
    stopTimers();
    const sum = total();
    const latest = load() ?? store;
    const changes = { best: Math.max(latest.best ?? store.best, sum) };
    if (!isDaily()) {
      if (!replay) changes.seen = (latest.seen ?? store.seen).concat(game.rounds.map((r) => r.id)).slice(-600);
      changes[stateSlot()] = null;
    }
    save(changes);
    setState('end');
    $('mode-label').textContent = modeLabel();
    setLabelsHidden(false);
    mountMap('slot-end');
    clearMap();
    renderAtlas();

    $('end-kicker').textContent = modeLabel();
    $('end-title').textContent = verdict(sum);
    countUp($('end-score'), sum, (v) => fmtInt.format(Math.round(v)), 850);
    const vs = $('end-versus');
    if (game.opponent != null) {
      const diff = sum - game.opponent;
      vs.textContent = 'Votre ami·e : ' + fmtInt.format(game.opponent) + ' pts. ' + (diff > 0 ? 'Vous gagnez de ' + fmtInt.format(diff) + ' pts.' : diff < 0 ? 'Il vous manque ' + fmtInt.format(-diff) + ' pts.' : 'Égalité parfaite.');
      vs.hidden = false;
    } else {
      vs.hidden = true;
    }
    $('end-note').textContent = isDaily() && game.date === parisDate() ? 'Prochaine partie du jour dans ' + untilParisMidnight() + '.' : '';
    renderEndInvite(game.photos.find((photo) => photo.bounds));
    $('defi-btn').hidden = game.photos.some((photo) => photo.unavailable);
    $('share-btn').hidden = $('defi-btn').hidden && !isDaily();
    $('share-fallback').hidden = true;
    $('end-title').focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  let selectedRecap = 0;
  let atlasPoints = [];
  let atlasPaths = [];
  let recapButtons = [];
  let atlasButtons = [];
  function fitAtlas(duration) {
    fitTo(atlasPoints, 15, { duration, reserveZoom: true });
  }

  function renderAtlas() {
    const list = $('end-rounds');
    list.replaceChildren();
    recapButtons = [];
    atlasButtons = [];
    atlasPoints = [];
    atlasPaths = [];
    game.rounds.forEach((round, index) => {
      const photo = game.photos[index];
      const title = photo.unavailable ? 'Photo retirée' : photoTitle(photo);
      const item = document.createElement('li');
      const control = document.createElement('button');
      control.type = 'button';
      control.innerHTML = '<b>' + (index + 1) + '</b><span>' + fmtInt.format(round.pts) + ' pts</span>';
      control.setAttribute('aria-label', 'Manche ' + (index + 1) + ' : ' + title + ', ' + fmtInt.format(round.pts) + ' points');
      control.addEventListener('click', () => selectRecap(index, true));
      item.append(control);
      list.append(item);
      recapButtons[index] = control;
      if (photo.unavailable) return;

      const point = photo.bounds ? squareCenter(photo.bounds) : photo;
      atlasPoints.push(point);
      if (round.guess && (!photo.bounds || !squareContains(photo.bounds, round.guess))) {
        atlasPoints.push(round.guess);
        atlasPaths[index] = [round.guess, photo.bounds ? nearestPointInSquare(round.guess, photo.bounds) : point];
      }
      const thumbnail = document.createElement('button');
      thumbnail.type = 'button';
      thumbnail.className = 'atlas-pin';
      thumbnail.setAttribute('aria-label', 'Voir la manche ' + (index + 1) + ' : ' + title);
      const image = new Image();
      image.alt = '';
      image.addEventListener('error', () => { image.hidden = true; });
      image.src = imageUrl(photo.before, 240);
      const number = document.createElement('span');
      number.textContent = index + 1;
      thumbnail.append(image, number);
      thumbnail.addEventListener('click', () => selectRecap(index, true));
      const marker = new maplibregl.Marker({ element: thumbnail, anchor: 'bottom' })
        .setLngLat([point.lon, point.lat]).addTo(map);
      markers.push(marker);
      atlasButtons[index] = thumbnail;
    });
    const first = game.photos.findIndex((photo) => !photo.unavailable);
    selectRecap(first < 0 ? 0 : first);
    $('slot-end').hidden = !atlasPoints.length;
    if (atlasPoints.length) setTimeout(() => {
      if (document.body.dataset.state === 'end') fitAtlas();
    }, 60);
  }

  function selectRecap(index, revealDetails = false) {
    selectedRecap = index;
    const photo = game.photos[index];
    const round = game.rounds[index];
    recapButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
    atlasButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
    setLines(atlasPaths, index);
    $('recap-title').textContent = photo.unavailable ? 'Photo retirée' : photoTitle(photo);
    let distance = '';
    if (round.d != null) {
      if (photo.bounds && round.guess && squareContains(photo.bounds, round.guess)) distance = ' · Carré trouvé';
      else distance = ' · À ' + formatDistance(round.d) + (photo.bounds ? ' du carré' : ' du lieu');
    }
    $('recap-result').textContent = fmtInt.format(round.pts) + ' pts' + distance;
    $('recap-view').hidden = !!photo.unavailable;
    $('recap-route').hidden = !!photo.unavailable;
    $('recap-source').hidden = !!photo.unavailable;
    if (!photo.unavailable) {
      $('recap-view').textContent = photo.bounds ? 'Voir la photo de 1970' : 'Comparer les photos';
      $('recap-route').textContent = photo.bounds ? 'Aller au carré ↗' : 'Itinéraire à pied ↗';
      $('recap-route').href = goLinks(photo)[1][1];
      $('recap-source').textContent = photo.bounds ? 'Archive BHVP ↗' : 'Fiche de l’Observatoire ↗';
      $('recap-source').href = photo.source || FICHE_URL + encodeURIComponent(photo.id);
    }
    const areas = [];
    const mission = game.photos.find((entry) => entry.bounds);
    if (mission) areas.push(squareFeature(mission.bounds, 'answer'));
    setActiveSquares(areas);
    if (revealDetails && matchMedia('(max-width: 820px) and (orientation: portrait)').matches) {
      $('recap-detail').scrollIntoView({ block: 'nearest', behavior: reducedMotion ? 'auto' : 'smooth' });
    }
  }

  function renderEndInvite(mission) {
    const photo = $('cta-photo');
    photo.src = mission ? imageUrl(mission.before, 320) : '../assets/illustrations/onboarding-cadrer.png';
    photo.hidden = false;
    photo.onerror = () => { photo.hidden = true; };
    photo.classList.toggle('cta-archive', !!mission);
    $('cta-kicker').textContent = mission ? 'Votre mission terrain' : 'De la carte au terrain';
    $('cta-title').textContent = mission ? 'À vous de refaire cette photo' : 'Refaites une photo de 1970';
    $('cta-text').textContent = mission ? 'Sur place, retrouvez le point de vue dans le ' + photoTitle(mission).toLowerCase()
      + '. Paris GO superpose la photo de 1970 à votre viseur.' : 'Sur place, Paris GO superpose la photo d’archive à votre viseur pour retrouver le même cadrage.';
    $('cta-link').textContent = mission ? 'Ouvrir cette photo dans Paris GO' : 'Voir le viseur en action';
    $('cta-link').href = mission ? appStationLink(mission) : '../#app';
    $('cta-discover').hidden = !mission;
  }

  // ---------- Partage et défis ----------
  const MODE_CODES = { blink: 'e', mono: 'n', nozoom: 'l', nolabels: 's' };
  function challengeUrl(photos, settings, score) {
    const params = new URLSearchParams();
    params.set('defi', photos.slice(0, ROUNDS).map((p) => p.id).join('.'));
    const codes = Object.entries(MODE_CODES).filter(([k]) => settings.modes[k]).map(([, c]) => c).join('');
    if (codes) params.set('m', codes);
    if (settings.timer) params.set('t', String(settings.timer));
    if (score != null) params.set('s', String(score));
    return SITE_URL + 'play/?' + params.toString();
  }
  function parseChallenge(params) {
    const ids = (params.get('defi') || '').split('.').filter(Boolean);
    if (ids.length !== ROUNDS || new Set(ids).size !== ROUNDS) return null;
    const photos = ids.map((id) => photosById.get(id));
    if (photos.some((photo, index) => !photo || (photo.bounds && index !== ROUNDS - 1))) return null;
    const codes = params.get('m') || '';
    const settings = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
    for (const [k, c] of Object.entries(MODE_CODES)) settings.modes[k] = codes.includes(c);
    const t = +params.get('t');
    settings.timer = [30, 60].includes(t) ? t : 0;
    const s = params.get('s');
    return { photos, settings, opponent: s != null && /^\d+$/.test(s) && +s <= ROUNDS * MAX_POINTS ? +s : null };
  }
  async function shareOrCopy(text, url, okMessage) {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ text, url });
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }
    const message = text + '\n' + url;
    try {
      await navigator.clipboard.writeText(message);
      toast(okMessage);
    } catch {
      const field = $('share-text');
      $('share-fallback').hidden = false;
      field.value = message;
      field.focus();
      field.select();
    }
  }
  function shareScore() {
    const head = GAME_NAME + ' · ' + modeLabel();
    const scored = game.rounds.filter((r) => r.d != null);
    const best = scored.length ? Math.min(...scored.map((r) => r.d)) : null;
    const text = head + '\n' + game.rounds.map((r) => EMOJI[tier(r)]).join('') + '  ' + fmtInt.format(total()) + ' / 25 000'
      + (best != null ? '\n📍 au plus près : ' + formatDistance(best).replace(/ /g, ' ') : '');
    const url = isDaily() ? SITE_URL + 'play/?jour=' + game.date : challengeUrl(game.photos, game.settings, total());
    shareOrCopy(text, url, 'Score copié, à coller où vous voulez.');
  }
  function toast(message) {
    const t = $('toast');
    t.textContent = message;
    t.hidden = false;
    clearTimeout(toast.id);
    toast.id = setTimeout(() => { t.hidden = true; }, 2600);
  }

  // ---------- Loupe sur la photo ----------
  const zoom = { s: 1, x: 0, y: 0 };
  const pointers = new Map();
  let pinch = null;
  function applyZoom() {
    const wrap = $('photo-wrap');
    const w = wrap.clientWidth, h = wrap.clientHeight;
    zoom.s = Math.min(6, Math.max(1, zoom.s));
    zoom.x = Math.min(0, Math.max(w - w * zoom.s, zoom.x));
    zoom.y = Math.min(0, Math.max(h - h * zoom.s, zoom.y));
    wrap.style.transform = 'translate(' + zoom.x + 'px,' + zoom.y + 'px) scale(' + zoom.s + ')';
    $('stage').classList.toggle('zoomed', zoom.s > 1.01);
  }
  function resetZoom() {
    zoom.s = 1; zoom.x = 0; zoom.y = 0;
    applyZoom();
  }
  function zoomAt(clientX, clientY, factor) {
    if (game.settings && game.settings.modes.nozoom) return;
    const wrap = $('photo-wrap');
    const stageBox = $('photo-viewport').getBoundingClientRect();
    const cx = clientX - stageBox.left - wrap.offsetLeft;
    const cy = clientY - stageBox.top - wrap.offsetTop;
    const u = (cx - zoom.x) / zoom.s;
    const v = (cy - zoom.y) / zoom.s;
    const s = Math.min(6, Math.max(1, zoom.s * factor));
    zoom.x = cx - u * s;
    zoom.y = cy - v * s;
    zoom.s = s;
    applyZoom();
  }
  function zoomCenter(factor) {
    const stageBox = $('photo-viewport').getBoundingClientRect();
    zoomAt(stageBox.left + $('photo-wrap').offsetLeft + $('photo-wrap').clientWidth / 2, stageBox.top + $('photo-wrap').offsetTop + $('photo-wrap').clientHeight / 2, factor);
  }
  const stage = $('stage');
  const photoViewport = $('photo-viewport');
  photoViewport.addEventListener('keydown', (event) => {
    const shift = { ArrowLeft: [48, 0], ArrowRight: [-48, 0], ArrowUp: [0, 48], ArrowDown: [0, -48] }[event.key];
    if (!shift || zoom.s <= 1) return;
    event.preventDefault();
    zoom.x += shift[0];
    zoom.y += shift[1];
    applyZoom();
  });
  photoViewport.addEventListener('wheel', (e) => {
    if (document.body.dataset.state !== 'guess' || game.settings.modes.nozoom || e.ctrlKey) return;
    e.preventDefault();
    zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0022));
  }, { passive: false });
  photoViewport.addEventListener('dblclick', (e) => {
    if (e.target.closest('button') || game.settings.modes.nozoom) return;
    if (zoom.s > 1.01) resetZoom();
    else zoomAt(e.clientX, e.clientY, 2.5);
  });
  photoViewport.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button') || game.settings.modes.nozoom) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    photoViewport.setPointerCapture(e.pointerId);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) };
    }
  });
  photoViewport.addEventListener('pointermove', (e) => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    const cur = { x: e.clientX, y: e.clientY };
    pointers.set(e.pointerId, cur);
    if (pointers.size === 2 && pinch) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, d / pinch.d);
      pinch.d = d;
    } else if (pointers.size === 1 && zoom.s > 1.01) {
      stage.classList.add('dragging');
      zoom.x += cur.x - prev.x;
      zoom.y += cur.y - prev.y;
      applyZoom();
    }
  });
  const endPointer = (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (!pointers.size) stage.classList.remove('dragging');
  };
  photoViewport.addEventListener('pointerup', endPointer);
  photoViewport.addEventListener('pointercancel', endPointer);
  photoViewport.addEventListener('lostpointercapture', endPointer);
  window.addEventListener('resize', () => { applyZoom(); layoutMount(); if (game.hintOpen) layoutStrip(); });

  // ---------- Comparateur ----------
  function showComparison(root, photo, beforeId, afterId, rangeId) {
    const loaded = new Set();
    let settled = 0;
    root.classList.remove('compare-failed', 'compare-only-after', 'compare-only-before');
    root.classList.add('compare-loading');
    const range = $(rangeId);
    range.disabled = true;
    const status = root.querySelector('.compare-status');
    status.textContent = 'Chargement des photos…';
    for (const [id, key, label] of [[beforeId, 'before', 'En 1970'], [afterId, 'after', 'Aujourd’hui']]) {
      const img = $(id);
      clearTimeout(img.photoTimer);
      img.hidden = false;
      img.alt = label + ' : ' + photo.place;
      const settle = (ready) => {
        clearTimeout(img.photoTimer);
        img.onload = null;
        img.onerror = null;
        if (ready) loaded.add(key);
        else img.hidden = true;
        if (++settled !== 2) return;
        root.classList.remove('compare-loading');
        range.disabled = loaded.size !== 2;
        if (loaded.size === 2) return;
        root.classList.add('compare-failed');
        if (loaded.size === 1) root.classList.add(loaded.has('before') ? 'compare-only-before' : 'compare-only-after');
        status.textContent = loaded.size ? 'Une photo est indisponible.' : 'Photos indisponibles pour le moment.';
      };
      img.photoTimer = setTimeout(() => settle(false), 12000);
      img.onload = () => settle(true);
      img.onerror = () => settle(false);
      img.src = imageUrl(photo[key], photoWidth());
    }
  }
  function openViewer(photo, split) {
    if (!photo || photo.unavailable) return;
    const viewer = $('viewer');
    const compare = $('viewer-compare');
    $('viewer-title').textContent = photoTitle(photo);
    const range = $('viewer-range');
    range.hidden = !!photo.bounds;
    compare.classList.toggle('single-archive', !!photo.bounds);
    if (photo.bounds) {
      for (const id of ['viewer-before', 'viewer-after']) {
        const image = $(id);
        clearTimeout(image.photoTimer);
        image.onload = null;
        image.onerror = null;
      }
      compare.classList.remove('compare-loading', 'compare-failed', 'compare-only-before', 'compare-only-after');
      $('viewer-before').hidden = false;
      $('viewer-before').src = imageUrl(photo.before, photoWidth());
      $('viewer-before').alt = 'La photographie de 1970 à refaire';
      $('viewer-credit').textContent = archiveCredit(photo);
    } else {
      $('viewer-credit').textContent = '1970 · ' + photo.author1970 + ', BHVP · Aujourd’hui · ' + (photo.author || 'Contributeur anonyme') + ', Observatoire photo participatif';
      range.value = split;
      compare.style.setProperty('--split', split + '%');
      showComparison(compare, photo, 'viewer-before', 'viewer-after', 'viewer-range');
    }
    if (!viewer.open) viewer.showModal();
  }
  let sweepId = 0;
  function setSplit(v) {
    $('compare').style.setProperty('--split', v + '%');
    $('range').value = v;
  }
  function sweepCompare() {
    cancelAnimationFrame(sweepId);
    if (reducedMotion) return setSplit(50);
    const start = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - start) / 900);
      setSplit(100 - 50 * (1 - Math.pow(1 - k, 3)));
      if (k < 1) sweepId = requestAnimationFrame(step);
    };
    sweepId = requestAnimationFrame(step);
  }

  // ---------- Outils ----------
  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function capitalise(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function countUp(el, target, format, dur) {
    if (reducedMotion) { el.textContent = format(target); return; }
    const start = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - start) / dur);
      el.textContent = format(target * (1 - Math.pow(1 - k, 3)));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // ---------- Branchements ----------
  map.on('click', (e) => placeGuess(e.lngLat));
  $('action-btn').addEventListener('click', () => validate(false));
  $('next-btn').addEventListener('click', next);
  $('hint-btn').addEventListener('click', useHint);
  $('hint-full-btn').addEventListener('click', () => unlockHint(HINT_FULL_COST));
  $('zoom-in').addEventListener('click', () => zoomCenter(1.6));
  $('zoom-out').addEventListener('click', () => zoomCenter(1 / 1.6));
  $('zoom-reset').addEventListener('click', resetZoom);
  $('range').addEventListener('input', (e) => { cancelAnimationFrame(sweepId); setSplit(+e.target.value); });
  $('home-btn').addEventListener('click', () => { history.replaceState(null, '', location.pathname); openLobby(); });

  $('photo-retry').addEventListener('click', () => {
    startRound(roundProgress());
  });
  $('photo-skip').addEventListener('click', () => recordRound('photo'));
  $('resume-btn').addEventListener('click', resumeFree);
  $('dock-grow').addEventListener('click', (event) => {
    const wide = $('game').classList.toggle('map-wide');
    event.currentTarget.setAttribute('aria-pressed', String(wide));
    event.currentTarget.textContent = wide ? 'Réduire le plan' : 'Agrandir le plan';
    map.resize();
    layoutMount();
    if (game.hintOpen) layoutStrip();
  });
  $('lob-full').addEventListener('click', () => openViewer(lobbyPhoto, $('lob-range').value));
  $('res-full').addEventListener('click', () => openViewer(current(), $('range').value));
  $('viewer-range').addEventListener('input', (e) => $('viewer-compare').style.setProperty('--split', e.target.value + '%'));

  document.querySelectorAll('[role="radiogroup"]').forEach((group) => group.addEventListener('keydown', (event) => {
    const direction = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!direction) return;
    const buttons = [...group.querySelectorAll('button:not(:disabled)')];
    const index = buttons.indexOf(event.target);
    if (index < 0) return;
    event.preventDefault();
    const next = buttons[(index + direction + buttons.length) % buttons.length];
    next.click();
    next.focus();
  }));
  document.querySelectorAll('[data-setting]').forEach((b) => b.addEventListener('click', () => {
    const key = b.dataset.setting;
    store.settings[key] = key === 'timer' ? +b.dataset.value : b.dataset.value;
    save({ settings: store.settings });
    renderSettings();
  }));
  document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => {
    store.settings.modes[b.dataset.mode] = !store.settings.modes[b.dataset.mode];
    save({ settings: store.settings });
    renderSettings();
  }));
  $('arr-select').addEventListener('change', (e) => {
    store.settings.arr = +e.target.value;
    save({ settings: store.settings });
    renderSettings();
  });
  $('play-btn').addEventListener('click', () => {
    startFree(freePick(store.settings), store.settings, false, null);
  });
  $('lob-range').addEventListener('input', (e) => {
    const cmp = $('lobby-compare');
    cmp.dataset.touched = '1';
    cmp.style.setProperty('--split', e.target.value + '%');
  });
  $('daily-card').addEventListener('click', () => startDaily(parisDate()));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && document.body.dataset.state === 'lobby') openLobby();
  });
  $('share-btn').addEventListener('click', shareScore);
  $('recap-view').addEventListener('click', () => openViewer(game.photos[selectedRecap], 50));
  $('defi-btn').addEventListener('click', () => {
    shareOrCopy(GAME_NAME + ' : ' + fmtInt.format(total()) + ' pts. À vous de battre ce score sur les mêmes photos de 1970.', challengeUrl(game.photos, game.settings, total()), 'Lien du défi copié.');
  });
  $('again-btn').addEventListener('click', () => { history.replaceState(null, '', location.pathname); openLobby(); });

  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.repeat || $('viewer').open) return;
    const state = document.body.dataset.state;
    if (state === 'guess' && e.target === map.getCanvas()) {
      if (e.key === 'Enter') {
        e.preventDefault();
        placeGuess(map.getCenter());
      } else if (e.key === ' ' && game.guess) {
        e.preventDefault();
        validate(false);
      }
      return;
    }
    if (e.target.closest('input, select, textarea, button, a, summary, .maplibregl-canvas')) return;
    if (state === 'reveal' && e.key === ' ') {
      e.preventDefault();
      next();
    }
  });

  // ---------- Chargement ----------
  function setStateOnLoadError(message) {
    document.body.dataset.state = 'loading';
    $('load-message').textContent = message;
    $('load-retry').hidden = false;
    $('load-retry').onclick = () => location.reload();
  }
  fetch('photos.json', { signal: AbortSignal.timeout(12000) })
    .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
    .then((data) => {
      if (!Array.isArray(data?.photos) || data.photos.length < ROUNDS) throw new Error('Catalogue incomplet');
      return data;
    })
    .catch(() => {
      setStateOnLoadError('Impossible de charger le catalogue des photos.');
      return null;
    })
    .then((data) => {
      if (!data) return;
      imagePrefix = data.imagePrefix || imagePrefix;
      allPhotos = data.photos.map((p) => Object.assign(p, { arr: arrondissementNumber(p.place) }));
      missions = data.missions ?? [];
      contestSquares = data.grid ?? [];
      gridFeatures = contestSquares.map((bounds) => squareFeature(bounds, 'grid'));
      photosById = new Map([...allPhotos, ...missions].map((p) => [p.id, p]));
      $('home-btn').disabled = false;
      for (const p of allPhotos) if (p.arr) arrCounts.set(p.arr, (arrCounts.get(p.arr) || 0) + 1);
      const sel = $('arr-select');
      for (let n = 1; n <= 20; n++) {
        if ((arrCounts.get(n) || 0) < ROUNDS * 2) continue;
        const o = document.createElement('option');
        o.value = String(n);
        o.textContent = arrLabel(n) + ' · ' + arrCounts.get(n) + ' vues';
        sel.appendChild(o);
      }
      if (!sel.options.length) {
        document.querySelector('[data-value="quartier"]').disabled = true;
        store.settings.area = 'paris';
      } else if (![...sel.options].some((option) => +option.value === store.settings.arr)) {
        store.settings.arr = +sel.options[0].value;
      }

      const params = new URLSearchParams(location.search);
      if (params.has('defi')) {
        const challenge = parseChallenge(params);
        if (challenge) {
          const saved = (load() ?? store).challenge;
          startFree(challenge.photos, challenge.settings, true, challenge.opponent, saved?.key === location.search ? saved : null);
        } else {
          openLobby();
          setNotice('Ce défi est incomplet ou certaines photos ne sont plus disponibles.');
        }
        return;
      }
      const day = params.get('jour');
      if (params.get('mode') === 'daily') return startDaily(parisDate());
      if (isDailyDate(day ?? '')) return startDaily(day);
      openLobby();
      if (day) setNotice('Cette partie du jour n’est pas disponible.');
    })
    .catch(() => setStateOnLoadError('Impossible de démarrer Parisdle.'));

})();
