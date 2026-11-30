import * as T from '../vendor/three.js';
import {WIDTH,DEPTH,toWorld} from './plan.js';
import {createMapTerrain,groundHeight,mapTerrainLayer} from './terrain.js';
import {createCityBuildings} from './architecture.js';
import {mapBackground,nightMapBackground,setMapHorizon} from './horizon.js';
import {createRiverTraffic} from './river-traffic.js';
import {createCrossings} from './bridges.js';
import {atmosphereLayer,createCityAtmosphere} from './atmosphere.js';
import {createMapVegetation} from './vegetation.js';
import {createStreetLife} from './street-life.js';

export function createCityMapScene(canvas,onStats){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.6));
  renderer.setClearColor(mapBackground);
  renderer.outputColorSpace=T.SRGBColorSpace;
  // Reflections render recursively. Reset once per displayed frame, not per pass.
  renderer.info.autoReset=false;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  renderer.shadowMap.autoUpdate=false;
  renderer.shadowMap.needsUpdate=true;
  const scene=new T.Scene();
  scene.matrixWorldAutoUpdate=false;
  const air=new T.Fog('#a3b9c7',920,2620);
  scene.fog=air;
  let night=false;
  const ambient=new T.HemisphereLight('#e3edf1','#92968f',1.39);
  scene.add(ambient);
  const sun=new T.DirectionalLight('#ffe3bf',2.32);
  sun.position.set(-560,475,-230);
  sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-670,right:670,top:490,bottom:-490,near:25,far:1550});
  sun.shadow.normalBias=.26;
  sun.shadow.bias=-.0002;
  scene.add(sun);

  const camera=new T.OrthographicCamera(-1,1,1,-1,1,2600);
  camera.layers.enable(atmosphereLayer);
  camera.layers.enable(mapTerrainLayer);
  const probe=new T.Vector3();
  const focus=new T.Vector3(0,16,0);
  const initialYaw=T.MathUtils.degToRad(-33);
  const initialElevation=T.MathUtils.degToRad(36);
  const framingWidth=WIDTH+54;
  const framingHeight=DEPTH*Math.sin(T.MathUtils.degToRad(52))+111*Math.cos(T.MathUtils.degToRad(52))+47;
  const frustum=new T.Frustum(),projectionView=new T.Matrix4();
  let yaw=initialYaw,elevation=initialElevation;
  let frame=0,state=null,topDown=false,sizeX=0,sizeY=0,lastDraw=-Infinity;
  let projectionDirty=true,worldDirty=true;
  let animationTime=0,sampleStart=0,renderedFrames=0,triangleSum=0;
  function invalidateScene(){
    renderer.shadowMap.needsUpdate=true;
    worldDirty=true;
    schedule();
  }
  const crossings=createCrossings(T,scene);
  const buildings=createCityBuildings(T,scene,invalidateScene,crossings.lamps);
  const terrain=createMapTerrain(T,scene,buildings,crossings.deckMaterial);
  const vegetation=createMapVegetation(T,scene,buildings,terrain.surfaceHeight,invalidateScene);
  const traffic=createRiverTraffic(T,scene,terrain.invalidateReflection);
  const streetLife=createStreetLife(T,scene,terrain.surfaceHeight);
  const atmosphere=createCityAtmosphere(T,scene);
  function orient(){
    const pitch=topDown?Math.PI/2-.00001:elevation;
    const radius=1250,distance=radius*Math.cos(pitch);
    const sine=Math.sin(yaw),cosine=Math.cos(yaw);
    camera.position.set(distance*sine,focus.y+radius*Math.sin(pitch),distance*cosine);
    camera.lookAt(focus);
    camera.updateMatrixWorld();
    projectionDirty=true;
  }
  orient();

  function projectPoint(world){
    probe.copy(world).applyMatrix4(camera.matrixWorldInverse);
    return {x:50+probe.x*100/framingWidth,y:50-probe.y*100/framingHeight};
  }

  function draw(time){
    frame=0;
    if(!state||document.hidden)return;
    if(projectionDirty){
      const {viewWidth,viewHeight,width,height,left,top}=state;
      if(sizeX!==viewWidth||sizeY!==viewHeight){
        sizeX=viewWidth;sizeY=viewHeight;
        renderer.setSize(sizeX,sizeY,false);
      }
      camera.left=framingWidth*(-.5-left/width);
      camera.right=framingWidth*(-.5+(viewWidth-left)/width);
      camera.top=framingHeight*(.5+top/height);
      camera.bottom=framingHeight*(.5-(viewHeight-top)/height);
      camera.updateProjectionMatrix();
      const openingWidth=Math.min(viewWidth,viewHeight*framingWidth/framingHeight);
      const zoom=width/openingWidth;
      // Keep the near shore clear while the far skyline falls into cooler air.
      const slope=topDown?0:Math.min(1,Math.cos(elevation)/Math.cos(initialElevation));
      air.near=(night?995:920)+720*(1-slope);
      air.far=air.near+(night?2150:1700)*Math.pow(zoom,.32);
      frustum.setFromProjectionMatrix(projectionView.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      buildings.setSpatial(camera.right-camera.left<740||camera.top-camera.bottom<385);
      vegetation.setDetail(width/framingWidth>=1.75);
      terrain.prepare(camera);
      projectionDirty=false;
    }
    if(worldDirty){
      scene.updateMatrixWorld();
      terrain.invalidateReflection();
      worldDirty=false;
    }
    const dt=Number.isFinite(lastDraw)?Math.min(.14,(time-lastDraw)*.001):0;
    animationTime+=dt;
    traffic.update(animationTime,dt);
    terrain.update(animationTime*1000,traffic.hasReflection(frustum));
    atmosphere.update(animationTime,dt,frustum);
    streetLife.update(animationTime,frustum);
    renderer.info.reset();
    renderer.render(scene,camera);
    if(!renderedFrames)sampleStart=time;
    renderedFrames++;
    triangleSum+=renderer.info.render.triangles;
    if(time-sampleStart>=500){
      onStats?.({fps:Math.round((renderedFrames-1)*1000/(time-sampleStart)),
        triangles:Math.round(triangleSum/renderedFrames)});
      renderedFrames=0;
      triangleSum=0;
    }
    lastDraw=time;
    schedule();
  }
  function schedule(){
    if(!frame&&state&&!document.hidden)frame=requestAnimationFrame(draw);
  }
  function resetTiming(){
    lastDraw=-Infinity;
    renderedFrames=0;
    triangleSum=0;
  }
  function visibilityChanged(){
    resetTiming();
    if(!document.hidden)terrain.invalidateReflection();
    schedule();
  }
  function contextRestored(){
    renderer.shadowMap.needsUpdate=true;
    terrain.invalidateReflection();
    resetTiming();
    schedule();
  }
  document.addEventListener('visibilitychange',visibilityChanged);
  canvas.addEventListener('webglcontextrestored',contextRestored);
  return {
    setViewport(next){
      if(next&&state&&Object.keys(next).every(key=>next[key]===state[key]))return;
      if(next&&!state)terrain.invalidateReflection();
      if(!next)resetTiming();
      projectionDirty=true;
      state=next;schedule();
    },
    get aspect(){return framingWidth/framingHeight;},
    setTopDown(value){topDown=value;orient();schedule();},
    setNight(value){
      night=value;
      projectionDirty=true;
      air.color.set(value?'#425872':'#a3b9c7');
      const background=value?nightMapBackground:mapBackground;
      renderer.setClearColor(background);
      setMapHorizon(scene,background);
      ambient.color.set(value?'#a5bdf2':'#e3edf1');
      ambient.groundColor.set(value?'#695b76':'#92968f');
      ambient.intensity=value?1.13:1.39;
      sun.color.set(value?'#a3bae7':'#ffe3bf');
      sun.intensity=value?.72:2.32;
      buildings.setNight(value);
      terrain.setNight(value,background);
      atmosphere.setNight(value);
      schedule();
    },
    resetView(){yaw=initialYaw;elevation=initialElevation;topDown=false;orient();schedule();},
    rotate(horizontal,vertical){
      yaw=T.MathUtils.euclideanModulo(yaw+horizontal,Math.PI*2);
      if(!topDown)elevation=T.MathUtils.clamp(elevation+vertical,.29,1.54);
      orient();
      schedule();
    },
    groundAt(u,v){
      const origin=new T.Vector3((u-.5)*framingWidth,(.5-v)*framingHeight,0).applyMatrix4(camera.matrixWorld);
      camera.getWorldDirection(probe);
      const point=new T.Vector3();
      function atHeight(y){
        return point.copy(origin).addScaledVector(probe,(y-origin.y)/probe.y);
      }
      // Find the first intersection when a shallow view crosses a hillside.
      let high=112,low=-2;
      for(let y=high-6;y>=-2;y-=6){
        atHeight(y);
        if(y<=terrain.surfaceHeight(point.x,point.z)){low=y;break;}
        high=y;
      }
      for(let i=0;i<8;i++){
        const y=(high+low)/2;
        atHeight(y);
        if(y>terrain.surfaceHeight(point.x,point.z))high=y;
        else low=y;
      }
      atHeight((high+low)/2);
      return point;
    },
    projectPoint,
    project(u,v,kind){
      const [x,z]=toWorld([u,v]);
      const y=kind==='district'?groundHeight(x,z)+15:buildings.anchorHeight(x,z);
      return projectPoint(probe.set(x,y,z));
    },
    dispose(){
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange',visibilityChanged);
      canvas.removeEventListener('webglcontextrestored',contextRestored);
      atmosphere.dispose();vegetation.dispose();buildings.dispose();crossings.dispose();
      terrain.dispose();traffic.dispose();streetLife.dispose();renderer.dispose();
    },
  };
}

export {districts} from './plan.js';
