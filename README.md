# Mi día 🐸

**Mi planificador personal, organizado por «departamentos de mi vida»:** uni, proyectos, extras y vida personal. Tiene sello de exámenes, sincronización con Google Calendar, horario del día, cierre nocturno y un widget de Android.

👉 **[Probar la demo sin cuenta](https://mi-dia-44f37.web.app/?demo)**: los datos son de ejemplo y se guardan solo en tu navegador.

![Mi día](docs/capturas/portada.jpg)

---

## Por qué existe

Tenía las tareas en xTiles, los exámenes en Google Calendar y la sensación constante de que algo se me iba a olvidar. Entre la carrera, la producción de un estudio indie y mis extras, ninguna app se adaptaba a cómo reparto mi tiempo. Así que diseñé la mía, como si fuera la producción de un proyecto: con departamentos, prioridades y entregas.

Hoy la usamos tres personas, cada una con su propia cuenta y sus datos separados.

## Qué hace

| | |
|---|---|
| **Departamentos** | Cada tarea pertenece a un departamento (Postproducción, TFG, Redes…) agrupado en etiquetas con su color e importancia. |
| **Sello «DO NOT FROGET»** | Los exámenes y entregas muestran un sello unos días antes. Cuántos días se elige en cada examen. |
| **Google Calendar** | Sincronización en los dos sentidos: los exámenes se crean como eventos y los eventos aparecen en la app. |
| **Horario del día** | El día por horas: clases y eventos del calendario, más las tareas que colocas en los huecos (a mano o con «Colocar lo pendiente»). |
| **Cierre del día** | Por la noche: qué hiciste, cuánto tiempo dedicaste a cada etiqueta y qué pasa a mañana. |
| **Volcado rápido** | Escribes varias tareas de golpe, una por línea, y la app adivina la fecha, la hora, la duración, el departamento y si es un examen. Aprende de tus correcciones. |
| **Tu semana** | Resumen semanal: tareas hechas, horas, cuánto del horario cumpliste y el reparto por día y por departamento. |
| **Guardado** | Un cajón para ofertas de trabajo (con su estado), contactos, cursos y links. |
| **Widget de Android** | Ves y añades tareas desde la pantalla de inicio, con avisos en el móvil. |

| Hoy | Calendario |
|---|---|
| ![Hoy](docs/capturas/pc-tareas.jpg) | ![Calendario](docs/capturas/pc-calendario.jpg) |
| **Horario** | **Cierre del día** |
| ![Horario](docs/capturas/pc-horario.jpg) | ![Cierre del día](docs/capturas/pc-cierre.jpg) |

<p align="center"><img src="docs/capturas/movil-tareas.jpg" width="260" alt="Móvil: Hoy"> &nbsp; <img src="docs/capturas/movil-cierre.jpg" width="260" alt="Móvil: Cierre del día"></p>

## Cómo está hecha

- **Web (PWA)**: HTML, CSS y JavaScript con módulos ES, sin frameworks ni paso de compilación. Se instala en el móvil y en el ordenador.
- **Firebase**: Authentication (login con Google), Firestore (base de datos) y Hosting.
- **Google Calendar API** con OAuth desde el navegador.
- **App Android**: una Trusted Web Activity que abre la web a pantalla completa, más un **widget nativo en Java** que habla directamente con Firestore por REST.
- **GitHub Actions** compila y firma el APK y lo publica como Release.

### Decisiones técnicas

- **Datos separados por persona.** Todo vive en `usuarios/{uid}/…` y las reglas de Firestore solo dejan a cada cuenta leer y escribir lo suyo, y solo a las cuentas de una lista de acceso.
- **Sincronización solo con la app abierta.** La sincronización en segundo plano con Google Calendar necesitaría Cloud Functions y el plan de pago de Firebase. Para uso personal compensa sincronizar al abrir la app y mientras está abierta.
- **Conflictos sin jerarquía.** Si un examen cambia en la app y en Google a la vez, gana el último cambio. La opción de elegir quién manda está preparada en Ajustes.
- **Lo mismo en web y en app.** La app Android abre la web publicada, así que cada cambio llega al móvil sin reinstalar. Solo el widget es nativo, porque Android no deja hacerlo con tecnología web.
- **Modo demo sin servidor.** Con `?demo` la misma app funciona sobre `localStorage`, con datos y eventos de calendario de ejemplo y una ayuda en cada pantalla.

## Estructura

```
public/            la web (lo que se publica en Firebase Hosting)
  js/main.js       arranque, pantalla Hoy, ajustes y navegación
  js/store.js      capa de datos: Firestore o modo demo
  js/gcal.js       Google Calendar (y su versión de ejemplo para la demo)
  js/horario.js    Horario del día y Cierre del día
  js/volcado.js    Volcado rápido (interpretación de texto)
  js/…             calendario, semana, departamento, guardado, series, demo-ayuda
android/           app Android (TWA + widget en Java)
.github/workflows/ compilación del APK
firestore.rules    reglas de seguridad
```

## Probarla en local

No necesita instalar nada: sirve la carpeta `public` y abre la demo.

```bash
cd public
python -m http.server 8000
# abre http://localhost:8000/?demo
```

---

### English summary

**Mi día** is my personal planner, organised by "departments of my life" (university, projects, extras, personal). It is a dependency-free PWA on Firebase (Auth, Firestore, Hosting) with two-way Google Calendar sync, a time-blocked daily schedule, an evening review, a quick-capture parser, and an Android app (TWA plus a native Java widget) built and signed by GitHub Actions. **[Try the demo, no account needed](https://mi-dia-44f37.web.app/?demo).**

---

Hecho por **Marcela Estellés Alcaraz**: [LinkedIn](https://www.linkedin.com/in/marcelaea) · [Portfolio](https://portfoliomarcelaea.web.app)

Código publicado como muestra de portfolio. Todos los derechos reservados.
