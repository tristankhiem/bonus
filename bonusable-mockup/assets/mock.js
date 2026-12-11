/* Offline replica layer.
 * - Serves recorded GET responses (window.__FX) for XMLHttpRequest / fetch.
 * - Blocks every non-GET request (POST/PUT/PATCH/DELETE): nothing can change data.
 * - Maps in-app links to the local replica pages; forms never submit.
 */
(function () {
  'use strict';
  var FX = window.__FX || {};
  var PAGES = window.__PAGES || {};           // "/Bonusable/Search" -> "search.html"
  var ORIGIN = 'https://qaarp.mantu.com';

  function toAbs(u) {
    try { return new URL(u, ORIGIN + (window.__ORIG_PATH || '/Bonusable/')); } catch (e) { return null; }
  }
  function key(u) {
    var x = toAbs(u); if (!x) return null;
    if (x.origin !== ORIGIN) return null;
    var p = [];
    x.searchParams.forEach(function (v, k) { if (k !== '_') p.push([k, v]); });
    p.sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0); });
    return x.pathname + (p.length ? '?' + p.map(function (kv) { return encodeURIComponent(kv[0]) + '=' + encodeURIComponent(kv[1]); }).join('&') : '');
  }
  function lookup(u) {
    var k = key(u); if (!k) return null;
    if (FX[k]) return FX[k];
    var path = k.split('?')[0];
    // fallback: same endpoint recorded with other parameters (e.g. other search term / page / timestamp)
    var best = null;
    Object.keys(FX).forEach(function (fk) { if (!best && fk.split('?')[0] === path) best = FX[fk]; });
    if (best) return best;
    var ci = Object.keys(FX).filter(function (fk) { return fk.toLowerCase() === k.toLowerCase(); })[0];
    return ci ? FX[ci] : null;
  }

  function toast(msg) {
    try {
      var d = document.createElement('div');
      d.className = 'replica-toast';
      d.textContent = msg;
      document.body.appendChild(d);
      setTimeout(function () { d.classList.add('show'); }, 10);
      setTimeout(function () { d.classList.remove('show'); setTimeout(function () { d.remove(); }, 400); }, 3200);
    } catch (e) { }
  }
  window.__replicaToast = toast;

  /* ---------- fake XMLHttpRequest ---------- */
  var RealXHR = window.XMLHttpRequest;
  function FakeXHR() {
    this.readyState = 0; this.status = 0; this.statusText = ''; this.responseText = ''; this.response = '';
    this.responseType = ''; this.responseURL = ''; this.timeout = 0; this.withCredentials = false;
    this.upload = { addEventListener: function () { }, removeEventListener: function () { } };
    this._h = {}; this._rh = {}; this._ls = {};
  }
  FakeXHR.UNSENT = 0; FakeXHR.OPENED = 1; FakeXHR.HEADERS_RECEIVED = 2; FakeXHR.LOADING = 3; FakeXHR.DONE = 4;
  FakeXHR.prototype.open = function (m, u) { this._m = String(m || 'GET').toUpperCase(); this._u = u; this.readyState = 1; this._fire('readystatechange'); };
  FakeXHR.prototype.setRequestHeader = function (k, v) { this._h[k] = v; };
  FakeXHR.prototype.getResponseHeader = function (k) { k = String(k).toLowerCase(); return this._rh[k] === undefined ? null : this._rh[k]; };
  FakeXHR.prototype.getAllResponseHeaders = function () { var s = ''; for (var k in this._rh) s += k + ': ' + this._rh[k] + '\r\n'; return s; };
  FakeXHR.prototype.overrideMimeType = function () { };
  FakeXHR.prototype.abort = function () { this._aborted = true; };
  FakeXHR.prototype.addEventListener = function (t, f) { (this._ls[t] = this._ls[t] || []).push(f); };
  FakeXHR.prototype.removeEventListener = function (t, f) { var a = this._ls[t] || []; var i = a.indexOf(f); if (i >= 0) a.splice(i, 1); };
  FakeXHR.prototype._fire = function (t) {
    var ev = { type: t, target: this, currentTarget: this, lengthComputable: false, loaded: 0, total: 0 };
    if (typeof this['on' + t] === 'function') { try { this['on' + t](ev); } catch (e) { console.error(e); } }
    (this._ls[t] || []).slice().forEach(function (f) { try { f.call(this, ev); } catch (e) { console.error(e); } }, this);
  };
  FakeXHR.prototype.send = function () {
    var self = this;
    setTimeout(function () {
      if (self._aborted) return;
      var ext = toAbs(self._u);
      if (ext && ext.origin !== ORIGIN) { self._finish(0, '', null); self._fire('error'); self._fire('loadend'); return; }
      if (self._m !== 'GET' && self._m !== 'HEAD') {
        toast('Replica: action "' + self._m + ' ' + (ext ? ext.pathname : self._u) + '" is disabled (read-only copy).');
        self._finish(403, '', 'text/plain'); self._fire('load'); self._fire('loadend'); return;
      }
      var fx = lookup(self._u);
      if (!fx) {
        if (self.responseType === 'blob') toast('Replica: downloads are disabled.');
        self._finish(404, '', 'text/plain'); self._fire('load'); self._fire('loadend'); return;
      }
      self._finish(fx.status || 200, fx.body, fx.ct);
      self._fire('load'); self._fire('loadend');
    }, 60);
  };
  FakeXHR.prototype._finish = function (status, body, ct) {
    this.status = status; this.statusText = status === 200 ? 'OK' : (status === 404 ? 'Not Found' : status === 403 ? 'Forbidden' : '');
    this._rh = ct ? { 'content-type': ct } : {};
    this.responseURL = String(this._u || '');
    if (this.responseType === 'json') { try { this.response = JSON.parse(body); } catch (e) { this.response = null; } }
    else if (this.responseType === 'blob') { this.response = new Blob([body || ''], { type: ct || 'application/octet-stream' }); }
    else { this.responseText = body || ''; this.response = this.responseText; }
    this.readyState = 2; this._fire('readystatechange');
    this.readyState = 3; this._fire('readystatechange');
    this.readyState = 4; this._fire('readystatechange');
  };
  window.XMLHttpRequest = FakeXHR;

  /* ---------- fake fetch ---------- */
  var realFetch = window.fetch;
  window.fetch = function (input, init) {
    var u = typeof input === 'string' ? input : (input && input.url);
    var m = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
    var ext = toAbs(u);
    if (ext && ext.origin !== ORIGIN && /^https?:/.test(ext.protocol)) {
      return Promise.reject(new TypeError('Replica: external request blocked'));
    }
    if (m !== 'GET' && m !== 'HEAD') {
      toast('Replica: action "' + m + ' ' + (ext ? ext.pathname : u) + '" is disabled (read-only copy).');
      return Promise.resolve(new Response('', { status: 403 }));
    }
    var fx = lookup(u);
    if (!fx) return Promise.resolve(new Response('', { status: 404 }));
    return Promise.resolve(new Response(fx.body, { status: fx.status || 200, headers: fx.ct ? { 'Content-Type': fx.ct } : {} }));
  };

  /* ---------- block beacons / websockets ---------- */
  if (navigator.sendBeacon) navigator.sendBeacon = function () { return true; };
  window.WebSocket = function () { throw new Error('Replica: WebSocket disabled'); };

  /* ---------- links & forms ---------- */
  function localHref(h) {
    if (!h) return null;
    var x = toAbs(h); if (!x || x.origin !== ORIGIN) return null;
    var k = key(h);
    if (PAGES[k]) return PAGES[k];
    if (PAGES[x.pathname]) return PAGES[x.pathname];
    var lower = x.pathname.toLowerCase().replace(/\/$/, '');
    for (var p in PAGES) { if (p.toLowerCase().replace(/\/$/, '') === lower) return PAGES[p]; }
    return null;
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a || e.defaultPrevented) return;
    var h = a.getAttribute('href');
    if (!h || h.charAt(0) === '#' || /^javascript:/i.test(h)) return;
    if (/^[\w\-]+\.html([?#].*)?$/i.test(h)) return;                  // already a local replica page
    if (a.getAttribute('data-toggle') === 'modal') return;           // bootstrap remote modal -> served by fake XHR
    var loc = localHref(h);
    if (loc) { e.preventDefault(); window.location.href = loc; return; }
    e.preventDefault();
    toast('Replica: this link is not part of the offline copy (' + h + ').');
  }, false);

  // Navigation done by scripts (window.location = '/Bonusable/...') cannot be intercepted reliably;
  // we expose a helper used by the build step's rewrite of common patterns.
  window.__replicaGo = function (h) { var l = localHref(h); if (l) window.location.href = l; else toast('Replica: page not captured (' + h + ').'); };

  document.addEventListener('submit', function (e) {
    e.preventDefault(); e.stopImmediatePropagation();
    toast('Replica: form submission is disabled (read-only copy).');
  }, true);
})();
