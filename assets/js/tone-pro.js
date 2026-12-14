(function () {
  'use strict';
  const root = document.querySelector('.tp');
  if (!root) return;
  const form = root.querySelector('form');
  const search = form.querySelector('input');
  const brand = form.querySelector('select');
  const status = root.querySelector('[role=status]');
  const reset = root.querySelector('button');
  const cards = Array.from(root.querySelectorAll('.tp-family'));
  const memo = new Map();
  const normal = text => text.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g,' ').trim();
  const selected = card => card.querySelector('[aria-current=true]');

  function lookup(anchor) {
    const id = anchor.dataset.key;
    if (!memo.has(id)) {
      memo.set(id, fetch(root.dataset.results + '/' + id + '.json')
        .then(res => { if (!res.ok) throw Error(); return res.json(); })
        .then(obj => { if (obj.source.key !== id) throw Error(); return obj; })
        .catch(err => { memo.delete(id); throw err; }));
    }
    return memo.get(id);
  }

  async function show(card, anchor) {
    const target = brand.value;
    const link = card.querySelector('.tp-match');
    const label = link.querySelector('.tp-label');
    const name = link.querySelector('strong');
    const sample = link.querySelector('.tp-sample');
    const detail = link.querySelector('.tp-note');
    selected(card).removeAttribute('aria-current');
    anchor.setAttribute('aria-current','true');
    link.href = anchor.href;
    link.setAttribute('aria-busy','true');
    label.textContent = anchor.getAttribute('aria-label');
    name.textContent = 'Finding a match…';
    sample.hidden = true;
    detail.textContent = '';
    try {
      const row = await lookup(anchor);
      if (selected(card)!==anchor || target!==brand.value) return;
      const paint = row.matches.find(m => !target || m.brand===target);
      if (!paint) throw Error();
      const slug = paint.path.split('/')[2];
      link.href = anchor.href + (target ? '&target=' + encodeURIComponent(slug) : '');
      label.textContent = row.source.name+' → '+paint.brand;
      name.textContent = paint.name;
      if (paint.code) {
        const code = document.createElement('span');
        code.className='tp-code';
        code.textContent=' · '+paint.code;
        name.appendChild(code);
      }
      sample.style.backgroundColor = paint.swatch;
      sample.hidden = false;
      const finish = paint.finish==='matte' ? '' : ' · '+ (paint.finish==='unknown' ? 'Finish unknown' : paint.finish+' finish');
      detail.textContent = paint.tier.replace('color','colour') + finish;
    } catch (error) {
      if (selected(card)!==anchor || target!==brand.value) return;
      name.textContent = 'Open the converter';
      detail.textContent = 'Couldn’t load this match. Try again.';
    } finally {
      if (selected(card)===anchor && target===brand.value) link.removeAttribute('aria-busy');
    }
  }

  const pending = new Set();
  const watcher = 'IntersectionObserver' in window ? new IntersectionObserver(entries=>{
    for (const e of entries) if(e.isIntersecting && pending.delete(e.target)) show(e.target, selected(e.target));
  }, {rootMargin:'500px'}) : null;
  function refresh(card) {
    if (!watcher || card.getBoundingClientRect().top < innerHeight+500) {
      pending.delete(card);
      show(card,selected(card));
    } else {
      pending.add(card);
      watcher.unobserve(card);
      watcher.observe(card);
    }
  }
  const invite = root.querySelector('.tp-invite');
  const phone = matchMedia('(max-width:650px)');
  const tablet = matchMedia('(max-width:950px)');
  function placeInvite() {
    if (!invite) return;
    const visible = cards.filter(card => !card.hidden);
    invite.hidden = !visible.length;
    if (invite.hidden) return;
    const columns = phone.matches ? 1 : tablet.matches ? 2 : 3;
    const last = visible[Math.min(visible.length, columns) - 1];
    if (last.nextElementSibling !== invite) last.after(invite);
  }
  phone.addEventListener('change', placeInvite);
  tablet.addEventListener('change', placeInvite);
  function filter(brandChanged) {
    const terms = normal(search.value).replace(/\b(?:warhammer|citadel)(?: colou?rs?)?(?: paints?)?\b/g, 'citadel').split(' ').filter(Boolean);
    let count = 0;
    for (const card of cards) {
      const family = card.dataset.family;
      const matches = Array.from(card.querySelectorAll('[data-tone]')).filter(a=>{
        const words = normal('citadel warhammer tone pro '+family+' '+a.dataset.tone).split(' ');
        return terms.every(t=>words.some(w=>w.startsWith(t)) || (t.length>1 && a.dataset.code.startsWith(t)));
      });
      const wasHidden=card.hidden;
      card.hidden=!matches.length;
      if (card.hidden) continue;
      count++;
      if (matches.length===1 && selected(card)!==matches[0]) {
        pending.delete(card);
        show(card,matches[0]);
      } else if (brandChanged || wasHidden) refresh(card);
    }
    status.textContent = count===30 ? '30 families · 150 paints' : count ? count+(count===1?' family':' families') : 'No matches. Try a shorter name.';
    reset.hidden=!search.value;
    placeInvite();
  }
  for(const card of cards){
    for (const a of card.querySelectorAll('[data-tone]')){
      a.addEventListener('click',event=>{
        if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey) return;
        event.preventDefault();
        pending.delete(card);
        show(card,a);
      });
    }
  }
  form.addEventListener('submit',e=>{e.preventDefault();search.blur();});
  search.addEventListener('input',()=>filter(false));
  brand.addEventListener('change',()=>filter(true));
  reset.addEventListener('click',()=>{search.value='';filter(false);search.focus();});
  form.hidden=false;
  filter(Boolean(brand.value));
}());

