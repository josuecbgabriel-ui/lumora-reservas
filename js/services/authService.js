// =====================================================================
//  SERVICIO DE AUTENTICACIÓN
// ---------------------------------------------------------------------
//  Capa de acceso a datos: las páginas NUNCA hablan directo con
//  Supabase; llaman a estas funciones. Si mañana cambiamos de proveedor,
//  solo se reescribe esta carpeta "services".
// =====================================================================
import { supabase } from '../supabaseClient.js';
import { normalizarError } from '../utils/errores.js';
import { limpiarTelefono } from '../utils/validaciones.js';

let perfilEnMemoria = null; // evita pedir el perfil varias veces por página

export async function registrar({ nombre, correo, telefono, password }) {
  const { data, error } = await supabase.auth.signUp({
    email: correo.trim().toLowerCase(),
    password,
    // Estos datos llegan al trigger de la BD, que crea el perfil.
    options: { data: { nombre: nombre.trim(), telefono: limpiarTelefono(telefono) } },
  });
  if (error) throw normalizarError(error, 'No pudimos crear tu cuenta.');
  // Si Supabase pide confirmar el correo, no habrá sesión todavía.
  return { requiereConfirmacion: !data.session };
}

export async function iniciarSesion({ correo, password }) {
  const { error } = await supabase.auth.signInWithPassword({
    email: correo.trim().toLowerCase(),
    password,
  });
  if (error) throw normalizarError(error, 'No pudimos iniciar sesión.');
  perfilEnMemoria = null;
}

export async function cerrarSesion() {
  perfilEnMemoria = null;
  const { error } = await supabase.auth.signOut();
  if (error) throw normalizarError(error);
}

export async function obtenerSesion() {
  const { data } = await supabase.auth.getSession();
  return data.session;
}

/** Perfil del usuario actual (nombre, teléfono, rol) o null. */
export async function obtenerPerfil() {
  if (perfilEnMemoria) return perfilEnMemoria;
  const sesion = await obtenerSesion();
  if (!sesion) return null;

  const { data, error } = await supabase
    .from('perfiles')
    .select('id, nombre, correo, telefono, rol')
    .eq('id', sesion.user.id)
    .maybeSingle();
  if (error) throw normalizarError(error, 'No pudimos cargar tu perfil.');
  perfilEnMemoria = data;
  return data;
}
