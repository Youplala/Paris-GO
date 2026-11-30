#!/usr/bin/env node
/**
 * Génère les données publiques du site à partir du snapshot :
 * - site/play/photos.json : les reprises publiées avec une position exacte et les
 *   missions terrain, réservées à des archives de carrés sans reprise publiée ;
 * - site/assets/data/vitrine.json : chiffres, grille de progression et quelques paires
 *   avant/après pour la page d'accueil.
 *
 * Liste blanche de champs publics, déjà affichés par l'application
 * (auteurs, adresse, cote BHVP, lien de fiche) ; rien d'autre ne sort du snapshot.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { formatContributorName } from '../src/utils/community-stats.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(root, 'assets/data/observatoire-snapshot.json');
const target = path.join(root, 'site/play/photos.json');
const vitrineTarget = path.join(root, 'site/assets/data/vitrine.json');
const missionSource = path.join(root, 'scripts/data/parisdle-mission-archives.json');

const IMAGE_PREFIX = 'https://i0.wp.com/';

/** Les URL d'images passent toutes par le CDN Jetpack : on ne garde que le chemin. */
export function compactImage(url) {
  if (typeof url !== 'string' || !url.startsWith(IMAGE_PREFIX)) return null;
  return url.slice(IMAGE_PREFIX.length).replace(/\?ssl=1$/, '');
}

const round5 = (value) => Math.round(value * 1e5) / 1e5;

const UNKNOWN_1970 = 'Photographe non identifié';

/**
 * Comme dans l'application : prénom entier, nom de famille réduit à son initiale. Le site
 * ne publie jamais le nom complet d'un photographe, de 1970 comme d'aujourd'hui.
 */
export function publicName(name, fallback = '') {
  const raw = typeof name === 'string' ? name.trim() : '';
  if (!raw || /non identifi|anonyme|inconnu/i.test(raw)) return fallback;
  return formatContributorName(raw);
}

// Only checked thumbnails from the BHVP viewer. The site links to the source instead of storing copies.
const BHVP_ORIGIN = 'https://bibliotheques-specialisees.paris.fr';
const BHVP_HOST = new URL(BHVP_ORIGIN).hostname;
const BHVP_THUMBNAIL = /^\/in\/dz\/thumb\/(?:256|512)\/[A-Za-z0-9_/-]+\.jpg$/;
const BHVP_ARK = /^\/ark:\/73873\/[A-Z0-9-]+\/([AB]\d+)\/(v\d+)$/i;

function officialSquare(square) {
  const b = square.bounds;
  return !square.approximateBounds && Array.isArray(b) && b.length === 4 && b.every(Number.isFinite)
    && b[0] < b[2] && b[1] < b[3];
}

function missionFrame(archive, refs, source) {
  let index = 0;
  for (const [fondsIndex, document, views, metadataIndex] of refs) {
    const fonds = archive.fonds[fondsIndex];
    if (!fonds) continue;
    const numbers = Array.isArray(views) ? views : Array.from({ length: views }, (_, i) => i + 1);
    for (const view of numbers) {
      const link = archive.urlTemplate.replace('{fonds}', fonds).replace('{document}', document)
        .replace('{view}', String(view).padStart(archive.viewPadding, '0'));
      if (link === source) return { index, metadata: archive.metadata?.[metadataIndex] };
      index++;
    }
  }
  return null;
}

export function buildMissions(snapshot, archives) {
  const squares = new Map((snapshot.squares ?? []).filter(officialSquare).map((square) => [square.id, square]));
  const missions = [];
  for (const archive of archives) {
    const square = squares.get(archive.squareId);
    if (!square || square.recaptureCount !== 0 || !BHVP_THUMBNAIL.test(archive.image)) continue;
    if (!Number.isInteger(archive.arr) || archive.arr < 1 || archive.arr > 20) continue;
    const match = BHVP_ARK.exec(archive.ark);
    if (!match) continue;
    const source = BHVP_ORIGIN + archive.ark;
    const frame = missionFrame(snapshot.archive, square.refs, source);
    if (!frame) continue;
    const { index, metadata } = frame;
    missions.push({
      id: 'mission-' + square.id + '-' + match[1] + '-' + match[2],
      squareId: square.id,
      squareName: square.name,
      frame: index,
      arr: archive.arr,
      bounds: square.bounds,
      before: BHVP_HOST + archive.image,
      source,
      author1970: publicName(metadata?.author, UNKNOWN_1970),
      callNumber: metadata?.callNumber || '',
    });
  }
  return missions;
}

