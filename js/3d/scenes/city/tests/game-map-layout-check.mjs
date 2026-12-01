import assert from 'node:assert/strict';
import * as Three from '../vendor/three.js';
import {createCityBuildings} from '../game-map/architecture.js';
import {groundHeight} from '../game-map/heightfield.js';
import {bridgeLayout,createCrossings} from '../game-map/bridges.js';
import {createRiverRoute,createCanalRoute,canalVessels,harborVessels,riverBoatClearance,riverVessels} from '../game-map/river-traffic.js';
import {eastHarborPiers,planHarborVisits,sampleHarborVisit} from '../game-map/harbor.js';
import {bridges,canalMouth,freightCanal,isDryLand,palaceFront,palaceGateDepth,palacePoint,sites,toWorld,upperCanalBridge,waterEdges,WATER_LEVEL} from '../game-map/plan.js';
import {cropFields,fieldTracks} from '../game-map/fields.js';
import {bridgeMarketStreet,freightYard,harborWarehouses,mainStreets,mountainMonument,palaceGardenJunction,palaceGardens,palaceGrounds,palaceWalk,palaceWalkStart,placeStreets,quayStairs,squares,warehouseApron} from '../game-map/places.js';
import {createPalaceAvenue} from '../game-map/palace-avenue.js';
import {buildPedestrianNetwork} from '../js/navigation/pedestrian-network.js';
import {closestPointOnPath,convexOverlap,orientedRect,segmentCorridor} from '../js/street/road-geometry.js';
import {Water} from '../js/vendor-water.js';
import {horizonWidth} from '../game-map/horizon.js';
import {roundStreetPath,streetLifeHeight,streetLifeRoutes} from '../game-map/street-life-plan.js';
import {carriagePoint,carriageRoutes} from '../game-map/carriage-routes.js';
import {createStreetLife} from '../game-map/street-life.js';
import {extraResidents,planCrowdRoutes} from '../game-map/crowd-routes.js';
import {createStreetCrowds,crowdLayer} from '../game-map/street-crowds.js';
import {worldRoofUvScale} from '../game-map/roof-uv.js';
import {fitEntranceStairs} from '../game-map/house-entrances.js';
import {windowLayout} from '../modules/house-builder/core/house-layout.js';
import {createTerrainTiles} from '../game-map/terrain-tiles.js';
import {createScreenLod,screenLodShadowLayer} from '../game-map/screen-lod.js';
import {createVesselBatches} from '../game-map/vessel-batches.js';
import {createWallVisibility,mapHouseFullLayer,mapHouseViewLayer,wallViewSector} from '../game-map/wall-visibility.js';

const slopeHeight=(x,z)=>1-x*.3+z*.12;
const slopeStairs=fitEntranceStairs({x:0,z:0,top:2.8,width:1.5,run:1.8,yaw:Math.PI/2},slopeHeight);
assert.equal(slopeStairs[0].top,2.8,'The top tread must meet the original entrance');
for(const [i,step] of slopeStairs.entries()){
  assert.ok(i===0||step.top<slopeStairs[i-1].top,'Stairs must descend towards the street');
  for(const x of [step.x-step.depth/2,step.x+step.depth/2]){
    for(const z of [step.z-step.w/2,step.z+step.w/2]){
      assert.ok(step.bottom<slopeHeight(x,z),'Tread sides must extend into the terrain');
    }
  }
}
const landing=slopeStairs.at(-1);
assert.ok(Math.abs(landing.top-slopeHeight(landing.x+landing.depth/2,landing.z))<.15);
const rowCounts=layout=>[0,1,2].map(floor=>layout.front.filter(window=>window.floor===floor).length);
const threeFloors={floors:3,frontWindows:3,width:10,shutters:false};
assert.deepEqual(rowCounts(windowLayout(threeFloors)),[2,3,3]);
assert.deepEqual(rowCounts(windowLayout(threeFloors,{taperTopFloor:true})),[2,3,2]);

