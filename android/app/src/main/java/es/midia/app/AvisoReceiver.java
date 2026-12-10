package es.midia.app;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** Muestra los avisos programados y atiende sus botones. */
public class AvisoReceiver extends BroadcastReceiver {

    static final String ACCION = "es.midia.app.ACCION_AVISO";

    @Override
    public void onReceive(Context c, Intent i) {
        if (ACCION.equals(i.getAction())) { accion(c, i); return; }
        try { mostrar(c, i); } catch (Exception ignored) {}
    }

    void accion(Context c, Intent i) {
        String a = i.getStringExtra("accion"), id = i.getStringExtra("id");
        c.getSystemService(NotificationManager.class).cancel(i.getIntExtra("notif", 0));
        if ("hecha".equals(a)) SyncWorker.ahora(c, id, null);
        else if ("manana".equals(a)) SyncWorker.mover(c, id, LocalDate.now().plusDays(1).toString());
        else if ("posponer".equals(a)) Avisos.posponer(c, i);
    }

    static String hhmm(long m) {
        m = ((m % 1440) + 1440) % 1440;
        return String.format("%02d:%02d", m / 60, m % 60);
    }

    static String nombreBloque(JSONObject b) {
        switch (b.optString("tipo")) {
            case "ejercicio": return "Ejercicio";
            case "comida": return "Comida";
            case "descanso": return "Descanso";
            default: return b.optString("titulo");
        }
    }

    static List<JSONObject> bloques(JSONObject cache, String dia) {
        List<JSONObject> l = new ArrayList<>();
        JSONObject dias = cache.optJSONObject("dias");
        JSONArray a = dias != null ? dias.optJSONArray(dia) : null;
        for (JSONObject b : Datos.lista(a)) if (b.optBoolean("colocado")) l.add(b);
        Collections.sort(l, (x, y) -> Long.compare(x.optLong("ini"), y.optLong("ini")));
        return l;
    }

