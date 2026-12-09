-- =====================================================================
--  LUMORA · Esquema de base de datos (Supabase / PostgreSQL)
-- ---------------------------------------------------------------------
--  Cómo usarlo: Supabase → SQL Editor → New query → pega TODO este
--  archivo → Run.
--
--  ATENCIÓN: la sección 0 BORRA las tablas de Lumora si ya existen,
--  para que puedas volver a ejecutar el archivo si algo falla.
--  Úsalo solo al crear el proyecto (no cuando ya haya reservas reales).
-- =====================================================================


-- =====================================================================
-- 0. LIMPIEZA (permite re-ejecutar el archivo)
-- =====================================================================
drop trigger if exists al_crear_usuario on auth.users;
drop table if exists public.reservas          cascade;
drop table if exists public.productos         cascade;
drop table if exists public.puntos_encuentro  cascade;
drop table if exists public.perfiles          cascade;


-- =====================================================================
-- 1. TABLAS
-- =====================================================================

-- Perfil público de cada usuario. Supabase guarda el correo y la
-- contraseña (cifrada) en auth.users; aquí guardamos los datos del
-- negocio y el ROL. La fila se crea sola con un trigger (sección 4).
create table public.perfiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  nombre     text not null check (char_length(trim(nombre)) between 2 and 80),
  correo     text not null,
  telefono   text not null check (telefono ~ '^0[0-9]{9}$'),
  rol        text not null default 'cliente' check (rol in ('cliente', 'admin')),
  creado_en  timestamptz not null default now()
);

-- Catálogo. stock_total = unidades físicas que aún tenemos (no vendidas).
-- Las DISPONIBLES no se guardan: se calculan (stock_total - reservadas),
-- así nunca pueden quedar desincronizadas.
create table public.productos (
  id           serial primary key,
  linea        text not null check (linea in ('Body', 'Home')),
  tamano       text not null check (tamano in ('Pequeña', 'Estándar')),
  nombre       text not null,
  descripcion  text not null default '',
  precio       numeric(6, 2) not null check (precio >= 0),
  stock_total  integer not null default 0 check (stock_total >= 0),
  imagen       text not null default '',
  activo       boolean not null default true,
  unique (linea, tamano)
);

-- Lugares fijos de la universidad donde se hace la entrega y el pago.
create table public.puntos_encuentro (
  id           serial primary key,
  nombre       text not null unique check (char_length(trim(nombre)) between 2 and 60),
  descripcion  text not null default '',
  activo       boolean not null default true
);

-- Reservas: unen un usuario, un producto y un punto de encuentro.
create table public.reservas (
  id              bigint generated always as identity primary key,
  usuario_id      uuid    not null references public.perfiles (id) on delete cascade,
  producto_id     integer not null references public.productos (id),
  punto_id        integer not null references public.puntos_encuentro (id),
  cantidad        integer not null check (cantidad between 1 and 3),
  fecha_cita      timestamptz not null,
  estado          text not null default 'reservada'
                  check (estado in ('reservada', 'vendida', 'cancelada', 'expirada')),
  creado_en       timestamptz not null default now(),
  actualizado_en  timestamptz not null default now()
);

create index reservas_activas_por_producto on public.reservas (producto_id) where estado = 'reservada';
create index reservas_por_usuario          on public.reservas (usuario_id);


-- =====================================================================
-- 2. FUNCIONES AUXILIARES
-- =====================================================================
-- "security definer" = la función se ejecuta con permisos del dueño
-- (no del usuario). "set search_path = ''" evita que alguien engañe a
-- la función con tablas falsas: por eso todo va con prefijo public.

-- ¿El usuario que hace la petición es administrador?
create or replace function public.es_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.perfiles
    where id = auth.uid() and rol = 'admin'
  );
$$;

-- Regla de expiración: una reserva vence 2 horas después de la hora de
-- la cita si nadie la marcó como vendida. Esta función actualiza su
-- estado; se llama antes de cada operación importante.
create or replace function public.expirar_reservas_vencidas()
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_cantidad integer;
begin
  update public.reservas
     set estado = 'expirada', actualizado_en = now()
   where estado = 'reservada'
     and fecha_cita + interval '2 hours' <= now();
  get diagnostics v_cantidad = row_count;
  return v_cantidad;
end;
$$;


-- =====================================================================
-- 3. LÓGICA DEL NEGOCIO (las reglas viven aquí, no en el navegador)
-- =====================================================================

