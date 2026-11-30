import {bankZAt,northBank,toWorld,WATER_LEVEL} from './plan.js';
import {fadeMapSurface,horizonWidth} from './horizon.js';

const shore=northBank.map(toWorld);
const harborExit=horizonWidth/2+95;
const shoreAt=x=>bankZAt(shore,Math.min(x,shore.at(-1)[0]-.001));

export const eastHarborPiers=[
  {name:'Восточный причал',shoreX:452,length:42,offset:11.5},
  {name:'Товарный причал',shoreX:486,length:23,offset:9.4},
  {name:'Лодочный причал',shoreX:535,length:16,offset:7.2},
].map(({name,shoreX,length,offset})=>{
  const shoreZ=shoreAt(shoreX);
  const yaw=-Math.atan2(shoreAt(shoreX+10)-shoreAt(shoreX-10),20);
  return {name,shoreX,shoreZ,yaw,length,offset,
    x:shoreX+offset*Math.sin(yaw),z:shoreZ+offset*Math.cos(yaw)};
});

export function planHarborVisits(T,vessels){
  let duration=0;
  const visits=vessels.map((vessel,index)=>{
    const berth=eastHarborPiers[index];
    const {x,z,offset}=berth,turnX=x-24;
    const at=(x,depth)=>new T.Vector3(x,0,shoreAt(x)+depth);
    const dock=new T.Vector3(x,0,z),berthDepth=z-shoreAt(x);
    const incoming=[at(harborExit,16),at(635,16),at(x+62,16),at(x+30,Math.max(12,offset+2)),
      at(x+12,berthDepth),dock];
    // Continue bow first out of the berth and turn in the harbor basin.
    const near=17,far=31.5,radius=(far-near)/2,center=(near+far)/2;
    const bend=Array.from({length:9},(_,i)=>{
      const angle=Math.PI*i/8;
      return at(turnX-Math.sin(angle)*13,center-Math.cos(angle)*radius);
    });
    const outgoing=[dock,at(x-10,berthDepth+1),...bend,at(x+10,far),at(x+55,far),at(685,far),at(harborExit,far)];
    const paths=[incoming,outgoing].map(points=>{
      const path=new T.CatmullRomCurve3(points);
      path.arcLengthDivisions=720;
      return path;
    });
    const [inbound,outbound]=paths;
    const arrive=duration+inbound.getLength()/14;
    const depart=arrive+vessel.dwell;
    const end=depart+outbound.getLength()/14;
    const visit={berth,inbound,outbound,start:duration,arrive,depart,end};
    duration=end+5;
    return visit;
  });
  return {visits,duration,initialTime:visits[0].arrive+2};
}

export function sampleHarborVisit(visit,time,position,direction){
  const {inbound,outbound,start,arrive,depart,end}=visit;
  if(time<start||time>=end)return -1;
  if(time>=arrive&&time<depart){
    position.set(visit.berth.x,0,visit.berth.z);
    inbound.getTangentAt(1,direction);
    return 0;
  }
  const arriving=time<arrive;
  const route=arriving?inbound:outbound;
  const progress=arriving?(time-start)/(arrive-start):(time-depart)/(end-depart);
  const ramp=.11;
  const speed=Math.min(progress/ramp,(1-progress)/ramp,1);
  const edge=Math.min(progress,1-progress);
  const distance=edge<ramp?edge*edge/(2*ramp):edge-ramp/2;
  const traveled=distance/(1-ramp);
  const fraction=progress>.5?1-traveled:traveled;
  route.getPointAt(fraction,position);
  route.getTangentAt(fraction,direction);
  return speed;
}

export function createEastHarbor(T,group,vessels){
  const box=new T.BoxGeometry(1,1,1);
  const piles=new T.CylinderGeometry(.31,.39,1,6);
  const wood=new T.MeshLambertMaterial({color:'#6f5440'});
  const planks=new T.MeshLambertMaterial();
  for(const material of [wood,planks])fadeMapSurface(T,material);
  const decks=[],gangways=[],dummy=new T.Object3D(),tone=new T.Color();
  for(const [i,{name,shoreX,shoreZ,yaw,length,offset}] of eastHarborPiers.entries()){
    const dock=new T.Group();
    dock.name=name;
    dock.position.set(shoreX,WATER_LEVEL,shoreZ);
    dock.rotation.y=yaw;
    group.add(dock);
    const count=Math.round(length/1.4),span=length/count;
    const deck=new T.InstancedMesh(box,planks,count);
    deck.castShadow=deck.receiveShadow=true;
    for(let i=0;i<count;i++){
      dummy.position.set(-length/2+(i+.5)*span,1.32,.45);
      dummy.scale.set(span-.024,.23,6.25);
      dummy.updateMatrix();
      deck.setMatrixAt(i,dummy.matrix);
      tone.set(['#9d7c57','#957150','#8c6c50','#a1835f'][i%4]);
      deck.setColorAt(i,tone);
    }
    dock.add(deck);
    decks.push(deck);
    const add=(geometry,x,y,z,w,h,d)=>{
      const mesh=new T.Mesh(geometry,wood);
      mesh.position.set(x,y,z);mesh.scale.set(w,h,d);
      mesh.castShadow=mesh.receiveShadow=true;
      dock.add(mesh);
      return mesh;
    };
    for(const z of [-1.84,3.21])add(box,0,1.06,z,length,.34,.42);
    const supports=Math.ceil(length/10);
    for(let i=0;i<=supports;i++){
      const x=(length-2)*(i/supports-.5);
      add(piles,x,.64,3.41,1,2.86,1);
      add(piles,x,.42,-1.78,1,2.4,1);
    }
    const deckEdge=3.35;
    const {halfBeam,scale}=vessels[i];
    const hullEdge=offset-halfBeam*scale*.92;
    const gangway=add(box,0,1.43,(deckEdge+hullEdge)/2,.91,.15,hullEdge-deckEdge);
    gangway.name='Сходни';
    gangway.castShadow=false;
    gangway.visible=false;
    gangways.push(gangway);
  }
  return {
    setDocked(index){for(const [i,gangway] of gangways.entries())gangway.visible=i===index;},
    dispose(){
      for(const deck of decks)deck.dispose();
      box.dispose();piles.dispose();wood.dispose();planks.dispose();
    },
  };
}
