/** Preload short KEYNLOCK cues; unlock playback on the first interaction. */
export function createPinFeedback({window,document}){
  const AudioContext=window.AudioContext??window.webkitAudioContext;
  if(!AudioContext)return ()=>{};
  const samples=Object.entries({window:'pin-window.wav',fixed:'pin-fixed.wav'})
    .map(([cue,file])=>[cue,window.fetch(new URL('./assets/audio/'+file,document.baseURI))
      .then(response=>response.ok?response.arrayBuffer():null).catch(()=>null)]);
  const buffers=new Map();
  let context;
  function enable(){
    try{
      if(!context){
        context=new AudioContext();
        for(const [cue,download] of samples){
          download.then(bytes=>bytes&&context.decodeAudioData(bytes))
            .then(buffer=>{if(buffer)buffers.set(cue,buffer);}).catch(()=>{});
        }
      }
      if(context.state==='suspended')context.resume().catch(()=>{});
    }catch{/* A blocked audio device leaves the visual cue available. */}
  }
  document.addEventListener('pointerdown',enable,{once:true,capture:true});
  document.addEventListener('keydown',enable,{once:true,capture:true});
  return function play(cue){
    const buffer=buffers.get(cue);
    if(!buffer||context?.state!=='running')return;
    const source=context.createBufferSource();
    source.buffer=buffer;
    source.connect(context.destination);
    source.start();
  };
}
