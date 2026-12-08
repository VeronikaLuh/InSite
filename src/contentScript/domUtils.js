const STYLE_ID = 'insite-styles';

export function injectStyles(css) {
  removeStyles();
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = css;
  document.head.appendChild(style);
}

export function removeStyles() {
  const existing = document.getElementById(STYLE_ID);
  if (existing) existing.remove();
}

// Префікс відрізняється від ARIA-аналізатора, щоб скидання профілів не зачіпало ARIA-виправлення
const BACKUP_PREFIX = 'data-insite-orig-';
const NONE = '\x00none';
const backedUp = new Set();

function backup(el, attr) {
  const backupKey = BACKUP_PREFIX + attr;
  if (!el.hasAttribute(backupKey)) {
    el.setAttribute(backupKey, el.hasAttribute(attr) ? el.getAttribute(attr) : NONE);
  }
  backedUp.add(el);
}

export function setAttrWithBackup(el, attr, value) {
  backup(el, attr);
  el.setAttribute(attr, value);
}

export function removeAttrWithBackup(el, attr) {
  if (!el.hasAttribute(attr)) return;
  backup(el, attr);
  el.removeAttribute(attr);
}

function restoreBackupAttributes() {
  backedUp.forEach(el => {
    Array.from(el.attributes).forEach(attr => {
      if (!attr.name.startsWith(BACKUP_PREFIX)) return;
      const originalAttr = attr.name.slice(BACKUP_PREFIX.length);
      if (attr.value === NONE) el.removeAttribute(originalAttr);
      else el.setAttribute(originalAttr, attr.value);
      el.removeAttribute(attr.name);
    });
  });
  backedUp.clear();
}

export function muteMedia(media) {
  if (media.muted) return;
  media.muted = true;
  media.dataset.insiteMuted = '1';
}

export function stopAutoplay(media) {
  media.pause();
  removeAttrWithBackup(media, 'autoplay');
}

export function addSkipLink({ background, color, text }) {
  if (document.querySelector('.insite-skip-link')) return;
  const skip = document.createElement('a');
  skip.href = '#';
  skip.className = 'insite-skip-link';
  skip.textContent = text;
  skip.style.cssText = `
    position: fixed !important; top: -100px !important; left: 10px !important;
    background: ${background} !important; color: ${color} !important; padding: 12px 20px !important;
    font-size: 1.1rem !important; font-weight: bold !important;
    z-index: 2147483647 !important; border-radius: 4px !important;
    text-decoration: none !important; transition: top 0.2s !important;
  `;
  skip.addEventListener('focus', () => { skip.style.setProperty('top', '10px', 'important'); });
  skip.addEventListener('blur', () => { skip.style.setProperty('top', '-100px', 'important'); });
  skip.addEventListener('click', (e) => {
    e.preventDefault();
    const target = document.querySelector('main, [role="main"], #main, #content, article');
    if (!target) return;
    if (!target.hasAttribute('tabindex')) setAttrWithBackup(target, 'tabindex', '-1');
    target.focus();
    target.scrollIntoView({ block: 'start' });
  });
  document.body.insertBefore(skip, document.body.firstChild);
}

// Кожна адаптація має власну мітку, щоб профілі не пропускали елементи один одного
const TAGS = ['tagged', 'badge', 'captions', 'muted', 'autoplay', 'form', 'hover', 'drag', 'alt', 'link', 'pos'];

export function removeOverlay() {
  document.querySelectorAll(`
    #insite-hearing-overlay,
    .insite-skip-link,
    .insite-warning-badge,
    .insite-form-hint,
    .insite-media-note,
    .insite-drag-hint,
    .insite-ignore-mutation
  `).forEach(el => el.remove());

  restoreBackupAttributes();

  for (const name of ['_insiteHearingObserver', '_insiteAutoplayObserver', '_insiteVideoObserver']) {
    if (window[name]) { window[name].disconnect(); window[name] = null; }
  }

  document.querySelectorAll('[data-insite-muted]').forEach(el => { el.muted = false; });
  document.querySelectorAll('[data-insite-pos]').forEach(el => { el.style.position = ''; });
  document.querySelectorAll('.insite-current-nav').forEach(el => el.classList.remove('insite-current-nav'));
  const attrs = TAGS.map(t => `data-insite-${t}`);
  document.querySelectorAll(attrs.map(a => `[${a}]`).join(',')).forEach(el => {
    attrs.forEach(a => el.removeAttribute(a));
  });
}

export function showVisualNotification(message, type = 'info') {
  let overlay = document.getElementById('insite-hearing-overlay');
  
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'insite-hearing-overlay';
    overlay.className = 'insite-ignore-mutation';
    overlay.style.cssText = `
      position: fixed !important; bottom: 20px !important; right: 20px !important;
      max-width: 340px !important; z-index: 2147483647 !important;
      display: flex !important; flex-direction: column !important; gap: 8px !important;
      pointer-events: none !important;
    `;
    document.body.appendChild(overlay);
  }
  
  const colors = { info: '#1565C0', warning: '#E65100', error: '#C62828', success: '#2E7D32' };
  const notification = document.createElement('div');
  
  notification.className = 'insite-ignore-mutation'; 
  
  notification.style.cssText = `
    background: ${colors[type] || colors.info} !important;
    color: #fff !important; padding: 12px 16px !important;
    border-radius: 8px !important; margin-top: 8px !important;
    font-size: 1rem !important; font-weight: bold !important;
    box-shadow: 0 4px 12px rgba(0,0,0,0.3) !important;
    pointer-events: auto !important;
  `;
  notification.textContent = message;
  
  overlay.appendChild(notification);
  
  setTimeout(() => notification.remove(), 5000);
}