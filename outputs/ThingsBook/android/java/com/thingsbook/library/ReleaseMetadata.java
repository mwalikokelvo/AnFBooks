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
      + "|\\bdownload\\w*\\s+(?:the\\s+|this\\s+)?(?:update|app|apk|installer|release|file)"
      + "(?:\\s+(?:from|here|below|now)\\b|\\s*[.!:]?\\s*$)"
      + "|\\bdownload\\w*\\s+(?:here|below|now|from|at)\\b"
      + "|\\binstall\\w*\\s+(?:the\\s+|this\\s+)?(?:update|app|apk|over|before|after)\\b"
      + "|\\bverif\\w+\\s+(?:the\\s+)?(?:checksum|sha|signature|download|update|file|installer)\\b"
      + "|\\bextract\\w*\\s+(?:the\\s+)?(?:tarball|archive|update|file|folder)\\b"
      + "|\\.(?:apk|exe|dmg|appimage|tar\\.gz|zip|msi|pkg|deb|rpm|ipa)\\b"
      + "|\\bdownloads?\\s+(?:are|is)\\s+available\\b|\\bget\\s+(?:the\\s+)?(?:update|app)\\s+(?:from|at|here)\\b"
      + "|\\b(?:play store|app store|microsoft store|full changelog"
      + "|third-party (?:notices|licen[cs]es)|release page|release assets)\\b|^[a-f0-9]{32,}$",
      Pattern.CASE_INSENSITIVE);
  private static final Pattern HEADING_NOISE = Pattern.compile(
      "^(?:downloads?|install(?:er|ation|ing)?|licen[cs]es?|checksums?|sha-?(?:1|256|512)\\w*|assets?|changelog|notices"
      + "|verification|signatures?)\\b"
      + "|\\b(?:download|install)\\b.*\\b(?:update|app|android|windows|linux|macos|ios|apk|exe|dmg)\\b"
      + "|\\b(?:changelog|notices)\\b", Pattern.CASE_INSENSITIVE);
  private static final Pattern WHATS_NEW = Pattern.compile(
      "\\b(?:what'?s new|what changed|highlights?|new in this (?:version|release))\\b",
      Pattern.CASE_INSENSITIVE);
  // Section labels in every written form: platform labels (joint, app/only/
  // version/users/download suffixes, for-prefixes, aliases), download/
  // checksum/licence labels and what's-new labels, plain or as list items.
  private static final String PLAT =
      "(?:android|windows|win32|win|linux|macos|mac os|mac|osx|os x|ios|iphone|ipad)";
  private static final String PLATS =
      PLAT + "(?:\\s*(?:,|&|/)\\s*" + PLAT + "|\\s+and\\s+" + PLAT + ")*";
  private static final String PLAT_LABEL = "(?:(?:only\\s+for|for)\\s+)?" + PLATS
      + "(?:\\s+(?:only|users?|app|version|updates?|notes?|downloads?|install(?:ing|ation)?|instructions?|guide|steps?|\\d+(?:\\.\\d+)*))*"
      + "|(?:app|version|updates?|notes?|downloads?|install(?:ing|ation)?)"
      + "(?:\\s+(?:app|version|updates?|notes?|instructions?|guide))*\\s+for\\s+" + PLATS
      + "(?:\\s+(?:only|users?))*";
  private static final String NOISE_CORE =
      "(?:downloads?|install(?:ing|ation|er)?|licen[cs]es?|checksums?|sha-?(?:1|256|512)\\w*|assets?|changelog|verification|signatures?|notices?)";
  private static final String NOISE_LABEL = NOISE_CORE
      + "(?:\\s+(?:instructions?|information|details|notes?|page|links?|guide|steps?))?"
      + "(?:\\s+(?:and|&)\\s+" + NOISE_CORE
      + "(?:\\s+(?:instructions?|information|details|notes?|page|links?|guide|steps?))?)?";
  private static final String SECTION_LABEL =
      "(?:what'?s new|what changed|highlights?|changes|features|fixes|improvements"
      + "|version\\s+v?\\d+(?:\\.\\d+)+|v?\\d+\\.\\d+(?:\\.\\d+)*)";
  private static final Pattern CORE_LABEL = Pattern.compile(
      "^(?:" + PLAT_LABEL + "|" + NOISE_LABEL + "|" + SECTION_LABEL + "):?$",
      Pattern.CASE_INSENSITIVE);
  private static final Pattern NOISE_LABEL_RE = Pattern.compile(
      "^(?:" + NOISE_LABEL + "):?$", Pattern.CASE_INSENSITIVE);
  // 'Download and install' as a list item is a feature note (pinned
  // fixture), never a section label; plain it scopes structured content.
  private static final Pattern COMBO_PAIR = Pattern.compile(
      "^(?:downloads?\\s+(?:and|&)\\s+install(?:ing|ation)?"
      + "|install(?:ing|ation)?\\s+(?:and|&)\\s+downloads?):?$",
      Pattern.CASE_INSENSITIVE);
  private static final Pattern WHITELIST_WORD = Pattern.compile(
      "^(?:downloads?|installs?|installation|installing|checksums?|sha-?256(?:sums)?"
      + "|licen[cs]e|assets|windows|android|linux|macos|mac|ios|instructions?"
      + "|verification|notes?|only|for|changes|fixes|features|improvements"
      + "|highlights?|what'?s|new|updates?|guide|steps?|and)$");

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


  // A plain label line that could itself be a brief note (the native brief
  // is plain lines, reparsed for the popup) must not scope the notes after
  // it: it is a heading only when structured section content follows.
  // Platform/section core labels can never be brief notes, and
  // other-platform lines can never be this platform's brief notes, so
  // those always scope. A plain download/install core label can be a
  // brief note when only plain lines follow (structuredAhead still
  // scopes it over bullets/headings). Marked labels are never brief.
  private static boolean possibleBrief(String text, String own) {
    java.util.List<String> plats = platformsIn(text.toLowerCase(Locale.ROOT));
    return (!CORE_LABEL.matcher(text).matches() || COMBO_PAIR.matcher(text).matches()
            || NOISE_LABEL_RE.matcher(text).matches())
        && !NOTE_NOISE.matcher(text).find()
        && (plats.isEmpty() || plats.contains(own))
        && !text.matches("(?i)anf books v?\\d+\\.\\d+\\.\\d+\\.?");
  }

  // {text, marked, gate} or null when the line is not a label at all.
  private static String[] labelOf(String line) {
    Matcher bold = Pattern.compile("^(?:\\*\\*|__)(.+?)(?:\\*\\*|__):?$").matcher(line);
    if (bold.matches()) return new String[]{cleanOf(bold.group(1)), "1", "1"};
    String stripped = line.replaceAll("(\\*\\*|__)", "");
    // Label detection on cleaned text: single-asterisk/code emphasis
    // ("- *Installing*", "- `Installing`") must not defeat the label
    // that cleanOf would otherwise turn into a brief note. List form
    // and any markup around a bare core label are marked; a bare
    // plain core label stays unmarked (possibleBrief decides).
    String cleaned = cleanOf(line);
    if (CORE_LABEL.matcher(cleaned).matches()) {
      boolean list = line.matches("(?:>\\s?)*(?:[-*+\u2022]|\\d+[.)])\\s+.*");
      if (COMBO_PAIR.matcher(cleaned).matches())
        return list ? null : new String[]{cleaned, "0", "1"};
      return new String[]{cleaned, (list || !cleaned.equals(line)) ? "1" : "0", "1"};
    }
    // Generic colon descriptors ("Details:", "- Details:", "- `Details:`")
    // scope like core labels; a bare plain one is still possibleBrief,
    // so a flattened brief line ending in a colon survives reparse.
    Matcher generic = Pattern.compile("^([A-Za-z][A-Za-z' ]{1,38}):$").matcher(cleaned);
    if (generic.matches() && generic.group(1).split("\\s+").length <= 4) {
      boolean list = line.matches("(?:>\\s?)*(?:[-*+\u2022]|\\d+[.)])\\s+.*");
      return new String[]{cleanOf(generic.group(1)),
          (list || !cleaned.equals(line)) ? "1" : "0", "1"};
    }
    Matcher colon = Pattern.compile("^([A-Za-z][A-Za-z' ]{1,38}):$").matcher(stripped);
    boolean colonLabel = colon.matches();
    boolean white = !stripped.matches("(?:[-*+\u2022]|\\d+[.)])\\s.*")
        && stripped.split("\\s+").length <= 5 && !stripped.matches(".*[.!]")
        && java.util.Arrays.stream(stripped.toLowerCase(Locale.ROOT).split("\\s+"))
            .allMatch(word -> WHITELIST_WORD.matcher(word).matches());
    if (!colonLabel && !white) return null;
    String text = cleanOf(colonLabel ? colon.group(1) : stripped);
    boolean gate = !platformsIn(text.toLowerCase(Locale.ROOT)).isEmpty()
        || NOTE_NOISE.matcher(text).find() || HEADING_NOISE.matcher(text).find()
        || WHATS_NEW.matcher(text).find();
    return new String[]{text, "0", gate ? "1" : "0"};
  }

  private static boolean structuredAhead(String[] lines, int start, String own) {
    for (int j = start + 1; j < lines.length; j++) {
      String t = lines[j].trim();
      if (t.isEmpty()) continue;
      String unq = t.replaceAll("^(?:>\\s?)+", "");
      String next = j + 1 < lines.length ? lines[j + 1].trim() : "";
      if (t.startsWith("```") || t.startsWith("~~~")
          || unq.matches("#{1,6}(?:\\s|[^#\\s]).*")
          || unq.matches("(?i)<h[1-6]\\b.*")
          || t.toLowerCase(Locale.ROOT).matches(".*<(?:details|summary|script|style)\\b.*")
          || t.matches("(?:-{3,}|\\*{3,}|_{3,})")
          || t.matches("\\[[^\\]]+\\]:\\s*\\S+.*")
          || (t.contains("|") && (t.startsWith("|") || t.endsWith("|")
              || t.split("\\|", -1).length > 2))
          || lines[j].matches("^(?:\\t| {4,}).*")
          || next.matches("(?:=+|-+)")) return true;
      if (t.matches("(?:>\\s?)*(?:[-*+\u2022]|\\d+[.)])\\s+.*")) return true;
      String[] info = labelOf(t);
      if (info != null && (info[1].equals("1") || !possibleBrief(info[0], own))) return true;
      if (info == null) return false;
    }
    return false;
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
    boolean structured = false;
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
          structured = true;
          pushLabel(stack, summary, own, indentOf(rawLine), true);
        }
        continue;
      }
      String unquoted = line.replaceAll("^(?:>\\s?)+", "");
      Matcher htmlHeading = Pattern.compile("(?i)^<h([1-6])\\b[^>]*>(.*?)(?:</h\\1>)?\\s*$")
          .matcher(unquoted);
      if (htmlHeading.matches()) {
        structured = true;
        pushHeading(stack, Integer.parseInt(htmlHeading.group(1)), htmlHeading.group(2), own);
        continue;
      }
      Matcher atx = Pattern.compile("^(#{1,6})\\s*(.+?)\\s*#*$").matcher(unquoted);
      if (unquoted.matches("#{1,6}(?:\\s|[^#\\s]).*") && atx.matches()) {
        structured = true;
        pushHeading(stack, atx.group(1).length(), atx.group(2), own);
        continue;
      }
      String next = i + 1 < lines.length ? lines[i + 1].trim() : "";
      if (next.matches("(?:=+|-+)") && !line.contains("|") && !line.matches("(?:[-*+•]|\\d+[.)])\\s.*")) {
        structured = true;
        pushHeading(stack, next.startsWith("=") ? 1 : 2, line, own);
        i++;
        continue;
      }
      // Labels scope like headings (colon inside bold, joint and app/only/
      // version forms included); a plain possible-brief note scopes only
      // when structured section content follows it (see possibleBrief).
      // A label is subordinate to the enclosing heading (pushLabel), so
      // it inherits that scope instead of popping it.
      String[] label = labelOf(line);
      if (label != null && label[2].equals("1")
          && (label[1].equals("1") || !possibleBrief(label[0], own)
              || structuredAhead(lines, i, own))) {
        structured = true;
        pushLabel(stack, label[0], own, indentOf(rawLine), false);
        continue;
      }
      if (line.matches("(?:-{3,}|\\*{3,}|_{3,})") || line.matches("\\[[^\\]]+\\]:\\s*\\S+.*")) continue;
      if (line.contains("|") && (line.startsWith("|") || line.endsWith("|")
          || line.split("\\|", -1).length > 2 || line.matches("[\\s|:-]+"))) continue;
      if (rawLine.matches("^(?:\\t| {4,}).*") && !line.matches("(?:[-*+•]|\\d+[.)])\\s.*")) continue;
      boolean bullet = line.matches("(?:>\\s?)*(?:[-*+•]|\\d+[.)])\\s+.*");
      if (bullet) structured = true;
      boolean keep = true, whats = false, ownSection = false;
      for (int[] section : stack) { if (section[1] == 0) keep = false; if (section[2] == 1) whats = true; if (section.length > 3 && section[3] == 1) ownSection = true; }
      if (!keep) continue;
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
    // Own-platform first whenever the notes are heading/label/list
    // structured, plain prose included; a flattened brief (plain lines
    // only, reparsed for the popup) keeps its written order.
    if (structured) {
      java.util.List<String[]> ordered = new java.util.ArrayList<>();
      for (String[] item : pool) if (item.length > 3 && item[3].equals("1")) ordered.add(item);
      for (String[] item : pool) if (item.length <= 3 || item[3].equals("0")) ordered.add(item);
      pool = ordered;
    }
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

  // Stack entry: {level, keep, whats, own, label, indent, platMask, noise}.
  private static void pushHeading(java.util.List<int[]> stack, int level, String text, String own) {
    push(stack, level, text, own, false, 0);
  }

  // A section label is subordinate to the enclosing real heading: it
  // pushes one level deeper, so it inherits that heading's keep/whats/
  // own scope instead of popping it (a generic label under a Windows
  // or Downloads heading must not resurrect its bullets). Sibling
  // labels at that tier replace each other; an indented label nests
  // under the nearest shallower label and inherits it too. The one
  // switch: an unindented own-platform label under an other-platform
  // heading starts this platform's section at the heading's level.
  private static void pushLabel(java.util.List<int[]> stack, String text, String own,
      int indent, boolean summary) {
    String head = cleanOf(text).toLowerCase(Locale.ROOT);
    java.util.List<String> plats = platformsIn(head);
    int hi = -1;
    for (int i = 0; i < stack.size(); i++) if (stack.get(i)[4] == 0) hi = i;
    int[] enclosing = hi >= 0 ? stack.get(hi) : null;
    int level = -1;
    if (indent > 0) {
      for (int i = stack.size() - 1; i > hi && level < 0; i--)
        if (stack.get(i)[5] == indent) level = stack.get(i)[0];
      for (int i = stack.size() - 1; i > hi && level < 0; i--)
        if (stack.get(i)[5] < indent) level = stack.get(i)[0] + 1;
    }
    if (level < 0 && !summary && indent == 0 && enclosing != null
        && plats.contains(own) && enclosing[6] != 0
        && (enclosing[6] & platBit(own)) == 0
        && enclosing[7] == 0 && enclosing[2] == 0) level = enclosing[0];
    if (level < 0) level = enclosing != null ? enclosing[0] + 1 : 2;
    push(stack, level, text, own, true, indent);
  }

  private static int platBit(String name) {
    for (int i = 0; i < PLATFORM_NAMES.length; i++)
      if (PLATFORM_NAMES[i].equals(name)) return 1 << i;
    return 0;
  }

  private static int indentOf(String raw) {
    int width = 0;
    for (int i = 0; i < raw.length() && (raw.charAt(i) == ' ' || raw.charAt(i) == '\t'); i++)
      width = raw.charAt(i) == '\t' ? width + 4 - width % 4 : width + 1;
    return width;
  }

  private static void push(java.util.List<int[]> stack, int level, String text, String own,
      boolean label, int indent) {
    String head = cleanOf(text).toLowerCase(Locale.ROOT);
    java.util.List<String> plats = platformsIn(head);
    boolean noise = NOTE_NOISE.matcher(head).find() || HEADING_NOISE.matcher(head).find();
    boolean keep = !noise && (plats.isEmpty() || plats.contains(own));
    int mask = 0;
    for (String plat : plats) mask |= platBit(plat);
    while (!stack.isEmpty() && stack.get(stack.size() - 1)[0] >= level)
      stack.remove(stack.size() - 1);
    stack.add(new int[]{level, keep ? 1 : 0, WHATS_NEW.matcher(head).find() ? 1 : 0,
        plats.contains(own) ? 1 : 0, label ? 1 : 0, indent, mask, noise ? 1 : 0});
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
