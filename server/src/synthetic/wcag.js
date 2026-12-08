// Критерії та рівні взяті з WCAG 2.1; теги потреб, персони й ймовірності є припущеннями моделі
export const BASE_KEEP = { A: 0.92, AA: 0.85, AAA: 0.6 }
export const IRRELEVANT_KEEP = 0.15
export const LEVEL_UP = 0.3

export const SETTINGS = {
  'visual.font-size':      { sc: '1.4.4 Resize Text',                    level: 'AA',  needs: ['magnify'] },
  'visual.line-height':    { sc: '1.4.12 Text Spacing',                  level: 'AA',  needs: ['magnify', 'reading'] },
  'visual.underline-links':{ sc: '1.4.1 Use of Color',                   level: 'A',   needs: ['contrast'] },
  'visual.alt-tag':        { sc: '1.1.1 Non-text Content',               level: 'A',   needs: ['images'] },
  'visual.skip-link':      { sc: '2.4.1 Bypass Blocks',                  level: 'A',   needs: ['nav'] },
  'visual.high-contrast':  { sc: '1.4.6 Contrast (Enhanced)',            level: 'AAA', needs: ['contrast'] },
  'visual.large-text':     { sc: '1.4.4 Resize Text',                    level: 'AA',  needs: ['magnify', 'reading'] },
  'visual.larger-buttons': { sc: '2.5.5 Target Size',                    level: 'AAA', needs: ['magnify', 'target'] },
  'visual.focus-ring':     { sc: '2.4.7 Focus Visible',                  level: 'AA',  needs: ['focus'] },
  'visual.dark-bg':        { sc: '1.4.6 Contrast (Enhanced)',            level: 'AAA', needs: ['contrast'] },
  'visual.yellow-links':   { sc: '1.4.3 Contrast (Minimum)',             level: 'AA',  needs: ['contrast'] },
  'visual.large-focus':    { sc: '2.4.7 Focus Visible',                  level: 'AA',  needs: ['focus'] },
  'visual.fix-alt':        { sc: '1.1.1 Non-text Content',               level: 'A',   needs: ['images'] },
  'hearing.mark-video':    { sc: '1.2.2 Captions (Prerecorded)',         level: 'A',   needs: ['captions'] },
  'hearing.visual-alerts': { sc: '1.3.3 Sensory Characteristics',        level: 'A',   needs: ['alerts'] },
  'hearing.aria-live':     { sc: '4.1.3 Status Messages',                level: 'AA',  needs: ['live'] },
  'hearing.stop-audio':    { sc: '1.4.2 Audio Control',                  level: 'A',   needs: ['audio'] },
  'hearing.show-captions': { sc: '1.2.2 Captions (Prerecorded)',         level: 'A',   needs: ['captions'] },
  'motor.min-target':      { sc: '2.5.5 Target Size',                    level: 'AAA', needs: ['target'] },
  'motor.focus-visible':   { sc: '2.4.7 Focus Visible',                  level: 'AA',  needs: ['focus'] },
  'motor.skip-link':       { sc: '2.4.1 Bypass Blocks',                  level: 'A',   needs: ['nav'] },
  'motor.large-target':    { sc: '2.5.5 Target Size',                    level: 'AAA', needs: ['target'] },
  'motor.mouse-focus':     { sc: '2.1.1 Keyboard',                       level: 'A',   needs: ['keyboard'] },
  'motor.xl-target':       { sc: '2.5.5 Target Size',                    level: 'AAA', needs: ['target'] },
  'motor.drag-alt':        { sc: '2.5.1 Pointer Gestures',               level: 'A',   needs: ['gesture'] },
  'motor.big-checkbox':    { sc: '2.5.5 Target Size',                    level: 'AAA', needs: ['target'] },
  'cognitive.reduce-motion':      { sc: '2.2.2 Pause, Stop, Hide',       level: 'A',   needs: ['motion'] },
  'cognitive.readable-font':      { sc: '1.4.12 Text Spacing',           level: 'AA',  needs: ['reading'] },
  'cognitive.line-height':        { sc: '1.4.12 Text Spacing',           level: 'AA',  needs: ['reading'] },
  'cognitive.stop-autoplay':      { sc: '1.4.2 Audio Control',           level: 'A',   needs: ['motion', 'audio'] },
  'cognitive.no-motion':          { sc: '2.3.3 Animation from Interactions', level: 'AAA', needs: ['motion'] },
  'cognitive.hide-ads':           { sc: '2.2.2 Pause, Stop, Hide',       level: 'A',   needs: ['distraction'] },
  'cognitive.form-hints':         { sc: '3.3.2 Labels or Instructions',  level: 'A',   needs: ['forms'] },
  'cognitive.simple-layout':      { sc: '1.4.10 Reflow',                 level: 'AA',  needs: ['structure'] },
  'cognitive.hide-distractions':  { sc: '2.2.2 Pause, Stop, Hide',       level: 'A',   needs: ['distraction'] },
  'cognitive.highlight-headers':  { sc: '2.4.6 Headings and Labels',     level: 'AA',  needs: ['structure'] },
  'cognitive.current-nav':        { sc: '2.4.8 Location',                level: 'AAA', needs: ['nav'] },
}

