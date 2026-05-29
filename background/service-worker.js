chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') {
    chrome.storage.local.set({
      hourlyRate: 75,
      currency: 'USD',
      position: 'bottom-right',
      opacity: 0.92,
      manualCount: 0,
    });
  }
});
