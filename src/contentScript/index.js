import { injectStyles, removeStyles, removeOverlay } from './domUtils';
import { visualProfile }   from './profiles/visualProfile';
import { hearingProfile, resetHearingState } from './profiles/hearingProfile';
import { motorProfile }    from './profiles/motorProfiles';
import { cognitiveProfile } from './profiles/cognitiveProfile';
import { analyzeAria, finalizeAria, getPageLang, removeAriaFixes } from './ariaAnalyzer';
import { PROFILES as PROFILE_CONFIG } from '../config/profilesData';

const PROFILES = {
  visual:    visualProfile,
  hearing:   hearingProfile,
  motor:     motorProfile,
  cognitive: cognitiveProfile,
};

// Зоровий профіль іде останнім, щоб його колірна схема мала пріоритет
const APPLY_ORDER = ['cognitive', 'hearing', 'motor', 'visual'];
const LEVEL_ORDER = ['low', 'medium', 'high'];

function applySelection(checkboxState = {}) {
  removeStyles();
  removeOverlay();
  resetHearingState();

  const plan = [];
  for (const profileId of APPLY_ORDER) {
    const profile = PROFILES[profileId];
    const config = PROFILE_CONFIG[profileId];
    if (!profile || !config) continue;
    for (const level of LEVEL_ORDER) {
      if (!config.levels.some(l => l.id === level)) continue;
      const prefix = `${profileId}_${level}_`;
      const on = Object.keys(checkboxState).filter(k => k.startsWith(prefix) && checkboxState[k]).map(k => k.slice(prefix.length));
      if (on.length) plan.push({ profile, level, active: new Set(on) });
    }
  }
  if (!plan.length) return;

  injectStyles(plan.map(p => p.profile.applyCSS(p.level, p.active)).join('\n'));
  for (const p of plan) p.profile.applyDOM(p.level, p.active);
}

chrome.storage.local.get(['isEnabled', 'checkboxState'], (data) => {
  if (data.isEnabled && data.checkboxState) applySelection(data.checkboxState);
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === 'APPLY_SELECTION') {
    applySelection(message.checkboxState || {});
    sendResponse({ success: true });
  } else if (message.type === 'RESET') {
    applySelection({});
    removeAriaFixes();
    sendResponse({ success: true });
  } else if (message.type === 'ARIA_LANG') {
    sendResponse({ success: true, result: getPageLang() });
  } else if (message.type === 'ANALYZE_ARIA') {
    try { sendResponse({ success: true, result: analyzeAria() }); }
    catch (err) { sendResponse({ success: false, error: err.message }); }
  } else if (message.type === 'FINALIZE_ARIA') {
    try { sendResponse({ success: true, result: finalizeAria(message.labels, message.ai) }); }
    catch (err) { sendResponse({ success: false, error: err.message }); }
  } else if (message.type === 'RESET_ARIA') {
    removeAriaFixes();
    sendResponse({ success: true });
  }
});
