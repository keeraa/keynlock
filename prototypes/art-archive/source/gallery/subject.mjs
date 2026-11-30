// Visual decisions take priority over ambiguous titles; remaining works use
// a conservative title-based fallback and can still be edited in the UI.
import { VISUAL_SUBJECTS } from './subject-reviewed.mjs';
export const UNKNOWN_SUBJECT = 'Не определено';
export const SUBJECTS = [
  'Женщины',
  'Мужчины',
  'Люди и быт',
  'Природа',
  'Вода и корабли',
  'Архитектура',
  'Натюрморты',
  'Животные',
  'Мифы и религия',
  'История и битвы',
  'Абстракция и орнамент',
];

const RULES = [
  {
    name: 'Женщины',
    strong: /\b(woman|women|lady|ladies|girl|girls|maiden|beauty|belle|courtesan|geisha|bride|queen|princess|empress|duchess|actress|ballerina|femme|femmes|madame|mother|female)\b|\bportrait of (a |the )?(young |old )?(woman|lady|girl)\b|женщин|девушк|дам[аыуе]|красавиц|крестьянк/i,
    weak: /\b(dancer|dancers|seamstress|nurse|sisters|sister|widow)\b/i,
  },
  {
    name: 'Мужчины',
    strong: /\b(man|men|gentleman|gentlemen|boy|boys|male|king|prince|emperor|duke|knight|monk|scholar|scholars|gent|self.portrait)\b|мужчин|юнош|мальчик|автопортрет|цар[ьия]|император/i,
    weak: /\b(hunter|hunters|fisherman|blacksmith|gentleman)\b/i,
  },
  {
    name: 'Люди и быт',
    strong: /\b(family|families|crowd|crowds|gathering|festival|wedding|banquet|market|marketplace|farmers|workers|peasants|people|children|figures|procession|party|dance|dancing|musicians|conversation|company|audience|theater|theatre)\b|семь[яи]|люд[ьи]|толп|крестьян|праздник|танц|пиршеств/i,
    weak: /\b(scene|scenes|interior|daily life|playing|performance|picnic|meeting|friends|group)\b/i,
  },
  {
    name: 'Природа',
    strong: /\b(mountain|mountains|landscape|landscapes|forest|woods|woodland|valley|hill|hills|tree|trees|grove|wilderness|meadow|field|fields|alps|rock|rocks|pine|pines|cliff|cliffs|sunset|sunrise|sky|snow|snowfall|snowscape)\b|пейзаж|гор[аыуе]|лес|дерев[оья]|поля|закат|рассвет/i,
    weak: /\b(autumn|spring|winter|summer|clouds|bamboo|grass|garden|gardens|wind|storm)\b/i,
  },
  {
    name: 'Вода и корабли',
    strong: /\b(sea|ocean|ship|ships|boat|boats|sailing|sailboat|harbor|harbour|port|river|rivers|lake|lakes|waterfall|waterfalls|shore|coast|coastal|seascape|marina|waves|water lilies|waterlilies|pond|bay)\b|мор[еяю]|океан|корабл|лодк|рек[аиуе]|озер|озёр|водопад|пруд/i,
    weak: /\b(water|stream|streams|canal|canals|beach|island|islands|maritime|fishing)\b/i,
  },
  {
    name: 'Архитектура',
    strong: /\b(architecture|architectural|cathedral|palace|palazzo|castle|building|buildings|city|town|street|piazza|plaza|pagoda|bridge|temple|church|monastery|tower|towers|ruins|facade|facades|house|houses|courtyard|fortress|interior of)\b|город|улиц|архитектур|дворец|здани|собор|церкв|храм|мост|башн/i,
    weak: /\b(gate|gates|pavilion|pavilions|village|villages|avenue|doorway)\b/i,
  },
  {
    name: 'Натюрморты',
    strong: /\b(still life|bouquet|flowers|flower|roses|rose|orchids|orchid|chrysanthemums|chrysanthemum|vase|fruit|fruits|apples|apple|pears|pear|peaches|peach|vegetables|grapes|grapevine|plum blossom|plum blossoms|lilies|lily|irises|iris|porcelain|pottery|tableware|peonies|peony|teapot)\b|натюрморт|цвет[ыок]|букет|ваза|фрукт|яблок|груш|подсолнух/i,
    weak: /\b(bowl|bottle|bottles|dish|plate|cups|vegetable|blossoms|blossom|books and)\b/i,
  },
  {
    name: 'Животные',
    strong: /\b(horse|horses|dog|dogs|cat|cats|tiger|tigers|lion|lions|deer|stag|doe|bird|birds|duck|ducks|eagle|eagles|parrot|parrots|crane|cranes|goose|geese|fox|foxes|wolf|wolves|butterfly|butterflies|fish|buffalo|bull|cattle|cow|cows|elephant|elephants|monkey|monkeys|sparrow|sparrows|swallow|swallows|rabbit|rabbits|hare|hares|peacock|peacocks|heron|herons|animal|animals)\b|лошад|конь|кошк|собак|олень|тигр|птиц|рыб|волк|лиса|коров/i,
    weak: /\b(hunt|hunting|falcon|falconry|zoo)\b/i,
  },
  {
    name: 'Мифы и религия',
    strong: /\b(christ|jesus|virgin|madonna|saint(?![-–])|saints|holy family|angel|angels|annunciation|adoration|nativity|crucifixion|resurrection|baptism|apostle|apostles|mary|buddha|bodhisattva|tara|deity|god|gods|goddess|goddesses|myth|mythology|cupid|psyche|venus|athena|hercules|demon|demons|heaven|hell|immortals|trinity|pieta|pietà|sacrifice of isaac|dragon|dragons|saintly|calvary|lazarus)\b|икон[аы]|богородиц|ангел|свят[оая]|христ|мадонн|миф|демон/i,
    weak: /\b(spiritual|religious|sacred|temple ritual|altar|altar-piece)\b/i,
  },
  {
    name: 'История и битвы',
    strong: /\b(battle|battles|war|warfare|siege|victory|revolution|rebellion|riot|coronation|conquest|campaign|army|armies|troops|soldiers|cavalry|battlefield|bombardment|massacre|execution|parliament|houses of lords and commons|napoleon)\b|битв|сражен|войн|побед|революц|коронац|солдат|наполеон/i,
    weak: /\b(history|historical|triumph|military|ceremony|general)\b/i,
  },
];

