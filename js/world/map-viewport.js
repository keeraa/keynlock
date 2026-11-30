const worldMapViewport=(()=>{
  const screen=document.querySelector('#worldMapScreen');
  const viewport=document.querySelector('.worldMapDialog');
  const canvas=document.querySelector('#worldMapCanvas');
  const artwork=canvas.querySelector('.worldMapArtwork');
  const surface=document.querySelector('#worldMapScene');
  const status=document.querySelector('#mapSceneStatus');
  const nightButton=document.querySelector('#worldMapNight');
  const visualButton=document.querySelector('#worldMapVisual');
  const visualPanel=document.querySelector('#worldMapVisualPanel');
  const visualInputs=[...visualPanel.querySelectorAll('input')];
  const visualKey='keynlock.city-map.visual';
  const rotateButton=document.querySelector('#worldMapRotate');
  const rotateHelp=document.querySelector('#worldMapRotateHelp');
  const stats=document.querySelector('#worldMapRenderStats');
  const fps=document.querySelector('#worldMapFps');
  const triangles=document.querySelector('#worldMapTriangles');
  const number=new Intl.NumberFormat('ru-RU');
  const topDownButton=document.querySelector('#worldMapTopDown');
  const zoomOut=document.querySelector('#worldMapZoomOut');
  const zoomIn=document.querySelector('#worldMapZoomIn');
  const resetButton=document.querySelector('#worldMapReset');
  const artworkAspect=Number(artwork.getAttribute('width'))/Number(artwork.getAttribute('height'));
  const missionZoom=13;
  const missionElevation=.36;
  const maxZoom=()=>scene?missionZoom:4;
  const zoomStep=1.35;
  const pointers=new Map();
  const panDirections={KeyW:[0,1],KeyA:[1,0],KeyS:[0,-1],KeyD:[-1,0]};
  const panKeys=new Set();
  let panFrame=0,panTime=0,missionFrame=0;
  let viewWidth=0,viewHeight=0,width=0,height=0,left=0,top=0,zoom=1;
  let dragging=false,suppressClick=false,visible=false;
  let scene=null,loading=null,topDown=false,orbitMode=false;
  let missionView=null;

  function anchorPoint(node){
    const x=Number(node.dataset.mapX),y=Number(node.dataset.mapY);
    return scene?.project(x,y,node.dataset.mapKind)??{x,y};
  }

  function projectAnchor(node){
    const point=anchorPoint(node);
    node.style.setProperty('--mx',`${point.x}%`);
    node.style.setProperty('--my',`${point.y}%`);
  }

  function placeAnchor(node,x,y,kind='building'){
    node.dataset.mapX=x;
    node.dataset.mapY=y;
    node.dataset.mapKind=kind;
    projectAnchor(node);
  }

  const refreshAnchors=()=>canvas.querySelectorAll('[data-map-x]').forEach(projectAnchor);
  function readVisual(){
    return Object.fromEntries(visualInputs.map(input=>[input.name,input.type==='checkbox'?input.checked:input.valueAsNumber]));
  }
  function syncVisual(){
    for(const input of visualInputs){
      if(input.type==='range')input.previousElementSibling.textContent=input.value+(input.dataset.unit??'');
    }
    scene?.setVisual(readVisual());
  }
  const visualStore=window.KeynlockSaveStore;
  {
    const saved=visualStore.getJSON(visualKey)??{};
    for(const input of visualInputs){
      const value=saved[input.name];
      if(input.type==='checkbox'&&typeof value==='boolean')input.checked=value;
      if(input.type==='range'&&Number.isFinite(value)){
        // Preserve the old cloud slider's fraction of its seven-cloud range.
        input.value=input.name==='cloudCount'&&!saved.version
          ?Math.round(1+(value-1)*(Number(input.max)-1)/6):value;
      }
    }
  }
  syncVisual();

  function setVisualPanel(open){
    visualPanel.hidden=!open;
    visualButton.setAttribute('aria-expanded',String(open));
  }
  function updateScene(){
    scene?.setViewport(visible?{viewWidth,viewHeight,width,height,left,top}:null);
  }

  function loadScene(){
    if(loading)return;
    status.hidden=false;
    viewport.classList.add('is-loading-scene');
    loading=import('../3d/scenes/city/game-map/scene.js').then(({createCityMapScene,districts})=>{
      scene=createCityMapScene(surface,({fps:frames,triangles:count})=>{
        fps.textContent=number.format(frames);
        triangles.textContent=number.format(count);
      });
      stats.hidden=false;
      for(const [id,x,y] of districts){
        const label=document.createElement('span');
        label.className='mapDistrictLabel';
        label.textContent=window.KeynlockContent.world.districts[id].name;
        placeAnchor(label,x,y,'district');
        canvas.append(label);
      }
      refreshAnchors();
      artwork.hidden=true;
      surface.hidden=false;
      rotateButton.hidden=false;
      nightButton.hidden=false;
      topDownButton.hidden=false;
      visualButton.hidden=false;
      syncVisual();
      viewport.classList.add('has-map-scene');
      if(visible)layout(zoom,.5,.5,viewWidth/2,viewHeight/2);
    }).catch(error=>{
      viewport.classList.add('is-fallback-scene');
      status.textContent='3D-режим недоступен';
      console.warn('3D city map could not start:',error);
    }).finally(()=>{
      viewport.classList.remove('is-loading-scene');
      status.hidden=Boolean(scene);
    });
  }

  const clamp=(n,minimum,maximum)=>Math.max(minimum,Math.min(maximum,n));
  function place(position,viewSize,contentSize){
    const margin=scene?Math.max(viewSize*.18,contentSize*.085):0;
    if(contentSize>viewSize)return clamp(position,viewSize-contentSize-margin,margin);
    const center=(viewSize-contentSize)/2;
    return clamp(position,center-margin,center+margin);
  }

  function position(x,y){
    left=place(x,viewWidth,width);
    top=place(y,viewHeight,height);
    canvas.style.transform=`translate3d(${left}px,${top}px,0)`;
    updateScene();
  }

  function layout(scale,u,v,x,y){
    const ceiling=maxZoom();
    zoom=clamp(scale,1,ceiling);
    const aspect=scene?.aspect??artworkAspect;
    width=Math.min(viewWidth,viewHeight*aspect)*zoom;
    height=width/aspect;
    canvas.style.width=`${width}px`;
    canvas.style.height=`${height}px`;
    const markerLimit=46-Math.max(0,zoom-4)*2.2;
    canvas.style.setProperty('--map-marker-size',`${clamp(width*.025,20,markerLimit)}px`);
    viewport.classList.toggle('is-zoomed',zoom>1);
    viewport.classList.toggle('is-close-up',zoom>=6);
    zoomOut.disabled=zoom===1;
    zoomIn.disabled=zoom===ceiling;
    position(x-u*width,y-v*height);
  }

  function measure(){
    const nextWidth=viewport.clientWidth,nextHeight=viewport.clientHeight;
    visible=Boolean(nextWidth&&nextHeight);
    if(!visible){
      stopKeyboardPan();
      stopMissionFocus();
      missionView=null;
      scene?.setViewport(null);
      return false;
    }
    if(nextWidth!==viewWidth||nextHeight!==viewHeight){
      const u=width?(viewWidth/2-left)/width:.5;
      const v=height?(viewHeight/2-top)/height:.5;
      viewWidth=nextWidth;
      viewHeight=nextHeight;
      layout(zoom,u,v,viewWidth/2,viewHeight/2);
    }else updateScene();
    return true;
  }

  function reset(){
    if(!measure())return;
    stopKeyboardPan();
    stopMissionFocus();
    missionView=null;
    setVisualPanel(false);
    loadScene();
    if(scene){
      scene.resetView();
      topDown=false;
      topDownButton.setAttribute('aria-pressed','false');
      setOrbitMode(false);
      refreshAnchors();
    }
    layout(1,.5,.5,viewWidth/2,viewHeight/2);
  }

  function zoomAt(scale,x,y,nextX=x,nextY=y){
    stopMissionFocus();
    layout(scale,(x-left)/width,(y-top)/height,nextX,nextY);
  }

  function zoomFromCenter(scale){
    if(measure())zoomAt(scale,viewWidth/2,viewHeight/2);
  }

  function changeView(change){
    stopMissionFocus();
    const x=viewWidth/2,y=viewHeight/2;
    const center=scene.groundAt((x-left)/width,(y-top)/height);
    change();
    const projected=scene.projectPoint(center);
    layout(zoom,projected.x/100,projected.y/100,x,y);
    refreshAnchors();
  }

  function setOrbitMode(value){
    orbitMode=value;
    rotateButton.setAttribute('aria-pressed',String(value));
    rotateHelp.hidden=!value;
    rotateHelp.textContent=topDown
      ?'Потяните вбок для вращения. WASD или Shift + перетаскивание сдвигают карту.'
      :'Потяните вбок для вращения, вверх или вниз для наклона. WASD или Shift + перетаскивание сдвигают карту.';
    viewport.classList.toggle('is-orbiting',value);
  }

  function reveal(node){
    if(!node||!measure())return;
    const area=viewport.getBoundingClientRect(),bounds=node.getBoundingClientRect();
    const x=bounds.left<area.left?area.left-bounds.left+8:bounds.right>area.right?area.right-bounds.right-8:0;
    const y=bounds.top<area.top?area.top-bounds.top+8:bounds.bottom>area.bottom?area.bottom-bounds.bottom-8:0;
    if(x||y)position(left+x,top+y);
  }

  function stopMissionFocus(){
    cancelAnimationFrame(missionFrame);
    missionFrame=0;
  }

  function rememberMissionView(){
    if(missionView||!measure())return;
    missionView={zoom,u:(viewWidth/2-left)/width,v:(viewHeight/2-top)/height,angle:scene?.getOrientation()};
  }

  function moveMissionView(targetZoom,targetAngle,anchor,yFraction=.5){
    stopMissionFocus();
    if(!measure())return;
    stopKeyboardPan();
    const u=(viewWidth*.5-left)/width,v=(viewHeight*yFraction-top)/height;
    const fromZoom=zoom,started=performance.now();
    const fromAngle=scene?.getOrientation(),overhead=Math.PI/2-.00001;
    function placeMission(progress){
      if(fromAngle&&targetAngle){
        const oldPitch=fromAngle.topDown?overhead:fromAngle.elevation;
        const pitch=targetAngle.topDown?overhead:targetAngle.elevation;
        const yaw=targetAngle.yaw-fromAngle.yaw;
        const angle=progress===1?targetAngle:{
          yaw:fromAngle.yaw+Math.atan2(Math.sin(yaw),Math.cos(yaw))*progress,
          elevation:oldPitch+(pitch-oldPitch)*progress,topDown:false,
        };
        scene.setOrientation(angle);
        if(topDown!==angle.topDown){
          topDown=angle.topDown;
          topDownButton.setAttribute('aria-pressed',String(topDown));
          setOrbitMode(orbitMode);
        }
        refreshAnchors();
      }
      const target=anchor();
      layout(progress===1?targetZoom:fromZoom*(targetZoom/fromZoom)**progress,
        u+(target.u-u)*progress,v+(target.v-v)*progress,viewWidth*.5,viewHeight*yFraction);
    }
    if(matchMedia('(prefers-reduced-motion: reduce)').matches){
      placeMission(1);
      return;
    }
    function fly(time){
      missionFrame=0;
      if(screen.hidden)return;
      const t=clamp((time-started)/480,0,1);
      placeMission(t*t*(3-2*t));
      if(t<1)missionFrame=requestAnimationFrame(fly);
    }
    missionFrame=requestAnimationFrame(fly);
  }

  function focusMission(node){
    if(!node)return;
    const angle=scene?.getOrientation();
    const targetAngle=angle&&{...angle,elevation:Math.min(angle.elevation,missionElevation),topDown:false};
    // Keep the marker above center so the facade and street fit under it.
    moveMissionView(maxZoom(),targetAngle,()=>{
      const {x,y}=anchorPoint(node);
      return {u:x/100,v:y/100};
    },scene ? .38 : .5);
  }

  function restoreMissionView(){
    const previous=missionView;
    missionView=null;
    if(previous)moveMissionView(previous.zoom,previous.angle,()=>previous);
    else stopMissionFocus();
  }

  viewport.addEventListener('wheel',event=>{
    if(!measure())return;
    event.preventDefault();
    const delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?viewHeight:1);
    if(!delta)return;
    const rect=viewport.getBoundingClientRect();
    const zoomRate=event.ctrlKey?.007:.0016;
    zoomAt(zoom*Math.exp(-clamp(delta,-200,200)*zoomRate),event.clientX-rect.left,event.clientY-rect.top);
  },{passive:false});
  zoomOut.addEventListener('click',()=>zoomFromCenter(zoom/zoomStep));
  zoomIn.addEventListener('click',()=>zoomFromCenter(zoom*zoomStep));
  resetButton.addEventListener('click',reset);
  visualButton.addEventListener('click',()=>setVisualPanel(visualPanel.hidden));
  visualPanel.addEventListener('input',()=>{
    syncVisual();
    visualStore.setJSON(visualKey,{...readVisual(),version:2});
  });
  screen.addEventListener('click',event=>{
    if(!visualPanel.contains(event.target)&&!visualButton.contains(event.target))setVisualPanel(false);
  });
  screen.addEventListener('keydown',event=>{
    if(event.key!=='Escape'||visualPanel.hidden)return;
    event.preventDefault();
    event.stopPropagation();
    setVisualPanel(false);
    visualButton.focus();
  });
  nightButton.addEventListener('click',()=>{
    const enabled=nightButton.getAttribute('aria-pressed')!=='true';
    nightButton.setAttribute('aria-pressed',String(enabled));
    scene.setNight(enabled);
  });
  rotateButton.addEventListener('click',()=>setOrbitMode(!orbitMode));
  topDownButton.addEventListener('click',()=>{
    topDown=!topDown;
    topDownButton.setAttribute('aria-pressed',String(topDown));
    setOrbitMode(orbitMode);
    changeView(()=>scene.setTopDown(topDown));
  });

  function startDrag(){
    stopMissionFocus();
    dragging=true;
    suppressClick=true;
    viewport.classList.add('is-panning');
    for(const id of pointers.keys())viewport.setPointerCapture(id);
  }

  function pinch(){
    const [a,b]=pointers.values();
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,distance:Math.hypot(a.x-b.x,a.y-b.y)};
  }

  viewport.addEventListener('pointerdown',event=>{
    if((event.button!==0&&!(scene&&event.button===2))||pointers.size===2)return;
    if(!pointers.size)suppressClick=false;
    pointers.set(event.pointerId,{x:event.clientX,y:event.clientY,orbit:scene&&(orbitMode||event.button===2)});
    if(pointers.size===2)startDrag();
  });
  viewport.addEventListener('pointermove',event=>{
    const previous=pointers.get(event.pointerId);
    if(!previous)return;
    const dx=event.clientX-previous.x,dy=event.clientY-previous.y;
    const orbit=previous.orbit&&!event.shiftKey;
    if(!dragging){
      if((zoom===1&&!scene)||Math.hypot(dx,dy)<5)return;
      startDrag();
    }
    const before=pointers.size===2?pinch():null;
    pointers.set(event.pointerId,{...previous,x:event.clientX,y:event.clientY});
    if(before){
      const after=pinch(),rect=viewport.getBoundingClientRect();
      if(before.distance>0)zoomAt(zoom*after.distance/before.distance,
        before.x-rect.left,before.y-rect.top,after.x-rect.left,after.y-rect.top);
    }else if(orbit)changeView(()=>scene.rotate(dx*.004,dy*.003));
    else position(left+dx,top+dy);
  });
  function endPointer(event){
    if(!pointers.delete(event.pointerId)||pointers.size)return;
    dragging=false;
    viewport.classList.remove('is-panning');
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture','pointerleave']){
    viewport.addEventListener(type,endPointer);
  }
  viewport.addEventListener('contextmenu',event=>{
    if(scene)event.preventDefault();
  });
  viewport.addEventListener('click',event=>{
    if(!suppressClick||event.detail===0)return;
    event.preventDefault();
    event.stopImmediatePropagation();
  },true);
  viewport.addEventListener('focusin',event=>{
    if(event.target.matches('.mapNode:focus-visible'))reveal(event.target);
  });

  function stopKeyboardPan(){
    cancelAnimationFrame(panFrame);
    panFrame=0;
    panKeys.clear();
  }

  function panWithKeyboard(time){
    panFrame=0;
    if(!panKeys.size||screen.hidden||document.hidden){
      stopKeyboardPan();
      return;
    }
    let x=0,y=0;
    for(const key of panKeys){
      const [dx,dy]=panDirections[key];
      x+=dx;y+=dy;
    }
    const duration=Math.min(.05,Math.max(0,(time-panTime)/1000));
    panTime=time;
    if(x||y){
      const step=duration*.62*Math.min(viewWidth,viewHeight)/Math.hypot(x,y);
      position(left+x*step,top+y*step);
    }
    panFrame=requestAnimationFrame(panWithKeyboard);
  }

  screen.addEventListener('keydown',event=>{
    if(!panDirections[event.code]||event.defaultPrevented||event.altKey||event.ctrlKey||event.metaKey||
      event.target.closest('input,textarea,select,[contenteditable]')||!measure()||(!scene&&zoom===1))return;
    event.preventDefault();
    // A key held while leaving the map must be released before it can pan again.
    if(event.repeat)return;
    stopMissionFocus();
    panKeys.add(event.code);
    if(!panFrame){
      const now=performance.now();
      panTime=now-14;
      panWithKeyboard(now);
    }
  });
  window.addEventListener('keyup',event=>{
    if(panKeys.delete(event.code)&&!panKeys.size)stopKeyboardPan();
  });
  window.addEventListener('blur',stopKeyboardPan);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)stopKeyboardPan();
  });
  viewport.addEventListener('keydown',event=>{
    const pans={ArrowLeft:[60,0],ArrowRight:[-60,0],ArrowUp:[0,60],ArrowDown:[0,-60]};
    if(scene&&orbitMode&&!event.shiftKey&&pans[event.key]){
      const [x,y]=pans[event.key];
      changeView(()=>scene.rotate(-x*.004,-y*.002));
    }else if(event.key==='+'||event.key==='=')zoomFromCenter(zoom*zoomStep);
    else if(event.key==='-')zoomFromCenter(zoom/zoomStep);
    else if(event.key==='0')reset();
    else if(pans[event.key]&&(zoom>1||scene)){
      stopMissionFocus();
      position(left+pans[event.key][0],top+pans[event.key][1]);
    }
    else return;
    event.preventDefault();
  });
  new ResizeObserver(measure).observe(viewport);
  return {reset,rememberMissionView,focusMission,restoreMissionView,placeAnchor,focus:()=>viewport.focus({preventScroll:true})};
})();
