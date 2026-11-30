// Persistent pigment buffers for two tools with different ways of moving paint.
const vertexShader = 'varying vec2 vUv; void main(){vUv=uv; gl_Position=vec4(position.xy,0.,1.);}';
const fields = `
varying vec2 vUv;
uniform sampler2D field;
uniform vec4 strokes[8];
uniform vec3 pigment;
uniform int count;
uniform bool reset;
uniform float aspect;

float hash(vec2 p){
  vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
vec2 local(vec2 p,vec4 stroke,out vec2 along,out float distanceAlong){
  vec2 delta=stroke.zw-stroke.xy;
  float span=max(length(delta),.0001);
  along=delta/span;
  vec2 across=vec2(-along.y,along.x);
  vec2 offset=p-stroke.xy;
  float axial=dot(offset,along);
  distanceAlong=axial-clamp(axial,0.,span);
  return vec2(axial,dot(offset,across));
}
`;
const comb = fields + `
void main(){
  vec2 basis=vec2(aspect,1.);
  vec2 p=vUv*basis;
  if(reset){
    float t=p.y*8.+sin(p.x*6.+p.y*11.)*.44+sin(p.x*15.-p.y*4.)*.17
      +noise(p*13.)*.34+noise(p*31.)*.12;
    float f=fract(t);
    vec3 wine=vec3(.165,.028,.089);
    vec3 c=mix(wine,vec3(.53,.135,.255),smoothstep(.06,.27,f));
    c=mix(c,vec3(.41,.32,.69),smoothstep(.29,.47,f));
    c=mix(c,vec3(.27,.58,.77),smoothstep(.50,.67,f));
    c=mix(c,vec3(.94,.81,.78),smoothstep(.69,.79,f));
    c=mix(c,wine,smoothstep(.89,1.,f));
    gl_FragColor=vec4(c,1.);return;
  }
  for(int i=7;i>=0;i--){
    if(i>=count)continue;
    vec2 axis;float cap;
    vec2 q=local(p,strokes[i],axis,cap);
    float tooth=abs(fract(q.y/.021+.5)-.5)*.021;
    float teeth=1.-smoothstep(.002,.009,tooth);
    float across=1.-smoothstep(.075,.098,abs(q.y));
    float tip=1.-smoothstep(.001,.036,abs(cap));
    float reach=length(strokes[i].zw-strokes[i].xy);
    p-=axis*min(.061,.014+reach*.72)*teeth*across*tip;
  }
  gl_FragColor=texture2D(field,p/basis);
}`;
const knife = fields + `
uniform vec2 grainAxis;
void main(){
  vec2 p=vUv*vec2(aspect,1.);
  vec4 paint=reset ? vec4(.93,.871,.765,0.) : texture2D(field,vUv);
  float grain=dot(p,grainAxis);
  float blades=.5+.26*sin(grain*335.+noise(p*19.)*1.6)
    +.13*sin(grain*510.+noise(p*29.)*1.3);
  for(int i=0;i<8;i++){
    if(i>=count)break;
    vec2 axis;float cap;
    vec2 q=local(p,strokes[i],axis,cap);
    if(abs(q.y)>.097||abs(cap)>.033)continue;
    float width=.091+.012*(noise(p*28.)-.5);
    float crossSection=pow(abs(q.y)/width,6.);
    float shape=crossSection+pow(abs(cap)/.033,4.);
    float coverage=1.-smoothstep(.65,1.,shape);
    float height=.31+blades*.22+.19*smoothstep(.4,.98,crossSection);
    vec3 color=pigment*(.91+.13*blades);
    paint=mix(paint,vec4(color,height),coverage);
  }
  gl_FragColor=paint;
}`;
const display = fields + `
uniform vec2 texel;
uniform vec2 light;
uniform bool relief;
void main(){
  vec4 paint=texture2D(field,vUv);
  float paper=.985+.03*(noise(vUv*vec2(470.,290.))-.5);
  vec3 c=paint.rgb*paper;
  if(relief){
    float dx=texture2D(field,vUv+vec2(texel.x,0)).a-texture2D(field,vUv-vec2(texel.x,0)).a;
    float dy=texture2D(field,vUv+vec2(0,texel.y)).a-texture2D(field,vUv-vec2(0,texel.y)).a;
    vec3 normal=normalize(vec3(-dx*8.,-dy*8.,1.));
    vec3 source=normalize(vec3(light,1.));
    float shine=pow(max(0.,dot(normal,normalize(source+vec3(0.,0.,1.)))),12.);
    c=c*(.78+.26*max(0.,dot(normal,source)))+shine*.05*smoothstep(0.,.1,paint.a);
  }
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
}`;

export function createPaintSurface(THREE, renderer, width, height, relief) {
  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  const geometry = new THREE.PlaneGeometry(2, 2);
  const quad = new THREE.Mesh(geometry);
  quad.frustumCulled = false;
  scene.add(quad);
  const aspect = width / height;
  const makeTarget = () => new THREE.WebGLRenderTarget(width, height, { depthBuffer: false });
  let front = makeTarget(), back = makeTarget();
  const uniforms = {
    field: { value: null }, aspect: { value: aspect }, count: { value: 0 },
    strokes: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) },
    pigment: { value: new THREE.Color() }, reset: { value: false },
    texel: { value: new THREE.Vector2(1 / width, 1 / height) },
    light: { value: new THREE.Vector2(-.54,.62) }, relief: { value: relief },
    grainAxis: { value: new THREE.Vector2(0, 1) },
  };
  const makePass = (fragmentShader) => new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false,
  });
  const update = makePass(relief ? knife : comb);
  const show = makePass(display);
  const queue = [];
  function commit(reset, color) {
    uniforms.field.value = reset ? null : front.texture;
    uniforms.reset.value = reset;
    uniforms.count.value = Math.min(queue.length, 8);
    uniforms.pigment.value.set(color);
    for (const [i, [a,b]] of queue.splice(0, 8).entries()) {
      uniforms.strokes.value[i].set(a[0]*aspect, (1-a[1]), b[0]*aspect, (1-b[1]));
    }
    quad.material = update;
    renderer.setRenderTarget(back);
    renderer.render(scene, camera);
    [front, back] = [back, front];
    renderer.setRenderTarget(null);
  }
  return {
    reset() { queue.length = 0; commit(true, '#ffffff'); },
    stroke(from, to) {
      if (queue.length < 48) queue.push([from, to]);
    },
    flush(color, direction) {
      if (!queue.length) return;
      if (direction) {
        const [from, to] = direction;
        uniforms.grainAxis.value.set(to[1] - from[1], (to[0] - from[0]) * aspect).normalize();
      }
      while (queue.length) commit(false, color);
    },
    render(x, y) {
      uniforms.field.value = front.texture;
      uniforms.light.value.set(-.54+x*.89,.86-y*.54);
      quad.material = show;
      renderer.render(scene, camera);
    },
    dispose() {
      front.dispose(); back.dispose(); geometry.dispose(); update.dispose(); show.dispose();
    },
  };
}
