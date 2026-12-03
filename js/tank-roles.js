// Canonical tier-VI–X role registry for matchmaking, AI and the hangar.
// The explicit IDs come from the balancing list after resolving aliases and
// correcting the four class conflicts against models/catalog.js. Unlisted
// catalogue additions get a documented, conservative class-role default.
const TankRoles = (() => {
  const groups = Object.freeze({
    '1.1': 'T37 AMD178B LTG SPIC T71CMCD HOTCHKISSEBR LTTB NAT056 NAT103 LYNX6X6 NAT110 EBR90 T100LT EBR105',
    '1.2': 'AMX-12-T T71DA NAT102 AMX-13-75 B-C-12-T NAT049 T49 AMX1390 SHERIDAN AMX13105',
    '1.3': 'MT25 VK2801 NAT043 NAT019 HWK12 NAT038 M41 NAT012 T54L RU251 RHMPZW',
    '2.1': 'T3485 A43 VK3002M VK-3001-D M4A3E8 STRV74 TURAN3 T43 PANTHER T20 NAT064 LEO AMX13M24 T44 NAT017 PANTHERII PERSHING NAT065 STA2 NAT105 ERAC105 NAT111 T54A T54 NAT033 M46PATTON NAT071 NAT088 NAT107 NAT108 B-C-25-T-AP PROJETLOUIS OBJ140 T62A M48PATTON STB-1 NAT109 B-C-25-T PROJETMURAT',
    '2.2': 'NAT061 NAT062 T69 ARES-75 NAT066 NAT083 NAT106 ARES-85 NAT070 ARES-90',
    '2.3': 'M4A3E2 NAT063 NAT009 A44 VK-3002-D TAS44 NAT053 OBJ430 E50 T55A NAT014 OBJ430U E50M T55AM1',
    '2.4': 'CHI-TO CHI-RI OBJ416 INDIEN-PZ NAT037 NAT072 STA-1 OBJ430II NAT032 LEOPARD-PT-A TYPE-61 K91 LEOPARD-1',
    '3.1': 'T150 O-I KV3 TIGERP T29 O-NI NAT010 KV4 NAT031 VK10001P VK-4502-A LOWE NAT047 NAT048 EMIL1 NAT074 NAT075 O-HO STI MAUSCHEN VK-4502-B E75 TYPE-4-H AMX-M4-51 OBJ-705A IS4 TET-100 MAUS E100 KRANVAGN TYPE-5-H AMX-M4-54',
    '3.2': 'NAT029 VK3601H PAWLACK NAT092 ARL-44 IS MIIY NAT011 IS3 IS-M IS-2-II IS6 NAT016 NAT036 MIIIY NAT054 AMX-65-T OBJ257 T-10 OBJ-705 IS-3-II M103 MVIY EMIL2 NAT013 IS7 OBJ-277 NAT034 PZKPFW-VII VK-7201-K T110E5 MVY',
    '3.3': 'NAT006 NAT008 M6 KV-4F KV-4M T34HEAVY AMX-50-100 NAT112 KV-90 T54E1 NAT069 ST-II T57HEAVY',
    '3.4': 'KV1S VK3001P TIGERI AMX-M4-45 TIGERII PZ-55 T32 NAT084 NAT085 NAT086 NAT093 NAT104 VPZ-57 NAT050 NAT051 AMX-50-120 KPZ-67 NAT052 AMX-50-B',
    '4.1': 'NAT028 NASHORN HELLCAT IKV65 ARL-V39 NAT030 STEMIL NAT045 IKV90 NAT018 RHMBWT NAT035 NAT067 NAT068 UDES03 STRVS1 NAT094 NAT113 WTPZ4 STRV1030 GRILLE15 STRV103B NAT090',
    '4.2': 'KV13_PT NAT046 T25-AT SU-101 FERDINAND JPANTHERII T28-US T28-PROTOTYPE NAT055 OBJ-263 SU-122-54 JAGDTIGER T95 OBJ-2684 OBJ-263-X JGPZE100 T110E3 T110E4',
    '4.3': 'SU100 BRUMMBAER SU152 STURMPANZER2 ISU152 STURMTIGERP AMX-AC-48 OBJ704 BAER T30 TL7 TL7OLEN FOCH WTE100 STURMTIGER FOCH-155',
    '4.4': 'NAT007 JGPZIV NAT044 JACKSON SU-100M1 JAGDP T252 AMX-AC-46 NAT089 OBJ268',
    '5.1': 'SU8 HUMMEL AMX13F3AM S51 GWPANTHER LORRAINE15550 SU14-2 GWTIGERP LORRAINE15551 OBJ212 GWTIGER BC15555 OBJ261 GWE100 BC15558',
    '5.3': 'SU122 SUD15 ISU2SH OBJ715G OBJ261V4'
  });
  const explicit = Object.freeze(Object.fromEntries(Object.entries(groups).flatMap(([role, ids]) =>
    ids.split(/\s+/).filter(Boolean).map(id => [id, role]))));
  const meta = Object.freeze({
    '1.1': Object.freeze({ cls:'lt', name:'Разведка', behavior:'scout' }),
    '1.2': Object.freeze({ cls:'lt', name:'Поддержка', behavior:'flank' }),
    '1.3': Object.freeze({ cls:'lt', name:'Универсальный', behavior:'scout' }),
    '2.1': Object.freeze({ cls:'mt', name:'Универсальный', behavior:'universal' }),
    '2.2': Object.freeze({ cls:'mt', name:'Поддержка', behavior:'support' }),
    '2.3': Object.freeze({ cls:'mt', name:'Штурмовой', behavior:'assault' }),
    '2.4': Object.freeze({ cls:'mt', name:'Снайперский', behavior:'sniper' }),
    '3.1': Object.freeze({ cls:'ht', name:'Штурмовой', behavior:'assault' }),
    '3.2': Object.freeze({ cls:'ht', name:'Прорыв', behavior:'breakthrough' }),
    '3.3': Object.freeze({ cls:'ht', name:'Поддержка', behavior:'support' }),
    '3.4': Object.freeze({ cls:'ht', name:'Универсальный', behavior:'universal' }),
    '4.1': Object.freeze({ cls:'td', name:'Снайперская', behavior:'sniper' }),
    '4.2': Object.freeze({ cls:'td', name:'Штурмовая', behavior:'assault' }),
    '4.3': Object.freeze({ cls:'td', name:'Поддержки', behavior:'support' }),
    '4.4': Object.freeze({ cls:'td', name:'Универсальная', behavior:'universal' }),
    '5.1': Object.freeze({ cls:'spg', name:'САУ', behavior:'artillery' }),
    '5.2': Object.freeze({ cls:'spg', name:'Огне-САУ', behavior:'artillery-support' }),
    '5.3': Object.freeze({ cls:'spg', name:'Штурм-САУ', behavior:'assault' })
  });
  // Neutral defaults for newer catalog rows absent from the uploaded list.
  // They remain visible as defaults in the garage instead of silently lacking a role.
  const defaults = Object.freeze({ lt:'1.3', mt:'2.1', ht:'3.4', td:'4.4', spg:'5.1' });
  const classes = Object.freeze({ lt:'Лёгкий танк', mt:'Средний танк', ht:'Тяжёлый танк', td:'ПТ-САУ', spg:'Артиллерийская САУ' });
  const shortClasses = Object.freeze({ lt:'ЛТ', mt:'СТ', ht:'ТТ', td:'ПТ', spg:'САУ' });

  function tankOf(value) {
    if (typeof value === 'string') return DB[value] ? { ...DB[value], id:value } : null;
    return value && typeof value === 'object' ? value : null;
  }
  function of(value) {
    const tank = tankOf(value);
    if (!tank || tank.tier < 6 || tank.tier > 10) return null;
    const code = explicit[tank.id] || defaults[tank.cls];
    if (!code || !meta[code]) return null;
    return { ...meta[code], code, explicit:!!explicit[tank.id], id:tank.id };
  }
  function matchKey(value) {
    const tank = tankOf(value);
    if (!tank) return null;
    return tank.tier <= 5 ? tank.cls : of(tank)?.code || defaults[tank.cls] || tank.cls;
  }
  function label(value) {
    const role = of(value);
    return role ? `${role.code} · ${role.name}${role.explicit ? '' : ' · типовой вариант'}` : '';
  }
  return Object.freeze({ groups, explicit, meta, defaults, classes, shortClasses, of, matchKey, label });
})();
