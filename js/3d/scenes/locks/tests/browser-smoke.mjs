/** Real-browser WebGL smoke + performance benchmark.
 *
 * Run after `npm run build` while serving `dist` at KEYNLOCK_URL.
 * Point KEYNLOCK_BROWSER to a Chromium executable with WebGL2 support.
 */
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { DISC_MARKS } from '../src/js/gameplay/rotary-puzzle.js';
import { PLATE_SYMBOL_TO_WRENCH } from '../src/js/mechanisms/plate-symbols.js';
import { applyPlateCoupling } from '../src/js/gameplay/plate-links.js';
import { PLATE_POSITIONS, PLATE_TARGET } from '../src/js/gameplay/plate-rules.js';

const base = new URL(process.env.KEYNLOCK_URL || 'http://127.0.0.1:4173/');
base.searchParams.set('perf', '1');
base.searchParams.set('debug', '1');
const root = resolve(import.meta.dirname, '..');
const errors = [];
function solveCoupledPlates(initial) {
  const queue=[{positions:initial,moves:[]}],visited=new Set([initial.join(',')]);
  for(const {positions,moves} of queue){
    if(positions.every(value=>value===PLATE_TARGET))return moves;
    for(let index=0;index<positions.length;index++)for(const delta of [-1,1]){
      const next=positions.slice();
      if(!applyPlateCoupling(next,index,delta,1,PLATE_POSITIONS))continue;
      const key=next.join(',');
      if(visited.has(key))continue;
      visited.add(key);
      queue.push({positions:next,moves:[...moves,{index,delta}]});
    }
  }
  throw Error('The coupled plate layout must have a route to the shear line');
}
const options = {
  headless: process.env.KEYNLOCK_HEADFUL !== '1',
  ...(process.env.KEYNLOCK_BROWSER ? { executablePath: process.env.KEYNLOCK_BROWSER } : {}),
  ...(process.env.KEYNLOCK_BROWSER_ARGS ? { args: process.env.KEYNLOCK_BROWSER_ARGS.split(' ') } : {}),
};

