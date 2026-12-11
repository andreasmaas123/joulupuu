// Jõulupuu – interaktiivne 3D-gloobus
// Kõik andmed loetakse kaustast data/ (CSV-d). Veerge loetakse NIME järgi, nii et uued veerud ei riku midagi.
// Riigid seotakse GeoJSON-iga välja ADM0_A3 kaudu (mitte ISO_A3, mis on mõnel riigil "-99").

(function () {
  'use strict';

  // ---------- Seaded ----------

  const MISSING = 'andmed puuduvad';
  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Lehed (hash-marsruudid). Uue lehe lisamiseks: link index.html-i menüüsse + rida siia.
  // Iga vaate pealkiri ja lühike selgitus, et vaataja saaks aru, mida ta näeb
  const ROUTES = {
    '':         { key: 'home', mode: 'both', title: 'Jõulupuud maailmas',
                  sub: 'Mida tumedam roheline, seda rohkem jõulupuid riigis. Klõpsa riigil.' },
    'tehispuu': { key: 'artificial', mode: 'artificial', title: 'Tehispuu tarneahel',
                  sub: 'Materjal liigub tehastesse, tehastest valmis kunstkuused riikidesse. Paksem joon = suurem kogus.' },
    'parispuu': { key: 'live', mode: 'live', title: 'Pärispuu tarneahel',
                  sub: 'Elusad jõulupuud liiguvad farmidest teistesse riikidesse. Paksem joon = suurem kogus.' },
    'meist':    { key: 'about' },
  };
  ROUTES.loodus = ROUTES.parispuu; // vana aadress töötab ka

  const TINTS = {
    both:       { name: 'Kõik puud',    legend: 'Puid kokku riigis' },
    live:       { name: 'Päris kuused', legend: 'Päris kuuski riigis' },
    artificial: { name: 'Kunstkuused',  legend: 'Kunstkuuski riigis' },
  };

  const ARCS = {
    live:       { color: '#3fa34d', name: 'Päris kuuskede vood' },
    artificial: { color: '#e5484d', name: 'Kunstkuuskede vood' },
    material:   { color: '#e0a100', name: 'Materjali vood' },
  };
  const FLOW_NAMES = { live: 'Päris kuused', artificial: 'Kunstkuused', material: 'Materjal' };

  // Transpordietappide liigid (Exceli valikud) ja nende värvid
  const TRANSPORT = {
    Maantee:       { color: '#e07b24' },
    Meri:          { color: '#1f4fb4' },
    Raudtee:       { color: '#7a4b2a' },
    'Õhk':         { color: '#9b4fd1' },
    Multimodaalne: { color: '#37474f' },
    Teadmata:      { color: '#7d8b92' },
  };
  const isEstimate = (s) => !/^dokumenteeritud$/i.test(str(s));

  const PLACES = {
    farm:    { icon: 'ico-farm',    view: '0 0 24 24', name: 'Puufarm', w: 24, h: 24 },
    factory: { icon: 'ico-factory', view: '0 0 24 24', name: 'Tehas',   w: 24, h: 24 },
  };

  // Canva värviskeem, elavam (7.12 kasutaja soov): hele kollakasroheline (vähe puid) → sügav kuuseroheline (palju)
  const SCALE = ['#eef4c4', '#b9dc7e', '#5fb05a', '#1f7a3f'];
  const NO_DATA = '#eee3c4';
  const ICE = '#f1f4f6';
  const HOVER = '#f1e2ae';
  const SELECTED = '#e6c36a';

  // ---------- Abifunktsioonid ----------

  const $ = (id) => document.getElementById(id);
  const numFmt = new Intl.NumberFormat('et-EE');
  const fmt = (n) => numFmt.format(Math.round(n));
  const dec1 = new Intl.NumberFormat('et-EE', { maximumFractionDigits: 1 });
  // Lühike arv: 351 mln, 4,5 mln, 120 tuh
  const fmtShort = (n) => {
    if (n >= 1e9) return dec1.format(n / 1e9) + ' mld';
    if (n >= 1e6) return dec1.format(n / 1e6) + ' mln';
    if (n >= 1e4) return dec1.format(n / 1e3) + ' tuh';
    return fmt(n);
  };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const str = (v) => (v === undefined || v === null ? '' : String(v).trim());
  const num = (v) => {
    const s = str(v).replace(/\s/g, '').replace(',', '.');
    if (!s) return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  };
  const isTrue = (v) => /^(true|jah|yes|1)$/i.test(str(v));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function hexToRgb(h) {
    const n = parseInt(h.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const SCALE_RGB = SCALE.map(hexToRgb);
  function colorFor(v, max) {
    if (v === null || !max) return NO_DATA;
    const t = Math.sqrt(Math.max(0, Math.min(1, v / max))) * (SCALE_RGB.length - 1);
    const i = Math.min(Math.floor(t), SCALE_RGB.length - 2);
    const f = t - i;
    const a = SCALE_RGB[i], b = SCALE_RGB[i + 1];
    return `rgb(${a.map((x, k) => Math.round(x + (b[k] - x) * f)).join(',')})`;
  }
  function alpha(hex, a) {
    const [r, g, b] = hexToRgb(hex);
    return `rgba(${r},${g},${b},${a})`;
  }

  function loadCsv(path, optional) {
    return new Promise((resolve) => {
      Papa.parse(path, {
        download: true,
        header: true,
        skipEmptyLines: 'greedy',
        transformHeader: (h) => h.trim(),
        complete: (r) => resolve(r.data),
        error: () => resolve(optional ? [] : null),
      });
    });
  }

  // ---------- Olek ----------

  const state = {
    route: ROUTES[''],
    mode: 'both',     // vaade: both = avaleht, live / artificial = tarneahel
    tint: 'both',     // filtri puutüüp: riikide värv, pinid, paneeli sisu
    year: null,
    selected: null,   // valitud riigi ADM0_A3
    hover: null,
    intro: true,
    focus: null,      // tarneahela vaates valitud voog (siis on gloobusel ainult see joon)
  };

  let features = [];
  const centers = {};      // iso -> {lat, lng}
  const featureName = {};  // iso -> eestikeelne nimi (Intl) või ingliskeelne
  const byYear = {};       // year -> iso -> rida
  const namesFromCsv = {}; // iso -> country_et
  let years = [];
  const forecastYears = new Set();
  let flows = [];
  let places = [];
  const factsByIso = {};
  const maxBy = { both: 0, live: 0, artificial: 0 };
  const maxFlow = {};      // ühik -> suurim maht
  const legs = [];         // transpordietapid (routes.csv)
  const speciesList = [];  // liigid.csv: puuliigid ja nende pildid
  const sources = {};      // allika ID (väiketähtedega) -> {title, url}
  let testData = false;    // kas lehel on veel näidisandmed

  // Allika tekst: kui see on sources.csv-i ID (või mitu, eraldatud ; või ,), näidatakse pealkirja/linki
  function sourceHtml(text) {
    const s = str(text);
    if (!s) return MISSING;
    const parts = s.split(/[;,]/).map((x) => x.trim()).filter(Boolean);
    if (!parts.some((x) => sources[x.toLowerCase()])) return esc(s);
    return parts.map((x) => {
      const src = sources[x.toLowerCase()];
      if (!src) return esc(x);
      const label = esc(src.title + (src.year ? ` (${src.year})` : ''));
      // URL-i lahtris võib olla link + selgitus või link ilma https-ita (statista.com/...): võta ainult link
      const m = /https?:\/\/[^\s<>"]+/i.exec(src.url);
      const href = m ? m[0] : (/^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}\//i.test(src.url) ? 'https://' + src.url.split(/\s/)[0] : '');
      return href ? `<a href="${esc(href)}" target="_blank" rel="noopener">${label}</a>` : label;
    }).join('; ');
  }

  const regionNames = (() => {
    try { return new Intl.DisplayNames(['et'], { type: 'region' }); } catch (e) { return null; }
  })();
  const nameOf = (iso) => namesFromCsv[iso] || featureName[iso] || iso;
  const englishName = {}; // iso -> ingliskeelne nimi kaardifailist (otsing leiab ka "Germany")
  const rowOf = (iso, y = state.year) => (byYear[y] && byYear[y][iso]) || null;
  const isForecast = (y = state.year) => forecastYears.has(y);

  function valueFor(row, tint) {
    if (!row) return null;
    if (tint === 'live') return row.live;
    if (tint === 'artificial') return row.art;
    if (row.live === null && row.art === null) return null;
    return (row.live || 0) + (row.art || 0);
  }

  // ---------- Andmete laadimine ----------

  async function loadData() {
    const [geo, cRows, fRows, pRows, factRows, rRows, sRows, spRows] = await Promise.all([
      fetch('data/world.geojson').then((r) => (r.ok ? r.json() : null)).catch(() => null),
      loadCsv('data/countries.csv', false),
      loadCsv('data/flows.csv', true),
      loadCsv('data/places.csv', true),
      loadCsv('data/facts.csv', true),
      loadCsv('data/routes.csv', true),
      loadCsv('data/sources.csv', true),
      loadCsv('data/liigid.csv', true),
    ]);
    if (!geo || !cRows) throw new Error('andmed');

    features = geo.features.map(dropTinyIslands);
    for (const f of features) {
      const p = f.properties;
      const iso = p.ADM0_A3;
      let lat = p.LABEL_Y, lng = p.LABEL_X;
      if (typeof lat !== 'number' || typeof lng !== 'number') {
        const c = bboxCenter(f.geometry);
        lat = c.lat; lng = c.lng;
      }
      centers[iso] = { lat, lng };
      let nm = null;
      const a2 = p.ISO_A2_EH && p.ISO_A2_EH !== '-99' ? p.ISO_A2_EH : null;
      if (a2 && regionNames) { try { nm = regionNames.of(a2); } catch (e) { nm = null; } }
      featureName[iso] = nm && nm !== a2 ? nm : p.NAME;
      englishName[iso] = p.NAME || '';
    }

    // countries.csv – aastafiltri aastad tulevad ainult siit (vood ja punktid ei lisa aastaid,
    // muidu tekiks filtrisse aastaid, mille kohta riikide andmeid pole ja gloobus oleks tühi)
    const yearSet = new Set();
    const otherYears = new Set(); // varuks, kui countries.csv on tühi
    for (const r of cRows) {
      const iso = str(r.iso3).toUpperCase();
      const year = num(r.year);
      if (!iso || year === null) continue;
      yearSet.add(year);
      if (isTrue(r.is_forecast)) forecastYears.add(year);
      if (str(r.country_et)) namesFromCsv[iso] = str(r.country_et);
      const row = {
        iso, year,
        live: num(r.live_trees),
        art: num(r.artificial_trees),
        species: str(r.main_species),
        population: num(r.population),
        celebrants: num(r.celebrants),
        source: str(r.source),
        team: str(r.team),
      };
      (byYear[year] = byYear[year] || {})[iso] = row;
      if (/^testandmed$/i.test(row.source)) testData = true;
      for (const t of ['both', 'live', 'artificial']) {
        const v = valueFor(row, t);
        if (v !== null && v > maxBy[t]) maxBy[t] = v;
      }
    }

    // flows.csv
    for (const r of fRows) {
      const from = str(r.from_iso3).toUpperCase();
      const to = str(r.to_iso3).toUpperCase();
      const year = num(r.year);
      const type = str(r.tree_type).toLowerCase();
      // aastata voog (Excelis aasta tühi) näidatakse viimase päris-aasta vaates, juures "aasta teadmata"
      if (!from || !to || from === to || !ARCS[type]) continue;
      if (!centers[from] || !centers[to]) continue;
      if (year !== null) otherYears.add(year);
      const f = {
        from, to, year, type,
        dataYear: year,                 // aasta, mille kohta andmed tegelikult on (year võib allpool muutuda)
        material: str(r.material),
        volume: num(r.volume),
        unit: str(r.unit),
        note: str(r.note),
        source: str(r.source),
        chain: str(r.chain_id),
        product: str(r.product),        // Exceli "Tootekategooria" (nt Potis eluspuu)
        status: str(r.status),          // Dokumenteeritud / Hinnanguline / Teadmata
        accuracy: str(r.accuracy),      // Mõõdetud / ametlik, Hinnang, Teadmata
        logistics: str(r.logistics),    // logistiline selgitus
        sLat: centers[from].lat, sLng: centers[from].lng,
        eLat: centers[to].lat, eLng: centers[to].lng,
      };
      flows.push(f);
      if (f.volume !== null) maxFlow[f.unit] = Math.max(maxFlow[f.unit] || 0, f.volume);
    }

    // routes.csv: tarneahela transpordietapid (Exceli leht "Transpordietapid")
    for (const r of rRows) {
      const sLat = num(r.from_lat), sLng = num(r.from_lng), eLat = num(r.to_lat), eLng = num(r.to_lng);
      if (sLat === null || sLng === null || eLat === null || eLng === null) continue;
      const mode = str(r.transport);
      const key = Object.keys(TRANSPORT).find((k) => k.toLowerCase() === mode.toLowerCase()) || 'Teadmata';
      legs.push({
        chain: str(r.chain_id), leg: num(r.leg),
        fromName: str(r.from_name), fromIso: str(r.from_iso3).toUpperCase(),
        toName: str(r.to_name), toIso: str(r.to_iso3).toUpperCase(),
        sLat, sLng, eLat, eLng,
        transport: key, status: str(r.status), km: num(r.distance_km),
        source: str(r.source), note: str(r.note),
        points: greatCircle(sLat, sLng, eLat, eLng),
      });
    }

    // sources.csv: allikate tabel (ID → pealkiri ja link)
    for (const r of sRows) {
      const id = str(r.source_id);
      if (!id) continue;
      sources[id.toLowerCase()] = { id, title: str(r.title) || id, url: str(r.url), year: str(r.year) };
    }

    // liigid.csv: puuliikide pildid (märksõna tekstis → pilt)
    for (const r of spRows) {
      const latin = str(r.latin);
      // märksõna peab olema terve sõna: "kuusk" ei leia "tehiskuusk"-i
      const keys = str(r.keywords).split(';').map((k) => norm(k).trim().replace(/[^a-z ]/g, '')).filter(Boolean)
        .map((k) => new RegExp('(^|[^a-z])' + k + '(?=[^a-z]|$)', 'g'));
      if (!str(r.id) || !keys.length) continue;
      speciesList.push({
        id: str(r.id), name: str(r.name_et), latin, genus: latin.split(' ')[0],
        generic: !latin.includes(' '), keys, image: str(r.image), credit: str(r.image_credit),
      });
    }

    // places.csv
    for (const r of pRows) {
      const type = str(r.place_type).toLowerCase();
      const lat = num(r.lat), lng = num(r.lng);
      if (!str(r.name) || !PLACES[type] || lat === null || lng === null) continue;
      const year = num(r.year);
      if (year !== null) otherYears.add(year);
      places.push({
        name: str(r.name), type, iso: str(r.iso3).toUpperCase(), lat, lng,
        product: str(r.product), volume: num(r.volume), unit: str(r.unit), year,
        note: str(r.note), source: str(r.source), team: str(r.team),
      });
    }

    // facts.csv
    for (const r of factRows) {
      const iso = str(r.iso3).toUpperCase();
      const fact = str(r.fact);
      if (!iso || !fact) continue;
      (factsByIso[iso] = factsByIso[iso] || []).push({
        category: str(r.category).toLowerCase() || 'general',
        fact, image: str(r.image_url), credit: str(r.image_credit), source: str(r.source),
      });
    }

    years = [...(yearSet.size ? yearSet : otherYears)].sort((a, b) => a - b);
    const actual = years.filter((y) => !forecastYears.has(y));
    state.year = actual.length ? actual[actual.length - 1] : years[0];

    // Voog aastast, mida filtris pole (nt 2022), näidatakse lähima hilisema tegeliku aasta vaates (nt 2025);
    // juures on kirjas "andmed 2022" (f.dataYear). Prognoosiaastasse vanu andmeid ei panda.
    if (years.length) {
      for (const f of flows) {
        if (years.includes(f.year)) continue;
        const later = f.dataYear === null ? undefined : actual.find((y) => y >= f.year);
        f.year = later !== undefined ? later : (actual.length ? actual[actual.length - 1] : years[years.length - 1]);
      }
      // Kui samal suunal (kust, kuhu, liik) on samas vaates värskemaid andmeid, vanemat ei näidata
      // (nt Kanada → USA 2022 ja 2024: jääb 2024). year = null → voog ei ole üheski vaates.
      for (const f of flows) {
        if (f.dataYear === f.year) continue;
        const newer = flows.some((g) => g !== f && g.year === f.year && g.from === f.from && g.to === f.to
          && g.type === f.type && g.dataYear > f.dataYear);
        if (newer) f.year = null;
      }
    }
  }

  // Punktid kahe koha vahel mööda maakera pinda (et etapi joon järgiks kumerust)
  function greatCircle(lat1, lng1, lat2, lng2, n = 24) {
    const rad = Math.PI / 180;
    const toVec = (la, lo) => [Math.cos(la * rad) * Math.cos(lo * rad), Math.cos(la * rad) * Math.sin(lo * rad), Math.sin(la * rad)];
    const a = toVec(lat1, lng1), b = toVec(lat2, lng2);
    const dot = Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
    const w = Math.acos(dot);
    if (w < 1e-6) return [[lat1, lng1], [lat2, lng2]];
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const k1 = Math.sin((1 - t) * w) / Math.sin(w), k2 = Math.sin(t * w) / Math.sin(w);
      const v = [0, 1, 2].map((j) => k1 * a[j] + k2 * b[j]);
      pts.push([Math.atan2(v[2], Math.hypot(v[0], v[1])) / rad, Math.atan2(v[1], v[0]) / rad]);
    }
    return pts;
  }

  function bboxCenter(geom) {
    let minX = 180, maxX = -180, minY = 90, maxY = -90;
    const walk = (c) => {
      if (typeof c[0] === 'number') {
        minX = Math.min(minX, c[0]); maxX = Math.max(maxX, c[0]);
        minY = Math.min(minY, c[1]); maxY = Math.max(maxY, c[1]);
      } else c.forEach(walk);
    };
    walk(geom.coordinates);
    return { lat: (minY + maxY) / 2, lng: (minX + maxX) / 2 };
  }

  // ---------- Gloobus ----------

  let globe;
  let rotateWanted = true;
  let resumeTimer = null;
  let hitObject = false; // kas viimane klõps tabas riiki, kaart või kujukest
  let hoverFlow = null;  // kaar, mille lähedal hiir on

  // ---------- Kaarte "laiem" klikiala ----------
  // Kaared on õhukesed ja neid on raske tabada. Arvutame iga kaare kuju ekraanil (sama kõver, mida
  // globe.gl joonistab: suurringjoon + kõrgus, kuupkõver) ja loeme tabamuseks klõpsu kuni HIT_PX kaugusel.
  const HIT_PX = 14;
  const ARC_ALT_SCALE = 0.45; // peab olema sama mis .arcAltitudeAutoScale()

  function angularDist(lat1, lng1, lat2, lng2) {
    const r = Math.PI / 180;
    const a = Math.sin((lat2 - lat1) * r / 2) ** 2
      + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin((lng2 - lng1) * r / 2) ** 2;
    return 2 * Math.asin(Math.min(1, Math.sqrt(a)));
  }

  // Kaare punktid 3D-s (gloobuse koordinaadid); arvutatakse üks kord ja jäetakse meelde
  function arcPoints3d(f) {
    if (f._xyz) return f._xyz;
    const alt = angularDist(f.sLat, f.sLng, f.eLat, f.eLng) / 2 * ARC_ALT_SCALE;
    const gc = greatCircle(f.sLat, f.sLng, f.eLat, f.eLng, 4); // t = 0, .25, .5, .75, 1
    const P = [
      globe.getCoords(f.sLat, f.sLng, 0),
      globe.getCoords(gc[1][0], gc[1][1], alt * 1.5),
      globe.getCoords(gc[3][0], gc[3][1], alt * 1.5),
      globe.getCoords(f.eLat, f.eLng, 0),
    ];
    const pts = [];
    for (let i = 0; i <= 32; i++) {
      const t = i / 32, u = 1 - t;
      const k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
      pts.push(['x', 'y', 'z'].reduce((o, c) => { o[c] = k[0] * P[0][c] + k[1] * P[1][c] + k[2] * P[2][c] + k[3] * P[3][c]; return o; }, {}));
    }
    f._xyz = pts;
    return pts;
  }

  // Lähim kaar ekraanipunktile (x, y) või null. Gloobuse taha jäävaid osi ei arvestata.
  function flowAt(x, y, tol = HIT_PX) {
    if (!globe || state.mode === 'both' || state.intro) return null;
    const arcs = globe.arcsData();
    if (!arcs.length) return null;
    const rect = $('globe').getBoundingClientRect();
    const px = x - rect.left, py = y - rect.top;
    const cam = globe.camera().position;
    const R = globe.getGlobeRadius();
    let best = null, bestD = tol;
    for (const f of arcs) {
      let prev = null;
      for (const p of arcPoints3d(f)) {
        const visible = p.x * cam.x + p.y * cam.y + p.z * cam.z > R * R;
        if (!visible) { prev = null; continue; }
        const g = globe.toGeoCoords(p);
        const s = globe.getScreenCoords(g.lat, g.lng, g.altitude);
        if (prev) {
          const d = segDist(px, py, prev.x, prev.y, s.x, s.y);
          if (d < bestD) { bestD = d; best = f; }
        }
        prev = s;
      }
    }
    return best;
  }

  function segDist(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const len = dx * dx + dy * dy;
    const t = len ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len)) : 0;
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }

  function showFlowTip(d) {
    const tip = $('tip');
    const vol = d.volume !== null ? `${fmt(d.volume)} ${esc(d.unit)}` : MISSING;
    tip.innerHTML = `<b>${esc(nameOf(d.from))} → ${esc(nameOf(d.to))}</b>`
      + `${esc(d.product || FLOW_NAMES[d.type])}${d.material ? ' · ' + esc(d.material) : ''} · ${vol}`
      + `${d.status ? ' · ' + esc(d.status.toLowerCase()) : ''}${dataYearNote(d) ? ' · ' + dataYearNote(d) : ''}<br><i>Klõpsa, et näha rohkem</i>`;
    tip.hidden = false;
  }
  const pinEls = {}; // iso -> praegune pini element

  // Kiirus: 50m kaardil on ~1600 eraldi saart/tükki ja globe.gl joonistab igaüht eraldi
  // (6000+ joonistuskäsku kaadris → gloobus hakkis, ~14 kaadrit/s). Jätame ära riikide
  // pisisaared (alla ~0,3 ruutkraadi ≈ 3000 km²). Iga riigi suurim osa jääb alati alles,
  // nii et ükski riik (ka väike saareriik) ei kao. Eestil jäävad kõik saared alles.
  const MIN_ISLAND = 0.3, KEEP_ALL_PARTS = ['EST'];
  function ringArea(r) {
    let a = 0;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]);
    return Math.abs(a / 2);
  }
  function dropTinyIslands(f) {
    const g = f.geometry;
    if (!g || g.type !== 'MultiPolygon' || KEEP_ALL_PARTS.includes(f.properties.ADM0_A3)) return f;
    const parts = g.coordinates.map((p) => ({ p, a: ringArea(p[0]) }));
    const max = Math.max(...parts.map((x) => x.a));
    const keep = parts.filter((x) => x.a === max || x.a >= MIN_ISLAND).map((x) => x.p);
    return { ...f, geometry: { type: 'MultiPolygon', coordinates: keep } };
  }

  // Riikide kujude ehitamine võtab kokku ~1 s. Korraga tehes jääks leht selleks ajaks seisma
  // (ka "Jõulupuu" tähtede animatsioon). Seepärast: sissejuhatuses oota, kuni tähed on ilmunud,
  // ja lisa riigid väikeste osade kaupa, iga osa eraldi kaadris.
  // Laadimise ajal on gloobus nähtamatu (body.countries-loading) ja riigid tekivad kohe õigel kõrgusel
  // (üleminek 0): muidu "kasvaksid" pooleli riigid läbi ookeani pinna ja kera paistaks auklik.
  // Kui kõik on valmis, ilmub gloobus sujuvalt (CSS-üleminek).
  function addCountries(wait) {
    const CHUNK = 20;
    let i = 0;
    document.body.classList.add('countries-loading');
    globe.polygonsTransitionDuration(0);
    const step = () => {
      i = Math.min(features.length, i + CHUNK);
      globe.polygonsData(features.slice(0, i));
      if (i < features.length) { setTimeout(step, 16); return; }
      setTimeout(() => {
        globe.polygonsTransitionDuration(350);
        document.body.classList.remove('countries-loading');
      }, 50);
    };
    setTimeout(step, wait);
  }

  function setupGlobe() {
    globe = Globe({ animateIn: false })($('globe'))
      .backgroundColor('rgba(0,0,0,0)')
      .showAtmosphere(true)
      .atmosphereColor('#bfe3fb')
      .atmosphereAltitude(0.12)
      .polygonsData([]) // riigid lisatakse osade kaupa (addCountries), et leht ei lukustuks
      .polygonCapColor(capColor)
      .polygonSideColor(() => 'rgba(110, 130, 100, 0.35)')
      .polygonStrokeColor(() => 'rgba(80, 95, 85, 0.3)')
      .polygonAltitude((f) => {
        const iso = f.properties.ADM0_A3;
        // Hiire all ainult värv muutub (kõrguse muutus ehitaks riigi kuju uuesti → hakib)
        return iso === state.selected ? 0.025 : 0.006;
      })
      .polygonsTransitionDuration(350)
      .polygonLabel((f) => {
        const iso = f.properties.ADM0_A3;
        const v = valueFor(rowOf(iso), state.tint);
        return `<div class="gtip"><b>${esc(nameOf(iso))}</b><br>${v !== null ? fmt(v) + ' puud' : MISSING}</div>`;
      })
      .onPolygonHover((f) => {
        state.hover = f ? f.properties.ADM0_A3 : null;
        $('globe').style.cursor = f ? 'pointer' : '';
        globe.polygonCapColor(capColor); // ainult värv, kõrgus jääb samaks
      })
      .onPolygonClick((f, ev) => {
        hitObject = true;
        // Klõps joone lähedal on tähtsam kui riik joone all
        const fl = ev && flowAt(ev.clientX, ev.clientY);
        if (fl) focusFlow(fl);
        else selectCountry(f.properties.ADM0_A3);
      })
      // Kaared (tarneahelad). Hiire all olev kaar (hoverFlow) on täisvärvis.
      .arcStartLat('sLat').arcStartLng('sLng').arcEndLat('eLat').arcEndLng('eLng')
      .arcColor((d) => {
        const c = ARCS[d.type].color;
        if (d === hoverFlow || d === state.focus) return [alpha(c, 0.6), c];
        return [alpha(c, 0.15), alpha(c, 0.45)]; // valimata: tuhm
      })
      .arcStroke((d) => {
        const max = maxFlow[d.unit];
        const k = d.volume === null || !max ? 0 : Math.sqrt(d.volume / max);
        return d === state.focus ? 0.6 + 1.6 * k : 0.25 + 0.7 * k; // valimata: õhem
      })
      // Liigub (katkendjoon jookseb) ainult valitud voog; prognoosiaastal punktiir
      .arcDashLength((d) => (d === state.focus ? (isForecast() ? 0.06 : 0.4) : (isForecast() ? 0.06 : 1)))
      .arcDashGap((d) => (d === state.focus ? (isForecast() ? 0.05 : 0.15) : (isForecast() ? 0.05 : 0)))
      .arcDashInitialGap(() => 0)
      .arcDashAnimateTime((d) => (REDUCED || d !== state.focus ? 0 : isForecast() ? 9000 : 5500))
      .arcAltitudeAutoScale(0.45)
      .arcsTransitionDuration(REDUCED ? 0 : 1600)
      // Kaare silt ja hover tulevad flowAt() kaudu (laiem ala), mitte globe.gl-ist
      .onArcClick((d) => { hitObject = true; focusFlow(d); })
      // Transpordietapid: madal joon mööda maapinda, värv = transpordiliik, katkendlik = hinnanguline marsruut
      .pathPoints('points')
      .pathPointLat((p) => p[0]).pathPointLng((p) => p[1])
      .pathPointAlt(0.01)
      .pathColor((d) => TRANSPORT[d.transport].color)
      .pathStroke(3.2)
      .pathDashLength((d) => (isEstimate(d.status) ? 0.04 : 1))
      .pathDashGap((d) => (isEstimate(d.status) ? 0.025 : 0))
      .pathDashAnimateTime((d) => (REDUCED || !isEstimate(d.status) ? 0 : 12000))
      .pathTransitionDuration(REDUCED ? 0 : 1200)
      .pathLabel((d) => `<div class="gtip"><b>${d.leg !== null ? d.leg + '. etapp: ' : ''}${esc(d.fromName || nameOf(d.fromIso))} → ${esc(d.toName || nameOf(d.toIso))}</b><br>`
        + `${esc(d.transport)}${d.km !== null ? ' · ' + fmt(d.km) + ' km' : ''}${d.status ? ' · ' + esc(d.status.toLowerCase()) : ''}</div>`)
      .onPathHover((d) => { $('globe').style.cursor = d ? 'pointer' : ''; })
      .onPathClick((d) => { hitObject = true; openChain(d.chain, d); })
      // Pulseerivad rõngad ekspordiriikides
      .ringLat('lat').ringLng('lng')
      .ringColor((d) => (t) => alpha(d.color, Math.max(0, 1 - t) * 0.8))
      .ringMaxRadius(3.5)
      .ringPropagationSpeed(1.6)
      .ringRepeatPeriod(1500)
      // Pinid, farmid ja tehased HTML-elementidena
      .htmlLat('lat').htmlLng('lng')
      .htmlAltitude(0.012)
      .htmlTransitionDuration(0)
      .htmlElement(makeMarker)
      .htmlElementVisibilityModifier((el, visible) => {
        el.style.opacity = visible ? '1' : '0';
        el.classList.toggle('off', !visible); // gloobuse taga olev kujuke pole klikitav
      });

    const mat = globe.globeMaterial();
    // Selge talvesinine ookean (Canva toon)
    mat.color.set('#5f9fd2');
    mat.emissive.set('#0f3150');
    mat.shininess = 6;

    const controls = globe.controls();
    controls.autoRotate = !REDUCED;
    controls.autoRotateSpeed = 0.2; // aeglane, et liikumine ei häiriks
    controls.enableDamping = true;
    controls.minDistance = 160;
    controls.maxDistance = 900;
    controls.addEventListener('start', () => {
      rotateWanted = false;
      controls.autoRotate = false;
      clearTimeout(resumeTimer);
    });
    controls.addEventListener('end', () => {
      clearTimeout(resumeTimer);
      // Pöörlemine jätkub, kui kasutaja on 12 s rahul ja ükski riik pole valitud
      resumeTimer = setTimeout(() => {
        if (!state.selected && !REDUCED) { rotateWanted = true; controls.autoRotate = true; }
      }, 12000);
    });

    // Klõps gloobusel tühja koha peale (ookean, kosmos) sulgeb paneeli.
    // Lohistamist (gloobuse pööramist) klõpsuks ei loeta.
    const host = $('globe');
    let down = null;
    host.addEventListener('pointerdown', (ev) => {
      down = { x: ev.clientX, y: ev.clientY };
      hitObject = false;
      collapseHead(); // gloobuse kasutamisel tõmbub pealkirjakaart kokku
    });
    host.addEventListener('click', (ev) => {
      if (!down || Math.hypot(ev.clientX - down.x, ev.clientY - down.y) > 6) return;
      const x = ev.clientX, y = ev.clientY;
      setTimeout(() => {
        if (!hitObject) {
          // Ookeanil/kosmoses joone lähedal: ava voog; muidu sulge paneel
          const fl = flowAt(x, y);
          if (fl) focusFlow(fl);
          else { closePanel(); toggleFilter(false); }
        }
        hitObject = false;
      }, 0);
    });

    // Hiir joone lähedal: joon tõuseb esile, silt ja käekursor (riigi silt peidetakse)
    let moveQueued = false;
    host.addEventListener('pointermove', (ev) => {
      if (moveQueued) return;
      moveQueued = true;
      const x = ev.clientX, y = ev.clientY;
      requestAnimationFrame(() => {
        moveQueued = false;
        const fl = ev.buttons ? null : flowAt(x, y); // lohistamise ajal mitte
        if (fl !== hoverFlow) {
          hoverFlow = fl;
          globe.arcColor(globe.arcColor());
          document.body.classList.toggle('on-arc', !!fl);
          host.style.cursor = fl ? 'pointer' : '';
          if (fl) showFlowTip(fl); else hideTip();
          pauseRotation(!!fl || !!state.selected);
        }
        if (fl) moveTip({ clientX: x, clientY: y });
      });
    });
    host.addEventListener('pointerleave', () => {
      if (!hoverFlow) return;
      hoverFlow = null;
      globe.arcColor(globe.arcColor());
      document.body.classList.remove('on-arc');
      hideTip();
    });

    globe.pointOfView({ lat: 35, lng: 18, altitude: 2.4 }); // sama kaugus kui pärast sisenemist
    const resize = () => globe.width(window.innerWidth).height(window.innerHeight);
    window.addEventListener('resize', resize);
    resize();
  }

  function capColor(f) {
    const iso = f.properties.ADM0_A3;
    if (iso === state.selected) return SELECTED;
    if (iso === state.hover) return HOVER;
    const v = valueFor(rowOf(iso), state.tint);
    if (v === null && (iso === 'ATA' || iso === 'GRL')) return ICE;
    return colorFor(v, maxBy[state.tint]);
  }

  function refreshPolygons() {
    globe.polygonCapColor(capColor).polygonAltitude(globe.polygonAltitude());
  }

  function pauseRotation(on) {
    globe.controls().autoRotate = !on && rotateWanted && !REDUCED;
  }

  function makeMarker(d) {
    const el = document.createElement('div');
    el.className = `marker ${d.kind}`;
    el.setAttribute('role', 'button');
    el.tabIndex = -1;
    const inner = document.createElement('span');
    inner.className = 'inner';
    inner.style.animationDelay = REDUCED ? '0s' : `${d.delay}s`;

    if (d.kind === 'pin') {
      // Kuusekujuline pin (Canva näidise järgi), suurus = puude arv
      const w = d.size, h = Math.round(d.size * 54 / 40);
      el.style.width = w + 'px';
      el.style.height = h + 'px';
      inner.style.width = w + 'px';
      inner.style.height = h + 'px';
      inner.innerHTML = '<svg viewBox="0 0 40 54" aria-hidden="true"><use href="#ico-pin"/></svg>';
      el.setAttribute('aria-label', nameOf(d.iso));
      if (d.iso === state.selected) el.classList.add('active');
      pinEls[d.iso] = el;
      el.addEventListener('click', (ev) => { ev.stopPropagation(); selectCountry(d.iso); });
    } else {
      const t = PLACES[d.place.type];
      el.style.width = t.w + 'px';
      el.style.height = t.h + 'px';
      inner.style.width = t.w + 'px';
      inner.style.height = t.h + 'px';
      inner.innerHTML = `<span class="badge"><svg viewBox="${t.view}" aria-hidden="true"><use href="#${t.icon}"/></svg></span>`;
      el.setAttribute('aria-label', `${t.name}: ${d.place.name}`);
      el.addEventListener('click', (ev) => { ev.stopPropagation(); openPlace(d.place); });
    }
    el.appendChild(inner);

    // Hiire all: pöörlemine seisma (muidu liigub kujuke klõpsu ajal eest ära) + kohtspikker
    // Riigi kohtspikker peidetakse samal ajal (body.on-marker), muidu oleks info topelt.
    el.addEventListener('mouseenter', () => { pauseRotation(true); showTip(d); document.body.classList.add('on-marker'); });
    el.addEventListener('mousemove', moveTip);
    el.addEventListener('mouseleave', () => {
      if (!state.selected) pauseRotation(false);
      hideTip();
      document.body.classList.remove('on-marker');
    });
    return el;
  }

  // Kohtspikker kujukeste jaoks
  function showTip(d) {
    const tip = $('tip');
    if (d.kind === 'pin') {
      const v = valueFor(rowOf(d.iso), state.tint);
      tip.innerHTML = `<b>${esc(nameOf(d.iso))}</b><br>${v !== null ? fmt(v) + ' puud' : MISSING}`;
    } else {
      const p = d.place;
      tip.innerHTML = `<b>${esc(p.name)}</b><br>${PLACES[p.type].name}`
        + (p.volume !== null ? ` · ${fmt(p.volume)} ${esc(p.unit)}` : '');
    }
    tip.hidden = false;
  }
  function moveTip(ev) {
    const tip = $('tip');
    tip.style.left = ev.clientX + 'px';
    tip.style.top = ev.clientY + 'px';
  }
  function hideTip() { $('tip').hidden = true; }

  // Mis kaardil näha on: avalehel ainult värvitud riigid, tarneahela vaates kaared, rõngad, farmid/tehased
  function renderLayers() {
    hideTip();
    for (const k of Object.keys(pinEls)) delete pinEls[k];

    // Avalehel on kuusepin ainult valitud riigil (kõigil riikidel oleks neid liiga palju)
    if (state.mode === 'both') {
      globe.arcsData([]).ringsData([]).pathsData([]);
      showSelectedPin();
      return;
    }

    const placeType = state.mode === 'live' ? 'farm' : 'factory';
    const shown = placesForYear().filter((p) => p.type === placeType);
    pinIso = null; // avalehe pin asendub siin farmide/tehastega

    // Valitud voog: ainult see üks joon (+ selle transpordietapid ja ring lähteriigis).
    // Valimata: kõik jooned tuhmid ja liikumatud, etappe ega ringe pole (rahulik pilt).
    globe.htmlElementsData(shown.map((p, i) => ({ kind: 'place', place: p, lat: p.lat, lng: p.lng, delay: 0.4 + i * 0.06 })));
    updateFlowLayers();
  }

  // Transpordietapid, mis kuuluvad selle vaate tarneahelatesse. Ahela tüüp ja aasta tulevad
  // flows.csv-ist sama chain_id järgi; ilma vooreata ahelat näidatakse mõlemas tarneahela vaates.
  function legsForView(types) {
    return legs.filter((l) => {
      const fs = flows.filter((f) => f.chain && f.chain === l.chain);
      if (!fs.length) return true;
      return fs.some((f) => types.includes(f.type) && f.year === state.year);
    });
  }

  // Iga koha kohta uusim rida, mis pole valitud aastast uuem (tühi aasta = alati)
  function placesForYear() {
    const best = {};
    for (const p of places) {
      if (p.year !== null && p.year > state.year) continue;
      const key = p.type + '|' + p.name;
      if (!best[key] || (p.year ?? -Infinity) > (best[key].year ?? -Infinity)) best[key] = p;
    }
    return Object.values(best);
  }

  function flyTo(lat, lng, altitude = 1.7) {
    const mobile = window.innerWidth <= 760;
    // Paneel katab arvutis paremat poolt: nihutame vaate nii, et riik jääks nähtavale.
    // Telefonis nihkub gloobus ise CSS-iga üles (body.panel-open #globe), seega laiuskraadi ei muuda.
    globe.pointOfView({
      lat,
      lng: mobile ? lng : lng + 16,
      altitude,
    }, REDUCED ? 0 : 1200);
  }

  // ---------- Paneel ----------

  // Pealkirjakaart: täissuuruses ainult vaatesse tulles, siis tõmbub kokku väikeseks ribaks
  // (pealkiri + arv), et see ei jääks gloobuse kasutamisel ette. Klõps ribal avab uuesti.
  let headTimer = null;
  function expandHead(auto) {
    $('view-head').classList.remove('mini');
    $('view-head').setAttribute('aria-expanded', 'true');
    clearTimeout(headTimer);
    if (auto) headTimer = setTimeout(collapseHead, $('view-help').hidden ? 7000 : 15000); // juhendi lugemiseks rohkem aega
  }
  function collapseHead() {
    clearTimeout(headTimer);
    $('view-head').classList.add('mini');
    $('view-head').setAttribute('aria-expanded', 'false');
  }

  function openPanel(html) {
    collapseHead();
    const panel = $('panel');
    panel.classList.remove('closing');
    $('panel-body').innerHTML = html;
    panel.scrollTop = 0;
    // Animatsioon algusest (kui paneel juba lahti oli)
    if (!panel.hidden) {
      for (const el of $('panel-body').children) {
        el.style.animation = 'none';
        void el.offsetWidth;
        el.style.animation = '';
      }
    }
    panel.hidden = false;
    document.body.classList.add('panel-open'); // tarneahela vaates nihkub gloobus paneeli kõrvale
    $('plus').hidden = true;
    countUp(panel);
  }

  function closePanel() {
    const panel = $('panel');
    if (panel.hidden) return;
    document.body.classList.remove('panel-open');
    state.selected = null;
    refreshPolygons();
    setActivePin();
    let finished = false;
    const done = () => {
      // vahepeal uuesti avatud paneeli ei peida
      if (finished || (!REDUCED && !panel.classList.contains('closing'))) return;
      finished = true;
      panel.hidden = true;
      panel.classList.remove('closing');
      $('plus').hidden = state.route.key === 'about';
    };
    if (REDUCED) done();
    else {
      panel.classList.add('closing');
      panel.addEventListener('animationend', (ev) => { if (ev.target === panel) done(); });
      setTimeout(done, 450); // varuks, kui animatsioon ei käivitu
    }
    rotateWanted = !REDUCED;
    pauseRotation(false);
  }

  // Numbrid "jooksevad" nullist õige väärtuseni
  function countUp(root) {
    root.querySelectorAll('[data-count]').forEach((el) => {
      const target = Number(el.dataset.count);
      const suffix = el.dataset.suffix || '';
      if (REDUCED || !target) { el.textContent = fmt(target) + suffix; return; }
      const t0 = performance.now();
      const dur = 1000;
      const step = (now) => {
        const p = Math.min(1, (now - t0) / dur);
        el.textContent = fmt(target * (1 - Math.pow(1 - p, 3))) + suffix;
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
      // Varuks: kui brauser animatsiooni peatab (taustal olev vaheleht), näita õiget arvu ikkagi
      setTimeout(() => { el.textContent = fmt(target) + suffix; }, dur + 150);
    });
  }

  // icon: 'live' (roheline kuusk) või 'art' (punakas kunstkuusk) puude arvu ridadel
  const statHtml = (label, value, unit = ' tk', icon = '') => {
    const k = `<span class="stat-k">${icon ? `<svg class="tree-ico ${icon}" viewBox="0 0 32 40" aria-hidden="true"><use href="#ico-tree"/></svg>` : ''}${esc(label)}</span>`;
    if (value === null || value === undefined) {
      return `<div class="stat">${k}<span class="stat-v missing">${MISSING}</span></div>`;
    }
    return `<div class="stat">${k}`
      + `<span class="stat-v" data-count="${value}" data-suffix="${esc(unit)}">0</span></div>`;
  };
  const textOr = (s) => (s ? esc(s) : `<span class="missing-txt">${MISSING}</span>`);
  const yearLabel = () => `${state.year}${isForecast() ? ' · prognoos' : ''}`;
  // Kui voo andmed on vanemast aastast kui vaade, öeldakse see välja (nt "andmed 2022")
  const dataYearNote = (f) => (f.dataYear === null ? 'aasta teadmata' : f.dataYear !== f.year ? `andmed ${f.dataYear}` : '');

  // Algvaade ("+" nupp): juhend ja riikide edetabel
  function overviewHtml() {
    const list = [];
    const rows = byYear[state.year] || {};
    for (const iso of Object.keys(rows)) {
      const v = valueFor(rows[iso], state.tint);
      if (v !== null) list.push({ iso, v });
    }
    list.sort((a, b) => b.v - a.v);
    const top = list.slice(0, 8);
    const max = top.length ? top[0].v : 0;
    const rank = top.length
      ? `<ol class="rank">${top.map((r, i) => `
          <li><button type="button" data-iso="${esc(r.iso)}">
            <span class="n">${i + 1}</span><span>${esc(nameOf(r.iso))}</span><span class="v">${fmt(r.v)}</span>
            <span class="bar"><i style="width:${(r.v / max) * 100}%;animation-delay:${0.25 + i * 0.06}s"></i></span>
          </button></li>`).join('')}</ol>`
      : `<p class="missing-txt">Selle aasta kohta andmeid veel pole.</p>`;
    return `
      <p class="p-kicker">${esc(yearLabel())}</p>
      <h2 class="p-title">Vali riik</h2>
      <div class="c-search">
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M15.5 15.5 21 21" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>
        <input id="country-search" type="search" placeholder="Kirjuta riigi nimi, nt Eesti" aria-label="Otsi riiki" autocomplete="off">
      </div>
      <ol id="country-results" class="rank c-results" hidden></ol>
      <div id="country-rank">
        <p class="p-hint">Või klõpsa gloobusel riigil.</p>
        <p class="label">Enim puid · ${esc(TINTS[state.tint].name.toLowerCase())}</p>
        ${rank}
      </div>`;
  }

  // Riigi otsing "Vali riik" paneelis: nimi eesti või inglise keeles või kood, tõstu- ja täpitundetu.
  // Kõigepealt riigid, mille nimi algab otsitavaga, siis need, kus mõni sõna algab, siis muud vasted.
  function countryMatches(q) {
    const n = norm(q).trim();
    if (!n) return [];
    const out = [];
    for (const iso of Object.keys(centers)) {
      const et = norm(nameOf(iso)), en = norm(englishName[iso]);
      let score = null;
      if (et.startsWith(n) || en.startsWith(n) || norm(iso) === n) score = 0;
      else if ([...et.split(/[\s-]+/), ...en.split(/[\s-]+/)].some((w) => w.startsWith(n))) score = 1;
      else if (et.includes(n) || en.includes(n)) score = 2;
      if (score !== null) out.push({ iso, score, name: nameOf(iso) });
    }
    out.sort((a, b) => a.score - b.score || a.name.localeCompare(b.name, 'et'));
    return out.slice(0, 8);
  }

  function renderCountryResults() {
    const input = $('country-search'), box = $('country-results');
    if (!input || !box) return;
    const q = input.value;
    const found = countryMatches(q);
    box.hidden = !q.trim();
    $('country-rank').hidden = !!q.trim();
    const rows = byYear[state.year] || {};
    box.innerHTML = found.length
      ? found.map((r) => {
          const v = valueFor(rows[r.iso] || null, state.tint);
          return `<li><button type="button" data-iso="${esc(r.iso)}"><span class="n"></span><span>${esc(r.name)}</span>`
            + `<span class="v${v === null ? ' missing-txt' : ''}">${v === null ? MISSING : fmt(v)}</span></button></li>`;
        }).join('')
      : `<li class="missing-txt">Sellist riiki ei leitud.</li>`;
  }

  // Ekspordi ja impordi summa (ainult tükkides) valitud aastal
  function flowSum(iso, dir, type) {
    let sum = null;
    for (const f of flows) {
      if (f.year !== state.year || f.type !== type || f.volume === null) continue;
      if (f.unit && f.unit !== 'tk') continue;
      if ((dir === 'out' ? f.from : f.to) !== iso) continue;
      sum = (sum || 0) + f.volume;
    }
    return sum;
  }

  function countryHtml(iso) {
    const row = rowOf(iso);
    const tint = state.tint;

    let stats;
    if (state.mode === 'artificial') {
      stats = [
        statHtml('Kunstkuuski riigis', row ? row.art : null, ' tk', 'art'),
        statHtml('Tehispuude eksport', flowSum(iso, 'out', 'artificial')),
        statHtml('Tehispuude import', flowSum(iso, 'in', 'artificial')),
      ];
    } else if (state.mode === 'live') {
      stats = [
        statHtml('Päris kuuski riigis', row ? row.live : null, ' tk', 'live'),
        statHtml('Päris puude eksport', flowSum(iso, 'out', 'live')),
        statHtml('Päris puude import', flowSum(iso, 'in', 'live')),
      ];
    } else {
      stats = [
        statHtml('Puid kokku', valueFor(row, 'both'), ' tk', 'live'),
        statHtml('Päris puud', row ? row.live : null, ' tk', 'live'),
        statHtml('Kunstkuused', row ? row.art : null, ' tk', 'art'),
      ];
      // Võrdluseks: puid 1000 elaniku kohta (väike ja suur riik on nii võrreldavad)
      const total = valueFor(row, 'both');
      if (total !== null && row.population) stats.push(statHtml('Puid 1000 elaniku kohta', (total / row.population) * 1000, ''));
    }

    // Tarneahela vaates: kuhu riik puid saadab ja kust saab (klikitavad partnerid)
    let partners = '';
    if (state.mode !== 'both') {
      const types = state.mode === 'live' ? ['live'] : ['artificial', 'material'];
      const list = (dir) => flows
        .filter((f) => f.year === state.year && types.includes(f.type) && (dir === 'out' ? f.from : f.to) === iso)
        .sort((a, b) => (b.volume || 0) - (a.volume || 0))
        .map((f) => {
          const other = dir === 'out' ? f.to : f.from;
          const what = f.type === 'material' ? `materjal${f.material ? ' (' + esc(f.material) + ')' : ''}` : '';
          return `<li><button type="button" data-flow="${flows.indexOf(f)}" title="Ava voo info"><span class="dot" style="background:${ARCS[f.type].color}"></span>`
            + `<span>${esc(nameOf(other))}${what ? ` <small>${what}</small>` : ''}</span>`
            + `<span class="v">${f.volume !== null ? fmtShort(f.volume) + ' ' + esc(f.unit) : '–'}</span></button></li>`;
        }).join('');
      const out = list('out'), inn = list('in');
      partners = (out ? `<p class="label">Saadab →</p><ul class="partners">${out}</ul>` : '')
        + (inn ? `<p class="label">← Saab</p><ul class="partners">${inn}</ul>` : '');
      if (!partners) partners = `<p class="p-hint">Selle riigi kohta pole ${state.year}. aasta vooandmeid.</p>`;
    }

    // Faktid: üldised alati, ülejäänud puutüübi järgi
    const facts = (factsByIso[iso] || []).filter((f) =>
      tint === 'both' || f.category === 'general' || f.category === tint);
    const factTexts = facts.map((f) => f.fact);
    const withImg = facts.find((f) => f.image); // pilt tuleb facts.csv-ist
    const img = withImg && withImg.image;
    const credit = withImg ? withImg.credit : '';

    // "Rohkem infot": ainult read, mille kohta on andmed; kui ühtegi pole, jääb kogu osa ära
    const moreRows = [
      ['Elanikke', row && row.population !== null ? fmt(row.population) : ''],
      ['Jõulude tähistajaid', row && row.celebrants !== null ? fmt(row.celebrants) : ''],
      ['Levinuim jõulupuu', row && row.species ? esc(row.species) : ''],
    ].filter((r) => r[1]);
    const more = moreRows.length ? `
      <details class="more">
        <summary>Rohkem infot</summary>
        <div class="more-body">
          <h4>Riik</h4>
          <dl>${moreRows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
        </div>
      </details>` : '';

    const sourceBits = [];
    if (row && row.source) sourceBits.push(sourceHtml(row.source));
    if (row && row.team) sourceBits.push(esc(row.team));
    return `
      <p class="p-kicker">${esc(yearLabel())}</p>
      <h2 class="p-title"><svg class="title-tree" viewBox="0 0 32 40" aria-hidden="true"><use href="#ico-tree"/></svg>${esc(nameOf(iso))}</h2>
      <div class="stats">${stats.join('')}</div>
      ${partners}
      ${speciesHtml(row && row.species)}
      ${img ? `<figure class="p-photo"><img src="${esc(img)}" alt="${esc(nameOf(iso))}" loading="lazy" onerror="this.parentElement.remove()">${credit ? `<figcaption>${esc(credit)}</figcaption>` : ''}</figure>` : ''}
      ${factTexts.length
        ? `<ul class="facts">${factTexts.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`
        : `<p class="p-hint">Fakte selle riigi kohta veel pole.</p>`}
      ${more}
      <p class="p-source">Allikas: ${sourceBits.length ? sourceBits.join(' · ') : MISSING}</p>`;
  }

  function selectCountry(iso) {
    if (state.route.key === 'about') return;
    state.selected = iso;
    refreshPolygons();
    setActivePin();
    rotateWanted = false;
    pauseRotation(true);
    openPanel(countryHtml(iso));
    const c = centers[iso];
    if (c) flyTo(c.lat, c.lng);
  }

  function setActivePin() {
    if (state.mode === 'both') { showSelectedPin(); return; }
    for (const [iso, el] of Object.entries(pinEls)) el.classList.toggle('active', iso === state.selected);
  }

  // Avalehel: valitud riigile kukub kuusepin (kaob, kui paneel suletakse)
  let pinIso = null;
  function showSelectedPin() {
    const iso = state.selected, c = iso && centers[iso];
    if ((c ? iso : null) === pinIso) return; // sama riik: pin jääb, ei animeeri uuesti
    pinIso = c ? iso : null;
    for (const k of Object.keys(pinEls)) delete pinEls[k];
    globe.htmlElementsData(c ? [{ kind: 'pin', iso, lat: c.lat, lng: c.lng, size: 38, delay: 0.1 }] : []);
  }

  // ---------- Tarneahela vood: valimine ja tume nimekirjapaneel ----------

  // Selle vaate ja aasta vood: suurimad eespool, materjalivood lõpus
  function viewFlows() {
    if (state.mode === 'both') return [];
    const types = state.mode === 'live' ? ['live'] : ['artificial', 'material'];
    return flows.filter((f) => f.year === state.year && types.includes(f.type))
      .sort((a, b) => (a.type === 'material') - (b.type === 'material') || (b.volume || 0) - (a.volume || 0));
  }

  // Gloobusel on ainult valitud voo joon (algvaates jooni pole, et pilt oleks rahulik).
  // Hiir nimekirja real näitab selle voo joont eelvaatena.
  function updateFlowLayers() {
    const f = state.focus;
    const shown = f || hoverFlow;
    globe
      .arcsData(shown ? [shown] : [])
      .pathsData(f && f.chain ? legs.filter((l) => l.chain === f.chain) : [])
      .ringsData(f && !REDUCED ? [{ lat: f.sLat, lng: f.sLng, color: ARCS[f.type].color }] : []);
  }

  // Vali voog: gloobusele jääb ainult see joon, kaamera lendab joone juurde, paremal avaneb info
  function focusFlow(f) {
    if (!f) return;
    setFlowsOpen(true); // üksikasjad on paneelis, seega too see nähtavale
    state.focus = f;
    hoverFlow = null;
    document.body.classList.remove('on-arc');
    hideTip();
    updateFlowLayers();
    renderFlowList();
    openFlow(f); // voo andmed avanevad paremal infopaneelis
    const mid = greatCircle(f.sLat, f.sLng, f.eLat, f.eLng, 2)[1];
    const d = angularDist(f.sLat, f.sLng, f.eLat, f.eLng); // 0 … π
    // pikem voog → kaugemalt; telefoni kitsal ekraanil veel kaugemalt, et kogu joon mahuks
    const narrow = window.innerWidth <= 760 ? 1.5 : 1;
    const altitude = Math.min(3.6 * narrow, Math.max(1.6, 1.2 + d * 1.6) * narrow);
    // Gloobus nihkub CSS-iga paneeli(de) eest ära (body.panel-open): arvutis küljele, telefonis üles
    globe.pointOfView({ lat: mid[0], lng: mid[1], altitude }, REDUCED ? 0 : 1400);
  }

  // Otsing: tõstutundetu ja ilma täppideta (nt "hiina" leiab "Hiina", "oo" ei pea olema "õõ")
  const norm = (t) => str(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  function flowText(f) {
    return norm([nameOf(f.from), nameOf(f.to), f.from, f.to, f.product, f.material, f.chain, FLOW_NAMES[f.type], f.note].join(' '));
  }

  function clearFocus() {
    if (!state.focus) return;
    state.focus = null;
    updateFlowLayers();
    renderFlowList();
  }

  // Paneel lahti/kinni: kinni libiseb vasakule ja servale jääb nool "›" (#flows-tab)
  let flowsOpen = true;
  function setFlowsOpen(open) {
    flowsOpen = open;
    document.body.classList.toggle('flows-closed', !open);
    $('flows-tab').hidden = open || $('flows').hidden;
  }

  function renderFlowList() {
    const box = $('flows');
    const show = state.mode !== 'both' && state.route.key !== 'about';
    box.hidden = !show;
    $('flows-tab').hidden = !show || flowsOpen;
    if (!show) return;
    const all = viewFlows();
    const q = norm($('flows-search').value);
    const fl = q ? all.filter((f) => flowText(f).includes(q)) : all;
    $('flows-count').textContent = q ? `${fl.length}/${all.length} · ${yearLabel()}` : `${all.length} · ${yearLabel()}`;
    $('flows-all').hidden = !state.focus;
    // Prognoosiaastal on tiimide vooandmeid vähe: ütle seda otse ja paku eelmist (päris) aastat,
    // et vaataja ei arvaks, et leht on katki. Vanu andmeid prognoosiks ei panda.
    let note = '';
    if (isForecast() && !q) {
      const prev = years.filter((y) => y < state.year && !forecastYears.has(y)).pop();
      const types = state.mode === 'live' ? ['live'] : ['artificial', 'material'];
      const prevCount = prev ? flows.filter((f) => f.year === prev && types.includes(f.type)).length : 0;
      if (prev && prevCount > all.length) {
        note = `<li class="fl-note">${state.year}. aasta prognoosi kohta on tiimid andnud vähe vooge (${all.length}). `
          + `${prev}. aasta vaates on kõik ${prevCount} voogu.`
          + `<button type="button" data-year="${prev}">Vaata ${prev} →</button></li>`;
      }
    }
    $('flows-list').innerHTML = note + (fl.length ? fl.map((f) => {
      const what = (f.type === 'material' ? `materjal${f.material ? ' · ' + esc(f.material) : ''}` : esc(f.product || FLOW_NAMES[f.type]))
        + (dataYearNote(f) ? ' · ' + dataYearNote(f) : '');
      const on = f === state.focus;
      return `<li><button type="button" data-flow="${flows.indexOf(f)}" class="${on ? 'on' : ''}" aria-pressed="${on}">`
        + `<span class="dot" style="background:${ARCS[f.type].color}"></span>`
        + `<span class="t">${esc(nameOf(f.from))} → ${esc(nameOf(f.to))}<small>${what}</small></span>`
        + `<span class="v">${f.volume !== null ? fmtShort(f.volume) + ' ' + esc(f.unit) : '–'}</span></button>`
        + `</li>`;
    }).join('') : `<li class="empty">${q ? 'Otsingule vastavaid vooge pole.' : 'Selle aasta vooandmeid veel pole.'}</li>`);
    const on = $('flows-list').querySelector('.on');
    if (on) on.scrollIntoView({ block: 'nearest', behavior: REDUCED ? 'auto' : 'smooth' });
  }

  function openFlow(d) {
    state.selected = null;
    refreshPolygons();
    rotateWanted = false;
    pauseRotation(true);
    const c = ARCS[d.type].color;
    openPanel(`
      <p class="p-kicker">${esc(FLOW_NAMES[d.type])} · ${esc(dataYearNote(d) || yearLabel())}</p>
      <div class="flow-route" style="color:${c}">
        <span>${esc(nameOf(d.from))}</span><span class="arrow"></span><span>${esc(nameOf(d.to))}</span>
      </div>
      <div class="stats">
        ${statHtml('Kogus', d.volume, d.unit ? ' ' + d.unit : '')}
        ${textStat('Toode', d.product || FLOW_NAMES[d.type])}
        ${d.material ? textStat('Materjal', d.material) : ''}
        ${d.status ? textStat('Kaubavoog', d.status) : ''}
        ${d.accuracy ? textStat('Koguse täpsus', d.accuracy) : ''}
      </div>
      ${speciesHtml([d.note, d.product, d.material].join(' ; '))}
      ${[d.logistics, d.note].filter(Boolean).length
        ? `<ul class="facts">${[d.logistics, d.note].filter(Boolean).map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
      ${chainStepsHtml(d.chain)}
      <p class="p-source">Allikas: ${sourceHtml(d.source)}</p>`);
  }

  // Tunneb tekstist ära puuliigid (liigid.csv märksõnad), kuni 4 tükki teksti järjekorras.
  // Üldnimi (nt "nulg") jääb ära, kui sama perekonna täpne liik on juba leitud.
  function speciesIn(text) {
    let t = norm(text);
    if (!t || !speciesList.length) return [];
    const found = [];
    for (const sp of speciesList) {
      if (sp.generic && found.some((f) => f.sp.genus === sp.genus)) continue;
      let pos = -1;
      for (const re of sp.keys) {
        t = t.replace(re, (m, pre, at) => {
          if (pos < 0) pos = at;
          return pre + ' '.repeat(m.length - pre.length);
        });
      }
      if (pos >= 0) found.push({ sp, pos });
    }
    return found.sort((a, b) => a.pos - b.pos).slice(0, 4).map((f) => f.sp);
  }

  function speciesHtml(text) {
    const list = speciesIn(text);
    if (!list.length) return '';
    return `<div class="species">
        <p class="species-k">${list.length > 1 ? 'Puuliigid' : 'Puuliik'}</p>
        ${list.map((sp) => `<figure class="sp">
          <img src="${esc(sp.image)}" alt="${esc(sp.name)}" decoding="async" onerror="this.remove()">
          <figcaption><strong>${esc(sp.name.charAt(0).toUpperCase() + sp.name.slice(1))}</strong>
            <em>${esc(sp.generic ? sp.latin + ' (perekond)' : sp.latin)}</em>
            <small>Foto: ${esc(sp.credit)}</small></figcaption>
        </figure>`).join('')}
      </div>`;
  }

  const textStat = (k, v) =>
    `<div class="stat"><span class="stat-k">${esc(k)}</span><span class="stat-v small">${v ? esc(v) : `<span class="missing-txt">${MISSING}</span>`}</span></div>`;

  // Tarneahela etapid järjekorras (routes.csv), nt farm → jaotuskeskus → sadam → pood
  function chainStepsHtml(chain, activeLeg) {
    const steps = legs.filter((l) => chain && l.chain === chain).sort((a, b) => (a.leg ?? 0) - (b.leg ?? 0));
    if (!steps.length) return '';
    return `<p class="label">Teekond etappide kaupa</p><ol class="steps">${steps.map((l) => `
      <li class="${l === activeLeg ? 'active' : ''}">
        <span class="mode" style="background:${TRANSPORT[l.transport].color}"></span>
        <div><b>${esc(l.fromName || nameOf(l.fromIso))} → ${esc(l.toName || nameOf(l.toIso))}</b>
        <small>${esc(l.transport)}${l.km !== null ? ' · ' + fmt(l.km) + ' km' : ''}${l.status ? ' · ' + esc(l.status.toLowerCase()) : ''}${l.note ? ' · ' + esc(l.note) : ''}</small></div>
      </li>`).join('')}</ol>`;
  }

  // Klõps etapil: kogu ahel koos kõigi etappidega
  function openChain(chain, leg) {
    state.selected = null;
    refreshPolygons();
    rotateWanted = false;
    pauseRotation(true);
    const f = flows.find((x) => x.chain === chain && x.year === state.year) || flows.find((x) => x.chain === chain);
    const steps = legs.filter((l) => l.chain === chain);
    const total = steps.reduce((s, l) => (l.km !== null ? s + l.km : s), 0);
    openPanel(`
      <p class="p-kicker">Tarneahel${chain ? ' ' + esc(chain) : ''}${f ? ' · ' + esc(f.product || FLOW_NAMES[f.type]) : ''}</p>
      <div class="flow-route" style="color:${TRANSPORT[leg.transport].color}">
        <span>${esc(nameOf(f ? f.from : steps[0].fromIso))}</span><span class="arrow"></span><span>${esc(nameOf(f ? f.to : steps[steps.length - 1].toIso))}</span>
      </div>
      <div class="stats">
        ${total ? statHtml('Teekond kokku', total, ' km') : ''}
        ${f ? statHtml('Kogus', f.volume, f.unit ? ' ' + f.unit : '') : ''}
      </div>
      ${chain ? chainStepsHtml(chain, leg)
        : `<p class="p-hint">${esc(leg.fromName)} → ${esc(leg.toName)} · ${esc(leg.transport)}</p>`}
      <p class="p-hint">Katkendjoon tähendab, et tegelik marsruut pole teada ja joon näitab ainult suunda.</p>
      <p class="p-source">Allikas: ${sourceHtml(leg.source)}</p>`);
  }

  function openPlace(p) {
    state.selected = null;
    refreshPolygons();
    rotateWanted = false;
    pauseRotation(true);
    openPanel(`
      <p class="p-kicker">${esc(PLACES[p.type].name)}${p.year !== null ? ' · ' + p.year : ''}</p>
      <h2 class="p-title small">${esc(p.name)}</h2>
      <div class="stats">
        ${statHtml(p.type === 'farm' ? 'Kasvatatakse aastas' : 'Toodetakse aastas', p.volume, p.unit ? ' ' + p.unit : '')}
        <div class="stat"><span class="stat-k">Riik</span><span class="stat-v">${esc(nameOf(p.iso))}</span></div>
        <div class="stat"><span class="stat-k">${p.type === 'farm' ? 'Puuliik' : 'Toode'}</span><span class="stat-v">${p.product ? esc(p.product) : `<span class="missing-txt">${MISSING}</span>`}</span></div>
      </div>
      ${p.note ? `<ul class="facts"><li>${esc(p.note)}</li></ul>` : ''}
      <p class="p-source">Allikas: ${[p.source ? sourceHtml(p.source) : '', esc(p.team)].filter(Boolean).join(' · ') || MISSING}</p>`);
    flyTo(p.lat, p.lng, 1.5);
  }

  // Kui filter muutub, uuendame avatud paneeli sisu
  function rerenderPanel() {
    if ($('panel').hidden) return;
    if (state.selected) openPanel(countryHtml(state.selected));
    else if ($('panel-body').querySelector('.rank, .p-hint')) openPanel(overviewHtml());
    else closePanel();
  }

  // ---------- Filter, legend, märgid ----------

  function buildFilter() {
    $('year-pills').innerHTML = years.map((y) =>
      `<button type="button" role="radio" data-year="${y}">${y}${forecastYears.has(y) ? ' <small>· prognoos</small>' : ''}</button>`).join('');
    syncFilter();

    $('filter-btn').addEventListener('click', () => toggleFilter());
    $('year-pills').addEventListener('click', (ev) => {
      const b = ev.target.closest('button[data-year]');
      if (!b) return;
      state.year = Number(b.dataset.year);
      applyFilters();
    });
    $('type-pills').addEventListener('click', (ev) => {
      const b = ev.target.closest('button[data-tint]');
      if (!b) return;
      state.tint = b.dataset.tint;
      applyFilters();
    });
    document.addEventListener('pointerdown', (ev) => {
      if (!$('filter-panel').hidden && !$('filter').contains(ev.target)) toggleFilter(false);
      // Legendi "Kuidas lugeda?" sulgub, kui klõpsata mujale
      if ($('legend-help').open && !$('legend').contains(ev.target)) $('legend-help').open = false;
    });
  }

  function toggleFilter(open = $('filter-panel').hidden) {
    $('filter-panel').hidden = !open;
    $('filter-btn').setAttribute('aria-expanded', String(open));
  }

  function syncFilter() {
    $('year-pills').querySelectorAll('button').forEach((b) =>
      b.setAttribute('aria-checked', String(Number(b.dataset.year) === state.year)));
    $('type-pills').querySelectorAll('button').forEach((b) =>
      b.setAttribute('aria-checked', String(b.dataset.tint === state.tint)));
  }

  function applyFilters() {
    // valitud voog kaob, kui see ei kuulu enam vaatesse (teine aasta või vaade)
    if (state.focus && !viewFlows().includes(state.focus)) state.focus = null;
    syncFilter();
    refreshPolygons();
    renderLayers();
    renderFlowList();
    renderLegend();
    renderBadge();
    renderSummary();
    rerenderPanel();
  }

  function renderBadge() {
    const b = $('forecast-badge');
    const show = isForecast() && state.route.key !== 'about';
    if (show) {
      b.innerHTML = `<span class="dot"></span>${state.year} · PROGNOOS`;
      b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
    }
    b.hidden = !show;
  }

  function renderLegend() {
    $('legend-title').textContent = TINTS[state.tint].legend + (isForecast() ? ' (prognoos)' : '');
    const max = maxBy[state.tint];
    $('scale-min').textContent = '0';
    $('scale-max').textContent = max ? fmtShort(max) : 'rohkem';
    const chain = $('legend-chain');
    const help = $('legend-help');
    const isChain = state.mode !== 'both';
    // Avalehel ainult värviskaala. Tarneahelas põhimärgid + "Kuidas lugeda?" (lahti klõpsates), et ekraan
    // poleks korraga liiga täis.
    $('legend').classList.toggle('chain', isChain);
    chain.hidden = !isChain;
    help.hidden = !isChain;
    if (!isChain) return;
    const dashed = isForecast() ? ' dashed' : '';
    const types = state.mode === 'live' ? ['live'] : ['artificial', 'material'];
    const placeType = state.mode === 'live' ? 'farm' : 'factory';
    const place = PLACES[placeType];
    // Farm/tehas legendis ainult siis, kui places.csv-s on vähemalt üks selline koht
    const hasPlaces = places.some((p) => p.type === placeType);
    const modes = [...new Set(legsForView(types).map((l) => l.transport))];
    chain.innerHTML = types.map((t) =>
      `<li><span class="line${dashed}" style="color:${ARCS[t].color};background:${ARCS[t].color}"></span>${ARCS[t].name}</li>`).join('')
      + (hasPlaces ? `<li><svg viewBox="${place.view}" aria-hidden="true"><use href="#${place.icon}"/></svg>${place.name}</li>` : '');
    $('legend-help-body').innerHTML = `<ul>
      ${state.route.sub ? `<li class="note">${esc(state.route.sub.split('. Paksem')[0])}.</li>` : ''}
      <li class="note">Paksem joon = suurem kogus.${isForecast() ? ' Punktiir = prognoos.' : ''}</li>
      <li><span class="ring" style="border-color:${ARCS[types[0]].color}"></span>Pulseeriv ring = eksportiv riik</li>
      ${modes.length ? `<li class="sub">Transpordietapid</li>` + modes.map((m) =>
        `<li><span class="line thin" style="background:${TRANSPORT[m].color}"></span>${esc(m)}</li>`).join('')
        + `<li><span class="line thin dashed" style="color:#556"></span>hinnanguline marsruut</li>` : ''}
      <li class="note">Joon näitab suunda, mitte täpset sõiduteed. Riigi värv = ${esc(TINTS[state.tint].legend.toLowerCase())}.</li>
    </ul>`;
  }

  // Kokkuvõte vaate pealkirja all: mida kaart praegu kokku näitab
  function renderSummary() {
    const el = $('view-sum');
    const rows = Object.values(byYear[state.year] || {});
    if (state.mode === 'both') {
      let total = 0, n = 0;
      for (const r of rows) { const v = valueFor(r, state.tint); if (v !== null) { total += v; n++; } }
      el.innerHTML = n
        // Pealkiri juba ütleb "Jõulupuud maailmas", seega kõigi puude puhul arvu järel sõna ei korrata
        ? `<b data-count="${total}">${fmt(total)}</b> `
          + `<span>${state.tint === 'artificial' ? 'kunstkuuske ' : state.tint === 'live' ? 'päris kuuske ' : ''}${n} riigis · ${esc(yearLabel())}</span>`
        : `<span>${state.year}. aasta kohta andmeid veel pole</span>`;
    } else {
      const types = state.mode === 'live' ? ['live'] : ['artificial', 'material'];
      const fl = flows.filter((f) => f.year === state.year && types.includes(f.type));
      // Vood on eri ühikutes (tk, kg …), neid kokku liita ei saa, seega loetakse vooge ja riike
      const countries = new Set(fl.flatMap((f) => [f.from, f.to])).size;
      el.innerHTML = fl.length
        ? `<b data-count="${fl.length}">${fmt(fl.length)}</b> ${fl.length === 1 ? 'kaubavoog' : 'kaubavoogu'} <span>${countries} riigi vahel · ${esc(yearLabel())}</span>`
        : `<span>${state.year}. aasta vooandmeid veel pole</span>`;
    }
    countUp(el);
    $('test-note').hidden = !testData;
  }

  // ---------- Menüü ja lehed ----------

  function moveNavBlob() {
    const active = document.querySelector('#nav a[aria-current="page"]');
    const blob = document.querySelector('.nav-blob');
    if (!active) { blob.style.width = '0'; return; }
    blob.style.width = active.offsetWidth + 'px';
    blob.style.transform = `translateX(${active.offsetLeft}px)`;
  }

  let aboutLoaded = false;
  async function loadAbout() {
    if (aboutLoaded) return;
    aboutLoaded = true;
    let html = '';
    try {
      const r = await fetch('sisu/meist.html');
      if (r.ok) html = (await r.text()).replace(/<!--[\s\S]*?-->/g, '').trim();
    } catch (e) { html = ''; }
    // Kuni tekst on kirjutamata, kaarti ei näidata (ainult menüü)
    $('about-card').innerHTML = html;
    $('about-card').hidden = !html;
  }

  function route() {
    const key = location.hash.replace(/^#\/?/, '').split('/')[0];
    const r = ROUTES[key] || ROUTES[''];
    const prev = state.route;
    state.route = r;

    document.querySelectorAll('#nav a').forEach((a) => {
      if (a.dataset.route === r.key) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    moveNavBlob();

    // Otse alamlehele tulles jätame sissejuhatuse vahele. Teiselt lehelt "Avaleht" viib otse avalehe
    // gloobusele; sissejuhatus tuleb alles siis, kui avalehe gloobusel uuesti "Avaleht" klõpsata.
    if (state.intro && r.key !== 'home') leaveIntro(true);

    const about = r.key === 'about';
    document.body.classList.toggle('about', about);
    document.body.classList.toggle('chain-view', !about && r.mode !== 'both');
    $('about').hidden = !about;
    if (about) {
      loadAbout();
      closePanel();
      toggleFilter(false);
      $('plus').hidden = true;
      $('view-head').hidden = true;
      renderBadge();
      return;
    }
    $('plus').hidden = !$('panel').hidden;

    const modeChanged = !prev || prev.mode !== r.mode || prev.key === 'about';
    if (modeChanged) {
      state.mode = r.mode;
      state.tint = r.mode; // vaade seab filtri puutüübi algväärtuse
      state.focus = null;
      setFlowsOpen(true); // uues tarneahela vaates on voogude paneel alguses lahti
      closePanel(); // ka valitud riigi paneel (nt Saksamaa) läheb vaadet vahetades kinni
    }

    const head = $('view-head');
    if (r.title) {
      $('view-title').textContent = r.title;
      $('view-sub').textContent = r.sub;
      $('view-help').hidden = r.key !== 'home'; // kasutusjuhend ainult avalehel
      head.hidden = false;
      head.classList.remove('show'); void head.offsetWidth; head.classList.add('show');
      expandHead(true);
    } else head.hidden = true;

    applyFilters();
  }

  // ---------- Sissejuhatus ----------

  function buildHero() {
    const title = $('hero-title');
    title.innerHTML = [...'Jõulupuu'].map((ch, i) =>
      `<span class="ch" aria-hidden="true" style="animation-delay:${(0.45 + i * 0.07).toFixed(2)}s">${ch}</span>`).join('');

    $('enter').addEventListener('click', () => leaveIntro());
    window.addEventListener('wheel', (ev) => { if (ev.deltaY > 10) leaveIntro(); }, { passive: true });
    let y0 = null;
    window.addEventListener('touchstart', (ev) => { y0 = ev.touches[0].clientY; }, { passive: true });
    window.addEventListener('touchmove', (ev) => {
      if (y0 !== null && y0 - ev.touches[0].clientY > 40) { y0 = null; leaveIntro(); }
    }, { passive: true });
    window.addEventListener('keydown', (ev) => {
      if (state.intro && ['ArrowDown', 'PageDown', ' '].includes(ev.key)) { ev.preventDefault(); leaveIntro(); }
    });
  }

  async function leaveIntro(instant = false) {
    if (!state.intro) return;
    state.intro = false;
    if (instant || REDUCED) {
      document.body.classList.remove('intro');
      return;
    }
    // Pealkiri hajub ja samal ajal tõuseb gloobus nupu alt keskele (CSS-üleminek, kaamera ei hüppa)
    document.body.classList.add('leaving');
    await sleep(150);
    document.body.classList.remove('intro');
    expandHead(true); // selgitus näha mõni sekund, siis tõmbub kokku
    await sleep(1200);
    document.body.classList.remove('leaving');
    moveNavBlob();
  }

  // Tagasi sissejuhatuse ("Jõulupuu" pealkiri) juurde; gloobus kaob ja tuleb uuesti "Vaata lähemalt" järel
  function enterIntro() {
    if (state.intro) return;
    state.intro = true;
    closePanel();
    toggleFilter(false);
    hideTip();
    document.body.classList.remove('leaving');
    // animatsioonid algusest
    document.querySelectorAll('#hero .ch, .hero-tree, .hero-kicker, .hero-tag, #enter, .hero-hint').forEach((el) => {
      el.style.animation = 'none';
      void el.offsetWidth;
      el.style.animation = '';
    });
    // gloobus vajub sujuvalt tagasi nupu alla (CSS); kaamera algasendisse, et Euroopa jääks nähtavale
    document.body.classList.add('intro');
    rotateWanted = !REDUCED;
    pauseRotation(false);
    globe.pointOfView({ lat: 35, lng: 18, altitude: 2.4 }, 1800);
  }

  // ---------- Käivitus ----------

  async function start() {
    const t0 = performance.now();
    buildHero();
    try {
      await loadData();
    } catch (e) {
      const l = $('loading');
      l.classList.add('error');
      l.textContent = 'Andmeid ei õnnestunud laadida. Ava leht kohaliku serveri kaudu (npx serve).';
      return;
    }
    setupGlobe();
    // Sissejuhatuses lõpetavad "Jõulupuu" tähed ilmumise ~2,2 s pärast; riigid tulevad pärast seda
    // (otse alamlehele tulles sissejuhatust pole, siis kohe)
    const startKey = location.hash.replace(/^#\/?/, '').split('/')[0];
    const heroShown = !ROUTES[startKey] || ROUTES[startKey].key === 'home';
    addCountries(heroShown ? Math.max(0, 2200 - (performance.now() - t0)) : 0);
    buildFilter();

    // "Avaleht" gloobusel olles: tagasi sissejuhatuse juurde (hash ei muutu, seega eraldi)
    document.querySelector('#nav a[data-route="home"]').addEventListener('click', () => {
      if (state.route.key === 'home') enterIntro();
    });
    $('plus').addEventListener('click', () => {
      openPanel(overviewHtml());
      const input = $('country-search');
      if (input) input.focus({ preventScroll: true });
    });
    // "Vali riik" otsing: tulemused kirjutamise ajal, Enter valib esimese
    $('panel-body').addEventListener('input', (ev) => {
      if (ev.target.id === 'country-search') renderCountryResults();
    });
    $('panel-body').addEventListener('keydown', (ev) => {
      if (ev.target.id !== 'country-search' || ev.key !== 'Enter') return;
      const first = $('country-results').querySelector('button[data-iso]');
      if (first) { ev.preventDefault(); selectCountry(first.dataset.iso); }
    });
    $('view-head').addEventListener('click', () => {
      if ($('view-head').classList.contains('mini')) expandHead(false); else collapseHead();
    });
    $('panel-close').addEventListener('click', closePanel);
    $('panel-body').addEventListener('click', (ev) => {
      const b = ev.target.closest('button[data-iso]');
      if (b) selectCountry(b.dataset.iso);
      const fb = ev.target.closest('button[data-flow]');
      if (fb && flows[+fb.dataset.flow]) focusFlow(flows[+fb.dataset.flow], true);
    });
    // Voogude paneel: rida valib voo (joon + pop-up), "Tühista valik" eemaldab valiku
    $('flows-list').addEventListener('click', (ev) => {
      const yb = ev.target.closest('button[data-year]'); // prognoosi märke "Vaata 2025 →"
      if (yb) { state.year = Number(yb.dataset.year); applyFilters(); return; }
      const b = ev.target.closest('button[data-flow]');
      if (!b) return;
      const f = flows[+b.dataset.flow];
      if (f === state.focus) { clearFocus(); closePanel(); } else focusFlow(f, true);
    });
    $('flows-list').addEventListener('mouseover', (ev) => {
      const b = ev.target.closest('button[data-flow]');
      const f = b ? flows[+b.dataset.flow] : null;
      if (state.focus || f === hoverFlow) return;
      hoverFlow = f;
      updateFlowLayers();
    });
    $('flows-list').addEventListener('mouseleave', () => {
      if (!hoverFlow) return;
      hoverFlow = null;
      updateFlowLayers();
    });
    $('flows-all').addEventListener('click', () => { clearFocus(); closePanel(); });
    $('flows-search').addEventListener('input', () => renderFlowList());
    $('flows-tab').addEventListener('click', () => setFlowsOpen(true));
    // Vajutus paneelist väljapoole (ka gloobuse keeramise algus) → paneel libiseb kinni.
    // Erand: vajutus joone lähedal gloobusel valib voo, siis jääb paneel lahti (seal on voo info).
    document.addEventListener('pointerdown', (ev) => {
      if (!flowsOpen || $('flows').hidden) return;
      if ($('flows').contains(ev.target) || $('flows-tab').contains(ev.target) || $('panel').contains(ev.target)) return;
      if ($('globe').contains(ev.target) && flowAt(ev.clientX, ev.clientY)) return;
      setFlowsOpen(false);
    }, true);
    document.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Escape') return;
      if (!$('filter-panel').hidden) toggleFilter(false);
      else closePanel();
    });
    window.addEventListener('hashchange', route);
    window.addEventListener('resize', moveNavBlob);
    if (document.fonts) document.fonts.ready.then(moveNavBlob);

    route();
    $('loading').classList.add('done');
  }

  start();
})();
