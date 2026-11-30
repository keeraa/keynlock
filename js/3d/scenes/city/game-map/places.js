import {orientedRect,segmentCorridor} from '../js/street/road-geometry.js';
import {avenues,bankZAt,BUILDING_SCALE,northBank,sites,toWorld} from './plan.js';

export const landmarks=[
  {site:'palace',model:'palace',scale:2.52,yaw:0},
  {site:'museum',model:'museum',scale:1.90,yaw:0},
  {site:'theater',model:'theater',scale:1.32,yaw:0},
  {site:'clock',model:'townhall',scale:1.32,yaw:0},
  {site:'church',model:'church',scale:1.46,yaw:Math.PI},
  {site:'tower',model:'tower',scale:1.14,yaw:0},
];

export const lairNeighbors=[
  [23.62,21.66,10.5,8,-.09],[23.62,24.2,11,9,.13],
  [23.8,18.6,11.5,8.4,.20],[26.25,17.89,12.5,8.4,.02],
  [28.42,17.98,12,8.2,-.06],[31.59,21.48,10.5,9,.18],[31.24,24.18,11,8,.14],
];

// Each square starts beside the entrance and has a link to a major street.
const places=[
  ['lair','upper',42,31,37,11,27,[[24.5,28.6]]],
  ['palace','palace',124,77,70,30,67,[[76,20.3]]],
  ['gallery','arts',77,38,64,24,38,[[46.2,48.3],[47,53]]],
  ['museum','arts',50,42,55,25,41,[[57.4,49.1],[58,53]]],
  ['theater','bohemian',31,39,49,20,37,[[19.4,50],[21,54]]],
  ['market','old',65,20,48,10,19,[[36,81]]],
  ['clock','old',28,23,28,13,23,[[34.15,65.2],[34.5,65.2]]],
  ['oldSquare','old',25,17,48,32,0,[[28,78]]],
  ['warehouse','port',62,22,43,6.5,18.6,[[59,81.45]]],
  ['factory','industrial',86,32,50,14,30,[[85,47],[82,48]]],
  ['church','old',29,43,30,13,-36,[[43,70.6]]],
  ['tower','upper',19,20,24,14,21,[[41.7,17.5],[42.7,21.4],[43,24]]],
];

export const squares=places.map(([id,district,w,d,plazaWidth,plazaDepth,offset,entrance])=>{
  const [x,z]=toWorld(sites[id]),center=[x,z+offset];
  const scale=id==='oldSquare'?1:BUILDING_SCALE;
  return {id,district,center,
    building:orientedRect(x,z,[1,0],[0,1],w*scale,d*scale),
    area:orientedRect(...center,[1,0],[0,1],plazaWidth,plazaDepth),
    path:[center,...entrance.map(toWorld)],width:3.8,
    pad:{x,z,rx:w*scale/2+6,rz:d*scale/2+5}};
});

export const bridgeMarketStreet={district:'old',width:6.5,path:[
  ...[[28,78],[29.65,75],[30.45,71.4],[31.05,68.5]].map(toWorld),squares.find(({id})=>id==='clock').center,
]};
const shore=northBank.map(toWorld);
export const quayStairs=[{x:-257,width:5.7},{x:91,width:4.4}].map(stair=>({...stair,z:bankZAt(shore,stair.x)}));
export const freightYard=orientedRect(264,173,[1,0],[0,1],88,28);
export const warehouseApron=orientedRect(86,173.5,[1,0],[0,1],70,11);
export const palaceWalk={district:'palace',width:12,path:[[76,29],[76,26],[76,20.3]].map(toWorld)};
export const mainStreets=[...avenues.map(([width,path])=>({width,path:path.map(toWorld)})),bridgeMarketStreet,palaceWalk];
export const placeStreets=[
  ...squares.map(({district,path,width})=>({district,path,width})),
  {district:'old',width:3.65,path:[[quayStairs[0].x,quayStairs[0].z-2.6],[-257,167],squares.find(({id})=>id==='oldSquare').center]},
  {district:'port',width:5,path:[[249,173],toWorld([77,81.5]),[265,186],[262,bankZAt(shore,262)-.5]]},
];
export const streetReserves=streets=>streets.flatMap(({width=2.7,path})=>
  path.slice(1).map((end,i)=>segmentCorridor(path[i],end,width/2+.72)));
