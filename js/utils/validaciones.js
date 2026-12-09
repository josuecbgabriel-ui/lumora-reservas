// =====================================================================
//  VALIDACIONES DEL LADO DEL CLIENTE
// ---------------------------------------------------------------------
//  Dan respuesta inmediata al usuario. NO son la seguridad real: la base
//  de datos vuelve a validar todo (cualquiera podría saltarse el
//  navegador). Cada función devuelve '' si es válido o el mensaje de error.
// =====================================================================
import { REGLAS } from '../config.js';

export function validarNombre(valor) {
  const v = (valor || '').trim();
  if (v.length < 2) return 'Escribe tu nombre (mínimo 2 letras).';
  if (v.length > 80) return 'El nombre es demasiado largo (máximo 80).';
  return '';
}

export function validarCorreo(valor) {
  const v = (valor || '').trim();
  if (!v) return 'Escribe tu correo.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return 'El correo no tiene un formato válido.';
  return '';
}

export function validarTelefono(valor) {
  const v = (valor || '').replace(/[\s-]/g, '');
  if (!/^0\d{9}$/.test(v)) return 'Usa un número de 10 dígitos que empiece con 0 (ej. 0991234567).';
  return '';
}

export function validarPassword(valor) {
  if ((valor || '').length < 8) return 'La contraseña debe tener al menos 8 caracteres.';
  return '';
}

export function validarConfirmacion(password, confirmacion) {
  if (password !== confirmacion) return 'Las contraseñas no coinciden.';
  return '';
}

export function validarCantidad(cantidad, disponibles) {
  const n = Number(cantidad);
  const maximo = Math.min(REGLAS.maxCantidadPorReserva, disponibles);
  if (!Number.isInteger(n) || n < 1) return 'La cantidad mínima es 1.';
  if (n > maximo) return `Puedes reservar como máximo ${maximo} unidad(es).`;
  return '';
}

/** Limpia el teléfono para guardarlo siempre igual: solo dígitos. */
export function limpiarTelefono(valor) {
  return (valor || '').replace(/[\s-]/g, '');
}
