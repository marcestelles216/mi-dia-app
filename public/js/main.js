import { store } from "./store.js";
import { PALETA } from "./seed.js";
import * as GC from "./gcal.js";
import * as SR from "./series.js";
import { initCalendario, pintarCalendario, recargarCalendario, depDeEvento, tareaDeEvento } from "./calendario.js";
import { hojaVolcado, olvidarVolcado, leerLinea } from "./volcado.js";
import { hojaDepartamento, pintarDep, enlazar } from "./departamento.js";
import { pintarGuardado } from "./guardado.js";
import { activarAyudaDemo, reiniciarAyuda } from "./demo-ayuda.js";
import { hojaSemana, tarjetaSemana, marcarSemanaVista, semanaPorDefecto } from "./semana.js";
import { pintarHorario, pintarCierre, fechaInicial, cfg as cfgHorario } from "./horario.js";
import { $, adivinarDep, DIAS, MESES, S, aFecha, abrirCapa, aj, cerrarCapa, dep, deps, depsDe, diasHasta, durTxt, enDias, esc, etiquetas, etq, fCorta, fISO, fLarga, hex, hoyISO, impOrden, mezcla, ordenar, pill, rgb, selloActivo, sumaDias, tinta, toast, tonos } from "./util.js";

/* ---------- apariencia ---------- */
// Fondo y opacidad distintos para el ordenador y el móvil
function esMovil() { return matchMedia("(max-width: 760px)").matches || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent); }
const fondoDe = (a, d) => (d === "movil" ? a.fondoMovil ?? a.fondo : a.fondo) || "ranas";
const opacidadDe = (a, d) => (d === "movil" ? a.opacidadMovil ?? a.opacidad : a.opacidad) ?? 60;
// Al separar por primera vez, el otro dispositivo conserva lo que tenía
function separar(a, cambios) { if (a.fondoMovil === undefined) cambios.fondoMovil = fondoDe(a, "movil"); if (a.opacidadMovil === undefined) cambios.opacidadMovil = opacidadDe(a, "movil"); return cambios; }
const claveF = (d) => (d === "movil" ? "fondoMovil" : "fondo"), claveO = (d) => (d === "movil" ? "opacidadMovil" : "opacidad");
function aplicarAjustes() {
  const a = aj();
  const tema = a.tema === "auto" || !a.tema ? (matchMedia("(prefers-color-scheme: dark)").matches ? "oscuro" : "claro") : a.tema;
  document.documentElement.dataset.tema = tema;
  const disp = esMovil() ? "movil" : "pc";
  const op = opacidadDe(a, disp) / 100;
  document.documentElement.style.setProperty("--card", tema === "oscuro" ? `rgba(30,33,28,${op})` : `rgba(255,255,255,${op})`);
  const f = $("#fondo");
  const fondo = fondoDe(a, disp);
  const subido = store.get("fondos").find((x) => x.id === fondo);
  if (subido) f.style.background = `url(${subido.data}) center/cover`;
  else if (fondo === "fennel") f.style.background = "linear-gradient(160deg,#EBDEC0,#C6C09C)";
  else if (fondo === "flor") f.style.background = "linear-gradient(160deg,#FECDBE,#B7CBDB)";
  else if (fondo === "neutro") f.style.background = "linear-gradient(160deg,#F5F3EF,#E7E4DE)";
  else f.style.background = "url(img/ranas.jpg) center/cover";
  const ic = "iconos/" + (a.icono || "15de0d103dc1620d373af188a6e1a28a.jpg");
  $("#favicon").href = ic; $("#appleicon").href = ic;
}
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", aplicarAjustes);

/* ---------- pantalla principal ---------- */
function filaTarea(t, hora = null) {
  const d = dep(t.depId), e = d && etq(d.etiquetaId);
  const bits = [];
  if (hora || t.hora) bits.push(`<b class="hora">${t.evento ? "📅" : "🕒"} ${hora || t.hora}</b>`);
  if (t.examen && t.fecha) bits.push(`<span class="minisello"></span> EXAMEN · ${enDias(diasHasta(t.fecha))}`);
  else if (t.fecha) { const n = diasHasta(t.fecha); bits.push(n < 0 ? `<span class="tarde">${fCorta(t.fecha)} · ${enDias(n)}</span>` : `${fCorta(t.fecha)} · ${enDias(n)}`); }
  if (t.serieId) { const sr = store.get("series").find((x) => x.id === t.serieId); if (sr) bits.push("🔁 " + SR.textoRegla(sr.regla)); }
  if (t.duracion) bits.push(durTxt(t.duracion));
  return `<div class="tarea ${t.hecha ? "hecha" : ""}">
    <button class="cb" data-a="hecha" data-id="${t.id}" aria-label="Marcar">${t.hecha ? "✓" : ""}</button>
    <div class="tx" data-a="editar" data-id="${t.id}"><div class="tt">${esc(t.titulo)}</div>${bits.length ? `<div class="sub">${bits.join(" · ")}</div>` : ""}${t.notas ? `<div class="desc">📝 ${esc(t.notas.split("\n")[0].slice(0, 120))}</div>` : ""}</div>
    ${d ? `<span class="pillbtn" data-a="depto" data-id="${d.id}" title="Ver todo lo de ${esc(d.nombre)}">${pill(d.color, esc(d.nombre) + (d.importancia === 1 ? " ‼" : ""))}</span>` : pill("#ccc", "Sin dpto.")}
  </div>`;
}

function tarjetaExamen(t) {
  const d = dep(t.depId), n = diasHasta(t.fecha), e = d && etq(d.etiquetaId);
  const desde = typeof t.selloDesde === "string" ? `desde el ${fCorta(t.selloDesde)}` : `desde ${t.selloDesde ?? aj().selloDefecto ?? 7} días antes`;
  return `<div class="card examen" data-a="editar" data-id="${t.id}">
    <div class="sello"></div>
    <span class="etq">EXAMEN · ${esc(e?.nombre || "")}</span>
    <div class="tt">${esc(t.titulo)}</div>
    <div class="meta">${fLarga(aFecha(t.fecha))} · ${esc(d?.nombre || "")}<br>Sello ${desde}</div>${t.notas ? `<div class="desc" style="max-width:calc(100% - 100px)">📝 ${esc(t.notas.split("\n")[0].slice(0, 140))}</div>` : ""}
    <div class="pie"><span class="quedan">${n > 1 ? `Quedan ${n} días` : n === 1 ? "¡Es mañana!" : n === 0 ? "¡Es hoy!" : `Pasó ${enDias(n)}`}</span>
    <button class="cb" data-a="hecha" data-id="${t.id}" style="margin-left:auto" aria-label="Hecho"></button><span class="sub" style="margin:0">Hecho</span></div>
  </div>`;
}

// Exámenes sin departamento: se intenta adivinar por el nombre; si no, se pregunta aquí
async function asignarDepAuto() {
  const puestos = [];
  for (const t of store.get("tareas").filter((x) => x.examen && !x.depId && !x.sinDep && !x.hecha)) {
    const d = adivinarDep(t.titulo);
    if (d) { await store.update("tareas", t.id, { depId: d, mod: Date.now() }); puestos.push(`${t.titulo} → ${dep(d)?.nombre}`); }
  }
  if (puestos.length) toast(puestos.length === 1 ? `Departamento puesto: ${puestos[0]}` : `${puestos.length} exámenes con departamento puesto automáticamente`);
}
function tarjetaSinDep() {
  const sin = store.get("tareas").filter((t) => t.examen && !t.depId && !t.sinDep && !t.hecha).sort((a, b) => (a.fecha || "").localeCompare(b.fecha || ""));
  if (!sin.length) return "";
  const opciones = deps().filter((d) => etq(d.etiquetaId)?.admiteExamen);
  return `<div class="card pregunta"><h3>¿De qué departamento es?<span class="cuenta">${sin.length}</span></h3>
    <div class="sub" style="margin:0 0 4px">Estos exámenes llegaron de Google Calendar sin departamento.</div>
    ${sin.map((t) => `<div class="pq"><div class="tt"><span class="minisello"></span> ${esc(t.titulo)}<span class="sub" style="margin-left:6px">${t.fecha ? fCorta(t.fecha) : ""}</span></div>
      <div class="grupo" style="margin:6px 0 0">${opciones.map((d) => `<button class="chip" data-asig="${t.id}" data-dep="${d.id}" style="background:${d.color};color:${tinta(d.color)}">${esc(d.nombre)}</button>`).join("")}
      <button class="chip" data-a="editar" data-id="${t.id}">Otro…</button><button class="chip" data-ninguno="${t.id}" style="background:transparent;border:1.5px dashed var(--mu)">Ninguno</button></div></div>`).join("")}</div>`;
}

// Semanas de exámenes (eventos de varios días del calendario de exámenes)
function tarjetasPeriodo() {
  if (S.filtro !== "todo" && !etq(S.filtro)?.admiteExamen) return "";
  return GC.periodos().filter((p) => diasHasta(p.dIni) <= 30).map((p) => {
    const n = diasHasta(p.dIni), total = Math.round((aFecha(p.dFin) - aFecha(p.dIni)) / 864e5) + 1;
    const rango = `${aFecha(p.dIni).getDate()} ${MESES[aFecha(p.dIni).getMonth()]} – ${aFecha(p.dFin).getDate()} ${MESES[aFecha(p.dFin).getMonth()]}`;
    return `<div class="card periodo"><span class="etq">EXÁMENES</span><div class="pt"><b>${esc(p.titulo)}</b><span>${rango}</span></div>
      <span class="quedan">${n <= 0 ? `día ${1 - n} de ${total}` : n === 1 ? "mañana" : `en ${n} días`}</span></div>`;
  }).join("");
}

