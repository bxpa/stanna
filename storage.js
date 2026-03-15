/**
 * Stanna - Storage helper for persistent settings
 */
const StannaStorage = {
  KEYS: {
    CUSTOM_KEYWORDS:  'stanna_custom_keywords',
    CUSTOM_PATTERNS:  'stanna_custom_patterns',
    SETTINGS:         'stanna_settings',
    PLACEHOLDERS:     'stanna_placeholders',
    PROTECTED_SITES:  'stanna_protected_sites'
  },

  DEFAULT_SITES: [
    { url: 'chat.openai.com',       name: 'ChatGPT' },
    { url: 'claude.ai',             name: 'Claude' },
    { url: 'gemini.google.com',     name: 'Gemini' },
    { url: 'copilot.microsoft.com', name: 'Copilot' },
  ],

  DEFAULT_PLACEHOLDERS: {
    email:         'example@email.com',
    phone:         '(555) 123-4567',
    ssn:           '000-00-0000',
    creditCard:    '4111-1111-1111-1111',
    streetAddress: '123 Main Street',
    dateOfBirth:   '01/01/1990',
    ipAddress:     '192.168.1.1',
    passport:      'AB1234567',
    bankAccount:   '00000000000',
    customKeyword: '[REDACTED]'
  },

  DEFAULT_SETTINGS: {
    enabled:             true,
    showNotifications:   true,
    checkBuiltInPatterns: true
  },

  // ── Generic storage helpers ──────────────────────────────────────────────

  async _get(key, fallback) {
    try {
      const result = await browser.storage.local.get(key);
      return result[key] !== undefined ? result[key] : fallback;
    } catch (e) {
      console.error('StannaStorage: Error reading', key, e);
      return fallback;
    }
  },

  async _set(key, value) {
    try {
      await browser.storage.local.set({ [key]: value });
      return true;
    } catch (e) {
      console.error('StannaStorage: Error writing', key, e);
      return false;
    }
  },

  // ── Protected sites ──────────────────────────────────────────────────────

  async getProtectedSites() {
    const stored = await this._get(this.KEYS.PROTECTED_SITES, null);
    return stored ?? [...this.DEFAULT_SITES];
  },

  async setProtectedSites(sites) {
    return this._set(this.KEYS.PROTECTED_SITES, sites);
  },

  _normaliseHostname(input) {
    try {
      const url = input.includes('://') ? input : `https://${input}`;
      return new URL(url).hostname.replace(/^www\./, '');
    } catch {
      return input.replace(/^www\./, '').split('/')[0].trim();
    }
  },

  async addProtectedSite(input, name = null) {
    const hostname = this._normaliseHostname(input);
    if (!hostname) return { success: false, error: 'Invalid URL' };

    const sites = await this.getProtectedSites();
    if (sites.some(s => s.url === hostname)) {
      return { success: false, error: 'Site already in list' };
    }

    sites.push({ url: hostname, name: name || hostname });
    await this.setProtectedSites(sites);
    return { success: true, hostname };
  },

  async removeProtectedSite(url) {
    const sites = await this.getProtectedSites();
    await this.setProtectedSites(sites.filter(s => s.url !== url));
    return true;
  },

  async toggleProtectedSite(url, enabled) {
    const sites = await this.getProtectedSites();
    const site = sites.find(s => s.url === url);
    if (site) {
      site.enabled = enabled;
      await this.setProtectedSites(sites);
    }
    return true;
  },

  async isHostnameProtected(hostname) {
    const sites = await this.getProtectedSites();
    const clean = hostname.replace(/^www\./, '');
    const site = sites.find(s => s.url === clean || clean.endsWith(`.${s.url}`));
    return { isProtected: !!site, site: site || null };
  },

  async resetSitesToDefaults() {
    await this.setProtectedSites([...this.DEFAULT_SITES]);
    return true;
  },

  // ── Placeholders ─────────────────────────────────────────────────────────

  async getPlaceholders() {
    const stored = await this._get(this.KEYS.PLACEHOLDERS, {});
    return { ...this.DEFAULT_PLACEHOLDERS, ...stored };
  },

  async setPlaceholders(placeholders) {
    return this._set(this.KEYS.PLACEHOLDERS, placeholders);
  },

  async updatePlaceholder(type, value) {
    const p = await this.getPlaceholders();
    p[type] = value;
    return this.setPlaceholders(p);
  },

  // ── Custom keywords ───────────────────────────────────────────────────────

  async getCustomKeywords() {
    return this._get(this.KEYS.CUSTOM_KEYWORDS, []);
  },

  async setCustomKeywords(keywords) {
    return this._set(this.KEYS.CUSTOM_KEYWORDS, keywords);
  },

  async addKeyword(keyword) {
    const normalised = keyword.trim().toLowerCase();
    if (!normalised) return false;
    const keywords = await this.getCustomKeywords();
    if (keywords.includes(normalised)) return false;
    keywords.push(normalised);
    await this.setCustomKeywords(keywords);
    return true;
  },

  async removeKeyword(keyword) {
    const normalised = keyword.trim().toLowerCase();
    const keywords = await this.getCustomKeywords();
    const next = keywords.filter(k => k !== normalised);
    if (next.length === keywords.length) return false;
    await this.setCustomKeywords(next);
    return true;
  },

  // ── Custom patterns ───────────────────────────────────────────────────────

  async getCustomPatterns() {
    return this._get(this.KEYS.CUSTOM_PATTERNS, []);
  },

  async setCustomPatterns(patterns) {
    return this._set(this.KEYS.CUSTOM_PATTERNS, patterns);
  },

  async addPattern({ name, label, regex, placeholder }) {
    if (!name || !regex) return { success: false, error: 'Name and regex are required' };

    try { new RegExp(regex, 'gi'); }
    catch { return { success: false, error: 'Invalid regex pattern' }; }

    const patterns = await this.getCustomPatterns();
    if (patterns.some(p => p.name === name)) {
      return { success: false, error: 'A pattern with this name already exists' };
    }

    patterns.push({
      id:          Date.now().toString(),
      name,
      regex,
      label:       label || name,
      placeholder: placeholder || '[REDACTED]',
      enabled:     true,
      createdAt:   new Date().toISOString()
    });

    await this.setCustomPatterns(patterns);
    return { success: true };
  },

  async removePattern(patternId) {
    const patterns = await this.getCustomPatterns();
    await this.setCustomPatterns(patterns.filter(p => p.id !== patternId));
    return true;
  },

  async togglePattern(patternId, enabled) {
    const patterns = await this.getCustomPatterns();
    const pattern = patterns.find(p => p.id === patternId);
    if (pattern) {
      pattern.enabled = enabled;
      await this.setCustomPatterns(patterns);
    }
    return true;
  },

  // ── Settings ──────────────────────────────────────────────────────────────

  async getSettings() {
    const stored = await this._get(this.KEYS.SETTINGS, {});
    return { ...this.DEFAULT_SETTINGS, ...stored };
  },

  async updateSettings(patch) {
    const current = await this.getSettings();
    const updated = { ...current, ...patch };
    await this._set(this.KEYS.SETTINGS, updated);
    return updated;
  },

  // ── Import / Export ───────────────────────────────────────────────────────

  async exportAll() {
    return {
      keywords:    await this.getCustomKeywords(),
      patterns:    await this.getCustomPatterns(),
      settings:    await this.getSettings(),
      placeholders: await this.getPlaceholders(),
      sites:       await this.getProtectedSites(),
      exportedAt:  new Date().toISOString()
    };
  },

  async importAll(data) {
    if (data.keywords)    await this.setCustomKeywords(data.keywords);
    if (data.patterns)    await this.setCustomPatterns(data.patterns);
    if (data.settings)    await this.updateSettings(data.settings);
    if (data.placeholders) await this.setPlaceholders(data.placeholders);
    if (data.sites)       await this.setProtectedSites(data.sites);
    return true;
  },

  async clearAll() {
    await browser.storage.local.clear();
    return true;
  }
};

if (typeof window !== 'undefined') {
  window.StannaStorage = StannaStorage;
}
