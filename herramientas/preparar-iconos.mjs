// Copia las imágenes nuevas de ..\GaleriaIconoApp a public\iconos y actualiza la lista.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const origen = path.resolve(raiz, "..", "GaleriaIconoApp");
const destino = path.join(raiz, "public", "iconos");
if (!fs.existsSync(origen)) { console.log("No encuentro la carpeta GaleriaIconoApp; dejo los iconos como están."); process.exit(0); }
const ok = /\.(jpe?g|png|webp|gif)$/i;
const lista = fs.readdirSync(origen).filter((f) => ok.test(f)).sort();
let nuevos = 0;
for (const f of lista) {
  const d = path.join(destino, f);
  if (!fs.existsSync(d)) { fs.copyFileSync(path.join(origen, f), d); nuevos++; }
}
fs.writeFileSync(path.join(destino, "iconos.json"), JSON.stringify(lista));
console.log(`Iconos en la galería: ${lista.length} (${nuevos} nuevos).`);
