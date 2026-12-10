// Modo demo: un aviso corto en cada página que explica qué se está viendo y qué se puede probar.
// Solo aparece con ?demo. Cada aviso se puede cerrar; «Reiniciar» en la demo los vuelve a mostrar.
import { store } from "./store.js";
import { S } from "./util.js";

const K = "midia-demo-ayuda";

export const AYUDA = {
  tareas: ["Pantalla Hoy",
    "Arriba va lo urgente (los exámenes llevan el sello DO NOT FROGET), luego lo de hoy y el resto por etiqueta.",
    "Marca una tarea como hecha, filtra con los chips de colores o crea una con el botón +."],
  cal: ["Calendario",
    "Tus tareas y los eventos de Google Calendar juntos. En la demo los eventos son de ejemplo.",
    "Cambia entre Mes, Semana y Agenda, toca un día para verlo o filtra por etiqueta."],
  horario: ["Horario del día",
    "El día por horas: clases y eventos del calendario, más las tareas que colocas en los huecos libres.",
    "Abre «Por colocar» y pon una tarea en una hora, o cambia de día con las flechas."],
  cierre: ["Cierre del día",
    "Repaso del día: lo que hiciste, cuánto tiempo dedicaste a cada etiqueta y lo que queda pendiente.",
    "Marca bloques como hechos o pasa lo pendiente a mañana con un toque."],
  guardado: ["Guardado",
    "Un cajón para lo importante que no es una tarea: ofertas de trabajo, contactos, cursos y links.",
    "Cambia de pestaña, abre una oferta para ver su estado o añade algo con «+ Añadir»."],
  semana: ["Tu semana",
    "Resumen de la semana: tareas hechas, horas de trabajo, cuánto del horario cumpliste y el reparto por día y por departamento.",
    "Usa las flechas para comparar con la semana anterior."],
  volcado: ["Volcado rápido",
    "Para soltar varias tareas de golpe, una por línea. La app adivina la fecha, la hora, la duración, el departamento y si es un examen.",
    "Escribe algo como «entregar memoria el viernes 2h» y mira cómo lo interpreta antes de guardar."],
  dep: ["Página de departamento",
    "Todo lo de un departamento en un sitio: pendientes, atrasadas, lo hecho esta semana y sus próximos eventos.",
    "Crea una tarea aquí y se guardará ya en este departamento."],
  ajustes: ["Ajustes",
    "Aquí se personaliza la app: departamentos, colores, fondos, icono, pantalla Hoy y conexión con Google.",
    "Cambia el fondo o añade un departamento. En la demo nada sale de tu navegador."],
};

const ocultas = () => { try { return JSON.parse(localStorage.getItem(K) || "[]"); } catch { return []; } };
const ocultar = (k) => { try { localStorage.setItem(K, JSON.stringify([...new Set([...ocultas(), k])])); } catch {} };
export const reiniciarAyuda = () => { try { localStorage.removeItem(K); } catch {} };

function html(k) {
  const [titulo, que, prueba] = AYUDA[k];
  return `<div class="ayuda-demo" data-ayuda="${k}"><div class="ad-tx"><b>👀 ${titulo}</b><p>${que}</p><p class="ad-prueba"><span>Prueba:</span> ${prueba}</p></div><button class="ad-x" data-cerrar-ayuda="${k}" aria-label="Cerrar ayuda">Entendido</button></div>`;
}

function poner(raiz, k) {
  if (!raiz || !AYUDA[k] || ocultas().includes(k)) return;
  if (raiz.querySelector(".ayuda-demo")) return;
  const ancla = raiz.querySelector(".dep-cab") || raiz.querySelector(".top") || raiz.querySelector("h2");
  if (!ancla) return;
  ancla.insertAdjacentHTML("afterend", html(k));
  raiz.querySelector("[data-cerrar-ayuda]").onclick = (ev) => {
    ev.stopPropagation(); ocultar(k); ev.currentTarget.closest(".ayuda-demo").remove();
  };
}

// Se coloca después de cada repintado de la página o de la capa abierta.
function revisar() {
  poner(document.querySelector("#app"), S.vista);
  const capa = document.querySelector("#capa");
  if (!capa?.classList.contains("on")) return;
  if (capa.querySelector(".panel")) poner(capa.querySelector(".panel .in"), (S.capa || "").replace(">", ""));
  else if (capa.querySelector(".hoja h2")?.textContent.trim() === "Volcado rápido") poner(capa.querySelector(".hoja"), "volcado");
}

let activa = false;
export function activarAyudaDemo() {
  if (!store.demo || activa) return;
  activa = true;
  let pend = false;
  new MutationObserver(() => { if (pend) return; pend = true; requestAnimationFrame(() => { pend = false; revisar(); }); })
    .observe(document.body, { childList: true, subtree: true });
  revisar();
}
