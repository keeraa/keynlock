import {bankZAt,northBank,palaceLocal,palacePoint,southBank,toWorld} from './plan.js';
import {mountainMonument,squares} from './places.js';

const north=northBank.map(toWorld),south=southBank.map(toWorld);
const smooth=(lo,hi,n)=>{
  const t=Math.max(0,Math.min(1,(n-lo)/(hi-lo)));
  return t*t*(3-2*t);
};
const knoll=(x,z,cx,cz,rx,rz)=>Math.exp(-(((x-cx)/rx)**2+((z-cz)/rz)**2));
const {x:summitX,z:summitZ}=mountainMonument;

const ranges=[
  [[25,534,-327,193,99],[
    [47,420,-351,67,62],[62,488,-331,71,67],[54,578,-303,73,59],[48,666,-278,68,52],
  ]],
  [[21,267,-495,170,118],[
    [49,237,-563,75,71],[59,293,-489,81,73],[47,225,-421,64,61],[54,350,-409,79,62],
  ]],
  [[12,-102,-411,116,84],[
    [32,-140,-430,71,59],[37,-56,-384,61,54],
  ]],
  [[11,84,-413,121,82],[
    [31,67,-442,70,58],[29,126,-381,74,54],
  ]],
];

export function mountainHeight(x,z){
  let height=0;
  for(const [[base,cx,cz,rx,rz],summits] of ranges){
    let peak=0;
    for(const [elevation,px,pz,sx,sz] of summits){
      peak=Math.max(peak,elevation*knoll(x,z,px,pz,sx,sz));
    }
    height=Math.max(height,base*knoll(x,z,cx,cz,rx,rz)+peak);
  }
  return height;
}

function relief(x,z){
  const ridge=1-smooth(-240,145,z);
  const west=knoll(x,z,-330,-214,205,114);
  const royal=knoll(x,z,royalX,royalZ,125,91);
  const saddle=knoll(x,z,-54,-205,110,90);
  const arts=knoll(x,z,55,-30,119,84);
  const old=knoll(x,z,-297,71,145,70);
  const southRise=knoll(x,z,70,346,340,68);
  const inland=.55+ridge*(9+34*west+31*royal+17*saddle)+13*arts+8*old+9*southRise+mountainHeight(x,z);
  const near=bankZAt(north,x),far=bankZAt(south,x);
  if(near===null||far===null)return inland;
  const distance=z<near?near-z:z>far?z-far:0;
  return .55+(inland-.55)*smooth(1,46,distance);
}

const [royalX,royalZ]=palacePoint(0,0);
const royalLevel=relief(royalX,royalZ);
const monumentSummit=relief(summitX,summitZ)+29;

const pads=squares.filter(({id})=>id!=='palace').map(({id,pad,center,area})=>{
  const [sx,sz]=center;
  const areaDepth=(area[2][1]-area[0][1])/2;
  const neighborhood=id==='lair'?1:0;
  return {...pad,rx:pad.rx+neighborhood*12,centerZ:(pad.z+sz)/2,
    depth:Math.max(pad.rz,Math.abs(sz-pad.z)/2+areaDepth+13)+neighborhood*20,
    y:relief(pad.x,pad.z)};
});

export function groundHeight(x,z){
  let y=relief(x,z);
  // Level the crest under the plinth, then blend back into the wooded slope.
  const summitDistance=Math.hypot((x-summitX)/95,(z-summitZ)/81);
  y+=(monumentSummit-y)*(1-smooth(.38,1,summitDistance));
  const [crossing,depth]=palaceLocal(x,z),side=Math.abs(crossing);
  // Leave room for the terrain vertices just outside the plinth and gardens.
  const court=smooth(122,169,depth);
  const descent=smooth(97,191,depth);
  const approach=1-smooth(14,40,side);
  const terrace=(1-smooth(93,128,side))*smooth(-109,-65,depth)*(1-(court+(descent-court)*approach));
  y+=(royalLevel-y)*terrace;
  for(const pad of pads){
    const d=Math.max(Math.abs(x-pad.x)/pad.rx,Math.abs(z-pad.centerZ)/pad.depth);
    if(d<1.42)y+=(pad.y-y)*(1-smooth(.82,1.42,d));
  }
  return y;
}
