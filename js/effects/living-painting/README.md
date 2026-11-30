# Живые картины · 1.0.0

Собственный модуль KEYNLOCK по идее Paint WebGL Jérémie Piellard: цветные частицы-мазки и поле их направлений. Исходники Paint, его шейдеры, интерфейс, flow maps и демонстрационный портрет не копировались. В этом модуле направление вычисляется по градиентам загруженной картины; движение — аналитическое поле с локальным откликом на мышь. Это первая самостоятельная реализация, не выделенный upstream-движок Paint.

Демо: `/prototypes/paint-studio/living.html`. Картины берутся из существующей коллекции KEYNLOCK, файл пользователя обрабатывается локально. Три примера, загрузка PNG/JPEG/WebP и drag-and-drop, настройка количества, размера, силы и скорости мазков, появление из центра, пауза, сравнение с исходником.

```js
const paint = createLivingPainting({THREE,renderer,width,height,count:22000});
paint.setImage({data:rgbaBytes,width:imageWidth,height:imageHeight});
paint.setOptions({size:11,motion:12,speed:.5});
paint.setProgress(.5); // 0 — бумага, 1 — вся картина
paint.pointer({x:.5,y:.5,dx:.01,dy:0});
paint.step(dt);
paint.render();
paint.resize(width,height);
paint.dispose();
```

Импорт: createLivingPainting из index.js. Модуль принимает RGBA-пиксели, не загружает файлы и не создаёт DOM, обработчики или собственный animation loop. Хост внедряет THREE и WebGLRenderer. Один instanced draw для 1000–45000 мазков и один для подложки. При смене изображения или количества старые текстуры/геометрия освобождаются. render восстанавливает состояние renderer; dispose идемпотентен. setOptions original:0–1 задаёт долю исходника, size:1–40, motion:0–80, speed:0–3.

Координаты pointer сверху слева, нормированные; dx/dy — сила локального смещения. Сценарий рисования задаётся хостом последовательностью setProgress; направления идут по структуре изображения, а не по семантическому распознаванию предметов. Картину и её маски автор выбирает сам.

Тесты демо: `living.html?verify=1`; GPU readback подтверждает изменение картинки при проявлении и движении; повторная смена изображения/количества не накапливает ресурсы. Отчёт: `artifacts/paint-studio/living-check.json`.

Код KEYNLOCK — private / UNLICENSED. Обязательных уведомлений Paint для этого заново написанного модуля нет. Указание вдохновения сохранено добровольно; права на изображения учитываются отдельно. Зависимости: host Three.js и собственный ../watercolor-smoke/render-utils.js.
