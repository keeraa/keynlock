import * as T from 'three';
import {GPUComputationRenderer} from 'three/addons/misc/GPUComputationRenderer.js';
import {SIZE,vertex,noise,injection,coverage,pigmentDeposit,pigmentShader,velocityShader,displayFragment,softenFragment,makePaperTexture,inputUniforms,applyInput} from './shared.js';
export async function createGL(kind,canvas){
 const renderer=new T.WebGLRenderer({canvas,antialias:false,alpha:false});renderer.setPixelRatio(1);renderer.setSize(innerWidth,innerHeight);renderer.outputColorSpace=T.SRGBColorSpace;
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,1),geometry=new T.PlaneGeometry(2,2),quad=new T.Mesh(geometry);quad.frustumCulled=false;scene.add(quad);
 const resources=[],programs=[];const create=(fragment,uniforms={})=>{const m=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms,depthTest:false,depthWrite:false});programs.push(m);return m;};
 const paper=makePaperTexture(T);const display=create(displayFragment,{paperTex:{value:paper},pigment:{value:null},screen:{value:new T.Vector2(innerWidth,innerHeight)}});
 const clear=()=>{const old=renderer.getRenderTarget();renderer.setClearColor(0,0);for(const t of resources){renderer.setRenderTarget(t);renderer.clear();}renderer.setRenderTarget(old);};
 function target(){const t=new T.WebGLRenderTarget(SIZE,SIZE,{type:T.HalfFloatType,minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:false,stencilBuffer:false});resources.push(t);return t;}
 const smoothTarget=target();const smooth=create(softenFragment,{source:{value:null},texel:{value:new T.Vector2(1/SIZE,1/SIZE)},radius:{value:kind==='fluid'?1.8:2.8}});
 function pass(m,out){quad.material=m;renderer.setRenderTarget(out);renderer.render(scene,camera);}
 let compute,inkVar,velVar,ink,velocity,pressure,divergence,curl;
 let simulation;
 if(kind==='gpgpu'){
  compute=new GPUComputationRenderer(SIZE,SIZE,renderer).setDataType(T.HalfFloatType);
  inkVar=compute.addVariable('inkTex',pigmentShader,compute.createTexture());velVar=compute.addVariable('velocityTex',velocityShader,compute.createTexture());
  for(const variable of [inkVar,velVar]){compute.setVariableDependencies(variable,[inkVar,velVar]);variable.minFilter=variable.magFilter=T.LinearFilter;Object.assign(variable.material.uniforms,inputUniforms(T));}
  const error=compute.init();if(error)throw new Error(error);
  simulation=points=>{for(const v of [inkVar,velVar])applyInput(v.material.uniforms,points,T);compute.compute();return compute.getCurrentRenderTarget(inkVar).texture;};
 }else{
  const pair=()=>({read:target(),write:target(),swap(){[this.read,this.write]=[this.write,this.read];}});ink=pair();velocity=pair();pressure=pair();divergence=target();curl=target();
  const base={texel:{value:new T.Vector2(1/SIZE,1/SIZE)},delta:{value:1/60}};
  const advect=create(`varying vec2 vUv;uniform sampler2D source,velocityTex;uniform vec2 texel;uniform float delta,fade,diffusion;void main(){vec2 v=texture2D(velocityTex,vUv).xy;vec2 departure=clamp(vUv-v*texel*delta,texel,1.-texel);vec4 carried=texture2D(source,departure);gl_FragColor=carried*fade;}`,{...base,source:{value:null},velocityTex:{value:null},fade:{value:1},diffusion:{value:0}});
  const splat=create(`varying vec2 vUv;uniform sampler2D source;uniform bool isVelocity;${injection}${noise}void main(){vec2 uv=vUv;vec4 old=texture2D(source,uv);vec3 ink=old.rgb;float wet=old.a;for(int i=0;i<4;i++){if(i>=count)break;${coverage}if(isVelocity){ink.xy+=impulses[i]*cover;}else{${pigmentDeposit}}}gl_FragColor=isVelocity?vec4(clamp(ink.xy,vec2(-45.),vec2(45.)),0.,1.):vec4(clamp(ink,0.,.82),wet);}`,{...inputUniforms(T),source:{value:null},isVelocity:{value:false}});
  const curlPass=create(`varying vec2 vUv;uniform sampler2D v;uniform vec2 texel;void main(){float l=texture2D(v,vUv-vec2(texel.x,0.)).y,r=texture2D(v,vUv+vec2(texel.x,0.)).y,b=texture2D(v,vUv-vec2(0.,texel.y)).x,t=texture2D(v,vUv+vec2(0.,texel.y)).x;gl_FragColor=vec4((r-l-t+b)*.5,0.,0.,1.);}`,{...base,v:{value:null}});
  const confine=create(`varying vec2 vUv;uniform sampler2D v,c;uniform vec2 texel;uniform float delta;void main(){float l=abs(texture2D(c,vUv-vec2(texel.x,0.)).r),r=abs(texture2D(c,vUv+vec2(texel.x,0.)).r),b=abs(texture2D(c,vUv-vec2(0.,texel.y)).r),t=abs(texture2D(c,vUv+vec2(0.,texel.y)).r),center=texture2D(c,vUv).r;vec2 f=vec2(t-b,l-r);f=f/(length(f)+.0001)*center*2.;gl_FragColor=vec4(clamp(texture2D(v,vUv).xy+f*delta,vec2(-45.),vec2(45.)),0.,1.);}`,{...base,v:{value:null},c:{value:null}});
  const divergencePass=create(`varying vec2 vUv;uniform sampler2D v;uniform vec2 texel;void main(){float l=texture2D(v,vUv-vec2(texel.x,0.)).x,r=texture2D(v,vUv+vec2(texel.x,0.)).x,b=texture2D(v,vUv-vec2(0.,texel.y)).y,t=texture2D(v,vUv+vec2(0.,texel.y)).y;gl_FragColor=vec4((r-l+t-b)*.5,0.,0.,1.);}`,{...base,v:{value:null}});
  const jacobi=create(`varying vec2 vUv;uniform sampler2D p,d;uniform vec2 texel;void main(){float l=texture2D(p,vUv-vec2(texel.x,0.)).r,r=texture2D(p,vUv+vec2(texel.x,0.)).r,b=texture2D(p,vUv-vec2(0.,texel.y)).r,t=texture2D(p,vUv+vec2(0.,texel.y)).r;gl_FragColor=vec4((l+r+b+t-texture2D(d,vUv).r)*.25,0.,0.,1.);}`,{...base,p:{value:null},d:{value:null}});
  const project=create(`varying vec2 vUv;uniform sampler2D v,p;uniform vec2 texel;void main(){float l=texture2D(p,vUv-vec2(texel.x,0.)).r,r=texture2D(p,vUv+vec2(texel.x,0.)).r,b=texture2D(p,vUv-vec2(0.,texel.y)).r,t=texture2D(p,vUv+vec2(0.,texel.y)).r;vec2 vel=texture2D(v,vUv).xy-vec2(r-l,t-b)*.5;gl_FragColor=vec4(vel,0.,1.);}`,{...base,v:{value:null},p:{value:null}});
  clear();simulation=points=>{
   advect.uniforms.diffusion.value=0;advect.uniforms.fade.value=.991;advect.uniforms.source.value=advect.uniforms.velocityTex.value=velocity.read.texture;pass(advect,velocity.write);velocity.swap();
   applyInput(splat.uniforms,points,T);splat.uniforms.isVelocity.value=true;splat.uniforms.source.value=velocity.read.texture;pass(splat,velocity.write);velocity.swap();
   curlPass.uniforms.v.value=velocity.read.texture;pass(curlPass,curl);confine.uniforms.v.value=velocity.read.texture;confine.uniforms.c.value=curl.texture;pass(confine,velocity.write);velocity.swap();
   divergencePass.uniforms.v.value=velocity.read.texture;pass(divergencePass,divergence);jacobi.uniforms.d.value=divergence.texture;
   for(let i=0;i<12;i++){jacobi.uniforms.p.value=pressure.read.texture;pass(jacobi,pressure.write);pressure.swap();}
   project.uniforms.p.value=pressure.read.texture;project.uniforms.v.value=velocity.read.texture;pass(project,velocity.write);velocity.swap();
   advect.uniforms.diffusion.value=0;advect.uniforms.fade.value=1;advect.uniforms.source.value=ink.read.texture;advect.uniforms.velocityTex.value=velocity.read.texture;pass(advect,ink.write);ink.swap();
   splat.uniforms.isVelocity.value=false;splat.uniforms.source.value=ink.read.texture;pass(splat,ink.write);ink.swap();return ink.read.texture;
  };
 }
 // Compile all passes off the input path; pressure passes do not compile during a stroke.
 for(const material of programs){quad.material=material;await renderer.compileAsync(scene,camera);}
 return {backend:'WebGL 2',detail:kind==='fluid'?'256² · 12 pressure iterations':'256² · 2 GCR variables',
  frame(points){smooth.uniforms.source.value=simulation(points);pass(smooth,smoothTarget);display.uniforms.pigment.value=smoothTarget.texture;pass(display,null);},
  clear(){if(compute){for(const v of [inkVar,velVar])for(const rt of v.renderTargets)compute.renderTexture(v.initialValueTexture,rt);}else clear();},
  resize(){renderer.setSize(innerWidth,innerHeight);display.uniforms.screen.value.set(innerWidth,innerHeight);},
  dispose(){compute?.dispose();programs.forEach(m=>m.dispose());resources.forEach(t=>t.dispose());paper.dispose();geometry.dispose();renderer.dispose();}};
}
