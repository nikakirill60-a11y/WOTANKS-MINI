-- Install once after player_signup_limits and winter_player_saves. Bind the existing identity,
-- not its mutable callsign, user_metadata or any field in a client-owned save.
-- For a fresh install, set city_tanks.depot_keeper_id in the migration transaction
-- to the pre-verified account UUID. The setting is never consulted at runtime.
create table city_tanks_private.depot_keeper (
  singleton boolean primary key default true check (singleton),
  player_id uuid not null references auth.users(id) on delete cascade
);
do $$
declare keeper uuid;
begin
  select id into strict keeper from auth.users where id=current_setting('city_tanks.depot_keeper_id')::uuid
    and is_anonymous is false and deleted_at is null and email_confirmed_at is not null;
  insert into city_tanks_private.depot_keeper(player_id) values (keeper);
end; $$;

create table city_tanks_private.depot_catalog (vehicle text primary key);
-- Canonical playable IDs, not old save aliases or model filenames. Tested against models/catalog.js.
insert into city_tanks_private.depot_catalog select regexp_split_to_table(btrim($fleet$
A20 A43 A44 AMD178B AMX-12-T AMX-13-75 AMX-38 AMX-40 AMX-50-100 AMX-50-120 AMX-50-B AMX-65-T AMX-AC-46
AMX-AC-48 AMX-ELC-BIS AMX-M4-45 AMX-M4-51 AMX-M4-54 AMX105AM47 AMX13105 AMX13105AM50 AMX1390 AMX13F3AM
AMX13M24 ARES-75 ARES-85 ARES-90 ARL-44 ARL-V39 AT1 B-C-12-T B-C-25-T B-C-25-T-AP B1 BAER BC15555 BC15558
BDR-G1-B BISON BOB_SEMPLE BRUMMBAER BT2 BT42 BT7 CHI-HA CHI-HE CHI-NU CHI-RI CHI-TO D1 D2 E100 E50 E50M E75
EBR105 EBR90 EMIL1 EMIL2 ERAC105 FERDINAND FOCH FOCH-155 FT FT-AC GPZ GRILLE-SPG GRILLE15 GWE100 GWPANTHER
GWTIGER GWTIGERP H35 HA-GO HELLCAT HELLCAT-V HETZER HOTCHKISSEBR HUMMEL HWK12 I-GOCHI-RO IKV103 IKV65 IKV72
IKV90 INDIEN-PZ IS IS-2-II IS-3-II IS-M IS3 IS4 IS6 IS7 ISU152 ISU2SH JACKSON JAGDP JAGDTIGER JGPZE100 JGPZIV
JPANTHERII K91 KPZ-67 KRANVAGN KV-4F KV-4M KV-90 KV1 KV1S KV3 KV4 LAGO LEO LEOPARD LEOPARD-1 LEOPARD-PT-A
LORRAINE15550 LORRAINE15551 LORRAINE39LAM LOWE LTG LTR LTTB LUCHS LYNX6X6 M103 M24 M2LT M2MEDIUM M3LEE M3ST
M41 M46PATTON M48PATTON M4A3E2 M4A3E8 M4SHERMAN M5ST M6 M8A1 MARDER2 MARDER38 MAUS MAUSCHEN MIIIY MIIY
MITSU-108 MS1 MT25 MVIY MVY NASHORN NAT001 NAT002 NAT003 NAT004 NAT005 NAT006 NAT007 NAT008 NAT009 NAT010
NAT011 NAT012 NAT013 NAT014 NAT016 NAT017 NAT018 NAT019 NAT020 NAT021 NAT022 NAT023 NAT024 NAT025 NAT026
NAT027 NAT028 NAT029 NAT030 NAT031 NAT032 NAT033 NAT034 NAT035 NAT036 NAT037 NAT038 NAT039 NAT040 NAT041
NAT042 NAT043 NAT044 NAT045 NAT046 NAT047 NAT048 NAT049 NAT050 NAT051 NAT052 NAT053 NAT054 NAT055 NAT056
NAT057 NAT058 NAT059 NAT061 NAT062 NAT063 NAT064 NAT065 NAT066 NAT067 NAT068 NAT069 NAT070 NAT071 NAT072
NAT073 NAT074 NAT075 NAT076 NAT077 NAT078 NAT079 NAT080 NAT081 NAT083 NAT084 NAT085 NAT086 NAT088 NAT089
NAT090 NAT091 NAT092 NAT093 NAT094 NAT095 NAT096 NAT097 NAT098 NAT099 NAT100 NAT101 NAT102 NAT103 NAT104
NAT105 NAT106 NAT107 NAT108 NAT109 NAT110 NAT111 NAT112 NAT113 NAT114 O-HO O-I O-NI OBJ-263 OBJ-263-X
OBJ-2684 OBJ-277 OBJ-705 OBJ-705A OBJ140 OBJ212 OBJ257 OBJ261 OBJ261V4 OBJ268 OBJ416 OBJ430 OBJ430II OBJ430U
OBJ704 OBJ715G PANTHER PANTHERII PAWLACK PERSHING PROJETLOUIS PROJETMURAT PVLVV42 PZ-55 PZ-II-J PZ35T PZ38T
PZIC PZII PZIVD PZIVH PZJAG1 PZKPFW-VII PZSFL4C PZSFLIVB R-OTSU RENAULTFT75BS RHMBWT RHMPZW RU251 S35-CA S51
SAU-40 SAV43 SHERIDAN SPIC ST-II STA-1 STA2 STB-1 STEMIL STI STRV1030 STRV103B STRV74 STRVFM21 STRVM38
STRVM40L STRVM42 STRVS1 STUG3B STUG3G STUIG33 STURMPANZER2 STURMTIGER STURMTIGERP SU-100M1 SU-101 SU-122-54
SU100 SU122 SU122A SU14-2 SU152 SU18 SU26 SU5 SU76M SU8 SU85 SU85B SUD15 T-10 T100LT T110E3 T110E4 T110E5
T150 T18 T1C T1HEAVY T20 T25-AT T252 T26 T28-PROTOTYPE T28-US T28_USSR T29 T2MEDIUM T30 T32 T34 T3485
T34HEAVY T37 T40 T43 T44 T46 T49 T50 T54 T54A T54E1 T54L T55A T55AM1 T57HEAVY T62A T67 T69 T71CMCD T71DA T82
T95 TAS TET-100 TIGERI TIGERII TIGERP TL7 TL7OLEN TOLDI1 TOLDI3 TURAN1 TURAN2 TURAN3 TYPE-4-H TYPE-5-H
TYPE-61 TYPE-91 TYPE-95 UDES03 UE-57 V440 VK-3001-D VK-3002-D VK-4502-A VK-4502-B VK-7201-K VK10001P VK2801
VK3001P VK3002M VK3601H VPZ-57 WESPE WOLVERINE WTE100 WTPZ4
$fleet$, E'\n '), '\s+');

