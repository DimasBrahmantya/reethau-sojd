-- Phase 2: Default seed data (Direksi department & company_settings row)
-- Primary color #1B7A4A is a temporary placeholder token until official brand hex is confirmed.

insert into public.departments (name, description)
values ('Direksi', 'Jajaran Direksi PT Reethau Cipta Energi')
on conflict ((lower(trim(name)))) do nothing;

insert into public.company_settings (
  id,
  company_name,
  address,
  logo_path,
  primary_color,
  prepared_by,
  reviewed_by,
  approved_by
)
values (
  1,
  'PT Reethau Cipta Energi',
  'Jl. Darmawangsa Raya No. 8, Kebayoran Baru, Jakarta Selatan 12160',
  null,
  '#1B7A4A',
  null,
  null,
  null
)
on conflict (id) do nothing;