export function buildGameData(snapshot, missionArchives = []) {
  const photos = [];
  for (const station of snapshot.stations ?? []) {
    if (station.kind !== 'recapture-1970' || !station.hasRecapture || station.approximate) continue;
    const before = compactImage(station.referenceImage);
    const after = compactImage(station.recaptureImage);
    const { latitude, longitude } = station.coordinate ?? {};
    if (!before || !after || !Number.isFinite(latitude) || !Number.isFinite(longitude)) continue;
    photos.push({
      id: station.id,
      lat: round5(latitude),
      lon: round5(longitude),
      before,
      after,
      place: station.address || station.name || '',
      author1970: publicName(station.referenceMetadata?.author || station.author, UNKNOWN_1970),
      callNumber: station.referenceMetadata?.callNumber || '',
      author: publicName(station.recaptureAuthor),
    });
  }
  photos.sort((a, b) => a.id.localeCompare(b.id));
  return {
    generatedAt: snapshot.generatedAt,
    imagePrefix: IMAGE_PREFIX,
    archivePhotos: snapshot.metrics?.archivePhotos1970 ?? null,
    count: photos.length,
    photos,
    missions: buildMissions(snapshot, missionArchives),
    grid: (snapshot.squares ?? []).filter(officialSquare).map((square) => square.bounds),
  };
}

const round6 = (value) => Math.round(value * 1e6) / 1e6;

/** Hachage stable (FNV-1a) : la vitrine ne change que si le snapshot change. */
function stableHash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function metres(a, b) {
  const rad = Math.PI / 180;
  const x = (b.lon - a.lon) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.sqrt(x * x + y * y) * 6371008.8;
}

export function buildVitrine(snapshot, game, pairCount = 36) {
  const squares = (snapshot.squares ?? [])
    .filter((s) => Array.isArray(s.bounds) && s.bounds.length === 4 && s.photoCount > 0)
    .map((s) => [...s.bounds.map(round6), s.photoCount, s.recaptureCount ?? 0]);

  const ordered = [...game.photos].sort((a, b) => stableHash(a.id) - stableHash(b.id));
  const pairs = [];
  for (const photo of ordered) {
    if (pairs.every((p) => metres(p, photo) > 900)) pairs.push(photo);
    if (pairs.length === pairCount) break;
  }

  const m = snapshot.metrics ?? {};
  const contributors = new Set(
    (snapshot.stations ?? []).map((s) => s.recaptureAuthor).filter(Boolean),
  ).size;
  return {
    generatedAt: snapshot.generatedAt,
    imagePrefix: game.imagePrefix,
    metrics: {
      recaptures: m.recapturesPublished ?? game.count,
      archivePhotos: m.archivePhotos1970 ?? null,
      squares: m.gridSquares ?? squares.length,
      squaresOpened: m.squaresOpened ?? null,
      contributors,
      playable: game.count,
    },
    squares,
    pairs,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const snapshot = JSON.parse(await readFile(source, 'utf8'));
  const missionArchives = JSON.parse(await readFile(missionSource, 'utf8'));
  const data = buildGameData(snapshot, missionArchives);
  await writeFile(target, JSON.stringify(data) + '\n');
  console.log(`${data.count} lieux précis, ${data.missions.length} missions terrain → ${path.relative(root, target)}`);
  const vitrine = buildVitrine(snapshot, data);
  await mkdir(path.dirname(vitrineTarget), { recursive: true });
  await writeFile(vitrineTarget, JSON.stringify(vitrine) + '\n');
  console.log(`${vitrine.pairs.length} paires, ${vitrine.squares.length} carrés → ${path.relative(root, vitrineTarget)}`);
}
