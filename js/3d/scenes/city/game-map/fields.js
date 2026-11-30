import {pathLength,pointOnPath} from '../js/street/road-geometry.js';
import {seeded} from './plan.js';

// Each row follows the edge of a band of fields. Adjacent parcels share
// these lines, so the same bends continue across a whole set of holdings.
const farmLayouts=[
  {columns:4,lane:1,rows:[
    [[-560,-209],[-512,-220],[-458,-208]],
    [[-575,-164],[-519,-174],[-450,-162]],
    [[-564,-120],[-509,-127],[-451,-124]],
  ]},
  {columns:3,lane:1,rows:[
    [[-389,-166],[-370,-178],[-340,-176]],
    [[-396,-136],[-372,-145],[-338,-150]],
    [[-400,-108],[-377,-113],[-351,-119]],
  ]},
  {columns:3,lane:1,rows:[
    [[-556,-16],[-538,-17],[-525,-6]],
    [[-553,20],[-528,15],[-496,24]],
    [[-557,52],[-531,57],[-494,61]],
  ]},
  {columns:4,lane:1,rows:[
    [[-625,123],[-573,112],[-523,120]],
    [[-618,155],[-570,149],[-518,160]],
    [[-612,184],[-566,176],[-532,186]],
  ]},
  {columns:8,lane:1,gate:{point:[-453,312],column:4},rows:[
    [[-618,338],[-558,338],[-470,350],[-382,348],[-271,336]],
    [[-621,379],[-550,374],[-462,362],[-383,360],[-257,365]],
    [[-608,414],[-540,403],[-456,404],[-381,405],[-252,393]],
  ]},
  {columns:8,lane:1,gate:{point:[-240,405],column:8},rows:[
    [[-571,440],[-493,428],[-402,424],[-324,436],[-208,432]],
    [[-566,480],[-487,469],[-402,470],[-314,481],[-167,467]],
    [[-546,518],[-479,509],[-393,517],[-325,524],[-159,523]],
    [[-511,559],[-448,549],[-370,563],[-302,567],[-192,568]],
  ]},
  {columns:8,lane:2,rows:[
    [[-516,583],[-441,573],[-353,590],[-269,592],[-164,607]],
    [[-496,624],[-417,623],[-329,632],[-245,637],[-143,651]],
    [[-477,665],[-398,668],[-317,675],[-219,675],[-129,694]],
    [[-446,716],[-367,712],[-277,726],[-192,724],[-114,744]],
    [[-422,755],[-346,762],[-265,767],[-177,777],[-108,787]],
  ]},
  {columns:5,lane:1,rows:[
    [[449,445],[507,432],[561,443]],
    [[425,491],[490,482],[549,495]],
    [[411,534],[473,530],[526,551]],
  ]},
];

const rowRandom=seeded(27611);
export const fieldTracks=[];
export const fieldMargins=[];
export const cropFields=farmLayouts.flatMap(({columns,rows,lane,gate},farm)=>{
  const grid=rows.map(path=>{
    const length=pathLength(path);
    return Array.from({length:columns+1},(_,column)=>{
      const jitter=column>0&&column<columns?(rowRandom()-.5)*.36:0;
      const {x,z}=pointOnPath(path,(column+jitter)*length/columns);
      return [x,z];
    });
  });
  fieldTracks.push(grid[lane]);
  if(gate)fieldTracks.push([gate.point,...grid.slice(0,lane+1).map(row=>row[gate.column])]);
  if(farm===4||farm===5||farm===6)fieldMargins.push(grid.at(-1));
  const cells=[];
  for(let row=0;row<grid.length-1;row++)for(let column=0;column<columns;column++){
    const a=grid[row],b=grid[row+1];
    const corners=[a[column],a[column+1],b[column+1],b[column]];
    const x=corners.reduce((sum,p)=>sum+p[0],0)/4,z=corners.reduce((sum,p)=>sum+p[1],0)/4;
    const bounds=corners.map(([px,pz])=>[x+(px-x)*.95,z+(pz-z)*.93]);
    const angle=Math.atan2(corners[1][1]-corners[0][1],corners[1][0]-corners[0][0]);
    cells.push({bounds,x,z,angle});
  }
  return cells;
});

function trace(ctx,points){
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for(const point of points.slice(1))ctx.lineTo(...point);
}

export function paintFields(ctx){
  const palettes=[
    ['#a9945c','#c1aa6b','#6c683d5e'],
    ['#81874b','#a1a35f','#4e5f3f55'],
    ['#9d8259','#b1976a','#67543965'],
    ['#92925a','#aaa36a','#59644550'],
    ['#a29367','#bca478','#735e4a5a'],
  ];
  const random=seeded(48011);
  for(const [index,{bounds,x,z,angle}] of cropFields.entries()){
    const [soil,crop,groove]=palettes[Math.floor(random()*palettes.length)];
    ctx.save();
    trace(ctx,bounds);
    ctx.closePath();
    ctx.fillStyle=soil;
    ctx.fill();
    ctx.strokeStyle='#68704b8f';
    ctx.lineWidth=1.45;
    ctx.stroke();
    ctx.clip();

    ctx.translate(x,z);
    const crossRows=index%11===3?Math.PI/2:0;
    ctx.rotate(angle+crossRows+(random()-.5)*.19);
    const radius=Math.max(...bounds.map(([px,pz])=>Math.hypot(px-x,pz-z)));
    const spacing=2.15+random()*1.15;
    for(let row=-radius;row<radius;row+=spacing){
      const bend=(random()-.5)*1.4;
      const raised=row+spacing*.47;
      ctx.beginPath();
      ctx.moveTo(-radius,row);
      ctx.quadraticCurveTo(0,row+bend,radius,row+.9);
      ctx.strokeStyle=groove;
      ctx.lineWidth=.62;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-radius,raised);
      ctx.quadraticCurveTo(0,raised+bend,radius,raised+.9);
      ctx.strokeStyle=crop;
      ctx.globalAlpha=.57+random()*.30;
      ctx.lineWidth=spacing*.49;
      ctx.stroke();
      ctx.globalAlpha=1;
    }
    ctx.restore();
  }
  ctx.strokeStyle='#beb08a9c';
  ctx.lineWidth=1.65;
  for(const track of fieldTracks){
    trace(ctx,track);
    ctx.stroke();
  }
}
