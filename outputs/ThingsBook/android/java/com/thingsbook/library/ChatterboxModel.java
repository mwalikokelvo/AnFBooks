package com.thingsbook.library;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Locale;

/**
 * The downloadable voice model behind the real Kevo pack voices: Chatterbox
 * Nano ONNX q4 (MIT, ungated), pinned to one Hugging Face revision. Every
 * file is size- and SHA-256-pinned below; a download that does not match is
 * deleted, never installed. The model is fetched only when the user taps the
 * download button in the reader (about 496 MB, once) and then lives in the
 * app's private files folder. Nothing here uploads anything: the only
 * network traffic is the GETs for these nine pinned files.
 *
 * <p>The hashes and sizes were verified against the pinned revision before
 * this code was written (the q4 graphs cloned the shipped Cart and Grandpa
 * samples into two clearly distinct voices). Phone speed is UNVERIFIED
 * until the user hears it on a real device.
 */
final class ChatterboxModel {
    static final String REVISION = "dd54e272a5706eebebcd781d69cfb47463441218";
    private static final String BASE =
            "https://huggingface.co/Masterx/chatterbox-nano-ONNX/resolve/" + REVISION + "/";

    /** path, bytes, sha256 — the whole model, nothing else is fetched. */
    static final String[][] FILES = {
        {"tokenizer.json", "3562272",
            "3f04e34bea22f9144d1a19151154095bc9ce0430bf421304f5797e716288a906"},
        {"onnx/embed_tokens_q4.onnx", "3197",
            "c506a66346fdd64cd43c15bb1ce3815a21839017a6bc37a76578e7d1fc44ab3a"},
        {"onnx/embed_tokens_q4.onnx_data", "27964788",
            "0e872b16aa420b3113767e1520535b3959063584bc3499a2a4bcf2d5359b193f"},
        {"onnx/language_model_q4.onnx", "108402",
            "1949cc7ffbd240f6d2aada650655e628bbdc49adb786c8c7a6fcceffa463f059"},
        {"onnx/language_model_q4.onnx_data", "83330000",
            "22cb15777c54596b4676a84036ddf20cf0d1bdb3ad66b2527b4817ec011851f7"},
        {"onnx/speech_encoder_q4.onnx", "1105930",
            "6baedcdbab54c07bcad345a343b8dceecfeb5893c955096ceb7e2024513ea283"},
        {"onnx/speech_encoder_q4.onnx_data", "130857924",
            "15f4e52b0bd202275c5d70e922b8f9eeb9fec3ce1f7a3410144e68c45b6a2900"},
        {"onnx/conditional_decoder_q4.onnx", "2179022",
            "dccb7a6cea3472dc7f7d070eeb70ade18e6327fb4ec61a3d62cf211bfed90ea2"},
        {"onnx/conditional_decoder_q4.onnx_data", "246397384",
            "b5c5317e0b79a1a19dd3d5e2b2091ea06b15716716ab801a54eaeb906c6971ec"},
    };

    static long totalBytes() {
        long total = 0;
        for (String[] file : FILES) total += Long.parseLong(file[1]);
        return total;
    }

    interface Progress {
        /** Called with bytes safely on disk so far; return false to cancel. */
        boolean onProgress(long done, long total);
    }

    private final File root;

    ChatterboxModel(File filesDir) {
        root = new File(filesDir, "chatterbox-nano-q4");
    }

    File directory() {
        return root;
    }

    File file(String path) {
        return new File(root, path);
    }

    /** Installed means every pinned file is present at its pinned size. */
    boolean installed() {
        for (String[] entry : FILES) {
            File file = file(entry[0]);
            if (!file.isFile() || file.length() != Long.parseLong(entry[1])) return false;
        }
        return true;
    }

    /** Full SHA-256 check of the installed model (slow; run off the UI thread). */
    boolean verify() throws Exception {
        for (String[] entry : FILES) {
            if (!sha256(file(entry[0])).equals(entry[2])) return false;
        }
        return true;
    }

