// A persistent GPU field: RGB absorbance + water, advected and diffused in-place.
// Work is bounded by field resolution and a fixed input batch, not the stroke history.
export function createWatercolor({THREE,renderer}){
 const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
 const geometry=new THREE.PlaneGeometry(2,2),quad=new THREE.Mesh(geometry);quad.frustumCulled=false;scene.add(quad);
 const vertex='varying vec2 uvField; void main(){uvField=uv;gl_Position=vec4(position.xy,0.,1.);}';
 const noise=`float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);} float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}`;
 const slots=8,drops=Array.from({length:slots},()=>new THREE.Vector4()),pigments=Array.from({length:slots},()=>new THREE.Vector3());
 const step=new THREE.ShaderMaterial({vertexShader:vertex,depthTest:false,depthWrite:false,uniforms:{field:{value:null},texel:{value:new THREE.Vector2()},aspect:{value:1},time:{value:0},delta:{value:1/60},dropCount:{value:0},drops:{value:drops},pigments:{value:pigments}},fragmentShader:`
 varying vec2 uvField;uniform sampler2D field;uniform vec2 texel;uniform float aspect,time,delta;uniform int dropCount;uniform vec4 drops[8];uniform vec3 pigments[8];${noise}
 void main(){
  vec2 uv=uvField;vec4 c=texture2D(field,uv),l=texture2D(field,uv-vec2(texel.x,0.)),r=texture2D(field,uv+vec2(texel.x,0.)),b=texture2D(field,uv-vec2(0.,texel.y)),t=texture2D(field,uv+vec2(0.,texel.y));
  float water=c.a;vec2 grad=vec2(r.a-l.a,t.a-b.a);
  // Divergence-free large swirls plus small eddies: neighbouring pigments share a flow.
  vec2 p=uv*vec2(aspect,1.);float phase=time*.13;
  vec2 flow=vec2(sin(p.y*17.+phase)*cos(p.x*11.-phase*.7),-.6470588*cos(p.y*17.+phase)*sin(p.x*11.-phase*.7));
  flow+=.42*vec2(sin(p.y*39.-phase*.6),cos(p.x*35.+phase*.5));
  float fibre=.65+noise(p*85.)*.65;
  vec2 velocity=(flow*9.*smoothstep(.025,.35,water)-grad*25.*fibre);
  vec4 carried=texture2D(field,clamp(uv-velocity*texel*delta,texel,1.-texel));
  vec4 average=(l+r+b+t)*.25;
  vec3 ink=mix(c.rgb,carried.rgb,smoothstep(.012,.24,water));
  // Wet-on-wet diffusion mixes concentration. Dry pigment stays anchored to the paper.
  ink=mix(ink,average.rgb,clamp(water*.2*delta*60.,0.,.32));
  water=max(0.,mix(carried.a,average.a,.36*delta*60.)-delta*.012);
  for(int i=0;i<8;i++){if(i>=dropCount)break;vec2 q=(uv-drops[i].xy)*vec2(aspect,1.);float radius=drops[i].z;
   float edge=length(q)/radius;float rough=noise(q/radius*5.7+drops[i].xy*73.)*.2+noise(q/radius*18.+7.)*.055;
   float coverage=1.-smoothstep(.56+rough,.87+rough,edge);
   float granule=.72+noise(q/radius*23.)*.38;
   float amount=coverage*drops[i].w*granule;
   float load=max(ink.r,max(ink.g,ink.b));
   vec3 deposited=ink+pigments[i]*amount;
   // Fresh water lifts saturated pigment; repeated strokes cannot build a black optical stack.
   ink=mix(deposited,pigments[i]*.62,smoothstep(.3,.85,load)*min(.32,amount*.65));
   ink/=max(1.,max(ink.r,max(ink.g,ink.b))/.82);
   water=min(1.,water+coverage*.8);
  }
  gl_FragColor=vec4(clamp(ink,0.,.82),clamp(water,0.,1.));
 }`});
 const display=new THREE.ShaderMaterial({vertexShader:vertex,depthTest:false,depthWrite:false,uniforms:{field:{value:null},texel:{value:new THREE.Vector2()},resolution:{value:new THREE.Vector2()}},fragmentShader:`
 varying vec2 uvField;uniform sampler2D field;uniform vec2 texel,resolution;${noise}
 void main(){vec4 c=texture2D(field,uvField);vec3 ink=max(vec3(0.),c.rgb);float paperGrain=hash(floor(uvField*resolution));float fibre=hash(floor(uvField*resolution*.18));
  float pigmentGrain=1.+(paperGrain-.5)*.13+(fibre-.5)*.12;
  // Optical absorbance mixes pigments subtractively, rather than covering one colour by another.
  vec3 paper=vec3(.947,.923,.876)*( .985+paperGrain*.018);
  float density=dot(ink,vec3(.333));float edge=length(vec2(dFdx(density),dFdy(density)));ink*=1.+smoothstep(.001,.015,edge)*.12;
  vec3 color=paper*exp(-ink*2.05*pigmentGrain);
  gl_FragColor=vec4(color,1.);
  #include <colorspace_fragment>
 }`});
 let ready=false,warming=false;function prepare(){if(warming)return;warming=true;quad.material=step;const compilingStep=renderer.compileAsync(scene,camera);quad.material=display;const compilingDisplay=renderer.compileAsync(scene,camera);Promise.all([compilingStep,compilingDisplay]).then(()=>{ready=true;});}
 let front=null,back=null,w=1,h=1,queue=[],simTime=0,accumulator=0,wetFor=0,active=false,oldRatio=1,travel=0,lastInput=null,colorIndex=0;
 const palette=['#369a93','#e47b62','#e2b64e','#4b91c6','#cc6389','#6d9c65','#9680c4'];
 const clearColor=new THREE.Color();
 function allocate(){const scale=Math.min(1,320/Math.max(w,h)),fw=Math.max(64,Math.round(w*scale)),fh=Math.max(64,Math.round(h*scale));
  if(front&&front.width===fw&&front.height===fh)return;
  front?.dispose();back?.dispose();const type=renderer.extensions.has('EXT_color_buffer_float')?THREE.HalfFloatType:THREE.UnsignedByteType;
  const options={type,format:THREE.RGBAFormat,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,depthBuffer:false,stencilBuffer:false};front=new THREE.WebGLRenderTarget(fw,fh,options);back=new THREE.WebGLRenderTarget(fw,fh,options);
  step.uniforms.texel.value.set(1/fw,1/fh);display.uniforms.texel.value.copy(step.uniforms.texel.value);
 }
 function drop(x,y,r=70,color=null,alpha=.44){
  if(!active)return;
  if(!color){if(lastInput){travel+=Math.hypot(x-lastInput.x,y-lastInput.y);if(travel>240){colorIndex=(colorIndex+1)%palette.length;travel%=240;}}lastInput={x,y};color=palette[colorIndex];}
  const c=new THREE.Color(color);
  const ink=new THREE.Vector3(-Math.log(Math.max(.04,c.r))*.4,-Math.log(Math.max(.04,c.g))*.4,-Math.log(Math.max(.04,c.b))*.4);
  const d={x:x/w,y:1-y/h,r:Math.max(3,r)/h,alpha:Math.min(.75,alpha),ink};
  // Coalesce over-dense input rather than spending work per pointer event.
  const last=queue.at(-1);if(last&&Math.hypot((last.x-d.x)*w,(last.y-d.y)*h)<r*.15){last.alpha=Math.min(.8,last.alpha+alpha*.25);return;}
  if(queue.length===32)queue.shift();queue.push(d);wetFor=32;
 }
 function reset(canvas,seedWash=true){
  prepare();
  if(!active){active=true;oldRatio=renderer.getPixelRatio();renderer.setPixelRatio(Math.min(1,devicePixelRatio));}
  w=innerWidth;h=innerHeight;allocate();queue=[];travel=0;lastInput=null;colorIndex=0;simTime=0;accumulator=0;wetFor=seedWash?32:0;
  step.uniforms.aspect.value=w/h;display.uniforms.resolution.value.set(w,h);
  renderer.getClearColor(clearColor);const alpha=renderer.getClearAlpha(),target=renderer.getRenderTarget();renderer.setClearColor(0,0);
  for(const rt of [front,back]){renderer.setRenderTarget(rt);renderer.clear();}renderer.setRenderTarget(target);renderer.setClearColor(clearColor,alpha);
  if(seedWash){const size=Math.min(w,h)*.14;[[.2,.39,1.1,'#369a93'],[.4,.44,1.,'#e47b62'],[.28,.58,.8,'#e2b64e'],[.16,.23,.65,'#4b91c6']].forEach(([x,y,s,c])=>drop(w*x,h*y,size*s,c,.34));}
 }
 function render(ctx,dt){if(!active||!ready)return false;accumulator+=Math.min(dt,.04);const previous=renderer.getRenderTarget(),auto=renderer.autoClear;renderer.autoClear=false;
  // Fixed 60 Hz simulation; high-refresh displays do not multiply the simulation cost.
  let count=0;while(accumulator>=1/60&&count<2&&(wetFor>0||queue.length)){
   simTime+=1/60;wetFor=Math.max(0,wetFor-1/60);const batch=queue.splice(0,slots);step.uniforms.field.value=front.texture;step.uniforms.time.value=simTime;step.uniforms.dropCount.value=batch.length;
   batch.forEach((d,i)=>{drops[i].set(d.x,d.y,d.r,d.alpha);pigments[i].copy(d.ink);});quad.material=step;renderer.setRenderTarget(back);renderer.render(scene,camera);[front,back]=[back,front];accumulator-=1/60;count++;
  }
  if(count===0||accumulator>.04)accumulator=Math.min(accumulator,1/60);
  quad.material=display;display.uniforms.field.value=front.texture;renderer.setRenderTarget(null);renderer.render(scene,camera);renderer.setRenderTarget(previous);renderer.autoClear=auto;return true;
 }
 function deactivate(){if(!active)return;active=false;queue=[];renderer.setPixelRatio(oldRatio);front?.dispose();back?.dispose();front=back=null;}
 return {reset,drop,render,deactivate,dispose(){deactivate();step.dispose();display.dispose();geometry.dispose();}};
}
