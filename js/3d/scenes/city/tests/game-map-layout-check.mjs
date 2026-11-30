import assert from 'node:assert/strict';
import * as Three from '../vendor/three.js';
import {createCityBuildings} from '../game-map/architecture.js';
import {groundHeight} from '../game-map/heightfield.js';
import {bridgeLayout,createCrossings} from '../game-map/bridges.js';
import {createRiverRoute,createCanalRoute,canalVessels,harborVessels,riverBoatClearance,riverVessels} from '../game-map/river-traffic.js';
import {eastHarborPiers,planHarborVisits,sampleHarborVisit} from '../game-map/harbor.js';
import {bridges,freightCanal,isDryLand,sites,toWorld,upperCanalBridge,WATER_LEVEL} from '../game-map/plan.js';
import {cropFields,fieldTracks} from '../game-map/fields.js';
import {bridgeMarketStreet,freightYard,harborWarehouses,mainStreets,mountainMonument,palaceGardens,quayStairs,squares,warehouseApron} from '../game-map/places.js';
import {buildPedestrianNetwork} from '../js/navigation/pedestrian-network.js';
import {closestPointOnPath,convexOverlap,orientedRect,segmentCorridor} from '../js/street/road-geometry.js';
import {Water} from '../js/vendor-water.js';
import {horizonWidth} from '../game-map/horizon.js';
import {roundStreetPath,streetLifeRoutes} from '../game-map/street-life-plan.js';
import {createStreetLife} from '../game-map/street-life.js';
import {extraResidents,planCrowdRoutes} from '../game-map/crowd-routes.js';
import {createStreetCrowds,crowdLayer} from '../game-map/street-crowds.js';
import {worldRoofUvScale} from '../game-map/roof-uv.js';

const T={...Three,TextureLoader:class {load(){return new Three.Texture();}}};
const cityScene=new T.Scene();
const city=createCityBuildings(T,cityScene,()=>{});
try {
  const palace=squares.find(({id})=>id==='palace');
  const palaceFloor=groundHeight(palace.pad.x,palace.pad.z);
  for(const [x,z] of [...palace.building,...palace.area]){
    assert.ok(Math.abs(groundHeight(x,z)-palaceFloor)<.1,'The palace terrace must extend under the plinth and landing');
  }
  cityScene.updateMatrixWorld(true);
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
  for(const {bounds} of palaceGardens){
    assert.ok(!city.footprints.some(plot=>convexOverlap(bounds,plot)),'A house obstructs a palace garden');
  }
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
  for(const {name,path,cart,porter} of streetLifeRoutes){
    const rounded=roundStreetPath(path);
    const width=cart?1.25:porter?1.6:1.25;
    for(let i=1;i<rounded.length;i++){
      const corridor=segmentCorridor(rounded[i-1],rounded[i],width);
      assert.ok(corridor.every(point=>isDryLand(...point,.18)),name+' crosses water');
      assert.ok(!buildings.some(lot=>convexOverlap(corridor,lot)),name+' crosses a building');
    }
    if(cart)for(const [x,z] of [rounded[0],rounded.at(-1)]){
      const turningSpace=orientedRect(x,z,[1,0],[0,1],4.6,4.6);
      assert.ok(turningSpace.every(point=>isDryLand(...point,.18)),name+' turns over water');
      assert.ok(!buildings.some(lot=>convexOverlap(turningSpace,lot)),name+' turns into a building');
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
    ...city.streets.map(({path})=>({p:path})),
    ...bridges.map(([from,to])=>({p:[toWorld(from),toWorld(to)]})),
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
  for(const edge of network.edges){
    if(edge.sourceId.startsWith('main-'))assert.ok(reached.has(edge.from),edge.sourceId+' is isolated');
  }
}finally{
  city.dispose();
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
