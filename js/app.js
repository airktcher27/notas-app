// Notas · arranque, cuadernos, lista, la nota abierta, recordatorios, sincronización y ajustes.
import { abrirEstudiar } from "./umbral.js";
import { crearDocumento, ESTADOS } from "./comun/documento.js";
import { aRegistros, desdeRegistros } from "./registros.js";
import { crearEditor, incrustadas } from "./editor.js";
import { crearPizarras, quitarPizarra, copiarPizarra, elementosDe, archivosDe } from "./pizarras.js";
import { leerSemestre, aplicarMaterias } from "./semestre.js";
import { zip } from "./zip.js";
import {
  VERSION, ESQUEMA, estado, ganchos, $, $$, escapar, clonar, nuevoId, normalizar, preferencia, guardarPreferencia,
  hoyISO, sumarDias, fechaRelativa, cuando, horaBonita, COLORES, CUADERNOS_INICIALES, buscarCuaderno, buscarNota,
  notasVivas, hijos, descendientes, ruta, todasLasEtiquetas, textoPlano, tituloDe, resumenDe, cuerpoDe, esPizarra,
} from "./nucleo.js";

// Estilos del sistema de diseño "Apps de Mateo" (los colores están en css/temas.css).
const ESTILOS = [
  { id: "sereno", nombre: "Sereno", muestra: ["#f2ede3", "#33452f", "#dce3d0", "#fbf8f2"],
    letra: "Fraunces, Georgia, serif", peso: 400,
    fuentes: "family=Fraunces:opsz,wght@9..144,400;9..144,500&family=Manrope:wght@400;500;600;700" },
  { id: "daylight", nombre: "Daylight", muestra: ["#f7f5f0", "#7c84d6", "#f7de7e", "#1d2252"],
    letra: "Outfit, system-ui, sans-serif", peso: 500,
    fuentes: "family=Outfit:wght@300;400;500;600" },
  { id: "panel", nombre: "Panel", muestra: ["#161714", "#ee6b2f", "#d6d9c2", "#2e2f29"],
    letra: "'Space Grotesk', system-ui, sans-serif", peso: 600,
    fuentes: "family=Space+Grotesk:wght@400;500;600;700&family=DotGothic16" },
  { id: "gatitos", nombre: "Gatitos", muestra: ["#fbf7f0", "#1e1b33", "#f9c393", "#ffffff"],
    letra: "Fredoka, Nunito, sans-serif", peso: 600,
    fuentes: "family=Fredoka:wght@400;500;600;700&family=Nunito:wght@400;600;700;800" },
  { id: "tinta", nombre: "Tinta", muestra: ["#ffffff", "#111111", "#e4e3de", "#111111"],
    letra: "Montserrat, Nunito, sans-serif", peso: 800,
    fuentes: "family=Montserrat:wght@500;600;700;800&family=Nunito:wght@400;600;700;800" },
  // Sobrio viene de la base común (js/apariencia.js); su letra va dentro de la app, sin Google Fonts.
  ...(window.Apariencia ? [window.Apariencia.ESTILO_SOBRIO] : []),
];
// Efectos de movimiento (js/movimiento.js). Si no cargó, todo funciona igual, sin animar.
const Mv = () => window.Movimiento || null;
function estiloCompartido() {
  try { const e = localStorage.getItem("apps:estilo"); if (ESTILOS.some((x) => x.id === e)) return e; } catch {}
  return "sereno";
}

const DIAS_PAPELERA = 30;
const AJUSTES = () => ({ materias: true, avisosCelular: true, ntfyServidor: "https://ntfy.sh", ntfyTema: "", ntfyToken: "" });

function datosIniciales() {
  return { esquema: ESQUEMA, ajustes: AJUSTES(), cuadernos: CUADERNOS_INICIALES(), notas: [] };
}

function normalizarDatos(d) {
  if (!d || typeof d !== "object") return datosIniciales();
  d.ajustes = { ...AJUSTES(), ...(d.ajustes || {}) };
  if (!Array.isArray(d.cuadernos)) d.cuadernos = [];
  // Los cuadernos de partida siempre existen (si los borraste, quedan archivados, no vuelven a aparecer).
  for (const c of CUADERNOS_INICIALES()) if (!d.cuadernos.some((x) => x.id === c.id)) d.cuadernos.push(c);
  if (!Array.isArray(d.notas)) d.notas = [];
  for (const n of d.notas) {
    n.etiquetas = Array.isArray(n.etiquetas) ? n.etiquetas : [];
    n.md ??= "";
    n.titulo ??= "";
    if (n.tipo === "pizarra") { n.modo = n.modo === "mano" ? "mano" : "tablero"; n.texto ??= ""; }
    n.creada ??= Date.now();
    n.editada ??= n.creada;
    if (!d.cuadernos.some((c) => c.id === n.cuadernoId)) n.cuadernoId = "ideas";
  }
  d.esquema = ESQUEMA;
  return d;
}

let listo = false;
let baseHoja = null; // el texto de la nota abierta tal como se cargó en el editor (para notar choques con otro equipo)
const sync = await crearDocumento({
  app: "notas",
  version: VERSION,
  inicial: datosIniciales,
  aRegistros,
  desdeRegistros,
  pedirContrasena,
  alCambiar: ({ estado: e, mensaje, datosCambiaron }) => {
    if (!listo) return;
    if (datosCambiaron) {
      const abierta = notaAbierta && buscarNota(notaAbierta);
      const antes = abierta ? abierta.md : null;
      estado.datos = normalizarDatos(clonar(sync.datos));
      aplicarApariencia();
      const nueva = notaAbierta && buscarNota(notaAbierta);
      let recargar = !!nueva && antes !== nueva.md;
      if (recargar && escribiendo()) {
        if (antes !== baseHoja) {
          // Cambió en otro equipo mientras escribías aquí: lo tuyo se queda en la nota y la otra versión se guarda aparte.
          const copia = { ...clonar(nueva), id: nuevoId(), titulo: `${nueva.titulo || "Sin título"} (versión de otro equipo)`,
            fijada: false, recordatorio: null, creada: Date.now(), editada: Date.now() };
          delete copia.nueva;
          estado.datos.notas.push(copia);
          nueva.md = antes;
          nueva.editada = Date.now();
          recargar = false;
          guardar();
          mostrarToast(`Esta nota cambió en otro equipo mientras escribías. Guardé esa versión aparte: «${copia.titulo}».`);
        } else {
          baseHoja = nueva.md; // no habías cambiado nada aquí: se carga la versión nueva
        }
      }
      pintarTodo({ recargarHoja: recargar });
    }
    // Las pizarras se sincronizan justo después de las notas (con la misma conexión y contraseña).
    if (e === "sincronizado" || e === "sin-configurar") {
      if (pz) pz.alSincronizarNotas();
      else if (hayPizarras()) pizarras().catch(() => {}); // llegaron pizarras hechas en otro equipo
    }
    if (e === "sincronizado") {
      // Lo que hay en la nota abierta ya quedó en GitHub: desde aquí se cuentan tus cambios nuevos.
      const n = notaAbierta && buscarNota(notaAbierta);
      if (n) baseHoja = n.md;
    }
    pintarEstadoSync(e, mensaje);
  },
});

function guardar() {
  sync.guardar(clonar(estado.datos));
}

// ---------- pizarras (los dibujos van en su propio archivo: pizarras.js) ----------
// Se abre la primera vez que hace falta: si nunca has hecho una pizarra, Notas arranca igual que antes.
let pz = null;
let pzCargando = null;
function pizarras() {
  if (pz) return Promise.resolve(pz);
  pzCargando ??= crearPizarras({ notasSync: sync, alCambiar: alCambiarPizarras }).then((x) => {
    pz = x;
    x.iniciar();
    pintarLista();
    editor.refrescarPizarras();
    return x;
  });
  return pzCargando;
}
function alCambiarPizarras({ datosCambiaron }) {
  if (!pz || !datosCambiaron) return;
  // Llegaron trazos de otro equipo: se mezclan con la pizarra abierta y se ponen las miniaturas nuevas.
  lienzo?.remoto();
  pintarLista();
  editor.refrescarPizarras();
}
const miniaturaDe = (id) => pz?.datos.escenas[id]?.miniatura || null;
incrustadas.miniatura = miniaturaDe;
const hayPizarras = (d = estado.datos) => d.notas.some((n) => esPizarra(n) || /\]\(pizarra:/.test(n.md || ""));

// ¿Estás escribiendo en la nota? (no se repinta el editor para no perder el cursor)
const escribiendo = () => !!document.activeElement?.closest?.("#hoja-nota");

// ---------- apariencia ----------
const K_TEMA = "notas:tema";
const TEMAS = ["auto", "claro", "oscuro", "negro"];
function temaDispositivo() {
  try { const t = localStorage.getItem(K_TEMA); if (TEMAS.includes(t)) return t; } catch {}
  return "auto";
}
function aplicarApariencia() {
  if (!ESTILOS.some((x) => x.id === estado.datos.ajustes.estilo)) estado.datos.ajustes.estilo = estiloCompartido();
  const estilo = ESTILOS.find((x) => x.id === estado.datos.ajustes.estilo);
  const tema = temaDispositivo();
  const modo = tema !== "auto" ? tema : matchMedia("(prefers-color-scheme: light)").matches ? "claro" : "oscuro";
  const raiz = document.documentElement;
  raiz.dataset.estilo = estilo.id;
  raiz.dataset.modo = modo;
  raiz.dataset.tema = modo === "claro" ? "claro" : "oscuro";
  lienzo?.tema(temaLienzo());
  const enlace = $("#fuentes-estilo");
  if (enlace && estilo.fuentes) {
    const href = `https://fonts.googleapis.com/css2?${estilo.fuentes}&display=swap`;
    if (enlace.href !== href) enlace.href = href;
  } else if (enlace) enlace.removeAttribute("href");
  const fondo = getComputedStyle(raiz).getPropertyValue("--bg").trim() || "#1a1d18";
  $('meta[name="theme-color"]').setAttribute("content", fondo);
  try {
    localStorage.setItem("notas:apariencia", JSON.stringify({ tema, estilo: estilo.id, fondo }));
    localStorage.setItem("apps:estilo", estilo.id);
  } catch {}
}
matchMedia("(prefers-color-scheme: light)").addEventListener("change", () => estado.datos && aplicarApariencia());
// Otro tono de Sobrio (aquí o en otra de tus apps): el color de la barra del celular se actualiza.
// (Solo el color: el estilo de Notas no se toca, para no pisar el que eligió otra pestaña.)
document.addEventListener("apariencia:cambio", () => {
  const fondo = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
  if (!fondo) return;
  $('meta[name="theme-color"]').setAttribute("content", fondo);
  try {
    const a = JSON.parse(localStorage.getItem("notas:apariencia") || "{}");
    if (a.estilo) localStorage.setItem("notas:apariencia", JSON.stringify({ ...a, fondo }));
  } catch {}
});

