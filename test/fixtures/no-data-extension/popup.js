const defaults = await fetch('defaults.json').then((r) => r.json());
const { theme } = await chrome.storage.local.get({ theme: defaults.theme });
document.getElementById('count').innerText = `Theme: ${theme}`;
