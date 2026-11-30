import {mergeGeometries} from '../vendor/utils/BufferGeometryUtils.js';
import {fadeMapSurface} from './horizon.js';

const stations={
  schooner:[[-3.31,0,.12,Math.PI/2],[-1.65,0,-1.45,1.08],[4.25,0,1.05,1.8]],
  cutter:[[-2.53,0,.10,Math.PI/2],[3.45,0,.73,1.34]],
  tug:[[-3.75,0,-.72,1.31],[2.60,0,.87,1.45]],
  ferry:[[2.94,0,-.66,1.48],[.6,.485,.96,Math.PI,1],[-1.2,.485,-.96,0,1]],
};

function figureGeometry(T,seated,rowing){
  const shapes=[];
  function part(geometry,x,y,z,tone){
    if(geometry.index){
      const copy=geometry.toNonIndexed();
      geometry.dispose();
      geometry=copy;
    }
    geometry.translate(x,y,z);
    const color=new T.Color(tone),values=[];
    for(let i=0;i<geometry.attributes.position.count;i++)values.push(color.r,color.g,color.b);
    geometry.setAttribute('color',new T.Float32BufferAttribute(values,3));
    shapes.push(geometry);
  }
  const base=seated?0:.39;
  part(new T.CylinderGeometry(.135,.166,.46,5),0,base+.26,0,'#56665a');
  part(new T.OctahedronGeometry(.126),0,base+.58,0,'#d8ae88');
  part(new T.CylinderGeometry(.10,.136,.077,5),0,base+.667,.012,'#594c3a');
  for(const side of [-1,1]){
    part(new T.BoxGeometry(.10,seated?.29:.40,.13),side*.092,seated?-.18:.18,seated?.22:.025,'#514737');
    if(seated)part(new T.BoxGeometry(.10,.096,.27),side*.092,-.025,.108,'#514737');
    if(!rowing)part(new T.BoxGeometry(.079,.30,.10),side*.16,base+.235,.013,'#6b765f');
  }
  const geometry=mergeGeometries(shapes);
  for(const shape of shapes)shape.dispose();
  return geometry;
}

export function createVesselCrews(T){
  const standing=figureGeometry(T,false,false),sitting=figureGeometry(T,true,false),rower=figureGeometry(T,true,true);
  const material=new T.MeshLambertMaterial({vertexColors:true});
  const sleeveMaterial=new T.MeshLambertMaterial({color:'#64705b'});
  for(const mat of [material,sleeveMaterial])fadeMapSurface(T,mat);
  const armGeometry=new T.BoxGeometry(1,1,1),up=new T.Vector3(0,1,0),pose=new T.Object3D();
  const figures=[];
  const tint=new T.Color(),end=new T.Vector3(),armAxis=new T.Vector3();
  function attach(vessel,id,strokeWidth=1){
    let deck;
    vessel.traverse(object=>{if(Number.isFinite(object.userData.deckY))deck=object;});
    if(!deck)return null;
    const crew=new T.Group();
    crew.name='Экипаж';
    deck.add(crew);
    const passengers=stations[id]??[];
    function batch(geometry,people){
      if(!people.length)return;
      const mesh=new T.InstancedMesh(geometry,material,people.length);
      mesh.receiveShadow=true;
      for(const [i,[x,y,z,yaw]] of people.entries()){
        pose.position.set(x,y,z);
        pose.rotation.y=yaw;
        pose.updateMatrix();
        mesh.setMatrixAt(i,pose.matrix);
        mesh.setColorAt(i,tint.set(['#d6ded7','#e5c2b4','#bac1cb'][i%3]));
      }
      crew.add(mesh);
      figures.push(mesh);
    }
    if(id!=='skiff'){
      const occupants=passengers.map(([x,y,z,yaw,seat])=>[x,deck.userData.deckY+y,z,yaw,seat]);
      batch(standing,occupants.filter(person=>!person[4]));
      batch(sitting,occupants.filter(person=>person[4]));
      return null;
    }
    batch(rower,[[-.82,.322,0,Math.PI/2]]);
    const oars=deck.children.filter(o=>o.userData.rowlock).map(oar=>{
      const pivot=new T.Group();
      pivot.name='Уключина';
      pivot.position.fromArray(oar.userData.rowlock);
      deck.add(pivot);
      pivot.add(oar);
      oar.position.sub(pivot.position);
      const side=Math.sign(pivot.position.z);
      const arm=new T.Mesh(armGeometry,sleeveMaterial);
      crew.add(arm);
      return {pivot,oar,side,arm,shoulder:new T.Vector3(-.82,.69,side*.155)};
    });
    return (time,speed)=>{
      const cycle=time*2.6;
      for(const {pivot,oar,side,arm,shoulder} of oars){
        pivot.rotation.y=side*Math.sin(cycle)*.34*speed*strokeWidth;
        pivot.rotation.x=side*Math.cos(cycle-.5)*.24*speed;
        end.copy(oar.position).applyEuler(pivot.rotation).add(pivot.position);
        armAxis.subVectors(end,shoulder);
        arm.scale.set(.089,armAxis.length()+.035,.086);
        arm.position.copy(shoulder).addScaledVector(armAxis,.5);
        arm.quaternion.setFromUnitVectors(up,armAxis.normalize());
      }
    };
  }
  return {attach,dispose(){
    for(const mesh of figures)mesh.dispose();
    for(const geometry of [standing,sitting,rower,armGeometry])geometry.dispose();
    material.dispose();sleeveMaterial.dispose();
  }};
}