// ---------- qué se está viendo ----------
// vista: { tipo: "todas" | "fijadas" | "recordatorios" | "papelera" | "cuaderno" | "etiqueta", id? }
let vista = preferencia("vista", { tipo: "todas" });
let notaAbierta = null;
let busqueda = "";
let plegados = new Set(preferencia("plegados", null) ?? []);
const movil = () => matchMedia("(max-width: 860px)").matches;

function vistaValida() {
  if (vista.tipo === "cuaderno") return !!buscarCuaderno(vista.id);
  if (vista.tipo === "etiqueta") return notasVivas().some((n) => n.etiquetas.includes(vista.id));
  return ["todas", "fijadas", "recordatorios", "papelera"].includes(vista.tipo);
}

function irA(nueva) {
  vista = nueva;
  guardarPreferencia("vista", vista);
  if (busqueda) { busqueda = ""; $("#campo-buscar").value = ""; }
  const cambio = () => {
    mostrarPanel("lista");
    pintarLateral();
    pintarLista();
  };
  if (Mv()) Mv().transicion(cambio); else cambio();
}

// En el celular se ve un panel a la vez: cuadernos, lista o la nota.
// animar: la lista se desliza hacia la nota (solo en el celular y si nada espera el foco).
function mostrarPanel(p, { animar = false } = {}) {
  if (p === "hoja" && movil() && document.body.dataset.panel !== "hoja") history.pushState({ panel: "hoja" }, "");
  if (animar && Mv() && movil() && document.body.dataset.panel !== p) Mv().transicion(() => { document.body.dataset.panel = p; });
  else document.body.dataset.panel = p;
}
window.addEventListener("popstate", () => {
  if (document.body.dataset.panel !== "hoja") return;
  const volver = () => { cerrarNota(); document.body.dataset.panel = "lista"; };
  if (Mv() && movil()) Mv().transicion(volver, { direccion: "atras" }); else volver();
});

// ---------- lateral ----------
const ICONOS = {
  todas: '<path d="M7 3h8l4 4v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM9 11h6M9 15h4"/>',
  fijadas: '<path d="M15 4.5l4.5 4.5-3 1.5-3.5 3.5.5 4-1.5 1.5-3.5-3.5L4.5 20.5 3.5 19.5l4.5-4.5L4.5 11.5 6 10l4 .5 3.5-3.5z"/>',
  recordatorios: '<path d="M12 21a2 2 0 0 0 2-2h-4a2 2 0 0 0 2 2zM18 16V11a6 6 0 0 0-12 0v5l-2 2h16z"/>',
  papelera: '<path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
  mano: '<path d="M4 20l1.2-4.2L16.5 4.5a2.1 2.1 0 0 1 3 3L8.2 18.8zM14.5 6.5l3 3"/>',
  tablero: '<path d="M4 4h7v7H4zM13 13h7v7h-7zM11 7.5h4.5a2 2 0 0 1 2 2V13"/>',
};
const icono = (k) => `<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONOS[k]}</svg>`;

function recordatoriosPendientes() {
  return notasVivas().filter((n) => n.recordatorio && !n.recordatorio.hecho);
}
const vencidoOHoy = (r, hoy = hoyISO()) => r.fecha <= hoy;

function pintarLateral() {
  const vivas = notasVivas();
  const pendientes = recordatoriosPendientes();
  const urgentes = pendientes.filter((n) => vencidoOHoy(n.recordatorio)).length;
  const activa = (tipo, id) => vista.tipo === tipo && (id === undefined || vista.id === id) && !busqueda;
  const fila = (tipo, nombre, n, extra = "") => `<button type="button" class="fila-lateral" data-ir="${tipo}" aria-current="${activa(tipo)}">
    ${icono(tipo)}<span class="nombre">${nombre}</span>${extra}<span class="cuenta-lateral">${n || ""}</span></button>`;
  $("#vistas").innerHTML =
    fila("todas", "Todas las notas", vivas.length) +
    fila("fijadas", "Fijadas", vivas.filter((n) => n.fijada).length) +
    fila("recordatorios", "Recordatorios", pendientes.length, urgentes ? `<span class="insignia" title="Para hoy o vencidos">${urgentes}</span>` : "");

  // Árbol de cuadernos con cuántas notas tiene cada uno (incluye los de adentro).
  const cuenta = new Map();
  for (const n of vivas) cuenta.set(n.cuadernoId, (cuenta.get(n.cuadernoId) || 0) + 1);
  const total = (id) => [...descendientes(id)].reduce((s, x) => s + (cuenta.get(x) || 0), 0);
  const rama = (padreId, nivel) => hijos(padreId)
    .filter((c) => !c.archivado || total(c.id) > 0 || (vista.tipo === "cuaderno" && vista.id === c.id))
    .map((c) => {
      const sub = hijos(c.id).filter((h) => !h.archivado || total(h.id) > 0);
      const plegado = plegados.has(c.id) || (c.archivado && !plegados.has(`abierto:${c.id}`));
      const t = total(c.id);
      return `<div class="rama" role="none">
        <div class="fila-cuaderno${c.archivado ? " archivado" : ""}" style="--nivel:${nivel};--color:${escapar(c.color || "var(--muted)")}" aria-current="${activa("cuaderno", c.id)}">
          ${sub.length ? `<button type="button" class="plegar" data-plegar="${c.id}" aria-expanded="${!plegado}" aria-label="${plegado ? "Abrir" : "Cerrar"} ${escapar(c.nombre)}">▸</button>` : `<span class="plegar"></span>`}
          <button type="button" class="ir-cuaderno" data-cuaderno="${c.id}"><span class="punto-color"></span><span class="nombre">${escapar(c.nombre)}</span></button>
          <span class="cuenta-lateral">${t || ""}</span>
          <button type="button" class="editar-cuaderno" data-editar-cuaderno="${c.id}" aria-label="Editar ${escapar(c.nombre)}" title="Editar">✎</button>
        </div>
        ${sub.length && !plegado ? rama(c.id, nivel + 1) : ""}
      </div>`;
    }).join("");
  $("#arbol").innerHTML = rama(null, 0);

  const etiquetas = todasLasEtiquetas();
  $("#titulo-etiquetas").classList.toggle("oculto", !etiquetas.length);
  $("#etiquetas").innerHTML = etiquetas.map(([e, n]) => `<button type="button" class="fila-etiqueta" data-etiqueta="${escapar(e)}" aria-current="${activa("etiqueta", e)}">
    <span class="almohadilla">#</span><span class="nombre">${escapar(e)}</span><span class="cuenta-lateral">${n}</span></button>`).join("");

  const enPapelera = estado.datos.notas.filter((n) => n.papelera).length;
  $("#vista-papelera").innerHTML = fila("papelera", "Papelera", enPapelera);
}

$("#lateral").addEventListener("click", (e) => {
  const p = e.target.closest("[data-plegar]");
  if (p) {
    const id = p.dataset.plegar;
    const c = buscarCuaderno(id);
    const abiertoArchivado = `abierto:${id}`;
    if (c?.archivado) plegados.has(abiertoArchivado) ? plegados.delete(abiertoArchivado) : plegados.add(abiertoArchivado);
    else plegados.has(id) ? plegados.delete(id) : plegados.add(id);
    guardarPreferencia("plegados", [...plegados]);
    pintarLateral();
    return;
  }
  const ed = e.target.closest("[data-editar-cuaderno]");
  if (ed) { abrirCuaderno(ed.dataset.editarCuaderno); return; }
  const c = e.target.closest("[data-cuaderno]");
  if (c) { irA({ tipo: "cuaderno", id: c.dataset.cuaderno }); return; }
  const et = e.target.closest("[data-etiqueta]");
  if (et) { irA({ tipo: "etiqueta", id: et.dataset.etiqueta }); return; }
  const v = e.target.closest("[data-ir]");
  if (v) irA({ tipo: v.dataset.ir });
});

// ---------- lista ----------
function notasDeLaVista() {
  const vivas = notasVivas();
  if (busqueda) {
    const q = normalizar(busqueda).split(/\s+/).filter(Boolean);
    return vivas
      .map((n) => {
        const titulo = normalizar(tituloDe(n));
        const todo = `${titulo} ${normalizar(cuerpoDe(n))} ${normalizar(n.etiquetas.join(" "))} ${normalizar(ruta(n.cuadernoId).join(" "))}`;
        if (!q.every((p) => todo.includes(p))) return null;
        const puntos = q.reduce((s, p) => s + (titulo.includes(p) ? 3 : 0) + (n.etiquetas.some((e) => normalizar(e) === p) ? 2 : 0), 0);
        return { n, puntos };
      })
      .filter(Boolean)
      .sort((a, b) => b.puntos - a.puntos || b.n.editada - a.n.editada)
      .map((x) => x.n);
  }
  let lista;
  switch (vista.tipo) {
    case "fijadas": lista = vivas.filter((n) => n.fijada); break;
    case "recordatorios": lista = vivas.filter((n) => n.recordatorio); break;
    case "papelera": return estado.datos.notas.filter((n) => n.papelera).sort((a, b) => b.papelera - a.papelera);
    case "cuaderno": { const ids = descendientes(vista.id); lista = vivas.filter((n) => ids.has(n.cuadernoId)); break; }
    case "etiqueta": lista = vivas.filter((n) => n.etiquetas.includes(vista.id)); break;
    default: lista = vivas;
  }
  return lista.sort((a, b) => (b.fijada ? 1 : 0) - (a.fijada ? 1 : 0) || b.editada - a.editada);
}

// Clases de movimiento de cada fila de la lista: entrada al abrir la app (1) o aparecer al llegar (S1).
// Lo que ya se había visto no se vuelve a animar al repintar.
let entradaPendiente = true;
let vistosLista = new Set();
let indiceLista = 0;
function claseMovimiento(id) {
  const i = indiceLista++;
  if (entradaPendiente && i < 10) return { clase: " mv-entra", estilo: ` style="--i:${i}"` };
  return { clase: ` mv-aparece${vistosLista.has(id) ? " mv-visto" : ""}`, estilo: "" };
}

