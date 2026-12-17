const GA_ENDPOINT = 'https://www.google-analytics.com/mp/collect';
const MEASUREMENT_ID = 'G-XXXXXXX';

async function track(name, params) {
  const { clientId } = await chrome.storage.sync.get('clientId');
  await fetch(`${GA_ENDPOINT}?measurement_id=${MEASUREMENT_ID}&api_secret=secret`, {
    method: 'POST',
    body: JSON.stringify({ client_id: clientId, events: [{ name, params }] }),
  });
}

chrome.alarms.onAlarm.addListener(async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  await track('reading_tick', { domain: new URL(tab.url).hostname });
});