create table city_tanks_private.depot_orders (
  ticket uuid primary key, sender uuid not null, recipient uuid not null references auth.users(id) on delete cascade,
  kind text not null, units integer not null, vehicle text references city_tanks_private.depot_catalog,
  sent_at timestamptz not null default clock_timestamp(), received_at timestamptz,
  check ((kind='tank' and units=1 and vehicle is not null) or
    (kind in ('GOLD','SILVER','XP','slot') and vehicle is null and units between 1 and case when kind='slot' then 100 else 1000000 end))
);
create index depot_waiting on city_tanks_private.depot_orders(recipient,sent_at,ticket) where received_at is null;
alter table city_tanks_private.depot_keeper enable row level security;
alter table city_tanks_private.depot_catalog enable row level security;
alter table city_tanks_private.depot_orders enable row level security;
revoke all on city_tanks_private.depot_keeper, city_tanks_private.depot_catalog, city_tanks_private.depot_orders from public, anon, authenticated;

create function city_tanks_private.can_dispatch() returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from city_tanks_private.depot_keeper k join auth.users u on u.id=k.player_id
    where k.player_id=auth.uid() and u.deleted_at is null and u.is_anonymous is false);
$$;
revoke all on function city_tanks_private.can_dispatch() from public, anon, authenticated;

