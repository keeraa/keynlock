import {palaceYaw,seeded} from './plan.js';

const masonry={
  street:{base:'#89816c',tones:['#a59a7e','#aaa086','#9b9279','#ada187'],cell:[13,9],gutter:1.4,angle:14,scale:.095},
  cobble:{base:'#777062',tones:['#908471','#9b907b','#9e947f','#887e6c','#a2977e'],cell:[9,7],gutter:1.6,angle:7,scale:.116},
  flags:{base:'#9e947c',tones:['#baae95','#c2b69b','#b0a68e','#c6b99f'],cell:[29,17],gutter:1.55,angle:0,scale:.105},
  ceremonial:{base:'#b4a689',tones:['#d1c4a8','#d8ccaf','#c6b89c','#dccfb2'],cell:[29,17],gutter:1.55,angle:-palaceYaw*180/Math.PI,scale:.105},
  brick:{base:'#826a56',tones:['#a88870','#b3977b','#9b7d66','#b59b81'],cell:[16,7],gutter:1.35,angle:43,scale:.124},
};

function tilePattern(ctx,paint){
  const canvas=document.createElement('canvas');
  canvas.width=192;canvas.height=128;
  paint(canvas.getContext('2d'),canvas.width,canvas.height);
  return ctx.createPattern(canvas,'repeat');
}

function masonryPattern(ctx,{base,tones,cell:[w,h],gutter,angle,scale}){
  const pattern=tilePattern(ctx,(tile,width,height)=>{
    const random=seeded(158688+w*31+h);
    tile.fillStyle=base;
    tile.fillRect(0,0,width,height);
    const cols=Math.round(width/w),rows=Math.round(height/h/2)*2;
    const sx=width/cols,sy=height/rows;
    for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
      const x=(col+(row%2)*.5)*sx+.25+random()*.38,y=row*sy+.25;
      const radius=gutter*(w<14?1.24:.46);
      const stoneWidth=sx-gutter+random()*.4,stoneHeight=sy-gutter;
      tile.fillStyle=tones[Math.floor(random()*tones.length)];
      for(const wrap of [0,-width]){
        tile.beginPath();
        tile.roundRect(x+wrap,y,stoneWidth,stoneHeight,radius);
        tile.fill();
      }
    }
  });
  pattern.setTransform(new DOMMatrix().rotate(angle).scale(scale));
  return pattern;
}

function loosePattern(ctx,base,tones,gravel){
  return tilePattern(ctx,(tile,width,height)=>{
    const random=seeded(gravel?27821:11971);
    tile.fillStyle=base;
    tile.fillRect(0,0,width,height);
    for(let i=0;i<(gravel?2200:930);i++){
      const x=random()*width,y=random()*height;
      const radius=(gravel?.58:.35)+random()*(gravel?1.35:1.2);
      tile.fillStyle=tones[i%tones.length];
      tile.beginPath();
      tile.ellipse(x,y,radius*1.42,radius,random()*Math.PI,0,Math.PI*2);
      tile.fill();
    }
  });
}

export function roadPatterns(ctx){
  const styles={};
  for(const [name,params] of Object.entries(masonry))styles[name]=masonryPattern(ctx,params);
  styles.gravel=loosePattern(ctx,'#a49b81',['#685f523b','#d1c5a46a','#877c6069','#e1d2af42'],true);
  styles.dirt=loosePattern(ctx,'#9b8b68',['#796b4d31','#bead8355','#c9b9943b'],false);
  for(const name of ['gravel','dirt'])styles[name].setTransform(new DOMMatrix().rotate(17).scale(.09));
  return styles;
}

export function paintCeremonialApproach(ctx,pattern,{path:[gate,court],width}){
  const radius=width/2;
  const x0=Math.min(gate[0],court[0])-radius-2,x1=Math.max(gate[0],court[0])+radius+2;
  const z0=Math.min(gate[1],court[1])-radius-2,z1=Math.max(gate[1],court[1])+radius+2;
  const transform=ctx.getTransform();
  const left=Math.floor(x0*transform.a+transform.e),top=Math.floor(z0*transform.d+transform.f);
  const patch=document.createElement('canvas');
  patch.width=Math.ceil(x1*transform.a+transform.e)-left;
  patch.height=Math.ceil(z1*transform.d+transform.f)-top;
  const brush=patch.getContext('2d');
  brush.setTransform(transform.a,0,0,transform.d,transform.e-left,transform.f-top);
  brush.beginPath();
  brush.moveTo(...gate);
  brush.lineTo(...court);
  brush.lineCap='round';
  brush.lineWidth=width;
  brush.strokeStyle=pattern;
  brush.stroke();

  const dx=court[0]-gate[0],dz=court[1]-gate[1],length=Math.hypot(dx,dz);
  const along=brush.createLinearGradient(...gate,...court);
  along.addColorStop(0,'#0000');
  along.addColorStop(19/length,'#000');
  along.addColorStop(1,'#000');
  const nx=-dz/length*radius,nz=dx/length*radius;
  const across=brush.createLinearGradient(gate[0]-nx,gate[1]-nz,gate[0]+nx,gate[1]+nz);
  for(const [stop,alpha] of [[0,0],[.055,.4],[.16,1],[.84,1],[.945,.4],[1,0]]){
    across.addColorStop(stop,`rgba(0,0,0,${alpha})`);
  }
  // Mask the light stone on a small layer so the road underneath stays intact.
  brush.globalCompositeOperation='destination-in';
  for(const mask of [along,across]){
    brush.fillStyle=mask;
    brush.fillRect(x0,z0,x1-x0,z1-z0);
  }
  ctx.save();
  ctx.resetTransform();
  ctx.drawImage(patch,left,top);
  ctx.restore();
}

export function streetSurface({surface,district,neighborhood,width=3}){
  if(surface==='street')return surface;
  if(surface==='alley')return 'cobble';
  if(district==='old')return 'cobble';
  if(district==='industrial'||district==='port')return 'brick';
  if(district==='palace')return 'flags';
  if(district==='arts'&&width>=3.8)return 'flags';
  if(neighborhood!==undefined)return width>5.6?'gravel':'dirt';
  if(district==='upper'||width<4.4)return 'gravel';
  return 'street';
}
