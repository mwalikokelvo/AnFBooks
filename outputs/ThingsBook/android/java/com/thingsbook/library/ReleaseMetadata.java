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

  private static final String[] PLATFORM_NAMES = {"android", "windows", "linux", "macos", "ios"};
  private static final Pattern[] PLATFORM_PATTERNS = {
      Pattern.compile("\\bandroid\\b"), Pattern.compile("\\b(?:windows|win32|win)\\b"),
      Pattern.compile("\\blinux\\b"), Pattern.compile("\\b(?:macos|mac os|mac|osx|os x)\\b"),
      Pattern.compile("\\b(?:ios|iphone|ipad)\\b")};
  private static final Pattern NOTE_NOISE = Pattern.compile(
      "\\b(?:uninstall\\w*|checksum\\w*|sha-?(?:1|256|512)\\w*|md5\\w*"
      + "|smartscreen|gatekeeper|notar\\w+|tarball|licen[cs]\\w*|copyright"
      + "|apk|exe|msi|dmg|pkg|appimage|deb|rpm|ipa|installer)\\b"
      + "|\\bdownload\\w*\\s+(?:the\\s+|this\\s+)?(?:update|app|apk|installer|release|file|here|below|now|from|at)\\b"
      + "|\\binstall\\w*\\s+(?:the\\s+|this\\s+)?(?:update|app|apk|over|before|after)\\b"
      + "|\\bverif\\w+\\s+(?:the\\s+)?(?:checksum|sha|signature|download|update|file|installer)\\b"
      + "|\\bextract\\w*\\s+(?:the\\s+)?(?:tarball|archive|update|file|folder)\\b"
      + "|\\.(?:apk|exe|dmg|appimage|tar\\.gz|zip|msi|pkg|deb|rpm|ipa)\\b"
      + "|\\bdownloads?\\s+(?:are|is)\\s+available\\b|\\bget\\s+(?:the\\s+)?(?:update|app)\\s+(?:from|at|here)\\b"
      + "|\\b(?:play store|app store|microsoft store|full changelog"
      + "|third-party (?:notices|licen[cs]es)|release page|release assets)\\b|^[a-f0-9]{32,}$",
      Pattern.CASE_INSENSITIVE);
  private static final Pattern HEADING_NOISE = Pattern.compile(
      "^(?:downloads?|install(?:er|ation)?|licen[cs]e|checksum\\w*|assets?|changelog|notices"
      + "|verification|signatures?)\\b"
      + "|\\b(?:download|install)\\b.*\\b(?:update|app|android|windows|linux|macos|ios|apk|exe|dmg)\\b"
      + "|\\b(?:changelog|notices)\\b", Pattern.CASE_INSENSITIVE);
  private static final Pattern WHATS_NEW = Pattern.compile(
      "\\b(?:what'?s new|what changed|highlights?|new in this (?:version|release))\\b",
      Pattern.CASE_INSENSITIVE);

  private static java.util.List<String> platformsIn(String text) {
    java.util.List<String> found = new java.util.ArrayList<>();
    for (int i = 0; i < PLATFORM_NAMES.length; i++)
      if (PLATFORM_PATTERNS[i].matcher(text).find()) found.add(PLATFORM_NAMES[i]);
    return found;
  }

  private static String cleanOf(String line) {
    return line
        .replaceAll("<!--.*?-->", "")
        .replaceAll("!\\[[^\\]]*\\](?:\\([^)]*\\)|\\[[^\\]]*\\])?", "")
        .replaceAll("\\[([^\\]]+)\\](?:\\([^)]*\\)|\\[[^\\]]*\\])", "$1")
        .replaceAll("<https?://[^>\\s]+>", "").replaceAll("https?://\\S+", "")
        .replaceAll("\\bwww\\.\\S+", "").replaceAll("\\b[\\w.+-]+@[\\w-]+\\.[\\w.]+\\b", "")
        .replaceAll("<[^>]+>", "")
        .replaceAll("^(?:>\\s?)+", "").replaceAll("^(?:[-*+•]|\\d+[.)])\\s+", "")
        .replaceAll("^\\[[ xX]\\]\\s+", "")
        .replaceAll("(\\*\\*|__|~~|`)", "")
        .replaceAll("(^|\\s)[*_]([^*_]+)[*_](?=\\s|$|[.,;:])", "$1$2")
        .replaceAll(":[a-z][a-z0-9_+-]*:", "")
        .replaceAll("(?i)&nbsp;", " ").replaceAll("(?i)&lt;", "<").replaceAll("(?i)&gt;", ">")
        .replaceAll("(?i)&quot;", "\"").replaceAll("(?i)&#39;|&apos;", "'")
        .replaceAll("(?i)&amp;", "&")
        .replaceAll("[<>]", "").replaceAll("\\s+", " ").trim();
  }

  /** What's new, brief and plain: at most 3 bullets / 240 chars, Android
   *  only. Other-platform and download/checksum/licence sections (nested
   *  headings included), markdown/HTML/links/images never reach the popup.
   *  The desktop and vendor parsers implement this same spec; shared
   *  fixtures in the tests pin all three to identical output. */
  static String briefNotes(Object raw) {
    if (!(raw instanceof String)) return "";
    final String own = "android";
    java.util.List<String[]> found = new java.util.ArrayList<>();
    java.util.List<int[]> stack = new java.util.ArrayList<>();
    boolean fenced = false;
    String htmlSkip = "";
    String[] lines = ((String) raw).replace("\r\n", "\n").replace('\r', '\n').split("\n", -1);
    for (int i = 0; i < lines.length; i++) {
      String rawLine = lines[i], line = rawLine.trim();
      if (!htmlSkip.isEmpty()) {
        if (line.toLowerCase(Locale.ROOT).contains(htmlSkip)) htmlSkip = "";
        continue;
      }
      if (line.startsWith("```") || line.startsWith("~~~")) { fenced = !fenced; continue; }
      if (fenced || line.isEmpty()) continue;
      String lowerLine = line.toLowerCase(Locale.ROOT);
      if (lowerLine.matches(".*<(?:script|style)\\b.*")) {
        if (!lowerLine.matches(".*</(?:script|style)>.*"))
          htmlSkip = lowerLine.contains("<script") ? "</script>" : "</style>";
        continue;
      }
      if (lowerLine.contains("<details") || lowerLine.contains("<summary")) {
        String summary = cleanOf(line.replaceAll("(?i).*<summary[^>]*>", "")
            .replaceAll("(?i)</summary>.*", ""));
        if (!summary.isEmpty()) {
          java.util.List<String> plats = platformsIn(summary.toLowerCase(Locale.ROOT));
          if (NOTE_NOISE.matcher(summary).find() || HEADING_NOISE.matcher(summary).find()
              || (!plats.isEmpty() && !plats.contains(own))) {
            if (!lowerLine.contains("</details>")) htmlSkip = "</details>";
            continue;
          }
          pushHeading(stack, 2, summary, own);
        }
        continue;
      }
      String unquoted = line.replaceAll("^(?:>\\s?)+", "");
      Matcher htmlHeading = Pattern.compile("(?i)^<h([1-6])\\b[^>]*>(.*?)(?:</h\\1>)?\\s*$")
          .matcher(unquoted);
      if (htmlHeading.matches()) {
        pushHeading(stack, Integer.parseInt(htmlHeading.group(1)), htmlHeading.group(2), own);
        continue;
      }
      Matcher atx = Pattern.compile("^(#{1,6})\\s*(.+?)\\s*#*$").matcher(unquoted);
      if (unquoted.matches("#{1,6}(?:\\s|[^#\\s]).*") && atx.matches()) {
        pushHeading(stack, atx.group(1).length(), atx.group(2), own);
        continue;
      }
      String next = i + 1 < lines.length ? lines[i + 1].trim() : "";
      if (next.matches("(?:=+|-+)") && !line.contains("|") && !line.matches("(?:[-*+•]|\\d+[.)])\\s.*")) {
        pushHeading(stack, next.startsWith("=") ? 1 : 2, line, own);
        i++;
        continue;
      }
      // List labels scope like headings, colon inside bold included:
      // '- **Windows:**', '- **Downloads:**', joint '- Windows and Android:'.
      Matcher label = Pattern.compile("^(?:\\*\\*|__)(.+?)(?:\\*\\*|__):?$").matcher(line);
      boolean boldLabel = label.matches();
      if (!boldLabel) label = Pattern.compile("^([A-Za-z][A-Za-z' ]{1,38}):$").matcher(line);
      if (!boldLabel && !label.matches() && line.matches(
          "(?i)(?:android|windows|linux|macos|mac|ios|downloads?|install|licen[cs]e|what'?s new|changes|fixes)"
          + "|(?i)(?:>\\s?)*(?:[-*+•]|\\d+[.)])\\s+(?:\\*\\*|__)?(?:for\\s+)?(?:\\*\\*|__)?(?:(?:android|windows|linux|macos|mac os|mac|osx|os x|ios|iphone|ipad)(?:\\s*(?:,|&|/|\\band\\b)\\s*(?:android|windows|linux|macos|mac os|mac|osx|os x|ios|iphone|ipad))*(?:\\s+(?:only|users?))?|downloads?|licen[cs]es?|checksums?)(?:(?::(?:\\*\\*|__))|(?:(?:\\*\\*|__)?:?))"
          + "|(?i)(?:for\\s+)?(?:android|windows|linux|macos|mac|ios)(?:\\s+(?:only|download|install|users?))?"
          + "|(?i)(?:downloads?|install(?:ation)?|licen[cs]es?|checksums?)(?:\\s+(?:instructions|information|details|notes|page|links?))?"
          // Bare multiword heading: every word whitelisted (max 5), so
          // plain notes are never eaten; list items cannot match.
          + "|(?i)(?:downloads?|installs?|installation|checksums?|sha-?256(?:sums)?|licen[cs]e|assets|windows|android|linux|macos|mac|ios|instructions?|verification|notes?|only|for|changes|fixes|what'?s|new|updates?|guide|steps?|and)(?:\\s+(?:downloads?|installs?|installation|checksums?|sha-?256(?:sums)?|licen[cs]e|assets|windows|android|linux|macos|mac|ios|instructions?|verification|notes?|only|for|changes|fixes|what'?s|new|updates?|guide|steps?|and)){0,4}"))
        label = Pattern.compile("^(.+)$").matcher(line);
      if (boldLabel || label.matches()) {
        String text = cleanOf(label.group(1));
        java.util.List<String> plats = platformsIn(text.toLowerCase(Locale.ROOT));
        if (boldLabel || !plats.isEmpty() || NOTE_NOISE.matcher(text).find()
            || HEADING_NOISE.matcher(text).find() || WHATS_NEW.matcher(text).find()) {
          pushHeading(stack, 2, text, own);
          continue;
        }
      }
      if (line.matches("(?:-{3,}|\\*{3,}|_{3,})") || line.matches("\\[[^\\]]+\\]:\\s*\\S+.*")) continue;
      if (line.contains("|") && (line.startsWith("|") || line.endsWith("|")
          || line.split("\\|", -1).length > 2 || line.matches("[\\s|:-]+"))) continue;
      if (rawLine.matches("^(?:\\t| {4,}).*") && !line.matches("(?:[-*+•]|\\d+[.)])\\s.*")) continue;
      boolean keep = true, whats = false, ownSection = false;
      for (int[] section : stack) { if (section[1] == 0) keep = false; if (section[2] == 1) whats = true; if (section.length > 3 && section[3] == 1) ownSection = true; }
      if (!keep) continue;
      boolean bullet = line.matches("(?:>\\s?)*(?:[-*+•]|\\d+[.)])\\s+.*");
      String clean = cleanOf(line);
      if (clean.length() < 3 || !clean.matches(".*[a-zA-Z].*")
          || NOTE_NOISE.matcher(clean).find()) continue;
      if (clean.matches("(?i)(?:what'?s new|what changed|highlights?|changes|features|fixes|improvements)")) continue;
      if (clean.matches("(?i)anf books v?\\d+\\.\\d+\\.\\d+\\.?")) continue;
      java.util.List<String> plats = platformsIn(clean.toLowerCase(Locale.ROOT));
      if (!plats.isEmpty() && !plats.contains(own)) continue;
      String text = clean.replaceAll("(?i)^(?:" + own + "|mac os|win32):\\s+", "");
      boolean duplicate = false;
      for (String[] item : found) if (item[0].equals(text)) duplicate = true;
      if (!duplicate) found.add(new String[]{text, bullet ? "1" : "0", whats ? "1" : "0",
          (plats.contains(own) || ownSection) ? "1" : "0"});
    }
    boolean anyWhats = false, anyBullet = false;
    for (String[] item : found) if (item[2].equals("1")) anyWhats = true;
    java.util.List<String[]> pool = new java.util.ArrayList<>();
    for (String[] item : found) if (!anyWhats || item[2].equals("1")) pool.add(item);
    for (String[] item : pool) if (item[1].equals("1")) anyBullet = true;
    java.util.List<String[]> ordered = new java.util.ArrayList<>();
    for (String[] item : pool) if (item.length > 3 && item[3].equals("1")) ordered.add(item);
    for (String[] item : pool) if (item.length <= 3 || item[3].equals("0")) ordered.add(item);
    pool = ordered;
    StringBuilder out = new StringBuilder();
    int kept = 0;
    for (String[] item : pool) {
      if (anyBullet && item[1].equals("0")) continue;
      String text = item[0];
      if (text.length() > 90) {
        int cut = 89;
        if (Character.isHighSurrogate(text.charAt(cut - 1))) cut--;
        text = text.substring(0, cut).trim() + "…";
      }
      if (out.length() + (kept > 0 ? 1 : 0) + text.length() > 240) continue;
      if (kept > 0) out.append('\n');
      out.append(text);
      if (++kept >= 3) break;
    }
    return out.toString();
  }

  private static void pushHeading(java.util.List<int[]> stack, int level, String text, String own) {
    String head = cleanOf(text).toLowerCase(Locale.ROOT);
    java.util.List<String> plats = platformsIn(head);
    boolean keep = !NOTE_NOISE.matcher(head).find() && !HEADING_NOISE.matcher(head).find()
        && (plats.isEmpty() || plats.contains(own));
    while (!stack.isEmpty() && stack.get(stack.size() - 1)[0] >= level)
      stack.remove(stack.size() - 1);
    stack.add(new int[]{level, keep ? 1 : 0, WHATS_NEW.matcher(head).find() ? 1 : 0,
        plats.contains(own) ? 1 : 0});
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
