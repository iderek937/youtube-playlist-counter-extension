(() => {
  const speeds = [1, 1.25, 1.5, 1.75, 2];
  const host = document.createElement('div');
  const shadow = host.attachShadow({mode: 'open'});
  function add(parent, tag, text = '') {
    const node = document.createElement(tag);
    node.textContent = text;
    parent.append(node);
    return node;
  }
  add(shadow, 'style', `
      :host {display:block; margin:0 0 14px; container-type:inline-size}
      section {background:#f6f7fa;color:#171922;border:1px solid #dedfe4;
        border-radius:16px;padding:14px 16px;font:14px/1.4 Roboto,Arial,sans-serif}
      header,footer {display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
      b {display:flex;align-items:center;gap:8px;font-size:16px}
      :host([sidebar]) {margin:12px 0 0;width:100%;flex:none}
      :host([sidebar]) section {background:#0004;color:white;border-color:#fff3;padding:10px}
      :host([sidebar]) main {grid-template-columns:repeat(4,1fr);margin:6px 0;gap:4px}
      :host([sidebar]) div {padding:4px 0;background:#ffffff14}
      :host([sidebar]) div:first-child {grid-column:1/-1;display:flex;align-items:center;justify-content:center;gap:10px}
      :host([sidebar]) strong {font-size:13px}
      :host([sidebar]) b {font-size:14px}
      @container(max-width:255px) {:host([sidebar]) main {grid-template-columns:repeat(2,1fr)}}
      select {background:transparent;color:inherit;border:1px solid #8888;
        border-radius:8px;padding:5px;font:inherit;cursor:pointer}
      main {display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin:12px 0}
      div {background:#8881;border-radius:10px;text-align:center;padding:8px 0}
      div:first-child {background:#e2214315}
      strong {display:block;font-size:16px;font-variant-numeric:tabular-nums}
      footer,span {font-size:12px;opacity:.8}
      @container(max-width:510px) {
        main {grid-template-columns:repeat(4,1fr)}
        div:first-child {grid-column:1/-1;display:flex;justify-content:center;align-items:center;gap:10px}
        strong {font-size:13px}
      }
      @container(max-width:340px) {main {grid-template-columns:repeat(2,1fr)}}
      :host([dark]) {color-scheme:dark}
      :host([dark]) section {background:#212124;color:#fafafa;border-color:#38383d}
`);
  const section = add(shadow, 'section');
  section.setAttribute('aria-label', 'Playlist viewing time');
  const header = add(section, 'header');
  add(add(header, 'b'), 'output');
  const select = add(header, 'select');
  select.setAttribute('aria-label', 'Calculate viewing time for');
  add(select, 'option', 'Full playlist');
  add(select, 'option', 'Time left');
  const main = add(section, 'main');
  for (const speed of speeds) {
    const cell = add(main, 'div');
    add(cell, 'span', speed + '×');
    add(cell, 'strong');
  }
  add(section, 'footer');
  const mode = shadow.querySelector('select');
  const times = shadow.querySelectorAll('strong');

  function parseClock(text) {
    const value = text.normalize('NFKC').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
      .trim().replace(/\s*:\s*/g, ':');
    // Some overlays repeat the same timestamp in hidden accessibility markup.
    // Match a single valid clock and allow only exact copies after it.
    const match = /^(\d+:(?:[0-5]\d:)?[0-5]\d)(?:\s*\1)*$/.exec(value);
    if (!match) return null;
    const seconds = match[1].split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
    return Number.isSafeInteger(seconds) ? seconds : null;
  }

  function duration(row) {
    for (const badge of row.querySelectorAll(
      'ytd-thumbnail-overlay-time-status-renderer, .yt-badge-shape__text, .ytBadgeShapeBadgeText, yt-thumbnail-badge-view-model, #length, #time-status'
    )) {
      for (const label of badge.querySelectorAll('#text, .yt-badge-shape__text, .ytBadgeShapeBadgeText')) {
        const seconds = parseClock(label.textContent);
        if (seconds !== null) return seconds;
      }
      const seconds = parseClock(badge.textContent);
      if (seconds !== null) return seconds;
    }
    return null;
  }

  function format(seconds) {
    const n = Math.ceil(seconds);
    const pad = x => String(x).padStart(2,'0');
    return [Math.floor(n/3600), pad(Math.floor(n/60)%60), pad(n%60)].join(':');
  }

  let rows = [], lengths = [], player, current = -1;
  function render() {
    const remaining = mode.selectedIndex === 1;
    if (remaining && player.closest('.ad-showing')) {
      shadow.querySelector('footer').textContent = 'Time left paused during ads';
      return;
    }
    const start = remaining ? current : 0;
    const values = lengths.slice(start);
    const missing = values.filter(n => n === null).length;
    let seconds = values.reduce((sum,n) => sum + (n ?? 0), 0);
    if (remaining && values[0] != null)
      seconds -= Math.min(values[0], player.currentTime);
    times.forEach((el,i) => {
      const value = missing === values.length ? '—' : format(seconds / speeds[i]);
      if (el.textContent !== value) el.textContent = value;
    });
    shadow.querySelector('output').textContent = rows.length + (rows.length === 1 ? ' video' : ' videos') + ' loaded';
    shadow.querySelector('footer').textContent = [
      remaining ? 'From current position' : 'Loaded videos only',
      missing ? missing + ' without duration excluded' : '',
      'h:mm:ss'
    ].filter(Boolean).join(' · ');
  }

  function refresh() {
    const url = new URL(location.href);
    const watch = url.pathname === '/watch';
    rows = [];
    if (!url.searchParams.has('list') || !(watch || url.pathname === '/playlist'))
      return host.remove();
    const selector = watch ? 'ytd-playlist-panel-renderer' : 'ytd-playlist-video-list-renderer';
    const rowSelector = watch ? 'ytd-playlist-panel-video-renderer' : 'ytd-playlist-video-renderer';
    const candidates = [...document.querySelectorAll(rowSelector)]
      .filter(row => !row.closest('ytd-browse[hidden], ytd-watch-flexy[hidden]'));
    const first = candidates.find(row => row.getClientRects().length) || candidates[0];
    let list = first?.closest(selector);
    if (first) {
      rows = list ? [...list.querySelectorAll(rowSelector)] : candidates;
      list ||= first;
    } else {
      const links = document.querySelectorAll('a[href*="list="][href*="index="]');
      const indexed = new Map();
      for (const link of links) {
        const params = new URL(link.href, url).searchParams;
        if (params.get('list') !== url.searchParams.get('list')) continue;
        const row = link.closest('yt-lockup-view-model, ytd-rich-item-renderer, ytm-playlist-video-renderer') || link;
        if (!indexed.has(params.get('index'))) indexed.set(params.get('index'), row);
      }
      rows = [...indexed.values()];
      list = rows[0];
    }
    if (!list) return host.remove();
    lengths = rows.map(duration);
    player = watch && document.querySelector('#movie_player video.html5-main-video');
    current = rows.findIndex(row => row.hasAttribute('selected'));
    mode.hidden = !player || current < 0;
    if (mode.hidden) mode.selectedIndex = 0;
    host.toggleAttribute('dark', document.documentElement.hasAttribute('dark'));
    const menus = watch ? [] : [...document.querySelectorAll(
      'ytd-playlist-header-renderer .play-menu'
    )];
    const menu = menus.find(el => el.getClientRects().length) || menus[0];
    host.toggleAttribute('sidebar', !!menu);
    if (menu) {
      if (menu.nextElementSibling !== host) menu.after(host);
    } else if (host.nextElementSibling !== list) list.before(host);
    render();
  }

  globalThis.chrome?.runtime?.onMessage.addListener((message, sender, reply) => {
    if (message !== 'playlist-summary') return;
    refresh();
    if (!rows.length) {
      reply({error: new URL(location.href).searchParams.has('list')
        ? 'No playlist videos detected. Open the full playlist and wait for the video list to load.'
        : 'Open a YouTube playlist or play a video from one. The address should include list=.'});
      return;
    }
    const known = lengths.filter(value => value !== null);
    const total = known.reduce((sum, value) => sum + value, 0);
    reply({count: rows.length, missing: rows.length - known.length,
      times: speeds.map(speed => [speed, known.length ? format(total / speed) : '—'])});
  });

  mode.addEventListener('change', render);
  document.addEventListener('timeupdate', event => {
    if (host.isConnected && event.target === player && mode.selectedIndex === 1) render();
  }, true);
  let timer;
  function schedule() {
    if (!timer) timer = setTimeout(() => { timer = null; refresh(); }, 300);
  }
  new MutationObserver(records => {
    if (!host.isConnected && !window.location?.search.includes('list=')) return;
    if (records.some(({target}) => target === document.documentElement ||
      (target.parentElement && target.nodeType === 3 ? target.parentElement : target).closest?.('ytd-playlist-video-list-renderer,ytd-playlist-panel-renderer, ytd-browse, #playlist') ||
      !host.isConnected))
      schedule();
  }).observe(document.documentElement, {subtree:true, childList:true, characterData:true, attributes:true,
    attributeFilter:['selected','dark','hidden']});
  document.addEventListener('yt-navigate-finish', refresh);
  window.addEventListener('popstate', schedule);
  refresh();
})();