function tarjetaNota(n, { mostrarCuaderno = true, envuelta = false } = {}) {
  const titulo = tituloDe(n);
  const resumen = resumenDe(n);
  const c = buscarCuaderno(n.cuadernoId);
  const r = n.recordatorio;
  const hoy = hoyISO();
  const claseR = r && !r.hecho ? (r.fecha < hoy ? "vencido" : r.fecha === hoy ? "hoy" : "") : "hecho";
  const mv = envuelta ? { clase: "", estilo: "" } : claseMovimiento(n.id);
  const pzn = esPizarra(n);
  const mini = pzn ? miniaturaDe(n.id) : null;
  return `<button type="button" class="tarjeta-nota mv-vivo${pzn ? " tarjeta-pizarra" : ""}${mv.clase}"${mv.estilo}${envuelta ? "" : ` data-mv-id="${n.id}"`} data-nota="${n.id}" aria-current="${n.id === notaAbierta}">
    <span class="nota-titulo">${n.fijada ? `<span class="fijada" title="Fijada">${icono("fijadas")}</span>` : ""}${pzn ? `<span class="marca-pizarra" title="${n.modo === "mano" ? "Pizarra a mano" : "Tablero de ideas"}">${icono(n.modo === "mano" ? "mano" : "tablero")}</span>` : ""}${escapar(titulo)}</span>
    ${pzn ? `<span class="nota-miniatura">${mini ? `<img src="${escapar(mini)}" alt="" loading="lazy">` : `<span class="sin-miniatura">${pz ? "Pizarra vacía" : "Pizarra"}</span>`}</span>` : ""}
    ${resumen ? `<span class="nota-resumen">${escapar(resumen)}</span>` : ""}
    <span class="nota-meta">
      ${mostrarCuaderno && c ? `<span class="nota-cuaderno" style="--color:${escapar(c.color || "var(--muted)")}"><span class="punto-color"></span>${escapar(c.nombre)}</span>` : ""}
      ${r ? `<span class="nota-aviso ${claseR}">${icono("recordatorios")}${escapar(fechaRelativa(r.fecha))}${r.hora ? ` ${escapar(horaBonita(r.hora))}` : ""}</span>` : ""}
      ${n.etiquetas.slice(0, 3).map((e) => `<span class="nota-etiqueta">#${escapar(e)}</span>`).join("")}
      <span class="nota-fecha">${escapar(n.papelera ? `borrada ${cuando(n.papelera)}` : cuando(n.editada))}</span>
    </span>
  </button>`;
}

// Si cambia el orden de las notas (fijar, editar, borrar), las tarjetas se deslizan a su sitio nuevo (efecto 9).
let claveLista = null;
let firmaLista = null;
const firmaNota = (n) => `${n.id}:${n.fijada ? 1 : 0}:${n.recordatorio ? `${n.recordatorio.fecha}${n.recordatorio.hecho ? "h" : ""}` : ""}`;
function pintarLista() {
  const clave = `${JSON.stringify(vista)}|${busqueda}`;
  const firma = notasDeLaVista().map(firmaNota).join(",");
  const animar = Mv() && !entradaPendiente && clave === claveLista && firma !== firmaLista;
  claveLista = clave;
  firmaLista = firma;
  if (animar) Mv().reordenar($("#notas"), pintarListaAhora); else pintarListaAhora();
  entradaPendiente = false;
}

function pintarListaAhora() {
  vistosLista = new Set([...$("#notas").querySelectorAll(":is(.mv-visto, .mv-entra)[data-mv-id]")].map((el) => el.dataset.mvId));
  indiceLista = 0;
  const notas = notasDeLaVista();
  let nombre = "Todas las notas";
  let rutaTxt = "";
  if (busqueda) nombre = "Resultados";
  else if (vista.tipo === "fijadas") nombre = "Fijadas";
  else if (vista.tipo === "recordatorios") nombre = "Recordatorios";
  else if (vista.tipo === "papelera") nombre = "Papelera";
  else if (vista.tipo === "etiqueta") nombre = `#${vista.id}`;
  else if (vista.tipo === "cuaderno") {
    const partes = ruta(vista.id);
    nombre = partes.pop();
    rutaTxt = partes.join(" › ");
  }
  $("#lista-nombre").textContent = nombre;
  $("#lista-ruta").textContent = busqueda ? `“${busqueda}” · ${notas.length} ${notas.length === 1 ? "nota" : "notas"}` : rutaTxt;
  $("#boton-nueva-nota").classList.toggle("oculto", vista.tipo === "papelera" && !busqueda);
  $("#boton-nueva-pizarra").classList.toggle("oculto", vista.tipo === "papelera" && !busqueda);

  const herramientas = $("#lista-herramientas");
  if (vista.tipo === "papelera" && !busqueda) {
    herramientas.innerHTML = notas.length
      ? `<p class="ayuda-chica">Lo que borras queda aquí ${DIAS_PAPELERA} días y después se borra solo.</p>
         <button type="button" class="boton peligro" data-accion-lista="vaciar">Vaciar papelera</button>`
      : "";
  } else herramientas.innerHTML = "";

  const cont = $("#notas");
  if (!notas.length) {
    const vacio = busqueda ? "Nada coincide con esa búsqueda."
      : vista.tipo === "papelera" ? "La papelera está vacía."
      : vista.tipo === "recordatorios" ? "Sin recordatorios. Ponle uno a una nota con la campana."
      : vista.tipo === "fijadas" ? "Fija las notas que más usas para tenerlas arriba."
      : "Aún no hay notas aquí.";
    cont.innerHTML = `<p class="vacio" data-mv-id="vacio">${vacio}</p>`;
    return;
  }
  const mostrarCuaderno = !(vista.tipo === "cuaderno" && !hijos(vista.id).length) || !!busqueda;

  if (vista.tipo === "recordatorios" && !busqueda) {
    const hoy = hoyISO();
    const grupos = [
      ["Vencidos", notas.filter((n) => !n.recordatorio.hecho && n.recordatorio.fecha < hoy)],
      ["Hoy", notas.filter((n) => !n.recordatorio.hecho && n.recordatorio.fecha === hoy)],
      ["Próximos 7 días", notas.filter((n) => !n.recordatorio.hecho && n.recordatorio.fecha > hoy && n.recordatorio.fecha <= sumarDias(hoy, 7))],
      ["Más adelante", notas.filter((n) => !n.recordatorio.hecho && n.recordatorio.fecha > sumarDias(hoy, 7))],
      ["Hechos", notas.filter((n) => n.recordatorio.hecho)],
    ];
    const orden = (a, b) => (a.recordatorio.fecha + (a.recordatorio.hora || "99")).localeCompare(b.recordatorio.fecha + (b.recordatorio.hora || "99"));
    const fila = (n) => { const mv = claseMovimiento(n.id); return `<div class="fila-recordatorio${mv.clase}"${mv.estilo} data-mv-id="${n.id}">
        <input type="checkbox" class="marcar-hecho" data-hecho="${n.id}" ${n.recordatorio.hecho ? "checked" : ""} aria-label="Hecho">
        ${tarjetaNota(n, { envuelta: true })}</div>`; };
    cont.innerHTML = grupos.filter(([, l]) => l.length).map(([t, l]) => `<h2 class="subtitulo" data-mv-id="grupo-${t}">${t} <span class="contador">${l.length}</span></h2>
      ${l.sort(orden).map(fila).join("")}`).join("");
    return;
  }

  if (vista.tipo === "papelera" && !busqueda) {
    cont.innerHTML = notas.map((n) => { const mv = claseMovimiento(n.id); return `<div class="fila-papelera${mv.clase}"${mv.estilo} data-mv-id="${n.id}">${tarjetaNota(n, { envuelta: true })}
      <div class="botones-fila"><button type="button" class="boton" data-restaurar="${n.id}">Restaurar</button>
      <button type="button" class="boton peligro" data-borrar-ya="${n.id}">Borrar</button></div></div>`; }).join("");
    return;
  }
  cont.innerHTML = notas.map((n) => tarjetaNota(n, { mostrarCuaderno })).join("");
}

$("#lista").addEventListener("click", (e) => {
  const hecho = e.target.closest("[data-hecho]");
  if (hecho) {
    const n = buscarNota(hecho.dataset.hecho);
    n.recordatorio = { ...n.recordatorio, hecho: hecho.checked };
    guardar();
    pintarLateral();
    pintarLista();
    if (n.id === notaAbierta) pintarChipRecordatorio();
    return;
  }
  const rest = e.target.closest("[data-restaurar]");
  if (rest) {
    const n = buscarNota(rest.dataset.restaurar);
    n.papelera = null;
    guardar();
    pintarTodo();
    mostrarToast("Nota restaurada");
    return;
  }
  const ya = e.target.closest("[data-borrar-ya]");
  if (ya) {
    if (!confirm("¿Borrar esta nota para siempre? No se puede deshacer.")) return;
    borrarDelTodo([ya.dataset.borrarYa]);
    return;
  }
  if (e.target.closest('[data-accion-lista="vaciar"]')) {
    const ids = estado.datos.notas.filter((n) => n.papelera).map((n) => n.id);
    if (!ids.length || !confirm(`¿Borrar para siempre ${ids.length === 1 ? "la nota" : `las ${ids.length} notas`} de la papelera? No se puede deshacer.`)) return;
    borrarDelTodo(ids);
    return;
  }
  const t = e.target.closest("[data-nota]");
  if (t) abrirNota(t.dataset.nota);
});

function borrarDelTodo(ids) {
  const set = new Set(ids);
  borrarPizarras(estado.datos.notas.filter((n) => set.has(n.id) && esPizarra(n)).map((n) => n.id));
  estado.datos.notas = estado.datos.notas.filter((n) => !set.has(n.id));
  if (set.has(notaAbierta)) cerrarNota();
  guardar();
  pintarTodo();
  mostrarToast(ids.length === 1 ? "Nota borrada" : `${ids.length} notas borradas`);
}

// Borra para siempre los dibujos de estas pizarras (solo cuando la nota se borra del todo).
function borrarPizarras(ids) {
  if (!ids.length) return;
  pizarras().then((p) => {
    const d = p.datos;
    if (ids.map((id) => quitarPizarra(d, id)).some(Boolean)) p.guardar(d);
  }).catch(() => {});
}

// ---------- la nota abierta ----------
const editor = crearEditor($("#nota-contenido"), $("#barra-formato"), {
  alCambiar: (md) => {
    const n = buscarNota(notaAbierta);
    if (!n || n.md === md) return;
    n.md = md;
    tocar(n);
  },
  alAbrirPizarra: (id) => {
    if (buscarNota(id)) abrirNota(id);
    else mostrarToast("Esa pizarra ya no existe.");
  },
});

// Guarda ya lo que esté pendiente en el texto o en la pizarra abierta.
function vaciarTodo() {
  editor.vaciar();
  lienzo?.guardarYa();
}

function tocar(n) {
  n.editada = Date.now();
  guardar();
  pintarLista();
  $("#nota-pie").textContent = pieNota(n);
}

const pieNota = (n) => `Creada ${cuando(n.creada)} · editada ${cuando(n.editada)}`;

function abrirNota(id, { enfocar = null } = {}) {
  if (notaAbierta && notaAbierta !== id) { vaciarTodo(); descartarSiVacia(notaAbierta); }
  const n = buscarNota(id);
  if (!n) return;
  notaAbierta = id;
  guardarPreferencia("abierta", id);
  pintarHoja({ recargar: true });
  pintarLista();
  mostrarPanel("hoja", { animar: !enfocar });
  if (enfocar === "titulo") $("#nota-titulo").focus();
  else if (enfocar === "contenido") editor.enfocar(true);
}

function cerrarNota() {
  if (!notaAbierta) return;
  vaciarTodo();
  descartarSiVacia(notaAbierta);
  notaAbierta = null;
  guardarPreferencia("abierta", null);
  pintarHoja();
  pintarLista();
}

