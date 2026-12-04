// The toolbar icon toggles the overlay, and the side panel is enabled only on practice pages of the
// supported sites (Dojo workouts, LeetCode problems, HackerRank challenges): hard rule 7.

import { isPracticeUrl } from './shared/paths';
import type { PageToolbarMessage, WhoAmIMessage } from './shared/messages';

// The toolbar icon toggles the in-page overlay; the side panel stays as a fallback
// (Chrome's side-panel menu).
chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: false })
  .catch((err) => console.error('[dojo-coach] setPanelBehavior failed', err));

function updatePanelForTab(tabId: number, url: string | undefined): void {
  chrome.sidePanel
    .setOptions({ tabId, path: 'sidepanel.html', enabled: isPracticeUrl(url) })
    .catch((err) => console.error('[dojo-coach] setOptions failed', err));
}

chrome.action.onClicked.addListener((tab) => {
  if (tab.id === undefined || !isPracticeUrl(tab.url)) return;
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
// tabs. Inject fresh copies so open tabs keep working without a page reload.
async function injectContentScripts(tabId: number): Promise<void> {
  try {
    // HackerRank blocks extensions from its editor (and logs a security event), so the editor
    // reader never runs there; coaching on HackerRank uses the problem and the test results only.
    const host = (await chrome.tabs.get(tabId)).url ?? '';
    if (!/^https:\/\/www\.hackerrank\.com\//.test(host))
      await chrome.scripting.executeScript({ target: { tabId }, files: ['content-main.js'], world: 'MAIN' });
    await chrome.scripting.executeScript({ target: { tabId }, files: ['content-isolated.js'] });
  } catch (err) {
    console.warn('[dojo-coach] could not inject into tab', tabId, err);
  }
}

// Only the three supported sites get content scripts (see manifest.json).
const isSupportedHost = (url: string | undefined) =>
  !!url && ['https://kalvium.community/', 'https://leetcode.com/', 'https://www.hackerrank.com/'].some((h) => url.startsWith(h));

chrome.runtime.onInstalled.addListener(async () => {
  const tabs = await chrome.tabs.query({});
  for (const tab of tabs) {
    if (tab.id === undefined) continue;
    updatePanelForTab(tab.id, tab.url);
    if (isSupportedHost(tab.url)) void injectContentScripts(tab.id);
  }
});
