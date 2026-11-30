// @ts-check
import * as T from '../vendor/three.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
import {createDevHud} from './vendor/dev-hud.js';
import {VESSELS} from './models.js';
import {createVesselLOD} from './lod.js';
import {preloadShipyardTextures,onShipyardTextureLoaded} from './textures.js';

const $=id=>document.getElementById(id);
const roman=['I','II','III','IV','V'];
function icon(id){
  const hull='<path d="M3 24h43l-7 7H12Z" fill="currentColor" opacity=".7"/><path d="M2 34q5-3 10 0t10 0t10 0t15 0" fill="none" stroke="currentColor" opacity=".4"/>';
  const tops={skiff:'<path d="m14 19 23 12m-20-8 2-2" stroke="currentColor" stroke-width="2"/>',ferry:'<path d="M11 24V12h29v12M9 12q17-9 33 0" fill="none" stroke="currentColor" stroke-width="2"/>',schooner:'<path d="M26 24V2L10 19h15M35 23V8l9 12h-8" fill="currentColor" opacity=".75"/>',tug:'<path d="M10 24V14h12v10m5-1V6h6v17" fill="currentColor"/><circle cx="26" cy="26" r="7" fill="none" stroke="currentColor" stroke-width="2"/>',cutter:'<path d="M28 24V2L10 19h17m4-15 13 17H31" fill="currentColor" opacity=".7"/>'};
  return `<svg class="icon" viewBox="0 0 50 40" aria-hidden="true">${hull}${tops[id]}</svg>`;
}
for(const [i,v] of VESSELS.entries()){
  const b=document.createElement('button');b.className='vessel';b.dataset.id=v.id;b.type='button';b.setAttribute('aria-pressed','false');
  b.innerHTML=`<span class="num">0${i+1}</span>${icon(v.id)}<span><b>${v.name}</b><small>${v.type}</small></span><span class="arrow">↗</span>`;
  b.addEventListener('click',()=>select(v.id));$('vessels').append(b);
}
let renderer,scene,camera,controls,hud,water,shadow;
let selected='schooner',fleet=[],motion=true,rotation=false,elapsed=0,lastTime=0,view='perspective';
let needsRender=true,renderedFrames=0,animationTicks=0,loopRunning=false;
let preparing=false,selectionVersion=0,selectionQueue=Promise.resolve(),lodReadout='';
let lodOverride=new URLSearchParams(location.search).get('lod');
if(!['high','medium','low'].includes(lodOverride))lodOverride=null;
function invalidate(){
  needsRender=true;
  if(renderer&&!preparing&&!document.hidden&&!loopRunning){loopRunning=true;lastTime=0;renderer.setAnimationLoop(animate);}
}
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
if(reduced.matches){motion=false;$('motion').setAttribute('aria-pressed','false');}
const sceneResources=[];
async function init(){
  await preloadShipyardTextures();
  renderer=new T.WebGLRenderer({canvas:$('canvas'),antialias:true,alpha:false});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.28;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;
  scene=new T.Scene();scene.background=new T.Color('#e9ebe0');
  camera=new T.OrthographicCamera(-15,15,15,-15,.1,250);
  controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=.08;
  controls.minZoom=.5;controls.maxZoom=3.5;controls.maxPolarAngle=Math.PI*.48;controls.minPolarAngle=.05;
  controls.enablePan=false;controls.autoRotateSpeed=.5;
  const hemi=new T.HemisphereLight('#fbf1d3','#758b80',2.5);scene.add(hemi);
  const sun=new T.DirectionalLight('#fff1cb',3.6);sun.position.set(-14,28,18);sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-32,right:32,top:32,bottom:-32,near:1,far:100});sun.shadow.normalBias=.045;sun.shadow.bias=-.0002;scene.add(sun);
  const fill=new T.DirectionalLight('#a6cfca',.7);fill.position.set(10,8,-12);scene.add(fill);
  const floorGeo=new T.PlaneGeometry(1000,1000),floorMat=new T.ShadowMaterial({color:'#607361',opacity:.12});
  const floor=new T.Mesh(floorGeo,floorMat);floor.rotation.x=-Math.PI/2;floor.position.y=-.9;floor.receiveShadow=true;scene.add(floor);sceneResources.push(floorGeo,floorMat);
  const seaGeo=new T.CircleGeometry(1,128);seaGeo.rotateX(-Math.PI/2);
  const seaMat=new T.ShaderMaterial({uniforms:{time:{value:0},radius:{value:15},lightSea:{value:new T.Color('#99b6a0')},deepSea:{value:new T.Color('#688f83')}},vertexShader:`varying vec3 vPos;void main(){vPos=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`
    uniform float time;uniform float radius;uniform vec3 lightSea;uniform vec3 deepSea;varying vec3 vPos;
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    void main(){
      vec2 p=vPos.xz*radius;
      float d=length(vPos.xz);
      float bands=sin(p.x*1.8+p.y*2.4+sin(p.y*.8+time*.25)*.8-time*.65);
      float fine=sin(p.x*9.+p.y*12.+sin(p.y*2.-time*.3));
      float strokes=smoothstep(.91,1.,bands)*.16+smoothstep(.96,1.,fine)*.045;
      float edge=smoothstep(.70,1.,d);
      vec3 color=mix(deepSea,lightSea,.28+edge*.45+sin(p.x*.22+p.y*.4)*.09);
      color+=vec3(strokes)*(1.-edge*.5);
      color+=(hash(floor(p*180.))-.5)*.027;
      color=mix(color,lightSea,smoothstep(.97,1.,d)*.7);
      gl_FragColor=vec4(color,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`});
  water=new T.Mesh(seaGeo,seaMat);water.position.y=-.08;water.name='Вода';scene.add(water);sceneResources.push(seaGeo,seaMat);
  const baseGeo=new T.CylinderGeometry(1,1,.42,128),baseMat=new T.MeshStandardMaterial({color:'#afb9a0',roughness:1});
  const base=new T.Mesh(baseGeo,baseMat);base.position.y=-.33;base.name='Основание';base.receiveShadow=true;scene.add(base);sceneResources.push(baseGeo,baseMat);
  const shadowGeo=new T.CircleGeometry(1,96);shadowGeo.rotateX(-Math.PI/2);
  const shadowMat=new T.ShadowMaterial({color:'#29483d',opacity:.21});shadow=new T.Mesh(shadowGeo,shadowMat);shadow.position.y=-.065;shadow.receiveShadow=true;scene.add(shadow);sceneResources.push(shadowGeo,shadowMat);
  water.userData.base=base;
  hud=createDevHud({renderer,scene,budgetMs:16.7});
  const resize=new ResizeObserver(()=>{const r=$('canvas').getBoundingClientRect();renderer.setSize(r.width,r.height,false);frameCamera(false);});resize.observe($('canvas'));
  controls.addEventListener('start',()=>{view='custom';document.querySelectorAll('[data-view]').forEach(b=>{b.classList.remove('active');b.setAttribute('aria-pressed','false');});});
  // A camera orbit does not change world-space shadows.
  controls.addEventListener('change',invalidate);
  const stopTextureListener=onShipyardTextureLoaded(invalidate);
  window.addEventListener('pagehide',()=>{stopTextureListener();loopRunning=false;renderer.setAnimationLoop(null);resize.disconnect();controls.dispose();hud.dispose();for(const v of fleet)v.dispose();for(const r of sceneResources)r.dispose();renderer.dispose();},{once:true});
  document.addEventListener('visibilitychange',()=>{lastTime=0;if(document.hidden){loopRunning=false;renderer.setAnimationLoop(null);}else invalidate();});
  await select(new URLSearchParams(location.search).get('vessel')||'schooner');
  window.__keynlockShipyard={select,
    setLOD,
    setZoom(zoom){camera.zoom=T.MathUtils.clamp(zoom,controls.minZoom,controls.maxZoom);camera.updateProjectionMatrix();controls.update();invalidate();},
    getStats:()=>({revision:T.REVISION,selected,preparing,vessels:fleet.map(v=>v.data.id),lods:fleet.map(v=>({id:v.data.id,...v.getLODStats()})),calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,renderedFrames,animationTicks,loopRunning,preserveDrawingBuffer:renderer.getContext().getContextAttributes().preserveDrawingBuffer,motion,rotation})};
  invalidate();
}
function frameCamera(reset=true){
  invalidate();
  if(!camera)return;
  const r=$('canvas').getBoundingClientRect(),aspect=r.width/Math.max(1,r.height);
  const all=selected==='fleet',data=VESSELS.find(v=>v.id===selected)||VESSELS[2];
  const span=all?27:Math.max(data.length*.74,5.7);
  camera.left=-span*Math.max(aspect,1);camera.right=-camera.left;camera.top=span/Math.min(aspect,1);camera.bottom=-camera.top;
  camera.updateProjectionMatrix();
  if(reset){
    const target=all?new T.Vector3(0,1.4,0):new T.Vector3(0,data.id==='skiff'?.1:data.id==='ferry'?.8:data.id==='tug'?1:2.7,0);
    const directions={perspective:[.85,.69,1.1],side:[0,.25,1.5],bow:[1.5,.35,.001],top:[.001,1.7,.001]};
    const dir=directions[view]||directions.perspective;
    camera.position.copy(target).add(new T.Vector3(...dir).multiplyScalar(30));controls.target.copy(target);camera.zoom=1;camera.updateProjectionMatrix();controls.update();
  }
}
function select(id){
  if(id!=='fleet'&&!VESSELS.some(v=>v.id===id))id='schooner';
  const version=++selectionVersion;preparing=true;
  $('stageLoading').hidden=false;$('stage').setAttribute('aria-busy','true');
  if(renderer){loopRunning=false;renderer.setAnimationLoop(null);lastTime=0;}
  const task=selectionQueue.catch(()=>{}).then(async()=>{
    if(version!==selectionVersion)return;
    const next=[];
    try{
      // Let the loading state paint before preparing immutable levels.
      await new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));
      const data=id==='fleet'?VESSELS:VESSELS.filter(v=>v.id===id);
      const positions=[[-12,8],[0,10],[5,-5],[-10,-5],[13,9]];
      for(const [i,v] of data.entries()){
        if(version!==selectionVersion)return;
        const model=createVesselLOD(v.id);model.setOverride(lodOverride);next.push(model);
        if(id==='fleet'){model.group.position.set(positions[i][0],0,positions[i][1]);model.group.rotation.y=-.1;}
        await new Promise(resolve=>setTimeout(resolve,0));
      }
      if(version!==selectionVersion)return;
      // Keep shader compilation and buffer uploads out of camera/LOD interactions.
      for(const v of fleet)v.group.visible=false;
      for(const v of next)scene.add(v.group);
      const culled=[];
      try{
        for(const v of next){for(const level of v.group.children)level.visible=true;
          v.group.traverse(o=>{if(o.isMesh){culled.push([o,o.frustumCulled]);o.frustumCulled=false;}});}
        await renderer.compileAsync(scene,camera);
        const viewport=renderer.getViewport(new T.Vector4());
        try{
          // Default framebuffer uses exactly the same shader variants as the final view.
          renderer.setViewport(0,0,1,1);renderer.shadowMap.needsUpdate=true;renderer.render(scene,camera);
        }finally{renderer.setViewport(viewport);}
      }finally{
        for(const [mesh,value] of culled)mesh.frustumCulled=value;
        for(const v of next)for(const level of v.group.children)level.visible=level.userData.detail===v.getLODStats().level;
        for(const v of fleet)v.group.visible=true;
      }
      for(const v of fleet)v.dispose();fleet=next.splice(0);
      commitSelection(id);
      for(const model of fleet){model.setOverride(lodOverride);model.update(elapsed);model.updateLOD(camera,renderer.domElement.height);}
      updateLODReadout();renderer.shadowMap.needsUpdate=true;renderer.render(scene,camera);
    }finally{
      for(const v of next)v.dispose();
      if(version===selectionVersion){preparing=false;$('stageLoading').hidden=true;$('stage').setAttribute('aria-busy','false');invalidate();}
    }
  });
  selectionQueue=task;
  task.catch(error=>{console.error(error);$('error').hidden=false;$('status').textContent='Не удалось подготовить судно';});
  return task;
}
function commitSelection(id){
  selected=id;view='perspective';
  if(scene){
    const data=id==='fleet'?VESSELS:VESSELS.filter(v=>v.id===id);
    const radius=id==='fleet'?25:Math.max(5.3,data[0].length*.83);
    water.scale.setScalar(radius);water.material.uniforms.radius.value=radius;water.userData.base.scale.set(radius,1,radius);shadow.scale.setScalar(radius);
    renderer.shadowMap.needsUpdate=true;frameCamera();
  }
  document.querySelectorAll('.vessel').forEach(b=>{const active=b.dataset.id===id;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
  $('fleet').setAttribute('aria-pressed',String(id==='fleet'));
  document.querySelectorAll('[data-view]').forEach(b=>{b.classList.toggle('active',b.dataset.view==='perspective');b.setAttribute('aria-pressed',String(b.dataset.view==='perspective'));});
  const i=VESSELS.findIndex(v=>v.id===id),v=VESSELS[i];
  const fields=v?{name:v.name,category:v.category,subtitle:v.subtitle,type:v.type,story:v.story,length:`${v.length.toLocaleString('ru')} м`,beam:`${v.beam.toLocaleString('ru')} м`,propulsion:v.propulsion,district:v.district,details:v.details,index:`0${i+1} / 05`,plate:roman[i]}:{name:'Пять характеров',category:'ВЕРФИ КЕЙНЛОКА',subtitle:'Вся флотилия в едином масштабе',type:'Городская флотилия',story:'От деревянной лодки старого квартала до парового буксира фабричных причалов. Суда объединены приглушённой палитрой, матовыми материалами и вниманием к ремеслу.',length:'5,4—17 м',beam:'1,9—5 м',propulsion:'Вёсла / парус / пар',district:'Кейнлок',details:'Все пять моделей показаны в одном масштабе. Выберите судно в реестре, чтобы рассмотреть его оснастку.',index:'05 / 05',plate:'I—V'};
  for(const [key,value] of Object.entries(fields))$(key).textContent=value;
  const u=new URL(location.href);u.searchParams.set('vessel',id);history.replaceState(null,'',u);
  $('status').textContent='Верфь готова · пять судов';
}
function animate(now){
  if(preparing)return;
  animationTicks++;
  const dt=lastTime?Math.min((now-lastTime)/1000,.05):0;lastTime=now;
  if(motion)elapsed+=dt;
  water.material.uniforms.time.value=elapsed;
  for(const [i,v] of fleet.entries()){
    v.group.position.y=motion?Math.sin(elapsed*.75+i*1.7)*.045:0;
    v.group.rotation.x=motion?Math.sin(elapsed*.6+i)*.007:0;
    v.group.rotation.z=motion?Math.sin(elapsed*.8+i*1.3)*.008:0;v.update(elapsed);
  }
  controls.autoRotate=rotation;const cameraChanged=controls.update(dt);
  if(cameraChanged||needsRender||motion){
    const height=renderer.domElement.height;
    let lodChanged=false;
    for(const model of fleet)if(model.updateLOD(camera,height))lodChanged=true;
    if(lodChanged){renderer.shadowMap.needsUpdate=true;updateLODReadout();}
  }
  if(!motion&&!rotation&&!cameraChanged&&!needsRender){loopRunning=false;renderer.setAnimationLoop(null);lastTime=0;return;}
  // Bobbing and paddle wheels are subtle; refresh their shadows at 10 Hz.
  if(motion&&Math.floor(elapsed*10)!==Math.floor((elapsed-dt)*10))renderer.shadowMap.needsUpdate=true;
  hud.measure(()=>renderer.render(scene,camera));renderedFrames++;needsRender=false;
}

const lodNames={high:'Ближний',medium:'Средний',low:'Дальний'};
function setLOD(level){
  if(!['auto','high','medium','low'].includes(level))throw new Error(`Unknown LOD: ${level}`);
  lodOverride=level==='auto'?null:level;
  for(const model of fleet)model.setOverride(lodOverride);
  const url=new URL(location.href);if(lodOverride)url.searchParams.set('lod',lodOverride);else url.searchParams.delete('lod');history.replaceState(null,'',url);
  updateLODReadout();invalidate();
}
function updateLODReadout(){
  const stats=fleet.map(v=>v.getLODStats()),levels=[...new Set(stats.map(v=>v.level))];
  const triangles=stats.reduce((n,v)=>n+v.triangles,0),bytes=stats.reduce((n,v)=>n+v.memory.bytes,0);
  const state=JSON.stringify([lodOverride,levels,triangles,bytes]);if(state===lodReadout)return;lodReadout=state;
  document.querySelectorAll('[data-lod]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.lod===(lodOverride||'auto'))));
  $('lodCurrent').textContent=levels.length===1?lodNames[levels[0]]:levels.length?'Смешанный':'Подготовка…';
  $('lodTriangles').textContent=triangles.toLocaleString('ru')+' треуг.';
  $('lodMemory').textContent=(bytes/1048576).toLocaleString('ru',{maximumFractionDigits:2})+' МиБ · все LOD';
}
document.querySelectorAll('[data-lod]').forEach(b=>b.addEventListener('click',()=>setLOD(b.dataset.lod)));

$('fleet').addEventListener('click',()=>select('fleet'));
$('motion').addEventListener('click',()=>{motion=!motion;invalidate();$('motion').setAttribute('aria-pressed',String(motion));if(renderer)renderer.shadowMap.needsUpdate=true;});
$('rotate').addEventListener('click',()=>{rotation=!rotation;invalidate();$('rotate').setAttribute('aria-pressed',String(rotation));});
document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>{
  view=b.dataset.view;frameCamera();document.querySelectorAll('[data-view]').forEach(button=>{const active=button===b;button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));});
}));
$('capture').addEventListener('click',()=>{
  if(!renderer)return;
  renderer.render(scene,camera);renderer.domElement.toBlob(blob=>{if(!blob)return;const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`keynlock-${selected}.png`;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);});
});
init().catch(error=>{console.error(error);$('error').hidden=false;$('status').textContent='3D недоступен';});
