// @ts-check
import * as T from '../vendor/three.js';
const woodImages={};
const listeners=new Set();
export function onShipyardTextureLoaded(callback){listeners.add(callback);return ()=>listeners.delete(callback);}
let ready;
export function preloadShipyardTextures(){
  return ready??=Promise.all(['oak','ash'].map(async kind=>{
    woodImages[kind]=await new T.ImageLoader().loadAsync(new URL(`./assets/wood-gouache-${kind}.webp`,import.meta.url).href);
  }));
}

/** Native painted atlases. No extra meshes for seams, hoops or crate bracing. */
export function textureCanvas(kind,{color='#b8a07b',beam=3.5,ports=false,length=10,depth=1,height=1.2,end=false}={}){
  const canvas=document.createElement('canvas');canvas.width=kind==='hull'&&ports?1024:512;canvas.height=512;
  const c=canvas.getContext('2d');if(!c)throw new Error('Canvas 2D unavailable');
  if(canvas.width===1024)c.scale(2,1);
  let seed=1234;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  c.fillStyle=color;c.fillRect(0,0,512,512);
  if(['wood','hull','deck','crate','barrel','cabin'].includes(kind)){
    const source=woodImages[['wood','crate','barrel'].includes(kind)?'oak':'ash'];
    if(!source)throw new Error('Load the project wood textures before creating vessels');
    c.drawImage(source,0,0,512,512);c.globalCompositeOperation='multiply';c.fillStyle=color;c.fillRect(0,0,512,512);c.globalCompositeOperation='source-over';
  }
  if(kind==='rope')c.clearRect(0,0,512,512);
  if(kind==='sail'){
    const gradient=c.createLinearGradient(0,0,0,512);gradient.addColorStop(0,'#fafaf5');gradient.addColorStop(.65,'#f3f4ef');gradient.addColorStop(1,'#e9ece5');c.fillStyle=gradient;c.fillRect(0,0,512,512);
    // Warp and weft, hand-woven linen rather than random point noise.
    for(let i=0;i<512;i+=2){c.fillStyle=i%4?'#ffffff18':'#6972690c';c.fillRect(i,0,1,512);c.fillRect(0,i,512,1);}
    for(let i=0;i<4500;i++){c.fillStyle=rand()>.5?'#ffffff12':'#66706a08';c.fillRect(rand()*512,rand()*512,.5+rand(),2+rand()*6);}
    c.strokeStyle='#9aa39b55';c.lineWidth=1;
    for(let x=0;x<=512;x+=85){c.fillStyle='#b4bab226';c.fillRect(x-4,0,8,512);for(const dx of [-3,3]){c.setLineDash([2,3]);c.beginPath();c.moveTo(x+dx,0);c.lineTo(x+dx,512);c.stroke();}}
    c.setLineDash([]);c.strokeStyle='#8c968b55';c.strokeRect(6,6,500,500);c.strokeRect(10,10,492,492);
    // A discreet repair and reinforced corners, all painted on the cloth.
    c.fillStyle='#f8f8f1';c.fillRect(90,365,48,60);c.strokeStyle='#9da498';c.setLineDash([2,3]);c.strokeRect(93,368,42,54);c.setLineDash([]);
    c.fillStyle='#c1c8be35';for(const [x,y] of [[0,0],[512,0],[0,512],[512,512]]){c.beginPath();c.moveTo(x,y);c.lineTo(x+(x?-32:32),y);c.lineTo(x,y+(y?-32:32));c.fill();}
  }else if(kind==='rope'){
    for(let r=78;r<=200;r+=24){c.beginPath();c.arc(256,256,r,0,Math.PI*2);c.strokeStyle='#716248';c.lineWidth=22;c.stroke();c.strokeStyle='#c6ae7d';c.lineWidth=16;c.stroke();
      for(let a=0;a<Math.PI*2;a+=.065){c.beginPath();c.moveTo(256+Math.cos(a)* (r-7),256+Math.sin(a)*(r-7));c.lineTo(256+Math.cos(a+.025)*(r+7),256+Math.sin(a+.025)*(r+7));c.strokeStyle='#8f7956';c.lineWidth=2;c.stroke();}}
  }else{
    if(kind==='hull'||kind==='deck'){
      const spacing=kind==='hull'?512/6:512*.23/beam;
      c.strokeStyle='#40392e80';c.lineWidth=kind==='hull'?2:1.2;
      for(let y=0;y<=512;y+=spacing){c.beginPath();c.moveTo(0,y);c.lineTo(512,y);c.stroke();
        for(let x=70+(Math.floor(y/spacing)%3)*115;x<512;x+=290){c.beginPath();c.moveTo(x,y);c.lineTo(x,y+spacing);c.stroke();}}
      if(kind==='hull'&&ports)for(let i=0;i<6;i++)porthole(512*(.28+i*.055),512*.12,.105,length,depth);
    }
    if(kind==='crate'){
      for(let x=0;x<=512;x+=85){c.fillStyle='#503d2766';c.fillRect(x,0,3,512);}
      c.strokeStyle='#8b653e';c.lineWidth=40;c.strokeRect(22,22,468,468);c.beginPath();c.moveTo(35,480);c.lineTo(480,35);c.stroke();
      for(const [x,y] of [[24,24],[488,24],[24,488],[488,488],[65,447],[447,65]]){c.fillStyle='#49443b';c.beginPath();c.arc(x,y,5,0,Math.PI*2);c.fill();}
    }
    if(kind==='barrel'){
      for(let x=0;x<=512;x+=43){c.fillStyle='#48382288';c.fillRect(x,0,2,512);}
      for(const y of [55,256,457]){c.fillStyle='#444940';c.fillRect(0,y-12,512,24);c.fillStyle='#a4a18a88';c.fillRect(0,y-11,512,3);for(let x=20;x<512;x+=64){c.fillStyle='#b5ad91';c.fillRect(x,y-2,3,3);}}
    }
    if(kind==='basket'){
      for(let y=0;y<512;y+=18)for(let x=0;x<512;x+=18){c.fillStyle=(x+y)%36?'#786446':'#d7bc83';c.fillRect(x+2,y+2,14,7);c.fillStyle='#5f503b88';c.fillRect(x+1,y+10,15,2);}
    }
    if(kind==='cabin'){
      for(const u of [.24,.76])porthole(512*u,512*.37,.15,length,height);
      c.fillStyle='#937445';c.fillRect(0,485,512,12);
      if(end){c.fillStyle='#765433';c.fillRect(512*.40,512*.46,512*.20,512*.54);c.fillStyle='#c0a05a';c.fillRect(512*.56,512*.72,7,7);}
    }
  }
  function porthole(x,y,r,w,h){
    // Draw in world metres so the final mapping produces a circle, not an oval.
    c.save();c.translate(x,y);c.scale(512/w,512/h);
    c.fillStyle='#bd9a55';c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.fill();
    c.fillStyle='#3c5557';c.beginPath();c.arc(0,0,r*.76,0,Math.PI*2);c.fill();
    c.fillStyle='#81a8a8';c.beginPath();c.arc(-r*.12,-r*.1,r*.57,0,Math.PI*2);c.fill();
    c.strokeStyle='#d9dfc3';c.lineWidth=r*.10;c.beginPath();c.moveTo(-r*.4,-r*.26);c.lineTo(r*.1,-r*.49);c.stroke();c.restore();
  }
  return canvas;
}
export function paintedMap(kind,options={}){
  const tex=new T.CanvasTexture(textureCanvas(kind,options));tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;return tex;
}
const shared=new Map();
export function getShipyardTextureStats(){return {entries:shared.size,leases:[...shared.values()].reduce((sum,entry)=>sum+entry.references,0),canvasPixels:[...shared.values()].reduce((sum,entry)=>sum+(entry.texture.isCanvasTexture?entry.texture.image.width*entry.texture.image.height:0),0)};}
export function retainPaintedMap(kind,options={}){
  const key=JSON.stringify([kind,options]);let entry=shared.get(key);
  if(!entry){
    const file=kind==='sail'?'sail-linen.png':kind==='flag'?'keynlock-flag.png':kind==='wood'?'wood-gouache-oak.webp':kind==='ash'?'wood-gouache-ash.webp':null;
    const texture=file?new T.TextureLoader().load(new URL(`./assets/${file}`,import.meta.url).href,()=>{for(const notify of listeners)notify();}):paintedMap(kind,options);
    texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
    if(kind==='wood'||kind==='ash')texture.wrapS=texture.wrapT=T.MirroredRepeatWrapping;
    // The pale border is part of the source illustration, not the state flag.
    if(kind==='flag'){texture.offset.set(28/1536,33/1024);texture.repeat.set(1480/1536,963/1024);}
    entry={texture,references:0};shared.set(key,entry);entry.texture.userData.shipyardKey=key;
  }
  entry.references++;return entry.texture;
}
export function releasePaintedMap(texture){
  const key=texture.userData.shipyardKey,entry=shared.get(key);
  if(entry&&--entry.references===0){texture.dispose();shared.delete(key);}
}
