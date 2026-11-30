import { readdir, readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, dirname, relative } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const root = fileURLToPath(new URL('../', import.meta.url));
const fail = (message) => {
  throw new Error(message);
};
async function walk(dir) {
  const out = [];
  for (const n of await readdir(dir)) {
    const p = resolve(dir, n);
    if ((await stat(p)).isDirectory()) {
      if (!['qa', 'releases', 'sikisi'].includes(n)) out.push(...(await walk(p)));
    } else out.push(p);
  }
  return out;
}
for (const path of await walk(root)) {
  if (!/\.(js|mjs)$/.test(path)) continue;
  const result = spawnSync(process.execPath, ['--check', path], { encoding: 'utf8' });
  if (result.status !== 0) fail(result.stderr);
  const source = await readFile(path, 'utf8');
  for (const match of source.matchAll(/(?:from\s*|import\s*\()\s*['"]([^'"]+)['"]/g)) {
    const spec = match[1];
    if (spec.startsWith('node:') && path.includes('/scripts/')) continue;
    if (spec.startsWith('node:') && path.includes('/tests/')) continue;
    if (!spec.startsWith('./') && !spec.startsWith('../'))
      fail('Non-local runtime import: ' + spec);
    const dest = resolve(dirname(path), spec);
    if (relative(root, dest).startsWith('..')) fail('Import escapes package: ' + spec);
    await stat(dest);
  }
}
try {
  const manifest = JSON.parse(await readFile(resolve(root, 'manifest.json'), 'utf8'));
  for (const [file, hash] of Object.entries(manifest.integrity)) {
    const actual = createHash('sha256')
      .update(await readFile(resolve(root, file)))
      .digest('hex');
    if (actual !== hash) fail('Manifest mismatch: ' + file);
  }
  console.log(`Manifest: ${Object.keys(manifest.integrity).length} hashes verified`);
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
const tests = (await readdir(resolve(root, 'tests')))
  .filter((f) => f.endsWith('.test.mjs'))
  .map((f) => resolve(root, 'tests', f));
const result = spawnSync(process.execPath, ['--test', ...tests], { stdio: 'inherit' });
if (result.status !== 0) process.exit(result.status || 1);
console.log('Syntax, local import closure and contracts checked');
