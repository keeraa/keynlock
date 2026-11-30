import fs from 'node:fs/promises';
import vm from 'node:vm';
import { VISUAL_SUBJECTS } from './gallery/subject-reviewed.mjs';
import { GAME_HALLS } from './gallery/game-placement.mjs';
const curated=JSON.parse(await fs.readFile('gallery/curated-selection.json','utf8'));

const html=await fs.readFile('outputs/art_archive_1000/keynlock-art-gallery-enriched-v7.html','utf8');
const payload=html.match(/<script id="catalog" type="application\/json">([\s\S]*?)<\/script>/)[1];
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const artworks=JSON.parse(payload);
const eligible=artworks.filter(p=>p.rights==='pd_candidate').length;
const restricted=artworks.length-eligible;
const elements=new Map(),saved=new Map(),downloads=[];
function element(id){
 if(!elements.has(id)){
  const e={id,events:new Map(),value:id==='status'?'all':id==='sort'?'rating':'',textContent:'',innerHTML:'',open:false,hidden:false,
   style:{},src:'',href:'',classList:{set:new Set(),add(x){this.set.add(x)},remove(x){this.set.delete(x)},contains(x){return this.set.has(x)}},
   addEventListener(type,handler){this.events.set(type,handler)},
   removeAttribute(key){delete this[key]},click(){},append(){},remove(){}};
  elements.set(id,e);
 }
 return elements.get(id);
}
const document={
 getElementById:id=>id==='catalog'?{textContent:payload}:element(id),
 querySelector:s=>s.startsWith('#')?element(s.slice(1)):null,
 querySelectorAll:()=>[],addEventListener(){},body:{style:{},append(){}},
 createElement:()=>({click(){},remove(){},download:'',href:''})
};
const localStorage={getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,v)};
const URLMock={createObjectURL(blob){downloads.push(blob);return 'blob:test'},revokeObjectURL(){}};
const sandbox={document,localStorage,URL:URLMock,Blob,console,alert:()=>{},setTimeout,clearTimeout};
vm.runInNewContext(script,sandbox,{timeout:12000});
const check=(condition,message)=>{if(!condition)throw new Error(message);console.log('PASS',message)};
const clickMenu=(menu,action,values)=>element(menu).events.get('click')({target:{closest:selector=>selector===`[data-action="${action}"]`?{dataset:values}:null}});
const clickCard=(action,id,category,subject)=>element('gallery').events.get('click')({target:{closest:selector=>selector==='[data-action]'?{dataset:{action}}:selector==='[data-id]'?{dataset:{id}}:selector==='[data-category]'?{dataset:{category}}:selector==='[data-subject]'?{dataset:{subject}}:selector==='[data-place]'?{dataset:{place:category}}:null}});
const count=id=>Number(element(id).textContent);

check(count('total')===1160&&eligible===1160&&restricted===0&&count('included')===eligible,'catalog omits every artwork with unresolved rights');
check(curated.excluded_ids.length===480&&new Set(curated.excluded_ids).size===480,
  'all 480 historical and latest exclusions are pinned without duplicate IDs');
check(curated.editorial_excluded_ids.length===27&&new Set(curated.editorial_excluded_ids).size===27&&
  curated.editorial_excluded_ids.every(id=>curated.excluded_ids.includes(id)),
  'all 27 editorial exclusions remain registered for future builds');
check(curated.selected_ids.length===1160&&new Set(curated.selected_ids).size===1160&&
  artworks.every(p=>curated.selected_ids.includes(p.id)),
  'every released painting matches the 1160 explicitly approved IDs');
check(curated.latest_review_excluded_ids.length===227 && curated.latest_review_excluded_ids.every(id=>curated.excluded_ids.includes(id)) && !artworks.some(p=>curated.latest_review_excluded_ids.includes(p.id)),
  'all 227 user-rejected works are removed and permanently pinned');
