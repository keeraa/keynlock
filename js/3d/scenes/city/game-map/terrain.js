import {toWorld,blocks,rail,railSiding,seeded,waterEdges,WATER_LEVEL as waterY} from './plan.js';
import {offsetShoreline} from './shoreline.js';
import {createMapRiver} from '../js/water.js';
import {acquireLandmarkTextures} from '../js/landmarks/landmark-textures.js';
import {gouacheAssetUrl} from '../modules/keynlock-materials/index.js';
import {fadeMapSurface,horizonWidth,horizonDepth} from './horizon.js';
import {createRiverVisibility} from './river-visibility.js';
import {createTerrainTiles} from './terrain-tiles.js';
import {mapHouseFullLayer} from './wall-visibility.js';
import {groundHeight,mountainHeight} from './heightfield.js';
import {fieldMargins,paintFields} from './fields.js';
import {bridgeMarketStreet,freightYard,mainStreets,palaceGardens,palaceWalk,quayStairs,warehouseApron} from './places.js';
import {createStreetLighting} from './street-lighting.js';
import {paintCeremonialApproach,roadPatterns,streetSurface} from './road-paint.js';
import {createPalaceAvenue} from './palace-avenue.js';
export {groundHeight} from './heightfield.js';

const landWidth=horizonWidth,landDepth=horizonDepth;
export const mapTerrainLayer=2;

