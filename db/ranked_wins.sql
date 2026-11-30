-- Apply once, atomically, after standings, platoons and depot_catalog_02 (1.5.1).
set local lock_timeout = '5s';
alter table public.city_tanks_saves_v1 add column confirmed_wins bigint not null default 0 check (confirmed_wins between 0 and 9007199254740991);
-- Keep exactly the score the old standings displayed, without advancing save revisions.
update public.city_tanks_saves_v1 set confirmed_wins=trunc((progress->>'lifetimeWins')::numeric)::bigint
where jsonb_typeof(progress->'lifetimeWins')='number' and progress->'lifetimeWins' between '1'::jsonb and '9007199254740991'::jsonb;
revoke insert,update on public.city_tanks_saves_v1 from public,anon,authenticated;
grant insert(player_id,revision,progress),update(revision,progress) on public.city_tanks_saves_v1 to authenticated;
create function city_tanks_private.mirror_wins() returns trigger language plpgsql set search_path='' as $$
begin
  if new.progress ? 'lifetimeWins' or new.confirmed_wins<>0 then
    new.progress:=jsonb_set(new.progress,'{lifetimeWins}',to_jsonb(new.confirmed_wins));
  end if;
  return new;
end; $$;
revoke all on function city_tanks_private.mirror_wins() from public,anon,authenticated;
create trigger mirror_wins before insert or update on public.city_tanks_saves_v1 for each row execute function city_tanks_private.mirror_wins();
do $$ declare ddl text:=pg_get_functiondef('public.city_tanks_standings_v1()'::regprocedure); begin
  if strpos(ddl,$old$s.progress->'lifetimeWins' as wins$old$)=0 then raise exception 'Unexpected standings definition'; end if;
  execute replace(ddl,$old$s.progress->'lifetimeWins' as wins$old$,'to_jsonb(s.confirmed_wins) as wins');
end; $$;

create table city_tanks_private.ranked_sorties (
  pilot uuid primary key references auth.users(id) on delete cascade, ticket uuid not null unique default gen_random_uuid(),
  opened timestamptz not null default clock_timestamp(), sector text not null, teams jsonb not null, first_wreck int
);
create table city_tanks_private.win_receipts (
  pilot uuid not null references auth.users(id) on delete cascade, battle uuid not null, kind text not null check(kind in ('solo','platoon')),
  team_size int not null check(team_size in (7,10,15)), earned timestamptz not null default clock_timestamp(), primary key(pilot,battle)
);
alter table city_tanks_private.ranked_sorties enable row level security;
alter table city_tanks_private.win_receipts enable row level security;
revoke all on city_tanks_private.ranked_sorties,city_tanks_private.win_receipts from public,anon,authenticated;
create function city_tanks_private.ranked_player(who uuid) returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from auth.users where id=who and is_anonymous is false and deleted_at is null and (banned_until is null or banned_until<=now()));
$$;
create function city_tanks_private.credit_victory(who uuid, ticket uuid, kind text, n int) returns void language plpgsql set search_path='' as $$
begin
  insert into city_tanks_private.win_receipts(pilot,battle,kind,team_size) values(who,ticket,kind,n) on conflict do nothing;
  if found then
    insert into public.city_tanks_saves_v1 as s(player_id,revision,progress,confirmed_wins) values(who,1,'{}',1)
      on conflict(player_id) do update set confirmed_wins=least(s.confirmed_wins+1,9007199254740991);
  end if;
end; $$;
revoke all on function city_tanks_private.ranked_player(uuid),city_tanks_private.credit_victory(uuid,uuid,text,int) from public,anon,authenticated;

