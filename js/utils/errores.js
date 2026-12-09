// =====================================================================
//  MANEJO CENTRALIZADO DE ERRORES
// ---------------------------------------------------------------------
//  Todos los servicios pasan sus errores por aquí. Así el usuario ve
//  mensajes claros en español y el detalle técnico queda en la consola.
// =====================================================================

// Traducciones de mensajes técnicos conocidos de Supabase.
const TRADUCCIONES = [
  [/invalid login credentials/i,            'Correo o contraseña incorrectos.'],
  [/email not confirmed/i,                  'Debes confirmar tu correo antes de ingresar. Revisa tu bandeja de entrada.'],
  [/user already registered|already been registered/i, 'Ya existe una cuenta con ese correo. Intenta ingresar.'],
  [/password should be at least/i,          'La contraseña debe tener al menos 8 caracteres.'],
  [/unable to validate email|invalid email/i, 'El correo no tiene un formato válido.'],
  [/rate limit|too many requests/i,         'Demasiados intentos seguidos. Espera un minuto y vuelve a intentar.'],
  [/database error saving new user/i,       'No pudimos crear tu cuenta. Revisa que el nombre y el teléfono sean válidos.'],
  [/failed to fetch|networkerror|load failed/i, 'No hay conexión con el servidor. Revisa tu internet.'],
  [/jwt expired|invalid jwt|refresh token/i, 'Tu sesión expiró. Vuelve a iniciar sesión.'],
  [/permission denied|row-level security/i, 'No tienes permiso para hacer esta acción.'],
];

/**
 * Convierte cualquier error en un Error con mensaje entendible.
 * Los errores que lanzan nuestras funciones SQL (raise exception) ya
 * vienen en español, así que se muestran tal cual.
 */
export function normalizarError(error, mensajePorDefecto = 'Ocurrió un error inesperado. Intenta de nuevo.') {
  console.error('[Lumora]', error);
  const texto = error?.message || String(error || '');

  for (const [patron, traduccion] of TRADUCCIONES) {
    if (patron.test(texto)) return new Error(traduccion);
  }

  // Errores de negocio de nuestras funciones SQL (código P0001).
  if (error?.code === 'P0001' && texto) return new Error(texto);

  return new Error(mensajePorDefecto);
}