/* ---------- bloques de la pantalla Hoy ---------- */
export const BLOQUES_HOY = [["avisos", "Exámenes y avisos"], ["hoy", "Agenda de hoy"], ["nota", "Nota del día"], ["manana", "Mañana"], ["tareas", "Tareas por etiqueta"], ["hechas", "Hechas"]];
function bloquesHoyCfg() {
  const guard = Array.isArray(aj().bloquesHoy) ? aj().bloquesHoy.filter((b) => BLOQUES_HOY.some(([k]) => k === b.k)) : [];
  const faltan = BLOQUES_HOY.filter(([k]) => !guard.some((b) => b.k === k)).map(([k]) => ({ k, on: k !== "manana" }));
  return [...guard, ...faltan];
}
// Eventos de hoy y mañana (se recargan cada 5 minutos)
let cargandoEvs = false;
function cargarEvsHoy() {
  const hoy = hoyISO();
  if (GC.G.estado !== "conectado" || cargandoEvs || (S.evsHoy?.f === hoy && Date.now() - S.evsHoy.t < 300000)) return;
  cargandoEvs = true;
  GC.eventos(hoy, sumaDias(hoy, 2)).then((lista) => { S.evsHoy = { f: hoy, t: Date.now(), lista }; }).catch(() => { S.evsHoy = { f: hoy, t: Date.now(), lista: [] }; }).finally(() => { cargandoEvs = false; if (S.vista === "tareas") render(); });
}
function pasaEvFiltro(e) {
  if (S.filtro === "todo") return true;
  const d = depDeEvento(e); return d ? d.etiquetaId === S.filtro : false;
}
function filaEventoHoy(e, hm) {
  const d = depDeEvento(e), col = d?.color || GC.calPorId(e.calId)?.color || "#C9C4B8";
  return `<div class="tarea evhoy" data-evhoy="${esc(e.calId)}|${esc(e.id)}"><span class="evmarca" style="background:${col}"></span>
    <div class="tx"><div class="tt">${esc(e.titulo)}</div><div class="sub"><b class="hora">📅 ${e.todoDia ? "todo el día" : hm(e.hIni)}</b>${e.todoDia ? "" : ` – ${hm(e.hFin)}`}${e.lugar ? ` · ${esc(e.lugar)}` : ""}</div></div>
    ${d ? `<span class="pillbtn" data-a="depto" data-id="${d.id}">${pill(d.color, esc(d.nombre))}</span>` : ""}</div>`;
}
function filaPaso(t, p, hoy) {
  const d = dep(t.depId);
  return `<div class="tarea pasohoy"><button class="cb" data-a="pasoHecho" data-id="${t.id}|${p.id}" aria-label="Marcar paso"></button>
    <div class="tx" data-a="editar" data-id="${t.id}"><div class="tt">${esc(p.texto)}</div><div class="sub">↳ paso de «${esc(t.titulo)}»${p.fecha < hoy ? ` · <span class="tarde">${fCorta(p.fecha)}</span>` : ""}</div></div>
    ${d ? `<span class="pillbtn" data-a="depto" data-id="${d.id}">${pill(d.color, esc(d.nombre))}</span>` : ""}</div>`;
}

// Reparte las tarjetas en columnas: cada una va a la columna más corta (sin huecos)
const numColumnas = () => (innerWidth < 1000 ? 1 : innerWidth >= 1600 ? 3 : 2);
function enColumnas(cards) {
  const n = numColumnas();
  if (n === 1) return `<div class="grupos">${cards.map((c) => c.h).join("")}</div>`;
  const cols = Array.from({ length: n }, () => ({ w: 0, h: [] }));
  cards.forEach((c, i) => { const col = cols.reduce((a, b) => (b.w < a.w ? b : a)); col.w += c.w; col.h.push(`<div class="celda" data-i="${i}">${c.h}</div>`); });
  return `<div class="grupos cols">${cols.map((c) => `<div class="col">${c.h.join("")}</div>`).join("")}</div>`;
}
// Segunda pasada con las alturas reales: cada tarjeta, en su orden, a la columna más baja
function equilibrarColumnas() {
  document.querySelectorAll(".grupos.cols").forEach((g) => {
    const cols = [...g.children], celdas = [...g.querySelectorAll(".celda")].sort((a, b) => a.dataset.i - b.dataset.i);
    const alto = celdas.map((c) => c.offsetHeight), h = cols.map(() => 0);
    const destino = celdas.map((c, i) => { let k = 0; h.forEach((v, j) => { if (v < h[k] - 1) k = j; }); h[k] += alto[i]; return k; });
    celdas.forEach((c, i) => cols[destino[i]].appendChild(c));
  });
}
let colsAntes = numColumnas();
addEventListener("resize", () => { const n = numColumnas(); if (n !== colsAntes) { colsAntes = n; if (S.vista === "tareas") render(); } });

function pantallaPrincipal() {
  if (document.activeElement?.id === "notaDia") { S.notaPend = true; return; } // no se repinta mientras escribes la nota
  const ts = store.get("tareas");
  const pend = ts.filter((t) => !t.hecha);
  const pasaFiltro = (t) => S.filtro === "todo" || dep(t.depId)?.etiquetaId === S.filtro;
  const sellados = pend.filter((t) => selloActivo(t) && pasaFiltro(t)).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const ids = new Set(sellados.map((t) => t.id));
  let html = `<div class="top"><div><h1>Hoy</h1><small>${fLarga()} · ${pend.length} sin hacer</small></div>
    <div class="botones"><button class="redondo" data-a="semana" aria-label="Resumen de la semana" title="Resumen de la semana">📊</button><button class="redondo" data-a="volcado" aria-label="Volcado rápido" title="Volcado rápido">✍︎</button><button class="redondo" data-a="ajustes" aria-label="Ajustes">⚙︎</button></div></div>`;
  if (store.demo) html += `<div class="demo"><span>👀 Demo con datos de ejemplo</span><span class="demo-acc"><button data-a="reiniciarDemo">Reiniciar</button><button data-a="salirDemo">Salir</button></span></div>`;
  html += `<div class="chips"><button class="chip ${S.filtro === "todo" ? "on" : ""}" data-a="filtro" data-id="todo">Todo</button>` +
    etiquetas().map((e) => `<button class="chip ${S.filtro === e.id ? "on" : ""}" data-a="filtro" data-id="${e.id}" style="background:${e.color};color:${tinta(e.color)}">${esc(e.nombre)}</button>`).join("") + `</div>`;
  if (S.filtro !== "todo") html += `<div class="chips subdeps">${depsDe(S.filtro).map((d) => { const n = pend.filter((t) => t.depId === d.id).length; return `<button class="chip" data-a="depto" data-id="${d.id}" style="background:${d.color};color:${tinta(d.color)}">${esc(d.nombre)}${n ? ` <small>${n}</small>` : ""} ›</button>`; }).join("")}</div>`;
  const hoy = hoyISO(), man = sumaDias(hoy, 1);
  const mm = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  const hm = (d) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  cargarEvsHoy();
  const evs = S.evsHoy?.f === hoy ? S.evsHoy.lista : null;
  const B = {};
  // Exámenes y avisos
  const dest = tarjetaSemana() + tarjetaSinDep() + tarjetasPeriodo() + sellados.map(tarjetaExamen).join("");
  B.avisos = dest ? `<div class="destacados">${dest}</div>` : "";
  // Agenda de hoy: eventos de Google + tareas colocadas/con hora + tareas y pasos de hoy o atrasados
  const bloquesHoy = (S.planHoy?.bloques || []).filter((b) => b.colocado && b.tareaId);
  const horaDe = new Map(bloquesHoy.map((b) => [b.tareaId, b.ini]));
  pend.filter((t) => t.evento && t.hora && t.fecha === hoy).forEach((t) => { const [h, m] = t.hora.split(":").map(Number); horaDe.set(t.id, h * 60 + m); });
  const deHoy = pend.filter((t) => pasaFiltro(t) && !ids.has(t.id) && (horaDe.has(t.id) || (t.fecha && t.fecha <= hoy)));
  deHoy.forEach((t) => ids.add(t.id));
  const pasosDe = (f, hasta = false) => pend.filter(pasaFiltro).flatMap((t) => (t.pasos || []).filter((p) => !p.hecho && p.fecha && (hasta ? p.fecha <= f : p.fecha === f)).map((p) => ({ t, p })));
  const pasosHoy = pasosDe(hoy, true);
  const evsDia = (f) => (evs || []).filter((e) => e.dIni <= f && e.dFin >= f && e.calId !== GC.calExamen()?.id && !tareaDeEvento(e) && pasaEvFiltro(e));
  const evHoy = evsDia(hoy);
  const items = [
    ...evHoy.map((e) => ({ k: e.todoDia ? -1 : e.hIni.getHours() * 60 + e.hIni.getMinutes(), h: filaEventoHoy(e, hm) })),
    ...deHoy.map((t) => ({ k: horaDe.get(t.id) ?? 9999, f: t.fecha || "", t, h: filaTarea(t, horaDe.has(t.id) ? mm(horaDe.get(t.id)) : null) })),
    ...pasosHoy.map(({ t, p }) => ({ k: 9999, f: p.fecha, h: filaPaso(t, p, hoy) })),
  ].sort((a, b) => a.k - b.k || (b.f || "").localeCompare(a.f || "") || (a.t && b.t ? ordenar(a.t, b.t) : 0));
  B.hoy = `<div class="card hoy"><h3><span class="dot" style="background:var(--stamp)"></span>Hoy<span class="cuenta">${items.length}</span></h3>
    ${items.length ? items.map((x) => x.h).join("") : `<div class="vacio">Nada planeado para hoy. Pon fecha a una tarea o colócala en el Horario.</div>`}
    ${GC.G.estado === "conectado" && evs == null ? `<div class="sub" style="margin:6px 0 0">Cargando eventos…</div>` : ""}</div>`;
  // Nota del día
  const nota = S.planHoy?.nota || "";
  B.nota = `<div class="card"><h3>📝 Nota del día${nota && !S.editNotaDia ? `<button class="mini" data-a="editNotaDia" style="margin-left:auto">Editar</button>` : ""}</h3>
    ${nota && !S.editNotaDia ? `<div class="dep-notas ver" id="notaDiaVer">${enlazar(nota)}</div>` : `<textarea id="notaDia" class="dep-notas" rows="3" placeholder="Lo que quieras recordar hoy: una idea, un número de teléfono, cómo te sientes…">${esc(nota)}</textarea>`}</div>`;
  // Mañana
  const evMan = evsDia(man).filter((e) => !(e.todoDia && e.dIni < man));
  const tMan = pend.filter((t) => pasaFiltro(t) && t.fecha === man);
  const pMan = pasosDe(man);
  B.manana = `<div class="card manana"><h3><span class="dot" style="background:#B7CBDB"></span>Mañana <span class="sub" style="margin:0 0 0 6px;font-weight:600">${fCorta(man)}</span><span class="cuenta">${evMan.length + tMan.length + pMan.length}</span></h3>
    ${evMan.length || tMan.length || pMan.length ? [...evMan.map((e) => filaEventoHoy(e, hm)), ...tMan.sort(ordenar).map((t) => filaTarea(t)), ...pMan.map(({ t, p }) => filaPaso(t, p, hoy))].join("") : `<div class="vacio">Mañana está libre por ahora.</div>`}</div>`;
  // Tareas por etiqueta
  const cards = []; let alguna = sellados.length > 0; // cada tarjeta con su peso (≈ número de filas) para repartirlas en columnas
  for (const e of etiquetas()) {
    if (S.filtro !== "todo" && S.filtro !== e.id) continue;
    const dIds = new Set(depsDe(e.id).map((d) => d.id));
    const lista = pend.filter((t) => dIds.has(t.depId) && !ids.has(t.id)).sort(ordenar);
    if (!lista.length && S.filtro === "todo") continue;
    alguna = true;
    cards.push({ w: 1.2 + Math.max(1, lista.length), h: `<div class="card"><h3><span class="dot" style="background:${e.color}"></span>${esc(e.nombre)}<span class="cuenta">${lista.length}</span></h3>
      ${lista.length ? lista.map((t) => filaTarea(t)).join("") : `<div class="vacio">Nada pendiente aquí 🐸</div>`}</div>` });
  }
  const huerfanas = pend.filter((t) => !dep(t.depId));
  if (huerfanas.length && S.filtro === "todo") cards.push({ w: 1.2 + huerfanas.length, h: `<div class="card"><h3>Sin departamento</h3>${huerfanas.map((t) => filaTarea(t)).join("")}</div>` });
  if (!alguna) cards.push({ w: 1.5, h: `<div class="card"><div class="vacio">No tienes nada pendiente. Toca «+» para añadir una tarea.</div></div>` });
  const hechas = ts.filter((t) => t.hecha && pasaFiltro(t)).sort((a, b) => (b.completada || 0) - (a.completada || 0)).slice(0, 30);
  const cHechas = hechas.length ? { w: S.verHechas ? 1 + hechas.length : 0.8, h: `<div class="card"><button class="plegable" data-a="verHechas">${S.verHechas ? "▾" : "▸"} Hechas (${hechas.length})</button>${S.verHechas ? hechas.map((t) => filaTarea(t)).join("") : ""}</div>` } : null;
  // Si «Hechas» va justo detrás de las tareas, se reparte con ellas para aprovechar los huecos
  const cfgB = bloquesHoyCfg().filter((b) => b.on), iT = cfgB.findIndex((b) => b.k === "tareas");
  const juntas = cHechas && iT >= 0 && cfgB[iT + 1]?.k === "hechas";
  B.tareas = enColumnas(juntas ? [...cards, cHechas] : cards);
  B.hechas = juntas || !cHechas ? "" : enColumnas([cHechas]);
  html += cfgB.map((b) => B[b.k] || "").join("");
  html += `<button class="personalizar" data-a="personalizarHoy">⚙︎ Personalizar esta pantalla</button>`;
  html += `<button class="fab" data-a="nueva" aria-label="Nueva tarea">+</button>`;
  $("#app").innerHTML = html;
  equilibrarColumnas();
  $("#app").querySelectorAll("[data-asig]").forEach((b) => (b.onclick = async () => { await store.update("tareas", b.dataset.asig, { depId: b.dataset.dep, mod: Date.now() }); toast(`Puesto en ${dep(b.dataset.dep)?.nombre}`); }));
  $("#app").querySelectorAll("[data-ninguno]").forEach((b) => (b.onclick = async () => { await store.update("tareas", b.dataset.ninguno, { sinDep: true }); toast("Se queda sin departamento"); }));
  $("#app").querySelectorAll("[data-evhoy]").forEach((x) => (x.onclick = (ev) => {
    if (ev.target.closest("[data-a]")) return;
    const [calId, id] = x.dataset.evhoy.split("|"); const e = (S.evsHoy?.lista || []).find((v) => v.calId === calId && v.id === id);
    if (e) import("./calendario.js").then((m) => m.hojaEvento(e, e.dIni));
  }));
  const nv = $("#notaDiaVer"); if (nv) nv.onclick = (ev) => { if (!ev.target.closest("a")) editarNotaDia(); };
  const nd = $("#notaDia");
  if (nd) {
    let tmo;
    const guardar = async () => { clearTimeout(tmo); if (nd.value !== (S.planHoy?.nota || "")) await store.setDia(hoyISO(), { nota: nd.value }); };
    nd.oninput = () => { clearTimeout(tmo); tmo = setTimeout(guardar, 1200); };
    nd.onblur = async () => { await guardar(); S.editNotaDia = false; S.notaPend = false; setTimeout(render, 120); };
  }
}
function editarNotaDia() { S.editNotaDia = true; render(); const t = $("#notaDia"); if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } }

function pantallaLogin() {
  $("#app").innerHTML = `<div class="centro"><div class="login"><img src="img/sello.png" alt=""><h1>Mi día</h1>
    <p>Tus tareas por departamentos, en el móvil y en el ordenador.</p><button class="btn" data-a="login">Entrar con Google</button>
    <button class="btn sec" data-a="probarDemo">Probar la demo</button>
    <small class="nota-demo">Sin cuenta. Datos de ejemplo que solo se guardan en tu navegador.</small></div></div>`;
}

function pintarVista() {
  if (S.vista === "cal") pintarCalendario(false);
  else if (S.vista === "tareas") pantallaPrincipal();
  else if (S.vista === "horario") pintarHorario();
  else if (S.vista === "guardado") { if (document.activeElement?.id !== "gBusca") pintarGuardado(); }
  else pintarCierre();
  pintarNav();
}
function pintarNav() {
  let n = $("#nav"); if (!n) { n = document.createElement("nav"); n.id = "nav"; document.body.appendChild(n); }
  n.style.display = S.user ? "" : "none";
  n.innerHTML = [["tareas", "☑", "Tareas"], ["cal", "▦", "Calendario"], ["horario", "◷", "Horario"], ["cierre", "☾", "Cierre"], ["guardado", "✦", "Guardado"]].map(([k, i, t]) => `<button class="${S.vista === k ? "on" : ""}" data-a="vista" data-id="${k}"><em>${i}</em>${t}</button>`).join("");
}
S.render = () => render();
function render() {
  if (S.user?.sinAcceso) { S.user = null; pintarNav(); $("#app").innerHTML = `<div class="centro"><div class="login"><img src="img/sello.png" alt=""><h1>Sin acceso</h1><p>La cuenta <b>${esc(S.user0)}</b> no tiene permiso para usar esta app. Pide que la añadan a la lista.</p><button class="btn" data-a="logout2">Probar con otra cuenta</button></div></div>`; return; }
  if (!S.user) { pintarNav(); return pantallaLogin(); }
  pintarVista();
  if (S.capa === "ajustes") pintarAjustes();
  else if (S.capa === "dep") pintarDep();
}

