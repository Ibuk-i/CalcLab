package com.arko.calclab;

import android.content.SharedPreferences;
import android.os.Bundle;
import android.os.SystemClock;
import android.util.Log;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.ServerPath;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends BridgeActivity {
    private static final ExecutorService UPDATES = Executors.newSingleThreadExecutor();
    private static long nextCheck;
    private SharedPreferences state;
    private File root;
    private long bundled;
    private long trial;

    private String asset(String name) throws IOException {
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(getAssets().open(name)))) {
            return reader.readLine().trim();
        }
    }

    private File folder(long version) {
        return new File(root, Long.toString(version));
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(CalcLabGallery.class);
        registerPlugin(CalcLabVersion.class);
        root = new File(getNoBackupFilesDir(), "calculator-v1");
        state = getSharedPreferences("calculator-v1", MODE_PRIVATE);
        try {
            bundled = Long.parseLong(asset("content-version.txt"));
        } catch (IOException | NumberFormatException ignored) {
            // Local development builds may lack the CI stamp.
        }
        long active = Math.max(bundled, state.getLong("active", 0));
        long pending = state.getLong("pending", 0);
        // Consume the candidate before launch. A crash leaves the prior version active.
        if (pending > active && new File(folder(pending), "index.html").isFile() &&
            state.edit().remove("pending").putLong("attempted", pending).commit()) {
            trial = pending;
        }
        long selected = trial > 0 ? trial : active;
        if (selected > bundled && new File(folder(selected), "index.html").isFile()) {
            bridgeBuilder.setServerPath(new ServerPath(ServerPath.PathType.BASE_PATH, folder(selected).getAbsolutePath()));
        }
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        if (trial > 0 && bridge != null) confirmStartup(30);
    }

    private void confirmStartup(int retries) {
        bridge.getWebView().postDelayed(() -> {
            if (isDestroyed() || isFinishing()) return;
            bridge.getWebView().evaluateJavascript("!!document.querySelector('#root .cl-app-shell button')", ready -> {
                if (isDestroyed() || isFinishing()) return;
                if ("true".equals(ready)) {
                    state.edit().putLong("active", trial).apply();
                    trial = 0;
                } else if (retries > 0) {
                    confirmStartup(retries - 1);
                } else {
                    recreate();
                }
            });
        }, 500);
    }

    @Override
    public void onResume() {
        super.onResume();
        if (trial != 0 || SystemClock.elapsedRealtime() < nextCheck) return;
        nextCheck = SystemClock.elapsedRealtime() + 15 * 60 * 1000;
        UPDATES.execute(this::checkForUpdate);
    }

    private void checkForUpdate() {
        try {
            long current = Math.max(bundled, state.getLong("active", 0));
            long known = Math.max(current, Math.max(state.getLong("pending", 0), state.getLong("attempted", 0)));
            String metadata = new String(ContentBundle.download("android-v1.txt", 1024), StandardCharsets.UTF_8);
            ContentBundle update = new ContentBundle(metadata, asset("content-key.txt"));
            if (update.version <= known) return;
            Files.createDirectories(root.toPath());
            File staging = new File(root, "staging");
            removeTree(staging);
            update.extract(ContentBundle.download(update.hash + ".zip", 8 * 1024 * 1024), staging);
            File target = folder(update.version);
            removeTree(target);
            Files.move(staging.toPath(), target.toPath(), StandardCopyOption.ATOMIC_MOVE);
            state.edit().putLong("pending", update.version).commit();
            File[] folders = root.listFiles();
            if (folders != null) {
                for (File old : folders) {
                    if (old.getName().matches("[0-9]+") && Long.parseLong(old.getName()) < current) removeTree(old);
                }
            }
        } catch (Exception e) {
            Log.i("CalcLab", "Keeping the installed calculator", e);
        }
    }

    private static void removeTree(File folder) throws IOException {
        File[] children = folder.listFiles();
        if (children != null) for (File child : children) removeTree(child);
        Files.deleteIfExists(folder.toPath());
    }
}
