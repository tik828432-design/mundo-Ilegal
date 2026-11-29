-- La Fonda Colombiana RP · migración de seguridad y contenido
-- Ejecutar en Supabase SQL Editor. No borra tablas ni datos existentes.
-- La tabla platform_admins debe contener ya el user_id del administrador principal.

-- Compatibilidad con el estado de publicación usado por la nueva interfaz.
alter table public.organizations add column if not exists status text not null default 'active';

-- Índice único necesario para upsert de app_settings por key.
create unique index if not exists app_settings_key_uidx on public.app_settings(key);

-- Políticas públicas de lectura para el directorio y anuncios activos.
alter table public.organizations enable row level security;
alter table public.announcements enable row level security;
alter table public.app_settings enable row level security;

drop policy if exists "public_read_active_organizations" on public.organizations;
create policy "public_read_active_organizations" on public.organizations
for select to anon, authenticated using (status is distinct from 'inactive');

drop policy if exists "public_read_enabled_announcements" on public.announcements;
create policy "public_read_enabled_announcements" on public.announcements
for select to anon, authenticated using (enabled = true);

drop policy if exists "public_read_public_app_settings" on public.app_settings;
create policy "public_read_public_app_settings" on public.app_settings
for select to anon, authenticated using (key in ('site_name','welcome_title','welcome_text','hero_image','accent'));

-- Solo las cuentas registradas en platform_admins pueden modificar contenido global.
drop policy if exists "platform_admin_manage_organizations" on public.organizations;
create policy "platform_admin_manage_organizations" on public.organizations
for all to authenticated
using (exists(select 1 from public.platform_admins p where p.user_id = auth.uid()))
with check (exists(select 1 from public.platform_admins p where p.user_id = auth.uid()));

drop policy if exists "platform_admin_manage_announcements" on public.announcements;
create policy "platform_admin_manage_announcements" on public.announcements
for all to authenticated
using (exists(select 1 from public.platform_admins p where p.user_id = auth.uid()))
with check (exists(select 1 from public.platform_admins p where p.user_id = auth.uid()));

drop policy if exists "platform_admin_manage_app_settings" on public.app_settings;
create policy "platform_admin_manage_app_settings" on public.app_settings
for all to authenticated
using (exists(select 1 from public.platform_admins p where p.user_id = auth.uid()))
with check (exists(select 1 from public.platform_admins p where p.user_id = auth.uid()));

grant select on public.organizations, public.announcements, public.app_settings to anon, authenticated;
grant insert, update, delete on public.organizations, public.announcements, public.app_settings to authenticated;

-- IMPORTANTE:
-- No se crean aquí políticas abiertas para inventarios, miembros, caletas ni territorios.
-- Esos módulos deben tener reglas por org_id y membresía antes de habilitarse.
