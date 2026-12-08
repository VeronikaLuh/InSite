// ARIA додається лише там, де нативного HTML недостатньо; без впевненої мітки показується попередження
const T = {
  uk: {
    close: 'Закрити', delete: 'Видалити', remove: 'Прибрати', edit: 'Редагувати', search: 'Пошук',
    menu: 'Відкрити меню', back: 'Назад', forward: 'Вперед', next: 'Далі', previous: 'Назад',
    submit: 'Надіслати', save: 'Зберегти', cancel: 'Скасувати', print: 'Друкувати', download: 'Завантажити',
    upload: 'Завантажити файл', share: 'Поділитися', like: 'Подобається', favorite: 'Додати в обране',
    bookmark: 'Додати закладку', add: 'Додати', create: 'Створити', settings: 'Налаштування', home: 'Головна сторінка',
    info: 'Інформація', help: 'Довідка', logout: 'Вийти', login: 'Увійти', expand: 'Розгорнути', collapse: 'Згорнути',
    play: 'Відтворити', pause: 'Пауза', stop: 'Зупинити', mute: 'Вимкнути звук', unmute: 'Увімкнути звук',
    fullscreen: 'На весь екран', zoomIn: 'Збільшити', zoomOut: 'Зменшити', refresh: 'Оновити', filter: 'Фільтр',
    sort: 'Сортувати', send: 'Надіслати', reply: 'Відповісти', copy: 'Копіювати', more: 'Більше дій',
    cart: 'Кошик', wishlist: 'Список бажань', profile: 'Профіль', notifications: 'Сповіщення',
    about: 'про', mainNav: 'Основна навігація', secondNav: 'Додаткова навігація', footerNav: 'Навігація у підвалі',
    pageHeader: 'Шапка сторінки', sectionHeader: 'Шапка розділу', header: 'Шапка',
    pageFooter: 'Підвал сторінки', sectionFooter: 'Підвал розділу', footer: 'Підвал',
    sidebar: 'Бічна панель', related: 'Пов\'язаний вміст', aside: 'Додатковий вміст',
    email: 'Електронна пошта', password: 'Пароль', tel: 'Номер телефону', url: 'Вебадреса', number: 'Число',
    date: 'Дата', time: 'Час', month: 'Місяць', week: 'Тиждень', range: 'Повзунок', color: 'Колір',
    text: 'Текстове поле', checkbox: 'Прапорець', radio: 'Перемикач', select: 'Список вибору', textarea: 'Багаторядкове поле',
    input: 'Поле введення', frame: 'Вбудований фрейм', video: 'відео', map: 'карта',
  },
  en: {
    close: 'Close', delete: 'Delete', remove: 'Remove', edit: 'Edit', search: 'Search',
    menu: 'Open menu', back: 'Go back', forward: 'Go forward', next: 'Next', previous: 'Previous',
    submit: 'Submit', save: 'Save', cancel: 'Cancel', print: 'Print', download: 'Download',
    upload: 'Upload file', share: 'Share', like: 'Like', favorite: 'Add to favourites',
    bookmark: 'Bookmark', add: 'Add', create: 'Create', settings: 'Settings', home: 'Home page',
    info: 'Information', help: 'Help', logout: 'Log out', login: 'Log in', expand: 'Expand', collapse: 'Collapse',
    play: 'Play', pause: 'Pause', stop: 'Stop', mute: 'Mute', unmute: 'Unmute',
    fullscreen: 'Full screen', zoomIn: 'Zoom in', zoomOut: 'Zoom out', refresh: 'Refresh', filter: 'Filter',
    sort: 'Sort', send: 'Send', reply: 'Reply', copy: 'Copy', more: 'More options',
    cart: 'Shopping cart', wishlist: 'Wish list', profile: 'Profile', notifications: 'Notifications',
    about: 'about', mainNav: 'Main navigation', secondNav: 'Secondary navigation', footerNav: 'Footer navigation',
    pageHeader: 'Page header', sectionHeader: 'Section header', header: 'Header',
    pageFooter: 'Page footer', sectionFooter: 'Section footer', footer: 'Footer',
    sidebar: 'Sidebar', related: 'Related content', aside: 'Supplementary content',
    email: 'Email address', password: 'Password', tel: 'Phone number', url: 'Web address', number: 'Number',
    date: 'Date', time: 'Time', month: 'Month', week: 'Week', range: 'Range', color: 'Colour',
    text: 'Text field', checkbox: 'Checkbox', radio: 'Radio button', select: 'Select', textarea: 'Text area',
    input: 'Input field', frame: 'Embedded frame', video: 'video', map: 'Map',
  },
};