// Una nota nueva que quedó vacía no se guarda.
function descartarSiVacia(id) {
  const n = buscarNota(id);
  const sinDibujo = !esPizarra(n) || (!!pz && !Object.values(pz.datos.elementos).some((x) => x.p === id));
  if (n && n.nueva && !n.titulo.trim() && !n.md.trim() && sinDibujo) {
    if (esPizarra(n)) {
      if (lienzo?.pid === id) desmontarPizarra();
      borrarPizarras([id]);
    }
    estado.datos.notas = estado.datos.notas.filter((x) => x.id !== id);
    guardar();
    pintarLateral();
  } else if (n?.nueva) {
    delete n.nueva;
    guardar();
  }
}

function opcionesCuadernos(seleccionado, { excluir = null, vacio = null } = {}) {
  const ex = excluir ? descendientes(excluir) : new Set();
  const filas = vacio ? [`<option value="">${vacio}</option>`] : [];
  const rama = (padreId, nivel) => {
    for (const c of hijos(padreId)) {
      if (ex.has(c.id)) continue;
      if (c.archivado && c.id !== seleccionado && !descendientes(c.id).has(seleccionado)) continue;
      filas.push(`<option value="${c.id}" ${c.id === seleccionado ? "selected" : ""}>${" ".repeat(nivel)}${escapar(c.nombre)}</option>`);
      rama(c.id, nivel + 1);
    }
  };
  rama(null, 0);
  return filas.join("");
}

function pintarHoja({ recargar = false } = {}) {
  const n = notaAbierta && buscarNota(notaAbierta);
  $("#hoja-vacia").classList.toggle("oculto", !!n);
  $("#hoja-nota").classList.toggle("oculto", !n);
  const conPizarra = !!n && esPizarra(n);
  document.body.classList.toggle("con-pizarra", conPizarra);
  $("#hoja-nota").classList.toggle("es-pizarra", conPizarra);
  if (!conPizarra) desmontarPizarra();
  if (!n) return;
  const enPapelera = !!n.papelera;
  $("#hoja-nota").classList.toggle("en-papelera", enPapelera);
  if (conPizarra) {
    $("#nota-titulo").placeholder = n.modo === "mano" ? "Título de la pizarra" : "Título del tablero";
    montarPizarra(n, enPapelera);
  } else $("#nota-titulo").placeholder = "Título";
  $("#nota-cuaderno").innerHTML = opcionesCuadernos(n.cuadernoId);
  $("#nota-cuaderno").disabled = enPapelera;
  if (document.activeElement !== $("#nota-titulo")) $("#nota-titulo").value = n.titulo;
  $("#nota-titulo").readOnly = enPapelera;
  $("#boton-fijar").setAttribute("aria-pressed", String(!!n.fijada));
  $("#boton-fijar").title = n.fijada ? "Quitar de fijadas" : "Fijar arriba";
  pintarEtiquetasNota();
  pintarChipRecordatorio();
  if (recargar && !conPizarra) { editor.poner(n.md); baseHoja = n.md; }
  if (conPizarra && recargar) { editor.poner(""); baseHoja = ""; }
  $("#nota-contenido").contentEditable = String(!enPapelera && !conPizarra);
  $("#nota-pie").textContent = enPapelera ? `En la papelera desde ${cuando(n.papelera)} · restáurala para editarla` : pieNota(n);
}

// ---------- la pizarra abierta ----------
let lienzo = null; // el control de la pizarra en pantalla (js/pizarra.js)
let montando = null;
const temaLienzo = () => (document.documentElement.dataset.modo === "claro" ? "light" : "dark");

async function montarPizarra(n, soloLectura) {
  const igual = (x) => x && x.pid === n.id && x.soloLectura === soloLectura;
  if (igual(lienzo) || igual(montando)) return;
  desmontarPizarra();
  const yo = { pid: n.id, soloLectura };
  montando = yo;
  const cont = $("#lienzo-pizarra");
  cont.dataset.estado = "cargando";
  $("#barra-pizarra").classList.toggle("oculto", soloLectura);
  try {
    const [p, { abrirPizarra }] = await Promise.all([pizarras(), import("./pizarra.js")]);
    if (montando !== yo) return;
    const l = await abrirPizarra({
      contenedor: cont, pid: n.id, modo: n.modo, pz: p, tema: temaLienzo(), soloLectura,
      alGuardar: (info) => alGuardarPizarra(n.id, info),
      alAbrirNota: (id) => (buscarNota(id) ? abrirNota(id) : mostrarToast("Esa nota ya no existe.")),
    });
    if (montando !== yo) { l.cerrar(); return; }
    lienzo = l;
    montando = null;
    cont.dataset.estado = "lista";
  } catch (err) {
    console.error(err);
    if (montando !== yo) return;
    montando = null;
    cont.dataset.estado = "error";
    mostrarToast(navigator.onLine ? "No se pudo abrir la pizarra." : "Sin internet: la primera vez que abres una pizarra en este equipo hace falta conexión.");
  }
}
function desmontarPizarra() {
  montando = null;
  if (lienzo) { lienzo.cerrar(); lienzo = null; }
  document.body.classList.remove("pizarra-amplia");
  cerrarMenusPizarra();
}
// La pizarra guardó: el texto escrito en ella va a la nota (para buscarla) y la lista se actualiza.
function alGuardarPizarra(id, { texto, soloMiniatura = false } = {}) {
  const n = buscarNota(id);
  if (!n) return;
  if (soloMiniatura) { pintarLista(); editor.refrescarPizarras(); return; }
  n.texto = texto ?? n.texto ?? "";
  if (n.id === notaAbierta) tocar(n); else { n.editada = Date.now(); guardar(); }
}

function pintarEtiquetasNota() {
  const n = buscarNota(notaAbierta);
  $("#lista-etiquetas-nota").innerHTML = n.etiquetas.map((e) => `<span class="etiqueta-nota">#${escapar(e)}<button type="button" data-quitar-etiqueta="${escapar(e)}" aria-label="Quitar ${escapar(e)}">×</button></span>`).join("");
  $("#sugerencias-etiquetas").innerHTML = todasLasEtiquetas().filter(([e]) => !n.etiquetas.includes(e)).map(([e]) => `<option value="${escapar(e)}">`).join("");
}

function pintarChipRecordatorio() {
  const n = buscarNota(notaAbierta);
  const chip = $("#nota-recordatorio");
  const r = n?.recordatorio;
  $("#boton-recordatorio").setAttribute("aria-pressed", String(!!r && !r.hecho));
  if (!r) { chip.classList.add("oculto"); return; }
  const hoy = hoyISO();
  chip.className = `chip-recordatorio ${r.hecho ? "hecho" : r.fecha < hoy ? "vencido" : r.fecha === hoy ? "hoy" : ""}`;
  chip.innerHTML = `<label><input type="checkbox" id="chip-hecho" ${r.hecho ? "checked" : ""}> ${icono("recordatorios")}
    <span>${escapar(fechaRelativa(r.fecha)[0].toUpperCase() + fechaRelativa(r.fecha).slice(1))}${r.hora ? `, ${escapar(horaBonita(r.hora))}` : ""}${r.hecho ? " · hecho" : ""}</span></label>
    <button type="button" class="enlace" data-cambiar-recordatorio>Cambiar</button>`;
}

$("#nota-recordatorio").addEventListener("change", (e) => {
  if (e.target.id !== "chip-hecho") return;
  const n = buscarNota(notaAbierta);
  n.recordatorio = { ...n.recordatorio, hecho: e.target.checked };
  guardar();
  pintarChipRecordatorio();
  pintarLateral();
  pintarLista();
});
$("#nota-recordatorio").addEventListener("click", (e) => { if (e.target.closest("[data-cambiar-recordatorio]")) abrirRecordatorio(); });

$("#nota-titulo").addEventListener("input", (e) => {
  const n = buscarNota(notaAbierta);
  if (!n || n.papelera) return;
  n.titulo = e.target.value;
  tocar(n);
});
$("#nota-titulo").addEventListener("keydown", (e) => {
  if (e.key === "Enter") { e.preventDefault(); editor.enfocar(false); }
});

$("#nota-cuaderno").addEventListener("change", (e) => {
  const n = buscarNota(notaAbierta);
  n.cuadernoId = e.target.value;
  guardarPreferencia("ultimoCuaderno", n.cuadernoId);
  tocar(n);
  pintarLateral();
  mostrarToast(`Movida a ${ruta(n.cuadernoId).join(" › ")}`);
});

// Etiquetas: Enter o coma para agregar.
function agregarEtiqueta(texto) {
  const n = buscarNota(notaAbierta);
  const e = texto.replace(/^#+/, "").trim().replace(/\s+/g, "-").toLowerCase().slice(0, 40);
  if (!e || n.etiquetas.includes(e)) return;
  n.etiquetas.push(e);
  tocar(n);
  pintarEtiquetasNota();
  pintarLateral();
}
$("#nueva-etiqueta").addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === ",") {
    e.preventDefault();
    agregarEtiqueta(e.target.value);
    e.target.value = "";
  } else if (e.key === "Backspace" && !e.target.value) {
    const n = buscarNota(notaAbierta);
    if (n.etiquetas.length) { n.etiquetas.pop(); tocar(n); pintarEtiquetasNota(); pintarLateral(); }
  }
});
$("#nueva-etiqueta").addEventListener("change", (e) => {
  // Elegida de las sugerencias.
  if (e.target.value && todasLasEtiquetas().some(([x]) => x === e.target.value)) { agregarEtiqueta(e.target.value); e.target.value = ""; }
});
$("#nueva-etiqueta").addEventListener("blur", (e) => { if (e.target.value.trim()) { agregarEtiqueta(e.target.value); e.target.value = ""; } });
$("#nota-etiquetas").addEventListener("click", (e) => {
  const q = e.target.closest("[data-quitar-etiqueta]");
  if (!q) return;
  const n = buscarNota(notaAbierta);
  n.etiquetas = n.etiquetas.filter((x) => x !== q.dataset.quitarEtiqueta);
  tocar(n);
  pintarEtiquetasNota();
  pintarLateral();
  if (vista.tipo === "etiqueta" && !vistaValida()) irA({ tipo: "todas" });
});

$("#boton-fijar").addEventListener("click", () => {
  const n = buscarNota(notaAbierta);
  n.fijada = !n.fijada;
  guardar();
  pintarHoja();
  pintarLateral();
  pintarLista();
});

$("#boton-volver").addEventListener("click", () => {
  if (history.state?.panel === "hoja") history.back();
  else { cerrarNota(); mostrarPanel("lista"); }
});