check(!artworks.some(p=>curated.excluded_ids.includes(p.id)),'none of the 480 rejected paintings remain in the release');
check(artworks.some(p=>p.id==='ART-1513'&&p.subject==='Мужчины'),
  'manual subject correction from the uploaded selection is preserved');
check(!artworks.some(p=>p.rights!=='pd_candidate'||!p.licenseSource),'all displayed artwork has a public-domain or CC0 source');
check(!artworks.some(p=>p.id==='ART-0403')&&artworks.some(p=>p.id==='ART-1743'),'very long scroll is removed while Vrubel panorama remains');
check(artworks.find(p=>p.id==='ART-1712')?.gamePlacement?.hall==='center' &&
      artworks.find(p=>p.id==='ART-1536')?.gamePlacement?.hall==='reserve',
      'original Black Square is centrally displayed while the later version is reserved');
const allPlacementKeys=new Set(GAME_HALLS.flatMap(h=>h.walls.map(w=>h.id+'/'+w[0])));
check(artworks.every(p=>allPlacementKeys.has(p.gamePlacement.hall+'/'+p.gamePlacement.wall)),
      'all 1160 pieces have valid game-hall assignments');
check(!GAME_HALLS.some(h=>h.walls.some(w=>/^(животные|абстракция)/i.test(w[1]))),
      'animals and abstraction do not have separate game walls');
check(artworks.filter(p=>p.gamePlacement.hall==='cn').length>0 &&
      artworks.filter(p=>p.gamePlacement.hall==='jp').length>0,
      'Chinese/Korean and Japanese traditions have their own wings');
check(element('gameSummary').innerHTML.includes('Зал VI') &&
      element('gameSummary').innerHTML.includes('Центральный зал'),
      'interactive layout summary renders six wings and rotunda');
clickMenu('gameZoneMenu','game-filter',{zone:'cn'});
check(count('visible')===artworks.filter(p=>p.gamePlacement.hall==='cn').length,'game-hall filter works');
clickMenu('gameZoneMenu','game-filter',{zone:''});
const gameLazyMenu={innerHTML:''};
element('gallery').events.get('toggle')({target:{open:true,dataset:{cardGame:'ART-0001'},querySelector:()=>gameLazyMenu}});
check(gameLazyMenu.innerHTML.includes('data-action="game-card-option"'),
      'card offers manual reassignment to any game wall');
clickCard('game-card-option','ART-0001','nature/landscape');
check(saved.get('keynlock-painting-archive-1500-v1').includes('nature/landscape') &&
      element('gameSummary').innerHTML.includes('Зал IV'),
      'manual game-wall assignment survives persistence and updates counts');
clickCard('game-card-option','ART-0001','portraits/women');
check(element('gallery').innerHTML.includes('Зал III'),'reassignment of a painting between wings works');
clickCard('game-card-option','ART-0001','portraits/women');
check(element('gallery').innerHTML.includes('ART-'),'initial cards render');
check(artworks.find(p=>p.title==='Mona Lisa')?.subject==='Женщины','iconic works have recognizable subject');
check(VISUAL_SUBJECTS.size===884,'all identifiable paintings from the 891-item visual review are recorded');
check(artworks.filter(p=>p.subject==='Не определено').length===0,'the last seven non-subject covers and colophon have been removed');
check(artworks.find(p=>p.id==='ART-0007')?.subject==='Женщины'
  && artworks.find(p=>p.id==='ART-0379')?.subject==='Мифы и религия',
  'visual review resolves portraits and religious images');
check(artworks.find(p=>p.id==='ART-1537')?.subject==='Абстракция и орнамент',
  'previously unclassifiable abstract paintings have a dedicated visual theme');
