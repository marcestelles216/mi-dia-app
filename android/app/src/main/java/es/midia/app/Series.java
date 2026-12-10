package es.midia.app;

import org.json.JSONArray;
import org.json.JSONObject;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;

/** Tareas que se repiten (misma lógica que public/js/series.js). */
public final class Series {
    private Series() {}

    static final int MAX_POR_VEZ = 10;

    static boolean toca(JSONObject s, LocalDate d) {
        try {
            JSONObject r = s.optJSONObject("regla");
            if (r == null) return false;
            LocalDate ini = LocalDate.parse(s.getString("inicio"));
            if (d.isBefore(ini)) return false;
            String hasta = Datos.texto(s, "hasta");
            if (hasta != null && d.isAfter(LocalDate.parse(hasta))) return false;
            String tipo = r.optString("tipo");
            switch (tipo) {
                case "dia":
                    return true;
                case "semana": {
                    int dow = d.getDayOfWeek().getValue() % 7; // 0 = domingo, como en la web
                    JSONArray dias = r.optJSONArray("dias");
                    if (dias != null) for (int i = 0; i < dias.length(); i++) if (dias.optInt(i, -1) == dow) return true;
                    return false;
                }
                case "mes":
                    return d.getDayOfMonth() == Math.min(ini.getDayOfMonth(), d.lengthOfMonth());
                case "cadaN": {
                    long n = Math.max(1, r.optLong("n", 1));
                    return ChronoUnit.DAYS.between(ini, d) % n == 0;
                }
                default:
                    return false;
            }
        } catch (Exception e) {
            return false;
        }
    }

    static LocalDate siguiente(JSONObject s, LocalDate desde) {
        LocalDate f = desde.plusDays(1);
        for (int i = 0; i < 400; i++, f = f.plusDays(1)) if (toca(s, f)) return f;
        return null;
    }

    /** Fechas que tocan entre la última creada y hoy (como mucho 10). */
    static List<LocalDate> pendientes(JSONObject s, LocalDate hoy) {
        List<LocalDate> out = new ArrayList<>();
        try {
            String ult = Datos.texto(s, "ultima");
            LocalDate desde = ult != null ? LocalDate.parse(ult) : LocalDate.parse(s.getString("inicio")).minusDays(1);
            for (LocalDate f = siguiente(s, desde); f != null && !f.isAfter(hoy); f = siguiente(s, f)) out.add(f);
        } catch (Exception ignored) {}
        return out.size() > MAX_POR_VEZ ? out.subList(out.size() - MAX_POR_VEZ, out.size()) : out;
    }

    static String texto(JSONObject r) {
        if (r == null) return "";
        String tipo = r.optString("tipo");
        String[] nom = {"domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"};
        switch (tipo) {
            case "dia": return "cada día";
            case "mes": return "cada mes";
            case "cadaN": return "cada " + r.optLong("n", 2) + " días";
            case "semana": {
                JSONArray d = r.optJSONArray("dias");
                if (d != null && d.length() == 1) return "cada " + nom[Math.max(0, Math.min(6, d.optInt(0)))];
                return "cada semana";
            }
            default: return "";
        }
    }
}
