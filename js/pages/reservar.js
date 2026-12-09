// =====================================================================
//  PÁGINA DE RESERVA
// ---------------------------------------------------------------------
//  Flujo: cantidad → punto de encuentro → día → hora → confirmar.
//  El "estado" de la página vive en un objeto; cada vez que cambia se
//  vuelve a dibujar el resumen. La validación definitiva la hace la BD.
// =====================================================================
import { iniciarPagina } from '../pagina.js';
import { obtenerProducto } from '../services/catalogoService.js';
import { listarPuntos } from '../services/puntosService.js';
import { crearReserva, misReservas } from '../services/reservasService.js';
import { diasDisponibles, franjasDelDia, aInstanteISO } from '../utils/horarios.js';
import { precio, fechaCita, enlaceWhatsApp, mensajeCoordinacion } from '../utils/formato.js';
import { $, $$, escapar, cargando, parametroURL } from '../utils/dom.js';
import { validarCantidad } from '../utils/validaciones.js';
import { textoStock } from '../components/tarjetas.js';
import { ICONOS } from '../utils/iconos.js';
import { REGLAS } from '../config.js';

const estado = {
  perfil: null,
  producto: null,
  puntos: [],
  activas: 0,
  cantidad: 1,
  puntoId: null,
  fecha: null,
  hora: null,
};

const contenedor = () => $('#contenido-reserva');

async function iniciar() {
  const { perfil, configurado } = await iniciarPagina({ pagina: 'reservar', requiereSesion: true });
  if (!configurado) return mostrarAviso('Conecta Supabase para poder reservar.');
  estado.perfil = perfil;

  const idProducto = Number(parametroURL('producto'));
  if (!Number.isInteger(idProducto) || idProducto < 1) {
    return mostrarAviso('No elegiste un producto. Vuelve al catálogo y toca "Reservar".');
  }

  try {
    const [producto, puntos, reservas] = await Promise.all([
      obtenerProducto(idProducto),
      listarPuntos(),
      misReservas(perfil.id),
    ]);
    if (!producto) return mostrarAviso('Ese producto no existe o ya no está a la venta.');
    estado.producto = producto;
    estado.puntos = puntos;
    estado.activas = reservas.filter((r) => r.estado === 'reservada').length;
  } catch (error) {
    return mostrarAviso(error.message, true);
  }

  dibujar();
}

// ---------- Dibujo ----------
function dibujar() {
  const { producto } = estado;
  const stock = textoStock(producto.disponibles);
  const limiteAlcanzado = estado.activas >= REGLAS.maxReservasActivas;
  const sinStock = producto.disponibles <= 0;

  contenedor().innerHTML = `
    <div class="diseno-reserva">
      <aside class="diseno-reserva__lateral">
        <div class="producto">
          <div class="producto__imagen"><img src="${escapar(producto.imagen)}" alt="${escapar(producto.nombre)}" width="800" height="600"></div>
          <div class="producto__cuerpo">
            <div class="producto__meta">
              <span class="etiqueta etiqueta--${escapar(producto.linea.toLowerCase())}">Línea ${escapar(producto.linea)}</span>
              <span class="${stock.clase}">${stock.texto}</span>
            </div>
            <h3>${escapar(producto.nombre)}</h3>
            <p class="producto__descripcion">${escapar(producto.descripcion)}</p>
            <div class="resumen mt-2" id="resumen"></div>
          </div>
        </div>
      </aside>

      <section class="tarjeta tarjeta--blanca">
        ${limiteAlcanzado ? `
          <div class="aviso aviso--alerta">${ICONOS.alerta}<p>Ya tienes ${REGLAS.maxReservasActivas} reservas activas. Completa o cancela una en <a href="mis-reservas.html">Mis reservas</a> para hacer otra.</p></div>`
        : sinStock ? `
          <div class="aviso aviso--alerta">${ICONOS.alerta}<p>Este producto está agotado por ahora. Revisa otros en el <a href="index.html#catalogo">catálogo</a>.</p></div>`
        : formularioHTML()}
      </section>
    </div>`;

  pintarResumen();
  if (!limiteAlcanzado && !sinStock) conectarFormulario();
}

