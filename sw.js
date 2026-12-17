// Permite abrir la app sin internet. Siempre intenta traer la versión nueva primero.
const CACHE = "notas-v0.5.0";
const ARCHIVOS = [
  "./", "index.html", "css/temas.css", "css/estilos.css", "css/gatitos.css",
  "css/fuentes-sobrio.css", "css/movimiento.css", "js/apariencia.js", "js/movimiento.js",
  "fuentes/plus-jakarta-sans-latin-wght-normal.woff2", "fuentes/plus-jakarta-sans-latin-wght-italic.woff2",
  "fuentes/plus-jakarta-sans-latin-ext-wght-normal.woff2", "fuentes/plus-jakarta-sans-latin-ext-wght-italic.woff2",
  "js/app.js", "js/umbral.js", "js/nucleo.js", "js/registros.js", "js/editor.js", "js/semestre.js", "js/zip.js",
  "js/pizarras.js", "js/pizarra.js",
  "js/vendor/marked.js", "js/vendor/turndown.js",
  "js/comun/sync.js", "js/comun/crypto.js", "js/comun/github.js", "js/comun/merge.js",
  "js/comun/store.js", "js/comun/errors.js", "js/comun/documento.js",
  "manifest.webmanifest", "img/icono.svg", "img/icono-192.png",
  "img/gatos/bolsa-sticker.webp", "img/gatos/frasco-sticker.webp",
];