// Menú ⋯
$("#boton-mas").addEventListener("click", (e) => {
  e.stopPropagation();
  const n = buscarNota(notaAbierta);
  const m = $("#menu-nota");
  $('[data-menu="papelera"]', m).textContent = n.papelera ? "Restaurar" : "Mover a la papelera";
  for (const b of $$("[data-solo]", m)) b.classList.toggle("oculto", b.dataset.solo !== (esPizarra(n) ? "pizarra" : "texto") || (!!n.papelera && b.dataset.solo === "texto" && b.dataset.menu === "insertar-pizarra"));
  m.classList.toggle("oculto");
});
document.addEventListener("click", (e) => { if (!e.target.closest("#menu-nota")) $("#menu-nota").classList.add("oculto"); });
$("#menu-nota").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-menu]");
  if (!b) return;
  $("#menu-nota").classList.add("oculto");
  vaciarTodo();
  const n = buscarNota(notaAbierta);
  switch (b.dataset.menu) {
    case "duplicar": {
      const copia = { ...clonar(n), id: nuevoId(), titulo: `${tituloDe(n)} (copia)`, creada: Date.now(), editada: Date.now(), fijada: false, recordatorio: null };
      delete copia.nueva;
      if (esPizarra(n)) {
        const p = await pizarras();
        copiarPizarra(p.datos, n.id, copia.id);
        p.guardar(p.datos);
      }
      estado.datos.notas.push(copia);
      guardar();
      pintarLateral();
      abrirNota(copia.id);
      mostrarToast(esPizarra(n) ? "Pizarra duplicada" : "Nota duplicada");
      break;
    }
    case "svg": case "png": case "excalidraw": {
      if (!lienzo?.listo) { mostrarToast("La pizarra aún se está abriendo."); break; }
      try {
        const blob = await lienzo.exportar(b.dataset.menu);
        descargar(`${nombreArchivo(tituloDe(n))}.${b.dataset.menu}`, blob);
      } catch { mostrarToast("No se pudo exportar la pizarra."); }
      break;
    }
    case "insertar-pizarra": {
      const lista = notasVivas().filter(esPizarra);
      if (!lista.length) { mostrarToast("Aún no tienes pizarras. Crea una con «+ Pizarra»."); break; }
      const id = await elegirNota({ titulo: "¿Qué pizarra quieres ver en esta nota?", filtro: esPizarra });
      if (!id || notaAbierta !== n.id) break;
      await pizarras().catch(() => null);
      editor.insertarPizarra(id, tituloDe(buscarNota(id)));
      mostrarToast("Pizarra puesta en la nota. Tócala para abrirla.");
      break;
    }
    case "markdown": descargar(`${nombreArchivo(tituloDe(n))}.md`, markdownDe(n), "text/markdown"); break;
    case "copiar":
      try { await navigator.clipboard.writeText(markdownDe(n)); mostrarToast("Copiada en Markdown"); } catch { mostrarToast("No se pudo copiar"); }
      break;
    case "papelera":
      if (n.papelera) { n.papelera = null; guardar(); pintarTodo({ recargarHoja: true }); mostrarToast(esPizarra(n) ? "Pizarra restaurada" : "Nota restaurada"); }
      else moverAPapelera(n);
      break;
  }
});

function moverAPapelera(n) {
  delete n.nueva;
  n.papelera = Date.now();
  guardar();
  cerrarNota();
  mostrarPanel("lista");
  pintarTodo();
  mostrarToast(esPizarra(n) ? "Pizarra en la papelera" : "Nota en la papelera", { deshacer: () => { n.papelera = null; guardar(); pintarTodo(); abrirNota(n.id); } });
}

const markdownDe = (n) => `${n.titulo?.trim() ? `# ${n.titulo.trim()}\n\n` : ""}${n.etiquetas.length ? `${n.etiquetas.map((e) => `#${e}`).join(" ")}\n\n` : ""}${n.md}\n`;
const nombreArchivo = (t) => t.replace(/[\\/:*?"<>|#]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "nota";

// ---------- nueva nota ----------
function nuevaNota() {
  let cuadernoId = preferencia("ultimoCuaderno", "ideas");
  const etiquetas = [];
  if (vista.tipo === "cuaderno" && !busqueda) cuadernoId = vista.id;
  if (vista.tipo === "etiqueta" && !busqueda) etiquetas.push(vista.id);
  if (!buscarCuaderno(cuadernoId)) cuadernoId = "ideas";
  const ahora = Date.now();
  const n = { id: nuevoId(), titulo: "", md: "", cuadernoId, etiquetas, fijada: vista.tipo === "fijadas", creada: ahora, editada: ahora, recordatorio: null, papelera: null, nueva: true };
  estado.datos.notas.push(n);
  if (vista.tipo === "papelera" || vista.tipo === "recordatorios") irA({ tipo: "cuaderno", id: cuadernoId });
  pintarLateral();
  abrirNota(n.id, { enfocar: "titulo" });
}
$("#boton-nueva-nota").addEventListener("click", nuevaNota);

// ---------- nueva pizarra ----------
function nuevaPizarra(modo) {
  let cuadernoId = preferencia("ultimoCuaderno", "ideas");
  const etiquetas = [];
  if (vista.tipo === "cuaderno" && !busqueda) cuadernoId = vista.id;
  if (vista.tipo === "etiqueta" && !busqueda) etiquetas.push(vista.id);
  if (!buscarCuaderno(cuadernoId)) cuadernoId = "ideas";
  const ahora = Date.now();
  const n = { id: nuevoId(), tipo: "pizarra", modo, titulo: "", md: "", texto: "", cuadernoId, etiquetas, fijada: vista.tipo === "fijadas",
    creada: ahora, editada: ahora, recordatorio: null, papelera: null, nueva: true };
  estado.datos.notas.push(n);
  if (vista.tipo === "papelera" || vista.tipo === "recordatorios") irA({ tipo: "cuaderno", id: cuadernoId });
  pintarLateral();
  abrirNota(n.id);
}
$("#boton-nueva-pizarra").addEventListener("click", () => {
  pizarras().catch(() => {}); // que vaya cargando mientras eliges
  import("./pizarra.js").then((m) => m.cargarExcalidraw()).catch(() => {});
  $("#dialogo-pizarra").showModal();
});
$("#dialogo-pizarra").addEventListener("click", (e) => {
  const b = e.target.closest("[data-nueva-pizarra]");
  if (!b) return;
  $("#dialogo-pizarra").close();
  nuevaPizarra(b.dataset.nuevaPizarra);
});

// ---------- barra de la pizarra ----------
function cerrarMenusPizarra() {
  for (const m of $$("#barra-pizarra .menu")) m.classList.add("oculto");
}
$("#barra-pizarra").addEventListener("click", async (e) => {
  const abrir = e.target.closest("[data-abrir-menu]");
  if (abrir) {
    e.stopPropagation();
    const m = $(`#${abrir.dataset.abrirMenu}`);
    const estaba = !m.classList.contains("oculto");
    cerrarMenusPizarra();
    m.classList.toggle("oculto", estaba);
    return;
  }
  const b = e.target.closest("[data-pizarra]");
  if (!b) return;
  cerrarMenusPizarra();
  if (b.dataset.pizarra === "ampliar") {
    document.body.classList.toggle("pizarra-amplia");
    b.setAttribute("aria-pressed", String(document.body.classList.contains("pizarra-amplia")));
    return;
  }
  if (!lienzo?.listo) return;
  switch (b.dataset.pizarra) {
    case "adhesiva": lienzo.adhesiva(Number(b.dataset.color) || 0); break;
    case "plantilla": lienzo.plantilla(b.dataset.plantilla); break;
    case "enlazar": {
      if (!lienzo.hayEleccion()) { mostrarToast("Primero toca una tarjeta (o lo que quieras enlazar)."); break; }
      const yo = lienzo;
      const id = await elegirNota({ titulo: "¿A qué nota la enlazo?", filtro: (x) => x.id !== yo.pid });
      if (!id || lienzo !== yo) break;
      yo.enlazar(`#nota=${id}`);
      mostrarToast(`Enlazada a «${tituloDe(buscarNota(id))}». Toca el ícono de enlace para abrirla.`);
      break;
    }
    case "convertir": {
      const lineas = lienzo.textoElegido();
      if (!lineas.length) { mostrarToast("Primero toca una tarjeta con texto."); break; }
      const pizarra = buscarNota(lienzo.pid);
      const ahora = Date.now();
      const [primera, ...resto] = lineas.join("\n").split("\n");
      const nueva = { id: nuevoId(), titulo: primera.trim().slice(0, 160), md: resto.join("\n").trim(), cuadernoId: pizarra.cuadernoId,
        etiquetas: [...pizarra.etiquetas], fijada: false, creada: ahora, editada: ahora, recordatorio: null, papelera: null };
      estado.datos.notas.push(nueva);
      lienzo.enlazar(`#nota=${nueva.id}`);
      guardar();
      pintarLateral();
      pintarLista();
      mostrarToast(`Nota creada: «${tituloDe(nueva)}». La tarjeta quedó enlazada a ella.`);
      break;
    }
  }
});
document.addEventListener("click", (e) => { if (!e.target.closest("#barra-pizarra")) cerrarMenusPizarra(); });

// ---------- elegir una nota (para enlazar o mostrar una pizarra) ----------
function elegirNota({ titulo, filtro = () => true }) {
  return new Promise((resolver) => {
    const dlg = $("#dialogo-elegir-nota");
    const campo = $("#buscar-elegir-nota");
    const lista = $("#lista-elegir-nota");
    $("#titulo-elegir-nota").textContent = titulo;
    campo.value = "";
    let elegida = null;
    const pintar = () => {
      const q = normalizar(campo.value.trim()).split(/\s+/).filter(Boolean);
      const notas = notasVivas().filter(filtro)
        .filter((n) => { const t = normalizar(`${tituloDe(n)} ${cuerpoDe(n)}`); return q.every((p) => t.includes(p)); })
        .sort((a, b) => b.editada - a.editada).slice(0, 60);
      lista.innerHTML = notas.length ? notas.map((n) => `<button type="button" class="fila-elegir" data-elegir="${n.id}">
          ${esPizarra(n) ? `<span class="marca-pizarra">${icono(n.modo === "mano" ? "mano" : "tablero")}</span>` : ""}
          <span class="nombre">${escapar(tituloDe(n))}</span><span class="sutil">${escapar(ruta(n.cuadernoId).join(" › "))}</span></button>`).join("")
        : `<p class="vacio">Nada coincide.</p>`;
    };
    const alEscribir = () => pintar();
    const alTeclear = (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      const primera = lista.querySelector("[data-elegir]");
      if (primera) { elegida = primera.dataset.elegir; dlg.close(); }
    };
    const alTocar = (e) => {
      const b = e.target.closest("[data-elegir]");
      if (!b) return;
      elegida = b.dataset.elegir;
      dlg.close();
    };
    const alCerrar = () => {
      campo.removeEventListener("input", alEscribir);
      campo.removeEventListener("keydown", alTeclear);
      lista.removeEventListener("click", alTocar);
      dlg.removeEventListener("close", alCerrar);
      resolver(elegida);
    };
    campo.addEventListener("input", alEscribir);
    campo.addEventListener("keydown", alTeclear);
    lista.addEventListener("click", alTocar);
    dlg.addEventListener("close", alCerrar);
    pintar();
    dlg.showModal();
    if (!movil()) campo.focus();
  });
}

// ---------- recordatorio ----------
$("#boton-recordatorio").addEventListener("click", abrirRecordatorio);
$("#boton-estudiar").addEventListener("click", () => {
  const n = notaAbierta && buscarNota(notaAbierta);
  abrirEstudiar({ tarea: n ? tituloDe(n) : "", toast: mostrarToast });
});
function abrirRecordatorio() {
  const n = buscarNota(notaAbierta);
  if (!n || n.papelera) return;
  const f = $("#form-recordatorio");
  f.fecha.value = n.recordatorio?.fecha || sumarDias(hoyISO(), 1);
  f.hora.value = n.recordatorio?.hora || "";
  $("#boton-quitar-recordatorio").classList.toggle("oculto", !n.recordatorio);
  const p = "Notification" in window ? Notification.permission : "no";
  $("#permiso-recordatorio").innerHTML = p === "default"
    ? `<button type="button" class="enlace" data-accion-app="notificaciones">Permitir notificaciones</button> para que el aviso salga aunque estés en otra pestaña.`
    : p === "denied" ? "Las notificaciones están bloqueadas en este navegador: el recordatorio se ve en la app y en Inicio." : "";
  $("#dialogo-recordatorio").showModal();
}
$("#atajos-recordatorio").addEventListener("click", (e) => {
  const b = e.target.closest("[data-dias]");
  if (b) $("#form-recordatorio").fecha.value = sumarDias(hoyISO(), Number(b.dataset.dias));
});
$("#form-recordatorio").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target;
  const n = buscarNota(notaAbierta);
  if (!f.fecha.value) return;
  n.recordatorio = { fecha: f.fecha.value, hora: f.hora.value || null, hecho: false };
  delete n.nueva;
  guardar();
  $("#dialogo-recordatorio").close();
  pintarChipRecordatorio();
  pintarLateral();
  pintarLista();
  mostrarToast(`Te recuerdo ${fechaRelativa(n.recordatorio.fecha)}${n.recordatorio.hora ? ` a las ${horaBonita(n.recordatorio.hora)}` : ""}`);
});
$("#boton-quitar-recordatorio").addEventListener("click", () => {
  const n = buscarNota(notaAbierta);
  n.recordatorio = null;
  guardar();
  $("#dialogo-recordatorio").close();
  pintarChipRecordatorio();
  pintarLateral();
  pintarLista();
});

