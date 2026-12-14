/*
 * AlfreSkyBoard - live "what's flying over me" LED board.
 * Runs unchanged in: Samsung Tizen TV web app, Android WebView app, and any browser (PWA).
 * Written without async/await or optional chaining so it runs on older Samsung TVs (Tizen 3+).
 */
(function () {
  'use strict';

  // ---------------------------------------------------------------- settings
  var DEFAULTS = { radiusKm: 40, minAltFt: 500, rotateSec: 12, units: 'km', clock: '24',
    locMode: 'auto', lat: null, lon: null };
  var REFRESH_MS = 10000;          // live positions poll
  var cfg = loadCfg();

  function loadCfg() {
    try { return Object.assign({}, DEFAULTS, JSON.parse(localStorage.getItem('alfreskyboard.cfg') || '{}')); }
    catch (e) { return Object.assign({}, DEFAULTS); }
  }
  function saveCfg() { try { localStorage.setItem('alfreskyboard.cfg', JSON.stringify(cfg)); } catch (e) {} }

  // ---------------------------------------------------------------- helpers
  function $(id) { return document.getElementById(id); }
  function toRad(d) { return d * Math.PI / 180; }
  function distKm(a, b, c, d) {
    var R = 6371, dLat = toRad(c - a), dLon = toRad(d - b);
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(a)) * Math.cos(toRad(c)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  function timeout(ms) { return new Promise(function (_, rej) { setTimeout(function () { rej(new Error('timeout')); }, ms); }); }
  function getJSON(url, opts, ms) {
    return Promise.race([
      fetch(url, opts || {}).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }),
      timeout(ms || 12000)
    ]);
  }
  function fmtDist(km) {
    if (cfg.units === 'mi') return Math.round(km * 0.621371) + 'mi';
    if (cfg.units === 'nm') return Math.round(km * 0.539957) + 'nm';
    return Math.round(km) + 'km';
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmtTime(ms) {
    if (ms == null || !isFinite(ms)) return '--:--';
    var d = new Date(ms), h = d.getHours(), m = pad(d.getMinutes());
    if (cfg.clock === '12') { var ap = h < 12 ? 'a' : 'p'; h = h % 12 || 12; return h + ':' + m + ap; }
    return pad(h) + ':' + m;
  }
  function cacheGet(k) { try { var v = JSON.parse(localStorage.getItem('sb.' + k)); if (v && v.exp > Date.now()) return v.d; } catch (e) {} return undefined; }
  function cacheSet(k, d, ttlH) { try { localStorage.setItem('sb.' + k, JSON.stringify({ d: d, exp: Date.now() + ttlH * 3600e3 })); } catch (e) {} }

  // ---------------------------------------------------------------- location
  var here = null;   // {lat, lon, src}

  function locate() {
    if (cfg.locMode === 'manual' && isFinite(cfg.lat) && isFinite(cfg.lon) && cfg.lat !== null) {
      return Promise.resolve({ lat: +cfg.lat, lon: +cfg.lon, src: 'manual' });
    }
    return gps().catch(ipLocate);
  }
  function gps() {
    return new Promise(function (res, rej) {
      if (!navigator.geolocation) return rej(new Error('no geolocation'));
      navigator.geolocation.getCurrentPosition(
        function (p) { res({ lat: p.coords.latitude, lon: p.coords.longitude, src: 'GPS' }); },
        rej, { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 });
    });
  }
  function ipLocate() {
    return getJSON('https://get.geojs.io/v1/ip/geo.json').then(function (j) {
      return { lat: +j.latitude, lon: +j.longitude, src: 'network (' + (j.city || 'IP') + ')' };
    }).catch(function () {
      return getJSON('https://ipwho.is/').then(function (j) {
        if (!j.success) throw new Error('ipwho failed');
        return { lat: +j.latitude, lon: +j.longitude, src: 'network (' + (j.city || 'IP') + ')' };
      });
    });
  }

  // ---------------------------------------------------------------- live aircraft
  // All sources normalised to: {hex, cs, reg, type, alt, gs, trk, lat, lon}
  function fromReadsb(j) {
    return (j.ac || j.aircraft || []).map(function (a) {
      return { hex: a.hex, cs: (a.flight || '').trim(), reg: a.r, type: a.t,
        alt: a.alt_baro === 'ground' ? 0 : (a.alt_baro || a.alt_geom), gs: a.gs, trk: a.track,
        lat: a.lat, lon: a.lon, ground: a.alt_baro === 'ground' };
    });
  }
  var SOURCES = [
    { name: 'adsb.lol', get: function (lat, lon, nm) { return getJSON('https://api.adsb.lol/v2/point/' + lat.toFixed(4) + '/' + lon.toFixed(4) + '/' + nm).then(fromReadsb); } },
    { name: 'airplanes.live', get: function (lat, lon, nm) { return getJSON('https://api.airplanes.live/v2/point/' + lat.toFixed(4) + '/' + lon.toFixed(4) + '/' + nm).then(fromReadsb); } },
    { name: 'OpenSky', get: function (lat, lon, nm) {
      var dLat = nm / 60, dLon = nm / (60 * Math.cos(toRad(lat)));
      var u = 'https://opensky-network.org/api/states/all?lamin=' + (lat - dLat) + '&lomin=' + (lon - dLon) + '&lamax=' + (lat + dLat) + '&lomax=' + (lon + dLon);
      return getJSON(u).then(function (j) {
        return (j.states || []).map(function (s) {
          return { hex: s[0], cs: (s[1] || '').trim(), alt: s[7] != null ? s[7] * 3.28084 : null, gs: s[9] != null ? s[9] * 1.94384 : null,
            trk: s[10], lat: s[6], lon: s[5], ground: s[8] };
        });
      });
    } }
  ];
  var sourceIdx = 0;
  function fetchAircraft() {
    var nm = Math.max(5, Math.min(250, Math.round(cfg.radiusKm * 0.54)));
    function tryFrom(i, n) {
      var s = SOURCES[i % SOURCES.length];
      return s.get(here.lat, here.lon, nm).then(function (list) { sourceIdx = i % SOURCES.length; srcName = s.name; return list; })
        .catch(function (e) { if (n >= SOURCES.length - 1) throw e; return tryFrom(i + 1, n + 1); });
    }
    return tryFrom(sourceIdx, 0);
  }

  // ---------------------------------------------------------------- route / airline / type lookups (cached)
  var routeMem = {}, typeMem = {}, airlineMem = {};

  function lookupRoute(cs, ac) {
    if (!cs) return Promise.resolve(null);
    if (routeMem[cs] !== undefined) return Promise.resolve(routeMem[cs]);
    var c = cacheGet('r.' + cs);
    if (c !== undefined) { routeMem[cs] = c; return Promise.resolve(c); }
    routeMem[cs] = null; // in-flight marker prevents duplicate requests
    return getJSON('https://api.adsbdb.com/v0/callsign/' + encodeURIComponent(cs)).then(function (j) {
      var fr = j && j.response && j.response.flightroute;
      if (!fr) throw new Error('no route');
      var ap = function (a) { return a && { iata: a.iata_code, icao: a.icao_code, lat: +a.latitude, lon: +a.longitude, city: a.municipality }; };
      return { airline: fr.airline ? { name: fr.airline.name, iata: fr.airline.iata, icao: fr.airline.icao } : null,
        from: ap(fr.origin), to: ap(fr.destination) };
    }).catch(function () {
      // fallback: adsb.lol route database
      return getJSON('https://api.adsb.lol/api/0/routeset', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planes: [{ callsign: cs, lat: ac.lat, lng: ac.lon }] })
      }).then(function (arr) {
        var r = arr && arr[0];
        if (!r || !r._airports || r._airports.length < 2 || r.plausible === false) return null;
        var A = r._airports, ap = function (a) { return { iata: a.iata, icao: a.icao, lat: +a.lat, lon: +a.lon, city: a.location }; };
        return { airline: null, from: ap(A[0]), to: ap(A[A.length - 1]) };
      });
    }).catch(function () { return null; }).then(function (r) {
      routeMem[cs] = r; cacheSet('r.' + cs, r, r ? 24 : 2); return r;
    });
  }

  function lookupAirline(icao) {
    if (!icao || !/^[A-Z]{3}$/.test(icao)) return Promise.resolve(null);
    if (airlineMem[icao] !== undefined) return Promise.resolve(airlineMem[icao]);
    var c = cacheGet('a.' + icao);
    if (c !== undefined) { airlineMem[icao] = c; return Promise.resolve(c); }
    airlineMem[icao] = null;
    return getJSON('https://api.adsbdb.com/v0/airline/' + icao).then(function (j) {
      var a = j && j.response; a = Array.isArray(a) ? a[0] : a;
      return a && a.name ? { name: a.name, iata: a.iata, icao: a.icao } : null;
    }).catch(function () { return null; }).then(function (a) { airlineMem[icao] = a; cacheSet('a.' + icao, a, a ? 720 : 24); return a; });
  }

  function lookupType(ac) {
    var t = ac.type && window.AIRCRAFT_TYPES[ac.type];
    if (t) return Promise.resolve(t);
    if (!ac.hex) return Promise.resolve(ac.type || null);
    if (typeMem[ac.hex] !== undefined) return Promise.resolve(typeMem[ac.hex] || ac.type || null);
    var c = cacheGet('t.' + ac.hex);
    if (c !== undefined) { typeMem[ac.hex] = c; return Promise.resolve(c || ac.type || null); }
    typeMem[ac.hex] = null;
    return getJSON('https://api.adsbdb.com/v0/aircraft/' + ac.hex).then(function (j) {
      var a = j && j.response && j.response.aircraft;
      if (!a) return null;
      if (a.icao_type && window.AIRCRAFT_TYPES[a.icao_type]) return window.AIRCRAFT_TYPES[a.icao_type];
      return ((a.manufacturer || '').split(' ')[0] + ' ' + (a.type || '')).trim() || null;
    }).catch(function () { return null; }).then(function (n) { typeMem[ac.hex] = n; cacheSet('t.' + ac.hex, n, n ? 720 : 24); return n || ac.type || null; });
  }

  // ---------------------------------------------------------------- airline logos
  var logoMem = {};
  function loadLogo(iata, icao) {
    var key = iata || icao;
    if (!key) return null;
    if (logoMem[key]) return logoMem[key];
    var urls = [];
    if (iata) urls.push('https://pics.avs.io/200/200/' + iata + '.png', 'https://images.kiwi.com/airlines/128/' + iata + '.png');
    if (icao) urls.push('https://www.flightaware.com/images/airline_logos/90p/' + icao + '.png');
    var entry = { img: null, ok: false };
    logoMem[key] = entry;
    (function next(i) {
      if (i >= urls.length) return;
      var im = new Image();
      im.onload = function () { if (im.naturalWidth > 8) { entry.img = im; entry.ok = true; dirty = true; } else next(i + 1); };
      im.onerror = function () { next(i + 1); };
      im.src = urls[i];
    })(0);
    return entry;
  }

  // ---------------------------------------------------------------- state
  var flights = [];      // enriched, sorted by distance from us
  var current = 0, pinnedHex = null, lastSwitch = Date.now();
  var srcName = '', lastOk = 0, errMsg = '', dirty = true;

  function refresh() {
    if (!here) return;
    fetchAircraft().then(function (list) {
      lastOk = Date.now(); errMsg = '';
      var prev = {}; flights.forEach(function (f) { prev[f.hex] = f; });
      flights = list.filter(function (a) {
        return a.lat != null && a.lon != null && !a.ground && (a.alt == null || a.alt >= cfg.minAltFt);
      }).map(function (a) {
        var f = prev[a.hex] || {};
        for (var k in a) f[k] = a[k];
        f.dist = distKm(here.lat, here.lon, a.lat, a.lon);
        return f;
      }).filter(function (f) { return f.dist <= cfg.radiusKm; })
        .sort(function (a, b) { return a.dist - b.dist; });
      flights.forEach(enrich);
      if (pinnedHex) { var i = indexOfHex(pinnedHex); if (i >= 0) current = i; else pinnedHex = null; }
      if (current >= flights.length) current = 0;
      dirty = true; renderList();
    }).catch(function (e) { errMsg = 'Flight data unavailable - retrying'; dirty = true; console.warn(e); });
  }
  function indexOfHex(h) { for (var i = 0; i < flights.length; i++) if (flights[i].hex === h) return i; return -1; }

  function enrich(f) {
    if (f._enriching) return;
    f._enriching = true;
    var icao = /^[A-Z]{3}\d/.test(f.cs) ? f.cs.slice(0, 3) : null;
    Promise.all([lookupRoute(f.cs, f), lookupType(f), lookupAirline(icao)]).then(function (r) {
      f.route = r[0]; f.typeName = r[1];
      f.airline = (r[0] && r[0].airline) || r[2] || null;
      if (f.airline) f.logo = loadLogo(f.airline.iata, f.airline.icao);
      f._enriching = false; dirty = true; renderList();
    });
  }

  // Derived numbers for display: progress, distance to go, estimated dep/arr times
  function computeTrip(f) {
    var r = f.route;
    if (!r || !r.from || !r.to || !isFinite(r.from.lat) || !isFinite(r.to.lat)) return null;
    var flown = distKm(r.from.lat, r.from.lon, f.lat, f.lon);
    var togo = distKm(f.lat, f.lon, r.to.lat, r.to.lon);
    var total = flown + togo;
    var kmh = (f.gs && f.gs > 80 ? f.gs : 450) * 1.852;   // fall back to typical cruise
    var cruise = Math.max(kmh, 650);                          // average over the trip is closer to cruise speed
    var now = Date.now();
    return {
      progress: total > 0 ? flown / total : 0,
      togo: togo,
      // ~15 min taxi/climb, ~10 min approach/landing allowances
      dep: now - (flown / cruise) * 3600e3 - 15 * 60e3,
      eta: now + (togo / kmh) * 3600e3 + (togo > 30 ? 10 : 3) * 60e3
    };
  }

  // ---------------------------------------------------------------- LED renderer
  // A low-resolution "panel" is drawn, then blown up so every pixel becomes a round LED.
  var W = 192, H = 96;
  var lo = document.createElement('canvas'); lo.width = W; lo.height = H;
  var lctx = lo.getContext('2d');
  var txt = document.createElement('canvas'); txt.width = W; txt.height = 16;
  var tctx = txt.getContext('2d');
  var led = $('led'), ctx = led.getContext('2d');
  var cell = 4, maskPattern = null;
  var FONT = 'bold 12px "DejaVu Sans Mono", "Droid Sans Mono", "Roboto Mono", "Courier New", monospace';

  var appLogo = new Image(); appLogo.onload = function () { dirty = true; }; appLogo.src = 'img/icon-192.png';
  var WHITE = [235, 240, 255], GREEN = [40, 230, 180], RED = [230, 40, 60], AMBER = [255, 170, 40], DIM = [120, 120, 140];

  function resize() {
    var stage = $('stage');
    var portrait = window.innerHeight > window.innerWidth;
    var availW = stage.clientWidth || window.innerWidth, availH = portrait ? window.innerHeight * 0.45 : (stage.clientHeight || window.innerHeight);
    var dpr = window.devicePixelRatio || 1;
    cell = Math.max(2, Math.floor(Math.min(availW * dpr / W, availH * dpr / H)));
    led.width = W * cell; led.height = H * cell;
    led.style.width = (W * cell / dpr) + 'px'; led.style.height = (H * cell / dpr) + 'px';
    // LED mask: opaque black everywhere except a round hole per pixel
    var m = document.createElement('canvas'); m.width = m.height = cell;
    var mc = m.getContext('2d');
    mc.fillStyle = '#000'; mc.fillRect(0, 0, cell, cell);
    mc.globalCompositeOperation = 'destination-out';
    mc.beginPath(); mc.arc(cell / 2, cell / 2, cell * 0.42, 0, Math.PI * 2); mc.fill();
    maskPattern = ctx.createPattern(m, 'repeat');
    dirty = true;
  }

  // Draws crisp (thresholded) text in one colour. Returns width in pixels. Scrolls if wider than maxW.
  function measure(s) { tctx.font = FONT; return Math.ceil(tctx.measureText(s).width); }
  function text(s, x, y, rgb, maxW, t) {
    tctx.font = FONT;
    var w = measure(s), off = 0;
    maxW = maxW || (W - x);
    if (w > maxW) { var span = w - maxW + 24; off = Math.floor(((t / 60) % (span + 40)) ) - 20; off = Math.max(0, Math.min(span - 24, off)); }
    tctx.clearRect(0, 0, W, 16);
    tctx.fillStyle = '#fff'; tctx.textBaseline = 'top';
    tctx.fillText(s, -off, 2);
    var id = tctx.getImageData(0, 0, Math.min(maxW, W), 16), d = id.data;
    for (var i = 0; i < d.length; i += 4) {
      var on = d[i + 3] > 110;
      d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2]; d[i + 3] = on ? 255 : 0;
    }
    tctx.putImageData(id, 0, 0);
    lctx.drawImage(txt, 0, 0, Math.min(maxW, W), 16, x, y, Math.min(maxW, W), 16);
    return Math.min(w, maxW);
  }
  function rgbs(c) { return 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')'; }

  function drawLogo(f, x, y, size) {
    var L = f.logo;
    lctx.save();
    lctx.beginPath(); lctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2); lctx.closePath();
    if (L && L.ok) {
      lctx.fillStyle = '#fff'; lctx.fill(); lctx.clip();
      lctx.imageSmoothingEnabled = true;
      var im = L.img, s = Math.min(size / im.naturalWidth, size / im.naturalHeight) * 0.92;
      var w = im.naturalWidth * s, h = im.naturalHeight * s;
      lctx.drawImage(im, x + (size - w) / 2, y + (size - h) / 2, w, h);
    } else {
      lctx.lineWidth = 2; lctx.strokeStyle = rgbs(f.airline ? RED : DIM); lctx.stroke();
      lctx.restore(); lctx.save();
      var code = (f.airline && (f.airline.iata || f.airline.icao)) || (/^[A-Z]{3}\d/.test(f.cs || '') ? f.cs.slice(0, 3) : '');
      if (code) text(code, x + Math.round((size - measure(code)) / 2), y + size / 2 - 8, WHITE, size);
      else planeIcon(x + size / 2, y + size / 2, f.trk || 0);
    }
    lctx.restore();
  }
  function planeIcon(cx, cy, trk) {
    lctx.save(); lctx.translate(cx, cy); lctx.rotate(toRad(trk)); lctx.fillStyle = rgbs(WHITE);
    lctx.fillRect(-1, -10, 3, 20); lctx.fillRect(-9, -2, 19, 3); lctx.fillRect(-4, 7, 9, 2);
    lctx.restore();
  }

  function draw(t) {
    lctx.fillStyle = '#16161c'; lctx.fillRect(0, 0, W, H);  // unlit LEDs
    var f = flights[current];
    if (!here) {
      if (appLogo.complete && appLogo.naturalWidth) lctx.drawImage(appLogo, 2, 3, 38, 38);
      text('AlfreSkyBoard', 44, 4, GREEN); text('Finding your', 44, 20, WHITE); text('location...', 4, 47, WHITE);
    } else if (!f) {
      if (appLogo.complete && appLogo.naturalWidth) lctx.drawImage(appLogo, 2, 3, 38, 38); else planeIcon(20, 20, (t / 40) % 360);
      text('AlfreSkyBoard', 44, 4, GREEN);
      text(errMsg ? 'Offline' : 'Scanning sky', 44, 20, errMsg ? AMBER : WHITE);
      text(errMsg || ('No flights in ' + fmtDist(cfg.radiusKm)), 4, 44, DIM, W - 8, t);
      text(fmtTime(Date.now()), 4, 62, WHITE);
      text(here.src.slice(0, 26), 4, 78, DIM, W - 8, t);
    } else {
      var trip = computeTrip(f);
      var X = 44, RW = W - X - 2;
      drawLogo(f, 2, 3, 38);
      text((f.airline && f.airline.name) || (f.reg ? 'Reg ' + f.reg : 'Unknown airline'), X, 0, WHITE, RW, t);
      text(f.cs || f.reg || (f.hex || '').toUpperCase(), X, 13, WHITE, RW, t);
      // progress bar
      var by = 28, bx = X, bw = RW - 2;
      if (trip) {
        var p = Math.max(0, Math.min(1, trip.progress)), px = Math.round(bx + bw * p);
        lctx.fillStyle = rgbs(GREEN); lctx.fillRect(bx, by, px - bx, 1);
        for (var dx = px + 1; dx < bx + bw; dx += 2) { lctx.fillStyle = rgbs(dx % 4 ? AMBER : RED); lctx.fillRect(dx, by, 1, 1); }
        lctx.fillStyle = rgbs(WHITE); lctx.fillRect(px - 1, by - 1, 3, 3);
      } else { lctx.fillStyle = rgbs(GREEN); lctx.fillRect(bx, by, bw, 1); }
      var r = f.route;
      var routeTxt = r && r.from && r.to ? (r.from.iata || r.from.icao) + ' -> ' + (r.to.iata || r.to.icao) : 'Route unknown';
      text(routeTxt, X, 31, r ? WHITE : DIM, RW, t);
      text(f.typeName || f.type || 'Aircraft type n/a', 2, 47, WHITE, W - 4, t);
      if (trip) {
        text('Dep ' + fmtTime(trip.dep), 2, 63, WHITE);
        var eta = 'ETA ' + fmtTime(trip.eta);
        text(eta, W - 2 - measure(eta), 63, WHITE);
        text(fmtDist(trip.togo) + ' to go', 2, 79, WHITE);
      } else {
        var alt = f.alt != null ? (f.alt >= 18000 ? 'FL' + Math.round(f.alt / 100) : Math.round(f.alt) + 'ft') : '';
        text(alt + (f.gs ? '  ' + Math.round(f.gs) + 'kt' : ''), 2, 63, WHITE);
        text(fmtDist(f.dist) + ' from you', 2, 79, WHITE);
      }
      // small "n of m" indicator, bottom-right
      if (flights.length > 1) { var nm = (current + 1) + '/' + flights.length; text(nm, W - 2 - measure(nm), 79, DIM); }
    }
    // blow up + LED mask
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(lo, 0, 0, W * cell, H * cell);
    if (maskPattern) { ctx.fillStyle = maskPattern; ctx.fillRect(0, 0, led.width, led.height); }
  }

  function loop(t) {
    if (!pinnedHex && flights.length > 1 && Date.now() - lastSwitch > cfg.rotateSec * 1000) { next(1, true); }
    var f = flights[current];
    // redraw continuously only when something animates (scrolling text); otherwise ~2 fps for the clock
    if (dirty || (t | 0) % 500 < 20 || (f && needsScroll(f))) { draw(t); dirty = false; }
    requestAnimationFrame(loop);
  }
  function needsScroll(f) {
    return measure((f.airline && f.airline.name) || '') > W - 46 || measure(f.typeName || '') > W - 4;
  }
  function next(dir, auto) {
    if (!flights.length) return;
    current = (current + dir + flights.length) % flights.length;
    lastSwitch = Date.now(); if (!auto) pinnedHex = null; dirty = true; renderList();
  }

  // ---------------------------------------------------------------- list (portrait phones / tablets)
  function renderList() {
    var el = $('list');
    if (!el || getComputedStyle(el).display === 'none') return;
    var html = flights.slice(0, 40).map(function (f, i) {
      var r = f.route, name = (f.airline && f.airline.name) || '';
      var logo = f.logo && f.logo.ok ? '<img src="' + f.logo.img.src + '" alt="">' : '<div class="badge">' + (/^[A-Z]{3}\d/.test(f.cs || '') ? esc(f.cs.slice(0, 3)) : '✈') + '</div>';
      var route = r && r.from && r.to ? (r.from.iata || r.from.icao) + ' → ' + (r.to.iata || r.to.icao) : '';
      return '<div class="row' + (i === current ? ' active' : '') + '" data-hex="' + esc(f.hex) + '">' + logo +
        '<div class="main"><div class="t1">' + esc(f.cs || f.hex) + ' ' + esc(route) + '</div><div class="t2">' +
        esc([name, f.typeName || f.type].filter(Boolean).join(' · ')) + '</div></div>' +
        '<div class="d">' + fmtDist(f.dist) + '<br>' + (f.alt != null ? Math.round(f.alt).toLocaleString() + 'ft' : '') + '</div></div>';
    }).join('');
    el.innerHTML = html || '<p style="color:#666;padding:12px">No aircraft within ' + fmtDist(cfg.radiusKm) + ' right now.</p>';
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  $('list').addEventListener('click', function (e) {
    var row = e.target.closest ? e.target.closest('.row') : null;
    if (!row) return;
    var i = indexOfHex(row.getAttribute('data-hex'));
    if (i >= 0) { current = i; pinnedHex = flights[i].hex; lastSwitch = Date.now(); dirty = true; renderList(); }
  });

  // ---------------------------------------------------------------- status line
  function status() {
    var s = here ? here.src : 'locating';
    if (srcName) s += ' · ' + srcName;
    if (lastOk) s += ' · updated ' + Math.round((Date.now() - lastOk) / 1000) + 's ago';
    if (pinnedHex) s += ' · pinned (tap display to resume)';
    $('status').textContent = s;
  }

  // ---------------------------------------------------------------- settings dialog
  var dlg = $('settings');
  function openSettings() {
    $('s-radius').value = cfg.radiusKm; $('s-minalt').value = cfg.minAltFt; $('s-rotate').value = cfg.rotateSec;
    $('s-units').value = cfg.units; $('s-clock').value = cfg.clock; $('s-locmode').value = cfg.locMode;
    $('s-lat').value = cfg.lat != null ? cfg.lat : (here ? here.lat.toFixed(4) : '');
    $('s-lon').value = cfg.lon != null ? cfg.lon : (here ? here.lon.toFixed(4) : '');
    $('s-locinfo').textContent = here ? 'Current: ' + here.lat.toFixed(3) + ', ' + here.lon.toFixed(3) + ' via ' + here.src : '';
    syncLoc(); dlg.classList.remove('hidden'); $('s-radius').focus();
  }
  function closeSettings() { dlg.classList.add('hidden'); $('gear').blur(); }
  function syncLoc() { $('manual-loc').style.display = $('s-locmode').value === 'manual' ? '' : 'none'; }
  $('s-locmode').addEventListener('change', syncLoc);
  $('s-cancel').addEventListener('click', closeSettings);
  $('s-save').addEventListener('click', function () {
    var num = function (id, d) { var v = parseFloat($(id).value); return isFinite(v) ? v : d; };
    var oldLoc = cfg.locMode + cfg.lat + cfg.lon;
    cfg.radiusKm = Math.max(5, Math.min(460, num('s-radius', DEFAULTS.radiusKm)));
    cfg.minAltFt = Math.max(0, num('s-minalt', DEFAULTS.minAltFt));
    cfg.rotateSec = Math.max(3, num('s-rotate', DEFAULTS.rotateSec));
    cfg.units = $('s-units').value; cfg.clock = $('s-clock').value; cfg.locMode = $('s-locmode').value;
    cfg.lat = cfg.locMode === 'manual' ? num('s-lat', null) : null;
    cfg.lon = cfg.locMode === 'manual' ? num('s-lon', null) : null;
    saveCfg(); closeSettings();
    if (oldLoc !== cfg.locMode + cfg.lat + cfg.lon) start(); else refresh();
  });
  $('gear').addEventListener('click', openSettings);
  $('led').addEventListener('click', function () { if (pinnedHex) { pinnedHex = null; dirty = true; } else next(1); });

  // Swipe left/right on the display
  var sx = null;
  $('led').addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; }, { passive: true });
  $('led').addEventListener('touchend', function (e) {
    if (sx == null) return; var dx = e.changedTouches[0].clientX - sx; sx = null;
    if (Math.abs(dx) > 40) { next(dx < 0 ? 1 : -1); e.preventDefault(); }
  });

  // ---------------------------------------------------------------- remote control / keyboard
  var KEY = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, ENTER: 13, BACK: 10009, ESC: 27, BACKSPACE: 8 };
  function focusables() { return Array.prototype.slice.call(dlg.querySelectorAll('input, select, button')).filter(function (e) { return e.offsetParent !== null; }); }
  document.addEventListener('keydown', function (e) {
    var k = e.keyCode, open = !dlg.classList.contains('hidden');
    if (open) {
      if (k === KEY.BACK || k === KEY.ESC) { closeSettings(); e.preventDefault(); return; }
      if (k === KEY.UP || k === KEY.DOWN) {
        var els = focusables(), i = els.indexOf(document.activeElement);
        if (document.activeElement && document.activeElement.tagName === 'SELECT' && document.activeElement._editing) return;
        i = (i + (k === KEY.DOWN ? 1 : -1) + els.length) % els.length; els[i].focus(); e.preventDefault();
      }
      return;
    }
    if (k === KEY.RIGHT) next(1);
    else if (k === KEY.LEFT) next(-1);
    else if (k === KEY.ENTER || k === KEY.UP || k === KEY.DOWN) { openSettings(); e.preventDefault(); }
    else if (k === KEY.BACK) { exitApp(); e.preventDefault(); }
  });
  function exitApp() {
    try { if (window.tizen) { tizen.application.getCurrentApplication().exit(); return; } } catch (err) {}
    try { if (window.AndroidBridge) { window.AndroidBridge.exit(); return; } } catch (err) {}
  }
  // Called by the Android wrapper when the hardware Back button is pressed.
  window.onAppBack = function () {
    if (!dlg.classList.contains('hidden')) { closeSettings(); return 'handled'; }
    return 'exit';
  };

  // ---------------------------------------------------------------- platform niceties
  function platformInit() {
    try { // Samsung TV: register remote keys + keep the screen saver off
      if (window.tizen && tizen.tvinputdevice) ['MediaPlayPause', 'ColorF0Red'].forEach(function (k) { try { tizen.tvinputdevice.registerKey(k); } catch (e) {} });
      if (window.webapis && webapis.appcommon) webapis.appcommon.setScreenSaver(webapis.appcommon.AppCommonScreenSaverState.SCREEN_SAVER_OFF);
    } catch (e) {}
    try { if (navigator.wakeLock) { var req = function () { navigator.wakeLock.request('screen').catch(function () {}); }; req(); document.addEventListener('visibilitychange', function () { if (!document.hidden) req(); }); } } catch (e) {}
    if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(function () {});
  }

  // ---------------------------------------------------------------- start
  var timer = null;
  function start() {
    here = null; flights = []; dirty = true; status();
    locate().then(function (loc) {
      here = loc; status(); refresh();
      clearInterval(timer); timer = setInterval(refresh, REFRESH_MS);
    }).catch(function () {
      errMsg = 'Location unknown - open settings'; here = { lat: 0, lon: 0, src: 'unknown - set manually' }; dirty = true;
    });
  }
  window.addEventListener('resize', function () { resize(); renderList(); });
  setInterval(status, 1000);
  platformInit(); resize(); start(); requestAnimationFrame(loop);

  // test hook (used only by the screenshot test harness)
  window.__skyboard = { setData: function (loc, list) { clearInterval(timer); here = loc; flights = list; current = 0; dirty = true; renderList(); }, draw: function () { draw(0); }, cfg: cfg };
})();
