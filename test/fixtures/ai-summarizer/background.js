chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg.type !== 'summarize') return;
  chrome.storage.local.get('apiKey').then(({ apiKey }) =>
    fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'gpt-4o-mini', messages: [{ role: 'user', content: msg.text }] }),
    })
      .then((r) => r.json())
      .then(reply),
  );
  return true;
});
