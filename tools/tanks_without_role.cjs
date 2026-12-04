// Lists the tier VI–X eligible tanks that have no explicit role in js/tank-roles.js.
// Usage: node tools/tanks_without_role.cjs > docs/tanks-without-role.md
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const ctx = vm.createContext({});
for (const f of ['models/catalog.js', 'js/tank-roles.js'])
  vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
const { DB, LISTED_TANKS, TankRoles } = vm.runInContext('({DB,LISTED_TANKS,TankRoles})', ctx);
const NAT = { ussr: 'СССР', germany: 'Германия', uk: 'Великобритания', usa: 'США', france: 'Франция', japan: 'Япония', china: 'Китай', sweden: 'Швеция', italy: 'Италия', hungary: 'Венгрия', poland: 'Польша', czech: 'Чехословакия', poland: 'Польша' };
const CLS = { lt: 'ЛТ', mt: 'СТ', ht: 'ТТ', td: 'ПТ-САУ', spg: 'САУ' };
const SRC = { premium: 'премиум', collection: 'коллекция' };
const rows = LISTED_TANKS
  .filter((t) => t.tier >= 6 && t.tier <= 10 && (!t.source || ['premium', 'collection'].includes(t.source)))
  .filter((t) => !TankRoles.explicit[t.id])
  .map((t) => ({ id: t.id, name: (DB[t.id] && DB[t.id].n) || t.name || t.id, tier: t.tier, cls: t.cls, nat: t.nat, src: t.source || '', def: TankRoles.defaults[t.cls] }));
const order = { lt: 0, mt: 1, ht: 2, td: 3, spg: 4 };
rows.sort((a, b) => order[a.cls] - order[b.cls] || b.tier - a.tier || a.id.localeCompare(b.id));
const out = [];
out.push('# Танки VI–X без явной роли', '');
out.push('Создано `tools/tanks_without_role.cjs` из `js/tank-roles.js` и `models/catalog.js`. Сейчас в реестре явные роли у 292 из 372 допущенных машин; ниже 80 машин, которым роль не назначена. Колонка «типовая роль» — то, что игра показывает сейчас (по классу), это не назначенная роль.', '');
out.push(`Всего: ${rows.length}`, '');
out.push('| ID | Название | Уровень | Класс | Нация | Тип | Типовая роль сейчас |', '|---|---|---|---|---|---|---|');
for (const r of rows) out.push(`| ${r.id} | ${r.name} | ${['', '', '', '', '', '', 'VI', 'VII', 'VIII', 'IX', 'X'][r.tier]} | ${CLS[r.cls]} | ${NAT[r.nat] || r.nat} | ${SRC[r.src] || '—'} | ${r.def} |`);
process.stdout.write(out.join('\n') + '\n');
