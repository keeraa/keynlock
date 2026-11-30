import {groundHeight} from './heightfield.js';

// The archive's six radial galleries and drum, reduced to their exterior
// silhouettes for the city map. The front wing opens onto the manor court.
export function placeMapManor(part,x,z){
  const level=groundHeight(x,z);
  const render=(kind,u,y,v,w,h,d,color,yaw=0)=>part(kind,x+u,level+y,z+v,w,h,d,color,yaw);
  const plaster='#dcc9a2',limestone='#baac8e',roof='#52776b';
  render('drum',0,1,0,18.5,2.2,18.5,limestone);
  render('drum',0,6.94,0,17.8,11.9,17.8,plaster);
  render('drum',0,12.64,0,18.6,.68,18.6,'#ad9b7b');
  render('drum',0,13.54,0,16.35,1.2,16.35,'#767c68');
  render('dome',0,14.14,0,16.5,4.85,16.5,'#7aab9d');
  render('domeRibs',0,14.14,0,16.57,4.89,16.57,'#a4865e');
  for(let i=0;i<6;i++){
    const yaw=i*Math.PI/3,c=Math.cos(yaw),s=Math.sin(yaw);
    const wing=(kind,u,y,v,w,h,d,color)=>render(kind,c*u+s*v,y,c*v-s*u,w,h,d,color,yaw);
    wing('detail',0,.65,13.75,7.3,1.5,19.2,limestone);
    wing('box',0,4.61,14.4,6.4,7.75,16.6,plaster);
    wing('detail',0,8.49,14.4,6.95,.34,17.04,'#b6a787');
    wing('manorVault',0,8.61,14.4,6.9,1.74,17.1,roof);
    for(const side of [-1,1]){
      for(const bay of [10.85,14.25,17.65,20.7]){
        wing('detail',side*3.21,5.7,bay,.13,2.28,1.26,'#9c9279');
        wing('detail',side*3.29,5.7,bay,.1,1.95,.90,'#58736d');
      }
      wing('detail',side*2.36,4.65,22.74,.78,7.8,.3,limestone);
    }
    wing('detail',0,5.48,22.75,2.2,2.59,.16,'#b2a588');
    wing('detail',0,5.48,22.87,1.86,2.23,.10,'#668d85');
    if(i===0){
      wing('detail',0,2.02,22.78,2.72,3.6,.22,limestone);
      wing('detail',0,1.91,22.92,2.25,3.12,.18,'#6e4b35');
      for(let step=0;step<4;step++){
        const height=(4-step)*.27;
        wing('detail',0,height/2,23.4+step*.58,4.8,height,.68,limestone);
      }
    }
    // The archive has a planted lower court in each gap between two halls.
    const angle=yaw+Math.PI/6,cos=Math.cos(angle),sin=Math.sin(angle);
    const court=(kind,u,y,v,w,h,d,color)=>{
      const dx=cos*u+sin*v,dz=cos*v-sin*u;
      render(kind,dx,groundHeight(x+dx,z+dz)-level+y,dz,w,h,d,color,angle);
    };
    court('detail',0,.14,14.95,4.7,.36,5.9,'#b5a585');
    court('detail',0,.36,14.95,3.35,.11,4.55,'#788356');
    for(const side of [-1,1]){
      court('detail',side*2.28,.47,14.95,.29,.85,6.03,limestone);
      court('crown',side*.83,.88,15+side*1.52,1.36,1.12,1.32,'#647c54');
    }
  }
  return {x,z,w:47,d:47,y:level+18.99};
}
