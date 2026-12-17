const text = document.body.innerText.slice(0, 20000);
chrome.runtime.sendMessage({ type: 'summarize', text });
