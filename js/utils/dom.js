// =====================================================================
//  AYUDANTES DE INTERFAZ (DOM)
// =====================================================================

/** Atajo para document.querySelector */
export const $ = (selector, raiz = document) => raiz.querySelector(selector);
export const $$ = (selector, raiz = document) => [...raiz.querySelectorAll(selector)];

/**
 * SEGURIDAD: escapa texto antes de meterlo en innerHTML. Evita que un
 * usuario que se registre con nombre "<script>..." ejecute código en
 * la página de otros (ataque XSS). Úsalo con TODO dato que venga de la
 * base de datos o del usuario.
 */
export function escapar(valor) {
  return String(valor ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** Muestra un aviso flotante temporal. tipo: 'info' | 'exito' | 'error' */
export function aviso(mensaje, tipo = 'info') {
  let contenedor = $('.toasts');
  if (!contenedor) {
    contenedor = document.createElement('div');
    contenedor.className = 'toasts';
    contenedor.setAttribute('role', 'status');
    contenedor.setAttribute('aria-live', 'polite');
    document.body.append(contenedor);
  }
  const toast = document.createElement('div');
  toast.className = `toast toast--${tipo}`;
  toast.textContent = mensaje;
  contenedor.append(toast);
  setTimeout(() => toast.remove(), tipo === 'error' ? 6000 : 3500);
}

/** Pone o quita el estado "cargando" de un botón. */
export function cargando(boton, activo) {
  if (!boton) return;
  boton.classList.toggle('boton--cargando', activo);
  boton.disabled = activo;
  boton.setAttribute('aria-busy', String(activo));
}

/** Muestra el error de un campo de formulario. */
export function errorCampo(input, mensaje) {
  const contenedor = input.closest('.campo');
  const caja = contenedor?.querySelector('.campo__error');
  input.setAttribute('aria-invalid', mensaje ? 'true' : 'false');
  if (caja) caja.textContent = mensaje || '';
  return !mensaje;
}

/**
 * Ventana de confirmación propia (más bonita y accesible que confirm()).
 * Devuelve una promesa: true si el usuario acepta.
 */
export function confirmar({ titulo, mensaje, textoAceptar = 'Aceptar', peligro = false }) {
  return new Promise((resolver) => {
    const fondo = document.createElement('div');
    fondo.className = 'modal-fondo';
    fondo.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-titulo">
        <h3 id="modal-titulo">${escapar(titulo)}</h3>
        <p>${escapar(mensaje)}</p>
        <div class="modal__acciones">
          <button type="button" class="boton boton--borde" data-respuesta="no">Volver</button>
          <button type="button" class="boton ${peligro ? 'boton--peligro' : 'boton--primario'}" data-respuesta="si">${escapar(textoAceptar)}</button>
        </div>
      </div>`;
    const cerrar = (respuesta) => {
      fondo.remove();
      document.removeEventListener('keydown', alPresionar);
      resolver(respuesta);
    };
    const alPresionar = (e) => { if (e.key === 'Escape') cerrar(false); };
    fondo.addEventListener('click', (e) => {
      if (e.target === fondo) cerrar(false);
      const r = e.target.closest('[data-respuesta]')?.dataset.respuesta;
      if (r) cerrar(r === 'si');
    });
    document.addEventListener('keydown', alPresionar);
    document.body.append(fondo);
    fondo.querySelector('[data-respuesta="si"]').focus();
  });
}

/** Lee un parámetro de la URL (ej. ?producto=3). */
export const parametroURL = (nombre) => new URLSearchParams(location.search).get(nombre);
