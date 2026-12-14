{
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], root = document.documentElement, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
// Desk lamp. The night photo loads when somebody reaches for the switch.
$$('[data-lamp]').forEach((b, _, all) => b.onclick = () => { const off = root.classList.toggle('off'); all.forEach(x => x.setAttribute('aria-pressed', !off)); });
const warmUp = () => root.classList.add('ready'); $$('[data-lamp]').forEach(b => ['pointerenter', 'pointerdown', 'focus'].forEach(e => b.addEventListener(e, warmUp, { once: true })));
// Painted backgrounds load just before you reach them
const bg = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('near'); bg.unobserve(e.target); } }), { rootMargin: '500px 0px' }); $$('.sky,.store').forEach(x => bg.observe(x));

/* ---------- converter: its script loads when the converter comes into view, paints load per search ---------- */
let asked; const get = src => new Promise((ok, no) => { const s = el('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); });
const lab = $('#lab'), qmsg = $('#qmsg'); let ready = false, failed = false;
const fail = () => { asked = null; failed = true; if ($('#q').value.trim()) { lab.classList.add('typing'); $('#sharem').disabled = true; } qmsg.replaceChildren('The converter did not load. '); const b = el('button', '', 'Try again'), a = el('a', '', 'use the full converter'); b.type = 'button'; b.onclick = () => { qmsg.hidden = true; need(); }; a.href = '/convert/'; qmsg.append(b, ' or ', a, '.'); qmsg.hidden = false; return false; };
// Resolves to true when the converter works, false when loading failed. It never retries by itself.
const need = () => asked ||= get(root.dataset.conv).then(() => { if (!window.bfShow) throw Error('not started'); ready = true; qmsg.hidden = true; const q = $('#q'); if (failed && q.value.trim()) { q.focus(); q.dispatchEvent(new Event('input')); } failed = false; return true; }).catch(fail);
const early = new IntersectionObserver(es => { if (es[0].isIntersecting) { early.disconnect(); need(); } }, { rootMargin: '0px 0px 80px' }); early.observe(lab); $('#q').addEventListener('focus', () => { if (qmsg.hidden) need(); });
// A click before the list is there runs again when it is
lab.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || ready || b.id === 'moref' || qmsg.contains(b)) return; e.stopPropagation(); const set = () => [...lab.querySelectorAll('button')].filter(x => !qmsg.contains(x)), k = set().indexOf(b); need().then(ok => { if (ok) set()[k]?.click(); }); }, true);
$('#moref').onclick = e => { const on = lab.classList.toggle('full'); e.currentTarget.setAttribute('aria-expanded', on); e.currentTarget.textContent = on ? 'Hide details' : 'Color details'; };

// Phone menu closes after a choice, with Escape and when you tap next to it
const menu = $('#menu'); menu.addEventListener('click', e => { if (e.target.closest('a')) menu.open = false; }); document.addEventListener('click', e => { if (!menu.contains(e.target)) menu.open = false; }); menu.addEventListener('keydown', e => { if (e.key === 'Escape' && menu.open) { menu.open = false; menu.firstElementChild.focus(); } });
// Tables that are folded on phones are open on larger screens
const folds = $$('details.fold'), wide = matchMedia('(min-width: 861px)'), unfold = () => folds.forEach(d => d.open = wide.matches); unfold(); wide.addEventListener('change', unfold);

/* ---------- recipes ---------- */
const tabs = $$('#pick button'), cards = $$('.rc'), figs = $$('#shot figure');
const open = k => { if (!tabs.length) return; tabs.forEach((b, i) => { b.setAttribute('aria-selected', i === k); b.tabIndex = i === k ? 0 : -1; }); cards.forEach((c, i) => c.classList.toggle('on', i === k)); figs.forEach((f, i) => f.classList.toggle('on', i === k)); $('#recipes').style.setProperty('--pc', tabs[k].dataset.pc); $('#strip').innerHTML = cards[k].dataset.c.split(',').map((c, i) => `<i style="--i:${i};background:${c}"></i>`).join(''); };
tabs.forEach((b, k) => { b.onclick = () => open(k); b.onkeydown = e => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { const n = (k + d + tabs.length) % tabs.length; open(n); tabs[n].focus(); } }; });
cards.forEach(c => { const b = c.querySelector('.all'), fits = () => b.hidden = c.querySelectorAll('.steps li').length <= (innerWidth <= 860 ? 4 : 6); b.onclick = () => c.classList.add('open'); fits(); addEventListener('resize', fits); }); open(0);

