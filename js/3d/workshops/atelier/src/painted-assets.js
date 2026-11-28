/**
 * Keep the Atelier's four original gouache finishes in the application build.
 * The published room must not depend on separate texture file requests after
 * its controls have already appeared. Node-only tests use the files'
 * module-relative URLs; Vite resolves these imports to embedded WebP image data.
 */
const rawAssets = typeof import.meta.glob === 'function'
  ? import.meta.glob(['../../../shared/materials/wood/wood-*-gouache-v2.webp','../../../shared/materials/surfaces/atelier-wallpaper-gouache.webp'], { eager: true, query: '?inline', import: 'default' })
  : {};

const assets = Object.fromEntries(Object.entries(rawAssets).map(([path,value]) => [path.split('/').pop(),value]));

function source(filename, fallback) {
  return assets[filename] || fallback;
}

export const atelierWoodSources = [
  source('wood-oak-gouache-v2.webp', new URL('../../../shared/materials/wood/wood-oak-gouache-v2.webp', import.meta.url).href),
  source('wood-walnut-gouache-v2.webp', new URL('../../../shared/materials/wood/wood-walnut-gouache-v2.webp', import.meta.url).href),
  source('wood-ash-gouache-v2.webp', new URL('../../../shared/materials/wood/wood-ash-gouache-v2.webp', import.meta.url).href),
];

export const atelierWallpaperSource = source('atelier-wallpaper-gouache.webp',
  new URL('../../../shared/materials/surfaces/atelier-wallpaper-gouache.webp', import.meta.url).href);
