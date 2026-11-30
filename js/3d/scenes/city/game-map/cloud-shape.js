import {cumulusNoise} from '../vendor/sikisi/effect/cumulus-clouds/village-cumulus-field.js';

// Five shared volumes from broad banks to thin, broken clouds. Individual
// clouds still vary in size and altitude without allocating their own textures.
const silhouettes=[
  [[.30,.33,.43,.24,.20,.20],[.47,.50,.51,.22,.37,.28],[.66,.41,.52,.26,.28,.19],
    [.77,.36,.61,.15,.17,.14],[.47,.36,.71,.20,.18,.15]],
  [[.21,.40,.59,.16,.19,.15],[.37,.43,.54,.23,.25,.16],[.59,.43,.45,.25,.18,.14],
    [.79,.48,.40,.17,.11,.12],[.61,.55,.61,.14,.12,.13]],
  [[.30,.52,.35,.20,.25,.19],[.44,.62,.48,.26,.29,.22],[.62,.45,.63,.19,.25,.25],
    [.77,.32,.72,.14,.13,.14],[.42,.38,.70,.21,.23,.18],[.67,.60,.39,.15,.18,.15]],
  [[.17,.39,.67,.13,.11,.11],[.34,.43,.63,.22,.15,.14],[.51,.49,.56,.22,.13,.16],
    [.58,.59,.39,.18,.12,.13],[.78,.52,.35,.17,.17,.12],[.87,.65,.49,.08,.12,.09]],
  [[.28,.38,.33,.19,.17,.17],[.38,.47,.43,.23,.25,.24],[.57,.56,.48,.26,.34,.25],
    [.72,.43,.63,.22,.24,.17],[.81,.31,.59,.14,.12,.13],[.45,.38,.73,.17,.17,.15]],
];

export function sculptCloudField(texture,shape,seed){
  const {data,width:size}=texture.image;
  const lobes=silhouettes[shape];
  const step=1/(size-1);
  let index=0;
  for(let z=0;z<size;z++)for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x*step,v=y*step,w=z*step;
    const flow=cumulusNoise(u*6,v*7,w*6,seed)-.5;
    const grain=cumulusNoise(u*17,v*17,w*17,seed+73)-.5;
    let core=0,body=0;
    for(const [cx,cy,cz,rx,ry,rz] of lobes){
      const distance=((u-cx+flow*.085)/rx)**2+((v-cy+flow*.065)/ry)**2+((w-cz-flow*.075)/rz)**2;
      const density=Math.max(0,1-distance);
      core=Math.max(core,density);
      body+=density;
    }
    const villageDensity=data[index]/255;
    const density=(core*.63+body*.13)*(.77+villageDensity*.33)+flow*.27+grain*.12-.065;
    data[index++]=Math.round(255*Math.max(0,Math.min(1,density)));
  }
  texture.needsUpdate=true;
}
