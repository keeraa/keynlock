const tiles={
  coat:'#25375c',skirts:'#233052',sleeve:'#293b62',cape:'#942f31',
  boots:'#4d332d',belt:'#63442e',face:'#c78356',skin:'#d59363',
  hair:'#513328',linen:'#f0dec1',scroll:'#efd6a4',sealedScroll:'#efd6a4',
};
const cellSize=256,atlasSize=1024,gutter=4;

function stroke(ctx,color,width,draw){
  ctx.strokeStyle=color;
  ctx.lineWidth=width;
  ctx.lineCap='round';
  ctx.beginPath();
  draw(ctx);
  ctx.stroke();
}

function oval(ctx,x,y,rx,ry,color,angle=0){
  ctx.fillStyle=color;
  ctx.beginPath();
  ctx.ellipse(x,y,rx,ry,angle,0,Math.PI*2);
  ctx.fill();
}

const gold='#e3aa4f',shine='#f3c46c',shadow='#a36830',cream='#ecd8ac';

function leafVine(ctx,x,top,bottom,width,count){
  const interval=(bottom-top)/count;
  stroke(ctx,shadow,3,p=>{
    p.moveTo(x,top);
    p.bezierCurveTo(x-width*.6,top+interval,x+width*.45,bottom-interval,x,bottom);
  });
  for(let i=0;i<count;i++){
    const y=top+interval*(i+.52),branch=x+Math.sin(i*.9)*width*.10;
    for(const side of [-1,1]){
      const tip=branch+side*width*(.80+.12*Math.sin(i)),rise=interval*(.51+.13*side);
      ctx.fillStyle=i%3===1?shine:gold;
      ctx.beginPath();
      ctx.moveTo(branch,y+interval*.31);
      ctx.quadraticCurveTo(branch+side*width*.75,y+interval*.19,tip,y-rise);
      ctx.quadraticCurveTo(branch+side*width*.20,y-rise*.72,branch,y+interval*.31);
      ctx.fill();
    }
  }
}

function keyEmblem(ctx,x,y,size){
  stroke(ctx,shine,size*.075,p=>{
    for(const [dx,dy] of [[-.21,0],[0,-.19],[0,.19]]){
      p.moveTo(x+(dx+.135)*size,y+dy*size);
      p.arc(x+dx*size,y+dy*size,.135*size,0,Math.PI*2);
    }
    p.moveTo(x+size*.12,y);
    p.lineTo(x+size*.46,y);
    p.lineTo(x+size*.46,y+size*.17);
    p.moveTo(x+size*.32,y);
    p.lineTo(x+size*.32,y+size*.11);
  });
}

function paintCoat(ctx){
  stroke(ctx,gold,4,p=>{
    p.moveTo(111,0);p.lineTo(119,135);p.lineTo(119,256);
    p.moveTo(145,0);p.lineTo(137,120);p.lineTo(145,256);
  });
  for(let i=0;i<5;i++){
    const y=85+i*25;
    stroke(ctx,shadow,5,p=>{p.moveTo(119,y);p.quadraticCurveTo(129,y+7,143,y+2);});
    oval(ctx,134,y,4.3,5,gold);
    oval(ctx,133,y-1,1.5,1.7,shine);
  }
  for(const [y,bend] of [[55,117],[71,125]])stroke(ctx,gold,4,p=>{
    p.moveTo(99,39);p.bezierCurveTo(109,bend,142,bend,156,y-34);
  });
  oval(ctx,99,41,9,12,shadow,-.11);
  oval(ctx,99,40,7,9,gold,-.11);
  keyEmblem(ctx,99,41,12);
  leafVine(ctx,112,2,42,6,3);
  leafVine(ctx,146,1,39,6,3);
}

function paintCape(ctx){
  for(const x of [0,256]){
    const side=x===0?1:-1;
    stroke(ctx,cream,20,p=>{
      p.moveTo(x+side*13,-13);
      p.bezierCurveTo(x+side*17,79,x+side*10,179,x+side*15,269);
    });
    stroke(ctx,gold,3,p=>{p.moveTo(x+side*26,0);p.lineTo(x+side*26,256);});
    leafVine(ctx,x+side*42,25,235,11,12);
  }
  stroke(ctx,'#be7546',3,p=>{p.moveTo(0,247);p.lineTo(256,247);});
  stroke(ctx,shadow,4,p=>{p.moveTo(0,251);p.lineTo(256,251);});
  stroke(ctx,shadow,8,p=>{p.moveTo(43,13);p.quadraticCurveTo(128,55,213,13);});
  stroke(ctx,gold,3,p=>{p.moveTo(43,12);p.quadraticCurveTo(128,50,213,12);});
  oval(ctx,128,61,18,23,shadow);
  oval(ctx,128,61,15,20,'#812d30');
  keyEmblem(ctx,128,61,24);
  leafVine(ctx,128,91,221,19,8);
}