    static String sha256(File file) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new FileInputStream(file)) {
            byte[] buffer = new byte[65536];
            int n;
            while ((n = in.read(buffer)) != -1) digest.update(buffer, 0, n);
        }
        StringBuilder out = new StringBuilder();
        for (byte b : digest.digest()) out.append(String.format(Locale.ROOT, "%02x", b & 255));
        return out.toString();
    }

    /**
     * Downloads every missing or wrong-sized file to a .part sibling, checks
     * its size and SHA-256, and only then renames it into place. A cancelled
     * or failed download leaves the .part file behind so the next attempt
     * resumes with a Range request instead of starting 496 MB over; a file
     * whose hash does not match is deleted outright. Already-installed
     * files are kept, so re-running after a partial download only fetches
     * what is missing.
     */
    void download(Progress progress) throws Exception {
        long total = totalBytes();
        long missing = 0;
        for (String[] entry : FILES) {
            File target = file(entry[0]);
            long size = Long.parseLong(entry[1]);
            if (!target.isFile() || target.length() != size) {
                File part = new File(target.getPath() + ".part");
                missing += size - (part.isFile() ? Math.min(part.length(), size) : 0);
            }
        }
        File filesParent = root.getParentFile();
        if (missing > 0 && filesParent != null && filesParent.getUsableSpace() < missing) {
            throw new IOException(
                    "Not enough free space for the real pack voices (about "
                            + (missing / (1024 * 1024)) + " MB more needed).");
        }
        long done = 0;
        for (String[] entry : FILES) {
            String path = entry[0];
            long size = Long.parseLong(entry[1]);
            File target = file(path);
            if (target.isFile() && target.length() == size) {
                done += size;
                if (progress != null && !progress.onProgress(done, total)) {
                    throw new IOException("Download cancelled.");
                }
                continue;
            }
            File parent = target.getParentFile();
            if (parent != null && !parent.isDirectory() && !parent.mkdirs()) {
                throw new IOException("Could not create the voice model folder. Check free space.");
            }
            File part = new File(target.getPath() + ".part");
            if (part.isFile() && part.length() > size) part.delete();
            long have = part.isFile() ? part.length() : 0;
            if (have == size) {
                // A finished .part from an interrupted run: verify, then keep.
                if (sha256(part).equals(entry[2])) {
                    install(part, target);
                    done += size;
                    if (progress != null && !progress.onProgress(done, total)) {
                        throw new IOException("Download cancelled.");
                    }
                    continue;
                }
                part.delete();
                have = 0;
            }
            HttpURLConnection connection =
                    (HttpURLConnection) new URL(BASE + path).openConnection();
            connection.setConnectTimeout(30000);
            connection.setReadTimeout(60000);
            connection.setInstanceFollowRedirects(true);
            if (have > 0) connection.setRequestProperty("Range", "bytes=" + have + "-");
            int status = connection.getResponseCode();
            boolean append = have > 0 && status == HttpURLConnection.HTTP_PARTIAL;
            if (status != HttpURLConnection.HTTP_OK && !append) {
                connection.disconnect();
                throw new IOException(
                        "The voice model download was refused (HTTP " + status + "). Try again on Wi-Fi.");
            }
            if (!append) have = 0;
            long base = done;
            try (InputStream in = connection.getInputStream();
                    FileOutputStream out = new FileOutputStream(part, append)) {
                byte[] buffer = new byte[65536];
                int n;
                long lastReport = 0;
                while ((n = in.read(buffer)) != -1) {
                    have += n;
                    if (have > size) {
                        throw new IOException("The voice model download was larger than expected and was discarded.");
                    }
                    out.write(buffer, 0, n);
                    if (progress != null && have - lastReport >= 1024 * 1024) {
                        lastReport = have;
                        if (!progress.onProgress(base + have, total)) {
                            throw new IOException("Download cancelled. It resumes where it stopped.");
                        }
                    }
                }
                out.getFD().sync();
            } finally {
                connection.disconnect();
            }
            if (have != size) {
                throw new IOException("The voice model download stopped early. Tap download again to resume it.");
            }
            if (!sha256(part).equals(entry[2])) {
                part.delete();
                throw new IOException(
                        "A downloaded voice model file did not match its pinned checksum and was deleted. Try again on Wi-Fi.");
            }
            install(part, target);
            done += size;
            if (progress != null && !progress.onProgress(done, total)) {
                throw new IOException("Download cancelled.");
            }
        }
        if (!installed()) throw new IOException("The voice model is incomplete. Tap download again to finish it.");
    }

    private static void install(File part, File target) throws IOException {
        if (target.exists() && !target.delete()) {
            throw new IOException("Could not replace an old voice model file.");
        }
        if (!part.renameTo(target)) {
            throw new IOException("Could not finish installing the voice model. Check free space.");
        }
    }
}
