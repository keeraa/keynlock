export function createStreetLighting(T,lamps,width,depth){
  const canvas=document.createElement('canvas');
  canvas.width=1536;
  canvas.height=Math.round(canvas.width*depth/width);
  const ctx=canvas.getContext('2d');
  ctx.scale(canvas.width/width,canvas.height/depth);
  ctx.translate(width/2,depth/2);
  ctx.fillStyle='#000';
  ctx.fillRect(-width/2,-depth/2,width,depth);
  for(const {x,z,lightDirection:[dx,dz],style} of lamps){
    const radius=style==='industrial'?8.5:7.5;
    ctx.save();
    ctx.translate(x+dx*radius*.42,z+dz*radius*.42);
    ctx.rotate(Math.atan2(dz,dx));
    ctx.scale(1,.65);
    const falloff=ctx.createRadialGradient(0,0,0,0,0,radius);
    falloff.addColorStop(0,'#ffffffd4');
    falloff.addColorStop(.24,'#ffffffa8');
    falloff.addColorStop(.52,'#ffffff45');
    falloff.addColorStop(.8,'#ffffff0d');
    falloff.addColorStop(1,'#ffffff00');
    ctx.fillStyle=falloff;
    ctx.fillRect(-radius,-radius,2*radius,2*radius);
    ctx.restore();
  }
  const texture=new T.CanvasTexture(canvas);
  const night={value:0};
  const extent={value:new T.Vector2(width,depth)};

  function applyTo(material){
    const previous=material.onBeforeCompile;
    material.customProgramCacheKey=()=> 'city-map-street-lighting-v1';
    material.onBeforeCompile=function(shader,renderer){
      previous.call(this,shader,renderer);
      shader.uniforms.cityStreetLight={value:texture};
      shader.uniforms.cityStreetExtent=extent;
      shader.uniforms.cityStreetNight=night;
      shader.vertexShader='varying vec2 cityStreetWorld;\n'+shader.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\ncityStreetWorld=(modelMatrix*vec4(transformed,1.0)).xz;');
      const anchor='#include <opaque_fragment>';
      shader.fragmentShader=`
        uniform sampler2D cityStreetLight;
        uniform vec2 cityStreetExtent;
        uniform float cityStreetNight;
        varying vec2 cityStreetWorld;
      `+shader.fragmentShader.replace(anchor,`
        if (cityStreetNight > 0.0) {
          vec2 streetUv = cityStreetWorld / cityStreetExtent * vec2(1.,-1.) + .5;
          float lamp = texture2D(cityStreetLight,streetUv).r;
          outgoingLight += vec3(1.,.57,.27) * lamp * (.085+.105*lamp) * cityStreetNight;
        }
        ${anchor}`);
    };
  }
  return {applyTo,setNight(value){night.value=Number(value);},dispose(){texture.dispose();}};
}