/* ---------- hoja de tarea ---------- */
function hojaTarea(t, preset = {}, opc = {}) {
  const nueva = !t;
  const f = t ? { ...t } : { titulo: "", depId: null, fecha: null, duracion: 60, examen: false, selloDesde: aj().selloDefecto ?? 7, ...preset };
  if (!f.depId && S.filtro !== "todo") f.depId = depsDe(S.filtro)[0]?.id || null;
  const serie = t?.serieId ? store.get("series").find((x) => x.id === t.serieId) : null;
  const rep = serie && serie.activa !== false ? { ...serie.regla, hasta: serie.hasta || null } : { tipo: "no", dias: [], n: 2, hasta: null };
  if (rep.tipo === "semana" && !rep.dias?.length) rep.dias = [aFecha(f.fecha || hoyISO()).getDay()];
  rep.n ||= 2;
  // Pasos (subtareas): { id, texto, hecho, fecha }
  f.pasos = (t?.pasos || []).map((p) => ({ ...p }));
  let preguntarFin = !!opc.preguntarFin;
  const idPaso = () => Math.random().toString(36).slice(2, 9);
  const guardarPasos = () => { if (!nueva) store.update("tareas", t.id, { pasos: f.pasos.filter((p) => p.texto.trim()), mod: Date.now() }); };
  const htmlPasos = () => {
    const hoy = hoyISO(), n = f.pasos.length, h = f.pasos.filter((p) => p.hecho).length;
    return `<div class="lbl">Pasos${n ? ` · ${h} de ${n}` : ""}</div>
      ${n ? `<div class="pbar"><i style="width:${(h / n) * 100}%"></i></div>` : ""}
      ${preguntarFin ? `<div class="pfin"><b>¡Has terminado todos los pasos!</b> ¿Marcar la tarea como hecha?<div class="fila" style="margin:8px 0 0"><button class="btn" id="pfSi" style="margin:0">Sí, está hecha</button><button class="btn gris" id="pfNo" style="margin:0">Todavía no</button></div></div>` : ""}
      <div class="pasos">${f.pasos.map((p, i) => `<div class="paso ${p.hecho ? "hecho" : ""}">
        <button class="cb" data-pcb="${i}" aria-label="Marcar paso">${p.hecho ? "✓" : ""}</button>
        <input class="ptx" data-ptx="${i}" value="${esc(p.texto)}" aria-label="Paso">
        <label class="pfe ${p.fecha ? "con" : ""} ${p.fecha && p.fecha < hoy && !p.hecho ? "tarde" : ""}" title="Fecha del paso">${p.fecha ? fCorta(p.fecha) : "📅"}<input type="date" data-pfe="${i}" value="${p.fecha || ""}"></label>
        <button class="mini" data-pdel="${i}" aria-label="Quitar paso">✕</button></div>`).join("")}
        <div class="paso nuevo"><input id="pasoNuevo" class="ptx" placeholder="Añadir un paso… (p. ej. «buscar referencias viernes»)" autocomplete="off"><button class="mini v" id="pasoAdd">+</button></div></div>`;
  };
  const pintar = () => {
    const d = dep(f.depId), admite = d && etq(d.etiquetaId)?.admiteExamen;
    if (!admite) f.examen = false;
    const otra = typeof f.selloDesde === "string";
    const c = abrirCapa(`<h2>${nueva ? "Nueva tarea" : "Editar tarea"}</h2>
      <input class="campo" id="titulo" placeholder="¿Qué tienes que hacer?" value="${esc(f.titulo)}" autocomplete="off">
      ${f.evento ? `<div class="enlace">📅 Enlazada al evento «${esc(f.evento.titulo || f.titulo)}»${f.hora ? ` · ${f.hora}` : ""}. Si mueves el evento en Google, la tarea se mueve con él.</div>` : ""}
      <div class="lbl">Departamento</div>
      ${etiquetas().map((e) => `<div class="grupo"><b>${esc(e.nombre)}</b>${depsDe(e.id).map((x) => `<button class="chip ${f.depId === x.id ? "on" : ""}" data-dep="${x.id}" style="background:${x.color};color:${tinta(x.color)}">${esc(x.nombre)}</button>`).join("")}</div>`).join("")}
      ${admite ? `<div class="interruptor" id="swEx"><span class="minisello"></span><div class="t"><b>¿Es EXAMEN o entrega?</b><br>Sale arriba con el sello desde el día que elijas</div><span class="sw ${f.examen ? "on" : ""}"></span></div>` : ""}
      <div class="fila"><label class="caja"><span>Fecha${f.examen ? " del examen" : ""}</span><input type="date" lang="es" id="fecha" value="${f.fecha || ""}"></label>
        <label class="caja"><span>Duración</span><select id="dur">${[...new Set([15, 30, 45, 60, 90, 120, 180, 240, f.duracion || 60])].sort((a, b) => a - b).map((m) => `<option value="${m}" ${f.duracion === m ? "selected" : ""}>${durTxt(m)}</option>`).join("")}</select></label></div>
      <div class="fila"><label class="caja"><span>Descripción (opcional)</span><textarea id="notas" rows="3" placeholder="Detalles, enlaces…">${esc(f.notas || "")}</textarea></label></div>
      ${htmlPasos()}
      ${f.examen ? `<div class="lbl">Sello desde</div><div class="grupo">${[3, 7, 14, 30].map((n) => `<button class="chip ${f.selloDesde === n ? "on" : ""}" data-sello="${n}">${n} días antes</button>`).join("")}<button class="chip ${otra ? "on" : ""}" data-sello="otra">Otra fecha…</button></div>
        ${otra ? `<label class="caja"><span>Sello a partir del</span><input type="date" id="selloFecha" value="${f.selloDesde}"></label>` : ""}` : ""}
      ${f.examen || f.evento ? "" : `<div class="lbl">Repetir</div><div class="grupo">${[["no", "No"], ["dia", "Cada día"], ["semana", "Cada semana"], ["mes", "Cada mes"], ["cadaN", "Cada…"]].map(([k, x]) => `<button class="chip ${rep.tipo === k ? "on" : ""}" data-rep="${k}">${x}</button>`).join("")}</div>
        ${rep.tipo === "semana" ? `<div class="grupo">${[1, 2, 3, 4, 5, 6, 0].map((d) => `<button class="chip ${rep.dias.includes(d) ? "on" : ""}" data-rdia="${d}" style="min-width:38px">${SR.DIAS_SEM[d]}</button>`).join("")}</div>` : ""}
        ${rep.tipo === "cadaN" ? `<div class="fila" style="margin-top:0"><label class="caja"><span>Cada cuántos días</span><input type="number" min="2" max="60" id="repN" value="${rep.n}"></label></div>` : ""}
        ${rep.tipo !== "no" ? `<div class="fila" style="margin-top:4px"><label class="caja"><span>Hasta (opcional)</span><input type="date" id="repHasta" value="${rep.hasta || ""}"></label></div>
          <div class="nota" style="padding:6px 0 0">Aparece sola en cada fecha que toca, aunque no hayas tachado la anterior.${f.fecha ? "" : " Empieza hoy."}</div>` : ""}`}
      <button class="btn" id="guardar">Guardar</button>
      ${nueva ? "" : `<button class="btn sec" id="borrar">Eliminar tarea</button>`}
      ${serie && serie.activa !== false ? `<button class="btn sec" id="borrarSerie" style="margin-top:0">Dejar de repetir y eliminar esta</button>` : ""}`);
    const leer = () => {
      f.titulo = $("#titulo").value; f.fecha = $("#fecha").value || null; f.duracion = +$("#dur").value; f.notas = $("#notas").value; const sf = $("#selloFecha"); if (sf) f.selloDesde = sf.value || f.selloDesde;
      c.querySelectorAll("[data-ptx]").forEach((x) => { const p = f.pasos[+x.dataset.ptx]; if (p) p.texto = x.value; });
      const rn = $("#repN"); if (rn) rep.n = Math.max(2, Math.min(60, +rn.value || 2)); const rh = $("#repHasta"); if (rh) rep.hasta = rh.value || null;
    };
    // pasos
    c.querySelectorAll("[data-pcb]").forEach((b) => (b.onclick = () => {
      leer(); const p = f.pasos[+b.dataset.pcb]; p.hecho = !p.hecho; guardarPasos();
      preguntarFin = !nueva && !t.hecha && p.hecho && f.pasos.length > 0 && f.pasos.every((x) => x.hecho);
      pintar();
    }));
    c.querySelectorAll("[data-ptx]").forEach((x) => (x.onchange = () => { leer(); guardarPasos(); }));
    c.querySelectorAll("[data-pfe]").forEach((x) => {
      x.onclick = () => { try { x.showPicker(); } catch {} };
      x.onchange = () => { leer(); f.pasos[+x.dataset.pfe].fecha = x.value || null; guardarPasos(); pintar(); };
    });
    c.querySelectorAll("[data-pdel]").forEach((b) => (b.onclick = () => { leer(); f.pasos.splice(+b.dataset.pdel, 1); preguntarFin = false; guardarPasos(); pintar(); }));
    const anadirPaso = () => {
      leer(); const v = $("#pasoNuevo").value.trim(); if (!v) return;
      const r = leerLinea(v); // entiende fechas como en el volcado («viernes», «12/12»…)
      f.pasos.push({ id: idPaso(), texto: r.titulo || v, hecho: false, fecha: r.fecha || null });
      preguntarFin = false; guardarPasos(); pintar(); setTimeout(() => $("#pasoNuevo")?.focus(), 30);
    };
    $("#pasoAdd").onclick = anadirPaso;
    $("#pasoNuevo").onkeydown = (ev) => { if (ev.key === "Enter") { ev.preventDefault(); anadirPaso(); } };
    const pfSi = $("#pfSi"); if (pfSi) pfSi.onclick = async () => { cerrarCapa(); await store.update("tareas", t.id, { hecha: true, completada: Date.now(), mod: Date.now() }); toast("Tarea hecha 🐸", () => store.update("tareas", t.id, { hecha: false, completada: null })); };
    const pfNo = $("#pfNo"); if (pfNo) pfNo.onclick = () => { leer(); preguntarFin = false; pintar(); };
    c.querySelectorAll("[data-rep]").forEach((b) => (b.onclick = () => { leer(); rep.tipo = b.dataset.rep; if (rep.tipo === "semana" && !rep.dias.length) rep.dias = [aFecha(f.fecha || hoyISO()).getDay()]; pintar(); }));
    c.querySelectorAll("[data-rdia]").forEach((b) => (b.onclick = () => { leer(); const d = +b.dataset.rdia; rep.dias = rep.dias.includes(d) ? rep.dias.filter((x) => x !== d) : [...rep.dias, d]; pintar(); }));
    c.querySelectorAll("[data-dep]").forEach((b) => (b.onclick = () => { leer(); f.depId = b.dataset.dep; pintar(); }));
    c.querySelectorAll("[data-sello]").forEach((b) => (b.onclick = () => {
      leer(); const v = b.dataset.sello;
      if (v === "otra") { const base = f.fecha ? aFecha(f.fecha) : new Date(); base.setDate(base.getDate() - 10); base.setMinutes(base.getMinutes() - base.getTimezoneOffset()); f.selloDesde = base.toISOString().slice(0, 10); }
      else f.selloDesde = +v;
      pintar();
    }));
    const sw = $("#swEx"); if (sw) sw.onclick = () => { leer(); f.examen = !f.examen; pintar(); };
    $("#guardar").onclick = async () => {
      leer();
      if (!f.titulo.trim()) return toast("Escribe qué tienes que hacer");
      if (!f.depId) return toast("Elige un departamento");
      if (f.examen && !f.fecha) return toast("Pon la fecha del examen o entrega");
      if (rep.tipo === "semana" && !rep.dias.length) return toast("Elige al menos un día de la semana");
      const datos = { titulo: f.titulo.trim(), depId: f.depId, fecha: f.fecha, duracion: f.duracion, examen: !!f.examen, selloDesde: f.examen ? f.selloDesde : null, notas: (f.notas || "").trim(), pasos: f.pasos.filter((p) => p.texto.trim()), mod: Date.now(), ...(f.evento ? { evento: f.evento, hora: f.hora || null } : {}) };
      cerrarCapa();
      if (!nueva && t.gId && !datos.examen) { await GC.quitarEventoDeTarea(t); datos.gId = null; datos.gSync = null; }
      const repite = !datos.examen && rep.tipo !== "no";
      const regla = { tipo: rep.tipo, ...(rep.tipo === "semana" ? { dias: rep.dias } : {}), ...(rep.tipo === "cadaN" ? { n: rep.n } : {}) };
      if (repite && !serie) {
        // nueva serie: la primera copia es esta tarea (en su fecha o en la primera que toque)
        const base = { titulo: datos.titulo, depId: datos.depId, duracion: datos.duracion, regla, hasta: rep.hasta, activa: true, creada: Date.now() };
        let inicio = datos.fecha || hoyISO();
        const sid = await store.add("series", { ...base, inicio, ultima: inicio });
        const s0 = { ...base, id: sid, inicio };
        const primera = SR.toca(s0, inicio) ? inicio : SR.siguiente(s0, inicio);
        if (primera && primera !== inicio) await store.update("series", sid, { ultima: primera });
        if (nueva) await store.add("tareas", { id: SR.idInstancia(sid, primera || inicio), ...datos, fecha: primera || inicio, serieId: sid, hecha: false, creada: Date.now() });
        else await store.update("tareas", t.id, { ...datos, fecha: datos.fecha || inicio, serieId: sid });
        toast(`Se repite ${SR.textoRegla(regla)}`);
      } else if (serie) {
        await store.update("series", serie.id, repite ? { titulo: datos.titulo, depId: datos.depId, duracion: datos.duracion, regla, hasta: rep.hasta, activa: true } : { activa: false });
        await store.update("tareas", t.id, datos); toast(repite ? "Guardado (también las siguientes)" : "Ya no se repite");
      } else if (nueva) { await store.add("tareas", { ...datos, hecha: false, creada: Date.now() }); toast("Tarea añadida"); }
      else { await store.update("tareas", t.id, datos); toast("Guardado"); }
      if (datos.examen) GC.sincronizarExamenes();
    };
    const br = $("#borrar"); if (br) br.onclick = async () => {
      cerrarCapa(); const { gId, gSync, ...copia } = t; await store.remove("tareas", t.id);
      if (gId) GC.quitarEventoDeTarea(t);
      toast("Tarea eliminada", async () => { await store.add("tareas", { ...copia, mod: Date.now() }); if (copia.examen) GC.sincronizarExamenes(); });
    };
    const bs = $("#borrarSerie"); if (bs) bs.onclick = async () => { cerrarCapa(); await store.update("series", serie.id, { activa: false }); await store.remove("tareas", t.id); toast("Ya no se repite"); };
    if (nueva && !f.titulo) setTimeout(() => $("#titulo")?.focus(), 250);
  };
  pintar();
}

