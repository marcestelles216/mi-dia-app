// Volcado rápido: escribes varias tareas de golpe (una por línea) y la app
// adivina fecha, hora, duración, departamento y si es examen.
import { store } from "./store.js";
import * as GC from "./gcal.js";
import { $, S, adivinarDep, aj, abrirCapa, cerrarCapa, dep, deps, depsDe, durTxt, esc, etiquetas, etq, fCorta, hoyISO, sumaDias, aFecha, tinta, toast } from "./util.js";

const BORRADOR = "midia-volcado";
const SEM = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];
const MES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
// Misma longitud que el original (para poder recortar por posiciones)
const plano = (x) => x.normalize("NFC").split("").map((c) => c.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()[0] || c).join("");
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/* ---------- lo aprendido ---------- */
// ajustes.volcadoAprende = { frases: [{ k: "llamar al dentista", d: depId }…], palabras: [{ k: "dentista", d: depId }…] }
// (listas y no mapas: así al guardar se sustituyen enteras)
const VACIAS = new Set("para con del las los una unos unas que este esta estos estas como pero hacer tener algo todo toda sobre entre desde hasta cada otra otro mismo".split(" "));
const clavePalabras = (t) => [...new Set(plano(t).split(/[^a-z0-9ñ]+/).filter((w) => w.length >= 4 && !VACIAS.has(w) && !/^\d+$/.test(w)))];
const claveFrase = (t) => plano(t).replace(/[^a-z0-9ñ]+/g, " ").trim();
const aMapa = (l) => new Map(Array.isArray(l) ? l.map((x) => [x.k, x.d]) : []);
function recordado(titulo) {
  const ap = aj().volcadoAprende || {}, existe = (id) => !!dep(id);
  const frases = aMapa(ap.frases), palabras = aMapa(ap.palabras);
  const f = frases.get(claveFrase(titulo));
  if (f && existe(f)) return { depId: f, fuerte: true };
  const votos = {};
  for (const w of clavePalabras(titulo)) { const d = palabras.get(w); if (d && existe(d)) votos[d] = (votos[d] || 0) + 1; }
  const orden = Object.entries(votos).sort((a, b) => b[1] - a[1]);
  if (!orden.length || (orden[1] && orden[1][1] === orden[0][1])) return null;
  return { depId: orden[0][0], fuerte: false };
}
async function aprender(lista) {
  if (!lista.length) return;
  const ap = aj().volcadoAprende || {};
  const frases = aMapa(ap.frases), palabras = aMapa(ap.palabras);
  for (const { titulo, depId } of lista) {
    const k = claveFrase(titulo); frases.delete(k); frases.set(k, depId);
    for (const w of clavePalabras(titulo)) { palabras.delete(w); palabras.set(w, depId); }
  }
  const recorta = (m, n) => [...m].slice(-n).map(([k, d]) => ({ k, d })); // se quedan las más recientes
  await store.setAjustes({ volcadoAprende: { frases: recorta(frases, 300), palabras: recorta(palabras, 600) } });
}
export const olvidarVolcado = () => store.setAjustes({ volcadoAprende: { frases: [], palabras: [] } });

