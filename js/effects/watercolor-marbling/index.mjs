import { createFluidShaders } from '../watercolor-smoke/fluid-shaders.js';
import { createPourRandom } from '../watercolor-smoke/pour-random.js';
import { createRendererGuard } from '../watercolor-smoke/render-utils.js';
import {
  vertex,
  WASH_FIELD_GLSL,
} from '../watercolor-smoke/shaders.js';

export const marblingColors = [
  ['#354989', 'Индиго'],
  ['#258b80', 'Бирюза'],
  ['#b13a70', 'Кармин'],
  ['#da7469', 'Коралловый'],
  ['#d4aa60', 'Охра'],
  ['#71539a', 'Сиреневый'],
  ['#85345d', 'Сливовый'],
  ['#588951', 'Зелёный шалфей'],
  ['#248cb3', 'Лазурь'],
  ['#b95039', 'Терракота'],
  ['#c33b66', 'Малиновый'],
  ['#394d62', 'Сланцевый'],
  ['#ffffff', 'Белый'],
  ['#f2e7d5', 'Молочный'],
];
export const marblingBrushRadius = 0.057;

const transport = `varying vec2 vUv;
uniform sampler2D field, flow;
uniform vec2 texel;
uniform float decay, travelRate;
void main(){
  vec2 v = texture2D(flow,vUv).xy * texel * travelRate;
  vec2 offset = texture2D(flow,vUv-v*.5).xy * texel * travelRate;
  gl_FragColor=texture2D(field,vUv-offset)*decay;
}`;

const splat = `varying vec2 vUv;
uniform sampler2D field;
uniform vec2 start, finish, force;
uniform vec3 pigment;
uniform float aspect, radius, strength;
uniform bool stir, sweep;
${WASH_FIELD_GLSL}
void main(){
  vec2 axis=vec2(aspect,1.);
  vec2 ab=(finish-start)*axis;
  vec2 ap=(vUv-start)*axis;
  vec2 q=ap-ab*clamp(dot(ap,ab)/max(dot(ab,ab),.0000001),0.,1.);
  float grain=wcCloud(vUv*vec2(68.,42.));
  float r=length(q)/radius;
  vec4 before=texture2D(field,vUv);
  vec2 crosswise=normalize(vec2(-ab.y,ab.x)+vec2(.00001,0.));
  if(stir){
    vec2 twist=vec2(-q.y,q.x)/radius*.52;
    float weight=exp(-r*r*2.4);
    vec2 pull=vec2(0.);
    if(sweep){
      pull=crosswise*((grain-.5)*3.4-1.4*dot(q,crosswise)/radius);
      twist*=1.7;
    }
    vec2 velocity=before.xy+(force+twist+pull)*weight;
    gl_FragColor=vec4(velocity/max(1.,length(velocity)/4.2),0.,1.);
  }else{
    float mask=(1.-smoothstep(.12,1.10,r+(grain-.5)*.28))*strength;
    if(sweep){
      float cross=dot(q,crosswise)/radius;
      float offset=(wcCloud(vUv*vec2(34.,17.))-.5)*.85;
      float center=1.-smoothstep(.14,.27,abs(cross-offset));
      float side=1.-smoothstep(.075,.14,abs(cross-offset-.35-grain*.22));
      float wake=max(center,side*.62)*mix(.50,1.,grain);
      vec3 carried=mix(before.rgb,pigment*before.a,mask*.28);
      vec3 existing=before.rgb/max(before.a,.001);
      vec3 wakeColor=mix(pigment,existing,.62*smoothstep(.02,.45,before.a));
      gl_FragColor=mix(vec4(carried,before.a),vec4(wakeColor,1.),mask*wake);
    }else{
      gl_FragColor=mix(before,vec4(pigment,1.),mask);
    }
  }
}`;

