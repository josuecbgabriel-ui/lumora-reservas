// =====================================================================
//  CONFIGURACIÓN DEL PROYECTO
// ---------------------------------------------------------------------
//  Lo ÚNICO que debes editar para conectar tu Supabase son las dos
//  primeras constantes. Las encuentras en:
//  Supabase → Project Settings → API Keys (o "Connect").
//
//  ¿Es seguro poner la clave aquí? Sí: es la clave PÚBLICA (anon /
//  publishable). Está pensada para ir en el navegador. Lo que protege
//  los datos son las reglas RLS de la base de datos (schema.sql).
//  NUNCA pongas aquí la clave "service_role" / "secret".
// =====================================================================

export const SUPABASE_URL = 'https://jqllsylmmerfdoxwewxa.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_BC2JEUJHbAC9FrDaP8hbbw_KL6zG2Hs';

// WhatsApp del negocio en formato internacional, sin "+" ni el 0 inicial
// (0994100463 → 593 994100463).
export const WHATSAPP_NUMERO = '593994100463';

// Reglas de negocio que muestra la interfaz.
// OJO: la base de datos aplica las mismas reglas (schema.sql). Si cambias
// algo aquí, cámbialo también allá; la base de datos siempre tiene la
// última palabra.
export const REGLAS = {
  zonaHoraria: 'America/Guayaquil', // Ecuador continental, UTC-5 sin horario de verano
  desfaseUTC: '-05:00',
  horaInicio: 9,                    // 9:00
  horaFin: 17,                      // 17:00 (la última franja empieza 16:30)
  minutosPorFranja: 30,
  minutosMinimosDeAnticipacion: 15,
  diasHabilesAdelante: 2,           // hoy + 2 días hábiles
  maxReservasActivas: 3,
  maxCantidadPorReserva: 3,
  horasDeMargenParaExpirar: 2,
};
