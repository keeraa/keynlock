import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildConnectedCampaign} from './build-campaign.mjs';

test('compact campaign pins original paintings and retains tools, startup assets and return navigation',async t=>{
 const output=await mkdtemp(join(tmpdir(),'campaign-images-'));t.after(()=>rm(output,{recursive:true,force:true}));
 const base='https://raw.githubusercontent.com/keeraa/keynlock/'+'a'.repeat(40)+'/';
 await buildConnectedCampaign(output,{imageBase:base});
 const original=await readFile(new URL('../../../../js/data/paintings.js',import.meta.url),'utf8');
 const catalog=await readFile(join(output,'js/data/paintings.js'),'utf8');
 const paths=[...original.matchAll(/image:'(assets\/restoration\/[^']+)'/g)].map(match=>match[1]);
 assert.ok(paths.length>0);
 for(const path of paths){assert.ok(catalog.includes(base+path));await assert.rejects(stat(join(output,path)),{code:'ENOENT'});}
 const html=await readFile(join(output,'index.html'),'utf8');assert.ok(html.includes('keynlock-lair-url'));
 const manifest=JSON.parse(await readFile(join(output,'asset-manifest.json'),'utf8'));
 assert.ok(manifest.images.includes('assets/restoration/tools/brush-main.png'));
 for(const path of manifest.images)assert.ok((await stat(join(output,path))).isFile());
});
