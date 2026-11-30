// Черновая раскладка по шести крыльям. Не меняет предметные музейные атрибуции.
// Все работы сохраняют исходный ID. Игровое размещение отдельно от сюжета.
export const GAME_HALLS = [
 {id:'center',title:'Центральный зал · шедевры',walls:[['master','Мировые шедевры']]},
 {id:'cn',title:'Зал I · Китай и Корея',walls:[['nature','Природа, растения и животные'],['figures','Люди и сюжетные сцены']]},
 {id:'jp',title:'Зал II · Япония',walls:[['nature','Природа, растения и животные'],['figures','Люди и сюжетные сцены']]},
 {id:'portraits',title:'Зал III · Портреты',walls:[['women','Женщины'],['men','Мужчины']]},
 {id:'nature',title:'Зал IV · Природа',walls:[['landscape','Пейзажи и животные'],['water','Моря, реки и корабли']]},
 {id:'world',title:'Зал V · Повседневный мир',walls:[['life','Люди и быт'],['buildings','Города и архитектура'],['still','Натюрморты и цветы']]},
 {id:'stories',title:'Зал VI · Истории',walls:[['religion','Религиозные образы'],['myths','Мифы и сказки'],['history','Исторические события']]},
 {id:'reserve',title:'Резерв для проверки',walls:[['uncertain','Неоднозначные произведения']]},
];
// Пул из 36 узнаваемых картин. Редакционное приближение к мировым рейтингам 2019–2026;
// это кандидаты для ротонды, а не расчёт количества реальных мест на её стенах.
export const CENTER_IDS = new Set([
 'ART-1517', 'ART-1518', 'ART-1596', 'ART-1519', 'ART-0005', 'ART-1527',
 'ART-1712', 'ART-1538', 'ART-1521', 'ART-1601', 'ART-1599', 'ART-1539',
 'ART-1545', 'ART-1520', 'ART-1657', 'ART-1510', 'ART-1501', 'ART-1507',
 'ART-1532', 'ART-1537', 'ART-1513', 'ART-1535', 'ART-1515', 'ART-1718',
 'ART-1617', 'ART-1503', 'ART-1719', 'ART-1720', 'ART-1664', 'ART-1547',
 'ART-1522', 'ART-1526', 'ART-1731', 'ART-1502', 'ART-1598', 'ART-1542'

]);
const LEGENDS = /\b(cupid|psyche|venus|apollo|diana|bacchus|ariadne|zeus|hercules|heracles|athena|odysseus|odyssey|neptune|saturn|nymph|nymphs|saty[r]?|myth|mythology|legend|dragon|demons?|witch|fairy|folktale|sphinx|troy|titan|perseus|medusa|pandora|adonis|mermaid|goddess|god of|prince ivan|ivan tsarevich|bogatyr|the demon)\b|иван.?царевич|богатыр|русалк|демон|сказк|сатурн|венер/i;
export function proposedPlacement(p) {
  if(CENTER_IDS.has(p.id)) return {hall:'center',wall:'master'};
  if(['ART-1536','ART-0216','ART-1694','ART-1290'].includes(p.id)) return {hall:'reserve',wall:'uncertain'};
  const cat = p.category || '';
  const eastern = cat === 'Японская живопись и ширмы' ? 'jp' : (cat === 'Китайская и корейская живопись тушью' ? 'cn' : '');
  if(eastern) return {hall:eastern,wall:['Природа','Вода и корабли','Животные','Натюрморты'].includes(p.subject)?'nature':'figures'};
  if(p.id==='ART-1731')return {hall:'world',wall:'life'};
  if(p.id==='ART-0193')return {hall:'stories',wall:'myths'};
  if(['ART-1515','ART-1513'].includes(p.id))return {hall:'stories',wall:'myths'};
  if(p.subject==='Женщины')return {hall:'portraits',wall:'women'};
  if(p.subject==='Мужчины')return {hall:'portraits',wall:'men'};
  if(p.subject==='Природа'||p.subject==='Животные')return {hall:'nature',wall:'landscape'};
  if(p.subject==='Вода и корабли')return {hall:'nature',wall:'water'};
  if(p.subject==='Архитектура')return {hall:'world',wall:'buildings'};
  if(p.subject==='Натюрморты')return {hall:'world',wall:'still'};
  if(p.subject==='Люди и быт')return {hall:'world',wall:'life'};
  if(p.subject==='История и битвы')return {hall:'stories',wall:'history'};
  if(p.subject==='Мифы и религия')return {hall:'stories',wall:LEGENDS.test(p.title)?'myths':'religion'};
  return {hall:'reserve',wall:'uncertain'};
}
export function validPlacement(p){return GAME_HALLS.some(h=>h.id===p.hall&&h.walls.some(w=>w[0]===p.wall));}