async function alternarHecha(id) {
  const t = store.get("tareas").find((x) => x.id === id); if (!t) return;
  const v = !t.hecha;
  await store.update("tareas", id, { hecha: v, completada: v ? Date.now() : null });
  if (v) toast(t.examen ? "¡Examen tachado! 🐸" : "Hecha", () => store.update("tareas", id, { hecha: false, completada: null }));
}

/* ---------- ajustes ---------- */
function pintarAjustes() {
  const a = aj();
  const pest = (k, t) => `<button class="${S.pest === k ? "on" : ""}" data-pest="${k}">${t}</button>`;
  let h = `<div class="top"><div><h1>Ajustes</h1></div><button class="redondo" data-a="cerrarAjustes" aria-label="Cerrar" style="background:var(--field)">✕</button></div>
    <div class="pest">${pest("dep", "Departamentos")}${pest("apa", "Apariencia")}${pest("av", "Avisos")}${pest("cal", "Calendario")}${pest("hor", "Horario")}</div>`;
  if (S.pest === "dep") {
    h += `<div class="st">Etiquetas y departamentos <button data-a="nuevaEtq">+ Nueva etiqueta</button></div>`;
    const es = etiquetas();
    es.forEach((e, i) => {
      const ds = depsDe(e.id);
      h += `<div class="sec"><div class="gh"><span class="cuad" style="background:${e.color}"></span><span style="flex:1;cursor:pointer" data-a="editEtq" data-id="${e.id}">${esc(e.nombre)}</span>
        ${e.admiteExamen ? `<span class="etq">✦ admite EXAMEN</span>` : ""}
        <span class="flechas"><button data-a="subeEtq" data-id="${e.id}" ${i === 0 ? "disabled" : ""}>▲</button><button data-a="bajaEtq" data-id="${e.id}" ${i === es.length - 1 ? "disabled" : ""}>▼</button></span></div>
        ${ds.map((d, j) => `<div class="dr"><span class="cuad" style="background:${d.color}"></span><span class="nm" data-a="editDep" data-id="${d.id}">${esc(d.nombre)}<small>${d.calendario ? "📅 " + esc(d.calendario) : "Sin calendario"}</small></span>
          <span class="imp ${d.importancia === 1 ? "i1" : ""}">${d.importancia ? "Imp. " + d.importancia : "—"}</span>
          <span class="flechas"><button data-a="subeDep" data-id="${d.id}" ${j === 0 ? "disabled" : ""}>▲</button><button data-a="bajaDep" data-id="${d.id}" ${j === ds.length - 1 ? "disabled" : ""}>▼</button></span></div>`).join("")}
        <button class="anadir" data-a="nuevoDep" data-id="${e.id}">+ Añadir departamento</button></div>`;
    });
    h += `<div class="nota">Toca un nombre para cambiar su color, importancia o calendario.</div>`;
    const apr = aj().volcadoAprende?.frases?.length || 0;
    h += `<div class="st">Volcado rápido</div><div class="sec"><div class="nota" style="padding:4px 0 8px">Cuando corriges el departamento de una tarea en el volcado, la app lo recuerda para la próxima vez.${apr ? ` Ahora recuerda ${apr} tarea${apr > 1 ? "s" : ""}.` : " Todavía no ha aprendido nada."}</div>
      ${apr ? `<button class="btn sec" data-a="olvidarVolcado" style="margin-top:0">Olvidar lo aprendido</button>` : ""}</div>`;
  } else if (S.pest === "apa") {
    const subidos = [...store.get("fondos")].sort((x, y) => (x.creada || 0) - (y.creada || 0));
    const D = (S.dispFondo ||= esMovil() ? "movil" : "pc"), aqui = esMovil() ? "movil" : "pc";
    const fb = (id, css, extra = "") => `<button class="${fondoDe(a, D) === id ? "on" : ""}" data-fondo="${id}" style="background:${css};background-size:cover;background-position:center">${extra}</button>`;
    const bh = bloquesHoyCfg();
    h += `<div class="st" id="secHoy">Pantalla Hoy</div><div class="sec">${bh.map((b, i) => `<div class="kv"><span>${esc(BLOQUES_HOY.find(([k]) => k === b.k)[1])}</span><span style="display:flex;align-items:center;gap:8px"><span class="flechas"><button data-bhu="${i}" ${i === 0 ? "disabled" : ""}>▲</button><button data-bhd="${i}" ${i === bh.length - 1 ? "disabled" : ""}>▼</button></span><span class="sw ${b.on ? "on" : ""}" data-bh="${i}"></span></span></div>`).join("")}</div>
      <div class="nota">Elige qué se ve en la pantalla de Tareas y en qué orden.</div>`;
    h += `<div class="st">Fondo</div><div class="sec" style="padding-top:10px"><div class="seg">${[["pc", "💻 Ordenador"], ["movil", "📱 Móvil"]].map(([k, t]) => `<button class="${D === k ? "on" : ""}" data-disp="${k}">${t}${k === aqui ? " · aquí" : ""}</button>`).join("")}</div><div class="fondos">
      ${fb("ranas", "url(img/ranas.jpg)")}${fb("fennel", "linear-gradient(160deg,#EBDEC0,#C6C09C)")}${fb("flor", "linear-gradient(160deg,#FECDBE,#B7CBDB)")}${fb("neutro", "linear-gradient(160deg,#F5F3EF,#E7E4DE)")}
      ${subidos.map((x) => fb(x.id, `url(${x.data})`, `<span class="x" data-borrafondo="${x.id}">✕</span>`)).join("")}
      <button class="subir" data-a="subirFondo">+<br>Subir<br>imagen</button></div>
      <div class="rango">Opacidad tarjetas <input type="range" min="20" max="95" step="5" value="${opacidadDe(a, D)}" id="opac"><b id="opacV">${opacidadDe(a, D)} %</b></div></div>
      <div class="nota">Eliges un fondo para el ordenador y otro para el móvil (web instalada y app Android).</div>
      <div class="st">Tema</div><div class="sec" style="padding:8px"><div class="seg">${[["auto", "Automático"], ["claro", "Claro"], ["oscuro", "Oscuro"]].map(([k, t]) => `<button class="${(a.tema || "auto") === k ? "on" : ""}" data-tema="${k}">${t}</button>`).join("")}</div></div>
      <div class="st">Icono de la app <span style="text-transform:none;letter-spacing:0">${S.iconos.length} en la galería</span></div>
      <div class="sec"><div class="iconos">${S.iconos.map((n) => `<button class="${(a.icono || "15de0d103dc1620d373af188a6e1a28a.jpg") === n ? "on" : ""}" data-icono="${n}"><img src="iconos/${n}" loading="lazy" alt=""></button>`).join("")}</div></div>
      <div class="nota">En el ordenador cambia el icono de la pestaña; en la app Android cambia el icono de la app. Para añadir iconos nuevos, mételos en <b>GaleriaIconoApp</b>, publica y vuelve a compilar la app Android.</div>
      <div class="st">Sello de recordatorio</div><div class="sec">
        <div class="kv">Mostrar sello en los EXÁMENES <span class="sw ${a.selloActivo !== false ? "on" : ""}" data-a="swSello"></span></div>
        <div class="kv">Sello por defecto al crear un examen <select id="selloDef">${[3, 7, 14, 30].map((n) => `<option value="${n}" ${(a.selloDefecto ?? 7) === n ? "selected" : ""}>${n} días antes</option>`).join("")}</select></div></div>
      <div class="nota">En cada examen puedes elegir otro día al crearlo o editarlo.</div>`;
  } else if (S.pest === "av") {
    const av = avisosCfg();
    const hora = (k, v) => `<input type="time" data-avh="${k}" value="${v}" style="background:transparent;border:none;color:var(--mu);font-size:13px">`;
    const fila = (k, t, sub, extra = "") => `<div class="kv"><span>${t}${sub ? `<small style="display:block;font-size:11px;color:var(--mu);margin-top:2px">${sub}</small>` : ""}</span><span style="display:flex;align-items:center;gap:8px;flex:none">${av[k].on ? extra : ""}<span class="sw ${av[k].on ? "on" : ""}" data-avon="${k}"></span></span></div>`;
    h += `<div class="st">Avisos en el móvil</div><div class="sec">
      ${fila("manana", "Resumen de la mañana", "tareas, primer bloque y exámenes cercanos", hora("manana", av.manana.hora))}
      ${fila("bloque", "Antes de cada bloque del horario", "con «Empezar» y «+15 min más tarde»", `<select data-avmin="bloque">${[5, 10, 15, 30].map((m) => `<option value="${m}" ${av.bloque.min === m ? "selected" : ""}>${m} min</option>`).join("")}</select>`)}
      ${fila("examen", "Exámenes", "el día que empieza el sello y la víspera", hora("examen", av.examen.hora))}
      ${fila("vencen", "Tareas que vencen hoy sin hacer", "con «Hecha» y «Mañana»", hora("vencen", av.vencen.hora))}
      ${fila("cierre", "Cierre del día", "solo si quedan bloques sin cerrar", hora("cierre", av.cierre.hora))}
      ${fila("silencio", "No molestar", "", `${hora("silencio", av.silencio.desde)}–<input type="time" data-avh2="silencio" value="${av.silencio.hasta}" style="background:transparent;border:none;color:var(--mu);font-size:13px">`)}</div>
      <div class="sec"><div class="kv"><span>Probar un aviso</span><button data-a="probarAviso" style="color:var(--fern);font-weight:800">Enviar</button></div>
      <div class="kv"><span>Aplicar los cambios en el móvil ya</span><button data-a="aplicarAvisos" style="color:var(--fern);font-weight:800">Aplicar</button></div></div>
      <div class="nota">Los avisos los da la app Android, aunque esté cerrada; en el ordenador no hay avisos. Los cambios llegan al móvil en la siguiente sincronización (como mucho 30 min) o al pulsar «Aplicar» desde la app.</div>`;
  } else if (S.pest === "hor") {
    const hz = cfgHorario(), hh = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:00${m >= 1440 ? " (día siguiente)" : ""}`;
    const DS = ["D", "L", "M", "X", "J", "V", "S"];
    const listaCals = (campo) => GC.G.calendarios.length ? GC.G.calendarios.map((x) => `<div class="kv"><span><span class="cuad" style="display:inline-block;width:12px;height:12px;border-radius:4px;background:${x.color};vertical-align:-1px"></span> ${esc(x.nombre)}</span><span class="sw ${hz[campo].some((n) => n.toLowerCase() === x.nombre.toLowerCase()) ? "on" : ""}" data-hcal="${campo}" data-n="${esc(x.nombre)}"></span></div>`).join("") : `<div class="kv"><span class="sub" style="margin:0">${esc(hz[campo].join(", ") || "Ninguno")} · conecta Google Calendar para elegir</span></div>`;
    h += `<div class="st">Franja del día</div><div class="sec">
      <div class="kv">Empieza <select data-hz="inicio">${[5, 6, 7, 8, 9, 10].map((x) => `<option value="${x * 60}" ${hz.inicio === x * 60 ? "selected" : ""}>${hh(x * 60)}</option>`).join("")}</select></div>
      <div class="kv">Termina <select data-hz="fin">${[20, 21, 22, 23, 24, 25, 26].map((x) => `<option value="${x * 60}" ${hz.fin === x * 60 ? "selected" : ""}>${hh(x * 60)}</option>`).join("")}</select></div></div>
      <div class="st">Preparación</div><div class="sec">
      <div class="kv">Antes de la primera clase <select data-hz="prepClase">${[0, 30, 60, 90, 120, 150, 180].map((m) => `<option value="${m}" ${hz.prepClase === m ? "selected" : ""}>${m ? durTxt(m) : "Nada"}</option>`).join("")}</select></div>
      <div class="kv">Antes de planes personales <select data-hz="prepPersonal">${[0, 30, 60, 90, 120, 150, 180].map((m) => `<option value="${m}" ${hz.prepPersonal === m ? "selected" : ""}>${m ? durTxt(m) : "Nada"}</option>`).join("")}</select></div></div>
      <div class="st">Calendarios que son clases</div><div class="sec">${listaCals("calsClase")}</div>
      <div class="st">Calendarios de planes personales</div><div class="sec">${listaCals("calsPersonal")}</div>
      <div class="st">Ejercicio</div><div class="sec">
      <div class="kv">Sugerir ejercicio <span class="sw ${hz.ejercicio.activo ? "on" : ""}" data-a="swEjer"></span></div>
      ${hz.ejercicio.activo ? `<div class="kv">Días <span class="grupo" style="margin:0;justify-content:flex-end">${[1, 2, 3, 4, 5, 6, 0].map((d) => `<button class="chip ${hz.ejercicio.dias.includes(d) ? "on" : ""}" data-edia="${d}" style="padding:5px 9px">${DS[d]}</button>`).join("")}</span></div>
      <div class="kv">Duración <select data-ez="min">${[30, 45, 60, 90, 120].map((m) => `<option value="${m}" ${hz.ejercicio.min === m ? "selected" : ""}>${durTxt(m)}</option>`).join("")}</select></div>` : ""}</div>
      <div class="nota">La comida (14:00) y el descanso (18:00) salen como sugerencias en «Por colocar».</div>`;
  } else {
    const c = a.calendario || {};
    h += `<div class="st">Google Calendar</div><div class="sec">
      <div class="kv">Estado <span class="sub" style="margin:0">${{ conectado: "Conectado ✓", conectando: "Conectando…", "sin-id": "Falta el ID de cliente", desconectado: "Sin conectar" }[GC.G.estado]}</span>
        ${GC.G.estado === "conectado" ? '<button data-a="gdesconectar" style="color:var(--stamp);font-weight:700;font-size:13px">Desconectar</button>' : GC.G.estado === "desconectado" ? '<button data-a="gconectar" style="color:var(--fern);font-weight:700;font-size:13px">Conectar</button>' : ""}</div>
      <div class="kv">Cuándo se sincroniza <span class="sub" style="margin:0">Mientras la app está abierta</span></div>
      <div class="kv">Sentido <span class="sub" style="margin:0">En los dos sentidos</span></div>
      <div class="kv">Si hay conflicto, manda… <select id="conflicto">${[["ninguna", "Sin jerarquía (gana el último cambio)"], ["app", "Manda la app"], ["google", "Manda Google Calendar"]].map(([k, t]) => `<option value="${k}" ${(c.conflicto || "ninguna") === k ? "selected" : ""}>${t}</option>`).join("")}</select></div>
      <div class="kv">Calendario de los EXÁMENES ${GC.G.calendarios.length ? `<select id="calEx">${GC.G.calendarios.map((x) => `<option value="${esc(x.nombre)}" ${GC.calExamen()?.id === x.id ? "selected" : ""}>${esc(x.nombre)}</option>`).join("")}</select>` : `<input id="calEx" value="${esc(c.calExamen || "EXAMENES")}" style="background:transparent;border:none;text-align:right;color:var(--mu);font-size:13px">`}</div></div>
      <div class="nota">Los exámenes se copian a ese calendario y los que crees allí aparecen como exámenes en la app.</div>
      ${GC.G.calendarios.length ? `<div class="st">Calendarios que se ven</div><div class="sec">${GC.G.calendarios.map((x) => { const on = GC.calsVisibles().includes(x.id); return `<div class="kv"><span><span class="cuad" style="display:inline-block;width:12px;height:12px;border-radius:4px;background:${x.color};vertical-align:-1px"></span> ${esc(x.nombre)}</span><span class="sw ${on ? "on" : ""}" data-calvis="${esc(x.id)}"></span></div>`; }).join("")}</div>
      <div class="nota">Por defecto se ven los calendarios de tus departamentos y el de exámenes.</div>` : ""}
      <div class="st">Cada departamento → su calendario</div><div class="sec">
      ${deps().map((d) => `<div class="kv" data-a="editDep" data-id="${d.id}" style="cursor:pointer"><span><span class="cuad" style="display:inline-block;width:12px;height:12px;border-radius:4px;background:${d.color};vertical-align:-1px"></span> ${esc(d.nombre)}</span><span class="sub" style="margin:0">${esc(d.calendario || "— elegir —")}${GC.G.estado === "conectado" && d.calendario && !GC.calPorNombre(d.calendario) ? " ⚠ no existe" : ""}</span></div>`).join("")}</div>
      <div class="st" id="secAndroid">App Android y widget</div><div class="sec">
        <div class="kv"><span>Widget de la pantalla de inicio</span><button data-a="vincular" style="color:var(--fern);font-weight:700;font-size:13px">Vincular</button></div></div>
      <div class="nota">Pulsa «Vincular» desde la app Mi día instalada en tu Android: el widget podrá leer y tachar tus tareas aunque la app esté cerrada. Si cambias de cuenta o cierras sesión, vuelve a vincularlo.</div>
      <div class="st">Cuenta</div><div class="sec"><div class="kv">${esc(S.user?.email || "")}<button data-a="logout" style="color:var(--stamp);font-weight:700">Cerrar sesión</button></div></div>`;
  }
  const c = $("#capa");
  if (!c.querySelector(".panel")) abrirCapa("", "panel");
  const y = c.querySelector(".panel").scrollTop;
  c.querySelector(".panel .in").innerHTML = h;
  c.querySelector(".panel").scrollTop = y;
  enlazarAjustes(c);
}

function enlazarAjustes(c) {
  c.querySelectorAll("[data-pest]").forEach((b) => (b.onclick = () => { S.pest = b.dataset.pest; c.querySelector(".panel").scrollTop = 0; pintarAjustes(); }));
  c.querySelectorAll("[data-fondo]").forEach((b) => (b.onclick = (ev) => {
    if (ev.target.dataset.borrafondo) return borrarFondo(ev.target.dataset.borrafondo);
    store.setAjustes(separar(aj(), { [claveF(S.dispFondo)]: b.dataset.fondo }));
  }));
  const bhG = (fn) => { const l = bloquesHoyCfg().map((x) => ({ ...x })); fn(l); store.setAjustes({ bloquesHoy: l }); };
  c.querySelectorAll("[data-bh]").forEach((b) => (b.onclick = () => bhG((l) => { l[+b.dataset.bh].on = !l[+b.dataset.bh].on; })));
  c.querySelectorAll("[data-bhu]").forEach((b) => (b.onclick = () => bhG((l) => { const i = +b.dataset.bhu; [l[i - 1], l[i]] = [l[i], l[i - 1]]; })));
  c.querySelectorAll("[data-bhd]").forEach((b) => (b.onclick = () => bhG((l) => { const i = +b.dataset.bhd; [l[i + 1], l[i]] = [l[i], l[i + 1]]; })));
  c.querySelectorAll("[data-tema]").forEach((b) => (b.onclick = () => store.setAjustes({ tema: b.dataset.tema })));
  c.querySelectorAll("[data-icono]").forEach((b) => (b.onclick = () => {
    store.setAjustes({ icono: b.dataset.icono });
    if (enAndroid()) location.href = `intent://icono?f=${encodeURIComponent(b.dataset.icono)}#Intent;scheme=midia;package=es.midia.app;end`;
  }));
  const op = $("#opac");
  c.querySelectorAll("[data-disp]").forEach((b) => (b.onclick = () => { S.dispFondo = b.dataset.disp; pintarAjustes(); }));
  if (op) { op.oninput = () => { $("#opacV").textContent = op.value + " %"; if (S.dispFondo !== (esMovil() ? "movil" : "pc")) return; document.documentElement.style.setProperty("--card", document.documentElement.dataset.tema === "oscuro" ? `rgba(30,33,28,${op.value / 100})` : `rgba(255,255,255,${op.value / 100})`); }; op.onchange = () => store.setAjustes(separar(aj(), { [claveO(S.dispFondo)]: +op.value })); }
  const sd = $("#selloDef"); if (sd) sd.onchange = () => store.setAjustes({ selloDefecto: +sd.value });
  c.querySelectorAll("[data-avon]").forEach((x) => (x.onclick = () => { const k = x.dataset.avon, av = avisosCfg(); guardaAv({ [k]: { ...av[k], on: !av[k].on } }); }));
  c.querySelectorAll("[data-avh]").forEach((x) => (x.onchange = () => { const k = x.dataset.avh, av = avisosCfg(); if (x.value) guardaAv({ [k]: { ...av[k], [k === "silencio" ? "desde" : "hora"]: x.value } }); }));
  c.querySelectorAll("[data-avh2]").forEach((x) => (x.onchange = () => { const av = avisosCfg(); if (x.value) guardaAv({ silencio: { ...av.silencio, hasta: x.value } }); }));
  c.querySelectorAll("[data-avmin]").forEach((x) => (x.onchange = () => { const av = avisosCfg(); guardaAv({ bloque: { ...av.bloque, min: +x.value } }); }));
  const guardaHz = (d) => store.setAjustes({ horario: { ...cfgHorario(), ...d } });
  c.querySelectorAll("[data-hz]").forEach((x) => (x.onchange = () => guardaHz({ [x.dataset.hz]: +x.value })));
  c.querySelectorAll("[data-ez]").forEach((x) => (x.onchange = () => guardaHz({ ejercicio: { ...cfgHorario().ejercicio, min: +x.value } })));
  c.querySelectorAll("[data-edia]").forEach((x) => (x.onclick = () => { const d = +x.dataset.edia, ds = cfgHorario().ejercicio.dias; guardaHz({ ejercicio: { ...cfgHorario().ejercicio, dias: ds.includes(d) ? ds.filter((y) => y !== d) : [...ds, d] } }); }));
  c.querySelectorAll("[data-hcal]").forEach((x) => (x.onclick = () => { const k = x.dataset.hcal, n = x.dataset.n, l = cfgHorario()[k]; const tiene = l.some((y) => y.toLowerCase() === n.toLowerCase()); guardaHz({ [k]: tiene ? l.filter((y) => y.toLowerCase() !== n.toLowerCase()) : [...l, n] }); }));
  const cf = $("#conflicto"); if (cf) cf.onchange = () => store.setAjustes({ calendario: { ...(aj().calendario || {}), conflicto: cf.value } });
  c.querySelectorAll("[data-calvis]").forEach((b) => (b.onclick = () => { const id = b.dataset.calvis, ex = { ...(aj().calendario?.extra || {}) }; ex[id] = !GC.calsVisibles().includes(id); store.setAjustes({ calendario: { ...(aj().calendario || {}), extra: ex } }); GC.invalidar(); }));
  const ce = $("#calEx"); if (ce) ce.onchange = () => store.setAjustes({ calendario: { ...(aj().calendario || {}), calExamen: ce.value.trim() } });
}

