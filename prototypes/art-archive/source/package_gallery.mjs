import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { createCatalog } from './gallery/catalog.mjs';
import { buildSceneManifest } from './gallery/scene/build-scene-pack.mjs';

const exec = promisify(execFile);
const root = path.dirname(fileURLToPath(import.meta.url));
const source = path.join(root, 'outputs/art_archive_1000');
const destination = path.join(source, 'keynlock-art-gallery-source.zip');
const stage = await fs.mkdtemp(path.join(os.tmpdir(), 'keynlock-gallery-source-'));
const archiveStage = await fs.mkdtemp(path.join(os.tmpdir(), 'keynlock-gallery-archive-'));
const freshArchive = path.join(archiveStage, 'keynlock-art-gallery-source.zip');

try {
  const { artworks } = await createCatalog(source, { includeImages: false });
  // Include a current, scene-ready manifest in each source ZIP.
  const sceneManifest = await buildSceneManifest({ source });
  if (sceneManifest.count !== artworks.length) throw new Error('Scene manifest count mismatch');
  const included = new Set(artworks.map(p => p.id));
  const originals = JSON.parse(await fs.readFile(path.join(source, 'paintings-enriched-v7.json'), 'utf8'));
  const cleanedMetadata = originals.filter(p => included.has(p.id));
  if (cleanedMetadata.length !== artworks.length) throw new Error('Не совпадает количество работ');

  await fs.copyFile(path.join(root, 'build_gallery.mjs'), path.join(stage, 'build_gallery.mjs'));
  await fs.copyFile(path.join(root, 'package_gallery.mjs'), path.join(stage, 'package_gallery.mjs'));
  await fs.copyFile(path.join(root, 'test_gallery_logic.mjs'), path.join(stage, 'test_gallery_logic.mjs'));
  await fs.copyFile(path.join(root, 'test_scene_pack.mjs'), path.join(stage, 'test_scene_pack.mjs'));
  await fs.cp(path.join(root, 'gallery'), path.join(stage, 'gallery'), { recursive: true });
  const target = path.join(stage, 'outputs/art_archive_1000');
  const imageDir = path.join(target, 'offline-images');
  await fs.mkdir(imageDir, { recursive: true });
  await fs.writeFile(path.join(target, 'paintings-enriched-v7.json'), JSON.stringify(cleanedMetadata, null, 2));

  // Copy only candidates that can appear in the game; omit rejected rights and formats.
  for (let start = 0; start < artworks.length; start += 32) {
    await Promise.all(artworks.slice(start, start + 32).map(p => fs.copyFile(
      path.join(source, 'offline-images', p.id + '.webp'),
      path.join(imageDir, p.id + '.webp'),
    )));
  }
  // `zip -r` updates existing archives instead of removing absent entries.
  // Always build a fresh ZIP, otherwise rejected images survive old builds.
  await exec('zip', ['-q', '-r', '-9', freshArchive, '.'], { cwd: stage, maxBuffer: 1024 * 1024 });
  const { stdout } = await exec('unzip', ['-Z', '-1', freshArchive], { maxBuffer: 2 * 1024 * 1024 });
  const packedImages = stdout.split(/\r?\n/).map(line => line.match(/offline-images\/(ART-\d{4})\.webp$/)?.[1]).filter(Boolean);
  if (packedImages.length !== artworks.length
    || new Set(packedImages).size !== artworks.length
    || packedImages.some(id => !included.has(id))) {
    throw new Error('Пакет содержит лишние или отсутствующие изображения');
  }
  await fs.copyFile(freshArchive, destination);
  console.log('Source ZIP: ' + artworks.length + ' works, ' + (await fs.stat(destination)).size + ' bytes');
} finally {
  await fs.rm(stage, { recursive: true, force: true });
  await fs.rm(archiveStage, { recursive: true, force: true });
}
