// =====================================================================
//  PANEL DEL VENDEDOR (solo administradores)
// ---------------------------------------------------------------------
//  Tres pestañas: Reservas (vender / cancelar), Inventario (stock y
//  precio) y Puntos de encuentro. Aunque alguien abriera esta página sin
//  ser admin, la base de datos rechazaría cualquier cambio.
// =====================================================================
import { iniciarPagina } from '../pagina.js';
import { obtenerCatalogo, actualizarProducto } from '../services/catalogoService.js';
import { todasLasReservas, marcarVendida, cancelarReserva } from '../services/reservasService.js';
import { listarPuntos, crearPunto, cambiarEstadoPunto } from '../services/puntosService.js';
import { $, $$, aviso, cargando, confirmar, errorCampo, escapar } from '../utils/dom.js';
import { precio, fechaCorta, TEXTO_ESTADO, enlaceWhatsApp, telefonoInternacional } from '../utils/formato.js';
import { validarNombre } from '../utils/validaciones.js';
import { ICONOS } from '../utils/iconos.js';

const estado = { reservas: [], catalogo: [], puntos: [], filtro: 'reservada', busqueda: '' };

async function iniciar() {
  const { configurado } = await iniciarPagina({ pagina: 'admin', requiereAdmin: true });
  if (!configurado) return;

  conectarEventos();
  await cargarTodo();
}

async function cargarTodo() {
  const [reservas, catalogo, puntos] = await Promise.allSettled([
    todasLasReservas(),
    obtenerCatalogo({ incluirInactivos: true }),
    listarPuntos({ soloActivos: false }),
  ]);
  for (const r of [reservas, catalogo, puntos]) {
    if (r.status === 'rejected') aviso(r.reason.message, 'error');
  }
  estado.reservas = reservas.value ?? [];
  estado.catalogo = catalogo.value ?? [];
  estado.puntos = puntos.value ?? [];

  pintarKpis();
  pintarReservas();
  pintarInventario();
  pintarPuntos();
}

// ---------- KPIs (como la diapositiva "15 · 12 / 3 · 14") ----------
function pintarKpis() {
  const suma = (campo) => estado.catalogo.reduce((t, p) => t + Number(p[campo] || 0), 0);
  const vendidas = estado.reservas.filter((r) => r.estado === 'vendida').reduce((t, r) => t + r.cantidad, 0);
  const kpi = (valor, etiqueta, acento = false) =>
    `<div class="kpi"><div class="kpi__valor ${acento ? 'kpi__valor--acento' : ''}">${valor}</div><div class="kpi__etiqueta">${etiqueta}</div></div>`;
  $('#kpis').innerHTML = [
    kpi(suma('stock_total'), 'Stock total (sin vender)'),
    kpi(suma('disponibles'), 'Disponibles', true),
    kpi(suma('reservadas'), 'Reservadas', true),
    kpi(vendidas, 'Unidades vendidas'),
  ].join('');
}

// ---------- Reservas ----------
function pintarReservas() {
  const estadosFiltro = estado.filtro === 'todas' ? null : estado.filtro.split(',');
  const texto = estado.busqueda.trim().toLowerCase();

  const filas = estado.reservas
    .filter((r) => !estadosFiltro || estadosFiltro.includes(r.estado))
    .filter((r) => !texto
      || String(r.id) === texto.replace('#', '')
      || (r.cliente ?? '').toLowerCase().includes(texto)
      || (r.correo ?? '').toLowerCase().includes(texto));

  $('#tabla-reservas').innerHTML = filas.length ? filas.map((r) => {
    const whatsapp = enlaceWhatsApp(
      `Hola ${r.cliente ?? ''}, te escribimos de Lumora 🌿 por tu reserva #${r.id} (${r.cantidad} × ${r.producto}) en ${r.punto}.`,
      telefonoInternacional(r.telefono),
    );
    return `
    <tr>
      <td><strong>#${r.id}</strong></td>
      <td>${escapar(r.cliente ?? '—')}
        <small><a class="telefono" href="${escapar(whatsapp)}" target="_blank" rel="noopener">${escapar(r.telefono ?? '')}</a></small>
        <small>${escapar(r.correo ?? '')}</small></td>
      <td>${r.cantidad} × ${escapar(r.producto)}</td>
      <td>${escapar(r.punto)}<small>${escapar(fechaCorta(r.fecha_cita))}</small></td>
      <td>${precio(r.total)}</td>
      <td><span class="etiqueta etiqueta--${escapar(r.estado)}">${TEXTO_ESTADO[r.estado] ?? escapar(r.estado)}</span></td>
      <td>${r.estado === 'reservada' ? `
        <div class="acciones-celda">
          <button type="button" class="boton boton--primario boton--chico" data-vender="${r.id}">Vendida</button>
          <button type="button" class="boton boton--peligro boton--chico" data-cancelar="${r.id}">Cancelar</button>
        </div>` : '<small>—</small>'}</td>
    </tr>`;
  }).join('') : '<tr><td colspan="7">No hay reservas con este filtro.</td></tr>';
}

// ---------- Inventario ----------
function pintarInventario() {
  $('#lista-inventario').innerHTML = estado.catalogo.map((p) => `
    <form class="tarjeta tarjeta--blanca inventario-item" data-producto="${p.id}" novalidate>
      <div class="inventario-item__nombre">
        <strong>${escapar(p.nombre)}</strong>
        <small>${p.disponibles} disponibles · ${p.reservadas} reservadas</small>
      </div>
      <div class="campo">
        <label for="stock-${p.id}">Stock total</label>
        <input class="entrada entrada--chica" id="stock-${p.id}" name="stock" type="number" min="${p.reservadas}" max="10000" step="1" value="${p.stock_total}" required>
      </div>
      <div class="campo">
        <label for="precio-${p.id}">Precio (USD)</label>
        <input class="entrada entrada--chica" id="precio-${p.id}" name="precio" type="number" min="0" max="1000" step="0.05" value="${Number(p.precio).toFixed(2)}" required>
      </div>
      <label class="casilla"><input type="checkbox" name="activo" ${p.activo ? 'checked' : ''}> A la venta</label>
      <button type="submit" class="boton boton--primario boton--chico">Guardar</button>
    </form>`).join('');
}

