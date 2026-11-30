import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
const root=new URL('./',import.meta.url);
export const illustrationModules=['illustration/cartoon-filter.js','illustration/drawing-shader.js','illustration/lighting-glsl.js','illustration/normal-cache.js'];
export const materialModules=['materials/painted-assets.js','materials/painted-materials.js','materials/painted-pigment.js','painted-texture.js','materials/lock-materials.js','atmosphere/floating-particles.js'];
export async function mirrorRendering(target,modules=illustrationModules){
 const integrity={};
 for(const file of modules){
  const bytes=await readFile(new URL(file,root)),url=new URL(file,target);
  integrity[file]=createHash('sha256').update(bytes).digest('hex');
  let same=false;try{same=bytes.equals(await readFile(url));}catch(error){if(error.code!=='ENOENT')throw error;}
  if(!same){await mkdir(new URL('./',url),{recursive:true});await writeFile(url,bytes);}
 }
 await mkdir(target,{recursive:true});
 await writeFile(new URL('manifest.json',target),JSON.stringify({source:'js/3d/core/rendering',integrity},null,2)+'\n');
}
export async function syncStaticRendering(){
 for(const target of ['../../scenes/city/vendor/shared-rendering/','../../scenes/workbench/public/vendor/shared-rendering/'])
  await mirrorRendering(new URL(target,import.meta.url),target.includes('workbench')?[...illustrationModules,...materialModules]:illustrationModules);
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await syncStaticRendering();