function paintGround(canvas,{streets,footprints,courts,access,squares,lamps},grass){
  const ctx=canvas.getContext('2d');
  ctx.resetTransform();
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.scale(canvas.width/landWidth,canvas.height/landDepth);
  ctx.translate(landWidth/2,landDepth/2);
  const rand=seeded(17713);
  const polygon=(points,color,project=toWorld)=>{
    ctx.beginPath();
    ctx.moveTo(...project(points[0]));
    for(const point of points.slice(1))ctx.lineTo(...project(point));
    ctx.closePath();
    ctx.fillStyle=color;
    ctx.fill();
  };
  const stroke=(points,color,width,project=toWorld)=>{
    ctx.beginPath();
    ctx.moveTo(...project(points[0]));
    for(const point of points.slice(1))ctx.lineTo(...project(point));
    ctx.lineWidth=width;
    ctx.strokeStyle=color;
    ctx.stroke();
  };
  const base=ctx.createLinearGradient(0,-520,0,520);
  base.addColorStop(0,'#687a4f');base.addColorStop(.34,'#87915e');
  base.addColorStop(.72,'#93916c');base.addColorStop(1,'#767d59');
  ctx.fillStyle=base;
  ctx.fillRect(-landWidth/2,-landDepth/2,landWidth,landDepth);
  ctx.lineJoin='round';
  ctx.lineCap='round';
  for(let i=0;i<160;i++){
    const x=(rand()-.5)*landWidth,z=(rand()-.5)*landDepth,rx=17+rand()*115,rz=rx*(.28+rand()*.66);
    ctx.save();
    ctx.translate(x,z);
    ctx.rotate(rand()*Math.PI);
    ctx.scale(rx,rz);
    const wash=ctx.createRadialGradient(0,0,.03,0,0,1);
    wash.addColorStop(0,['#b6a48055','#63794866','#6f84574a','#8a71563b'][i%4]);
    wash.addColorStop(1,'#77745c00');
    ctx.fillStyle=wash;
    ctx.fillRect(-1,-1,2,2);
    ctx.restore();
  }
  const earth={upper:'#a6a37d37',palace:'#c2ad7c41',arts:'#cbb48a58',old:'#aa947cac',
    bohemian:'#baa38055',industrial:'#876c6264',port:'#9a86746b'};
  for(const [district,points] of blocks)polygon(points,earth[district]);
  paintFields(ctx);
  for(const points of [
    [[22,17],[26,16],[30,16],[31,22],[31,28],[26,29],[22,25]],
    [[31,39],[35,35],[39,40],[36,44],[33,44]],
    [[54,44],[57,43],[62,44],[61,49],[55,50]],
    [[4,78],[7,75],[9,78],[8,82],[4,84]],
  ])polygon(points,'#87915c');
  const patterns=roadPatterns(ctx);
  for(const {local,w:width,d:depth} of palaceGardens){
    const [x,z]=local(0,0),[rightX,rightZ]=local(1,0);
    ctx.save();
    ctx.translate(x,z);
    ctx.rotate(Math.atan2(rightZ-z,rightX-x));
    ctx.fillStyle=patterns.flags;
    ctx.fillRect(-width/2,-depth/2,width,depth);
    ctx.strokeStyle='#6e8649';
    ctx.lineWidth=2.2;
    ctx.strokeRect(-width*.405,-depth*.40,width*.81,depth*.8);
    for(const side of [-1,1]){
      ctx.beginPath();
      for(const end of [-1,1]){
        ctx.moveTo(side*width*.226+width*.135,end*depth*.17);
        ctx.ellipse(side*width*.226,end*depth*.17,width*.135,depth*.14,0,0,Math.PI*2);
      }
      ctx.fillStyle='#829054';
      ctx.fill();
    }
    ctx.restore();
  }
  const raw=point=>point;
  for(const margin of fieldMargins){
    stroke(margin,'#6f79559e',2.6,raw);
    stroke(margin,'#5a704973',.9,raw);
  }
  for(const path of access)stroke(path,'#a59a7aad',1.21,raw);
  const network=[...mainStreets,...streets].sort((a,b)=>(a.width??2.7)-(b.width??2.7));
  const publicSpaces=[...courts,...squares];
  // Paint all outer edges before filling streets and squares so shared
  // junctions stay open, even where the surface changes.
  const edge={street:'#918468',cobble:'#8a7d63',flags:'#a59980',brick:'#958169',gravel:'#958b71',dirt:'#8e845e'};
  for(const road of network)stroke(road.path,edge[streetSurface(road)],(road.width??2.7)+1.23,raw);
  stroke(bridgeMarketStreet.path,'#9b8c70',bridgeMarketStreet.width+1.8,raw);
  for(const {area} of publicSpaces)stroke([...area,area[0]],'#a59275',1.3,raw);
  for(const road of network)stroke(road.path,patterns[streetSurface(road)],road.width??2.7,raw);
  paintCeremonialApproach(ctx,patterns.ceremonial,palaceWalk);
  for(const {area,id,district} of publicSpaces){
    const surface=id==='palace'?'ceremonial':id==='oldSquare'||!district?'cobble':streetSurface({district,width:6});
    polygon(area,patterns[surface],raw);
  }
  for(const apron of [freightYard,warehouseApron]){
    polygon(apron,patterns.brick,raw);
    polygon(apron,'#74655153',raw);
  }
  const market=squares.find(({id})=>id==='oldSquare');
  polygon(market.area,'#b5956f26',raw);
  stroke([...market.area,market.area[0]],'#75644eaa',1.15,raw);
  for(const path of [rail,railSiding]){
    stroke(path,'#5c5550',4.3);
    stroke(path,'#93806e',2.1);
  }
  ctx.beginPath();
  for(const {x,z,level} of lamps){
    if(level!==undefined)continue;
    ctx.moveTo(x+.65,z+.2);
    ctx.ellipse(x+.19,z+.2,.57,.47,.2,0,Math.PI*2);
  }
  ctx.filter='blur(.7px)';
  ctx.fillStyle='#66554266';
  ctx.fill();
  ctx.filter='none';
  // Bake soft contact around foundations into the terrain atlas.
  const landmarkBases=squares.filter(({id})=>id!=='oldSquare').map(({building})=>building);
  ctx.beginPath();
  for(const plot of [...footprints,...landmarkBases]){
    ctx.moveTo(...plot[0]);
    for(const point of plot.slice(1))ctx.lineTo(...point);
    ctx.closePath();
  }
  ctx.strokeStyle='#55463332';
  ctx.lineWidth=6;
  ctx.filter='blur(3px)';
  ctx.stroke();
  ctx.fillStyle='#493b2d70';
  ctx.strokeStyle=ctx.fillStyle;
  ctx.lineWidth=2.2;
  ctx.filter='blur(1.15px)';
  ctx.fill();
  ctx.stroke();
  ctx.filter='none';
  if(grass){
    ctx.save();
    ctx.globalCompositeOperation='soft-light';
    ctx.globalAlpha=.30;
    const grain=ctx.createPattern(grass,'repeat');
    grain.setTransform(new DOMMatrix().rotate(-18).scale(.15));
    ctx.fillStyle=grain;
    ctx.fillRect(-landWidth/2,-landDepth/2,landWidth,landDepth);
    ctx.restore();
  }
  for(let i=0;i<38000;i++){
    ctx.fillStyle=i%3===0?'#4b413426':'#fff1cb24';
    ctx.fillRect((rand()-.5)*landWidth,(rand()-.5)*landDepth,.35+rand()*1.3,.21+rand()*.56);
  }
  ctx.globalCompositeOperation='destination-out';
  polygon(waterEdges.flat(),'#fff',raw);
  ctx.globalCompositeOperation='source-over';
}