// Порівнюються цілі слова, а не підрядки ('add' не має збігатися з 'padding')
const WORDS = {
  close: 'close', dismiss: 'close', delete: 'delete', trash: 'delete', remove: 'remove',
  edit: 'edit', pencil: 'edit', modify: 'edit', search: 'search', magnifier: 'search', find: 'search',
  menu: 'menu', hamburger: 'menu', burger: 'menu', bars: 'menu', back: 'back', forward: 'forward',
  next: 'next', prev: 'previous', previous: 'previous', submit: 'submit', save: 'save', cancel: 'cancel',
  print: 'print', download: 'download', upload: 'upload', share: 'share', like: 'like', heart: 'favorite',
  favorite: 'favorite', favourite: 'favorite', bookmark: 'bookmark', add: 'add', plus: 'add', create: 'create',
  settings: 'settings', gear: 'settings', cog: 'settings', config: 'settings', home: 'home', info: 'info',
  help: 'help', logout: 'logout', 'log-out': 'logout', 'sign-out': 'logout', signout: 'logout',
  login: 'login', 'log-in': 'login', 'sign-in': 'login', signin: 'login', expand: 'expand', collapse: 'collapse',
  play: 'play', pause: 'pause', stop: 'stop', mute: 'mute', unmute: 'unmute', fullscreen: 'fullscreen',
  'zoom-in': 'zoomIn', 'zoom-out': 'zoomOut', refresh: 'refresh', reload: 'refresh', filter: 'filter',
  sort: 'sort', send: 'send', reply: 'reply', copy: 'copy', more: 'more', ellipsis: 'more', kebab: 'more',
  cart: 'cart', basket: 'cart', wishlist: 'wishlist', profile: 'profile', user: 'profile', account: 'profile',
  avatar: 'profile', notification: 'notifications', notifications: 'notifications', bell: 'notifications',
}

const DIRECTION = { left: 'previous', right: 'next' }

const AMBIGUOUS_LINK_TEXTS = new Set([
  'click here', 'here', 'read more', 'more', 'learn more',
  'details', 'link', 'this link', 'continue', 'click', 'go',
  'more info', 'info', 'see more', 'view more', 'show more',
  'дізнатися більше', 'читати далі', 'детальніше', 'далі', 'тут',
  'натисніть тут', 'перейти', 'більше', 'ще', 'подробиці',
]);

let pending = new Map();
let lastResult = null;

function pageLang() {
  const raw = (document.documentElement.lang || document.body?.lang || '').toLowerCase();
  return raw.split(/[-_]/)[0] || '';
}
const labelLang = lang => (lang === 'uk' ? 'uk' : 'en');

