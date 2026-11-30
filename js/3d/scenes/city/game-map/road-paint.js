import {seeded} from './plan.js';

const masonry={
  street:{base:'#928370',tones:['#b6a78c','#b8ad93','#aa9d83','#c2b69a'],cell:[13,9],gutter:1.4,angle:14,scale:.095},
  cobble:{base:'#777066',tones:['#968a79','#a39783','#aaa08d','#8c8274','#b0a48d'],cell:[9,7],gutter:1.6,angle:7,scale:.116},
  flags:{base:'#ab9c89',tones:['#cec2ad','#d5c8b2','#bfb39d','#dbcfb5'],cell:[29,17],gutter:1.55,angle:0,scale:.105},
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

export function streetSurface({surface,district,neighborhood,width=3}){
  if(surface==='alley')return 'cobble';
  if(district==='old')return 'cobble';
  if(district==='industrial'||district==='port')return 'brick';
  if(district==='palace')return 'flags';
  if(district==='arts'&&width>=3.8)return 'flags';
  if(neighborhood!==undefined)return width>5.6?'gravel':'dirt';
  if(district==='upper'||width<4.4)return 'gravel';
  return 'street';
}