function formularioHTML() {
  const maximo = Math.min(REGLAS.maxCantidadPorReserva, estado.producto.disponibles);
  const dias = diasDisponibles();
  return `
    <form id="form-reserva" class="formulario" novalidate>
      <div class="indicador-limite">
        <span class="indicador-limite__puntos">${[...Array(REGLAS.maxReservasActivas)].map((_, i) => `<i class="${i < estado.activas ? 'lleno' : ''}"></i>`).join('')}</span>
        Tienes ${estado.activas} de ${REGLAS.maxReservasActivas} reservas activas
      </div>

      <div class="campo">
        <label id="lbl-cantidad">1. Cantidad</label>
        <div class="contador" role="group" aria-labelledby="lbl-cantidad">
          <button type="button" data-cantidad="-1" aria-label="Quitar una">−</button>
          <output id="cantidad" aria-live="polite">${estado.cantidad}</output>
          <button type="button" data-cantidad="1" aria-label="Agregar una">+</button>
        </div>
        <p class="campo__ayuda">Máximo ${maximo} por reserva.</p>
      </div>

      <fieldset class="campo">
        <legend>2. Punto de encuentro en la ESPE</legend>
        <div class="opciones">
          ${estado.puntos.map((p) => `
            <label class="opcion">
              <input type="radio" name="punto" value="${p.id}">
              <span><strong>${escapar(p.nombre)}</strong><small>${escapar(p.descripcion)}</small></span>
            </label>`).join('')}
        </div>
      </fieldset>

      <fieldset class="campo">
        <legend>3. Día</legend>
        <div class="filtros mb-0">
          ${dias.length
            ? dias.map((d) => `<button type="button" class="chip" data-fecha="${d.fecha}" aria-pressed="false">${d.etiqueta} · ${d.detalle}</button>`).join('')
            : '<p class="texto-suave">No hay días disponibles en este momento.</p>'}
        </div>
      </fieldset>

      <fieldset class="campo">
        <legend>4. Hora</legend>
        <div id="franjas"><p class="campo__ayuda">Primero elige un día.</p></div>
      </fieldset>

      <div class="aviso">${ICONOS.info}<p>Pagas en persona al recibir. Si no se concreta la entrega, la reserva expira ${REGLAS.horasDeMargenParaExpirar} horas después de la hora elegida.</p></div>
      <div id="error-reserva"></div>
      <button type="submit" class="boton boton--primario boton--bloque" id="boton-reservar">Confirmar reserva</button>
    </form>`;
}

function pintarResumen() {
  const caja = $('#resumen');
  if (!caja) return;
  const punto = estado.puntos.find((p) => p.id === estado.puntoId);
  const fila = (a, b) => `<div class="resumen__fila"><span>${a}</span><span>${b}</span></div>`;
  caja.innerHTML = [
    fila('Precio unitario', precio(estado.producto.precio)),
    fila('Cantidad', estado.cantidad),
    fila('Punto', punto ? escapar(punto.nombre) : '—'),
    fila('Cita', estado.fecha && estado.hora ? escapar(fechaCita(aInstanteISO(estado.fecha, estado.hora))) : '—'),
    `<div class="resumen__fila resumen__total"><span>Total a pagar en persona</span><span>${precio(estado.producto.precio * estado.cantidad)}</span></div>`,
  ].join('');
}

function pintarFranjas() {
  const franjas = franjasDelDia(estado.fecha);
  $('#franjas').innerHTML = `<div class="franjas">${franjas.map((f) => `
    <button type="button" class="chip" data-hora="${f.hora}" aria-pressed="${f.hora === estado.hora}" ${f.disponible ? '' : 'disabled'}>${f.hora}</button>`).join('')}</div>`;
}