const themeCounts=new Map();
for(const p of artworks)themeCounts.set(p.subject,(themeCounts.get(p.subject)||0)+1);
check([...themeCounts.values()].reduce((sum,n)=>sum+n,0)===1160,'every artwork belongs to a subject or the review queue');
check(element('subjectSummary').innerHTML.includes('Женщины')&&element('subjectSummary').innerHTML.includes('Не определено'),'subject overview shows theme counts');
check(!element('gallery').innerHTML.includes('data-action="card-option"'),'card dropdowns are lazy, reducing initial DOM size');
const lazyMenu={innerHTML:''};
element('gallery').events.get('toggle')({target:{open:true,dataset:{cardCategory:'ART-0001'},querySelector:()=>lazyMenu}});
check(lazyMenu.innerHTML.includes('data-action="card-option"'),'opening a card generates its category options');
const lazySubjectMenu={innerHTML:''};
element('gallery').events.get('toggle')({target:{open:true,dataset:{cardSubject:'ART-0001'},querySelector:()=>lazySubjectMenu}});
check(lazySubjectMenu.innerHTML.includes('data-action="subject-card-option"'),'opening a subject menu generates visual categories');
const originalCategory=artworks.find(p=>p.id==='ART-0001').category;
clickCard('card-option','ART-0001','Пробный игровой зал');
check(element('gallery').innerHTML.includes('Пробный игровой зал'),'changing a card category updates the gallery');
clickCard('card-option','ART-0001',originalCategory);
check(element('gallery').innerHTML.includes(originalCategory),'category can be restored without losing selection');
clickCard('subject-card-option','ART-0001',undefined,'Природа');
check(element('gallery').innerHTML.includes('Сюжет: Природа'),'manual subject reassignment updates the card');
clickCard('subject-card-option','ART-0001',undefined,'Женщины');
check(saved.get('keynlock-painting-archive-1500-v1').includes('subjects'),'manual subject overrides are persisted alongside old likes');
clickMenu('subjectMenu','subject-option',{value:'Женщины'});
check(count('visible')===artworks.filter(p=>p.subject==='Женщины').length,'subject filter follows the assigned theme');
clickMenu('subjectMenu','subject-option',{value:''});
element('subjectSummary').events.get('click')({target:{closest:s=>s==='[data-action="subject-chip"]'?{dataset:{subject:'Животные'}}:null}});
check(count('visible')===themeCounts.get('Животные'),'subject chips filter the gallery');
element('subjectSummary').events.get('click')({target:{closest:s=>s==='[data-action="subject-chip"]'?{dataset:{subject:'Животные'}}:null}});
check(count('visible')===1160,'clicking a subject chip again resets the filter');
clickMenu('museumMenu','museum-option',{value:'Прадо'});
check(count('visible')===artworks.filter(p=>p.museum==='Прадо').length,'museum filter returns exactly Prado paintings');
clickMenu('museumMenu','museum-option',{value:''});
clickMenu('filterMenu','filter-option',{category:'Авангард начала XX века'});
check(count('visible')>=7,'merged avant-garde category filter works');
clickMenu('filterMenu','filter-option',{category:''});
clickCard('heart','ART-0001');
check(count('included')===eligible-1&&count('excluded')===1,'heart removes artwork from selection');
check(!!saved.get('keynlock-painting-archive-1500-v1'),'selection is saved');
element('excludedButton').events.get('click')();
check(count('visible')===1&&!element('excludedOverview').hidden,'excluded count opens the complete exclusion list');
check(element('excludedList').innerHTML.includes('ART-0001')&&element('excludedList').innerHTML.includes('Убрано мной'),'exclusion list shows manually unliked artworks');
element('excludedList').events.get('click')({target:{closest:s=>s==='[data-preview-id]'?{dataset:{previewId:'ART-0001'}}:null}});
check(element('modal').classList.contains('open'),'clicking an excluded list item opens the preview');
element('close').events.get('click')();
element('excludedButton').events.get('click')();
check(count('visible')===artworks.length&&element('excludedOverview').hidden,'excluded count click again restores all paintings');
clickMenu('statusMenu','status-option',{value:'off'});
check(count('visible')===1,'excluded-status filter works');
clickMenu('statusMenu','status-option',{value:'manual'});
check(count('visible')===1,'manual exclusions can be viewed separately');
clickMenu('statusMenu','status-option',{value:'on'});
check(count('visible')===eligible-1,'included-status filter works');
clickMenu('statusMenu','status-option',{value:'all'});
check(!element('statusMenu').innerHTML.includes('Права не подтверждены'),'unused rights filter is removed');
clickMenu('sortMenu','sort-option',{value:'title'});
check(element('sort').value==='title','sorting menu changes active sort');
element('search').value='Mona Lisa';
element('search').events.get('input')();
await new Promise(resolve=>setTimeout(resolve,180));
check(count('visible')===1,'text search filters artworks');
element('search').value='';element('search').events.get('input')();
await new Promise(resolve=>setTimeout(resolve,180));
clickCard('preview','ART-1517');
check(element('modal').classList.contains('open')&&element('btitle').textContent==='Mona Lisa','preview opens');
check(element('byear').textContent.includes('1503'),'preview shows the restored date');
element('next').events.get('click')();
check(element('btitle').textContent!=='Mona Lisa','preview next navigation works');
element('close').events.get('click')();
check(!element('modal').classList.contains('open'),'preview closes');
element('export').events.get('click')();
check(downloads.length===1,'JSON export is wired');
const exported=JSON.parse(await downloads[0].text());
check(exported.selected===eligible-1&&exported.excluded_ids.includes('ART-0001'),'export honors exclusions');
check(exported.total===1160&&!exported.excluded_ids.includes('ART-0403')&&!exported.paintings.some(p=>p.id==='ART-0403'),'removed formats are absent from export and exclusion list');
check(!exported.paintings.some(p=>curated.excluded_ids.includes(p.id))&&
  !exported.excluded_ids.some(id=>curated.excluded_ids.includes(id)),
  'removed artwork IDs cannot return via JSON export');
