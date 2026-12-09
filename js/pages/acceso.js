// =====================================================================
//  PÁGINA DE ACCESO: ingresar y crear cuenta
// =====================================================================
import { iniciarPagina } from '../pagina.js';
import { registrar, iniciarSesion } from '../services/authService.js';
import { $, $$, cargando, errorCampo, escapar, parametroURL } from '../utils/dom.js';
import { ICONOS } from '../utils/iconos.js';
import {
  validarNombre, validarCorreo, validarTelefono, validarPassword, validarConfirmacion,
} from '../utils/validaciones.js';

/** A dónde volver tras ingresar. Solo se aceptan páginas propias (evita redirecciones maliciosas). */
function destinoSeguro() {
  const volver = parametroURL('volver') || '';
  return /^[a-z-]+\.html(\?[\w=&%-]*)?$/.test(volver) ? volver : 'index.html';
}

async function iniciar() {
  const { perfil } = await iniciarPagina({ pagina: 'acceso' });
  if (perfil) {
    location.replace(destinoSeguro());
    return;
  }
  if (parametroURL('volver')?.startsWith('reservar')) {
    $('#titulo-acceso').textContent = 'Ingresa para completar tu reserva';
  }

  $$('.pestana').forEach((tab) => tab.addEventListener('click', () => cambiarPestana(tab.id)));
  $('#form-ingresar').addEventListener('submit', alIngresar);
  $('#form-registro').addEventListener('submit', alRegistrar);
}

function cambiarPestana(id) {
  const esIngresar = id === 'tab-ingresar';
  $('#tab-ingresar').setAttribute('aria-selected', String(esIngresar));
  $('#tab-registro').setAttribute('aria-selected', String(!esIngresar));
  $('#form-ingresar').classList.toggle('oculto', !esIngresar);
  $('#form-registro').classList.toggle('oculto', esIngresar);
  mostrarMensaje('');
}

function mostrarMensaje(texto, tipo = 'error') {
  const caja = $('#mensaje-acceso');
  caja.className = texto ? `aviso aviso--${tipo}` : 'oculto';
  caja.innerHTML = texto ? `${tipo === 'exito' ? ICONOS.check : ICONOS.alerta}<p>${escapar(texto)}</p>` : '';
}

async function alIngresar(evento) {
  evento.preventDefault();
  const form = evento.currentTarget;
  const correo = form.correo.value;
  const password = form.password.value;

  const valido = [
    errorCampo(form.correo, validarCorreo(correo)),
    errorCampo(form.password, password ? '' : 'Escribe tu contraseña.'),
  ].every(Boolean);
  if (!valido) return;

  const boton = form.querySelector('[type="submit"]');
  cargando(boton, true);
  mostrarMensaje('');
  try {
    await iniciarSesion({ correo, password });
    location.replace(destinoSeguro());
  } catch (error) {
    mostrarMensaje(error.message);
    cargando(boton, false);
  }
}

async function alRegistrar(evento) {
  evento.preventDefault();
  const form = evento.currentTarget;
  const datos = {
    nombre: form.nombre.value,
    correo: form.correo.value,
    telefono: form.telefono.value,
    password: form.password.value,
  };

  const valido = [
    errorCampo(form.nombre, validarNombre(datos.nombre)),
    errorCampo(form.correo, validarCorreo(datos.correo)),
    errorCampo(form.telefono, validarTelefono(datos.telefono)),
    errorCampo(form.password, validarPassword(datos.password)),
    errorCampo(form.confirmacion, validarConfirmacion(datos.password, form.confirmacion.value)),
  ].every(Boolean);
  if (!valido) return;

  const boton = form.querySelector('[type="submit"]');
  cargando(boton, true);
  mostrarMensaje('');
  try {
    const { requiereConfirmacion } = await registrar(datos);
    if (requiereConfirmacion) {
      mostrarMensaje('¡Cuenta creada! Revisa tu correo y confirma tu cuenta para poder ingresar.', 'exito');
      form.reset();
      cargando(boton, false);
    } else {
      location.replace(destinoSeguro());
    }
  } catch (error) {
    mostrarMensaje(error.message);
    cargando(boton, false);
  }
}

iniciar();
