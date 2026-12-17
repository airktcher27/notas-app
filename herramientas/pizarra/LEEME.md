# Cómo se arma la Pizarra

La Pizarra de Notas usa Excalidraw (MIT). Como Notas no tiene paso de compilación, el paquete ya armado
vive en `js/vendor/excalidraw-0.18.1/` y no se toca a mano. Solo hace falta rearmarlo para cambiar de versión.

1. En esta carpeta: `npm install` y luego `npm run armar`.
2. Copia `salida/excalidraw.js`, `salida/excalidraw.css` y `salida/partes/` a una carpeta nueva
   `js/vendor/excalidraw-<versión>/`. Se pueden quitar los idiomas de `partes/` que no sean `en` ni `es-ES`.
3. Copia las letras de `node_modules/@excalidraw/excalidraw/dist/prod/fonts/` a `fonts/` (sin Xiaolai, que pesa 13 MB y es para chino).
4. Cambia la carpeta en `js/pizarra.js` (constante `CARPETA`) y en `sw.js` (`PIZARRA` y su lista).
