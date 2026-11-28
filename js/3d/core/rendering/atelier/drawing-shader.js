// @ts-check
import { ILLUSTRATION_LIGHTING_GLSL, ILLUSTRATION_TOON_GLSL } from '../illustration/lighting-glsl.js';
export { drawingVertexShader } from '../illustration/lighting-glsl.js';

export const drawingFragmentShader = `
  uniform sampler2D tColor;
  uniform sampler2D tDepth;
  uniform sampler2D tNormal;
  uniform sampler2D tBlur;
  uniform vec2 uTexel;
  uniform float uNear;
  uniform float uFar;
  uniform float uToon;
  uniform float uBands;
  uniform float uOutline;
  uniform float uOutlineWidth;
  uniform float uFocus;
  uniform float uBackgroundBlur;
  uniform float uBlurNear;
  uniform float uBlurFar;
  varying vec2 vUv;

  float eyeDepth(vec2 uv) {
    float z = texture2D(tDepth, uv).r * 2.0 - 1.0;
    return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear));
  }

  float backgroundMask(float distance) {
    // The paintings and their tools remain in focus. Background objects at
    // different depths may blend together, so shelves and frames also defocus.
    return smoothstep(uBlurNear, uBlurFar, distance - uFocus);
  }

  float outlineForeground(float distance) {
    // Fade ink on distant workshop objects. The wall and gallery are also
    // explicitly excluded from the normal buffer when the camera moves there.
    return 1.0 - smoothstep(.35, 1.35, distance - uFocus);
  }

${ILLUSTRATION_LIGHTING_GLSL}  float inkEdge(vec2 uv) {
    float centerZ = texture2D(tDepth, uv).r;
    float centerDistance = eyeDepth(uv);
    vec4 centerN = texture2D(tNormal, uv);
    float edge = 0.0;
    for (int i = 0; i < 4; i++) {
      vec2 axis = i == 0 ? vec2(1.0, 0.0) : i == 1 ? vec2(-1.0, 0.0) :
        i == 2 ? vec2(0.0, 1.0) : vec2(0.0, -1.0);
      vec2 otherUv = clamp(uv + axis * uTexel * uOutlineWidth, vec2(0.0), vec2(1.0));
      float nextZ = texture2D(tDepth, otherUv).r;
      float otherDistance = eyeDepth(otherUv);
      vec4 nextN = texture2D(tNormal, otherUv);
      float depthDelta = otherDistance - centerDistance;
      float distanceChange = abs(depthDelta);
      float threshold = max(.035, min(centerDistance, otherDistance) * .012);
      // Favor the near side of a silhouette; its far side receives a softer ink wash.
      float nearSide = mix(.48, 1.0, step(0.0, depthDelta));
      // A geometry pixel with no normal alpha was explicitly excluded from ink.
      // Suppress the edge on its neighboring surface too, while retaining
      // ordinary silhouettes against empty background (depth == 1).
      float excludedNeighbor = (1.0 - step(.5, nextN.a)) * (1.0 - step(.9999, nextZ));
      float depthEdge = smoothstep(threshold, threshold * 3.2, distanceChange) *
        nearSide * centerN.a * (1.0 - excludedNeighbor) * (1.0 - step(.9999, min(centerZ, nextZ)));
      // Silhouettes and major geometric corners only; fine wooden grain is paint.
      float normalEdge = smoothstep(.34, .76, length(centerN.rgb - nextN.rgb)) *
        min(centerN.a, nextN.a) * step(centerZ, .9999) * step(nextZ, .9999) *
        (1.0 - smoothstep(threshold * 3.0, threshold * 7.0, distanceChange));
      // No color-only edges: they turned gouache brushstrokes into black dashes.
      edge = max(edge, max(depthEdge, normalEdge));
    }
    return edge;
  }

  void main() {
    vec4 center = texture2D(tColor, vUv);
    if (uBackgroundBlur > 0.0) {
      float centerDepth = eyeDepth(vUv);
      float background = backgroundMask(centerDepth) * uBackgroundBlur;
      if (background > 0.001) {
        // Blur texture is Gaussian-filtered and premultiplied by background
        // coverage. Division removes foreground-edge halos from the wall.
        vec4 soft = texture2D(tBlur, vUv);
        if (soft.a > .001) center.rgb = mix(center.rgb, soft.rgb / soft.a, background);
      }
    }
    gl_FragColor = center;
    #include <tonemapping_fragment>
    vec3 paint = gl_FragColor.rgb;

${ILLUSTRATION_TOON_GLSL}
    float edge = 0.0;
    if (uOutline > 0.0) edge = inkEdge(vUv) * uOutline * outlineForeground(eyeDepth(vUv));
    vec3 ink = vec3(.018, .030, .035);
    gl_FragColor = vec4(mix(clamp(paint, 0.0, 1.0), ink, edge * .96),
      max(center.a, edge * .95));
    #include <colorspace_fragment>
  }
`;
