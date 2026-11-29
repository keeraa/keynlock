// A soft foreground mask for transparent geometry that does not write depth.
// Compare with the main scene depth so opaque foreground still occludes it.
export function createPostEffectCoverageMaterial(THREE, {
  uniforms = {},
  shape = 'float coverage(vec2 uv) { return 1.0; }',
  glass = false,
} = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { ...uniforms, tOpaqueDepth: { value: null }, uMaskSize: { value: new THREE.Vector2() }, uGlassId: { value: 0 } },
    side: THREE.DoubleSide,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    forceSinglePass: true,
    // Glass writes an ID into red. Flame coverage accumulates in green
    // without overwriting that ID. Alpha is the combined foreground mask.
    blending: glass ? THREE.NormalBlending : THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendEquationAlpha: THREE.AddEquation,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    toneMapped: false,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D tOpaqueDepth;
      uniform vec2 uMaskSize;
      uniform float uGlassId;
      varying vec2 vUv;
      ${shape}
      void main() {
        float opaqueDepth = texture2D(tOpaqueDepth, gl_FragCoord.xy / uMaskSize).r;
        if (gl_FragCoord.z > opaqueDepth + .00001) discard;
        float alpha = coverage(vUv);
        if (alpha <= .001) discard;
        gl_FragColor = vec4(uGlassId, uGlassId > 0.0 ? 0.0 : alpha, 0.0, alpha);
      }
    `,
  });
}
