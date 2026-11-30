import {convexOverlap,orientedRect} from '../street/road-geometry.js';
import {landscapePlacementCheck} from './landscape-model.js';
import {BRIDGE_QUARTER_SQUARES} from './bridge-quarter-plan.js';

const placeNames=[['city-port-lair','Логово'],['city-port-warehouse','Портовый склад']];
const oldSquares=[
  {id:'market-square',place:'city-port-lair',x:-438,z:-54,width:20,depth:12,rotation:.49},
  {id:'quay-square',place:'city-port-warehouse',x:-342,z:191,width:20,depth:20,rotation:.31},
];

function footprint({x,z,width,depth,rotation}){
  const c=Math.cos(rotation||0),s=Math.sin(rotation||0);
  return orientedRect(x,z,[c,-s],[s,c],width,depth);
}

export function citySquares(buildings,landscape){
  const ids=new Set(buildings.map(building=>building.id));
  const squares=buildings.some(building=>building.type==='port-warehouse')?BRIDGE_QUARTER_SQUARES:oldSquares;
  if(!squares.some(square=>ids.has(square.place)))return [];
  const lots=buildings.map(footprint);
  return squares.filter(square=>{
    if(!ids.has(square.place)||!landscapePlacementCheck(landscape,square).valid)return false;
    const shape=footprint(square);
    return !lots.some(lot=>convexOverlap(shape,lot,.2));
  });
}

export function cityPlaceMarkers(buildings){
  const byId=new Map(buildings.map(building=>[building.id,building]));
  return placeNames.flatMap(([id,name])=>{
    const placed=byId.get(id);
    return placed?[{id:placed.id,x:placed.x,z:placed.z,name,kind:'place'}]:[];
  });
}

// The ordered trees mark the port promenade and civic gardens. Less regular
// planting gives the old canal and the outskirts a different silhouette.
const plantings=[
  ['linden',[[-381,-58],[-378,-68],[-381,-78],[-385,-88],[-390,-96],[-396,-105]]],
  ['oak',[[-333,185],[-302,200],[-324,224]]],
  ['linden',[[-385,-44],[-388,-34],[-392,-24],[-397,-15],[-403,-5],[-409,4],[-416,13],[-424,22]]],
  ['linden',[[-347,212],[-354,223],[-361,234],[-368,245],[-377,256],[-385,270],[-394,282]]],
  ['linden',[[-513,-580],[-503,-582],[-493,-584],[-482,-585],[-470,-587],[-457,-590]]],
  ['linden',[[-482,-540],[-475,-540],[-463,-540],[-456,-540],[-447,-540],[-439,-541]]],
  ['oak',[[116,347],[123,343],[132,338],[138,347],[132,356],[124,360],[117,362]]],
  ['oak',[[223,361],[232,367],[241,365],[243,380],[232,384],[220,379],[218,389],[236,395],[247,397],
    [250,417],[238,424],[228,418],[221,435],[235,444],[248,438],[249,453],[234,462],[226,475],[246,476]]],
  ['oak',[[-782,-394],[-792,-391],[-808,-389],[-821,-382],[-834,-381],[-845,-375],[-851,-365],
    [-839,-362],[-827,-369],[-813,-370],[-802,-375],[-792,-375]]],
  ['oak',[[-858,-172],[-870,-179],[-878,-166],[-888,-173],[-899,-168],[-912,-162],[-915,-148],
    [-900,-149],[-886,-153],[-871,-150],[-858,-143],[-867,-133],[-882,-139],[-890,-126],
    [-905,-129],[-917,-125],[-925,-139]]],
  ['maple',[[-570,-628],[-561,-636],[-579,-641],[-589,-652],[-602,-645],[-605,-632],[-590,-623],[-573,-615]]],
];

export function starterCityTrees(){
  return plantings.flatMap(([kind,points],row)=>points.map(([x,z],index)=>({
    id:`city-grove-${row}-${index}`,kind,x,z,size:.91+((row*7+index*11)%17)*.018,
  })));
}
