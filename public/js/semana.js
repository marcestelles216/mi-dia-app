// Resumen de la semana (lunes a domingo): lo hecho, el tiempo dedicado por departamento,
// lo atrasado, observaciones sencillas y un vistazo a la semana siguiente.
import { store } from "./store.js";
import { $, S, abrirCapa, aFecha, aj, cerrarCapa, dep, deps, durTxt, esc, etq, fISO, hoyISO, MESES, sumaDias, tinta, toast } from "./util.js";

const LETRA = ["L", "M", "X", "J", "V", "S", "D"];
const NOMBRE_DIA = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
export const lunesDe = (iso) => sumaDias(iso, -((aFecha(iso).getDay() + 6) % 7));
// Lunes y domingo por la noche se enseña la semana que acaba de terminar / está terminando
export function semanaPorDefecto() {
  const d = new Date().getDay(), hoy = hoyISO();
  return d === 1 ? sumaDias(lunesDe(hoy), -7) : lunesDe(hoy);
}
const rango = (l) => { const a = aFecha(l), b = aFecha(sumaDias(l, 6)); return a.getMonth() === b.getMonth() ? `${a.getDate()}–${b.getDate()} ${MESES[b.getMonth()]}` : `${a.getDate()} ${MESES[a.getMonth()]} – ${b.getDate()} ${MESES[b.getMonth()]}`; };
const horas = (m) => (m ? durTxt(Math.round(m / 15) * 15) : "—");

/* ---------- cálculo ---------- */
async function datosSemana(lunes) {
  const dias = Array.from({ length: 7 }, (_, i) => sumaDias(lunes, i)), fin = dias[6];
  const ts = store.get("tareas"), porId = new Map(ts.map((t) => [t.id, t]));
  const hechas = ts.filter((t) => t.hecha && t.completada && fISO(new Date(t.completada)) >= lunes && fISO(new Date(t.completada)) <= fin);
  const planes = await Promise.all(dias.map((f) => store.getDia(f).catch(() => ({ bloques: [] }))));
  // Tiempo: bloques hechos del horario + duración de las tareas hechas que no estaban en el horario
  const minDep = new Map(), enBloque = new Set();
  let minOtros = 0, planeado = 0, cumplido = 0;
  const suma = (k, m) => minDep.set(k, (minDep.get(k) || 0) + m);
  planes.forEach((p) => (p.bloques || []).filter((b) => b.colocado && b.tipo !== "comida" && b.tipo !== "descanso").forEach((b) => {
    const t = b.tareaId ? porId.get(b.tareaId) : null;
    const ok = b.tipo === "tarea" ? !!t?.hecha : !!b.hecho;
    planeado += b.dur;
    if (!ok) return;
    cumplido += b.dur;
    if (t) { if (b.tipo === "tarea") enBloque.add(t.id); t.depId ? suma(t.depId, b.dur) : (minOtros += b.dur); }
    else minOtros += b.dur;
  }));
  hechas.filter((t) => !enBloque.has(t.id)).forEach((t) => (t.depId ? suma(t.depId, t.duracion || 60) : (minOtros += t.duracion || 60)));
  const porDia = dias.map((f) => hechas.filter((t) => fISO(new Date(t.completada)) === f).length);
  return { lunes, dias, hechas, minDep, minOtros, planeado, cumplido, porDia, total: [...minDep.values()].reduce((a, b) => a + b, minOtros) };
}

