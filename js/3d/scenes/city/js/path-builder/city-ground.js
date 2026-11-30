const districtPigments={
  old:'#986c4a3e',port:'#ab896451',bohemian:'#b29b6f34',
  upper:'#81925f52',arts:'#a89b794a',palace:'#b3a4804f',industrial:'#8b77604f',
};

// Fields and gardens follow the shape of the dry ground. The shared terrain
// material and shore mask draw their paint underneath streets and buildings.
const fields=[
  {color:'#89966166',rows:'#617b4f45',angle:-.18,
    points:[[-982,-193],[-895,-203],[-841,-185],[-809,-149],[-825,-108],[-902,-95],[-973,-118],[-1001,-148]]},
  {color:'#a9955b60',rows:'#876a3d35',angle:.22,
    points:[[-847,-110],[-792,-110],[-754,-87],[-762,-54],[-811,-51],[-864,-71],[-875,-88]]},
  {color:'#81916364',rows:'#60754e40',angle:-.28,
    points:[[-831,-412],[-783,-406],[-748,-380],[-766,-354],[-833,-350],[-874,-371],[-868,-397]]},
  {color:'#8e9b656e',rows:'#65784a48',angle:-.19,
    points:[[-614,-677],[-571,-682],[-553,-650],[-571,-614],[-608,-613],[-629,-646]]},
  {color:'#87926064',rows:'#677c5350',angle:1.32,
    points:[[217,345],[244,350],[264,390],[259,440],[244,486],[214,505],[205,467],[218,427],[206,389]]},
  {color:'#8e986957',rows:'#67805235',angle:-.16,
    points:[[-803,642],[-762,651],[-755,675],[-792,705],[-854,716],[-895,690],[-859,652]]},
];

function trace(ctx,points,toPixel){
  ctx.moveTo(...toPixel(...points[0]));
  for(const point of points.slice(1))ctx.lineTo(...toPixel(...point));
}

function paintFields(ctx,toPixel,ppm){
  for(const {color,rows,angle,points} of fields){
    ctx.save();
    ctx.beginPath();
    trace(ctx,points,toPixel);
    ctx.closePath();
    ctx.fillStyle=color;
    ctx.fill();
    ctx.strokeStyle='#77815c48';
    ctx.lineWidth=1.5*ppm;
    ctx.stroke();
    ctx.clip();
    const [x,y]=toPixel(...points[0]);
    ctx.translate(x,y);
    ctx.rotate(angle);
    ctx.strokeStyle=rows;
    ctx.lineWidth=1.15*ppm;
    ctx.beginPath();
    for(let line=-160;line<160;line+=7){
      ctx.moveTo(-190*ppm,line*ppm);
      ctx.lineTo(190*ppm,line*ppm);
    }
    ctx.stroke();
    ctx.restore();
  }
}

export function paintCityGround(ctx,paths,toPixel,ppm){
  const districts=new Map();
  for(const path of paths){
    const id=/^city-([a-z]+)-/.exec(path.id)?.[1];
    if(!districtPigments[id]||path.kind!=='street')continue;
    if(!districts.has(id))districts.set(id,[]);
    districts.get(id).push(path);
  }
  if(!districts.size)return;
  paintFields(ctx,toPixel,ppm);
  ctx.save();
  ctx.lineCap='round';
  ctx.lineJoin='round';
  for(const [id,streets] of districts){
    ctx.beginPath();
    for(const street of streets)trace(ctx,street.p,toPixel);
    ctx.lineWidth=(id==='upper'||id==='palace'?27:31)*ppm;
    ctx.strokeStyle=districtPigments[id];
    ctx.stroke();
  }
  ctx.beginPath();
  for(const path of paths)if(path.id?.startsWith('city-arterial-'))trace(ctx,path.p,toPixel);
  ctx.lineWidth=13*ppm;
  ctx.strokeStyle='#a98b595a';
  ctx.stroke();
  ctx.restore();
}
