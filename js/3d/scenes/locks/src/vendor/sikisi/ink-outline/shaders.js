// @ts-check
// GLSL of the ink outline. Extracted from KEYNLOCK Lair (scenes/lair/src/rendering/scene-outline.js).
export const vertexShader = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

export const fragmentShader = /* glsl */`
  uniform sampler2D tColor;
  uniform sampler2D tDepth;
  uniform sampler2D tNormal;
  uniform vec2 uResolution;
  uniform mat4 uProjectionInverse;
  uniform vec3 uViewUp;
  uniform float uNear, uFar, uWidth, uInk, uNormalThreshold, uDepthThreshold, uPlaneThreshold, uFadeNear, uFadeFar, uUseNormals;
  uniform vec3 uInkColor;
  varying vec2 vUv;

  float rawDepth(vec2 uv) { return texture2D(tDepth, uv).r; }
  vec3 viewPosition(vec2 uv, float depth) {
    vec4 view = uProjectionInverse * vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
    return view.xyz / view.w;
  }
  float occupied(float depth) { return 1.0 - step(0.99995, depth); }
  float viewDistance(float depth) { return (uNear * uFar) / max(.0001, uFar - depth * (uFar - uNear)); }
  // View-space normal from the normal pass (MeshNormalMaterial packs it 0..1).
  // Without the normal pass (low quality) every face reads as facing the
  // camera: folds then come only from depth steps.
  vec3 normalAt(vec2 uv) {
    return uUseNormals > .5 ? normalize(texture2D(tNormal, uv).rgb * 2.0 - 1.0) : vec3(0.0, 0.0, 1.0);
  }

  float closestInkDepth;
  float edgeAt(vec2 direction, float depth, float distance, vec3 normal, float here) {
    vec2 uv = clamp(vUv + direction * uWidth / uResolution, vec2(.001), vec2(.999));
    float neighborDepth = rawDepth(uv);
    closestInkDepth = min(closestInkDepth, neighborDepth);
    float there = occupied(neighborDepth);
    float silhouette = abs(here - there);
    float neighborDistance = viewDistance(neighborDepth);
    // A step in distance, relative to how far away it is.
    float jump = abs(distance - neighborDistance) / max(.05, min(distance, neighborDistance));
    float crease = 0.0;
    vec3 neighborNormal = normal;
    if (here > .5 && there > .5) {
      neighborNormal = normalAt(uv);
      // A small step off this face's plane: a frame's 4 cm off the wall. Measured
      // against the plane (real normals), so a wall seen at a slant is no step.
      float planeGap = uUseNormals > .5
        ? abs(dot(viewPosition(uv, neighborDepth) - viewPosition(vUv, depth), normal)) / max(.05, distance)
        : 0.0;
      crease = max(max(
        smoothstep(uNormalThreshold, uNormalThreshold + .15, length(normal - neighborNormal)),
        smoothstep(uDepthThreshold, uDepthThreshold * 1.8, jump)),
        smoothstep(uPlaneThreshold, uPlaneThreshold * 1.8, planeGap));
      // Floor boards, table tops and papers: two upward faces with only a small
      // step between them (plank seams, ruled lines) get no ink. A real drop,
      // like a table top over the floor, keeps it.
      float upward = uUseNormals * smoothstep(.82, .94, dot(normal, uViewUp)) * smoothstep(.82, .94, dot(neighborNormal, uViewUp));
      crease *= 1.0 - upward * (1.0 - smoothstep(.06, .14, jump));
    }
    // Ink goes on the farther surface, outside the nearer silhouette. Along a
    // fold (no real depth step) it goes on the face turned further from the
    // camera (smaller view-space normal z): one side, the same along the edge.
    float relative = (distance - neighborDistance) / max(.05, distance);
    float farther = smoothstep(-uDepthThreshold * .12, uDepthThreshold * .12, relative);
    float decisive = smoothstep(uDepthThreshold * .6, uDepthThreshold * 1.6, jump);
    float oblique = smoothstep(-.02, .02, neighborNormal.z - normal.z);
    float outside = mix(farther, mix(oblique, farther, decisive), here * there);
    return max(silhouette, crease) * outside;
  }

  float inkEdge() {
    float depth = rawDepth(vUv);
    float here = occupied(depth);
    closestInkDepth = depth;
    float distance = viewDistance(depth);
    vec3 normal = here > .5 ? normalAt(vUv) : vec3(0.0, 0.0, 1.0);
    vec4 cardinal = vec4(
      edgeAt(vec2( 1.0,  0.0), depth, distance, normal, here), edgeAt(vec2(-1.0,  0.0), depth, distance, normal, here),
      edgeAt(vec2( 0.0,  1.0), depth, distance, normal, here), edgeAt(vec2( 0.0, -1.0), depth, distance, normal, here));
    vec4 diagonal = vec4(
      edgeAt(vec2( .7,  .7), depth, distance, normal, here), edgeAt(vec2(-.7,  .7), depth, distance, normal, here),
      edgeAt(vec2( .7, -.7), depth, distance, normal, here), edgeAt(vec2(-.7, -.7), depth, distance, normal, here));
    vec4 peaks = max(cardinal, diagonal);
    float peak = max(max(peaks.x, peaks.y), max(peaks.z, peaks.w));
    // Agreement across directions makes the solid stroke; one tap a soft fringe.
    float support = dot(cardinal, vec4(1.0)) + dot(diagonal, vec4(.8));
    float outline = mix(peak, smoothstep(0.0, 2.6, support), .72);
    return outline * mix(1.0, .45, smoothstep(uFadeNear, uFadeFar, viewDistance(closestInkDepth)));
  }

  void main() {
    vec4 color = texture2D(tColor, vUv);
    float ink = uInk > 0.0 ? inkEdge() * uInk : 0.0;
    // Glass in front, or an object marked userData.excludeFromInk (the normal buffer's alpha is 0 there): the lines behind
    // it stay faint instead of showing through the tubes and flasks.
    float glass = uUseNormals > .5 ? 1.0 - texture2D(tNormal, vUv).a : 0.0;
    ink *= 1.0 - .85 * glass;
    gl_FragColor = vec4(mix(color.rgb, uInkColor, clamp(ink, 0.0, 1.0)), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

