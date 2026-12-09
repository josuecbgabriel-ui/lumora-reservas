// =====================================================================
//  SERVICIO DE RESERVAS
// ---------------------------------------------------------------------
//  Crear, cancelar y vender pasan por funciones SQL (rpc) porque ahí
//  viven las reglas del negocio. Leer usa consultas normales: RLS hace
//  que un cliente solo reciba sus reservas y un admin, todas.
// =====================================================================
import { supabase } from '../supabaseClient.js';
import { normalizarError } from '../utils/errores.js';

// Columnas a pedir. "producto:productos(...)" trae datos de la tabla
// relacionada en la misma consulta (gracias a la llave foránea).
const COLUMNAS = `
  id, cantidad, fecha_cita, estado, creado_en, actualizado_en,
  producto:productos ( id, nombre, linea, tamano, precio, imagen ),
  punto:puntos_encuentro ( id, nombre, descripcion )
`;

/** Convierte la fila de la BD a un objeto cómodo para la interfaz. */
function aReserva(fila) {
  return {
    id: fila.id,
    cantidad: fila.cantidad,
    fecha_cita: fila.fecha_cita,
    estado: fila.estado,
    creado_en: fila.creado_en,
    producto: fila.producto?.nombre ?? 'Producto',
    linea: fila.producto?.linea,
    imagen: fila.producto?.imagen,
    precio: Number(fila.producto?.precio ?? 0),
    total: Number(fila.producto?.precio ?? 0) * fila.cantidad,
    punto: fila.punto?.nombre ?? 'Punto',
    cliente: fila.cliente?.nombre,
    telefono: fila.cliente?.telefono,
    correo: fila.cliente?.correo,
  };
}

/** Marca como expiradas las reservas vencidas (cita + 2 h). */
export async function expirarVencidas() {
  const { error } = await supabase.rpc('expirar_reservas_vencidas');
  if (error) console.warn('[Lumora] No se pudo expirar reservas:', error);
}

export async function crearReserva({ productoId, puntoId, cantidad, fechaCitaISO }) {
  const { data, error } = await supabase.rpc('crear_reserva', {
    p_producto_id: productoId,
    p_punto_id: puntoId,
    p_cantidad: cantidad,
    p_fecha_cita: fechaCitaISO,
  });
  if (error) throw normalizarError(error, 'No pudimos crear la reserva.');
  return data; // id de la nueva reserva
}

export async function misReservas(usuarioId) {
  await expirarVencidas();
  const { data, error } = await supabase
    .from('reservas')
    .select(COLUMNAS)
    .eq('usuario_id', usuarioId)
    .order('fecha_cita', { ascending: false });
  if (error) throw normalizarError(error, 'No pudimos cargar tus reservas.');
  return (data ?? []).map(aReserva);
}

/** Solo administradores: todas las reservas con datos del cliente. */
export async function todasLasReservas() {
  await expirarVencidas();
  const { data, error } = await supabase
    .from('reservas')
    .select(`${COLUMNAS}, cliente:perfiles ( nombre, telefono, correo )`)
    .order('fecha_cita', { ascending: true });
  if (error) throw normalizarError(error, 'No pudimos cargar las reservas.');
  return (data ?? []).map(aReserva);
}

export async function cancelarReserva(id) {
  const { error } = await supabase.rpc('cancelar_reserva', { p_reserva_id: id });
  if (error) throw normalizarError(error, 'No pudimos cancelar la reserva.');
}

export async function marcarVendida(id) {
  const { error } = await supabase.rpc('marcar_vendida', { p_reserva_id: id });
  if (error) throw normalizarError(error, 'No pudimos registrar la venta.');
}
