/**
 * Stanna - PII Detector
 * Loaded as a content script alongside storage.js.
 */
const StannaDetector = {
  PATTERNS: {
    email:         { regex: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,           label: 'Email Address' },
    phone:         { regex: /(\+?1[-.s]?)?(\(?\d{3}\)?[-.\s]?)?\d{3}[-.\s]?\d{4}/g,      label: 'Phone Number' },
    ssn:           { regex: /\b\d{3}[-.\s]?\d{2}[-.\s]?\d{4}\b/g,                          label: 'Social Security Number' },
    creditCard:    { regex: /\b(?:\d{4}[-.\s]?){3}\d{4}\b/g,                               label: 'Credit Card Number' },
    ipAddress:     { regex: /\b(?:\d{1,3}\.){3}\d{1,3}\b/g,                                label: 'IP Address' },
    dateOfBirth:   { regex: /\b(0?[1-9]|1[0-2])[\/\-](0?[1-9]|[12]\d|3[01])[\/\-](19|20)\d{2}\b/g, label: 'Date (possible DOB)' },
    streetAddress: { regex: /\b\d{1,5}\s+[\w\s]+(?:street|st|avenue|ave|road|rd|boulevard|blvd|drive|dr|lane|ln|way|court|ct)\b/gi, label: 'Street Address' },
    passport:      { regex: /\b[A-Z]{1,2}\d{6,9}\b/g,                                      label: 'Possible Passport Number' },
    bankAccount:   { regex: /\b\d{8,17}\b/g,                                                label: 'Possible Bank Account Number', requireContext: true }
  },

  SENSITIVE_KEYWORDS: [
    'social security', 'ssn', 'date of birth', 'dob', 'birthday',
    'credit card', 'bank account', 'routing number', 'passport',
    'driver license', 'home address', 'my address', 'i live at',
    'my phone', 'my email', 'my name is', 'full name'
  ],

  HIGH_RISK_TYPES: ['ssn', 'creditCard', 'bankAccount', 'passport'],

  // Loaded from storage on first scan
  _customKeywords: null,
  _customPatterns: null,
  _placeholders:   null,
  _settings:       null,

  async _load() {
    if (!this._settings) {
      this._customKeywords = await StannaStorage.getCustomKeywords();
      this._customPatterns = await StannaStorage.getCustomPatterns();
      this._placeholders   = await StannaStorage.getPlaceholders();
      this._settings       = await StannaStorage.getSettings();
    }
  },

  /** Force reload from storage (call after settings change). */
  reset() {
    this._settings = null;
  },

  // ── Helpers ───────────────────────────────────────────────────────────────

  _maskValue(value) {
    if (value.length <= 4) return '****';
    return value.slice(0, 2) + '*'.repeat(value.length - 4) + value.slice(-2);
  },

  _isLikelyPII(type, match, text) {
    if (type === 'ipAddress') {
      return match.split('.').every(p => +p <= 255);
    }
    if (type === 'bankAccount') {
      return /account|routing|bank|transfer/.test(text.toLowerCase());
    }
    if (type === 'phone') {
      return match.replace(/\D/g, '').length >= 10;
    }
    return true;
  },

  _calculateRisk(findings) {
    if (!findings.length) return 'none';
    if (findings.some(f => this.HIGH_RISK_TYPES.includes(f.type))) return 'high';
    if (findings.length >= 3) return 'high';
    if (findings.length >= 2) return 'medium';
    return 'low';
  },

  _escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  },

  _uniqueMatches(text, regex) {
    return [...new Set(text.match(new RegExp(regex.source, regex.flags)) || [])];
  },

  // ── Public API ────────────────────────────────────────────────────────────

  async scan(text) {
    await this._load();

    if (!this._settings.enabled) {
      return { hasPII: false, findings: [], riskLevel: 'none' };
    }

    const findings = [];
    const lower    = text.toLowerCase();

    const allKeywords = [...this.SENSITIVE_KEYWORDS, ...this._customKeywords];
    const hasContext  = allKeywords.some(k => lower.includes(k.toLowerCase()));

    // Custom keyword hits
    for (const keyword of this._customKeywords) {
      if (!lower.includes(keyword.toLowerCase())) continue;
      const regex   = new RegExp(this._escapeRegex(keyword), 'gi');
      const matches = [...new Set(text.match(regex) || [])];
      for (const match of matches) {
        findings.push({
          type:        'customKeyword',
          label:       `Custom Keyword: "${keyword}"`,
          value:       match,
          original:    match,
          placeholder: this._placeholders.customKeyword || '[REDACTED]',
          isCustom:    true
        });
      }
    }

    // Built-in pattern hits
    if (this._settings.checkBuiltInPatterns) {
      for (const [type, cfg] of Object.entries(this.PATTERNS)) {
        if (cfg.requireContext && !hasContext) continue;
        for (const match of this._uniqueMatches(text, cfg.regex)) {
          if (this._isLikelyPII(type, match, text)) {
            findings.push({
              type,
              label:       cfg.label,
              value:       this._maskValue(match),
              original:    match,
              placeholder: this._placeholders[type] || '[REDACTED]'
            });
          }
        }
      }
    }

    // Custom regex pattern hits
    for (const pattern of this._customPatterns) {
      if (!pattern.enabled) continue;
      try {
        for (const match of this._uniqueMatches(text, new RegExp(pattern.regex, 'gi'))) {
          findings.push({
            type:        `custom_${pattern.id}`,
            label:       pattern.label,
            value:       this._maskValue(match),
            original:    match,
            placeholder: pattern.placeholder || '[REDACTED]',
            isCustom:    true
          });
        }
      } catch (e) {
        console.error('Stanna: Invalid pattern', pattern.name, e);
      }
    }

    return {
      hasPII:    findings.length > 0,
      findings,
      riskLevel: this._calculateRisk(findings)
    };
  },

  replaceWithPlaceholders(text, findings) {
    // Longest match first to avoid partial replacements
    const sorted = [...findings].sort((a, b) => b.original.length - a.original.length);
    return sorted.reduce((result, f) => {
      return result.replace(new RegExp(this._escapeRegex(f.original), 'g'), f.placeholder);
    }, text);
  }
};

if (typeof window !== 'undefined') {
  window.StannaDetector = StannaDetector;
}