async function borrarFondo(id) {
  const a = aj(), cambios = {};
  if (a.fondo === id) cambios.fondo = "ranas";
  if (a.fondoMovil === id) cambios.fondoMovil = "ranas";
  if (Object.keys(cambios).length) await store.setAjustes(cambios);
  await store.remove("fondos", id); toast("Fondo eliminado");
}

function subirFondo() {
  const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*";
  inp.onchange = async () => {
    const file = inp.files[0]; if (!file) return;
    toast("Preparando la imagen…");
    const img = await createImageBitmap(file);
    const k = Math.min(1, 1400 / Math.max(img.width, img.height));
    const cv = document.createElement("canvas"); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
    cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
    let q = 0.8, data = cv.toDataURL("image/jpeg", q);
    while (data.length > 900000 && q > 0.35) { q -= 0.1; data = cv.toDataURL("image/jpeg", q); }
    const id = await store.add("fondos", { data, creada: Date.now() });
    await store.setAjustes(separar(aj(), { [claveF(S.dispFondo || (esMovil() ? "movil" : "pc"))]: id })); toast("Fondo cambiado");
  };
  inp.click();
}

async function mover(coll, lista, id, dir) {
  const i = lista.findIndex((x) => x.id === id), j = i + dir;
  if (j < 0 || j >= lista.length) return;
  [lista[i], lista[j]] = [lista[j], lista[i]];
  await Promise.all(lista.map((x, k) => (x.orden !== k ? store.update(coll, x.id, { orden: k }) : null)));
}

