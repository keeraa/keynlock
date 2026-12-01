import assert from 'node:assert/strict';
import {after,before,test} from 'node:test';
import {chromium} from 'playwright';
import {startServer} from '../../../../../../scripts/serve.mjs';

const timeout=process.env.CI?120_000:45_000;
const visualKey='keynlock.city-map.visual';
const softwareWebGL=process.platform!=='darwin'||process.env.KEYNLOCK_SOFTWARE_WEBGL==='1';
const gpuArgs=softwareWebGL
  ?['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']
  :['--enable-gpu','--use-angle=metal'];
let browser,server,url;

before(async()=>{
  ({server,url}=await startServer({port:0,quiet:true}));
  browser=await chromium.launch({args:[...gpuArgs,'--mute-audio']});
});

after(async()=>{
  await browser?.close();
  if(server)await new Promise(resolve=>server.close(resolve));
});

async function createPage(t){
  const page=await browser.newPage({viewport:{width:900,height:700},reducedMotion:'reduce'});
  t.after(()=>page.close());
  page.setDefaultTimeout(timeout);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{
    if(message.type()==='error'||message.text().startsWith('3D city map could not start'))errors.push(message.text());
  });
  return {page,errors};
}

async function openMap(page){
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.locator('#mainMenuNew').click();
  await page.locator('#bootLoader').waitFor({state:'hidden'});
  const story=page.locator('#storyDialog[open]');
  for(let i=0;i<8&&await story.isVisible();i++){
    const skip=story.locator('#storyCancel');
    await (await skip.isVisible()?skip:story.locator('#storyNext')).click();
  }
  const orders=page.getByRole('button',{name:'Закрыть заказы'});
  if(await orders.isVisible())await orders.click();
  if(!await page.locator('#lairOverlay').isVisible())await page.locator('#lairHudButton').click();
  await page.locator('[data-lair-action="missions"]').click();
  const map=page.locator('#worldMapScreen');
  await map.locator('#worldMapScene').waitFor({state:'visible'});
  await page.waitForFunction(()=>/^[\d\s]+$/.test(document.querySelector('#worldMapTriangles').textContent));
  return map;
}

test('the game map opens and saves its visual controls',{timeout:timeout*3},async t=>{
  const {page,errors}=await createPage(t);
  const farAssetPaths=['house-lod/houses.glb','house-lod/paint.webp','object-lod/objects.glb','object-lod/paint.webp',
    'life-lod/life.glb','life-lod/paint.webp','life-lod/white-horse-far.glb'];
  const farAssets=farAssetPaths.map(path=>page.waitForResponse(response=>
    new URL(response.url()).pathname.endsWith('/assets/game-map-'+path)));
  const [map,...responses]=await Promise.all([openMap(page),...farAssets]);
  for(const response of responses){
    assert.ok(response.ok(),'The far city LOD must load '+response.url());
    assert.equal(await response.finished(),null);
  }

  const visual=map.getByRole('button',{name:'Визуал',exact:true});
  const panel=map.getByRole('group',{name:'Визуал карты'});
  await visual.click();
  const control=name=>panel.locator(`input[name="${name}"]`);
  assert.equal(await control('cloudCount').inputValue(),'28');
  await control('cloudCount').fill('42');
  await control('cloudHeight').fill('235');
  await control('cloudTransparency').fill('100');
  await control('smokeDensity').fill('45');
  await control('smokeOutline').uncheck();
  await control('smokeEnabled').uncheck();
  await control('cloudsEnabled').uncheck();
  await control('cloudsEnabled').check();
  await control('cloudTransparency').fill('55');
  assert.equal(await panel.getByRole('slider',{name:/Прозрачность/}).inputValue(),'55');

  await page.keyboard.press('Escape');
  assert.ok(await panel.isHidden());
  assert.ok(await map.isVisible());
  const night=map.locator('#worldMapNight');
  await night.click();
  assert.equal(await night.getAttribute('aria-pressed'),'true');
  assert.deepEqual(await page.evaluate(key=>window.KeynlockSaveStore.getJSON(key),visualKey),{
    smokeEnabled:false,smokeDensity:45,smokeWind:72,smokeOutline:false,
    cloudsEnabled:true,cloudCount:42,cloudHeight:235,cloudTransparency:55,cloudWind:38,version:2,
  });
  assert.deepEqual(errors,[]);

  await page.reload({waitUntil:'domcontentloaded'});
  assert.equal(await page.locator('input[name="cloudTransparency"]').inputValue(),'55');
  assert.equal(await page.locator('input[name="cloudCount"]').inputValue(),'42');
  assert.equal(await page.locator('input[name="smokeEnabled"]').isChecked(),false);

  await page.evaluate(key=>window.KeynlockSaveStore.setJSON(key,{cloudCount:7,smokeDensity:37}),visualKey);
  await page.reload({waitUntil:'domcontentloaded'});
  assert.equal(await page.locator('input[name="cloudCount"]').inputValue(),'42');
  assert.equal(await page.locator('input[name="smokeDensity"]').inputValue(),'37');
});

