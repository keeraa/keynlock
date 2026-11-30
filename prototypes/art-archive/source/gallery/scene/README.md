# Keynlock — единый архив картин для 3D-сцен

**Версия контракта:** `keynlock.paintings.scene.v1` (ID, названия полей и ссылки на assets стабильны в рамках v1).
Модуль отделён от HTML-каталога, не загружает 1160 текстур одновременно. Предназначен для Three.js r187.

## Где файлы

После распаковки исходного ZIP:

- `gallery/scene/manifest.v1.json` — игровой каталог (JSON), 1160 картин, категории и предварительная развеска;
- `gallery/scene/load-catalog.mjs` — быстрый поиск по ID, залу и стене;
- `gallery/scene/three-painting.mjs` — отдельная плоскость картины, деревянная рама, освобождение GPU-памяти;
- `outputs/art_archive_1000/offline-images/ART-XXXX.webp` — исходные WebP (без дублирования в ZIP);
- `gallery/scene/physical-dimensions.json` — ручные реальные размеры полотен, пока пусто.

Идентификаторы картин (`ART-XXXX`) не меняются. Контент добавляется в сцену **по ID**; рамы, расстановка и прогресс игрока хранятся отдельно.

## Подключение в Three.js r187

Разместить содержимое распакованного ZIP в публичной папке сервера (с `file://` ES-модули/fetch работают не во всех браузерах):

```js
import * as THREE from 'three';
import { loadSceneCatalog } from '/gallery/scene/load-catalog.mjs';
import { createPaintingObject, PaintingTexturePool } from '/gallery/scene/three-painting.mjs';

const catalog = await loadSceneCatalog('/gallery/scene/manifest.v1.json');
const pool = new PaintingTexturePool();
const blackSquare = catalog.get('ART-1712');
const painting = await createPaintingObject({
  THREE, painting: blackSquare,
  imageUrl: catalog.imageUrl(blackSquare.id),
  pool,
  heightM: 0.90, // пример, НЕ реальная высота оригинала
});
scene.add(painting.object);
// Когда игрок уходит из комнаты: scene.remove(painting.object); painting.dispose();
```

`catalog.inHall('center')`, `catalog.inHall('jp')`, `catalog.onWall('cn','nature')` возвращают кандидатов по залам и стенам. У каждого `painting` есть `id`, `placement.hall`, `placement.wall`, `image.widthPx`, `image.heightPx`, `image.path`, `physicalSizeM` (пока null), музейная атрибуция и источник лицензии. Изображения сами по себе **не загружаются**, пока не вызван `createPaintingObject`.

## Отдельная переносимая папка с собственными изображениями

В корне исходников:

```bash
node gallery/scene/build-scene-pack.mjs --portable ./dist/painting-archive
```

Будет создана самостоятельная `dist/painting-archive/` со `manifest.v1.json`, `images/*.webp` и двумя `.mjs`-модулями. Папку можно положить в другую Three.js-сцену. В ZIP картинки хранятся лишь в одном экземпляре, поэтому повторно не раздувают архив.

Чтобы перенести новые ручные исключения или перемещения из HTML-редактора, экспортируйте его JSON и используйте:

```bash
node gallery/scene/build-scene-pack.mjs --portable ./dist/painting-archive --selection ./keynlock-art-selection.json
```

Этот экспорт изменяет **только создаваемый игровой пак**, не текущий основной список. Для редактирования реальных размеров заполните `physical-dimensions.json`:

```json
{"schema":"keynlock.paintings.physical-dimensions.v1","sizes":{"ART-1712":{"widthM":0.795,"heightM":0.795}}}
```

Числа в примере иллюстративные: исторические размеры в имеющемся каталоге отсутствуют и должны проверяться по музеям.

## Ограничения

1. В комплекте **WebP-превью** (обычно около 490 px по одной стороне). Для крупного приближения и детальной реставрации понадобятся проверенные HD-изображения; URL оригинала и музейный источник сохранены в манифесте, но HD не скачиваются автоматически.
2. Статус `pd_candidate` и ссылка на лицензию — основание для дальнейшей проверки, не абсолютная гарантия прав на коммерческий выпуск.
3. Модуль **не рассчитывает координаты стен**; длина, высота, фактический размер и расстояния между рамами зависят от геометрии будущего здания. Он даёт размеры плоскости с сохранением пропорций, раму и `paintingId`.
4. Данные об изменениях игроком (найдена/на полу/на стене/позиция/поворот) следует хранить в игровом сохранении по `paintingId`, не в описании произведения. Один ID можно использовать и на полу, и на стене; при удалении объектов освобождайте текстуры через `dispose()`.
