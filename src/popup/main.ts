const statusEl = document.querySelector<HTMLParagraphElement>("#status");
const button = document.querySelector<HTMLButtonElement>("#btn");

if (!statusEl || !button) {
  throw new Error("Popup elements not found.");
}

button.addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  statusEl.textContent = tab?.url ?? "No active tab URL";
});
