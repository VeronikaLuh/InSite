import { setAttrWithBackup, addSkipLink } from '../domUtils';

export const visualProfile = {
  id: 'visual',
  name: 'Зорові порушення',

  applyCSS: (level, active = null) => {
    const has = (id) => active === null || active.has(id);

    if (level === 'low') {
      let css = '';
      if (has('underline-links')) css += `
        a { color: #0000CC !important; text-decoration: underline !important; }`;
      if (has('font-size')) css += `
        p, li, td, th, label, input, textarea, div { font-size: 1.1rem !important; }
        h1 { font-size: 2rem !important; }
        h2 { font-size: 1.7rem !important; }
        h3, h4, h5, h6 { font-size: 1.4rem !important; }`;
      if (has('line-height')) css += `
        p, li, td, th, label, input, textarea, div { line-height: 1.6 !important; }`;
      if (has('alt-tag')) css += `
        img:not([alt]), img[data-insite-alt] { outline: 3px solid red !important; }
        img[alt=""] { outline: 3px solid orange !important; }`;
      return css;
    }

    if (level === 'medium') {
      let css = '';
      if (has('high-contrast')) css += `
        body { background: #FFFDE7 !important; color: #000000 !important; }
        p, li, td, th, label, span, h1, h2, h3, h4, h5, h6 { color: #000000 !important; }
        a, a * { color: #0000AA !important; text-decoration: underline !important; font-weight: bold !important; }`;
      if (has('large-text')) css += `
        body { font-family: Arial, sans-serif !important; }
        p, li, td, th, label, div { font-size: 1.25rem !important; line-height: 1.8 !important; letter-spacing: 0.05em !important; }
        p, li, td { max-width: 70ch !important; }
        img { max-width: 100% !important; }`;
      if (has('larger-buttons')) css += `
        button, [role="button"] { min-height: 44px !important; min-width: 44px !important; font-size: 1rem !important; border: 2px solid #000 !important; }
        input, select, textarea { border: 2px solid #333 !important; font-size: 1.1rem !important; }`;
      if (has('focus-ring')) css += `
        *:focus { outline: 3px solid #FF6B00 !important; outline-offset: 2px !important; }`;
      return css;
    }

    if (level === 'high') {
      let css = '';
      if (has('dark-bg')) css += `
        body, html { background: #000000 !important; color: #FFFFFF !important; }
        div, section, article, main, header, footer, nav, aside, ul, ol, li, p, span, h1, h2, h3, h4, h5, h6 {
          background-color: transparent !important;
          background-image: none !important;
          color: #FFFFFF !important;
          border-color: #555555 !important;
          font-family: Arial, Helvetica, sans-serif !important;
          letter-spacing: 0.1em !important;
          word-spacing: 0.2em !important;
          line-height: 2 !important;
        }
        p, li, label, td, div { font-size: 1.3rem !important; }
        h1 { font-size: 2.2rem !important; }
        h2 { font-size: 1.8rem !important; }
        h3, h4 { font-size: 1.5rem !important; }
        button, [role="button"], input[type="submit"], input[type="button"] {
          background: #1A1A1A !important;
          color: #FFFFFF !important;
          border: 3px solid #FFFFFF !important;
          min-height: 48px !important;
          min-width: 48px !important;
          font-weight: bold !important;
        }
        input, select, textarea {
          background: #111111 !important;
          color: #FFFFFF !important;
          border: 2px solid #FFFFFF !important;
        }
        img { filter: contrast(1.2) brightness(0.8) !important; }
        ::selection { background: #FFFF00 !important; color: #000000 !important; }`;
      if (has('yellow-links')) css += `
        a, a *, a span { color: #FFFF00 !important; text-decoration: underline !important; font-weight: bold !important; }
        a:hover, a:focus { color: #00FF00 !important; }`;
      if (has('large-focus')) css += `
        *:focus {
          outline: 4px solid #FFD700 !important;
          outline-offset: 3px !important;
          box-shadow: 0 0 0 6px rgba(255, 215, 0, 0.4) !important;
        }`;
      return css;
    }

    return '';
  },

  applyDOM: (level, active = null) => {
    const has = (id) => active === null || active.has(id);

    if (has('skip-link')) {
      addSkipLink({ background: '#FFD700', color: '#000', text: 'Перейти до основного контенту' });
    }

    if ((level === 'low' && has('alt-tag')) || (level === 'high' && has('fix-alt'))) {
      document.querySelectorAll('img').forEach(img => {
        if (!img.hasAttribute('alt') && !img.dataset.insiteAlt) {
          img.dataset.insiteAlt = 'true';
          setAttrWithBackup(img, 'alt', '[Зображення без опису]');
        }
      });
    }

    if ((level === 'low' && has('alt-tag')) || (level === 'high' && has('fix-alt'))) {
      document.querySelectorAll('a:not([aria-label]):not([aria-labelledby])').forEach(a => {
        if (!a.textContent.trim() && !a.querySelector('img[alt]:not([alt=""])') && !a.dataset.insiteLink) {
          a.dataset.insiteLink = 'true';
          setAttrWithBackup(a, 'aria-label', '[Посилання без тексту]');
        }
      });
    }
  },
};