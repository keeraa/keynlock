import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

const canonical=new URL('../../js/3d/core/rendering/',import.meta.url);
const target=new URL('../vendor/shared-rendering/',import.meta.url);
export const archiveRenderingModules=[
 'archive/painted-renderer.js','archive/painted-shader.js','archive/scene-outline.js',
 'ink/lair-ink.js','ink/shadow-hatch.js',
];
async function mirror(file,bytes){
 const url=new URL(file,target);
 try{if(bytes.equals(await readFile(url)))return;}catch(error){if(error.code!=='ENOENT')throw error;}
 await mkdir(new URL('./',url),{recursive:true});await writeFile(url,bytes);
}
// Standalone releases include pinned local modules, never cross-site imports.
export async function syncArchiveRendering(){
 const integrity={};
 for(const file of archiveRenderingModules){
  const bytes=await readFile(new URL(file,canonical));
  integrity[file]=createHash('sha256').update(bytes).digest('hex');
  await mirror(file,bytes);
 }
 await mirror('manifest.json',Buffer.from(JSON.stringify({source:'js/3d/core/rendering',integrity},null,2)+'\n'));
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await syncArchiveRendering();
