// =====================================================================
//  CLIENTE DE SUPABASE (único para toda la app)
// ---------------------------------------------------------------------
//  Se importa la librería oficial desde un CDN con versión fija, así no
//  hace falta instalar Node ni npm. Todos los servicios usan este mismo
//  objeto `supabase` (patrón "singleton").
// =====================================================================
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

// ¿El estudiante ya pegó sus datos reales en config.js?
export const estaConfigurado =
  SUPABASE_URL.startsWith('https://') &&
  !SUPABASE_URL.includes('TU-PROYECTO') &&
  !SUPABASE_ANON_KEY.includes('PEGA-AQUI');

export const supabase = createClient(
  estaConfigurado ? SUPABASE_URL : 'https://sin-configurar.supabase.co',
  estaConfigurado ? SUPABASE_ANON_KEY : 'sin-configurar',
  {
    auth: {
      persistSession: true,     // mantiene la sesión al recargar la página
      autoRefreshToken: true,   // renueva el token antes de que caduque
    },
  },
);
