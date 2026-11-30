import {pathLength,pointOnPath} from '../js/street/road-geometry.js';
import {fadeMapSurface} from './horizon.js';
import {seeded} from './plan.js';
import {roundStreetPath,streetLifeHeight,streetLifeRoutes} from './street-life-plan.js';
import {createStreetCarts} from './street-carts.js';

const coatsPalette=['#555b6d','#985d4b','#526e63','#79596e','#ad8250','#816c55','#697782'];
const skinPalette=['#d6ad8a','#a77b60','#e0be9e'];
const workCoats=['#77674c','#916951','#5a6570','#667661'];
const clamp01=value=>Math.max(0,Math.min(value,1));
const turnEase=value=>value*value*(3-2*value);

function journey(time,length,{travel,wait,cycle,offset}){
  const elapsed=(time+offset)%cycle;
  if(elapsed<travel)return {distance:length*elapsed/travel,direction:1,turn:0,walking:true};
  if(elapsed<travel+wait)return {distance:length,direction:1,turn:turnEase((elapsed-travel)/wait),walking:false};
  if(elapsed<2*travel+wait)return {distance:length*(2*travel+wait-elapsed)/travel,direction:-1,turn:1,walking:true};
  return {distance:0,direction:-1,turn:1-turnEase((elapsed-2*travel-wait)/wait),walking:false};
}