const browser = await chromium.launch(options);
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await page.addInitScript(()=>{
    if(!window.AudioBufferSourceNode)return;
    const start=AudioBufferSourceNode.prototype.start;
    window.pinCueStarts=[];
    AudioBufferSourceNode.prototype.start=function(...args){
      const result=start.apply(this,args);
      if(this.buffer)window.pinCueStarts.push(this.buffer.duration);
      return result;
    };
  });
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push([message.text(), message.location().url].filter(Boolean).join(' · '));
  });

  const response = await page.goto(base.href, { waitUntil: 'domcontentloaded', timeout: 25000 });
  await page.addStyleTag({ content: '#keynlock-devtools { display: none !important; }' });
  assert.equal(response?.status(), 200, 'Site must return HTTP 200');
  const hasWebGL = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    return !!gl;
  });
  assert.ok(hasWebGL, 'Browser runner needs WebGL2; use a GPU-enabled Chromium environment');
  await page.waitForFunction(() => {
    const loader = document.querySelector('#loading');
    const fallback = document.querySelector('#fallback');
    return loader?.classList.contains('done') ||
      (fallback && getComputedStyle(fallback).display !== 'none');
  }, undefined, { timeout: 20000 });
  const failure = await page.locator('#fallback').isVisible();
  assert.ok(!failure, `WebGL startup failed: ${await page.locator('#errorReason').textContent()}`);
  assert.equal(await page.locator('canvas#viewport').count(), 1);
  assert.equal(await page.locator('.specs > div').count(),2);
  const menu=await page.locator('#lockMenu').boundingBox();
  assert.ok(menu.y<24&&menu.width>3*menu.height,'the menu spans the top of the viewport');

  // Live 3D pin count is selected exclusively through difficulty, including free study.
  assert.equal(await page.locator('#pinCountPicker, #pinCountSlider, #pinCountControls').count(),0);
  await page.locator('#pinPuzzleLevels button[data-level="3"]').click();
  assert.match(await page.locator('#modeDescription').textContent(),/6 пар/);
  await page.locator('#pinPuzzleLevels button[data-level="1"]').click();
  assert.match(await page.locator('#modeDescription').textContent(),/4 пар/);

  assert.equal(await page.locator('#settingsLock').isVisible(),true);
  await page.locator('#tabVisual').click();
  assert.equal(await page.locator('#settingsVisual').isVisible(),true);
  assert.equal(await page.locator('#settingsLock').isVisible(),false);

  // Wheel on the panel's padding must scroll settings, not the 3D camera underneath.
  await page.setViewportSize({width:900,height:900});
  const rail = page.locator('#lockMenuContent');
  const railBox = await rail.boundingBox();
  assert.ok(railBox, 'top menu content is visible');
  await rail.evaluate(element => { element.scrollTop = 0; });

  // A fully visible wall must be independent of the opt-in schematic X-ray.
  await page.locator('#opacitySlider').evaluate(input => {
    input.value = '0';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  assert.equal(await page.locator('#opacityValue').textContent(), '0%');
  await page.locator('#schematicXray').click();
  assert.equal(await page.locator('#opacityValue').textContent(), 'Рентген');
  assert.equal(await page.locator('#opacitySlider').isDisabled(), true);
  await page.locator('#schematicXray').click();
  assert.equal(await page.locator('#opacityValue').textContent(), '0%');
  assert.equal(await page.locator('#opacitySlider').isDisabled(), false);
  await page.locator('#opacitySlider').evaluate(input => {
    input.value = '100';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.mouse.move(railBox.x + 7, railBox.y + 90);
  await page.mouse.wheel(0, 450);
  await page.waitForFunction(() => document.querySelector('#lockMenuContent').scrollTop > 50);
  assert.ok(await rail.evaluate(element => element.scrollTop > 50),
    'the top menu captures wheel scrolling over its padding');
  await rail.evaluate(element => { element.scrollTop = 0; });

  // The one-pixel ink contour is on by default; paper post-processing is gone.
  await page.setViewportSize({width:1440,height:900});
  assert.equal(await page.locator('#cartoonToggle').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('#cartoonOutlineSlider').isDisabled(), false);
  assert.equal(await page.locator('#toonStrengthSlider').isDisabled(), true);
  assert.equal(await page.locator('#outlineWidthValue').textContent(), '1 px');
  assert.equal(await page.locator('#paperToggle').count(), 0);
  await page.locator('#toonToggle').click();
  assert.equal(await page.locator('#toonStrengthSlider').isDisabled(), false);
  await page.locator('#cartoonOutlineSlider').evaluate(input => {
    input.value = '85';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  assert.equal(await page.locator('#cartoonOutlineValue').textContent(), '85%');
  await page.locator('#toonBandsSlider').evaluate(input => {
    input.value = '6';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  assert.equal(await page.locator('#toonBandsValue').textContent(), '6 ступ.');
  await page.locator('#outlineToggle').click();
  assert.equal(await page.locator('#outlineWidthSlider').isDisabled(), true);
  await page.locator('#cartoonToggle').click();
  assert.equal(await page.locator('#cartoonOutlineSlider').isDisabled(), true);
  assert.equal(await page.locator('#toonStrengthSlider').isDisabled(), true);
  await page.locator('#cartoonToggle').click();
  assert.equal(await page.locator('#outlineWidthSlider').isDisabled(), false);
  assert.equal(await page.locator('#toonStrengthSlider').isDisabled(), false);

  assert.equal(await page.locator('#paintStrengthValue').textContent(), '95%');
  assert.equal(await page.locator('#paintMaterialValue').textContent(), '90%');
  assert.equal(await page.locator('#paintDetailValue').textContent(), '2%');
  await page.locator('.paint-variant[data-group="steel"][data-variant="enamel"]').click();
  assert.equal(await page.locator('.paint-variant[data-variant="enamel"]').getAttribute('aria-pressed'), 'true');
  await page.locator('.paint-variant[data-group="brass"][data-variant="copper"]').click();
  assert.equal(await page.locator('.paint-variant[data-variant="copper"]').getAttribute('aria-pressed'), 'true');
  await page.locator('#paintedMaterialsToggle').click();
  assert.equal(await page.locator('#paintDetailSlider').isDisabled(), true);
  await page.locator('#paintedMaterialsToggle').click();
  assert.equal(await page.locator('#paintDetailSlider').isDisabled(), false);
  assert.equal(await page.locator('.painted-parts').count(), 0,
    'automatic internal gouache textures are hidden from the options');
  await page.waitForFunction(() =>
    document.querySelector('.pin-finish')?.style.backgroundImage.includes('data:image/'),
  undefined, { timeout: 15000 });
  const previews = await page.locator('.pin-finish').evaluateAll(buttons =>
    buttons.map(button => button.style.backgroundImage));
  assert.equal(previews.length, 5);
  assert.equal(new Set(previews).size, 5, 'each finish has a distinct painted preview');
  assert.equal(await page.locator('#filmSection, #filmIntensitySlider, #filmOverlay').count(), 0,
    'the warm film and grain overlay is removed from the entire page');

  await page.locator('#tabLock').click();
  assert.equal(await page.locator('#settingsVisual').isVisible(),false);

  for (const mode of ['disc', 'code', 'plate', 'pin']) {
    await page.locator(`#modeButtons button[data-mode="${mode}"]`).click();
    assert.equal(await page.locator(`#modeButtons button[data-mode="${mode}"]`).getAttribute('aria-pressed'), 'true');
    assert.ok((await page.locator('#modeDescription').textContent()).trim().length > 12);
    if (mode === 'disc' || mode === 'code') {
      const code = mode === 'code';
      const wheels = page.locator('.rotary-wheel:visible');
      const marks = page.locator('.rotary-wheel:visible strong');
      const turn = page.locator('#turnButton');
      assert.equal(await wheels.count(), code ? 3 : 6);
      if (code) {
        assert.equal(await page.locator('#insertButton').isVisible(), false);
      } else {
        const beforeInsertion = await marks.allTextContents();
        assert.equal(await wheels.first().isDisabled(), true);
        await page.locator('#insertButton').click();
        assert.deepEqual(await marks.allTextContents(), beforeInsertion);
      }
      await turn.click();
      await page.waitForFunction(() => /не подошла|не совпал/.test(
        document.getElementById('rotaryFeedback').textContent));
      assert.equal(await turn.textContent(), 'Открыть');

      const clue = await page.locator('#rotaryClue').textContent();
      const numbers = Array.from(clue.matchAll(/\d+/g), m => Number(m[0]));
      const [first, leftSum, rightSum] = numbers;
      const target = code ? [first, leftSum - first, rightSum - (leftSum - first)].map(String) :
        Array.from(clue).filter(mark => DISC_MARKS.includes(mark));
      const positions = code ? Array.from({ length: 10 }, (_, index) => String(index)) : DISC_MARKS;
      for (let index = 0; index < target.length; index++) {
        await wheels.nth(index).click();
        const before = await marks.allTextContents();
        const delta = (positions.indexOf(target[index]) - positions.indexOf(before[index]) + positions.length) % positions.length;
        for (let step = 0; step < delta; step++) {
          if (code) await page.keyboard.press('ArrowUp');
          else await page.locator('#rotaryUp').click();
        }
        assert.deepEqual(await marks.allTextContents(), before.map((mark, i) => i === index ? target[index] : mark));
      }
      if (!code) assert.equal(await page.locator('#rotaryProgress').textContent(), '6 из 6 совпало');
      await turn.click();
      await page.waitForFunction(() => document.getElementById('turnButton').textContent === 'Сбросить');
      await page.locator('#resetButton').click();
      assert.equal(await turn.textContent(), 'Открыть');
      if (!code) assert.equal(await wheels.first().isDisabled(), true);
    }
    if (mode === 'plate') {
      assert.equal(await page.locator('#plateRows, .plate-row').count(),0);
      assert.equal(await page.locator('#plateToolPicker').count(), 0,
        'the plate lock uses the original shared wrench picker');
      assert.equal(await page.locator('#wrenchPicker .wrench-choice').count(), 5);
      assert.ok(await page.locator('#wrenchPicker').isVisible());
      assert.equal(await page.locator('#wrenchPicker svg').count(),0,
        'real 3D tension models replace the old flat glyphs');
      for (const count of [5, 6, 4]) {
        await page.locator(`#plateCountPicker button[data-plate-count="${count}"]`).click();
        assert.equal(await page.locator('#plateCountValue').textContent(),String(count));
        assert.equal(await page.evaluate(()=>window.__keynlockDev.getMetrics().plate.positions.length),count);
      }
      assert.equal(await page.locator('#plateOpenButton').isDisabled(),true);
      const plate=await page.evaluate(()=>window.__keynlockDev.getMetrics().plate);
      const wrench=PLATE_SYMBOL_TO_WRENCH[plate.symbol];
      await page.locator(`#wrenchPicker .wrench-choice[data-wrench="${wrench}"]`).click();
      assert.equal(await page.locator('#modeTitle').textContent(),'Пластинчатый',
        'choosing a wrench does not leave the plate lock');
      let selected=plate.selected;
      for(const {index,delta} of solveCoupledPlates(plate.positions)){
        while(selected!==index){
          await page.keyboard.press(index>selected?'ArrowDown':'ArrowUp');
          selected+=Math.sign(index-selected);
        }
        await page.keyboard.press(delta>0?'ArrowRight':'ArrowLeft');
      }
      assert.equal(await page.locator('#plateOpenButton').isDisabled(), false);
      await page.locator('#plateOpenButton').click();
    }
  }

  const puzzleModes = await page.locator('#pinPuzzleSelect option').evaluateAll(options =>
    options.map(option => option.value).filter(value => value !== 'free'));
  assert.equal(puzzleModes.length, 8);
  let puzzleConfigurations = 0;
  for (const puzzle of puzzleModes) {
    await page.locator('#pinPuzzleSelect').selectOption(puzzle);
    for (const level of [1, 2, 3]) {
      await page.locator(`#pinPuzzleLevels button[data-level="${level}"]`).click();
      assert.equal(await page.locator(`#pinPuzzleLevels button[data-level="${level}"]`).getAttribute('aria-pressed'), 'true');
      assert.ok((await page.locator('#pinPuzzleRule').textContent()).trim().length > 10,
        `No puzzle rules for ${puzzle}/${level}`);
      assert.match(await page.locator('#pinPuzzleStats').textContent(),/отмычек/,
        `No game progress for ${puzzle}/${level}`);
      assert.equal(await page.locator('#pinPuzzleLanes, #pinPuzzleValueSlider, #pinPuzzlePlayButton').count(),0,
        `The old duplicate pin control block must be absent in ${puzzle}/${level}`);
      puzzleConfigurations++;
    }
  }
  await page.locator('#pinPuzzleSelect').selectOption('pinflight');
  await page.locator('#pinPuzzleLevels button[data-level="1"]').click();
  await page.waitForFunction(()=>!document.querySelector('#pickButton').disabled);
  // React to the same visible feedback the player uses, inside the page to
  // avoid adding round-trip latency to the timed button press.
  const catchResult=await page.evaluate(()=>new Promise(resolve=>{
    const stats=document.querySelector('#pinPuzzleStats');
    const pick=document.querySelector('#pickButton');
    const observer=new MutationObserver(()=>{
      if(!stats.textContent.includes('лови!'))return;
      observer.disconnect();
      clearTimeout(timeout);
      pick.click();
      resolve(stats.textContent);
    });
    const timeout=setTimeout(()=>{observer.disconnect();resolve(stats.textContent);},3000);
    observer.observe(stats,{childList:true,characterData:true,subtree:true});
    pick.click();
  }));
  assert.match(catchResult,/^1\/5 .*Штифт 2/,'the visible cue leads to a catch and the next chamber');
  const cueDurations=await page.evaluate(()=>window.pinCueStarts);
  assert.equal(cueDurations.length,2,'the window and confirmed catch each play a cue');
  assert.ok(cueDurations.every((duration,i)=>Math.abs(duration-[.076,.088][i])<.001),
    'both cues play their short cached clips');
  await page.locator('#pinPuzzleSelect').selectOption('free');
  assert.equal(await page.locator('#pinPuzzleLevels button').count(),3);
  const toolButton=page.locator('#toolButton');
  assert.match(await toolButton.textContent(),/отмычка/i);
  await toolButton.click();
  assert.match(await toolButton.textContent(),/ключ/i);
  await toolButton.click();
  const baseZoom=await page.evaluate(()=>window.__keynlockDev.getMetrics().cameraZoom);
  await page.locator('#insertButton').click();
  assert.match(await page.locator('#insertButton').textContent(), /Извлечь/);
  await page.waitForFunction(()=>window.__keynlockDev.getMetrics().pickHook>.01,
    undefined,{timeout:25_000});
  assert.ok(await page.evaluate(()=>window.__keynlockDev.getMetrics().cameraZoom)>baseZoom);
  assert.ok((await page.evaluate(()=>window.__keynlockDev.getMetrics().lift)).every(value=>value===0),
    'contact alone leaves the pins on their seats');
  const bindingPin=await page.evaluate(()=>window.__keynlockDev.getMetrics().bindingPin);
  assert.ok(Number.isInteger(bindingPin));
  const wrongPin=bindingPin===1?2:1;
  async function moveAndPressEarly(from,to){
    return page.evaluate(({from,to})=>{
      const press=code=>document.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true,cancelable:true}));
      for(let i=0;i<Math.abs(to-from);i++)press(to>from?'ArrowRight':'ArrowLeft');
      press('ArrowUp');
      return document.querySelector('#status').textContent;
    },{from,to});
  }
  assert.match(await moveAndPressEarly(0,wrongPin),/Подъём штифта .* начнётся/);
  await page.waitForFunction(index=>window.__keynlockDev.getMetrics().lift[index]>.001,
    wrongPin,{timeout:15_000});
  assert.equal(await page.evaluate(()=>window.__keynlockDev.getMetrics().fixedPins),0);
  assert.match(await moveAndPressEarly(wrongPin,bindingPin),/Подъём штифта .* начнётся/);
  await page.waitForFunction(()=>window.__keynlockDev.getMetrics().fixedPins===1,
    undefined,{timeout:15_000});
  const fixed=await page.evaluate(()=>window.__keynlockDev.getMetrics());
  assert.equal(fixed.lift[bindingPin],fixed.shear[bindingPin],
    'the pin reaches the shear line before the pick releases it');
  await page.locator('#insertButton').click();
  await page.waitForFunction(zoom=>window.__keynlockDev.getMetrics().cameraZoom===zoom,
    baseZoom,{timeout:25_000});
  await page.locator('#resetButton').click();

  await page.waitForFunction(() => window.__keynlockPerf?.frames >= 30, undefined,
    { timeout: 20000 });
  const stats = await page.evaluate(() => window.__keynlockPerf);
  for (const field of ['fps', 'frameP95Ms', 'drawCalls', 'triangles', 'geometries', 'textures']) {
    assert.ok(Number.isFinite(stats[field]) && stats[field] >= 0, `Invalid ${field}`);
  }
  assert.ok(stats.fps > 0 && stats.drawCalls > 0);

  const maxDrawCalls = Number(process.env.KEYNLOCK_MAX_DRAWS || 0);
  const maxP95 = Number(process.env.KEYNLOCK_MAX_P95_MS || 0);
  if (maxDrawCalls) assert.ok(stats.drawCalls <= maxDrawCalls,
    `drawCalls regression: ${stats.drawCalls} > ${maxDrawCalls}`);
  if (maxP95) assert.ok(stats.frameP95Ms <= maxP95,
    `P95 regression: ${stats.frameP95Ms}ms > ${maxP95}ms`);

  assert.deepEqual(errors, [], 'No browser JavaScript errors during mode switching');
  mkdirSync(join(root, 'reports'), { recursive: true });
  const report = { url: base.href, puzzleConfigurations, stats, checkedAt: new Date().toISOString() };
  writeFileSync(join(root, 'reports/browser-benchmark.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(`WebGL OK · 4 lock modes · ${puzzleConfigurations} puzzle configurations`);
  console.log(`FPS ${stats.fps} · P95 ${stats.frameP95Ms}ms · ${stats.drawCalls} draw calls`);
} finally {
  await browser.close();
}
