// =====================================================================
//  SERVICIO DE CATÁLOGO E INVENTARIO
// =====================================================================
import { supabase } from '../supabaseClient.js';
import { normalizarError } from '../utils/errores.js';

/**
 * Productos con stock calculado por la base de datos:
 * { id, linea, tamano, nombre, descripcion, precio, imagen, activo,
 *   stock_total, reservadas, disponibles }
 */
export async function obtenerCatalogo({ incluirInactivos = false } = {}) {
  const { data, error } = await supabase.rpc('obtener_catalogo', {
    p_incluir_inactivos: incluirInactivos,
  });
  if (error) throw normalizarError(error, 'No pudimos cargar el catálogo.');
  return data ?? [];
}

export async function obtenerProducto(id) {
  const catalogo = await obtenerCatalogo();
  return catalogo.find((p) => p.id === Number(id)) ?? null;
}

/** Solo administradores (la BD lo verifica). */
export async function actualizarProducto({ id, stockTotal, precio, activo }) {
  const { error } = await supabase.rpc('actualizar_producto', {
    p_producto_id: id,
    p_stock_total: stockTotal,
    p_precio: precio,
    p_activo: activo,
  });
  if (error) throw normalizarError(error, 'No pudimos guardar el producto.');
}