-- Catálogo con stock calculado. Público (también sin iniciar sesión).
-- Solo devuelve cantidades, nunca datos de clientes.
create or replace function public.obtener_catalogo(p_incluir_inactivos boolean default false)
returns table (
  id integer, linea text, tamano text, nombre text, descripcion text,
  precio numeric, imagen text, activo boolean,
  stock_total integer, reservadas integer, disponibles integer
)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.linea, p.tamano, p.nombre, p.descripcion,
         p.precio, p.imagen, p.activo, p.stock_total,
         coalesce(r.reservadas, 0)::integer,
         greatest(p.stock_total - coalesce(r.reservadas, 0), 0)::integer
    from public.productos p
    left join lateral (
      select sum(x.cantidad) as reservadas
        from public.reservas x
       where x.producto_id = p.id
         and x.estado = 'reservada'
         and x.fecha_cita + interval '2 hours' > now()   -- ignora las ya vencidas
    ) r on true
   where p.activo or (p_incluir_inactivos and public.es_admin())
   order by p.linea, p.precio;
$$;


-- Crear una reserva. Aplica TODAS las reglas:
--   · usuario autenticado        · cantidad 1–3
--   · punto de encuentro activo  · cita hoy o en los 2 días hábiles siguientes,
--                                  L–V, 9:00–17:00, franjas de 30 min
--   · máximo 3 reservas activas  · no reservar más de lo disponible
create or replace function public.crear_reserva(
  p_producto_id integer,
  p_punto_id    integer,
  p_cantidad    integer,
  p_fecha_cita  timestamptz
)
returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid         uuid := auth.uid();
  v_local       timestamp;
  v_hoy         date;
  v_limite      date;
  v_habiles     integer := 0;
  v_stock       integer;
  v_reservadas  integer;
  v_activas     integer;
  v_id          bigint;
begin
  if v_uid is null then
    raise exception 'Debes iniciar sesión para reservar.';
  end if;

  if p_cantidad is null or p_cantidad < 1 or p_cantidad > 3 then
    raise exception 'La cantidad debe estar entre 1 y 3 unidades.';
  end if;

  if not exists (select 1 from public.puntos_encuentro where id = p_punto_id and activo) then
    raise exception 'El punto de encuentro elegido no es válido.';
  end if;

  -- Validación de la fecha (en hora de Ecuador)
  if p_fecha_cita is null or p_fecha_cita < now() + interval '15 minutes' then
    raise exception 'La cita debe ser al menos 15 minutos en el futuro.';
  end if;
  v_local := p_fecha_cita at time zone 'America/Guayaquil';
  if extract(isodow from v_local) > 5 then
    raise exception 'Solo atendemos de lunes a viernes.';
  end if;

  -- Ventana: hoy o los próximos 2 días hábiles (≈ 48 h hábiles).
  -- Contamos días hábiles para que el fin de semana no bloquee reservas.
  v_hoy    := (now() at time zone 'America/Guayaquil')::date;
  v_limite := v_hoy;
  while v_habiles < 2 loop
    v_limite := v_limite + 1;
    if extract(isodow from v_limite) <= 5 then
      v_habiles := v_habiles + 1;
    end if;
  end loop;
  if v_local::date > v_limite then
    raise exception 'La cita debe ser hoy o en los próximos 2 días hábiles.';
  end if;
  if v_local::time < time '09:00' or v_local::time > time '16:30' then
    raise exception 'El horario de entrega es de 9:00 a 17:00.';
  end if;
  if extract(minute from v_local) not in (0, 30) or extract(second from v_local) <> 0 then
    raise exception 'Elige una de las franjas de 30 minutos disponibles.';
  end if;

  perform public.expirar_reservas_vencidas();

  -- Bloqueamos el perfil y el producto ("for update") para que dos
  -- peticiones simultáneas no puedan saltarse los límites.
  perform 1 from public.perfiles where id = v_uid for update;
  if not found then
    raise exception 'No encontramos tu perfil. Cierra sesión e inicia de nuevo.';
  end if;

  select stock_total into v_stock
    from public.productos
   where id = p_producto_id and activo
     for update;
  if not found then
    raise exception 'El producto no existe o no está a la venta.';
  end if;

  select count(*) into v_activas
    from public.reservas
   where usuario_id = v_uid and estado = 'reservada';
  if v_activas >= 3 then
    raise exception 'Ya tienes 3 reservas activas. Completa o cancela una antes de hacer otra.';
  end if;

  select coalesce(sum(cantidad), 0) into v_reservadas
    from public.reservas
   where producto_id = p_producto_id and estado = 'reservada';

  if p_cantidad > v_stock - v_reservadas then
    raise exception 'Solo quedan % unidad(es) disponibles de este producto.',
      greatest(v_stock - v_reservadas, 0);
  end if;

  insert into public.reservas (usuario_id, producto_id, punto_id, cantidad, fecha_cita)
  values (v_uid, p_producto_id, p_punto_id, p_cantidad, p_fecha_cita)
  returning id into v_id;

  return v_id;
