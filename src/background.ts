chrome.runtime.onInstalled.addListener(() => {
  console.log("[RedNoteChrome] Extension installed.");
});

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab.id) return;
  console.log("[RedNoteChrome] Action clicked on tab:", tab.id);
});

