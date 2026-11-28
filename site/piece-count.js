// Counts which pieces get looked at. No cookies or visitor ids.
// To leave your own visits out, open any page with ?fc-ignore=1 once on each
// phone or computer (?fc-ignore=0 turns counting back on).
(function () {
  var IGNORE_KEY = 'fc-ignore';
  var SOURCE_KEY = 'fc-source';

  function read(store, key) { try { return window[store].getItem(key); } catch (e) { return null; } }
  function write(store, key, value) { try { window[store].setItem(key, value); } catch (e) {} }

  var flag = new URLSearchParams(location.search).get('fc-ignore');
  if (flag === '1' || flag === '0') {
    write('localStorage', IGNORE_KEY, flag);
    window.addEventListener('DOMContentLoaded', function () {
      alert(read('localStorage', IGNORE_KEY) === flag
        ? (flag === '1' ? 'Your visits on this browser will no longer be counted.' : 'Visits on this browser are counted again.')
        : "This browser wouldn't save the setting, so visits are still counted.");
    });
  }

  // How this visit arrived, noted on the first page and kept for the tab.
  function arrival() {
    var saved = read('sessionStorage', SOURCE_KEY);
    if (saved) return saved;
    var host = '';
    try { host = new URL(document.referrer).hostname; } catch (e) {}
    var ua = navigator.userAgent;
    var source = /Instagram/.test(ua) || /(^|\.)instagram\.com$/.test(host) ? 'instagram'
      : /FBAN|FBAV/.test(ua) || /(^|\.)facebook\.com$/.test(host) ? 'facebook'
      : /(^|\.)google\./.test(host) ? 'google'
      : host && host !== location.hostname ? 'other_site'
      : 'direct';
    write('sessionStorage', SOURCE_KEY, source);
    return source;
  }
  var source = arrival();

  window.fcCount = function (event, id) {
    if (!id || navigator.webdriver || read('localStorage', IGNORE_KEY) === '1') return;
    var body = JSON.stringify({ event: event, id: id, source: source });
    try {
      // sendBeacon still delivers if the page is being left.
      if (!navigator.sendBeacon || !navigator.sendBeacon('/api/piece-count', body)) {
        fetch('/api/piece-count', { method: 'POST', body: body, keepalive: true }).catch(function () {});
      }
    } catch (e) {}
  };
})();
