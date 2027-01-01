package com.thingsbook.library;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.CookieHandler;
import java.net.HttpURLConnection;
import java.net.Proxy;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Public release metadata only, with no dependency on the renderer's network session. */
final class ReleaseMetadata {
  static final String PAGE = "https://appassets.androidplatform.net/";
  static final String ACTION = PAGE + "update-metadata";
  static final String ENDPOINT = "https://api.github.com/repos/mwalikokelvo/AnFBooks/releases/latest";
  static final int MAX_BYTES = 128 * 1024;
  private static final int DEADLINE_MS = 5000;
  private static final Pattern TAG = Pattern.compile("v?((?:0|[1-9]\\d{0,5})\\.(?:0|[1-9]\\d{0,5})\\.(?:0|[1-9]\\d{0,5}))");
  private static final ScheduledExecutorService CLOCK = Executors.newSingleThreadScheduledExecutor(task -> {
    Thread thread = new Thread(task, "release-check-timeout");
    thread.setDaemon(true);
    return thread;
  });

  private ReleaseMetadata() {}

  static boolean isLibrary(String url) {
    if (url == null) return false;
    String document = url.split("#", 2)[0]; // Shelf anchor links do not change the caller document.
    return PAGE.equals(document) || (PAGE + "index.html").equals(document);
  }

  static boolean allows(String page, String dest, String method, boolean mainFrame, boolean gesture) {
    return isLibrary(page) && ACTION.equals(dest) && "GET".equals(method) && mainFrame && gesture;
  }

  static String stableVersion(Object draft, Object prerelease, Object tag) {
    if (!Boolean.FALSE.equals(draft) || !Boolean.FALSE.equals(prerelease) || !(tag instanceof String)) return null;
    Matcher match = TAG.matcher((String)tag);
    return match.matches() ? match.group(1) : null;
  }

  /** What's new, brief and plain: at most 3 short bullets, Android first.
   *  Markdown walls, other platforms' sections and download/checksum
   *  lines never reach the popup; marks are stripped, text only.
   *  Same rules as the desktop and vendor parsers. */
  static String briefNotes(Object raw) {
    if (!(raw instanceof String)) return "";
    String[] platforms = {"android", "windows", "linux", "macos", "mac", "ios"};
    java.util.List<String> ownNotes = new java.util.ArrayList<>();
    java.util.List<String> genericNotes = new java.util.ArrayList<>();
    java.util.Set<String> section = null; // null generic, empty = skip
    boolean fenced = false;
    for (String line0 : ((String)raw).replace("\r\n", "\n").split("\n")) {
      String line = line0.trim();
      if (line.startsWith("```")) { fenced = !fenced; continue; }
      if (fenced || line.isEmpty() || line.startsWith("|")) continue;
      String heading = null;
      java.util.regex.Matcher hm =
          java.util.regex.Pattern.compile("#{1,6}\\s+(.*)").matcher(line);
      if (hm.matches()) heading = hm.group(1);
      else if (line.matches("[^:]{1,40}:")) heading = line.substring(0, line.length() - 1);
      if (heading != null) {
        String head = heading.toLowerCase(Locale.ROOT);
        java.util.Set<String> named = new java.util.HashSet<>();
        for (String p : platforms)
          if (head.matches(".*\\b" + p + "\\b.*"))
            named.add(p.equals("mac") ? "macos" : p);
        section = head.matches(".*\\b(download|install|checksum|sha|verify|assets)\\b.*")
            ? new java.util.HashSet<>() : named.isEmpty() ? null : named;
        continue;
      }
      if (section != null && section.isEmpty()) continue;
      boolean inOwn = section != null && section.contains("android");
      if (section != null && !inOwn) continue;
      String clean = line
          .replaceAll("!\\[[^\\]]*\\]\\([^)]*\\)", "")
          .replaceAll("\\[([^\\]]+)\\]\\([^)]*\\)", "$1")
          .replaceAll("\\[([^\\]]+)\\]\\[[^\\]]*\\]", "$1")
          .replaceAll("https?://\\S+", "")
          .replaceAll("<[^>]+>", "")
          .replace("&amp;", "&").replace("&quot;", "\"")
          .replace("&#39;", "'").replace("&apos;", "'")
          .replaceAll("^>\\s?", "")
          .replaceAll("^(?:[-*•]|\\d+[.)])\\s+", "")
          .replaceAll("(\\*\\*|__|~~|`)", "")
          .replaceAll("\\s+", " ")
          .trim();
      String lower = clean.toLowerCase(Locale.ROOT);
      if (clean.isEmpty() || lower.matches(
          ".*(\\bsha-?256\\b|\\bchecksum\\b|do not uninstall|smartscreen|"
          + "full changelog|\\.(apk|exe|dmg|appimage|tar\\.gz|zip|msi)\\b).*")
          || lower.matches(
          "^(download|install|uninstall|verify|extract|run|open)\\b[^.]*"
          + "\\b(file|installer|app|update|folder|image)\\b.*")) continue;
      boolean lineOwn = inOwn;
      java.util.regex.Matcher lm =
          java.util.regex.Pattern.compile("^([a-z]+):\\s+(.+)$",
              java.util.regex.Pattern.CASE_INSENSITIVE).matcher(clean);
      boolean labelled = false;
      if (lm.matches()) {
        for (String p : platforms)
          if (p.equals(lm.group(1).toLowerCase(Locale.ROOT))) labelled = true;
      }
      if (labelled) {
        if (!lm.group(1).equalsIgnoreCase("android")) continue;
        clean = lm.group(2).trim();
        lineOwn = true;
      } else {
        java.util.Set<String> named = new java.util.HashSet<>();
        for (String p : platforms)
          if (lower.matches(".*\\b" + p + "\\b.*"))
            named.add(p.equals("mac") ? "macos" : p);
        if (!named.isEmpty() && !named.contains("android")) continue;
        if (named.contains("android")) lineOwn = true;
      }
      if (clean.length() > 90) clean = clean.substring(0, 89).trim() + "…";
      (lineOwn ? ownNotes : genericNotes).add(clean);
    }
    StringBuilder out = new StringBuilder();
    int kept = 0;
    java.util.List<String> all = new java.util.ArrayList<>(ownNotes);
    all.addAll(genericNotes);
    for (String note : all) {
      if (out.length() + note.length() > 240) break;
      if (out.length() > 0) out.append('\n');
      out.append(note);
      if (++kept >= 3) break;
    }
    return out.toString();
  }