/* ---------- lectura de una línea ---------- */
export function leerLinea(linea, hoy = hoyISO()) {
  let orig = linea.normalize("NFC").replace(/^\s*(?:[-•*·]|\d+[.)])\s+/, "");
  const r = { fecha: null, hora: null, dur: null, depId: null, examen: false };
  const quitar = (re, fn) => {
    const p = plano(orig), m = re.exec(p);
    if (!m) return false;
    if (fn(m) === false) return false;
    orig = (orig.slice(0, m.index) + " " + orig.slice(m.index + m[0].length));
    return true;
  };
  // #departamento
  quitar(/(^|\s)#([a-z0-9ñ!._-]+)/, (m) => {
    const t = m[2].replace(/[^a-z0-9ñ]/g, "");
    const d = deps().find((x) => plano(x.nombre).replace(/[^a-z0-9ñ]/g, "").startsWith(t)) || deps().find((x) => plano(x.nombre).replace(/[^a-z0-9ñ]/g, "").includes(t));
    if (!d) return false; r.depId = d.id;
  });
  // hora: «a las 17», «a las 9:30», «17:00»
  quitar(/\ba (?:las|la) (\d{1,2})(?:[:.h](\d{2}))?\s*(?:h\b)?/, (m) => { const h = +m[1]; if (h > 24) return false; r.hora = (h % 24) * 60 + (+m[2] || 0); })
    || quitar(/\b(\d{1,2}):(\d{2})\b/, (m) => { const h = +m[1]; if (h > 24 || +m[2] > 59) return false; r.hora = (h % 24) * 60 + +m[2]; });
  // duración
  quitar(/\b(?:una )?hora y media\b/, () => { r.dur = 90; })
    || quitar(/\bmedia hora\b/, () => { r.dur = 30; })
    || quitar(/\buna hora\b/, () => { r.dur = 60; })
    || quitar(/\b(\d+(?:[.,]\d+)?)\s*(?:horas|hora|hrs|hr|h)(?:\s*(?:y\s*)?(\d{1,2})(?:\s*(?:minutos|mins|min|m))?)?\b/, (m) => { r.dur = Math.round(parseFloat(m[1].replace(",", ".")) * 60 + (+m[2] || 0)); })
    || quitar(/\b(\d{1,3})\s*(?:minutos|mins|min|m)\b/, (m) => { r.dur = +m[1]; });
  // fecha
  const dia = (iso) => { r.fecha = iso; };
  quitar(/\bpasado manana\b/, () => dia(sumaDias(hoy, 2)))
    || quitar(/(?<!la |por la |esta |de )\bmanana\b/, () => dia(sumaDias(hoy, 1)))
    || quitar(/\bhoy\b/, () => dia(hoy))
    || quitar(/\ben (\d{1,3}) dias?\b/, (m) => dia(sumaDias(hoy, +m[1])))
    || quitar(/\b(?:la )?(?:semana que viene|proxima semana)\b/, () => { const n = aFecha(hoy).getDay(); dia(sumaDias(hoy, ((8 - n) % 7) || 7)); })
    || quitar(/\b(?:(?:el|este) )?(proximo |que viene )?(lunes|martes|miercoles|jueves|viernes|sabado|domingo)( que viene)?\b/, (m) => {
      const obj = SEM.indexOf(m[2]), n = aFecha(hoy).getDay();
      let suma = (obj - n + 7) % 7; if (m[1] || m[3]) suma ||= 7;
      dia(sumaDias(hoy, suma));
    })
    || quitar(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/, (m) => fechaDe(+m[1], +m[2], m[3]))
    || quitar(/\b(?:el )?(\d{1,2}) de (enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\b/, (m) => fechaDe(+m[1], (m[2] === "setiembre" ? 8 : MES.indexOf(m[2])) + 1));
  function fechaDe(d, mes, a) {
    if (mes < 1 || mes > 12 || d < 1 || d > 31) return false;
    let y = a ? (+a < 100 ? 2000 + +a : +a) : +hoy.slice(0, 4);
    let iso = `${y}-${String(mes).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    if (!a && iso < hoy) iso = `${y + 1}${iso.slice(4)}`;
    dia(iso);
  }
  // título limpio
  let titulo = orig.replace(/\s+/g, " ").replace(/\s+([,.;:])/g, "$1").replace(/^[\s,.;:–-]+|[\s,.;:–-]+$/g, "")
    .replace(/\s+(?:el|para|de|a|en|por|con)$/i, "").trim();
  titulo = titulo.charAt(0).toUpperCase() + titulo.slice(1);
  r.titulo = titulo;
  if (!r.depId) {
    // orden: frase recordada > nombre del departamento > palabras recordadas
    const rec = recordado(titulo), adiv = adivinarDep(titulo, false);
    if (rec?.fuerte) { r.depId = rec.depId; r.recordado = true; }
    else if (adiv) r.depId = adiv;
    else if (rec) { r.depId = rec.depId; r.recordado = true; }
  }
  // examen: si la línea dice «examen» o «entrega» y el departamento lo admite
  r.examen = /\b(examen|parcial|entrega|entregar)\b/.test(plano(linea)) && !!(r.depId && etq(dep(r.depId)?.etiquetaId)?.admiteExamen);
  if (r.hora != null && !r.fecha) r.fecha = hoy;
  return r;
}

/* ---------- hoja ---------- */
export function hojaVolcado(opc = {}) {
  const porDefecto = opc.depId && dep(opc.depId) ? opc.depId : null;
  let texto = ""; try { texto = localStorage.getItem(BORRADOR) || ""; } catch {}
  const cambios = new Map(); // línea → { depId, examen, fuera }
  let aPorColocar = aj().volcadoPorColocar ?? true;
  const c = abrirCapa(`<h2>Volcado rápido</h2>
    <div class="sub" style="margin:-4px 0 8px">Escribe todo lo que tengas en la cabeza, una tarea por línea. La app pone la fecha, la duración y el departamento.${porDefecto ? ` Si no nombras otro, van a <b>${esc(dep(porDefecto).nombre)}</b>.` : ""}</div>
    <textarea class="campo volc" id="vol" rows="6" placeholder="entregar memoria TFG viernes 2h&#10;llamar al dentista mañana a las 10&#10;examen IA 15/12&#10;subir reel #redes 30 min">${esc(texto)}</textarea>
    <details class="ayuda"><summary>¿Qué entiende?</summary>
      <div><b>Fecha:</b> hoy, mañana, pasado mañana, viernes, el próximo lunes, en 3 días, la semana que viene, 12/12, 15 de enero</div>
      <div><b>Hora:</b> a las 17, a las 9:30, 18:00 (la coloca en el horario de ese día)</div>
      <div><b>Duración:</b> 30 min, 2h, 1h30, media hora, hora y media (si no, 1 h)</div>
      <div><b>Departamento:</b> por el nombre (TFG, IA, Redes…) o con #nombre</div>
      <div><b>Examen:</b> si dice «examen», «parcial», «entrega» o «entregar» en un departamento de Uni</div>
      <div><b>Aprende:</b> si cambias el departamento de una tarea, la próxima vez lo recordará</div></details>
    <div id="volPrev"></div>
    <div class="interruptor" id="swPC" style="background:var(--field)"><div class="t"><b>Lo de hoy, a «Por colocar»</b><br>Las tareas para hoy sin hora quedan listas para meterlas en el Horario</div><span class="sw ${aPorColocar ? "on" : ""}"></span></div>
    <button class="btn" id="volCrear">Crear tareas</button>
    <button class="btn sec" data-a="cerrar">Cerrar</button>`);
  const ta = $("#vol", c);
  const lineas = () => ta.value.split("\n").map((l) => l.trim()).filter((l) => l.replace(/^[-•*·\d.)\s]+/, "").length > 1);
  const filas = () => lineas().map((l) => { const r0 = leerLinea(l); if (porDefecto && !r0.depId) { r0.depId = porDefecto; r0.recordado = false; } const r = { ...r0, linea: l, ...(cambios.get(l) || {}) }; if (!(r.depId && etq(dep(r.depId)?.etiquetaId)?.admiteExamen)) r.examen = false; return r; });
  const opcionesDep = (sel) => `<option value="">Elige…</option>` + etiquetas().map((e) => `<optgroup label="${esc(e.nombre)}">${depsDe(e.id).map((d) => `<option value="${d.id}" ${sel === d.id ? "selected" : ""}>${esc(d.nombre)}</option>`).join("")}</optgroup>`).join("");
  const pintar = () => {
    const fs = filas(), vivas = fs.filter((f) => !f.fuera), faltan = vivas.filter((f) => !f.depId || !f.titulo).length;
    $("#volPrev", c).innerHTML = fs.length ? `<div class="lbl">Así quedarán · ${vivas.length}</div>` + fs.map((f, i) => {
      const d = dep(f.depId), admite = d && etq(d.etiquetaId)?.admiteExamen;
      const bits = [];
      if (f.fecha) { const n = Math.round((aFecha(f.fecha) - aFecha(hoyISO())) / 864e5); bits.push(n === 0 ? "hoy" : n === 1 ? "mañana" : fCorta(f.fecha)); } else bits.push("sin fecha");
      if (f.hora != null) bits.push("🕒 " + hhmm(f.hora));
      bits.push(durTxt(f.dur || 60));
      if (f.recordado && !cambios.get(f.linea)?.depId) bits.push("💡 como la otra vez");
      return `<div class="vrow ${f.fuera ? "fuera" : ""} ${!f.depId && !f.fuera ? "falta" : ""}">
        <div class="tx"><div class="tt">${f.examen ? '<span class="minisello"></span> ' : ""}${esc(f.titulo || "(sin título)")}</div><div class="sub">${bits.join(" · ")}</div></div>
        ${admite && !f.fuera ? `<button class="mini ${f.examen ? "v" : ""}" data-vex="${i}" title="¿Es examen o entrega?">EXAMEN</button>` : ""}
        ${f.fuera ? "" : `<select class="dur vdep" data-vdep="${i}" style="${d ? `background:${d.color};color:${tinta(d.color)};border-color:${d.color}` : ""}">${opcionesDep(f.depId)}</select>`}
        <button class="mini" data-vx="${i}" title="${f.fuera ? "Recuperar" : "Quitar"}">${f.fuera ? "↺" : "✕"}</button></div>`;
    }).join("") : "";
    const b = $("#volCrear", c);
    b.textContent = !vivas.length ? "Crear tareas" : faltan ? `Falta el departamento en ${faltan}` : `Crear ${vivas.length} tarea${vivas.length > 1 ? "s" : ""}`;
    b.disabled = !vivas.length || !!faltan; b.style.opacity = b.disabled ? 0.5 : 1;
    c.querySelectorAll("[data-vdep]").forEach((s) => (s.onchange = () => { const f = fs[+s.dataset.vdep]; cambios.set(f.linea, { ...(cambios.get(f.linea) || {}), depId: s.value || null }); pintar(); }));
    c.querySelectorAll("[data-vex]").forEach((x) => (x.onclick = () => { const f = fs[+x.dataset.vex]; cambios.set(f.linea, { ...(cambios.get(f.linea) || {}), examen: !f.examen }); pintar(); }));
    c.querySelectorAll("[data-vx]").forEach((x) => (x.onclick = () => { const f = fs[+x.dataset.vx]; cambios.set(f.linea, { ...(cambios.get(f.linea) || {}), fuera: !f.fuera }); pintar(); }));
  };
  let tmo; ta.oninput = () => { try { localStorage.setItem(BORRADOR, ta.value); } catch {} clearTimeout(tmo); tmo = setTimeout(pintar, 150); };
  $("#swPC", c).onclick = () => { aPorColocar = !aPorColocar; $("#swPC .sw", c).classList.toggle("on", aPorColocar); };
  $("#volCrear", c).onclick = async () => {
    const vivas = filas().filter((f) => !f.fuera);
    if (!vivas.length || vivas.some((f) => !f.depId || !f.titulo)) return;
    if ((aj().volcadoPorColocar ?? true) !== aPorColocar) store.setAjustes({ volcadoPorColocar: aPorColocar });
    cerrarCapa();
    const hoy = hoyISO(), creadas = [], porDia = new Map(), sello = aj().selloDefecto ?? 7;
    for (const f of vivas) {
      const examen = f.examen && !!f.fecha;
      const id = await store.add("tareas", { titulo: f.titulo, depId: f.depId, fecha: f.fecha, duracion: f.dur || 60, examen, selloDesde: examen ? sello : null, notas: "", hecha: false, creada: Date.now(), mod: Date.now() });
      creadas.push(id);
      const bloque = f.hora != null ? { colocado: true, ini: f.hora } : aPorColocar && f.fecha === hoy && !examen ? { colocado: false, ini: null } : null;
      if (bloque) { const k = f.fecha; if (!porDia.has(k)) porDia.set(k, []); porDia.get(k).push({ id: Math.random().toString(36).slice(2, 10), tipo: "tarea", tareaId: id, titulo: f.titulo, dur: f.dur || 60, fijado: false, ...bloque }); }
    }
    aprender(vivas.filter((f) => cambios.get(f.linea)?.depId).map((f) => ({ titulo: f.titulo, depId: f.depId })));
    for (const [f, bls] of porDia) { const d = await store.getDia(f); d.bloques = [...(d.bloques || []), ...bls]; await store.setDia(f, d); }
    try { localStorage.removeItem(BORRADOR); } catch {}
    if (vivas.some((f) => f.examen)) GC.sincronizarExamenes();
    const enHorario = [...porDia.values()].flat().length;
    toast(`${creadas.length} tarea${creadas.length > 1 ? "s" : ""} creada${creadas.length > 1 ? "s" : ""}${enHorario ? ` · ${enHorario} en el Horario` : ""}`, async () => {
      for (const id of creadas) await store.remove("tareas", id);
      for (const [f] of porDia) { const d = await store.getDia(f); d.bloques = (d.bloques || []).filter((b) => !creadas.includes(b.tareaId)); await store.setDia(f, d); }
      try { localStorage.setItem(BORRADOR, vivas.map((v) => v.linea).join("\n")); } catch {}
    });
  };
  pintar();
  if (!texto) setTimeout(() => ta.focus(), 250);
}