/* ---------- download bar on phones: from below the converter until the last download section ---------- */
// Replaces the general install prompt on this page only (data-install-prompt="false") and uses the same events and the same "dismissed" memory.
const bar = $('#bar'), end = $('#download'), KEY = 'brushforge.installPrompt.dismissed'; let shut = false, seen = false, consent = !!window.BRUSHFORGE_CONSENT_STATE?.pending; try { shut = sessionStorage.getItem(KEY) === 'true'; } catch {}
const barProps = () => { const a = [...bar.querySelectorAll('a')].find(x => x.offsetParent), p = a?.dataset.analyticsPlatform; return { platform: p || 'desktop', placement: 'homepage_sticky', page_family: 'homepage', campaign: 'homepage' }; };
const barCheck = () => { const on = !shut && !consent && innerWidth <= 860 && !$('#menu').open && lab.getBoundingClientRect().bottom < 0 && end.getBoundingClientRect().top > innerHeight * .8; if (on === bar.inert) { bar.classList.toggle('up', on); bar.inert = !on; if (on && !seen && window.brushForgeTrack) seen = window.brushForgeTrack('install_prompt_view', barProps()) === true; } };
document.addEventListener('brushforge:consent-state', e => { consent = e.detail?.pending === true || e.detail?.state === 'pending'; barCheck(); });
addEventListener('scroll', barCheck, { passive: true }); addEventListener('resize', barCheck); $('#barx').onclick = () => { window.brushForgeTrack?.('install_prompt_dismiss', barProps()); shut = true; try { sessionStorage.setItem(KEY, 'true'); } catch {} barCheck(); }; barCheck();

