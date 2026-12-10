// Página de un departamento: todo lo suyo junto (tareas, exámenes, eventos, notas, lo hecho).
import { store } from "./store.js";
import * as GC from "./gcal.js";
import { $, S, abrirCapa, aFecha, cerrarCapa, dep, durTxt, esc, etq, fCorta, fISO, hoyISO, ordenar, selloActivo, sumaDias, tinta, toast, DIAS, MESES } from "./util.js";
import { lunesDe } from "./semana.js";

const hhmm = (d) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
const evsCache = new Map(); // depId → { t, lista }
// Convierte enlaces y correos del texto en enlaces que se pueden tocar
export function enlazar(texto) {
  return esc(texto).replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)\]"'»])|(\bwww\.[^\s<]+[^\s<.,;:!?)\]"'»])|([\w.+-]+@[\w-]+\.[\w.-]+\w)/g, (m, url, www, mail) =>
    url ? `<a href="${url}" target="_blank" rel="noopener">${url}</a>` : www ? `<a href="https://${www}" target="_blank" rel="noopener">${www}</a>` : `<a href="mailto:${mail}">${mail}</a>`);
}

export function hojaDepartamento(id) {
  if (!dep(id)) return;
  S.capa = "dep"; S.depVista = id; S.depEditando = false;
  S.reabrirDep = () => { if (dep(S.depVista)) { S.capa = "dep"; pintarDep(); } else { S.capa = null; cerrarCapa(); } };
  pintarDep(true);
  cargarEventos(id);
}

// Eventos de los próximos 30 días que son de este departamento
async function cargarEventos(id, forzar = false) {
  if (GC.G.estado !== "conectado") return;
  const c = evsCache.get(id);
  if (!forzar && c && Date.now() - c.t < 120000) return;
  try {
    const { depDeEvento } = await import("./calendario.js");
    const hoy = hoyISO(), lista = (await GC.eventos(hoy, sumaDias(hoy, 30))).filter((e) => depDeEvento(e)?.id === id && e.calId !== GC.calExamen()?.id)
      .sort((a, b) => a.dIni.localeCompare(b.dIni) || (a.hIni || 0) - (b.hIni || 0)).slice(0, 12);
    evsCache.set(id, { t: Date.now(), lista });
    if (S.capa === "dep" && S.depVista === id) pintarDep();
  } catch {}
}

