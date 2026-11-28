import {mkdtemp,cp,rm,readFile,writeFile,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,sep,extname} from 'node:path';
export function locationMeta(html,name,href){
 const tag=`<meta name="keynlock-${name}-url" content="${href}">`;
 return html.replace('</head>',tag+'\n</head>');
}
const types={'.html':'text/html','.js':'text/javascript','.json':'application/json','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.css':'text/css','.mp3':'audio/mpeg','.wav':'audio/wav','.glb':'model/gltf-binary','.woff2':'font/woff2'};
/** Deliver the actual archive build, never a hand-maintained scene snapshot. */
export function archiveLocationAssets({enabled=true}={}){
 let directory,output,command;
 async function prepare(){
  if(directory)return directory;
  const temporary=await mkdtemp(join(tmpdir(),'keynlock-archive-location-'));
  directory=join(temporary,'archive');
  const {build}=await import(new URL('../../../../art-archive/scripts/build.mjs',import.meta.url));
  await build(directory);
  const index=join(directory,'index.html');
  await writeFile(index,locationMeta(await readFile(index,'utf8'),'lair','../'));
  return directory;
 }
 return {
  name:'keynlock-archive-location',
  configResolved(config){output=resolve(config.root,config.build.outDir);command=config.command;},
  async configureServer(server){
   const root=await prepare();
   server.middlewares.use('/art-archive',async(req,res,next)=>{
    try{
     const pathname=decodeURIComponent(new URL(req.url,'http://local').pathname);
     const file=resolve(root,'.'+(pathname==='/'||pathname===''?'/index.html':pathname));
     if(!file.startsWith(root+sep)){res.statusCode=403;res.end();return;}
     if(!(await stat(file)).isFile()){next();return;}
     res.setHeader('Content-Type',types[extname(file)]||'application/octet-stream');res.end(await readFile(file));
    }catch(error){if(error.code==='ENOENT'){next();return;}next(error);}
   });
  },
  async closeBundle(){
   try{if(enabled&&command==='build')await cp(await prepare(),join(output,'art-archive'),{recursive:true});}
   finally{if(directory)await rm(resolve(directory,'..'),{recursive:true,force:true});directory=null;}
  },
 };
}