create function public.city_tanks_depot_inbox_v1() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('dispatch',city_tanks_private.can_dispatch(),'items',coalesce((
    select jsonb_agg(to_jsonb(i) order by i.sent_at,i.ticket) from (
      select d.ticket,d.kind,d.units,d.vehicle,d.sent_at from city_tanks_private.depot_orders d
      where d.recipient=auth.uid() and d.received_at is null order by d.sent_at,d.ticket limit 32
    ) i), '[]'::jsonb));
$$;

create function public.city_tanks_depot_roster_v1() returns table(player_id uuid,callsign text)
language plpgsql stable security definer set search_path='' as $$
begin
  if not city_tanks_private.can_dispatch() then raise insufficient_privilege; end if;
  return query select u.id, case when u.email ~ '^[a-z0-9_]{3,24}@players[.]citytanks[.]invalid$'
    then split_part(u.email,'@',1) else 'Танкист-' || left(u.id::text,6) end
    from auth.users u where u.deleted_at is null and u.is_anonymous is false order by 2,1;
end; $$;

create function public.city_tanks_depot_send_v1(ticket uuid, recipient uuid, kind text, units integer, vehicle text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  if not city_tanks_private.can_dispatch() then raise insufficient_privilege; end if;
  if not exists(select 1 from auth.users u where u.id=$2 and u.is_anonymous is false and u.deleted_at is null) then
    raise exception 'unknown recipient' using errcode='22023';
  end if;
  insert into city_tanks_private.depot_orders(ticket,sender,recipient,kind,units,vehicle)
    values ($1,auth.uid(),$2,$3,$4,$5) on conflict on constraint depot_orders_pkey do nothing;
  if not found and not exists (select 1 from city_tanks_private.depot_orders d where d.ticket=$1 and d.sender=auth.uid()
    and d.recipient=$2 and d.kind=$3 and d.units=$4 and d.vehicle is not distinct from $5) then
    raise exception 'ticket mismatch' using errcode='22023';
  end if;
  return true;
end; $$;
revoke all on function public.city_tanks_depot_inbox_v1(), public.city_tanks_depot_roster_v1(), public.city_tanks_depot_send_v1(uuid,uuid,text,integer,text) from public, anon, authenticated;
grant execute on function public.city_tanks_depot_inbox_v1(), public.city_tanks_depot_roster_v1(), public.city_tanks_depot_send_v1(uuid,uuid,text,integer,text) to authenticated;

-- Acknowledge only this save's own tickets, in the SAME transaction as the normal
-- revision-checked inventory write. Older clients omitting receipts cannot reopen orders.
create function city_tanks_private.receive_depot_orders() returns trigger
language plpgsql security definer set search_path='' as $$
declare tickets jsonb := new.progress->'depotReceipts';
begin
  if jsonb_typeof(tickets) is distinct from 'array' then return null; end if;
  if jsonb_array_length(tickets) not between 1 and 32 then return null; end if;
  if tg_op='UPDATE' and old.progress->'depotReceipts'=tickets then return null; end if;
  update city_tanks_private.depot_orders d set received_at=clock_timestamp()
    where d.recipient=new.player_id and d.received_at is null and tickets ? d.ticket::text;
  return null;
end; $$;
revoke all on function city_tanks_private.receive_depot_orders() from public, anon, authenticated;
create trigger depot_delivered after insert or update of progress on public.city_tanks_saves_v1
  for each row execute function city_tanks_private.receive_depot_orders();
