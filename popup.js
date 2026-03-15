document.addEventListener('DOMContentLoaded', async () => {
  const $ = id => document.getElementById(id);

  const statusEl           = $('status');
  const siteCountEl        = $('site-count');
  const keywordCountEl     = $('keyword-count');
  const patternCountEl     = $('pattern-count');
  const keywordTags        = $('keyword-tags-container');
  const quickKeywordInput  = $('quick-keyword');
  const addBtn             = $('add-btn');
  const currentSiteWrap    = $('current-site-container');
  const currentSiteUrl     = $('current-site-url');
  const addCurrentSiteBtn  = $('add-current-site-btn');
  const toast              = $('toast');

  let currentHostname = null;

  // ── Utilities ────────────────────────────────────────────────────────────

  function escapeHtml(text) {
    const d = document.createElement('div');
    d.textContent = text;
    return d.innerHTML;
  }

  function showToast(message, isError = false) {
    // Notifications disabled per user request
  }

  // ── Render ───────────────────────────────────────────────────────────────

  async function render() {
    const [sites, keywords, patterns, settings] = await Promise.all([
      StannaStorage.getProtectedSites(),
      StannaStorage.getCustomKeywords(),
      StannaStorage.getCustomPatterns(),
      StannaStorage.getSettings()
    ]);

    siteCountEl.textContent    = sites.filter(s => s.enabled).length;
    keywordCountEl.textContent = keywords.length;
    patternCountEl.textContent = patterns.length;

    // Keyword tags (max 8 shown)
    if (!keywords.length) {
      keywordTags.innerHTML = '<div class="empty-keywords">No keywords yet</div>';
    } else {
      const visible = keywords.slice(0, 8);
      const overflow = keywords.length > 8 ? `<span class="keyword-tag">+${keywords.length - 8} more</span>` : '';
      keywordTags.innerHTML = visible.map(k => `
        <span class="keyword-tag">
          ${escapeHtml(k)}
          <button class="keyword-tag-remove" data-keyword="${escapeHtml(k)}">×</button>
        </span>`).join('') + overflow;

      keywordTags.querySelectorAll('.keyword-tag-remove').forEach(btn => {
        btn.addEventListener('click', async () => {
          await StannaStorage.removeKeyword(btn.dataset.keyword);
          showToast(`Removed "${btn.dataset.keyword}"`);
          render();
        });
      });
    }

    // Current-tab status
    try {
      const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
      const url = tab?.url || '';

      if (url.startsWith('http')) {
        currentHostname = new URL(url).hostname.replace('www.', '');
        const { isProtected: protected_, site } = await StannaStorage.isHostnameProtected(currentHostname);

        if (!settings.enabled) {
          statusEl.className = 'status disabled';
          statusEl.textContent = '⏸️ Stanna is disabled';
        } else if (protected_) {
          statusEl.className = 'status active';
          statusEl.textContent = `✅ Active on ${site.name}`;
          currentSiteWrap.style.display = 'none';
        } else {
          statusEl.className = 'status inactive';
          statusEl.textContent = '💤 Site not in protected list';
          currentSiteUrl.textContent = currentHostname;
          currentSiteWrap.style.display = 'flex';
        }
      } else {
        statusEl.className = 'status inactive';
        statusEl.textContent = '💤 Not a web page';
        currentSiteWrap.style.display = 'none';
      }
    } catch {
      statusEl.className = 'status inactive';
      statusEl.textContent = '💤 Unable to check page';
      currentSiteWrap.style.display = 'none';
    }
  }

  // ── Actions ──────────────────────────────────────────────────────────────

  addCurrentSiteBtn.addEventListener('click', async () => {
    if (!currentHostname) return;
    const result = await StannaStorage.addProtectedSite(currentHostname);
    showToast(result.success ? `Added ${result.hostname}` : result.error, !result.success);
    render();
  });

  async function addKeyword() {
    const keyword = quickKeywordInput.value.trim();
    if (!keyword) { showToast('Enter a keyword', true); return; }
    const added = await StannaStorage.addKeyword(keyword);
    if (added) {
      showToast(`Added "${keyword}"`);
      quickKeywordInput.value = '';
    } else {
      showToast('Already exists', true);
    }
    render();
  }

  addBtn.addEventListener('click', addKeyword);
  quickKeywordInput.addEventListener('keypress', e => { if (e.key === 'Enter') addKeyword(); });
  $('open-settings').addEventListener('click', () => browser.runtime.openOptionsPage());

  await render();
});
