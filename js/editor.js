// Editor visual: escribes con formato (negrita, títulos, listas, casillas…) y por dentro se guarda en Markdown.
//
// - Markdown → HTML con marked; HTML → Markdown con turndown (los dos van en js/vendor, licencia MIT).
// - Atajos al escribir: "# " título, "## " subtítulo, "- " lista, "1. " numerada, "[] " casilla, "> " cita, "```" código.
// - Al pegar desde otra página, el texto pasa por Markdown: se conserva el formato y se descarta lo demás.
import { marked } from "./vendor/marked.js";
import TurndownService from "./vendor/turndown.js";
import { escapar } from "./nucleo.js";

// Pizarras dentro de una nota de texto: en el Markdown van como ![título](pizarra:<id>) y se ven como
// la imagen de la pizarra. app.js pone aquí de dónde sale esa imagen.
export const incrustadas = { miniatura: (_id) => null };
const SIN_MINIATURA = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="480" height="200"><rect width="480" height="200" rx="14" fill="#eef0f3"/><text x="240" y="108" font-family="system-ui,sans-serif" font-size="18" fill="#5c646e" text-anchor="middle">Pizarra (ábrela para verla)</text></svg>')}`;
const ES_PIZARRA = /^pizarra:([\w-]+)$/;
const imgPizarra = (id, titulo) => `<img src="${escapar(incrustadas.miniatura(id) || SIN_MINIATURA)}" alt="${escapar(titulo || "Pizarra")}" data-pizarra="${escapar(id)}" class="pizarra-incrustada" title="Abrir la pizarra" draggable="false">`;

