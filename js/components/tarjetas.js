// =====================================================================
//  COMPONENTES: TARJETAS (devuelven HTML como texto)
// ---------------------------------------------------------------------
//  Funciones "puras": reciben datos y devuelven HTML. No hablan con la
//  base de datos. Todo dato se pasa por escapar() (seguridad XSS).
// =====================================================================
import { escapar } from '../utils/dom.js';
import { precio, fechaCita, TEXTO_ESTADO, horaDeExpiracion } from '../utils/formato.js';
import { ICONOS } from '../utils/iconos.js';

export function textoStock(disponibles) {
  if (disponibles <= 0) return { clase: 'stock stock--agotado', texto: 'Agotado' };
  if (disponibles <= 3) return { clase: 'stock stock--bajo', texto: `¡Quedan ${disponibles}!` };
  return { clase: 'stock', texto: `${disponibles} disponibles` };
}

export function tarjetaProducto(p) {
  const stock = textoStock(p.disponibles);
  const agotado = p.disponibles <= 0;
  return `
    <article class="producto" data-linea="${escapar(p.linea)}">
      <div class="producto__imagen">
        <img src="${escapar(p.imagen)}" alt="${escapar(p.nombre)}" width="800" height="600" loading="lazy">
      </div>
      <div class="producto__cuerpo">
        <div class="producto__meta">
          <span class="etiqueta etiqueta--${escapar(p.linea.toLowerCase())}">Línea ${escapar(p.linea)}</span>
          <span class="${stock.clase}">${stock.texto}</span>
        </div>
        <h3>${escapar(p.nombre)}</h3>
        <p class="producto__descripcion">${escapar(p.descripcion)}</p>
        <div class="producto__pie">
          <div class="precio">${precio(p.precio)}<small>Pagas al recibir</small></div>
          ${agotado
            ? '<span class="boton boton--borde boton--chico" aria-disabled="true">Sin stock</span>'
            : `<a class="boton boton--primario boton--chico" href="reservar.html?producto=${p.id}">Reservar</a>`}
        </div>
      </div>
    </article>`;
}

export function tarjetaPunto(punto) {
  return `
    <div class="tarjeta punto">
      <div class="punto__icono">${ICONOS.ubicacion}</div>
      <div>
        <h3>${escapar(punto.nombre)}</h3>
        <p>${escapar(punto.descripcion || 'Campus ESPE')}<br>Lun–Vie · 9:00–17:00</p>
      </div>
    </div>`;
}

/** Tarjeta de "Mis reservas" (vista del cliente). */
export function tarjetaReserva(r, enlaceWhatsApp) {
  const activa = r.estado === 'reservada';
  return `
    <article class="tarjeta tarjeta--blanca reserva ${activa ? '' : 'reserva--inactiva'}">
      <div class="reserva__cabeza">
        <div>
          <span class="paso__numero">RESERVA #${r.id}</span>
          <h3>${r.cantidad} × ${escapar(r.producto)}</h3>
        </div>
        <span class="etiqueta etiqueta--${escapar(r.estado)}">${TEXTO_ESTADO[r.estado] ?? escapar(r.estado)}</span>
      </div>
      <div class="reserva__datos">
        <div>${ICONOS.calendario}<span>${escapar(fechaCita(r.fecha_cita))}</span></div>
        <div>${ICONOS.ubicacion}<span>${escapar(r.punto)}</span></div>
        <div>${ICONOS.dinero}<span>${precio(r.total)} · pago en persona</span></div>
        ${activa ? `<div>${ICONOS.reloj}<span>Si no se concreta, expira a las ${horaDeExpiracion(r.fecha_cita)}</span></div>` : ''}
      </div>
      ${activa ? `
      <div class="reserva__acciones">
        <a class="boton boton--whatsapp boton--chico" href="${escapar(enlaceWhatsApp)}" target="_blank" rel="noopener">${ICONOS.whatsapp} Coordinar por WhatsApp</a>
        <button type="button" class="boton boton--peligro boton--chico" data-cancelar="${r.id}">Cancelar reserva</button>
      </div>` : ''}
    </article>`;
}
