import {createWatercolor} from './watercolor.js';
const STYLES=[
 {paper:'#eadcb5',ink:'#385e8a',palette:['#385e8a','#b64b36','#567554','#97516b'],width:58,kind:'flat'},
 {paper:'#1b2533',ink:'#e0b49a',palette:['#e0b49a','#ce6858','#acb7a5','#ba95b0'],width:52,kind:'calligraphy'},
 {paper:'#e4e2d9',ink:'#303d45',palette:['#303d45','#c95329','#697964','#9f534b'],width:74,kind:'dry'},
 {paper:'#f8f5ef',ink:'#369a93',palette:['#369a93','#e47b62','#e2b64e','#4b91c6'],width:70,kind:'wet'},
 {paper:'#39222e',ink:'#dfa271',palette:['#dfa271','#a3b9b2','#b57e9e','#ddd0a3'],width:66,kind:'ribbon'},
];
export function createParchment({THREE,renderer}={}){
 const canvas=document.createElement('canvas');canvas.id='parchment';canvas.setAttribute('aria-hidden','true');document.querySelector('#scene').after(canvas);
 const cursor=document.createElement('div');cursor.id='paintbrush';cursor.setAttribute('aria-hidden','true');cursor.innerHTML='<i></i><b></b><span></span>';document.body.append(cursor);
 const clear=document.createElement('button');clear.id='clear-paper';clear.textContent='Чистый лист';clear.hidden=true;document.querySelector('header').append(clear);
 const ctx=canvas.getContext('2d',{alpha:false}),watercolor=createWatercolor({THREE,renderer});let waterDistance=0;
 let overUI=false,enabled=false,w=0,h=0,dpr=1,last=null,color='',counter=0,script=null,tip=null,style=0,cfg=STYLES[0],legacy=false,stamps=[],blooms=[];

 let randomSeed=9281;const random=()=>{randomSeed=(Math.imul(randomSeed,1664525)+1013904223)>>>0;return randomSeed/4294967296;};
 function background(){
  ctx.setTransform(dpr,0,0,dpr,0,0);const base=legacy?'#e8c66f':cfg.paper;
  const paper=document.createElement('canvas');paper.width=paper.height=256;const p=paper.getContext('2d'),data=p.createImageData(256,256);
  const rgb=base.slice(1).match(/../g).map(c=>parseInt(c,16));
  for(let i=0;i<data.data.length;i+=4){const n=(random()-.5)*(style===2?24:14);for(let k=0;k<3;k++)data.data[i+k]=rgb[k]+n;data.data[i+3]=255;}p.putImageData(data,0,0);ctx.fillStyle=ctx.createPattern(paper,'repeat');ctx.fillRect(0,0,w,h);
  const glow=ctx.createRadialGradient(w*.4,h*.38,20,w*.5,h*.5,Math.max(w,h)*.8);glow.addColorStop(0,'#fff2bd08');glow.addColorStop(.7,'#00000000');glow.addColorStop(1,'#22141128');ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
  ctx.strokeStyle=style===1||style===4?'#ffffff09':'#55391910';ctx.lineWidth=.45;
  for(let i=0;i<420;i++){const x=random()*w,y=random()*h;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+random()*21,y+random()*2);ctx.stroke();}
  if(!legacy&&style===2){ctx.strokeStyle='#34434b12';for(let y=100;y<h;y+=38){ctx.beginPath();ctx.moveTo(w*.05,y);ctx.lineTo(w*.95,y);ctx.stroke();}}
  if(!legacy&&style!==3){ctx.save();ctx.globalAlpha=.045;ctx.fillStyle=cfg.ink;ctx.translate(w*.76,h*.4);const radius=Math.min(w,h)*.12;ctx.beginPath();ctx.arc(0,-radius*.3,radius*.6,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.moveTo(-radius*.25,0);ctx.lineTo(radius*.25,0);ctx.lineTo(radius*.44,radius);ctx.lineTo(-radius*.44,radius);ctx.closePath();ctx.fill();ctx.restore();}
 }
 function resize(){const copy=document.createElement('canvas');copy.width=canvas.width;copy.height=canvas.height;copy.getContext('2d').drawImage(canvas,0,0);const oldW=w,oldH=h;w=innerWidth;h=innerHeight;dpr=Math.min(devicePixelRatio,1.5);canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);background();if(enabled&&oldW)ctx.drawImage(copy,0,0,copy.width,copy.height,0,0,w,h);if(enabled&&style===3&&(oldW!==w||oldH!==h))watercolor.reset(canvas,false);last=null;}
 function makeStamp(ink,dry=false){const c=document.createElement('canvas');c.width=128;c.height=80;const b=c.getContext('2d');const count=dry?21:48;
  for(let i=0;i<count;i++){if(i%13===0)continue;const yy=8+i/count*62,edge=Math.pow(Math.abs((yy-40)/34),2)*15;b.globalAlpha=dry?.28+random()*.45:.35+random()*.45;b.strokeStyle=ink;b.lineWidth=dry?.25+random()*.7:.35+random()*.9;b.beginPath();b.moveTo(9+edge+random()*(dry?32:10),yy);b.bezierCurveTo(40,yy-1,78,yy+2,118-edge-random()*(dry?35:12),yy);b.stroke();}return c;
 }
 function setColor(next){color=next;cursor.style.setProperty('--brush-color',color);stamps=[makeStamp(color,style===2)];if(style===4)stamps.push(makeStamp(cfg.palette[(cfg.palette.indexOf(next)+1)%4]),makeStamp(cfg.palette[(cfg.palette.indexOf(next)+2)%4]));}
 function dab(x,y,angle,width){if(style===3){watercolor.drop(x,y,width*.9,color,.16);return;}ctx.save();ctx.translate(x,y);ctx.rotate(style===1?-.65:angle);
  if(style===1){ctx.globalAlpha=.85;ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(0,0,width*.43,width*.13,0,0,Math.PI*2);ctx.fill();}
  else if(style===3){ctx.globalAlpha=.16;ctx.fillStyle=color;ctx.beginPath();ctx.arc(0,0,width*.28,0,Math.PI*2);ctx.fill();ctx.globalAlpha=.16;ctx.strokeStyle=color;ctx.lineWidth=.55;ctx.stroke();}
  else if(style===4){stamps.forEach((s,i)=>{ctx.globalAlpha=.8;ctx.drawImage(s,-width*.48,(i-1)*width*.18-width*.1,width*.96,width*.2);});}
  else{ctx.globalAlpha=style===2?.68:.9;ctx.drawImage(stamps[0],-width*.6,-width*.31,width*1.2,width*.62);}
  ctx.restore();
 }
 function line(a,b,width){const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy),angle=Math.atan2(dy,dx);if(!d)return;
  if(style===3){waterDistance+=d;if(waterDistance>16){watercolor.drop(b.x,b.y,width*(script?1.25:.95),script?color:null,.26);waterDistance=0;}tip={x:b.x,y:b.y,angle};return;}
  const count=Math.min(360,Math.ceil(d/Math.max(1,width*(style===3?.18:.065))));for(let i=1;i<=count;i++){const f=i/count;dab(a.x+dx*f,a.y+dy*f,angle,width*(.93+Math.sin(f*5+counter)*.06));}
  if(style===0||style===2){ctx.save();ctx.strokeStyle=cfg.paper;ctx.globalAlpha=style===2?.25:.14;ctx.lineWidth=.5;for(let j=0;j<(style===2?9:5);j++){const offset=(j-2)*width*.07;ctx.beginPath();ctx.moveTo(a.x-Math.sin(angle)*offset,a.y+Math.cos(angle)*offset);ctx.lineTo(b.x-Math.sin(angle)*offset,b.y+Math.cos(angle)*offset);ctx.stroke();}ctx.restore();}
  if(style===3&&blooms.length<80)blooms.push({x:b.x,y:b.y,r:width*.3,age:0,color});
  counter+=.045;tip={x:b.x,y:b.y,angle};
 }
 function move(e){if(!enabled||e.pointerType==='touch')return;overUI=Boolean(e.target.closest('nav,button,a,footer,header'));if(overUI){last=null;cursor.style.opacity=0;return;}if(script)return;
  const p={x:e.clientX,y:e.clientY};if(last){const distance=Math.hypot(p.x-last.x,p.y-last.y);const width=style===1?Math.max(3,cfg.width/(1+distance*.1)):Math.max(style===2?25:16,cfg.width-distance*.18);line(last,p,width);}else dab(p.x,p.y,0,style===1?5:18);last=p;tip={...p,angle:tip?.angle||0};cursor.style.opacity=1;
 }
 function flourish(button,index){if(!enabled)return;const r=button.getBoundingClientRect();setColor(cfg.palette[(index+1)%4]);script={time:0,previous:null,x:r.left-12,y:r.top+r.height*.65,width:r.width+38,height:r.height,index,cx:r.left+r.width/2,cy:r.top+r.height/2};last=null;cursor.style.opacity=overUI?0:1;}
 function programmed(s,u){
  if(style===1){const a=-Math.PI*.85+u*Math.PI*2.2;return {x:s.cx+Math.cos(a)*(s.width*.55)*(1-u*.1),y:s.cy+Math.sin(a)*(s.height*.8)};}
  if(style===2){const v=u<.55?u/.55:(u-.55)/.45;return {x:s.x+s.width*(u<.55?v:1-v),y:s.y+(u<.55?-8:14)+Math.sin(v*8)*3};}
  if(style===3){const a=u*Math.PI*4,r=(1-u*.65)*s.height*.95;return {x:s.cx+Math.cos(a)*s.width*.35*(1-u*.5),y:s.cy+Math.sin(a)*r};}
  if(style===4)return {x:s.x+s.width*u,y:s.y+Math.sin(u*Math.PI*2.5)*s.height*.9};
  return {x:s.x+s.width*u,y:s.y+Math.sin(u*Math.PI*2.1)*s.height*.45-Math.sin(u*Math.PI)*s.height*.25};
 }
 function update(dt){if(!enabled)return;
  blooms=blooms.filter(b=>{b.age+=dt;if(b.age>1.1)return false;ctx.save();ctx.globalAlpha=.008;ctx.strokeStyle=b.color;ctx.lineWidth=.6;ctx.beginPath();ctx.arc(b.x,b.y,b.r*(1+b.age*.6),0,Math.PI*2);ctx.stroke();ctx.restore();return true;});
  if(script){script.time+=dt;const u=Math.min(1,script.time/1.02),point=programmed(script,u);if(script.previous){const jump=style===2&&u>.55&&script.previousU<.55; if(!jump)line(script.previous,point,style===1?7+Math.sin(u*Math.PI*2)**2*45:style===3?45:32+Math.sin(Math.PI*u)*45);}script.previous=point;script.previousU=u;
   if(u===1){script=null;last=null;setColor(cfg.ink);}}
  const gpuRendered=style===3?watercolor.render(ctx,dt):false;
  if(tip)cursor.style.transform=`translate(${tip.x}px,${tip.y}px) rotate(${style===1?-.5:tip.angle*.1-.65}rad)`;return gpuRendered;
 }
 function activate(value,nextStyle=0,oldPaper=false){enabled=value;style=nextStyle;cfg=STYLES[style];legacy=oldPaper;canvas.hidden=!value||style===3;if(!value||style!==3)watercolor.deactivate();clear.hidden=!value;cursor.hidden=!value;script=null;last=null;tip=null;blooms=[];cursor.style.opacity=0;document.body.classList.toggle('painting',value);cursor.dataset.style=String(style);if(value){background();setColor(cfg.ink);if(style===3)watercolor.reset(canvas);}}

 const leave=()=>{last=null;if(!script)cursor.style.opacity=0;};clear.onclick=()=>{script=null;last=null;blooms=[];background();if(style===3)watercolor.reset(canvas,false);};addEventListener('pointermove',move);addEventListener('resize',resize);document.addEventListener('pointerleave',leave);resize();activate(false);
 return {activate,flourish,update,dispose(){removeEventListener('pointermove',move);removeEventListener('resize',resize);document.removeEventListener('pointerleave',leave);watercolor.dispose();canvas.remove();cursor.remove();clear.remove();}};
}
