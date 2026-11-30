import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {landmarkTextureImagesReady} from '../js/path-builder/landmark-preview-ready.js';
import {MODEL_TYPES} from '../js/path-builder/model-types.js';

const loaded={roof:{image:{naturalWidth:1024,complete:true}},stone:{image:{width:512,complete:true}}};
assert.equal(landmarkTextureImagesReady(loaded),true,'Decoded roof and stone paint is safe to capture');
assert.equal(landmarkTextureImagesReady({roof:{image:undefined}}),false,
  'Thumbnail rendering must wait before painting has loaded');
assert.equal(landmarkTextureImagesReady({roof:{image:{naturalWidth:0,complete:true}}}),false,
  'A failed texture request cannot be captured as a black roof');
assert.equal(landmarkTextureImagesReady({roof:{image:{width:512,complete:false}}}),false,
  'An image with dimensions still needs to finish decoding');
const html=await readFile(new URL('../path-builder/index.html',import.meta.url),'utf8');
for(const [id,model] of Object.entries(MODEL_TYPES)){
  if(model.kind!=='landmark')continue;
  const path=`assets/map/landmark-previews/${id}.png`;
  assert.ok(html.includes(`src="../${path}"`),`${id} has a static preview on the map`);
  const png=await readFile(new URL(`../${path}`,import.meta.url));
  assert.equal(png.readUInt32BE(16),232);
  assert.equal(png.readUInt32BE(20),146);
}
console.log('Landmark thumbnails: painted capture and six static catalogue assets OK');
