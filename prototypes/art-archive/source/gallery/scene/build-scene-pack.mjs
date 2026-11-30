/** Keynlock scene data build: runtime-ready manifest and optional portable asset folder. */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCatalog, webpDimensions } from '../catalog.mjs';
import { GAME_HALLS, validPlacement } from '../game-placement.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const defaultSource = path.join(root, 'outputs/art_archive_1000');
const defaultManifestPath = path.join(root, 'gallery/scene/manifest.v1.json');
const dataSchema = 'keynlock.paintings.scene.v1';

function safeSelection(selection) {
  if (!selection) return { excluded: new Set(), paintings: new Map(), placement: {}, categories: {}, subjects: {} };
  if (!Array.isArray(selection.excluded_ids)) throw new Error('Selection export: excluded_ids must be an array');
  return {
    excluded: new Set(selection.excluded_ids),
    paintings: new Map((selection.paintings ?? []).map(p => [p.id, p])),
    placement: selection.placement_overrides || {},
    categories: selection.category_overrides || {},
    subjects: selection.subject_overrides || {},
  };
}

/** Assets default to shared source ZIP's images; optional output directory makes independent scene bundle. */
export async function buildSceneManifest({
  source = defaultSource,
  manifestPath = defaultManifestPath,
  portableDirectory = null,
  selectionPath = null,
  dimensionsPath = path.join(root, 'gallery/scene/physical-dimensions.json'),
} = {}) {
  const { artworks } = await createCatalog(source, { includeImages: false });
  const raw = JSON.parse(await fs.readFile(path.join(source, 'paintings-enriched-v7.json'), 'utf8'));
  const rawById = new Map(raw.map(p => [p.id, p]));
  const selection = safeSelection(selectionPath ? JSON.parse(await fs.readFile(selectionPath, 'utf8')) : null);
  const dimensions = JSON.parse(await fs.readFile(dimensionsPath, 'utf8'));
  if (dimensions.schema !== 'keynlock.paintings.physical-dimensions.v1' || typeof dimensions.sizes !== 'object') {
    throw new Error('Invalid physical dimensions override file');
  }
  const physicalSizes = dimensions.sizes;
  const records = [];
  const includedSet = new Set(artworks.map(p => p.id));
  for (const id of Object.keys(physicalSizes)) {
    if (!includedSet.has(id)) throw new Error('Unknown physical dimension override: ' + id);
  }
  const isPortable = Boolean(portableDirectory);
  const imagePathFor = id => isPortable
    ? `images/${id}.webp`
    : `../../outputs/art_archive_1000/offline-images/${id}.webp`;

  for (let start = 0; start < artworks.length; start += 48) {
    const batch = artworks.slice(start, start + 48).filter(p => !selection.excluded.has(p.id));
    const built = await Promise.all(batch.map(async artwork => {
      const p = rawById.get(artwork.id);
      if (!p) throw new Error('Metadata missing: ' + artwork.id);
      const imageFile = path.join(source, 'offline-images', artwork.id + '.webp');
      const imageBytes = await fs.readFile(imageFile);
      const { width, height } = webpDimensions(imageBytes);
      const userRow = selection.paintings.get(artwork.id) || {};
      const category = selection.categories[artwork.id] ?? userRow.category ?? artwork.category;
      const subject = selection.subjects[artwork.id] ?? userRow.subject ?? artwork.subject;
      const overridden = selection.placement[artwork.id];
      const fromRow = (userRow.game_hall && userRow.game_wall)
        ? { hall: userRow.game_hall, wall: userRow.game_wall } : null;
      const fromOverride = typeof overridden === 'string' && overridden.includes('/')
        ? { hall: overridden.split('/')[0], wall: overridden.split('/')[1] } : null;
      const placement = fromOverride || fromRow || { hall: artwork.gamePlacement.hall, wall: artwork.gamePlacement.wall };
      if (!validPlacement(placement)) throw new Error('Invalid placement: ' + artwork.id);
      const physical = physicalSizes[artwork.id] ?? null;
      if (physical && (!Number.isFinite(physical.widthM) || !Number.isFinite(physical.heightM)
        || physical.widthM <= 0 || physical.heightM <= 0)) {
        throw new Error('Invalid physical size: ' + artwork.id);
      }
      return {
        id: artwork.id, title: artwork.title, artist: artwork.artist, year: artwork.year,
        museum: artwork.museum, region: p.region, medium: p.medium,
        category, subject, score: artwork.score,
        placement: { hall: placement.hall, wall: placement.wall },
        image: {
          path: imagePathFor(artwork.id),
          widthPx: width, heightPx: height,
          aspect: Number((width / height).toFixed(6)),
          quality: 'offline_preview',
          hdUrl: p.image_full || null,
        },
        physicalSizeM: physical ? { width: physical.widthM, height: physical.heightM } : null,
        rights: { status: p.rights_status, license: p.license, licenseUrl: p.license_source },
        sourceUrl: p.artwork_page,
      };
    }));
    records.push(...built);
  }

  const manifest = {
    schema: dataSchema,
    version: 1,
    imageQuality: 'webp_offline_preview; replace with reviewed high resolution before close-up use',
    physicalSizeStatus: 'unknown_unless_record_physicalSizeM_is_present',
    count: records.length,
    halls: GAME_HALLS.map(h => ({ id: h.id, title: h.title, walls: h.walls.map(([id, title]) => ({ id, title })) })),
    paintings: records,
  };
  if (new Set(records.map(p => p.id)).size !== records.length) throw new Error('Duplicate painting IDs');

  const destinationManifest = isPortable ? path.join(portableDirectory, 'manifest.v1.json') : manifestPath;
  await fs.mkdir(path.dirname(destinationManifest), { recursive: true });
  await fs.writeFile(destinationManifest, JSON.stringify(manifest));
  if (isPortable) {
    const imageDir = path.join(portableDirectory, 'images');
    await fs.mkdir(imageDir, { recursive: true });
    for (let start = 0; start < records.length; start += 32) {
      await Promise.all(records.slice(start, start + 32).map(p => fs.copyFile(
        path.join(source, 'offline-images', p.id + '.webp'), path.join(imageDir, p.id + '.webp')
      )));
    }
    for (const f of ['load-catalog.mjs', 'three-painting.mjs', 'README.md']) {
      await fs.copyFile(path.join(root, 'gallery/scene', f), path.join(portableDirectory, f));
    }
  }
  console.log(`Scene manifest: ${records.length} paintings, ${isPortable ? 'portable' : 'shared'} images`);
  return manifest;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
  await buildSceneManifest({
    portableDirectory: opt('--portable') ? path.resolve(opt('--portable')) : null,
    selectionPath: opt('--selection') ? path.resolve(opt('--selection')) : null,
  });
}
