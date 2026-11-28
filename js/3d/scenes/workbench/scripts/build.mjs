import {mirrorRendering,illustrationModules,materialModules} from '../../../core/rendering/sync.mjs';
import {syncMaterials} from '../../../shared/materials/sync.mjs';
import fs from 'node:fs';
import path from 'node:path';
await syncMaterials({mode:'sync',consumerPrefix:'js/3d/scenes/workbench/'});
await mirrorRendering(new URL('../public/vendor/shared-rendering/',import.meta.url),[...illustrationModules,...materialModules]);
const source=path.resolve('public');
const output=path.resolve('dist');
// Recreate only the generated directory: removed scene modules must never
// linger in a deployment from a previous build.
if(fs.existsSync(output)){
  const info=fs.lstatSync(output);
  if(!info.isDirectory()||info.isSymbolicLink())
    throw new Error('Refusing to overwrite a non-directory build output');
  fs.rmSync(output,{recursive:true});
}
fs.mkdirSync(output,{recursive:true});
fs.cpSync(source,output,{recursive:true,force:true});
console.log('Static workbench built in dist/');