const T={...Three,TextureLoader:class {load(){return new Three.Texture();}}};
{
  const geometry=new T.BoxGeometry(),near=new T.Mesh(geometry,new T.MeshBasicMaterial());
  const far=new T.Mesh(geometry,new T.MeshBasicMaterial());
  near.layers.set(mapHouseFullLayer);
  far.layers.set(mapHouseFullLayer);
  near.castShadow=far.castShadow=true;
  const lod=createScreenLod([near],[far],3,3.3,4.6,1);
  const drawn=mesh=>mesh.layers.isEnabled(mapHouseFullLayer);
  assert.equal(drawn(near),false);
  assert.equal(drawn(far),true);
  assert.ok(near.castShadow&&near.layers.isEnabled(screenLodShadowLayer));
  assert.equal(far.castShadow,false);

  lod.setView(1.4); // Inside the hysteresis gap, retain the previous tier.
  lod.update(.2);
  assert.equal(drawn(near),false);
  lod.setView(2);
  assert.equal(lod.update(.05),false);
  assert.ok(drawn(near)&&drawn(far),'Both tiers participate during the fade');
  assert.equal(lod.update(.15),true);
  assert.equal(drawn(far),false);
  lod.setView(1.4);
  lod.update(.2);
  assert.equal(drawn(near),true);

  lod.setView(1);
  assert.equal(lod.update(.15),true);
  assert.equal(drawn(near),false);
  assert.equal(drawn(far),true);
  assert.ok(near.layers.isEnabled(screenLodShadowLayer));
  geometry.dispose();
  near.material.dispose();far.material.dispose();
}
{
  const root=new T.Group(),geometry=new T.BoxGeometry(4,5,6).rotateY(.38),material=new T.MeshLambertMaterial();
  const full=new T.Mesh(geometry,material),range=geometry.clone();
  full.castShadow=true;
  range.setDrawRange(0,geometry.index.count);
  const tile=new T.Mesh(range,material);
  root.add(full,tile);
  const walls=createWallVisibility(T);
  walls.addBatch(full,[tile]);
  const views=root.children.slice(2,3);
  const activeIndices=()=>views.flatMap(({geometry:g})=>{
    const {start,count}=g.drawRange;
    return Array.from(g.index.array.subarray(start,start+count));
  });
  assert.ok(full.layers.isEnabled(mapHouseFullLayer)&&full.castShadow);
  assert.ok(views.every(view=>view.layers.isEnabled(mapHouseViewLayer)&&!view.castShadow));
  assert.ok(views.every(view=>view.geometry.attributes===geometry.attributes));
  const original=Array.from(geometry.index.array),normal=new T.Vector3(),direction=new T.Vector3();
  for(let i=0;i<360;i++){
    const yaw=i*Math.PI/180;
    walls.setSector(wallViewSector(yaw,false));
    const drawn=new Set(activeIndices());
    for(const vertex of original){
      if(drawn.has(vertex))continue;
      normal.fromBufferAttribute(geometry.attributes.normal,vertex);
      direction.set(Math.sin(yaw),0,Math.cos(yaw));
      assert.ok(normal.dot(direction)<0,'Only back-facing walls may be skipped across a sector boundary');
    }
  }
  assert.ok(activeIndices().length<geometry.index.count,'Back walls are removed from the colour pass');
  assert.equal(wallViewSector(0,true),-1);
  assert.deepEqual(Array.from(full.geometry.index.array),original);
  for(const mesh of root.children)mesh.geometry.dispose();
  material.dispose();
}
{
  const geometry=new T.PlaneGeometry(45,48,19,22),material=new T.MeshBasicMaterial();
  const tiles=createTerrainTiles(T,geometry,material);
  const triangles=indices=>Array.from({length:indices.length/3},(_,i)=>
    Array.from(indices.subarray(i*3,i*3+3)).join(':'));
  const tiled=tiles.root.children.flatMap(({geometry:tile})=>{
    assert.equal(tile.attributes,geometry.attributes);
    const {start,count}=tile.drawRange;
    return triangles(tile.index.array.subarray(start,start+count));
  });
  assert.deepEqual(tiled.sort(),triangles(geometry.index.array).sort());
  tiles.dispose();geometry.dispose();material.dispose();
}
{
  const harbor=new T.Group(),geometry=new T.BoxGeometry(),material=new T.MeshBasicMaterial();
  const boats=[0,15].map(x=>{
    const root=new T.Group(),model=new T.Group(),hull=new T.Mesh(geometry,material);
    const wheel=new T.Mesh(geometry,material);
    wheel.name='wheel';
    model.add(hull,wheel);root.add(model);harbor.add(root);
    root.position.x=x;
    return {root,model,hull,wheel};
  });
  const batches=createVesselBatches(T,harbor);
  const wheelTrack=new T.NumberKeyframeTrack('wheel.rotation[x]',[0,1],[0,1]);
  batches.add(boats,[new T.AnimationClip('paddle',1,[wheelTrack])]);
  harbor.updateMatrixWorld(true);
  batches.update();
  const [instance]=harbor.getObjectByName('Корпуса судов общего плана').children;
  const matrix=new T.Matrix4();
  assert.equal(instance.count,2);
  for(const [i,boat] of boats.entries()){
    instance.getMatrixAt(i,matrix);
    assert.ok(matrix.equals(boat.hull.matrixWorld));
    assert.ok(!boat.hull.visible&&boat.wheel.visible);
  }
  batches.setOverview(false);
  assert.ok(boats.every(({hull,wheel})=>hull.visible&&wheel.visible));
  assert.equal(instance.parent.visible,false);
  batches.dispose();geometry.dispose();material.dispose();
}
const cityScene=new T.Scene();
const city=createCityBuildings(T,cityScene,()=>{});
try {
  const palace=squares.find(({id})=>id==='palace');
  const palaceFloor=groundHeight(palace.pad.x,palace.pad.z);
  for(const [x,z] of [...palace.building,...palace.area,...palaceGardens.flatMap(({bounds})=>bounds)]){
    assert.ok(Math.abs(groundHeight(x,z)-palaceFloor)<.1,'The palace terrace must extend under the plinth and landing');
  }
  const [hallX,hallZ]=toWorld(sites.clock),[dx,dz]=[hallX-palace.pad.x,hallZ-palace.pad.z];
  assert.ok((dx*palaceFront[0]+dz*palaceFront[1])/Math.hypot(dx,dz)>.999,'The palace must face the Old Quarter');
  cityScene.updateMatrixWorld(true);
  assert.deepEqual(city.flagMounts.map(({site})=>site),['palace','tower']);
  for(const {site,position} of city.flagMounts){
    const [x,z]=toWorld(sites[site]);
    assert.ok(Math.hypot(position.x-x,position.z-z)<12&&position.y>groundHeight(x,z)+55,
      'The flagstaff must be mounted on the landmark roof');
  }
  const chimneyMeshes=[];
  cityScene.traverseVisible(mesh=>{if(mesh.geometry?.type==='LatheGeometry')chimneyMeshes.push(mesh);});
  for(const {position:lip} of city.smokeSources.slice(0,3)){
    const ray=new T.Raycaster(lip.clone().add(new T.Vector3(0,1,0)),new T.Vector3(0,-1,0));
    const [hit]=ray.intersectObjects(chimneyMeshes);
    assert.ok(hit&&lip.y-hit.point.y>2&&lip.y-hit.point.y<15,'A factory chimney must have an open, recessed flue');
  }
  const streets=[...mainStreets,...city.streets];
  const landmarkFootprints=[...squares.filter(square=>square.id!=='oldSquare').map(square=>square.building),
    ...harborWarehouses.map(({bounds})=>bounds)];
  assert.ok(harborWarehouses.every(({bounds})=>bounds.every(point=>isDryLand(...point,1))),
    'Harbor warehouses must stand on the landward side of the quay');
  const buildings=[...city.footprints,...landmarkFootprints];
  assert.ok(!buildings.some(plot=>convexOverlap(mountainMonument.bounds,plot)),'The monument grounds are obstructed');
  assert.ok(!city.footprints.some(plot=>convexOverlap(palaceGrounds,plot)),'A house obstructs the palace grounds');
  const crowdRoutes=planCrowdRoutes(city.streets);
  assert.equal(crowdRoutes.reduce((count,route)=>count+route.count,0),extraResidents);
  for(const {x,z,dx,dz,length,lane} of crowdRoutes){
    const corridor=segmentCorridor([x,z],[x+dx*length,z+dz*length],lane+.28);
    assert.ok(corridor.every(point=>isDryLand(...point,.4)),'Crowd route reaches water');
    assert.ok(!buildings.some(lot=>convexOverlap(corridor,lot)),'Crowd route crosses a building');
  }
  for(const {id,center:[x,z]} of squares){
    const nearby=crowdRoutes.filter(route=>
      Math.hypot(route.x+route.dx*route.length/2-x,route.z+route.dz*route.length/2-z)<65);
    assert.ok(nearby.reduce((count,route)=>count+route.count,0)>=15,id+' is missing nearby street life');
  }
  for(let i=0;i<buildings.length;i++)for(let j=i+1;j<buildings.length;j++){
    assert.ok(!convexOverlap(buildings[i],buildings[j],-.012),`Buildings ${i} and ${j} overlap`);
  }
  assert.equal(streetLifeRoutes.filter(route=>route.bridge).length,bridges.length,'Every bridge needs pedestrians');
  for(const {name,path,cart,porter,bridge} of streetLifeRoutes){
    const rounded=bridge?path:roundStreetPath(path);
    const width=cart?1.25:porter?1.6:1.25;
    for(let i=1;i<rounded.length;i++){
      const corridor=segmentCorridor(rounded[i-1],rounded[i],width);
      if(!bridge||i!==2)assert.ok(corridor.every(point=>isDryLand(...point,.18)),name+' crosses water');
      assert.ok(!buildings.some(lot=>convexOverlap(corridor,lot)),name+' crosses a building');
    }
    if(bridge){
      const {ax,az,dx,dz,length,deckHeight}=bridge;
      const middle=length/2;
      const x=ax+dx*middle-dz*.8,z=az+dz*middle+dx*.8;
      assert.ok(Math.abs(streetLifeHeight(()=>0,bridge,x,z)-deckHeight(middle)-.025)<1e-8,
        name+' uses the bridge deck height');
      for(const point of [path[0],path.at(-1)]){
        assert.ok(mainStreets.some(({path,width})=>closestPointOnPath(path,...point).dist2<(width/2)**2),
          name+' does not meet a street');
      }
    }
    if(cart)for(const [x,z] of [rounded[0],rounded.at(-1)]){
      const turningSpace=orientedRect(x,z,[1,0],[0,1],4.6,4.6);
      assert.ok(turningSpace.every(point=>isDryLand(...point,.18)),name+' turns over water');
      assert.ok(!buildings.some(lot=>convexOverlap(turningSpace,lot)),name+' turns into a building');
    }
  }
  assert.equal(carriageRoutes.reduce((count,route)=>count+route.count,0),6);
  for(const route of carriageRoutes){
    assert.deepEqual(carriagePoint(route,0),carriagePoint(route,route.length));
    for(let distance=0;distance<route.length;distance+=1.8){
      const {x,z,dx,dz}=carriagePoint(route,distance);
      const clearance=orientedRect(x,z,[dz,-dx],[dx,dz],2.04,3.4);
      assert.ok(clearance.every(point=>isDryLand(...point,.4)),'A carriage runs into water');
      assert.ok(!buildings.some(plot=>convexOverlap(clearance,plot)),'A carriage runs into a building');
      assert.ok(mainStreets.some(({path,width})=>closestPointOnPath(path,x,z).dist2<(width/2)**2),
        'A carriage leaves the road');
    }
  }
  for(const {width=2.7,path} of streets){
    for(let i=1;i<path.length;i++){
      const road=segmentCorridor(path[i-1],path[i],width/2);
      assert.ok(!city.footprints.some(plot=>convexOverlap(road,plot)),'A street intersects a residential lot');
      assert.ok(!landmarkFootprints.some(plot=>convexOverlap(road,plot)),'A street intersects a landmark');
      assert.ok(!cropFields.some(({bounds})=>convexOverlap(road,bounds)),'A street intersects a field');
    }
  }
  for(const [index,{bounds}] of cropFields.entries()){
    assert.ok(bounds.every(point=>isDryLand(...point,2)),'A field extends into the water');
    assert.ok(!buildings.some(plot=>convexOverlap(plot,bounds)),'A field intersects a building');
    assert.ok(!cropFields.slice(0,index).some(field=>convexOverlap(bounds,field.bounds)),'Two fields overlap');
  }
  for(const track of fieldTracks){
    assert.ok(track.every(point=>isDryLand(...point,2)),'A farm track extends into the water');
    for(let i=1;i<track.length;i++){
      const road=segmentCorridor(track[i-1],track[i],.83);
      assert.ok(!buildings.some(plot=>convexOverlap(road,plot)),'A farm track intersects a building');
    }
  }
  for(const square of squares){
    assert.ok(!buildings.some(plot=>convexOverlap(plot,square.area)),square.id+' square is obstructed');
  }
  const sides=[0,0];
  const marketFronts=[];
  for(const plot of city.footprints){
    const [x,z]=plot.reduce(([x,z],[a,b])=>[x+a/plot.length,z+b/plot.length],[0,0]);
    if(z<101||z>149)continue;
    const nearest=closestPointOnPath(bridgeMarketStreet.path,x,z);
    if(nearest.dist2>11.8**2)continue;
    const [dx,dz]=nearest.tangent;
    sides[Number(dx*(z-nearest.z)-dz*(x-nearest.x)>0)]++;
    marketFronts.push(plot);
  }
  assert.ok(sides.every(count=>count>=4),'The market street is missing a row of houses');
  const sharedWalls=marketFronts.reduce((count,plot,i)=>count+
    marketFronts.slice(0,i).filter(other=>convexOverlap(plot,other,.001)).length,0);
  assert.ok(sharedWalls>=4,'Market street groups must share walls');
  const courtyardPassages=city.streets.filter(({surface})=>surface==='alley');
  assert.ok(courtyardPassages.length>=2,'Market street needs narrow passages to the courtyards');
  for(const {path,width} of courtyardPassages){
    assert.ok(width<=2.2,'A courtyard passage is wider than the intended alley');
    assert.ok(closestPointOnPath(bridgeMarketStreet.path,...path[0]).dist2<.01,'A passage does not meet the market street');
    assert.ok(city.courts.some(({x,z})=>Math.hypot(x-path.at(-1)[0],z-path.at(-1)[1])<.01),
      'A passage does not reach its courtyard');
  }
  for(const area of [freightYard,warehouseApron]){
    assert.ok(area.every(point=>isDryLand(...point,0)),'A loading yard extends into the river');
    assert.ok(!city.footprints.some(plot=>convexOverlap(plot,area)),'A loading yard is obstructed');
  }
  for(const {x,z} of quayStairs){
    assert.ok(isDryLand(x,z-2,0)&&!isDryLand(x,z+3,0),'Quay stairs must link dry land to the river');
  }
  const [lairX,lairZ]=toWorld(sites.lair);
  const neighbors=city.footprints.filter(plot=>{
    const [x,z]=plot.reduce(([x,z],[a,b])=>[x+a/plot.length,z+b/plot.length],[0,0]);
    return Math.hypot(x-lairX,z-lairZ)<58;
  });
  assert.ok(neighbors.length>=7,'The Lair lacks a residential neighborhood');

  const roads=[
    ...mainStreets.map(({path},index)=>({id:'main-'+index,p:path})),
    ...city.streets.map(({path},index)=>({id:'street-'+index,p:path})),
    ...bridges.map(([from,to],index)=>({id:'bridge-'+index,p:[toWorld(from),toWorld(to)]})),
  ];
  const [x,z]=mainStreets[2].path[0];
  const anchors=[{id:'city',x,z},...squares.map(({id,center:[x,z]})=>({id,x,z}))];
  const network=buildPedestrianNetwork({roads,anchors});
  const start=network.anchors[0].nodeId;
  assert.ok(network.nodes[start],'The city center is disconnected');
  const reached=new Set([start]),pending=[start];
  while(pending.length){
    const id=pending.pop();
    for(const edgeId of network.nodes[id].edges){
      const edge=network.edges[edgeId],next=edge.from===id?edge.to:edge.from;
      if(reached.has(next))continue;
      reached.add(next);
      pending.push(next);
    }
  }
  for(const {id,nodeId} of network.anchors){
    assert.ok(reached.has(nodeId),id+' has no street connection');
  }
  assert.equal(reached.size,network.nodes.length,'All city streets must connect to the same network');
  for(const node of network.nodes){
    if(node.edges.length!==1)continue;
    const {sourceId}=network.edges[node.edges[0]];
    assert.ok(!sourceId.startsWith('main-'),sourceId+' ends without a junction or destination');
    if(!sourceId.startsWith('street-'))continue;
    const street=city.streets[Number(sourceId.slice(7))];
    if(placeStreets.includes(street)||street.neighborhood!==undefined)continue;
    const {x,z}=node;
    assert.ok([...city.footprints,...city.courts.map(({area})=>area)].some(plot=>
      closestPointOnPath([...plot,plot[0]],x,z).dist2<8.5**2),
      `A local road stops in open ground at ${x}, ${z}`);
  }
  for(const point of [[-14,10],[-18,32],[-13,46],[-19,68],[-17,87.2]]){
    const [x,z]=toWorld(point);
    const junction=network.nodes.find(node=>Math.hypot(node.x-x,node.z-z)<1e-4);
    assert.ok(junction?.edges.length>=2,'A western road still ends before joining the outskirts roadway');
  }
  const decks=bridges.map(bridgeLayout);
  for(const {path} of mainStreets)for(let i=1;i<path.length;i++){
    const [ax,az]=path[i-1],[bx,bz]=path[i];
    const samples=Math.max(1,Math.ceil(Math.hypot(bx-ax,bz-az)/2.5));
    for(let j=0;j<=samples;j++){
      const t=j/samples,x=ax+(bx-ax)*t,z=az+(bz-az)*t;
      assert.ok(isDryLand(x,z,0)||decks.some(deck=>{
        const u=x-deck.ax,v=z-deck.az,along=u*deck.dx+v*deck.dz;
        return along>=0&&along<=deck.length&&Math.abs(v*deck.dx-u*deck.dz)<deck.width/2;
      }),`Main street goes underwater at ${x}, ${z}`);
    }
  }
}finally{
  city.dispose();
}