// La pizarra (Excalidraw) va en su propia caché: no cambia entre versiones de Notas, así que no se
// vuelve a bajar con cada actualización. Si sale otra versión de Excalidraw, cambia la carpeta y este nombre.
const PIZARRA = "pizarra-notas-0.18.1";
const CARPETA_PIZARRA = "js/vendor/excalidraw-0.18.1/";
const ARCHIVOS_PIZARRA = [
  "excalidraw.js",
  "partes/chunk-AFDL26LC.js",
  "partes/chunk-CXOPFDXJ.js",
  "partes/chunk-NYAKAUGY.js",
  "partes/chunk-UIRHAS5O.js",
  "partes/chunk-UVB6GHXJ.js",
  "partes/chunk-XXJEGPPQ.js",
  "partes/chunk-YGGOVM7T.js",
  "partes/directory-open-01563666-PSV6I2S7.js",
  "partes/directory-open-4ed118d0-ZUPI55EC.js",
  "partes/en-B4ZKOASM-YS2VIW7W.js",
  "partes/es-ES-U4NZUMDT-GBQW5SFG.js",
  "partes/file-open-002ab408-H3WXTVLL.js",
  "partes/file-open-7c801643-LXLYNYAN.js",
  "partes/file-save-3189631c-GWJJB4VS.js",
  "partes/file-save-745eba88-Q3WG7TFF.js",
  "partes/image-blob-reduce.esm-WJCKQIOJ.js",
  "partes/pica-3F2S5443.js",
  "partes/roundRect-6YYVDAOA.js",
  "partes/sizeCapture-INFHLROL-KOK2K766.js",
  "fonts/Assistant/Assistant-Bold.woff2",
  "fonts/Assistant/Assistant-Medium.woff2",
  "fonts/Assistant/Assistant-Regular.woff2",
  "fonts/Assistant/Assistant-SemiBold.woff2",
  "fonts/Cascadia/CascadiaCode-Regular.woff2",
  "fonts/ComicShanns/ComicShanns-Regular-279a7b317d12eb88de06167bd672b4b4.woff2",
  "fonts/ComicShanns/ComicShanns-Regular-6e066e8de2ac57ea9283adb9c24d7f0c.woff2",
  "fonts/ComicShanns/ComicShanns-Regular-dc6a8806fa96795d7b3be5026f989a17.woff2",
  "fonts/ComicShanns/ComicShanns-Regular-fcb0fc02dcbee4c9846b3e2508668039.woff2",
  "fonts/Excalifont/Excalifont-Regular-349fac6ca4700ffec595a7150a0d1e1d.woff2",
  "fonts/Excalifont/Excalifont-Regular-3f2c5db56cc93c5a6873b1361d730c16.woff2",
  "fonts/Excalifont/Excalifont-Regular-41b173a47b57366892116a575a43e2b6.woff2",
  "fonts/Excalifont/Excalifont-Regular-623ccf21b21ef6b3a0d87738f77eb071.woff2",
  "fonts/Excalifont/Excalifont-Regular-a88b72a24fb54c9f94e3b5fdaa7481c9.woff2",
  "fonts/Excalifont/Excalifont-Regular-b9dcf9d2e50a1eaf42fc664b50a3fd0d.woff2",
  "fonts/Excalifont/Excalifont-Regular-be310b9bcd4f1a43f571c46df7809174.woff2",
  "fonts/Liberation/LiberationSans-Regular.woff2",
  "fonts/Lilita/Lilita-Regular-i7dPIFZ9Zz-WBtRtedDbYE98RXi4EwSsbg.woff2",
  "fonts/Lilita/Lilita-Regular-i7dPIFZ9Zz-WBtRtedDbYEF8RXi4EwQ.woff2",
  "fonts/Nunito/Nunito-Regular-XRXI3I6Li01BKofiOc5wtlZ2di8HDIkhdTA3j6zbXWjgevT5.woff2",
  "fonts/Nunito/Nunito-Regular-XRXI3I6Li01BKofiOc5wtlZ2di8HDIkhdTQ3j6zbXWjgeg.woff2",
  "fonts/Nunito/Nunito-Regular-XRXI3I6Li01BKofiOc5wtlZ2di8HDIkhdTk3j6zbXWjgevT5.woff2",
  "fonts/Nunito/Nunito-Regular-XRXI3I6Li01BKofiOc5wtlZ2di8HDIkhdTo3j6zbXWjgevT5.woff2",
  "fonts/Nunito/Nunito-Regular-XRXI3I6Li01BKofiOc5wtlZ2di8HDIkhdTs3j6zbXWjgevT5.woff2",
  "fonts/Virgil/Virgil-Regular.woff2",
  "excalidraw.css",
  "partes/Assistant-Bold-ZDZZ6JHA.woff2",
  "partes/Assistant-Medium-DZ25RZU3.woff2",
  "partes/Assistant-Regular-PLF2XOGW.woff2",
  "partes/Assistant-SemiBold-CZ5MX6FK.woff2",
].map((x) => CARPETA_PIZARRA + x);

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(ARCHIVOS))
      // La pizarra se guarda aparte y sin frenar la instalación (solo lo que aún no está).
      .then(() => caches.open(PIZARRA)).then((c) => Promise.all(ARCHIVOS_PIZARRA.map((u) => c.match(u).then((ya) => ya || c.add(u)).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

// Todas tus apps comparten el mismo origen (airktcher27.github.io): solo se borran las cachés viejas de ESTA app.
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => (k !== CACHE && k.startsWith("notas-")) || (k !== PIZARRA && k.startsWith("pizarra-notas-")))
      .map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return; // GitHub API: nunca se cachea
  // Archivos de Excalidraw: no cambian nunca (cada versión tiene su carpeta), así que primero la caché.
  if (url.pathname.includes("/js/vendor/excalidraw-")) {
    e.respondWith(
      caches.open(PIZARRA).then((c) => c.match(e.request, { ignoreSearch: true }).then((ya) => ya || fetch(e.request).then((r) => {
        if (r.ok) c.put(e.request, r.clone());
        return r;
      })))
    );
    return;
  }
  e.respondWith(
    fetch(e.request.url, { cache: "no-cache" })
      .then((r) => {
        const copia = r.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copia));
        return r;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});

// Al tocar el aviso de un recordatorio, abre esa nota.
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const id = e.notification.data?.nota;
  const destino = new URL(id ? `./#nota=${id}` : "./", self.registration.scope).href;
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((ventanas) => {
      for (const v of ventanas) {
        if (v.url.startsWith(self.registration.scope) && "focus" in v) { v.navigate(destino).catch(() => {}); return v.focus(); }
      }
      return self.clients.openWindow(destino);
    })
  );
});
