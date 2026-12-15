/* Wedding invitation — behaviour
   language switch · countdown · envelope intro · scroll reveals · map · music */
(function () {
  'use strict';

  var D = window.INVITE;
  var root = document.documentElement;

  /* While the envelope covers the page, nothing under it can be reached with Tab or a screen reader. */
  function setInert(on) {
    ['#page', '.lang', '.music'].forEach(function (sel) { var el = document.querySelector(sel); if (el) el.inert = on; });
  }
  function uncover() {
    clearTimeout(window.__introFailsafe);
    setInert(false);
    root.classList.remove('intro-on');
    root.classList.add('is-open');
  }
  /* Giving up (missing content, a broken script): without the 'js' class nothing on the page stays hidden. */
  function giveUp() {
    root.classList.remove('js', 'fx-linked', 'fx-timed');
    uncover();
  }

  if (!D) { giveUp(); return; }

  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }

  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var params = new URLSearchParams(window.location.search);

  /* iPhone Safari with glass bars (decided by the script in <head> of index.html, which explains it): the
     first screen is as tall as the whole screen and the page rests scrolled down by bleedTop, the part that
     lies under the clock. bleedBottom is what lies below the window, under the address bar. */
  var glass = window.__glass || null;
  var bleedTop = glass ? glass.top : 0, bleedBottom = glass ? glass.bottom : 0;
  /* Where the page rests: at the very top, or scrolled past the part that lies under the top bar. */
  function rest() {
    var y = window.innerHeight >= window.innerWidth ? bleedTop : 0;   // sideways there is no such arrangement
    if (Math.abs(window.scrollY - y) > 0.5) window.scrollTo(0, y);
  }
  if (glass) {
    // While the envelope is closed the page has to stay put (a tap on the clock, for one, scrolls to the top).
    var holding = false;
    window.addEventListener('scroll', function () {
      if (holding || !root.classList.contains('intro-on')) return;
      holding = true;
      window.requestAnimationFrame(function () { holding = false; if (root.classList.contains('intro-on')) rest(); });
    }, { passive: true });
    window.addEventListener('pageshow', function () { if (root.classList.contains('intro-on')) rest(); });
  }

  /* ------------------------------------------------------------------ */
  /* Language                                                            */
  /* ------------------------------------------------------------------ */
  var lang = D.defaultLang;

  function lookup(key, l) {
    return key.split('.').reduce(function (o, k) { return o == null ? o : o[k]; }, D.text[l]);
  }
  function t(key) {
    var v = lookup(key, lang);
    return v == null ? lookup(key, D.defaultLang) : v;
  }

  /* The language: the one in the link (/ru/ gives ?lang=ru), else the one this guest chose here before, else Uzbek.
     The phone's own language is not asked: many phones in Tashkent are set to English or Russian (the couple's
     wish: the plain address opens in Uzbek). */
  function initialLang() {
    var saved = null;
    try { saved = window.localStorage.getItem('invite-lang'); } catch (e) { /* private mode */ }
    var candidates = [params.get('lang'), saved, D.defaultLang];
    for (var i = 0; i < candidates.length; i++) {
      if (candidates[i] && D.langs.indexOf(candidates[i]) !== -1) return candidates[i];
    }
    return D.defaultLang;
  }

  function setLang(next, remember) {
    lang = next;
    root.lang = lang;
    $$('[data-i18n]').forEach(function (el) {
      var v = t(el.getAttribute('data-i18n'));
      if (typeof v === 'string') el.textContent = v;
    });
    $$('[data-i18n-attr]').forEach(function (el) {
      el.getAttribute('data-i18n-attr').split(';').forEach(function (pair) {
        var p = pair.split(':');
        var v = t(p[1]);
        if (typeof v === 'string') el.setAttribute(p[0], v);
      });
    });
    document.title = t('meta.title');
    try { document.dispatchEvent(new Event('langchange')); } catch (e) { /* very old browsers: no matter */ }
    $$('.lang button').forEach(function (b) {
      var on = b.getAttribute('data-lang') === lang;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var tap = $('.intro__tap');
    if (tap) tap.setAttribute('aria-label', t('intro.open'));
    if (remember) {
      try { window.localStorage.setItem('invite-lang', lang); } catch (e) { /* ignore */ }
      // opened from a language link (/ru/ gives ?lang=ru): the address follows the guest's choice, so a reload
      // or a copied link opens in it
      if (params.get('lang') && window.history && history.replaceState) {
        try {
          var u = new URL(location.href);
          u.searchParams.set('lang', lang);
          history.replaceState(history.state, '', u.href);
        } catch (e) { /* an old browser keeps the old address: no matter */ }
      }
    }
    tick();
  }

  function initLang() {
    $$('.lang button').forEach(function (b) {
      b.addEventListener('click', function () { setLang(b.getAttribute('data-lang'), true); });
    });
    setLang(initialLang(), false);
  }

  /* ------------------------------------------------------------------ */
  /* Countdown                                                           */
  /* ------------------------------------------------------------------ */
  var target = new Date(D.dateISO).getTime();
  // Keep "today is the day" on screen until midnight of the wedding day (the date carries the local time).
  var startsAt = /T(\d\d):(\d\d)/.exec(D.dateISO || '');
  var DAY_AFTER = startsAt ? ((24 - Number(startsAt[1])) * 60 - Number(startsAt[2])) * 60000 : 6 * 3600 * 1000;
  var count = null;

  function plural(n, forms) {
    if (!forms || !forms.length) return '';
    if (forms.length === 1) return forms[0];
    var cat = n === 1 ? 'one' : 'other';
    if (lang === 'ru') { // 1 день, 2 дня, 5 дней, 21 день
      var a = n % 10, b = n % 100;
      cat = (a === 1 && b !== 11) ? 'one' : (a >= 2 && a <= 4 && (b < 12 || b > 14)) ? 'few' : 'many';
    }
    if (forms.length === 2) return cat === 'one' ? forms[0] : forms[1];
    return cat === 'one' ? forms[0] : cat === 'few' ? forms[1] : forms[2];
  }
  function two(n) { return n < 10 ? '0' + n : String(n); }
  function put(el, text) { if (el && el.textContent !== text) el.textContent = text; }

  function tick() {
    if (!count) return;
    var now = Date.now();
    var left = target - now;
    if (isNaN(target) || now > target + DAY_AFTER) { count.section.hidden = true; return; }
    var done = left <= 0;
    count.days.hidden = done;
    count.row.hidden = done;
    count.done.hidden = !done;
    if (count.title) count.title.hidden = done;
    if (done) return;
    var s = Math.floor(left / 1000);
    var v = { d: Math.floor(s / 86400), h: Math.floor(s % 86400 / 3600), m: Math.floor(s % 3600 / 60), s: s % 60 };
    ['d', 'h', 'm', 's'].forEach(function (k) {
      put(count.num[k], k === 'd' ? String(v[k]) : two(v[k]));
      put(count.unit[k], plural(v[k], t('count.' + k)));
    });
  }

  function initCountdown() {
    var section = $('#countdown');
    if (!section) return;
    count = {
      section: section,
      title: $('#count-title', section),
      days: $('.count__days', section),
      row: $('.count__row', section),
      done: $('.count__done', section),
      num: {},
      unit: {}
    };
    ['d', 'h', 'm', 's'].forEach(function (k) {
      count.num[k] = $('[data-count="' + k + '"]', section);
      count.unit[k] = $('[data-unit="' + k + '"]', section);
    });
    section.hidden = false;   // hidden in the HTML: without this script it would say 0 days
    tick();
    window.setInterval(tick, 1000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) tick(); });
  }

  /* ------------------------------------------------------------------ */
  /* Envelope intro                                                      */
  /* ------------------------------------------------------------------ */
  var ART_W = 768, ART_H = 1376;   // size of the envelope picture
  var RATIO = ART_W / ART_H;
  var IMG = 'assets/img/';
  var CARD_FOR = 1500;             // the card coming out of the envelope, in milliseconds

  function loadImage(url) {
    return new Promise(function (resolve) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { resolve(false); };
      img.src = url;
    });
  }
  function ease(x) { x = x < 0 ? 0 : (x > 1 ? 1 : x); return x * x * (3 - 2 * x); }

  function initIntro() {
    var intro = $('#intro');
    // If the failsafe in <head> has already uncovered the page, the guest is reading it: leave them be.
    if (!intro || params.get('intro') === '0' || !root.classList.contains('intro-on')) {
      if (intro) intro.remove();
      uncover();
      if (bleedTop && window.scrollY < 1) rest();
      return;
    }
    clearTimeout(window.__introFailsafe); // from here on this script is responsible for uncovering the page
    setInert(true);

    var tap = $('.intro__tap', intro);
    var world = $('.intro__world', intro);
    var stages = $$('.stage', intro);
    var card = $('.intro__card', intro);
    var canvas = $('.intro__gl', intro);
    var still = null;       // a finer still picture of the closed envelope, shown over the canvas until the tap
    var hero = $('#hero');
    var view = null;        // the envelope drawn in WebGL; stays null where that is not possible
    var started = false, startedAt = 0, finished = false, playing = false;
    var running = [], timers = [], raf = 0;
    var box = { vw: 0, vh: 0, sw: 0, sh: 0, cardS: 0.8 };

    if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';
    rest();
    // A finger dragged over the closed envelope must not scroll the page under it.
    intro.addEventListener('touchmove', function (ev) { if (ev.cancelable) ev.preventDefault(); }, { passive: false });

    /* Only with ?debug=1: a line of numbers on screen, to see how a phone copes with the drawing. */
    var hud = null;
    function note(text) {
      if (!params.get('debug')) return;
      if (!hud) {
        hud = document.createElement('div');
        hud.style.cssText = 'position:fixed;left:6px;top:6px;z-index:99;padding:4px 7px;border-radius:6px;' +
          'background:rgba(0,0,0,.72);color:#fff;font:12px/1.35 monospace;pointer-events:none;white-space:pre';
        document.body.appendChild(hud);
      }
      hud.textContent = text;
    }

    /* For the debug line: what the browser reports about its own bars. */
    function sizes() {
      var probe = document.createElement('i'), vv = window.visualViewport;
      probe.style.cssText = 'position:fixed;left:-9px;top:0;width:1px;height:100lvh;visibility:hidden;' +
        'padding:env(safe-area-inset-top,0px) 0 env(safe-area-inset-bottom,0px)';
      document.body.appendChild(probe);
      var cs = window.getComputedStyle(probe), lvh = probe.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      var text = 'bleed ' + bleedTop + '/' + bleedBottom + ', inner ' + window.innerWidth + 'x' + window.innerHeight + ', screen ' + screen.width + 'x' + screen.height +
        '\nlvh ' + Math.round(lvh) + ', safe ' + cs.paddingTop + ' / ' + cs.paddingBottom + ', scrollY ' + Math.round(window.scrollY) +
        (vv ? ', visual ' + Math.round(vv.height) + ' @' + Math.round(vv.offsetTop) : '');
      document.body.removeChild(probe);
      return text;
    }

    // The card that comes out of the envelope is a copy of the first screen.
    if (hero && card) {
      var copy = hero.cloneNode(true);
      copy.removeAttribute('id');
      card.appendChild(copy);
    }

    function size() {
      // While the opening plays everything keeps its size: a browser toolbar sliding away must not restart it.
      if (playing) return;
      rest();
      var r = intro.getBoundingClientRect();
      if (!r.width || !r.height) return;
      // Phones: cover the screen. Wide screens: fit the height and leave the sides empty.
      var sw = (r.width / r.height >= 0.75) ? r.height * RATIO : Math.max(r.width, r.height * RATIO);
      sw *= 1.012; // a little spare, so the envelope can be nudged without showing the table at the screen edge
      box.vw = r.width; box.vh = r.height; box.sw = sw; box.sh = sw / RATIO;
      intro.style.setProperty('--sw', sw.toFixed(1) + 'px');
      intro.style.setProperty('--sh', box.sh.toFixed(1) + 'px');
      // Inside the envelope the card is shown smaller. On wide screens the envelope is narrower than the
      // card's column, so the card has to shrink further to fit inside it.
      box.cardS = Math.min(0.8, 0.9 * sw / ((card && card.offsetWidth) || Math.min(r.width, 520)));
      intro.style.setProperty('--card-s', box.cardS.toFixed(4));
      if (view) {
        var dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 3, Math.sqrt(8e6 / (r.width * r.height))));
        try {
          view.layout(r.width, r.height, (r.width - sw) / 2, (r.height - box.sh) / 2, sw / ART_W, dpr);
          if (!started) {
            view.frame(0);
            intro.classList.toggle('has-still', view.hasStill());
          }
        } catch (e) {
          if (!intro.classList.contains('is-ready')) throw e;   // the very first layout: ready() falls back to the plain envelope
          lost();
        }
      }
    }
    size();
    window.addEventListener('resize', size);
    window.addEventListener('orientationchange', size);

    function finish() {
      if (finished) return;
      finished = true;
      timers.forEach(function (id) { clearTimeout(id); });
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', size);
      window.removeEventListener('orientationchange', size);
      if (view) { view.dispose(); view = null; }
      root.classList.add('is-instant'); // the card already shows the text: no second entrance
      uncover();
      rest();
      if (intro.parentNode) intro.parentNode.removeChild(intro);
      try { document.dispatchEvent(new Event('introgone')); } catch (e) { /* very old browsers: no snapping */ }
    }

    function fade() {
      // Old browsers, no WebGL, artwork that did not load, or the last step for guests who asked for less
      // motion: a short cross-fade to the invitation.
      root.classList.add('is-instant', 'is-open');
      intro.style.transition = 'opacity .55s ease';
      intro.style.opacity = '0';
      timers.push(window.setTimeout(finish, 600));
    }

    /* The card is drawn out of the envelope and brought up to the viewer, while the envelope is left
       behind below. Both follow one camera move, so nothing swells or slides on its own. */
    function cardOut(delay) {
      var N = 40, cardFrames = [], stageFrames = [];
      var s0 = box.cardS, grow = 1 / s0 - 1;                // the card ends at its real size
      var rise = Math.min(0.26, 0.59 - 0.5 * s0);            // as far up as it can go with its top edge still on screen
      var envGrow = 0.84 * grow;                             // the envelope is further from the eye: it grows a little less
      var leave = 0.56 + 0.5 * (1 + envGrow) * box.sh / box.vh; // how far down the envelope goes to leave the screen
      for (var i = 0; i <= N; i++) {
        var u = i / N;
        var out = 1 - Math.pow(1 - ease(u / 0.5), 1.5);   // drawn out of the pocket
        var near = ease((u - 0.3) / 0.7);                 // brought up to the viewer
        var y = 0.09 - rise * out + (rise - 0.09) * near; // centre of the card, in screen heights
        var turn = -0.8 * Math.sin(Math.PI * Math.min(1, u / 0.75)) * (1 - u);
        cardFrames.push({ offset: u, transform: 'translateY(' + (y * 100).toFixed(3) + '%) rotate(' + turn.toFixed(3) +
          'deg) scale(' + (s0 * (1 + grow * near)).toFixed(4) + ')' });
        stageFrames.push({ offset: u, transform: 'translateY(' + (leave * near * box.vh).toFixed(1) + 'px) scale(' +
          (1 + envGrow * near).toFixed(4) + ')' });
      }
      var opts = { duration: CARD_FOR, delay: delay, easing: 'linear', fill: 'forwards' };
      var last = card.animate(cardFrames, opts);
      running.push(last);
      stages.forEach(function (stage) { running.push(stage.animate(stageFrames, opts)); });
      last.onfinish = finish;
      timers.push(window.setTimeout(finish, delay + CARD_FOR + 1500)); // in case the animation never reports its end
    }

    function play() {
      var T = view.times, t0 = 0, scale = box.sw / ART_W, cardAt = T.flapStart + 0.62, cardStarted = false;
      var before = 0, frames = 0, worst = 0, slow = 0, about = hud ? hud.textContent : '';
      playing = true;
      function frame(now) {
        if (finished || !view) return;
        if (!t0) t0 = now;
        var t = (now - t0) / 1000;
        // On screens that refresh 120 times a second or more, draw every second frame: the motion is made
        // for 60, and a phone that cannot keep up with 120 would stutter. (90 a second is drawn in full:
        // its frames come 11.1 ms apart.)
        if (before && now - before < 9.5 && t < T.flapEnd) { raf = window.requestAnimationFrame(frame); return; }
        if (before) { frames++; worst = Math.max(worst, now - before); if (now - before > 25) slow++; }
        before = now;
        // The card starts from this same clock, so it can never run ahead of the flap on a slow phone.
        // Guests who asked their phone for less motion get the ribbon and the flap, then a plain cross-fade
        // instead of the camera moving in on the card.
        if (!cardStarted && t >= cardAt) { cardStarted = true; if (reduceMotion) fade(); else cardOut(0); }
        var env;
        try { env = view.frame(t); } catch (e) { lost(); return; } // draws the ribbon and the flap
        if (frames === 0) intro.classList.remove('has-still');   // the moving picture takes over from the still one
        // env: how far the envelope is nudged by the pull on the ribbon
        world.style.transform = (env[0] || env[1] || env[2])
          ? 'translate(' + (env[0] * scale).toFixed(2) + 'px,' + (env[1] * scale).toFixed(2) + 'px) rotate(' + env[2].toFixed(3) + 'deg)'
          : '';
        if (t < T.flapEnd) { raf = window.requestAnimationFrame(frame); return; }
        // The flap has swung out of the picture: from here the plain pocket underneath takes over.
        note(about + '\n' + Math.round(frames * 1000 / (now - t0)) + ' fps, worst frame ' + Math.round(worst) + ' ms, slow frames ' + slow);
        canvas.style.display = 'none';
        world.style.transform = '';
        view.dispose();
        view = null;
      }
      raf = window.requestAnimationFrame(frame);
      // If frames stop coming (the page was put in the background), the invitation is still uncovered in the end.
      timers.push(window.setTimeout(finish, cardAt * 1000 + CARD_FOR + 2500));
    }

    /* The browser took the WebGL context away. Before the tap: show the plain envelope instead.
       During the opening: fade to the invitation. */
    function lost() {
      if (finished) return;
      if (view) { try { view.dispose(); } catch (e) { /* already gone */ } }
      view = null;
      window.cancelAnimationFrame(raf);
      intro.classList.remove('is-gl', 'has-still');
      intro.classList.add('is-flat');
      if (started) fade();
    }

    function open(ev) {
      if (finished || tap.disabled) return;
      if (ev && ev.type === 'pointerup' && ev.button > 0) return; // not the main mouse button
      if (started) return;   // once it has begun, the opening plays to its end: further taps change nothing
      started = true;
      startedAt = Date.now();
      startMusic(); // must happen inside the tap for sound to be allowed
      intro.classList.add('is-playing');
      size();
      if (view) play(); else fade();
    }

    tap.addEventListener('click', open);
    // A bow invites a pull as much as a tap: lifting the finger after a swipe opens it too.
    tap.addEventListener('pointerup', open);

    var haveEnvelope = false, settled = 0;
    var waiting = false;   // the slow-connection timer has fired while there was nothing to show yet
    // (the last one, the closed flap's shadow, is not needed for the envelope to show)
    // the envelope, the first screen's two pictures (the card in the envelope shows them), the closed flap's shadow
    // (a browser without WebP takes the PNG, as the page's own pictures do)
    var pictures = Promise.all(['envelope.jpg', 'hero-top.webp', 'garden.webp', 'pocket-shade.jpg'].map(function (name, i) {
      return loadImage(IMG + name).then(function (img) {
        return img || !/\.webp$/.test(name) ? img : loadImage(IMG + name.replace(/\.webp$/, '.png'));
      }).then(function (img) {
        settled++;
        if (i === 0) {
          if (img) haveEnvelope = true;
          // On a slow connection the envelope picture counts by itself: as soon as it has come, the plain
          // envelope is shown (the full one replaces it when the other pictures arrive). If it has failed,
          // there will be no envelope: open the invitation. (When it is the last picture to come, the
          // usual path below does all this.)
          if (waiting && settled < 4) {
            waiting = false;
            window.clearTimeout(slow);
            if (img) ready(null); else if (!started && tap.disabled) finish();
          }
        }
        return img;
      });
    }));
    /* imgs: the pictures (false for one that failed), or null when the connection is too slow to keep waiting.
       On a slow connection the guest first gets the plain envelope; if the pictures arrive before the tap,
       it is quietly replaced by the full one. */
    function ready(imgs) {
      if (finished || started) return;
      if (!imgs && !haveEnvelope) {
        // Slow connection and not even the envelope picture yet: there is nothing to show but its inside.
        // Keep waiting for the pictures; if they still have not come after as long again, open the invitation.
        waiting = true;
        slow = window.setTimeout(function () { if (!started && tap.disabled) finish(); }, 8000);
        return;
      }
      if (imgs && !imgs[0]) {            // no envelope picture at all
        if (tap.disabled) finish();      // nothing was shown yet: go straight to the invitation
        return;
      }
      var ok = !!imgs && imgs[0] && imgs[1] && imgs[2];
      // (?gl=0 switches the WebGL envelope off, to try the plain fallback.)
      if (ok && !view && params.get('gl') !== '0' && window.Envelope3D && canvas && typeof card.animate === 'function') {
        try {
          if (!still) {
            still = document.createElement('canvas');
            still.className = 'intro__gl intro__still';
            still.setAttribute('aria-hidden', 'true');
            canvas.parentNode.insertBefore(still, canvas.nextSibling);
          }
          // (?q=0..3 fixes the drawing quality instead of measuring the phone: for testing.)
          view = window.Envelope3D.create({ canvas: canvas, still: still, envelope: imgs[0], shade: imgs[3] || null, onLost: lost,
            quality: params.get('q') === null ? null : Math.max(0, Math.min(3, Number(params.get('q')) || 0)) });
          size(); // the first layout also tests the speed of the phone, and gives up if it is hopeless
        } catch (e) {
          if (view) { try { view.dispose(); } catch (e2) { /* nothing to free */ } }
          view = null;
        }
      }
      intro.classList.toggle('is-gl', !!view);
      intro.classList.toggle('is-flat', !view);
      if (view) {
        if (params.get('debug')) window.__intro = { view: view, canvas: canvas, box: box, size: size, cardOut: cardOut };
        intro.setAttribute('data-gl', view.info());   // read by the test server's probe; harmless otherwise
        note('WebGL ' + view.info() + ', screen x' + (window.devicePixelRatio || 1) + '\n' + sizes());
      } else {
        note('plain envelope (no WebGL)\n' + sizes());
      }
      tap.disabled = false;
      intro.classList.add('is-ready');
      musicLoad();   // the music, fetched and decoded while the envelope waits for its tap
    }
    var slow = window.setTimeout(function () { ready(null); }, 7000);
    pictures.then(function (imgs) { window.clearTimeout(slow); ready(imgs); });
  }

  /* ------------------------------------------------------------------ */
  /* Pages                                                               */
  /* ------------------------------------------------------------------ */
  /* How the words of the pages appear (css: html.fx-linked / html.fx-timed, .page.is-in). */
  function initPages() {
    var pages = $$('.page');
    // Less motion asked for, or no IntersectionObserver: nothing is hidden, nothing moves.
    // (nor when the failsafe in <head> has already uncovered the invitation and it is being read)
    if (reduceMotion || !('IntersectionObserver' in window) || !root.classList.contains('intro-on')) return;
    // Tied to the scroll position where the browser can do that; ?fx=timed tries the other way on a new phone.
    var linked = params.get('fx') !== 'timed' && !!(window.CSS && window.CSS.supports) && window.CSS.supports('animation-timeline: view()');
    root.classList.add(linked ? 'fx-linked' : 'fx-timed');
    var steps = [];
    for (var i = 0; i <= 10; i++) steps.push(i / 10);
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        // How much of what could be seen of this page is seen (a page may be taller than the screen).
        var page = entry.boundingClientRect.height, win = entry.rootBounds ? entry.rootBounds.height : page;
        if (entry.intersectionRect.height / (Math.min(page, win) || 1) < 0.35) return;
        entry.target.classList.add('is-in');   // once: what has come in stays, also under the keyboard
        io.unobserve(entry.target);
      });
    }, { threshold: steps });
    pages.forEach(function (el) { io.observe(el); });
    // Back from the browser's page cache (after "open in maps"): start the scroll-linked animations afresh.
    window.addEventListener('pageshow', function (ev) {
      if (!ev.persisted || !root.classList.contains('fx-linked')) return;
      root.classList.remove('fx-linked');
      void root.offsetWidth;
      root.classList.add('fx-linked');
    });
  }

  /* ------------------------------------------------------------------ */
  /* Page by page (css: Page by page)                                    */
  /* ------------------------------------------------------------------ */
  /* Snapping starts once the envelope has gone (while it is closed the page must not move). Where every page fits
     its screen a swipe moves exactly one page (html.snap); where a page is taller than its screen (a short phone,
     a large font) it is only drawn towards the nearest page (html.snap-soft), so that it can be read to its end.
     Looked at again when the size, the language or the font changes. ?snap=0: no snapping. */
  function initSnap() {
    // the failsafe in <head> uncovered the page before this script ran: the guest is reading, leave them be
    var reading = !root.classList.contains('js');
    var noSnap = reading || params.get('snap') === '0';
    var hero = $('#hero'), pages = $$('#hero, .page');
    function upright() { return window.innerHeight >= window.innerWidth; }
    // The garden of the first screen sinks at half speed from where the first screen rests for as long as it takes
    // to scroll away (css: Motion). Written in pixels: not every browser takes var() in animation-range.
    var pinStyle = null;
    function pin() {
      if (!hero) return;
      var from = bleedTop && upright() ? bleedTop : 0, len = Math.max(1, hero.offsetHeight - from);
      if (!pinStyle) { pinStyle = document.createElement('style'); document.head.appendChild(pinStyle); }
      pinStyle.textContent = 'html.fx-linked #hero .hero__art--bottom{animation-range:' + from + 'px ' + (from + len) + 'px}' +
        '@keyframes pin{from{transform:translate3d(0,0,0)}to{transform:translate3d(0,' + Math.round(len / 2) + 'px,0)}}';
    }
    // Every page as tall as its own minimum (the content fits) and, away from Safari's glass bars, no taller than
    // the window (it may have become shorter since the page height was measured: split screen).
    function fits() {
      var room = bleedTop && upright() ? Infinity : root.clientHeight + 1;
      return pages.every(function (p) {
        var min = parseFloat(window.getComputedStyle(p).minHeight) || 0;
        return p.offsetHeight <= min + 1 && p.offsetHeight <= room;
      });
    }
    function apply() {
      pin();
      if (noSnap || root.classList.contains('intro-on') || $('#intro')) return;   // the envelope is still there
      var hard = fits();
      if (root.classList.contains(hard ? 'snap' : 'snap-soft')) return;
      root.classList.remove('snap', 'snap-soft');
      root.classList.add(hard ? 'snap' : 'snap-soft');
    }
    var queued = false;
    function again() {
      if (queued) return;
      queued = true;
      window.requestAnimationFrame(function () { queued = false; apply(); });
    }
    window.addEventListener('resize', again);
    document.addEventListener('langchange', again);
    if (document.fonts) {
      if (document.fonts.ready) document.fonts.ready.then(again);
      // a language's letters may arrive later than the page (the font comes in parts)
      if (document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', again);
    }
    document.addEventListener('introgone', apply);
    apply();
  }

  /* ------------------------------------------------------------------ */
  /* Map                                                                 */
  /* ------------------------------------------------------------------ */
  function initMap() {
    var v = D.venue;
    if (!v) return;
    var point = v.lat + ',' + v.lng;       // Google wants latitude first
    var zoom = v.zoom || 16;
    var google = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(v.googleQuery || point);
    var yandex = 'https://yandex.com/maps/?pt=' + v.lng + ',' + v.lat + '&z=' + zoom + '&l=map'; // Yandex wants longitude first
    $$('[data-map="google"]').forEach(function (a) { a.href = google; });
    $$('[data-map="yandex"]').forEach(function (a) { a.href = yandex; });

    var frame = $('.map__frame');
    if (!frame) return;
    // the credit comes with the map, not over an empty box while it loads
    frame.addEventListener('load', function () { if (frame.src) frame.parentNode.classList.add('is-loaded'); });
    // Searched by the venue's name, so that Google's pin carries the name; centred on the venue's coordinates.
    // (Google's place card in the upper left lies in the margin that the page cuts away, see .map__frame.)
    var src = 'https://www.google.com/maps?q=' + encodeURIComponent(v.googleQuery || point) +
      '&ll=' + point + '&z=' + zoom + '&output=embed';
    // Loaded soon after the envelope has opened, not when its page is reached: Google's map needs a few seconds,
    // and a guest can swipe to it quickly. Not while the envelope is on screen: the opening has the connection.
    function load() { if (!frame.getAttribute('src')) frame.src = src; }
    if ($('#intro')) document.addEventListener('introgone', function () { window.setTimeout(load, 600); });
    else window.setTimeout(load, 600);
  }

  /* ------------------------------------------------------------------ */
  /* Music                                                               */
  /* ------------------------------------------------------------------ */
  /* Played through Web Audio, not an <audio> element: a media element puts the page on the phone's lock screen and in
     its notifications as a player (iOS "Now Playing", Android's media notification); Web Audio does not. The file is
     fetched and decoded while the envelope waits for its tap; the tap starts it (sound may only begin in a tap),
     fading in, and it loops without a gap. It pauses while the page is hidden (phone locked, another app) and goes on
     when the guest comes back; the button bottom right pauses and resumes it. */
  var music = null;      // { ctx, gain, buffer, loading, source, wanted, away }
  var musicBtn = null;

  function musicUi(on) { if (musicBtn) musicBtn.setAttribute('aria-pressed', on ? 'true' : 'false'); }

  function musicCtx() {
    if (music) return music;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC || !D.music) return null;
    var ctx;
    try { ctx = new AC(); } catch (e) { return null; }
    var gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(ctx.destination);
    music = { ctx: ctx, gain: gain, buffer: null, loading: null, source: null, wanted: false, away: false };
    return music;
  }

  function musicLoad() {
    var m = musicCtx();
    if (!m) return Promise.resolve(null);
    if (!m.loading) {
      m.loading = fetch(D.music)
        .then(function (r) { if (!r.ok) throw new Error('music ' + r.status); return r.arrayBuffer(); })
        .then(function (data) { return new Promise(function (resolve, reject) { m.ctx.decodeAudioData(data, resolve, reject); }); })
        .then(function (buffer) { m.buffer = buffer; return buffer; })
        .catch(function () { if (musicBtn) musicBtn.hidden = true; m.wanted = false; return null; });
    }
    return m.loading;
  }

  function fadeTo(m, value, seconds) {
    var t = m.ctx.currentTime, g = m.gain.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(value, t + seconds);
  }

  // once the sound is decoded and wanted: the loop starts, fading in
  function musicBegin() {
    var m = music;
    if (!m || !m.buffer || m.source || !m.wanted) return;
    var s = m.ctx.createBufferSource();
    s.buffer = m.buffer;
    s.loop = true;
    s.connect(m.gain);
    s.start(0);
    m.source = s;
    fadeTo(m, 1, 3);
  }

  function startMusic() {   // called inside a tap
    var m = musicCtx();
    if (!m) return;
    // with the iPhone's ringer switched off, play all the same, as a video would (Safari 17 and later)
    if (navigator.audioSession) { try { navigator.audioSession.type = 'playback'; } catch (e) { /* older */ } }
    // iOS starts the sound only for a sound begun inside the tap: a silent one does it
    try {
      var u = m.ctx.createBufferSource();
      u.buffer = m.ctx.createBuffer(1, 1, 22050);
      u.connect(m.ctx.destination);
      u.start(0);
    } catch (e) { /* not needed elsewhere */ }
    m.wanted = true;
    m.away = false;
    if (m.ctx.state !== 'running' && m.ctx.resume) m.ctx.resume();
    musicUi(true);
    if (m.source) fadeTo(m, 1, 1.2);
    else musicLoad().then(musicBegin);
  }

  function stopMusic() {
    var m = music;
    if (!m) return;
    m.wanted = false;
    musicUi(false);
    fadeTo(m, 0, 0.4);
    window.setTimeout(function () { if (!m.wanted && m.ctx.suspend) m.ctx.suspend(); }, 450);
  }

  function initMusic() {
    musicBtn = $('.music');
    if (!D.music || !musicBtn || !(window.AudioContext || window.webkitAudioContext)) return;
    musicBtn.hidden = false;
    musicBtn.addEventListener('click', function () {
      if (music && music.wanted) stopMusic(); else startMusic();
    });
    function away() {
      if (!music || !music.wanted || music.away) return;
      music.away = true;
      if (music.ctx.suspend) music.ctx.suspend();
    }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { away(); return; }
      if (music && music.wanted && music.away) {
        music.away = false;
        if (music.ctx.resume) music.ctx.resume();
      }
    });
    window.addEventListener('pagehide', away);
  }

  /* ------------------------------------------------------------------ */
  /* The two ends                                                        */
  /* ------------------------------------------------------------------ */
  /* Nothing moves past the first screen's top or the last screen's foot: no rubber-band (css overscroll-behavior), and
     a one-finger swipe that would go past an end is not passed on to the browser. (In Safari's glass mode the
     document can still be scrolled a little past the last screen, under the address bar, where there is no page; the
     snapping would then pull it back with a jump.) */
  function initEnds() {
    var inner = root.classList.contains('inner');
    var last = $('#closing');
    function upright() { return window.innerHeight >= window.innerWidth; }
    function bleed() { return bleedTop && upright() ? bleedTop : 0; }
    function pos() { return inner ? document.body.scrollTop : window.scrollY; }
    function scroller() { return inner ? document.body : (document.scrollingElement || root); }
    function view() { return inner ? document.body.clientHeight : window.innerHeight; }
    // How much taller the last screen is than it was made to be. Up to 4 px is rounding. In the glass mode every
    // page is made as tall as the whole screen (glass.first, measured once) and Safari's bars change the window
    // afterwards, so there it is compared with that height and not with the window.
    function extra() {
      if (!last) return 0;
      var x = last.offsetHeight - (glass && upright() ? glass.first : view());
      return x > 4 ? x : 0;
    }
    // the last place to scroll to: where the last screen rests, or, if it is taller than the window (a small
    // phone), where its foot meets the window's foot
    function bottom() {
      var max = scroller().scrollHeight - view();
      return last ? Math.min(last.offsetTop + bleed() + extra(), max) : max;
    }
    // ... and the snapping gets a resting point there too (css .page__foot), or it would pull the page back up
    function mark() { if (last) last.classList.toggle('is-tall', extra() > 0); }
    var queued = false;
    function again() {
      if (queued) return;
      queued = true;
      window.requestAnimationFrame(function () { queued = false; mark(); });
    }
    window.addEventListener('resize', again);
    document.addEventListener('langchange', again);
    document.addEventListener('introgone', again);
    if (document.fonts) {
      if (document.fonts.ready) document.fonts.ready.then(again);
      if (document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', again);
    }
    mark();
    var lastY = null;
    document.addEventListener('touchstart', function (ev) {
      lastY = ev.touches.length === 1 ? ev.touches[0].clientY : null;
    }, { passive: true });
    document.addEventListener('touchmove', function (ev) {
      if (lastY === null || ev.touches.length !== 1 || !ev.cancelable || root.classList.contains('intro-on')) return;
      var y = ev.touches[0].clientY, dy = y - lastY;
      lastY = y;
      if (!dy) return;
      var p = pos();
      // the finger going down at the top, or up at the foot: that would only pull the page past its end
      if ((dy > 0 && p <= bleed() + 1) || (dy < 0 && p >= bottom() - 1)) ev.preventDefault();
    }, { passive: false });
  }

  /* ------------------------------------------------------------------ */
  /* ------------------------------------------------------------------ */
  /* The scroll hint on the first screen                                 */
  /* ------------------------------------------------------------------ */
  /* Half way between the last line of the first screen (the venue) and the bottom of what the screen shows, on
     plain paper rather than over the painted garden. Measured from the layout (transforms of the entrance
     ignored); again when the size, the language or the font changes. Without the script it stays at the foot. */
  function placeHint() {
    var hero = $('#hero'), hint = hero && $('.hero__scroll', hero), text = hero && $('.hero__text', hero);
    if (!hint || !text || !text.lastElementChild) return;
    var last = text.lastElementChild;
    var below = text.offsetTop + last.offsetTop + last.offsetHeight;
    var upright = window.innerHeight >= window.innerWidth;   // the glass bleed exists only upright
    var foot = hero.offsetHeight - (upright ? bleedBottom : 0);   // the lowest point the screen shows at rest
    // On narrow phones the language switch reaches the middle: the hint stays above it.
    var pill = $('.lang'), half = hint.offsetWidth / 2 + 6;
    if (pill) {
      var pr = pill.getBoundingClientRect();
      if (pr.height && pr.right > hero.offsetWidth / 2 - half) foot = Math.min(foot, foot - (window.innerHeight - pr.top) - 6);
    }
    var end = foot;
    // On the paper above the hills when there is room (the garden's upper 30% is sky); with less room, just under
    // the venue, over the pale hills, as long as it stays clear of the flower bed (the garden's lower half).
    var art = $('.hero__art--bottom', hero);
    if (art && art.offsetHeight) {
      var hills = art.offsetTop + 0.3 * art.offsetHeight, bed = art.offsetTop + 0.5 * art.offsetHeight;
      if (hills - below >= hint.offsetHeight + 16) end = Math.min(end, hills);
      else if (below + 6 + hint.offsetHeight <= Math.min(bed, foot)) { hint.style.top = Math.round(below + 6) + 'px'; hint.style.bottom = 'auto'; return; }
    }
    if (end - below < hint.offsetHeight + 8) {   // no room (a very short screen): back to its place at the foot
      hint.style.top = '';
      hint.style.bottom = '';
      return;
    }
    hint.style.top = Math.round((below + end - hint.offsetHeight) / 2) + 'px';
    hint.style.bottom = 'auto';
  }
  function initHint() {
    placeHint();
    var queued = false;
    function again() {
      if (queued) return;
      queued = true;
      window.requestAnimationFrame(function () { queued = false; placeHint(); });
    }
    window.addEventListener('resize', again);
    window.addEventListener('orientationchange', again);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(again);
    document.addEventListener('langchange', again);
  }

  function init() {
    initPages();
    initCountdown();
    initLang();
    initMusic();
    initIntro();
    initMap();
    initHint();
    initSnap();
    initEnds();
  }

  try { init(); } catch (err) {
    giveUp(); // never leave the invitation hidden behind a broken script
    if (window.console) window.console.error(err);
  }
})();
