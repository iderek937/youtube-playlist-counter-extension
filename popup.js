async function showSummary() {
  const status = document.querySelector('p');
  try {
    const [tab] = await chrome.tabs.query({active:true, currentWindow:true});
    const data = await chrome.tabs.sendMessage(tab.id, 'playlist-summary');
    if (data.error) {
      status.textContent = data.error;
      return;
    }
    document.querySelector('strong').textContent =
      data.count + (data.count === 1 ? ' video loaded' : ' videos loaded');
    for (const [speed, time] of data.times) {
      const row = document.createElement('div');
      row.textContent = speed + '×';
      const value = document.createElement('b');
      value.textContent = time;
      row.append(value);
      document.querySelector('main').append(row);
    }
    status.textContent = 'Loaded videos only · h:mm:ss' +
      (data.missing ? ' · ' + data.missing + ' without duration excluded' : '');
  } catch {
    status.textContent = 'Open www.youtube.com in this tab and refresh the page. Check that Playlist Pace has access to YouTube.';
  }
}
showSummary();
