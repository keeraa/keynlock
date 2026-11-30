import { ILLUSTRATION_LIGHTING_GLSL, ILLUSTRATION_TOON_GLSL } from './lighting-glsl.js';
export { drawingVertexShader } from './lighting-glsl.js';
// City supports orthographic depth and optional normal edges; the legacy
// perspective profile keeps its original sampling order and arithmetic.
export function createDrawingFragmentShader(profile = 'locks', outlineMask = '') {
 const map = profile === 'city-map';
 const city = profile === 'city' || map;
 const masked = map && outlineMask;
 return `
  uniform sampler2D tColor;
  uniform sampler2D tDepth;
  uniform sampler2D tNormal;
  uniform vec2 uTexel;
  uniform float uNear;
  uniform float uFar;
${city ? `  uniform float uOrtho;
` : ``}  uniform float uToon;
  uniform float uBands;
  uniform float uOutline;
  uniform float uOutlineWidth;
${city ? `  uniform float uNormalEdges;
` : ``}${map ? `  uniform float uOutlineDepthScale;
` : ``}${masked ? `  uniform mat4 uClipToWorld;
${outlineMask}
` : ``}  varying vec2 vUv;

${city ? `  float eyeDepth(float rawDepth) {
    if(uOrtho > .5)return mix(uNear,uFar,rawDepth);
    float z = rawDepth * 2.0 - 1.0;
` : `  float eyeDepth(vec2 uv) {
    float z = texture2D(tDepth, uv).r * 2.0 - 1.0;
`}    return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear));
  }

${city ? `${ILLUSTRATION_LIGHTING_GLSL}  float inkEdge(vec2 uv, vec4 center) {
` : `${ILLUSTRATION_LIGHTING_GLSL}  float inkEdge(vec2 uv) {
`}    float centerZ = texture2D(tDepth, uv).r;
${city ? `    float centerDistance = eyeDepth(centerZ);
    vec4 centerN = vec4(0.0);
    if (uNormalEdges > 0.0) centerN = texture2D(tNormal, uv);
    float centerLuma = inkLuma(center.rgb);
` : `    float centerDistance = eyeDepth(uv);
    vec4 centerN = texture2D(tNormal, uv);
    vec4 center = texture2D(tColor, uv);
`}${map ? `    vec2 stepUv = uTexel * uOutlineWidth;
    vec4 neighbors = vec4(
      texture2D(tDepth, clamp(uv + vec2(stepUv.x, 0.0), 0.0, 1.0)).r,
      texture2D(tDepth, clamp(uv - vec2(stepUv.x, 0.0), 0.0, 1.0)).r,
      texture2D(tDepth, clamp(uv + vec2(0.0, stepUv.y), 0.0, 1.0)).r,
      texture2D(tDepth, clamp(uv - vec2(0.0, stepUv.y), 0.0, 1.0)).r);
` : ``}    float edge = 0.0;
    for (int i = 0; i < 4; i++) {
      vec2 axis = i == 0 ? vec2(1.0, 0.0) : i == 1 ? vec2(-1.0, 0.0) :
        i == 2 ? vec2(0.0, 1.0) : vec2(0.0, -1.0);
      vec2 otherUv = clamp(uv + axis * uTexel * uOutlineWidth, vec2(0.0), vec2(1.0));
      float nextZ = ${map ? 'neighbors[i]' : 'texture2D(tDepth, otherUv).r'};
${city ? `      float otherDistance = eyeDepth(nextZ);
` : `      float otherDistance = eyeDepth(otherUv);
      vec4 nextN = texture2D(tNormal, otherUv);
`}${map ? `` : `      vec4 nextColor = texture2D(tColor, otherUv);
`}      float depthDelta = otherDistance - centerDistance;
      float distanceChange = abs(depthDelta);
${map ? `      // At a shallow view, even a flat ground plane can cross several
      // metres of depth per pixel. Keep depth jumps and reject linear slopes.
      float oppositeZ = neighbors[i ^ 1];
      if (uOrtho > .5 && oppositeZ < .9999) {
        float slope = centerDistance - eyeDepth(oppositeZ);
        distanceChange = min(distanceChange, abs(depthDelta - slope));
      }
` : ``}      float threshold = max(.035, min(centerDistance, otherDistance) * ${map ? '(uOrtho > .5 ? uOutlineDepthScale : .012)' : '.012'});
      // Favor the near side of a silhouette; its far side receives a softer ink wash.
      float nearSide = mix(.48, 1.0, step(0.0, depthDelta));
      float depthEdge = smoothstep(threshold, threshold * 3.2, distanceChange) *
        nearSide * (1.0 - step(.9999, ${map ? 'max' : 'min'}(centerZ, nextZ)));
      // Suppress normal edges on broad curved surfaces and reflective shading.
${city ? `      float normalEdge = 0.0;
      if (uNormalEdges > 0.0) {
        vec4 nextN = texture2D(tNormal, otherUv);
        normalEdge = smoothstep(.23, .67, length(centerN.rgb - nextN.rgb)) *
          min(centerN.a, nextN.a) * step(centerZ, .9999) * step(nextZ, .9999) *
          (1.0 - smoothstep(threshold * 3.0, threshold * 7.0, distanceChange)) * uNormalEdges;
      }
` : `      float normalEdge = smoothstep(.23, .67, length(centerN.rgb - nextN.rgb)) *
        min(centerN.a, nextN.a) * step(centerZ, .9999) * step(nextZ, .9999) *
        (1.0 - smoothstep(threshold * 3.0, threshold * 7.0, distanceChange));
`}${map ? `      edge = max(edge, max(depthEdge, normalEdge));
` : `      // Keep only strong material boundaries, not every glint and colour grain.
      float colorEdge = smoothstep(.22, .46,
        abs(${city ? 'centerLuma' : 'inkLuma(center.rgb)'} - inkLuma(nextColor.rgb))) *
        min(center.a, nextColor.a) * .34;
      edge = max(edge, max(depthEdge, max(normalEdge, colorEdge)));
`}    }
${masked ? `    // The world fades into the background, but still occupies the depth buffer.
    if (edge > 0.0) {
      vec4 world = uClipToWorld * vec4(uv * 2.0 - 1.0, centerZ * 2.0 - 1.0, 1.0);
      edge *= smoothstep(.015, .40, cityMapCoverage(world.xz / world.w));
    }
` : ``}    return edge;
  }

  void main() {
    vec4 center = texture2D(tColor, vUv);
    gl_FragColor = center;
    #include <tonemapping_fragment>
    vec3 paint = gl_FragColor.rgb;

${ILLUSTRATION_TOON_GLSL}
    float edge = 0.0;
${city ? `    if (uOutline > 0.0) edge = inkEdge(vUv, center) * uOutline;${map ? '\n    edge *= center.a * center.a * center.a;' : ''}
` : `    if (uOutline > 0.0) edge = inkEdge(vUv) * uOutline;
`}    vec3 ink = vec3(.018, .030, .035);
    gl_FragColor = vec4(mix(clamp(paint, 0.0, 1.0), ink, edge * .96),
      ${map ? '1.0' : 'max(center.a, edge * .95)'});
    #include <colorspace_fragment>
  }
`;
}
