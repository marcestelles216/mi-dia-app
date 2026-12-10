package es.midia.app;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.content.ComponentName;
import android.net.Uri;
import android.os.Bundle;
import android.widget.Toast;

/**
 * Enlaces que abre la web:
 *  midia://vincular?rt=…&uid=…&key=…&p=…   → guarda la vinculación del widget
 *  midia://icono?f=nombre.jpg               → cambia el icono de la app
 */
public class EnlaceActivity extends Activity {
    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        Uri u = getIntent().getData();
        boolean esperar = false;
        if (u != null) {
            String host = u.getHost();
            if ("vincular".equals(host)) { vincular(u); esperar = pedirPermiso(); }
            else if ("icono".equals(host)) icono(u.getQueryParameter("f"));
            else if ("probar".equals(host)) { probando = true; esperar = pedirPermiso(); if (!esperar) probar(); }
            else if ("avisos".equals(host)) { esperar = pedirPermiso(); SyncWorker.ahora(this, null, null); Toast.makeText(this, "Avisos actualizados", Toast.LENGTH_SHORT).show(); }
        }
        if (!esperar) finish();
    }

    boolean probando = false;

    /** Android 13+ pide permiso para enseñar avisos. Devuelve true si está esperando la respuesta. */
    boolean pedirPermiso() {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 7);
            return true;
        }
        return false;
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        super.onRequestPermissionsResult(code, perms, res);
        boolean ok = res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED;
        if (!ok) Toast.makeText(this, "Sin permiso de notificaciones no llegarán los avisos (puedes activarlo en Ajustes del móvil › Apps › Mi día)", Toast.LENGTH_LONG).show();
        else if (probando) probar();
        finish();
    }

    void probar() {
        Intent i = new Intent(this, AvisoReceiver.class).setAction("es.midia.app.AVISO")
                .putExtra("tipo", "prueba").putExtra("dia", java.time.LocalDate.now().toString()).putExtra("code", 4242);
        sendBroadcast(i);
    }

    void vincular(Uri u) {
        String rt = u.getQueryParameter("rt"), uid = u.getQueryParameter("uid"), key = u.getQueryParameter("key");
        if (rt == null || uid == null || key == null) {
            Toast.makeText(this, "Enlace de vinculación incompleto", Toast.LENGTH_LONG).show();
            return;
        }
        Datos.prefs(this).edit()
                .putString("rt", rt).putString("uid", uid).putString("key", key)
                .putString("proyecto", u.getQueryParameter("p") != null ? u.getQueryParameter("p") : "mi-dia-44f37")
                .remove("idToken").remove("idExp").remove("error").remove("cache")
                .apply();
        Toast.makeText(this, "Widget vinculado ✓ Ya puedes añadirlo a tu pantalla de inicio", Toast.LENGTH_LONG).show();
        SyncWorker.programar(this);
        SyncWorker.ahora(this, null, null);
        MiDiaWidget.actualizarTodos(this);
    }

    void icono(String fichero) {
        if (fichero == null) return;
        String[] nombres = getResources().getStringArray(R.array.iconos);
        int elegido = -1;
        for (int i = 0; i < nombres.length; i++) if (nombres[i].equals(fichero)) elegido = i;
        if (elegido < 0) {
            Toast.makeText(this, "Ese icono aún no está en la app: hay que volver a compilarla", Toast.LENGTH_LONG).show();
            return;
        }
        PackageManager pm = getPackageManager();
        for (int i = 0; i < nombres.length; i++) {
            pm.setComponentEnabledSetting(new ComponentName(this, getPackageName() + ".Icono" + i),
                    i == elegido ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED : PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                    PackageManager.DONT_KILL_APP);
        }
        Toast.makeText(this, "Icono cambiado. Puede tardar unos segundos en verse.", Toast.LENGTH_LONG).show();
    }
}
