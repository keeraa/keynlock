import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../vendor/three.js';
import {createVessel,VESSELS,VESSEL_DETAILS} from './models.js';
import {VESSEL_SMOKE_OUTLET} from './vessel-anchors.js';

const tugGLB=readFileSync(new URL('../assets/map/vessels/tug.glb',import.meta.url));
const tugExport=JSON.parse(tugGLB.subarray(20,20+tugGLB.readUInt32LE(12)));
const outletIndex=tugExport.nodes.findIndex(node=>node.name===VESSEL_SMOKE_OUTLET);
assert.ok(outletIndex>=0,'The map tug GLB must carry a smoke outlet');
const exportedOutlet=tugExport.nodes[outletIndex];
assert.ok(tugExport.nodes.find(node=>node.extras?.vesselId==='tug').children.includes(outletIndex));
assert.equal(exportedOutlet.mesh,undefined,'The attachment adds no render geometry');

assert.equal(T.REVISION,'187');
assert.equal(new Set(VESSELS.map(v=>v.id)).size,5);
for(const detail of Object.keys(VESSEL_DETAILS))for(const data of VESSELS){
  const model=createVessel(data.id,{textures:false,detail});
  model.group.updateMatrixWorld(true);
  const bounds=new T.Box3().setFromObject(model.group),size=bounds.getSize(new T.Vector3());
  assert.ok(size.x>=data.length*.98,`${data.id}: hull length`);
  assert.ok(size.z>=data.beam*.95,`${data.id}: beam`);
  let triangles=0,meshes=0,disposed=0,geometryBytes=0;
  model.group.traverse(o=>{
    if(!o.isMesh)return;meshes++;
    const p=o.geometry.attributes.position;
    assert.ok(p&&p.count>0);
    for(const value of p.array)assert.ok(Number.isFinite(value),`${data.id}: invalid vertex`);
    const count=o.geometry.index?.count||p.count;triangles+=count/3;
    for(const attr of Object.values(o.geometry.attributes))geometryBytes+=attr.array.byteLength;
    if(o.geometry.index)geometryBytes+=o.geometry.index.array.byteLength;
    o.geometry.addEventListener('dispose',()=>disposed++);
    o.geometry.computeBoundingSphere();assert.ok(Number.isFinite(o.geometry.boundingSphere.radius));
  });
  assert.ok(triangles<50000,`${data.id}: triangle budget`);
  const budgets={skiff:5500,ferry:5500,schooner:8000,tug:7000,cutter:7000};
  assert.ok(triangles<budgets[data.id],`${data.id}: closed hull, solid deck and fittings fit the geometry budget`);
  assert.ok(geometryBytes<250*1024,`${data.id}: GPU geometry budget is 250 KiB`);
  assert.ok(meshes<100,`${data.id}: mesh budget`);
  const oars=model.group.children.filter(o=>o.userData.rowlock);
  assert.equal(oars.length,data.id==='skiff'?2:0);
  assert.ok(oars.every(oar=>oar.userData.dynamic&&oar.children.some(piece=>piece.isMesh)),
    'Oar geometry stays attached to its armature after batching');
  const wheels=model.group.children.filter(o=>o.userData.dynamic&&!o.userData.rowlock);
  model.update(2);
  assert.equal(wheels.length,data.id==='tug'?2:0);
  for(const wheel of wheels)assert.equal(wheel.rotation.z,-1.4);
  const scene=new T.Scene();scene.add(model.group);model.dispose();
  assert.equal(model.group.parent,null);
  assert.ok(disposed>=meshes,`${data.id}: disposal`);
  console.log(`${data.id}/${detail}: ${Math.round(triangles)} triangles, ${meshes} meshes, ${size.x.toFixed(2)} × ${size.y.toFixed(2)} × ${size.z.toFixed(2)} m`);
}
for(const detail of Object.keys(VESSEL_DETAILS))for(const data of VESSELS){
  const raw=createVessel(data.id,{textures:false,mergeStatic:false,detail});
  const width=x=>{const t=x/(data.length*.5);return data.beam*.5*Math.pow(Math.max(0,Math.sin((t+1)*Math.PI*.5)),.62)*(1-.13*t);};
  raw.group.updateMatrixWorld(true);
  if(data.id==='tug'){
    const outlet=raw.group.getObjectByName(VESSEL_SMOKE_OUTLET);
    const rim=raw.group.getObjectByName('funnel-rim');
    const lip=new T.Box3().setFromObject(rim).max.y;
    assert.ok(Math.abs(outlet.position.y-lip)<.00001,'The outlet follows the top of the actual funnel');
    assert.ok(outlet.position.distanceTo(new T.Vector3(...exportedOutlet.translation))<.00001,
      'The exported outlet matches the shipyard model');
  }
  const flags=[];raw.group.traverse(o=>{if(o.name==='flagstaff')flags.push(o);});
  assert.equal(flags.length,['skiff','ferry'].includes(data.id)?0:1,`${data.id}: only the schooner, cutter and tug carry a state flag`);
  const cabins=[],obstacles=[],hulls=[],lining=[],beams=[],canopy=[];
  raw.group.traverse(o=>{
    if(o.name==='cabin-body'||o.name==='cabin-roof')cabins.push(new T.Box3().setFromObject(o));
    if(['cabin-body','cabin-roof','hatch','hatch-lid'].includes(o.name))obstacles.push(new T.Box3().setFromObject(o));
    if(o.name==='hull-shell')hulls.push(o);
    if(o.name==='hull-lining')lining.push(o);
    if(o.name==='canopy-cloth')canopy.push(o);
    if(['mast','boom','gaff','bowsprit'].includes(o.name))beams.push(o);
  });
  raw.group.traverse(o=>{
    if(o.name==='canopy-beam'){
      const p=o.geometry.attributes.position,ray=new T.Raycaster();let closest=Infinity;
      for(let i=0;i<p.count;i++){
        const v=new T.Vector3().fromBufferAttribute(p,i);ray.set(new T.Vector3(v.x,5,v.z),new T.Vector3(0,-1,0));
        const roof=ray.intersectObjects(canopy,false)[0];assert.ok(roof,'Canopy arch remains under the actual cloth');
        assert.ok(v.y<=roof.point.y+.00001,'Canopy arch never pierces the cloth');closest=Math.min(closest,Math.abs(v.y-roof.point.y));
      }
      assert.ok(closest<.00005,'Cloth rests on the arch without an air gap');
    }
    if(o.name==='mast-cap'){
      const mast=beams.find(p=>p.name==='mast'&&Math.abs(p.position.x-o.position.x)<.001);
      assert.ok(mast,'Cap has a supporting mast');
      assert.ok(Math.abs(new T.Box3().setFromObject(o).min.y-new T.Box3().setFromObject(mast).max.y)<.00001,'Cap touches the mast tip');
    }
    if(o.name==='cabin-panel'){
      const body=new T.Box3().setFromObject(raw.group.getObjectByName('cabin-body')),p=o.geometry.attributes.position;
      for(let i=0;i<p.count;i++){
        const v=new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);
        const distance=Math.min(Math.abs(v.x-body.min.x),Math.abs(v.x-body.max.x),Math.abs(v.z-body.min.z),Math.abs(v.z-body.max.z));
        assert.ok(distance<.000001,'Painted cabin panels meet the wall edges without floating offsets');
      }
    }
    if(o.name==='deck'||o.name==='floorboards'){
      const p=o.geometry.attributes.position,ray=new T.Raycaster();
      for(let i=0;i<p.count;i++){
        const v=new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);
        if(Math.abs(v.x)>data.length*.5-.01)continue;
        ray.set(new T.Vector3(v.x,v.y,data.beam*2),new T.Vector3(0,0,-1));
        const hit=ray.intersectObjects(lining,false).find(hit=>hit.point.z>=0);
        assert.ok(hit,`${data.id}: deck has a matching hull wall`);
        assert.ok(Math.abs(Math.abs(v.z)-hit.point.z)<.0002,`${data.id}: deck edge touches the actual hull, without protruding or floating at X=${v.x}, Y=${v.y}`);
      }
      const index=o.geometry.index;
      for(let i=0;i<index.count;i+=3){
        const v=new T.Vector3();for(let j=0;j<3;j++)v.add(new T.Vector3().fromBufferAttribute(p,index.getX(i+j)));v.multiplyScalar(1/3);
        if(Math.abs(v.x)>data.length*.5-.01)continue;
        ray.set(new T.Vector3(v.x,v.y,data.beam*2),new T.Vector3(0,0,-1));const outer=ray.intersectObjects(hulls,false).find(hit=>hit.point.z>=0);
        assert.ok(outer&&Math.abs(v.z)<outer.point.z-.0001,`${data.id}: deck faces stay behind the outer planking, without coincident surfaces`);
      }
    }
    if(o.name==='gunwale'||o.name==='hull-trim'){
      assert.equal(o.userData.closed,true,`${data.id}: stem fittings are closed loops`);
      const p=o.geometry.attributes.position;
      const ring=o.geometry.parameters.radialSegments+1;
      for(let j=0;j<ring;j++)assert.ok(new T.Vector3().fromBufferAttribute(p,j).distanceTo(new T.Vector3().fromBufferAttribute(p,p.count-ring+j))<1e-5,`${data.id}: tube joins continuously across the stem`);
    }
    if(o.name==='sail-cloth')for(const corner of o.userData.corners){
      assert.equal(o.material.color.getHexString(),'ffffff','All working sails use white cloth rather than green tint');
      const point=new T.Vector3(...corner);
      assert.ok(beams.some(beam=>{
        const [a,b]=beam.userData.endpoints.map(p=>new T.Vector3(...p)),closest=new T.Line3(a,b).closestPointToPoint(point,true,new T.Vector3());
        return closest.distanceTo(point)<.025;
      }),`${data.id}: every sail corner joins a mast, boom, gaff or bowsprit`);
    }
    if(o.name==='helm')for(const obstacle of obstacles)assert.ok(!new T.Box3().setFromObject(o).intersectsBox(obstacle),`${data.id}: the complete steering wheel and pedestal clear the cabin, roof and hatch`);
    if(o.name==='helm-rim')assert.ok(Math.abs(o.position.y-raw.group.userData.deckY-.8)<1e-7,`${data.id}: helm axle sits 80 cm above the deck`);
    if(o.name==='rope-coil'){
      const y=data.id==='skiff'?.32:raw.group.userData.deckY;
      assert.ok(Math.abs(o.position.y-y)<1e-7,`${data.id}: rope texture lies on its support`);
    }
    if(o.name==='thwart'){
      const p=o.geometry.attributes.position;
      for(let i=0;i<p.count;i++){
        const v=new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld),t=v.x/(data.length*.5);
        const level=T.MathUtils.clamp((v.y+data.depth*.65-(.22+Math.abs(t)**3*data.depth*.3))/data.depth,0,1);
        const inner=width(v.x)*(.2+.8*Math.sin(level*Math.PI*.5));
        assert.ok(Math.abs(v.z)<inner,`Seat protrudes through ${data.id} hull at ${v.x}`);
      }
    }
    if(o.name==='rail-post')assert.ok(Math.abs(o.position.z)<width(o.position.x),`${data.id}: railing follows the hull`);
    if(['ferry-seat','ferry-back','ferry-leg','ferry-back-support','cabin-body','cabin-roof','cabin-panel'].includes(o.name)){
      const p=o.geometry.attributes.position;
      for(let i=0;i<p.count;i++){
        const v=new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);
        assert.ok(Math.abs(v.z)<width(v.x)*.94,`${data.id}: ${o.name} stays within the deck at X=${v.x}, Z=${v.z}`);
      }
    }
    if(o.name==='canopy-post'){
      const b=new T.Box3().setFromObject(o),z=Math.max(Math.abs(b.min.z),Math.abs(b.max.z));
      const roofY=2.95+Math.cos(z/1.35*Math.PI/2)*.45;
      assert.ok(b.max.y<roofY-.01,'Canopy post must end below the outer roof surface');
      const supports=[];raw.group.traverse(p=>{if(p.name==='canopy-beam')supports.push(new T.Box3().setFromObject(p));});
      assert.ok(supports.some(beam=>beam.intersectsBox(b)),'Canopy post touches an arch, not just its projected outline');
    }
    if(o.name==='oar'){
      const shaft=o.children.find(child=>child.name==='oar-shaft'),blade=o.children.find(child=>child.name==='oar-blade');
      shaft.geometry.computeBoundingBox();blade.geometry.computeBoundingBox();
      const shaftEnd=shaft.geometry.boundingBox.max.y+shaft.position.y;
      assert.ok(shaftEnd>blade.geometry.boundingBox.min.y+.1,'Oar shaft overlaps the tapered blade root');
      assert.ok(blade.geometry.boundingBox.max.z-blade.geometry.boundingBox.min.z<.05,'Thin paddle blade');
    }
    if(o.name==='mainsheet')for(const cabin of cabins)assert.ok(!new T.Box3().setFromObject(o).intersectsBox(cabin),`${data.id}: mainsheet clears cabin and roof`);
    if(o.name==='rib'){
      const bounds=new T.Box3().setFromObject(o);
      assert.ok(bounds.min.y>0,`${data.id}: frames stay inside and above the waterline`);
    }
    if(o.name==='flagstaff'){
      const bounds=new T.Box3().setFromObject(o);
      assert.ok(Math.abs(bounds.min.y-o.userData.mount[1])<.001,`${data.id}: flagstaff touches its upper mounting point`);
      if(data.id==='schooner'||data.id==='cutter'){
        const caps=[];raw.group.traverse(p=>{if(p.name==='mast-cap')caps.push(new T.Box3().setFromObject(p));});
        assert.ok(Math.abs(bounds.min.y-Math.max(...caps.map(b=>b.max.y)))<.00001,'Flag sits on the highest mast');
        assert.ok(Math.abs(o.position.x-(data.id==='schooner'?.9:1.1))<.00001,'No aft flagstaff blocks the cabin exit');
      }else if(data.id==='tug'){
        const roof=raw.group.getObjectByName('cabin-roof');assert.ok(Math.abs(bounds.min.y-new T.Box3().setFromObject(roof).max.y)<.00001,'Tug flag is mounted on the roof, not the funnel');
      }
    }
  });
  if(data.id==='ferry'){
    const backs=[],posts=[];raw.group.traverse(o=>{if(o.name==='ferry-back')backs.push(new T.Box3().setFromObject(o));if(o.name==='ferry-back-support')posts.push(new T.Box3().setFromObject(o));});
    for(const post of posts){
      const back=backs.find(back=>back.intersectsBox(post));assert.ok(back,'Bench upright is joined into the backrest');
      assert.ok(Math.abs(post.min.z-back.min.z)>.005&&Math.abs(post.max.z-back.max.z)>.005,'Joined bench parts do not have overlapping coplanar front/back faces');
    }
  }
  raw.dispose();
}
assert.deepEqual(readFileSync(new URL('./assets/keynlock-flag.png',import.meta.url)),readFileSync(new URL('../../../../../assets/branding/keynlock-flag.png',import.meta.url)),'Flag is the exact original lore PNG');
for(const kind of ['oak','ash'])assert.deepEqual(readFileSync(new URL(`./assets/wood-gouache-${kind}.webp`,import.meta.url)),readFileSync(new URL(`../../../shared/materials/wood/wood-gouache-${kind}.webp`,import.meta.url)),`Use existing ${kind} wood without repainting`);
assert.throws(()=>createVessel('missing'),/Unknown vessel/);
console.log('Five vessel geometries, animation, r187 and disposal: passed.');
