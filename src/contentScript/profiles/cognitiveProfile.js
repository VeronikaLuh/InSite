import { setAttrWithBackup, stopAutoplay } from '../domUtils';

const VIDEO_HOSTS = ['youtube.com', 'youtube-nocookie.com', 'youtu.be', 'vimeo.com', 'dailymotion.com'];

function handleMedia(media) {
    if (media.dataset.insiteAutoplay) return false;
    media.dataset.insiteAutoplay = 'true';
    stopAutoplay(media);
    return true;
}

function handleIframe(iframe) {
    if (iframe.dataset.insiteAutoplay) return false;
    const src = iframe.getAttribute('src') || '';
    if (!VIDEO_HOSTS.some(h => src.includes(h))) return false;
    iframe.dataset.insiteAutoplay = 'true';
    try {
        const url = new URL(src, window.location.href);
        if (url.searchParams.get('autoplay') === '1') {
            url.searchParams.set('autoplay', '0');
            setAttrWithBackup(iframe, 'src', url.toString());
        }
    } catch {  }
    return true;
}

function addNote(el, text, before = true) {
    if (!el.parentNode) return;
    const note = document.createElement('div');
    note.className = 'insite-media-note';
    note.style.cssText = `
        display: block !important; color: #555 !important; font-style: italic !important;
        background: #FFF9C4 !important; padding: 6px 8px !important;
        border-left: 3px solid #F57F17 !important; margin-bottom: 8px !important;
        font-size: 0.9em !important;
    `;
    note.textContent = text;
    el.parentNode.insertBefore(note, before ? el : el.nextSibling);
}

export const cognitiveProfile = {
    id: 'cognitive',
    name: 'Когнітивні порушення',

    applyCSS: (level, active = null) => {
        const has = (id) => active === null || active.has(id);
        let css = '';

        if (level === 'low') {
            if (has('reduce-motion')) css += `
            * { animation-duration: 0.5s !important; transition-duration: 0.3s !important; }`;
            if (has('readable-font')) css += `
            body { font-family: Arial, Helvetica, sans-serif !important; }`;
            if (has('line-height')) css += `
            body { line-height: 1.7 !important; }
            p { max-width: 65ch !important; }
            h1, h2, h3, h4, h5, h6 { line-height: 1.3 !important; }`;
            return css;
        }

        if (level === 'medium') {
            if (has('no-motion')) css += `
            * {
              animation-duration: 0.01ms !important;
              animation-iteration-count: 1 !important;
              transition-duration: 0.01ms !important;
            }`;
            if (has('readable-font')) css += `
            body {
              font-family: Arial, Helvetica, sans-serif !important;
              font-size: 1.05rem !important;
              line-height: 1.8 !important;
              background: #FDFBF7 !important;
              color: #1A1A1A !important;
            }
            p, li, td {
              letter-spacing: 0.05em !important;
              word-spacing: 0.1em !important;
            }
            a { text-decoration: underline !important; text-underline-offset: 3px !important; }`;
            if (has('hide-ads')) css += `
            .advertisement, .adsbygoogle, [id^="google_ads"], .ad-container, .promo-banner {
              opacity: 0.3 !important;
              pointer-events: none !important;
            }`;
            if (has('form-hints')) css += `
            label {
              font-weight: bold !important;
              display: block !important;
              margin-bottom: 4px !important;
            }`;
            return css;
        }

        if (level === 'high') {
            if (has('no-motion')) css += `
            * { animation: none !important; transition: none !important; }
            [data-aos], [class*="animate"], [class*="fade"] {
              opacity: 1 !important;
              transform: none !important;
              transition: none !important;
            }`;
            if (has('hide-distractions')) css += `
            .sidebar, .widget, .banner, .popup, .modal, .advertisement, .adsbygoogle, [id^="google_ads"], .ad-container, .promo-banner {
              display: none !important;
            }`;
            if (has('simple-layout')) css += `
            body { font-size: 1.15rem !important; line-height: 2 !important; }
            p, li {
              max-width: 60ch !important;
              letter-spacing: 0.08em !important;
              word-spacing: 0.15em !important;
              margin-bottom: 1.2em !important;
            }
            button, [role="button"] {
              font-size: 1.1rem !important;
              font-weight: bold !important;
              padding: 12px 24px !important;
              border-radius: 6px !important;
              border: 2px solid #333 !important;
            }`;
            if (has('current-nav')) css += `
            nav a.insite-current-nav {
              background: #C8E6C9 !important;
              font-weight: bold !important;
              border-left: 4px solid #2E7D32 !important;
              padding-left: 8px !important;
            }`;
            if (has('highlight-headers')) css += `
            h1, h2, h3 {
              background: #E8F5E9 !important;
              padding: 8px 12px !important;
              border-left: 5px solid #2E7D32 !important;
              border-radius: 4px !important;
            }`;
            if (has('form-hints')) css += `
            label { font-weight: bold !important; font-size: 1.05rem !important; margin-bottom: 6px !important; }
            input:invalid, select:invalid {
              border: 3px solid #D32F2F !important;
              background: #FFEBEE !important;
            }`;
            return css;
        }

        return '';
    },

    applyDOM: (level, active = null) => {
        const has = (id) => active === null || active.has(id);

        if (has('stop-autoplay')) {
            document.querySelectorAll('video[autoplay], audio[autoplay]').forEach(media => {
                if (handleMedia(media)) addNote(media, '[Автовідтворення вимкнено для зручності]', false);
            });
            document.querySelectorAll('iframe').forEach(iframe => {
                if (handleIframe(iframe)) addNote(iframe, '📺 [Вбудоване відео — автовідтворення вимкнено]');
            });

            if (!window._insiteAutoplayObserver) {
                window._insiteAutoplayObserver = new MutationObserver((mutations) => {
                    for (const mut of mutations) {
                        for (const node of mut.addedNodes) {
                            if (node.nodeType !== Node.ELEMENT_NODE) continue;
                            for (const el of [node, ...node.querySelectorAll('video, audio, iframe')]) {
                                if (el.tagName === 'VIDEO' || el.tagName === 'AUDIO') handleMedia(el);
                                else if (el.tagName === 'IFRAME') handleIframe(el);
                            }
                        }
                    }
                });
                window._insiteAutoplayObserver.observe(document.body, { childList: true, subtree: true });
            }
        }

        if (has('form-hints') && (level === 'medium' || level === 'high')) {
            document.querySelectorAll('form').forEach(form => {
                if (form.dataset.insiteForm) return;
                form.dataset.insiteForm = 'true';
                const required = form.querySelectorAll('[required]').length;
                if (required > 0) {
                    const indicator = document.createElement('div');
                    indicator.className = 'insite-form-hint';
                    indicator.style.cssText = `
                        background: #E3F2FD !important; border: 1px solid #90CAF9 !important;
                        padding: 8px 12px !important; margin-bottom: 12px !important;
                        border-radius: 4px !important; font-size: 0.95em !important; color: #000 !important;
                    `;
                    indicator.textContent = `Обов'язкових полів у цій формі: ${required}`;
                    form.insertBefore(indicator, form.firstChild);
                }
            });
        }

        if (level === 'high' && has('current-nav')) {
            document.querySelectorAll('nav a[href]').forEach(a => {
                if (a.href === window.location.href || a.getAttribute('aria-current')) {
                    a.classList.add('insite-current-nav');
                }
            });
        }
    }
};
