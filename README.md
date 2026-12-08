# 📘 InSite

> Chrome-розширення для адаптивного рендерингу веб-сторінок за профілями доступності з персоналізованими рекомендаціями.

---

## 👤 Автор

- **ПІБ**: Луговська Вероніка
- **Група**: ФЕІМ-12
- **Керівник**: Ляшкевич Василь, доцент кафедри системного проектування
- **Дата виконання**: [02.12.2026]

---

## 📌 Загальна інформація

- **Тип проєкту**: Розширення Chrome (Manifest V3) та сервер рекомендацій
- **Мова програмування**: JavaScript
- **Фреймворки / Бібліотеки**: React, Vite, @crxjs/vite-plugin, Node.js, firebase-admin (Firestore)

---

## 🧠 Опис функціоналу

- 👁️ Профілі доступності: зорові, слухові, моторні та когнітивні порушення, по три рівні кожен
- 🎛️ Комбінування будь-яких адаптацій з різних профілів і рівнів
- 🌐 Застосування CSS та DOM-змін до активної веб-сторінки з можливістю повного скидання
- 🏷️ Аналіз ARIA: додавання доступних імен елементам (словник та Chrome AI)
- 💡 Персоналізовані поради на основі налаштувань схожих користувачів (k-means, асоціативні правила)
- 🛡️ Відсіювання неправдоподібної телеметрії перед навчанням моделі
- 🔒 Збір анонімної статистики лише за згодою та видалення своїх даних
- 💾 Збереження налаштувань у `chrome.storage.local`, подій — у файлі або Firestore

---

## 🧱 Опис основних класів / файлів

| Клас / Файл | Призначення |
| --- | --- |
| `src/manifest.js` | Опис розширення (Manifest V3) |
| `src/popup/Popup.jsx` | Інтерфейс користувача |
| `src/popup/chromeAi.js` | Підписи елементів за допомогою вбудованої моделі Chrome |
| `src/contentScript/index.js` | Застосування адаптацій на сторінці |
| `src/contentScript/profiles/*.js` | CSS та DOM-зміни кожного профілю |
| `src/contentScript/ariaAnalyzer.js` | Аналіз та виправлення ARIA |
| `src/config/profilesData.js` | Профілі, рівні та налаштування |
| `src/background/index.js` | Service worker: черга телеметрії, запити порад, видалення даних |
| `server/src/index.js` | HTTP API сервера |
| `server/src/store.js` | Сховище подій: файл JSON Lines або Firestore |
| `server/src/ml/model.js`, `kmeans.js`, `recommend.js` | Кластеризація користувачів та поради всередині групи |
| `server/src/ml/cross.js`, `fpgrowth.js`, `apriori.js` | Міжпрофільні поради на асоціативних правилах |
| `server/src/ml/rules.js`, `knnGroup.js` | Методи для порівняння |
| `server/src/ml/trust.js` | Перевірка правдоподібності телеметрії |
| `server/src/synthetic/` | Генератор синтетичних даних за моделлю WCAG 2.1 |
| `server/scripts/` | Навчання, оцінка та порівняння методів |

Детальний опис кожного налаштування: [CHECKBOXES_DESCRIPTION.md](./CHECKBOXES_DESCRIPTION.md).

---

## ▶️ Як запустити проєкт "з нуля"

### 1. Встановлення інструментів

- Node.js v20.10 або новіший + npm
- Google Chrome
- Firebase (Firestore) — необов'язково, без нього дані зберігаються у файлі

### 2. Клонування репозиторію

```bash
git clone https://github.com/VeronikaLuh/InSite.git
cd InSite
```

### 3. Встановлення залежностей

```bash
# Розширення
npm install

# Сервер
cd server
npm install
```

### 4. Створення `.env` файлу (необов'язково)

Файл `server/.env` (приклад — `server/.env.example`):

```
PORT=8787
ADMIN_KEY=your-admin-key
INSITE_API_KEY=
GEMINI_API_KEY=
```

Для зберігання у Firestore додайте:

```
STORE=firestore
FIREBASE_PROJECT_ID=your-project-id
GOOGLE_APPLICATION_CREDENTIALS=./serviceAccount.json
```

Ключ `serviceAccount.json` створюється у Firebase Console (Project settings → Service accounts) і не додається в репозиторій. Правила доступу — у `server/firestore.rules`.

Адреса сервера для розширення задається змінною середовища `VITE_INSITE_API` перед збіркою (за замовчуванням `http://localhost:8787`). Якщо на сервері задано `INSITE_API_KEY`, те саме значення передайте у `VITE_INSITE_KEY`.

### 5. Запуск

```bash
# Сервер (з папки server)
npm start                          # без .env
node --env-file=.env src/index.js  # з .env

# Розширення (з кореня проєкту)
npm run build
```

Після збірки відкрийте `chrome://extensions`, увімкніть **Developer mode**, натисніть **Load unpacked** і виберіть папку `build/`. Для розробки використовуйте `npm run dev`.

### 6. Демонстраційні дані, тести та оцінка методів

Команди виконуються з папки `server`:

