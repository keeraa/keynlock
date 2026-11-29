import assert from 'node:assert/strict';
import {test} from 'node:test';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {readFile} from 'node:fs/promises';
import {openRoom,openZone,enterAlchemy,settleAlchemyCamera} from './harness.mjs';

test('the current alchemy table retains its painted decoration and seven bottles have no metal hoops',async t=>{
 const page=await openRoom(t);
 await enterAlchemy(page);await settleAlchemyCamera(page);
 const result=await page.evaluate(()=>{
  const scene=window.__keynlockDebug.host.renderer.getUnifiedScene();
  const bottles=scene.getObjectsByProperty('isGroup',true).filter(object=>object.name.startsWith('alchemy-bottle-')&&object.children.some(child=>child.name==='alchemy-bottle-glass'));
  let metalHoops=0;
  for(const bottle of bottles)bottle.traverse(object=>{if(object.isMesh&&object.geometry.type==='TorusGeometry'&&object.material.metalness>.2)metalHoops++;});
  const decoration=['alchemy-table-gilding','alchemy-apron-engraving','alchemy-table-wear'].map(name=>{
   const object=scene.getObjectByName(name);return Boolean(object?.material?.map);
  });
  return {bottles:bottles.length,metalHoops,decoration};
 });
 assert.deepEqual(result,{bottles:7,metalHoops:0,decoration:[true,true,true]});
 await page.screenshot({path:join(tmpdir(),'keynlock-current-alchemy-1129.png'),timeout:60000});
});

test('the painting archive door opens the real archive from walking mode',async t=>{
 const page=await openRoom(t,{startOnFoot:true});
 await page.evaluate(()=>{
  const {walk,host}=window.__keynlockDebug;
  const door=host.renderer.getUnifiedScene().getObjectByName('entrance-door-paintingArchive');
  const position=door.getWorldPosition(walk.getPose().position.clone());
  position.z-=1.6;position.y=host.camera.position.y;
  walk.start({position,pitch:0,yaw:Math.PI});
 });
 await page.locator('#room-walk-target').filter({hasText:'Архив картин'}).waitFor();
 await Promise.all([page.waitForURL(url=>url.pathname.endsWith('/art-archive/'),{waitUntil:'domcontentloaded'}),page.keyboard.press('KeyE')]);
 assert.equal(await page.locator('meta[name="keynlock-lair-url"]').getAttribute('content'),'../');
});

test('the embedded workbench uses current sources and the Lair renderer for every mode',async t=>{
 const errors=[];
 const page=await openRoom(t,{beforeLoad:page=>page.on('pageerror',error=>errors.push(error.message))});
 await openZone(page,'workbench');
 await page.locator('#workshop-overlay.workshop-ready').waitFor();
 const frame=page.frameLocator('#workshop-frame');
 await frame.locator('.workspace-tab[data-mode="assembly"]').waitFor();
 const served=await page.request.get(new URL('stations/workbench/js/workbench-input.js',page.url()).href);
 const canonical=await readFile(new URL('../../../workbench/public/js/workbench-input.js',import.meta.url),'utf8');
 assert.equal(await served.text(),canonical);
 for(const mode of ['key','assembly','gears','mechanism','code']){
  await frame.locator(`.workspace-tab[data-mode="${mode}"]`).click();
  await page.waitForFunction(()=>window.__keynlockDebug.host.renderer.hasWorldScene('workbench'));
  assert.equal(await frame.locator(`.workspace-tab[data-mode="${mode}"]`).getAttribute('aria-pressed'),'true');
  if(mode==='key'){
   await frame.locator('[data-file-turn="1"]').click();
   await frame.locator('#fileRollStrength').filter({hasText:'×2.5'}).waitFor();
   await frame.locator('[data-file-turn="-1"]').click();
   await frame.locator('#fileRollStrength').filter({hasText:'×1.0'}).waitFor();
  }
 }
 assert.deepEqual(errors,[]);
 assert.deepEqual(await page.evaluate(()=>window.__keynlockDebug.host.renderer.stats().sort()),['alchemy','atelier','workbench']);
});
