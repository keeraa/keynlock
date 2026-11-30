import {createPaintMetrics} from './paint-metrics.js';
import * as THREE from './vendor/three.module.js';
import {createDevHud} from './vendor/dev-hud.js';
import {createKeyModel,disposeKeyModel} from './collection/js/key-geometry.js';
import {defaultDesign,KEY_TEMPLATES} from './collection/js/key-data.js';
import {createParchment} from './parchment.js';

const concepts=[
 {name:'Сухая кисть',tag:'ТИХИЙ ЖЕСТ / ГРАФИЧЕСКОЕ МЕНЮ',title:'Оставить<br><em>свой след.</em>',text:'Один мазок. Один поворот.<br>И город становится ближе.',bg:'#102625',accent:'#c8eb92',note:'Резкий мазок срезает кадр; ключ поворачивается за ним.',label:'ПИГМЕНТ НА ТЁМНОЙ БУМАГЕ'},
 {name:'Цветовая глубина',tag:'ПРОХОД МЕЖДУ СЛОЯМИ',title:'У тайны есть<br><em>глубина.</em>',text:'За каждым цветом — следующий.<br>За каждым замком — целый мир.',bg:'#241f38',accent:'#e9a2a3',note:'Камера проходит сквозь многослойную цветную скважину.',label:'БУМАЖНЫЙ ТЕАТР / ГУАШЬ'},
 {name:'Город на полях',tag:'ЗАПИСКИ НЕИЗВЕСТНОГО МАСТЕРА',title:'Пока город<br><em>спит.</em>',text:'На полях чужой карты<br>начинается ваша история.',bg:'#e1dbcb',accent:'#a94432',note:'Проезд вдоль рисованного города, затем заливка киноварью.',label:'АРХИТЕКТУРНЫЙ ЭТЮД / КИНОВАРЬ'},
 {name:'Связка историй',tag:'КАЖДЫЙ КЛЮЧ ЧТО-ТО ПОМНИТ',title:'ЧУЖИЕ<br>ДВЕРИ.<br><em>ВАШ ХОД.</em>',text:'Несколько ключей.<br>Бесконечно много историй.',bg:'#391d28',accent:'#e4a44a',note:'Связка поворачивается, выбранный ключ уходит в крупный план.',label:'ЛАТУННЫЙ МОБИЛЬ / КАРМИН'},
 {name:'Складки цвета',tag:'ЗА ПРЕДЕЛАМИ ПЛОСКОСТИ',title:'Открыть<br><em>невидимое.</em>',text:'Краска скрывает форму.<br>Движение выдаёт секрет.',bg:'#17243b',accent:'#f6c85c',note:'Окрашенные плоскости складываются и открывают новый кадр.',label:'ЖИВОПИСНАЯ СЦЕНОГРАФИЯ'},
 {name:'Стол коллекционера',tag:'ДЕСЯТЬ КЛЮЧЕЙ / ДЕСЯТЬ ИСТОРИЙ',title:'Ничейных<br><em>ключей нет.</em>',text:'У каждого — своя бородка.<br>И дверь, которую он помнит.',bg:'#30291f',accent:'#dbb56c',note:'Оригинальные ключи коллекции на деревянном столе. Камера строго сверху.',label:'КОЛЛЕКЦИЯ KEYNLOCK / ВИД СВЕРХУ'},
 {name:'Гуашь на пергаменте',tag:'ЗАПИСКИ, КОТОРЫЕ ОСТАВЛЯЮТ СЛЕД',title:'История<br><em>в ваших руках.</em>',text:'Курсор становится кистью.<br>Каждое движение оставляет цвет.',bg:'#e8c66f',accent:'#9e3d33',note:'Движение мыши оставляет гуашь; клик рисует поставленный цветной мазок у кнопки.',label:'ПЕРГАМЕНТ / ЖИВАЯ ГУАШЬ'},
 {name:'Плоская кисть',tag:'ЭТЮД В ГУСТОЙ ГУАШИ',title:'Цвет имеет<br><em>значение.</em>',text:'Широкий след и живая щетина.<br>Выберите пункт обычным кликом.',bg:'#eadcb5',accent:'#ad4935',note:'Густой гуашевый след за курсором. Выбор пункта — обычным кликом.',label:'РИСУЮЩЕЕ МЕНЮ / ПЛОСКАЯ КИСТЬ',brushStyle:0},
 {name:'Живая акварель',tag:'ВОДА, БУМАГА И НЕМНОГО МАГИИ',title:'Секреты<br><em>растекаются.</em>',text:'Цвета встречаются и перетекают.<br>Выберите пункт одним кликом.',bg:'#f8f5ef',accent:'#795392',note:'Бирюза, коралл, охра и голубой смешиваются на бумаге. Меню открывается по клику.',label:'РИСУЮЩЕЕ МЕНЮ / ЖИВАЯ АКВАРЕЛЬ',brushStyle:3},
 {name:'Цветные ленты',tag:'ТРИ ПИГМЕНТА / ОДНО ДВИЖЕНИЕ',title:'У каждого<br><em>свой почерк.</em>',text:'Три цвета следуют за вашей кистью.<br>Нажмите на пункт меню.',bg:'#39222e',accent:'#edc68c',note:'Многоцветная лента за курсором и цветной завиток при обычном клике.',label:'РИСУЮЩЕЕ МЕНЮ / МНОГОЦВЕТНАЯ КИСТЬ',brushStyle:4},
];
const sections=[['ГЛАВА ПЕРВАЯ','Чужие подписи','В окне напротив погас свет. На вашем столе — адрес, латунный ключ и записка без подписи.'],['НЕЗАКОНЧЕННЫЙ ЭТЮД','Последний след','Дождь смыл следы на мостовой. Но на полях карты осталась отметка: мастерская у старого моста.'],['ИНСТРУМЕНТЫ МАСТЕРА','Тонкая работа','Латунь, пигмент и терпение. Здесь начинается каждая история, которую город предпочёл бы забыть.'],['ДЕТАЛИ ИМЕЮТ ЗНАЧЕНИЕ','Ваш ритм','Настройте движение фона. Переход между разделами всегда запускается одним нажатием.']];
const drawingGallery=location.pathname.endsWith('/drawings.html');
const $=s=>document.querySelector(s), lerp=THREE.MathUtils.lerp,clamp=THREE.MathUtils.clamp;
const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));renderer.outputColorSpace=THREE.SRGBColorSpace;$('#scene').append(renderer.domElement);
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(40,innerWidth/innerHeight,.1,100);camera.position.set(0,0,18);
scene.add(new THREE.HemisphereLight('#fff1d7','#1a2435',2.3));const sun=new THREE.DirectionalLight('#ffe6b9',3.2);sun.position.set(-3,6,10);scene.add(sun);const rim=new THREE.DirectionalLight('#88b5cf',2);rim.position.set(6,-2,4);scene.add(rim);
const hud=createDevHud({renderer,scene,budgetMs:16.7});
const paintMetrics=createPaintMetrics();
const parchment=createParchment({THREE,renderer});
let collectionModels=[],tableKeys=[];
renderer.shadowMap.type=THREE.PCFShadowMap;renderer.shadowMap.autoUpdate=false;sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.left=-12;sun.shadow.camera.right=12;sun.shadow.camera.top=12;sun.shadow.camera.bottom=-12;sun.shadow.camera.far=40;sun.shadow.bias=-.0003;
let group,mode=0,hover=-1,section=-1,transition=null,clock=0,previous=performance.now(),paused=matchMedia('(prefers-reduced-motion:reduce)').matches;
const materials=[],textures=[],geometries=[];let animated=[],paint,hero,portal=[],panels=[],city;
let seed=1381;function rand(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;}
function paintTexture(color){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=512;const ctx=canvas.getContext('2d');ctx.fillStyle=color;ctx.fillRect(0,0,512,512);
 for(let i=0;i<4200;i++){ctx.globalAlpha=.015+rand()*.055;ctx.strokeStyle=rand()>.5?'#fff4d2':'#0b1322';ctx.lineWidth=.3+rand()*3;const x=rand()*512,y=rand()*512;ctx.beginPath();ctx.moveTo(x,y);ctx.bezierCurveTo(x+30,y-3,x+65,y+5,x+20+rand()*170,y-2+rand()*4);ctx.stroke();}
 const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;tex.wrapS=tex.wrapT=THREE.MirroredRepeatWrapping;tex.anisotropy=4;textures.push(tex);return tex;
}
function mat(color,metal=0){const m=new THREE.MeshStandardMaterial({color:'#ffffff',map:paintTexture(color),roughness:metal?.65:.98,metalness:metal,side:THREE.DoubleSide});materials.push(m);return m;}
function mesh(geo,material,parent=group,x=0,y=0,z=0){geometries.push(geo);const m=new THREE.Mesh(geo,material);m.position.set(x,y,z);parent.add(m);return m;}
function block(w,h,d,m,parent=group,x=0,y=0,z=0){return mesh(new THREE.BoxGeometry(w,h,d),m,parent,x,y,z);}
function stroke(material,x,y,w,h,angle=0,z=0){const shape=new THREE.Shape();for(let i=0;i<=30;i++){const xx=-w/2+i*w/30,yy=-h/2+rand()*.11;i?shape.lineTo(xx,yy):shape.moveTo(xx,yy);}for(let i=30;i>=0;i--)shape.lineTo(-w/2+i*w/30,h/2-rand()*.14);shape.closePath();const p=mesh(new THREE.ShapeGeometry(shape),material,group,x,y,z);p.rotation.z=angle;return p;}
function key(parent,material,style=0){
 const k=new THREE.Group();parent.add(k);
 const ring=mesh(new THREE.TorusGeometry(.48,.115,8,40),material,k,0,1.3,0);ring.scale.y=style===1?1.35:1;
 block(.18,2.05,.18,material,k,0,-.02,0);block(.67,.22,.21,material,k,.23,-.87,0);block(.2,.3,.21,material,k,.46,-.66,0);
 if(style===2)block(.23,.4,.21,material,k,.18,-.56,0);
 return k;
}
function keyholePath(){const p=new THREE.Path();for(let i=0;i<=60;i++){const a=-Math.PI/3+i/60*Math.PI*5/3;const x=Math.cos(a)*2.04,y=1.5+Math.sin(a)*2.04;i?p.lineTo(x,y):p.moveTo(x,y);}p.lineTo(-1.47,-3.45);p.lineTo(1.47,-3.45);p.closePath();return p;}
function frame(material,z,size=1){const s=new THREE.Shape();s.moveTo(-30,-20);s.lineTo(30,-20);s.lineTo(30,20);s.lineTo(-30,20);s.closePath();const hole=keyholePath();hole.getPoints();s.holes.push(hole);const m=mesh(new THREE.ExtrudeGeometry(s,{depth:.16,bevelEnabled:true,bevelThickness:.05,bevelSize:.035,bevelSegments:1,curveSegments:32}),material,group,0,0,z);m.scale.setScalar(size);return m;}
function dispose(){collectionModels.forEach(disposeKeyModel);collectionModels=[];tableKeys=[];if(group)scene.remove(group);geometries.splice(0).forEach(x=>x.dispose());materials.splice(0).forEach(x=>x.dispose());textures.splice(0).forEach(x=>x.dispose());}
function build(index){
 paintMetrics.reset();dispose();mode=index;parchment.activate(index===6||index>=7,concepts[index].brushStyle??0,index===6);renderer.shadowMap.enabled=index===5;sun.castShadow=index===5;renderer.shadowMap.needsUpdate=true;hover=-1;section=-1;animated=[];portal=[];panels=[];paint=null;hero=null;city=null;seed=1381;clock=0;
 group=new THREE.Group();group.name=concepts[index].name;scene.add(group);scene.background=new THREE.Color(concepts[index].bg);
 const gold=mat('#c59b58',.5),ink=mat('#112c30'),cream=mat('#e5ddc4');
 if(index===0){
  const lime=mat('#b6d285'),teal=mat('#27564e');
  stroke(teal,3,.8,7.5,4.7,-.48,-1);stroke(lime,3.4,.3,6.5,1.9,-.48,-.5);stroke(ink,3,-.3,7.8,.15,-.48,-.35);
  for(let i=0;i<16;i++)stroke(i%2?lime:teal,1.2+rand()*5,-2.5+rand()*5,.05+rand()*.2,.02+rand()*.09,rand(),-.3);
  hero=key(group,gold,2);hero.position.set(3.4,.15,.7);hero.scale.setScalar(1.8);hero.rotation.set(.25,-.3,-.85);
  paint=stroke(lime,3.4,.3,.02,2,-.48,2);paint.visible=false;
 }else if(index===1){
  const palette=['#543657','#9c4b68','#df8b88','#edb8a4','#c59667'];
  palette.forEach((c,i)=>{const p=frame(mat(c),-i*1.1,1-i*.14);p.position.set(0,-.9,0-i*1.1);portal.push(p);});
  hero=key(group,gold);hero.position.set(0,-.6,-5.9);hero.scale.setScalar(.38);hero.rotation.z=.4;
  group.scale.setScalar(.85);group.position.z=-2;
 }else if(index===2){
  const wall=mat('#b7c1b5'),roof=mat('#6a7f7e'),red=mat('#a94b39');city=new THREE.Group();group.add(city);city.position.set(3,-1.7,-1);city.rotation.set(.17,-.45,0);
  block(8,.12,4,cream,city,0,-.1,0);
  for(let i=0;i<9;i++){const x=(i%3)*1.5-1.5,z=Math.floor(i/3)*-1.3,h=1.5+rand()*2.3;const house=block(1.15,h,1.05,wall,city,x,h/2,z);const r=mesh(new THREE.ConeGeometry(.9,.75,4),roof,city,x,h+.35,z);r.rotation.y=Math.PI/4;for(let j=0;j<3;j++)block(.17,.28,.02,ink,city,x-.27+j*.27,h*.65,z+.54);block(.27,.55,.03,red,city,x,.3,z+.55);house.rotation.z=(rand()-.5)*.025;}
  for(let i=0;i<6;i++)stroke(red,2.2+i*.45,-2.3+i*.37,1.2,.045,.65,1);
  hero=key(group,gold);hero.position.set(4.7,2.4,0);hero.rotation.z=-1.3;hero.scale.setScalar(.65);
  paint=stroke(red,3,0,.01,8,0,4);paint.visible=false;
 }else if(index===3){
  const carmine=mat('#7e3440');stroke(carmine,3.6,.2,6.5,6.5,.12,-1.5);
  hero=new THREE.Group();hero.position.set(3.2,.35,0);group.add(hero);
  const ring=mesh(new THREE.TorusGeometry(1.25,.075,8,64),gold,hero,0,2,0);ring.rotation.x=.5;
  for(let i=0;i<7;i++){const a=i/7*Math.PI*2;const k=key(hero,i%3===0?cream:gold,i%3);k.position.set(Math.cos(a)*1.2,.1+Math.sin(a)*.35,Math.sin(a)*.8);k.rotation.set(.15,Math.sin(a)*.5,(i-3)*.2);k.scale.setScalar(.74+rand()*.3);animated.push(k);}
 }else if(index===4){
  const shades=['#345d86','#dd8b6b','#d5b451','#487f79','#324e7b'];
  shades.forEach((c,i)=>{const pivot=new THREE.Group();group.add(pivot);pivot.position.set(-1+i*1.6,0,-1-i*.14);const p=block(1.64,8,.13,mat(c),pivot,.82,0,0);p.rotation.z=.02;panels.push(pivot);for(let j=0;j<4;j++){const str=stroke(j%2?cream:ink,0,0,1.6,.025+rand()*.06,0,0);pivot.add(str);str.position.set(.82,-3+j*1.8,.09);}});
  hero=key(group,gold,1);hero.position.set(3,0,-3);hero.scale.setScalar(1.2);hero.rotation.z=.1;
 }
 if(index===5){
  const wood=mat('#5a412c');wood.map.repeat.set(3,1);
  const table=block(45,30,.3,wood,group,0,0,-.5);table.receiveShadow=true;
  const seam=mat('#2a2119');for(let i=-3;i<=3;i++)block(45,.018,.006,seam,group,0,i*2.7,-.344);
  const spots=[[1.15,2.7,-.4],[4.15,2.75,2.65],[2.3,.65,.85],[4.8,.7,-1.3],[.25,-1.2,-.75],[3.65,-1.35,2.1],[4.7,-2.3,.3],[1.65,-3.2,-2.8],[-4.6,4.8,-.15],[-3.4,-4.15,.25]];
  for(let i=0;i<10;i++){
   const model=createKeyModel(defaultDesign(i));collectionModels.push(model);
   const bounds=new THREE.Box3().setFromObject(model),center=bounds.getCenter(new THREE.Vector3());model.position.sub(center);
   const pivot=new THREE.Group();pivot.add(model);group.add(pivot);pivot.position.set(spots[i][0],spots[i][1],-.15+(i%2)*.02);pivot.rotation.z=spots[i][2];pivot.scale.setScalar(i===6?1.15:1.02);pivot.name=KEY_TEMPLATES[i].name;tableKeys.push(pivot);
  }
 }
 document.body.dataset.mode=index;document.body.dataset.brush=index>=7?String(concepts[index].brushStyle):'';document.body.style.setProperty('--accent',concepts[index].accent);
 $('#eyebrow').textContent=concepts[index].tag;$('#title').innerHTML=concepts[index].title;$('#subtitle').innerHTML=concepts[index].text;$('#side-note').textContent=concepts[index].label;$('#concept-note').textContent=concepts[index].note;
 document.querySelectorAll('#variants button').forEach((b,i)=>b.setAttribute('aria-pressed',String(Number(b.dataset.mode)===index)));
 $('#menu-view').hidden=false;$('#section-view').hidden=true;$('#menu-view').inert=false;$('#variants').inert=false;camera.position.set(0,0,18);camera.lookAt(0,0,0);history.replaceState(null,'',`#${drawingGallery?index-6:index+1}`);resize();
}
function start(kind,value){if(transition)return;if((mode===6||mode>=7)&&kind==='section')parchment.flourish(document.querySelectorAll('nav button')[value],value);transition={kind,value,time:0,switched:false};document.body.classList.add('transitioning');$('#menu-view').inert=true;$('#section-view').inert=true;$('#variants').inert=true;}
function showSection(i){section=i;$('#menu-view').hidden=true;$('#section-view').hidden=false;$('#section-kicker').textContent=sections[i][0];$('#section-title').textContent=sections[i][1];$('#section-text').textContent=sections[i][2];$('#section-extra').replaceChildren();if(i===3){const b=document.createElement('button');b.textContent=paused?'Включить движение фона':'Остановить движение фона';b.onclick=()=>{toggleMotion();b.textContent=paused?'Включить движение фона':'Остановить движение фона';};$('#section-extra').append(b);}$('#announcement').textContent=sections[i][1];}
function toggleMotion(){paused=!paused;$('#motion').textContent=paused?'Анимация выключена':'Анимация включена';$('#motion').setAttribute('aria-pressed',String(paused));}
$('#motion').onclick=toggleMotion;$('#motion').textContent=paused?'Анимация выключена':'Анимация включена';
concepts.forEach((c,i)=>{if(drawingGallery?i<7:i>=7)return;const b=document.createElement('button');b.dataset.mode=String(i);b.innerHTML=`<span>${String(drawingGallery?i-6:i+1).padStart(2,'0')}</span>${c.name}`;b.onclick=()=>{if(i!==mode)start('concept',i);};$('#variants').append(b);});
document.querySelectorAll('nav button').forEach((b,i)=>{b.onpointerenter=()=>hover=i;b.onpointerleave=()=>hover=-1;b.onfocus=()=>hover=i;b.onblur=()=>hover=-1;b.onclick=()=>start('section',i);b.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();start('section',i);}};});
$('#home').onclick=e=>{e.preventDefault();start('back',mode);};$('#back').onclick=()=>start('back',mode);addEventListener('keydown',e=>{if(e.key==='Escape'&&section>=0)start('back',mode);});
function resize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);if(group&&mode!==1){const narrow=innerWidth<800;group.scale.setScalar(narrow?.65:1);group.position.x=narrow?-.4:0;}}
addEventListener('resize',resize);
const ease=x=>x*x*(3-2*x);
function frameLoop(now){const dt=Math.min(.04,(now-previous)/1000);previous=now;if(document.hidden)return;paintMetrics.begin(now);if(!paused)clock+=dt;
 const v=Math.sin(clock*.55),hoverPower=hover>=0?1:0;
 if(hero){if(mode===0){hero.rotation.y=-.3+v*.12+hoverPower*.13;hero.position.y=.15+Math.sin(clock*.7)*.07;}if(mode===1)hero.rotation.z=.4+v*.12;if(mode===2)hero.rotation.y=v*.2;if(mode===3){hero.rotation.y=v*.2+hoverPower*.12;animated.forEach((k,i)=>k.rotation.z=(i-3)*.2+Math.sin(clock*.65+i)*.035);}if(mode===4)hero.rotation.y=v*.15;}
 if(mode===1)portal.forEach((p,i)=>p.rotation.z=Math.sin(clock*.3+i*.2)*.018);
 if(mode===4)panels.forEach((p,i)=>p.rotation.y=Math.sin(clock*.4+i*.4)*.09+(hover>=0?.14:0));
 let targetX=section>=0&&mode<5?1:0,targetY=0,targetZ=section>=0&&mode<5?15:18;
 if(transition){
  const tr=transition;tr.time+=dt;const duration=paused?.18:tr.kind==='concept'?.85:1.65;const u=clamp(tr.time/duration,0,1),a=ease(clamp(u*2,0,1));
  if(tr.kind==='section'&&!tr.switched){
   if(mode===0&&paint){paint.visible=true;paint.scale.x=1+u*1000;paint.rotation.z=-.48+u*.35;}
   if(mode===1){targetZ=18-a*13;targetY=-.6;}
   if(mode===2){targetX=a*5;targetY=-a*.7;targetZ=18-a*5;if(paint){paint.visible=true;paint.scale.x=1+u*1000;}}
   if(mode===3){hero.rotation.y=a*2.8;hero.position.x=3.2-a*2;targetX=a*2;targetZ=18-a*8;}
   if(mode===4)panels.forEach((p,i)=>p.rotation.y=-Math.PI*.85*ease(clamp(u*2-i*.12,0,1)));
   if(mode===5){const selected=tableKeys[tr.value*2];targetX=selected.position.x*a*.6;targetY=selected.position.y*a*.4;targetZ=18-a*5;}
  }
  const cover=u<.52?ease(clamp((u-.22)/.3,0,1)):1-ease(clamp((u-.52)/.48,0,1));$('#wipe').style.opacity=String(cover);$('#wipe').style.clipPath=`inset(0 ${100-cover*100}% 0 0)`;
  if(u>=(mode===6||mode>=7?.72:.52)&&!tr.switched){tr.switched=true;if(tr.kind==='concept')build(tr.value);else if(tr.kind==='back')build(mode);else{showSection(tr.value);if(paint)paint.visible=false;if(mode===1){group.position.x=3.2;group.scale.setScalar(.5);}if(mode===3)hero.position.x=3.2;}}
  if(u>=1){transition=null;$('#wipe').style.opacity='0';document.body.classList.remove('transitioning');$('#section-view').inert=false;$('#menu-view').inert=false;$('#variants').inert=false;if(section>=0)$('#back').focus({preventScroll:true});}
 }
 camera.position.x=lerp(camera.position.x,targetX,1-Math.exp(-dt*6));camera.position.y=lerp(camera.position.y,targetY,1-Math.exp(-dt*6));camera.position.z=lerp(camera.position.z,targetZ,1-Math.exp(-dt*6));camera.lookAt(camera.position.x*.4,camera.position.y*.5,0);
 hud.measure(()=>{if(!parchment.update(dt))renderer.render(scene,camera);});paintMetrics.end();
}
function modeFromHash(){let n=Number(location.hash.slice(1))||1;if(drawingGallery){if(n===4)n=2;else if(n===5)n=3;return 7+clamp(n-1,0,2);}return clamp(n-1,0,6);}
addEventListener('hashchange',()=>{transition=null;document.body.classList.remove('transitioning');$('#wipe').style.opacity='0';build(modeFromHash());});
build(modeFromHash());renderer.setAnimationLoop(frameLoop);
addEventListener('pagehide',()=>{renderer.setAnimationLoop(null);dispose();parchment.dispose();hud.dispose();renderer.dispose();});
