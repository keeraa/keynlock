import {closestPointOnPath,convexOverlap,orientedRect,segmentCorridor} from '../js/street/road-geometry.js';
import {blocks,BUILDING_SCALE,isDryLand,seeded,toWorld} from './plan.js';
import {bridgeMarketStreet} from './places.js';

// These routes thread across property lines and join the existing main streets.
const alleyPlan=[
  [3.1,[[20,54],[20.3,57.6],[22.1,60],[21.4,63.2],[22.7,67.2],[24,72]]],
  [3.0,[[11,64],[10.4,68.3],[12.8,70.9],[12,74.5],[14.6,77.4],[14,82.5]]],
  [2.8,[[18,69],[18.1,73.8],[16.6,76],[14.6,77.4]]],
  [2.7,[[8.5,67],[7.3,72.8],[7.6,77.2],[6.4,81.4],[6,86.5]]],
  [3.2,[[34.65,58.1],[35.05,62.5],[35,64.5],[34.5,65.2],[37.1,66.1],[37.8,69.1],[36.5,74.2]]],
  [2.6,[[29,66.7],[32.4,66.6],[34.5,65.2],[35,64.5],[37.7,62],[41,62]]],
  [3.0,[[43,53.4],[43.6,56.5],[46.5,57.4],[48.5,59],[52,60.8],[53,65]]],
  [2.8,[[48.5,59],[49.7,55.1],[51,53]]],
  [3.2,[[59,53],[60,56.8],[58.4,60.1],[60,63.3],[57,66],[57,70.2],[55,74.6]]],
  [2.6,[[60,63.3],[62,65.4],[61.3,68.2],[59.1,70.1],[57,70.2]]],
  [2.8,[[36.5,74.2],[39,71],[42,70.9],[46,70.1],[48,70.3]]],
];

const courtPlan=[
  [21.4,63.2,10.8,7.7,.18,'tree'],
  [12.8,70.9,10.1,7.1,-.16,'well'],
  [7.6,77.2,9.3,8.6,.32,'tree'],
  [34.5,65.2,11.6,8.5,-.25,'well'],
  [48.5,59,10.2,7.3,.22,'tree'],
  [60,63.3,11.1,9.2,-.12,'well'],
  [42,70.9,9.4,6.8,.20,'tree'],
];

function contains([x,z],polygon){
  let result=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const [ax,az]=polygon[i],[bx,bz]=polygon[j];
    if((az>z)!==(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax)result=!result;
  }
  return result;
}

