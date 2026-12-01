// Trying on an item never writes to the save. Equipped and previewed identifiers stay separate.
const ProfileDesk = (() => {
  const C=ProfileCollection, el=id=>document.getElementById(id);
  let kind='badge', selected=null;
  const state=()=>GameState.appearance;
  function rail() {
    const item=C.byId[state().badge], image=el('rail-badge');
    if(image.getAttribute('src')!==item.art) image.src=item.art;
  }
  function display() {
    const s=state(), v=C.byId[selected], badge=kind==='badge'?v:C.byId[s.badge],
      banner=kind==='banner'?v:C.byId[s.banner], owned=s.owned.includes(selected), worn=s[kind]===selected;
    const card=el('identity-card');
    card.style.backgroundImage=`url("${banner.art}")`; card.dataset.banner=banner.id;
    el('identity-badge').src=badge.art; el('identity-badge').alt='Значок: '+badge.name;
    el('identity-caption').textContent=badge.name+' / '+banner.name;
    el('identity-mode').textContent=worn?'КАРТОЧКА ИГРОКА':'ПРИМЕРКА';
    el('identity-count').textContent=s.owned.length+' / '+C.items.length;
    el('identity-name').textContent=v.name; el('identity-note').textContent=v.note;
    const apply=el('identity-equip'); apply.disabled=!owned || worn;
    apply.textContent=worn?'Установлено':owned?'Установить':'Не получено';
    el('identity-source').textContent=s.owned.length===C.items.length?'Коллекция собрана.':'Новые значки и фоны — в футляре «Личное дело».';
    for (const b of el('identity-tabs').children) b.setAttribute('aria-pressed',String(b.dataset.kind===kind));
    for (const b of el('identity-grid').children) {
      const id=b.dataset.item;
      b.setAttribute('aria-pressed',String(id===selected));
      b.dataset.owned=String(s.owned.includes(id));
      b.querySelector('small').textContent=id===s[kind]?'На карточке':s.owned.includes(id)?'В коллекции':'В футляре';
    }
    const stock=GameState.inventory[C.boxId]||0;
    el('identity-crate').textContent=stock?'Футляры в инвентаре · '+stock:'К футляру в магазине';
    el('identity-crate').hidden=s.owned.length===C.items.length && !stock;
  }
  function catalogue(k) {
    kind=k;selected=state()[kind];el('identity-feedback').textContent='';
    const grid=el('identity-grid');grid.dataset.kind=k;
    grid.replaceChildren(...C.items.filter(v=>v.kind===k).map(v=>{
      const b=document.createElement('button');b.type='button';b.className='identity-tile';b.dataset.item=v.id;
      const img=new Image();img.src=v.art;img.alt='';img.draggable=false;
      const title=document.createElement('b');title.textContent=v.name;
      b.append(img,title,document.createElement('small'));
      b.onclick=()=>{selected=v.id;display();el('identity-feedback').textContent=state()[k]===v.id?'Сейчас на карточке.':state().owned.includes(v.id)?'Примерка. Чтобы сохранить, нажмите «Установить».':'Примерка. Этот предмет ещё не получен.';};
      return b;
    }));
    display();
  }
  function init() {
    rail();
    for(const b of el('identity-tabs').children)b.onclick=()=>catalogue(b.dataset.kind);
    el('identity-equip').onclick=()=>{
      if(!C.equip(state(),selected))return;
      saveProgress();rail();display();
      el('identity-feedback').textContent='На карточке: '+C.byId[selected].name+'.';
    };
    el('identity-crate').onclick=()=>{
      const inventory=(GameState.inventory[C.boxId]||0)>0;
      el('review-profile').close();showContainerShop(inventory?'inventory':'shop');
      const article=document.querySelector((inventory?'#inventory-grid':'#container-grid')+' [data-box="'+C.boxId+'"]');
      article?.querySelector('.crate-art')?.focus({preventScroll:true});article?.scrollIntoView({block:'center'});
    };
  }
  function open(prize){
    const v=C.byId[prize];
    catalogue(v?.kind || 'badge');
    if(v && state().owned.includes(prize)){ selected=prize;display(); }
  }
  return {init,open,rail};
})();
