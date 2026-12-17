// Paquete de la Pizarra de Notas: Excalidraw + React en un solo módulo, sin internet.
// Se arma con `npm run armar` (ver LEEME.md) y se copia a js/vendor/excalidraw-<versión>/.
import React from "react";
import { createRoot } from "react-dom/client";
import {
  Excalidraw, MainMenu, exportToSvg, exportToBlob, convertToExcalidrawElements, serializeAsJSON,
  restoreElements, CaptureUpdateAction, FONT_FAMILY,
} from "@excalidraw/excalidraw";
import "./node_modules/@excalidraw/excalidraw/dist/prod/index.css";

const h = React.createElement;

// Menú principal: sin abrir/guardar archivos ni librerías de internet (Notas guarda y exporta por su cuenta).
function Menu() {
  return h(MainMenu, null,
    h(MainMenu.DefaultItems.SaveAsImage),
    h(MainMenu.DefaultItems.SearchMenu),
    h(MainMenu.DefaultItems.Help),
    h(MainMenu.DefaultItems.ClearCanvas),
    h(MainMenu.Separator),
    h(MainMenu.DefaultItems.ChangeCanvasBackground));
}

// montar(div, props) → { actualizar(props), desmontar() }. Las props van tal cual a <Excalidraw>.
export function montar(contenedor, props) {
  const raiz = createRoot(contenedor);
  let actuales = { ...props };
  const pintar = () => raiz.render(h(Excalidraw, {
    langCode: "es-ES",
    handleKeyboardGlobally: false,
    UIOptions: {
      canvasActions: { loadScene: false, saveToActiveFile: false, export: false, toggleTheme: false, saveAsImage: true, clearCanvas: true, changeViewBackgroundColor: true },
      tools: { image: true },
    },
    ...actuales,
  }, h(Menu)));
  pintar();
  return {
    actualizar(nuevas) { actuales = { ...actuales, ...nuevas }; pintar(); },
    desmontar() { raiz.unmount(); },
  };
}

export { exportToSvg, exportToBlob, convertToExcalidrawElements, serializeAsJSON, restoreElements, CaptureUpdateAction, FONT_FAMILY };
