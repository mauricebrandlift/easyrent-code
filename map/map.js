/*!
 * EasyRent kaart v1
 * Eén script voor alle kaarten op easyrentsuriname.nl. Elke kaart is een element met
 * data-map="wrapper"; alle instellingen staan als attributen op die wrapper.
 *
 * Wrapper-attributen
 *   data-map-prijs="auto|nacht|maand"   welk bedrag in het prijslabel (auto: nacht, anders maand)
 *   data-map-poi="none|all"             voorzieningen standaard aan of uit (chips om te wisselen)
 *   data-map-chips="on|off"             categorie-chips tonen (standaard on)
 *   data-map-filter="on|off"            lijst filteren op kaartgebied (standaard off)
 *   data-map-fuzz="100"                 toon woningen ~N meter verschoven (vast per adres)
 *   data-map-marge-km="15"              max uitzoomen/schuiven: Paramaribo (en buitenste woning) + N km, standaard 15
 *   data-map-split="1280"               vanaf deze breedte staat de kaart naast de lijst
 *   data-map-count="[selector]"         element(en) waarin het aantal zichtbare woningen komt
 *   data-map-sub=".selector"            element in het item met de subtitel (wijk/district)
 *   data-map-cirkel="400"               detailpagina: geen prijspin maar een cirkel van N meter
 *                                       rond de (verschoven) plek, met huisje in het midden
 *
 * Elementen binnen de wrapper
 *   [data-map="panel"]    kaartpaneel          [data-map="canvas"]  kaart zelf
 *   [data-map="chips"]    plek voor chips      [data-map="list-col"] lijstkolom (verborgen in kaartstand)
 *   [data-map="expand"]   kaart vergroten/terug   [data-map="close"]  terug naar lijst (mobiel)
 *   [data-map="toggle"]   "Toon op kaart" (mag ook buiten de wrapper staan)
 *   [data-map-item]       woning: data-id, data-lat, data-lng, data-prijs-nacht, data-prijs-maand,
 *                         data-naam, optioneel data-img, data-url, data-sub
 *   [data-map-poi]        voorziening: data-cat, data-lat, data-lng, data-naam, data-tekst
 *
 * Werkt samen met Finsweet (items uit de DOM) en eigen filters die items verbergen met
 * style.display="none" of data-availability/data-bedroom/data-guests-ok="false".
 */