function words(str) {
  return String(str || '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function tokensOf(element) {
  const parts = [element.className?.baseVal ?? element.className, element.id];
  element.querySelectorAll('i, span, svg, use, img').forEach(child => {
    parts.push(child.className?.baseVal ?? child.className);
    const href = child.getAttribute('href') || child.getAttribute('xlink:href');
    if (href) parts.push(href.split('#').pop());
    if (child.tagName === 'IMG') parts.push(child.getAttribute('src')?.split('/').pop()?.split('.')[0]);
  });
  return words(parts.join(' '));
}

function dictionaryKey(tokens) {
  for (let i = 0; i < tokens.length - 1; i++) {
    const k = WORDS[`${tokens[i]}-${tokens[i + 1]}`];
    if (k) return k;
  }
  for (const t of tokens) if (WORDS[t]) return WORDS[t];
  if (tokens.some(t => t === 'arrow' || t === 'chevron' || t === 'caret')) {
    for (const t of tokens) if (DIRECTION[t]) return DIRECTION[t];
  }
  return null;
}

function heuristicLabel(element, L) {
  const svgTitle = element.querySelector('svg title');
  if (svgTitle?.textContent.trim()) return svgTitle.textContent.trim();
  if (element.title?.trim()) return element.title.trim();
  const d = element.dataset;
  const dataHint = d.tooltip ?? d.title ?? d.label ?? d.ariaLabel ?? d.hint ?? null;
  if (dataHint?.trim()) return dataHint.trim();
  const iconImg = element.querySelector('img[alt]:not([alt=""])');
  if (iconImg) return iconImg.alt.trim();
  const key = dictionaryKey(tokensOf(element));
  return key ? L[key] : null;
}

function getContext(element) {
  const parts = [];
  const section = element.closest('section, article, nav, header, main, aside, form, li, td, dialog');
  const heading = section?.querySelector('h1, h2, h3, h4, h5, h6');
  if (heading?.textContent.trim()) parts.push(`Heading: "${heading.textContent.trim().substring(0, 60)}"`);
  const parent = element.parentElement;
  if (parent && !parent.matches('body, html, main')) {
    const parentText = (parent.innerText ?? parent.textContent ?? '').replace(/\s+/g, ' ').trim().substring(0, 120);
    if (parentText) parts.push(`Near text: "${parentText}"`);
  }
  const tokens = tokensOf(element).slice(0, 12).join(' ');
  if (tokens) parts.push(`Class and icon words: ${tokens}`);
  if (element.getAttribute('href')) parts.push(`Link target: ${element.getAttribute('href').substring(0, 80)}`);
  return parts.join('; ') || 'No context';
}

function isVisible(el) {
  if (!el.getBoundingClientRect) return false;
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return false;
  const s = window.getComputedStyle(el);
  return s.display !== 'none' && s.visibility !== 'hidden' && s.opacity !== '0' &&
    !el.closest('[hidden]') && el.getAttribute('aria-hidden') !== 'true';
}

function alreadyHasAccessibleName(el) {
  return !!(el.getAttribute('aria-labelledby') || el.getAttribute('aria-label')?.trim() ||
    el.getAttribute('title')?.trim() || el.getAttribute('alt')?.trim());
}

const describe = el => (el.id ? `#${el.id}` : `${el.tagName.toLowerCase()}${el.classList.length ? '.' + [...el.classList].slice(0, 2).join('.') : ''}`);

function applyAttr(el, attr, value) {
  const backupKey = `data-aw-orig-${attr}`;
  if (!el.hasAttribute(backupKey)) {
    el.setAttribute(backupKey, el.hasAttribute(attr) ? el.getAttribute(attr) : '\x00none');
  }
  el.setAttribute(attr, value);
  el.setAttribute('data-insite-aria-fixed', 'true');
}

export function removeAriaFixes() {
  pending = new Map();
  lastResult = null;
  document.querySelectorAll('[data-insite-aria-fixed]').forEach(el => {
    for (const attr of Array.from(el.attributes)) {
      if (!attr.name.startsWith('data-aw-orig-')) continue;
      const originalAttr = attr.name.slice('data-aw-orig-'.length);
      if (attr.value === '\x00none') el.removeAttribute(originalAttr);
      else el.setAttribute(originalAttr, attr.value);
      el.removeAttribute(attr.name);
    }
    el.removeAttribute('data-insite-aria-fixed');
  });
}

export function getPageLang() {
  const lang = pageLang();
  return { lang, labelLang: labelLang(lang) };
}

export function analyzeAria() {
  removeAriaFixes();
  const lang = pageLang();
  const L = T[labelLang(lang)];
  const result = { fixed: [], warnings: [], pending: [], lang, labelLang: labelLang(lang) };

  const needsLabel = (el, kind) => {
    const id = String(pending.size + 1);
    pending.set(id, { el, kind });
    result.pending.push({ id, kind, tag: el.tagName.toLowerCase(), context: getContext(el) });
  };

  checkIconOnlyButtons(result, L, needsLabel);
  checkEmptyLinks(result, L, needsLabel);
  checkAmbiguousLinks(result, L);
  checkMultipleLandmarks(result, L);
  checkUnlabeledInputs(result, L);
  checkIframes(result, L);
  checkSvgs(result);
  checkCustomInteractiveElements(result, L, needsLabel);

  lastResult = result;
  return result;
}

export function finalizeAria(labels = {}, ai = {}) {
  const result = lastResult ?? { fixed: [], warnings: [], lang: pageLang() };
  let aiLabeled = 0;
  for (const [id, { el, kind }] of pending) {
    const label = typeof labels[id] === 'string' ? labels[id] : null;
    if (label) {
      applyAttr(el, 'aria-label', label);
      aiLabeled++;
      result.fixed.push({ type: `ai-${kind}`, description: `<${el.tagName.toLowerCase()}> без доступного імені → aria-label="${label}" (Chrome AI)`, selector: describe(el) });
    } else {
      result.warnings.push({
        type: 'no-accessible-name',
        description: `<${el.tagName.toLowerCase()}> ${describe(el)} без доступного імені — призначення визначити не вдалося, потрібна ручна мітка`,
        selector: describe(el),
      });
    }
  }
  pending = new Map();
  const { pending: _omit, ...rest } = result;
  return { ...rest, aiUsed: aiLabeled > 0, aiLabeled, aiStatus: ai.status ?? null };
}

function checkIconOnlyButtons(result, L, needsLabel) {
  const buttons = document.querySelectorAll('button:not([aria-label]):not([aria-labelledby])');
  for (const btn of buttons) {
    if (!isVisible(btn) || btn.hasAttribute('data-insite-aria-fixed')) continue;
    if (btn.textContent?.trim() || btn.title?.trim()) continue;
    const label = heuristicLabel(btn, L);
    if (!label) { needsLabel(btn, 'button'); continue; }
    applyAttr(btn, 'aria-label', label);
    result.fixed.push({ type: 'icon-button', description: `<button> без видимого тексту → aria-label="${label}"`, selector: describe(btn) });
  }
}

function checkEmptyLinks(result, L, needsLabel) {
  const links = document.querySelectorAll('a[href]:not([aria-label]):not([aria-labelledby])');
  for (const link of links) {
    if (!isVisible(link) || link.hasAttribute('data-insite-aria-fixed')) continue;
    if (link.textContent?.trim() || link.title?.trim()) continue;
    if (link.querySelector('img[alt]:not([alt=""])')) continue;
    const label = heuristicLabel(link, L);
    if (!label) { needsLabel(link, 'link'); continue; }
    applyAttr(link, 'aria-label', label);
    result.fixed.push({ type: 'empty-link', description: `<a> без тексту → aria-label="${label}"`, selector: describe(link) });
  }
}

function checkAmbiguousLinks(result, L) {
  const links = document.querySelectorAll('a[href]:not([aria-label]):not([aria-labelledby])');
  links.forEach(link => {
    if (!isVisible(link) || link.hasAttribute('data-insite-aria-fixed')) return;
    const text = link.textContent?.trim().toLowerCase();
    if (!text || !AMBIGUOUS_LINK_TEXTS.has(text)) return;
    const own = link.textContent.trim();
    const container = link.closest('p, li, td, dd, figcaption');
    const contextText = container?.textContent?.replace(link.textContent ?? '', '').trim().substring(0, 80);
    const nearHeading = link.closest('section, article')?.querySelector('h1, h2, h3, h4')?.textContent?.trim().substring(0, 60);
    if (!contextText && !nearHeading) {
      result.warnings.push({ type: 'ambiguous-link', description: `Посилання «${own}» без контексту — замініть текст на описовий`, selector: describe(link) });
      return;
    }
    // видимий текст лишається на початку мітки (WCAG 2.5.3)
    const label = contextText ? `${own} — ${contextText}` : `${own} ${L.about}: ${nearHeading}`;
    applyAttr(link, 'aria-label', label);
    result.fixed.push({ type: 'ambiguous-link', description: `<a> з нечітким текстом "${own}" → aria-label з контекстом`, selector: describe(link) });
  });
}

function checkMultipleLandmarks(result, L) {
  const FALLBACKS = {
    nav: [L.mainNav, L.secondNav, L.footerNav],
    header: [L.pageHeader, L.sectionHeader, L.header],
    footer: [L.pageFooter, L.sectionFooter, L.footer],
    aside: [L.sidebar, L.related, L.aside],
  };
  for (const [tag, fallbacks] of Object.entries(FALLBACKS)) {
    const elements = Array.from(document.querySelectorAll(`${tag}:not([aria-label]):not([aria-labelledby])`)).filter(isVisible);
    if (elements.length < 2) continue;
    elements.forEach((el, index) => {
      if (el.hasAttribute('data-insite-aria-fixed')) return;
      const innerHeading = el.querySelector('h1, h2, h3, h4, h5, h6');
      if (innerHeading?.textContent.trim()) {
        if (!innerHeading.id) applyAttr(innerHeading, 'id', `insite-heading-${index}-${Math.random().toString(36).slice(2, 8)}`);
        applyAttr(el, 'aria-labelledby', innerHeading.id);
        result.fixed.push({ type: 'landmark-label', description: `<${tag}> #${index + 1} → aria-labelledby на внутрішній заголовок`, selector: tag });
        return;
      }
      const label = fallbacks[Math.min(index, fallbacks.length - 1)];
      applyAttr(el, 'aria-label', label);
      result.fixed.push({ type: 'landmark-label', description: `<${tag}> #${index + 1} серед кількох → aria-label="${label}"`, selector: tag });
    });
  }
}

function checkUnlabeledInputs(result, L) {
  const EXCLUDED = new Set(['hidden', 'submit', 'button', 'reset', 'image']);
  document.querySelectorAll('input, select, textarea').forEach(input => {
    if (!isVisible(input) || input.hasAttribute('data-insite-aria-fixed')) return;
    const type = (input.getAttribute('type') ?? input.tagName.toLowerCase()).toLowerCase();
    if (EXCLUDED.has(type)) return;
    if (input.id && document.querySelector(`label[for="${CSS.escape(input.id)}"]`)) return;
    if (input.closest('label') || alreadyHasAccessibleName(input)) return;

    const placeholder = input.getAttribute('placeholder')?.trim();
    const label = placeholder || L[type] || L.input;
    applyAttr(input, 'aria-label', label);
    result.fixed.push({ type: 'unlabeled-input', description: `<${input.tagName.toLowerCase()}> без підпису → aria-label="${label}"`, selector: describe(input) });
    if (!placeholder) {
      result.warnings.push({ type: 'unlabeled-input', description: `Поле ${describe(input)} отримало лише загальну мітку «${label}» — додайте видимий <label>`, selector: describe(input) });
    }
  });
}

function checkIframes(result, L) {
  document.querySelectorAll('iframe:not([title]):not([aria-label]):not([aria-labelledby])').forEach((iframe, index) => {
    if (!isVisible(iframe) || iframe.hasAttribute('data-insite-aria-fixed')) return;
    let label = L.frame;
    try {
      const u = new URL(iframe.src, location.href);
      const host = u.hostname;
      if (/(^|\.)youtube(-nocookie)?\.com$|(^|\.)youtu\.be$/.test(host)) label = `YouTube ${L.video}`;
      else if (/(^|\.)vimeo\.com$/.test(host)) label = `Vimeo ${L.video}`;
      else if (host.startsWith('maps.google.') || (/(^|\.)google\./.test(host) && u.pathname.startsWith('/maps'))) label = `Google ${L.map}`;
      else if (/(^|\.)facebook\.com$/.test(host)) label = 'Facebook';
      else if (/(^|\.)(twitter|x)\.com$/.test(host)) label = 'X (Twitter)';
      else if (/(^|\.)instagram\.com$/.test(host)) label = 'Instagram';
      else if (/(^|\.)tiktok\.com$/.test(host)) label = 'TikTok';
      else if (/(^|\.)spotify\.com$/.test(host)) label = 'Spotify';
    } catch {  }
    applyAttr(iframe, 'title', label);
    result.fixed.push({ type: 'iframe-title', description: `<iframe> без title → title="${label}"`, selector: `iframe (${index + 1})` });
  });
}

// Великі SVG без імені (графіки, схеми) не ховаються, а потрапляють у попередження
const ICON_MAX = 48;
function checkSvgs(result) {
  document.querySelectorAll('svg:not([aria-label]):not([aria-labelledby]):not([aria-hidden]):not([role])').forEach(svg => {
    if (svg.hasAttribute('data-insite-aria-fixed') || svg.closest('[aria-hidden="true"]')) return;
    if (svg.querySelector('title, desc, text')) return;
    const parent = svg.closest('[aria-label], [aria-labelledby], button, a, label');
    const parentNamed = !!parent && (!!parent.textContent.trim() || alreadyHasAccessibleName(parent));
    const rect = svg.getBoundingClientRect();
    const small = rect.width <= ICON_MAX && rect.height <= ICON_MAX;
    if (parentNamed || small) {
      applyAttr(svg, 'aria-hidden', 'true');
      applyAttr(svg, 'focusable', 'false');
      result.fixed.push({
        type: 'decorative-svg',
        description: parentNamed ? 'Іконка <svg> у підписаному елементі → aria-hidden="true"' : 'Маленька іконка <svg> без імені → aria-hidden="true"',
        selector: 'svg',
      });
    } else if (isVisible(svg)) {
      result.warnings.push({
        type: 'unnamed-svg',
        description: `Велике <svg> (${Math.round(rect.width)}×${Math.round(rect.height)}) без доступного імені — якщо це графік чи схема, додайте role="img" і aria-label`,
        selector: 'svg',
      });
    }
  });
}

function checkCustomInteractiveElements(result, L, needsLabel) {
  document.querySelectorAll('div[onclick], span[onclick], li[onclick], div[role="button"], span[role="button"]').forEach(el => {
    if (!isVisible(el) || el.hasAttribute('data-insite-aria-fixed')) return;
    const tag = el.tagName.toLowerCase();
    const role = el.getAttribute('role') ?? '';
    result.warnings.push({
      type: 'first-rule-violation',
      description: `<${tag}${role ? ` role="${role}"` : ''}> використовується як інтерактивний елемент. ` +
        'Замініть на нативний <button> або <a> — це дасть клавіатурну поведінку та оголошення без жодного ARIA.',
      selector: describe(el),
    });
    if (role !== 'button') return;
    if (!el.hasAttribute('tabindex')) {
      applyAttr(el, 'tabindex', '0');
      result.fixed.push({ type: 'custom-interactive-patch', description: `<${tag} role="button"> → tabindex="0" (мінімальне виправлення; замініть на <button>)`, selector: describe(el) });
    }
    if (!alreadyHasAccessibleName(el) && !el.textContent?.trim()) {
      const label = heuristicLabel(el, L);
      if (!label) { needsLabel(el, 'button'); return; }
      applyAttr(el, 'aria-label', label);
      result.fixed.push({ type: 'icon-button', description: `<${tag} role="button"> без тексту → aria-label="${label}"`, selector: describe(el) });
    }
  });
}
