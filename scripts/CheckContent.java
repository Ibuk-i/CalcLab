package com.arko.calclab;

import java.nio.file.*;
import java.security.GeneralSecurityException;
import java.util.Arrays;

public class CheckContent {
    public static void main(String[] args) throws Exception {
        String key = Files.readString(Path.of("android/app/src/main/assets/content-key.txt"));
        String record = Files.readString(Path.of("dist/android-v1.txt"));
        ContentBundle bundle = new ContentBundle(record, key);
        Path dist = Path.of("dist");
        Path temp = Files.createTempDirectory("calculator");
        byte[] archive = Files.readAllBytes(dist.resolve(bundle.hash + ".zip"));
        bundle.extract(archive, temp.resolve("valid").toFile());
        try (var paths = Files.walk(dist)) {
            for (Path source : paths.filter(Files::isRegularFile).toList()) {
                String name = source.getFileName().toString();
                if (name.endsWith(".zip") || name.equals("android-v1.txt") ||
                    name.equals("sw.js") || name.startsWith("workbox-") || name.equals("favicon.svg") ||
                    name.equals("icons.svg")) continue;
                Path copy = temp.resolve("valid").resolve(dist.relativize(source));
                if (!Arrays.equals(Files.readAllBytes(source), Files.readAllBytes(copy))) {
                    throw new AssertionError("Asset mismatch " + source);
                }
            }
        }
        archive[0] ^= 1;
        try {
            bundle.extract(archive, temp.resolve("corrupt").toFile());
            throw new AssertionError("Accepted corrupt archive");
        } catch (GeneralSecurityException expected) {}
        try {
            new ContentBundle(record.replace(":" + bundle.version + ":", ":" + (bundle.version + 1) + ":"), key);
            throw new AssertionError("Accepted modified version");
        } catch (GeneralSecurityException expected) {}
    }
}