  interface Transport { HttpURLConnection connect(URL url) throws IOException; }

  static String fetch() {
    // The WebView's cookies are separate. Refuse an installed process-wide HTTP cookie jar.
    if (CookieHandler.getDefault() != null) return null;
    return fetch(url -> (HttpURLConnection)url.openConnection(Proxy.NO_PROXY));
  }

  static String fetch(Transport transport) {
    return fetch(transport, DEADLINE_MS);
  }

  static String fetch(Transport transport, int deadlineMs) {
    HttpURLConnection conn = null;
    ScheduledFuture<?> watchdog = null;
    final long expires = System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(deadlineMs);
    try {
      conn = transport.connect(new URL(ENDPOINT));
      final HttpURLConnection active = conn;
      watchdog = CLOCK.schedule(active::disconnect, deadlineMs, TimeUnit.MILLISECONDS);
      conn.setInstanceFollowRedirects(false);
      conn.setUseCaches(false);
      conn.setConnectTimeout(Math.min(2500, deadlineMs));
      conn.setReadTimeout(Math.min(2500, deadlineMs));
      conn.setRequestMethod("GET");
      conn.setRequestProperty("Accept", "application/vnd.github+json");
      conn.setRequestProperty("User-Agent", "AnF-Books");
      conn.setRequestProperty("Accept-Encoding", "identity");
      conn.setRequestProperty("Cache-Control", "no-store");
      if (conn.getResponseCode() != 200 || conn.getContentLengthLong() > MAX_BYTES) return null;
      final String encoding = conn.getContentEncoding(), contentType = conn.getContentType();
      if (encoding != null && !"identity".equalsIgnoreCase(encoding)) return null;
      if (contentType == null) return null;
      final String mime = contentType.split(";", 2)[0].trim().toLowerCase(Locale.ROOT);
      if (!"application/json".equals(mime) && !"application/vnd.github+json".equals(mime)) return null;
      try (InputStream in = conn.getInputStream()) {
        ByteArrayOutputStream data = new ByteArrayOutputStream();
        byte[] chunk = new byte[4096];
        while (System.nanoTime() < expires) {
          int count = in.read(chunk);
          if (System.nanoTime() >= expires || data.size() + count > MAX_BYTES) return null;
          if (count == -1) return StandardCharsets.UTF_8.newDecoder().decode(java.nio.ByteBuffer.wrap(data.toByteArray())).toString();
          data.write(chunk, 0, count);
        }
      }
    } catch (IOException | RuntimeException ignored) {
      // Offline, rate limits and malformed responses are failures, never “up to date”.
    } finally {
      if (watchdog != null) watchdog.cancel(false);
      if (conn != null) conn.disconnect();
    }
    return null;
  }
}
