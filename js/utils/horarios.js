// =====================================================================
//  HORARIOS DE ENTREGA
// ---------------------------------------------------------------------
//  Genera los días y las franjas de 30 minutos que el cliente puede
//  elegir, siempre en HORA DE ECUADOR (aunque el celular esté en otra
//  zona horaria). Ecuador continental es UTC-5 todo el año, así que
//  basta con restar 5 horas a la hora UTC.
//  Espejo de las reglas de crear_reserva() en schema.sql.
// =====================================================================
import { REGLAS } from '../config.js';

const MS_POR_HORA = 3600 * 1000;
const DESFASE_HORAS = -5;

/** Fecha "de pared" en Ecuador. Se leen sus partes con getUTC*(). */
function ahoraEnEcuador() {
  return new Date(Date.now() + DESFASE_HORAS * MS_POR_HORA);
}

const dosDigitos = (n) => String(n).padStart(2, '0');
const aTextoFecha = (d) => `${d.getUTCFullYear()}-${dosDigitos(d.getUTCMonth() + 1)}-${dosDigitos(d.getUTCDate())}`;
const esDiaHabil = (d) => d.getUTCDay() >= 1 && d.getUTCDay() <= 5; // 0 = domingo, 6 = sábado

/** Instante real (ISO con zona) de una fecha "YYYY-MM-DD" y hora "HH:MM" de Ecuador. */
export function aInstanteISO(fecha, hora) {
  return `${fecha}T${hora}:00${REGLAS.desfaseUTC}`;
}

/** Franjas válidas de un día. Si es hoy, quita las que ya pasaron. */
export function franjasDelDia(fecha) {
  const limite = Date.now() + REGLAS.minutosMinimosDeAnticipacion * 60 * 1000;
  const franjas = [];
  for (let minutos = REGLAS.horaInicio * 60; minutos < REGLAS.horaFin * 60; minutos += REGLAS.minutosPorFranja) {
    const hora = `${dosDigitos(Math.floor(minutos / 60))}:${dosDigitos(minutos % 60)}`;
    const instante = new Date(aInstanteISO(fecha, hora));
    franjas.push({ hora, disponible: instante.getTime() >= limite });
  }
  return franjas;
}

/**
 * Días que se pueden elegir: hoy (si es hábil y aún quedan franjas) y
 * los próximos N días hábiles. Devuelve [{ fecha, etiqueta, detalle }].
 */
export function diasDisponibles() {
  const hoy = ahoraEnEcuador();
  const dias = [];
  const cursor = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), hoy.getUTCDate()));
  let habilesContados = 0;

  for (let i = 0; habilesContados < REGLAS.diasHabilesAdelante && i < 10; i++) {
    const esHoy = i === 0;
    if (esDiaHabil(cursor)) {
      const fecha = aTextoFecha(cursor);
      const quedanFranjas = franjasDelDia(fecha).some((f) => f.disponible);
      if (!esHoy || quedanFranjas) {
        dias.push({
          fecha,
          etiqueta: esHoy ? 'Hoy' : (i === 1 ? 'Mañana' : nombreDia(cursor)),
          detalle: `${cursor.getUTCDate()} ${MESES[cursor.getUTCMonth()]}`,
        });
      }
      if (!esHoy) habilesContados++;
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dias;
}

const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const nombreDia = (d) => DIAS[d.getUTCDay()];
