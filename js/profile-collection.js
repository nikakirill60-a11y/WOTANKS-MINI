// Offline profile plates. Save only catalogue keys, never image URLs or markup from a profile.
const ProfileCollection = (() => {
  const boxId = 'insignia', price = 5000;
  const series = [
    ['badge','chevron','Шеврон депо','Латунные шевроны первой смены.'],
    ['badge','fox','Полярная лиса','Лисья морда на янтарной эмали.'],
    ['badge','signal','Пеленг','Радиомачта экспедиционной связи.'],
    ['badge','falcon','Сокол','Серебряное крыло над перевалом.'],
    ['badge','owl','Ночной дозор','Сова под звёздами зимней стоянки.'],
    ['badge','compass','Меридиан','Роза ветров полевого картографа.'],
    ['banner','depot','Дежурный парк','Окна мастерских в конце смены.'],
    ['banner','aurora','Северное сияние','Зелёные ленты над замёрзшей бухтой.'],
    ['banner','dunes','Сухое море','Песчаные уступы под медным солнцем.'],
    ['banner','harbour','Тихая гавань','Портовые краны в лучах заката.'],
    ['banner','alpine','Альпийский перевал','Свет рассвета на ледяных пиках.'],
    ['banner','express','Ночной экспресс','Последний состав на горном виадуке.']
  ];
  const items = Object.freeze(series.map(([kind,key,name,note]) => {
    const id = kind+'-'+key;
    return Object.freeze({id,kind,name,note,art:'assets/profile/'+id+'.svg'});
  }));
  const byId = Object.freeze(Object.fromEntries(items.map(v=>[v.id,v])));
  const starter = Object.freeze({badge:'badge-chevron', banner:'banner-depot'});
  const typeName = Object.freeze({badge:'Значок',banner:'Фон'});
  function restore(raw) {
    const saved=new Set(Array.isArray(raw?.owned) ? raw.owned : []);
    const owned=items.filter(v=>v.id===starter[v.kind] || saved.has(v.id)).map(v=>v.id);
    const state={owned,...starter};
    for(const k of Object.keys(starter)) if(owned.includes(raw?.[k]) && byId[raw[k]].kind===k) state[k]=raw[k];
    return state;
  }
  const missing = state => items.filter(v=>!state.owned.includes(v.id));
  function draw(state,random=Math.random) {
    const pool=missing(state);
    if(!pool.length)return null;
    const v=pool[Math.floor(random()*pool.length)]; state.owned.push(v.id);
    return {type:'cosmetic',cosmetic:v.id,amount:1}; // no auto-equip, slot or resource roll
  }
  function equip(state,id) {
    if(!Object.hasOwn(byId,id) || !state.owned.includes(id))return false;
    const k=byId[id].kind;
    if(state[k]===id)return false;
    state[k]=id;return true;
  }
  return Object.freeze({boxId,price,items,byId,starter,typeName,restore,missing,draw,equip});
})();
