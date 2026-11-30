import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { sceneCatalog } from './gallery/scene/load-catalog.mjs';
import { createPaintingObject, PaintingTexturePool } from './gallery/scene/three-painting.mjs';
import { buildSceneManifest } from './gallery/scene/build-scene-pack.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const manifestPath = path.join(root, 'gallery/scene/manifest.v1.json');
const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
const catalog = sceneCatalog(manifest, 'file://' + manifestPath);
const ids = new Set(manifest.paintings.map(p => p.id));
assert.equal(catalog.count, 1160);
assert.equal(ids.size, 1160);
assert.equal(catalog.inHall('center').length, 36);
assert.equal(catalog.get('ART-1712').placement.hall, 'center');
assert.equal(catalog.inHall('center').reduce((sum, p) => sum + Number(p.placement.wall === 'master'), 0), 36);
assert.deepEqual(catalog.inHall('invalid'), []);
assert.ok(catalog.onWall('jp','nature').length > 0);
assert.ok(catalog.onWall('cn','nature').length > 0);
assert.ok(catalog.imageUrl('ART-1712').endsWith('/outputs/art_archive_1000/offline-images/ART-1712.webp'));
assert.equal(manifest.paintings.filter(p=>p.physicalSizeM !== null).length,0);
for (const p of manifest.paintings) {
  assert.ok(p.image.widthPx > 0 && p.image.heightPx > 0 && Number.isFinite(p.image.aspect));
  assert.ok(p.image.path.endsWith(`${p.id}.webp`) && !p.image.path.startsWith('http'));
  assert.ok(p.rights.licenseUrl && p.rights.status === 'pd_candidate');
  assert.ok(manifest.halls.some(h=>h.id===p.placement.hall&&h.walls.some(w=>w.id===p.placement.wall)));
  await fs.access(path.resolve(path.dirname(manifestPath), p.image.path));
}
const curated = JSON.parse(await fs.readFile(path.join(root,'gallery/curated-selection.json'),'utf8'));
assert.ok([...curated.excluded_ids].every(id=>!ids.has(id)));
assert.ok(curated.selected_ids.every(id=>ids.has(id)));

// Mocked Three classes ensure the adapter builds geometry, does not duplicate textures,
// and releases all allocations once the last instance is removed from the scene.
let texturesCreated = 0, texturesDisposed = 0, geometryDisposed = 0, materialsDisposed = 0;
class Group { constructor() { this.children = []; this.userData = {}; this.position = {x:0,y:0,z:0,set(x,y,z){this.x=x;this.y=y;this.z=z;}}; } add(o) {this.children.push(o);} }
class PlaneGeometry { constructor(w,h) {this.width=w;this.height=h;} dispose(){geometryDisposed++;} }
class BoxGeometry { constructor(...sizes) {this.sizes=sizes;} dispose(){geometryDisposed++;} }
class MeshBasicMaterial { constructor(v) {this.options=v;} dispose(){materialsDisposed++;} }
class MeshStandardMaterial extends MeshBasicMaterial {}
class Mesh extends Group { constructor(geo,mat) { super();this.geometry=geo;this.material=mat; } }
class TextureLoader { async loadAsync(url) {texturesCreated++; return {url,dispose(){texturesDisposed++;}}; } }
const THREE={Group,PlaneGeometry,BoxGeometry,MeshBasicMaterial,MeshStandardMaterial,Mesh,TextureLoader,SRGBColorSpace:'srgb',FrontSide:0};
const pool = new PaintingTexturePool();
const p = catalog.get('ART-1712');
const url = catalog.imageUrl(p.id);
const first = await createPaintingObject({ THREE,painting:p,imageUrl:url,pool });
const second = await createPaintingObject({ THREE,painting:p,imageUrl:url,pool });
assert.equal(texturesCreated,1);
assert.equal(first.object.userData.paintingId,p.id);
assert.equal(first.object.children.length,2);
assert.equal(first.object.children[1].children.length,4);
assert.ok(Math.abs((first.widthM-.09)/(first.heightM-.09)-p.image.widthPx/p.image.heightPx)<1e-8);
first.dispose(); first.dispose();
assert.equal(texturesDisposed,0);
second.dispose();
await new Promise(resolve=>setImmediate(resolve));
assert.equal(texturesDisposed,1);
assert.equal(geometryDisposed,10);
assert.equal(materialsDisposed,4);

// New selection exports adjust only generated package, not canonical HTML/catalog.
const temp = await fs.mkdtemp(path.join(root, '.scene-test-'));
try {
  const exportPath = path.join(temp, 'selection.json');
  await fs.writeFile(exportPath, JSON.stringify({
    version:3,excluded_ids:['ART-0001'],paintings:[],
    placement_overrides:{'ART-1712':'reserve/uncertain'},
    category_overrides:{'ART-0002':'Custom test'},subject_overrides:{},
  }));
  const custom = await buildSceneManifest({
    portableDirectory:path.join(temp,'portable'), selectionPath:exportPath,
  });
  assert.equal(custom.count,1159);
  assert.equal(custom.paintings.find(p=>p.id==='ART-1712').placement.hall,'reserve');
  assert.equal(custom.paintings.find(p=>p.id==='ART-0002').category,'Custom test');
  assert.equal((await fs.readdir(path.join(temp,'portable/images'))).length,1159);
  assert.equal((JSON.parse(await fs.readFile(manifestPath,'utf8'))).count,1160);
} finally { await fs.rm(temp,{recursive:true,force:true}); }
console.log('All painting scene pack checks passed');
