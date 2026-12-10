package es.midia.app;

import android.app.Activity;
import android.app.DatePickerDialog;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.inputmethod.EditorInfo;
import android.widget.Button;
import android.widget.EditText;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/** Ventanita «Nueva tarea» que se abre encima de la pantalla de inicio desde el «+» del widget. */
public class NuevaTareaActivity extends Activity {
    final int TINTA = Color.parseColor("#2F3A30"), GRIS = Color.parseColor("#6E7468"), VERDE = Color.parseColor("#768E78");
    JSONObject cache;
    String depId = null;
    String fecha = null;
    int duracion = 60;
    int selloDesde = 7;
    boolean examen = false;
    LinearLayout cuerpo;
    EditText titulo;
    final List<TextView> chipsDep = new ArrayList<>();
    final List<TextView> chipsDur = new ArrayList<>();
    final List<TextView> chipsSello = new ArrayList<>();
    LinearLayout zonaExamen, zonaSello;
    Switch interruptor;
    Button botonFecha;

    int dp(float v) { return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()); }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (!Datos.vinculado(this)) {
            Toast.makeText(this, "Primero vincula el widget desde la app (Ajustes › App Android)", Toast.LENGTH_LONG).show();
            Intent vin = new Intent(Intent.ACTION_VIEW, Uri.parse(getString(R.string.url_app) + "?vincular"));
            vin.setClassName(this, "com.google.androidbrowserhelper.trusted.LauncherActivity");
            startActivity(vin);
            finish();
            return;
        }
        cache = Datos.cache(this);
        JSONObject aj = cache.optJSONObject("aj");
        if (aj != null) selloDesde = aj.optInt("selloDefecto", 7);
        String etqInicial = getIntent().getStringExtra("etiqueta");

        ScrollView scroll = new ScrollView(this);
        cuerpo = new LinearLayout(this);
        cuerpo.setOrientation(LinearLayout.VERTICAL);
        cuerpo.setPadding(dp(20), dp(18), dp(20), dp(16));
        scroll.addView(cuerpo);

        TextView h = new TextView(this);
        h.setText("Nueva tarea");
        h.setTextSize(19);
        h.setTypeface(Typeface.DEFAULT_BOLD);
        h.setTextColor(TINTA);
        cuerpo.addView(h);

        titulo = new EditText(this);
        titulo.setHint("¿Qué tienes que hacer?");
        titulo.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        titulo.setImeOptions(EditorInfo.IME_ACTION_DONE);
        titulo.setTextColor(TINTA);
        titulo.setTextSize(16);
        titulo.setBackground(caja(Color.WHITE, VERDE, 14));
        titulo.setPadding(dp(12), dp(10), dp(12), dp(10));
        LinearLayout.LayoutParams lpT = new LinearLayout.LayoutParams(-1, -2);
        lpT.topMargin = dp(10);
        cuerpo.addView(titulo, lpT);

        etiqueta("DEPARTAMENTO");
        for (JSONObject e : Datos.etiquetas(cache)) {
            TextView n = new TextView(this);
            n.setText(e.optString("nombre"));
            n.setTextSize(11.5f);
            n.setTextColor(GRIS);
            n.setTypeface(Typeface.DEFAULT_BOLD);
            n.setPadding(0, dp(6), 0, dp(3));
            cuerpo.addView(n);
            LinearLayout fila = filaChips();
            for (JSONObject d : Datos.departamentos(cache)) {
                if (!e.optString("id").equals(d.optString("etiquetaId"))) continue;
                if (depId == null && e.optString("id").equals(etqInicial)) depId = d.optString("id");
                TextView ch = chip(d.optString("nombre"), Datos.color(d.optString("color"), Color.LTGRAY));
                ch.setTag(d.optString("id"));
                ch.setOnClickListener(v -> { depId = (String) v.getTag(); refrescar(); });
                chipsDep.add(ch);
                fila.addView(ch);
            }
        }

        // EXAMEN (solo si la etiqueta lo admite)
        zonaExamen = new LinearLayout(this);
        zonaExamen.setOrientation(LinearLayout.HORIZONTAL);
        zonaExamen.setGravity(Gravity.CENTER_VERTICAL);
        zonaExamen.setBackground(caja(Color.parseColor("#73FCC88A"), Color.TRANSPARENT, 14));
        zonaExamen.setPadding(dp(10), dp(8), dp(10), dp(8));
        android.widget.ImageView sello = new android.widget.ImageView(this);
        sello.setImageResource(R.drawable.sello);
        sello.setRotation(-8);
        zonaExamen.addView(sello, new LinearLayout.LayoutParams(dp(42), dp(38)));
        TextView te = new TextView(this);
        te.setText("¿Es EXAMEN o entrega?");
        te.setTextColor(TINTA);
        te.setTypeface(Typeface.DEFAULT_BOLD);
        te.setPadding(dp(8), 0, 0, 0);
        zonaExamen.addView(te, new LinearLayout.LayoutParams(0, -2, 1));
        interruptor = new Switch(this);
        interruptor.setOnCheckedChangeListener((x, on) -> { examen = on; refrescar(); });
        zonaExamen.addView(interruptor);
        LinearLayout.LayoutParams lpE = new LinearLayout.LayoutParams(-1, -2);
        lpE.topMargin = dp(10);
        cuerpo.addView(zonaExamen, lpE);

        zonaSello = new LinearLayout(this);
        zonaSello.setOrientation(LinearLayout.VERTICAL);
        cuerpo.addView(zonaSello);
        TextView ls = new TextView(this);
        ls.setText("SELLO DESDE");
        estiloEtiqueta(ls);
        zonaSello.addView(ls);
        HorizontalScrollView hs = new HorizontalScrollView(this);
        LinearLayout fs = new LinearLayout(this);
        hs.addView(fs);
        zonaSello.addView(hs);
        for (int n : new int[]{3, 7, 14, 30}) {
            TextView ch = chip(n + " días antes", Color.WHITE);
            ch.setTag(n);
            ch.setOnClickListener(v -> { selloDesde = (int) v.getTag(); refrescar(); });
            chipsSello.add(ch);
            fs.addView(ch);
        }

        etiqueta("FECHA Y DURACIÓN");
        botonFecha = new Button(this);
        botonFecha.setAllCaps(false);
        botonFecha.setTextColor(TINTA);
        botonFecha.setBackground(caja(Color.WHITE, Color.TRANSPARENT, 12));
        botonFecha.setOnClickListener(v -> elegirFecha());
        cuerpo.addView(botonFecha, new LinearLayout.LayoutParams(-1, dp(44)));
        LinearLayout fd = filaChips();
        for (int m : new int[]{15, 30, 60, 90, 120, 180}) {
            TextView ch = chip(Datos.duracion(m), Color.WHITE);
            ch.setTag(m);
            ch.setOnClickListener(v -> { duracion = (int) v.getTag(); refrescar(); });
            chipsDur.add(ch);
            fd.addView(ch);
        }

        Button guardar = new Button(this);
        guardar.setText("Guardar");
        guardar.setAllCaps(false);
        guardar.setTextColor(Color.WHITE);
        guardar.setTypeface(Typeface.DEFAULT_BOLD);
        guardar.setBackground(caja(VERDE, Color.TRANSPARENT, 14));
        guardar.setOnClickListener(v -> guardar());
        LinearLayout.LayoutParams lpG = new LinearLayout.LayoutParams(-1, dp(50));
        lpG.topMargin = dp(16);
        cuerpo.addView(guardar, lpG);

        setContentView(scroll);
        refrescar();
        titulo.requestFocus();
    }

    void etiqueta(String t) {
        TextView l = new TextView(this);
        l.setText(t);
        estiloEtiqueta(l);
        cuerpo.addView(l);
    }

    void estiloEtiqueta(TextView l) {
        l.setTextSize(11);
        l.setTypeface(Typeface.DEFAULT_BOLD);
        l.setTextColor(GRIS);
        l.setLetterSpacing(0.05f);
        l.setPadding(0, dp(14), 0, dp(4));
    }

    LinearLayout filaChips() {
        HorizontalScrollView hs = new HorizontalScrollView(this);
        hs.setHorizontalScrollBarEnabled(false);
        LinearLayout f = new LinearLayout(this);
        f.setOrientation(LinearLayout.HORIZONTAL);
        hs.addView(f);
        cuerpo.addView(hs);
        return f;
    }

    GradientDrawable caja(int fondo, int borde, float radio) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(fondo);
        g.setCornerRadius(dp(radio));
        if (borde != Color.TRANSPARENT) g.setStroke(dp(2), borde);
        return g;
    }

    TextView chip(String txt, int color) {
        TextView t = new TextView(this);
        t.setText(txt);
        t.setTextSize(12.5f);
        t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setTextColor(Datos.tinta(color));
        t.setPadding(dp(11), dp(7), dp(11), dp(7));
        t.setBackground(caja(color, Color.TRANSPARENT, 16));
        t.setTag(R.id.chip0, color);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-2, -2);
        lp.setMargins(0, dp(3), dp(6), dp(3));
        t.setLayoutParams(lp);
        return t;
    }

    void marcar(TextView t, boolean on) {
        int color = (int) t.getTag(R.id.chip0);
        t.setBackground(caja(color, on ? TINTA : Color.TRANSPARENT, 16));
    }

    boolean admiteExamen() {
        JSONObject d = Datos.buscar(cache.optJSONArray("deps"), depId);
        if (d == null) return false;
        JSONObject e = Datos.buscar(cache.optJSONArray("etqs"), d.optString("etiquetaId"));
        return e != null && e.optBoolean("admiteExamen");
    }

    void refrescar() {
        for (TextView t : chipsDep) marcar(t, t.getTag().equals(depId));
        for (TextView t : chipsDur) marcar(t, (int) t.getTag() == duracion);
        for (TextView t : chipsSello) marcar(t, (int) t.getTag() == selloDesde);
        boolean adm = admiteExamen();
        if (!adm && examen) { examen = false; interruptor.setChecked(false); }
        zonaExamen.setVisibility(adm ? View.VISIBLE : View.GONE);
        zonaSello.setVisibility(examen ? View.VISIBLE : View.GONE);
        botonFecha.setText(fecha == null ? (examen ? "📅 Fecha del examen (obligatoria)" : "📅 Sin fecha · toca para elegir") : "📅 " + Datos.cuando(fecha) + "  (" + fecha + ")");
    }

    void elegirFecha() {
        LocalDate d = fecha != null ? LocalDate.parse(fecha) : LocalDate.now();
        DatePickerDialog dlg = new DatePickerDialog(this, (v, y, m, dia) -> {
            fecha = LocalDate.of(y, m + 1, dia).toString();
            refrescar();
        }, d.getYear(), d.getMonthValue() - 1, d.getDayOfMonth());
        dlg.setButton(DatePickerDialog.BUTTON_NEUTRAL, "Sin fecha", (x, w) -> { fecha = null; refrescar(); });
        dlg.show();
    }

    void guardar() {
        String t = titulo.getText().toString().trim();
        if (t.isEmpty()) { Toast.makeText(this, "Escribe qué tienes que hacer", Toast.LENGTH_SHORT).show(); return; }
        if (depId == null) { Toast.makeText(this, "Elige un departamento", Toast.LENGTH_SHORT).show(); return; }
        if (examen && fecha == null) { Toast.makeText(this, "Pon la fecha del examen o entrega", Toast.LENGTH_SHORT).show(); return; }
        try {
            long ahora = System.currentTimeMillis();
            JSONObject nueva = new JSONObject()
                    .put("id", UUID.randomUUID().toString().replace("-", "").substring(0, 20))
                    .put("titulo", t)
                    .put("depId", depId)
                    .put("hecha", false)
                    .put("fecha", fecha == null ? JSONObject.NULL : fecha)
                    .put("duracion", duracion)
                    .put("examen", examen)
                    .put("selloDesde", examen ? (Object) selloDesde : JSONObject.NULL)
                    .put("creada", ahora)
                    .put("mod", ahora);
            // Aparece al momento en el widget y se guarda en la nube en segundo plano
            JSONObject cache2 = Datos.cache(this);
            JSONArray ts = cache2.optJSONArray("tareas");
            if (ts == null) ts = new JSONArray();
            ts.put(nueva);
            cache2.put("tareas", ts);
            Datos.guardarCache(this, cache2);
            MiDiaWidget.actualizarTodos(this);
            SyncWorker.ahora(this, null, nueva.toString());
            Toast.makeText(this, "Tarea añadida", Toast.LENGTH_SHORT).show();
        } catch (Exception e) {
            Toast.makeText(this, "No se pudo guardar: " + e.getMessage(), Toast.LENGTH_LONG).show();
        }
        finish();
    }
}
