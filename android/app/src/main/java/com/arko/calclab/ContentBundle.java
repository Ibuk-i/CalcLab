package com.arko.calclab;

import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.security.*;
import java.security.spec.X509EncodedKeySpec;
import java.util.Base64;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/** Only signed calculator assets from the v1 channel can enter the local web root. */
final class ContentBundle {
    private static final String SITE = "https://ibuk-i.github.io/CalcLab/";
    final long version;
    final String hash;

    ContentBundle(String record, String publicKey) throws GeneralSecurityException {
        String[] fields = record.trim().split(":", -1);
        if (fields.length != 4 || !fields[0].equals("calclab-v1") ||
            !fields[1].matches("[1-9][0-9]{0,14}") || !fields[2].matches("[0-9a-f]{64}")) {
            throw new GeneralSecurityException("Invalid update metadata");
        }
        Signature verifier = Signature.getInstance("SHA256withECDSA");
        verifier.initVerify(KeyFactory.getInstance("EC").generatePublic(
            new X509EncodedKeySpec(Base64.getDecoder().decode(publicKey.trim()))));
        verifier.update(record.substring(0, record.lastIndexOf(':')).getBytes(StandardCharsets.UTF_8));
        if (!verifier.verify(Base64.getDecoder().decode(fields[3]))) {
            throw new GeneralSecurityException("Invalid update signature");
        }
        version = Long.parseLong(fields[1]);
        hash = fields[2];
    }

    static byte[] download(String name, int limit) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) new URL(SITE + name).openConnection();
        connection.setInstanceFollowRedirects(false);
        connection.setUseCaches(false);
        connection.setConnectTimeout(10000);
        connection.setReadTimeout(20000);
        try {
            if (connection.getResponseCode() != 200) throw new IOException("Update unavailable");
            try (InputStream input = connection.getInputStream()) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] block = new byte[16384];
                for (int n; (n = input.read(block)) != -1;) {
                    if (out.size() + n > limit) throw new IOException("Download too large");
                    out.write(block, 0, n);
                }
                return out.toByteArray();
            }
        } finally {
            connection.disconnect();
        }
    }

    void extract(byte[] archive, File folder) throws IOException, GeneralSecurityException {
        byte[] digest = MessageDigest.getInstance("SHA-256").digest(archive);
        StringBuilder hex = new StringBuilder();
        for (byte b : digest) hex.append(String.format("%02x", b & 255));
        if (!hash.equals(hex.toString())) throw new GeneralSecurityException("Corrupt update");
        if (!folder.mkdir()) throw new IOException("Staging folder unavailable");
        Files.createDirectory(folder.toPath().resolve("assets"));
        try (ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(archive))) {
            int remaining = 16 * 1024 * 1024;
            byte[] block = new byte[16384];
            for (ZipEntry entry; (entry = zip.getNextEntry()) != null;) {
                String name = entry.getName();
                if (name.equals("assets/")) continue;
                if (!name.matches("(assets/)?[a-zA-Z0-9_][-a-zA-Z0-9_.]*[.](js|css|html|woff2?|ttf|png|svg|webmanifest)")) {
                    throw new IOException("Unexpected asset");
                }
                try (OutputStream output = Files.newOutputStream(folder.toPath().resolve(name), StandardOpenOption.CREATE_NEW)) {
                    for (int n; (n = zip.read(block)) != -1;) {
                        remaining -= n;
                        if (remaining < 0) throw new IOException("Update too large");
                        output.write(block, 0, n);
                    }
                }
            }
        }
        if (!new File(folder, "index.html").isFile()) throw new IOException("Missing entry page");
    }
}
