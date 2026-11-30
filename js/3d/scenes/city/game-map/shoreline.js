import {closestPointOnPath,pointOnPath} from '../js/street/road-geometry.js';

// The sign of the offset is relative to the direction of travel along the bank.
export function offsetShoreline(path,distance){
  const normals=path.slice(1).map(([x,z],i)=>{
    const dx=x-path[i][0],dz=z-path[i][1],length=Math.hypot(dx,dz);
    return [-dz/length,dx/length];
  });
  return path.map(([x,z],i)=>{
    const a=normals[Math.max(0,i-1)],b=normals[Math.min(normals.length-1,i)];
    const offset=distance/(1+a[0]*b[0]+a[1]*b[1]);
    return [x+(a[0]+b[0])*offset,z+(a[1]+b[1])*offset];
  });
}

function intersection(first,second){
  for(let i=1;i<first.length;i++)for(let j=1;j<second.length;j++){
    const [ax,az]=first[i-1],[bx,bz]=second[j-1];
    const dx=first[i][0]-ax,dz=first[i][1]-az;
    const ex=second[j][0]-bx,ez=second[j][1]-bz;
    const cross=dx*ez-dz*ex;
    if(Math.abs(cross)<1e-8)continue;
    const x=bx-ax,z=bz-az,t=(x*ez-z*ex)/cross,u=(x*dz-z*dx)/cross;
    if(t>=0&&t<=1&&u>=0&&u<=1)return {i,j,corner:[ax+t*dx,az+t*dz]};
  }
  throw new Error('The canal bank does not reach the river');
}

function trimStart(path,distance){
  const {x,z,segment}=pointOnPath(path,distance);
  return [[x,z],...path.slice(segment+1)];
}

function blendCorner(before,corner,after){
  // Trim in metres along both edges so the blend also works between short bank segments.
  const incoming=trimStart([corner,...before.toReversed()],12).reverse();
  const outgoing=trimStart([corner,...after],12);
  const a=incoming.at(-1),b=outgoing[0];
  const curve=Array.from({length:11},(_,i)=>{
    const t=i/10,s=1-t;
    return a.map((value,k)=>s*s*value+2*s*t*corner[k]+t*t*b[k]);
  });
  const patch=[corner,...curve],xs=patch.map(p=>p[0]),zs=patch.map(p=>p[1]);
  return {edge:[...incoming.slice(0,-1),...curve,...outgoing.slice(1)],curve,patch,
    bounds:[Math.min(...xs),Math.max(...xs),Math.min(...zs),Math.max(...zs)]};
}

export function joinRiverAndCanal(north,south,canal,halfWidth){
  const west=offsetShoreline(canal,halfWidth),east=offsetShoreline(canal,-halfWidth);
  const a=intersection(north,west),b=intersection(north,east);
  const left=blendCorner(north.slice(0,a.i),a.corner,west.slice(0,a.j).reverse());
  const right=blendCorner(east.slice(0,b.j),b.corner,north.slice(b.i));
  return {edges:[left.edge,right.edge,south.toReversed()],mouth:[left,right]};
}

export function isInMouthCutout({patch,curve,bounds:[left,right,near,far]},x,z,margin){
  const pad=Math.max(0,margin);
  if(x<left-pad||x>right+pad||z<near-pad||z>far+pad)return false;
  let inside=false;
  for(let i=0,j=patch.length-1;i<patch.length;j=i++){
    const [ax,az]=patch[i],[bx,bz]=patch[j];
    if((az>z)!==(bz>z)&&x<ax+(bx-ax)*(z-az)/(bz-az))inside=!inside;
  }
  if(margin<0)return inside&&closestPointOnPath(curve,x,z).dist2>margin**2;
  return inside||(margin>0&&closestPointOnPath(curve,x,z).dist2<margin**2);
}
