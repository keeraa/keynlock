(function(){
  'use strict';

  const districts=Object.freeze({
    old:Object.freeze({order:1,name:'Старый квартал',color:'red',colorName:'Красный',hex:'#b94a42',risk:'Низкий',locks:'Простые',loot:'Невысокая',art:'Старые лавки и небольшие европейские собрания'}),
    port:Object.freeze({order:2,name:'Порт',color:'orange',colorName:'Оранжевый',hex:'#d5823b',risk:'Средний',locks:'Разные',loot:'Высокая',art:'Япония, Китай, Корея и Индия'}),
    arts:Object.freeze({order:3,name:'Район искусств',color:'yellow',colorName:'Жёлтый',hex:'#d8b34b',risk:'Средний',locks:'Галерейные',loot:'Высокая',art:'Импрессионизм, модерн и рынок искусства'}),
    bohemian:Object.freeze({order:4,name:'Богемный квартал',color:'green',colorName:'Зелёный',hex:'#57945b',risk:'Средний',locks:'Хитрые',loot:'Средняя',art:'Рококо, романтизм и символизм'}),
    industrial:Object.freeze({order:5,name:'Промышленный район',color:'cyan',colorName:'Голубой',hex:'#4d9da4',risk:'Высокий',locks:'Технические',loot:'Высокая',art:'Модерн, авангард и сюрреализм'}),
    upper:Object.freeze({order:6,name:'Верхний город',color:'blue',colorName:'Синий',hex:'#4c6ea9',risk:'Высокий',locks:'Сложные',loot:'Очень высокая',art:'Возрождение, барокко и частные коллекции'}),
    palace:Object.freeze({order:7,name:'Дворцовый район',color:'violet',colorName:'Фиолетовый',hex:'#7656a5',risk:'Очень высокий',locks:'Особые',loot:'Уникальная',art:'Шедевры и особые серии всех направлений'})
  });

  const missionPlaces=Object.freeze([
    {mode:'classic',x:32,y:60,district:'old',icon:'assets/map/mission-icons/mission_ico_03.png'}, {mode:'sequence',x:49,y:63,district:'old',icon:'assets/map/mission-icons/mission_ico_10.png'},
    {mode:'special',x:25.5,y:76,district:'old',icon:'assets/map/mission-icons/mission_ico_16.png'}, {mode:'keyprofile',x:17,y:69,district:'old',icon:'assets/map/mission-icons/mission_ico_11.png'},
    {mode:'wharf',x:59,y:75.5,district:'port',icon:'assets/map/mission-icons/mission_ico_08.png'}, {mode:'pipeline',x:72,y:70,district:'port',icon:'assets/map/mission-icons/mission_ico_13.png'},
    {mode:'timingneedle',x:86,y:80,district:'port',icon:'assets/map/mission-icons/mission_ico_05.png'}, {mode:'pairednodes',x:81,y:71.5,district:'port',icon:'assets/map/mission-icons/mission_ico_24.png'},
    {mode:'museum',x:59.5,y:42,district:'arts',icon:'assets/map/mission-icons/mission_ico_23.png'}, {mode:'composite',x:47.5,y:40.5,district:'arts',icon:'assets/map/mission-icons/mission_ico_25.png'},
    {mode:'scope',x:61.5,y:50,district:'arts',icon:'assets/map/mission-icons/mission_ico_26.png'}, {mode:'turnmemory',x:39.5,y:40,district:'arts',icon:'assets/map/mission-icons/mission_ico_15.png'},
    {mode:'drum',x:7.7,y:41,district:'bohemian',icon:'assets/map/mission-icons/mission_ico_20.png'}, {mode:'resonance',x:18.2,y:39,district:'bohemian',icon:'assets/map/mission-icons/mission_ico_04.png'},
    {mode:'signalbalance',x:8.7,y:54,district:'bohemian',icon:'assets/map/mission-icons/mission_ico_22.png'}, {mode:'tension',x:21.5,y:48,district:'bohemian',icon:'assets/map/mission-icons/mission_ico_28.png'},
    {mode:'torqueangle',x:76.6,y:44.2,district:'industrial',icon:'assets/map/mission-icons/mission_ico_14.png'}, {mode:'ringpassage',x:85,y:39.5,district:'industrial',icon:'assets/map/mission-icons/mission_ico_12.png'},
    {mode:'symbolpins',x:94,y:47,district:'industrial',icon:'assets/map/mission-icons/mission_ico_27.png'}, {mode:'springtumblers',x:87,y:61,district:'industrial',icon:'assets/map/mission-icons/mission_ico_35.png'},
    {mode:'workingangle',x:5.6,y:12,district:'upper',icon:'assets/map/mission-icons/mission_ico_07.png'}, {mode:'deduction',x:15.5,y:19,district:'upper',icon:'assets/map/mission-icons/mission_ico_29.png'},
    {mode:'cylinderpath',x:34.5,y:16,district:'upper',icon:'assets/map/mission-icons/mission_ico_32.png'}, {mode:'ringsecret',x:44.7,y:11.3,district:'upper',icon:'assets/map/mission-icons/mission_ico_33.png'},
    {mode:'soundlatch',x:68.3,y:6.3,district:'palace',icon:'assets/map/mission-icons/mission_ico_18.png'}, {mode:'twinbalance',x:59,y:8,district:'palace',icon:'assets/map/mission-icons/mission_ico_06.png'},
    {mode:'pinflight',x:84.5,y:9,district:'palace',icon:'assets/map/mission-icons/mission_ico_30.png'},
    {mode:'silhouettes',x:54,y:34.5,district:'arts',icon:'assets/map/mission-icons/mission_ico_34.png'}
  ].map(Object.freeze));

  window.KeynlockContent=window.KeynlockContent||{};
  window.KeynlockContent.world=Object.freeze({
    districts,
    lair:Object.freeze({name:'Логово',district:'upper',x:27.45,y:23.1,
      text:'Точка старта в Верхнем городе. Здесь находится база команды.',action:'lair'}),
    missionPlaces,
    missionTiers:Object.freeze([1,2,3]),
    // The city map is a free-play catalogue; the journal owns story order.
    missionAccess:'free'
  });
})();
