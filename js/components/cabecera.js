// =====================================================================
//  COMPONENTES: CABECERA Y PIE DE PÁGINA
// ---------------------------------------------------------------------
//  Se dibujan con JavaScript para no repetir el mismo HTML en las 5
//  páginas: si cambias el menú, lo cambias solo aquí.
// =====================================================================
import { ICONOS } from '../utils/iconos.js';
import { escapar, aviso } from '../utils/dom.js';
import { cerrarSesion } from '../services/authService.js';
import { WHATSAPP_NUMERO } from '../config.js';

/**
 * @param {string} paginaActual  'inicio' | 'mis-reservas' | 'admin' | 'acceso'
 * @param {object|null} perfil   perfil del usuario o null si no hay sesión
 */
export function dibujarCabecera(paginaActual, perfil) {
  const marcar = (nombre) => (paginaActual === nombre ? 'aria-current="page"' : '');
  const enlacesSesion = perfil
    ? `
      <a href="mis-reservas.html" ${marcar('mis-reservas')}>Mis reservas</a>
      ${perfil.rol === 'admin' ? `<a href="admin.html" ${marcar('admin')}>Panel</a>` : ''}
      <span class="nav__usuario">Hola, ${escapar(perfil.nombre.split(' ')[0])}</span>
      <button type="button" class="nav__enlace" data-accion="salir">Salir</button>`
    : `<a href="acceso.html" ${marcar('acceso')}>Ingresar</a>`;

  const cabecera = document.createElement('header');
  cabecera.className = 'cabecera';
  cabecera.innerHTML = `
    <div class="contenedor cabecera__fila">
      <a href="index.html" class="logo" aria-label="Lumora, ir al inicio">${ICONOS.logo}<span>Lumora</span></a>
      <button type="button" class="menu-boton" aria-label="Abrir menú" aria-expanded="false" aria-controls="nav-principal">${ICONOS.menu}</button>
      <nav id="nav-principal" class="nav" aria-label="Principal">
        <a href="index.html#catalogo" ${marcar('inicio')}>Catálogo</a>
        <a href="index.html#puntos">Puntos de entrega</a>
        ${enlacesSesion}
      </nav>
    </div>`;

  // Menú desplegable en celular
  const boton = cabecera.querySelector('.menu-boton');
  const nav = cabecera.querySelector('.nav');
  boton.addEventListener('click', () => {
    const abierta = nav.classList.toggle('nav--abierta');
    boton.setAttribute('aria-expanded', String(abierta));
    boton.innerHTML = abierta ? ICONOS.cerrar : ICONOS.menu;
  });
  nav.addEventListener('click', (e) => {
    if (e.target.closest('a')) nav.classList.remove('nav--abierta');
  });

  cabecera.querySelector('[data-accion="salir"]')?.addEventListener('click', async () => {
    try {
      await cerrarSesion();
      location.href = 'index.html';
    } catch (error) {
      aviso(error.message, 'error');
    }
  });

  document.body.prepend(cabecera);
}

export function dibujarPie() {
  const pie = document.createElement('footer');
  pie.className = 'pie';
  pie.innerHTML = `
    <div class="contenedor pie__fila">
      <div>
        <a href="index.html" class="logo">${ICONOS.logo}<span>Lumora</span></a>
        <p class="pie__lema">Naturalmente responsable</p>
      </div>
      <div>
        <p class="mb-0">Esponjas vegetales de luffa · Entregas en la ESPE</p>
        <p class="mb-0">Lunes a viernes, 9:00–17:00 ·
          <a href="https://wa.me/${WHATSAPP_NUMERO}" target="_blank" rel="noopener">WhatsApp 099 410 0463</a></p>
      </div>
    </div>`;
  document.body.append(pie);
}
