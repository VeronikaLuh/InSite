# Опис чекбоксів і рівнів адаптації

Цей файл описує всі чекбокси для кожного профілю та рівня, як вони працюють і для чого потрібні.

## Як працюють чекбокси у розширенні

1. У `src/popup/Popup.jsx` користувач розгортає будь-які профілі й вмикає чекбокси на будь-яких рівнях —
   адаптації з різних профілів і рівнів можна комбінувати. Popup відкривається з порожнім вибором; кнопка «Усі»
   вмикає всі адаптації рівня.
2. Список чекбоксів береться з `src/config/profilesData.js`.
3. Стан кожного чекбокса зберігається у `checkboxState` за ключем `<profile>_<level>_<checkboxId>`.
4. «Застосувати» відправляє в контент-скрипт повідомлення `APPLY_SELECTION` з усім `checkboxState`.
5. У `src/contentScript/index.js` функція `applySelection(checkboxState)`:
   - прибирає раніше додані стилі та DOM-зміни (атрибути повертаються з резервних копій `data-insite-orig-*`);
   - для кожної пари профіль×рівень, де ввімкнено хоча б один чекбокс, викликає `profile.applyCSS(level, active)`
     та `profile.applyDOM(level, active)`;
   - порядок накладання: когнітивний → слуховий → моторний → зоровий (колірна схема зорового профілю має пріоритет).
6. ARIA-виправлення (окрема функція) при «Застосувати» не зачіпаються; «Скинути всі зміни» прибирає і їх.

> Кожен блок стилів належить рівно одному чекбоксу: стилів, що вмикаються «самі по собі» разом із рівнем, немає.
> Тому назва чекбокса точно описує, що він змінює, — це важливо і для користувача, і для моделі рекомендацій,
> яка вчиться на цих назвах.

## Реалізація адаптацій

- `CSS` адаптації додаються через `profile.applyCSS(level, active)`.
- `DOM` адаптації додаються через `profile.applyDOM(level, active)`.
- Деякі функції комбінують обидва підходи: наприклад, `alt-tag` у `visual` і `drag-alt` у `motor` застосовують одночасно зміну DOM та стилі.

### Приклади коду

#### CSS адаптація

У `src/contentScript/profiles/visualProfile.js`:

```js
if (has('high-contrast')) css += `
  body { background: #FFFDE7 !important; color: #000000 !important; }
  a, a * { color: #0000AA !important; text-decoration: underline !important; font-weight: bold !important; }
`;
```

Це означає, що при включеному чекбоксі `high-contrast` CSS-рядок додається до ін’єкції стилів.

#### DOM адаптація

У `src/contentScript/profiles/visualProfile.js`:

```js
if (has('skip-link')) {
  addSkipLink({ background: '#FFD700', color: '#000', text: 'Перейти до основного контенту' });
}
```

`addSkipLink` (у `domUtils.js`) спільна для зорового й моторного профілів: створює посилання, яке з'являється
при фокусі, і за кліком/Enter переводить фокус на `main`, `[role="main"]`, `#main`, `#content` або `article`.

Це означає, що при включеному чекбоксі `skip-link` створюється новий елемент HTML і вставляється в DOM.

#### Обидва підходи разом

У `visualProfile.js` для `alt-tag`:

```js
if (has('alt-tag')) css += `img:not([alt]), img[data-insite-alt] { outline: 3px solid red !important; }`;
```

і також:

```js
if ((level === 'low' && has('alt-tag')) || (level === 'high' && has('fix-alt'))) {
  document.querySelectorAll('img').forEach(img => {
    if (!img.hasAttribute('alt') && !img.dataset.insiteAlt) {
      img.dataset.insiteAlt = 'true';                       // власна мітка цієї адаптації
      setAttrWithBackup(img, 'alt', '[Зображення без опису]'); // оригінал повертається при скиданні
    }
  });
}
```

Мітка `data-insite-alt` зберігає червону рамку після того, як зображення отримало alt-заглушку.

Тут один чекбокс одночасно додає стилі та змінює атрибути DOM.

---

## Профіль: Зорові порушення (`visual`)

### Рівень low — Слабкий зір

- `font-size` — Збільшення шрифту (+10%).
  - Додається CSS для текстів і заголовків, щоб зробити їх більшими.
  - Потрібно для покращення читабельності при зниженому зорі.
  - Реалізація: CSS.

- `line-height` — Збільшений міжрядковий інтервал.
  - Додається CSS з міжрядковим інтервалом 1.6.
  - Допомагає краще сприймати текст і зменшує зорове навантаження.
  - Реалізація: CSS.

- `underline-links` — Підкреслені контрастні посилання.
  - Посилання стають темно-синіми й підкресленими.
  - Посилання не відрізняються від тексту лише кольором (WCAG 1.4.1).
  - Реалізація: CSS.

- `alt-tag` — Позначити зображення й посилання без опису.
  - Зображення без `alt` обводяться червоним і отримують `alt="[Зображення без опису]"`;
    зображення з порожнім `alt` — помаранчевим; посилання без тексту отримують `aria-label="[Посилання без тексту]"`.
  - Потрібно для виявлення відсутніх альтернативних підписів.
  - Реалізація: CSS + DOM.

- `skip-link` — Посилання «Перейти до контенту».
  - Додається фіксоване посилання у верхній частині сторінки.
  - Полегшує пропуск навігації і швидкий перехід до основного контенту.
  - Реалізація: DOM.

### Рівень medium — Помірний зоровий бар'єр

- `high-contrast` — Підвищений контраст: чорний текст, світлий фон.
  - Чорний текст на світло-жовтому фоні (≈ 20:1, WCAG 1.4.6 вимагає 7:1), посилання темно-сині, жирні й підкреслені.
  - Реалізація: CSS.

- `large-text` — Великий шрифт (+25%) та інтервали.
  - Шрифт Arial 1.25rem, міжрядковий інтервал 1.8, ширина абзацу до 70 символів.
  - Реалізація: CSS.

- `larger-buttons` — Збільшені кнопки (44px).
  - Застосовується CSS до кнопок, полів введення та селектів.
  - Полегшує натискання і зменшує похибку при наведені.
  - Реалізація: CSS.

- `focus-ring` — Яскравий індикатор фокусу.
  - Додається виразний контур при фокусі елементів.
  - Дозволяє краще бачити, який елемент активний.
  - Реалізація: CSS.

- `skip-link` — Посилання «Перейти до контенту».
  - Те саме, що і на рівні low.
  - Реалізація: DOM.

### Рівень high — Дуже слабкий зір

- `dark-bg` — Чорний фон, великий білий текст.
  - Вмикає режим високої контрастності: білий текст на чорному, шрифт 1.3rem, збільшені інтервали.
  - Колірні схеми не допомагають незрячим (їм потрібні alt і ARIA), тому рівень названо «Дуже слабкий зір».
  - Реалізація: CSS.

- `yellow-links` — Жовті посилання.
  - Посилання стають жовтими, щоб їх легко помітити на темному фоні.
  - Потрібно для кращої навігації у режимі високої контрастності.
  - Реалізація: CSS.

- `large-focus` — Великий індикатор фокусу (gold).
  - Додається товстий жовтий контур до сфокусованих елементів.
  - Особливо важливо при роботі з клавіатурною навігацією.
  - Реалізація: CSS.

- `skip-link` — Посилання «Перейти до контенту».
  - Те саме, як на попередніх рівнях.
  - Реалізація: DOM.

- `fix-alt` — Позначити зображення й посилання без опису.
  - Те саме, що `alt-tag` на рівні low: alt-заглушка для зображень і `aria-label` для порожніх посилань.
  - Реалізація: DOM.

---

## Профіль: Слухові порушення (`hearing`)

### Рівень low — Легка втрата слуху

- `mark-video` — Позначити відео без субтитрів.
  - На відео без доступних субтитрів додається попереджувальний бейдж.
  - Допомагає користувачеві помітити, що відео не має текстової трансляції.
  - Реалізація: DOM.

- `visual-alerts` — Виділити медіа зі звуком та сповіщення.
  - Відео та аудіо елементи обводяться рамкою.
  - Повідомлення `alert`/`status` отримують виразні стилі.
  - Це корисно, коли звукові сигнали потрібно передати через візуальні маркери.
  - Реалізація: CSS, частково DOM для overlay.

### Рівень medium — Значна втрата слуху

- `mark-video` — Попередження на відео без субтитрів.
  - Як на рівні low, але з більшим пріоритетом для сторінки.
  - У YouTube намагається активувати кнопку субтитрів, якщо вона доступна.
  - Реалізація: DOM.

- `visual-alerts` — Виділити медіа зі звуком та сповіщення.
  - Те саме оформлення, що на рівні low, плюс область для спливаючих сповіщень.
  - Дає змогу швидше побачити важливі зміни на сторінці.
  - Реалізація: CSS.

- `aria-live` — Показувати повідомлення сторінки (ARIA live) на екрані.
  - Виділяє елементи з `aria-live`, `role="status"` або `role="alert"` і дублює їхні нові повідомлення
    спливаючими сповіщеннями (те, що зчитувач екрана озвучив би голосом).
  - Підвищує помітність динамічних текстових повідомлень.
  - Реалізація: CSS + DOM.

- `stop-audio` — Зупинити автовідтворення аудіо.
  - Мутить та зупиняє елементи media, які починають грати автоматично.
  - Зменшує зайві відволікання для користувача.
  - Реалізація: DOM.

### Рівень high — Повна глухота

- `mark-video` — Попередження на відео без субтитрів.
  - Як на попередніх рівнях.
  - Реалізація: DOM.

- `visual-alerts` — Виділити медіа зі звуком та сповіщення.
  - Робить мультимедіа помітним через яскраві рамки. Звук сторінки не аналізується — це лише візуальна позначка.
  - Реалізація: CSS.

- `aria-live` — Показувати повідомлення сторінки та прихований текст.
  - Виділяє ARIA live regions і робить прихований скрін-рідерний текст видимим.
  - Це допомагає візуальним користувачам бачити ті ж повідомлення, що і слухові.
  - Реалізація: CSS + DOM.

- `stop-audio` — Вимкнути всі звуки.
  - Мутить відео і аудіо.
  - Створює комфортне середовище для користувачів, які не слухають звук.
  - Реалізація: DOM.

- `show-captions` — Показати приховані субтитри.
  - Активує доступні треки субтитрів, якщо вони є.
  - Покращує розуміння мультимедіа без звуку.
  - Реалізація: DOM.

---

## Профіль: Моторні порушення (`motor`)

### Рівень low — Легкі моторні обмеження

- `min-target` — Мінімальний розмір цілі 44px.
  - Збільшує мінімальний розмір кнопок, посилань та полів введення.
  - Полегшує точне натискання.
  - Реалізація: CSS.

- `focus-visible` — Видимий індикатор фокусу.
  - Додає чіткий контур до активного елемента.
  - Допомагає користувачам, що орієнтуються за клавіатурою.
  - Реалізація: CSS.

- `skip-link` — Посилання «Перейти до контенту».
  - Забезпечує швидкий перехід до основного контенту.
  - Зменшує кількість натискань / кліків.
  - Реалізація: DOM.

### Рівень medium — Тремор / Слабкість рук

- `large-target` — Збільшені кнопки (48px).
  - Розширює кнопки й поля, а також додає невидиму зону кліку.
  - Допомагає потрапити у кнопку при треморі.
  - Реалізація: CSS.

- `focus-visible` — Яскравий фокус (синій).
  - Робить контур фокусу більш помітним.
  - Реалізація: CSS.

- `skip-link` — Посилання «Перейти до контенту».
  - Як на рівні low.
  - Реалізація: DOM.

- `mouse-focus` — Клавіатурні альтернативи для hover.
  - Додає `onfocus` для елементів, що мають `onmouseover` або `onmouseenter`.
  - Дає змогу керувати такими елементами клавіатурою.
  - Реалізація: DOM.

### Рівень high — Тяжкі моторні порушення

- `xl-target` — Великі кнопки (56px).
  - Робить кнопки та поля ще більшими.
  - Підвищує точність взаємодії.
  - Реалізація: CSS.

- `focus-visible` — Максимальний фокус (5px).
  - Додає дуже виразний контур і тінь.
  - Реалізація: CSS.

- `skip-link` — Посилання «Перейти до контенту».
  - Як на попередніх рівнях.
  - Реалізація: DOM.

- `drag-alt` — Позначити drag-and-drop елементи.
  - Додає підказку до елементів з `draggable="true"`.
  - Допомагає зрозуміти, які елементи можна перетягувати.
  - Реалізація: DOM.

- `big-checkbox` — Збільшені checkbox/radio (24px).
  - Збільшує розміри checkbox і радіокнопок.
  - Підвищує точність кліків.
  - Реалізація: CSS.

---

## Профіль: Когнітивні порушення (`cognitive`)

### Рівень low — Легкі когнітивні труднощі

- `reduce-motion` — Зменшити швидкість анімацій.
  - Уповільнює анімації і переходи.
  - Зменшує візуальне навантаження.
  - Реалізація: CSS.

- `readable-font` — Читабельний шрифт (Arial).
  - Застосовує простий шрифт sans-serif.
  - Підвищує розбірливість тексту.
  - Реалізація: CSS.

- `line-height` — Збільшений рядковий інтервал.
  - Збільшує відстань між рядками.
  - Допомагає краще сприймати текст.
  - Реалізація: CSS.

- `stop-autoplay` — Зупинити автовідтворення медіа.
  - Зупиняє відео/аудіо, що відтворюються автоматично.
  - Зменшує відволікання.
  - Реалізація: DOM.

### Рівень medium — СДУГ / Дислексія

- `no-motion` — Вимкнути всі анімації.
  - Прибирає всі анімації та переходи.
  - Корисно для зосередженості.
  - Реалізація: CSS.

- `readable-font` — Шрифт Arial, відступи та кремовий фон.
  - Arial, інтервали за WCAG 1.4.12, кремовий фон, підкреслені посилання.
  - Реалізація: CSS.

- `hide-ads` — Приглушити рекламу/банери.
  - Робить рекламні блоки напівпрозорими (не ховає, щоб не ламати верстку).
  - Працює лише на сайтах зі стандартними класами реклами; на сайтах із генерованими класами (Facebook) — ні.
  - Допомагає концентруватися на основному контенті.
  - Реалізація: CSS.

- `form-hints` — Підказки та чіткі підписи у формах.
  - Додає на початку форми блок із кількістю обов'язкових полів; підписи полів стають жирними й стоять над полем.
  - Полегшує заповнення обов’язкових полів.
  - Реалізація: CSS + DOM.

- `stop-autoplay` — Зупинити автовідтворення медіа.
  - Як на рівні low.
  - Реалізація: DOM.

### Рівень high — Деменція / Тяжкі когнітивні порушення

- `no-motion` — Прибрати всі анімації.
  - Вимикає анімації, переходи та ефекти.
  - Дає максимально статичний інтерфейс.
  - Реалізація: CSS.

- `simple-layout` — Великий текст, вузькі абзаци, великі кнопки.
  - Шрифт 1.15rem, інтервал 2, абзаци до 60 символів, великі кнопки з рамкою.
  - Макет у одну колонку не перебудовується: це ламало б більшість сайтів.
  - Реалізація: CSS.

- `hide-distractions` — Приховати sidebar, рекламу.
  - Ховає бічні панелі та рекламні блоки.
  - Реалізація: CSS.

- `highlight-headers` — Підсвітити заголовки (зелений).
  - Робить заголовки більш помітними.
  - Допомагає орієнтуватись у структурі сторінки.
  - Реалізація: CSS.

- `form-hints` — Підказки, чіткі підписи та помилки у формах.
  - Як на рівні medium, плюс червона рамка для полів із некоректним значенням (`:invalid`).
  - Реалізація: CSS + DOM.

- `stop-autoplay` — Зупинити автовідтворення медіа.
  - Як на рівні low.
  - Реалізація: DOM.

- `current-nav` — Підсвітити поточний пункт меню.
  - Виділяє активний пункт навігації (клас `insite-current-nav`, знімається при скиданні).
  - Полегшує розуміння, де користувач знаходиться на сайті.
  - Реалізація: CSS + DOM.

---

## Код для кожного чекбоксу

### Профіль: Зорові порушення (`visual`)

- `font-size`
  ```js
  if (has('font-size')) css += `
    p, li, td, th, label, input, textarea, div { font-size: 1.1rem !important; }
  `;
  ```

- `line-height`
  ```js
  if (has('line-height')) css += `
    p, li, td, th, label, input, textarea, div { line-height: 1.6 !important; }
  `;
  ```

- `underline-links`
  ```js
  if (has('underline-links')) css += `
    a { color: #0000CC !important; text-decoration: underline !important; }
  `;
  ```

- `alt-tag`
  ```js
  if (has('alt-tag')) css += `
    img:not([alt]), img[data-insite-alt] { outline: 3px solid red !important; }
    img[alt=""] { outline: 3px solid orange !important; }
  `;
  ```
  І DOM-код:
  ```js
  if ((level === 'low' && has('alt-tag')) || (level === 'high' && has('fix-alt'))) {
    document.querySelectorAll('img').forEach(img => {
      if (!img.hasAttribute('alt') && !img.dataset.insiteAlt) {
        img.dataset.insiteAlt = 'true';
        setAttrWithBackup(img, 'alt', '[Зображення без опису]');
      }
    });
    // і так само aria-label="[Посилання без тексту]" для порожніх посилань
  }
  ```

- `skip-link`
  ```js
  if (has('skip-link')) {
    addSkipLink({ background: '#FFD700', color: '#000', text: 'Перейти до основного контенту' });
  }
  ```

- `high-contrast`
  ```js
  if (has('high-contrast')) css += `
    body { background: #FFFDE7 !important; color: #000000 !important; }
    p, li, td, th, label, span, h1, h2, h3, h4, h5, h6 { color: #000000 !important; }
    a, a * { color: #0000AA !important; text-decoration: underline !important; font-weight: bold !important; }
  `;
  ```

- `large-text`
  ```js
  if (has('large-text')) css += `
    body { font-family: Arial, sans-serif !important; }
    p, li, td, th, label, div { font-size: 1.25rem !important; line-height: 1.8 !important; letter-spacing: 0.05em !important; }
    p, li, td { max-width: 70ch !important; }
  `;
  ```

- `larger-buttons`
  ```js
  if (has('larger-buttons')) css += `
    button, [role="button"] { min-height: 44px !important; min-width: 44px !important; }
  `;
  ```

- `focus-ring`
  ```js
  if (has('focus-ring')) css += `
    *:focus { outline: 3px solid #FF6B00 !important; outline-offset: 2px !important; }
  `;
  ```

- `dark-bg`
  ```js
  if (has('dark-bg')) css += `
    body, html { background: #000000 !important; color: #FFFFFF !important; }
  `;
  ```

- `yellow-links`
  ```js
  if (has('yellow-links')) css += `
    a, a *, a span { color: #FFFF00 !important; }
  `;
  ```

- `large-focus`
  ```js
  if (has('large-focus')) css += `
    *:focus { outline: 4px solid #FFD700 !important; }
  `;
  ```

- `fix-alt`
  - Код тотожний `alt-tag` у DOM-блоці.

### Профіль: Слухові порушення (`hearing`)

- `mark-video`
  ```js
  if (isYouTube && (level === 'medium' || level === 'high') && has('mark-video')) {
    const ccBtn = document.querySelector('.ytp-subtitles-button');
    if (ccBtn && ccBtn.getAttribute('aria-pressed') === 'false') ccBtn.click();
  }
  ```
  та для не-YouTube:
  ```js
  if (!hasTracks && has('mark-video')) addModernWarningBadge(video);
  ```

- `visual-alerts`
  CSS:
  ```js
  if (has('visual-alerts')) css += `
    video:not([muted]), audio { outline: 3px solid #FF6B00 !important; }
  `;
  ```
  DOM:
  ```js
  if ((level === 'medium' || level === 'high') && has('visual-alerts')) {
    ensureOverlay();
  }
  ```

- `aria-live`
  CSS:
  ```js
  if ((level === 'medium' || level === 'high') && has('aria-live')) css += `
    [aria-live], [role="status"], [role="alert"] { border-left: 5px solid #1565C0 !important; }
  `;
  ```
  DOM:
  ```js
  if ((level === 'medium' || level === 'high') && has('aria-live')) {
    setupLiveRegionObserver();
  }
  ```

- `stop-audio`
  ```js
  if (level === 'medium' && has('stop-audio')) {
    document.querySelectorAll('audio[autoplay], video[autoplay]').forEach(media => {
      media.pause();
      media.removeAttribute('autoplay');
    });
  }
  if (level === 'high' && has('stop-audio')) {
    document.querySelectorAll('audio').forEach(a => { a.muted = true; });
  }
  ```

- `show-captions`
  ```js
  if (level === 'high' && has('show-captions')) {
    enableCaptionsOnVideo(video);
  }
  ```

### Профіль: Моторні порушення (`motor`)

- `min-target`
  ```js
  if (has('min-target')) css += `
    button, [role="button"], a, input, select, textarea { min-height: 44px !important; min-width: 44px !important; }
  `;
  ```

- `focus-visible`
  ```js
  if (has('focus-visible')) css += `
    *:focus { outline: 3px solid #1565C0 !important; outline-offset: 3px !important; }
  `;
  ```

- `large-target`
  ```js
  if (has('large-target')) css += `
    button, [role="button"], input[type="submit"], input[type="button"], input[type="reset"] {
      min-height: 48px !important;
      padding: 12px 20px !important;
    }
  `;
  ```

- `xl-target`
  ```js
  if (has('xl-target')) css += `
    button, [role="button"], input[type="submit"], input[type="button"], input[type="reset"] {
      min-height: 56px !important;
      padding: 16px 24px !important;
    }
  `;
  ```

- `drag-alt`
  CSS:
  ```js
  if (has('drag-alt')) css += `
    [draggable="true"] { border: 3px dashed #E65100 !important; }
  `;
  ```
  DOM:
  ```js
  if (level === 'high' && has('drag-alt')) {
    document.querySelectorAll('[draggable="true"]').forEach(el => {
      const hint = document.createElement('small');
      hint.textContent = '👆 [Елемент перетягування]';
      el.parentNode.insertBefore(hint, el.nextSibling);
    });
  }
  ```

- `big-checkbox`
  ```js
  if (has('big-checkbox')) css += `
    input[type="checkbox"], input[type="radio"] { width: 28px !important; height: 28px !important; }
  `;
  ```

- `skip-link`
  ```js
  if (has('skip-link') && !document.querySelector('.insite-skip-link')) {
    const skip = document.createElement('a');
    document.body.insertBefore(skip, document.body.firstChild);
  }
  ```

- `mouse-focus`
  ```js
  if (has('mouse-focus') && (level === 'medium' || level === 'high')) {
    document.querySelectorAll('[onmouseover], [onmouseenter]').forEach(el => {
      el.setAttribute('onfocus', el.getAttribute('onmouseover') || el.getAttribute('onmouseenter'));
      el.setAttribute('tabindex', el.getAttribute('tabindex') || '0');
    });
  }
  ```

### Профіль: Когнітивні порушення (`cognitive`)

- `reduce-motion`
  ```js
  if (has('reduce-motion')) css += `
    * { animation-duration: 0.5s !important; transition-duration: 0.3s !important; }
  `;
  ```

- `readable-font`
  ```js
  if (has('readable-font')) css += `
    body { font-family: Arial, Helvetica, sans-serif !important; }
  `;
  ```

- `line-height`
  ```js
  if (has('line-height')) css += `
    body { line-height: 1.7 !important; }
  `;
  ```

- `stop-autoplay`
  ```js
  function handleMedia(media) {
    if (media.dataset.insiteAutoplay) return false; // власна мітка — слуховий профіль обробить те саме відео по-своєму
    media.dataset.insiteAutoplay = 'true';
    stopAutoplay(media); // pause() + зняття autoplay з резервною копією
    return true;
  }
  ```
  Вбудовані YouTube/Vimeo/Dailymotion: `autoplay=1` у `src` iframe замінюється на `0` (початковий `src`
  повертається при скиданні). Динамічно додані медіа обробляє `MutationObserver`.

- `no-motion`
  ```js
  if (has('no-motion')) css += `
    * { animation: none !important; transition: none !important; }
  `;
  ```

- `hide-ads`
  ```js
  if (has('hide-ads')) css += `
    .advertisement, .adsbygoogle, [id^="google_ads"], .ad-container, .promo-banner {
      opacity: 0.3 !important;
      pointer-events: none !important;
    }
  `;
  ```

- `hide-distractions`
  ```js
  if (has('hide-distractions')) css += `
    .sidebar, .widget, .banner, .popup, .modal, .advertisement, .adsbygoogle, [id^="google_ads"], .ad-container, .promo-banner {
      display: none !important;
    }
  `;
  ```

- `simple-layout`
  ```js
  if (has('simple-layout')) css += `
    body { font-size: 1.15rem !important; line-height: 2 !important; }
    p, li { max-width: 60ch !important; letter-spacing: 0.08em !important; margin-bottom: 1.2em !important; }
    button, [role="button"] { font-size: 1.1rem !important; font-weight: bold !important; padding: 12px 24px !important; }
  `;
  ```

- `highlight-headers`
  ```js
  if (has('highlight-headers')) css += `
    h1, h2, h3 { background: #E8F5E9 !important; padding: 8px 12px !important; }
  `;
  ```

- `form-hints`
  ```js
  if (has('form-hints') && (level === 'medium' || level === 'high')) {
    document.querySelectorAll('form').forEach(form => {
      const indicator = document.createElement('div');
      indicator.textContent = `Обов'язкових полів у цій формі: ${required}`;
      form.insertBefore(indicator, form.firstChild);
    });
  }
  ```

- `current-nav`
  ```js
  if (level === 'high' && has('current-nav')) {
    document.querySelectorAll('nav a[href]').forEach(a => {
      if (a.href === window.location.href || a.getAttribute('aria-current')) a.classList.add('insite-current-nav');
    });
  }
  // стиль — у applyCSS: nav a.insite-current-nav { background: #C8E6C9; border-left: 4px solid #2E7D32; ... }
  ```

---

## AI для aria-label: як саме працює код

ARIA-аналізатор працює у два кроки, бо Chrome AI (Prompt API, модель Gemini Nano) доступний сторінкам розширення,
а не контент-скрипту, і сесію на вимогу завантаження моделі можна створити лише одразу після кліку користувача.

### 1. Послідовність (popup → сторінка → popup → сторінка)

`handleAriaAnalyze` у `src/popup/Popup.jsx`:

1. `ARIA_LANG` — контент-скрипт повертає мову сторінки (`<html lang>`).
2. `startSession(lang)` у `src/popup/chromeAi.js` — створює сесію AI, поки ще діє активація від кліку.
3. `ANALYZE_ARIA` — контент-скрипт виконує евристики (`analyzeAria()`); елементи, для яких впевненої мітки
   немає, повертає як `pending` разом із контекстом.
4. `labelElements(session, pending)` — модель підписує до 15 таких елементів (тайм-аут 8 с на кожен).
5. `FINALIZE_ARIA` — контент-скрипт застосовує мітки від AI (`finalizeAria()`); елементи, що лишилися без мітки,
   стають попередженнями.

Усі повідомлення йдуть лише головному фрейму (`frameId: 0`). Модель працює локально — вміст сторінки нікуди не надсилається.

### 2. Евристики (без AI)

`heuristicLabel(element, L)` перевіряє по черзі: `<title>` у SVG, атрибут `title`, `data-tooltip`/`data-label`,
`alt` вкладеного зображення, і нарешті СЛОВА з класів та id самого елемента й вкладених іконок
(`<i class="fa fa-search">`, `<use href="#icon-trash">`). Класи розбиваються на цілі слова
(`iconSignIn` → `icon sign in`), тому `add` більше не знаходиться в `padding`, а `back` — у `background`.

### 3. Мова міток

Мітка ставиться мовою сторінки (українською для `lang="uk"`, інакше англійською): зчитувач екрана читає її тим
самим голосом, що й решту тексту. За документацією Chrome модель підтримує лише en, es, de, fr, ja,
тому на українських сторінках AI не викликається — працює лише словник.

### 4. Запит до AI

Системний промпт вимагає описати ПРИЗНАЧЕННЯ елемента (не вигляд) до 5 слів або відповісти `UNKNOWN`.
Запит містить тег, тип (кнопка/посилання), заголовок секції, текст найближчого батька (але не всієї сторінки),
слова з класів та іконок і `href` посилання.

### 5. Перевірка відповіді

Відповідь моделі — неперевірений текст, тому `cleanLabel()` бере один рядок, прибирає лапки, відкидає `UNKNOWN`,
розмітку (`<`, `>`, `{`, `}`) і текст довший за 60 символів.

### 6. Якщо мітки немає

Заглушок на кшталт `Button` чи `Link` більше немає: зчитувач прочитав би «Button, button», і це гірше, ніж
відсутня мітка. Такий елемент потрапляє в попередження «потрібна ручна мітка».

### 7. Інші перевірки

- неінформативні посилання («Детальніше») — мітка з контекстом, видимий текст на початку (WCAG 2.5.3);
- кілька однакових `nav`/`header`/`footer`/`aside` — `aria-labelledby` на внутрішній заголовок або назва за позицією;
- поля без підпису — `placeholder` або тип поля, плюс попередження «додайте видимий `<label>`»;
- `iframe` без `title` — назва сервісу за доменом;
- SVG: ховаються лише іконки всередині підписаних елементів і маленькі (до 48×48) іконки; SVG з текстом, роллю,
  `<title>`/`<desc>` не чіпаються, а великі SVG без імені (графіки) дають попередження;
- `div`/`span` з `onclick` чи `role="button"` — попередження про перше правило ARIA, мінімальний `tabindex="0"`.

### 8. Скасування

Кожен змінений атрибут має резервну копію `data-aw-orig-*`; «✕» у popup або «Скинути всі зміни» повертають оригінал.