function selectorColor(actual) {
  return `<div class="colores">${PALETA.map(([n, c]) => tonos(c)).flat().map((c) => `<button class="${c.toUpperCase() === (actual || "").toUpperCase() ? "on" : ""}" data-color="${c}" style="background:${c}" title="${c}"></button>`).join("")}</div>
    <div class="nota" style="padding:6px 0 0">Columnas: claro · color de la paleta · oscuro. ${PALETA.map(([n]) => n).join(", ")}.</div>`;
}

function hojaDep(d, etiquetaId) {
  const nuevo = !d;
  const f = d ? { ...d } : { nombre: "", etiquetaId, color: etq(etiquetaId)?.color || "#768E78", importancia: null, calendario: "" };
  let borrando = false;
  const pintar = () => {
    const nT = d ? store.get("tareas").filter((t) => t.depId === d.id && !t.hecha).length : 0;
    const c = abrirCapa(`<h2>${nuevo ? "Nuevo departamento" : "Departamento"}</h2>
      <input class="campo" id="nom" placeholder="Nombre" value="${esc(f.nombre)}">
      <div class="lbl">Etiqueta</div><div class="grupo">${etiquetas().map((e) => `<button class="chip ${f.etiquetaId === e.id ? "on" : ""}" data-etq="${e.id}" style="background:${e.color};color:${tinta(e.color)}">${esc(e.nombre)}</button>`).join("")}</div>
      <div class="lbl">Color</div>${selectorColor(f.color)}
      <div class="lbl">Importancia</div><div class="seg">${[[null, "Sin importancia"], [1, "1 (más)"], [2, "2"]].map(([k, t]) => `<button class="${f.importancia === k ? "on" : ""}" data-imp="${k}">${t}</button>`).join("")}</div>
      <div class="lbl">Calendario de Google</div>${GC.G.calendarios.length ? `<select class="campo" id="cal" style="font-size:15px;border-width:1.5px"><option value="">— ninguno —</option>${GC.G.calendarios.map((x) => `<option value="${esc(x.nombre)}" ${GC.calPorNombre(f.calendario)?.id === x.id ? "selected" : ""}>${esc(x.nombre)}</option>`).join("")}${f.calendario && !GC.calPorNombre(f.calendario) ? `<option selected value="${esc(f.calendario)}">${esc(f.calendario)} (no existe)</option>` : ""}</select>` : `<input class="campo" id="cal" placeholder="Nombre del calendario (p. ej. TFG)" value="${esc(f.calendario || "")}" style="font-size:15px;border-width:1.5px">`}
      <button class="btn" id="guardar">Guardar</button>
      ${nuevo ? "" : borrando ? `<div class="nota" style="padding:12px 0 0">${nT ? `Tiene ${nT} tarea(s) pendientes. ¿A qué departamento las muevo?` : "No tiene tareas pendientes."}</div>
        ${nT ? `<select class="campo" id="destino" style="font-size:15px;border-width:1.5px">${deps().filter((x) => x.id !== d.id).map((x) => `<option value="${x.id}">${esc(etq(x.etiquetaId)?.nombre || "")} › ${esc(x.nombre)}</option>`).join("")}</select>` : ""}
        <button class="btn sec" id="confirmar">Sí, eliminar departamento</button>` : `<button class="btn sec" id="borrar">Eliminar departamento</button>`}`);
    const leer = () => { f.nombre = $("#nom").value; f.calendario = $("#cal").value; };
    c.querySelectorAll("[data-etq]").forEach((b) => (b.onclick = () => { leer(); f.etiquetaId = b.dataset.etq; pintar(); }));
    c.querySelectorAll("[data-color]").forEach((b) => (b.onclick = () => { leer(); f.color = b.dataset.color; pintar(); }));
    c.querySelectorAll("[data-imp]").forEach((b) => (b.onclick = () => { leer(); f.importancia = b.dataset.imp === "null" ? null : +b.dataset.imp; pintar(); }));
    $("#guardar").onclick = async () => {
      leer(); if (!f.nombre.trim()) return toast("Ponle un nombre");
      const datos = { nombre: f.nombre.trim(), etiquetaId: f.etiquetaId, color: f.color, importancia: f.importancia, calendario: f.calendario.trim() };
      if (nuevo) await store.add("departamentos", { ...datos, orden: depsDe(f.etiquetaId).length });
      else await store.update("departamentos", d.id, { ...datos, ...(d.etiquetaId !== f.etiquetaId ? { orden: depsDe(f.etiquetaId).length } : {}) });
      volverAjustes();
    };
    const b = $("#borrar"); if (b) b.onclick = () => { leer(); borrando = true; pintar(); };
    const cf = $("#confirmar"); if (cf) cf.onclick = async () => {
      const dest = $("#destino")?.value;
      if (dest) await Promise.all(store.get("tareas").filter((t) => t.depId === d.id).map((t) => store.update("tareas", t.id, { depId: dest })));
      await store.remove("departamentos", d.id); toast("Departamento eliminado"); volverAjustes();
    };
  };
  pintar();
}

function hojaEtq(e) {
  const nueva = !e;
  const f = e ? { ...e } : { nombre: "", color: "#768E78", admiteExamen: false };
  const pintar = () => {
    const nD = e ? depsDe(e.id).length : 0;
    const c = abrirCapa(`<h2>${nueva ? "Nueva etiqueta" : "Etiqueta"}</h2>
      <input class="campo" id="nom" placeholder="Nombre (p. ej. Casa)" value="${esc(f.nombre)}">
      <div class="lbl">Color</div>${selectorColor(f.color)}
      <div class="interruptor" id="swEx" style="margin-top:14px"><span class="minisello"></span><div class="t"><b>Admite EXAMEN</b><br>Sus tareas pueden marcarse como examen o entrega</div><span class="sw ${f.admiteExamen ? "on" : ""}"></span></div>
      <button class="btn" id="guardar">Guardar</button>
      ${nueva ? "" : nD ? `<div class="nota" style="padding:10px 0 0;text-align:center">Para eliminarla, primero mueve o borra sus ${nD} departamentos.</div>` : `<button class="btn sec" id="borrar">Eliminar etiqueta</button>`}`);
    const leer = () => { f.nombre = $("#nom").value; };
    c.querySelectorAll("[data-color]").forEach((b) => (b.onclick = () => { leer(); f.color = b.dataset.color; pintar(); }));
    $("#swEx").onclick = () => { leer(); f.admiteExamen = !f.admiteExamen; pintar(); };
    $("#guardar").onclick = async () => {
      leer(); if (!f.nombre.trim()) return toast("Ponle un nombre");
      const datos = { nombre: f.nombre.trim(), color: f.color, admiteExamen: f.admiteExamen };
      if (nueva) await store.add("etiquetas", { ...datos, orden: etiquetas().length }); else await store.update("etiquetas", e.id, datos);
      volverAjustes();
    };
    const b = $("#borrar"); if (b) b.onclick = async () => { await store.remove("etiquetas", e.id); if (S.filtro === e.id) S.filtro = "todo"; volverAjustes(); };
  };
  pintar();
}

