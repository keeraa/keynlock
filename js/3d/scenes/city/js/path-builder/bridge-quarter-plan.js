const market='city-port-bridge-square-street';
const quay='city-port-bridge-quay';
const yard='city-port-bridge-courtyard-lane';
const backstreet='city-port-warehouse-backstreet';
const wharfLane='city-port-wharf-lane';

export const BRIDGE_QUARTER_STREETS=[
  ['port','bridge-square-street',5.6,[[-440,-43],[-425,-43],[-403,-43],[-391,-48],[-388,-61]],{sides:[]}],
  ['port','bridge-square-lane',4.1,[[-388,-61],[-395,-80],[-412,-90],[-438,-91],[-472,-87.606060606]],{sides:[]}],
  ['port','bridge-riverside-walk',4.6,[[-388,-61],[-378,-61],[-378,-78],[-379,-96]],{sides:[]}],
  ['port','bridge-quay',5.8,[[-327,145],[-348,144],[-367,152],[-386,168],[-398,183],[-402,196],
    [-397,217],[-380,244]],{sides:[]}],
  ['port','bridge-courtyard-lane',4.4,[[-398,183],[-373,188],[-355,183],[-343,175],[-325,166],[-312,157],
    [-299,157],[-284,162]],{sides:[]}],
  ['port','warehouse-backstreet',3.2,[[-355,183],[-357,175],[-357,162],[-355,153],[-348,144]],{sides:[]}],
  ['port','wharf-lane',3.4,[[-373,188],[-378,197],[-378,207],[-381,217]],{sides:[]}],
];

const finishes=[
  ['#eddbb8','#736257'],['#cf9a79','#a95f48'],['#d7c6a3','#596c61'],
  ['#c5ac85','#8b6c55'],['#e1be93','#b57453'],['#c1c5aa','#6b7671'],
];

// The fronts share a building line. Breaks between the rows are the mouths
// of streets and yards; the widths vary without turning each lot at random.
const rows=[
  [market,0,-65,[
    [-436,11,3,'lair'],[-424,9,2],[-413,10,3],[-402,8,2],
  ]],
  [market,Math.PI,-33,[
    [-408,10,2],[-396,9,2],
  ]],
  ['city-port-bridge-square-lane',Math.PI,-79.5,[
    [-428,9,2],[-417,8,2],
  ]],
  ['city-port-bridge-square-lane',0,-101,[
    [-465,10,2],[-453,10,3],[-441,10,2],[-430,9,3],[-420,8,2],[-410,8,2],
  ]],
  [quay,-Math.PI/2,-369,[[172,12,2,'warehouse']]],
  [wharfLane,-Math.PI/2,-367,[[196,9,2],[207,10,3]]],
  [wharfLane,-Math.PI/2,-377,[[222,8,2]]],
  [quay,Math.PI/2,-416,[
    [190,8,2],[202,10,2],[214,9,3],
  ]],
  [yard,Math.PI,175,[[-321,10,3]]],
  [yard,0,148,[
    [-308,10,3],[-295,10,2],
  ]],
  [backstreet,-Math.PI/2,-349,[[163,10,3]]],
];

export const BRIDGE_QUARTER_LOTS=rows.flatMap(([street,rotation,line,houses],row)=>
  houses.map(([along,width,floors,special],index)=>{
    const warehouse=special==='warehouse',lair=special==='lair';
    const [plasterColor,roofColor]=finishes[(row*2+index)%finishes.length];
    const sideways=Math.abs(Math.sin(rotation))>.5;
    return {street,building:{
      id:`city-port-${special||`bridge-row-${row}-${index}`}`,
      type:warehouse?'port-warehouse':'custom-house',
      x:sideways?line:along,z:sideways?along:line,rotation,
      config:warehouse?undefined:{
        width,depth:8,floors,roofType:lair||index%3===2?'hip':'gable',
        roofHeight:1.8+(index%3)*.35,
        roofColor:lair?'#42665a':roofColor,plasterColor:lair?'#e2cfa3':plasterColor,
        balcony:lair,shutters:!lair,sideWindows:1,frontWindows:3,
      },
    }};
  }));

export const BRIDGE_QUARTER_SQUARES=[
  {id:'market-square',place:'city-port-lair',x:-426,z:-51,width:32,depth:17,rotation:0},
  {id:'quay-square',place:'city-port-warehouse',x:-387,z:173,width:17,depth:14,rotation:.43},
];
