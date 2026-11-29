import {cp,mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
export const modules=['registry.js','session.js','backup.js','surfaces.js','lifecycle.js','progress-panel.js','vendor/village-versioned-save.js'];
export async function mirrorGame(target){
 const integrity={};
 for(const path of modules){const bytes=await readFile(new URL(path,import.meta.url));const destination=new URL(path,target);await mkdir(new URL('./',destination),{recursive:true});await cp(new URL(path,import.meta.url),destination);integrity[path]=createHash('sha256').update(bytes).digest('hex');}
 await writeFile(new URL('manifest.json',target),JSON.stringify({source:'js/3d/core/game',integrity},null,2)+'\n');
}
