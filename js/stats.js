/* Wedding invitation — visit counter for the couple
   How many opened the invitation, on what phones, how far they got. Every opening of the page becomes one row of
   the couple's own Google Sheet (tools/stats-google-sheet.gs; its address is statsEndpoint in content.js).

   Sent: the language link used (/uz/, /ru/, /en/), the language on screen, the kind of device and, where the browser
   tells it, the model (Android in Chrome does; an iPhone never does, only its screen size, which narrows it to a few
   models), the browser (Telegram or another), the site it came from, screen size, the phone's language and time
   zone, dark mode, whether the envelope was opened, the furthest page reached, taps on the two map buttons, whether
   the music was switched off, and how long the page was in view.
   Not sent: no name, no phone number, no address; the Google Sheet never sees an IP address. No cookies: a random
   code kept in this browser (localStorage) tells a returning guest from a new one.

   Off on the couple's own phones (open the site once with ?nostat=1; ?nostat=0 counts again), for robots, and on
   this computer's test servers, where ?stattest=1 sends to the dev server's /__stats instead.
   It never gets in the way of the invitation: everything is guarded, and it only sends a few small text messages. */
(function () {
  'use strict';

  /* pages 2, 3 and 4 (page 1 is the first screen) */
  var PAGES = ['#invite', '#venue', '#closing'];

  /* An iPhone's screen in points (narrow side × long side) and pixel ratio: the models that share it.
     Display Zoom or Private Browsing report other sizes; those are sent as they are. */
  var IPHONES = {
    '440x956@3': '16 Pro Max / 17 Pro Max / 18 Pro Max',
    '430x932@3': '14 Pro Max / 15 Plus / 15 Pro Max / 16 Plus',
    '428x926@3': '12 Pro Max / 13 Pro Max / 14 Plus',
    '420x912@3': 'Air',
    '414x896@3': 'XS Max / 11 Pro Max',
    '414x896@2': 'XR / 11',
    '402x874@3': '16 Pro / 17 / 17 Pro / 18 Pro',
    '393x852@3': '14 Pro / 15 / 15 Pro / 16',
    '390x844@3': '12 / 12 Pro / 13 / 13 Pro / 14 / 16e / 17e',
    '375x812@3': 'X / XS / 11 Pro / 12 mini / 13 mini',
    '414x736@3': '6s Plus / 7 Plus / 8 Plus',
    '375x667@2': '6s / 7 / 8 / SE'
  };

  function rnd(n) { var s = ''; while (s.length < n) s += Math.random().toString(36).slice(2); return s.slice(0, n); }
  function hostOf(url) { return (String(url || '').match(/^[a-z][a-z0-9+.\-]*:\/\/([^\/?#:]+)/i) || [])[1] || ''; }
  function read(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function write(k, v) {
    try { if (v == null) window.localStorage.removeItem(k); else window.localStorage.setItem(k, v); } catch (e) { /* private mode */ }
  }

  /* What the browser says about the device. */
  function describe(ua) {
    var o = {};
    var iphone = /iPhone|iPod/.test(ua);
    var ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    var android = /Android/i.test(ua);
    var a = window.screen ? window.screen.width : 0, b = window.screen ? window.screen.height : 0;
    var sw = Math.min(a, b), sh = Math.max(a, b);
    var dpr = Math.round((window.devicePixelRatio || 1) * 100) / 100;
    o.scr = sw + '×' + sh + ' @' + dpr;
    o.dev = iphone ? 'iPhone' : ipad ? 'iPad' : android ? (/Mobile/.test(ua) ? 'Android' : 'Android, планшет') : 'Компьютер';
    o.model = '';
    if (iphone) {
      var group = IPHONES[sw + 'x' + sh + '@' + Math.round(dpr)];
      o.model = group ? 'iPhone ' + group : '';
    } else if (android) {
      // Chrome and Telegram write "K" instead of the model; older browsers and app views still write it
      var m = ua.match(/Android [\d.]+; ([^;)]+?)(?: Build\/[^;)]*)?[;)]/);
      if (m && m[1] && m[1] !== 'K' && m[1] !== 'wv') o.model = m[1];
    } else if (!ipad) {
      o.model = /Macintosh|Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /CrOS/.test(ua) ? 'Chromebook' :
        /Linux/.test(ua) ? 'Linux' : '';
    }
    var v;
    if (iphone || ipad) {
      // Safari's own number is the iOS number; the "OS 18_x" in the string has been frozen since iOS 26
      v = ua.match(/Version\/(\d+)/) || ua.match(/ OS (\d+)_/);
      o.os = 'iOS' + (v ? ' ' + v[1] : '');
    } else if (android) {
      v = ua.match(/Android (\d+(?:\.\d+)?)/);
      o.os = 'Android' + (v ? ' ' + v[1] : '');
    } else {
      o.os = '';
    }
    var telegram = typeof window.TelegramWebviewProxy !== 'undefined' || /Telegram/i.test(ua);
    o.br = telegram ? 'Telegram' : /Instagram/.test(ua) ? 'Instagram' : /FBAN|FBAV|FB_IAB/.test(ua) ? 'Facebook' :
      /YaBrowser|YaApp|YaSearchBrowser/.test(ua) ? 'Яндекс' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' :
      /OPR\/|OPT\/|Opera/.test(ua) ? 'Opera' : /EdgA|EdgiOS|Edg\//.test(ua) ? 'Edge' : /FxiOS|Firefox\//.test(ua) ? 'Firefox' :
      /; wv\)/.test(ua) ? 'в приложении' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'другой';
    // The language pages (/uz/ …) pass the guest on and leave behind where the guest came from.
    var own = window.location.hostname.toLowerCase();
    var ref = hostOf(document.referrer);
    if (ref.toLowerCase() === own) {
      var before = '';
      try { before = window.sessionStorage.getItem('invite-ref') || ''; } catch (e) { before = ''; }
      ref = hostOf(before);
    }
    o.ref = ref.toLowerCase() === own ? '' : ref.slice(0, 60);
    o.plang = (navigator.language || '').slice(0, 12);
    try { o.tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { o.tz = ''; }
    o.dark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 1 : 0;
    return o;
  }

  /* Android in Chrome tells the real model when asked (the string above only says "K"). */
  function askModel(st) {
    var uad = navigator.userAgentData;
    if (!uad || !uad.getHighEntropyValues) return Promise.resolve();
    var asked = uad.getHighEntropyValues(['model', 'platformVersion']).then(function (h) {
      if (h && h.model) st.model = String(h.model).slice(0, 60);
      if (h && h.platform === 'Android' && h.platformVersion) st.os = 'Android ' + String(h.platformVersion).split('.')[0];
    }, function () { /* not given: the string's guess stays */ });
    return Promise.race([asked, new Promise(function (resolve) { window.setTimeout(resolve, 800); })]);
  }

  function start() {
    var D = window.INVITE || {};
    var params = new URLSearchParams(window.location.search);
    var own = params.get('nostat');
    if (own === '1') write('invite-nostat', '1');
    if (own === '0') write('invite-nostat', null);
    if (read('invite-nostat') === '1') return;

    var host = window.location.hostname;
    var local = window.location.protocol === 'file:' || host === 'localhost' || host === '[::1]' ||
      /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host);
    var endpoint = local ? (params.get('stattest') === '1' ? '/__stats' : '') : (D.statsEndpoint || '');
    if (!endpoint) return;

    var ua = navigator.userAgent || '';
    if (navigator.webdriver || /bot|crawl|spider|headless|lighthouse/i.test(ua)) return;

    var vid = read('invite-vid');
    if (!vid || !/^[a-z0-9]{8,16}$/.test(vid)) { vid = rnd(10); write('invite-vid', vid); }
    var n = (parseInt(read('invite-visits'), 10) || 0) + 1;
    write('invite-visits', String(n));

    var root = document.documentElement;
    var st = describe(ua);
    st.k = 'dmw'; st.sid = rnd(16); st.vid = vid; st.n = n;
    // The language link the guest got (/ru/ …). The language page left it for this tab, so a reload after the guest
    // switched language (which rewrites ?lang in the address) still counts the link that was really used.
    var link = params.get('lang') || '';
    if (hostOf(document.referrer).toLowerCase() === host.toLowerCase()) {
      try { link = window.sessionStorage.getItem('invite-link') || link; } catch (e) { /* storage off */ }
    }
    st.link = (D.langs || ['uz', 'ru', 'en']).indexOf(link) !== -1 ? link : '';
    st.lang = root.lang || '';
    st.env = 0; st.page = 1; st.gm = 0; st.ym = 0; st.moff = 0; st.sec = 0;

    /* Time in view: counted while the page is on screen and someone is there (a touch, a scroll or a key within
       the last 3 minutes), so a page left open on a table does not count for hours. */
    var IDLE = 180000;
    var shownAt = document.hidden ? 0 : Date.now(), inView = 0, lastInput = Date.now();
    function upTo(t) { return Math.min(t, lastInput + IDLE); }
    function pause() { if (shownAt) { inView += Math.max(0, upTo(Date.now()) - shownAt); shownAt = 0; } }
    function seconds() { return Math.round((inView + (shownAt ? Math.max(0, upTo(Date.now()) - shownAt) : 0)) / 1000); }
    function active() {
      var now = Date.now();
      if (shownAt && now > lastInput + IDLE) { inView += Math.max(0, lastInput + IDLE - shownAt); shownAt = now; }
      lastInput = now;
    }
    ['pointerdown', 'touchstart', 'keydown', 'wheel', 'scroll'].forEach(function (type) {
      document.addEventListener(type, active, { capture: true, passive: true });   // capture: <body> may be the scroller
    });

    var opened = false, timer = 0, lastSent = '';
    st.q = 0;   // numbers the messages: one that arrives late cannot undo a newer one
    function post(body) {
      // Chrome: fetch without cookies (sendBeacon would carry the guest's Google cookies along). Elsewhere sendBeacon,
      // which survives the page closing best. Each falls back on the other.
      function viaFetch() {
        if (!window.fetch) return false;
        try {
          window.fetch(endpoint, {
            method: 'POST', mode: 'no-cors', keepalive: true, credentials: 'omit',
            headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body: body
          }).catch(function () { /* lost: the next message carries the same */ });
          return true;
        } catch (e) { return false; }
      }
      function viaBeacon() {
        try { return !!(navigator.sendBeacon && navigator.sendBeacon(endpoint, new Blob([body], { type: 'text/plain;charset=UTF-8' }))); }
        catch (e) { return false; }
      }
      if (navigator.userAgentData) { if (!viaFetch()) viaBeacon(); } else if (!viaBeacon()) viaFetch();
    }
    function send() {
      if (!opened) return;
      window.clearTimeout(timer);
      st.sec = seconds();
      st.lang = root.lang || st.lang;
      var q = st.q;
      st.q = 0;
      var state = JSON.stringify(st);   // the state without its number: when nothing changed, nothing is sent
      st.q = q;
      if (state === lastSent) return;
      lastSent = state;
      st.q++;
      post(JSON.stringify(st));
    }
    function soon() {   // a change: sent a moment later, several changes in one message
      if (!opened) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(send, 2000);
    }

    // The first message as soon as the model is known (Android in Chrome answers within a moment).
    askModel(st).then(function () { opened = true; send(); });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { pause(); send(); } else if (!shownAt) { shownAt = Date.now(); lastInput = shownAt; }
    });
    window.addEventListener('pagehide', function () { pause(); send(); });
    window.addEventListener('pageshow', function (e) {
      if (e.persisted && !document.hidden && !shownAt) { shownAt = Date.now(); lastInput = shownAt; }
    });
    // Telegram's in-app browser may close without telling the page: the state also goes out now and then
    // (only when something changed, so a page left alone sends nothing).
    window.setInterval(function () { if (!document.hidden) send(); }, 60000);

    /* The envelope: counted when a tap started the opening (the envelope then carries .is-playing, and keeps it
       after it is removed). On a very slow connection the invitation opens by itself, without the envelope:
       that is not counted. */
    var introEl = document.getElementById('intro');
    function played() { return !!(introEl && introEl.classList.contains('is-playing')); }
    function envelope() { if (!st.env && played()) { st.env = 1; soon(); } }
    document.addEventListener('introgone', envelope);
    function tapped(ev) {
      var t = ev.target;
      if (!t || !t.closest) return;
      if (t.closest('.intro__tap')) window.setTimeout(envelope, 150);
      if (ev.type !== 'click') return;
      var map = t.closest('[data-map]');
      if (map) { st[map.getAttribute('data-map') === 'yandex' ? 'ym' : 'gm'] = 1; send(); }
      if (t.closest('.music')) {
        window.setTimeout(function () {
          var b = document.querySelector('.music');
          if (b && b.getAttribute('aria-pressed') === 'false' && !st.moff) { st.moff = 1; soon(); }
        }, 60);
      }
    }
    document.addEventListener('click', tapped, true);
    document.addEventListener('pointerup', tapped, true);

    /* The furthest page reached. */
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (!e.isIntersecting) return;
          var p = PAGES.indexOf('#' + e.target.id) + 2;
          if (p > st.page) { st.page = p; soon(); }
        });
      }, { threshold: 0.35 });
      PAGES.forEach(function (sel) { var el = document.querySelector(sel); if (el) io.observe(el); });
    }

    document.addEventListener('langchange', function () {
      if (root.lang && root.lang !== st.lang) { st.lang = root.lang; soon(); }
    });
  }

  try { start(); } catch (e) { /* the counter must never break the invitation */ }
})();
