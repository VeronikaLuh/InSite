import { showVisualNotification, muteMedia, stopAutoplay } from '../domUtils';

function enableCaptionsOnVideo(video) {
    const tryEnable = () => {
        const tracks = Array.from(video.textTracks);
        if (!tracks.length) return;
        const best = tracks.find(t => t.kind === 'captions') ?? tracks.find(t => t.kind === 'subtitles') ?? tracks[0];
        tracks.forEach(t => { t.mode = 'hidden'; });
        best.mode = 'showing';
    };

    tryEnable();
    video.addEventListener('loadedmetadata', tryEnable, { once: true });
    setTimeout(tryEnable, 600);
    setTimeout(tryEnable, 1800);
}

function addModernWarningBadge(video) {
    const parent = video.parentElement;
    if (!parent) return;

    const badge = document.createElement('div');
    
    badge.className = 'insite-warning-badge'; 
    
    badge.style.cssText = `
        position: absolute !important;
        top: 12px !important;
        left: 12px !important;
        background: rgba(20, 20, 25, 0.85) !important;
        color: #FFA726 !important;
        border: 1px solid rgba(255, 167, 38, 0.3) !important;
        padding: 6px 12px !important;
        border-radius: 20px !important;
        font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif !important;
        font-size: 13px !important;
        font-weight: 600 !important;
        display: flex !important;
        align-items: center !important;
        gap: 6px !important;
        z-index: 2147483647 !important;
        pointer-events: none !important;
        box-shadow: 0 4px 12px rgba(0,0,0,0.4) !important;
        backdrop-filter: blur(4px) !important;
    `;
    
    badge.innerHTML = `
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
            <line x1="12" y1="9" x2="12" y2="13"></line>
            <line x1="12" y1="17" x2="12.01" y2="17"></line>
        </svg>
        <span>Немає HTML5 субтитрів</span>
    `;

    if (window.getComputedStyle(parent).position === 'static') {
        parent.style.position = 'relative';
        parent.dataset.insitePos = 'true';
    }
    
    parent.appendChild(badge);
}

function ensureOverlay() {
    let el = document.getElementById('insite-hearing-overlay');
    if (!el) {
        el = document.createElement('div');
        el.id = 'insite-hearing-overlay';
        el.setAttribute('role', 'status');
        el.setAttribute('aria-live', 'polite');
        el.setAttribute('aria-atomic', 'false');
        el.style.cssText =
            'position:fixed!important;bottom:20px!important;right:20px!important;' +
            'max-width:340px!important;z-index:2147483647!important;' +
            'display:flex!important;flex-direction:column!important;gap:8px!important;' +
            'pointer-events:none!important;';
        document.body.appendChild(el);
    }
    return el;
}

function setupLiveRegionObserver() {
    if (window._insiteHearingObserver) return;

    let lastText = '';
    let lastTime = 0;

    function notify(text, type) {
        const now = Date.now();
        if (text === lastText && now - lastTime < 1500) return;
        lastText = text;
        lastTime = now;
        showVisualNotification(` ${text}`, type);
    }

    window._insiteHearingObserver = new MutationObserver((mutations) => {
        for (const mut of mutations) {
            for (const node of mut.addedNodes) {
                if (node.nodeType !== Node.ELEMENT_NODE) continue;

                if (node.id === 'insite-hearing-overlay' || (node.classList && node.classList.contains('insite-ignore-mutation'))) continue;
                if (node.closest && node.closest('#insite-hearing-overlay')) continue;

                const role = node.getAttribute?.('role');
                const live = node.getAttribute?.('aria-live');
                if (role === 'alert' || role === 'status' || live === 'assertive' || live === 'polite') {
                    const text = (node.innerText || node.textContent || '').trim();
                    if (text) notify(text, role === 'alert' ? 'error' : 'info');
                }
            }
            
            if (mut.type === 'childList' || mut.type === 'characterData') {
                const target = mut.target.nodeType === Node.TEXT_NODE ? mut.target.parentElement : mut.target;
                
                if (target && target.closest && target.closest('#insite-hearing-overlay')) continue;
                if (target && target.classList && target.classList.contains('insite-ignore-mutation')) continue;

                const liveEl = target?.closest?.('[aria-live],[role="alert"],[role="status"]');
                if (liveEl) {
                    const text = (liveEl.innerText || liveEl.textContent || '').trim();
                    if (text) notify(text, 'info');
                }
            }
        }
    });

    window._insiteHearingObserver.observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true,
    });
}