create function public.city_tanks_ranked_start_v1(sector text, teams jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); n int; id uuid;
begin
  if not city_tanks_private.ranked_player(who) then raise insufficient_privilege; end if;
  if sector is null or sector not in ('city','port','field','desert','quarry','frost','burgstadt','cape','sawmill','airfield') or octet_length(teams::text)>2048 or jsonb_typeof(teams) is distinct from 'array' then return null; end if;
  if jsonb_array_length(teams)<>2 or jsonb_typeof(teams->0) is distinct from 'array' or jsonb_typeof(teams->1) is distinct from 'array' then return null; end if;
  n:=jsonb_array_length(teams->0);
  if n not in (7,10,15) or jsonb_array_length(teams->1)<>n or exists(select 1 from jsonb_array_elements((teams->0)||(teams->1)) v where not exists(select 1 from city_tanks_private.depot_catalog c where to_jsonb(c.vehicle)=v)) then return null; end if;
  if not exists(select 1 from public.city_tanks_saves_v1 s where s.player_id=who and coalesce(s.progress->'owned','["MS1"]') ? (teams#>>'{0,0}')) then return null; end if;
  if exists(select 1 from city_tanks_private.platoon_seats m join city_tanks_private.platoons r on r.id=m.room where m.uid=who and r.phase in ('loading','live') and r.expires>now()) then return null; end if;
  insert into city_tanks_private.ranked_sorties(pilot,sector,teams) values(who,sector,teams) on conflict(pilot) do update
    set ticket=excluded.ticket,opened=excluded.opened,sector=excluded.sector,teams=excluded.teams,first_wreck=null returning ticket into id;
  return id;
end; $$;
create function public.city_tanks_ranked_report_v1(ticket uuid, action text, evidence jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); s city_tanks_private.ranked_sorties; slot int; ok boolean:=false; tally bigint;
begin
  if not city_tanks_private.ranked_player(who) then raise insufficient_privilege; end if;
  if ticket is null or action is null or action not in ('contact','finish','cancel') or octet_length(evidence::text)>2048 then return '{"status":"invalid"}'; end if;
  select * into s from city_tanks_private.ranked_sorties r where r.pilot=who and r.ticket=$1 for update;
  if s.ticket is null then
    if action<>'finish' or not exists(select 1 from city_tanks_private.win_receipts w where w.pilot=who and w.battle=$1 and w.kind='solo') then return '{"status":"closed"}'; end if;
    ok:=true;
  elsif action='contact' and s.opened>now()-interval '24 hours' then
    if coalesce(evidence->>'slot','') !~ '^[0-9]{1,2}$' then return '{"status":"invalid"}'; end if;
    slot:=(evidence->>'slot')::int;
    if slot>=jsonb_array_length(s.teams->1) or evidence->'tank' is distinct from (s.teams->1->slot) then return '{"status":"invalid"}'; end if;
    update city_tanks_private.ranked_sorties set first_wreck=coalesce(first_wreck,slot) where pilot=who;
    return '{"status":"observed"}';
  else
    if action='finish' and s.opened between now()-interval '24 hours' and now()-interval '5 seconds' and s.first_wreck is not null
      and evidence->'survivor'=s.teams->0->0 and evidence->'wrecks'=s.teams->1 then
      perform city_tanks_private.credit_victory(who,s.ticket,'solo',jsonb_array_length(s.teams->1)); ok:=true;
    end if;
    delete from city_tanks_private.ranked_sorties where pilot=who;
  end if;
  if not ok then return '{"status":"closed"}'; end if;
  select confirmed_wins into tally from public.city_tanks_saves_v1 where player_id=who;
  return jsonb_build_object('status','credited','wins',tally);
end; $$;
revoke all on function public.city_tanks_ranked_start_v1(text,jsonb),public.city_tanks_ranked_report_v1(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.city_tanks_ranked_start_v1(text,jsonb),public.city_tanks_ranked_report_v1(uuid,text,jsonb) to authenticated;

-- The existing platoon RPC already authenticates the commander, seats, load barrier and result.
create function city_tanks_private.score_platoon() returns trigger language plpgsql security definer set search_path='' as $$
declare who uuid;
begin
  if old.phase='loading' and new.phase='live' then
    delete from city_tanks_private.ranked_sorties r using city_tanks_private.platoon_seats m where m.room=new.id and r.pilot=m.uid;
  elsif old.phase='live' and new.phase='done' and new.result->'won'='true'::jsonb then
    for who in select m.uid from city_tanks_private.platoon_seats m where m.room=new.id and m.loaded and city_tanks_private.ranked_player(m.uid) order by m.uid loop
      perform city_tanks_private.credit_victory(who,new.id,'platoon',7);
    end loop;
  end if;
  return new;
end; $$;
revoke all on function city_tanks_private.score_platoon() from public,anon,authenticated;
create trigger score_platoon after update of phase on city_tanks_private.platoons for each row execute function city_tanks_private.score_platoon();
notify pgrst,'reload schema';
