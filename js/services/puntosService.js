// =====================================================================
//  SERVICIO DE PUNTOS DE ENCUENTRO
// =====================================================================
import { supabase } from '../supabaseClient.js';
import { normalizarError } from '../utils/errores.js';

export async function listarPuntos({ soloActivos = true } = {}) {
  let consulta = supabase
    .from('puntos_encuentro')
    .select('id, nombre, descripcion, activo')
    .order('id');
  if (soloActivos) consulta = consulta.eq('activo', true);

  const { data, error } = await consulta;
  if (error) throw normalizarError(error, 'No pudimos cargar los puntos de encuentro.');
  return data ?? [];
}

/** Solo administradores (lo garantiza RLS en la BD). */
export async function crearPunto({ nombre, descripcion }) {
  const { error } = await supabase
    .from('puntos_encuentro')
    .insert({ nombre: nombre.trim(), descripcion: (descripcion || '').trim() });
  if (error) {
    if (error.code === '23505') throw new Error('Ya existe un punto con ese nombre.');
    throw normalizarError(error, 'No pudimos crear el punto.');
  }
}

export async function cambiarEstadoPunto(id, activo) {
  const { error } = await supabase.from('puntos_encuentro').update({ activo }).eq('id', id);
  if (error) throw normalizarError(error, 'No pudimos actualizar el punto.');
}
