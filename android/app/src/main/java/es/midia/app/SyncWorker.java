package es.midia.app;

import android.content.Context;

import androidx.annotation.NonNull;
import androidx.work.Constraints;
import androidx.work.Data;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

import org.json.JSONObject;

import java.util.concurrent.TimeUnit;

/** Hace las operaciones pendientes (tachar / crear) y vuelve a descargar los datos para el widget. */
public class SyncWorker extends Worker {

    public SyncWorker(@NonNull Context c, @NonNull WorkerParameters p) { super(c, p); }

    @NonNull
    @Override
    public Result doWork() {
        Context c = getApplicationContext();
        if (!Datos.vinculado(c)) return Result.success();
        try {
            String hecha = getInputData().getString("hecha");
            String crear = getInputData().getString("crear");
            String mover = getInputData().getString("mover");
            if (hecha != null) Api.marcarHecha(c, hecha);
            if (mover != null) Api.cambiarFecha(c, mover, getInputData().getString("fecha"));
            if (crear != null) Api.crear(c, new JSONObject(crear));
            Api.sincronizar(c);
            Datos.prefs(c).edit().remove("error").apply();
            MiDiaWidget.actualizarTodos(c);
            Avisos.programar(c);
            return Result.success();
        } catch (Exception e) {
            Datos.prefs(c).edit().putString("error", String.valueOf(e.getMessage())).apply();
            MiDiaWidget.actualizarTodos(c);
            return getRunAttemptCount() < 3 ? Result.retry() : Result.failure();
        }
    }

    static Constraints red() {
        return new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();
    }

    /** Sincronización periódica cada 30 minutos. */
    public static void programar(Context c) {
        PeriodicWorkRequest p = new PeriodicWorkRequest.Builder(SyncWorker.class, 30, TimeUnit.MINUTES)
                .setConstraints(red()).build();
        WorkManager.getInstance(c).enqueueUniquePeriodicWork("midia-periodico", ExistingPeriodicWorkPolicy.KEEP, p);
    }

    /** Cambiar la fecha de una tarea (botón «Mañana» de un aviso). */
    public static void mover(Context c, String id, String fecha) {
        Data d = new Data.Builder().putString("mover", id).putString("fecha", fecha).build();
        OneTimeWorkRequest r = new OneTimeWorkRequest.Builder(SyncWorker.class).setConstraints(red()).setInputData(d).build();
        WorkManager.getInstance(c).enqueueUniqueWork("midia-mover-" + id, ExistingWorkPolicy.APPEND, r);
    }

    /** Sincronizar ya (opcionalmente tachando o creando una tarea antes). */
    public static void ahora(Context c, String hecha, String crear) {
        Data.Builder d = new Data.Builder();
        if (hecha != null) d.putString("hecha", hecha);
        if (crear != null) d.putString("crear", crear);
        OneTimeWorkRequest r = new OneTimeWorkRequest.Builder(SyncWorker.class)
                .setConstraints(red()).setInputData(d.build()).build();
        String nombre = hecha != null ? "midia-hecha-" + hecha : crear != null ? "midia-crear-" + System.nanoTime() : "midia-ahora";
        WorkManager.getInstance(c).enqueueUniqueWork(nombre, hecha == null && crear == null ? ExistingWorkPolicy.REPLACE : ExistingWorkPolicy.APPEND, r);
    }
}
