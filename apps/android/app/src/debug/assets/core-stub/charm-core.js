// Debug stand-in for apps/core/dist. Obeys contract 4 only: validate/build/voiceResult/cancel in,
// progress/voice/file/done/error out through window.charmNative.post. No scene rendering: it writes
// tiny placeholder files so the shell's build, send and live paths can be exercised end to end.
(function () {
  function post(o) {
    var s = JSON.stringify(o);
    if (window.CharmNative) window.CharmNative.post(s);
    else if (window.webkit && window.webkit.messageHandlers.charm) window.webkit.messageHandlers.charm.postMessage(s);
  }
  window.charmNative = { post: function (s) { if (window.CharmNative) window.CharmNative.post(s); } };

  function sha1(bytes) {
    function rol(n, s) { return (n << s) | (n >>> (32 - s)); }
    var l = bytes.length, w = new Uint32Array(((l + 8 >> 6) + 1) * 16);
    for (var i = 0; i < l; i++) w[i >> 2] |= bytes[i] << (24 - (i % 4) * 8);
    w[l >> 2] |= 0x80 << (24 - (l % 4) * 8); w[w.length - 1] = l * 8;
    var h = [0x67452301, 0xEFCDAB89, 0x98BADCFE, 0x10325476, 0xC3D2E1F0], x = new Uint32Array(80);
    for (var b = 0; b < w.length; b += 16) {
      for (i = 0; i < 80; i++) x[i] = i < 16 ? w[b + i] : rol(x[i - 3] ^ x[i - 8] ^ x[i - 14] ^ x[i - 16], 1);
      var a = h[0], bb = h[1], c = h[2], d = h[3], e = h[4];
      for (i = 0; i < 80; i++) {
        var f = i < 20 ? (bb & c) | (~bb & d) : i < 40 ? bb ^ c ^ d : i < 60 ? (bb & c) | (bb & d) | (c & d) : bb ^ c ^ d;
        var k = i < 20 ? 0x5A827999 : i < 40 ? 0x6ED9EBA1 : i < 60 ? 0x8F1BBCDC : 0xCA62C1D6;
        var t = (rol(a, 5) + f + e + k + x[i]) | 0; e = d; d = c; c = rol(bb, 30); bb = a; a = t;
      }
      h[0] = (h[0] + a) | 0; h[1] = (h[1] + bb) | 0; h[2] = (h[2] + c) | 0; h[3] = (h[3] + d) | 0; h[4] = (h[4] + e) | 0;
    }
    return h.map(function (v) { return ('00000000' + (v >>> 0).toString(16)).slice(-8); }).join('');
  }
  function b64(bytes) { var s = ''; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return btoa(s); }
  function utf8(s) { return new TextEncoder().encode(s); }

  function parse(story) {
    var lines = story.replace(/^﻿/, '').split(/\r?\n/), errors = [], warnings = [], fm = {}, secs = [], cur = null, i = 0;
    if (lines[0] && lines[0].trim() === '---') {
      for (i = 1; i < lines.length && lines[i].trim() !== '---'; i++) {
        var m = /^([A-Za-z_]+):\s*(.*?)\s*(#.*)?$/.exec(lines[i]); if (m) fm[m[1]] = m[2];
      }
      if (i >= lines.length) errors.push({ line: 1, msg: 'Front matter is not closed with ---' });
      i++;
    } else errors.push({ line: 1, msg: 'The file must start with --- front matter' });
    if (fm.charm !== '1') errors.push({ line: 1, msg: 'charm: 1 is required' });
    if (!fm.title) errors.push({ line: 1, msg: 'title is required' });
    for (; i < lines.length; i++) {
      var h = /^##\s+(Chapter|Place|Surprise|Home)\b:?\s*(.*)$/.exec(lines[i]);
      if (h) { cur = { kind: h[1], title: h[2], line: i + 1, keys: {}, pages: [] }; secs.push(cur); continue; }
      if (!cur) continue;
      var kv = /^([a-z_]+):\s*(.*)$/.exec(lines[i]);
      if (kv) { cur.keys[kv[1]] = kv[2]; cur.inPages = kv[1] === 'pages'; continue; }
      var li = /^-\s+(.*)$/.exec(lines[i]);
      if (li && cur.inPages) {
        cur.pages.push({ text: li[1], line: i + 1 });
        if (li[1].length > 60) errors.push({ line: i + 1, msg: 'Page line is ' + li[1].length + ' characters; the limit is 60' });
      }
    }
    secs.forEach(function (s) {
      if (s.kind === 'Chapter') {
        if (!s.keys.when) errors.push({ line: s.line, msg: 'Chapter "' + s.title + '" has no when:' });
        if (s.pages.length < 1 || s.pages.length > 5) errors.push({ line: s.line, msg: 'Chapter "' + s.title + '" needs 1 to 5 pages' });
      }
    });
    if (!secs.some(function (s) { return s.kind === 'Chapter'; })) errors.push({ line: 1, msg: 'The story has no chapters' });
    return { fm: fm, secs: secs, errors: errors, warnings: warnings };
  }

  var cancelled = false, waiting = {};
  window.charmCore = {
    validate: function (a) {
      var p = parse(a.story), ch = p.secs.filter(function (s) { return s.kind === 'Chapter'; });
      var lines = ch.reduce(function (n, c) { return n + c.pages.length + 3; }, 0);
      return Promise.resolve({
        ok: p.errors.length === 0, errors: p.errors, warnings: p.warnings,
        plan: { chapters: ch.length, places: p.secs.filter(function (s) { return s.kind === 'Place'; }).length,
          fx: p.secs.filter(function (s) { return s.kind === 'Surprise'; }).length, lines: lines, frames: ch.length * 90, bytes: ch.length * 24000 + 4000 }
      });
    },
    build: async function (a) {
      cancelled = false;
      var p = parse(a.story);
      if (p.errors.length) { post({ type: 'error', message: 'Line ' + p.errors[0].line + ': ' + p.errors[0].msg }); return; }
      var files = [], index = { charm: 1, title: p.fm.title, built: new Date().toISOString(), chapters: [], places: [{ id: 'home', clip: '/pl/home.spv', zones: [] }], fx: {} };
      function emit(path, bytes) { files.push({ path: path, sha1: sha1(bytes), size: bytes.length }); post({ type: 'file', path: path, b64: b64(bytes) }); }
      var ch = p.secs.filter(function (s) { return s.kind === 'Chapter'; });
      var total = ch.length, n = 0;
      for (var ci = 0; ci < ch.length; ci++) {
        var c = ch[ci], id = c.keys.id || ('c' + ('0' + (ci + 1)).slice(-2));
        var w = c.keys.when || '', when = /^after:\s*(.+)/.exec(w) ? { after: RegExp.$1 } : /^event:\s*(.+)/.exec(w) ? { event: RegExp.$1 } : { date: w };
        index.chapters.push({ id: id, title: c.title, when: when, dir: '/c/' + id, letter: c.keys.letter || '', pages: c.pages.map(function (x) { return x.text; }) });
        post({ type: 'progress', phase: 'render', done: n, total: total });
        emit('/c/' + id + '/scene.spv', utf8('SPV stub ' + c.title));
        if (a.voice) {
          for (var k = 0; k < c.pages.length; k++) {
            var vid = 'c/' + id + '/v' + k;
            var res = await new Promise(function (ok) { waiting[vid] = ok; post({ type: 'voice', id: vid, text: c.pages[k].text, voice: p.fm.narrator || 'bm_george' }); });
            if (cancelled) return;
            emit('/c/' + id + '/v' + k + '.spa', utf8('SPA1' + res.sampleRate + ':' + res.pcm16.length));
            post({ type: 'progress', phase: 'voice', done: k + 1, total: c.pages.length });
          }
        }
        n++;
        if (cancelled) return;
      }
      emit('/story.json', utf8(JSON.stringify(index)));
      emit('/home/banner.spv', utf8('SPV stub banner'));
      post({ type: 'progress', phase: 'pack', done: 1, total: 1 });
      post({ type: 'done', pack: { format: 1, name: p.fm.title, full: true, files: files } });
    },
    voiceResult: function (r) { var f = waiting[r.id]; if (f) { delete waiting[r.id]; f(r); } },
    cancel: function () { cancelled = true; Object.keys(waiting).forEach(function (k) { waiting[k]({ sampleRate: 0, pcm16: '' }); }); }
  };
})();
