/**
 * Stanna - Background Script
 * Handles storage change events and reloads detector state in all tabs.
 */
browser.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;

  const relevantKeys = [
    'stanna_settings',
    'stanna_custom_keywords',
    'stanna_custom_patterns',
    'stanna_placeholders'
  ];

  if (relevantKeys.some(k => k in changes)) {
    // Signal all content scripts to reload their cached settings
    browser.tabs.query({}).then(tabs => {
      for (const tab of tabs) {
        browser.tabs.sendMessage(tab.id, { type: 'STANNA_RELOAD' }).catch(() => {
          // Tab may not have the content script — ignore
        });
      }
    });
  }
});
