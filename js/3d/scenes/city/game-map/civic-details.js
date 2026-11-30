import {pathLength,pointOnPath} from '../js/street/road-geometry.js';
import {fieldMargins} from './fields.js';
import {groundHeight} from './heightfield.js';
import {bankZAt,northBank,palacePoint,sites,toWorld,WATER_LEVEL} from './plan.js';
import {palaceGardens,quayStairs} from './places.js';
import {eastHarborPiers} from './harbor.js';

const timber='#6b4b38',stone='#a8a08a',plant='#657d4e';
const shore=northBank.map(toWorld);

export function placeCivicDetails(part,houses){
  function onGround(kind,x,z,y,w,h,d,color,yaw=0){
    part(kind,x,groundHeight(x,z)+y,z,w,h,d,color,yaw);
  }
  function edging(path,width,height,color){
    const length=pathLength(path);
    for(let offset=0;offset<length;offset+=3){
      const span=Math.min(3,length-offset);
      const {x,z,tangent:[dx,dz]}=pointOnPath(path,offset+span/2);
      onGround('detail',x,z,height*.37,span+.05,height,width,color,Math.atan2(-dz,dx));
    }
  }
  function stall(x,z,tone,yaw=0){
    const level=groundHeight(x,z),c=Math.cos(yaw),s=Math.sin(yaw);
    function local(kind,u,y,v,w,h,d,color){
      part(kind,x+c*u+s*v,level+y,z-s*u+c*v,w,h,d,color,yaw);
    }
    for(const u of [-2.48,2.48])for(const v of [-1.58,1.58]){
      local('detail',u,1.18,v,.16,2.56,.16,timber);
    }
    local('detail',0,.84,.44,4.5,.17,1.24,'#8e6946');
    local('detail',0,.41,.43,4.19,.73,.95,timber);
    for(let i=0;i<7;i++){
      local('awning',(i-3)*.785,2.46,0,.79,.88,3.94,i%2?'#e5cea6':tone);
    }
    for(const [u,color] of [[-1.45,'#9b6753'],[-.46,'#a98552'],[.55,'#637653'],[1.57,'#b79256']]){
      local('detail',u,1.04,.47,.71,.24,.64,color);
    }
    local('detail',2.75,.35,-.81,.79,.71,.93,'#92805c');
  }

  const [mx,mz]=toWorld(sites.oldSquare);
  for(const [u,v,color] of [
    [-18,-11,'#a66250'],[-9,-11,'#61827b'],[1,-11,'#9c7846'],[11,-11,'#9c6658'],[19,-11,'#557c83'],
    [-18,10,'#788952'],[7,10,'#97604f'],[17,10,'#527887'],
  ])stall(mx+u,mz+v,color,v<0?0:Math.PI);

  for(const {x,z,width} of quayStairs){
    const upper=groundHeight(x,z-2.6)+.47,lower=WATER_LEVEL+.27;
    for(let i=0;i<7;i++){
      const tread=upper+(lower-upper)*i/6,thickness=tread-WATER_LEVEL+.24;
      part('detail',x,tread-thickness/2,z-1.82+i*1.14,width+.13,thickness,1.15,i%2?'#b4a286':'#bcaa90');
    }
    for(const side of [-1,1]){
      const edge=x+side*(width/2+.27);
      for(let i=0;i<3;i++){
        part('detail',edge,upper-(upper-lower)*i*.26-.30,z-.92+i*2.11,.5,1.26,2.2,'#8f8069');
      }
    }
  }

  function landing(x,length){
    const z=bankZAt(shore,x);
    const drift=bankZAt(shore,x+length/2)-bankZAt(shore,x-length/2);
    const angle=-Math.atan2(drift,length),pitch=1.2;
    part('detail',x,WATER_LEVEL+pitch,z+1.75,length,.31,6.6,'#927253',angle);
    for(let u=-length/2+.85;u<length/2;u+=1.7){
      const ax=x+u*Math.cos(angle),az=z+1.75-u*Math.sin(angle);
      part('detail',ax,WATER_LEVEL+pitch+.19,az,1.58,.07,6.55,
        Math.round(u*10)%2===0?'#a58663':'#937452',angle);
    }
    for(const u of [-length/2+.6,0,length/2-.6]){
      const ax=x+u*Math.cos(angle),az=z+4.15-u*Math.sin(angle);
      part('column',ax,WATER_LEVEL+.63,az,.69,2.55,.69,timber);
    }
  }
  landing(110,18);
  landing(262,32);

  function cargo(x,z,scale){
    onGround('detail',x,z,.51*scale,1.21*scale,1.02*scale,1.11*scale,'#9e794f');
    onGround('detail',x,z,1.025*scale,1.26*scale,.105*scale,1.17*scale,'#bb9864');
  }
  for(const [x,z,k] of [[224,182,1.45],[227,182,1.1],[232,182,1],[235,181,1.25],[252,184,1.1],
    [270,183,1.35],[275,183,1.4],[277,185,.95],[104,173,1.3],[108,176,1],[115,173,1.14]])cargo(x,z,k);
  for(const x of [242,254]){
    const z=toWorld([73.1,81.65])[1];
    onGround('detail',x,z,.75,9.5,.55,2.9,'#5b534a');
    onGround('detail',x,z,1.34,8.4,1.2,2.62,'#9e7953');
    for(const ax of [x-3.05,x+3.05])for(const side of [-1,1]){
      onGround('detail',ax,z+side*1.4,.34,.96,.65,.34,'#48493e');
    }
  }
  for(const [x,z] of [[222,toWorld([72.2,80.55])[1]],[231,toWorld([73.1,81.65])[1]]]){
    onGround('detail',x,z,.68,.38,1.26,3.3,'#675041');
    onGround('detail',x,z,1.22,.39,.16,3.55,'#b88e5b');
  }
  function dockCrane(x,z){
    const level=groundHeight(x,z);
    onGround('detail',x,z,.32,2.6,.63,2.6,stone);
    part('column',x,level+3.9,z,.59,7.26,.59,'#65564a');
    part('detail',x,level+7.42,z+1.91,.48,.57,5.5,'#675649');
    part('detail',x,level+4.61,z+4.38,.115,5.61,.115,'#514c41');
    part('detail',x,level+1.91,z+4.38,.64,.32,.4,'#4d4940');
  }
  dockCrane(269,192);
  for(const [i,{shoreX}] of eastHarborPiers.entries()){
    for(const [offset,scale] of [[-6,1.1],[-4.1,.85],[4.5,1.23],[6.3,.91]]){
      const x=shoreX+offset;
      cargo(x,bankZAt(shore,x)-1.04,scale);
    }
    if(i<2){
      const x=shoreX+10;
      dockCrane(x,bankZAt(shore,x)-1.38);
    }
  }

  for(const side of [-1,1]){
    for(const [start,end] of [[72,82],[90,110]]){
      edging([palacePoint(side*8,start),palacePoint(side*8,end)],.43,.86,'#b9aa8a');
    }
    for(const depth of [75,95,105]){
      onGround('crown',...palacePoint(side*9.5,depth),1.24,2.55,2.58,2.55,'#6c8052');
    }
  }
  for(const [i,{local,w,d}] of palaceGardens.entries()){
    const x=w*.455,z=d*.435;
    const inner=i===0?x:-x;
    edging([local(inner,3),local(inner,z),local(-inner,z),local(-inner,-z),local(inner,-z),local(inner,-3)],.65,.68,'#bfb18d');
    for(const side of [-1,1])for(const end of [-1,1]){
      onGround('crown',...local(side*w*.225,end*d*.17),1.5,3.4,3.1,3.4,plant);
    }
  }

  const [lx,lz]=toWorld(sites.lair);
  for(const {district,x,z,w,d,yaw} of houses){
    if(district!=='upper'||Math.hypot(x-lx,z-lz)>47)continue;
    const c=Math.cos(yaw),s=Math.sin(yaw);
    const local=(u,v)=>[x+c*u+s*v,z-s*u+c*v];
    const halfW=w/2+.56,back=-d/2-.63,front=d/2+.84;
    for(const side of [-1,1]){
      const a=local(side*halfW,back),b=local(side*halfW,front),end=local(side*1.3,front);
      edging([a,b,end],.37,.72,'#918273');
      onGround('column',...end,.63,.35,1.24,.35,'#7b6753');
    }
    edging([local(-halfW,back),local(halfW,back)],.38,.75,'#918273');
  }
  for(const side of [-1,1]){
    for(const [dx,dz] of [[13.6,25],[16.1,26.2],[18.9,25.8],[21.4,26.7]]){
      onGround('crown',lx+side*dx,lz+dz,.49,2.32,.94,2.14,plant);
    }
  }

  for(const [name,w,offset] of [['gallery',23,38],['museum',20,41],['theater',20,37]]){
    const [x,z]=toWorld(sites[name]);
    for(const side of [-1,1]){
      const px=x+side*w,pz=z+offset+3;
      onGround('detail',px,pz,.29,3.6,.60,3.5,'#ada088');
      onGround('crown',px,pz,.96,2.9,1.62,2.7,plant);
      const bx=x+side*(w-5.4);
      onGround('detail',bx,pz,.46,3.0,.25,.75,timber);
      for(const leg of [-1,1])onGround('detail',bx+leg,pz,.2,.27,.38,.63,stone);
    }
  }
  const [tx,tz]=toWorld(sites.theater);
  stall(tx-15,tz+40,'#9c5f53',Math.PI);
  stall(tx+16,tz+41,'#6f7d63',Math.PI);
  for(const {x,z,w,d,yaw,district} of houses){
    if(district!=='bohemian'||Math.hypot(x-tx,z-tz)>38)continue;
    const fx=Math.sin(yaw),fz=Math.cos(yaw),distance=d/2+.22;
    onGround('detail',x+fx*distance,z+fz*distance,2.75,Math.min(w*.48,4.4),.56,.21,'#754f41',yaw);
    onGround('detail',x+fx*(distance+.08),z+fz*(distance+.08),2.77,Math.min(w*.40,3.7),.28,.14,'#ba9a66',yaw);
  }
  const [gx,gz]=toWorld(sites.gallery);
  for(const [i,u] of [-11,-4,4,11].entries()){
    const x=gx+u,z=gz+43+(i%2)*3;
    onGround('detail',x,z,.55,1.39,1.12,1.25,'#b4a38b');
    onGround('detail',x,z,1.67,1.18,1.1,.22,['#9f745f','#6a827a','#a88a57','#6f6773'][i],-.24+i*.13);
  }

  for(const boundary of fieldMargins){
    const length=pathLength(boundary);
    for(let offset=4;offset<length-4;offset+=4.7){
      if(Math.abs(offset-length*.47)<6||Math.floor(offset/13)%4===2)continue;
      const {x,z,tangent:[dx,dz]}=pointOnPath(boundary,offset);
      onGround('crown',x-dz*1.6,z+dx*1.6,.55,4.8,1.26,1.98,plant,Math.atan2(-dz,dx));
    }
    const {x,z,tangent:[dx,dz]}=pointOnPath(boundary,length*.47),yaw=Math.atan2(-dz,dx);
    for(const side of [-1,1])onGround('detail',x+dx*side*2.3,z+dz*side*2.3,.92,.25,1.84,.25,timber);
    onGround('detail',x,z,.78,4.6,.14,.15,'#9d865f',yaw);
    onGround('detail',x,z,1.43,4.6,.13,.15,'#9d865f',yaw);
  }
  for(const [x,z,yaw] of [[-417,415,-.19],[-320,581,.16],[-596,425,-.30]]){
    onGround('detail',x,z,1.08,5.7,2.19,4.1,'#ae9975',yaw);
    onGround('gable',x,z,2.14,6.03,1.44,4.52,'#72574a',yaw);
    cargo(x+3.9,z,.73);
  }
}
