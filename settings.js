document.addEventListener('DOMContentLoaded', async () => {
  const $ = id => document.getElementById(id);

  // ── DOM refs ──────────────────────────────────────────────────────────────
  const siteInput          = $('site-input');
  const siteNameInput      = $('site-name-input');
  const siteList           = $('site-list');
  const keywordInput       = $('keyword-input');
  const keywordList        = $('keyword-list');
  const patternName        = $('pattern-name');
  const patternLabel       = $('pattern-label');
  const patternRegex       = $('pattern-regex');
  const patternPlaceholder = $('pattern-placeholder');
  const patternList        = $('pattern-list');
  const placeholderGrid    = $('placeholder-grid');
  const settingEnabled     = $('setting-enabled');
  const settingBuiltin     = $('setting-builtin');
  const importFile         = $('import-file');
  const toast              = $('toast');

  const PLACEHOLDER_LABELS = {
    email:         'Email Address',
    phone:         'Phone Number',
    ssn:           'Social Security Number',
    creditCard:    'Credit Card',
    streetAddress: 'Street Address',
    dateOfBirth:   'Date of Birth',
    ipAddress:     'IP Address',
    passport:      'Passport Number',
    bankAccount:   'Bank Account',
    customKeyword: 'Custom Keywords'
  };

  // ── Utilities ─────────────────────────────────────────────────────────────

  function escapeHtml(text) {
    const d = document.createElement('div');
    d.textContent = text;
    return d.innerHTML;
  }

  function val(el) { return (el.value || '').trim(); }
  function clear(...els) { els.forEach(el => { el.value = ''; }); }

  function showToast(message, type = 'success') {
    // Notifications disabled per user request
  }

  // ── Sites ─────────────────────────────────────────────────────────────────

  async function renderSites() {
    const sites = await StannaStorage.getProtectedSites();

    if (!sites.length) {
      siteList.innerHTML = '<div class="empty-state">No protected sites configured</div>';
      return;
    }

    siteList.innerHTML = sites.map(site => `
      <div class="item">
        <div class="item-info">
          <div class="item-name">${escapeHtml(site.name)}</div>
          <div class="item-url">${escapeHtml(site.url)}</div>
        </div>
        <button class="btn-danger btn-small site-delete" data-url="${escapeHtml(site.url)}">
          Delete
        </button>
      </div>`).join('');

    siteList.querySelectorAll('.site-delete').forEach(btn => {
      btn.addEventListener('click', async () => {
        const url = btn.dataset.url;
        if (confirm(`Remove "${url}" from the protected list?`)) {
          await StannaStorage.removeProtectedSite(url);
          showToast('Site removed');
          renderSites();
        }
      });
    });
  }

  async function addSite() {
    const url  = val(siteInput);
    const name = val(siteNameInput);
    if (!url) { showToast('Please enter a URL', 'error'); return; }

    const result = await StannaStorage.addProtectedSite(url, name || null);
    if (result.success) {
      showToast(`Added ${result.hostname}`);
      clear(siteInput, siteNameInput);
      renderSites();
    } else {
      showToast(result.error, 'error');
    }
  }

  $('add-site-btn').addEventListener('click', addSite);
  siteInput.addEventListener('keydown', e => { if (e.key === 'Enter') addSite(); });

  $('reset-sites-btn').addEventListener('click', async () => {
    if (confirm('Reset to default sites? Previous site settings will be lost.')) {
      await StannaStorage.resetSitesToDefaults();
      showToast('Sites reset to defaults');
      renderSites();
    }
  });

  // ── Placeholders ──────────────────────────────────────────────────────────

  async function renderPlaceholders() {
    const placeholders = await StannaStorage.getPlaceholders();
    placeholderGrid.innerHTML = Object.entries(PLACEHOLDER_LABELS).map(([key, label]) => `
      <div class="grid-item">
        <label>${escapeHtml(label)}</label>
        <input type="text" class="placeholder-input" data-type="${key}" value="${escapeHtml(placeholders[key] || '')}">
      </div>`).join('');
  }

  $('save-placeholders-btn').addEventListener('click', async () => {
    const newPlaceholders = {};
    placeholderGrid.querySelectorAll('.placeholder-input').forEach(input => {
      newPlaceholders[input.dataset.type] = val(input);
    });
    await StannaStorage.setPlaceholders(newPlaceholders);
    showToast('Placeholders saved');
  });

  // ── Keywords ──────────────────────────────────────────────────────────────

  async function renderKeywords() {
    const keywords = await StannaStorage.getCustomKeywords();
    if (!keywords.length) {
      keywordList.innerHTML = '<div class="empty-state">No custom keywords added yet</div>';
      return;
    }

    keywordList.innerHTML = keywords.map(k => `
      <span class="chip">
        ${escapeHtml(k)}
        <span class="chip-remove" data-keyword="${escapeHtml(k)}">×</span>
      </span>`).join('');

    keywordList.querySelectorAll('.chip-remove').forEach(btn => {
      btn.addEventListener('click', async () => {
        const keyword = btn.dataset.keyword;
        await StannaStorage.removeKeyword(keyword);
        showToast(`Removed "${keyword}"`);
        renderKeywords();
      });
    });
  }

  async function addKeyword() {
    const keyword = val(keywordInput);
    if (!keyword) { showToast('Please enter a keyword', 'error'); return; }

    const added = await StannaStorage.addKeyword(keyword);
    if (added) {
      showToast(`Added "${keyword}"`);
      keywordInput.value = '';
      renderKeywords();
    } else {
      showToast('Already exists', 'error');
    }
  }

  $('add-keyword-btn').addEventListener('click', addKeyword);
  keywordInput.addEventListener('keydown', e => { if (e.key === 'Enter') addKeyword(); });

  // ── Patterns ──────────────────────────────────────────────────────────────

  async function renderPatterns() {
    const patterns = await StannaStorage.getCustomPatterns();
    if (!patterns.length) {
      patternList.innerHTML = '<div class="empty-state">No custom patterns configured</div>';
      return;
    }

    patternList.innerHTML = patterns.map(p => `
      <div class="item">
        <div class="item-info">
          <div class="item-name">${escapeHtml(p.label || p.name)}</div>
          <div class="item-url">${escapeHtml(p.regex)} ➔ ${escapeHtml(p.placeholder || '[REDACTED]')}</div>
        </div>
        <button class="btn-danger btn-small pattern-delete" data-id="${p.id}">Delete</button>
      </div>`).join('');

    patternList.querySelectorAll('.pattern-delete').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (confirm('Delete this pattern?')) {
          await StannaStorage.removePattern(btn.dataset.id);
          showToast('Pattern deleted');
          renderPatterns();
        }
      });
    });
  }

  $('add-pattern-btn').addEventListener('click', async () => {
    const name  = val(patternName);
    const regex = val(patternRegex);
    if (!name || !regex) { showToast('Name and regex are required', 'error'); return; }

    const result = await StannaStorage.addPattern({
      name,
      label:       val(patternLabel) || name,
      regex,
      placeholder: val(patternPlaceholder) || '[REDACTED]'
    });

    if (result.success) {
      showToast('Pattern added');
      clear(patternName, patternLabel, patternRegex, patternPlaceholder);
      renderPatterns();
    } else {
      showToast(result.error, 'error');
    }
  });

  // ── Settings ──────────────────────────────────────────────────────────────

  async function loadSettings() {
    const s = await StannaStorage.getSettings();
    settingEnabled.checked = s.enabled;
    settingBuiltin.checked = s.checkBuiltInPatterns;
  }

  settingEnabled.addEventListener('change', async () => {
    await StannaStorage.updateSettings({ enabled: settingEnabled.checked });
    showToast(settingEnabled.checked ? 'Stanna enabled' : 'Stanna disabled');
  });

  settingBuiltin.addEventListener('change', async () => {
    await StannaStorage.updateSettings({ checkBuiltInPatterns: settingBuiltin.checked });
    showToast(settingBuiltin.checked ? 'Patterns enabled' : 'Patterns disabled');
  });

  // ── Import / Export ───────────────────────────────────────────────────────

  $('export-btn').addEventListener('click', async () => {
    const data = await StannaStorage.exportAll();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = `stanna-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Settings exported');
  });

  $('import-btn').addEventListener('click', () => importFile.click());

  importFile.addEventListener('change', async e => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      await StannaStorage.importAll(data);
      showToast('Settings imported');
      await Promise.all([renderSites(), renderKeywords(), renderPatterns(), renderPlaceholders(), loadSettings()]);
    } catch {
      showToast('Invalid backup file', 'error');
    }
    importFile.value = '';
  });

  $('clear-btn').addEventListener('click', async () => {
    if (confirm('Clear all settings and reset to defaults?')) {
      await StannaStorage.clearAll();
      showToast('All data cleared');
      await Promise.all([renderSites(), renderKeywords(), renderPatterns(), renderPlaceholders(), loadSettings()]);
    }
  });

  // ── Init ──────────────────────────────────────────────────────────────────
  await Promise.all([renderSites(), renderPlaceholders(), renderKeywords(), renderPatterns(), loadSettings()]);
});
