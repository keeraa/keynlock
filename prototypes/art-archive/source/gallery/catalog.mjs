import fs from 'node:fs/promises';
import { classifySubject } from './subject.mjs';
import { proposedPlacement } from './game-placement.mjs';

// These two rules are intentionally independent: a legal review does not
// change the aspect-ratio decision, and vice versa.
export const MAX_ASPECT_RATIO = 3;

export function webpDimensions(bytes) {
  if (bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WEBP') {
    throw new Error('Некорректный файл WebP');
  }
  const kind = bytes.toString('ascii', 12, 16);
  if (kind === 'VP8 ') {
    return { width: bytes.readUInt16LE(26) & 0x3fff, height: bytes.readUInt16LE(28) & 0x3fff };
  }
  if (kind === 'VP8L') {
    return {
      width: 1 + bytes[21] + ((bytes[22] & 0x3f) << 8),
      height: 1 + ((bytes[22] >> 6) | (bytes[23] << 2) | ((bytes[24] & 0x0f) << 10)),
    };
  }
  if (kind === 'VP8X') {
    return { width: 1 + bytes.readUIntLE(24, 3), height: 1 + bytes.readUIntLE(27, 3) };
  }
  throw new Error('Неизвестный тип WebP: ' + kind);
}

export function hasUsableRights(painting) {
  return painting.rights_status === 'pd_candidate'
    && Boolean(painting.license_source)
    && /^(CC0|Public domain)/i.test(painting.license || '');
}

export function categoryForPainting(p){
 if(p.editorial_category)return p.editorial_category;
 const r=p.region.toLowerCase(),t=p.title.toLowerCase(),a=p.artist.toLowerCase();
 const y=Number(p.approximate_year)||0;
 if(/china|chinese/.test(r))return 'Китайская и корейская живопись тушью';
 if(/japan|japanese/.test(r))return 'Японская живопись и ширмы';
 if(/korea|korean/.test(r))return 'Китайская и корейская живопись тушью';
 if(/india|mughal|pahari|rajput|deccan|persia|iran|islamic|tibet|nepal|thailand|burma|myanmar/.test(r))return 'Индийская и персидская миниатюра';
 if(/africa|egypt|ethiop/.test(r))return 'Готика и религиозные образы';
 if(/monet|renoir|degas|pissarro|cassatt|morisot|sisley|van gogh|cézanne|cezanne|gauguin|seurat|toulouse-lautrec/.test(a))return 'Импрессионизм и постимпрессионизм';
 if(/klimt|mucha/.test(a))return 'Модерн и символизм';
 if(/picasso|braque|gris/.test(a))return 'Кубизм и авангард';
 if(/matisse|derain|vlaminck/.test(a))return 'Фовизм и экспрессионизм';
 if(y&&y<1520&&/christ|madonna|virgin|saint|adoration|crucifix|altarpiece|annunciation|nativity|apostle|resurrection|trinity|enthroned|baptism|holy|mag[iu]|pietà|pieta|angel/.test(t))return 'Готика и религиозные образы';
 if(y&&y<1520&&/german|flanders|netherlands|belgium|france|austria/.test(r))return 'Европейское Возрождение и маньеризм';
 if(y&&y<1530&&/italy|florence|siena/.test(r))return 'Европейское Возрождение и маньеризм';
 if(y&&y<1550)return 'Европейское Возрождение и маньеризм';
 if(y<1670&&y>0&&/italy|spain/.test(r))return 'Европейское Возрождение и маньеризм';
 if(y<1750&&y>0&&/netherlands|flanders|dutch/.test(r))return 'Голландская и фламандская школы';
 if(y<1760&&y>0)return 'Барокко и классицизм';
 if(y<1820&&y>0)return 'Рококо и неоклассицизм';
 if(/portrait|self-portrait|lady|gentleman|woman|man |girl|boy/.test(t))return 'Портреты XIX–XX веков';
 if(/landscape|view of|mountain|river|forest|sea|coast|valley|sunset|countryside/.test(t))return 'Пейзажи XIX–XX веков';
 if(/still life|flowers|fruit|vase/.test(t))return 'Натюрморты';
 if(y<1900&&y>0)return 'Романтизм и реализм XIX века';
 return 'Живопись XX века';
}

