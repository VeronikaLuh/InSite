import { useState, useEffect, useCallback } from 'react'
import { PROFILES } from '../config/profilesData';
import { track, fetchRecommendations, deleteMyData } from '../telemetry/track';
import { startSession, labelElements, AI_STATUS_TEXT } from './chromeAi';
import './Popup.css'

const SELECTION_VERSION = 2;
const keyOf = (profile, level, id) => `${profile}_${level}_${id}`;

export const Popup = () => {
  const [consent, setConsent] = useState(null);
  const [recs, setRecs] = useState([]);
  const [dismissed, setDismissed] = useState([]);
  const [feedbackGiven, setFeedbackGiven] = useState(false);
  const [deleteStatus, setDeleteStatus] = useState(null);
  const [wipeSettings, setWipeSettings] = useState(false);

  const [isEnabled, setIsEnabled] = useState(true);
  const [checkboxState, setCheckboxState] = useState({});
  const [openProfiles, setOpenProfiles] = useState({});
  const [focus, setFocus] = useState(null);
  const [isApplied, setIsApplied] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [pageError, setPageError] = useState(null);

  const [ariaOpen, setAriaOpen] = useState(false);
  const [isAriaAnalyzing, setIsAriaAnalyzing] = useState(false);
  const [ariaResult, setAriaResult] = useState(null);
  const [ariaError, setAriaError] = useState(null);
  const [aiProgress, setAiProgress] = useState(null);

  useEffect(() => {
    chrome.storage.local.get(
      ['activeProfile', 'activeLevel', 'isEnabled', 'checkboxState', 'selectionVersion', 'telemetryConsent'],
      (data) => {
        if (data.telemetryConsent !== undefined) setConsent(data.telemetryConsent);
        if (data.isEnabled !== undefined) setIsEnabled(data.isEnabled);
        let state = data.checkboxState || {};
        if (data.selectionVersion !== SELECTION_VERSION) {
          const prefix = data.activeProfile && data.activeLevel ? keyOf(data.activeProfile, data.activeLevel, '') : null;
          state = prefix ? Object.fromEntries(Object.entries(state).filter(([k]) => k.startsWith(prefix))) : {};
        }
        setCheckboxState(state);
        const firstOn = Object.keys(state).find(k => state[k]);
        if (firstOn) {
          const [profile, level] = firstOn.split('_');
          if (PROFILES[profile]?.levels.some(l => l.id === level)) setFocus({ profile, level });
        }
        const open = {};
        Object.keys(PROFILES).forEach(p => {
          if (Object.entries(state).some(([k, v]) => v && k.startsWith(`${p}_`))) open[p] = true;
        });
        setOpenProfiles(open);
        setIsApplied(!!data.isEnabled && Object.values(state).some(Boolean));
      },
    );
  }, []);

  const isOn = (p, l, id) => !!checkboxState[keyOf(p, l, id)];
  const levelCount = (p, lv) => lv.checkboxes.filter(cb => isOn(p, lv.id, cb.id)).length;
  const profileCount = (p) => PROFILES[p].levels.reduce((s, lv) => s + levelCount(p, lv), 0);
  const activeEntries = Object.values(PROFILES).flatMap(p =>
    p.levels.filter(lv => levelCount(p.id, lv) > 0).map(lv => ({ profile: p.id, level: lv.id })));
  const totalActive = Object.values(PROFILES).reduce((s, p) => s + profileCount(p.id), 0);

  const levelConfig = (p, lv) => Object.fromEntries(lv.checkboxes.map(cb => [cb.id, isOn(p, lv.id, cb.id)]));

  const toggleCheckbox = (p, lv, cb) => {
    const value = !isOn(p, lv.id, cb.id);
    track('toggle', { profile: p, level: lv.id, checkboxId: cb.id, value });
    setFocus({ profile: p, level: lv.id });
    setCheckboxState(prev => ({ ...prev, [keyOf(p, lv.id, cb.id)]: value }));
  };

  const setLevelAll = (p, lv, value) => {
    const next = {};
    lv.checkboxes.forEach(cb => {
      const key = keyOf(p, lv.id, cb.id);
      if (!!checkboxState[key] !== value) track('toggle', { profile: p, level: lv.id, checkboxId: cb.id, value });
      next[key] = value;
    });
    setFocus({ profile: p, level: lv.id });
    setCheckboxState(prev => ({ ...prev, ...next }));
  };

  const toggleProfileOpen = (p) => setOpenProfiles(prev => ({ ...prev, [p]: !prev[p] }));

  const focusLevel = focus ? PROFILES[focus.profile]?.levels.find(l => l.id === focus.level) : null;
  const focusChecks = focusLevel ? levelConfig(focus.profile, focusLevel) : {};
  const focusTouched = focusLevel ? focusLevel.checkboxes.filter(cb => focusChecks[cb.id]).map(cb => cb.id) : [];
  const focusActive = Object.values(focusChecks).some(Boolean);
  const activeState = Object.fromEntries(activeEntries.map(({ profile, level }) =>
    [`${profile}_${level}`, levelConfig(profile, PROFILES[profile].levels.find(l => l.id === level))]));
  const stateSignature = JSON.stringify(activeState);

  useEffect(() => {
    if (consent !== true || !focusLevel || !focusActive || !isEnabled) { setRecs([]); return; }
    let cancelled = false;
    const t = setTimeout(async () => {
      const res = await fetchRecommendations({
        profile: focus.profile, level: focus.level, current: focusChecks, touched: focusTouched, state: activeState,
      });
      if (cancelled) return;
      const items = res?.items ?? [];
      setRecs(items);
      if (items.length) track('rec_shown', { profile: focus.profile, level: focus.level, recIds: items.map(i => i.recId), sources: items.map(i => i.source) });
    }, 500);
    return () => { cancelled = true; clearTimeout(t); };
  }, [consent, focus?.profile, focus?.level, stateSignature, isEnabled]);

  const visibleRecs = recs.filter(r => !dismissed.includes(r.recId));

  const recTarget = (rec) => ({ profile: rec.profile ?? focus.profile, level: rec.level ?? focus.level });
  const isCrossRec = (rec) => {
    const t = recTarget(rec);
    return t.profile !== focus.profile || t.level !== focus.level;
  };
  const recGroupLabel = (rec) => {
    const t = recTarget(rec);
    const lv = PROFILES[t.profile]?.levels.find(l => l.id === t.level);
    return lv ? `${PROFILES[t.profile].label} · ${lv.label}` : '';
  };

  const acceptRec = (rec) => {
    const ctx = recTarget(rec);
    track('rec_accept', { ...ctx, recIds: [rec.recId], sources: [rec.source] });
    if (rec.kind === 'level') {
      const target = PROFILES[ctx.profile].levels.find(l => l.id === rec.toLevel);
      if (target) setLevelAll(ctx.profile, target, true);
    } else {
      const value = rec.action === 'enable';
      track('toggle', { ...ctx, checkboxId: rec.checkboxId, value });
      setCheckboxState(prev => ({ ...prev, [keyOf(ctx.profile, ctx.level, rec.checkboxId)]: value }));
      setOpenProfiles(prev => ({ ...prev, [ctx.profile]: true }));
    }
    setDismissed(d => [...d, rec.recId]);
  };

  const rejectRec = (rec) => {
    track('rec_reject', { ...recTarget(rec), recIds: [rec.recId], sources: [rec.source] });
    setDismissed(d => [...d, rec.recId]);
  };

  const acceptAllCheckboxRecs = () => {
    visibleRecs.filter(r => r.kind === 'checkbox').forEach(acceptRec);
  };

  const giveConsent = (val) => {
    setConsent(val);
    setDeleteStatus(null);
    chrome.storage.local.set({ telemetryConsent: val });
  };

  const handleDeleteData = async () => {
    setDeleteStatus('deleting');
    const res = await deleteMyData({ wipeSettings });
    if (res.error) { setDeleteStatus('error'); return; }
    setConsent(false);
    setRecs([]);
    setFeedbackGiven(false);
    if (wipeSettings) {
      await sendToPage(null).catch(() => {});
      setIsApplied(false);
      setIsEnabled(true);
      setCheckboxState({});
      setFocus(null);
      setOpenProfiles({});
    }
    setDeleteStatus(res.ok ? 'done' : 'pending');
  };

  const sendFeedback = (value) => {
    track('feedback', { value });
    setFeedbackGiven(true);
  };

  // Після оновлення розширення відкриті вкладки втрачають контент-скрипт, тому він підключається заново
  const sendToPage = useCallback(async (cbs) => {
    let tab;
    try { [tab] = await chrome.tabs.query({ active: true, currentWindow: true }); }
    catch (e) { return { ok: false, reason: `tabs.query: ${e.message}` }; }
    if (!tab) return { ok: false, reason: 'немає активної вкладки' };
    const message = { type: cbs ? 'APPLY_SELECTION' : 'RESET', checkboxState: cbs || {} };
    let lastErr = '';
    const send = () => new Promise((resolve) => {
      chrome.tabs.sendMessage(tab.id, message, (response) => {
        if (chrome.runtime.lastError) { lastErr = chrome.runtime.lastError.message; resolve(null); }
        else resolve(response ?? { success: false });
      });
    });

    let response = await send();
    if (response?.success) return { ok: true };

    try {
      const files = chrome.runtime.getManifest().content_scripts?.[0]?.js || [];
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files });
    } catch (e) {
      return { ok: false, reason: `${lastErr} → executeScript: ${e.message}` };
    }
    for (let i = 0; i < 15 && !response?.success; i++) {
      await new Promise(r => setTimeout(r, 100));
      response = await send();
    }
    return response?.success ? { ok: true } : { ok: false, reason: lastErr || 'сторінка не відповіла' };
  }, []);

  const pageErrorText = (reason) =>
    'Не вдалося змінити цю сторінку. Перезавантажте вкладку (F5) і спробуйте ще раз. ' +
    'На службових сторінках Chrome (chrome://, магазин розширень) адаптації не працюють.' +
    (reason ? ` Деталі: ${reason}` : '');

  const handleApply = async () => {
    if (!activeEntries.length) return;
    setIsSending(true);
    setPageError(null);
    const { ok, reason } = await sendToPage(checkboxState);
    setIsSending(false);
    if (!ok) { setPageError(pageErrorText(reason)); return; }
    setIsApplied(true);
    setFeedbackGiven(false);
    activeEntries.forEach(({ profile, level }) => {
      const lv = PROFILES[profile].levels.find(l => l.id === level);
      track('apply', { profile, level, checkboxes: levelConfig(profile, lv) });
    });
    chrome.storage.local.set({ isEnabled: true, checkboxState, selectionVersion: SELECTION_VERSION });
  };

  const handleReset = async () => {
    track('reset');
    setIsSending(true);
    await sendToPage(null);
    setIsSending(false);
    setIsApplied(false);
    setCheckboxState({});
    setRecs([]);
    setFocus(null);
    chrome.storage.local.set({ checkboxState: {}, selectionVersion: SELECTION_VERSION });
  };

  const handleToggle = async (val) => {
    setIsEnabled(val);
    if (!val) {
      await sendToPage(null);
      setIsApplied(false);
      chrome.storage.local.set({ isEnabled: false });
    } else if (activeEntries.length) {
      await sendToPage(checkboxState);
      setIsApplied(true);
      chrome.storage.local.set({ isEnabled: true, checkboxState, selectionVersion: SELECTION_VERSION });
    }
  };

  // frameId 0: відповідати має головний фрейм, а не вкладений iframe
  const askPage = (message) => new Promise((resolve, reject) => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (!tabs[0]) { reject(new Error('Не вдалося отримати активну вкладку.')); return; }
      chrome.tabs.sendMessage(tabs[0].id, message, { frameId: 0 }, (response) => {
        if (chrome.runtime.lastError) { reject(new Error('Розширення не підключено до сторінки. Перезавантажте вкладку.')); return; }
        if (response?.success) resolve(response.result);
        else reject(new Error(response?.error ?? 'Аналіз не вдався.'));
      });
    });
  });

  const handleAriaAnalyze = async () => {
    setIsAriaAnalyzing(true);
    setAriaResult(null);
    setAriaError(null);
    setAiProgress(null);
    let session = null;
    try {
      // сесію треба створити, поки діє активація від кліку
      const { lang } = await askPage({ type: 'ARIA_LANG' });
      const ai = await startSession(lang, p => setAiProgress(Math.round(p * 100)));
      session = ai.session;
      const analysis = await askPage({ type: 'ANALYZE_ARIA' });
      const labels = session && analysis.pending.length ? await labelElements(session, analysis.pending) : {};
      const status = !analysis.pending.length && ai.status !== 'ok' ? null : ai.status;
      setAriaResult(await askPage({ type: 'FINALIZE_ARIA', labels, ai: { status } }));
    } catch (err) {
      setAriaError(err.message);
    } finally {
      try { session?.destroy(); } catch {  }
      setIsAriaAnalyzing(false);
      setAiProgress(null);
    }
  };

  const handleAriaReset = () => {
    askPage({ type: 'RESET_ARIA' }).catch(() => {}).finally(() => {
      setAriaResult(null);
      setAriaError(null);
    });
  };

  const levelNames = ['Легкий', 'Помірний', 'Тяжкий'];
  const accentColor = (focus && PROFILES[focus.profile]?.color) || '#4A90E2';
  const activeProfiles = Object.values(PROFILES).filter(p => profileCount(p.id) > 0);

  return (
    <>
      <div className="app">
        <div className="header">
          <div className="header-text">
            <h1>InSite</h1>
            <p>Адаптивний рендеринг сайтів</p>
          </div>
          <div className="header-toggle">
            <div className="toggle-wrap">
              <span className="toggle-label">{isEnabled ? 'Увімк.' : 'Вимк.'}</span>
              <label className="toggle">
                <input
                  type="checkbox"
                  aria-label={isEnabled ? 'Вимкнути розширення' : 'Увімкнути розширення'}
                  checked={isEnabled}
                  onChange={e => handleToggle(e.target.checked)}
                />
                <span className="toggle-track" />
                <span className="toggle-thumb" />
              </label>
            </div>
          </div>
        </div>

        {consent === null && (
          <div className="consent" role="region" aria-label="Згода на збір анонімної статистики">
            <p>
              Допоможіть покращити поради: ми збираємо <strong>лише</strong> анонімні налаштування доступності
              (профіль, рівень, увімкнені адаптації, оцінки). Адреси сайтів і вміст сторінок не збираються.
              Дані можна видалити будь-коли.
            </p>
            <div className="consent-actions">
              <button className="consent-yes" onClick={() => giveConsent(true)}>Погоджуюсь</button>
              <button className="consent-no" onClick={() => giveConsent(false)}>Ні, дякую</button>
            </div>
          </div>
        )}

        <div className="body" style={!isEnabled ? { opacity: 0.4, pointerEvents: 'none' } : {}}>
          <div className="dropdown-label">Особливості та адаптації</div>
          <p className="combine-hint">
            Комбінуйте будь-які адаптації з різних видів і рівнів. Якщо кольорові схеми конфліктують,
            пріоритет має зоровий профіль.
          </p>

          <div className="profile-list">
            {Object.values(PROFILES).map(p => {
              const open = !!openProfiles[p.id];
              const count = profileCount(p.id);
              return (
                <div key={p.id} className="profile-acc" style={{ borderColor: count ? p.color + '88' : undefined }}>
                  <button
                    className="acc-header"
                    aria-expanded={open}
                    aria-controls={`acc-${p.id}`}
                    aria-label={`${p.label}: ${count ? `увімкнено ${count}` : 'нічого не вибрано'}. ${open ? 'Згорнути' : 'Розгорнути'}`}
                    onClick={() => toggleProfileOpen(p.id)}
                  >
                    <span className="profile-icon">{p.icon}</span>
                    <span className="acc-title" style={{ color: p.color }}>{p.label}</span>
                    {count > 0 && <span className="acc-badge" style={{ background: p.color }}>{count}</span>}
                    <span className="aria-section-chevron">{open ? '▲' : '▼'}</span>
                  </button>

                  {open && (
                    <div className="acc-body" id={`acc-${p.id}`}>
                      <div className="profile-desc">{p.description}</div>
                      {p.levels.map((lv, idx) => {
                        const cnt = levelCount(p.id, lv);
                        return (
                          <div key={lv.id} className="level-block" role="group" aria-label={`${levelNames[idx]} ступінь — ${lv.label}`}>
                            <div className="level-head">
                              <div>
                                <div className="level-info-name" style={{ color: p.color }}>
                                  {levelNames[idx]}: {lv.label}
                                </div>
                                <div className="level-info-desc">{lv.desc}</div>
                              </div>
                              <div className="level-quick">
                                <button
                                  aria-label={`Увімкнути всі адаптації рівня «${lv.label}»`}
                                  disabled={cnt === lv.checkboxes.length}
                                  onClick={() => setLevelAll(p.id, lv, true)}
                                >Усі</button>
                                <button
                                  aria-label={`Вимкнути всі адаптації рівня «${lv.label}»`}
                                  disabled={cnt === 0}
                                  onClick={() => setLevelAll(p.id, lv, false)}
                                >Жодної</button>
                              </div>
                            </div>
                            <div className="checkbox-list">
                              {lv.checkboxes.map(cb => {
                                const key = keyOf(p.id, lv.id, cb.id);
                                return (
                                  <label
                                    key={cb.id}
                                    className="checkbox-item"
                                    style={checkboxState[key] ? { borderColor: p.color + '66' } : {}}
                                  >
                                    <input
                                      type="checkbox"
                                      id={key}
                                      checked={!!checkboxState[key]}
                                      onChange={() => toggleCheckbox(p.id, lv, cb)}
                                      style={{ accentColor: p.color }}
                                    />
                                    <span>{cb.label}</span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {consent === false && totalActive > 0 && (
            <p className="combine-hint" role="note">
              💡 Щоб отримувати поради від схожих користувачів, позначте внизу «Ділитися анонімною статистикою».
            </p>
          )}

          {focusLevel && focusActive && visibleRecs.length > 0 && (
            <div className="recs" role="region" aria-label="Рекомендації на основі схожих користувачів">
              <div className="recs-title">💡 Поради для «{focusLevel.label}»</div>
              {visibleRecs.map(rec => (
                <div key={rec.recId} className={`rec-item${isCrossRec(rec) ? ' rec-cross' : ''}`}
                  style={isCrossRec(rec) ? { borderLeftColor: PROFILES[recTarget(rec).profile]?.color } : undefined}>
                  {isCrossRec(rec) && <div className="rec-group">🔗 Порада з іншого профілю: {recGroupLabel(rec)}</div>}
                  <p className="rec-text">{rec.explanation || rec.message}</p>
                  <div className="rec-actions">
                    <button
                      className="rec-accept"
                      style={{ background: accentColor }}
                      aria-label={`Прийняти пораду: ${rec.message}`}
                      onClick={() => acceptRec(rec)}
                    >
                      Застосувати
                    </button>
                    <button className="rec-reject" aria-label="Відхилити пораду" onClick={() => rejectRec(rec)}>
                      Не зараз
                    </button>
                  </div>
                </div>
              ))}
              {visibleRecs.filter(r => r.kind === 'checkbox').length > 1 && (
                <button className="rec-all" onClick={acceptAllCheckboxRecs}>Прийняти всі налаштування</button>
              )}
            </div>
          )}

          <button
            className="apply-btn"
            aria-label={isApplied ? `Оновити адаптацію: вибрано ${totalActive}` : `Застосувати адаптацію: вибрано ${totalActive}`}
            style={{ background: `linear-gradient(135deg, ${accentColor}, ${accentColor}CC)` }}
            onClick={handleApply}
            disabled={isSending || totalActive === 0}
            aria-busy={isSending}
          >
            {isSending ? 'Застосовується...' : isApplied ? `Оновити адаптацію (${totalActive})` : `Застосувати (${totalActive})`}
          </button>
          {pageError && <div className="aria-error" role="alert">{pageError}</div>}
          {isApplied && consent === true && !feedbackGiven && (
            <div className="feedback" role="group" aria-label="Оцінка зручності адаптації">
              <span>Чи зручно користуватись сайтом?</span>
              <button aria-label="Так, зручно" onClick={() => sendFeedback(1)}>👍</button>
              <button aria-label="Ні, незручно" onClick={() => sendFeedback(-1)}>👎</button>
            </div>
          )}
          {feedbackGiven && <div className="feedback" role="status">Дякуємо за відгук!</div>}
          {totalActive > 0 && (
            <button
              className="reset-btn"
              aria-label="Скинути всі адаптації"
              onClick={handleReset}
            >
              ✕ Скинути всі зміни
            </button>
          )}
        </div>

        <div className="status-bar" role="status" aria-live="polite" aria-label="Стан розширення">
          <div className={`status-dot ${isApplied && isEnabled ? 'active' : 'inactive'}`} />
          <span className="status-text">
            {!isEnabled
              ? 'Розширення вимкнено'
              : isApplied && activeProfiles.length
              ? activeProfiles.map(p => `${p.icon} ${p.label} (${profileCount(p.id)})`).join(' · ')
              : 'Адаптації не застосовано'}
          </span>
        </div>

        {consent !== null && (
          <div className="privacy-row">
            <label className="privacy-consent">
              <input type="checkbox" checked={consent === true} onChange={e => giveConsent(e.target.checked)} />
              <span>Ділитися анонімною статистикою</span>
            </label>
            {deleteStatus !== 'confirm' && deleteStatus !== 'deleting' && (
              <button className="privacy-delete" onClick={() => { setWipeSettings(false); setDeleteStatus('confirm'); }}>
                Видалити мої дані
              </button>
            )}
          </div>
        )}
        {(deleteStatus === 'confirm' || deleteStatus === 'deleting') && (
          <div className="privacy-confirm" role="alertdialog" aria-labelledby="privacy-confirm-title" aria-describedby="privacy-confirm-text">
            <p id="privacy-confirm-title" className="privacy-confirm-title">Видалити ваші дані?</p>
            <p id="privacy-confirm-text">
              Буде видалено всю статистику, яку розширення надсилало на сервер (налаштування, оцінки, реакції на поради),
              і анонімний ідентифікатор цього пристрою. Збір статистики вимкнеться. Дію не можна скасувати.
            </p>
            <label className="privacy-confirm-opt">
              <input type="checkbox" checked={wipeSettings} onChange={e => setWipeSettings(e.target.checked)} disabled={deleteStatus === 'deleting'} />
              <span>Також скинути збережені на цьому пристрої налаштування адаптацій</span>
            </label>
            <div className="privacy-confirm-actions">
              <button className="privacy-delete-confirm" onClick={handleDeleteData} disabled={deleteStatus === 'deleting'} autoFocus>
                {deleteStatus === 'deleting' ? 'Видалення…' : 'Так, видалити'}
              </button>
              <button className="consent-no" onClick={() => setDeleteStatus(null)} disabled={deleteStatus === 'deleting'}>Скасувати</button>
            </div>
          </div>
        )}
        {deleteStatus && deleteStatus !== 'confirm' && deleteStatus !== 'deleting' && (
          <p className={`privacy-status privacy-status-${deleteStatus}`} role="status">
            {deleteStatus === 'done' && 'Ваші дані видалено з сервера. Збір статистики вимкнено.'}
            {deleteStatus === 'pending' && 'Збір вимкнено, локальні дані стерто. Сервер зараз недоступний — дані на ньому буде видалено автоматично, щойно з’явиться зв’язок.'}
            {deleteStatus === 'error' && 'Не вдалося зв’язатися з розширенням. Спробуйте ще раз.'}
          </p>
        )}

        <div className="aria-section">
          <button
            className="aria-section-header"
            aria-label={ariaOpen ? 'Згорнути секцію AI аналізу ARIA' : 'Розгорнути секцію AI аналізу ARIA'}
            aria-expanded={ariaOpen}
            aria-controls="aria-section-body"
            onClick={() => setAriaOpen(o => !o)}
          >
            <span className="aria-section-icon"></span>
            <span className="aria-section-title">AI Аналіз ARIA</span>
            <span className="aria-section-chevron">{ariaOpen ? '▲' : '▼'}</span>
          </button>

          {ariaOpen && (
            <div className="aria-section-body" id="aria-section-body">
              <p className="aria-note">
                Додає ARIA-мітки лише там, де нативний HTML недостатній, згідно з
                {' '}<strong>першим правилом ARIA</strong> (W3C). Мітки — мовою сторінки; де призначення
                елемента визначити не вдалося, замість вигаданої мітки показується попередження.
                Chrome AI працює локально, вміст сторінки нікуди не надсилається.
              </p>

              <div className="aria-btn-row">
                <button
                  className="aria-analyze-btn"
                  aria-label="Запустити AI аналіз ARIA-доступності поточної сторінки"
                  aria-busy={isAriaAnalyzing}
                  onClick={handleAriaAnalyze}
                  disabled={isAriaAnalyzing}
                >
                  {isAriaAnalyzing ? (aiProgress !== null ? `Завантаження моделі… ${aiProgress}%` : 'Аналізую…') : 'Аналізувати сторінку'}
                </button>
                {ariaResult && (
                  <button
                    className="aria-reset-btn"
                    aria-label="Скасувати всі ARIA-виправлення на сторінці"
                    title="Скасувати всі зміни ARIA"
                    onClick={handleAriaReset}
                  >
                    ✕
                  </button>
                )}
              </div>

              {ariaError && (
                <div className="aria-error">{ariaError}</div>
              )}

              {ariaResult && (
                <div className="aria-result">
                  <div className="aria-result-summary">
                    <span className="aria-badge aria-badge--fixed">
                      Виправлено: {ariaResult.fixed.length}
                    </span>
                    {ariaResult.warnings.length > 0 && (
                      <span className="aria-badge aria-badge--warn">
                        Попередження: {ariaResult.warnings.length}
                      </span>
                    )}
                    {ariaResult.aiUsed && (
                      <span className="aria-badge aria-badge--ai">Chrome AI: {ariaResult.aiLabeled}</span>
                    )}
                  </div>
                  {AI_STATUS_TEXT[ariaResult.aiStatus] && (
                    <p className="aria-note">{AI_STATUS_TEXT[ariaResult.aiStatus]}</p>
                  )}

                  {ariaResult.fixed.length > 0 && (
                    <div className="aria-list">
                      {ariaResult.fixed.slice(0, 6).map((fix, i) => (
                        <div key={i} className="aria-item aria-item--fixed">
                          <span className="aria-item-dot" />
                          <span className="aria-item-text">{fix.description}</span>
                        </div>
                      ))}
                      {ariaResult.fixed.length > 6 && (
                        <div className="aria-item-more">
                          + ще {ariaResult.fixed.length - 6} виправлень
                        </div>
                      )}
                    </div>
                  )}

                  {ariaResult.warnings.length > 0 && (
                    <div className="aria-list aria-list--warn">
                      <div className="aria-list-label">⚠ Потрібна ручна перевірка</div>
                      {ariaResult.warnings.slice(0, 5).map((w, i) => (
                        <div key={i} className="aria-item aria-item--warn">
                          <span className="aria-item-dot" />
                          <span className="aria-item-text">{w.description}</span>
                        </div>
                      ))}
                      {ariaResult.warnings.length > 5 && (
                        <div className="aria-item-more">
                          + ще {ariaResult.warnings.length - 5} попереджень
                        </div>
                      )}
                    </div>
                  )}

                  {ariaResult.fixed.length === 0 && ariaResult.warnings.length === 0 && (
                    <div className="aria-all-good">
                      Сторінка не потребує додаткових ARIA-міток
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default Popup;