{
  const material=new T.MeshLambertMaterial();
  const avenue=createPalaceAvenue(T,groundHeight,material);
  try{
    const [paving,curbs]=avenue.root.children;
    const ray=new T.Raycaster();
    function hit(object,side,depth){
      const [x,z]=palacePoint(side,depth);
      ray.set(new T.Vector3(x,90,z),new T.Vector3(0,-1,0));
      return ray.intersectObject(object)[0]?.point.y;
    }
    for(const depth of [palaceWalkStart+3,palaceGardenJunction,110,125,palaceGateDepth-3]){
      for(const side of [-4,0,4]){
        const p=palacePoint(side,depth),height=avenue.heightAt(...p);
        assert.ok(Math.abs(height-hit(paving,side,depth))<.002,'Residents must stand on the stone surface');
      }
    }
    assert.ok(hit(paving,0,palaceGardenJunction)-hit(paving,0,palaceGateDepth-3)>5,
      'The palace approach must slope down towards town');
    for(const side of [-palaceWalk.width/2,palaceWalk.width/2]){
      assert.ok(hit(curbs,side,palaceGardenJunction)===undefined,'The curb blocks a garden entrance');
      assert.ok(hit(curbs,side,122)>hit(paving,side*.9,122)+.28,'The curb must stand above the avenue');
    }
  }finally{avenue.dispose();material.dispose();}
}

