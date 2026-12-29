-- Update default company_settings.primary_color to Hijau Zamrud (#007941)
update public.company_settings
set primary_color = '#007941'
where id = 1
  and upper(coalesce(primary_color, '')) in ('', '#1B7A4A', '#007643');
