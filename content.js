/**
 * Stanna - Content Script
 */
(function () {
  'use strict';

  const INPUT_SELECTOR = [
    'div.ProseMirror[contenteditable="true"]',
    'div[contenteditable="true"]',
    'textarea[placeholder*="essage"]',  // "Message" / "message"
    'textarea[data-id]',
    '#prompt-textarea',
    'textarea',
    '.ql-editor'
  ].join(', ');

  const SUBMIT_SELECTOR = [
    'button[aria-label*="Send" i]',
    'button[data-testid*="send" i]',
    'button[type="submit"]',
    'button.send-button'
  ].join(', ');

  let warningOverlay  = null;
  let isProcessing    = false;
  let allowNextSubmit = false;
  let isProtected     = false;

  // ── Helpers ────────────────────────────────────────────────────────────────

  function getInput()  { return document.querySelector(INPUT_SELECTOR); }

  function getText(el) {
    if (!el) return '';
    return (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT')
      ? el.value
      : el.innerText || el.textContent || '';
  }

  function setText(el, text) {
    if (!el) return;
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
      el.value = text;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    } else {
      el.innerText = text;
      el.dispatchEvent(new InputEvent('input', { bubbles: true, data: text }));
    }
  }

  function escapeHtml(text) {
    const d = document.createElement('div');
    d.textContent = text;
    return d.innerHTML;
  }

  function triggerSubmit(input) {
    const btn = document.querySelector(SUBMIT_SELECTOR);
    if (btn && !btn.disabled) { btn.click(); return; }
    input.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'Enter', code: 'Enter', keyCode: 13, which: 13,
      bubbles: true, cancelable: true
    }));
  }

  // ── Protection check ───────────────────────────────────────────────────────

  async function checkProtection() {
    try {
      const { isProtected: result } = await StannaStorage.isHostnameProtected(window.location.hostname);
      isProtected = result;
    } catch (e) {
      console.error('Stanna: protection check failed', e);
      isProtected = false;
    }
    return isProtected;
  }

  // ── Warning overlay ────────────────────────────────────────────────────────

  const OVERLAY_CSS = `
    #stanna-overlay {
      position:fixed;top:0;left:0;width:100%;height:100%;
      background:rgba(0,0,0,.7);z-index:2147483647;
      display:flex;align-items:center;justify-content:center;
      font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;
    }
    .s-modal{background:#fff;border-radius:12px;padding:24px;max-width:520px;width:90%;max-height:80vh;overflow-y:auto;box-shadow:0 20px 60px rgba(0,0,0,.3)}
    .s-header{display:flex;align-items:center;gap:12px;margin-bottom:16px}
    .s-icon{width:48px;height:48px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:24px}
    .s-icon.high{background:#fee2e2}.s-icon.medium{background:#fef3c7}.s-icon.low{background:#dbeafe}
    .s-title{font-size:20px;font-weight:600;color:#1f2937}
    .s-sub{font-size:14px;color:#6b7280}
    .s-findings{background:#f9fafb;border-radius:8px;padding:16px;margin:16px 0}
    .s-finding{display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid #e5e7eb;flex-wrap:wrap;gap:8px}
    .s-finding:last-child{border-bottom:none}
    .s-label{font-weight:500;color:#374151;font-size:14px}
    .s-vals{display:flex;gap:8px;align-items:center}
    .s-val{font-family:monospace;font-size:12px;color:#dc2626;background:#fef2f2;padding:4px 8px;border-radius:4px}
    .s-arr{color:#9ca3af;font-size:12px}
    .s-ph{font-family:monospace;font-size:12px;color:#059669;background:#d1fae5;padding:4px 8px;border-radius:4px}
    .s-finding.custom .s-label{color:#7c3aed}
    .s-btns{display:flex;flex-direction:column;gap:10px;margin-top:20px}
    .s-btn{padding:12px 20px;border-radius:8px;font-size:14px;font-weight:500;cursor:pointer;border:none;transition:all .2s;text-align:center}
    .s-btn-replace{background:#10b981;color:#fff}.s-btn-replace:hover{background:#059669}
    .s-btn-row{display:flex;gap:10px}
    .s-btn-row .s-btn{flex:1}
    .s-btn-edit{background:#3b82f6;color:#fff}.s-btn-edit:hover{background:#2563eb}
    .s-btn-proceed{background:#f3f4f6;color:#374151;border:1px solid #d1d5db}.s-btn-proceed:hover{background:#e5e7eb}
  `;

  function buildFindingHtml(f) {
    return `
      <div class="s-finding ${f.isCustom ? 'custom' : ''}">
        <span class="s-label">${f.label}</span>
        <div class="s-vals">
          <span class="s-val">${escapeHtml(f.value)}</span>
          <span class="s-arr">→</span>
          <span class="s-ph">${escapeHtml(f.placeholder)}</span>
        </div>
      </div>`;
  }

  function showOverlay(findings, riskLevel, originalText, input, onCancel) {
    removeOverlay();

    const overlay = document.createElement('div');
    overlay.id = 'stanna-overlay';
    overlay.innerHTML = `
      <style>${OVERLAY_CSS}</style>
      <div class="s-modal">
        <div class="s-header">
          <div class="s-icon ${riskLevel}">⚠️</div>
          <div>
            <div class="s-title">Personal Information Detected</div>
            <div class="s-sub">${riskLevel.toUpperCase()} RISK — ${findings.length} item(s) found</div>
          </div>
        </div>
        <p style="color:#4b5563;margin-bottom:8px">The following will be replaced with dummy data:</p>
        <div class="s-findings">${findings.map(buildFindingHtml).join('')}</div>
        <div class="s-btns">
          <button class="s-btn s-btn-replace" id="s-replace">Replace with Dummy Data &amp; Send</button>
          <div class="s-btn-row">
            <button class="s-btn s-btn-edit" id="s-edit">Edit Manually</button>
            <button class="s-btn s-btn-proceed" id="s-proceed">Send Original</button>
          </div>
        </div>
      </div>`;

    document.body.appendChild(overlay);
    warningOverlay = overlay;

    overlay.querySelector('#s-replace').addEventListener('click', () => {
      setText(input, StannaDetector.replaceWithPlaceholders(originalText, findings));
      removeOverlay();
      setTimeout(() => { allowNextSubmit = true; triggerSubmit(input); }, 100);
    });

    overlay.querySelector('#s-edit').addEventListener('click', () => {
      removeOverlay(); input.focus(); onCancel();
    });

    overlay.querySelector('#s-proceed').addEventListener('click', () => {
      removeOverlay(); allowNextSubmit = true; triggerSubmit(input);
    });

    overlay.addEventListener('click', e => {
      if (e.target === overlay) { removeOverlay(); input.focus(); onCancel(); }
    });

    const onEsc = e => {
      if (e.key === 'Escape') { removeOverlay(); input.focus(); document.removeEventListener('keydown', onEsc); onCancel(); }
    };
    document.addEventListener('keydown', onEsc);
  }

  function removeOverlay() {
    warningOverlay?.remove();
    warningOverlay = null;
    isProcessing   = false;
  }

  // ── Interception ───────────────────────────────────────────────────────────

  async function intercept(e, input) {
    if (!isProtected || allowNextSubmit) { allowNextSubmit = false; return true; }
    if (isProcessing) { e.preventDefault(); e.stopImmediatePropagation(); return false; }

    const text = getText(input);
    if (!text.trim()) return true;

    isProcessing = true;
    try {
      const result = await StannaDetector.scan(text);
      if (result.hasPII) {
        e.preventDefault(); e.stopImmediatePropagation();
        showOverlay(result.findings, result.riskLevel, text, input, () => { isProcessing = false; });
        return false;
      }
    } catch (err) {
      console.error('Stanna: scan error', err);
    }
    isProcessing = false;
    return true;
  }

  // ── Init ───────────────────────────────────────────────────────────────────

  async function init() {
    const active = await checkProtection();
    if (!active) return;

    console.log('Stanna: active on', window.location.hostname);

    document.addEventListener('keydown', async e => {
      if (e.key !== 'Enter' || e.shiftKey) return;
      const input = getInput();
      if (input && (document.activeElement === input || input.contains(document.activeElement))) {
        await intercept(e, input);
      }
    }, true);

    document.addEventListener('click', async e => {
      if (e.target.closest(SUBMIT_SELECTOR)) {
        const input = getInput();
        if (input) await intercept(e, input);
      }
    }, true);

    document.addEventListener('submit', async e => {
      const input = getInput();
      if (input) await intercept(e, input);
    }, true);
  }

  // Listen for reload signals from the background script
  if (typeof browser !== 'undefined' && browser.runtime) {
    browser.runtime.onMessage.addListener(msg => {
      if (msg?.type === 'STANNA_RELOAD') StannaDetector.reset();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