export const PERSONAS = {
  visual: [
    { id: 'low-vision',         label: 'Слабкозорі (збільшення)',            weight: 0.40, needs: ['magnify', 'focus', 'images'], progressive: true },
    { id: 'contrast-sensitive', label: 'Чутливі до контрасту/світла',        weight: 0.30, needs: ['contrast', 'focus'],          progressive: false },
    { id: 'screen-reader',      label: 'Користувачі зчитувача екрана',       weight: 0.30, needs: ['images', 'nav', 'focus'],     progressive: false },
  ],
  hearing: [
    { id: 'deaf',               label: 'Глухі (залежать від субтитрів)',     weight: 0.35, needs: ['captions', 'alerts', 'audio', 'live'], progressive: true },
    { id: 'hard-of-hearing',    label: 'Слабочуючі',                         weight: 0.45, needs: ['captions', 'audio'],                  progressive: true },
    { id: 'noise-sensitive',    label: 'Чутливі до звуку',                   weight: 0.20, needs: ['audio', 'alerts'],                    progressive: false },
  ],
  motor: [
    { id: 'tremor',             label: 'Тремор / обмежена дрібна моторика',  weight: 0.40, needs: ['target', 'gesture', 'focus'], progressive: true },
    { id: 'keyboard-only',      label: 'Лише клавіатура',                    weight: 0.35, needs: ['keyboard', 'focus', 'nav'],   progressive: false },
    { id: 'switch-access',      label: 'Перемикач / обмежений доступ',       weight: 0.25, needs: ['target', 'keyboard', 'nav', 'gesture'], progressive: true },
  ],
  cognitive: [
    { id: 'dyslexia',           label: 'Дислексія',                          weight: 0.35, needs: ['reading', 'structure', 'forms'],         progressive: false },
    { id: 'adhd',               label: 'Труднощі концентрації (СДУГ)',       weight: 0.35, needs: ['motion', 'distraction', 'structure'],    progressive: true },
    { id: 'memory-load',        label: 'Когнітивне навантаження / пам\'ять', weight: 0.30, needs: ['forms', 'structure', 'distraction', 'reading', 'nav'], progressive: true },
  ],
}

export const PREVALENCE = { visual: 0.30, hearing: 0.20, motor: 0.25, cognitive: 0.25 }
export const CONDITION_COUNT = [0.55, 0.33, 0.12]
export const COMORBIDITY = {
  visual:    { hearing: 0.15, motor: 0.35, cognitive: 0.50 },
  hearing:   { visual: 0.20, motor: 0.20, cognitive: 0.60 },
  motor:     { visual: 0.30, hearing: 0.10, cognitive: 0.60 },
  cognitive: { visual: 0.30, hearing: 0.20, motor: 0.50 },
}
export const LEVEL_WEIGHTS = { low: 0.45, medium: 0.35, high: 0.20 }
export const SECOND_LEVEL_P = 0.2
export const EXPLORE_P = 0.15