export async function createCatalog(directory, { includeImages = true } = {}) {
  const all = JSON.parse(await fs.readFile(directory + '/paintings-enriched-v7.json', 'utf8'));
  const curated = JSON.parse(await fs.readFile(new URL('./curated-selection.json', import.meta.url), 'utf8'));
  const rejected = new Set(curated.excluded_ids);
  const approved = new Set(curated.selected_ids);
  if (rejected.size !== curated.excluded_ids.length) throw new Error('Повторяющиеся ID ручных исключений');
  if (approved.size !== curated.selected_count || [...approved].some(id => rejected.has(id))) {
    throw new Error('Некорректный зафиксированный список одобренных картин');
  }
  // Bounded read concurrency prevents thousands of simultaneous filesystem requests.
  const loaded = [];
  const BATCH_SIZE = 48;
  for (let start = 0; start < all.length; start += BATCH_SIZE) {
    const entries = await Promise.all(all.slice(start, start + BATCH_SIZE).map(async painting => {
      const bytes = await fs.readFile(directory + '/offline-images/' + painting.id + '.webp');
      const { width, height } = webpDimensions(bytes);
      if (!width || !height) throw new Error('Неверный размер ' + painting.id);
      return { painting, bytes, aspect: Math.max(width, height) / Math.min(width, height) };
    }));
    loaded.push(...entries);
  }
  const eligible = loaded.filter(entry => entry.aspect <= MAX_ASPECT_RATIO && hasUsableRights(entry.painting));
  const eligibleIds = new Set(eligible.map(entry => entry.painting.id));
  const missingApproved = [...approved].filter(id => !eligibleIds.has(id));
  if (missingApproved.length) {
    throw new Error('Одобренные картины отсутствуют в исходном каталоге: ' + missingApproved.join(', '));
  }
  const accepted = eligible.filter(entry => approved.has(entry.painting.id));
  const removedByFormat = loaded.filter(entry => entry.aspect > MAX_ASPECT_RATIO);
  const removedByRights = loaded.filter(entry => entry.aspect <= MAX_ASPECT_RATIO && !hasUsableRights(entry.painting));
  const artworks = accepted.map(({ painting: p, bytes }) => {
    const { subject, method } = classifySubject(p);
    const paintingCategory = categoryForPainting(p);
    const editedSubject = curated.subject_overrides[p.id];
    return {
    id: p.id,
    title: p.title,
    artist: p.artist,
    year: p.year,
    museum: p.museum,
    category: paintingCategory,
    subject: editedSubject || subject,
    subjectMethod: editedSubject ? 'curated' : method,
    image: includeImages ? 'data:image/webp;base64,' + bytes.toString('base64') : '',
    hd: p.image_full,
    page: p.artwork_page,
    license: p.license,
    licenseSource: p.license_source,
    dateSource: p.date_source || p.artwork_page,
    rights: p.rights_status,
    rightsNote: p.rights_note || 'Нет подтверждения прав',
    score: p.popularity_index ?? Math.min(100, Math.round(100 * Math.log1p(p.selection_score) / Math.log1p(273))),
    gamePlacement: proposedPlacement({id:p.id,category:paintingCategory,subject:editedSubject || subject,title:p.title}),
    };
  });
  if (new Set(artworks.map(p => p.id)).size !== artworks.length) {
    throw new Error('В каталоге обнаружены дублирующиеся ID');
  }
  return {
    artworks,
    removedByFormat: removedByFormat.length,
    removedByRights: removedByRights.length,
    removedByUser: rejected.size,
    sourceCount: all.length,
  };
}