// ---------- Markdown → HTML ----------
const SEGURO = /^(https?:|mailto:|tel:|#|\/|\.\/|\.\.\/)/i;
marked.use({
  gfm: true,
  breaks: true,
  renderer: {
    // HTML escrito a mano dentro de una nota se muestra como texto (nunca se ejecuta).
    html({ text }) { return escapar(text); },
    checkbox({ checked }) { return `<input type="checkbox"${checked ? " checked" : ""}>`; },
    link({ href, title, tokens }) {
      const texto = this.parser.parseInline(tokens);
      if (!SEGURO.test(href || "")) return texto;
      return `<a href="${escapar(href)}"${title ? ` title="${escapar(title)}"` : ""} target="_blank" rel="noopener">${texto}</a>`;
    },
    image({ href, text }) {
      const pz = ES_PIZARRA.exec(href || "");
      if (pz) return imgPizarra(pz[1], text);
      if (!/^(https?:|data:image\/)/i.test(href || "")) return escapar(text || "");
      return `<img src="${escapar(href)}" alt="${escapar(text || "")}" loading="lazy">`;
    },
  },
});

export function mdAHtml(md) {
  const html = marked.parse(String(md || ""));
  return html.trim() ? html : "<p><br></p>";
}

// ---------- HTML → Markdown ----------
const td = new TurndownService({
  headingStyle: "atx",
  bulletListMarker: "-",
  codeBlockStyle: "fenced",
  emDelimiter: "*",
  strongDelimiter: "**",
  hr: "---",
});
td.addRule("casilla", {
  filter: (n) => n.nodeName === "INPUT" && n.type === "checkbox",
  replacement: (_c, n) => (n.checked ? "[x] " : "[ ] "),
});
// "- elemento" (turndown pone "-   elemento"); las casillas quedan "- [ ] texto".
td.addRule("elemento", {
  filter: "li",
  replacement: (contenido, n) => {
    const padre = n.parentNode;
    // Dos listas seguidas se escriben con marcas distintas (- y *, o 1. y 1)); si no, Markdown las junta en una.
    let seguidas = 0;
    for (let s = padre.previousElementSibling; s && s.nodeName === padre.nodeName; s = s.previousElementSibling) seguidas++;
    let prefijo = seguidas % 2 ? "* " : "- ";
    if (padre.nodeName === "OL") {
      const inicio = Number(padre.getAttribute("start")) || 1;
      prefijo = `${inicio + Array.prototype.indexOf.call(padre.children, n)}${seguidas % 2 ? ")" : "."} `;
    }
    const sangria = " ".repeat(prefijo.length);
    const c = contenido.replace(/^\n+/, "").replace(/\n+$/, "\n").replace(/^\[( |x)\]\s+/, "[$1] ").replace(/\n/gm, `\n${sangria}`);
    return prefijo + c + (n.nextSibling && !/\n$/.test(c) ? "\n" : "");
  },
});
// El <br> que el editor deja al final de una línea no es un salto de línea de verdad.
td.addRule("brFinal", {
  filter: (n) => {
    if (n.nodeName !== "BR") return false;
    let s = n.nextSibling;
    while (s && s.nodeType === 3 && !s.textContent.trim()) s = s.nextSibling;
    return !s;
  },
  replacement: () => "",
});
td.addRule("pizarra", {
  filter: (n) => n.nodeName === "IMG" && n.hasAttribute("data-pizarra"),
  replacement: (_c, n) => `![${(n.getAttribute("alt") || "Pizarra").replace(/[\[\]]/g, "")}](pizarra:${n.getAttribute("data-pizarra")})`,
});
td.addRule("tachado", { filter: ["del", "s", "strike"], replacement: (c) => `~~${c}~~` });
td.addRule("resaltado", { filter: ["mark"], replacement: (c) => `==${c}==` });
// Párrafos vacíos que deja el editor ("<p><br></p>") no se convierten en líneas en blanco de más.
td.addRule("vacio", {
  filter: (n) => (n.nodeName === "P" || n.nodeName === "DIV") && !n.textContent.trim() && !n.querySelector("img,input"),
  replacement: () => "\n\n",
});
// Los <div> que crea Chrome al apretar Enter cuentan como párrafos.
td.addRule("div", { filter: (n) => n.nodeName === "DIV" && n.parentNode?.nodeName !== "LI", replacement: (c) => `\n\n${c}\n\n` });

export function htmlAMd(html) {
  return td.turndown(html || "").replace(/\n{3,}/g, "\n\n").trim();
}

// ---------- el editor ----------
// crearEditor(div, { alCambiar(md) }) → { poner(md), md(), enfocar() }
export function crearEditor(area, barra, { alCambiar, alAbrirPizarra = null }) {
  area.contentEditable = "true";
  area.spellcheck = true;
  try { document.execCommand("defaultParagraphSeparator", false, "p"); } catch {}

  let temporizador;
  const avisar = () => {
    clearTimeout(temporizador);
    temporizador = setTimeout(() => alCambiar(htmlAMd(area.innerHTML)), 500);
  };
  // Guardar ya (al cambiar de nota o cerrar la página).
  const vaciar = () => {
    if (!temporizador) return;
    clearTimeout(temporizador);
    temporizador = null;
    alCambiar(htmlAMd(area.innerHTML));
  };

  area.addEventListener("input", (e) => {
    if (e.inputType === "insertParagraph") casillaEnLineaNueva();
    avisar();
    pintarBarra();
  });

  // Dónde estaba el cursor (para insertar una pizarra desde el menú, que le quita el foco al texto).
  let ultimoRango = null;
  document.addEventListener("selectionchange", () => {
    const sel = document.getSelection();
    if (sel.rangeCount && area.contains(sel.getRangeAt(0).commonAncestorContainer)) ultimoRango = sel.getRangeAt(0).cloneRange();
  });

  // Marcar una casilla cuenta como cambio.
  area.addEventListener("click", (e) => {
    const pz = e.target.closest("img[data-pizarra]");
    if (pz && alAbrirPizarra) { e.preventDefault(); alAbrirPizarra(pz.dataset.pizarra); return; }
    if (e.target.matches('input[type="checkbox"]')) {
      e.target.toggleAttribute("checked", e.target.checked);
      avisar();
    }
    const a = e.target.closest("a[href]");
    if (a && (e.ctrlKey || e.metaKey)) { e.preventDefault(); window.open(a.href, "_blank", "noopener"); }
  });

  area.addEventListener("keydown", (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === "k") { e.preventDefault(); enlazar(); return; }
    if (mod && e.shiftKey && e.key === "7") { e.preventDefault(); comando("ol"); return; }
    if (mod && e.shiftKey && e.key === "8") { e.preventDefault(); comando("ul"); return; }
    if (mod && e.shiftKey && e.key === "9") { e.preventDefault(); comando("casillas"); return; }
    if (e.key === " " && atajoMarkdown()) { e.preventDefault(); avisar(); return; }
    // Enter en un elemento vacío de una lista: sale de la lista (como en cualquier editor).
    if (e.key === "Enter" && !e.shiftKey) {
      const li = bloqueActual()?.closest("li");
      if (li && !li.textContent.trim() && !li.querySelector("img")) {
        e.preventDefault();
        salirDeLista(li);
        avisar();
        return;
      }
    }
    if (e.key === "Tab") {
      if (bloqueActual()?.closest("li")) { e.preventDefault(); document.execCommand(e.shiftKey ? "outdent" : "indent"); avisar(); }
    }
  });

  area.addEventListener("paste", (e) => {
    const html = e.clipboardData.getData("text/html");
    const texto = e.clipboardData.getData("text/plain");
    e.preventDefault();
    // HTML de otra página → Markdown → HTML limpio. Texto simple → se interpreta como Markdown.
    const limpio = html ? mdAHtml(htmlAMd(html)) : mdAHtml(texto);
    document.execCommand("insertHTML", false, limpio);
    avisar();
  });

  document.addEventListener("selectionchange", () => {
    if (area.contains(document.getSelection()?.anchorNode)) pintarBarra();
  });

  function bloqueActual() {
    const sel = document.getSelection();
    if (!sel?.rangeCount) return null;
    let n = sel.anchorNode;
    if (!area.contains(n)) return null;
    while (n && n !== area && !(n.nodeType === 1 && /^(P|H[1-6]|LI|BLOCKQUOTE|PRE|DIV)$/.test(n.nodeName))) n = n.parentNode;
    return n === area ? null : n;
  }

  // ---------- listas (a mano: el comando del navegador mete listas dentro de párrafos) ----------
  const guardarCursor = () => {
    const s = document.getSelection();
    return s.rangeCount ? { nodo: s.anchorNode, pos: s.anchorOffset } : null;
  };
  const ponerCursor = (c, respaldo) => {
    const s = document.getSelection();
    const r = document.createRange();
    if (c && area.contains(c.nodo)) r.setStart(c.nodo, Math.min(c.pos, c.nodo.nodeType === 3 ? c.nodo.length : c.nodo.childNodes.length));
    else { r.selectNodeContents(respaldo); r.collapse(false); }
    r.collapse(true);
    s.removeAllRanges();
    s.addRange(r);
  };
  // Bloque de primer nivel (hijo directo del área) que contiene el nodo.
  const deArriba = (n) => { while (n && n.parentNode !== area) n = n.parentNode; return n; };
  const esLista = (n) => n?.nodeName === "UL" || n?.nodeName === "OL";

  function hacerLista(tipo, casillas = false) {
    const cursor = guardarCursor();
    const b = bloqueActual();
    const li = b?.closest("li");
    if (li) {
      const lista = li.parentElement;
      const conCasillas = !!lista.querySelector(':scope > li > input[type="checkbox"]');
      if (lista.nodeName === tipo.toUpperCase() && conCasillas === casillas) { salirDeLista(li); return; }
      let destino = lista;
      if (lista.nodeName !== tipo.toUpperCase()) {
        destino = document.createElement(tipo);
        destino.append(...lista.childNodes);
        lista.replaceWith(destino);
      }
      for (const x of destino.children) {
        const cb = x.querySelector(':scope > input[type="checkbox"]');
        if (casillas && !cb) x.prepend(nuevaCasilla(), " ");
        if (!casillas && cb) { cb.nextSibling?.nodeType === 3 && (cb.nextSibling.textContent = cb.nextSibling.textContent.replace(/^\s/, "")); cb.remove(); }
      }
      ponerCursor(cursor, destino.lastElementChild);
      return;
    }
    // Párrafos (los que toca la selección) → elementos de lista.
    const s = document.getSelection();
    const r = s.rangeCount ? s.getRangeAt(0) : null;
    let ini = deArriba(r?.startContainer);
    let fin = deArriba(r?.endContainer);
    if (!ini) {
      document.execCommand("formatBlock", false, "p");
      ini = fin = deArriba(document.getSelection().anchorNode);
      if (!ini) return;
    }
    const bloques = [];
    for (let n = ini; n; n = n.nextSibling) { bloques.push(n); if (n === fin) break; }
    const nueva = document.createElement(tipo);
    ini.before(nueva);
    for (const bl of bloques) {
      if (esLista(bl)) { nueva.append(...bl.childNodes); bl.remove(); continue; }
      const item = document.createElement("li");
      if (bl.nodeType === 1 && /^(P|DIV|H[1-6]|BLOCKQUOTE)$/.test(bl.nodeName)) item.append(...bl.childNodes);
      else item.append(bl.nodeType === 1 && bl.nodeName === "PRE" ? bl.textContent : bl);
      if (bl.parentNode) bl.remove();
      if (!item.textContent && !item.querySelector("br")) item.append(document.createElement("br"));
      if (casillas) item.prepend(nuevaCasilla(), " ");
      nueva.append(item);
    }
    // Pegar con una lista igual justo antes o después.
    for (const vecino of [nueva.previousElementSibling, nueva.nextElementSibling]) {
      if (vecino?.nodeName === nueva.nodeName && !!vecino.querySelector(':scope > li > input[type="checkbox"]') === casillas) {
        if (vecino === nueva.previousElementSibling) { vecino.append(...nueva.childNodes); nueva.remove(); ponerCursor(cursor, vecino.lastElementChild); return; }
        nueva.append(...vecino.childNodes); vecino.remove();
      }
    }
    ponerCursor(cursor, nueva.lastElementChild);
  }

  // Saca un elemento de su lista y lo vuelve párrafo (parte la lista en dos si está en el medio).
  function salirDeLista(li) {
    const lista = li.parentElement;
    if (lista.parentElement?.closest("li")) { document.execCommand("outdent"); return; }
    const cursor = guardarCursor();
    const p = document.createElement("p");
    for (const n of [...li.childNodes]) if (!(n.nodeName === "INPUT" && n.type === "checkbox")) p.append(n);
    if (p.firstChild?.nodeType === 3) p.firstChild.textContent = p.firstChild.textContent.replace(/^\s+/, "");
    if (!p.textContent.trim() && !p.querySelector("img")) p.replaceChildren(document.createElement("br"));
    const despues = [];
    for (let n = li.nextSibling; n; n = n.nextSibling) despues.push(n);
    lista.after(p);
    if (despues.length) {
      const resto = document.createElement(lista.nodeName);
      resto.append(...despues);
      p.after(resto);
    }
    li.remove();
    if (!lista.children.length) lista.remove();
    ponerCursor(cursor && p.contains(cursor.nodo) ? cursor : null, p);
    if (!p.textContent) { const r = document.createRange(); r.setStart(p, 0); r.collapse(true); const s = document.getSelection(); s.removeAllRanges(); s.addRange(r); }
  }

  // "# " al principio de una línea → título, etc.
  function atajoMarkdown() {
    let b = bloqueActual();
    // Texto suelto (sin párrafo alrededor, p. ej. al salir de una lista): primero se vuelve párrafo.
    if (!b && area.contains(document.getSelection()?.anchorNode)) {
      document.execCommand("formatBlock", false, "p");
      b = bloqueActual();
    }
    if (!b || b.nodeName === "PRE") return false;
    const sel = document.getSelection();
    const r = document.createRange();
    r.setStart(b, 0);
    r.setEnd(sel.anchorNode, sel.anchorOffset);
    const antes = r.toString();
    const reglas = {
      "#": () => document.execCommand("formatBlock", false, "h1"),
      "##": () => document.execCommand("formatBlock", false, "h2"),
      "###": () => document.execCommand("formatBlock", false, "h3"),
      "-": () => hacerLista("ul"),
      "*": () => hacerLista("ul"),
      "1.": () => hacerLista("ol"),
      ">": () => document.execCommand("formatBlock", false, "blockquote"),
      "[]": () => hacerLista("ul", true),
      "[ ]": () => hacerLista("ul", true),
      "```": () => document.execCommand("formatBlock", false, "pre"),
    };
    if (!(antes in reglas) || b.nodeName === "LI" && antes !== "[]" && antes !== "[ ]") return false;
    // Borra lo escrito ("# ") y aplica el formato.
    r.deleteContents();
    if (!b.textContent && !b.querySelector("br")) b.append(document.createElement("br"));
    const s = document.createRange();
    s.setStart(b, 0);
    s.collapse(true);
    sel.removeAllRanges();
    sel.addRange(s);
    reglas[antes]();
    return true;
  }

  // Lista de casillas: si estás en una, Enter crea otra casilla.
  function casillaEnLineaNueva() {
    const li = bloqueActual()?.closest("li");
    if (!li) return;
    const anterior = li.previousElementSibling;
    if (anterior?.querySelector(':scope > input[type="checkbox"]') && !li.querySelector(':scope > input[type="checkbox"]')) {
      li.querySelectorAll('input[type="checkbox"]').forEach((x) => x.remove());
      const espacio = document.createTextNode("\u00a0");
      li.prepend(nuevaCasilla(), espacio);
      // El cursor va después de la casilla, no antes.
      const r = document.createRange();
      r.setStart(espacio, 1);
      r.collapse(true);
      const s = document.getSelection();
      s.removeAllRanges();
      s.addRange(r);
    }
  }
  const nuevaCasilla = () => Object.assign(document.createElement("input"), { type: "checkbox" });

  function enlazar() {
    const sel = document.getSelection();
    const url = prompt("Dirección del enlace (https://…)", "https://");
    if (!url || url === "https://") return;
    if (!SEGURO.test(url)) { alert("Usa una dirección que empiece por https://"); return; }
    if (sel.isCollapsed) document.execCommand("insertHTML", false, `<a href="${escapar(url)}">${escapar(url)}</a>`);
    else document.execCommand("createLink", false, url);
    avisar();
  }

  function comando(c) {
    area.focus();
    switch (c) {
      case "negrita": document.execCommand("bold"); break;
      case "cursiva": document.execCommand("italic"); break;
      case "tachado": document.execCommand("strikeThrough"); break;
      case "h1": case "h2": case "h3": {
        const b = bloqueActual();
        document.execCommand("formatBlock", false, b?.nodeName === c.toUpperCase() ? "p" : c);
        break;
      }
      case "ul": hacerLista("ul"); break;
      case "ol": hacerLista("ol"); break;
      case "cita": {
        const b = bloqueActual();
        document.execCommand("formatBlock", false, b?.closest("blockquote") ? "p" : "blockquote");
        break;
      }
      case "codigo": {
        const sel = document.getSelection();
        const b = bloqueActual();
        if (sel.isCollapsed || b?.nodeName === "PRE") document.execCommand("formatBlock", false, b?.nodeName === "PRE" ? "p" : "pre");
        else document.execCommand("insertHTML", false, `<code>${escapar(sel.toString())}</code>`);
        break;
      }
      case "casillas": hacerLista("ul", true); break;
      case "enlace": enlazar(); return;
      case "linea": document.execCommand("insertHorizontalRule"); break;
      case "limpiar": document.execCommand("removeFormat"); document.execCommand("formatBlock", false, "p"); break;
    }
    avisar();
    pintarBarra();
  }

  // Botones activos según dónde está el cursor.
  function pintarBarra() {
    if (!barra) return;
    const b = bloqueActual();
    const activo = {
      negrita: document.queryCommandState("bold"),
      cursiva: document.queryCommandState("italic"),
      tachado: document.queryCommandState("strikeThrough"),
      h1: b?.nodeName === "H1", h2: b?.nodeName === "H2", h3: b?.nodeName === "H3",
      ul: !!b?.closest("ul") && !b?.closest("li")?.querySelector(':scope > input[type="checkbox"]'),
      ol: !!b?.closest("ol"),
      casillas: !!b?.closest("li")?.querySelector(':scope > input[type="checkbox"]'),
      cita: !!b?.closest("blockquote"),
      codigo: b?.nodeName === "PRE",
    };
    barra.querySelectorAll("[data-formato]").forEach((x) => x.setAttribute("aria-pressed", String(!!activo[x.dataset.formato])));
  }

  barra?.addEventListener("mousedown", (e) => {
    // Que el clic en la barra no le quite la selección al texto.
    if (e.target.closest("[data-formato]")) e.preventDefault();
  });
  barra?.addEventListener("click", (e) => {
    const b = e.target.closest("[data-formato]");
    if (b) comando(b.dataset.formato);
  });

  return {
    poner(md) {
      clearTimeout(temporizador);
      temporizador = null;
      area.innerHTML = mdAHtml(md);
      pintarBarra();
    },
    vaciar,
    // Pone una pizarra (como imagen) donde estaba el cursor, en un párrafo propio.
    insertarPizarra(id, titulo) {
      const p = document.createElement("p");
      p.innerHTML = imgPizarra(id, titulo);
      const r = ultimoRango && area.contains(ultimoRango.commonAncestorContainer) ? ultimoRango : null;
      let bloque = r ? (r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement) : null;
      while (bloque && bloque.parentElement !== area) bloque = bloque.parentElement;
      if (bloque && bloque !== area) {
        if (!bloque.textContent.trim() && !bloque.querySelector("img")) bloque.replaceWith(p);
        else bloque.after(p);
      } else area.append(p);
      if (!p.nextElementSibling) { const vacio = document.createElement("p"); vacio.innerHTML = "<br>"; p.after(vacio); }
      clearTimeout(temporizador);
      temporizador = 1;
      vaciar();
    },
    // Las imágenes de las pizarras cambiaron (se dibujó algo o llegó de otro equipo).
    refrescarPizarras() {
      for (const img of area.querySelectorAll("img[data-pizarra]")) {
        const src = incrustadas.miniatura(img.dataset.pizarra) || SIN_MINIATURA;
        if (img.getAttribute("src") !== src) img.setAttribute("src", src);
      }
    },
    enfocar(alFinal = false) {
      area.focus();
      if (alFinal) {
        const r = document.createRange();
        r.selectNodeContents(area);
        r.collapse(false);
        const sel = document.getSelection();
        sel.removeAllRanges();
        sel.addRange(r);
      }
    },
  };
}
