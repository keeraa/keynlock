import {buildConnectedCampaign} from '../../js/3d/core/locations/build-campaign.mjs';
import {buildConnectedLair} from '../../js/3d/core/locations/build-lair.mjs';
import {locationMeta} from '../../js/3d/core/locations/archive-assets-plugin.mjs';
import {readFile,writeFile,mkdir,rm,cp} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {resolveBuildId} from './build-id.mjs';
import {build} from './build.mjs';
const project=fileURLToPath(new URL('../',import.meta.url));
export async function buildHosted(output=resolve(project,'dist'),{buildId,includeLair=false,campaignImageBase}={}){
 buildId??=resolveBuildId();
 await rm(output,{recursive:true,force:true});await mkdir(output,{recursive:true});
 await build(join(output,'client'),{buildId});
 if(includeLair){
  await buildConnectedLair(join(output,'client/lair'));
  await buildConnectedCampaign(join(output,'client/campaign'),{imageBase:campaignImageBase});
  const lair=join(output,'client/lair/index.html');
  await writeFile(lair,locationMeta(await readFile(lair,'utf8'),'campaign','../campaign/'));
  const index=join(output,'client/index.html');
  await writeFile(index,locationMeta(await readFile(index,'utf8'),'lair','./lair/'));
 }
 const schemaPath=join(output,'client/js/playtest/schema.js');
 const schema=await readFile(schemaPath,'utf8');
 const handler=(await readFile(join(project,'server/playtest.js'),'utf8')).replace(/^import .*?;\n/,'').replace('export async function handlePlaytest','async function handlePlaytest');
 const worker=(await readFile(join(project,'server/worker.js'),'utf8')).replace(/^import .*?;\n/,'');
 await mkdir(join(output,'server'),{recursive:true});
 await writeFile(join(output,'server/index.js'),schema.replaceAll('export const ','const ')+'\n'+handler+'\n'+worker);
 await writeFile(join(output,'server/wrangler.json'),JSON.stringify({name:'keynlock-art-archive',main:'index.js',compatibility_date:'2026-11-26',assets:{directory:'../client',binding:'ASSETS',run_worker_first:['/api/playtest/*']},d1_databases:[{binding:'DB',database_name:'site-creator-d1',database_id:'00000000-0000-4000-8000-000000000000'}]}));
 await mkdir(join(output,'.openai'),{recursive:true});await cp(join(project,'.openai/hosting.json'),join(output,'.openai/hosting.json'));
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){await buildHosted(undefined,{includeLair:true});console.log('Built hosted archive with playtest collection');}
