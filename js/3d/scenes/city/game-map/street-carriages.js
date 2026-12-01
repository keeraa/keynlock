import {GLTFLoader} from '../vendor/loaders/GLTFLoader.js';
import {mergeGeometries} from '../vendor/utils/BufferGeometryUtils.js';
import {clone} from '../vendor/utils/SkeletonUtils.js';
import {carriagePoint,carriageRoutes} from './carriage-routes.js';
import {fadeMapSurface} from './horizon.js';
import {overviewThreshold} from './baked-city-life.js';

// SIKISI animal-white-horse v2, Quaternius (CC0-1.0).
const horseURL=new URL('../assets/map/white-horse.glb',import.meta.url);
const bakedHorseURL=new URL('../assets/game-map-life-lod/white-horse-far.glb',import.meta.url);
const horseLead=3.05;
const rearAxle=-.92,frontAxle=.84;

function carriageBody(T,paint){
  const pieces=[
    [0,.69,-.18,1.50,.19,2.66,'#573f2e'],
    [0,1.26,-.44,1.44,1.02,1.89,paint],
    [0,1.27,.91,1.26,.17,.54,'#634735'],
    [0,1.99,-.43,1.61,.18,2.11,'#3e3b36'],
    [0,1.78,-.43,1.33,.26,1.87,'#403a34'],
    [0,2.09,-.43,1.37,.10,1.91,'#4b4338'],
    [0,1.59,.88,.29,.49,.24,'#514e64'],
    [0,1.94,.90,.21,.25,.21,'#c29874'],
    [0,2.06,.9,.26,.075,.27,'#493d32'],
    [0,1.59,-1.396,.64,.40,.055,'#57574d'],
  ];
  for(const side of [-1,1])pieces.push(
    [side*.724,1.55,-.44,.065,.42,.74,'#463a30'],
    [side*.761,1.55,-.43,.026,.32,.60,'#546160'],
    [side*.78,1.55,-.44,.031,.32,.035,'#b19767'],
    [side*.724,1.03,-.43,.063,.048,1.58,'#b19767'],
    [side*.76,1.41,.50,.147,.30,.143,'#534336'],
    [side*.76,1.45,.58,.10,.16,.045,'#d6ad6e'],
  );
  const geometries=pieces.map(([x,y,z,w,h,d,tone])=>{
    const part=new T.BoxGeometry(w,h,d).translate(x,y,z);
    const {r,g,b}=new T.Color(tone),colors=new Float32Array(part.attributes.position.count*3);
    for(let i=0;i<colors.length;i+=3)colors.set([r,g,b],i);
    part.setAttribute('color',new T.BufferAttribute(colors,3));
    return part;
  });
  const body=mergeGeometries(geometries);
  for(const geometry of geometries)geometry.dispose();
  return body;
}

function wheelGeometry(T){
  const pieces=[new T.TorusGeometry(.89,.11,4,16).rotateY(Math.PI/2),
    new T.CylinderGeometry(.23,.23,.37,8).rotateZ(Math.PI/2)];
  for(let i=0;i<4;i++)pieces.push(new T.BoxGeometry(.11,.88*2,.10).rotateX(i*Math.PI/4));
  const wheel=mergeGeometries(pieces);
  for(const piece of pieces)piece.dispose();
  return wheel;
}

function disposeHorse(model){
  const geometries=new Set(),materials=new Set(),textures=new Set(),images=new Set();
  model.traverse(mesh=>{
    if(!mesh.isMesh)return;
    geometries.add(mesh.geometry);
    for(const material of [].concat(mesh.material)){
      materials.add(material);
      for(const value of Object.values(material))if(value?.isTexture)textures.add(value);
    }
  });
  for(const texture of textures)if(texture.image?.close)images.add(texture.image);
  for(const resource of [...geometries,...materials,...textures])resource.dispose();
  for(const image of images)image.close();
}

