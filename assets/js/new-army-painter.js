(() => {
  'use strict';
  const root = document.querySelector('.ap-catalogue');
  if (!root) return;
  const form = root.querySelector('form');
  const search = form.querySelector('input');
  const kit = form.elements.kit;
  const kind = form.elements.kind;
  const ranges = Array.from(form.querySelectorAll('.ap-tabs button'));
  const reset = form.querySelector('[type=reset]');
  const count = form.querySelector('[role=status]');
  const empty = root.querySelector('.ap-empty');
  const cards = Array.from(root.querySelectorAll('article'));
  const normalize = s => s.toLowerCase().replace(/wp[ -]+(?=\d)/g,'wp').replace(/[^a-z0-9]+/g,' ').trim();
  let active = '';
  const inRange = card => !active || card.dataset.line === active;
  const inSet = (card,id) => !id || card.dataset.sets.split(' ').includes(id);

  function filter() {
    const terms = normalize(search.value).split(' ').filter(Boolean);
    let shown = 0;
    for (const card of cards) {
      const d = card.dataset;
      const text = normalize(['army painter', d.range, d.name, d.code, d.kind].join(' '));
      const keep = inRange(card) && inSet(card,kit.value) && (!kind.value || d.kind===kind.value)
        && terms.every(term=>text.includes(term));
      card.hidden = !keep;
      if (keep) shown++;
    }
    count.textContent = shown + (shown === 1 ? ' product' : ' products');
    empty.hidden = shown !== 0;
    reset.hidden = !active && !kit.value && !kind.value && !search.value;
  }
  function choose(line) {
    active = line;
    ranges.forEach(b => b.setAttribute('aria-pressed',String(line===b.value)));
    for (const option of kit.options) {
      option.hidden = !!option.value && !cards.some(c=>inRange(c) && inSet(c,option.value));
      option.disabled = option.hidden;
    }
    if (kit.selectedOptions[0]?.hidden) kit.value='';
    filter();
  }
  form.addEventListener('submit',e=>{ e.preventDefault(); search.blur(); });
  form.addEventListener('reset',e=>{
    e.preventDefault();
    kit.value=''; kind.value=''; search.value='';
    choose('');
    search.focus({preventScroll:true});
  });
  search.addEventListener('input',filter);
  kit.addEventListener('change',filter);
  kind.addEventListener('change',filter);
  ranges.forEach(b=>b.addEventListener('click',()=>choose(b.value)));
  form.hidden=false;
  choose('');
})();