const streetScene=new T.Scene();
streetScene.matrixWorldAutoUpdate=false;
const life=createStreetLife(T,streetScene,()=>0);
const crowds=createStreetCrowds(T,streetScene,()=>0,city.streets);
try{
  const districts=streetScene.getObjectByName('Жизнь города').children;
  assert.equal(districts.length,streetLifeRoutes.length);
  const coats=districts[0].children[0];
  const previous=coats.instanceMatrix.array.slice(12,15);
  const cart=districts.find(({name})=>name==='Портовая тележка').children.at(-1);
  const wheel=cart.children.at(-1);
  const angle=wheel.rotation.x;
  life.update(2);
  assert.notDeepEqual(coats.instanceMatrix.array.slice(12,15),previous,'People stay still on a warm map');
  assert.notEqual(wheel.rotation.x,angle,'Cart wheels do not roll');
  assert.equal(cart.matrixWorld.elements[12],cart.position.x,'Moving carts are missing their world transforms');
  const crowd=streetScene.getObjectByName('Жители на улицах');
  const [distant,tiles]=crowd.children;
  assert.equal(distant.count,extraResidents);
  assert.equal(distant.geometry.attributes.position.count/3,28);
  assert.ok(distant.visible&&!tiles.visible,'Overview must draw only the reduced crowd');
  const tile=tiles.children.find(mesh=>mesh.count>10);
  const initial=tile.instanceMatrix.array.slice(12,15);
  crowds.setView(4);
  assert.ok(tiles.visible&&!distant.visible);
  assert.equal(tile.geometry.attributes.position.count/3,76);
  assert.deepEqual(tile.instanceMatrix.array.slice(12,15),initial,'Switching detail must preserve position');
  assert.ok(tile.layers.isEnabled(crowdLayer)&&!tile.layers.isEnabled(0));
  const oldPositions=tile.instanceMatrix.array.slice();
  crowds.update(1.75);
  assert.notDeepEqual(tile.instanceMatrix.array,oldPositions,'Additional residents stay still');
}finally{life.dispose();crowds.dispose();}

