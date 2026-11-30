export const mapBackground='#273a30';
export const nightMapBackground='#111a2b';
export const horizonWidth=1520;
export const horizonDepth=1920;
const backgrounds=new WeakMap();

export function setMapHorizon(scene,color){
  scene.traverse(({material})=>{
    if(!material)return;
    for(const item of [].concat(material))backgrounds.get(item)?.value.set(color);
  });
}

export const mapCoverageShader=`
  float cityMapCoverage(vec2 ground){
    vec2 edge=abs(ground);
    float bank=sin(ground.y*.022)*24.0+sin(ground.y*.051-2.0)*10.0;
    float slope=sin(ground.x*.016+.8)*24.0+sin(ground.x*.039)*14.0;
    float land=1.0-smoothstep(607.0+bank,748.0,edge.x);
    vec2 limits=ground.y<0.0?vec2(387.0,503.0):vec2(325.0,432.0);
    float outskirts=1.0-smoothstep(320.0,665.0,edge.x);
    limits=mix(limits,vec2(866.0,948.0),outskirts);
    land*=1.0-smoothstep(limits.x+slope,limits.y,edge.y);
    return land;
  }
`;
const fade=`uniform vec3 cityMapBackground;\n${mapCoverageShader}`;

function fadeAfterFog(shader,position){
  // Preserve the clear color at the edge after distance fog has been applied.
  return shader.replace('#include <fog_fragment>',`
    #include <fog_fragment>
    vec3 horizonColor=linearToOutputTexel(vec4(cityMapBackground,1.0)).rgb;
    gl_FragColor.rgb=mix(horizonColor,gl_FragColor.rgb,cityMapCoverage(${position}));
  `);
}
 
export function fadeMapSurface(T,material){
  const background={value:new T.Color(mapBackground)};
  backgrounds.set(material,background);
  if(material.isShaderMaterial){
    material.uniforms.cityMapBackground=background;
    material.fragmentShader=fade+fadeAfterFog(material.fragmentShader,'worldPosition.xz');
    return;
  }
  material.onBeforeCompile=shader=>{
    shader.uniforms.cityMapBackground=background;
    const position='varying vec2 cityMapPosition;\n';
    shader.vertexShader=position+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec4 cityMapLocal=vec4(position,1.0);
      #ifdef USE_INSTANCING
        cityMapLocal=instanceMatrix*cityMapLocal;
      #endif
      cityMapPosition=(modelMatrix*cityMapLocal).xz;
    `);
    shader.fragmentShader=position+fade+fadeAfterFog(shader.fragmentShader,'cityMapPosition');
  };
}