function observaciones(w, antes) {
  const out = [], hoy = hoyISO(), ts = store.get("tareas"), pend = ts.filter((t) => !t.hecha);
  // comparación con la semana anterior
  const dif = w.hechas.length - antes.hechas.length;
  if (antes.hechas.length || w.hechas.length) out.push(dif > 0 ? `📈 ${dif} tarea${dif > 1 ? "s" : ""} más que la semana anterior.` : dif < 0 ? `📉 ${-dif} tarea${dif < -1 ? "s" : ""} menos que la semana anterior.` : "➖ Las mismas tareas hechas que la semana anterior.");
  // mejor día
  const max = Math.max(...w.porDia);
  if (max >= 2) out.push(`⭐ Tu mejor día fue el ${NOMBRE_DIA[w.porDia.indexOf(max)]}, con ${max} tareas.`);
  // horario cumplido
  if (w.planeado >= 60) out.push(`🕒 Cumpliste el ${Math.round((w.cumplido / w.planeado) * 100)} % de lo que pusiste en el Horario (${horas(w.cumplido)} de ${horas(w.planeado)}).`);
  // departamentos parados: tienen pendientes y nada hecho en 2 semanas o más
  const ultima = new Map();
  ts.filter((t) => t.hecha && t.completada).forEach((t) => ultima.set(t.depId, Math.max(ultima.get(t.depId) || 0, t.completada)));
  const finSemana = aFecha(w.dias[6]).getTime() + 864e5;
  deps().forEach((d) => {
    const p = pend.filter((t) => t.depId === d.id && !t.serieId);
    if (!p.length) return;
    const desde = ultima.get(d.id) || Math.min(...p.map((t) => t.creada || Date.now()));
    const sem = Math.floor((finSemana - desde) / (7 * 864e5));
    if (sem >= 2) out.push(`💤 <b>${esc(d.nombre)}</b> lleva ${sem} semanas sin avanzar (${p.length} pendiente${p.length > 1 ? "s" : ""}).`);
  });
  // atrasadas
  const atr = pend.filter((t) => t.fecha && t.fecha < hoy).sort((a, b) => a.fecha.localeCompare(b.fecha));
  if (atr.length) { const n = Math.round((aFecha(hoy) - aFecha(atr[0].fecha)) / 864e5); out.push(`⏰ Tienes ${atr.length} tarea${atr.length > 1 ? "s" : ""} atrasada${atr.length > 1 ? "s" : ""}. La más antigua: «${esc(atr[0].titulo)}» (hace ${n} día${n > 1 ? "s" : ""}).`); }
  return out;
}