// ---------- Puntos ----------
function pintarPuntos() {
  $('#lista-puntos-admin').innerHTML = estado.puntos.map((p) => `
    <div class="tarjeta tarjeta--blanca fila-entre">
      <div><h3 class="mb-0">${escapar(p.nombre)}</h3><small class="texto-suave">${escapar(p.descripcion || 'Sin referencia')}</small></div>
      <label class="casilla"><input type="checkbox" data-punto="${p.id}" ${p.activo ? 'checked' : ''}> Activo</label>
    </div>`).join('');
}

// ---------- Eventos ----------
function conectarEventos() {
  $('#boton-actualizar').addEventListener('click', async (e) => {
    cargando(e.currentTarget, true);
    await cargarTodo();
    cargando(e.currentTarget, false);
  });

  $$('[data-tab]').forEach((tab) => tab.addEventListener('click', () => {
    $$('[data-tab]').forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
    $$('[data-panel]').forEach((p) => p.classList.toggle('oculto', p.dataset.panel !== tab.dataset.tab));
  }));

  $$('[data-estado]').forEach((chip) => chip.addEventListener('click', () => {
    $$('[data-estado]').forEach((c) => c.setAttribute('aria-pressed', String(c === chip)));
    estado.filtro = chip.dataset.estado;
    pintarReservas();
  }));

  $('#buscar').addEventListener('input', (e) => {
    estado.busqueda = e.target.value;
    pintarReservas();
  });

  $('#tabla-reservas').addEventListener('click', alAccionReserva);
  $('#lista-inventario').addEventListener('submit', alGuardarProducto);
  $('#form-punto').addEventListener('submit', alCrearPunto);
  $('#lista-puntos-admin').addEventListener('change', alCambiarPunto);
}

async function alAccionReserva(evento) {
  const botonVender = evento.target.closest('[data-vender]');
  const botonCancelar = evento.target.closest('[data-cancelar]');
  const boton = botonVender || botonCancelar;
  if (!boton) return;

  const id = Number(boton.dataset.vender || boton.dataset.cancelar);
  const reserva = estado.reservas.find((r) => r.id === id);
  const ok = await confirmar(botonVender
    ? { titulo: `¿Registrar la venta #${id}?`, mensaje: `Confirma que ${reserva?.cliente ?? 'el cliente'} pagó ${precio(reserva?.total)} y recibió ${reserva?.cantidad} × ${reserva?.producto}. El stock bajará definitivamente.`, textoAceptar: 'Sí, vendida' }
    : { titulo: `¿Cancelar la reserva #${id}?`, mensaje: 'Las unidades volverán a estar disponibles.', textoAceptar: 'Sí, cancelar', peligro: true });
  if (!ok) return;

  cargando(boton, true);
  try {
    if (botonVender) await marcarVendida(id);
    else await cancelarReserva(id);
    aviso(botonVender ? `Venta #${id} registrada.` : `Reserva #${id} cancelada.`, 'exito');
    await cargarTodo();
  } catch (error) {
    aviso(error.message, 'error');
    cargando(boton, false);
  }
}

async function alGuardarProducto(evento) {
  evento.preventDefault();
  const form = evento.target;
  const stockTotal = Number(form.stock.value);
  const precioNuevo = Number(form.precio.value);

  if (!Number.isInteger(stockTotal) || stockTotal < 0) return aviso('El stock debe ser un número entero de 0 o más.', 'error');
  if (!Number.isFinite(precioNuevo) || precioNuevo < 0) return aviso('El precio no es válido.', 'error');

  const boton = form.querySelector('[type="submit"]');
  cargando(boton, true);
  try {
    await actualizarProducto({
      id: Number(form.dataset.producto),
      stockTotal,
      precio: precioNuevo,
      activo: form.activo.checked,
    });
    aviso('Producto actualizado.', 'exito');
    await cargarTodo();
  } catch (error) {
    aviso(error.message, 'error');
    cargando(boton, false);
  }
}

async function alCrearPunto(evento) {
  evento.preventDefault();
  const form = evento.currentTarget;
  if (!errorCampo(form.nombre, validarNombre(form.nombre.value).replace('tu nombre', 'el nombre del punto'))) return;

  const boton = form.querySelector('[type="submit"]');
  cargando(boton, true);
  try {
    await crearPunto({ nombre: form.nombre.value, descripcion: form.descripcion.value });
    aviso('Punto agregado.', 'exito');
    form.reset();
    await cargarTodo();
  } catch (error) {
    aviso(error.message, 'error');
  } finally {
    cargando(boton, false);
  }
}

async function alCambiarPunto(evento) {
  const casilla = evento.target.closest('[data-punto]');
  if (!casilla) return;
  casilla.disabled = true;
  try {
    await cambiarEstadoPunto(Number(casilla.dataset.punto), casilla.checked);
    aviso(casilla.checked ? 'Punto activado.' : 'Punto desactivado: ya no aparecerá al reservar.', 'exito');
  } catch (error) {
    casilla.checked = !casilla.checked;
    aviso(error.message, 'error');
  } finally {
    casilla.disabled = false;
  }
}

iniciar();
