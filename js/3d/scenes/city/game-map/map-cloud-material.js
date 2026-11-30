import {createCumulusField} from '../vendor/sikisi/effect/cumulus-clouds/village-cumulus-field.js';
import {sculptCloudField} from './cloud-shape.js';
import {mapCoverageShader} from './horizon.js';

const vertexShader=`
  varying vec3 cloudLocal;
  varying vec2 cloudGround;

  void main(){
    cloudLocal=position;
    // Follow the same view ray as the orthographic map at the horizon.
    vec3 world=(modelMatrix*vec4(position,1.)).xyz;
    vec3 forward=-vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);
    cloudGround=world.xz+forward.xz*((6.-world.y)/min(forward.y,-.05));
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`;

const fragmentShader=`
  precision highp sampler3D;

  ${mapCoverageShader}

  out vec4 cloudColor;
  #define gl_FragColor cloudColor
  varying vec3 cloudLocal;
  varying vec2 cloudGround;
  uniform sampler3D field;
  uniform mat4 worldInverse;
  uniform vec3 sunDirection, sunColor, shadeColor, cloudShape;
  uniform float extinction, sampleCount, cloudOpacity;

  float densityAt(vec3 p){
    vec3 uv=p+.5+cloudShape*vec3(p.z+.55*p.y,(p.x+.22)*(.35+p.z),p.x-.43*p.y);
    vec3 border=.5-abs(p);
    float envelope=smoothstep(0.,.10,min(border.x,min(border.y,border.z)));
    return smoothstep(.035,.72,texture(field,uv).r)*envelope;
  }

  void main(){
    vec3 forward=-vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);
    vec3 direction=normalize(mat3(worldInverse)*forward);
    vec3 start=cloudLocal-2.*direction;
    vec3 reciprocal=1./(direction+vec3(.000001));
    vec3 a=(-vec3(.5)-start)*reciprocal,b=(vec3(.5)-start)*reciprocal;
    vec3 lo=min(a,b),hi=max(a,b);
    float enter=max(0.,max(lo.x,max(lo.y,lo.z))),leave=min(hi.x,min(hi.y,hi.z));
    if(leave<=enter)discard;
    float edgeFade=cityMapCoverage(cloudGround);
    if(edgeFade<.002)discard;

    float jitter=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    float stride=(leave-enter)/sampleCount,transmission=1.;
    vec3 light=vec3(0.);
    for(int i=0;i<44;i++){
      if(float(i)>=sampleCount||transmission<.015)break;
      vec3 p=start+direction*(enter+(float(i)+.13+.74*jitter)*stride);
      float density=densityAt(p);
      float blocked=densityAt(p+sunDirection*.096)*.7+densityAt(p+sunDirection*.22)*.3;
      float illumination=exp(-blocked*2.8);
      float absorption=1.-exp(-density*extinction*stride);
      vec3 tint=mix(shadeColor,sunColor,illumination*.85+.15);
      light+=transmission*absorption*tint;
      transmission*=1.-absorption;
    }
    float alpha=1.-transmission;
    if(alpha<.002)discard;
    gl_FragColor=vec4(light/max(alpha,.0001),alpha*edgeFade*cloudOpacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createMapCloudMaterial(T,shape){
  const seed=83+shape*31;
  const {data,size}=createCumulusField({seed});
  const field=new T.Data3DTexture(data,size,size,size);
  field.format=T.RedFormat;
  field.minFilter=field.magFilter=T.LinearFilter;
  field.unpackAlignment=1;
  sculptCloudField(field,shape,seed);

  const uniforms={
    field:{value:field},
    worldInverse:{value:new T.Matrix4()},
    sunDirection:{value:new T.Vector3()},
    sunColor:{value:new T.Color()},
    shadeColor:{value:new T.Color()},
    cloudShape:{value:new T.Vector3()},
    extinction:{value:0},
    sampleCount:{value:28},
    cloudOpacity:{value:1},
  };
  const material=new T.ShaderMaterial({
    uniforms,vertexShader,fragmentShader,glslVersion:T.GLSL3,
    side:T.BackSide,transparent:true,depthWrite:false,
    // Alpha tracks the unobscured fraction for the map's ink pass.
    blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,
    blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor,
  });
  return {
    material,
    setLight(direction,night){
      uniforms.sunDirection.value.copy(direction).normalize();
      uniforms.sunColor.value.set(night?'#8494af':'#fcf4e4');
      uniforms.shadeColor.value.set(night?'#38465f':'#9caebd');
    },
    dispose(){material.dispose();field.dispose();},
  };
}
