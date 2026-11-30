import {createPathBuilderScene} from './scene.js';
import {createMapEditor} from './editor-controller.js';
import {createEditorView} from './editor-view.js';

const readOnly=new URLSearchParams(location.search).get('view')==='map';
document.body.classList.toggle('map-preview',readOnly);
const view=createEditorView(document,{readOnly});
async function bootstrap(){
  // The reference map can be previewed without changing the working copy.
  const storage=readOnly?{getItem:()=>null,setItem(){}}:undefined;
  const editor=createMapEditor({view,storage});
  const callbacks={
    readOnly,
    isPlacementValid:editor.isValid,onPlace:editor.place,onMove:editor.move,
    onMoveEnd:editor.endMove,onMoveCancel:editor.cancelMove,onSelect:editor.setSelected,
    onLandscapeStroke:points=>editor.landscapeStroke(points,view.brushSettings()),
    onLandscapeAction:(mode,at)=>editor.landscapeAction(mode,at,view.brushSettings()),
    onEraseBridge:editor.eraseBridge,onMetrics:view.metrics,onDistricts:view.districts,
  };
  let scene;
  try{scene=createPathBuilderScene(view.canvas,callbacks);}
  catch(error){
    console.warn('WebGL unavailable, opening the editable 2D construction plan:',error);
    const {createPathBuilderFallback}=await import('./fallback.js');
    scene=createPathBuilderFallback(view.canvas,callbacks);
    view.setModeText('План участка · 2D-режим (WebGL недоступен)');
  }
  view.bind(editor);
  editor.start(scene,{pathsVisible:view.pathsVisible,initialView:readOnly?'bridge':'overview'});
  const stop=new AbortController();
  window.addEventListener('pagehide',event=>{
    if(event.persisted)return;
    stop.abort();
    view.dispose();
    editor.dispose();
  },{signal:stop.signal});
  window.__keynlockPathBuilder={
    getState:editor.getState,getLandscape:editor.getLandscape,getLayout:editor.getLayout,
    getMetrics:editor.getMetrics,getMode:editor.getMode,getActiveTab:view.getActiveTab,
  };
}
bootstrap().catch(error=>{
  console.error('KEYNLOCK path builder failed to initialize:',error);
  view.showError();
});
