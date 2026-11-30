export const vertex='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
export const softenFragment=`varying vec2 vUv;uniform sampler2D source;uniform vec2 texel;uniform float radius;void main(){vec2 d=texel*radius;vec4 c=texture2D(source,vUv);vec3 soft=c.rgb*.25;soft+=(texture2D(source,vUv+vec2(d.x,0.)).rgb+texture2D(source,vUv-vec2(d.x,0.)).rgb+texture2D(source,vUv+vec2(0.,d.y)).rgb+texture2D(source,vUv-vec2(0.,d.y)).rgb)*.125;soft+=(texture2D(source,vUv+d).rgb+texture2D(source,vUv-d).rgb+texture2D(source,vUv+vec2(d.x,-d.y)).rgb+texture2D(source,vUv+vec2(-d.x,d.y)).rgb)*.0625;float load=max(c.r,max(c.g,c.b));float edge=1.-smoothstep(.08,.42,load);gl_FragColor=vec4(mix(c.rgb,soft,.18+edge*.2),c.a);}`;
// Stable paper-space granulation: no frame-dependent noise or temporal flicker.
export const displayFragment=`varying vec2 vUv;uniform sampler2D pigment,paperTex;uniform vec2 screen,texel;uniform float grainStrength;
void main(){vec3 ink=max(texture2D(pigment,vUv).rgb,vec3(0.));float density=max(ink.r,max(ink.g,ink.b));
float fine=texture2D(paperTex,vUv*screen/256.).r;
float granule=texture2D(paperTex,vUv*screen/1024.+vec2(.23,.71)).r;
float bloom=texture2D(paperTex,vUv*screen/4096.).r;
float structure=(granule-.5)*1.35+(fine-.5)*.65+(bloom-.5)*.45;
float l=length(texture2D(pigment,vUv-vec2(texel.x,0.)).rgb),r=length(texture2D(pigment,vUv+vec2(texel.x,0.)).rgb),b=length(texture2D(pigment,vUv-vec2(0.,texel.y)).rgb),t=length(texture2D(pigment,vUv+vec2(0.,texel.y)).rgb);
float pooling=min(.25,length(vec2(r-l,t-b))/(density+.035)*.16);
ink*=max(.15,1.+structure*grainStrength*1.8+pooling);
ink*=smoothstep(.002,.018,density*(1.+structure*grainStrength));
vec3 paper=vec3(.947,.923,.876)*(.986+fine*.018);
gl_FragColor=vec4(paper*exp(-ink*2.05),1.);
#include <colorspace_fragment>
}`;
export function makePaperTexture(T){const data=new Uint8Array(256*256*4);let seed=9281;for(let i=0;i<data.length;i+=4){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const n=seed>>>24;data[i]=data[i+1]=data[i+2]=n;data[i+3]=255;}const t=new T.DataTexture(data,256,256,T.RGBAFormat);t.wrapS=t.wrapT=T.RepeatWrapping;t.minFilter=t.magFilter=T.LinearFilter;t.needsUpdate=true;return t;}