test('mission close-ups tilt the map and restore the previous view on dismissal',{timeout:timeout*3},async t=>{
  const {page,errors}=await createPage(t);
  const grassRequests=[];
  page.on('request',request=>{if(request.url().includes('Grass_Common_Short.gltf'))grassRequests.push(request.url());});
  const map=await openMap(page);
  const card=map.locator('#mapMissionCard');
  const marker=map.locator('[data-location="mission-classic"]');
  const overhead=map.locator('#worldMapTopDown');
  const readView=()=>marker.evaluate(node=>{
    const viewport=node.closest('.worldMapDialog').getBoundingClientRect();
    const canvas=node.parentElement.getBoundingClientRect(),icon=node.getBoundingClientRect();
    const baseWidth=Math.min(viewport.width,viewport.height*canvas.width/canvas.height);
    return {zoom:canvas.width/baseWidth,x:(icon.x+icon.width*.5-viewport.x)/viewport.width,
      y:(icon.y+icon.height*.5-viewport.y)/viewport.height,
      projectedY:parseFloat(node.style.getPropertyValue('--my'))};
  });
  for(const [index,viewport] of [{width:1120,height:800},{width:430,height:820}].entries()){
    await page.setViewportSize(viewport);
    await map.locator('#worldMapReset').click();
    if(index===1)await overhead.click();
    await map.locator('#worldMapZoomIn').click();
    await map.locator('.worldMapDialog').press('ArrowLeft');
    const previousView=await readView();
    if(index===0)await marker.click();
    else await marker.press('Enter');
    assert.equal(await marker.getAttribute('aria-expanded'),'true');
    assert.ok(await card.isVisible());
    assert.ok(await card.locator('#mapLocationAction').isVisible());
    const {zoom,x,y,projectedY}=await readView();
    assert.ok(Math.abs(zoom-13)<.01,`Expected 13× zoom, received ${zoom}`);
    assert.ok(Math.abs(x-.5)<.025&&Math.abs(y-.38)<.025,`Mission marker is at ${x}, ${y}`);
    assert.ok(Math.abs(projectedY-previousView.projectedY)>.5,'The mission camera did not tilt');
    assert.equal(await overhead.getAttribute('aria-pressed'),'false');
    await map.locator('#worldMapZoomOut').click();
    assert.ok((await readView()).zoom<12);
    if(index===0)await page.keyboard.press('Escape');
    else await card.locator('#mapCardClose').click();
    assert.ok(await card.isHidden());
    assert.ok(await map.isVisible());
    assert.equal(await overhead.getAttribute('aria-pressed'),String(index===1));
    const restoredView=await readView();
    for(const key of Object.keys(previousView)){
      assert.ok(Math.abs(previousView[key]-restoredView[key])<.005,`Map did not restore ${key}`);
    }
  }
  assert.deepEqual(grassRequests,[]);
  assert.deepEqual(errors,[]);
});

