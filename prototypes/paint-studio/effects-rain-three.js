export function createRainDrops(THREE, renderer, canvas) {
  const { width, height } = canvas;
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, width, height, 0, 1, 100);
  camera.position.z = 50;
  const sheet = new THREE.CanvasTexture(canvas);
  sheet.colorSpace = THREE.SRGBColorSpace;
  sheet.generateMipmaps = false;
  sheet.minFilter = THREE.LinearFilter;
  const geometry = new THREE.LatheGeometry([
    [0, -1], [.55, -.91], [.91, -.60], [1, -.20], [.91, .20],
    [.68, .55], [.39, .88], [.17, 1.12], [0, 1.28],
  ].map(([x, y]) => new THREE.Vector2(x, y)), 32);
  geometry.computeVertexNormals();
  const material = new THREE.ShaderMaterial({
    transparent: true,
    // The 2D canvas composites this layer, so write straight RGBA here.
    blending: THREE.NoBlending,
    uniforms: { sheet: { value: sheet }, viewSize: { value: new THREE.Vector2(width, height) } },
    vertexShader: `
      varying vec3 normalView;
      varying vec2 screenUV;
      void main() {
        normalView = normalize(normalMatrix * mat3(instanceMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.);
        screenUV = gl_Position.xy * .5 + .5;
      }`,
    fragmentShader: `
      uniform sampler2D sheet;
      uniform vec2 viewSize;
      varying vec3 normalView;
      varying vec2 screenUV;
      void main() {
        vec3 n = normalize(normalView);
        float edge = pow(1. - clamp(n.z,0.,1.), 3.);
        vec3 base = texture2D(sheet, screenUV - n.xy * 5.5 / viewSize).rgb;
        float soft = pow(max(0., dot(n, normalize(vec3(-.42,.46,.82)))), 7.);
        float glint = pow(max(0., dot(n, normalize(vec3(-.33,.32,.89)))), 32.);
        float bounce = pow(max(0., dot(n, normalize(vec3(.29,-.64,.71)))), 17.);
        float rim = edge * (.28 + .30 * max(0., -n.y));
        vec3 water = mix(base * (1.02 - rim * .58), vec3(.96,.98,1.), soft*.45 + glint*.47 + bounce*.21);
        gl_FragColor = vec4(water, .42 + .40*edge + .22*soft);
        #include <colorspace_fragment>
      }`,
  });
  const dropsMesh = new THREE.InstancedMesh(geometry, material, 48);
  dropsMesh.frustumCulled = false;
  dropsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(dropsMesh);
  const pose = new THREE.Object3D();
  return {
    draw(ctx, drops, t) {
      let count = 0;
      for (const drop of drops) {
        const flight = 1 + (t - drop.impact) / drop.duration;
        if (flight < 0 || flight >= 1) continue;
        const settle = Math.max(0, (flight - .92) / .08);
        const size = drop.size * .78;
        pose.position.set(drop.x + 3 * (1 - flight),
          height - drop.y + 186 * (1 - flight * flight), 0);
        pose.rotation.z = .10 * Math.sin(drop.x);
        pose.scale.set(size * (1 + settle * .45), size * (1.01 + flight * .31 - settle * .69), size);
        pose.updateMatrix();
        dropsMesh.setMatrixAt(count++, pose.matrix);
      }
      if (!count) return;
      dropsMesh.count = count;
      dropsMesh.instanceMatrix.needsUpdate = true;
      sheet.needsUpdate = true;
      renderer.render(scene, camera);
      ctx.drawImage(renderer.domElement, 0, 0, width, height);
    },
    dispose() {
      dropsMesh.dispose();
      material.dispose();
      geometry.dispose();
      sheet.dispose();
    },
  };
}
