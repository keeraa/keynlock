# Акварельная мастерская · 1.0.0

Собственная интерактивная модель KEYNLOCK на базе нашего `watercolor-smoke/paper.js`. Код, шейдеры, текстуры и данные Wet Edge не использовались. Демонстрация: `/prototypes/paint-studio/index.html`.

Вода и подвижный RGB-пигмент переносятся между соседними ячейками с учётом пористости. Пигмент закрепляется при высыхании; чистая вода снова переводит часть закреплённого слоя в подвижный. «Снять цвет» удаляет часть краски под кистью. Сухой слой сохраняется, автоматическое исчезновение отключено. Отдельный режим подсвечивает воду.

Это художественная модель с семью цветами и оптическим смешением RGB, а не полный спектральный симулятор и не копия функций Wet Edge. На устройствах с OES_texture_float_linear состояние хранится в Float32, иначе HalfFloat с меньшей точностью. Требуется WebGL2 + EXT_color_buffer_float + MRT ×2. Сетка демо 512², pixelRatio ограничен 1.5.

```js
import {createWatercolorStudio} from './index.js';
const paint = await createWatercolorStudio({THREE, renderer, width, height, resolution:512});
paint.dab({x:.5,y:.5,radius:30,color:'#4b91c6',water:1,strength:.6,tool:'paint'});
paint.step(dt); // секунды, очередь до 8 отпечатков за кадр
paint.render(); // непрозрачная бумага, затем предметы рисует приложение
// После высыхания:
paint.dab({x:.5,y:.5,radius:45,water:1.5,tool:'water'});
paint.setDrying(20); // множитель скорости испарения, 0–40, обычное значение 1
paint.showWet(true);
paint.resize(width,height);
paint.clear();
paint.dispose();
```

Координаты нормированные, начало сверху слева; radius в CSS-пикселях. tool: paint / water / lift. water и strength: 0–3; pressure: 0–1. Ввод интерполируется демонстрацией, модуль принимает отдельные отпечатки в ограниченную очередь. Объекты THREE, renderer и цикл кадров принадлежат приложению. dispose идемпотентен. inspect выполняет синхронный GPU readback — только для QA.

Специализированный solver выделен отдельно от принятого эффекта пролива: прежняя версия дыма и каталог СИКИСИ не менялись. Общие оптические функции, RNG и сохранение renderer импортируются из собственного `../watercolor-smoke/`. При упаковке эти зависимости нужно включить.

Проверка: `/prototypes/paint-studio/index.html?verify=1`, отчёт в dataset.verification. Проверяются закрепление пигмента, испарение, повторное смачивание без добавления краски, конечность чисел, очистка и повторное использование GPU-текстур. Результаты: `artifacts/paint-studio/watercolor-check.json`.

Происхождение: KEYNLOCK; private / UNLICENSED. Third-party runtime — переданный хостом Three.js, лицензия которого сохраняется приложением.