// Avisos a la hora (con la app abierta o en segundo plano). Cada recordatorio avisa una vez por dispositivo.
async function revisarRecordatorios() {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const avisados = new Set(preferencia("avisados", []));
  const ahora = new Date();
  const hoy = hoyISO(ahora);
  const hhmm = `${String(ahora.getHours()).padStart(2, "0")}:${String(ahora.getMinutes()).padStart(2, "0")}`;
  for (const n of recordatoriosPendientes()) {
    const r = n.recordatorio;
    const clave = `${n.id}|${r.fecha}|${r.hora || ""}`;
    if (avisados.has(clave)) continue;
    // Sin hora: avisa desde las 8 a. m. del día.
    const toca = r.fecha < hoy || (r.fecha === hoy && hhmm >= (r.hora || "08:00"));
    if (!toca) continue;
    avisados.add(clave);
    const titulo = tituloDe(n);
    const cuerpo = cuerpoDe(n).replace(/\s+/g, " ").trim().slice(0, 120) || ruta(n.cuadernoId).join(" › ");
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg) await reg.showNotification(titulo, { body: cuerpo, tag: clave, data: { nota: n.id }, icon: "img/icono-192.png" });
      else new Notification(titulo, { body: cuerpo, tag: clave });
    } catch {}
  }
  guardarPreferencia("avisados", [...avisados].slice(-300));
}

// ---------- cuadernos ----------
let cuadernoEditando = null;
let colorElegido = COLORES[0];
$("#boton-nuevo-cuaderno").addEventListener("click", () => abrirCuaderno(null));

function abrirCuaderno(id) {
  cuadernoEditando = id;
  const c = id ? buscarCuaderno(id) : null;
  const f = $("#form-cuaderno");
  f.reset();
  $("#titulo-cuaderno").textContent = c ? "Editar cuaderno" : "Nuevo cuaderno";
  f.nombre.value = c?.nombre || "";
  const padre = c ? c.padreId || "" : vista.tipo === "cuaderno" ? vista.id : "";
  $("#cuaderno-padre").innerHTML = opcionesCuadernos(padre, { excluir: id, vacio: "— Ninguno (arriba del todo)" });
  colorElegido = c?.color || (padre ? buscarCuaderno(padre)?.color : null) || COLORES[6];
  pintarColores();
  const deSemestre = !!c?.origen;
  f.nombre.readOnly = deSemestre;
  $("#cuaderno-padre").disabled = deSemestre;
  const n = c ? notasVivas().filter((x) => descendientes(c.id).has(x.cuadernoId)).length : 0;
  $("#ayuda-cuaderno").textContent = deSemestre
    ? "Viene de Semestre: el nombre y el lugar se cambian allá. Aquí puedes cambiarle el color."
    : c && CUADERNOS_INICIALES().some((x) => x.id === c.id) ? "Es uno de los cuadernos de partida; puedes renombrarlo." : "";
  $("#boton-borrar-cuaderno").classList.toggle("oculto", !c || deSemestre);
  $("#boton-borrar-cuaderno").dataset.notas = n;
  $("#error-cuaderno").textContent = "";
  $("#dialogo-cuaderno").showModal();
  if (!c) f.nombre.focus();
}

function pintarColores() {
  $("#cuaderno-colores").innerHTML = COLORES.map((x) => `<button type="button" class="color-opcion" style="background:${x}" data-color="${x}" aria-pressed="${x === colorElegido}" aria-label="Color ${x}"></button>`).join("");
}
$("#cuaderno-colores").addEventListener("click", (e) => {
  const b = e.target.closest("[data-color]");
  if (b) { colorElegido = b.dataset.color; pintarColores(); }
});

$("#form-cuaderno").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target;
  const nombre = f.nombre.value.trim();
  const padreId = $("#cuaderno-padre").value || null;
  if (!nombre) { $("#error-cuaderno").textContent = "Ponle nombre."; return; }
  const repetido = estado.datos.cuadernos.some((c) => c.id !== cuadernoEditando && (c.padreId || null) === padreId && normalizar(c.nombre) === normalizar(nombre) && !c.archivado);
  if (repetido) { $("#error-cuaderno").textContent = "Ya hay un cuaderno con ese nombre ahí."; return; }
  if (cuadernoEditando) {
    const c = buscarCuaderno(cuadernoEditando);
    if (!c.origen) { c.nombre = nombre; c.padreId = padreId; }
    c.color = colorElegido;
  } else {
    const c = { id: nuevoId(), nombre, padreId, color: colorElegido, orden: hijos(padreId).length };
    estado.datos.cuadernos.push(c);
    if (padreId) plegados.delete(padreId);
    cuadernoEditando = c.id;
  }
  guardar();
  $("#dialogo-cuaderno").close();
  irA({ tipo: "cuaderno", id: cuadernoEditando });
  if (notaAbierta) pintarHoja();
});

$("#boton-borrar-cuaderno").addEventListener("click", () => {
  const c = buscarCuaderno(cuadernoEditando);
  if (!c) return;
  const ids = descendientes(c.id);
  const notas = notasVivas().filter((n) => ids.has(n.cuadernoId));
  const destino = c.padreId || "ideas";
  const texto = notas.length
    ? `¿Borrar «${c.nombre}»${ids.size > 1 ? " y los cuadernos que tiene adentro" : ""}? Sus ${notas.length} ${notas.length === 1 ? "nota pasa" : "notas pasan"} a «${buscarCuaderno(destino).nombre}».`
    : `¿Borrar «${c.nombre}»${ids.size > 1 ? " y los cuadernos que tiene adentro" : ""}?`;
  if (!confirm(texto)) return;
  for (const n of estado.datos.notas) if (ids.has(n.cuadernoId)) n.cuadernoId = destino;
  const fijos = new Set(CUADERNOS_INICIALES().map((x) => x.id));
  // Los de partida no se borran del todo (volverían a aparecer en otro dispositivo): se archivan.
  estado.datos.cuadernos = estado.datos.cuadernos.filter((x) => !ids.has(x.id) || fijos.has(x.id) || x.origen);
  for (const x of estado.datos.cuadernos) if (ids.has(x.id)) x.archivado = true;
  guardar();
  $("#dialogo-cuaderno").close();
  irA({ tipo: "cuaderno", id: destino });
});

// ---------- búsqueda ----------
let temporizadorBusqueda;
$("#campo-buscar").addEventListener("input", (e) => {
  clearTimeout(temporizadorBusqueda);
  temporizadorBusqueda = setTimeout(() => {
    busqueda = e.target.value.trim();
    mostrarPanel("lista");
    pintarLateral();
    pintarLista();
  }, 120);
});
$("#campo-buscar").addEventListener("keydown", (e) => {
  if (e.key === "Escape") { e.target.value = ""; busqueda = ""; pintarLateral(); pintarLista(); e.target.blur(); }
  if (e.key === "Enter") { const p = $("#notas [data-nota]"); if (p) abrirNota(p.dataset.nota); }
});

// Atajos: N nueva nota, / buscar.
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (document.activeElement?.closest?.("input, textarea, select, [contenteditable='true'], dialog[open], .excalidraw")) return;
  if (document.body.classList.contains("con-pizarra") && document.activeElement?.closest?.("#lienzo-pizarra")) return;
  if (e.key === "n" || e.key === "N") { e.preventDefault(); nuevaNota(); }
  else if (e.key === "/") { e.preventDefault(); $("#campo-buscar").focus(); }
});

$("#boton-menu").addEventListener("click", () => {
  document.body.dataset.panel = document.body.dataset.panel === "lateral" ? "lista" : "lateral";
});
// En el celular, tocar fuera del panel de cuadernos lo cierra.
$("main").addEventListener("click", (e) => {
  if (document.body.dataset.panel === "lateral" && !e.target.closest("#lateral")) document.body.dataset.panel = "lista";
});

// ---------- pintar todo ----------
function pintarTodo({ recargarHoja = false } = {}) {
  if (!vistaValida()) vista = { tipo: "todas" };
  if (notaAbierta && !buscarNota(notaAbierta)) { notaAbierta = null; recargarHoja = false; }
  pintarLateral();
  pintarLista();
  pintarHoja({ recargar: recargarHoja });
}

// ---------- estado de sincronización ----------
const TEXTO_SYNC = {
  [ESTADOS.SIN_CONFIGURAR]: "Sin conectar",
  [ESTADOS.BLOQUEADO]: "Falta contraseña",
  [ESTADOS.SINCRONIZADO]: "Sincronizado",
  [ESTADOS.PENDIENTE]: "Guardando…",
  [ESTADOS.SINCRONIZANDO]: "Sincronizando…",
  [ESTADOS.ERROR]: "Error",
  [ESTADOS.SIN_CONEXION]: "Sin conexión",
};

