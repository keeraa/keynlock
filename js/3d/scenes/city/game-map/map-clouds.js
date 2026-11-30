import {atmosphereLayer} from './atmosphere.js';
import {createMapCloudMaterial} from './map-cloud-material.js';
import {seeded} from './plan.js';

const columns=7,rows=6,cloudLimit=columns*rows,shapeCount=5;
const random=seeded(29381);
const lanes=Array.from({length:cloudLimit},(_,index)=>{
  // Visit all rows and columns as the slider goes up, with variation inside each cell.
  const cell=(index*13+18)%cloudLimit;
  const shape=index%shapeCount;
  const size=.76+random()*.52;
  return {
    shape,x:(cell%columns-3)*197+(random()-.5)*167,
    z:Math.floor(cell/columns)*206-550+(random()-.5)*175,
    width:[145,165,102,171,125][shape]*size,depth:[109,69,104,70,90][shape]*size,
    height:[52,30,60,24,48][shape]*size,lift:[19,61,3,91,33][shape]+random()*23,
  };
});

export function createMapClouds(T,scene,sun){
  const clouds=new T.Group();
  clouds.name='Облака над городом';
  clouds.visible=false;
  scene.add(clouds);
  const geometry=new T.BoxGeometry(1,1,1),shapes=[],layers=[];
  let settings,night=false,distance=0,weatherTime=0,opacity=1,viewOpacity=1;

  function createShape(index){
    const shape=createMapCloudMaterial(T,index);
    shape.setLight(sun.position,night);
    return shape;
  }

  function createLayer(index){
    const {shape:shapeIndex,x,z,width,depth,height,lift}=lanes[index];
    const shape=shapes[shapeIndex]??(shapes[shapeIndex]=createShape(shapeIndex));
    const mesh=new T.Mesh(geometry,shape.material);
    const deformation=new T.Vector3();
    mesh.scale.set(width,height,depth);
    mesh.layers.set(atmosphereLayer);
    mesh.renderOrder=3+Math.round(lift);
    mesh.onBeforeRender=(_renderer,_scene,view)=>{
      const {uniforms}=shape.material;
      uniforms.worldInverse.value.copy(mesh.matrixWorld).invert();
      uniforms.extinction.value=mesh.userData.extinction;
      uniforms.cloudShape.value.copy(deformation);
      uniforms.cloudOpacity.value=opacity*viewOpacity;
      const coverage=width/(view.right-view.left);
      uniforms.sampleCount.value=coverage<.12?20:coverage<.34?32:44;
      shape.material.uniformsNeedUpdate=true;
    };
    clouds.add(mesh);
    return {mesh,x,z,lift,deformation};
  }

  function update(dt=0){
    if(!settings?.cloudsEnabled||opacity<=0)return;
    distance+=dt*settings.cloudWind*.105;
    weatherTime+=dt*(.085+settings.cloudWind*.00065);
    if(!clouds.visible)return;
    for(const [i,{mesh,x,z,lift,deformation}] of layers.entries()){
      const travel=distance*(.86+lift*.0032);
      const nextX=T.MathUtils.euclideanModulo(x+travel+790,1580)-790;
      const edgeFade=1-T.MathUtils.smoothstep(Math.abs(nextX),610,790);
      mesh.visible=i<settings.cloudCount&&edgeFade>.005;
      if(!mesh.visible)continue;
      mesh.position.set(nextX,settings.cloudHeight+lift,z+Math.sin(distance*.004+i)*17);
      mesh.updateMatrixWorld();
      const phase=weatherTime*(.94+i%4*.075)+i*2.39996;
      const presence=1-.83*T.MathUtils.smoothstep(Math.sin(phase),.28,1);
      deformation.set(.22*Math.sin(phase*.78),.29*Math.sin(phase*1.23+.8),.20*Math.cos(phase*1.06));
      mesh.userData.extinction=edgeFade*presence*(night?1.54:3.32)*(lift>62?.57:1);
    }
  }
  function setNight(value){
    night=value;
    for(const shape of shapes)shape.setLight(sun.position,night);
  }

  return {
    configure(next){
      const cloudCount=Math.min(cloudLimit,next.cloudCount);
      settings={...next,cloudCount};
      opacity=1-(next.cloudTransparency??0)/100;
      clouds.visible=next.cloudsEnabled&&opacity>0&&viewOpacity>0;
      if(!next.cloudsEnabled||opacity<=0)return;
      while(layers.length<cloudCount)layers.push(createLayer(layers.length));
      update();
    },
    setViewOpacity(value){
      viewOpacity=value;
      clouds.visible=Boolean(settings?.cloudsEnabled&&opacity>0&&value>0);
    },
    update,setNight,
    dispose(){clouds.removeFromParent();clouds.clear();geometry.dispose();for(const shape of shapes)shape.dispose();},
  };
}
