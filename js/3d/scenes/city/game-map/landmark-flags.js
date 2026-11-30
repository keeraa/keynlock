import {fadeMapSurface} from './horizon.js';

const flagUrl=new URL('../../../../../assets/branding/keynlock-flag.png',import.meta.url);
const widths={palace:19,tower:13};

export function createLandmarkFlags(T,scene,mounts){
  const root=new T.Group();
  root.name='Флаги Кийенлока';
  root.userData.reflectionMotion=true;
  scene.add(root);

  const map=new T.TextureLoader().load(flagUrl.href);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  // The illustration includes a cream paper border outside the flag.
  map.offset.set(28/1536,33/1024);
  map.repeat.set(1480/1536,963/1024);
  const fabric=new T.MeshLambertMaterial({map,side:T.DoubleSide});
  const iron=new T.MeshLambertMaterial({color:'#574538'});
  const brass=new T.MeshLambertMaterial({color:'#ba8745'});
  for(const material of [fabric,iron,brass])fadeMapSurface(T,material);

  const mast=new T.CylinderGeometry(.10,.17,1,8),finial=new T.SphereGeometry(.26,8,5);
  const flags=mounts.map(({site,position},index)=>{
    const width=widths[site],height=width*963/1480;
    const group=new T.Group();
    group.name=site==='palace'?'Флаг над дворцом':'Флаг на Высокой башне';
    group.position.copy(position);
    group.rotation.y=-.30;
    const lower=width*.45,top=lower+height+.65;
    const pole=new T.Mesh(mast,iron);
    pole.scale.y=top+.46;
    pole.position.y=(top-.46)/2;
    group.add(pole);
    const cap=new T.Mesh(finial,brass);
    cap.position.y=top;
    group.add(cap);

    const geometry=new T.PlaneGeometry(width,height,12,5).translate(width/2+.04,lower+height/2,0);
    const points=geometry.attributes.position;
    points.setUsage(T.DynamicDrawUsage);
    geometry.computeBoundingSphere();
    geometry.boundingSphere.radius+=width*.16;
    const flag=new T.Mesh(geometry,fabric);
    flag.name='Полотнище';
    flag.receiveShadow=true;
    group.add(flag);
    root.add(group);
    return {geometry,points,initialY:Array.from({length:points.count},(_,i)=>points.getY(i)),width,phase:index*.85};
  });

  function update(time){
    for(const {geometry,points,initialY,width,phase} of flags){
      for(let i=0;i<points.count;i++){
        const u=(points.getX(i)-.04)/width;
        const wave=7.4*u-time*2.7+phase;
        const ripple=Math.sin(wave)*.065+Math.sin(wave*1.7+initialY[i]*.17)*.018;
        points.setY(i,initialY[i]-width*u*u*(.038+.018*Math.sin(wave)));
        points.setZ(i,width*u*ripple);
      }
      points.needsUpdate=true;
      geometry.computeVertexNormals();
    }
  }

  update(0);
  return {update,dispose(){
    root.removeFromParent();
    for(const {geometry} of flags)geometry.dispose();
    mast.dispose();finial.dispose();map.dispose();fabric.dispose();iron.dispose();brass.dispose();
  }};
}