end;
$$;


-- Cancelar: el dueño de la reserva o un administrador.
create or replace function public.cancelar_reserva(p_reserva_id bigint)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_reserva public.reservas%rowtype;
begin
  perform public.expirar_reservas_vencidas();

  select * into v_reserva from public.reservas where id = p_reserva_id for update;
  if not found then
    raise exception 'La reserva no existe.';
  end if;

  if v_reserva.usuario_id <> auth.uid() and not public.es_admin() then
    raise exception 'No tienes permiso para cancelar esta reserva.';
  end if;

  if v_reserva.estado <> 'reservada' then
    raise exception 'No se puede cancelar: la reserva ya está %.', v_reserva.estado;
  end if;

  update public.reservas
     set estado = 'cancelada', actualizado_en = now()
   where id = p_reserva_id;
end;
$$;


-- Marcar como vendida (pago y entrega en persona). Solo administradores.
-- Aquí es donde el stock baja de forma DEFINITIVA.
create or replace function public.marcar_vendida(p_reserva_id bigint)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_reserva public.reservas%rowtype;
  v_stock   integer;
begin
  if not public.es_admin() then
    raise exception 'Solo un administrador puede registrar ventas.';
  end if;

  perform public.expirar_reservas_vencidas();

  select * into v_reserva from public.reservas where id = p_reserva_id for update;
  if not found then
    raise exception 'La reserva no existe.';
  end if;
  if v_reserva.estado <> 'reservada' then
    raise exception 'No se puede marcar como vendida: la reserva está %.', v_reserva.estado;
  end if;

  select stock_total into v_stock from public.productos where id = v_reserva.producto_id for update;
  if v_stock < v_reserva.cantidad then
    raise exception 'El stock registrado (%) es menor que la cantidad reservada.', v_stock;
  end if;

  update public.productos
     set stock_total = stock_total - v_reserva.cantidad
   where id = v_reserva.producto_id;

  update public.reservas
     set estado = 'vendida', actualizado_en = now()
   where id = p_reserva_id;
end;
$$;


