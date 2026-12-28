-- Sync default company_settings.primary_color with prototype-so-jd-reethau.figcraft (#007643)
update public.company_settings
set primary_color = '#007643'
where id = 1
  and primary_color = '#1B7A4A';
