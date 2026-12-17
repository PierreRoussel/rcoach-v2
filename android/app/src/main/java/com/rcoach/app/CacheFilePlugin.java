package com.rcoach.app;

import android.net.Uri;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;

/**
 * Écrit un fichier généré par la WebView (ex. export RGPD) dans le cache de l'app,
 * pour le proposer ensuite via la feuille de partage (@capacitor/share + FileProvider).
 * La WebView ne sait pas télécharger un blob: ; ce pont évite une dépendance native de plus.
 */
@CapacitorPlugin(name = "RcoachCacheFile")
public class CacheFilePlugin extends Plugin {
    private static final String EXPORT_DIR = "exports";

    @PluginMethod
    public void write(PluginCall call) {
        String filename = call.getString("filename");
        String data = call.getString("data");
        if (filename == null || data == null) {
            call.reject("filename et data sont requis");
            return;
        }

        // Nom de fichier seul : pas de chemin relatif hors du dossier d'export.
        String safeName = filename.replaceAll("[^A-Za-z0-9._-]", "_");
        if (safeName.isEmpty() || safeName.startsWith(".")) {
            call.reject("Nom de fichier invalide");
            return;
        }

        File dir = new File(getContext().getCacheDir(), EXPORT_DIR);
        if (!dir.exists() && !dir.mkdirs()) {
            call.reject("Dossier de cache indisponible");
            return;
        }

        // Un seul export à la fois dans le cache (données de santé).
        File[] previous = dir.listFiles();
        if (previous != null) {
            for (File file : previous) {
                //noinspection ResultOfMethodCallIgnored
                file.delete();
            }
        }

        File target = new File(dir, safeName);
        try (FileOutputStream output = new FileOutputStream(target)) {
            output.write(Base64.decode(data, Base64.DEFAULT));
        } catch (IOException | IllegalArgumentException error) {
            call.reject("Écriture du fichier impossible", error);
            return;
        }

        JSObject result = new JSObject();
        result.put("uri", Uri.fromFile(target).toString());
        call.resolve(result);
    }
}
