import * as THREE from 'three';

// The old vertical tube strokes would show through transparent vessels from
// above. Fade only those strokes, replacing them with a real 3D silhouette.
export function sideContourVisibility(elevation) {
  return 1 - THREE.MathUtils.smoothstep(elevation, .59, .97);
}

function makeSilhouetteMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0x253439) },
      uWidth: { value: 1 },
      uOpacity: { value: .9 }
    },
    extensions: { derivatives: true },
    transparent: true, depthTest: true, depthWrite: false,
    side: THREE.FrontSide, toneMapped: false,
    vertexShader: `
      varying vec3 vViewNormal;
      varying vec3 vViewPosition;
      void main() {
        vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
        vViewPosition = viewPosition.xyz;
        vViewNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * viewPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uWidth;
      uniform float uOpacity;
      varying vec3 vViewNormal;
      varying vec3 vViewPosition;
      void main() {
        // Grazing-angle geometry forms the actual contour at ANY camera pitch.
        // Its fwidth is screen-space, keeping the stroke thin at every zoom.
        float facing = abs(dot(normalize(vViewNormal), normalize(-vViewPosition)));
        float pixelWidth = max(fwidth(facing), .0005) * max(.4, uWidth) * 1.75;
        float ink = 1.0 - smoothstep(0.0, pixelWidth, facing);
        if (ink < .015) discard;
        gl_FragColor = vec4(uColor, uOpacity * ink);
        #include <colorspace_fragment>
      }
    `
  });
}

// The embedded renderer already has a coverage mask from the exact glass
// mesh and uses it for silhouettes. The standalone lab uses that same geometry
// for grazing-angle ink. Both views retain the lip detail.
export function createGlassContour(parent, rimRadius, rimY, { thicknessScale = 1, silhouetteGeometry = null } = {}) {
  const group = new THREE.Group();
  parent.add(group);
  const material = new THREE.MeshBasicMaterial({
    color: 0x253439, transparent: true, opacity: .83,
    depthWrite: false, depthTest: true, toneMapped: false
  });
  const segments = rimRadius < .55 ? 40 : 56;
  const makeRim = width => new THREE.TorusGeometry(rimRadius, .0064 * thicknessScale * width, 5, segments);
  const rim = new THREE.Mesh(makeRim(1), material);
  rim.position.y = rimY + .006;
  rim.rotation.x = Math.PI / 2;
  rim.renderOrder = 11;
  group.add(rim);

  const silhouetteMaterial = silhouetteGeometry ? makeSilhouetteMaterial() : null;
  if (silhouetteMaterial) {
    const silhouette = new THREE.Mesh(silhouetteGeometry, silhouetteMaterial);
    silhouette.name = 'angle-aware-glass-outline';
    silhouette.renderOrder = 11.5;
    group.add(silhouette);
  }

  let thickness = 1;
  return {
    group,
    setStyle(active, width, color) {
      group.visible = active;
      material.color.copy(color);
      if (silhouetteMaterial) {
        silhouetteMaterial.uniforms.uColor.value.copy(color);
        silhouetteMaterial.uniforms.uWidth.value = width * thicknessScale;
      }
      if (!active || Math.abs(width - thickness) < .01) return;
      thickness = width;
      rim.geometry.dispose();
      rim.geometry = makeRim(width);
    }
  };
}
