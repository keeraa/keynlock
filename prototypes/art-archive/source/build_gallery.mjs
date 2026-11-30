import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCatalog } from './gallery/catalog.mjs';
import { SUBJECTS, UNKNOWN_SUBJECT } from './gallery/subject.mjs';
import {GAME_HALLS} from './gallery/game-placement.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const directory = path.join(root, 'outputs/art_archive_1000');
const output = path.join(directory, 'keynlock-art-gallery-enriched-v7.html');

const browserModules = [
  'core', 'icons', 'filters', 'cards', 'preview', 'import-export', 'events',
];
const [template, styles, catalog, ...scripts] = await Promise.all([
  fs.readFile(path.join(root, 'gallery/template.html'), 'utf8'),
  fs.readFile(path.join(root, 'gallery/styles.css'), 'utf8'),
  createCatalog(directory),
  ...browserModules.map(name => fs.readFile(path.join(root, 'gallery/browser', name + '.js'), 'utf8')),
]);

// Produce one standalone file so opening it through file:// requires no server.
const data = JSON.stringify(catalog.artworks).replaceAll('</', '<\\/');
const application = "(() => { 'use strict';\n"
  + 'const SUBJECTS = ' + JSON.stringify(SUBJECTS) + ';\n'
  + 'const UNKNOWN_SUBJECT = ' + JSON.stringify(UNKNOWN_SUBJECT) + ';\n'
  + 'const GAME_HALLS = ' + JSON.stringify(GAME_HALLS) + ';\n'
  + scripts.join('\n\n') + '\n})();';
const html = template
  .replace('__CSS__', styles)
  .replace('__APP__', application)
  .replace('__PAYLOAD__', data)
  .replaceAll('__COUNT__', String(catalog.artworks.length))
  .replace('Архив картин · 1500', 'Архив картин · ' + catalog.artworks.length)
  .replace('<strong id="total">1500', '<strong id="total">' + catalog.artworks.length);

if (html.includes('__PAYLOAD__') || html.includes('__CSS__') || html.includes('__APP__')) {
  throw new Error('Не удалось собрать автономный HTML');
}
await fs.writeFile(output, html);
console.log(
  'HTML ' + catalog.artworks.length + ' paintings; ' +
  catalog.removedByFormat + ' extreme formats; ' +
  catalog.removedByRights + ' unresolved rights; ' +
  catalog.removedByUser + ' curated exclusions; ' +
  Buffer.byteLength(html) + ' bytes',
);