-- Editar un producto (stock, precio, activo). Solo administradores.
-- No permite dejar menos stock que las unidades ya reservadas.
create or replace function public.actualizar_producto(
  p_producto_id integer,
  p_stock_total integer,
  p_precio      numeric,
  p_activo      boolean
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_reservadas integer;
begin
  if not public.es_admin() then
    raise exception 'Solo un administrador puede modificar el inventario.';
  end if;
  if p_stock_total is null or p_stock_total < 0 or p_stock_total > 10000 then
    raise exception 'El stock debe ser un número entre 0 y 10000.';
  end if;
  if p_precio is null or p_precio < 0 or p_precio > 1000 then
    raise exception 'El precio debe estar entre 0 y 1000.';
  end if;

  perform public.expirar_reservas_vencidas();
  perform 1 from public.productos where id = p_producto_id for update;
  if not found then
    raise exception 'El producto no existe.';
  end if;

  select coalesce(sum(cantidad), 0) into v_reservadas
    from public.reservas
   where producto_id = p_producto_id and estado = 'reservada';

  if p_stock_total < v_reservadas then
    raise exception 'No puedes dejar el stock en % porque hay % unidad(es) reservadas.',
      p_stock_total, v_reservadas;
  end if;

  update public.productos
     set stock_total = p_stock_total,
         precio      = round(p_precio, 2),
         activo      = coalesce(p_activo, true)
   where id = p_producto_id;
end;
$$;


-- =====================================================================
-- 4. CREAR EL PERFIL AUTOMÁTICAMENTE AL REGISTRARSE
-- =====================================================================
-- El formulario de registro envía nombre y teléfono como "metadata".
-- El rol SIEMPRE empieza como 'cliente': nadie puede hacerse admin solo.
create or replace function public.crear_perfil_nuevo_usuario()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.perfiles (id, nombre, correo, telefono)
  values (
    new.id,
    trim(coalesce(new.raw_user_meta_data ->> 'nombre', '')),
    new.email,
    trim(coalesce(new.raw_user_meta_data ->> 'telefono', ''))
  );
  return new;
end;
$$;

create trigger al_crear_usuario
  after insert on auth.users
  for each row execute function public.crear_perfil_nuevo_usuario();


-- =====================================================================
-- 5. SEGURIDAD: ROW LEVEL SECURITY (RLS) Y PERMISOS
-- =====================================================================
-- Con RLS activado, una tabla NO devuelve ni modifica nada salvo lo que
-- permitan las políticas. Los clientes no pueden escribir directamente
-- en ninguna tabla: todo cambio pasa por las funciones de la sección 3.

alter table public.perfiles          enable row level security;
alter table public.productos         enable row level security;
alter table public.puntos_encuentro  enable row level security;
alter table public.reservas          enable row level security;

create policy "perfiles: ver el propio o ser admin"
  on public.perfiles for select to authenticated
  using (id = (select auth.uid()) or public.es_admin());

create policy "productos: lectura pública"
  on public.productos for select to anon, authenticated
  using (true);

create policy "puntos: lectura pública"
  on public.puntos_encuentro for select to anon, authenticated
  using (true);

create policy "puntos: admin crea"
  on public.puntos_encuentro for insert to authenticated
  with check (public.es_admin());

create policy "puntos: admin edita"
  on public.puntos_encuentro for update to authenticated
  using (public.es_admin()) with check (public.es_admin());

create policy "reservas: ver las propias o ser admin"
  on public.reservas for select to authenticated
  using (usuario_id = (select auth.uid()) or public.es_admin());

-- Permisos de tabla (defensa en profundidad: aunque falle una política,
-- el rol ni siquiera tiene el permiso de escribir).
revoke all on public.perfiles, public.productos, public.puntos_encuentro, public.reservas
  from anon, authenticated;

grant select on public.productos, public.puntos_encuentro to anon, authenticated;
grant select on public.perfiles, public.reservas           to authenticated;
grant insert, update on public.puntos_encuentro            to authenticated;
grant usage on sequence public.puntos_encuentro_id_seq      to authenticated;

-- Permisos de funciones: por defecto cualquiera podría llamarlas.
revoke execute on function
  public.es_admin(),
  public.expirar_reservas_vencidas(),
  public.obtener_catalogo(boolean),
  public.crear_reserva(integer, integer, integer, timestamptz),
  public.cancelar_reserva(bigint),
  public.marcar_vendida(bigint),
  public.actualizar_producto(integer, integer, numeric, boolean),
  public.crear_perfil_nuevo_usuario()
  from public, anon, authenticated;

grant execute on function public.obtener_catalogo(boolean) to anon, authenticated;
grant execute on function
  public.es_admin(),
  public.expirar_reservas_vencidas(),
  public.crear_reserva(integer, integer, integer, timestamptz),
  public.cancelar_reserva(bigint),
  public.marcar_vendida(bigint),
  public.actualizar_producto(integer, integer, numeric, boolean)
  to authenticated;


-- =====================================================================
-- 6. DATOS INICIALES
-- =====================================================================
-- Stock de 15 unidades por producto = VALOR DE EJEMPLO (el de su
-- presentación). Cámbienlo desde el panel de administración por el
-- inventario real antes de compartir la página.
insert into public.productos (linea, tamano, nombre, descripcion, precio, stock_total, imagen) values
  ('Body', 'Pequeña',  'Esponja Body pequeña',
   'Formato compacto y suave para exfoliar rostro, manos y zonas delicadas.',          2.00, 15, 'img/body-pequena.svg'),
  ('Body', 'Estándar', 'Esponja Body estándar',
   'Tamaño completo para exfoliar todo el cuerpo durante la ducha.',                   3.50, 15, 'img/body-estandar.svg'),
  ('Home', 'Pequeña',  'Esponja Home pequeña',
   'Ideal para tazas, vasos y rincones difíciles de la cocina.',                      2.00, 15, 'img/home-pequena.svg'),
  ('Home', 'Estándar', 'Esponja Home estándar',
   'Resistente y de secado rápido para platos, ollas y superficies.',                 3.50, 15, 'img/home-estandar.svg');

insert into public.puntos_encuentro (nombre, descripcion) values
  ('Biblioteca',         'En el ingreso de la biblioteca.'),
  ('Bar',                'Junto al bar del campus.'),
  ('Bloque C',           'En la planta baja del Bloque C.'),
  ('Entrada principal',  'En la entrada principal de la universidad.');