(function () {
  if (window.__ktMapLoaded) return; window.__ktMapLoaded = true;

  var STYLE = 'https://tiles.openfreemap.org/styles/positron';
  var LIB = 'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl';
  var PARAMARIBO = [[-55.27, 5.75], [-55.10, 5.89]];
  // Lijniconen (24x24, stroke = currentColor) voor voorzieningen: in de 'In de buurt'-pil en op de kaart.
  var ICONS = {
    ziekenhuis: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M12 8v8M8 12h8"/>',
    supermarkt: '<circle cx="9" cy="20" r="1.3"/><circle cx="18" cy="20" r="1.3"/><path d="M2 3h3l2.6 12.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.1L21 8H6.2"/>',
    mall: '<path d="M5 8h14l-1.2 12.2H6.2z"/><path d="M9 10V6.5a3 3 0 0 1 6 0V10"/>',
    apotheek: '<rect x="2.5" y="8.5" width="19" height="7" rx="3.5" transform="rotate(-45 12 12)"/><path d="m8.5 8.5 7 7"/>',
    bezienswaardigheid: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>',
    bank: '<path d="M3 10 12 4l9 6"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20.5h18"/>',
    tankstation: '<path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M4 10h10"/><path d="M14 8h2a2 2 0 0 1 2 2v6a1.5 1.5 0 0 0 3 0V8l-3-3"/>'
  };
  function svgIcon(k) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[k] + '</svg>'; }
  var CATS = {
    ziekenhuis: { label: 'Ziekenhuizen', one: 'Ziekenhuis', color: '#d84339' },
    supermarkt: { label: 'Supermarkten', one: 'Supermarkt', color: '#2e8b57' },
    mall: { label: 'Winkelcentra', one: 'Winkelcentrum', color: '#7e57c2' },
    apotheek: { label: 'Apotheken', one: 'Apotheek', color: '#00897b' },
    bezienswaardigheid: { label: 'Bezienswaardigheden', one: 'Bezienswaardigheid', color: '#e08a00' },
    bank: { label: 'Banken', one: 'Bank', color: '#455a64' },
    tankstation: { label: 'Tankstations', one: 'Tankstation', color: '#6d4c41' }
  };

  var CSS = [
    '.kt-pin{position:relative;background:#fff;color:#102722;font:600 13px/1 Poppins,sans-serif;padding:7px 11px;border-radius:999px;border:1px solid rgba(16,39,34,.10);box-shadow:0 2px 6px rgba(16,39,34,.22);white-space:nowrap;cursor:pointer;transition:transform .15s,background-color .15s,color .15s;user-select:none}',
    '.kt-pin:after{content:"";position:absolute;left:50%;bottom:-4px;width:8px;height:8px;background:inherit;transform:translateX(-50%) rotate(45deg);border-radius:1px}',
    '.kt-pin:hover,.kt-pin.is-active{background:#2979ff;color:#fff;transform:scale(1.08)}',
    '.kt-badge{display:inline-flex;align-items:center;justify-content:center;min-width:18px;height:18px;margin:-3px -5px -3px 7px;padding:0 5px;border-radius:999px;background:#215f51;color:#fff;font-size:11px;font-weight:600}',
    '.kt-pin:hover .kt-badge,.kt-pin.is-active .kt-badge{background:#fff;color:#2979ff}',
    /* label dat grotendeels onder een ander valt wordt een bolletje; bij hover of actief weer een prijs */
    '.kt-pin.is-dot:not(.is-active):not(:hover){width:14px;height:14px;padding:0;font-size:0;border:2px solid #fff;background:#102722;box-shadow:0 1px 4px rgba(16,39,34,.35)}',
    '.kt-pin.is-dot:not(.is-active):not(:hover):after,.kt-pin.is-dot:not(.is-active):not(:hover) .kt-badge{display:none}',
    '.maplibregl-marker.is-front{z-index:5}',
    '.kt-spider{position:relative;width:0;height:0}.kt-spider svg{position:absolute;left:0;top:0;overflow:visible;pointer-events:none}',
    '.kt-spider line{stroke:#215f51;stroke-width:1.5;stroke-opacity:.55}',
    '.kt-spider-dot{position:absolute;left:-6px;top:-6px;width:12px;height:12px;border-radius:50%;background:#215f51;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.3)}',
    '.kt-spider-item{position:absolute;left:0;top:0;transform:translate(-50%,calc(-100% - 4px));transition:left .18s ease,top .18s ease}',
    /* voorzieningen op de kaart: neutraal, het icoon zegt wat het is */
    '.kt-poi{width:32px;height:32px;border-radius:50%;background:#fff;color:#215f51;border:1px solid #d5ddd8;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(16,39,34,.25);cursor:pointer;transition:transform .15s}.kt-poi:hover{transform:scale(1.15)}.kt-poi svg{width:17px;height:17px}',
    '[data-map="chips"]{position:absolute;top:12px;left:12px;right:52px;z-index:4;display:flex;gap:8px;flex-wrap:wrap;pointer-events:none}',
    /* 'In de buurt:' pil met icoonknoppen; label verschijnt direct bij hover (desktop) of kort na tikken (mobiel) */
    '.kt-near{pointer-events:auto;display:inline-flex;align-items:center;gap:2px;background:#fff;color:#102722;border:1px solid #e2ece8;border-radius:999px;padding:4px 5px 4px 14px;box-shadow:0 2px 6px rgba(16,39,34,.12);font:600 13px/1 Poppins,sans-serif;white-space:nowrap}',
    '.kt-near-label{margin-right:6px}',
    '.kt-ic{position:relative;width:34px;height:34px;padding:0;border:0;border-radius:50%;background:transparent;color:#5b6f69;display:flex;align-items:center;justify-content:center;cursor:pointer;transition:background-color .15s,color .15s}',
    '.kt-ic svg{width:18px;height:18px}.kt-ic:hover{background:#eef6f2;color:#102722}',
    /* aan: zachte groentint, net iets donkerder dan hover (#eef6f2), met een dun randje voor contrast */
    '.kt-ic.is-on,.kt-ic.is-on:hover{background:#d6e8e0;color:#102722;box-shadow:inset 0 0 0 1px #b9d4c9}',
    '.kt-tip{position:absolute;top:calc(100% + 8px);left:50%;transform:translateX(-50%);background:#102722;color:#fff;font:600 12px/1 Poppins,sans-serif;padding:7px 9px;border-radius:8px;white-space:nowrap;opacity:0;pointer-events:none;transition:opacity .12s;z-index:2}',
    '.kt-tip:before{content:"";position:absolute;left:50%;top:-4px;width:8px;height:8px;background:inherit;transform:translateX(-50%) rotate(45deg)}',
    '@media (hover:hover){.kt-ic:hover .kt-tip{opacity:1}}.kt-ic:focus-visible .kt-tip,.kt-ic.show-tip .kt-tip{opacity:1}',
    '.kt-filter-toggle{position:absolute;left:12px;top:56px;z-index:4;display:flex;align-items:center;gap:8px;background:#fff;color:#102722;border:1px solid #e2ece8;border-radius:999px;padding:8px 12px;font:600 13px/1 Poppins,sans-serif;box-shadow:0 2px 6px rgba(16,39,34,.12);cursor:pointer;white-space:nowrap;user-select:none}',
    '.kt-filter-toggle input{margin:0;width:15px;height:15px;accent-color:#215f51;cursor:pointer}',
    '.kt-map-out{display:none!important}',
    '[data-map="panel"] [data-map="canvas"]{width:100%;height:100%}',
    /* zoomknoppen in EasyRent-stijl, onder de vergrootknop rechtsboven */
    '[data-map="panel"] .maplibregl-ctrl-top-right{top:52px;right:2px}',
    '[data-map="panel"] .maplibregl-ctrl-group{border-radius:12px;border:1px solid #e2ece8;box-shadow:0 2px 6px rgba(16,39,34,.12);overflow:hidden;background:#fff}',
    '[data-map="panel"] .maplibregl-ctrl-group button{width:40px;height:40px}',
    '[data-map="panel"] .maplibregl-ctrl-group button+button{border-top:1px solid #e2ece8}',
    '[data-map="panel"] .maplibregl-ctrl-group button:not(:disabled):hover{background-color:#eef6f2}',
    '[data-map="panel"] .maplibregl-ctrl-zoom-in .maplibregl-ctrl-icon{background-image:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2716%27 height=%2716%27 fill=%27none%27 stroke=%27%23102722%27 stroke-width=%271.8%27 stroke-linecap=%27round%27%3E%3Cpath d=%27M8 3v10M3 8h10%27/%3E%3C/svg%3E")!important;background-size:16px}',
    '[data-map="panel"] .maplibregl-ctrl-zoom-out .maplibregl-ctrl-icon{background-image:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2716%27 height=%2716%27 fill=%27none%27 stroke=%27%23102722%27 stroke-width=%271.8%27 stroke-linecap=%27round%27%3E%3Cpath d=%27M3 8h10%27/%3E%3C/svg%3E")!important;background-size:16px}',
    '[data-map="expand"] svg{display:block;width:18px;height:18px}',
    '[data-map="wrapper"].kt-noexp .maplibregl-ctrl-top-right{top:0}',
    '.kt-home{width:44px;height:44px;border-radius:50%;background:#215f51;color:#fff;display:flex;align-items:center;justify-content:center;border:3px solid #fff;box-shadow:0 3px 10px rgba(16,39,34,.3)}.kt-home svg{width:20px;height:20px}',
    '.kt-filter-bar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:0 0 16px;font:400 14px/1.4 "Open Sans",sans-serif;color:#215f51}',
    '.kt-filter-bar b{font:600 14px Poppins,sans-serif;color:#102722}',
    '.kt-filter-bar button,.kt-filter-empty button{background:none;border:0;padding:0;color:#2979ff;font:600 14px Poppins,sans-serif;cursor:pointer;text-decoration:underline}',
    '.kt-filter-empty{padding:40px 24px;margin:0 0 16px;border:1px dashed #cfe0da;border-radius:16px;background:#fff;text-align:center;font:400 15px/1.5 "Open Sans",sans-serif;color:#215f51}',
    '.kt-filter-empty b{display:block;font:600 17px Poppins,sans-serif;color:#102722;margin-bottom:4px}',
    '.maplibregl-popup-content{padding:0;border-radius:16px;overflow:hidden;box-shadow:0 10px 30px rgba(16,39,34,.22);font-family:"Open Sans",sans-serif}',
    '.maplibregl-popup-close-button{z-index:3;background:#fff;border-radius:999px;width:26px;height:26px;top:8px;right:8px;font-size:18px;line-height:24px;color:#102722}',
    '.kt-card{display:block;width:300px;color:#102722;text-decoration:none;background:#fff}',
    '.kt-card-img{display:block;width:100%;height:190px;object-fit:cover;background:#e2ece8}',
    '.kt-card-body{padding:12px 14px 14px}',
    '.kt-card-sub{font:600 11px/1.3 "Open Sans",sans-serif;letter-spacing:.04em;text-transform:uppercase;color:#215f51;margin-bottom:3px}',
    '.kt-card-name{font:600 16px/1.3 Poppins,sans-serif;margin:0 0 6px}',
    '.kt-card-meta{font:400 13px/1.4 "Open Sans",sans-serif;color:#215f51;margin:0 0 10px}.kt-card-meta i{font-style:normal;margin:0 6px;opacity:.6}',
    '.kt-card-foot{display:flex;align-items:center;justify-content:space-between;gap:10px}',
    '.kt-card-price{font:400 13px "Open Sans",sans-serif;color:#215f51}.kt-card-price b{font:600 17px Poppins,sans-serif;color:#102722}',
    '.kt-card-btn{background:#2979ff;color:#fff;border-radius:999px;padding:7px 12px;font:600 12px Poppins,sans-serif;white-space:nowrap}',
    '.kt-info{padding:14px 40px 14px 14px;min-width:220px;color:#215f51;font-size:14px}',
    '.kt-info b{display:block;font:600 15px/1.3 Poppins,sans-serif;color:#102722;margin:2px 0 4px}',
    '.kt-info small{display:flex;align-items:center;gap:6px;font-size:11px;font-weight:600;letter-spacing:.04em;text-transform:uppercase}.kt-info small svg{width:15px;height:15px}',
    '[data-map-item].kt-is-active>*{outline:2px solid #2979ff;outline-offset:-2px;border-radius:16px}',
    '.kt-sheet{position:absolute;left:10px;right:10px;bottom:80px;z-index:6;background:#fff;border-radius:16px;box-shadow:0 10px 30px rgba(16,39,34,.28);overflow:hidden;transform:translateY(140%);transition:transform .25s ease}',
    '.kt-sheet.is-show{transform:none}.kt-sheet .kt-card{width:auto}',
    '.kt-sheet-x{position:absolute;top:8px;right:8px;z-index:2;width:28px;height:28px;border-radius:50%;background:#fff;border:0;font-size:18px;line-height:28px;color:#102722;box-shadow:0 1px 4px rgba(0,0,0,.2)}',
    /* kaartstand: kaart neemt de plek van de lijst over */
    '[data-map="wrapper"].kt-map-mode [data-map="list-col"]{display:none!important}',
    '[data-map="wrapper"].kt-map-mode [data-map="panel"]{display:block!important;grid-column:2/-1}',
    /* mobiel: schermvullende kaart */
    '@media (max-width:991px){[data-map="panel"].is-open{display:block!important;position:fixed!important;inset:0;width:auto!important;height:100vh!important;height:100dvh!important;z-index:9998;border-radius:0!important;max-width:none!important}body.kt-map-open{overflow:hidden}body.kt-map-open [data-map="toggle"]{display:none!important}.kt-filter-toggle{display:none!important}}',
    /* mobiel: zwevende kaartknop, alleen zichtbaar zolang de woningenlijst in beeld is */
    '@media (max-width:767px){[data-map="toggle"]{transition:opacity .2s}[data-map="toggle"].kt-float-hide{opacity:0;pointer-events:none}[data-map="toggle"]:before{content:"";width:16px;height:16px;flex:0 0 16px;background:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%23ffffff%27 stroke-width=%272%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27%3E%3Cpath d=%27M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14%27/%3E%3C/svg%3E") center/16px no-repeat}.kt-sheet .kt-card-img{height:170px}}',
    '@media (max-width:767px){[data-map="chips"]{right:12px}[data-map="panel"] .maplibregl-ctrl-top-right{display:none}.kt-spider .kt-pin{padding:9px 13px}}'
  ].join('\n');

  // ---------- helpers ----------
  function num(v) { var n = parseFloat(String(v == null ? '' : v).replace(',', '.')); return isNaN(n) ? null : n; }
  function eur(n) { return '€' + Number(n).toLocaleString('nl-NL'); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function mq(q) { return window.matchMedia(q).matches; }
  // Vaste verschuiving per adres: zelfde coördinaat → zelfde verschuiving, ook bij herladen.
  function fuzz(lat, lng, meters) {
    if (!meters) return [lat, lng];
    var s = lat.toFixed(5) + ',' + lng.toFixed(5), h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    var a = ((h >>> 0) % 3600) / 3600 * 2 * Math.PI;
    var d = meters * (0.6 + (((h >>> 12) % 400) / 1000));
    return [lat + (d * Math.cos(a)) / 111320, lng + (d * Math.sin(a)) / (111320 * Math.cos(lat * Math.PI / 180))];
  }
  function hiddenByOthers(el) {
    return el.style.display === 'none' || el.getAttribute('data-availability') === 'false' ||
      el.getAttribute('data-bedroom') === 'false' || el.getAttribute('data-guests-ok') === 'false';
  }

  var libPromise = null;
  function loadLib() {
    if (window.maplibregl) return Promise.resolve();
    if (libPromise) return libPromise;
    libPromise = new Promise(function (res, rej) {
      if (!document.querySelector('link[href*="maplibre-gl"]')) {
        var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = LIB + '.css'; document.head.appendChild(l);
      }
      var s = document.createElement('script'); s.src = LIB + '.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s);
    });
    return libPromise;
  }

  function init(W) {
    var panel = W.querySelector('[data-map="panel"]'), canvas = W.querySelector('[data-map="canvas"]');
    if (!panel || !canvas) return;
    var chipsEl = W.querySelector('[data-map="chips"]');
    var toggles = Array.prototype.slice.call(document.querySelectorAll('[data-map="toggle"]'));
    var closeBtn = W.querySelector('[data-map="close"]'), expandBtn = W.querySelector('[data-map="expand"]');
    var A = function (n, d) { var v = W.getAttribute('data-map-' + n); return v == null || v === '' ? d : v; };
    var mode = A('prijs', 'auto'), poiDefault = A('poi', 'none'), CHIPS = A('chips', 'on') !== 'off';
    var CIRKEL = num(A('cirkel', 0)) || 0;
    // Detailpagina zonder coördinaten: hele kaartblok verbergen in plaats van een lege kaart.
    if (CIRKEL) {
      var it0 = W.querySelector('[data-map-item]');
      if (!it0 || num(it0.getAttribute('data-lat')) === null || num(it0.getAttribute('data-lng')) === null) { W.style.display = 'none'; return; }
    }
    var FILTER = A('filter', 'off') === 'on' && !CIRKEL, FUZZ = num(A('fuzz', 0)) || 0, MARGE = num(A('marge-km', 15)) || 15;
    var SPLIT = num(A('split', 992)) || 992, COUNT = A('count', ''), SUBSEL = A('sub', '');
    var closeLabel = closeBtn ? closeBtn.textContent : '', expandLabel = expandBtn ? expandBtn.textContent : '';
    var toggleLabels = toggles.map(function (t) { return t.textContent; });

    var map = null, markers = [], pinRefs = [], groupOf = {}, data = [], pois = [], on = {}, activeId = null;
    var popup = null, sheet = null, loading = false, spreadKey = null, hoverSpread = false;
    var filterOn = true, fBounds = null, fBar = null, fEmpty = null, fToggle = null, mapMode = false;
    // Het lijstfilter gaat pas werken als de bezoeker zelf de kaart beweegt (slepen, zoomen, cluster).
    var userMoved = false;

    function isMobile() { return mq('(max-width: 767px)'); }
    function isOverlay() { return mq('(max-width: 991px)'); }
    function panelShown() { return getComputedStyle(panel).display !== 'none'; }
    function mapVisible() { return !!map && panelShown(); }

    function items() { return Array.prototype.slice.call(W.querySelectorAll('[data-map-item]')); }
    function readItems() {
      return items().map(function (el) {
        var n = num(el.getAttribute('data-prijs-nacht')), m = num(el.getAttribute('data-prijs-maand'));
        var price = null, label = '';
        var monthly = false;
        if (mode === 'maand') { if (m) { price = m; label = eur(m); monthly = true; } }
        else if (mode === 'nacht') { if (n) { price = n; label = eur(n); } }
        else { if (n) { price = n; label = eur(n); } else if (m) { price = m; label = eur(m) + '/mnd'; monthly = true; } }
        var lat = num(el.getAttribute('data-lat')), lng = num(el.getAttribute('data-lng'));
        if (lat === null || lng === null || (!label && !CIRKEL) || hiddenByOthers(el)) return null;
        var p = fuzz(lat, lng, FUZZ);
        return { el: el, id: el.getAttribute('data-id') || ('i' + Math.random()), lat: p[0], lng: p[1], price: price, label: label, monthly: monthly };
      }).filter(Boolean);
    }
    function readPois() {
      return Array.prototype.slice.call(W.querySelectorAll('[data-map-poi]')).map(function (el) {
        return { cat: (el.getAttribute('data-cat') || '').trim().toLowerCase(), lat: num(el.getAttribute('data-lat')), lng: num(el.getAttribute('data-lng')), naam: el.getAttribute('data-naam'), tekst: el.getAttribute('data-tekst') };
      }).filter(function (p) { return CATS[p.cat] && p.lat !== null && p.lng !== null; });
    }
    function limitBounds() {
      var minX = PARAMARIBO[0][0], minY = PARAMARIBO[0][1], maxX = PARAMARIBO[1][0], maxY = PARAMARIBO[1][1];
      items().forEach(function (el) {
        var la = num(el.getAttribute('data-lat')), ln = num(el.getAttribute('data-lng'));
        if (la === null || ln === null) return;
        minX = Math.min(minX, ln); maxX = Math.max(maxX, ln); minY = Math.min(minY, la); maxY = Math.max(maxY, la);
      });
      pois.forEach(function (p) { minX = Math.min(minX, p.lng); maxX = Math.max(maxX, p.lng); minY = Math.min(minY, p.lat); maxY = Math.max(maxY, p.lat); });
      var dLat = MARGE / 111, dLng = MARGE / (111 * Math.cos((minY + maxY) / 2 * Math.PI / 180));
      return [[minX - dLng, minY - dLat], [maxX + dLng, maxY + dLat]];
    }
    // Kaartkleuren (variant B, gekozen dec 2026): koel grijsgroen, witte wegen, labels in EasyRent-donkergroen.
    var THEME = { bg: '#f2f5f3', res: '#ebf0ed', park: '#cfe7d7', water: '#b3d8ea', waterText: '#3f7590', bld: '#e1e7e3', casing: '#cdd7d1', road: '#ffffff', text: '#102722', halo: '#ffffff' };
    function brandStyle() {
      var T = THEME;
      map.getStyle().layers.forEach(function (l) {
        var id = l.id.toLowerCase();
        function set(prop, v) { try { map.setPaintProperty(l.id, prop, v); } catch (e) {} }
        if (l.type === 'background') set('background-color', T.bg);
        else if (l.type === 'symbol' && /poi/.test(id)) { try { map.setLayoutProperty(l.id, 'visibility', 'none'); } catch (e) {} }
        else if (l.type === 'symbol') { set('text-color', /water/.test(id) ? T.waterText : T.text); set('text-halo-color', T.halo); }
        else if (l.type === 'fill' && /water/.test(id)) set('fill-color', T.water);
        else if (l.type === 'line' && /waterway|river/.test(id)) set('line-color', T.water);
        else if (l.type === 'fill' && /park|wood|grass|forest/.test(id)) { set('fill-color', T.park); set('fill-opacity', 1); }
        else if (l.type === 'fill' && /residential/.test(id)) { set('fill-color', T.res); set('fill-opacity', 1); }
        else if (l.type === 'fill' && /building/.test(id)) set('fill-color', T.bld);
        else if (l.type === 'line' && /highway|road/.test(id)) set('line-color', /casing/.test(id) ? T.casing : T.road);
      });
    }

    // ---------- popup / kaartje ----------
    function cardHtml(d) {
      var el = d.el, img = el.getAttribute('data-img'), url = el.getAttribute('data-url'), sub = el.getAttribute('data-sub');
      if (!img) { var i = el.querySelector('img'); img = i ? (i.currentSrc || i.src) : ''; }
      if (!url) { var a = el.querySelector('a[href]'); url = a ? a.getAttribute('href') : ''; }
      if (!sub && SUBSEL) { var s = el.querySelector(SUBSEL); sub = s ? s.textContent.trim() : ''; }
      var naam = el.getAttribute('data-naam') || '';
      var pr = d.monthly ? 'per maand' : 'per nacht';
      // Kenmerken uit data-slaapkamers / data-personen / data-m2 (CMS-velden op het item)
      var meta = [], sk = num(el.getAttribute('data-slaapkamers')), ps = num(el.getAttribute('data-personen')), m2 = num(el.getAttribute('data-m2'));
      if (sk) meta.push(sk + (sk === 1 ? ' slaapkamer' : ' slaapkamers'));
      if (ps) meta.push(ps + (ps === 1 ? ' persoon' : ' personen'));
      if (m2) meta.push(m2 + ' m²');
      return '<a class="kt-card" href="' + esc(url) + '">' +
        (img ? '<img class="kt-card-img" src="' + esc(img) + '" alt="' + esc(naam) + '">' : '') +
        '<div class="kt-card-body">' + (sub ? '<div class="kt-card-sub">' + esc(sub) + '</div>' : '') +
        '<div class="kt-card-name">' + esc(naam) + '</div>' +
        (meta.length ? '<div class="kt-card-meta">' + meta.map(esc).join('<i>·</i>') + '</div>' : '') +
        '<div class="kt-card-foot"><div class="kt-card-price">vanaf <b>' +
        esc(d.label.replace('/mnd', '')) + '</b> ' + pr + '</div><span class="kt-card-btn">Bekijk</span></div></div></a>';
    }
    function poiHtml(p) {
      var c = CATS[p.cat];
      return '<div class="kt-info"><small>' + svgIcon(p.cat) + esc(c.one) + '</small><b>' + esc(p.naam) + '</b>' + esc(p.tekst || '') + '</div>';
    }
    function closeAll() { if (popup) { popup.remove(); popup = null; } if (sheet) sheet.classList.remove('is-show'); }
    function show(html, lngLat) {
      closeAll();
      if (isMobile()) {
        if (!sheet) { sheet = document.createElement('div'); sheet.className = 'kt-sheet'; panel.appendChild(sheet); }
        sheet.style.bottom = (closeBtn && getComputedStyle(closeBtn).display !== 'none') ? '80px' : '12px';
        sheet.innerHTML = '<button class="kt-sheet-x" type="button" aria-label="Sluiten">×</button>' + html;
        sheet.querySelector('.kt-sheet-x').onclick = function (e) { e.stopPropagation(); closeAll(); };
        requestAnimationFrame(function () {
          sheet.classList.add('is-show');
          var covered = sheet.offsetHeight + (parseInt(sheet.style.bottom, 10) || 0);
          map.easeTo({ center: lngLat, offset: [0, -Math.round(covered / 2)], duration: 300 });
        });
      } else {
        popup = new maplibregl.Popup({ offset: 22, maxWidth: '320px', focusAfterOpen: false }).setLngLat(lngLat).setHTML(html).addTo(map);
      }
    }
    function openWoning(d) {
      if (spreadKey) { spreadKey = null; hoverSpread = false; render(); }
      show(cardHtml(d), [d.lng, d.lat]);
    }

    // ---------- markers ----------
    function samePlace(g) { return g.every(function (d) { return Math.abs(d.lat - g[0].lat) < 0.00005 && Math.abs(d.lng - g[0].lng) < 0.00005; }); }
    function keyOf(g) { return g.map(function (d) { return d.id; }).sort().join('|'); }
    function hoverCard(g, v) { g.forEach(function (d) { d.el.classList.toggle('kt-is-active', v); }); }
    function highlight() {
      pinRefs.forEach(function (r) {
        var hit = activeId && r.ids.indexOf(activeId) > -1;
        r.pin.classList.toggle('is-active', !!hit); r.root.classList.toggle('is-front', !!hit);
      });
    }
    function setActive(id) {
      activeId = id;
      var gi = id && groupOf[id];
      if (gi && gi.spreadable && spreadKey !== gi.key) { spreadKey = gi.key; hoverSpread = true; render(); return; }
      if (!id && hoverSpread && spreadKey) { spreadKey = null; hoverSpread = false; render(); return; }
      highlight();
    }
    function renderSpider(g, lng, lat) {
      var n = g.length, pos = [];
      if (n <= 3) { for (var i = 0; i < n; i++) pos.push([(i - (n - 1) / 2) * 80, -30]); }
      else { var r = 40 + n * 12; for (var j = 0; j < n; j++) { var a = Math.PI + (j + 0.5) * Math.PI / n; pos.push([r * Math.cos(a), r * Math.sin(a)]); } }
      var el = document.createElement('div'); el.className = 'kt-spider';
      el.innerHTML = '<svg width="1" height="1">' + pos.map(function (p) { return '<line x1="0" y1="0" x2="' + p[0] + '" y2="' + p[1] + '"/>'; }).join('') + '</svg><div class="kt-spider-dot"></div>';
      var list = [];
      g.forEach(function (d, k) {
        var it = document.createElement('div'); it.className = 'kt-spider-item';
        var pin = document.createElement('div'); pin.className = 'kt-pin'; pin.textContent = d.label; it.appendChild(pin); el.appendChild(it);
        it.addEventListener('click', function (e) { e.stopPropagation(); openWoning(d); });
        it.addEventListener('mouseenter', function () { hoverCard([d], true); });
        it.addEventListener('mouseleave', function () { hoverCard([d], false); });
        pinRefs.push({ ids: [d.id], pin: pin, root: it }); list.push([it, pos[k]]);
      });
      var mk = new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat([lng, lat]).addTo(map);
      mk.getElement().classList.add('is-front');
      el.addEventListener('click', function (e) { e.stopPropagation(); });
      requestAnimationFrame(function () { list.forEach(function (x) { x[0].style.left = x[1][0] + 'px'; x[0].style.top = x[1][1] + 'px'; }); });
      markers.push(mk);
    }
    // Labels die voor meer dan 70% onder een eerder label vallen worden een bolletje (volgorde = lijstvolgorde).
    function collide() {
      var placed = [];
      pinRefs.forEach(function (r) {
        if (!r.root.classList.contains('maplibregl-marker')) return;
        r.pin.classList.remove('is-dot');
        var b = r.pin.getBoundingClientRect(), area = b.width * b.height;
        if (!area) return;
        var hidden = placed.some(function (p) {
          var w = Math.min(b.right, p.right) - Math.max(b.left, p.left), h = Math.min(b.bottom, p.bottom) - Math.max(b.top, p.top);
          return w > 0 && h > 0 && (w * h) / area > 0.7;
        });
        if (hidden) r.pin.classList.add('is-dot'); else placed.push(b);
      });
    }
    function render() {
      if (!map) return;
      markers.forEach(function (m) { m.remove(); }); markers = []; pinRefs = []; groupOf = {};
      pois.forEach(function (p) {
        if (!on[p.cat]) return;
        var el = document.createElement('div'), ic = document.createElement('div');
        ic.className = 'kt-poi'; ic.style.setProperty('--c', CATS[p.cat].color); ic.innerHTML = svgIcon(p.cat); ic.title = p.naam; el.appendChild(ic);
        var mk = new maplibregl.Marker({ element: el }).setLngLat([p.lng, p.lat]).addTo(map);
        el.addEventListener('click', function (e) { e.stopPropagation(); show(poiHtml(p), [p.lng, p.lat]); });
        markers.push(mk);
      });
      if (!on.woningen || CIRKEL) { spreadKey = null; return; }
      // Alleen woningen op exact dezelfde (verschoven) plek worden samen één label; de rest mag overlappen.
      var groups = {}, order = [];
      data.forEach(function (d) {
        var k = d.lat.toFixed(6) + ',' + d.lng.toFixed(6);
        if (!groups[k]) { groups[k] = []; order.push(k); }
        groups[k].push(d);
      });
      var keys = {};
      order.forEach(function (pk) {
        var g = groups[pk], lng = g[0].lng, lat = g[0].lat;
        var key = keyOf(g), spreadable = g.length > 1;
        keys[key] = 1;
        g.forEach(function (d) { groupOf[d.id] = { key: key, spreadable: spreadable }; });
        if (spreadable && spreadKey === key) { renderSpider(g, lng, lat); return; }
        var el = document.createElement('div'), pin = document.createElement('div');
        pin.className = 'kt-pin'; el.appendChild(pin);
        if (g.length === 1) pin.textContent = g[0].label;
        else {
          var min = g.reduce(function (a, d) { return (d.price < a.price) ? d : a; }, g[0]);
          pin.textContent = min.label;
          var bd = document.createElement('span'); bd.className = 'kt-badge'; bd.textContent = g.length; pin.appendChild(bd);
          pin.title = g.length + ' woningen op dit adres';
        }
        var mk = new maplibregl.Marker({ element: el, anchor: 'bottom', offset: [0, -5] }).setLngLat([lng, lat]).addTo(map);
        var ref = { ids: g.map(function (d) { return d.id; }), pin: pin, root: mk.getElement() };
        pinRefs.push(ref);
        el.addEventListener('click', function (e) {
          e.stopPropagation();
          if (g.length === 1) openWoning(g[0]);
          else { closeAll(); spreadKey = key; hoverSpread = false; render(); }
        });
        el.addEventListener('mouseenter', function () { hoverCard(g, true); ref.root.classList.add('is-front'); });
        el.addEventListener('mouseleave', function () { hoverCard(g, false); if (!(activeId && ref.ids.indexOf(activeId) > -1)) ref.root.classList.remove('is-front'); });
        markers.push(mk);
      });
      if (spreadKey && !keys[spreadKey]) { spreadKey = null; hoverSpread = false; }
      collide();
      highlight();
    }

    // ---------- chips ----------
    function placeToggle() { if (fToggle && chipsEl) fToggle.style.top = (chipsEl.offsetTop + chipsEl.offsetHeight + 8) + 'px'; }
    function buildChips() {
      if (!chipsEl) return; chipsEl.innerHTML = '';
      if (!CHIPS || !pois.length) { placeToggle(); return; }
      // Woningen staan altijd aan; alleen voorzieningen zijn te wisselen.
      var counts = {};
      pois.forEach(function (p) { counts[p.cat] = (counts[p.cat] || 0) + 1; });
      var pill = document.createElement('div'); pill.className = 'kt-near';
      pill.innerHTML = '<span class="kt-near-label">In de buurt:</span>';
      Object.keys(CATS).forEach(function (k) {
        if (!counts[k]) return;
        var name = CATS[k].label + ' (' + counts[k] + ')';
        var b = document.createElement('button'); b.type = 'button'; b.className = 'kt-ic' + (on[k] ? ' is-on' : '');
        b.style.setProperty('--c', CATS[k].color);
        b.setAttribute('aria-label', name); b.setAttribute('aria-pressed', on[k] ? 'true' : 'false');
        b.innerHTML = svgIcon(k) + '<span class="kt-tip">' + esc(name) + '</span>';
        var tip = b.querySelector('.kt-tip'), tt = null, touch = false;
        b.addEventListener('pointerdown', function (e) { touch = e.pointerType !== 'mouse'; });
        b.addEventListener('click', function () {
          on[k] = !on[k]; b.classList.toggle('is-on', on[k]); b.setAttribute('aria-pressed', on[k] ? 'true' : 'false');
          closeAll(); render(); captureBounds();
          if (touch) { // geen hover op touch: label kort tonen met de nieuwe stand
            tip.textContent = CATS[k].label + (on[k] ? ' aan' : ' uit');
            b.classList.add('show-tip'); clearTimeout(tt);
            tt = setTimeout(function () { b.classList.remove('show-tip'); tip.textContent = name; }, 1500);
          }
        });
        pill.appendChild(b);
      });
      chipsEl.appendChild(pill);
      placeToggle();
    }


    // ---------- lijstfilter op kaartgebied ----------
    function filterEnabled() { return FILTER && on.woningen && (filterOn || isOverlay()); }
    function buildFilterUi() {
      if (!FILTER || fBar) return;
      var first = W.querySelector('[data-map-item]'); if (!first) return;
      var listWrap = first.closest('.w-dyn-list') || first.parentNode;
      fBar = document.createElement('div'); fBar.className = 'kt-filter-bar'; fBar.style.display = 'none';
      fEmpty = document.createElement('div'); fEmpty.className = 'kt-filter-empty'; fEmpty.style.display = 'none';
      fEmpty.innerHTML = '<b>Geen woningen in dit gebied</b>Zoom uit of <button type="button">toon alle woningen</button>';
      listWrap.parentNode.insertBefore(fBar, listWrap); listWrap.parentNode.insertBefore(fEmpty, listWrap);
      fBar.addEventListener('click', function (e) { if (e.target.tagName === 'BUTTON') showAll(); });
      fEmpty.querySelector('button').addEventListener('click', showAll);
      // Vinkje 'Lijst bijwerken met kaart' alleen als de pagina daarom vraagt: data-map-filter-toggle="on".
      if (A('filter-toggle', 'off') !== 'on') return;
      fToggle = document.createElement('label'); fToggle.className = 'kt-filter-toggle';
      fToggle.innerHTML = '<input type="checkbox" checked> Lijst bijwerken met kaart';
      fToggle.querySelector('input').addEventListener('change', function (e) { filterOn = e.target.checked; captureBounds(); });
      fToggle.addEventListener('click', function (e) { e.stopPropagation(); });
      panel.appendChild(fToggle); placeToggle();
    }
    function captureBounds(e) {
      if (!FILTER) return;
      if (e && e.originalEvent) userMoved = true;
      if (!filterEnabled() || !userMoved) fBounds = null;
      else if (mapVisible()) fBounds = map.getBounds();
      applyFilter();
    }
    function showAll() { closeAll(); userMoved = false; fBounds = null; if (mapVisible()) fit(); applyFilter(); }
    function applyFilter() {
      var act = FILTER && !!fBounds && filterEnabled(), shown = 0, total = 0;
      items().forEach(function (el) {
        if (hiddenByOthers(el)) { el.classList.remove('kt-map-out'); return; }
        var la = num(el.getAttribute('data-lat')), ln = num(el.getAttribute('data-lng')), vis = true, hasPos = la !== null && ln !== null;
        // total telt alleen woningen die op de kaart kunnen staan; zonder filter telt alles mee.
        if (hasPos || !act) total++;
        // Kaartfilter actief: alleen woningen binnen het kaartbeeld. Zonder coördinaten vallen ze dan weg.
        if (act) { if (!hasPos) vis = false; else { var p = fuzz(la, ln, FUZZ); vis = fBounds.contains([p[1], p[0]]); } }
        if (vis) shown++;
        el.classList.toggle('kt-map-out', !vis);
        if (!vis) el.classList.remove('kt-is-active');
      });
      if (COUNT) document.querySelectorAll(COUNT).forEach(function (c) { c.textContent = shown; });
      if (fBar) {
        fBar.style.display = (act && shown > 0 && shown < total) ? '' : 'none';
        fBar.innerHTML = '<span><b>' + shown + '</b> van ' + total + ' woningen in dit kaartgebied</span><button type="button">Toon alle</button>';
      }
      if (fEmpty) fEmpty.style.display = (act && shown === 0 && total > 0) ? '' : 'none';
      if (closeBtn) closeBtn.textContent = (act && shown < total) ? (shown === 0 ? 'Geen woningen in dit gebied' : 'Toon ' + shown + (shown === 1 ? ' woning' : ' woningen')) : closeLabel;
    }

    function fit() {
      if (CIRKEL) {
        if (data[0]) map.jumpTo({ center: [data[0].lng, data[0].lat], zoom: CIRKEL > 600 ? 14 : 14.8 });
        return;
      }
      var pts = []; if (on.woningen) data.forEach(function (d) { pts.push([d.lng, d.lat]); });
      if (!pts.length) pois.forEach(function (p) { if (on[p.cat]) pts.push([p.lng, p.lat]); });
      if (!pts.length) return;
      // Startbeeld op de kern: bij 8+ woningen de verste 10% (vanaf het midden) buiten beeld laten.
      if (pts.length >= 8) {
        var xs = pts.map(function (p) { return p[0]; }).sort(function (a, b) { return a - b; }), ys = pts.map(function (p) { return p[1]; }).sort(function (a, b) { return a - b; });
        var mx = xs[xs.length >> 1], my = ys[ys.length >> 1];
        pts = pts.slice().sort(function (a, b) { return Math.hypot(a[0] - mx, a[1] - my) - Math.hypot(b[0] - mx, b[1] - my); }).slice(0, Math.ceil(pts.length * 0.9));
      }
      var b = new maplibregl.LngLatBounds(); pts.forEach(function (p) { b.extend(p); });
      var top = (chipsEl ? chipsEl.offsetHeight : 0) + 40;
      map.fitBounds(b, { padding: isOverlay() ? { top: top, bottom: 120, left: 40, right: 50 } : { top: top, bottom: 50, left: 60, right: 70 }, maxZoom: 15, duration: 0 });
    }
    function refresh(doFit) {
      data = readItems();
      if (map && map.loaded()) { if (doFit && !userMoved) fit(); render(); buildChips(); captureBounds(); }
      else applyFilter();
    }

    function initMap() {
      if (map || loading) return; loading = true;
      loadLib().then(function () {
        data = readItems(); pois = readPois();
        on.woningen = true;
        Object.keys(CATS).forEach(function (k) { if (k !== 'woningen') on[k] = (poiDefault === 'all'); });
        map = new maplibregl.Map({
          container: canvas, style: STYLE, center: [-55.17, 5.83], zoom: 12, maxBounds: limitBounds(), attributionControl: { compact: true },
          // detailpagina: niet per ongeluk de kaart verschuiven tijdens het scrollen
          cooperativeGestures: !!CIRKEL,
          locale: {
            'CooperativeGesturesHandler.WindowsHelpText': 'Gebruik Ctrl + scrollen om in te zoomen',
            'CooperativeGesturesHandler.MacHelpText': 'Gebruik \u2318 + scrollen om in te zoomen',
            'CooperativeGesturesHandler.MobileHelpText': 'Gebruik twee vingers om de kaart te verschuiven'
          }
        });
        W.ktMap = map; window.ktMap = window.ktMap || map;
        map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
        map.on('load', function () { brandStyle(); if (CIRKEL) drawCircle(); buildChips(); buildFilterUi(); fit(); render(); captureBounds(); map.on('moveend', captureBounds); });
        map.on('zoomend', render);
        map.on('click', function () { closeAll(); if (spreadKey) { spreadKey = null; hoverSpread = false; render(); } });
      });
    }

    // ---------- detailpagina: cirkel 'ongeveer hier' ----------
    function drawCircle() {
      var d = data[0]; if (!d) return;
      var pts = [], R = CIRKEL / 1000, dLat = R / 111.32, dLng = R / (111.32 * Math.cos(d.lat * Math.PI / 180));
      for (var i = 0; i <= 64; i++) { var a = i / 64 * 2 * Math.PI; pts.push([d.lng + dLng * Math.cos(a), d.lat + dLat * Math.sin(a)]); }
      map.addSource('kt-cirkel', { type: 'geojson', data: { type: 'Feature', geometry: { type: 'Polygon', coordinates: [pts] } } });
      map.addLayer({ id: 'kt-cirkel-fill', type: 'fill', source: 'kt-cirkel', paint: { 'fill-color': '#215f51', 'fill-opacity': 0.14 } });
      map.addLayer({ id: 'kt-cirkel-line', type: 'line', source: 'kt-cirkel', paint: { 'line-color': '#215f51', 'line-width': 2, 'line-opacity': 0.7 } });
      var el = document.createElement('div'); el.className = 'kt-home'; el.title = 'Ongeveer hier';
      el.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/></svg>';
      new maplibregl.Marker({ element: el }).setLngLat([d.lng, d.lat]).addTo(map);
    }

    // ---------- standen: lijst, kaartstand (desktop/tablet), schermvullend (mobiel) ----------
    function setMapMode(v) {
      mapMode = v; W.classList.toggle('kt-map-mode', v);
      setExpandIcon();
      toggles.forEach(function (t, i) { t.textContent = v ? 'Toon lijst' : toggleLabels[i]; });
      afterResize(!fBounds);
    }
    function afterResize(doFit) {
      if (!map) { initMap(); return; }
      setTimeout(function () { map.resize(); if (doFit) fit(); render(); placeToggle(); captureBounds(); }, 60);
    }
    var ICON_OUT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>';
    var ICON_IN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/></svg>';
    function setExpandIcon() {
      if (!expandBtn) return;
      var t = mapMode ? 'Toon lijst' : 'Kaart vergroten';
      expandBtn.innerHTML = mapMode ? ICON_IN : ICON_OUT;
      expandBtn.setAttribute('aria-label', t); expandBtn.setAttribute('title', t); expandBtn.setAttribute('role', 'button');
    }
    setExpandIcon();
    if (!expandBtn) W.classList.add('kt-noexp');
    if (expandBtn) expandBtn.addEventListener('click', function (e) { e.preventDefault(); setMapMode(!mapMode); });
    toggles.forEach(function (t) {
      t.addEventListener('click', function (e) {
        e.preventDefault();
        if (isOverlay()) {
          var needFit = !fBounds;
          panel.classList.add('is-open'); document.body.classList.add('kt-map-open');
          afterResize(needFit);
        } else {
          setMapMode(!mapMode);
          if (mapMode) W.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
    });
    if (closeBtn) closeBtn.addEventListener('click', function (e) {
      e.preventDefault();
      if (panel.classList.contains('is-open')) {
        panel.classList.remove('is-open'); document.body.classList.remove('kt-map-open'); closeAll();
        var target = (fBar && fBar.style.display !== 'none') ? fBar : (fEmpty && fEmpty.style.display !== 'none') ? fEmpty : null;
        if (target) requestAnimationFrame(function () { window.scrollTo({ top: target.getBoundingClientRect().top + window.pageYOffset - 20 }); });
      } else if (mapMode) setMapMode(false);
    });

    W.addEventListener('mouseover', function (e) { var it = e.target.closest && e.target.closest('[data-map-item]'); if (it && map && activeId !== it.getAttribute('data-id')) setActive(it.getAttribute('data-id')); });
    W.addEventListener('mouseout', function (e) { var it = e.target.closest && e.target.closest('[data-map-item]'); if (it && (!e.relatedTarget || !it.contains(e.relatedTarget)) && map) setActive(null); });

    // Zwevende kaartknop (mobiel) verbergen buiten de woningenlijst
    if ('IntersectionObserver' in window && toggles.length) {
      toggles.forEach(function (t) { t.classList.add('kt-float-hide'); });
      new IntersectionObserver(function (en) {
        var vis = en[0].isIntersecting;
        toggles.forEach(function (t) { t.classList.toggle('kt-float-hide', !vis); });
      }, { rootMargin: '-120px 0px -40% 0px' }).observe(W.querySelector('[data-map="list-col"]') || W);
    }

    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (en) { en.forEach(function (x) { if (x.isIntersecting && panelShown()) { initMap(); io.disconnect(); } }); }, { rootMargin: '200px' });
      io.observe(panel);
    } else initMap();

    var rt; window.addEventListener('resize', function () {
      clearTimeout(rt);
      rt = setTimeout(function () {
        if (!isOverlay() && panel.classList.contains('is-open')) { panel.classList.remove('is-open'); document.body.classList.remove('kt-map-open'); }
        if (map) { map.resize(); placeToggle(); captureBounds(); } else if (panelShown()) initMap();
      }, 150);
    });

    // Finsweet (items erbij/eraf) en eigen filters (style/data-attributen) volgen
    var first = W.querySelector('[data-map-item]');
    if (first && 'MutationObserver' in window) {
      var t, busy = false;
      new MutationObserver(function (muts) {
        if (busy) return;
        var relevant = muts.some(function (m) {
          if (m.type === 'childList') return m.target === first.parentNode;
          return m.target.hasAttribute && m.target.hasAttribute('data-map-item') && !(m.attributeName === 'class');
        });
        if (!relevant) return;
        clearTimeout(t);
        t = setTimeout(function () { busy = true; refresh(true); setTimeout(function () { busy = false; }, 0); }, 150);
      }).observe(first.parentNode, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'data-availability', 'data-bedroom', 'data-guests-ok'] });
    }
    applyFilter();
  }

  function boot() {
    var ws = document.querySelectorAll('[data-map="wrapper"]');
    if (!ws.length) return;
    var st = document.createElement('style'); st.id = 'kt-map-css'; st.textContent = CSS; document.head.appendChild(st);
    Array.prototype.forEach.call(ws, init);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