export function createStreetLife(T,scene,surfaceHeight){
  const root=new T.Group();
  root.name='Жизнь города';
  root.userData.reflectionMotion=true;
  scene.add(root);
  const coat=new T.CylinderGeometry(.174,.244,.82,6);
  const head=new T.IcosahedronGeometry(.128,0);
  const box=new T.BoxGeometry(1,1,1);
  const material=new T.MeshLambertMaterial();
  fadeMapSurface(T,material);
  const cartMaker=createStreetCarts(T,material,box);
  const color=new T.Color(),dummy=new T.Object3D(),random=seeded(82019);
  const batches=streetLifeRoutes.map(({name,path:points,count,pace,wait,porter,cart,bridge},groupIndex)=>{
    const path=bridge?points:roundStreetPath(points);
    const heightAt=(x,z)=>streetLifeHeight(surfaceHeight,bridge,x,z);
    const length=pathLength(path);
    const crowd=new T.Group();
    crowd.name=name;
    root.add(crowd);
    const residents=Array.from({length:count},(_,i)=>{
      const travel=length/(pace*(.82+.36*random()));
      const pause=wait*(.55+.95*random());
      const cycle=2*(travel+pause);
      return {travel,wait:pause,cycle,offset:cycle*(i+.4+random()*.49)/count,
        height:1.00+random()*.23,lane:porter?1.12+random()*.16:.58+random()*.40,
        cap:cart||i%3===0,load:porter&&i%3!==1};
    });
    const jackets=new T.InstancedMesh(coat,material,count+residents.filter(p=>p.cap).length);
    const heads=new T.InstancedMesh(head,material,count);
    const limbs=new T.InstancedMesh(box,material,count*4+residents.filter(p=>p.load).length);
    const meshes=[jackets,heads,limbs];
    const boxBounds=new T.Box3();
    for(const [x,z] of path)boxBounds.expandByPoint(new T.Vector3(x,heightAt(x,z)+.85,z));
    if(bridge)for(const {center} of bridge.arches){
      const x=bridge.ax+bridge.dx*center,z=bridge.az+bridge.dz*center;
      boxBounds.expandByPoint(new T.Vector3(x,heightAt(x,z)+1.8,z));
    }
    const bounds=boxBounds.getBoundingSphere(new T.Sphere());
    bounds.radius+=4;
    for(const mesh of meshes){
      mesh.boundingSphere=bounds;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.receiveShadow=true;
      crowd.add(mesh);
    }
    let capIndex=count,crateIndex=count*4;
    const paint=(mesh,i,tone)=>mesh.setColorAt(i,color.set(tone));
    for(const [i,person] of residents.entries()){
      const palette=porter||cart?workCoats:coatsPalette;
      const tone=palette[(i+groupIndex*2)%palette.length];
      paint(jackets,i,tone);
      paint(heads,i,skinPalette[(i+groupIndex)%skinPalette.length]);
      for(let part=0;part<4;part++)paint(limbs,i*4+part,part<2?'#504941':tone);
      if(person.cap){
        person.capIndex=capIndex++;
        paint(jackets,person.capIndex,i%2?'#57574c':'#74705e');
      }
      if(person.load){
        person.crateIndex=crateIndex++;
        paint(limbs,person.crateIndex,i%2?'#b99060':'#987346');
      }
    }
    return {path,length,heightAt,residents,bounds,meshes,jackets,heads,limbs,cargo:cart?cartMaker.add(crowd,name):null};
  });

  function update(time,frustum){
    for(const {path,length,heightAt,residents,bounds,meshes,jackets,heads,limbs,cargo} of batches){
      if(frustum&&!frustum.intersectsSphere(bounds))continue;
      for(const [i,person] of residents.entries()){
        const {distance,direction,turn,walking}=journey(time,length,person);
        const {x,z,tangent:[dx,dz]}=pointOnPath(path,distance);
        const edge=Math.min(distance,length-distance);
        const side=cargo?0:person.lane*direction*clamp01(edge/2);
        const px=x-dz*side,pz=z+dx*side,base=heightAt(px,pz);
        const yaw=Math.atan2(dx,dz)+Math.PI*turn;
        const rightX=Math.cos(yaw),rightZ=-Math.sin(yaw),frontX=-rightZ,frontZ=rightX;
        const h=person.height,pace=walking?clamp01(edge/.52):0;
        const stride=Math.sin((direction>0?distance:2*length-distance)*8.2+i)*pace;
        const bob=Math.abs(stride)*.044;
        const pose=(mesh,index,u,y,v,sx,sy,sz,pitch=0)=>{
          dummy.rotation.set(pitch,yaw,0,'YXZ');
          dummy.scale.set(sx,sy*h,sz);
          dummy.position.set(px+rightX*u+frontX*v,base+y*h,pz+rightZ*u+frontZ*v);
          dummy.updateMatrix();
          mesh.setMatrixAt(index,dummy.matrix);
        };
        pose(jackets,i,0,.86+bob,0,1,1,1);
        pose(heads,i,0,1.39+bob,0,1,1,1);
        if(person.cap)pose(jackets,person.capIndex,0,1.49+bob,0,.71,.17,.71);
        for(const sign of [-1,1]){
          const slot=Number(sign>0);
          const swing=stride*sign;
          pose(limbs,i*4+slot,sign*.105,.242+Math.max(0,swing)*.07,swing*.17,.127,.48,.14,swing*.32);
          const holding=person.load||cargo;
          pose(limbs,i*4+2+slot,sign*.225,(holding?.86:.83)+bob,holding?.15:-swing*.11,
            .105,.355,.12,holding?-1.12:-swing*.48);
        }
        if(person.load)pose(limbs,person.crateIndex,0,.89+bob,.293,.38,.32,.27);
        if(cargo){
          const cx=px+frontX*1.48,cz=pz+frontZ*1.48;
          cargo.cart.position.set(cx,surfaceHeight(cx,cz),cz);
          cargo.cart.rotation.y=yaw;
          const completed=Math.floor((time+person.offset)/person.cycle)*2*length;
          const rolled=completed+(direction>0?distance:2*length-distance);
          for(const wheel of cargo.wheels)wheel.rotation.x=rolled/.339%(Math.PI*2);
        }
      }
      for(const mesh of meshes)mesh.instanceMatrix.needsUpdate=true;
    }
    // The city disables automatic scene matrix updates for static geometry.
    root.updateMatrixWorld();
  }

  update(0);
  return {update,dispose(){
    root.removeFromParent();
    for(const {meshes} of batches)for(const mesh of meshes)mesh.dispose();
    cartMaker.dispose();
    coat.dispose();head.dispose();box.dispose();material.dispose();
  }};
}
