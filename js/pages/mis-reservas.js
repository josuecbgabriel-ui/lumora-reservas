// =====================================================================
//  PÁGINA "MIS RESERVAS" (cliente)
// =====================================================================
import { iniciarPagina } from '../pagina.js';
import { misReservas, cancelarReserva } from '../services/reservasService.js';
import { tarjetaReserva } from '../components/tarjetas.js';
import { enlaceWhatsApp, mensajeCoordinacion } from '../utils/formato.js';
import { $, aviso, cargando, confirmar, escapar } from '../utils/dom.js';
import { ICONOS } from '../utils/iconos.js';
import { REGLAS } from '../config.js';

let perfil = null;

async function iniciar() {
  const resultado = await iniciarPagina({ pagina: 'mis-reservas', requiereSesion: true });
  if (!resultado.configurado) return;
  perfil = resultado.perfil;

  // Delegación de eventos: un solo "escuchador" para todos los botones Cancelar.
  document.addEventListener('click', alHacerClic);
  await cargar();
}

async function cargar() {
  try {
    const reservas = await misReservas(perfil.id);
    const activas = reservas
      .filter((r) => r.estado === 'reservada')
      .sort((a, b) => new Date(a.fecha_cita) - new Date(b.fecha_cita));
    const historial = reservas.filter((r) => r.estado !== 'reservada');

    $('#resumen-limite').innerHTML = `
      <div class="indicador-limite">
        <span class="indicador-limite__puntos">${[...Array(REGLAS.maxReservasActivas)].map((_, i) => `<i class="${i < activas.length ? 'lleno' : ''}"></i>`).join('')}</span>
        ${activas.length} de ${REGLAS.maxReservasActivas} reservas activas
      </div>`;

    const conWhatsApp = (r) => tarjetaReserva(r, enlaceWhatsApp(mensajeCoordinacion({ ...r, cliente: perfil.nombre })));

    $('#reservas-activas').innerHTML = activas.length
      ? activas.map(conWhatsApp).join('')
      : `<div class="tarjeta vacio"><img src="img/vacio.svg" alt="" width="400" height="260"><p>No tienes reservas activas.</p><a class="boton boton--primario" href="index.html#catalogo">Ver catálogo</a></div>`;

    $('#reservas-historial').innerHTML = historial.length
      ? historial.map(conWhatsApp).join('')
      : '<p class="texto-suave">Aquí aparecerán tus reservas entregadas, canceladas o expiradas.</p>';
  } catch (error) {
    $('#reservas-activas').innerHTML = `<div class="aviso aviso--error">${ICONOS.alerta}<p>${escapar(error.message)}</p></div>`;
  }
}

async function alHacerClic(evento) {
  const boton = evento.target.closest('[data-cancelar]');
  if (!boton) return;

  const id = Number(boton.dataset.cancelar);
  const ok = await confirmar({
    titulo: `¿Cancelar la reserva #${id}?`,
    mensaje: 'La esponja quedará libre para otra persona. Esta acción no se puede deshacer.',
    textoAceptar: 'Sí, cancelar',
    peligro: true,
  });
  if (!ok) return;

  cargando(boton, true);
  try {
    await cancelarReserva(id);
    aviso('Reserva cancelada.', 'exito');
    await cargar();
  } catch (error) {
    aviso(error.message, 'error');
    cargando(boton, false);
  }
}

iniciar();
