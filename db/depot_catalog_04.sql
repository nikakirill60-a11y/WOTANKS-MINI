-- 1.7: Polish research tree, PL-001 … PL-028. Metadata only; no player saves, grants, orders or counters change.
insert into city_tanks_private.depot_catalog (vehicle)
select id from (values
  ('PL-001'),
  ('PL-002'),
  ('PL-003'),
  ('PL-004'),
  ('PL-005'),
  ('PL-006'),
  ('PL-007'),
  ('PL-008'),
  ('PL-009'),
  ('PL-010'),
  ('PL-011'),
  ('PL-012'),
  ('PL-013'),
  ('PL-014'),
  ('PL-015'),
  ('PL-016'),
  ('PL-017'),
  ('PL-018'),
  ('PL-019'),
  ('PL-020'),
  ('PL-021'),
  ('PL-022'),
  ('PL-023'),
  ('PL-024'),
  ('PL-025'),
  ('PL-026'),
  ('PL-027'),
  ('PL-028')
) as polish(id)
on conflict (vehicle) do nothing;