/* ---------- fixed panels never hide what you need ---------- */
// "Try the converter" lands on the search field on every screen, so the paint names stay above the cookie panel and the fold
const toLab = smooth => lab.scrollIntoView({ behavior: smooth && !calm ? 'smooth' : 'instant' });
$$('a[href="#web-converter"]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); history.pushState(null, '', '#web-converter'); toLab(true); }));
if (location.hash === '#web-converter') { if (document.readyState === 'complete') toLab(false); else addEventListener('load', () => toLab(false), { once: true }); }
// The bar can slide in just after you move on, so its space is always kept free on phones
const cover = () => { const p = $('.bf-consent-panel:not([hidden])'); return Math.max(!shut && innerWidth <= 860 ? bar.offsetHeight : 0, p ? innerHeight - p.getBoundingClientRect().top : 0); };
document.addEventListener('focusin', e => setTimeout(() => { const t = e.target, h = cover(); if (!h || t.closest('#bar,.bf-consent-panel,dialog')) return; const r = t.getBoundingClientRect(), over = r.bottom + 12 - (innerHeight - h); if (over > 0 && r.top > 0) scrollBy({ top: Math.min(over, r.top - 12), behavior: 'auto' }); }, 30));
if (innerWidth < 560) $('#q').placeholder = 'Name, code or brand';

/* ---------- tap a color on the photo ---------- */
const eye = $('#eyep'), mk = $('#mk'), ring = $('#ring'); let map, mapAsk;
const getMap = () => mapAsk ||= get(root.dataset.photo).then(() => { map = window.BF_PHOTO; if (!map) throw Error('empty'); }).catch(() => { mapAsk = null; });
const colorAt = (x, y) => map.c[parseInt(map.g.substr((Math.min(map.h - 1, Math.floor(y * map.h)) * map.w + Math.min(map.w - 1, Math.floor(x * map.w))) * 2, 2), 36)];
const pct = d => Math.round(Math.max(0, 1 - d / 50) * 100) + '%', light = c => { const v = parseInt(c.slice(1), 16); return (v >> 16) * .299 + (v >> 8 & 255) * .587 + (v & 255) * .114 > 140 ? '#0a0c10' : '#fff'; };
const put = (n, x, y, c) => { n.style.setProperty('--x', x * 100 + '%'); n.style.setProperty('--y', y * 100 + '%'); if (c) n.style.setProperty('--c', c); };
const oops = t => { $('#oops').textContent = t; $('#oops').hidden = !t; };
let own = null, spotAt = [0, 0];
const result = (c, best, d, rest) => { for (const [n, v] of [[$('#ec'), c], [$('#ep'), best[3]]]) { n.style.background = v; n.style.setProperty('--t', light(v)); }
  $('#eb').textContent = [best[1], best[2]].filter(Boolean).join(' · '); $('#en').textContent = best[0]; $('#em').textContent = pct(d); Object.assign($('#eg').dataset, { k: best[4], n: best[0], p: best[5] });
  $('#el').replaceChildren(...rest.map(([p, d]) => { const li = el('li'), i = el('i'), s = el('span', '', p[0] + ' '); i.style.background = p[3]; s.append(el('small', '', p[1])); li.append(i, s, pct(d)); return li; })); $('#es').textContent = `${best[1]} ${best[0]}, ${pct(d)} match`; };
const pick = async (x, y, b, quiet) => { spotAt = [x, y]; if (!own) { await getMap(); if (!map) return oops('The paint results did not load. Check your connection and tap again.'); oops(''); } $$('#spots [data-x]').forEach(s => s.setAttribute('aria-pressed', s === b)); if (!quiet) $('#eye').classList.add('used');
  if (own) { const c = own.color(x, y), [p, d] = own.match(c); put(mk, x, y, c); result(c, p, d, []); } else { const [c, m] = colorAt(x, y); put(mk, x, y, c); result(c, map.p[m[0][0]], m[0][1], m.slice(1).map(([k, d]) => [map.p[k], d])); } };
const where = e => { const r = eye.getBoundingClientRect(); return [Math.max(0, Math.min(.999, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(.999, (e.clientY - r.top) / r.height))]; };
eye.addEventListener('click', e => { eye.classList.remove('hov'); pick(...where(e)); });
eye.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || !own && !map) return; const [x, y] = where(e); put(ring, x, y, own ? own.color(x, y) : colorAt(x, y)[0]); eye.classList.add('hov'); }); eye.addEventListener('pointerleave', () => eye.classList.remove('hov'));
eye.addEventListener('keydown', e => { const d = { ArrowLeft: [-.02, 0], ArrowRight: [.02, 0], ArrowUp: [0, -.02], ArrowDown: [0, .02] }[e.key]; if (!d) return; e.preventDefault(); pick(...spotAt.map((v, i) => Math.max(0, Math.min(.999, v + d[i])))); });
const parts = $$('#spots [data-x]'); parts.forEach(b => b.onclick = () => pick(+b.dataset.x, +b.dataset.y, b)); spotAt = [+parts[0].dataset.x, +parts[0].dataset.y]; put(mk, ...spotAt, parts[0].firstChild.style.background);
// Own photo: read on this device only
const mode = o => { own = o; const old = eye.querySelector('canvas'); if (old) old.remove(); eye.classList.toggle('mine', !!o); $('#eye').classList.remove('used'); if (o) { eye.style.setProperty('--r', o.ratio); eye.prepend(o.canvas); } parts.forEach(b => b.hidden = !!o); $('#ownx').hidden = !o; $('#eo').hidden = !o; $('#ownt').textContent = o ? 'Another photo' : 'Use your own photo'; $('#tip').textContent = o ? 'Tap any color on your photo' : 'Tap any color on the mini'; $('#spots').scrollLeft = 0; };
let turn = 0; $('#own').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const id = ++turn; oops(''); $('#ownt').textContent = 'Opening'; try { if (!window.bfOwn || !window.BF_SMALL) await Promise.all([get(root.dataset.own), get(root.dataset.few)]).catch(() => { throw Error('Could not load the photo tool. Check your connection and try again.'); }); const o = await window.bfOwn(f); if (id !== turn) return; mode(o); pick(.5, .5, null, true); } catch (x) { if (id !== turn) return; $('#ownt').textContent = own ? 'Another photo' : 'Use your own photo'; oops(x.message || 'Could not open this photo.'); } };
$('#ownx').onclick = () => { turn++; oops(''); mode(null); pick(+parts[0].dataset.x, +parts[0].dataset.y, parts[0], true); };
new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { o.disconnect(); getMap(); } }, { rootMargin: '400px' }).observe(eye);
$('#eg').onclick = e => { const d = e.currentTarget.dataset, p = { key: d.k, name: d.n, path: d.p }; need().then(ok => { if (ok) window.bfShow(p); else lab.scrollIntoView(); }); };