function volverAjustes() { if (S.capa === "dep>") return cerrarCapa(); $("#capa").innerHTML = ""; S.capa = "ajustes"; pintarAjustes(); }

/* ---------- avisos (los programa la app Android) ---------- */
const AVISOS_DEF = { manana: { on: true, hora: "08:30" }, bloque: { on: true, min: 10 }, examen: { on: true, hora: "20:00" }, vencen: { on: true, hora: "18:00" }, cierre: { on: true, hora: "21:30" }, silencio: { on: true, desde: "23:00", hasta: "07:00" } };
function avisosCfg() { const a = aj().avisos || {}; return Object.fromEntries(Object.entries(AVISOS_DEF).map(([k, v]) => [k, { ...v, ...(a[k] || {}) }])); }
const guardaAv = (d) => store.setAjustes({ avisos: { ...avisosCfg(), ...d } });

/* ---------- clics ---------- */
document.addEventListener("click", async (ev) => {
  const el = ev.target.closest("[data-a]"); if (!el) return;
  const a = el.dataset.a, id = el.dataset.id;
  if (a === "hecha") { ev.stopPropagation(); return alternarHecha(id); }
  const acciones = {
    login: () => store.login().then(() => sincronizar()).catch((e) => toast("No se pudo entrar: " + e.code)),
    logout: () => { cerrarCapa(); store.logout(); },
    logout2: () => store.logout(),
    probarDemo: () => { location.href = "./?demo"; },
    reiniciarDemo: () => { reiniciarAyuda(); store.logout(); },
    salirDemo: () => { location.href = "./"; },
    filtro: () => { S.filtro = id; render(); },
    verHechas: () => { S.verHechas = !S.verHechas; render(); },
    nueva: () => hojaTarea(),
    volcado: () => hojaVolcado(),
    depto: () => hojaDepartamento(id),
    editNotaDia: () => editarNotaDia(),
    personalizarHoy: () => { S.capa = "ajustes"; S.pest = "apa"; pintarAjustes(); setTimeout(() => $("#secHoy")?.scrollIntoView({ behavior: "smooth" }), 250); },
    pasoHecho: async () => {
      const [tid, pid] = id.split("|"); const t = store.get("tareas").find((x) => x.id === tid); if (!t) return;
      const pasos = (t.pasos || []).map((p) => (p.id === pid ? { ...p, hecho: true } : p));
      await store.update("tareas", tid, { pasos, mod: Date.now() });
      if (pasos.every((p) => p.hecho)) hojaTarea({ ...t, pasos }, {}, { preguntarFin: true });
      else toast("Paso hecho", () => store.update("tareas", tid, { pasos: t.pasos, mod: Date.now() }));
    },
    cerrarDep: () => { S.capa = null; cerrarCapa(); },
    depNueva: () => hojaTarea(null, { depId: S.depVista }),
    depVolcado: () => hojaVolcado({ depId: S.depVista }),
    semana: () => { const l = id || semanaPorDefecto(); marcarSemanaVista(l); hojaSemana(l); },
    olvidarVolcado: async () => { await olvidarVolcado(); toast("Olvidado"); pintarAjustes(); },
    vista: () => { S.vista = id; cerrarCapa(); if (id === "cierre" || id === "horario") fechaInicial(id); window.scrollTo(0, 0); pintarVista(); },
    gconectar: async () => { const ok = await GC.conectar(true); if (ok) { GC.sincronizarExamenes(); recargarCalendario(); } else toast("No se pudo conectar con Google Calendar"); if (S.capa === "ajustes") pintarAjustes(); },
    probarAviso: () => { if (!enAndroid()) return toast("Los avisos solo funcionan en la app Android"); location.href = "intent://probar#Intent;scheme=midia;package=es.midia.app;end"; },
    aplicarAvisos: () => { if (!enAndroid()) return toast("Ábrelo desde la app Android"); location.href = "intent://avisos#Intent;scheme=midia;package=es.midia.app;end"; },
    vincular: () => {
      const c = store.credencialesWidget();
      if (!c?.rt) return toast("Vuelve a iniciar sesión y prueba otra vez");
      const q = new URLSearchParams(c).toString();
      const vuelta = encodeURIComponent(location.origin + "/?sinapp");
      location.href = `intent://vincular?${q}#Intent;scheme=midia;package=es.midia.app;S.browser_fallback_url=${vuelta};end`;
    },
    gdesconectar: () => { GC.desconectar(); if (S.capa === "ajustes") pintarAjustes(); },
    nuevoEv: () => {
      const c = abrirCapa(`<h2>¿Qué quieres añadir?</h2><div class="fila"><button class="btn gris" id="qEv" style="margin-top:4px">📅 Evento</button><button class="btn" id="qTa" style="margin-top:4px">☑ Tarea</button></div>`);
      $("#qEv").onclick = () => import("./calendario.js").then((m) => m.hojaEvento(null, S.cal?.ref));
      $("#qTa").onclick = () => hojaTarea(null, {});
    },
    editar: () => hojaTarea(store.get("tareas").find((t) => t.id === id)),
    cerrar: () => (S.capa === "ajustes" ? volverAjustes() : cerrarCapa()),
    ajustes: () => { S.capa = "ajustes"; pintarAjustes(); },
    cerrarAjustes: () => cerrarCapa(),
    editDep: () => hojaDep(dep(id)),
    nuevoDep: () => hojaDep(null, id),
    editEtq: () => hojaEtq(etq(id)),
    nuevaEtq: () => hojaEtq(),
    subeDep: () => mover("departamentos", depsDe(dep(id).etiquetaId), id, -1),
    bajaDep: () => mover("departamentos", depsDe(dep(id).etiquetaId), id, 1),
    subeEtq: () => mover("etiquetas", etiquetas(), id, -1),
    bajaEtq: () => mover("etiquetas", etiquetas(), id, 1),
    swEjer: () => store.setAjustes({ horario: { ...cfgHorario(), ejercicio: { ...cfgHorario().ejercicio, activo: !cfgHorario().ejercicio.activo } } }),
    subirFondo, swSello: () => store.setAjustes({ selloActivo: aj().selloActivo === false }),
  };
  acciones[a]?.();
});

/* ---------- arranque ---------- */
// ¿Estamos dentro de la app Android? (la app abre la web con este «referrer»)
if (document.referrer.startsWith("android-app://es.midia.app")) { try { localStorage.setItem("midia-android", "1"); } catch {} }
function enAndroid() { try { return localStorage.getItem("midia-android") === "1"; } catch { return false; } }
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
fetch("iconos/iconos.json").then((r) => r.json()).then((l) => { S.iconos = l; if (S.capa === "ajustes") pintarAjustes(); }).catch(() => {});
let pend = false;
const repintar = () => { if (pend) return; pend = true; requestAnimationFrame(() => { pend = false; aplicarAjustes(); if (S.user) { pintarVista(); if (S.capa === "ajustes" && !$("#capa .hoja")) pintarAjustes(); } }); };
initCalendario({ hojaTarea, alternarHecha });
S.hojaTarea = hojaTarea;
S.volcado = hojaVolcado;
S.filaTarea = filaTarea;
GC.onCambio(() => { if (S.capa === "ajustes" && !$("#capa .hoja")) pintarAjustes(); });
// Sincronización mientras la app está abierta: al abrir, al volver a ella y cada 5 minutos.
async function sincronizar() { if (!S.user) return; seguirPlanHoy(); SR.generarSeries(); if (GC.G.estado !== "conectado") await GC.conectar(false); if (GC.G.estado === "conectado") { GC.invalidar(); await GC.sincronizarExamenes(); await GC.sincronizarEnlazadas(); }
  if (store.cargado("tareas") && store.cargado("departamentos")) await asignarDepAuto();
  if (S.vista === "cal") recargarCalendario(); }
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") sincronizar(); });
setInterval(sincronizar, 5 * 60e3);
["etiquetas", "departamentos", "tareas", "fondos", "series", "guardados"].forEach((c) => store.on(c, repintar));
// Plan del horario de hoy (para la tarjeta «Hoy»)
let diaPlan = null, quitarPlan = null;
function seguirPlanHoy() {
  if (!S.user || diaPlan === hoyISO()) return;
  quitarPlan?.(); diaPlan = hoyISO();
  quitarPlan = store.onDia(diaPlan, (d) => { S.planHoy = d; repintar(); });
}
setInterval(seguirPlanHoy, 60e3);
let primeraSerie = true;
const intentarSeries = () => { if (primeraSerie && store.cargado("series") && store.cargado("tareas") && store.cargado("departamentos")) { primeraSerie = false; SR.generarSeries(); asignarDepAuto(); } };
store.on("series", intentarSeries); store.on("tareas", intentarSeries);
store.onAjustes(repintar);
store.start((u) => { S.user = u; S.user0 = u?.email; render(); if (u && !u.sinAcceso) { activarAyudaDemo();
    sincronizar();
    const q = new URLSearchParams(location.search);
    if (q.has("nueva")) { history.replaceState(null, "", location.pathname); hojaTarea(); }
    if (q.has("vincular")) { history.replaceState(null, "", location.pathname); S.capa = "ajustes"; S.pest = "cal"; pintarAjustes(); setTimeout(() => $("#secAndroid")?.scrollIntoView({ behavior: "smooth" }), 300); }
    if (["tareas", "cal", "horario", "cierre", "guardado"].includes(q.get("vista"))) { S.vista = q.get("vista"); if (S.vista === "cierre" || S.vista === "horario") fechaInicial(S.vista); history.replaceState(null, "", location.pathname); pintarVista(); }
    if (q.has("sinapp")) { history.replaceState(null, "", location.pathname); toast("Instala primero la app Mi día para Android"); }
  } }).catch((e) => {
  $("#app").innerHTML = `<div class="centro"><div class="login"><h1>Ups</h1><p>No se pudo conectar con Firebase.<br><small>${esc(e.message)}</small></p></div></div>`;
});
addEventListener("resize", () => { clearTimeout(window.__rz); window.__rz = setTimeout(aplicarAjustes, 200); });
