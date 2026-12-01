// Opens the side panel from the toolbar icon, and only enables it on Dojo pages.

const DOJO_URL = /^https:\/\/kalvium\.community\/dojo(\/|$|\?|#)/;

chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((err) => console.error('[dojo-coach] setPanelBehavior failed', err));

function updatePanelForTab(tabId: number, url: string | undefined): void {
  chrome.sidePanel
    .setOptions({ tabId, path: 'sidepanel.html', enabled: !!url && DOJO_URL.test(url) })
    .catch((err) => console.error('[dojo-coach] setOptions failed', err));
}

// Fires on full loads and on SPA navigations (history.pushState) too.
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.url || changeInfo.status === 'complete') {
    updatePanelForTab(tabId, tab.url);
  }
});

chrome.runtime.onInstalled.addListener(async () => {
  const tabs = await chrome.tabs.query({});
  for (const tab of tabs) {
    if (tab.id !== undefined) updatePanelForTab(tab.id, tab.url);
  }
});
