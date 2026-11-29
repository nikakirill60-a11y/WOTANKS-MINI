-- Incremental catalogue entry. Does not grant a vehicle or change any account privileges.
insert into city_tanks_private.depot_catalog(vehicle) values ('KV13_PT') on conflict (vehicle) do nothing;
