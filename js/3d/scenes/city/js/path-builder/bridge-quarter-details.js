import {KEYNLOCK_WATER_LEVEL} from './keynlock-geography.js';

const banks=[
  {land:1,points:[[-377,-104],[-372,-96],[-372,-79],[-372,-61],[-373,-50],
    [-375,-42],[-379,-33],[-386,-24],[-395,-15]]},
  {land:-1,points:[[-360,140],[-372,148],[-383,156],[-392,164],[-403,172],
    [-414,180],[-425,188],[-435,196],[-445,204],[-457,212]]},
];

export function createBridgeQuarterDetails(THREE,stoneTexture){
  const group=new THREE.Group();
  group.name='Прибрежные кварталы у центрального моста';
  const box=new THREE.BoxGeometry(1,1,1);
  const tones={
    masonry:{color:'#aa947a',map:stoneTexture},paving:{color:'#d1bda0',map:stoneTexture},
    edge:{color:'#d6c5a7',map:stoneTexture},wood:{color:'#76513a'},straps:{color:'#4b3e2c'},
    linen:{color:'#dac8a1',side:THREE.DoubleSide},ochre:{color:'#a76248',side:THREE.DoubleSide},
  };
  const materials=new Map(Object.entries(tones).map(([id,settings])=>[id,new THREE.MeshStandardMaterial({
    roughness:.95,...settings,
  })]));
  const instances=new Map(),dummy=new THREE.Object3D();
  function part(id,x,y,z,w,h,d,yaw=0,tilt=0){
    if(!instances.has(id))instances.set(id,[]);
    dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(0,yaw,tilt,'YXZ');
    dummy.updateMatrix();instances.get(id).push(dummy.matrix.clone());
  }
  for(const {land,points} of banks)for(let i=1;i<points.length;i++){
    const [ax,az]=points[i-1],[bx,bz]=points[i];
    const dx=bx-ax,dz=bz-az,length=Math.hypot(dx,dz);
    const nx=-dz*land/length,nz=dx*land/length,x=(ax+bx)/2,z=(az+bz)/2;
    const angle=Math.atan2(-dz,dx);
    part('masonry',x,-.71,z,length+.40,1.84,1.4,angle);
    part('edge',x,.23,z,length+.52,.22,1.49,angle);
    part('paving',x+nx*2.05,.055,z+nz*2.05,length+.40,.15,4.2,angle);
    if(i%2===0){
      part('edge',ax+nx*.45,.53,az+nz*.45,.57,.72,.57,angle);
    }
  }
  // The loading steps descend from the coping to the side of the boat.
  const landX=.59,landZ=.81;
  for(let index=0;index<5;index++){
    const offset=index*.57;
    part('masonry',-403-landX*offset,-.89+(4-index)*.15,172-landZ*offset,
      5,.75,.80,.63);
  }
  // Keep the courtyard legible from above, with an open gate to its lane.
  for(const [x,z,w,d] of [[-333,181,10,.42],[-333,189,10,.42],[-338,185,.42,8],
    [-328,182.3,.42,2.5],[-328,187.7,.42,2.5]]){
    part('masonry',x,.39,z,w,.78,d);
    part('edge',x,.80,z,w+.12,.15,d+.12);
  }
  function crate(x,z,size,yaw=0,y=0){
    part('wood',x,y+size*.5,z,size,size,size,yaw);
    for(const height of [.20,.80]){
      part('straps',x,y+size*height,z,size*1.05,size*.105,size*1.05,yaw);
    }
  }
  function stall(x,z,shade){
    for(const a of [-1,1])for(const b of [-1,1])
      part('wood',x+a*1.21,1.17,z+b*.81,.11,2.34,.11);
    for(const side of [-1,1]){
      part(shade,x+side*.69,2.62,z,1.50,.076,2.12,0,-side*.31);
      part(shade,x+side*1.36,2.32,z,.055,.22,2.12);
    }
    part('wood',x,.97,z+.25,2.33,.15,.68);
    crate(x-.66,z+.25,.55,0,1.04);
    crate(x+.33,z+.24,.64,0,1.04);
  }
  stall(-440,-54,'linen');
  stall(-426,-55,'ochre');
  stall(-415,-48,'linen');
  for(const [x,z,size,yaw] of [[-378,174,1.04,.2],[-378,175.35,1.17,.2],
    [-380,177,.9,-.1],[-393,170,1.12,.58],[-394,171.3,.95,.8],[-390,165,.86,.13]]){
    crate(x,z,size,yaw);
  }
  crate(-378,175.35,.69,.24,1.17);

  for(const [id,matrices] of instances){
    const mesh=new THREE.InstancedMesh(box,materials.get(id),matrices.length);
    matrices.forEach((matrix,index)=>mesh.setMatrixAt(index,matrix));
    mesh.castShadow=true;mesh.receiveShadow=true;mesh.computeBoundingSphere();
    group.add(mesh);
  }
  const hull=new THREE.Shape();
  hull.moveTo(-4,0);hull.quadraticCurveTo(-1.4,-1.25,2.4,-.94);
  hull.quadraticCurveTo(3.5,-.57,4,0);hull.quadraticCurveTo(3.5,.57,2.4,.94);
  hull.quadraticCurveTo(-1.4,1.25,-4,0);
  const hullGeo=new THREE.ExtrudeGeometry(hull,{depth:.43,bevelEnabled:true,
    bevelThickness:.07,bevelSize:.07,bevelSegments:1,curveSegments:7});
  hullGeo.rotateX(-Math.PI/2);
  const boat=new THREE.Group();
  const addBoat=(geometry,material,x=0,y=0,z=0)=>{
    const mesh=new THREE.Mesh(geometry,materials.get(material));
    mesh.position.set(x,y,z);boat.add(mesh);
  };
  addBoat(hullGeo,'wood');
  addBoat(box,'straps',.2,.53,0);boat.children.at(-1).scale.set(3.8,.16,1.29);
  addBoat(box,'linen',-.67,.76,0);boat.children.at(-1).scale.set(1.55,.32,1.1);
  const mast=new THREE.CylinderGeometry(.058,.08,3.15,7);
  addBoat(mast,'wood',.46,1.98,0);
  boat.rotation.y=.61;
  boat.position.set(-416,KEYNLOCK_WATER_LEVEL-.07,174);
  group.add(boat);

  return {group,update(time){
    if(!group.visible)return;
    boat.position.y=KEYNLOCK_WATER_LEVEL-.07+Math.sin(time*.0016)*.052;
    boat.rotation.z=Math.sin(time*.0011)*.029;
  },dispose(){
    group.removeFromParent();
    for(const mesh of group.children)if(mesh.isInstancedMesh)mesh.dispose();
    group.clear();
    for(const material of materials.values())material.dispose();
    box.dispose();hullGeo.dispose();mast.dispose();
  }};
}