const testRoof=new T.Mesh(new T.PlaneGeometry(12,6.2));
const roofScale=worldRoofUvScale(T,testRoof,new T.Matrix4().makeScale(2,3,1));
assert.ok(Math.abs(roofScale[0]-2)<.0001&&Math.abs(roofScale[1]-3)<.0001,
  'The same tile size is repeated along both scaled roof axes');
testRoof.geometry.dispose();
testRoof.material.dispose();

for(const [index,{curve,patch}] of canalMouth.entries()){
  const edge=waterEdges[index],start=edge.indexOf(curve[0]);
  assert.deepEqual(edge.slice(start,start+curve.length),curve,'The quay follows the water cutout without a join');
  const directions=edge.slice(start-1,start+curve.length+1).slice(1).map(([x,z],i)=>{
    const [ax,az]=edge[start-1+i],length=Math.hypot(x-ax,z-az);
    return [(x-ax)/length,(z-az)/length];
  });
  assert.ok(directions.slice(1).every(([x,z],i)=>x*directions[i][0]+z*directions[i][1]>.96),
    'There is a visible kink where the river meets the canal');
  const tip=patch[0],middle=curve[Math.floor(curve.length/2)];
  assert.ok(!isDryLand((tip[0]+middle[0])/2,(tip[1]+middle[1])/2,0),'The rounded corner must be underwater');
}