const CHECK_SYNC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path class="mv-trazo" pathLength="1" d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
function pintarEstadoSync(e, mensaje) {
  const b = $("#boton-sync");
  // Al quedar sincronizado, el check se dibuja (efecto 12); se vuelve a pintar solo si antes no lo estaba.
  if (e === ESTADOS.SINCRONIZADO && b.dataset.estado !== e) $(".check-sync", b).innerHTML = CHECK_SYNC;
  b.dataset.estado = e;
  $(".texto", b).textContent = TEXTO_SYNC[e] || e;
  b.title = mensaje || TEXTO_SYNC[e] || "";
  let html = "";
  if (e === ESTADOS.ERROR) {
    html = `<div class="aviso alerta mv-aviso"><p><b>No se pudo sincronizar.</b> ${escapar(mensaje)} Tus notas siguen guardadas en este dispositivo.</p>
      <button class="boton" data-accion-app="reintentar">Reintentar</button></div>`;
  } else if (e === ESTADOS.BLOQUEADO) {
    html = `<div class="aviso alerta mv-aviso"><p>${escapar(mensaje || "Escribe tu contraseña de cifrado para sincronizar en este dispositivo.")}</p>
      <button class="boton primario" data-accion-app="desbloquear">Escribir contraseña</button></div>`;
  } else if (e === ESTADOS.SIN_CONFIGURAR && !preferencia("aviso-sync-oculto", false)) {
    html = `<div class="aviso mv-aviso"><p>Tus notas están guardadas solo en este dispositivo. Conecta tu repo privado de GitHub para tenerlas también en el PC o el celular.</p>
      <button class="boton primario" data-accion-app="conectar">Conectar</button>
      <button class="boton fantasma" data-accion-app="ocultar-aviso-sync">Después</button></div>`;
  }
  // Solo se repinta si cambió, para que el aviso no vuelva a entrar con cada guardado.
  const avisos = $("#avisos");
  if (avisos.dataset.html !== html) { avisos.innerHTML = html; avisos.dataset.html = html; }
  if ($("#dialogo-ajustes").open) pintarAjustesSync();
}

// ---------- toast ----------
let temporizadorToast;
function mostrarToast(texto, { deshacer = null } = {}) {
  document.querySelector(".toast")?.remove();
  const t = document.createElement("div");
  t.className = "toast mv-aviso";
  t.setAttribute("role", "status");
  t.innerHTML = `<span>${escapar(texto)}</span>${deshacer ? `<button>Deshacer</button>` : ""}`;
  if (deshacer) $("button", t).onclick = () => { deshacer(); t.remove(); };
  (document.querySelector("dialog[open]") || document.body).append(t);
  clearTimeout(temporizadorToast);
  temporizadorToast = setTimeout(() => (Mv() ? Mv().quitar(t) : t.remove()), deshacer ? 6000 : 3500);
}

ganchos.guardar = guardar;
ganchos.pintar = () => pintarTodo();
ganchos.toast = mostrarToast;

// ---------- clics generales ----------
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-accion-app]");
  if (b) {
    switch (b.dataset.accionApp) {
      case "conectar": abrirConectar(); break;
      case "desbloquear": sync.sincronizar({ interactivo: true }); break;
      case "reintentar": case "sincronizar-ya": sync.sincronizar({ interactivo: true }); break;
      case "olvidar-clave":
        if (confirm("¿Olvidar la contraseña en este dispositivo? Se pedirá otra vez al sincronizar.")) sync.olvidarContrasena();
        break;
      case "ocultar-aviso-sync": {
        guardarPreferencia("aviso-sync-oculto", true);
        const avisos = $("#avisos");
        avisos.dataset.html = "";
        const aviso = avisos.firstElementChild;
        if (aviso && Mv()) Mv().quitar(aviso); else avisos.innerHTML = "";
        break;
      }
      case "desconectar":
        if (confirm("¿Desconectar este dispositivo de GitHub? Las notas siguen aquí y en GitHub; solo deja de sincronizar.")) sync.desconectar();
        break;
      case "notificaciones": pedirNotificaciones(); break;
    }
  }
  if (e.target.matches("[data-cerrar]")) e.target.closest("dialog").close();
});

// Cerrar un diálogo tocando el fondo oscuro.
document.querySelectorAll("dialog").forEach((d) =>
  d.addEventListener("click", (e) => {
    if (e.target !== d) return;
    const r = d.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close();
  })
);

// ---------- ajustes ----------
$("#boton-ajustes").addEventListener("click", abrirAjustes);
$("#boton-sync").addEventListener("click", () => {
  if (sync.estado === ESTADOS.SIN_CONFIGURAR) abrirConectar();
  else sync.sincronizar({ interactivo: true });
});

async function abrirAjustes() {
  $("#version").textContent = VERSION;
  pintarAjustesApariencia();
  $("#ajuste-materias").checked = estado.datos.ajustes.materias !== false;
  pintarAjustesSync();
  pintarAjustesNotificaciones();
  pintarAjustesCelular();
  $("#dialogo-ajustes").showModal();
  const sem = await leerSemestre();
  const n = sem ? sem.semestres.reduce((s, x) => s + x.materias.filter((m) => !m.cancelada).length, 0) : 0;
  $("#info-materias").textContent = sem
    ? `Semestre está en este dispositivo: ${n} ${n === 1 ? "materia" : "materias"} en ${sem.semestres.length} ${sem.semestres.length === 1 ? "semestre" : "semestres"}. Quedan dentro de Universidad.`
    : "Semestre no está en este dispositivo (o aún no tiene datos). Los cuadernos que se crearon en otro llegan al sincronizar.";
}

function pintarAjustesApariencia() {
  const a = estado.datos.ajustes;
  for (const b of $("#opciones-tema").children) b.setAttribute("aria-pressed", String(b.dataset.tema === temaDispositivo()));
  // Tono (solo con Sobrio) y Movimiento vienen de la base común: valen para todas tus apps de este equipo.
  const ap = window.Apariencia;
  $("#seccion-tono").classList.toggle("oculto", !ap || a.estilo !== "sobrio");
  $("#seccion-movimiento").classList.toggle("oculto", !ap);
  if (ap) {
    ap.pintarTonos($("#opciones-tono"));
    ap.pintarMovimiento($("#opciones-movimiento"));
  }
  $("#opciones-estilo").innerHTML = ESTILOS.map((x) => `<button type="button" class="estilo-opcion" data-estilo="${x.id}" aria-pressed="${x.id === a.estilo}">
    <span class="mini" style="background:${x.muestra[0]}" aria-hidden="true"><i style="background:${x.muestra[1]}"></i><i style="background:${x.muestra[2]}"></i><i style="background:${x.muestra[3]}"></i></span>
    <span class="nombre-estilo" style="font-family:${x.letra};font-weight:${x.peso}">${x.nombre}</span></button>`).join("");
}

function pintarAjustesNotificaciones() {
  const p = "Notification" in window ? Notification.permission : "no-disponible";
  const textos = {
    granted: "Notificaciones activadas: los recordatorios te avisan a la hora en este dispositivo.",
    denied: "Notificaciones bloqueadas en este navegador. Los recordatorios se ven en la app y en Inicio.",
    default: "Permite las notificaciones para que los recordatorios te avisen a la hora.",
    "no-disponible": "Este navegador no permite notificaciones; los recordatorios se ven en la app y en Inicio.",
  };
  $("#info-notificaciones").textContent = textos[p];
  $("#boton-notificaciones").classList.toggle("oculto", p !== "default");
}

// ---------- avisos al celular (ntfy, los manda el revisor de GitHub Actions) ----------
// El tema se comparte entre tus apps del mismo sitio (Notas y Semestre) para no escribirlo dos veces.
const K_TEMA_COMUN = "apps:ntfyTema";
const temaComun = () => { try { return localStorage.getItem(K_TEMA_COMUN) || ""; } catch { return ""; } };

async function pintarAjustesCelular() {
  const a = estado.datos.ajustes;
  const f = $("#form-ntfy");
  f.activos.checked = a.avisosCelular !== false;
  f.tema.value = a.ntfyTema || "";
  f.servidor.value = a.ntfyServidor && a.ntfyServidor !== "https://ntfy.sh" ? a.ntfyServidor : "";
  f.token.value = a.ntfyToken || "";
  const comun = temaComun();
  const usar = $("#boton-usar-tema");
  usar.classList.toggle("oculto", !comun || comun === a.ntfyTema);
  usar.textContent = "Usar el tema de Semestre";
  let revisor = null;
  try { revisor = (await sync.store.getAllRecords()).find((r) => r.col === "dispositivos" && r.id === "revisor" && !r.deleted); } catch {}
  const enviados = Object.values(revisor?.enviados || {});
  const ultimo = enviados.length ? Math.max(...enviados) : 0;
  $("#info-ntfy").innerHTML = !a.ntfyTema
    ? "Escribe tu tema de ntfy (puede ser el mismo de Vigía) y suscríbete a él en la app ntfy del celular."
    : revisor
      ? `El revisor de GitHub está activo.${ultimo ? ` Último aviso: ${escapar(cuando(ultimo))}.` : ""}`
      : "Falta activar el revisor en GitHub: crea los secretos <code>NOTAS_TOKEN</code> y <code>NOTAS_CLAVE</code> en el repo notas-app (está en el README).";
}

$("#form-ntfy").addEventListener("change", (e) => {
  const f = e.currentTarget;
  Object.assign(estado.datos.ajustes, {
    avisosCelular: f.activos.checked,
    ntfyTema: f.tema.value.trim(),
    ntfyServidor: f.servidor.value.trim() || "https://ntfy.sh",
    ntfyToken: f.token.value.trim(),
  });
  if (estado.datos.ajustes.ntfyTema) { try { localStorage.setItem(K_TEMA_COMUN, estado.datos.ajustes.ntfyTema); } catch {} }
  guardar();
  pintarAjustesCelular();
});
$("#boton-usar-tema").addEventListener("click", () => {
  const f = $("#form-ntfy");
  f.tema.value = temaComun();
  f.dispatchEvent(new Event("change"));
});
$("#boton-probar-ntfy").addEventListener("click", async () => {
  const a = estado.datos.ajustes;
  if (!a.ntfyTema) { mostrarToast("Primero escribe tu tema de ntfy."); return; }
  try {
    const headers = { "Content-Type": "application/json" };
    if (a.ntfyToken) headers.Authorization = `Bearer ${a.ntfyToken}`;
    const r = await fetch((a.ntfyServidor || "https://ntfy.sh").replace(/\/+$/, "") + "/", { method: "POST", headers,
      body: JSON.stringify({ topic: a.ntfyTema, title: "Título de tu nota", message: "Recordatorio de Notas · así te llegarán", tags: ["memo"] }) });
    mostrarToast(r.ok ? "Aviso de prueba enviado" : `ntfy respondió ${r.status}`);
  } catch {
    mostrarToast("No pude conectar con ntfy.");
  }
});

async function pedirNotificaciones() {
  try { await Notification.requestPermission(); } catch {}
  pintarAjustesNotificaciones();
  if ($("#dialogo-recordatorio").open) $("#permiso-recordatorio").textContent = Notification.permission === "granted" ? "Notificaciones activadas." : "";
  revisarRecordatorios();
}

$("#opciones-tema").addEventListener("click", (e) => {
  const b = e.target.closest("[data-tema]");
  if (!b) return;
  try { localStorage.setItem(K_TEMA, b.dataset.tema); } catch {}
  const cambio = () => { aplicarApariencia(); pintarAjustesApariencia(); };
  if (Mv()) Mv().cambiarTema(e, cambio); else cambio();
});