/* ---------- move the light ---------- */
const spot = $('#spot'), at = e => { const r = spot.getBoundingClientRect(); spot.style.setProperty('--x', (e.clientX - r.left) / r.width * 100 + '%'); spot.style.setProperty('--y', (e.clientY - r.top) / r.height * 100 + '%'); };
spot.addEventListener('pointermove', at); spot.addEventListener('pointerdown', at); $('#spot input').addEventListener('keyup', e => spot.style.setProperty('--x', e.target.value + '%'));

/* ---------- motion ---------- */
// Dust: three depths of small lights that follow the scroll a little
const dots = (n, r, o, size, seed) => { let s = seed; const q = () => (s = s * 16807 % 2147483647) / 2147483647; let c = ''; for (let i = 0; i < n; i++) c += `<circle cx="${(q() * size).toFixed()}" cy="${(q() * size).toFixed()}" r="${(r * (.5 + q())).toFixed(1)}" opacity="${(o * (.4 + q() * .6)).toFixed(2)}"/>`; return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" fill="#ffc56a">${c}</svg>`)}")`; };
const depth = [[dots(26, 1.2, .5, 760, 11), .03], [dots(13, 2.1, .5, 900, 29), .075], [dots(6, 3.4, .34, 1080, 47), .14]], dust = [];
$$('.hero,.sec').forEach(s => { const d = el('div', 'dust'); depth.forEach(([u, k]) => { const i = el('i'), b = el('b'); b.style.backgroundImage = u; i.append(b); d.append(i); dust.push([i, k, s]); }); s.prepend(d); });
let mx = 0, wait = false; const move = () => { wait = false; const h = innerHeight; for (const [i, k, s] of dust) { const r = s.getBoundingClientRect(); if (r.bottom < -200 || r.top > h + 200) continue; const y = Math.max(-150, Math.min(150, (r.top + r.height / 2 - h / 2) * k)); i.style.transform = `translate3d(${(mx * k * 90).toFixed(1)}px,${y.toFixed(1)}px,0)`; } const room = $('.room'); if (scrollY < h * 1.2) room.style.transform = `translate3d(0,${(scrollY * .12).toFixed(1)}px,0)`; }, ask = () => { if (!wait) { wait = true; requestAnimationFrame(move); } };
if (!calm) { addEventListener('scroll', ask, { passive: true }); addEventListener('resize', ask); addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { mx = e.clientX / innerWidth - .5; ask(); } }, { passive: true }); move();
  const seen = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); seen.unobserve(e.target); if (e.target.matches('.count')) { const b = e.target.querySelector('b'), n = +b.textContent, t0 = performance.now(), f = t => { const k = Math.min(1, (t - t0) / 900); b.textContent = Math.round(n * k); if (k < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); setTimeout(() => b.textContent = n, 1100); } } }), { rootMargin: '0px 0px -9% 0px' });
  $$('.mid>h2,.mid>.lede,.mid>.kick,.row>div:not(.stage):not(.spot):not(.eye):not(.bring),.stage .ph,.count,.shop>div:first-child,.lab,.shot,.pick,.maker>*,.spot,.eye,.bring,.scroll,.faq>*,.qr a').forEach(x => { x.classList.add('rv'); seen.observe(x); }); $$('.ramp').forEach(x => seen.observe(x)); $('.pots').classList.add('rv'); seen.observe($('.pots')); $$('.plan:last-child,.qr a:last-child,.maker>div,.mid>.lede').forEach(x => x.style.setProperty('--i', 1)); $$('.count').forEach((x, i) => x.style.setProperty('--i', i + 2)); }
}