{
  const {ax,az,dx,dz,length}=bridgeLayout(upperCanalBridge);
  const canal=closestPointOnPath(freightCanal.map(toWorld),ax+dx*length/2,az+dz*length/2);
  assert.ok(canal.dist2<.01&&Math.abs(dx*canal.tangent[0]+dz*canal.tangent[1])<.002,
    'The upper canal bridge must cross the middle of the canal at a right angle');
  for(const [x,z] of [[ax,az],[ax+dx*length,az+dz*length]]){
    assert.ok(isDryLand(x,z),'The upper canal bridge ramp ends in the canal');
    assert.ok(mainStreets.some(({path})=>{
      const {dist2,tangent:[roadX,roadZ]}=closestPointOnPath(path,x,z);
      return dist2<.01&&Math.abs(dx*roadZ-dz*roadX)<.002;
    }),'The road does not meet the upper canal bridge ramp on its axis');
  }
}

const crossings=createCrossings(T,new T.Scene());
try{
  for(const entry of bridges){
    const {ax,az,dx,dz,width,length,arches}=bridgeLayout(entry);
    const along=(lamp)=>(lamp.x-ax)*dx+(lamp.z-az)*dz;
    const across=(lamp)=>(lamp.z-az)*dx-(lamp.x-ax)*dz;
    const lamps=crossings.lamps.filter(lamp=>along(lamp)>0&&along(lamp)<length&&Math.abs(across(lamp))<width/2);
    assert.equal(lamps.length,arches.length*4,'A bridge is missing lamps');
    for(const lamp of lamps){
      assert.ok(lamps.some(other=>Math.abs(along(other)-along(lamp))<.001&&
        Math.abs(across(other)+across(lamp))<.001),'A bridge lamp has no opposite partner');
    }
  }
}finally{
  crossings.dispose();
}
const routes=[1,-1].map(direction=>{
  const route=createRiverRoute(T,direction);
  const phases=riverVessels.filter(vessel=>vessel.direction===direction).map(vessel=>vessel.phase).sort((a,b)=>a-b);
  assert.ok(phases.length>=5,'Both river lanes should be populated');
  for(let i=0;i<phases.length;i++){
    const separation=(phases[(i+1)%phases.length]+1-phases[i])%1;
    assert.ok(separation*route.getLength()>riverBoatClearance.length+14,'Ships in a lane are too close');
  }
  assert.ok(route.getPointAt(0).x*direction<-horizonWidth/2,'Boats should start beyond the incoming edge');
  assert.ok(route.getPointAt(1).x*direction>horizonWidth/2,'Boats should leave through the opposite edge');
  assert.ok(!route.closed,'Boats should not turn around on the visible river');
  return route;
});
function checkBridgePassage(entry,routes,{length,halfBeam,height}){
  const bridge=bridgeLayout(entry);
  const passages=new Set();
  for(const route of routes)for(let i=0;i<3400;i++){
    const point=route.getPointAt(i/3400),tangent=route.getTangentAt(i/3400);
    for(const bow of [-length*.52,length*.52])for(const beam of [-halfBeam,halfBeam]){
      const x=point.x+bow*tangent.x-beam*tangent.z-bridge.ax;
      const z=point.z+bow*tangent.z+beam*tangent.x-bridge.az;
      const along=x*bridge.dx+z*bridge.dz,across=x*bridge.dz-z*bridge.dx;
      if(Math.abs(across)>bridge.width/2||along<0||along>bridge.length)continue;
      const opening=bridge.arches.find(({center,radius})=>Math.abs(along-center)<radius);
      assert.ok(opening,'The route crosses a pier');
      const relative=(along-opening.center)/opening.radius;
      const clearance=bridge.base-WATER_LEVEL+opening.rise*Math.sqrt(1-relative**2);
      assert.ok(clearance>height,'The largest vessel clips a bridge arch');
      passages.add(opening);
    }
  }
  assert.equal(passages.size,bridge.arches.length,'All arches should be navigable');
}
for(const entry of bridges.filter(bridge=>bridge[3]==='river')){
  checkBridgePassage(entry,routes,riverBoatClearance);
}
const canal=createCanalRoute(T);
const canalClearance={
  length:2*Math.max(...canalVessels.map(({halfLength,scale})=>halfLength*scale)),
  halfBeam:Math.max(...canalVessels.map(({halfBeam,scale})=>halfBeam*scale))+.24,
  height:Math.max(...canalVessels.map(({height,scale})=>height*scale))+.36,
};
assert.ok([0,1].every(t=>canal.getPointAt(t).x>horizonWidth/2+canalClearance.length),
  'The canal route wraps beyond the visible map');
