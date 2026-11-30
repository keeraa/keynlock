import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,rm,mkdir,writeFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildHosted} from '../../scripts/build-hosted.mjs';
const project=fileURLToPath(new URL('../../',import.meta.url));
const repository=fileURLToPath(new URL('../../../',import.meta.url));
let base=process.env.MANOR_TEST_URL,server,directory;
before(async()=>{
 if(base)return;
 directory=await mkdtemp(join(tmpdir(),'manor-navigation-'));
 await buildHosted(directory,{includeLair:true});
 server=spawn(process.execPath,['serve.mjs'],{cwd:project,env:{...process.env,PORT:'0',ARCHIVE_PUBLIC_DIR:join(directory,'client')},stdio:['ignore','pipe','pipe']});
 base=await new Promise((resolve,reject)=>{server.once('error',reject);server.once('exit',code=>reject(Error('Preview exited '+code)));server.stdout.on('data',chunk=>{const match=chunk.toString().match(/http:\/\/127\.0\.0\.1:\d+/);if(match)resolve(match[0]);});});
},{timeout:300000});
after(async()=>{if(server&&server.exitCode===null){server.kill();await once(server,'exit');}if(directory)await rm(directory,{recursive:true,force:true});});

test('Lair → archive → Lair → archive retains paintings, modes and both camera positions',{timeout:process.env.CI?900000:240000},async t=>{
 const args=process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'];
 const browser=await chromium.launch({headless:true,args:[...args,'--mute-audio']});
 const context=await browser.newContext({locale:'ru-RU',viewport:{width:1280,height:860}}),page=await context.newPage(),errors=[];
 t.after(async()=>{await context.close();await browser.close();assert.deepEqual(errors,[]);});
 page.setDefaultTimeout(process.env.CI?240000:30000);
 page.setDefaultNavigationTimeout(process.env.CI?240000:30000);
 page.on('pageerror',error=>errors.push(error.message));
 await context.route(/^https:\/\/raw\.githubusercontent\.com\/keeraa\/keynlock\/[^/]+\/(assets\/restoration\/.+)$/,route=>{
  const path=repository+decodeURIComponent(new URL(route.request().url()).pathname.split('/').slice(4).join('/'));
  return existsSync(path)?route.fulfill({path,headers:{'access-control-allow-origin':'*'}}):route.fulfill({status:404});
 });
 await context.addInitScript(()=>{
  Element.prototype.requestPointerLock=undefined;
  HTMLCanvasElement.prototype.requestPointerLock=undefined;
  if(!localStorage.getItem('keynlock-art-hanging-v1'))localStorage.setItem('keynlock-art-hanging-v1',JSON.stringify({'ART-1164':{version:3,wall:'portraits/side/1',along:7,y:2}}));
 });
 async function room(){await page.locator('#app > #loading').waitFor({state:'hidden',timeout:180000});}
 async function archive(){await page.locator('#load-screen').waitFor({state:'hidden',timeout:180000});await page.waitForFunction(()=>window.archiveInspect?.().mode==='play');}
 await page.goto(base+'/lair/?playtest=qa',{waitUntil:'domcontentloaded'});await room();
 const walkButton=page.locator('#room-walk-toggle');
 assert.equal(await walkButton.getAttribute('aria-pressed'),'true');
 const readLairPosition=()=>window.__keynlockDebug.host.camera.position.toArray();
 const spawn=await page.evaluate(readLairPosition);
 await page.keyboard.down('KeyW');
 try {
  await page.waitForFunction(([x,,z])=>{
   const position=window.__keynlockDebug.host.camera.position;
   return Math.hypot(position.x-x,position.z-z)>.15;
  },spawn);
 } finally {
  await page.keyboard.up('KeyW');
 }
 const lairPosition=await page.evaluate(readLairPosition);
 await page.keyboard.press('Digit6');await page.waitForURL(url=>url.pathname==='/'&&url.searchParams.get('entry')==='lair',{waitUntil:'commit'});await archive();
 assert.equal(await page.locator('#intro').isVisible(),false);
 await page.keyboard.down('KeyW');await page.waitForTimeout(250);await page.keyboard.up('KeyW');
 const archivePosition=await page.evaluate(()=>window.archiveInspect().position);
 await page.keyboard.press('Escape');await page.locator('#pause').waitFor({state:'visible'});
 await page.locator('#free-placement').check();await page.locator('#hard-mode').check();
 const progress=await page.evaluate(()=>({hanging:localStorage.getItem('keynlock-art-hanging-v1'),selection:localStorage.getItem('keynlock-painting-archive-1500-v1')}));
 assert(progress.hanging.includes('ART-1164'));
 await page.locator('#return-to-lair').click();await page.waitForURL(url=>url.pathname==='/lair/',{waitUntil:'commit'});await room();
 assert.equal(await walkButton.getAttribute('aria-pressed'),'true');
 const restored=await page.evaluate(readLairPosition);
 assert(restored.every((value,index)=>Math.abs(value-lairPosition[index])<.02),'walking position restored');
 await page.keyboard.press('Digit6');await page.waitForURL(url=>url.pathname==='/',{waitUntil:'commit'});await archive();
 assert.deepEqual(await page.evaluate(()=>({hanging:localStorage.getItem('keynlock-art-hanging-v1'),selection:localStorage.getItem('keynlock-painting-archive-1500-v1')})),progress);
 const returned=await page.evaluate(()=>window.archiveInspect().position);
 assert(returned.every((value,index)=>Math.abs(value-archivePosition[index])<.05),'archive position restored');
 await page.keyboard.press('Escape');await page.locator('#pause').waitFor({state:'visible'});
 assert.equal(await page.locator('#free-placement').isChecked(),true);assert.equal(await page.locator('#hard-mode').isChecked(),true);
 await page.locator('#return-to-lair').click();await page.waitForURL(url=>url.pathname==='/lair/',{waitUntil:'commit'});await room();
 await page.goBack({waitUntil:'domcontentloaded'});await archive();
 assert.equal(await page.locator('canvas#scene').count(),1);
 assert.equal(await page.evaluate(()=>localStorage.getItem('keynlock-art-hanging-v1')),progress.hanging);
 await page.keyboard.press('Escape');
 await mkdir(join(project,'test-results'),{recursive:true});await page.screenshot({path:join(project,'test-results/manor-roundtrip.png')});
 await writeFile(join(project,'test-results/manor-roundtrip.json'),JSON.stringify({lairPosition,restored,archivePosition,returned,errors},null,2));
});
