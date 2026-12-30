// Background service worker: handles Alt+L Boss Key toggle across all tabs
chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'toggle-bar') return;
  const { settings } = await chrome.storage.local.get('settings');
  const current = settings || {};
  const nextVisible = current.visible === false ? true : false;
  await chrome.storage.local.set({
    settings: { ...current, visible: nextVisible }
  });
});
