// Opens the side panel from the toolbar icon, and only enables it on Dojo coding workouts.

import { isWorkoutUrl } from './shared/paths';
import type { PageToolbarMessage, WhoAmIMessage } from './shared/messages';

// The toolbar icon toggles the in-page overlay; the side panel stays as a fallback
// (Chrome's side-panel menu).
chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: false })
  .catch((err) => console.error('[dojo-coach] setPanelBehavior failed', err));

function updatePanelForTab(tabId: number, url: string | undefined): void {
  chrome.sidePanel
    .setOptions({ tabId, path: 'sidepanel.html', enabled: isWorkoutUrl(url) })
    .catch((err) => console.error('[dojo-coach] setOptions failed', err));
}

chrome.action.onClicked.addListener((tab) => {
  if (tab.id === undefined || !isWorkoutUrl(tab.url)) return;
  chrome.tabs
    .sendMessage(tab.id, { type: 'TOGGLE_OVERLAY' } satisfies PageToolbarMessage)
    .catch((err) => console.warn('[dojo-coach] could not toggle the overlay', err));
});

// An overlay iframe asks which tab it lives in (it can't use chrome.tabs.query's "active tab",
// because a background tab's overlay must keep showing its own challenge).
chrome.runtime.onMessage.addListener((msg: WhoAmIMessage, sender, sendResponse) => {
  if (msg?.type !== 'WHO_AM_I') return;
  sendResponse(sender.tab?.id ?? null);
});

// Fires on full loads and on SPA navigations (history.pushState) too.
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.url || changeInfo.status === 'complete') {
    updatePanelForTab(tabId, tab.url);
  }
});

// Reloading the extension cuts off the content scripts already running in open
// tabs. Inject fresh copies so open Dojo tabs keep working without a page reload.
async function injectContentScripts(tabId: number): Promise<void> {
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: ['content-main.js'], world: 'MAIN' });
    await chrome.scripting.executeScript({ target: { tabId }, files: ['content-isolated.js'] });
  } catch (err) {
    console.warn('[dojo-coach] could not inject into tab', tabId, err);
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  const tabs = await chrome.tabs.query({});
  for (const tab of tabs) {
    if (tab.id === undefined) continue;
    updatePanelForTab(tab.id, tab.url);
    if (tab.url?.startsWith('https://kalvium.community/')) void injectContentScripts(tab.id);
  }
});