$("#opciones-estilo").addEventListener("click", (e) => {
  const b = e.target.closest("[data-estilo]");
  if (!b) return;
  estado.datos.ajustes.estilo = b.dataset.estilo;
  const cambio = () => { aplicarApariencia(); pintarAjustesApariencia(); };
  if (Mv()) Mv().cambiarTema(e, cambio); else cambio();
  guardar();
});

$("#ajuste-materias").addEventListener("change", async (e) => {
  estado.datos.ajustes.materias = e.target.checked;
  guardar();
  if (e.target.checked) await traerMaterias();
});

function pintarAjustesSync() {
  const c = sync.config;
  const info = $("#info-sync");
  const botones = $("#botones-sync");
  if (!c) {
    info.textContent = "No está conectada. Las notas viven solo en este dispositivo.";
    botones.innerHTML = `<button class="boton primario" data-accion-app="conectar">Conectar con GitHub</button>`;
    return;
  }
  const cuandoSync = sync.ultimaSincronizacion ? new Date(sync.ultimaSincronizacion).toLocaleString("es-CO") : "aún no";
  info.innerHTML = `Conectada a <code>${escapar(c.usuario)}/${escapar(c.repo)}</code> · ${escapar(TEXTO_SYNC[sync.estado])} · última revisión: ${escapar(cuandoSync)}`;
  botones.innerHTML = `
    <button class="boton" data-accion-app="sincronizar-ya">Sincronizar ahora</button>
    ${sync.estado === ESTADOS.BLOQUEADO ? `<button class="boton" data-accion-app="desbloquear">Escribir contraseña</button>` : ""}
    <button class="boton" data-accion-app="conectar">Cambiar conexión</button>
    <button class="boton" data-accion-app="olvidar-clave">Olvidar contraseña aquí</button>
    <button class="boton peligro" data-accion-app="desconectar">Desconectar</button>`;
}

// ---------- conectar / contraseña ----------
function abrirConectar() {
  const f = $("#form-conectar");
  const c = sync.config;
  if (c) { f.usuario.value = c.usuario; f.repo.value = c.repo; }
  $("#error-conectar").textContent = "";
  $("#dialogo-conectar").showModal();
}

$("#form-conectar").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  const boton = $("#boton-conectar-ok");
  boton.disabled = true;
  boton.textContent = "Probando…";
  $("#error-conectar").textContent = "";
  try {
    $("#dialogo-conectar").close();
    await sync.configurar({ usuario: f.usuario.value, repo: f.repo.value, token: f.token.value });
    f.token.value = "";
    if (sync.estado === ESTADOS.SINCRONIZADO) mostrarToast("Conectado con GitHub");
  } catch (err) {
    $("#error-conectar").textContent = err.message || String(err);
    $("#dialogo-conectar").showModal();
  } finally {
    boton.disabled = false;
    boton.textContent = "Conectar";
  }
});

function pedirContrasena({ isNew }) {
  return new Promise((resolver) => {
    const dlg = $("#dialogo-desbloquear");
    const f = $("#form-desbloquear");
    f.reset();
    $("#titulo-contrasena").textContent = isNew ? "Crea una contraseña de cifrado" : "Escribe tu contraseña de cifrado";
    $("#texto-contrasena").textContent = isNew
      ? "Cifra tus notas antes de subirlas a GitHub. Usa la misma en el PC y en el celular. Si la pierdes, no se pueden recuperar."
      : "Es la contraseña con la que cifraste tus notas en tu otro dispositivo.";
    $("#repetir-contrasena").classList.toggle("oculto", !isNew);
    f.repetir.required = !!isNew;
    $("#error-desbloquear").textContent = "";
    const terminar = (valor) => {
      f.removeEventListener("submit", enviar);
      dlg.removeEventListener("close", cerrar);
      if (dlg.open) dlg.close();
      resolver(valor);
    };
    const enviar = (e) => {
      e.preventDefault();
      if (isNew && f.contrasena.value.length < 8) { $("#error-desbloquear").textContent = "Usa al menos 8 caracteres."; return; }
      if (isNew && f.contrasena.value !== f.repetir.value) { $("#error-desbloquear").textContent = "Las contraseñas no coinciden."; return; }
      terminar(f.contrasena.value);
    };
    const cerrar = () => terminar(null);
    f.addEventListener("submit", enviar);
    dlg.addEventListener("close", cerrar);
    dlg.showModal();
    f.contrasena.focus();
  });
}

// ---------- respaldo y exportar ----------
function descargar(nombre, contenido, tipo) {
  const blob = contenido instanceof Blob ? contenido : new Blob([contenido], { type: tipo });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const fechaArchivo = () => new Date().toISOString().slice(0, 10);

$("#boton-exportar").addEventListener("click", async () => {
  vaciarTodo();
  const p = hayPizarras() ? await pizarras().catch(() => null) : null;
  descargar(`notas-respaldo-${fechaArchivo()}.json`,
    JSON.stringify({ app: "notas", version: VERSION, exportado: new Date().toISOString(), datos: estado.datos,
      ...(p ? { pizarras: p.datos } : {}) }, null, 2), "application/json");
});

// Una pizarra como archivo .excalidraw (se abre en excalidraw.com o en Obsidian con su complemento).
function excalidrawDe(d, id) {
  const archivos = {};
  for (const f of archivosDe(d, id)) archivos[f.id] = f;
  return JSON.stringify({ type: "excalidraw", version: 2, source: "https://airktcher27.github.io/notas-app/",
    elements: elementosDe(d, id), appState: { viewBackgroundColor: d.escenas[id]?.fondo || "#ffffff", gridSize: 20 }, files: archivos }, null, 2);
}
function bytesDeDataURL(url) {
  const b = atob(url.slice(url.indexOf(",") + 1));
  const u = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  return u;
}

// Todas las notas como archivos .md en carpetas por cuaderno (sirve para abrirlas en Obsidian u otro editor).
$("#boton-exportar-md").addEventListener("click", async () => {
  vaciarTodo();
  const usados = new Set();
  const p = hayPizarras() ? await pizarras().catch(() => null) : null;
  const archivos = [];
  for (const n of notasVivas()) {
    const carpeta = ruta(n.cuadernoId).map(nombreArchivo).join("/");
    const ext = esPizarra(n) ? ".excalidraw" : ".md";
    let base = `${carpeta}/${nombreArchivo(tituloDe(n))}`;
    for (let i = 2; usados.has(base); i++) base = `${carpeta}/${nombreArchivo(tituloDe(n))} ${i}`;
    usados.add(base);
    const fecha = new Date(n.editada);
    if (!esPizarra(n)) { archivos.push({ nombre: `${base}${ext}`, contenido: markdownDe(n), fecha }); continue; }
    if (!p) continue;
    archivos.push({ nombre: `${base}${ext}`, contenido: excalidrawDe(p.datos, n.id), fecha });
    const mini = miniaturaDe(n.id);
    if (mini) archivos.push({ nombre: `${base}.png`, contenido: bytesDeDataURL(mini), fecha });
  }
  if (!archivos.length) { mostrarToast("Aún no hay notas para descargar."); return; }
  descargar(`notas-${fechaArchivo()}.zip`, zip(archivos), "application/zip");
});

$("#archivo-importar").addEventListener("change", async (e) => {
  const archivo = e.target.files[0];
  e.target.value = "";
  if (!archivo) return;
  try {
    const json = JSON.parse(await archivo.text());
    const nuevos = json.app === "notas" ? json.datos : json;
    if (!nuevos || !Array.isArray(nuevos.notas)) throw new Error("formato");
    if (!confirm("Esto reemplaza todas las notas actuales por las del respaldo. ¿Seguir?")) return;
    const antes = clonar(estado.datos);
    const conPizarras = json.pizarras && typeof json.pizarras === "object";
    const p = conPizarras || hayPizarras() ? await pizarras().catch(() => null) : null;
    const pizarrasAntes = p ? clonar(p.datos) : null;
    cerrarNota();
    estado.datos = normalizarDatos(nuevos);
    notaAbierta = null;
    if (p && conPizarras) p.guardar({ escenas: {}, elementos: {}, archivos: {}, ...clonar(json.pizarras) });
    guardar();
    aplicarApariencia();
    pintarTodo();
    $("#dialogo-ajustes").close();
    mostrarToast("Respaldo restaurado", { deshacer: () => {
      estado.datos = antes;
      if (p && conPizarras) p.guardar(pizarrasAntes);
      guardar();
      pintarTodo();
    } });
  } catch {
    mostrarToast("Ese archivo no es un respaldo de Notas.");
  }
});

// ---------- materias de Semestre ----------
async function traerMaterias() {
  if (estado.datos.ajustes.materias === false) return;
  const sem = await leerSemestre();
  if (aplicarMaterias(estado.datos, sem)) {
    guardar();
    pintarLateral();
    if (notaAbierta) pintarHoja();
  }
}

// Lo que lleva más de 30 días en la papelera se borra.
function limpiarPapelera() {
  const limite = Date.now() - DIAS_PAPELERA * 864e5;
  const viejas = estado.datos.notas.filter((n) => n.papelera && n.papelera <= limite);
  if (!viejas.length) return;
  borrarPizarras(viejas.filter(esPizarra).map((n) => n.id));
  const ids = new Set(viejas.map((n) => n.id));
  estado.datos.notas = estado.datos.notas.filter((n) => !ids.has(n.id));
  guardar();
}

// ---------- arranque ----------
estado.datos = normalizarDatos(clonar(sync.datos));
aplicarApariencia();
limpiarPapelera();
if (!vistaValida()) vista = { tipo: "todas" };
// Abrir directo una nota (desde Inicio o un aviso): …/notas-app/#nota=<id>
const pedida = new URLSearchParams(location.hash.slice(1)).get("nota");
const recordada = pedida || (!movil() && preferencia("abierta", null));
if (recordada && buscarNota(recordada)) notaAbierta = recordada;
if (pedida) history.replaceState(null, "", location.pathname);
pintarTodo({ recargarHoja: true });
if (pedida && movil()) document.body.dataset.panel = "hoja";
listo = true;
pintarEstadoSync(sync.estado, sync.mensaje);
sync.iniciar();
if (hayPizarras()) pizarras().catch(() => {});
traerMaterias();
revisarRecordatorios();
setInterval(revisarRecordatorios, 30000);

// Con Notas ya abierta, un enlace …/#nota=<id> (desde Eco o Inicio) abre esa nota.
window.addEventListener("hashchange", () => {
  const id = new URLSearchParams(location.hash.slice(1)).get("nota");
  if (!id) return;
  history.replaceState(null, "", location.pathname);
  if (buscarNota(id)) abrirNota(id);
});

// Al volver a la app: materias nuevas en Semestre, recordatorios y "hoy/ayer".
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") { vaciarTodo(); return; }
  traerMaterias();
  revisarRecordatorios();
  if (!escribiendo()) { pintarLateral(); pintarLista(); }
});
window.addEventListener("pagehide", () => vaciarTodo());

if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