// applyDOM викликається для кожного рівня окремо, тому налаштування накопичуються тут
const opts = { badge: false, captions: false, mute: false };

export function resetHearingState() {
    opts.badge = opts.captions = opts.mute = false;
}

const isYouTube = () => window.location.hostname.includes('youtube.com');

function processVideo(video) {
    if (opts.mute) muteMedia(video);
    if (isYouTube()) return;

    const hasTracks = video.querySelectorAll('track').length > 0 || (video.textTracks?.length ?? 0) > 0;
    if (!hasTracks) {
        if (opts.badge && !video.dataset.insiteBadge) {
            video.dataset.insiteBadge = 'true';
            addModernWarningBadge(video);
        }
    } else if (opts.captions && !video.dataset.insiteCaptions) {
        video.dataset.insiteCaptions = 'true';
        enableCaptionsOnVideo(video);
    }
}

export const hearingProfile = {
    id: 'hearing',
    name: 'Слухові порушення',

    applyCSS: (level, active = null) => {
        const has = (id) => active === null || active.has(id);
        let css = '';

        if (has('visual-alerts')) css += `
            video:not([muted]), audio {
                outline: 3px solid #FF6B00 !important;
                outline-offset: 3px !important;
            }
            [role="alert"], [aria-live="assertive"] {
                border: 3px solid #C62828 !important;
                background: #FFEBEE !important;
                color: #000 !important;
                padding: 10px !important;
            }
        `;

        if ((level === 'medium' || level === 'high') && has('aria-live')) css += `
            [aria-live], [role="status"], [role="alert"] {
                border-left: 5px solid #1565C0 !important;
                background: #E3F2FD !important;
                padding: 12px 16px !important;
                color: #000 !important;
            }
        `;

        if (level === 'high' && has('aria-live')) css += `
            [aria-live], [role="status"], [role="alert"] {
                border: 4px solid #1565C0 !important;
                background: #BBDEFB !important;
                padding: 16px !important;
                font-weight: bold !important;
                font-size: 1.15em !important;
                color: #000 !important;
            }
            .visually-hidden, .sr-only, [class*="sr-only"], [class*="visually-hidden"] {
                position: static !important;
                clip: auto !important;
                clip-path: none !important;
                width: auto !important;
                height: auto !important;
                font-weight: 700 !important;
                display: block !important;
                padding: 4px 8px !important;
                background: #E3F2FD !important;
                color: #0D47A1 !important;
                border: 1px dashed #1565C0 !important;
            }
        `;

        return css;
    },

    applyDOM: (level, active = null) => {
        const has = (id) => active === null || active.has(id);
        const mediumPlus = level === 'medium' || level === 'high';

        if (has('mark-video')) opts.badge = true;
        if ((level === 'medium' && has('mark-video')) || (level === 'high' && has('show-captions'))) opts.captions = true;
        if (level === 'high' && has('stop-audio')) opts.mute = true;

        if (mediumPlus && has('visual-alerts')) ensureOverlay();

        if (isYouTube() && mediumPlus && has('mark-video')) {
            const tryClickYT = () => {
                const ccBtn = document.querySelector('.ytp-subtitles-button');
                if (ccBtn && ccBtn.getAttribute('aria-pressed') === 'false') ccBtn.click();
            };
            tryClickYT();
            setTimeout(tryClickYT, 1500);
            setTimeout(tryClickYT, 3000);
        }

        document.querySelectorAll('video').forEach(processVideo);

        if (level === 'medium' && has('stop-audio')) {
            document.querySelectorAll('audio[autoplay], video[autoplay]').forEach(stopAutoplay);
        }

        if (opts.mute) document.querySelectorAll('audio').forEach(muteMedia);

        if (mediumPlus && has('aria-live')) setupLiveRegionObserver();

        if (!window._insiteVideoObserver) {
            window._insiteVideoObserver = new MutationObserver((mutations) => {
                for (const mut of mutations) {
                    for (const node of mut.addedNodes) {
                        if (node.nodeType !== Node.ELEMENT_NODE) continue;
                        if (node.tagName === 'VIDEO') processVideo(node);
                        else if (node.tagName === 'AUDIO' && opts.mute) muteMedia(node);
                        node.querySelectorAll('video').forEach(processVideo);
                        if (opts.mute) node.querySelectorAll('audio').forEach(muteMedia);
                    }
                }
            });
            window._insiteVideoObserver.observe(document.body, { childList: true, subtree: true });
        }
    },
};
