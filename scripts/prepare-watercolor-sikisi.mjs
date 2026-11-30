// Reproducible local staging only. Does not write to the SIKISI center or game vendor.
import { mkdir, readFile, writeFile, readdir, stat } from 'node:fs/promises';
import { resolve, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
const root = fileURLToPath(new URL('../', import.meta.url));
const source = resolve(root, 'js/effects/watercolor-smoke');
const pkg = JSON.parse(await readFile(resolve(source, 'package.json'), 'utf8'));
const top = [
  'index.js',
  'fluid.js',
  'paper.js',
  'runtime.js',
  'fluid-shaders.js',
  'shaders.js',
  'watercolor-appearance.js',
  'preset.js',
  'pour-random.js',
  'render-utils.js',
  'source-drop.js',
  'index.d.ts',
  'package.json',
  'README.md',
  'CHANGELOG.md',
  'NOTICE.md',
];
const directories = ['docs', 'examples', 'scripts', 'tests'];
async function walk(dir) {
  const files = [];
  for (const name of (await readdir(dir)).sort()) {
    const p = resolve(dir, name);
    if ((await stat(p)).isDirectory()) files.push(...(await walk(p)));
    else files.push(p);
  }
  return files;
}
const files = [
  ...top,
  ...(
    await Promise.all(
      directories.map(async (name) =>
        (await walk(resolve(source, name))).map((p) => relative(source, p)),
      ),
    )
  ).flat(),
].sort();
const bytes = new Map(
  await Promise.all(files.map(async (name) => [name, await readFile(resolve(source, name))])),
);
for (const [name, data] of bytes) {
  if (!name.endsWith('.js')) continue;
  for (const m of data.toString().matchAll(/(?:from\s*|import\s*\()\s*['"]([^'"]+)['"]/g)) {
    if (!m[1].startsWith('.')) throw new Error('Runtime must use local imports: ' + name);
    const dependency = relative(source, resolve(source, dirname(name), m[1]));
    if (!bytes.has(dependency)) throw new Error('Missing dependency: ' + dependency);
  }
}
const manifest = {
  schema: 1,
  id: '@sikisi/watercolor-smoke',
  version: pkg.version,
  capabilities: [
    'watercolor-paper',
    'watercolor-smoke',
    'color-wash',
    'mesh-obstacles',
    'source-impact',
  ],
  dependencies: {},
  entry: 'index.js',
  files,
  moduleEntries: { watercolor: 'index.js' },
  requirements: {
    injected: ['THREE', 'WebGLRenderer'],
    webgl: 2,
    extensions: ['EXT_color_buffer_float'],
    paperColorAttachments: 2,
    testedThree: '0.186.1',
  },
  integrity: Object.fromEntries(
    [...bytes].map(([name, data]) => [name, createHash('sha256').update(data).digest('hex')]),
  ),
};
const output = resolve(root, `artifacts/sikisi-watercolor-smoke-${pkg.version}`);
const assetPath = 'assets/effect/watercolor-smoke';
const payload = resolve(output, assetPath);
await mkdir(payload, { recursive: true });
// Refuse stale extras so a re-run cannot silently package an old runtime file.
const expected = new Set([...files, 'manifest.json']);
for (const path of await walk(payload))
  if (!expected.has(relative(payload, path))) throw new Error('Unexpected staged file: ' + path);
for (const [name, data] of bytes) {
  const dest = resolve(payload, name);
  await mkdir(dirname(dest), { recursive: true });
  await writeFile(dest, data);
}
const manifestText = JSON.stringify(manifest, null, 2) + '\n';
await writeFile(resolve(payload, 'manifest.json'), manifestText);
await writeFile(resolve(source, 'manifest.json'), manifestText);
const card = JSON.parse(await readFile(resolve(source, 'sikisi/card.json'), 'utf8'));
card.files = [...top, ...directories, 'manifest.json'].sort().map((name) => `${assetPath}/${name}`);
await mkdir(resolve(output, 'catalog'), { recursive: true });
await writeFile(
  resolve(output, 'catalog/watercolor-smoke.json'),
  JSON.stringify(card, null, 2) + '\n',
);
await writeFile(
  resolve(output, 'IMPORT.md'),
  `# Импорт watercolor-smoke ${pkg.version}\n\nЭто подготовленная локальная сборка, в центре не зарегистрирована.\n\n1. Проверить пакет: cd assets/effect/watercolor-smoke && npm run check.\n2. Скопировать assets/effect/watercolor-smoke в одноимённую папку центра СИКИСИ.\n3. Прочитать catalog/watercolor-smoke.json и передать объект в catalog.saveItem из server/core/catalog.mjs центра. Не копировать карточку напрямую поверх существующей: версия и updated назначаются центром. При совпадении id сначала проверить существующий элемент.\n4. Выполнить npm run check в центре.\n5. Для подключения выполнить из центра node tools/sikisi.mjs use keynlock watercolor-smoke, затем проверки игры.\n\nИмпортировать index.js из vendor/sikisi/effect/watercolor-smoke/. THREE, renderer и текстуры передаёт хост. Публичная лицензия не назначена; пакет UNLICENSED/private. Подробности — README.md и docs/SIKISI.md внутри пакета.\n`,
);
console.log(
  JSON.stringify(
    { output, files: files.length, bytes: [...bytes.values()].reduce((n, b) => n + b.length, 0) },
    null,
    2,
  ),
);
