// Stub studio core: obeys CONTRACTS.md section 4 so the iOS shell can be built without apps/core/dist.
(function () {
  function post(o) {
    var s = JSON.stringify(o);
    if (window.charmNative) window.charmNative.post(s);
    else if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.charm) window.webkit.messageHandlers.charm.postMessage(s);
  }
  function arg(a) { return typeof a === 'string' ? JSON.parse(a) : a; }
  function sha1(bytes) {
    var h0 = 0x67452301, h1 = 0xEFCDAB89, h2 = 0x98BADCFE, h3 = 0x10325476, h4 = 0xC3D2E1F0;
    var l = bytes.length, n = ((l + 8) >> 6) + 1, w = new Array(n * 16).fill(0);
    for (var i = 0; i < l; i++) w[i >> 2] |= bytes[i] << (24 - (i % 4) * 8);
    w[l >> 2] |= 0x80 << (24 - (l % 4) * 8); w[n * 16 - 1] = l * 8;
    var rol = function (x, c) { return (x << c) | (x >>> (32 - c)); };
    for (var b = 0; b < w.length; b += 16) {
      var x = w.slice(b, b + 16), a = h0, bb = h1, c = h2, d = h3, e = h4;
      for (var t = 16; t < 80; t++) x[t] = rol(x[t - 3] ^ x[t - 8] ^ x[t - 14] ^ x[t - 16], 1);
      for (t = 0; t < 80; t++) {
        var f, k;
        if (t < 20) { f = (bb & c) | (~bb & d); k = 0x5A827999; } else if (t < 40) { f = bb ^ c ^ d; k = 0x6ED9EBA1; }
        else if (t < 60) { f = (bb & c) | (bb & d) | (c & d); k = 0x8F1BBCDC; } else { f = bb ^ c ^ d; k = 0xCA62C1D6; }
        var tmp = (rol(a, 5) + f + e + k + x[t]) | 0; e = d; d = c; c = rol(bb, 30); bb = a; a = tmp;
      }
      h0 = (h0 + a) | 0; h1 = (h1 + bb) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0; h4 = (h4 + e) | 0;
    }
    return [h0, h1, h2, h3, h4].map(function (v) { return ('00000000' + (v >>> 0).toString(16)).slice(-8); }).join('');
  }
  function b64(bytes) { var s = ''; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return btoa(s); }
  function utf8(s) { return Array.from(new TextEncoder().encode(s)); }

  function parse(story) {
    var lines = story.split('\n'), errors = [], warnings = [], fm = {}, chapters = [], cur = null, inFm = false, seenFm = false, inPages = false;
    lines.forEach(function (raw, i) {
      var ln = i + 1, t = raw.trim();
      if (i === 0 && t === '---') { inFm = true; seenFm = true; return; }
      if (inFm) { if (t === '---') { inFm = false; return; } var m = t.match(/^(\w+):\s*(.*)$/); if (m) fm[m[1]] = m[2].replace(/\s+#.*$/, ''); return; }
      var h = t.match(/^##\s+(Chapter|Place|Surprise|Home)\b:?\s*(.*)$/);
      if (h) { inPages = false; cur = { kind: h[1], title: h[2], pages: [], line: ln, scene: null }; if (h[1] === 'Chapter') chapters.push(cur); return; }
      if (!cur) return;
      if (/^pages:/.test(t)) { inPages = true; return; }
      if (inPages && /^-\s+/.test(t)) {
        var p = t.replace(/^-\s+/, ''); cur.pages.push(p);
        if (p.length > 60) errors.push({ line: ln, msg: 'page is ' + p.length + ' characters; the screen fits 60' });
        return;
      }
      var s = t.match(/^scene:\s*(\S+)/); if (s) { cur.scene = s[1]; inPages = false; }
    });
    if (!seenFm) errors.push({ line: 1, msg: 'missing front matter (---)' });
    if (fm.charm !== '1') errors.push({ line: 1, msg: 'charm: 1 is required' });
    if (!fm.title) errors.push({ line: 1, msg: 'title is required' });
    chapters.forEach(function (c) {
      if (!c.pages.length) errors.push({ line: c.line, msg: 'chapter "' + c.title + '" has no pages' });
      if (c.pages.length > 5) errors.push({ line: c.line, msg: 'chapter "' + c.title + '" has more than 5 pages' });
    });
    return { fm: fm, chapters: chapters, errors: errors, warnings: warnings };
  }
  function plan(r) {
    var lines = r.chapters.reduce(function (a, c) { return a + 2 + c.pages.length + 2; }, 0);
    return { chapters: r.chapters.length, places: 0, fx: 0, lines: lines, frames: r.chapters.length * 30, bytes: r.chapters.length * 400000 };
  }
  var waiting = {}, cancelled = false;

  window.charmCore = {
    validate: function (a) { a = arg(a); var r = parse(a.story); return Promise.resolve({ ok: r.errors.length === 0, errors: r.errors, warnings: r.warnings, plan: plan(r) }); },
    voiceResult: function (a) { a = arg(a); var w = waiting[a.id]; if (w) { delete waiting[a.id]; w(a); } return Promise.resolve(true); },
    cancel: function () { cancelled = true; return Promise.resolve(true); },
    build: function (a) {
      a = arg(a); cancelled = false;
      var r = parse(a.story);
      if (r.errors.length) { post({ type: 'error', message: 'story has ' + r.errors.length + ' error(s)' }); return Promise.resolve(false); }
      (async function () {
        var files = [], total = r.chapters.length * 4 + 1, done = 0;
        function emit(path, bytes) { post({ type: 'file', path: path, b64: b64(bytes) }); files.push({ path: path, sha1: sha1(bytes), size: bytes.length }); }
        var chapters = [];
        for (var ci = 0; ci < r.chapters.length; ci++) {
          var c = r.chapters[ci], id = 'c' + ('0' + (ci + 1)).slice(-2);
          chapters.push({ id: id, title: c.title, when: { date: r.fm.start || '2026-12-01' }, dir: '/c/' + id, pages: c.pages });
          post({ type: 'progress', phase: 'render', done: ++done, total: total });
          emit('/c/' + id + '/scene.spv', [0x53, 0x50, 0x56, 0x31, ci]);
          for (var k = 0; k < c.pages.length; k++) {
            if (cancelled) { post({ type: 'error', message: 'cancelled' }); return; }
            var vid = 'c/' + id + '/v' + (k + 1);
            if (a.voice) {
              var res = await new Promise(function (ok) { waiting[vid] = ok; post({ type: 'voice', id: vid, text: c.pages[k], voice: r.fm.narrator || 'bm_george' }); });
              emit('/c/' + id + '/v' + (k + 1) + '.spa', [0x53, 0x50, 0x41, 0x31].concat(Array.from(atob(res.pcm16).slice(0, 64), function (ch) { return ch.charCodeAt(0); })));
            }
            post({ type: 'progress', phase: a.voice ? 'voice' : 'pack', done: ++done, total: total });
          }
        }
        emit('/story.json', utf8(JSON.stringify({ charm: 1, title: r.fm.title, chapters: chapters, places: [{ id: 'home', clip: '/pl/home.spv', words: 'Home', zones: [] }], fx: { dragon: { clip: '/fx/dragon.spv' } } })));
        post({ type: 'progress', phase: 'pack', done: total, total: total });
        post({ type: 'done', pack: { format: 1, name: r.fm.title, full: true, files: files } });
      })();
      return Promise.resolve(true);
    }
  };
})();