    void mostrar(Context c, Intent i) throws Exception {
        Avisos.crearCanal(c);
        JSONObject cache = Datos.cache(c), aj = cache.optJSONObject("aj");
        String tipo = i.getStringExtra("tipo"), dia = i.getStringExtra("dia"), ref = i.getStringExtra("ref");
        int code = i.getIntExtra("code", (tipo + dia + ref).hashCode());
        List<JSONObject> pend = Datos.lista(cache.optJSONArray("tareas"));
        LocalDate d = LocalDate.parse(dia), hoy = LocalDate.now();
        String titulo = null, texto = null;
        boolean sello = false;
        List<String[]> botones = new ArrayList<>();
        String vista = null;

        switch (tipo) {
            case "manana": {
                int deHoy = 0, atrasadas = 0;
                for (JSONObject t : pend) {
                    String f = Datos.texto(t, "fecha");
                    if (f == null) continue;
                    if (f.equals(dia)) deHoy++; else if (f.compareTo(dia) < 0) atrasadas++;
                }
                StringBuilder s = new StringBuilder("Hoy: " + deHoy + (deHoy == 1 ? " tarea" : " tareas"));
                if (atrasadas > 0) s.append(" (+").append(atrasadas).append(" atrasadas)");
                List<JSONObject> bs = bloques(cache, dia);
                for (JSONObject b : bs) {
                    String bt = b.optString("tipo");
                    if ("comida".equals(bt) || "descanso".equals(bt)) continue;
                    s.append(" · primer bloque ").append(hhmm(b.optLong("ini"))).append(" ").append(nombreBloque(b));
                    break;
                }
                JSONObject ex = null; long dex = 99;
                for (JSONObject t : pend) {
                    if (!t.optBoolean("examen") || Datos.texto(t, "fecha") == null) continue;
                    long n = ChronoUnit.DAYS.between(d, LocalDate.parse(t.optString("fecha")));
                    if (n >= 0 && n <= 7 && n < dex) { dex = n; ex = t; }
                }
                if (ex != null) s.append(". ").append(ex.optString("titulo")).append(dex == 0 ? " es hoy" : dex == 1 ? " es mañana" : " en " + dex + " días");
                titulo = "☀️ Buenos días";
                texto = s.append(".").toString();
                vista = "";
                botones.add(new String[]{"abrir", "Ver mi día", ""});
                botones.add(new String[]{"nueva", "Añadir tarea", ""});
                break;
            }
            case "sello":
            case "vispera": {
                JSONObject t = Datos.buscar(cache.optJSONArray("tareas"), ref);
                if (t == null || t.optBoolean("hecha")) return;
                LocalDate f = LocalDate.parse(t.optString("fecha"));
                long n = ChronoUnit.DAYS.between(hoy, f);
                sello = true;
                if ("sello".equals(tipo)) {
                    titulo = "DO NOT FROGET · " + t.optString("titulo");
                    texto = "Empieza el sello: faltan " + n + " días (" + Datos.cuando(f.toString()) + "). Tienes 1 h 30 de estudio en las sugerencias del horario.";
                } else {
                    titulo = "Mañana: " + t.optString("titulo");
                    texto = "DO NOT FROGET 🐸 ¿Lo tienes listo? Márcalo como hecho cuando lo entregues.";
                }
                vista = "";
                botones.add(new String[]{"abrir", "Abrir", ""});
                break;
            }
            case "bloque": {
                JSONObject b = null;
                for (JSONObject x : bloques(cache, dia)) if (ref != null && ref.equals(x.optString("id"))) b = x;
                if (b == null) return;
                long ini = b.optLong("ini"), dur = b.optLong("dur", 60);
                long faltan = Math.max(0, ChronoUnit.MINUTES.between(java.time.LocalDateTime.now(), d.atStartOfDay().plusMinutes(ini)));
                titulo = (faltan <= 1 ? "Ahora: " : "En " + faltan + " min: ") + nombreBloque(b);
                texto = hhmm(ini) + " – " + hhmm(ini + dur);
                vista = "horario";
                botones.add(new String[]{"abrir", "Empezar", "horario"});
                botones.add(new String[]{"posponer", "+15 min más tarde", ""});
                break;
            }
            case "vencen": {
                List<JSONObject> hoyPend = new ArrayList<>();
                for (JSONObject t : pend) if (dia.equals(Datos.texto(t, "fecha")) && !t.optBoolean("examen")) hoyPend.add(t);
                if (hoyPend.isEmpty()) return;
                if (hoyPend.size() == 1) {
                    JSONObject t = hoyPend.get(0);
                    titulo = (Datos.texto(t, "serieId") != null ? "🔁 " : "⏰ ") + t.optString("titulo");
                    JSONObject sr = Datos.buscar(cache.optJSONArray("series"), Datos.texto(t, "serieId"));
                    texto = "Vence hoy" + (sr != null ? " · se repite " + Series.texto(sr.optJSONObject("regla")) : "");
                    botones.add(new String[]{"hecha", "Hecha", t.optString("id")});
                    botones.add(new String[]{"manana", "Mañana", t.optString("id")});
                } else {
                    titulo = "⏰ " + hoyPend.size() + " tareas vencen hoy";
                    StringBuilder s = new StringBuilder();
                    for (JSONObject t : hoyPend) s.append(s.length() > 0 ? " · " : "").append(t.optString("titulo"));
                    texto = s.toString();
                    botones.add(new String[]{"abrir", "Abrir", ""});
                }
                vista = "";
                break;
            }
            case "cierre": {
                java.util.Set<String> pendIds = new java.util.HashSet<>();
                for (JSONObject t : pend) pendIds.add(t.optString("id"));
                int total = 0, quedan = 0;
                for (JSONObject b : bloques(cache, dia)) {
                    String bt = b.optString("tipo");
                    if ("comida".equals(bt) || "descanso".equals(bt)) continue;
                    total++;
                    boolean hecho = "tarea".equals(bt) ? !pendIds.contains(b.optString("tareaId")) : b.optBoolean("hecho");
                    if (!hecho) quedan++;
                }
                if (quedan == 0) return;
                titulo = "🌙 Cierre del día";
                texto = (total - quedan) + " de " + total + " bloques hechos · te " + (quedan == 1 ? "queda 1" : "quedan " + quedan) + " por cerrar";
                vista = "cierre";
                botones.add(new String[]{"abrir", "Abrir cierre", "cierre"});
                break;
            }
            case "prueba": {
                titulo = "🐸 Aviso de prueba";
                texto = "Así te llegarán los avisos de Mi día.";
                sello = true;
                vista = "";
                break;
            }
            default:
                return;
        }
        if (titulo == null) return;

        Notification.Builder n = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, Avisos.CANAL) : new Notification.Builder(c);
        n.setSmallIcon(R.drawable.ic_aviso)
                .setContentTitle(titulo)
                .setContentText(texto)
                .setStyle(new Notification.BigTextStyle().bigText(texto))
                .setColor(0xFF768E78)
                .setAutoCancel(true)
                .setContentIntent(abrirApp(c, vista, code));
        if (sello) n.setLargeIcon(BitmapFactory.decodeResource(c.getResources(), R.drawable.sello));
        int k = 0;
        for (String[] b : botones) {
            PendingIntent p;
            if ("abrir".equals(b[0])) p = abrirApp(c, b[2], code + 10 + k);
            else if ("nueva".equals(b[0])) {
                Intent ni = new Intent(c, NuevaTareaActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
                p = PendingIntent.getActivity(c, code + 10 + k, ni, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            } else {
                Intent ai = new Intent(c, AvisoReceiver.class).setAction(ACCION)
                        .putExtra("accion", b[0]).putExtra("id", b[2]).putExtra("notif", code)
                        .putExtra("tipo", tipo).putExtra("dia", dia).putExtra("ref", ref);
                p = PendingIntent.getBroadcast(c, code + 10 + k, ai, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            }
            n.addAction(new Notification.Action.Builder(null, b[1], p).build());
            k++;
        }
        c.getSystemService(NotificationManager.class).notify(code, n.build());
    }

    static PendingIntent abrirApp(Context c, String vista, int code) {
        String url = c.getString(R.string.url_app) + (vista != null && !vista.isEmpty() ? "?vista=" + vista : "");
        Intent a = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
        a.setClassName(c, "com.google.androidbrowserhelper.trusted.LauncherActivity");
        a.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(c, code, a, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