// ---------- Eventos ----------
function conectarFormulario() {
  const form = $('#form-reserva');
  const maximo = Math.min(REGLAS.maxCantidadPorReserva, estado.producto.disponibles);

  const actualizarContador = () => {
    $('#cantidad').textContent = estado.cantidad;
    $('[data-cantidad="-1"]').disabled = estado.cantidad <= 1;
    $('[data-cantidad="1"]').disabled = estado.cantidad >= maximo;
    pintarResumen();
  };
  actualizarContador();

  form.addEventListener('click', (e) => {
    const botonCantidad = e.target.closest('[data-cantidad]');
    if (botonCantidad) {
      estado.cantidad = Math.max(1, Math.min(maximo, estado.cantidad + Number(botonCantidad.dataset.cantidad)));
      actualizarContador();
    }

    const chipDia = e.target.closest('[data-fecha]');
    if (chipDia) {
      $$('[data-fecha]').forEach((c) => c.setAttribute('aria-pressed', 'false'));
      chipDia.setAttribute('aria-pressed', 'true');
      estado.fecha = chipDia.dataset.fecha;
      estado.hora = null;
      pintarFranjas();
      pintarResumen();
    }

    const chipHora = e.target.closest('[data-hora]');
    if (chipHora && !chipHora.disabled) {
      $$('[data-hora]').forEach((c) => c.setAttribute('aria-pressed', 'false'));
      chipHora.setAttribute('aria-pressed', 'true');
      estado.hora = chipHora.dataset.hora;
      pintarResumen();
    }
  });

  form.addEventListener('change', (e) => {
    if (e.target.name === 'punto') {
      estado.puntoId = Number(e.target.value);
      pintarResumen();
    }
  });

  form.addEventListener('submit', alConfirmar);
}

async function alConfirmar(evento) {
  evento.preventDefault();
  const errores = [
    validarCantidad(estado.cantidad, estado.producto.disponibles),
    estado.puntoId ? '' : 'Elige un punto de encuentro.',
    estado.fecha ? '' : 'Elige un día.',
    estado.hora ? '' : 'Elige una hora.',
  ].filter(Boolean);

  if (errores.length) return mostrarError(errores[0]);
  mostrarError('');

  const boton = $('#boton-reservar');
  cargando(boton, true);
  try {
    const fechaCitaISO = aInstanteISO(estado.fecha, estado.hora);
    const id = await crearReserva({
      productoId: estado.producto.id,
      puntoId: estado.puntoId,
      cantidad: estado.cantidad,
      fechaCitaISO,
    });
    mostrarConfirmacion(id, fechaCitaISO);
  } catch (error) {
    mostrarError(error.message);
    cargando(boton, false);
  }
}

// ---------- Mensajes ----------
function mostrarConfirmacion(id, fechaCitaISO) {
  const punto = estado.puntos.find((p) => p.id === estado.puntoId);
  const reserva = {
    id,
    cliente: estado.perfil.nombre,
    cantidad: estado.cantidad,
    producto: estado.producto.nombre,
    punto: punto?.nombre ?? '',
    fecha_cita: fechaCitaISO,
    total: estado.producto.precio * estado.cantidad,
  };
  contenedor().innerHTML = `
    <div class="tarjeta tarjeta--blanca panel-centrado confirmacion">
      <div class="confirmacion__icono">${ICONOS.check}</div>
      <span class="paso__numero">RESERVA #${id}</span>
      <h2>¡Esponja apartada!</h2>
      <p class="texto-suave">${reserva.cantidad} × ${escapar(reserva.producto)}<br>
        ${escapar(reserva.punto)} · ${escapar(fechaCita(fechaCitaISO))}<br>
        Total a pagar en persona: <strong>${precio(reserva.total)}</strong></p>
      <div class="acciones">
        <a class="boton boton--whatsapp" href="${escapar(enlaceWhatsApp(mensajeCoordinacion(reserva)))}" target="_blank" rel="noopener">${ICONOS.whatsapp} Confirmar por WhatsApp</a>
        <a class="boton boton--borde" href="mis-reservas.html">Ver mis reservas</a>
      </div>
    </div>`;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function mostrarError(texto) {
  $('#error-reserva').innerHTML = texto
    ? `<div class="aviso aviso--error">${ICONOS.alerta}<p>${escapar(texto)}</p></div>`
    : '';
}

function mostrarAviso(texto, esError = false) {
  contenedor().innerHTML = `
    <div class="aviso ${esError ? 'aviso--error' : ''}">${esError ? ICONOS.alerta : ICONOS.info}
      <p>${escapar(texto)} <a href="index.html#catalogo">Ir al catálogo</a></p>
    </div>`;
}

iniciar();
