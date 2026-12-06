// META PODCAST AI — service worker
const panel = () => chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
chrome.runtime.onInstalled.addListener(panel);
chrome.runtime.onStartup.addListener(panel);
