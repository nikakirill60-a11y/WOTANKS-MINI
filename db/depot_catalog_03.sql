-- 1.6: extend the existing vehicle allowlist for ranked rosters and depot orders.
-- Metadata only; no player saves, grants, orders or ranking counters are changed.
insert into city_tanks_private.depot_catalog (vehicle)
select prefix || '-' || lpad(n::text, 3, '0')
from (values ('B25', 25), ('GB', 55), ('GBS', 19)) as series(prefix, total)
cross join lateral generate_series(1, total) as seq(n)
union all select id from (values ('CSABA'), ('NIMROD'), ('ZRINYI2'), ('TAS44')) as hungary(id)
on conflict (vehicle) do nothing;