export function createStreetCarriages(T,scene,surfaceHeight,cityLife,invalidate){
  const root=new T.Group(),fleet=[];
  const useOverview=overviewThreshold(7,15,20);
  let overview=true;
  root.name='Кареты';
  root.userData.reflectionMotion=true;
  scene.add(root);
  const colors=['#465d52','#764b42','#535b70'];
  const bodies=colors.map(color=>carriageBody(T,color));
  const wheel=wheelGeometry(T),shaft=new T.BoxGeometry(.064,.065,1);
  const paint=new T.MeshLambertMaterial({vertexColors:true});
  const timber=new T.MeshLambertMaterial({color:'#614936'});
  fadeMapSurface(T,paint);
  fadeMapSurface(T,timber);
  for(const [index,route] of carriageRoutes.entries())for(let i=0;i<route.count;i++){
    const trip=new T.Group(),chassis=new T.Group(),team=new T.Group();
    trip.name=`Карета ${fleet.length+1}`;
    trip.visible=false;
    trip.add(chassis,team);
    root.add(trip);
    const bodyStyle=(index+i)%bodies.length;
    const body=new T.Mesh(bodies[bodyStyle],paint);
    body.receiveShadow=true;
    chassis.add(body);
    const wheels=[];
    for(const [z,radius] of [[rearAxle,.64],[frontAxle,.49]])for(const side of [-1,1]){
      const mesh=new T.Mesh(wheel,timber);
      mesh.position.set(side*.83,radius,z);
      mesh.scale.setScalar(radius);
      mesh.receiveShadow=true;
      chassis.add(mesh);
      wheels.push({mesh,radius});
    }
    const shafts=[-1,1].map(()=>{
      const mesh=new T.Mesh(shaft,timber);
      trip.add(mesh);
      return mesh;
    });
    fleet.push({trip,chassis,team,body,bodyStyle,wheels,shafts,route,
      speed:2.25+index*.14,offset:route.length*(i+.16+index*.13)/route.count});
  }

  const horseAssets=[];
  let distantBody,distantWheel,bakedMaterial,disposed=false;
  function setVariant(carriage){
    const {body,bodyStyle,wheels,nearHorse,farHorse}=carriage;
    const baked=overview&&distantBody;
    body.geometry=baked?distantBody[bodyStyle]:bodies[bodyStyle];
    body.material=baked?bakedMaterial:paint;
    body.name=baked?'Кузов BakeDown':'Кузов кареты';
    for(const {mesh} of wheels){
      mesh.geometry=baked?distantWheel:wheel;
      mesh.material=baked?bakedMaterial:timber;
    }
    carriage.horse=overview&&farHorse?farHorse:nearHorse;
    if(nearHorse)nearHorse.model.visible=carriage.horse===nearHorse;
    if(farHorse)farHorse.model.visible=carriage.horse===farHorse;
  }

  function attachHorse(model,walk,scale,offset,key){
    horseAssets.push(model);
    const materials=new Set();
    model.traverse(mesh=>{
      if(!mesh.isMesh)return;
      mesh.receiveShadow=true;
      for(const material of [].concat(mesh.material))materials.add(material);
    });
    for(const material of materials)fadeMapSurface(T,material);
    for(const carriage of fleet){
      const animal=clone(model);
      animal.name=key==='farHorse'?'Лошадь BakeDown':'Лошадь';
      animal.scale.setScalar(scale);
      animal.position.copy(offset);
      carriage.team.add(animal);
      const mixer=new T.AnimationMixer(animal);
      if(walk){
        mixer.clipAction(walk).play().setEffectiveTimeScale(carriage.speed/1.75);
        mixer.update(carriage.offset/carriage.speed%walk.duration);
      }
      carriage[key]={model:animal,mixer,lastUpdate:0};
      setVariant(carriage);
    }
  }

  const loader=new GLTFLoader();
  async function loadHorses(){
    try{
      const {scene:model,animations}=await loader.loadAsync(horseURL.href);
      if(disposed){disposeHorse(model);return;}
      const walk=T.AnimationClip.findByName(animations,'Walk');
      const bounds=new T.Box3().setFromObject(model,true);
      const size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3());
      const scale=2.10/size.y,offset=new T.Vector3(-center.x,-bounds.min.y,-center.z).multiplyScalar(scale);
      attachHorse(model,walk,scale,offset,'nearHorse');

      const library=await cityLife;
      if(disposed||!library)return;
      const body=colors.map((_,i)=>library.surface('carriage-'+i));
      const wheel=library.surface('wheel');
      if(body.every(Boolean)&&wheel){
        distantBody=body.map(({mesh})=>mesh.geometry);
        distantWheel=wheel.mesh.geometry;
        bakedMaterial=wheel.material.clone();
        fadeMapSurface(T,bakedMaterial);
        for(const carriage of fleet)setVariant(carriage);
        invalidate();
      }

      const {scene:far}=await loader.loadAsync(bakedHorseURL.href);
      if(disposed){disposeHorse(far);return;}
      const rebinds=walk?.tracks.every(track=>far.getObjectByName(T.PropertyBinding.parseTrackName(track.name).nodeName));
      if(rebinds){
        attachHorse(far,walk,scale,offset,'farHorse');
        invalidate();
      }else{
        disposeHorse(far);
      }
    }catch(error){
      console.warn('City carriage horse could not load',error);
    }
  }
  void loadHorses();

  const sphere=new T.Sphere(new T.Vector3(),5),start=new T.Vector3(),end=new T.Vector3(),axis=new T.Vector3(0,0,1);
  function update(time,frustum){
    for(const carriage of fleet){
      const {trip,chassis,team,wheels,shafts,route,horse,speed,offset}=carriage;
      if(!horse)continue;
      const distance=offset+time*speed;
      const base=carriagePoint(route,distance),horsePoint=carriagePoint(route,distance+horseLead);
      const front=carriagePoint(route,distance+frontAxle),rear=carriagePoint(route,distance+rearAxle);
      const frontY=surfaceHeight(front.x,front.z),rearY=surfaceHeight(rear.x,rear.z);
      chassis.position.set(base.x,(frontY+rearY)/2,base.z);
      sphere.center.copy(chassis.position);
      trip.visible=!frustum||frustum.intersectsSphere(sphere);
      if(!trip.visible)continue;
      chassis.rotation.set(-Math.atan2(frontY-rearY,frontAxle-rearAxle),
        Math.atan2(front.x-rear.x,front.z-rear.z),0,'YXZ');
      team.position.set(horsePoint.x,surfaceHeight(horsePoint.x,horsePoint.z),horsePoint.z);
      team.rotation.y=Math.atan2(horsePoint.dx,horsePoint.dz);
      chassis.updateMatrix();
      team.updateMatrix();
      for(const [i,mesh] of shafts.entries()){
        const side=i===0?-1:1;
        start.set(side*.52,.72,1.08).applyMatrix4(chassis.matrix);
        end.set(side*.42,.89,-.57).applyMatrix4(team.matrix);
        mesh.position.copy(start).lerp(end,.5);
        end.sub(start);
        mesh.scale.z=end.length();
        mesh.quaternion.setFromUnitVectors(axis,end.normalize());
      }
      for(const {mesh,radius} of wheels)mesh.rotation.x=(distance/radius)%(2*Math.PI);
      horse.mixer.update(time-horse.lastUpdate);
      horse.lastUpdate=time;
    }
    root.updateMatrixWorld();
  }

  return {update,setView(pixels){
    const next=useOverview(pixels);
    if(next===overview)return false;
    overview=next;
    for(const carriage of fleet)setVariant(carriage);
    return true;
  },dispose(){
    disposed=true;
    root.removeFromParent();
    for(const {nearHorse,farHorse} of fleet)for(const rig of [nearHorse,farHorse]){
      if(!rig)continue;
      rig.mixer.stopAllAction();
      rig.mixer.uncacheRoot(rig.model);
      rig.model.traverse(mesh=>mesh.skeleton?.dispose());
    }
    for(const horse of horseAssets)disposeHorse(horse);
    for(const geometry of [...bodies,wheel,shaft])geometry.dispose();
    paint.dispose();timber.dispose();bakedMaterial?.dispose();
  }};
}