function paintFace(ctx){
  oval(ctx,128,159,28,28,'#de9f73');
  for(const side of [-1,1]){
    const x=128+side*21;
    oval(ctx,x,137,5,7,'#f4d1aa',side*-.12);
    oval(ctx,x+side,137,2.9,5,'#573626');
    stroke(ctx,'#603b2c',2.4,p=>{p.moveTo(x-5,135);p.quadraticCurveTo(x,130,x+6,134);});
    stroke(ctx,'#503126',4,p=>{p.moveTo(x-7,122+3*side);p.quadraticCurveTo(x,113,x+8,120-3*side);});
    oval(ctx,128+side*24,162,6,15,'#bc704e',side*.38);
    stroke(ctx,'#59352a',5,p=>{
      p.moveTo(132,182);
      p.bezierCurveTo(132+side*9,166,132+side*17,191,132+side*24,171);
    });
  }
  stroke(ctx,'#834f3b',2.5,p=>{p.moveTo(124,194);p.quadraticCurveTo(132,196,141,191);});
  stroke(ctx,'#f0b887',2,p=>{p.moveTo(126,198);p.quadraticCurveTo(132,200,138,195);});
}

const details={
  coat:paintCoat,
  skirts(ctx){
    stroke(ctx,gold,7,p=>{p.moveTo(112,0);p.lineTo(111,227);p.lineTo(146,237);p.lineTo(147,0);});
    leafVine(ctx,128,50,212,13,10);
  },
  sleeve(ctx){
    stroke(ctx,gold,7,p=>{p.moveTo(0,45);p.lineTo(256,45);p.moveTo(0,62);p.lineTo(256,62);});
    stroke(ctx,cream,14,p=>{p.moveTo(0,13);p.lineTo(256,13);});
  },
  cape:paintCape,
  boots(ctx){
    for(const y of [72,102,147,191])stroke(ctx,'#805846',4,p=>{
      p.moveTo(77,y);p.quadraticCurveTo(125,y+22,179,y+2);
    });
  },
  belt(ctx){
    stroke(ctx,'#bd8b4f',5,p=>{p.moveTo(0,21);p.lineTo(256,21);p.moveTo(0,234);p.lineTo(256,234);});
    ctx.fillStyle=gold;
    ctx.fillRect(116,37,24,172);
    ctx.fillStyle='#8f4941';
    ctx.fillRect(120,55,16,136);
    ctx.save();
    ctx.translate(128,122);
    ctx.scale(1,5);
    keyEmblem(ctx,0,0,16);
    ctx.restore();
  },
  face:paintFace,
  linen(ctx){
    for(let x=6;x<256;x+=28)stroke(ctx,'#b6a382',5,p=>{
      p.moveTo(x,-2);p.bezierCurveTo(x+19,78,x-12,152,x+8,259);
    });
  },
  scroll(ctx){
    for(let y=20;y<250;y+=45)stroke(ctx,'#c3a578',4,p=>{p.moveTo(10,y);p.lineTo(244,y+3);});
  },
  sealedScroll(ctx){
    details.scroll(ctx);
    ctx.fillStyle='#a7473c';ctx.fillRect(0,143,256,26);
    ctx.fillStyle='#be8060';ctx.fillRect(0,144,256,3);
    ctx.fillStyle='#69312c';ctx.fillRect(0,165,256,4);
  },
};

export function createMonumentPaint(T){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=atlasSize;
  const ctx=canvas.getContext('2d');
  const locations={};
  let seed=703219;
  const random=()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
  for(const [i,[name,base]] of Object.entries(tiles).entries()){
    const x=(i%4)*cellSize,y=Math.floor(i/4)*cellSize;
    locations[name]=[x,y];
    ctx.save();
    ctx.translate(x,y);
    ctx.beginPath();
    ctx.rect(0,0,cellSize,cellSize);
    ctx.clip();
    ctx.fillStyle=base;
    ctx.fillRect(0,0,cellSize,cellSize);
    for(let j=0;j<540;j++){
      const u=random()*cellSize,v=random()*cellSize,light=random()>.52;
      oval(ctx,u,v,3+random()*9,5+random()*24,light?'#f7d9ae0b':'#21162214',.26+random()*.31);
    }
    details[name]?.(ctx);
    for(let j=0;j<130;j++)oval(ctx,random()*cellSize,random()*cellSize,1+random()*3,2+random()*6,'#e2c4a20f',.35);
    ctx.restore();
  }
  const texture=new T.CanvasTexture(canvas);
  texture.name='Роспись горного монумента';
  texture.colorSpace=T.SRGBColorSpace;
  texture.anisotropy=4;
  return {
    texture,
    applyUV(geometry,part){
      const [x,y]=locations[part],uv=geometry.getAttribute('uv'),span=cellSize-2*gutter;
      for(let i=0;i<uv.count;i++){
        uv.setXY(i,(x+gutter+uv.getX(i)*span)/atlasSize,
          1-(y+gutter+(1-uv.getY(i))*span)/atlasSize);
      }
    },
  };
}
