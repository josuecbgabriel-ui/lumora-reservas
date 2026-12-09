// =====================================================================
//  PÁGINA DE INICIO: portada, catálogo con stock y puntos de entrega
// =====================================================================
import { iniciarPagina } from '../pagina.js';
import { obtenerCatalogo } from '../services/catalogoService.js';
import { listarPuntos } from '../services/puntosService.js';
import { tarjetaProducto, tarjetaPunto } from '../components/tarjetas.js';
import { $, $$, escapar } from '../utils/dom.js';
import { ICONOS } from '../utils/iconos.js';

const PUNTOS_POR_DEFECTO = [
  { nombre: 'Biblioteca' }, { nombre: 'Bar' }, { nombre: 'Bloque C' }, { nombre: 'Entrada principal' },
];

let catalogo = [];

async function iniciar() {
  const { configurado } = await iniciarPagina({ pagina: 'inicio' });

  $('#portada-datos').innerHTML = `
    <span>${ICONOS.ubicacion} 4 puntos en la ESPE</span>
    <span>${ICONOS.reloj} Lun–Vie · 9:00–17:00</span>
    <span>${ICONOS.dinero} Pago en persona</span>`;

  activarFiltros();

  if (!configurado) {
    $('#lista-productos').innerHTML = mensaje('Conecta Supabase para ver el catálogo real.');
    $('#lista-puntos').innerHTML = PUNTOS_POR_DEFECTO.map(tarjetaPunto).join('');
    return;
  }

  // Se cargan en paralelo: catálogo y puntos no dependen uno del otro.
  const [resCatalogo, resPuntos] = await Promise.allSettled([obtenerCatalogo(), listarPuntos()]);

  if (resCatalogo.status === 'fulfilled') {
    catalogo = resCatalogo.value;
    pintarCatalogo('todas');
  } else {
    $('#lista-productos').innerHTML = mensaje(resCatalogo.reason.message, true);
  }

  $('#lista-puntos').innerHTML = resPuntos.status === 'fulfilled' && resPuntos.value.length
    ? resPuntos.value.map(tarjetaPunto).join('')
    : PUNTOS_POR_DEFECTO.map(tarjetaPunto).join('');
}

function pintarCatalogo(filtro) {
  const lista = filtro === 'todas' ? catalogo : catalogo.filter((p) => p.linea === filtro);
  $('#lista-productos').innerHTML = lista.length
    ? lista.map(tarjetaProducto).join('')
    : mensaje('No hay productos para mostrar por ahora.');
}

function activarFiltros() {
  $$('[data-filtro]').forEach((chip) => {
    chip.addEventListener('click', () => {
      $$('[data-filtro]').forEach((c) => c.setAttribute('aria-pressed', 'false'));
      chip.setAttribute('aria-pressed', 'true');
      if (catalogo.length) pintarCatalogo(chip.dataset.filtro);
    });
  });
}

function mensaje(texto, esError = false) {
  return `<div class="aviso ${esError ? 'aviso--error' : ''}">${esError ? ICONOS.alerta : ICONOS.info}<p>${escapar(texto)}</p></div>`;
}

iniciar();
