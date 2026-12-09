-- =====================================================================
--  LUMORA · Convertir usuarios en ADMINISTRADORES
-- ---------------------------------------------------------------------
--  1. Cada uno de los 6 administradores se REGISTRA primero en la página
--     como cualquier cliente.
--  2. Luego, el dueño del proyecto ejecuta esto en:
--     Supabase → SQL Editor → New query → Run
--  3. Reemplaza los correos de ejemplo por los reales.
--
--  Por qué así: el rol nunca se puede elegir desde la página web, solo
--  desde aquí (donde únicamente entra el dueño del proyecto).
-- =====================================================================

update public.perfiles
   set rol = 'admin'
 where lower(correo) in (
   lower('admin1@ejemplo.com'),
   lower('admin2@ejemplo.com'),
   lower('admin3@ejemplo.com'),
   lower('admin4@ejemplo.com'),
   lower('admin5@ejemplo.com'),
   lower('admin6@ejemplo.com')
 );

-- Comprobar quién es administrador:
select nombre, correo, rol from public.perfiles order by rol, nombre;