export function pintarDep(primera = false) {
  const d = dep(S.depVista); if (!d) return S.reabrirDep?.();
  // si está escribiendo en las notas no se repinta (se perdería el cursor)
  if (!primera && document.activeElement?.id === "depNotas") return;
  const scroll = $("#capa .panel")?.scrollTop || 0;
  const e = etq(d.etiquetaId), hoy = hoyISO(), ts = store.get("tareas").filter((t) => t.depId === d.id);
  const pend = ts.filter((t) => !t.hecha), atr = pend.filter((t) => t.fecha && t.fecha < hoy);
  const exs = pend.filter((t) => t.examen && t.fecha).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const resto = pend.filter((t) => !t.examen).sort(ordenar);
  const l = lunesDe(hoy), hechasSem = ts.filter((t) => t.hecha && t.completada && fISO(new Date(t.completada)) >= l);
  const hechas = ts.filter((t) => t.hecha && t.completada).sort((a, b) => b.completada - a.completada).slice(0, 15);
  const minPend = resto.reduce((s, t) => s + (t.duracion || 60), 0);
  const evs = evsCache.get(d.id)?.lista;
  const fila = S.filaTarea;
  const filaEv = (ev) => { const f = aFecha(ev.dIni); return `<div class="tarea dev" data-dev="${esc(ev.calId)}|${esc(ev.id)}"><span class="fdia"><b>${f.getDate()}</b>${MESES[f.getMonth()]}</span><div class="tx"><div class="tt">${esc(ev.titulo)}</div><div class="sub">${DIAS[f.getDay()]} · ${ev.todoDia ? (ev.dFin !== ev.dIni ? `hasta el ${fCorta(ev.dFin)}` : "todo el día") : `${hhmm(ev.hIni)} – ${hhmm(ev.hFin)}`}${ev.lugar ? ` · ${esc(ev.lugar)}` : ""}</div></div></div>`; };
  const html = `<div class="dep-cab" style="background:${d.color};color:${tinta(d.color)}">
      <div class="top"><div><small>${esc(e?.nombre || "")}${d.importancia ? ` · importancia ${d.importancia}${d.importancia === 1 ? " ‼" : ""}` : ""}</small><h1>${esc(d.nombre)}</h1></div>
        <div class="botones"><button class="redondo" data-a="editDep" data-id="${d.id}" aria-label="Ajustes del departamento" title="Color, importancia y calendario">✎</button><button class="redondo" data-a="cerrarDep" aria-label="Cerrar">✕</button></div></div>
      <div class="dep-cifras"><div><b>${pend.length}</b><span>pendientes</span></div><div><b>${atr.length}</b><span>atrasadas</span></div><div><b>${hechasSem.length}</b><span>hechas esta semana</span></div><div><b>${minPend ? durTxt(minPend) : "—"}</b><span>de trabajo pendiente</span></div></div>
    </div>
    <div class="fila dep-acc"><button class="btn" data-a="depNueva" style="margin-top:0">+ Tarea</button><button class="btn gris" data-a="depVolcado" style="margin-top:0">✍︎ Volcado</button></div>
    <div class="sem-grid"><div>
    ${exs.length ? `<div class="destacados">${exs.map((t) => `<div class="card dep-ex ${selloActivo(t) ? "on" : ""}" data-a="editar" data-id="${t.id}"><span class="minisello"></span><div><b>${esc(t.titulo)}</b><div class="sub">${fCorta(t.fecha)} · ${(() => { const n = Math.round((aFecha(t.fecha) - aFecha(hoy)) / 864e5); return n === 0 ? "¡hoy!" : n === 1 ? "¡mañana!" : n < 0 ? "pasó" : `en ${n} días`; })()}</div></div></div>`).join("")}</div>` : ""}
    <div class="card"><h3><span class="dot" style="background:${d.color}"></span>Pendientes<span class="cuenta">${resto.length}</span></h3>
      ${resto.length ? resto.map((t) => fila(t)).join("") : `<div class="vacio">Nada pendiente aquí 🐸</div>`}</div>
    <div class="card"><h3>📅 Próximos eventos</h3>
      ${GC.G.estado !== "conectado" ? `<div class="vacio">Conecta Google Calendar para ver aquí los eventos de ${esc(d.nombre)}.</div>`
        : !d.calendario && !evs?.length ? `<div class="vacio">Este departamento no tiene calendario. Elígelo con ✎ para ver aquí sus eventos.</div>`
        : evs == null ? `<div class="vacio">Cargando…</div>` : evs.length ? evs.map(filaEv).join("") : `<div class="vacio">Nada en los próximos 30 días.</div>`}</div>
    </div><div>
    <div class="card"><h3>📝 Notas${d.notas ? `<button class="mini" id="depEditNotas" style="margin-left:auto">Editar</button>` : ""}</h3>
      ${d.notas && !S.depEditando ? `<div class="dep-notas ver" id="depNotasVer">${enlazar(d.notas)}</div><div class="nota" style="padding:4px 0 0">Toca un enlace para abrirlo; toca el texto para editar.</div>`
        : `<textarea id="depNotas" class="dep-notas" rows="5" placeholder="Enlaces, contactos, ideas, lo que quieras tener a mano de ${esc(d.nombre)}…">${esc(d.notas || "")}</textarea>
      <div class="nota" style="padding:4px 0 0" id="depNotasEst">Se guarda sola.</div>`}</div>
    ${hechas.length ? `<div class="card"><button class="plegable" id="depVerHechas">${S.depHechas ? "▾" : "▸"} Hechas hace poco (${hechas.length})</button>${S.depHechas ? hechas.map((t) => fila(t)).join("") : ""}</div>` : ""}
    </div></div>`;
  const c = abrirCapa(html, "panel");
  const p = c.querySelector(".panel"); if (p && !primera) p.scrollTop = scroll;
  const editar = () => { S.depEditando = true; pintarDep(true); const t = $("#depNotas"); if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } };
  const ver = $("#depNotasVer", c); if (ver) ver.onclick = (ev) => { if (!ev.target.closest("a")) editar(); };
  const be = $("#depEditNotas", c); if (be) be.onclick = editar;
  const n = $("#depNotas", c); let tmo;
  const guardarNotas = async () => { clearTimeout(tmo); if (!n || (n.value || "") === (dep(d.id)?.notas || "")) return; await store.update("departamentos", d.id, { notas: n.value }); const st = $("#depNotasEst"); if (st) st.textContent = "Guardado ✓"; };
  if (n) {
    n.oninput = () => { const st = $("#depNotasEst"); if (st) st.textContent = "Escribiendo…"; clearTimeout(tmo); tmo = setTimeout(guardarNotas, 1200); };
    // al salir del cuadro se guarda y se vuelve a ver con los enlaces
    n.onblur = async () => { await guardarNotas(); S.depEditando = false; setTimeout(() => { if (S.capa === "dep") pintarDep(); }, 150); };
  }
  const vh = $("#depVerHechas", c); if (vh) vh.onclick = () => { S.depHechas = !S.depHechas; pintarDep(); };
  c.querySelectorAll("[data-dev]").forEach((x) => (x.onclick = async () => {
    const [calId, id] = x.dataset.dev.split("|"); const ev = evs.find((v) => v.calId === calId && v.id === id); if (!ev) return;
    const m = await import("./calendario.js"); m.hojaEvento(ev, ev.dIni);
  }));
}
