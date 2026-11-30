import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const posix = value => value.replaceAll('\\', '/');
const fail = message => { throw new Error(message); };

function walk(dir, predicate = () => true) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = resolve(dir, name);
    const stat = statSync(full);
    if (stat.isDirectory()) out.push(...walk(full, predicate));
    else if (predicate(full)) out.push(full);
  }
  return out;
}

function localAttributeRefs(html, tag, attr) {
  const refs = [];
  const tagRe = new RegExp(`<${tag}\\b[^>]*>`, 'gi');
  const attrRe = new RegExp(`\\b${attr}=["']([^"']+)["']`, 'i');
  for (const match of html.matchAll(tagRe)) {
    const a = match[0].match(attrRe);
    if (a) refs.push(a[1]);
  }
  return refs.filter(x => !/^(?:https?:|data:|#)/i.test(x));
}

function assertBalancedCss(css,path){
  let depth=0,quote='',comment=false;
  for(let i=0;i<css.length;i++){
    const char=css[i],next=css[i+1];
    if(comment){if(char==='*'&&next==='/'){comment=false;i++;}continue;}
    if(quote){if(char==='\\'){i++;continue;}if(char===quote)quote='';continue;}
    if(char==='/'&&next==='*'){comment=true;i++;continue;}
    if(char==='"'||char==="'"){quote=char;continue;}
    if(char==='{')depth++;
    if(char==='}'&&--depth<0)fail(`Unexpected CSS closing brace in ${path}`);
  }
  if(comment||quote||depth!==0)fail(`Unbalanced CSS syntax in ${path}`);
}

const htmlPath = resolve(root, 'index.html');
const html = readFileSync(htmlPath, 'utf8');
const scripts = localAttributeRefs(html, 'script', 'src');
const expectedScriptOrder = ["js/core/asset-preload.js","js/core/reward-policy.js","js/core/game-catalog.js","js/core/challenge-hud.js","js/core/tool-motion.js","js/core/game-defeat.js","js/core/state.js","js/core/puzzle-modes.js","js/core/audio.js","js/core/ui.js","js/world/inventory.js","js/world/lair.js","js/world/navigation.js","js/core/digital-helpers.js","js/modes/drum.js","js/modes/oscilloscope.js","js/core/game.js","js/modes/signalbalance.js","js/modes/composite.js","js/modes/tension.js","js/modes/resonance.js","js/modes/deduction.js","js/modes/workingangle.js","js/modes/turnmemory.js","js/modes/keyprofile.js","js/modes/pinflight.js","js/modes/springtumblers.js","js/modes/museum.js","js/modes/silhouettes.js","js/modes/pairednodes.js","js/modes/pipeline.js","js/modes/wharf.js","js/modes/ringsecret.js","js/modes/cylinderpath.js","js/modes/soundlatch.js","js/modes/torqueangle.js","js/modes/ringpassage.js","js/modes/twinbalance.js","js/modes/timingneedle.js","js/modes/symbolpins.js","js/modes/base-locks.js","js/world/alchemy-stations.js","js/world/alchemy-ui.js","js/world/alchemy-inventory.js","js/world/guards.js","js/world/missions.js","js/world/game-settings.js","js/world/collection.js","js/core/init.js","js/core/inventory-hit-testing.js"];
expectedScriptOrder.splice(1,0,'js/core/story-dialogs.js','js/core/main-menu.js','js/core/save-recovery.js');
expectedScriptOrder.splice(1,0,'js/data/world.js','js/data/economy.js','js/data/restoration.js','js/data/paintings.js');
expectedScriptOrder.splice(1,0,'js/core/save-store.js');
expectedScriptOrder.splice(expectedScriptOrder.indexOf('js/core/puzzle-modes.js'),0,'js/core/resources.js');
expectedScriptOrder.splice(expectedScriptOrder.indexOf('js/world/navigation.js'),0,'js/world/map-viewport.js');
expectedScriptOrder.splice(expectedScriptOrder.indexOf('js/world/guards.js'),0,'js/world/restoration.js');
expectedScriptOrder.splice(expectedScriptOrder.indexOf('js/world/guards.js'),0,'js/core/painting-rewards.js');
expectedScriptOrder.splice(expectedScriptOrder.indexOf('js/world/alchemy-stations.js'),0,'js/world/alchemy-engine.js');
expectedScriptOrder.splice(expectedScriptOrder.indexOf('js/world/alchemy-stations.js'),0,'js/world/alchemy-distillation.js');
expectedScriptOrder.splice(expectedScriptOrder.indexOf('js/world/alchemy-ui.js'),0,'js/world/alchemy-pigments.js');
expectedScriptOrder.splice(expectedScriptOrder.indexOf('js/core/init.js'),0,'js/data/campaign.js','js/data/chapter-story.js','js/core/campaign-route.js','js/world/campaign.js','js/world/onboarding.js','js/world/mission-lessons.js','js/world/chapter-story.js');
expectedScriptOrder.push('js/core/tooltips.js');
if (JSON.stringify(scripts) !== JSON.stringify(expectedScriptOrder)) fail('JavaScript load order changed; classic scripts share one lexical environment.');
const links = localAttributeRefs(html, 'link', 'href').filter(x => x.endsWith('.css'));

const contentContext = { window: {} };
for (const ref of ['js/data/world.js','js/data/economy.js','js/data/restoration.js','js/data/paintings.js']) {
  runInNewContext(readFileSync(resolve(root, ref), 'utf8'), contentContext, { filename: ref });
}
const content = contentContext.window.KeynlockContent;
if (!content?.world || !content?.economy || !content?.restoration || !content?.paintings) fail('Content catalog is incomplete.');
const districtIds = new Set(Object.keys(content.world.districts));
const componentIds = new Set(content.economy.components.map(item => item.id));
const paintingIds = content.paintings.map(item => item.id);
const gameCatalogSource = readFileSync(resolve(root, 'js/core/game-catalog.js'), 'utf8');
const gameDefinitionBlock = gameCatalogSource.split('const GAME_DEFINITIONS={')[1]?.split('// Scene art belongs')[0] || '';
const gameIds = new Set([...gameDefinitionBlock.matchAll(/^\s{2}([a-z0-9]+):\{/gm)].map(match => match[1]));
if (new Set(paintingIds).size !== paintingIds.length) fail('Painting ids must be unique.');
for (const painting of content.paintings) {
  if (!painting.id || !painting.title || !painting.artist || !painting.year || !painting.image) fail(`Incomplete painting: ${painting.id || 'unknown'}`);
  if (!painting.colors.every(color => componentIds.has(color))) fail(`Unknown reward color in painting: ${painting.id}`);
}
for (const place of content.world.missionPlaces) {
  if (!gameIds.has(place.mode)) fail(`Unknown mission game: ${place.mode}`);
  if (!districtIds.has(place.district)) fail(`Unknown mission district: ${place.district}`);
  if (!Number.isFinite(place.x) || !Number.isFinite(place.y)) fail(`Invalid mission coordinates: ${place.mode}`);
}
for (const district of Object.values(content.restoration.categoryDistricts)) {
  if (!districtIds.has(district)) fail(`Unknown restoration district: ${district}`);
}

for (const ref of [...scripts, ...links]) {
  if (!existsSync(resolve(root, ref))) fail(`Missing index resource: ${ref}`);
}

// 3D scenes have their own entry points. Effects are imported as modules.
const jsFiles = walk(resolve(root, 'js'), f => f.endsWith('.js') && !/^js\/(?:3d|effects)\//.test(posix(relative(root, f))));
const labFiles = [
  ...walk(resolve(root, 'js/3d/scenes/locks/src/js'), f => f.endsWith('.js')),
  ...walk(resolve(root, 'js/3d/scenes/locks/lab'), f => f.endsWith('.js')),
];
for (const file of labFiles) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (result.status !== 0) fail(`3D lab JS syntax failed: ${posix(relative(root, file))}\n${result.stderr}`);
}
for (const file of jsFiles) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (result.status !== 0) fail(`JS syntax failed: ${posix(relative(root, file))}\n${result.stderr}`);
}
const moduleFiles = [
  ...walk(resolve(root, 'js/modules'), f => f.endsWith('.mjs')),
  ...walk(resolve(root, 'js/effects'), f => /\.m?js$/.test(f)),
];
for (const file of moduleFiles) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (result.status !== 0) fail(`Module syntax failed: ${posix(relative(root, file))}\n${result.stderr}`);
}
for (const file of [...jsFiles,...moduleFiles]) {
  if (file.endsWith('/core/save-store.js')) continue;
  if (/\blocalStorage\b/.test(readFileSync(file,'utf8'))) fail(`Direct localStorage access outside SaveStore: ${posix(relative(root,file))}`);
}
const forbiddenWindowBridges=[
  ['js/world/missions.js','window.awardMissionPainting'],
  ['js/core/ui.js','window.awardMissionPainting']
];
for(const [path,token] of forbiddenWindowBridges){
  if(readFileSync(resolve(root,path),'utf8').includes(token))fail(`Legacy global bridge returned: ${token} in ${path}`);
}
const alchemyStationSource=readFileSync(resolve(root,'js/world/alchemy-stations.js'),'utf8');
if(alchemyStationSource.includes('window.requestAnimationFrame.bind(window)'))fail('Alchemy station code bypasses its animation scheduler.');
if(!alchemyStationSource.includes('window.KeynlockAlchemyEngine'))fail('Alchemy stations must use the isolated engine service.');
if(!alchemyStationSource.includes('window.KeynlockAlchemyDistillation.create'))fail('Distillation must stay isolated from the station coordinator.');

const indexedScripts = new Set(scripts.map(posix));
const actualScripts = new Set(jsFiles.map(f => posix(relative(root, f))));
for (const path of actualScripts) if (!indexedScripts.has(path)) fail(`JS file not loaded by index.html: ${path}`);
for (const path of indexedScripts) if (!actualScripts.has(path)) fail(`index.html loads unknown JS file: ${path}`);

const cssFiles = walk(resolve(root, 'css'), f => f.endsWith('.css'));
const indexedCss = new Set(links.map(posix));
for (const file of cssFiles) {
  const path = posix(relative(root, file));
  if (!indexedCss.has(path)) fail(`CSS file not loaded by index.html: ${path}`);
  const css=readFileSync(file,'utf8');
  assertBalancedCss(css,path);
  if(/@media[^{}]*\{\s*\}/s.test(css))fail(`Empty media query in ${path}`);
}

const cssText=cssFiles.map(file=>readFileSync(file,'utf8')).join('\n');
const cssWithoutComments=cssText.replace(/\/\*[\s\S]*?\*\//g,'');
const importantCount=(cssWithoutComments.match(/!important/g)||[]).length;
if(importantCount>2215)fail(`CSS specificity budget regressed: ${importantCount} !important declarations (budget 2215).`);
// Budget scoped screens separately so new presentation styles cannot hide
// growth in the shared game styles.
const journalCssBytes=Buffer.byteLength(readFileSync(resolve(root,'css/campaign.css'),'utf8'));
const storyCssBytes=Buffer.byteLength(readFileSync(resolve(root,'css/story-dialogs.css'),'utf8'));
const mapCssBytes=Buffer.byteLength(readFileSync(resolve(root,'css/map.css'),'utf8'));
const marblingCssBytes=Buffer.byteLength(readFileSync(resolve(root,'css/main-menu-marbling.css'),'utf8'));
if(storyCssBytes>5000)fail('Story dialog CSS budget exceeded (5 KB).');
const onboardingCssBytes=Buffer.byteLength(readFileSync(resolve(root,'css/onboarding.css'),'utf8'));
if(onboardingCssBytes>3000)fail('Onboarding CSS budget exceeded.');
const guideCssBytes=Buffer.byteLength(readFileSync(resolve(root,'css/restoration-guide.css'),'utf8'));
if(guideCssBytes>2000)fail('Restoration guide CSS budget exceeded.');
const sharedUiBytes=['tokens.css','components.css'].reduce((sum,name)=>{const css=readFileSync(resolve(root,'css',name),'utf8');return sum+Buffer.byteLength(css.slice(css.indexOf('/* Reusable UI')).split('/* Standard game-screen')[0]);},0);
if(mapCssBytes>20000)fail('Map CSS source-size budget exceeded (20 KB).');
if(marblingCssBytes>9000)fail('Marbled menu CSS source-size budget exceeded (9 KB).');
const gameCssBytes=Buffer.byteLength(cssText)-journalCssBytes-storyCssBytes-onboardingCssBytes-
  guideCssBytes-sharedUiBytes-mapCssBytes-marblingCssBytes;
if(gameCssBytes>365000)fail('Game CSS source-size budget exceeded (365 KB).');
if(storyCssBytes+sharedUiBytes>5000)fail('Shared UI and story CSS budget exceeded (5 KB).');
if(journalCssBytes>9000)fail('Journal CSS source-size budget exceeded (9 KB).');

const sourceFiles = [htmlPath, ...cssFiles, ...jsFiles];
const assetPattern = /(?:\.\.\/|\.\/)?assets\/[A-Za-z0-9_./-]+\.(?:png|webp|jpe?g|svg|gif|woff2?)/gi;
let checkedAssets = 0;
for (const source of sourceFiles) {
  const text = readFileSync(source, 'utf8');
  if (/data:image|;base64,/i.test(text)) fail(`Embedded asset found in ${posix(relative(root, source))}`);
  if (/\/css\/assets\//i.test(text)) fail(`Broken /css/assets path found in ${posix(relative(root, source))}`);
  const refs = [...text.matchAll(assetPattern)].map(m => m[0]);
  const sourceIsCss = source.endsWith('.css');
  for (const ref of refs) {
    const resolved = sourceIsCss ? resolve(dirname(source), ref) : resolve(root, ref.replace(/^\.\//, ''));
    if (!existsSync(resolved)) fail(`Missing asset ${ref} referenced by ${posix(relative(root, source))}`);
    checkedAssets++;
  }
}

const ids = [...html.matchAll(/\bid=["']([^"']+)["']/gi)].map(m => m[1]);
const duplicates = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
if (duplicates.length) fail(`Duplicate HTML ids: ${duplicates.join(', ')}`);

const catalogueSource = readFileSync(resolve(root, 'js/core/game-catalog.js'), 'utf8');
const catalogueEntries = [...catalogueSource.matchAll(/^\s*(?:'([^']+)'|([a-z][\w-]*)):\{title:[^\n]+kind:'(native|prototype)'/gm)]
  .map(match => ({ id: match[1] || match[2], kind: match[3] }));
const nativeGames = catalogueEntries.filter(entry => entry.kind === 'native').map(entry => entry.id);
const openerSource = readFileSync(resolve(root, 'js/modes/base-locks.js'), 'utf8').match(/GameActions\.registerOpeners\(\{([\s\S]*?)\n\s*\}\);/)?.[1] || '';
const registeredOpeners = new Set([...openerSource.matchAll(/^\s*([a-z][\w-]*):/gm)].map(match => match[1]));
const missingOpeners = nativeGames.filter(id => !registeredOpeners.has(id));
if (missingOpeners.length) fail(`Native games missing a shared open action: ${missingOpeners.join(', ')}`);
const tensionGuardSource = readFileSync(resolve(root, 'js/core/inventory-hit-testing.js'), 'utf8');
if (!tensionGuardSource.includes('tryOpenBaseLock=guardOpen(tryOpenBaseLock)')) {
  fail('Classic base-lock opener must enforce the typed tensioner guard.');
}
const physicalNativeGames = catalogueEntries
  .filter(entry => entry.kind === 'native')
  .filter(entry => new RegExp(`^\\s*${entry.id}:\\{[^\\n]+lock:\\{present:true,manualOpen:true,specialTool:true\\}`,'m').test(catalogueSource))
  .map(entry => entry.id);
const expectedTypedTensionGames = ['classic','sequence','special','turnmemory'];
if (JSON.stringify(physicalNativeGames) !== JSON.stringify(expectedTypedTensionGames)) {
  fail('Physical native games and typed-tension catalogue flags are out of sync.');
}
if (!tensionGuardSource.includes("const typedTensionModes=new Set(['classic','sequence','special','turnmemory'])")) {
  fail('Typed-tension mode list must match games that render typed plates and a tensioner.');
}
if (!tensionGuardSource.includes("GameActions.registerOpenGuard('turnmemory',()=>!forceWrongTensionBreak())")) {
  fail('turnmemory opener must enforce the typed tensioner guard.');
}

const version = readFileSync(resolve(root, 'VERSION'), 'utf8').trim();
console.log(`KEYNLOCK check OK — v${version}`);
console.log(`${jsFiles.length} JS files, ${cssFiles.length} CSS files, ${ids.length} unique HTML ids, ${checkedAssets} asset references.`);

// Standard game controls must inherit their decoration from components.css.
const uiCoverage=JSON.parse(readFileSync(resolve(root,'docs/ui-coverage.json'),'utf8'));
const standardSelectors=new Set([...uiCoverage.buttons,...uiCoverage.panels,...uiCoverage.close]);
for(const file of cssFiles){
  if(file.endsWith('/components.css'))continue;
  const css=readFileSync(file,'utf8');
  for(const rule of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)){
    const selectors=rule[1].trim().split(',').map(s=>s.trim());
    if(selectors.every(s=>standardSelectors.has(s))&&/(?:^|;)\s*(?:background|background-color|border|border-color|border-radius|color|box-shadow)\s*:/.test(rule[2]))fail(`Standard UI decoration duplicated in ${file}: ${selectors.join(', ')}`);
  }
}