for(const entry of bridges.filter(bridge=>!bridge[3]))checkBridgePassage(entry,[canal],canalClearance);
function hullAt(route,t,length,halfBeam){
  const point=route.getPointAt(t),direction=route.getTangentAt(t);
  return orientedRect(point.x,point.z,[direction.x,direction.z],[-direction.z,direction.x],length,2*halfBeam);
}
const riverMainLane=[];
for(let i=0;i<=2400;i++){
  const t=i/2400;
  if(Math.abs(routes[0].getPointAt(t).x-153)>34)continue;
  riverMainLane.push(hullAt(routes[0],t,riverBoatClearance.length,riverBoatClearance.halfBeam));
}
for(let i=0;i<=2400;i++){
  const t=i/2400;
  if(canal.getPointAt(t).x>horizonWidth/2+canalClearance.length)continue;
  const hull=hullAt(canal,t,canalClearance.length,canalClearance.halfBeam);
  assert.ok(hull.every(([x,z])=>!isDryLand(x,z,-.22)),'A boat touches the canal bank');
  assert.ok(!riverMainLane.some(lane=>convexOverlap(lane,hull,.55)),'The canal turn crosses river traffic');
  const phased=(t+canalVessels[1].phase-canalVessels[0].phase)%1;
  const other=hullAt(canal,phased,canalClearance.length,canalClearance.halfBeam);
  assert.ok(!convexOverlap(other,hull,.45),'Two canal boats cannot pass each other');
}
const harbor=planHarborVisits(T,harborVessels);
const piers=eastHarborPiers.map(({shoreX,shoreZ,yaw,length})=>{
  const c=Math.cos(yaw),s=Math.sin(yaw);
  return orientedRect(shoreX+s*.45,shoreZ+c*.45,[c,-s],[s,c],length,6.25);
});
const throughTraffic=routes.flatMap(route=>Array.from({length:1650},(_,i)=>{
  const t=i/1650,point=route.getPointAt(t);
  return {x:point.x,box:point.x>360?hullAt(route,t,riverBoatClearance.length,riverBoatClearance.halfBeam):null};
}).filter(({box})=>box));
const docked=new T.Vector3(),direction=new T.Vector3();
for(const [index,visit] of harbor.visits.entries()){
  const {id,halfLength,halfBeam,scale}=harborVessels[index];
  const {inbound,outbound,start,arrive,depart,end,berth}=visit;
  assert.ok(start>=(harbor.visits[index-1]?.end??0),'Two harbor vessels are active at the same time');
  assert.equal(berth,eastHarborPiers[index],'Each visitor uses its assigned pier');
  assert.equal(sampleHarborVisit(visit,(arrive+depart)/2,docked,direction),0);
  assert.equal(docked.x,berth.x);
  assert.equal(docked.z,berth.z);
  assert.ok(inbound.getPointAt(0).x>horizonWidth/2+halfLength*scale,'A harbor vessel appears inside the map');
  assert.ok(outbound.getPointAt(1).x>horizonWidth/2+halfLength*scale,'A harbor vessel turns around inside the map edge');
  for(const path of [inbound,outbound])for(let i=0;i<=950;i++){
    const t=i/950,x=path.getPointAt(t).x;
    if(x>horizonWidth/2+halfLength*scale)continue;
    const hull=hullAt(path,t,2*halfLength*scale,halfBeam*scale);
    assert.ok(hull.every(([u,v])=>!isDryLand(u,v,-.12)),id+' touches a bank during a harbor visit');
    assert.ok(!piers.some(pier=>convexOverlap(hull,pier,.12)),id+' hits a pier');
    assert.ok(!throughTraffic.some(({x:otherX,box})=>Math.abs(otherX-x)<33&&convexOverlap(hull,box,.3)),
      id+' crosses the through lane');
  }
  assert.ok(end<harbor.duration);
}
const water=new Water(new T.PlaneGeometry(300,300));
water.rotation.x=-Math.PI/2;
water.updateMatrixWorld();
const pannedCamera=new T.OrthographicCamera(-73,27,51,-29,1,300);
pannedCamera.position.set(-42,120,110);
pannedCamera.lookAt(0,0,0);
pannedCamera.updateMatrixWorld();
const renderer={
  xr:{enabled:false},shadowMap:{autoUpdate:false},autoClear:true,
  state:{buffers:{depth:{setMask(){}}}},getRenderTarget:()=>null,setRenderTarget(){},render(){},
};
try{
  assert.equal(water.onBeforeRender(renderer,new T.Scene(),pannedCamera),true);
  const sample=new T.Vector3(-21,0,24),view=sample.clone().project(pannedCamera);
  const reflection=sample.clone().applyMatrix4(water.material.uniforms.textureMatrix.value);
  assert.ok(Math.abs(reflection.x-(1-view.x)/2)<1e-10,'Panning shifted the bridge out of the mirror texture');
  assert.ok(Math.abs(reflection.y-(1+view.y)/2)<1e-10,'The mirror should keep the vertical camera offset');
}finally{
  water.geometry.dispose();water.material.dispose();water.userData.reflectionTarget.dispose();
}
console.log('3D city map: connected streets and squares, clear lots, Lair neighbors, paired bridge lamps and navigable arches');
