// =====================================================================
//  FORMATO DE DATOS PARA MOSTRAR
// =====================================================================
import { REGLAS, WHATSAPP_NUMERO } from '../config.js';

const formatoPrecio = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' });
const formatoFecha = new Intl.DateTimeFormat('es-EC', {
  timeZone: REGLAS.zonaHoraria, weekday: 'long', day: 'numeric', month: 'long',
});
const formatoHora = new Intl.DateTimeFormat('es-EC', {
  timeZone: REGLAS.zonaHoraria, hour: '2-digit', minute: '2-digit', hour12: false,
});
const formatoCorto = new Intl.DateTimeFormat('es-EC', {
  timeZone: REGLAS.zonaHoraria, day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false,
});

export const precio = (valor) => formatoPrecio.format(Number(valor) || 0);

/** "miércoles 9 de diciembre · 10:30" */
export function fechaCita(iso) {
  const d = new Date(iso);
  const fecha = formatoFecha.format(d);
  return `${fecha.charAt(0).toUpperCase()}${fecha.slice(1)} · ${formatoHora.format(d)}`;
}

export const fechaCorta = (iso) => formatoCorto.format(new Date(iso));

export const TEXTO_ESTADO = {
  reservada: 'Reservada',
  vendida: 'Entregada y pagada',
  cancelada: 'Cancelada',
  expirada: 'Expirada',
};

/** Hora límite en la que la reserva expira (cita + margen). */
export function horaDeExpiracion(iso) {
  const d = new Date(new Date(iso).getTime() + REGLAS.horasDeMargenParaExpirar * 3600 * 1000);
  return formatoHora.format(d);
}

/** Enlace de WhatsApp con un mensaje ya escrito. */
export function enlaceWhatsApp(mensaje, numero = WHATSAPP_NUMERO) {
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`;
}

/** Convierte un teléfono local de Ecuador (09...) al formato de WhatsApp. */
export function telefonoInternacional(telefono) {
  const limpio = String(telefono || '').replace(/\D/g, '');
  return limpio.startsWith('0') ? `593${limpio.slice(1)}` : limpio;
}

/** Mensaje que el cliente envía al vendedor para coordinar. */
export function mensajeCoordinacion(reserva) {
  return [
    reserva.cliente ? `Hola Lumora 🌿, soy ${reserva.cliente}.` : 'Hola Lumora 🌿.',
    `Tengo la reserva #${reserva.id}:`,
    `• ${reserva.cantidad} × ${reserva.producto}`,
    `• Punto: ${reserva.punto}`,
    `• Cita: ${fechaCita(reserva.fecha_cita)}`,
    `• Total a pagar en persona: ${precio(reserva.total)}`,
  ].join('\n');
}
