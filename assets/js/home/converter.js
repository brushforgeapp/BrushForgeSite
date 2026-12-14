// Homepage converter. The matching, search and validation code in BF comes straight from the live converter.js (see build.mjs), so results are the same everywhere.
{
const BF = (function () {
"use strict";
  var PUBLIC_CATALOGUE_SCHEMA_VERSION = "3";
  var MANIFEST_URLS = [
    "/assets/catalog/manifest.json?schema=" + PUBLIC_CATALOGUE_SCHEMA_VERSION,
    "/assets/catalog/catalog-manifest.json?schema=" + PUBLIC_CATALOGUE_SCHEMA_VERSION
  ];
  var DATA_UPDATED = "";
  var componentCount = 0;
  var BRAND_DISPLAY = { "Monument Hobbies": "Pro Acryl" };
  var PUBLIC_STATUSES = {
    current: true, legacy: true, reference_only: true, preview: true
  };
  var PUBLIC_APPEARANCES = {
    matte: true, satin: true, gloss: true, metallic: true, transparent: true, unknown: true
  };

  function disp(brand) {
    return BRAND_DISPLAY[brand] || brand;
  }

  function sameBrand(first, second) {
    return disp(first) === disp(second);
  }

  /* ---------------- color math (kept in sync with tools/bfcatalog.py) ------- */

  function hexToLab(hex) {
    var n = parseInt(hex.slice(1), 16);
    var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    function lin(c) {
      c /= 255;
      return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    }
    var rl = lin(r), gl = lin(g), bl = lin(b);
    var X = rl * 0.4124564 + gl * 0.3575761 + bl * 0.1804375;
    var Y = rl * 0.2126729 + gl * 0.7151522 + bl * 0.0721750;
    var Z = rl * 0.0193339 + gl * 0.1191920 + bl * 0.9503041;
    function f(t) {
      return t > 0.008856451679 ? Math.cbrt(t) : t / (3 * 0.042806183202) + 4 / 29;
    }
    var fx = f(X / 0.95047), fy = f(Y), fz = f(Z / 1.08883);
    return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
  }

  function de2000(l1, l2) {
    var L1 = l1[0], a1 = l1[1], b1 = l1[2], L2 = l2[0], a2 = l2[1], b2 = l2[2];
    var C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2);
    var Cbar = (C1 + C2) / 2;
    var C7 = Math.pow(Cbar, 7);
    var G = 0.5 * (1 - Math.sqrt(C7 / (C7 + Math.pow(25, 7))));
    var a1p = (1 + G) * a1, a2p = (1 + G) * a2;
    var C1p = Math.hypot(a1p, b1), C2p = Math.hypot(a2p, b2);
    function hp(a, b) {
      if (a === 0 && b === 0) return 0;
      var h = Math.atan2(b, a) * 180 / Math.PI;
      return h < 0 ? h + 360 : h;
    }
    var h1p = hp(a1p, b1), h2p = hp(a2p, b2);
    var dLp = L2 - L1, dCp = C2p - C1p, dhp;
    if (C1p * C2p === 0) dhp = 0;
    else if (Math.abs(h2p - h1p) <= 180) dhp = h2p - h1p;
    else if (h2p - h1p > 180) dhp = h2p - h1p - 360;
    else dhp = h2p - h1p + 360;
    var dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin(dhp * Math.PI / 360);
    var Lbp = (L1 + L2) / 2, Cbp = (C1p + C2p) / 2, hbp;
    if (C1p * C2p === 0) hbp = h1p + h2p;
    else if (Math.abs(h1p - h2p) <= 180) hbp = (h1p + h2p) / 2;
    else if (h1p + h2p < 360) hbp = (h1p + h2p + 360) / 2;
    else hbp = (h1p + h2p - 360) / 2;
    var rad = Math.PI / 180;
    var T = 1 - 0.17 * Math.cos((hbp - 30) * rad) + 0.24 * Math.cos(2 * hbp * rad)
        + 0.32 * Math.cos((3 * hbp + 6) * rad) - 0.20 * Math.cos((4 * hbp - 63) * rad);
    var dTheta = 30 * Math.exp(-Math.pow((hbp - 275) / 25, 2));
    var Cbp7 = Math.pow(Cbp, 7);
    var RC = 2 * Math.sqrt(Cbp7 / (Cbp7 + Math.pow(25, 7)));
    var SL = 1 + 0.015 * Math.pow(Lbp - 50, 2) / Math.sqrt(20 + Math.pow(Lbp - 50, 2));
    var SC = 1 + 0.045 * Cbp;
    var SH = 1 + 0.015 * Cbp * T;
    var RT = -Math.sin(2 * dTheta * rad) * RC;
    return Math.sqrt(Math.pow(dLp / SL, 2) + Math.pow(dCp / SC, 2) + Math.pow(dHp / SH, 2)
        + RT * (dCp / SC) * (dHp / SH));
  }

  function deScale(de) {
    if (de < 0) throw new RangeError("Delta E cannot be negative");
    if (de === 0) return ["Same recorded color value", "same"];
    if (de <= 2) return ["Very close color match", "excellent"];
    if (de <= 5) return ["Close color match", "good"];
    if (de <= 10) return ["Noticeable difference", "fair"];
    return ["Different color", "poor"];
  }

  /* -------------------------- public catalogue data ----------------------- */

  function normalizeSearch(value) {
    var normalized = String(value || "");
    if (typeof normalized.normalize === "function") normalized = normalized.normalize("NFKD");
    return normalized.replace(/[\u0300-\u036f]/g, "").toLowerCase()
      .replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
  }

  function paintQuery(value) {
    return normalizeSearch(value).replace(/\b(?:warhammer|citadel)(?: colou?rs?)?(?: paints?)?\b/g, "citadel");
  }

  function searchBucket(value) {
    // Every indexed word contributes its two-character prefix. Anchor on a
    // complete search word, never on characters joined across word boundaries.
    var word = paintQuery(value).split(" ").find(function (token) {
      return token.length >= 2;
    });
    return word ? word.slice(0, 2) : "";
  }

  function searchScore(paint, value) {
    var query = paintQuery(value);
    if (!query) return -1;
    var name = normalizeSearch(paint.name);
    var code = normalizeSearch(paint.code);
    var range = normalizeSearch(paint.range || paint.line);
    var brand = normalizeSearch(paint.brand + " " + disp(paint.brand));
    var fields = name + " " + code + " " + range + " " + brand;
    var words = fields.split(" ");
    // All search words must match, but they can appear in different fields
    // and in any order. Prefixes support searches while someone is typing.
    var matches = query.split(" ").every(function (token) {
      return words.some(function (word) { return word.indexOf(token) === 0; });
    });
    if (!matches) return -1;
    if (name === query) return 0;
    if (name.indexOf(query) === 0) return 1;
    if (name.split(" ").some(function (word) { return word.indexOf(query) === 0; })) return 2;
    if (code.indexOf(query) === 0) return 3;
    if (fields.indexOf(query) >= 0) return 4;
    return 5;
  }

  function rangeOf(paint) {
    return String((paint && (paint.range || paint.line)) || "").trim();
  }

  function searchFilterOptions(paints) {
    var ranges = Object.create(null);
    var finishes = Object.create(null);
    paints.forEach(function (paint) {
      if (rangeOf(paint)) ranges[rangeOf(paint)] = true;
      finishes[PUBLIC_APPEARANCES[paint.appearance] ? paint.appearance : "unknown"] = true;
    });
    return {
      ranges: Object.keys(ranges).sort(function (a, b) { return a.localeCompare(b); }),
      finishes: Object.keys(PUBLIC_APPEARANCES).filter(function (finish) { return finishes[finish]; })
    };
  }

  function filterSearchHits(paints, filters) {
    return paints.filter(function (paint) {
      var finish = PUBLIC_APPEARANCES[paint.appearance] ? paint.appearance : "unknown";
      return (!filters.range || rangeOf(paint) === filters.range)
        && (!filters.finish || finish === filters.finish);
    });
  }

  function finishGroup(finish) {
    var normalized = String(finish || "unknown").trim().toLowerCase()
      .replace(/[\s_-]+/g, " ");
    if (normalized === "metallic") return "metallic";
    if (normalized === "transparent" || normalized === "translucent") return "transparent";
    if (["matte", "satin", "gloss", "unknown"].indexOf(normalized) >= 0) return "standard";
    return null;
  }

  function compatibleForMatching(source, candidate) {
    if (!source || !candidate || typeof source.behavior !== "string"
        || typeof candidate.behavior !== "string" || !source.behavior || !candidate.behavior) return false;
    var sourceFinish = finishGroup(source.finish);
    var candidateFinish = finishGroup(candidate.finish);
    return sourceFinish !== null && source.behavior === candidate.behavior
      && sourceFinish === candidateFinish;
  }

  function cleanBase(value) {
    return String(value || "").replace(/\/+$/, "");
  }

  function normalizeManifest(raw) {
    if (!raw || typeof raw !== "object") throw new Error("Catalogue manifest has an unexpected format");
    var version = String(raw.version || "");
    var updated = String(raw.updated || "");
    var searchBase = cleanBase(raw.searchBase || raw.search_base);
    var resultBase = cleanBase(raw.resultBase || raw.results_base || raw.result_base);
    var expectedRoot = "/assets/catalog/" + version;
    if (!/^[A-Za-z0-9._-]+$/.test(version) || !/^\d{4}-\d{2}-\d{2}$/.test(updated)
        || searchBase !== expectedRoot + "/search" || resultBase !== expectedRoot + "/results") {
      throw new Error("Catalogue manifest is missing versioned projection paths");
    }
    return {
      version: version,
      updated: updated,
      searchBase: searchBase,
      resultBase: resultBase,
      brands: Array.isArray(raw.brands) ? raw.brands.filter(function (brand) {
        return typeof brand === "string" && brand;
      }) : []
    };
  }

  function hasOnlyKeys(value, allowed) {
    return Object.keys(value).every(function (key) { return allowed.indexOf(key) >= 0; });
  }

  function isQuantizedSwatch(value) {
    if (typeof value !== "string" || !/^#[0-9a-f]{6}$/i.test(value)) return false;
    return [1, 3, 5].every(function (offset) {
      var channel = parseInt(value.slice(offset, offset + 2), 16);
      var level = Math.round(channel * 31 / 255);
      return Math.round(level * 255 / 31) === channel;
    });
  }

  function isPublicPaintPath(path) {
    return typeof path === "string" && /^\/paints\/[a-z0-9][a-z0-9\/-]*\.html$/.test(path)
      && path.indexOf("..") < 0;
  }

  function validateIdentity(paint) {
    if (!paint || typeof paint !== "object") return false;
    if (!hasOnlyKeys(paint, [
      "key", "name", "brand", "range", "line", "code", "path", "status", "swatch", "appearance"
    ])) {
      return false;
    }
    if (["key", "name", "brand", "path", "status", "swatch", "appearance"].some(function (field) {
      return typeof paint[field] !== "string" || !paint[field];
    })) return false;
    if (!/^[A-Za-z0-9_-]{12,64}$/.test(paint.key) || !isPublicPaintPath(paint.path)) return false;
    if (!isQuantizedSwatch(paint.swatch)) return false;
    if (!PUBLIC_STATUSES[paint.status]) return false;
    if (!PUBLIC_APPEARANCES[paint.appearance]) return false;
    if (paint.range !== undefined && typeof paint.range !== "string") return false;
    if (paint.line !== undefined && typeof paint.line !== "string") return false;
    return paint.code === undefined || paint.code === null || typeof paint.code === "string";
  }

  function validateResultItem(item) {
    if (!item || typeof item !== "object") return false;
    if (!hasOnlyKeys(item, [
      "key", "name", "brand", "range", "line", "code", "path", "swatch", "de", "tier", "warning",
      "type", "finish", "behavior", "status"
    ])) return false;
    if (["key", "name", "brand", "path", "swatch"].some(function (field) {
      return typeof item[field] !== "string" || !item[field];
    })) return false;
    if (!/^[A-Za-z0-9_-]{12,64}$/.test(item.key) || !isPublicPaintPath(item.path)) return false;
    if (!isQuantizedSwatch(item.swatch)) return false;
    if (typeof item.range !== "string") return false;
    if (item.line !== undefined && typeof item.line !== "string") return false;
    if (typeof item.code !== "string") return false;
    if (item.de !== undefined && (typeof item.de !== "number" || !isFinite(item.de) || item.de < 0)) return false;
    if (item.tier !== undefined && typeof item.tier !== "string") return false;
    if (["type", "finish", "behavior"].some(function (field) {
      return typeof item[field] !== "string";
    })) return false;
    if (finishGroup(item.finish) === null) return false;
    if (!PUBLIC_STATUSES[item.status]) return false;
    return item.warning === undefined || item.warning === null || typeof item.warning === "string";
  }

  function validateDerivedItem(item) {
    return validateResultItem(item) && typeof item.de === "number" && typeof item.tier === "string";
  }

  function validateResultSource(source) {
    if (!source || typeof source !== "object" || !hasOnlyKeys(source, [
      "key", "name", "brand", "range", "line", "code", "type", "finish", "behavior",
      "swatch", "status", "path"
    ])) return false;
    if (["key", "name", "brand", "path", "status", "swatch"].some(function (field) {
      return typeof source[field] !== "string" || !source[field];
    }) || !/^[A-Za-z0-9_-]{12,64}$/.test(source.key) || !isPublicPaintPath(source.path)
        || !isQuantizedSwatch(source.swatch) || !PUBLIC_STATUSES[source.status]
        || typeof source.range !== "string"
        || (source.line !== undefined && typeof source.line !== "string")
        || typeof source.code !== "string") return false;
    return ["type", "finish", "behavior"].every(function (field) {
      return typeof source[field] === "string";
    }) && finishGroup(source.finish) !== null;
  }

  function createCatalogClient(fetchJson, manifestUrls) {
    var urls = (manifestUrls && manifestUrls.length ? manifestUrls : MANIFEST_URLS).slice();
    var manifestPromise = null;
    var manifest = null;
    var searchPromises = {};
    var resultPromises = {};

    function request(url, label, noStore) {
      var options = { headers: { Accept: "application/json" } };
      if (noStore) options.cache = "no-store";
      return Promise.resolve().then(function () {
        return fetchJson(url, options);
      })
        .then(function (response) {
          if (!response || !response.ok) {
            throw new Error(label + " request failed (" + (response ? response.status : "no response") + ")");
          }
          return response.json();
        });
    }

    function requestManifestAt(index, previousError) {
      if (index >= urls.length) return Promise.reject(previousError || new Error("Catalogue manifest was unavailable"));
      return request(urls[index], "Catalogue manifest", true).catch(function (error) {
        return requestManifestAt(index + 1, error);
      });
    }

    function loadManifest(force) {
      if (force) {
        manifestPromise = null;
        manifest = null;
        searchPromises = {};
        resultPromises = {};
      }
      if (!manifestPromise) {
        manifestPromise = requestManifestAt(0).then(function (raw) {
          manifest = normalizeManifest(raw);
          return manifest;
        }).catch(function (error) {
          manifestPromise = null;
          manifest = null;
          throw error;
        });
      }
      return manifestPromise;
    }

    function loadSearch(value, force) {
      var bucket = searchBucket(value);
      if (!bucket) return Promise.reject(new Error("Search needs a word with at least two letters or numbers"));
      if (force) {
        return loadManifest(true).then(function () { return loadSearch(value, false); });
      }
      if (!searchPromises[bucket]) {
        searchPromises[bucket] = loadManifest(false).then(function (current) {
          return request(current.searchBase + "/" + encodeURIComponent(bucket) + ".json", "Paint search");
        }).then(function (raw) {
          if (!raw || !hasOnlyKeys(raw, ["version", "paints"]) || raw.version !== manifest.version
              || !Array.isArray(raw.paints) || raw.paints.length > 2000
              || !raw.paints.every(validateIdentity)) {
            throw new Error("Paint search response has an unexpected format");
          }
          return raw.paints;
        }).catch(function (error) {
          delete searchPromises[bucket];
          throw error;
        });
      }
      return searchPromises[bucket];
    }

    function loadResult(key, force) {
      var publicKey = String(key || "");
      if (!/^[a-zA-Z0-9_-]+$/.test(publicKey)) {
        return Promise.reject(new Error("Paint result key has an unexpected format"));
      }
      if (force) {
        return loadManifest(true).then(function () { return loadResult(publicKey, false); });
      }
      if (!resultPromises[publicKey]) {
        resultPromises[publicKey] = loadManifest(false).then(function (current) {
          return request(current.resultBase + "/" + encodeURIComponent(publicKey) + ".json", "Paint result");
        }).then(function (raw) {
          var resultBrands = {};
          if (!raw || !hasOnlyKeys(raw, [
            "version", "source", "matches", "references", "similar", "highlight", "shadow", "complements", "comparisonMode"
          ]) || raw.version !== manifest.version || !validateResultSource(raw.source)
              || raw.source.key !== publicKey || !Array.isArray(raw.matches) || !Array.isArray(raw.references)
              || !Array.isArray(raw.similar) || !Array.isArray(raw.complements)
              || !raw.matches.every(validateDerivedItem) || !raw.references.every(validateDerivedItem)
              || !raw.similar.every(validateDerivedItem)
              || !raw.complements.every(validateResultItem)
              || raw.matches.length > 16 || raw.references.length > 16
              || raw.similar.length > 3 || raw.complements.length > 2
              || raw.matches.some(function (item) {
                return !compatibleForMatching(raw.source, item);
              })
              || raw.references.some(function (item) {
                return compatibleForMatching(raw.source, item)
                  || typeof item.warning !== "string" || !item.warning.trim();
              })
              || raw.matches.concat(raw.references).some(function (item) {
                if (resultBrands[item.brand]) return true;
                resultBrands[item.brand] = true;
                return false;
              })
              || (raw.highlight !== null && raw.highlight !== undefined && !validateResultItem(raw.highlight))
              || (raw.shadow !== null && raw.shadow !== undefined && !validateResultItem(raw.shadow))) {
            throw new Error("Paint result response has an unexpected format");
          }
          if (Object.prototype.hasOwnProperty.call(raw, "comparisonMode")
              && (raw.comparisonMode !== "reviewed" || raw.source.status !== "reference_only"
                || raw.source.behavior !== "opaque" || finishGroup(raw.source.finish) !== "standard"
                || raw.matches.length !== 2 || raw.matches[0].key === raw.matches[1].key || raw.references.length || raw.similar.length
                || raw.complements.length || raw.highlight !== null || raw.shadow !== null
                || raw.matches.some(function (item) {
                  return item.brand === raw.source.brand || item.key === raw.source.key
                    || ["current", "legacy"].indexOf(item.status) < 0 || item.de > 5;
                }))) {
            throw new Error("Paint result response has an unexpected format");
          }
          raw.highlight = raw.highlight || null;
          raw.shadow = raw.shadow || null;
          return raw;
        }).catch(function (error) {
          delete resultPromises[publicKey];
          throw error;
        });
      }
      return resultPromises[publicKey];
    }

    return {
      loadManifest: loadManifest,
      loadSearch: loadSearch,
      loadResult: loadResult,
      getManifest: function () { return manifest; }
    };
  }

  function paintHref(path) {
    var value = String(path || "");
    if (/^https?:\/\//i.test(value)) return value;
    if (value.charAt(0) === "/") return value;
    return "/paints/" + value.replace(/^paints\//, "").replace(/\.html$/, "") + ".html";
  }

  function sourcePathToken(path) {
    var value = String(path || "");
    try {
      if (/^https?:\/\//i.test(value)) value = new URL(value).pathname;
    } catch (_) {}
    return value.replace(/[?#].*$/, "").replace(/^\/+/, "").replace(/^paints\//, "")
      .replace(/\.html$/, "");
  }

  function brandSlugFromPath(path) {
    return sourcePathToken(path).split("/")[0] || "";
  }


return { createCatalogClient, searchBucket, searchScore, normalizeSearch, deScale, hexToLab, de2000, finishGroup, compatibleForMatching, paintHref, sourcePathToken, brandSlugFromPath, disp };
})();
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, track = (n, p) => { if (typeof window.brushForgeTrack === 'function') window.brushForgeTrack(n, p); };
const client = BF.createCatalogClient((u, o) => fetch(u, o)), lab = BF.hexToLab, brand = p => BF.disp(p.brand);
const pct = d => Math.round(Math.max(0, 1 - d / 50) * 100) + '%', word = d => d === 0 ? 'same recorded color' : d <= 2 ? 'very close' : d <= 5 ? 'close' : d <= 10 ? 'noticeable' : 'different', tone = d => d <= 2 ? '#7ddaa0' : d <= 5 ? '#eecd77' : d <= 10 ? '#f2a071' : '#b7b2ac';
const code = p => [brand(p), p.code].filter(Boolean).join(' · '), soft = { legacy: 'legacy range', reference_only: 'reference only', preview: 'website preview' };
const meta = p => [p.range, p.finish === 'unknown' ? '' : p.finish, soft[p.status]].filter(Boolean).join(' · ');
const ambient = hex => { const [L, a, b] = lab(hex), l = Math.max(34, Math.min(58, L)), k = L < 20 ? 1.15 : .95; return `lab(${l}% ${a * k} ${b * k})`; };
const shade = (c, k) => { const v = parseInt(c.slice(1), 16), t = k < 0 ? 0 : 255, q = Math.abs(k); return `rgb(${[v >> 16, v >> 8 & 255, v & 255].map(x => Math.round(x + (t - x) * q)).join()})`; };
const brush = box => {
  const cv = box.firstElementChild, g = cv.getContext('2d'); let W = 0, H = 0, now = null, job = 0;
  const flat = (c, a = 1) => { g.globalAlpha = a; g.fillStyle = c; g.fillRect(0, 0, W, H); g.globalAlpha = 1; };
  const fit = () => { const k = Math.min(2, devicePixelRatio || 1); W = box.clientWidth; H = box.clientHeight; cv.width = W * k; cv.height = H * k; g.setTransform(k, 0, 0, k, 0, 0); g.lineCap = 'round'; job++; if (now) flat(now); };
  new ResizeObserver(() => { if (box.clientWidth !== W || box.clientHeight !== H) fit(); }).observe(box); fit();
  return (c, wait = 0) => {
    const first = !now; if (now === c) return; now = c; const id = ++job; if (calm || first || !W) return flat(c);
    const passes = 3, band = H / passes, wide = band * 1.5, time = 300, gap = 235, end = gap * (passes - 1) + time, hairs = [];
    for (let p = 0; p < passes; p++) { const n = Math.round(wide / 2.1), lean = (Math.random() - .5) * 12; for (let i = 0; i < n; i++) { const o = i / (n - 1) * 2 - 1; hairs.push({ p, x: null, y: band * (p + .5) + o * wide / 2, lag: o * o * 30 + Math.random() * 24, w: 1.8 + Math.random() * 3.4, c: shade(c, (Math.random() - .5) * .16), lean, f: Math.random() * 6, dry: Math.random() < .16 ? .55 + Math.random() * .3 : 2 }); } }
    const t0 = performance.now() + wait;
    const frame = t => { if (id !== job) return; const e = t - t0; if (e < 0) return requestAnimationFrame(frame);
      for (const h of hairs) { const k = Math.min(1, Math.max(0, (e - h.p * gap) / time)); if (!k) continue; const s = k * k * (3 - 2 * k), run = W + 110, d = s * run - 40 - h.lag, x = h.p % 2 ? W - d : d, y = v => h.y + Math.sin(v / W * 3.1 + h.p) * 5 + h.lean * (v / W - .5), from = h.x ?? (h.p % 2 ? W + 60 : -60); if (d / W < h.dry && from !== x) { g.strokeStyle = h.c; g.lineWidth = h.w; g.beginPath(); g.moveTo(from, y(from)); const mid = (from + x) / 2; g.lineTo(mid, y(mid)); g.lineTo(x, y(x)); g.stroke(); } h.x = x; }
      if (e > end) flat(c, .16); if (e > end + 330) return flat(c); requestAnimationFrame(frame); };
    requestAnimationFrame(frame); setTimeout(() => { if (id === job) { job++; flat(c); } }, wait + end + 900);
  };
};
const left = brush($('#c1')), right = brush($('#c2'));
let data = JSON.parse($('#home-data').textContent), src = data.source, other = data.matches[0], deNow = other.de, run = 0, turn = 0;
left(src.swatch); right(other.swatch);
const count = to => { const id = ++run, a = deNow, t0 = performance.now(); deNow = to; const put = v => { $('#de').textContent = pct(v) + ' match'; $('#dn').textContent = 'ΔE ' + v.toFixed(1); }; if (calm) return put(to); const f = t => { if (id !== run) return; const k = Math.min(1, (t - t0) / 600); put(a + (to - a) * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); setTimeout(() => id === run && put(to), 750); };
const say = (v, small, up, down, same) => Math.abs(v) < small ? same : (Math.abs(v) < small * 4 ? 'Slightly ' : 'Clearly ') + (v > 0 ? up : down);
const tick = ok => ok ? '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="10" fill="#5fc486"/><path d="m5.500 10.500 3 3 6-7" fill="none" stroke="#0a0c10" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/></svg>' : '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="10" fill="#dd7d4a"/><path d="M10 5v6M10 14.500v.1" stroke="#0a0c10" stroke-width="2.400" stroke-linecap="round"/></svg>';
const details = (m, d) => {
  $('#mark').style.setProperty('--at', Math.min(98, Math.max(2, d / 13 * 100)));
  const a = lab(src.swatch), b = lab(m.swatch), ca = Math.hypot(a[1], a[2]), cb = Math.hypot(b[1], b[2]), da = b[1] - a[1], db = b[2] - a[2], off = (v, s) => Math.max(-46, Math.min(46, v * s)), grey = ca < 6 && cb < 6;
  $('#f1').textContent = say(b[0] - a[0], 1, 'lighter', 'darker', 'Same lightness'); $('#o1').style.setProperty('--o', off(b[0] - a[0], 4));
  $('#f2').textContent = say(cb - ca, 1.5, 'more vivid', 'more muted', 'Same strength'); $('#o2').style.setProperty('--o', off(cb - ca, 3));
  const red = Math.abs(da) > Math.abs(db), v = red ? da : db; $('#f3').textContent = grey ? 'Both neutral' : say(v, 1.5, red ? 'redder' : 'yellower', red ? 'greener' : 'bluer', 'Same tint'); $('#o3').style.setProperty('--o', grey ? 0 : off(v, 3));
  $('#checks').innerHTML = [[true, 'Same paint behavior'], [true, 'Same finish group'], [d <= 5, d <= 5 ? 'On the shortlist' : 'Test before you buy']].map(c => `<li class="${c[0] ? '' : 'no'}">${tick(c[0])}${c[1]}</li>`).join('');
};
const compare = (m, wait) => { other = m; right(m.swatch, wait); $('#b2').textContent = code(m); $('#n2').textContent = m.name; $('#r2').textContent = meta(m); $('#ti').textContent = word(m.de); count(m.de); $('#live').textContent = `${src.name} and ${brand(m)} ${m.name}: ${pct(m.de)} match, ΔE ${m.de.toFixed(1)}, ${word(m.de)}`; details(m, m.de); };
const KIND = { opaque: ['Opaque paints', 'opaque paints'], metallic: ['Metallics', 'metallics'], wash: ['Washes', 'washes'], shade: ['Shades', 'shades'], ink: ['Inks', 'inks'], glaze: ['Glazes', 'glazes'], other_translucent: ['Translucent paints', 'translucent paints'], contrast: ['Contrast paints', 'Contrast paints'], speedpaint: ['Speedpaints', 'Speedpaints'], xpress: ['Xpress colors', 'Xpress colors'] };
const pickBrand = (m, b) => { $$('#brands button').forEach(x => x.setAttribute('aria-pressed', x === b)); compare(m); };
const render = () => {
  const p = src; $('#web-converter').style.setProperty('--pc', ambient(p.swatch)); left(p.swatch); $('#b1').textContent = code(p); $('#n1').textContent = p.name; $('#r1').textContent = meta(p); $('#full').href = BF.paintHref(p.path);
  const list = $('#brands'), none = !data.matches.length; list.textContent = ''; list.scrollLeft = 0; $('#mt').hidden = $('#c2').hidden = $('.pill').hidden = $('#read').hidden = none;
  // Matches only come from the same paint behavior, so a rare colour can have no close match. Say so instead of letting a brown "match" a green.
  const kind = KIND[p.behavior] || ['Paints like this', 'paints with the same behavior and finish'], weak = !none && data.matches[0].de > 10; $('#weak').hidden = !weak; if (weak) { const b = data.matches[0]; $('#weak').textContent = `No close match in another brand yet. ${kind[0]} are only compared with other ${kind[1]}. The nearest is ${brand(b)} ${b.name} at ${pct(b.de)}.`; }
  if (none) { const li = el('li', 'none', data.references.length ? 'No match with the same paint behavior and finish. ' : 'No eligible match in another brand yet. '), a = el('a', '', data.references.length ? 'See color references' : 'Open the full converter'); a.href = '/convert/?source=' + BF.sourcePathToken(p.path); li.append(a); list.append(li); other = null; $('#live').textContent = p.name + ': no eligible match'; }
  data.matches.forEach((m, i) => { const li = el('li'), b = el('button'); b.type = 'button'; b.setAttribute('aria-pressed', i === 0); li.style.setProperty('--i', i); b.style.setProperty('--t', tone(m.de)); const two = el('span', 'two'); [p.swatch, m.swatch].forEach(c => { const s = el('i'); s.style.background = c; two.append(s); }); const n = el('span', 'nm'), e = el('em', '', brand(m)); e.append(el('s', '', [m.code && ' · ' + m.code, m.status === 'preview' && ' · preview'].filter(Boolean).join(''))); n.append(el('b', '', m.name), e); const v = el('span', 'd', pct(m.de)); v.append(el('small', '', 'ΔE ' + m.de.toFixed(1))); b.append(two, n, v); b.setAttribute('aria-label', `${brand(m)} ${m.name}, ${pct(m.de)} match, ΔE ${m.de.toFixed(1)}, ${word(m.de)}`); b.onclick = () => pickBrand(m, b); li.append(b); list.append(li); });
  const nx = $('#next'); nx.textContent = ''; nx.scrollLeft = 0; [['Shadow', data.shadow], ['Your paint', p], ['Highlight', data.highlight], ['Contrast', data.complements[0]]].forEach(([t, q]) => { if (!q) return; const own = q === p, li = el('li'), x = el(own ? 'div' : 'button', own ? 'me' : ''), s = el('i'), d = el('div'); if (!own) { x.type = 'button'; x.onclick = () => show(q); x.setAttribute('aria-label', `${t}: ${q.name}, ${brand(q)}. Compare this paint`); } s.style.backgroundColor = q.swatch; d.append(el('span', '', t), el('b', '', q.name), document.createTextNode(brand(q))); x.append(s, d); li.append(x); nx.append(li); });
  if (!none) compare(data.matches[0], 110); busy();
};
// ---------- messages ----------
const qmsg = $('#qmsg'), tell = (text, again, href) => { qmsg.replaceChildren(text + ' '); if (again) { const b = el('button', '', 'Try again'), a = el('a', '', href ? 'open its paint page' : 'use the full converter'); b.type = 'button'; b.onclick = () => { qmsg.hidden = true; again(); }; a.href = href || '/convert/'; qmsg.append(b, ' or ', a, '.'); } qmsg.hidden = !text; };
// ---------- choose a paint ----------
const show = (p, force, quiet) => { const id = ++turn; $('#lab').classList.add('wait'); $('#sharem').disabled = true; qmsg.hidden = true; typed.value = p.name; $$('#try button').forEach(x => x.setAttribute('aria-pressed', x.dataset.k === p.key));
  return client.loadResult(p.key, !!force).then(r => { if (id !== turn) return; src = r.source; data = r; $('#lab').classList.remove('wait'); if (typed.value === p.name) typed.value = src.name; render(); if (quiet) return;
    track('converter_result_view', { source_brand: src.brand, target_brand: 'ALL', result_count: r.matches.length, match_tier: r.matches.length ? BF.deScale(r.matches[0].de)[1] : 'incompatible' });
    document.dispatchEvent(new CustomEvent('brushforge:converter-result', { detail: { resultCount: r.matches.length, sourceBrand: src.brand, targetBrand: 'ALL', cataloguePreview: src.status === 'preview' } }));
  }).catch(() => { if (id !== turn) return; $('#lab').classList.remove('wait'); tell('The comparisons for this paint did not load.', () => show(p, true), BF.paintHref(p.path)); if (typed.value === p.name) typed.value = src.name; busy(); }); };
// ---------- search ----------
// "fresh" is true only while the list on screen belongs to the text in the field. Enter and taps work only then.
// Same score: paints you can buy now come before legacy ranges, website previews and reference records
const RANK = { current: 0, legacy: 1, preview: 2, reference_only: 3 };
const typed = $('#q'), list = $('#hits'), clear = $('#qx'); let hits = [], found = [], limit = 8, at = -1, look = 0, timer, searched = false, fresh = false;
const busy = () => { const on = !!typed.value.trim() && typed.value !== src.name; clear.hidden = !typed.value; $('#sharem').disabled = on || !other || $('#lab').classList.contains('wait'); $('#lab').classList.toggle('typing', on); };
const halt = () => { clearTimeout(timer); look++; fresh = false; at = -1; typed.removeAttribute('aria-activedescendant'); };
const shut = () => { halt(); hits = []; list.hidden = true; typed.setAttribute('aria-expanded', 'false'); }, openList = () => { fresh = true; list.classList.remove('old'); list.hidden = false; typed.setAttribute('aria-expanded', 'true'); room(); };
// Phones: the keyboard takes half the screen, so the list only uses the space you can still see
const vv = window.visualViewport, phone = matchMedia('(max-width: 860px) and (pointer: coarse)');
const room = () => { if (list.hidden || !phone.matches) return list.style.removeProperty('max-height'); const r = typed.getBoundingClientRect(), see = vv ? vv.offsetTop + vv.height : innerHeight; list.style.maxHeight = Math.max(150, see - r.bottom - 20) + 'px'; };
const lift = () => { if (!phone.matches) return; const r = typed.getBoundingClientRect(), top = vv ? vv.offsetTop : 0; if (Math.abs(r.top - top - 12) > 24) scrollBy({ top: r.top - top - 12, behavior: 'auto' }); room(); };
if (vv) vv.addEventListener('resize', () => { if (document.activeElement === typed) lift(); });
const mark = k => { at = k; [...list.children].forEach((li, i) => li.setAttribute('aria-selected', i === k)); typed.setAttribute('aria-activedescendant', list.children[k].id); into(list.children[k]); };
// Only the list scrolls, never the page, so the field and its clear button stay in view
const into = li => { const t = li.offsetTop, b = t + li.offsetHeight; if (t < list.scrollTop) list.scrollTop = t; else if (b > list.scrollTop + list.clientHeight) list.scrollTop = b - list.clientHeight; };
const note = t => { const li = el('li', 'no', t); li.setAttribute('role', 'option'); li.setAttribute('aria-disabled', 'true'); list.replaceChildren(li); hits = []; openList(); };
const paint = from => { hits = found.slice(0, limit); const rest = found.length - hits.length;
  list.replaceChildren(...hits.map((p, i) => { const li = el('li'), s = el('i'); s.style.background = p.swatch; li.append(s, el('b', '', p.name), el('span', '', [brand(p), p.range, p.code].filter(Boolean).join(' · '))); return li; }), ...(rest > 0 ? [el('li', 'plus', `Show more (${rest} left)`)] : []));
  [...list.children].forEach((li, i) => { li.id = 'hit' + i; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', 'false'); }); at = -1; openList(); if (from != null) mark(from); };
const search = force => { clearTimeout(timer); const q = BF.normalizeSearch(typed.value), id = ++look; fresh = false; if (!q) return shut(); if (!BF.searchBucket(q)) return note('Type at least two letters or numbers.');
  if (!searched) { searched = true; track('converter_search', { source_brand: 'all', target_brand: 'all' }); }
  client.loadSearch(q, !!force).then(all => { if (id !== look || BF.normalizeSearch(typed.value) !== q) return; qmsg.hidden = true; limit = 8;
    found = all.map(p => [BF.searchScore(p, q), p]).filter(x => x[0] >= 0).sort((a, b) => a[0] - b[0] || (RANK[a[1].status] ?? 3) - (RANK[b[1].status] ?? 3) || a[1].name.localeCompare(b[1].name) || a[1].brand.localeCompare(b[1].brand) || a[1].path.localeCompare(b[1].path)).map(x => x[1]);
    if (found.length) paint(); else note('No paint found. Try another name or the code on the bottle.');
  }).catch(e => { if (id !== look) return; if (/\(404\)/.test(e && e.message)) { qmsg.hidden = true; return note('No paint found. Try another name or the code on the bottle.'); } shut(); tell('The paint search did not load.', () => { typed.focus(); search(true); }); }); };
const take = k => { if (!fresh) return; if (k === hits.length && found.length > hits.length) { const n = hits.length; limit += 12; return paint(n); } const p = hits[k]; if (!p) return; shut(); show(p); };
typed.setAttribute('role', 'combobox'); typed.setAttribute('aria-controls', 'hits'); typed.setAttribute('aria-expanded', 'false'); typed.setAttribute('aria-autocomplete', 'list'); list.setAttribute('role', 'listbox'); list.setAttribute('aria-label', 'First suggestions'); typed.autocomplete = 'off';
typed.addEventListener('input', () => { halt(); hits = []; list.classList.add('old'); [...list.children].forEach(li => li.setAttribute('aria-selected', 'false')); busy(); if (!typed.value.trim()) return shut(); timer = setTimeout(search, 220); });
typed.addEventListener('focus', () => { typed.select(); setTimeout(lift, 350); });
// The clear button keeps the keyboard open: it never takes the focus from the field
// Touch and mouse clear on press (iPhone Safari sends no click after a cancelled press); the keyboard uses the normal click
const wipe = () => { typed.value = ''; shut(); busy(); typed.focus(); };
clear.addEventListener('pointerdown', e => { if (e.button !== 0) return; e.preventDefault(); wipe(); }); clear.addEventListener('mousedown', e => e.preventDefault()); clear.addEventListener('click', e => { if (e.detail === 0) wipe(); });
typed.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (!list.hidden) e.preventDefault(); return shut(); }
  if (e.key === 'Enter') { e.preventDefault(); if (fresh && !list.hidden) take(Math.max(at, 0)); else if (typed.value.trim() && typed.value !== src.name) search(); return; }
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return; e.preventDefault(); if (!fresh || list.hidden) return search(); const n = list.children.length; if (!hits.length) return; mark(e.key === 'ArrowDown' ? (at + 1) % n : (at - 1 + n) % n); });
// The field keeps its focus while you press a suggestion. The choice itself happens on click, so scrolling the list with a finger selects nothing.
list.addEventListener('mousedown', e => e.preventDefault()); list.addEventListener('click', e => { const li = e.target.closest('li'); if (li && !li.classList.contains('no')) take([...list.children].indexOf(li)); });
typed.addEventListener('blur', () => { shut(); if (typed.value.trim() && !$('#lab').classList.contains('wait')) typed.value = src.name; busy(); });
$$('#try button').forEach(x => x.onclick = () => show({ key: x.dataset.k, name: x.dataset.n, path: x.dataset.p }));
$$('#brands button').forEach((b, i) => b.onclick = () => pickBrand(data.matches[i], b));
$$('#next button').forEach(b => b.onclick = () => show({ key: b.dataset.k, name: b.dataset.n, path: b.dataset.p }));
$('#flip').onclick = () => other && show(other);
$('#warm').onclick = () => { const on = $('#swap').classList.toggle('warm'); $('#warm').setAttribute('aria-pressed', on); };
details(other, other.de); if (typed.value && typed.value !== src.name) { if (document.activeElement === typed) search(); else typed.value = ''; } busy();
window.bfShow = p => { document.querySelector('#lab').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }); return show(p); };
// The same address as the Copy link button in the full converter, so old and new links open the same page
const link = () => `${location.origin}/convert/?source=${BF.sourcePathToken(src.path).split('/').map(encodeURIComponent).join('/')}&target=${encodeURIComponent(BF.brandSlugFromPath(other.path))}`;
const shared = () => track('copy_match_link', { source_brand: src.brand, target_brand: other.brand });
/* ---------- match card: a square picture to share ---------- */
const box = $('#mcard'), cv = $('#mcv'), g = cv.getContext('2d'), msg = t => $('#mmsg').textContent = t; let file = null;
const logo = new Image(); logo.src = '/assets/images/home/logo-2026.png';
const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
const text = (t, x, y, font, color, max, align = 'left') => { g.textAlign = align; g.fillStyle = color; let s = +/(\d+)px/.exec(font)[1]; do g.font = font.replace(/\d+px/, s + 'px'); while (g.measureText(t).width > max && --s > 16); g.fillText(t, x, y); };
const gold = (y, h) => { const f = g.createLinearGradient(0, y, 0, y + h); f.addColorStop(0, '#eecd77'); f.addColorStop(1, '#c5862d'); return f; };
const draw = async () => {
  const d = other.de; await Promise.all([document.fonts.load('800 60px Eczar'), document.fonts.load('600 30px Inter'), logo.decode().catch(() => 0)]);
  g.fillStyle = '#0a0c10'; g.fillRect(0, 0, 1080, 1080); for (const [x, c] of [[160, src.swatch], [920, other.swatch]]) { const f = g.createRadialGradient(x, 480, 0, x, 480, 640); f.addColorStop(0, c + 'b0'); f.addColorStop(1, c + '00'); g.fillStyle = f; g.fillRect(0, 0, 1080, 1080); }
  text('Paint match', 540, 112, '600 40px Eczar', '#e2b45a', 800, 'center');
  g.save(); g.shadowColor = '#000a'; g.shadowBlur = 60; g.shadowOffsetY = 26; g.fillStyle = '#f4ebdd'; rr(70, 190, 940, 660, 44); g.fill(); g.restore();
  g.save(); rr(96, 216, 888, 380, 26); g.clip(); g.fillStyle = src.swatch; g.fillRect(96, 216, 444, 380); g.fillStyle = other.swatch; g.fillRect(540, 216, 444, 380); g.restore();
  const t = pct(d) + ' match'; g.font = '800 64px Eczar'; const w = g.measureText(t).width + 92; g.save(); g.shadowColor = '#0008'; g.shadowBlur = 24; g.shadowOffsetY = 10; g.fillStyle = gold(138, 104); rr(540 - w / 2, 138, w, 104, 52); g.fill(); g.restore(); text(t, 540, 212, '800 64px Eczar', '#1a1206', w, 'center');
  [[src, 116], [other, 560]].forEach(([p, x]) => { text(code(p), x, 656, '600 28px Inter', '#5c574f', 400); text(p.name, x, 716, '700 52px Eczar', '#0a0c10', 405); text(meta(p), x, 762, '500 26px Inter', '#5c574f', 400); });
  text(`ΔE ${d.toFixed(1)} · ${word(d)}`, 540, 820, '600 28px Inter', '#6b4708', 700, 'center');
  g.drawImage(logo, 70, 904, 112, 112); text('BrushForge', 204, 972, '800 52px Eczar', gold(930, 46), 400); text('brushforgeapp.com', 206, 1008, '500 25px Inter', '#f4ebddb8', 400); text('Catalogue colors. Test before you swap.', 1010, 976, '500 24px Inter', '#f4ebdda0', 470, 'right');
  cv.setAttribute('aria-label', `${brand(src)} ${src.name} and ${brand(other)} ${other.name}, ${pct(d)} match`);
  return new Promise(r => cv.toBlob(b => { if (!b) return r(null); r(new File([b], `brushforge-${[src, other].map(p => p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')).join('-')}.png`, { type: 'image/png' })); }, 'image/png'));
};
let card = 0; $('#sharem').onclick = async () => { const id = ++card; file = null; msg('Making your image'); $('#mshare').hidden = true; $('#msave').disabled = true; box.showModal(); let f = null; try { f = await draw(); } catch {} if (id !== card) return; if (!f) return msg('The image could not be made on this device. You can still copy the link.'); file = f; msg(''); $('#msave').disabled = false; $('#mshare').hidden = !(navigator.canShare && navigator.canShare({ files: [file] })); };
$('#msave').onclick = () => { if (!file) return; const a = el('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); msg('Image saved to your downloads.'); };
$('#mcopy').onclick = async () => { try { await navigator.clipboard.writeText(link()); msg('Link copied. It opens this match in the full converter.'); shared(); } catch { msg(link()); } };
$('#mshare').onclick = () => navigator.share({ files: [file], text: `${src.name} and ${other.name}`, url: link() }).then(shared).catch(() => {});
$('#mclose').onclick = () => box.close(); box.onclick = e => { if (e.target === box) box.close(); };

}