export function planOldQuarter(occupied,roads){
  const random=seeded(48371);
  const streets=alleyPlan.map(([width,path])=>({district:'old',width,path:path.map(toWorld)}));
  const courts=courtPlan.map(([u,v,w,d,angle,feature])=>{
    const [x,z]=toWorld([u,v]),c=Math.cos(angle),s=Math.sin(angle);
    return {x,z,w,d,angle,feature,area:orientedRect(x,z,[c,s],[-s,c],w,d)};
  });
  const blocksWorld=blocks.filter(([id])=>id==='old').map(([,polygon])=>polygon.map(toWorld));
  const lanes=streets.flatMap(({path,width})=>path.slice(1).map((b,i)=>
    segmentCorridor(path[i],b,width/2+.46)));
  const publicSpaces=[...lanes,...courts.map(court=>court.area)];
  const exclusions=[...occupied,...publicSpaces];
  const lots=[];
  function fits(bounds,block){
    return bounds.every(point=>block?contains(point,block):isDryLand(...point,2))&&
      !exclusions.some(other=>convexOverlap(bounds,other,.26))&&
      !roads.some(({p,width})=>bounds.some(point=>closestPointOnPath(p,...point).dist2<(width/2+.3)**2));
  }
  function addLot(x,z,w,d,yaw,partyWalls=false){
    const c=Math.cos(yaw),s=Math.sin(yaw);
    const bounds=orientedRect(x,z,[c,-s],[s,c],w,d);
    lots.push({x,z,w,d,yaw,bounds,partyWalls});
  }
  function placePlot(x,z,w,d,yaw,block){
    const c=Math.cos(yaw),s=Math.sin(yaw);
    const bounds=orientedRect(x,z,[c,-s],[s,c],w,d);
    if(!fits(bounds,block))return false;
    exclusions.push(bounds);
    addLot(x,z,w,d,yaw);
    return true;
  }
  const frontage=seeded(17083);
  const street=bridgeMarketStreet.path;
  for(let i=1;i<street.length;i++){
    const [ax,az]=street[i-1],[bx,bz]=street[i];
    const length=Math.hypot(bx-ax,bz-az),dx=(bx-ax)/length,dz=(bz-az)/length;
    for(const side of [-1,1]){
      const nx=-dz*side,nz=dx*side,curb=bridgeMarketStreet.width/2+1.55;
      const yaw=Math.atan2(dz*side,-dx*side);
      const at=(along,across)=>[ax+dx*along+nx*across,az+dz*along+nz*across];
      let offset=.65;
      while(offset<length-9.2){
        const count=length-offset>17.5?3:2;
        const w=Math.min(length-offset-.55,count*(5.4+frontage()*1.6)),depth=8+frontage()*2;
        const middle=at(offset+w/2,curb+depth/2);
        const row=orientedRect(...middle,[dx,dz],[nx,nz],w,depth);
        if(!fits(row)){
          offset+=1.15;
          continue;
        }
        exclusions.push(row);
        const proportions=count===3?[.32,.35,.33]:[.52,.48];
        let cursor=offset;
        for(const proportion of proportions){
          const bay=w*proportion;
          addLot(...at(cursor+bay/2,curb+depth/2),bay,depth,yaw,true);
          cursor+=bay;
        }
        const laneCenter=offset+w+1.43;
        if(laneCenter<length+1.6){
          const approach=at(laneCenter,curb+.17),back=at(laneCenter,curb+depth+3.6);
          const passage=segmentCorridor(approach,back,1.03);
          const yard=orientedRect(...back,[dx,dz],[nx,nz],4.35,3.4);
          if(fits(passage)&&fits(yard)){
            streets.push({district:'old',surface:'alley',width:2.15,path:[at(laneCenter,0),back]});
            exclusions.push(passage,yard);
            publicSpaces.push(passage,yard);
            courts.push({x:back[0],z:back[1],w:4.35,d:3.4,angle:Math.atan2(dz,dx),feature:'tree',area:yard});
          }
        }
        offset+=w+2.85;
      }
    }
  }
  function addFrontage(a,b,side){
    const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
    if(length<10)return;
    const ux=(b[0]-a[0])/length,uz=(b[1]-a[1])/length;
    const nx=-uz*side,nz=ux*side;
    let offset=1.3,run=0,groupSize=2+Math.floor(random()*3);
    while(offset<length-4.7){
      const w=(5.5+random()*4.9)*BUILDING_SCALE,d=(6.7+random()*4.5)*BUILDING_SCALE;
      const front=2.24+random()*.9,distance=front+d/2,middle=offset+w/2;
      const x=a[0]+ux*middle+nx*distance,z=a[1]+uz*middle+nz*distance;
      const yaw=Math.atan2(uz,-ux)+(side>0?0:Math.PI)+(random()-.5)*.10;
      const block=blocksWorld.find(polygon=>contains([x,z],polygon));
      const fits=middle+w/2<=length+.6 && block && placePlot(x,z,w,d,yaw,block);
      if(!fits){offset+=2.05;continue;}
      run++;
      offset+=w+.52;
      if(run===groupSize){
        offset+=2.3+random()*2.1;
        run=0;
        groupSize=2+Math.floor(random()*3);
      }
    }
  }
  for(const {path} of streets)for(let i=1;i<path.length;i++){
    for(const side of [-1,1])addFrontage(path[i-1],path[i],side);
  }
  for(const block of blocksWorld){
    const center=block.reduce(([x,z],[u,v])=>[x+u/block.length,z+v/block.length],[0,0]);
    for(const [i,a] of block.entries()){
      const b=block[(i+1)%block.length];
      const side=(b[0]-a[0])*(center[1]-a[1])-(b[1]-a[1])*(center[0]-a[0])>0?1:-1;
      addFrontage(a,b,side);
    }
    const boundary=[...block,block[0]],nearby=[boundary,...streets.map(({path})=>path)];
    const minX=Math.min(...block.map(([x])=>x)),maxX=Math.max(...block.map(([x])=>x));
    const minZ=Math.min(...block.map(([,z])=>z)),maxZ=Math.max(...block.map(([,z])=>z));
    // Short back buildings fill awkward plots beside the alleys without closing the courtyards.
    for(let row=minZ+3.6;row<maxZ;row+=4.7)for(let col=minX+3.3;col<maxX;col+=5.1){
      const x=col+(random()-.5)*3,z=row+(random()-.5)*2.8;
      if(!contains([x,z],block))continue;
      const contacts=nearby.map(path=>closestPointOnPath(path,x,z));
      const front=contacts.reduce((nearest,point)=>point.dist2<nearest.dist2?point:nearest);
      if(front.dist2<4.1**2||front.dist2>13**2)continue;
      const w=(5.1+random()*1.9)*BUILDING_SCALE,d=(4.9+random()*2.5)*BUILDING_SCALE;
      placePlot(x,z,w,d,Math.atan2(front.x-x,front.z-z),block);
    }
  }
  return {lots,streets,courts,publicSpaces};
}
