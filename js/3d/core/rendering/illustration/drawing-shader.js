import { ILLUSTRATION_LIGHTING_GLSL, ILLUSTRATION_TOON_GLSL } from './lighting-glsl.js';
export { drawingVertexShader } from './lighting-glsl.js';
// City supports orthographic depth and optional normal edges; the legacy
// perspective profile keeps its original sampling order and arithmetic.
export function createDrawingFragmentShader(profile = 'locks') {
 const city = profile === 'city';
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
`}    float edge = 0.0;
    for (int i = 0; i < 4; i++) {
      vec2 axis = i == 0 ? vec2(1.0, 0.0) : i == 1 ? vec2(-1.0, 0.0) :
        i == 2 ? vec2(0.0, 1.0) : vec2(0.0, -1.0);
      vec2 otherUv = clamp(uv + axis * uTexel * uOutlineWidth, vec2(0.0), vec2(1.0));
      float nextZ = texture2D(tDepth, otherUv).r;
${city ? `      float otherDistance = eyeDepth(nextZ);
` : `      float otherDistance = eyeDepth(otherUv);
      vec4 nextN = texture2D(tNormal, otherUv);
`}      vec4 nextColor = texture2D(tColor, otherUv);
      float depthDelta = otherDistance - centerDistance;
      float distanceChange = abs(depthDelta);
      float threshold = max(.035, min(centerDistance, otherDistance) * .012);
      // Favor the near side of a silhouette; its far side receives a softer ink wash.
      float nearSide = mix(.48, 1.0, step(0.0, depthDelta));
      float depthEdge = smoothstep(threshold, threshold * 3.2, distanceChange) *
        nearSide * (1.0 - step(.9999, min(centerZ, nextZ)));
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
`}      // Keep only strong material boundaries, not every glint and colour grain.
      float colorEdge = smoothstep(.22, .46,
${city ? `        abs(centerLuma - inkLuma(nextColor.rgb))) *
` : `        abs(inkLuma(center.rgb) - inkLuma(nextColor.rgb))) *
`}        min(center.a, nextColor.a) * .34;
      edge = max(edge, max(depthEdge, max(normalEdge, colorEdge)));
    }
    return edge;
  }

  void main() {
    vec4 center = texture2D(tColor, vUv);
    gl_FragColor = center;
    #include <tonemapping_fragment>
    vec3 paint = gl_FragColor.rgb;

${ILLUSTRATION_TOON_GLSL}
    float edge = 0.0;
${city ? `    if (uOutline > 0.0) edge = inkEdge(vUv, center) * uOutline;
` : `    if (uOutline > 0.0) edge = inkEdge(vUv) * uOutline;
`}    vec3 ink = vec3(.018, .030, .035);
    gl_FragColor = vec4(mix(clamp(paint, 0.0, 1.0), ink, edge * .96),
      max(center.a, edge * .95));
    #include <colorspace_fragment>
  }
`;
}