// Iconic names with little visual information in their titles.
const KNOWN_TITLES = new Map([
  ['mona lisa', 'Женщины'],
  ['black square (1915)', 'Абстракция и орнамент'],
  ['black square (1930 or 1932 version)', 'Абстракция и орнамент'],
  ['the red kerchief', 'Женщины'],
  ["stag at sharkey's", 'Люди и быт'],
  ['the apple seller', 'Люди и быт'],
  ['books and scholars’ accoutrements', 'Натюрморты'],
  ['susanna anderson rose', 'Женщины'],
  ['the burning of the houses of lords and commons, 16 october 1834', 'История и битвы'],
  ['the race track (death on a pale horse)', 'Мифы и религия'],
  ['the triumph of the church', 'Мифы и религия'],
  ['portraits of the qianlong emperor and his twelve consorts', 'Люди и быт'],
  ['the demon downcast', 'Мифы и религия'],
  ['the starry night', 'Природа'],
  ['the scream', 'Люди и быт'],
  ['girl with a pearl earring', 'Женщины'],
]);

export function classifySubject(painting) {
  const visuallyReviewed = VISUAL_SUBJECTS.get(painting.id);
  if (visuallyReviewed) return { subject: visuallyReviewed, method: 'visual_review' };
  const title = String(painting.title || '').normalize('NFKC').toLocaleLowerCase();
  // Suprematist geometric compositions are never architectural subjects.
  if (/\b(black square|suprematist|suprematism|geometric abstraction)\b/i.test(title)) {
    return { subject: 'Абстракция и орнамент', method: 'curated' };
  }
  const known = KNOWN_TITLES.get(title.trim());
  if (known) return { subject: known, method: 'curated' };
  if (/tuti.?nama|tales of the parrot/i.test(title)) {
    return { subject: UNKNOWN_SUBJECT, method: 'unknown' };
  }
  const ranked = RULES.map(rule => ({
    name: rule.name,
    score: (rule.strong.test(title) ? 3 : 0) + (rule.weak.test(title) ? 1 : 0),
  })).filter(result => result.score > 0).sort((a, b) => b.score - a.score);
  if (!ranked.length) return { subject: UNKNOWN_SUBJECT, method: 'unknown' };
  if (ranked[0].score < 3) return { subject: UNKNOWN_SUBJECT, method: 'unknown' };
  if (ranked[1] && ranked[0].score === ranked[1].score) {
    return { subject: UNKNOWN_SUBJECT, method: 'ambiguous' };
  }
  if (/^portraits? of\b/.test(title) && ['Природа', 'Вода и корабли', 'Архитектура', 'Натюрморты', 'Животные'].includes(ranked[0].name)) {
    return { subject: UNKNOWN_SUBJECT, method: 'ambiguous' };
  }
  return { subject: ranked[0].name, method: 'title' };
}