test('clouds render, disperse and fade behind the map horizon',{timeout},async t=>{
  const {page,errors}=await createPage(t);
  await page.goto(new URL('js/3d/scenes/city/package.json',url).href);
  const result=await page.evaluate(async()=>{
    const T=await import('/js/3d/scenes/city/vendor/three.js');
    const {createMapClouds}=await import('/js/3d/scenes/city/game-map/map-clouds.js');
    const {atmosphereLayer}=await import('/js/3d/scenes/city/game-map/atmosphere.js');
    const renderer=new T.WebGLRenderer({antialias:false});
    const size=128;
    const target=new T.WebGLRenderTarget(size,size);
    renderer.setRenderTarget(target);
    renderer.setClearColor('#273a30');
    const scene=new T.Scene(),camera=new T.OrthographicCamera(-100,100,100,-100,1,1500);
    camera.layers.enable(atmosphereLayer);
    const sun=new T.DirectionalLight();
    sun.position.set(-560,475,-230);

    const clouds=createMapClouds(T,scene,sun);
    const settings={cloudsEnabled:true,cloudCount:1,cloudHeight:235,cloudWind:100,cloudTransparency:0};
    clouds.configure(settings);
    const group=scene.getObjectByName('Облака над городом');
    const cloud=group.children[0];
    const pixels=new Uint8Array(size*size*4);
    function capture(z){
      cloud.position.set(0,235,z);
      camera.position.copy(cloud.position).add(new T.Vector3(0,250,433));
      camera.lookAt(cloud.position);
      renderer.render(scene,camera);
      renderer.readRenderTargetPixels(target,0,0,size,size,pixels);
      return pixels.slice();
    }
    function difference(a,b){
      let total=0;
      for(let i=0;i<a.length;i+=4){
        total+=Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]);
      }
      return total;
    }

    try{
      const full=capture(200);
      const pastHorizon=capture(-700); // Cloud center is inside the map; its projection is outside.
      clouds.configure({...settings,cloudTransparency:55});
      const partial=capture(200);
      clouds.configure({...settings,cloudTransparency:100});
      const background=capture(200);
      const hiddenAt100=!group.visible;
      clouds.configure(settings);
      const beforeX=cloud.position.x,beforeDensity=cloud.userData.extinction;
      clouds.update(8);
      const travel=cloud.position.x-beforeX,dispersion=beforeDensity-cloud.userData.extinction;
      const animated=capture(200);
      const strength=difference(full,background);
      return {strength,partial:difference(partial,background)/strength,horizon:difference(pastHorizon,background),
        animated:difference(animated,full),hiddenAt100,travel,dispersion};
    }finally{
      clouds.dispose();
      target.dispose();
      renderer.dispose();
    }
  });
  assert.ok(result.strength>1000,JSON.stringify(result));
  assert.ok(result.partial>.35&&result.partial<.60,JSON.stringify(result));
  assert.equal(result.horizon,0,'Clouds cannot color the background beyond the map projection');
  assert.equal(result.hiddenAt100,true);
  assert.ok(result.animated>500&&result.travel>30&&result.dispersion>.5,JSON.stringify(result));
  assert.deepEqual(errors,[]);
});

test('the GLB smoke anchor sits on the exported tug funnel',{timeout},async t=>{
  const {page,errors}=await createPage(t);
  await page.goto(new URL('js/3d/scenes/city/package.json',url).href);
  const gap=await page.evaluate(async()=>{
    const T=await import('/js/3d/scenes/city/vendor/three.js');
    const {GLTFLoader}=await import('/js/3d/scenes/city/vendor/loaders/GLTFLoader.js');
    const {VESSEL_SMOKE_OUTLET}=await import('/js/3d/scenes/city/shipyard/vessel-anchors.js');
    const {scene}=await new GLTFLoader().loadAsync('/js/3d/scenes/city/assets/map/vessels/tug.glb');
    const outlet=scene.getObjectByName(VESSEL_SMOKE_OUTLET);
    if(!outlet||outlet.isMesh)return null;
    scene.updateMatrixWorld(true);
    const origin=outlet.getWorldPosition(new T.Vector3());
    const ray=new T.Raycaster(origin.clone().add(new T.Vector3(0,.15,0)),new T.Vector3(0,-1,0));
    const [hit]=ray.intersectObject(scene,true);
    return hit?Math.abs(hit.point.y-origin.y):null;
  });
  assert.ok(gap!==null&&gap<.002,`Distance from smoke anchor to the funnel rim: ${gap}`);
  assert.deepEqual(errors,[]);
});