function createBanks(T,map,surfaceHeight){
  const verts=[],colors=[],uvs=[];
  const stone=new T.Color('#aa977c'),coping=new T.Color('#c2af8d');
  const quad=(a,b,c,d,color,start,end,topA,topB,waterlineShade=1)=>{
    verts.push(...a,...b,...c,...a,...c,...d);
    uvs.push(start,0,end,0,end,topB,start,0,end,topB,start,topA);
    for(const shade of [waterlineShade,waterlineShade,1,waterlineShade,1,1]){
      colors.push(color.r*shade,color.g*shade,color.b*shade);
    }
  };
  for(const [index,edge] of waterEdges.entries()){
    const line=[...edge];
    const gaps=index===0?quayStairs.map(({x,width})=>[x-width/2,x+width/2]):[];
    for(const x of gaps.flat()){
      const i=line.findIndex(([u])=>u>x);
      const [ax,az]=line[i-1],[bx,bz]=line[i];
      line.splice(i,0,[x,az+(bz-az)*(x-ax)/(bx-ax)]);
    }
    const inland=offsetShoreline(line,-1.4);
    const sections=line.map(([x,z],i)=>({x,z,inner:inland[i],
      height:Math.max(surfaceHeight(x,z),surfaceHeight(...inland[i]))+.29}));
    let distance=0;
    for(let i=1;i<sections.length;i++){
      const a=sections[i-1],b=sections[i];
      const midX=(a.x+b.x)/2;
      if(gaps.some(([start,end])=>midX>start&&midX<end))continue;
      const next=distance+Math.hypot(b.x-a.x,b.z-a.z)/9;
      quad([a.x,waterY-.55,a.z],[b.x,waterY-.55,b.z],[b.x,b.height,b.z],[a.x,a.height,a.z],
        stone,distance,next,(a.height-waterY+.55)/3.6,(b.height-waterY+.55)/3.6,.66);
      quad([a.x,a.height,a.z],[b.x,b.height,b.z],[b.inner[0],b.height,b.inner[1]],[a.inner[0],a.height,a.inner[1]],
        coping,distance,next,.39,.39);
      distance=next;
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  geometry.computeVertexNormals();
  const banks=new T.Mesh(geometry,new T.MeshLambertMaterial({map,vertexColors:true,side:T.DoubleSide}));
  banks.name='Каменные набережные';
  banks.receiveShadow=true;
  return banks;
}

export function createGroundMesh(T){
  const geometry=new T.PlaneGeometry(landWidth,landDepth,144,136);
  geometry.rotateX(-Math.PI/2);
  const positions=geometry.getAttribute('position');
  const colors=new Float32Array(positions.count*3);
  for(let i=0;i<positions.count;i++){
    const x=positions.getX(i),z=positions.getZ(i),height=groundHeight(x,z);
    positions.setY(i,height);
    const slope=Math.hypot(groundHeight(x+5,z)-groundHeight(x-5,z),
      groundHeight(x,z+5)-groundHeight(x,z-5))/10;
    const steepness=Math.min(1,slope*2.5),altitude=Math.min(1,height/52);
    const woodland=Math.min(1,mountainHeight(x,z)/52);
    colors.set([1+altitude*.09-steepness*.07-woodland*.26,
      1+altitude*.055-steepness*.12-woodland*.13,1-steepness*.18-woodland*.05],i*3);
  }
  geometry.setAttribute('color',new T.BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  function heightAt(x,z){
    const {widthSegments:columns,heightSegments:rows}=geometry.parameters;
    const u=(x/landWidth+.5)*columns,v=(z/landDepth+.5)*rows;
    const col=Math.floor(u),row=Math.floor(v);
    if(col<0||row<0||col>=columns||row>=rows)return groundHeight(x,z);
    const i=row*(columns+1)+col,tx=u-col,tz=v-row;
    const a=positions.getY(i),b=positions.getY(i+columns+1);
    const c=positions.getY(i+columns+2),d=positions.getY(i+1);
    return tx+tz<=1?a+(d-a)*tx+(b-a)*tz:c+(b-c)*(1-tx)+(d-c)*(1-tz);
  }
  return {geometry,heightAt};
}

export function createMapTerrain(T,scene,fabric,bridgeDeck,{geometry,heightAt:terrainHeight}){
  const canvas=document.createElement('canvas');
  canvas.width=2560;
  canvas.height=Math.round(canvas.width*landDepth/landWidth);
  paintGround(canvas,fabric);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  const grass=new Image();
  grass.onload=()=>{
    paintGround(canvas,fabric,grass);
    map.needsUpdate=true;
  };
  grass.src=gouacheAssetUrl('ground','grass');
  const material=new T.MeshLambertMaterial({map,alphaTest:.5,vertexColors:true});
  fadeMapSurface(T,material);
  const lighting=createStreetLighting(T,fabric.lamps,landWidth,landDepth);
  lighting.applyTo(material);
  lighting.applyTo(bridgeDeck);
  const land=new T.Mesh(geometry,material);
  const landTiles=createTerrainTiles(T,geometry,material);
  land.name='Рельеф города';
  land.castShadow=land.receiveShadow=true;
  const bankTextures=acquireLandmarkTextures(T);
  const bankPaint=bankTextures.maps.stone;
  const banks=createBanks(T,bankPaint?.image?bankPaint:null,terrainHeight);
  const avenue=createPalaceAvenue(T,terrainHeight,material);
  for(const mesh of avenue.root.children){
    mesh.layers.set(mapTerrainLayer);
    if(mesh.material!==material)lighting.applyTo(mesh.material);
  }
  let disposed=false;
  if(bankPaint&&!bankPaint.image)bankTextures.ready.then(()=>{
    if(disposed||!bankPaint.image)return;
    banks.material.map=bankPaint;
    banks.material.needsUpdate=true;
  });
  // Flat land and the narrow coping produce bands when seen from the
  // underwater camera. Reflect bridge masonry and the buildings above them.
  land.layers.set(mapTerrainLayer);
  for(const tile of landTiles.root.children)tile.layers.set(mapTerrainLayer);
  banks.layers.set(mapTerrainLayer);
  fadeMapSurface(T,banks.material);
  scene.add(land,landTiles.root,banks,avenue.root);

  const reflection=createRiverVisibility(T);
  const river=createMapRiver(T,new T.PlaneGeometry(landWidth,landDepth),{
    reflect:fabric.withSpatial,reflectionCapture:reflection.reflectionCapture,reflectionLayer:mapHouseFullLayer,
  });
  const water=river.mesh;
  fadeMapSurface(T,water.material);
  water.rotation.x=-Math.PI/2;
  water.position.y=waterY;
  scene.add(water);

  return {surfaceHeight:(x,z)=>Math.max(terrainHeight(x,z),avenue.heightAt(x,z)??-Infinity),update:river.update,
    setSpatial(value){land.visible=!value;landTiles.root.visible=value;},
    setNight(value,background){lighting.setNight(value);river.setNight(value,background);},
    prepare(camera){
      const entering=!water.visible;
      water.visible=reflection.inView(camera);
      if(entering&&water.visible)river.invalidateReflection();
    },
    invalidateReflection(){
      reflection.invalidate();
      river.invalidateReflection();
    },
    dispose(){
    disposed=true;
    grass.onload=null;
    scene.remove(land,banks,water);
    avenue.dispose();landTiles.dispose();
    banks.geometry.dispose();banks.material.dispose();bankTextures.release();
    geometry.dispose();material.dispose();map.dispose();lighting.dispose();river.dispose();
  }};
}
