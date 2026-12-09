// =====================================================================
//  INICIALIZACIÓN COMÚN DE CADA PÁGINA
// ---------------------------------------------------------------------
//  Toda página llama a iniciarPagina(). Se encarga de:
//   1. Avisar si falta configurar Supabase.
//   2. Leer la sesión y el perfil del usuario.
//   3. Proteger páginas privadas (redirigir si no corresponde).
//   4. Dibujar cabecera y pie.
//  OJO: proteger la página aquí es solo comodidad visual. La protección
//  real está en la base de datos (RLS y funciones).
// =====================================================================
import { estaConfigurado } from './supabaseClient.js';
import { obtenerPerfil } from './services/authService.js';
import { dibujarCabecera, dibujarPie } from './components/cabecera.js';

export async function iniciarPagina({ pagina, requiereSesion = false, requiereAdmin = false }) {
  if (!estaConfigurado) {
    mostrarBannerConfiguracion();
    dibujarCabecera(pagina, null);
    dibujarPie();
    return { perfil: null, configurado: false };
  }

  let perfil = null;
  try {
    perfil = await obtenerPerfil();
  } catch (error) {
    console.error(error);
  }

  if ((requiereSesion || requiereAdmin) && !perfil) {
    const volver = encodeURIComponent(location.pathname.split('/').pop() + location.search);
    location.replace(`acceso.html?volver=${volver}`);
    return new Promise(() => {}); // detiene la página mientras redirige
  }
  if (requiereAdmin && perfil?.rol !== 'admin') {
    location.replace('index.html');
    return new Promise(() => {});
  }

  dibujarCabecera(pagina, perfil);
  dibujarPie();
  return { perfil, configurado: true };
}

function mostrarBannerConfiguracion() {
  const banner = document.createElement('div');
  banner.className = 'banner-config';
  banner.innerHTML = `<div class="contenedor">⚙️ Falta conectar la base de datos: edita <code>js/config.js</code> con la URL y la clave pública de tu proyecto de Supabase.</div>`;
  document.body.prepend(banner);
}
