import {pathLength,pointOnPath} from '../js/street/road-geometry.js';
import {fadeMapSurface} from './horizon.js';
import {bridgeMarketStreet,squares} from './places.js';

export function createStreetLife(T,scene,surfaceHeight){
  const market=squares.find(({id})=>id==='oldSquare').center;
  const theater=squares.find(({id})=>id==='theater').center;
  const groups=[
    {path:[[market[0]-19,market[1]+2],[market[0]-9,market[1]+3],
      [market[0]+2,market[1]+1],[market[0]+17,market[1]+2],...bridgeMarketStreet.path],count:9,speed:1.32},
    {path:[[theater[0]-22,theater[1]-4],[theater[0]-8,theater[1]+4],
      [theater[0]+5,theater[1]+3],[theater[0]+22,theater[1]-5]],count:5,speed:1.12},
  ];
  const root=new T.Group();
  root.name='Горожане у рынка и театра';
  scene.add(root);
  const coat=new T.CylinderGeometry(.164,.23,.82,6);
  const head=new T.IcosahedronGeometry(.118,0);
  const leg=new T.BoxGeometry(.116,.49,.125);
  const material=new T.MeshLambertMaterial();
  fadeMapSurface(T,material);
  const palette=['#494e5c','#845845','#516a61','#776772','#a17d54','#616048'];
  const complexion=['#cfa986','#b48667','#d9ba9c'];
  const color=new T.Color(),dummy=new T.Object3D();
  const batches=groups.map(({path,count,speed},groupIndex)=>{
    const coats=new T.InstancedMesh(coat,material,count),heads=new T.InstancedMesh(head,material,count);
    const legs=new T.InstancedMesh(leg,material,count*2);
    const box=new T.Box3();
    for(const [x,z] of path)box.expandByPoint(new T.Vector3(x,surfaceHeight(x,z)+.8,z));
    const bounds=box.getBoundingSphere(new T.Sphere());
    bounds.radius+=3;
    for(const mesh of [coats,heads,legs]){
      mesh.boundingSphere=bounds;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      root.add(mesh);
    }
    for(let i=0;i<count;i++){
      coats.setColorAt(i,color.set(palette[(i+groupIndex*2)%palette.length]));
      heads.setColorAt(i,color.set(complexion[i%complexion.length]));
      legs.setColorAt(i*2,color.set('#4d463d'));
      legs.setColorAt(i*2+1,color);
    }
    return {path,count,speed,length:pathLength(path),bounds,coats,heads,legs};
  });
  function update(time,frustum){
    for(const {path,count,speed,length,bounds,coats,heads,legs} of batches){
      if(frustum&&!frustum.intersectsSphere(bounds))continue;
      for(let i=0;i<count;i++){
        const progress=(time*speed+length*2*(i+.5)/count)%(length*2),forward=progress<length;
        const {x,z,tangent:[dx,dz]}=pointOnPath(path,forward?progress:2*length-progress);
        const side=(i%2===0?1:-1)*(.32+(i%3)*.13);
        const px=x-dz*side,pz=z+dx*side,base=surfaceHeight(px,pz),stride=time*8.6+i*1.42;
        dummy.rotation.set(0,Math.atan2(dx,dz)+(forward?0:Math.PI),0);
        const height=.85+(i%4)*.066,bob=Math.abs(Math.sin(stride))*.048;
        dummy.scale.set(1,height,1);
        dummy.position.set(px,base+.88*height+bob,pz);
        dummy.updateMatrix();
        coats.setMatrixAt(i,dummy.matrix);
        dummy.position.y=base+1.41*height+bob;
        dummy.updateMatrix();
        heads.setMatrixAt(i,dummy.matrix);
        for(const sign of [-1,1]){
          const reach=Math.sin(stride)*sign*.156;
          dummy.position.set(px-dz*sign*.089+dx*reach,base+.254*height+Math.max(0,reach)*.39,pz+dx*sign*.089+dz*reach);
          dummy.updateMatrix();
          legs.setMatrixAt(i*2+Number(sign>0),dummy.matrix);
        }
      }
      for(const mesh of [coats,heads,legs])mesh.instanceMatrix.needsUpdate=true;
    }
  }
  update(0);
  return {update,dispose(){
    root.removeFromParent();
    for(const mesh of root.children)mesh.dispose();
    coat.dispose();head.dispose();leg.dispose();material.dispose();
  }};
}