/* ---------- pantalla ---------- */
export async function hojaSemana(lunes = semanaPorDefecto()) {
  S.capa = "semana";
  abrirCapa(`<div class="top"><div><h1>Tu semana</h1></div><button class="redondo" data-a="cerrar" aria-label="Cerrar" style="background:var(--field)">✕</button></div><div class="vacio">Calculando…</div>`, "panel");
  const [w, antes] = await Promise.all([datosSemana(lunes), datosSemana(sumaDias(lunes, -7))]);
  if (S.capa !== "semana") return;
  const hoy = hoyISO(), esActual = lunes === lunesDe(hoy), futura = lunes > lunesDe(hoy);
  const maxDia = Math.max(1, ...w.porDia);
  // por departamento: tiempo, hechas y atrasadas
  const pend = store.get("tareas").filter((t) => !t.hecha);
  const filas = deps().map((d) => ({ d, m: w.minDep.get(d.id) || 0, n: w.hechas.filter((t) => t.depId === d.id).length, atr: pend.filter((t) => t.depId === d.id && t.fecha && t.fecha < hoy).length }))
    .filter((x) => x.m || x.n || x.atr).sort((a, b) => b.m - a.m || b.n - a.n);
  const maxM = Math.max(60, ...filas.map((x) => x.m), w.minOtros);
  // semana siguiente
  const sl = sumaDias(lunes, 7), sf = sumaDias(sl, 6);
  const prox = pend.filter((t) => t.fecha && t.fecha >= sl && t.fecha <= sf);
  const exProx = prox.filter((t) => t.examen).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const perProx = (aj().periodos || []).filter((p) => p.dIni <= sf && p.dFin >= sl);
  const obs = observaciones(w, antes);
  const pct = w.planeado ? Math.round((w.cumplido / w.planeado) * 100) : null;

  const html = `<div class="top"><div><h1>Tu semana</h1><small>${rango(lunes)}${esActual ? " · en curso" : ""}</small></div>
      <div class="botones"><button class="redondo" data-sem="${sumaDias(lunes, -7)}" aria-label="Semana anterior" style="background:var(--field)">‹</button><button class="redondo" data-sem="${sl}" aria-label="Semana siguiente" style="background:var(--field)" ${futura ? "disabled" : ""}>›</button><button class="redondo" data-a="cerrar" aria-label="Cerrar" style="background:var(--field)">✕</button></div></div>
    <div class="sem-grid"><div>
    <div class="card sem-cifras">
      <div><b>${w.hechas.length}</b><span>tareas hechas</span></div>
      <div><b>${horas(w.total)}</b><span>de trabajo</span></div>
      <div><b>${pct == null ? "—" : pct + " %"}</b><span>del horario cumplido</span></div>
    </div>
    <div class="card"><h3>Por día</h3><div class="sem-dias">${w.porDia.map((n, i) => { const f = w.dias[i]; return `<div class="${f === hoy ? "eshoy" : ""} ${f > hoy ? "fut" : ""}"><em>${n || ""}</em><i style="height:${(n / maxDia) * 100}%"></i><span>${LETRA[i]}</span></div>`; }).join("")}</div></div>
    <div class="card"><h3>Por departamento</h3>
      ${filas.length || w.minOtros ? filas.map(({ d, m, n, atr }) => `<div class="rb sem-dep" data-a="depto" data-id="${d.id}" style="cursor:pointer"><span title="${esc(d.nombre)}">${esc(d.nombre)}</span><div class="rbt"><div style="width:${(m / maxM) * 100}%;background:${d.color}"></div></div><b>${horas(m)}</b><small>${n ? `✓ ${n}` : ""}${atr ? ` <em>⏰ ${atr}</em>` : ""}</small></div>`).join("") +
        (w.minOtros ? `<div class="rb sem-dep"><span>Otros</span><div class="rbt"><div style="width:${(w.minOtros / maxM) * 100}%;background:#C6C09C"></div></div><b>${horas(w.minOtros)}</b><small></small></div>` : "")
        : `<div class="vacio">Esta semana no hay nada hecho todavía.</div>`}
      <div class="nota" style="padding:8px 0 0">✓ tareas hechas · ⏰ atrasadas ahora. El tiempo sale del Horario (lo que marcaste hecho) y, si una tarea no estaba en el Horario, de su duración.</div></div>
    </div><div>
    ${obs.length ? `<div class="card"><h3>Para fijarte</h3>${obs.map((o) => `<div class="obs">${o}</div>`).join("")}</div>` : ""}
    ${w.hechas.length ? `<div class="card"><button class="plegable" id="verHechasSem">▸ Lo que hiciste (${w.hechas.length})</button><div id="listaHechasSem" hidden>${[...w.hechas].sort((a, b) => a.completada - b.completada).map((t) => { const d = dep(t.depId); return `<div class="ci ok"><div class="tx"><div class="tt">${esc(t.titulo)}</div><div class="sub">${NOMBRE_DIA[(new Date(t.completada).getDay() + 6) % 7]}</div></div>${d ? `<span class="pill" style="background:${d.color};color:${tinta(d.color)}">${esc(d.nombre)}</span>` : ""}</div>`; }).join("")}</div></div>` : ""}
    <div class="card"><h3>La semana siguiente <span class="sub" style="margin-left:6px;font-weight:600">${rango(sl)}</span></h3>
      ${perProx.map((p) => `<div class="obs">📚 <b>${esc(p.titulo)}</b></div>`).join("")}
      ${exProx.map((t) => `<div class="obs"><span class="minisello"></span> <b>${esc(t.titulo)}</b> · ${NOMBRE_DIA[(aFecha(t.fecha).getDay() + 6) % 7]} ${aFecha(t.fecha).getDate()}</div>`).join("")}
      <div class="obs">🗂 ${prox.length ? `${prox.length} tarea${prox.length > 1 ? "s" : ""} con fecha (${horas(prox.reduce((s, t) => s + (t.duracion || 60), 0))} en total)` : "Ninguna tarea con fecha todavía"}${!perProx.length && !exProx.length ? " · sin exámenes" : ""}.</div>
    </div></div></div>`;
  const c = abrirCapa(html, "panel");
  c.querySelectorAll("[data-sem]").forEach((b) => (b.onclick = () => hojaSemana(b.dataset.sem)));
  const vh = $("#verHechasSem", c); if (vh) vh.onclick = () => { const l = $("#listaHechasSem", c); l.hidden = !l.hidden; vh.textContent = `${l.hidden ? "▸" : "▾"} Lo que hiciste (${w.hechas.length})`; };
}

/* ---------- aviso en Tareas: domingo desde las 18:00 y lunes ---------- */
export function tarjetaSemana() {
  const ahora = new Date(), d = ahora.getDay();
  if (!((d === 0 && ahora.getHours() >= 18) || d === 1)) return "";
  const l = semanaPorDefecto();
  try { if (localStorage.getItem("midia-semana-vista") === l) return ""; } catch {}
  const n = store.get("tareas").filter((t) => t.hecha && t.completada && fISO(new Date(t.completada)) >= l && fISO(new Date(t.completada)) <= sumaDias(l, 6)).length;
  return `<div class="card semaviso" data-a="semana" data-id="${l}"><span class="ico">📊</span><div><b>Tu semana está lista</b><br><span class="sub">${n} tarea${n === 1 ? "" : "s"} hecha${n === 1 ? "" : "s"} · ${rango(l)}. Toca para ver el resumen.</span></div></div>`;
}
export const marcarSemanaVista = (l) => { try { localStorage.setItem("midia-semana-vista", l); } catch {} };