```bash
npm test                                      # тести
npm run seed                                  # синтетичні дані у data-synthetic
node scripts/seed.js --combined 8000          # користувачі з кількома профілями у data-combined
npm run train -- data-synthetic               # навчання та перегляд кластерів
npm run evaluate -- data-synthetic            # популярність, k-means, Apriori, kNN
npm run evaluate:cross -- data-combined       # міжпрофільні методи
npm run evaluate:poisoning                    # стійкість до ботів
node scripts/benchmark-mining.js data-combined      # Apriori проти FP-Growth
node scripts/simulate-adaptation.js data-combined   # статичні проти адаптивних профілів
```

Щоб сервер працював на демонстраційних даних, задайте `DATA_DIR=data-synthetic` (PowerShell: `$env:DATA_DIR='data-synthetic'; npm start`).

---

## 🔌 API приклади

Якщо задано `INSITE_API_KEY`, він передається в заголовку `x-api-key`.

### 📊 Телеметрія

**POST /v1/events**

```json
{
  "events": [
    {
      "userId": "demo-user-0001",
      "type": "apply",
      "profile": "visual",
      "level": "low",
      "checkboxes": { "font-size": true }
    }
  ]
}
```

**Response:**

```json
{ "accepted": 1, "rejected": 0 }
```

### 💡 Рекомендації

**POST /v1/recommendations**

```json
{
  "userId": "demo-user-0001",
  "profile": "visual",
  "level": "low",
  "current": { "font-size": true },
  "touched": ["font-size"],
  "state": { "visual_low": { "font-size": true } }
}
```

**Response:**

```json
{
  "items": [
    {
      "recId": "visual_low_line-height",
      "kind": "checkbox",
      "checkboxId": "line-height",
      "action": "enable",
      "share": 1,
      "support": 23,
      "source": "cluster",
      "message": "100% користувачів зі схожим профілем (23) залишають увімкненим «Збільшений міжрядковий інтервал». Увімкнути?",
      "profile": "visual",
      "level": "low"
    }
  ],
  "reason": "ok"
}
```

### 🗑️ Видалення даних

**DELETE /v1/users/:id**

Видаляє всі події користувача та перенавчає модель.

```json
{ "deleted": 1 }
```

### ⚙️ Службові

**GET /v1/health** — стан сервера та звіт про відсіяних користувачів.

**POST /v1/train** — примусове перенавчання (заголовок `x-admin-key`).

---

## 🖱️ Інструкція для користувача

1. **Відкрийте розширення** — натисніть на іконку InSite у Chrome.
2. **Перший запуск** — оберіть, чи ділитися анонімною статистикою:
   - `Погоджуюсь` — вмикає поради від схожих користувачів
   - `Ні, дякую` — розширення працює без збору даних
3. **Оберіть адаптації** — розгорніть потрібні профілі та позначте налаштування:
   - `Усі` — увімкнути всі адаптації рівня
   - `Жодної` — вимкнути всі адаптації рівня
4. **Кнопки дій**:
   - `Застосувати` — змінює активну сторінку
   - `✕ Скинути всі зміни` — повертає сторінку до початкового стану
   - `👍 / 👎` — оцінка зручності після застосування
5. **Поради** — `Застосувати` приймає пораду, `Не зараз` відхиляє її.
6. **AI Аналіз ARIA** — кнопка `Аналізувати сторінку` додає відсутні ARIA-мітки та показує попередження.
7. **Приватність** — `Видалити мої дані` стирає надіслану статистику.

---

## 📷 Приклади / скриншоти

- Головний інтерфейс

  ![Головний інтерфейс](./screenshots/Picture1.png)

- Вибір адаптацій

  ![Вибір адаптацій](./screenshots/Picture2.png)

- Сторінка з режимом високого контрасту

  ![Сторінка з режимом високого контрасту](./screenshots/Picture3.png)

- Результати ARIA-аналізу

  ![Результати ARIA-аналізу](./screenshots/Picture4.png)

---

## 🧪 Проблеми і рішення

| Проблема | Рішення |
| --- | --- |
| Адаптації не застосовуються | Перезавантажте вкладку; на сторінках `chrome://` та в магазині розширень вони не працюють |
| Не з'являються поради | Увімкніть «Ділитися анонімною статистикою», перевірте, що сервер запущений і має достатньо даних |
| Сервер відповідає 401 | Перевірте, що `INSITE_API_KEY` збігається з `VITE_INSITE_KEY` |
| Не підключається Firestore | Перевірте `FIREBASE_PROJECT_ID` та шлях `GOOGLE_APPLICATION_CREDENTIALS` |
| Chrome AI не використовується | Модель недоступна у браузері або не підтримує мову сторінки (зокрема українську); мітки беруться зі словника |

---

## 🧾 Використані джерела / література

- [Документація Chrome Extensions (Manifest V3)](https://developer.chrome.com/docs/extensions)
- [Web Content Accessibility Guidelines (WCAG) 2.1](https://www.w3.org/TR/WCAG21/)
- [WAI-ARIA Authoring Practices](https://www.w3.org/WAI/ARIA/apg/)
- [Документація React](https://react.dev/)
- [Документація Vite](https://vite.dev/)
- [Документація Cloud Firestore](https://firebase.google.com/docs/firestore)
