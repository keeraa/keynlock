// Draw the sheen in the existing water material. The shoreline alpha test
// and scene depth still clip it behind embankments and bridge arches.
export function attachRiverGlints(material,{width,depth}){
  const elapsed={value:0};
  const compile=material.onBeforeCompile;
  const cacheKey=material.customProgramCacheKey();
  material.onBeforeCompile=shader=>{
    compile.call(material,shader);
    shader.uniforms.uRiverTime=elapsed;
    shader.fragmentShader=`
      uniform float uRiverTime;
      float riverHash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float riverGlints(vec2 p, float scale) {
        vec2 stream = vec2(dot(p, vec2(.64, -.768)), dot(p, vec2(.768, .64)));
        vec2 lanes = vec2(stream.x - uRiverTime * 1.2, stream.y);
        lanes.y += sin(stream.x * .075) * 1.35 + sin(stream.x * .031 + stream.y * .04) * 3.7;
        vec2 grid = lanes / (vec2(17., 5.5) * scale);
        grid.x += riverHash(vec2(floor(grid.y), 8.));
        vec2 tile = floor(grid);
        vec2 f = fract(grid);
        float seed = riverHash(tile);
        float band = .30 + riverHash(tile + vec2(3., 17.)) * .40;
        float drift = sin(stream.x * .21 + uRiverTime * .75 + seed * 6.28) * .10;
        float distanceToLine = abs(f.y - band + drift);
        float glint = 1.0 - smoothstep(.026, .088, distanceToLine);
        float fade = smoothstep(.14, .38, f.x) * (1. - smoothstep(.57, .87, f.x));
        float pulse = .60 + .40 * sin(uRiverTime * .39 + seed * 19.);
        return glint * fade * pulse * smoothstep(.64, .98, seed);
      }
    ${shader.fragmentShader}`;
    shader.fragmentShader=shader.fragmentShader.replace('#include <alphatest_fragment>',`
      #include <alphatest_fragment>
      vec2 riverPoint = vMapUv * vec2(${width.toFixed(1)}, ${depth.toFixed(1)});
      float sheen = riverGlints(riverPoint, 1.) + .48 * riverGlints(riverPoint + vec2(26., 5.), 1.65);
      float screenFade = 1. - smoothstep(.55, 3., length(fwidth(riverPoint)));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .75, .64), sheen * screenFade * .15);
    `);
  };
  material.customProgramCacheKey=()=>`river-glints:${width}:${depth}:${cacheKey}`;
  return time=>{elapsed.value=time*.001;};
}
