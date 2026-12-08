import { setAttrWithBackup, addSkipLink } from '../domUtils';

export const motorProfile = {
    id: 'motor',
    name: 'Моторні порушення',

    applyCSS: (level, active = null) => {
        const has = (id) => active === null || active.has(id);
        let css = '';

        if (level === 'low') {
            if (has('min-target')) css += `
            button, [role="button"], a, input, select, textarea {
              min-height: 44px !important;
              min-width: 44px !important;
            }`;
            if (has('focus-visible')) css += `
            *:focus {
              outline: 3px solid #1565C0 !important;
              outline-offset: 3px !important;
            }`;
            return css;
        }

        if (level === 'medium') {
            if (has('large-target')) css += `
            button, [role="button"], input[type="submit"], input[type="button"], input[type="reset"] {
              min-height: 48px !important;
              padding: 12px 20px !important;
              margin: 4px !important;
              font-size: 1.05rem !important;
              cursor: pointer !important;
            }
            a {
              padding: 6px 4px !important;
              display: inline-block !important;
              line-height: 1.4 !important;
            }
            input, select, textarea {
              min-height: 48px !important;
              padding: 8px 12px !important;
              font-size: 1rem !important;
            }
            button, [role="button"] { position: relative !important; }
            button::after, [role="button"]::after {
              content: "" !important;
              position: absolute !important;
              inset: -8px !important;
            }`;
            if (has('focus-visible')) css += `
            *:focus {
              outline: 4px solid #0D47A1 !important;
              outline-offset: 4px !important;
              box-shadow: 0 0 0 6px rgba(13, 71, 161, 0.25) !important;
            }`;
            return css;
        }

        if (level === 'high') {
            if (has('xl-target')) css += `
            button, [role="button"], input[type="submit"], input[type="button"], input[type="reset"] {
              min-height: 56px !important;
              padding: 16px 24px !important;
              margin: 8px !important;
              font-size: 1.2rem !important;
              font-weight: bold !important;
              border-radius: 8px !important;
              border: 2px solid currentColor !important;
            }
            a {
              padding: 10px 8px !important;
              line-height: 1.6 !important;
              margin: 2px !important;
            }
            input, select, textarea {
              min-height: 56px !important;
              padding: 12px 16px !important;
              font-size: 1.1rem !important;
              margin: 6px 0 !important;
            }`;
            if (has('focus-visible')) css += `
            *:focus {
              outline: 5px solid #E65100 !important;
              outline-offset: 5px !important;
              box-shadow: 0 0 0 8px rgba(230, 81, 0, 0.35) !important;
            }`;
            if (has('drag-alt')) css += `
            [draggable="true"] {
              border: 3px dashed #E65100 !important;
              background: #FFF3E0 !important;
            }`;
            if (has('big-checkbox')) css += `
            input[type="checkbox"], input[type="radio"] {
              width: 28px !important;
              height: 28px !important;
              margin: 8px !important;
              cursor: pointer !important;
            }`;
            return css;
        }

        return '';
    },

    applyDOM: (level, active = null) => {
        const has = (id) => active === null || active.has(id);

        if (has('skip-link')) {
            addSkipLink({ background: '#0D47A1', color: '#fff', text: 'Перейти до основного контенту (клавіша Enter)' });
        }

        if (has('mouse-focus') && (level === 'medium' || level === 'high')) {
            document.querySelectorAll('[onmouseover], [onmouseenter]').forEach(el => {
                if (!el.hasAttribute('onfocus') && !el.dataset.insiteHover) {
                    el.dataset.insiteHover = 'true';
                    setAttrWithBackup(el, 'onfocus', el.getAttribute('onmouseover') || el.getAttribute('onmouseenter'));
                    setAttrWithBackup(el, 'tabindex', el.getAttribute('tabindex') || '0');
                }
            });
        }

        if (level === 'high' && has('drag-alt')) {
            document.querySelectorAll('[draggable="true"]').forEach(el => {
                if (!el.dataset.insiteDrag) {
                    el.dataset.insiteDrag = 'true';
                    const hint = document.createElement('small');
                    hint.className = 'insite-drag-hint';
                    hint.style.cssText = 'display:block!important; color:#E65100!important; font-size:0.85em!important; font-weight:bold!important; margin-top:4px!important;';
                    hint.textContent = '👆 [Елемент перетягування]';
                    if (el.parentNode) {
                        el.parentNode.insertBefore(hint, el.nextSibling);
                    }
                }
            });
        }
    }
};