check(exported.rights_review_ids.length===0&&!exported.paintings.some(p=>p.id==='ART-1429'),'game export includes no artworks with uncertain rights');
check(exported.paintings.every(p=>p.year&&p.artist&&p.license_source&&p.rights_status==='pd_candidate'),'game export includes date, attribution and rights provenance');
check(exported.paintings.every(p=>p.subject&&p.subject_method),'JSON export includes the new subject alongside style');
check(exported.paintings.every(p=>allPlacementKeys.has(p.game_hall+'/'+p.game_wall)) &&
      exported.placement_overrides['ART-0001']==='portraits/women',
      'game placement and manual overrides are exported with every selected artwork');
check(exported.subject_overrides['ART-0001']==='Женщины','subject overrides are exported');
element('exportcsv').events.get('click')();
check(downloads.length===2&&(await downloads[1].text()).includes('museum'),'CSV export includes museum field');
const imported={version:2,paintings:[{id:'ART-0001',included:true,category:'Барокко и классицизм'}],excluded_ids:['ART-0002'],category_overrides:{'ART-0001':'Барокко и классицизм'},subject_overrides:{'ART-0001':'Природа'}};
await element('file').events.get('change')({target:{files:[{text:async()=>JSON.stringify(imported)}],value:'selection.json'}});
check(count('excluded')===1&&saved.get('keynlock-painting-archive-1500-v1').includes('ART-0002'),'JSON import restores selection');
check(saved.get('keynlock-painting-archive-1500-v1').includes('Природа'),'JSON import restores manually assigned subjects');
const candidateIds=JSON.parse(payload).filter(p=>p.rights==='pd_candidate').slice(0,23).map(p=>p.id);
await element('file').events.get('change')({target:{files:[{text:async()=>JSON.stringify({version:3,paintings:[],excluded_ids:candidateIds})}],value:'my-selection.json'}});
check(count('excluded')===23,'only 23 user exclusions remain after rights removals');
element('excludedButton').events.get('click')();
check(count('visible')===23&&element('excludedHeading').textContent.includes('23')&&!element('excludedList').innerHTML.includes('Права'),'exclusion list contains only disliked artworks');
console.log('All gallery logic checks passed');
