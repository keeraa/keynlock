// Shared lighting arithmetic; constants preserve the approved look.
export const drawingVertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;
export const ILLUSTRATION_LIGHTING_GLSL = `  float inkLuma(vec3 c) {
    return dot(c, vec3(.2126, .7152, .0722));
  }

  // Flatten each lighting band, but feather its transition to avoid hard flickering.
  float paintedBand(float light, float bands) {
    float steps = max(1.0, bands - 1.0);
    float position = clamp(light, 0.0, 1.0) * steps;
    return (floor(position) + smoothstep(.36, .64, fract(position))) / steps;
  }

`;
export const ILLUSTRATION_TOON_GLSL = `    if (uToon > 0.0) {
      float light = inkLuma(paint);
      float flatLight = paintedBand(light, uBands);
      float paintedLight = mix(light, flatLight, uToon * .86);
      paint *= clamp(paintedLight / max(light, .075), .60, 1.32);
      float highlight = smoothstep(.22, .83, light);
      vec3 coolShadow = vec3(.958, .976, 1.018);
      vec3 warmLight = vec3(1.018, 1.009, .984);
      paint *= mix(vec3(1.0), mix(coolShadow, warmLight, highlight), uToon);
      paint = mix(vec3(inkLuma(paint)), paint, 1.0 + uToon * .07);
    }
`;
