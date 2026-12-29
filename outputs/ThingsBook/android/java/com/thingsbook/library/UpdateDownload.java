package com.thingsbook.library;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.Proxy;
import java.net.URL;
import java.security.MessageDigest;

/**
 * One-tap in-app update download (Dec 28 rule): the APK downloads inside the
 * app with progress, pause, resume (Range), cancel and retry, and is only
 * handed to Android's own installer screen after its pinned size and
 * SHA-256 verify. The user is never sent to GitHub or a browser. Pure Java
 * (no Android types) so the engine compiles and tests on a plain JDK.
 */
final class UpdateDownload {
  interface Listener { void onProgress(String state, long received, long total, String error); }

  private final String url;
  private final File dest;
  private final File part;
  private final String sha256;
  private final long size;
  private final Listener listener;
  private volatile String state = "idle";
  private volatile long received = 0;
  private volatile int generation = 0;
  private volatile HttpURLConnection active;

  UpdateDownload(String url, File dest, String sha256, long size, Listener listener) {
    if (url == null || !url.startsWith("https://github.com/mwalikokelvo/AnFBooks/releases/download/"))
      throw new IllegalArgumentException("Update address is not this app's own release asset.");
    if (sha256 == null || !sha256.matches("[0-9a-f]{64}") || size <= 0 || size > 512L * 1024 * 1024)
      throw new IllegalArgumentException("Update has no pinned size and SHA-256; refusing to fetch it unverified.");
    this.url = url; this.dest = dest; this.part = new File(dest.getPath() + ".part");
    this.sha256 = sha256; this.size = size; this.listener = listener;
  }

  String state() { return state; }
  File dest() { return dest; }

  private void emit(String next, String error) {
    state = next;
    if (listener != null) listener.onProgress(next, received, size, error);
  }

  synchronized void start() {
    if ("downloading".equals(state) || "verifying".equals(state)) return;
    final int gen = ++generation;
    new Thread(() -> run(gen), "update-download").start();
  }
  synchronized void pause() {
    if (!"downloading".equals(state)) return;
    generation++;
    HttpURLConnection conn = active; if (conn != null) conn.disconnect();
    received = Math.min(part.isFile() ? part.length() : 0, size);
    emit("paused", null);
  }
  synchronized void cancel() {
    generation++;
    HttpURLConnection conn = active; if (conn != null) conn.disconnect();
    if (part.exists()) part.delete();
    received = 0;
    emit("cancelled", null);
  }

  private void run(int gen) {
    try {
      File parent = dest.getParentFile();
      if (parent != null && !parent.exists()) parent.mkdirs();
      if (dest.isFile() && dest.length() == size && sha256.equals(hash(dest))) {
        received = size; emit("done", null); return;
      }
      received = Math.min(part.isFile() ? part.length() : 0, size);
      if (received < size) {
        emit("downloading", null);
        fetch(url, 0, gen);
        if (gen != generation) return;
      }
      if (gen != generation) return;
      emit("verifying", null);
      if (!part.isFile() || part.length() != size || !sha256.equals(hash(part))) {
        if (part.exists()) part.delete();
        received = 0;
        emit("error", "Downloaded update did not match its pinned SHA-256, so it was discarded and nothing was installed. Retry the download.");
        return;
      }
      if (dest.exists()) dest.delete();
      if (!part.renameTo(dest)) throw new IOException("Could not finish the verified download.");
      received = size;
      emit("done", null);
    } catch (Exception error) {
      if (gen != generation) return;
      emit("error", error.getMessage() == null
          ? "Download failed. Nothing was installed; retry when the connection is back."
          : error.getMessage());
    }
  }

  private void fetch(String address, int redirects, int gen) throws IOException {
    URL parsed = new URL(address);
    if (!"https".equals(parsed.getProtocol()))
      throw new IOException("Download was redirected somewhere not allowed; nothing was installed.");
    HttpURLConnection conn = (HttpURLConnection) parsed.openConnection(Proxy.NO_PROXY);
    active = conn;
    conn.setInstanceFollowRedirects(false);
    conn.setUseCaches(false);
    conn.setConnectTimeout(15000);
    conn.setReadTimeout(30000);
    conn.setRequestProperty("User-Agent", "AnF-Books");
    conn.setRequestProperty("Accept-Encoding", "identity");
    if (received > 0) conn.setRequestProperty("Range", "bytes=" + received + "-");
    int code = conn.getResponseCode();
    if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
      String location = conn.getHeaderField("Location");
      conn.disconnect();
      if (redirects >= 5 || location == null)
        throw new IOException("Download redirected too many times; nothing was installed.");
      fetch(new URL(parsed, location).toString(), redirects + 1, gen);
      return;
    }
    if (code == 416 && received == size) { conn.disconnect(); return; }
    if (code != 200 && code != 206) {
      conn.disconnect();
      throw new IOException("Download failed (HTTP " + code + "). Retry when the connection is back.");
    }
    boolean append = received > 0 && code == 206
        && ("bytes " + received + "-" + (size - 1) + "/" + size).equals(conn.getHeaderField("Content-Range"));
    if (!append) received = 0;
    try (InputStream in = conn.getInputStream();
         FileOutputStream out = new FileOutputStream(part, append)) {
      byte[] buffer = new byte[65536];
      int count;
      while ((count = in.read(buffer)) != -1) {
        if (gen != generation) return;
        if (received + count > size)
          throw new IOException("Download was larger than its pinned size; discarded.");
        out.write(buffer, 0, count);
        received += count;
        emit("downloading", null);
      }
      out.getFD().sync();
    } finally {
      conn.disconnect();
    }
    if (gen == generation && received != size)
      throw new IOException("Download stopped early. Resume to continue from where it stopped.");
  }

  private static String hash(File file) throws Exception {
    MessageDigest digest = MessageDigest.getInstance("SHA-256");
    try (InputStream in = new FileInputStream(file)) {
      byte[] buffer = new byte[65536];
      int count;
      while ((count = in.read(buffer)) != -1) digest.update(buffer, 0, count);
    }
    StringBuilder hex = new StringBuilder();
    for (byte b : digest.digest()) hex.append(String.format("%02x", b & 0xff));
    return hex.toString();
  }
}