const paint = `varying vec2 vUv;
uniform sampler2D field, flow, paperWash;
uniform vec4 washBounds;
uniform float washOpacity, shiftDown;
${WASH_FIELD_GLSL}
vec3 dragStain(vec2 uv,vec3 paper){
  vec4 carried=vec4(0.);
  float strongest=0.;
  float grain=wcCloud(uv*vec2(285.,18.));
  float brushWidth=.0018;
  float lengthOnPaper=min(shiftDown,1.-uv.y);
  const int trailSamples=20;
  for(int i=0;i<trailSamples;i++){
    float along=(float(i)+.5)/float(trailSamples);
    vec2 path=uv+vec2((grain-.5)*brushWidth*along,lengthOnPaper*along);
    vec4 pigment=texture2D(field,path);
    float weight=mix(.75,1.18,along);
    carried+=pigment*weight;
    strongest=max(strongest,pigment.a);
  }
  vec3 pigment=carried.rgb/max(.001,carried.a);
  float coverage=smoothstep(.024,.56,mix(carried.a/float(trailSamples),strongest,.58));
  float settling=smoothstep(.002,.045,shiftDown);
  float edge=smoothstep(0.,.025,lengthOnPaper);
  return mix(paper,pigment,coverage*settling*edge*(.47+.14*grain));
}
void main(){
  vec2 sampleUv=vUv+vec2(0.,shiftDown);
  float inside=1.;
  if(shiftDown>0.){
    float edgeTexture=wcCloud(vec2(vUv.x*19.,9.3));
    float feather=min(shiftDown,.065+.04*edgeTexture);
    float edge=1.-feather*.32*edgeTexture;
    inside=1.-smoothstep(edge-feather,edge,sampleUv.y);
  }
  vec4 ink=texture2D(field,sampleUv);
  vec3 bath=vec3(.91,.845,.739);
  if(shiftDown>0.)bath=dragStain(vUv,bath);
  float grain=wcCloud(vUv*vec2(158.,100.));
  float detail=wcCloud(vUv*vec2(44.,28.));
  float depth=smoothstep(.046,.52,ink.a)*inside;
  vec3 color = ink.rgb/max(ink.a,.001);
  float crease = exp(-pow((ink.a-.30)*8.,2.)) * (1.-smoothstep(.05,.45,detail))*inside;
  color *= .86+.14*detail;
  vec3 water=mix(bath,color,depth*.94);
  float wrinkle=length(texture2D(flow,sampleUv).xy)*inside;
  water*=1.-crease*.15-(grain-.5)*.022*depth-min(wrinkle*.006,.025);
  if(washOpacity>0.){
    vec2 uv=(vUv-washBounds.xy)/washBounds.zw;
    vec4 stain=texture2D(paperWash,clamp(uv,0.,1.));
    float edge=smoothstep(0.,.09,uv.x)*(1.-step(1.,uv.x))*step(0.,uv.y)*(1.-step(1.,uv.y));
    water=mix(water,mix(water*stain.rgb,stain.rgb*.91,.78),stain.a*washOpacity*edge);
  }
  gl_FragColor=vec4(water,1.);
  #include <colorspace_fragment>
}`;

const track = `varying vec2 vUv;
uniform sampler2D field, flow, initial;
uniform vec2 texel;
uniform float travelRate;
void main(){
  vec4 value=texture2D(field,vUv);
  vec2 step=texture2D(flow,value.xy).xy*texel*travelRate;
  vec2 middle=value.xy+step*.5;
  vec2 next=value.xy+texture2D(flow,middle).xy*texel*travelRate;
  float age=value.z+.0037*travelRate;
  vec4 original=texture2D(initial,vUv);
  bool outside=any(lessThan(next,vec2(.0)))||any(greaterThan(next,vec2(1.)));
  gl_FragColor=age>1.||outside?vec4(original.xy,0.,1.):vec4(next,age,1.);
}`;

