import * as T from 'three/webgpu';
import * as N from 'three/tsl';
import {SIZE,makePaperTexture} from './shared.js';
export async function createTSL(canvas){
 const renderer=new T.WebGPURenderer({canvas,antialias:false,alpha:false});renderer.setPixelRatio(1);renderer.setSize(innerWidth,innerHeight);await renderer.init();
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,1),geometry=new T.PlaneGeometry(2,2),quad=new T.Mesh(geometry);quad.frustumCulled=false;scene.add(quad);
 const resources=[],materials=[];function target(){const rt=new T.RenderTarget(SIZE,SIZE,{type:T.HalfFloatType,minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:false,stencilBuffer:false});resources.push(rt);return rt;}
 const ink={read:target(),write:target()},velocity={read:target(),write:target()};
 const smoothTarget=target(),paper=makePaperTexture(T),paperGrain=N.texture(paper),paperInput=N.texture(smoothTarget.texture);
 const texel=N.vec2(1/SIZE,1/SIZE),aspect=N.uniform(innerWidth/innerHeight),count=N.uniform(0,'int'),screen=N.uniform(new T.Vector2(innerWidth,innerHeight));
 const drops=Array.from({length:4},()=>N.uniform(new T.Vector4())),colors=Array.from({length:4},()=>N.uniform(new T.Vector3())),impulses=Array.from({length:4},()=>N.uniform(new T.Vector2()));
 // WebGPU render-target reads need the inverse Y coordinate in these plane passes.
 // Keep this correction on every sample, including advection and neighbour taps.
 const hash=N.Fn(([p])=>N.fract(N.sin(N.dot(p,N.vec2(127.1,311.7))).mul(43758.5453)));
 const coverage=(uv,i)=>{const d=uv.sub(drops[i].xy).mul(N.vec2(aspect,1));const shape=N.length(d).div(drops[i].z);const grain=hash(N.floor(uv.mul(1024))).mul(.05).add(.95);return N.float(1).sub(N.smoothstep(.35,.95,shape)).mul(grain).mul(drops[i].w);};
 function material(fn){const m=new T.MeshBasicNodeMaterial();m.fragmentNode=fn();m.depthTest=false;m.depthWrite=false;materials.push(m);return m;}
 function buildPhase(inputInk,inputVelocity,outputInk,outputVelocity){
  const inkInput=N.texture(inputInk.texture),velocityInput=N.texture(inputVelocity.texture);
  const velocityFn=N.Fn(()=>{
  const uv=N.uv(),old=velocityInput.sample((uv).flipY()).xy;
  const vel=velocityInput.sample((N.clamp(uv.sub(old.mul(texel).mul(1/60)),texel,N.vec2(1).sub(texel))).flipY()).xy.mul(.991).toVar();
  const l=inkInput.sample((uv.sub(N.vec2(1/SIZE,0))).flipY()).a,r=inkInput.sample((uv.add(N.vec2(1/SIZE,0))).flipY()).a,b=inkInput.sample((uv.sub(N.vec2(0,1/SIZE))).flipY()).a,t=inkInput.sample((uv.add(N.vec2(0,1/SIZE))).flipY()).a;
  vel.subAssign(N.vec2(r.sub(l),t.sub(b)).mul(1.2));
  for(let i=0;i<4;i++)N.If(count.greaterThan(i),()=>{vel.addAssign(impulses[i].mul(coverage(uv,i)));});
  return N.vec4(N.clamp(vel,N.vec2(-45),N.vec2(45)),0,1);
 });
 const pigmentFn=N.Fn(()=>{
  const uv=N.uv(),c=inkInput.sample((uv).flipY()),v=velocityInput.sample((uv).flipY()).xy;
  const carried=inkInput.sample((N.clamp(uv.sub(v.mul(texel).mul(1/60)),texel,N.vec2(1).sub(texel))).flipY());
  const avg=inkInput.sample((uv.add(N.vec2(1/SIZE,0))).flipY()).add(inkInput.sample((uv.sub(N.vec2(1/SIZE,0))).flipY())).add(inkInput.sample((uv.add(N.vec2(0,1/SIZE))).flipY())).add(inkInput.sample((uv.sub(N.vec2(0,1/SIZE))).flipY())).mul(.25);
  const ink=N.mix(c.rgb,carried.rgb,N.smoothstep(.015,.24,c.a)).toVar();ink.assign(N.mix(ink,avg.rgb,c.a.mul(.13)));
  const wet=N.max(0,N.mix(carried.a,avg.a,.25).sub(.014/60)).toVar();
  for(let i=0;i<4;i++)N.If(count.greaterThan(i),()=>{const cover=coverage(uv,i);const load=N.max(ink.r,N.max(ink.g,ink.b));ink.assign(N.mix(ink.add(colors[i].mul(cover)),colors[i].mul(.62),N.smoothstep(.3,.85,load).mul(N.min(.32,cover.mul(.65)))));ink.divAssign(N.max(1,N.max(ink.r,N.max(ink.g,ink.b)).div(.82)));wet.assign(N.min(1,wet.add(cover.mul(1.5))));});
  return N.vec4(N.clamp(ink,0,.82),wet);
 });

  const smoothInput=N.texture(outputInk.texture);
  const smoothFn=N.Fn(()=>{const uv=N.uv(),d=N.vec2(2.8/SIZE),c=smoothInput.sample((uv).flipY());const soft=c.rgb.mul(.25).toVar();soft.addAssign(smoothInput.sample((uv.add(N.vec2(d.x,0))).flipY()).rgb.add(smoothInput.sample((uv.sub(N.vec2(d.x,0))).flipY()).rgb).add(smoothInput.sample((uv.add(N.vec2(0,d.y))).flipY()).rgb).add(smoothInput.sample((uv.sub(N.vec2(0,d.y))).flipY()).rgb).mul(.125));soft.addAssign(smoothInput.sample((uv.add(d)).flipY()).rgb.add(smoothInput.sample((uv.sub(d)).flipY()).rgb).add(smoothInput.sample((uv.add(N.vec2(d.x,d.y.negate()))).flipY()).rgb).add(smoothInput.sample((uv.add(N.vec2(d.x.negate(),d.y))).flipY()).rgb).mul(.0625));const edge=N.float(1).sub(N.smoothstep(.08,.42,N.max(c.r,N.max(c.g,c.b))));return N.vec4(N.mix(c.rgb,soft,edge.mul(.4).add(.55)),c.a);});
  return {velocity:material(velocityFn),pigment:material(pigmentFn),smooth:material(smoothFn),outputInk,outputVelocity};
 }

 const displayFn=N.Fn(()=>{const uv=N.uv(),ink=N.max(paperInput.sample((uv).flipY()).rgb,0),grain=paperGrain.sample(uv.mul(screen).div(256)).r;const paperColor=N.vec3(.947,.923,.876).mul(grain.mul(.018).add(.986));return N.vec4(paperColor.mul(N.exp(ink.mul(-2.05).mul(grain.mul(.08).add(.96)))),1);});
 const displayMaterial=material(displayFn);
 // Each phase owns fixed texture nodes and bind groups. A sampled input is never a current output.
 const phases=[buildPhase(ink.read,velocity.read,ink.write,velocity.write),buildPhase(ink.write,velocity.write,ink.read,velocity.read)];let phase=0;
 function clear(){phase=0;renderer.setClearColor(0,0);for(const rt of resources){renderer.setRenderTarget(rt);renderer.clear();}renderer.setRenderTarget(null);}
 clear();for(const m of materials){quad.material=m;await renderer.compileAsync(scene,camera);}
 const backend=renderer.backend.isWebGPUBackend?'WebGPU':'WebGL 2 (TSL fallback)';
 function frame(points){count.value=points.length;aspect.value=innerWidth/innerHeight;
   points.forEach((p,i)=>{drops[i].value.set(p.x,1-p.y,p.r,p.amount);const c=new T.Color(p.color);colors[i].value.set(-Math.log(Math.max(.04,c.r))*.4,-Math.log(Math.max(.04,c.g))*.4,-Math.log(Math.max(.04,c.b))*.4);impulses[i].value.set(p.vx,-p.vy);});
   const current=phases[phase];
   quad.material=current.velocity;renderer.setRenderTarget(current.outputVelocity);renderer.render(scene,camera);
   quad.material=current.pigment;renderer.setRenderTarget(current.outputInk);renderer.render(scene,camera);
   quad.material=current.smooth;renderer.setRenderTarget(smoothTarget);renderer.render(scene,camera);
   quad.material=displayMaterial;renderer.setRenderTarget(null);renderer.render(scene,camera);phase=1-phase;

 }
 async function verifyStability(){
  // A dry, stationary field must produce identical output on both ping-pong phases.
  clear();const data=new Uint8Array(SIZE*SIZE*4);for(let i=0;i<data.length;i+=4){const p=i/4;data[i]=55+(p*7)%110;data[i+1]=40+(p*11)%95;data[i+2]=65+(p*3)%105;}
  const sample=new T.DataTexture(data,SIZE,SIZE,T.RGBAFormat);sample.minFilter=sample.magFilter=T.NearestFilter;sample.needsUpdate=true;
  const fill=new T.MeshBasicNodeMaterial();fill.fragmentNode=N.texture(sample);fill.depthTest=false;fill.depthWrite=false;quad.material=fill;
  for(const rt of [ink.read,ink.write]){renderer.setRenderTarget(rt);renderer.render(scene,camera);}renderer.setRenderTarget(null);
  const readout=new T.RenderTarget(64,64,{type:T.UnsignedByteType,depthBuffer:false,stencilBuffer:false});let reference=null,changed=0,maxDelta=0,frameDeltas=[];
  for(let i=0;i<6;i++){frame([]);quad.material=displayMaterial;renderer.setRenderTarget(readout);renderer.render(scene,camera);renderer.setRenderTarget(null);const pixels=await renderer.readRenderTargetPixelsAsync(readout,0,0,64,64);if(reference){let frameDelta=0;for(let j=0;j<pixels.length;j++){const delta=Math.abs(pixels[j]-reference[j]);if(delta)changed++;maxDelta=Math.max(maxDelta,delta);frameDelta=Math.max(frameDelta,delta);}frameDeltas.push(frameDelta);}else reference=pixels.slice();}
  readout.dispose();fill.dispose();sample.dispose();clear();return {frames:6,changedChannels:changed,maxDelta,frameDeltas,passed:changed===0,backend};
 }
 return {backend,detail:'256² · fixed ping-pong bindings · soft edges',frame,verifyStability,clear,resize(){renderer.setSize(innerWidth,innerHeight);screen.value.set(innerWidth,innerHeight);},
  dispose(){materials.forEach(m=>m.dispose());resources.forEach(t=>t.dispose());paper.dispose();geometry.dispose();renderer.dispose();}};
}
