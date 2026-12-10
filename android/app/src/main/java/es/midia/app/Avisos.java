package es.midia.app;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.HashSet;
import java.util.Set;

/** Programa los avisos del móvil a partir de la copia local (se llama tras cada sincronización). */
public final class Avisos {
    private Avisos() {}

    static final String CANAL = "avisos";

    static void crearCanal(Context c) {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CANAL, "Avisos de Mi día", NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("Resumen de la mañana, bloques del horario, exámenes y cierre del día");
            c.getSystemService(NotificationManager.class).createNotificationChannel(ch);
        }
    }

    /** Ajustes de avisos con sus valores por defecto. */
    static JSONObject cfg(JSONObject cache) {
        JSONObject aj = cache.optJSONObject("aj");
        JSONObject a = aj != null ? aj.optJSONObject("avisos") : null;
        JSONObject r = new JSONObject();
        try {
            r.put("manana", sub(a, "manana", true, "hora", "08:30"));
            r.put("bloque", sub(a, "bloque", true, "min", 10));
            r.put("examen", sub(a, "examen", true, "hora", "20:00"));
            r.put("vencen", sub(a, "vencen", true, "hora", "18:00"));
            r.put("cierre", sub(a, "cierre", true, "hora", "21:30"));
            JSONObject sil = sub(a, "silencio", true, "desde", "23:00");
            if (!sil.has("hasta")) sil.put("hasta", "07:00");
            r.put("silencio", sil);
        } catch (Exception ignored) {}
        return r;
    }

    static JSONObject sub(JSONObject a, String k, boolean on, String campo, Object defecto) throws Exception {
        JSONObject o = a != null && a.optJSONObject(k) != null ? new JSONObject(a.optJSONObject(k).toString()) : new JSONObject();
        if (!o.has("on")) o.put("on", on);
        if (!o.has(campo)) o.put(campo, defecto);
        return o;
    }

    static LocalTime hora(String s, String defecto) {
        try { return LocalTime.parse(s); } catch (Exception e) { return LocalTime.parse(defecto); }
    }

    static boolean enSilencio(JSONObject cfg, LocalDateTime t) {
        JSONObject s = cfg.optJSONObject("silencio");
        if (s == null || !s.optBoolean("on")) return false;
        LocalTime a = hora(s.optString("desde"), "23:00"), b = hora(s.optString("hasta"), "07:00"), h = t.toLocalTime();
        return a.isBefore(b) ? (!h.isBefore(a) && h.isBefore(b)) : (!h.isBefore(a) || h.isBefore(b));
    }

    /** Fecha en la que empieza el sello de un examen. */
    static LocalDate inicioSello(JSONObject t, JSONObject aj) {
        try {
            Object sd = t.opt("selloDesde");
            if (sd instanceof String && !((String) sd).isEmpty()) return LocalDate.parse((String) sd);
            int n = sd instanceof Number ? ((Number) sd).intValue() : (aj != null ? aj.optInt("selloDefecto", 7) : 7);
            return LocalDate.parse(t.getString("fecha")).minusDays(n);
        } catch (Exception e) {
            return null;
        }
    }

    public static void programar(Context c) {
        if (!Datos.vinculado(c)) return;
        crearCanal(c);
        JSONObject cache = Datos.cache(c), cfg = cfg(cache), aj = cache.optJSONObject("aj");
        AlarmManager am = c.getSystemService(AlarmManager.class);
        SharedPreferences p = Datos.prefs(c);
        // cancelar los anteriores
        for (String k : p.getStringSet("alarmas", new HashSet<>())) {
            try { am.cancel(pi(c, Integer.parseInt(k), new Intent(c, AvisoReceiver.class))); } catch (Exception ignored) {}
        }
        Set<String> nuevas = new HashSet<>();
        LocalDate hoy = LocalDate.now();
        LocalDateTime ahora = LocalDateTime.now();
        for (LocalDate d : new LocalDate[]{hoy, hoy.plusDays(1)}) {
            JSONObject m = cfg.optJSONObject("manana");
            LocalTime hm = hora(m.optString("hora"), "08:30");
            if (m.optBoolean("on")) poner(c, am, cfg, ahora, nuevas, d.atTime(hm), "manana", d, null);

            JSONObject ex = cfg.optJSONObject("examen");
            if (ex.optBoolean("on")) for (JSONObject t : Datos.lista(cache.optJSONArray("tareas"))) {
                if (!t.optBoolean("examen") || Datos.texto(t, "fecha") == null) continue;
                LocalDate s = inicioSello(t, aj), f = LocalDate.parse(t.optString("fecha"));
                if (d.equals(s)) poner(c, am, cfg, ahora, nuevas, d.atTime(hm), "sello", d, t.optString("id"));
                if (d.equals(f.minusDays(1))) poner(c, am, cfg, ahora, nuevas, d.atTime(hora(ex.optString("hora"), "20:00")), "vispera", d, t.optString("id"));
            }

            JSONObject bl = cfg.optJSONObject("bloque");
            JSONArray bloques = cache.optJSONObject("dias") != null ? cache.optJSONObject("dias").optJSONArray(d.toString()) : null;
            if (bl.optBoolean("on") && bloques != null) for (JSONObject b : Datos.lista(bloques)) {
                if (!b.optBoolean("colocado")) continue;
                String tipo = b.optString("tipo");
                if ("comida".equals(tipo) || "descanso".equals(tipo)) continue;
                long ini = b.optLong("ini", -1);
                if (ini < 0) continue;
                LocalDateTime t = d.atStartOfDay().plusMinutes(ini - bl.optLong("min", 10));
                poner(c, am, cfg, ahora, nuevas, t, "bloque", d, b.optString("id"));
            }

            JSONObject ve = cfg.optJSONObject("vencen");
            if (ve.optBoolean("on")) poner(c, am, cfg, ahora, nuevas, d.atTime(hora(ve.optString("hora"), "18:00")), "vencen", d, null);
            JSONObject ci = cfg.optJSONObject("cierre");
            if (ci.optBoolean("on")) poner(c, am, cfg, ahora, nuevas, d.atTime(hora(ci.optString("hora"), "21:30")), "cierre", d, null);
        }
        p.edit().putStringSet("alarmas", nuevas).apply();
    }

    static PendingIntent pi(Context c, int code, Intent i) {
        return PendingIntent.getBroadcast(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void poner(Context c, AlarmManager am, JSONObject cfg, LocalDateTime ahora, Set<String> nuevas,
                      LocalDateTime cuando, String tipo, LocalDate dia, String ref) {
        if (!cuando.isAfter(ahora) || enSilencio(cfg, cuando)) return;
        int code = (tipo + "|" + dia + "|" + ref).hashCode();
        Intent i = new Intent(c, AvisoReceiver.class).setAction("es.midia.app.AVISO")
                .putExtra("tipo", tipo).putExtra("dia", dia.toString()).putExtra("ref", ref).putExtra("code", code);
        long ms = cuando.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
        alarma(c, am, ms, pi(c, code, i));
        nuevas.add(String.valueOf(code));
    }

    static void alarma(Context c, AlarmManager am, long ms, PendingIntent p) {
        try {
            if (Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, ms, p);
            else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, ms, p);
        } catch (SecurityException e) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, ms, p);
        }
    }

    /** Volver a avisar dentro de 15 minutos (botón «+15 min»). */
    static void posponer(Context c, Intent original) {
        Intent i = new Intent(c, AvisoReceiver.class).setAction("es.midia.app.AVISO")
                .putExtra("tipo", original.getStringExtra("tipo")).putExtra("dia", original.getStringExtra("dia"))
                .putExtra("ref", original.getStringExtra("ref")).putExtra("pospuesto", true);
        int code = ("pos|" + original.getStringExtra("ref") + System.currentTimeMillis()).hashCode();
        alarma(c, c.getSystemService(AlarmManager.class), System.currentTimeMillis() + 15 * 60_000L, pi(c, code, i));
    }

    static long minutosHasta(LocalDate d) { return ChronoUnit.DAYS.between(LocalDate.now(), d); }
}