const tracerVertex = `uniform sampler2D positions, flow;
uniform float shiftDown;
varying float opacity;
void main(){
  vec4 tracer=texture2D(positions,uv);
  float speed=length(texture2D(flow,tracer.xy).xy);
  opacity=(.025+.29*smoothstep(.11,1.65,speed))*smoothstep(0.,.07,tracer.z)*(1.-smoothstep(.85,1.,tracer.z));
  gl_Position=vec4((tracer.xy-vec2(0.,shiftDown))*2.-1.,0.,1.);
  gl_PointSize=1.45;
}`;

const tracerFragment = `varying float opacity;
void main(){
  float mask=1.-smoothstep(.16,.51,length(gl_PointCoord-.5));
  gl_FragColor=vec4(.075,.12,.23,mask*opacity);
  #include <colorspace_fragment>
}`;

export function createMarbling(THREE, renderer, width, height, {
  motionDuration = 9,
  settlingDecay = 0.944,
  simulationHz = 45,
  gridHeight = 96,
  inkScale = 0.8,
  colors = marblingColors.slice(0, 6).map(([hex]) => hex),
  seedPoints = [[0.23, 0.29], [0.38, 0.57], [0.51, 0.34], [0.65, 0.63],
    [0.76, 0.37], [0.3, 0.72], [0.8, 0.73]],
} = {}) {
  const resources = [];
  const materials = [];
  const gridWidth = Math.round((gridHeight * width) / height);
  const fixedStep = 1 / simulationHz;
  const travelRate = 45 * fixedStep;
  const movingDecay = 0.991 ** travelRate;
  const restingDecay = settlingDecay ** travelRate;
  const texel = new THREE.Vector2(1 / gridWidth, 1 / gridHeight);
  const obstacles = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  obstacles.needsUpdate = true;
  const card = new THREE.Vector4(-2, -2, 0, 0);
  const preserve = createRendererGuard(THREE, renderer);
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const geometry = new THREE.PlaneGeometry(2, 2);
  const quad = new THREE.Mesh(geometry);
  quad.frustumCulled = false;
  scene.add(quad);
  function target(w = gridWidth, h = gridHeight, type = THREE.HalfFloatType) {
    const item = new THREE.WebGLRenderTarget(w, h, {
      type,
      depthBuffer: false,
    });
    resources.push(item);
    return item;
  }
  function pair(w, h, type) {
    return {
      read: target(w, h, type),
      write: target(w, h, type),
      swap() {
        [this.read, this.write] = [this.write, this.read];
      },
    };
  }
  const ink = pair(
    Math.round(width * inkScale),
    Math.round(height * inkScale),
    THREE.HalfFloatType,
  );
  const velocity = pair();
  const pressure = pair();
  const tracerGrid = 112;
  const tracers = pair(tracerGrid, tracerGrid);
  const tracerSeeds = new Float32Array(tracerGrid ** 2 * 4);
  const initial = new THREE.DataTexture(
    tracerSeeds,
    tracerGrid,
    tracerGrid,
    THREE.RGBAFormat,
    THREE.FloatType,
  );
  const divergence = target();
  const curl = target();
  const shared = createFluidShaders(2.35);
  function material(fragmentShader, fields) {
    const uniforms = Object.fromEntries(
      Object.entries(fields).map(([key, value]) => [key, { value }]),
    );
    const m = new THREE.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader,
      uniforms,
      depthTest: false,
      depthWrite: false,
    });
    materials.push(m);
    return m;
  }
  const boundary = { texel, obstacles, card };
  const transportPass = material(transport, {
    field: null,
    flow: null,
    texel,
    decay: 1,
    travelRate,
  });
  const splatPass = material(splat, {
    field: null,
    start: new THREE.Vector2(),
    finish: new THREE.Vector2(),
    force: new THREE.Vector2(),
    pigment: new THREE.Color(),
    aspect: width / height,
    radius: 0.06,
    strength: 0.8,
    sweep: false,
    stir: false,
  });
  const curlPass = material(shared.curlPass, { texel, v: null });
  const rotatePass = material(shared.confine, {
    texel,
    v: null,
    c: null,
    delta: 0.1 * travelRate,
    gravity: 0,
  });
  const divergencePass = material(shared.divergencePass, {
    ...boundary,
    v: null,
  });
  const pressurePass = material(shared.jacobi, {
    ...boundary,
    p: null,
    d: divergence.texture,
  });
  const projectPass = material(shared.project, {
    ...boundary,
    v: null,
    p: null,
  });
  const display = material(paint, {
    field: null, flow: null, paperWash: null,
    washBounds: new THREE.Vector4(), washOpacity: 0,
    shiftDown: 0,
  });
  const copyPass = material(
    'varying vec2 vUv;uniform sampler2D initial;void main(){gl_FragColor=texture2D(initial,vUv);}',
    { initial },
  );
  const tracerPass = material(track, {
    initial,
    texel,
    travelRate,
    field: null,
    flow: null,
  });
  const tracerGeometry = new THREE.BufferGeometry();
  const particleCount = tracerGrid ** 2;
  const uv = new Float32Array(particleCount * 2);
  for (let i = 0; i < particleCount; i++) {
    uv[i * 2] = ((i % tracerGrid) + 0.5) / tracerGrid;
    uv[i * 2 + 1] = (Math.floor(i / tracerGrid) + 0.5) / tracerGrid;
  }
  tracerGeometry.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array(particleCount * 3), 3),
  );
  tracerGeometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const tracerMaterial = new THREE.ShaderMaterial({
    vertexShader: tracerVertex,
    fragmentShader: tracerFragment,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      positions: { value: null }, flow: { value: null },
      shiftDown: { value: 0 },
    },
  });
  const tracerScene = new THREE.Scene();
  const points = new THREE.Points(tracerGeometry, tracerMaterial);
  points.frustumCulled = false;
  tracerScene.add(points);

  function draw(pass, output, values = {}) {
    for (const [name, value] of Object.entries(values))
      pass.uniforms[name].value = value;
    quad.material = pass;
    renderer.setRenderTarget(output);
    renderer.render(scene, camera);
  }
  function update(pass, field, values) {
    draw(pass, field.write, values);
    field.swap();
  }

  const pending = [];
  let elapsed = 0;
  let active = 0;
  function add(from, to, color, radius, direction, push, sweep = false) {
    const [x, y] = from;
    const [endX, endY] = to;
    const sx = (endX - x) * gridWidth;
    const sy = (y - endY) * gridHeight;
    const mag = Math.hypot(sx, sy);
    const amount = Math.min(2.7, mag * 0.38) * push;
    splatPass.uniforms.start.value.set(x, 1 - y);
    splatPass.uniforms.finish.value.set(endX, 1 - endY);
    splatPass.uniforms.force.value.set(
      direction
        ? Math.cos(direction) * push
        : (sx / Math.max(0.01, mag)) * amount,
      direction
        ? Math.sin(direction) * push
        : (sy / Math.max(0.01, mag)) * amount,
    );
    update(splatPass, velocity, {
      field: velocity.read.texture,
      stir: true,
      radius: radius * 1.25,
      sweep,
    });
    if (color) {
      splatPass.uniforms.pigment.value.set(color);
      update(splatPass, ink, {
        field: ink.read.texture,
        stir: false,
        radius: sweep ? radius * 0.67 : radius,
        strength: sweep ? 0.57 : direction ? 0.95 : 0.55,
        sweep,
      });
    }
  }
  function advance() {
    for (const item of pending.splice(0, 8)) add(...item);
    update(transportPass, velocity, {
      field: velocity.read.texture,
      flow: velocity.read.texture,
      decay: active < 1.5 ? restingDecay : movingDecay,
    });
    draw(curlPass, curl, { v: velocity.read.texture });
    update(rotatePass, velocity, { v: velocity.read.texture, c: curl.texture });
    draw(divergencePass, divergence, { v: velocity.read.texture });
    for (let i = 0; i < 7; i++)
      update(pressurePass, pressure, { p: pressure.read.texture });
    update(projectPass, velocity, {
      v: velocity.read.texture,
      p: pressure.read.texture,
    });
    update(transportPass, ink, {
      field: ink.read.texture,
      flow: velocity.read.texture,
      decay: 1,
    });
    update(tracerPass, tracers, {
      field: tracers.read.texture,
      flow: velocity.read.texture,
    });
  }
  function enqueue(stroke) {
    if (pending.length === 32) pending.shift();
    pending.push(stroke);
    active = motionDuration;
  }

  return {
    reset(seed, { empty = false } = {}) {
      pending.length = elapsed = 0;
      active = motionDuration;
      const random = createPourRandom(seed);
      preserve(() => {
        renderer.setClearColor(0, 0);
        for (const buffer of resources) {
          renderer.setRenderTarget(buffer);
          renderer.clear();
        }
        const traceRandom = createPourRandom(seed ^ 13071);
        for (let i = 0; i < tracerSeeds.length; i += 4) {
          tracerSeeds[i] = traceRandom();
          tracerSeeds[i + 1] = traceRandom();
          tracerSeeds[i + 2] = traceRandom();
          tracerSeeds[i + 3] = 1;
        }
        initial.needsUpdate = true;
        draw(copyPass, tracers.read, { initial });
        if (empty) return;
        const offset = Math.floor(random() * 3);
        for (const [i, [x, y]] of seedPoints.entries()) {
          const point = [
            x + (random() - 0.5) * 0.12,
            y + (random() - 0.5) * 0.12,
          ];
          const color = colors[(i + offset) % colors.length];
          add(
            point,
            point,
            color,
            0.081 + random() * 0.052,
            random() * Math.PI * 2 + 0.01,
            1.9 + random() * 1.3,
          );
        }
        add([0.13, 0.48], [0.61, 0.51], null, 0.16, 1.01, 1.6);
        add([0.41, 0.78], [0.88, 0.43], null, 0.13, -1.4, 1.7);
        for (let i = 0; i < 13; i++) advance();
      });
    },
    drop(x, y, color) {
      enqueue([[x, y], [x, y], color, 0.095, 0.62 + x * 5 + y * 3, 2.9]);
    },
    sweep(from, to, color, radius) {
      enqueue([from, to, color, radius * 1.85, 0, 3.1, true]);
    },
    jet(from, to, color, radius) {
      enqueue([from, to, color, radius, 0, 2.3]);
    },
    drag(from, to, color, radius = marblingBrushRadius) {
      enqueue([from, to, color, radius, 0, 1.7]);
    },
    get moving() {
      return active > 0;
    },
    step(dt) {
      if (active <= 0) return false;
      elapsed += dt;
      if (elapsed + 1e-8 < fixedStep) return false;
      preserve(() => {
        while (elapsed + 1e-8 >= fixedStep) {
          advance();
          elapsed = Math.max(0, elapsed - fixedStep);
          active -= fixedStep;
        }
      });
      return true;
    },
    render(wash, shiftDown = 0) {
      preserve(() => {
        if (wash) display.uniforms.washBounds.value.set(...wash.bounds);
        draw(display, null, {
          field: ink.read.texture,
          flow: velocity.read.texture,
          paperWash: wash?.texture ?? null,
          washOpacity: wash?.opacity ?? 0,
          shiftDown,
        });
        tracerMaterial.uniforms.positions.value = tracers.read.texture;
        tracerMaterial.uniforms.flow.value = velocity.read.texture;
        tracerMaterial.uniforms.shiftDown.value = shiftDown;
        renderer.autoClear = false;
        renderer.render(tracerScene, camera);
      });
    },
    dispose() {
      for (const buffer of resources) buffer.dispose();
      for (const program of materials) program.dispose();
      obstacles.dispose();
      initial.dispose();
      tracerMaterial.dispose();
      tracerGeometry.dispose();
      geometry.dispose();
    },
  };
}
