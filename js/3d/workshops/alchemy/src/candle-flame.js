// @ts-check
import { createPostEffectCoverageMaterial } from '../../../core/rendering/post-effect-coverage.js';

const flameShape = /* glsl */`
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1.,0.)), f.x),
    mix(hash(i+vec2(0.,1.)), hash(i+vec2(1.,1.)), f.x), f.y);
}
vec4 sampleFlame(vec2 uv) {
  float y = uv.y;
  float motion = sin(uTime * 7.6 + y * 8.0) * .025;
  float swirl = (noise(vec2(y * 3.1, uTime * 1.8)) - .5) * .18;
  float bend = (motion + swirl) * pow(y, 1.7);
  float width = .34 * pow(1.0 - y, .77) + .008;
  float distance = abs(uv.x - .5 - bend);
  float feather = 1.0 - smoothstep(width * .58, width, distance);
  float alpha = feather * smoothstep(.0, .11, y) * (1.0 - smoothstep(.94, 1.0, y));
  float core = 1.0 - smoothstep(0.0, width * .5, distance);
  vec3 amber = mix(vec3(1.0,.25,.045), vec3(1.0,.77,.26), smoothstep(.12,.7,y));
  vec3 color = mix(amber, vec3(1.0,.97,.66), core * (1.0 - y * .43));
  color = mix(vec3(.28,.66,1.0), color, smoothstep(.035,.20,y));
  alpha *= .82 + .16 * noise(vec2(uv.x * 9., y * 11. - uTime * 2.));
  return vec4(color, alpha * .89);
}`;

export function createCandleFlameCoverage(THREE, timeUniform) {
  return createPostEffectCoverageMaterial(THREE, {
    uniforms: { uTime: timeUniform },
    shape: `
      uniform float uTime;
      ${flameShape}
      float coverage(vec2 uv) { return smoothstep(.025, .30, sampleFlame(uv).a); }
    `,
  });
}

// Soft procedural flame in genuine Three.js shader planes. Crossing quads
// give the flame volume at oblique angles without geometry-heavy particles.
export function createCandleFlameMaterial(THREE, timeUniform) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: timeUniform },
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: [
      'varying vec2 vUv;',
      'void main() {',
      '  vUv = uv;',
      '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
      '}'
    ].join('\n'),
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      ${flameShape}
      void main() { gl_FragColor = sampleFlame(vUv); }
    `
  });
}

export function createCandleFlame(THREE, material, geometry) {
  const flame = new THREE.Group();
  flame.name = 'procedural-candle-flame';
  for (const angle of [0, Math.PI / 2]) {
    const plane = new THREE.Mesh(geometry, material);
    plane.rotation.y = angle;
    plane.castShadow = plane.receiveShadow = false;
    plane.renderOrder = 12;
    flame.add(plane);
  }
  return flame;
}
