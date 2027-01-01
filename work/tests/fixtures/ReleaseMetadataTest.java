package com.thingsbook.library;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

public final class ReleaseMetadataTest {
  private static final String BODY = "{\"tag_name\":\"v1.20.0\",\"draft\":false,\"prerelease\":false}";
  static class Fake extends HttpURLConnection {
    final int code;
    final byte[] body;
    int closes, reads;
    long length = -1;
    String type = "application/json; charset=utf-8", encoding;
    Fake(URL url, int code, byte[] body) { super(url); this.code=code; this.body=body; }
    public void disconnect() { closes++; }
    public boolean usingProxy() { return false; }
    public void connect() {}
    public int getResponseCode() {
      equal(url.toString(), "https://api.github.com/repos/mwalikokelvo/AnFBooks/releases/latest");
      equal(getRequestMethod(), "GET");
      equal(getInstanceFollowRedirects(), false);
      equal(getUseCaches(), false);
      equal(getRequestProperty("Cookie"), null);
      equal(getRequestProperty("Authorization"), null);
      equal(getRequestProperty("Accept-Encoding"), "identity");
      if (getConnectTimeout() <= 0 || getReadTimeout() <= 0) throw new AssertionError("socket bounds");
      return code;
    }
    public long getContentLengthLong() { return length; }
    public String getContentEncoding() { return encoding; }
    public String getContentType() { return type; }
    public InputStream getInputStream() { reads++; return new ByteArrayInputStream(body); }
  }
  static void equal(Object actual, Object expected) {
    if (!java.util.Objects.equals(actual,expected)) throw new AssertionError(actual+" != "+expected);
  }
  static Fake fake(int code, byte[] data) throws Exception { return new Fake(new URL(ReleaseMetadata.ENDPOINT),code,data); }

  public static void main(String[] args) throws Exception {
    byte[] bytes=BODY.getBytes(StandardCharsets.UTF_8);
    Fake ok=fake(200,bytes);
    equal(ReleaseMetadata.fetch(url -> ok),BODY);
    equal(ok.closes,1);
    equal(ok.reads,1);
    for (int code : new int[]{302,404,429}) {
      Fake blocked=fake(code,bytes);
      equal(ReleaseMetadata.fetch(url -> blocked),null);
      equal(blocked.reads,0);
      equal(blocked.closes,1);
    }
    Fake large=fake(200,new byte[ReleaseMetadata.MAX_BYTES+1]);
    equal(ReleaseMetadata.fetch(url -> large),null);
    Fake length=fake(200,bytes); length.length=ReleaseMetadata.MAX_BYTES+1;
    equal(ReleaseMetadata.fetch(url -> length),null); equal(length.reads,0);
    Fake invalidUtf8=fake(200,new byte[]{(byte)0xff});
    equal(ReleaseMetadata.fetch(url -> invalidUtf8),null);
    Fake html=fake(200,bytes); html.type="text/html";
    equal(ReleaseMetadata.fetch(url -> html),null); equal(html.reads,0);
    Fake zipped=fake(200,bytes); zipped.encoding="gzip";
    equal(ReleaseMetadata.fetch(url -> zipped),null); equal(zipped.reads,0);
    equal(ReleaseMetadata.fetch(url -> {throw new IOException("offline");}),null);
    final boolean[] interrupted = {false};
    Fake hanging=new Fake(new URL(ReleaseMetadata.ENDPOINT),200,bytes) {
      @Override public synchronized int getResponseCode() {
        try { if (!interrupted[0]) wait(1500); } catch (InterruptedException ignored) {}
        return 200;
      }
      @Override public synchronized void disconnect() { interrupted[0]=true; notifyAll(); }
    };
    long started=System.nanoTime();
    equal(ReleaseMetadata.fetch(url -> hanging,50),null);
    if (!interrupted[0] || System.nanoTime()-started>1_250_000_000L) throw new AssertionError("wall-clock deadline");
    equal(ReleaseMetadata.stableVersion(false,false,"v1.20.0"),"1.20.0");
    equal(ReleaseMetadata.stableVersion(null,false,"1.20.0"),null);
    equal(ReleaseMetadata.stableVersion(true,false,"1.20.0"),null);
    equal(ReleaseMetadata.stableVersion(false,true,"1.20.0"),null);
    equal(ReleaseMetadata.stableVersion(false,false,"1.20.0\n"),null);
    equal(ReleaseMetadata.stableVersion(false,false,"1.20.0-private"),null);

    final String page=ReleaseMetadata.PAGE, action=ReleaseMetadata.ACTION;
    equal(ReleaseMetadata.allows(page,action,"GET",true,true),true);
    equal(ReleaseMetadata.allows(page+"index.html#shelf",action,"GET",true,true),true);
    equal(ReleaseMetadata.allows(page+"?page=other#shelf",action,"GET",true,true),false);
    equal(ReleaseMetadata.allows(page,action+"#shelf","GET",true,true),false);
    equal(ReleaseMetadata.allows(page,action,"GET",true,false),false);
    equal(ReleaseMetadata.allows(page,action,"GET",false,true),false);
    equal(ReleaseMetadata.allows(page,action,"POST",true,true),false);
    equal(ReleaseMetadata.allows(page,action+"?x=1","GET",true,true),false);
    equal(ReleaseMetadata.allows(page+"vendor/document.html",action,"GET",true,true),false);
    equal(ReleaseMetadata.allows("https://example.invalid/",action,"GET",true,true),false);
    // What's-new fixtures shared with the vendor/desktop parser tests:
    // all three parsers must produce identical Android output.
    equal(ReleaseMetadata.briefNotes(
        "## Download\n- Android: install the APK\n## What changed\n- Faster playback resume\n"
        + "- **Clearer** update dialog\nSHA256SUMS below\n- Fixed highlight jump\n- A fourth change"),
        "Faster playback resume\nClearer update dialog\nFixed highlight jump");
    equal(ReleaseMetadata.briefNotes(
        "## What's new\n### Windows\n#### Fixes\n- Windows sync fix\n### Android\n"
        + "- Android resume fix\n- Shared shelf fix"),
        "Android resume fix\nShared shelf fix");
    equal(ReleaseMetadata.briefNotes(
        "## Machine learning\n- Smarter shelves\n## Sharing\n- Easier lending"),
        "Smarter shelves\nEasier lending");
    equal(ReleaseMetadata.briefNotes(
        "## Licence\n- MIT terms apply here\n<details><summary>Licence</summary>\n"
        + "- GPL terms wall\n</details>\n## What's new\n- Faster resume\n"
        + "Licensed under the MIT licence\nDownload the update from the release page\n"
        + "SHA256SUMS and checksums below\n- Clearer dialog"),
        "Faster resume\nClearer dialog");
    equal(ReleaseMetadata.briefNotes(
        "## What's new\n- ![shot](https://x.example/y.png) **Faster** [resume](https://example.com) "
        + "&amp; _clearer_ shelves <b>today</b>\n- [x] Fixed `highlight` jump https://example.com/x\n"
        + "1. Numbered **shelf** fix"),
        "Faster resume & clearer shelves today\nFixed highlight jump\nNumbered shelf fix");
    equal(ReleaseMetadata.briefNotes(
        "## What's new\n- iPhone layout fix\n- Mac OS window fix\n- Win32 tray fix\n"
        + "- Android Auto resume\n- Sync between Android and Windows shelves"),
        "Android Auto resume\nSync between Android and Windows shelves");
    equal(ReleaseMetadata.briefNotes(
        "What's new\n===\n**Windows**\n- Windows only fix\n**Android**\n- Android only fix"),
        "Android only fix");
    equal(ReleaseMetadata.briefNotes(
        "## What's new\n```\n- code line\n```\n| Windows | file.exe |\n---\n- Real fix"),
        "Real fix");
    equal(ReleaseMetadata.briefNotes(
        "<script>\n- evil line\n</script>\n## What's new\n- Real fix"), "Real fix");
    equal(ReleaseMetadata.briefNotes(
        "- See [the guide][g] and ![pic][p] <https://x.example>\n[g]: https://example.com"),
        "See the guide and");
    equal(ReleaseMetadata.briefNotes(
        "## What's new\n- Download books for offline reading\n- Install voice packs in one tap\n"
        + "- Verify your library backup\n- Extract text from scanned pages"),
        "Download books for offline reading\nInstall voice packs in one tap\nVerify your library backup");
    equal(ReleaseMetadata.briefNotes(
        "## Download\n- Windows: run the .exe\n## Windows and Android\n- Shared sync fix\n"
        + "## Shared improvements\n- Faster downloads for everyone\n"
        + "Android:\n- Android-only polish\nWindows:\n- Windows-only polish\n"
        + "- A fourth change\n- SHA256SUMS"),
        "Shared sync fix\nAndroid-only polish\nFaster downloads for everyone");
    equal(ReleaseMetadata.briefNotes(
        "## Downloads\n- Get it here\n## SHA256SUMS\n- abc123\n## Licences\n- MIT terms\n"
        + "## What's new\n- Real fix"), "Real fix");
    // Bare multiword headings (shared with vendor/desktop fixtures):
    // every word whitelisted, sections skipped or platform-scoped.
    equal(ReleaseMetadata.briefNotes(
        "Download and install\n- Run setup now\nLicence and verification\n"
        + "- MIT terms wall\nSHA256SUMS and checksums\n- abc123\n"
        + "What's new\n- Real fix"), "Real fix");
    equal(ReleaseMetadata.briefNotes(
        "Windows and Android\n- Shared sync fix\n"
        + "Windows update instructions\n- Windows-only polish\n"
        + "Android update notes\n- Android-only polish\n"
        + "## Improvements\n- Faster sync"),
        "Shared sync fix\nAndroid-only polish\nFaster sync");
    equal(ReleaseMetadata.briefNotes(
        "Install steps for Windows\n- Run setup now\n"
        + "## What changed\n- Faster sync"), "Faster sync");
    equal(ReleaseMetadata.briefNotes(
        "## What's new\n- Download and install\n"
        + "- Install voice packs in one tap\n- Clearer shelves"),
        "Download and install\nInstall voice packs in one tap\nClearer shelves");
    equal(ReleaseMetadata.briefNotes(
        "<h2>Windows</h2>\n- Tray fix\n<h2>Android</h2>\n- Resume fix"),
        "Resume fix");
    equal(ReleaseMetadata.briefNotes(
        "> ## Windows\n- Tray fix\n> ## Android\n- Resume fix"),
        "Resume fix");
    equal(ReleaseMetadata.briefNotes(
        "- Windows\n  - Tray fix\n- Android\n  - Resume fix"),
        "Resume fix");
    equal(ReleaseMetadata.briefNotes(
        "<h2>What's new</h2>\n- Resume fix"), "Resume fix");
    equal(ReleaseMetadata.briefNotes(
        "- Windows:\n  - Tray fix\n- Android:\n  - Resume fix"),
        "Resume fix");
    equal(ReleaseMetadata.briefNotes(
        "- **Windows**\n  - Tray fix\n- **Android**\n  - Resume fix"),
        "Resume fix");
    // Colon inside bold in a list label scopes like a heading (shared
    // with vendor/desktop fixtures): nested other-platform/download
    // bullets never leak, label never takes a brief slot.
    equal(ReleaseMetadata.briefNotes(
        "- **Windows:**\n  - Tray fix\n- **Android:**\n  - Resume fix\n"
        + "  - Clearer shelves\n  - Faster sync"),
        "Resume fix\nClearer shelves\nFaster sync");
    equal(ReleaseMetadata.briefNotes(
        "- **Downloads:**\n  - Get it here\n- **Android:**\n  - Resume fix\n"
        + "  - Clearer shelves\n  - Faster sync"),
        "Resume fix\nClearer shelves\nFaster sync");
    equal(ReleaseMetadata.briefNotes(
        "- __Windows:__\n  - Tray fix\n- __Android:__\n  - Resume fix"),
        "Resume fix");
    // Joint list label includes Android (vendor/desktop fixtures pin
    // Windows included, Linux excluded); label takes no brief slot.
    equal(ReleaseMetadata.briefNotes(
        "- Windows and Android:\n  - Shared sync fix\n  - Clearer shelves\n"
        + "  - Faster resume\n- Linux:\n  - Linux polish"),
        "Shared sync fix\nClearer shelves\nFaster resume");
    equal(ReleaseMetadata.briefNotes(
        "- **Windows and Android:**\n  - Shared sync fix\n  - Clearer shelves\n"
        + "  - Faster resume"),
        "Shared sync fix\nClearer shelves\nFaster resume");
    // Native brief reparsed for the popup: a whitelist note line must not
    // become a non-keep heading scoping the notes after it (shared with
    // vendor/desktop fixtures, incl. end-to-end native -> popup).
    equal(ReleaseMetadata.briefNotes(
        "Download and install\nClearer shelves"),
        "Download and install\nClearer shelves");
    equal(ReleaseMetadata.briefNotes(ReleaseMetadata.briefNotes(
        "## What's new\n- Download and install\n- Clearer shelves")),
        "Download and install\nClearer shelves");
    // Download noise needs its trailing word/end: feature notes that
    // merely start with download + update/app survive in every parser.
    equal(ReleaseMetadata.briefNotes(
        "## What's new\n- Download update packs for offline shelves\n"
        + "- Download the app update faster\n- Clearer shelves"),
        "Download update packs for offline shelves\n"
        + "Download the app update faster\nClearer shelves");
    equal(ReleaseMetadata.briefNotes(ReleaseMetadata.briefNotes(
        "## What's new\n- Download update packs for offline shelves\n"
        + "- Download the app update faster\n- Clearer shelves")),
        "Download update packs for offline shelves\n"
        + "Download the app update faster\nClearer shelves");
    // Installing is a download heading in ATX, plain and list form.
    equal(ReleaseMetadata.briefNotes(
        "## Installing\n- Run setup now\n## What changed\n- Faster sync"),
        "Faster sync");
    equal(ReleaseMetadata.briefNotes(
        "Installing\n- Run setup now\n## What changed\n- Faster sync"),
        "Faster sync");
    equal(ReleaseMetadata.briefNotes(
        "- Installing\n  - Run setup now\n- Android:\n  - Resume fix"),
        "Resume fix");
    // Emphasis/code must not defeat a list label (cleaned-text label
    // detection, shared with vendor/desktop incl. native -> popup):
    // '*Installing*'/'`Installing`' scope like the bare list label,
    // never become a brief note the popup reparse then wipes. The
    // plain brief form survives when only plain lines follow.
    equal(ReleaseMetadata.briefNotes("- *Installing*\n- Clearer shelves"), "");
    equal(ReleaseMetadata.briefNotes("- `Installing`\n- Clearer shelves"), "");
    equal(ReleaseMetadata.briefNotes(
        "- *Installing*\n  - Run setup now\n- Android:\n  - Resume fix"),
        "Resume fix");
    equal(ReleaseMetadata.briefNotes(
        "- `Installing`\n  - Run setup now\n- Android:\n  - Resume fix"),
        "Resume fix");
    equal(ReleaseMetadata.briefNotes("Installing\nClearer shelves"),
        "Installing\nClearer shelves");
    equal(ReleaseMetadata.briefNotes(ReleaseMetadata.briefNotes(
        "Installing\nClearer shelves")), "Installing\nClearer shelves");
    equal(ReleaseMetadata.briefNotes(
        "- *Windows*\n  - Tray fix\n- *Android*\n  - Resume fix"),
        "Resume fix");
    equal(ReleaseMetadata.briefNotes(
        "- `Windows`\n  - Tray fix\n- `Android`\n  - Resume fix"),
        "Resume fix");
    // Joint plain label, app/only/version/alias platform labels and
    // download/section list labels scope like headings; no brief slot.
    equal(ReleaseMetadata.briefNotes(
        "Android & Windows:\n- Shared fix\n- Clearer shelves\n- Faster sync"),
        "Shared fix\nClearer shelves\nFaster sync");
    equal(ReleaseMetadata.briefNotes(
        "Windows app\n- Tray fix\nAndroid:\n- Resume fix"), "Resume fix");
    equal(ReleaseMetadata.briefNotes(
        "- Windows app only:\n  - Tray fix\n- Android:\n  - Resume fix"),
        "Resume fix");
    equal(ReleaseMetadata.briefNotes(
        "1. __Windows app:__\n   - Tray fix\n2. __Android:__\n   - Resume fix"),
        "Resume fix");
    equal(ReleaseMetadata.briefNotes(
        "App for Windows\n- Tray fix\nAndroid:\n- Resume fix"), "Resume fix");
    equal(ReleaseMetadata.briefNotes(
        "Windows 11\n- Tray fix\nAndroid 14\n- Resume fix"), "Resume fix");
    equal(ReleaseMetadata.briefNotes(
        "Win32\n- Tray fix\nAndroid:\n- Resume fix"), "Resume fix");
    equal(ReleaseMetadata.briefNotes(
        "Mac OS\n- Plat fix\nAndroid:\n- Resume fix"), "Resume fix");
    equal(ReleaseMetadata.briefNotes(
        "iPhone\n- Plat fix\nAndroid:\n- Resume fix"), "Resume fix");
    equal(ReleaseMetadata.briefNotes(
        "- Android app:\n  - Resume fix\n  - Clearer shelves\n  - Faster sync"),
        "Resume fix\nClearer shelves\nFaster sync");
    equal(ReleaseMetadata.briefNotes(
        "- Downloads and checksums:\n  - Get it here\n- Android:\n"
        + "  - Resume fix\n  - Clearer shelves\n  - Faster sync"),
        "Resume fix\nClearer shelves\nFaster sync");
    equal(ReleaseMetadata.briefNotes(
        "- Verification notes:\n  - abc123\n- Android:\n  - Resume fix"),
        "Resume fix");
    equal(ReleaseMetadata.briefNotes(
        "- Changelog:\n  - Old stuff\n- Android:\n  - Resume fix"),
        "Resume fix");
    equal(ReleaseMetadata.briefNotes(
        "- Windows:\n  - Tray fix\n- What's new:\n  - Real fix\n"
        + "  - Clearer shelves\n  - Faster sync"),
        "Real fix\nClearer shelves\nFaster sync");
    equal(ReleaseMetadata.briefNotes(
        "- Windows:\n  - Tray fix\n- Changes:\n  - Real fix"), "Real fix");
    // Nested section labels inherit the enclosing heading's scope:
    // generic/platform/noise labels under a Windows or Downloads
    // heading push deeper instead of popping it (plain, bold, list,
    // code, emphasis, indented, summary and label-in-label forms),
    // so their bullets never leak and own notes still land. Shared
    // with the vendor/desktop fixtures above.
    equal(ReleaseMetadata.briefNotes(
        "## Windows\n- Features:\n  - Better tray\n## Android\n- Faster resume"),
        "Faster resume");
    equal(ReleaseMetadata.briefNotes(
        "## Downloads\n- Changes:\n  - Run setup\n## Android\n- Faster resume"),
        "Faster resume");
    equal(ReleaseMetadata.briefNotes(
        "## Windows\nFeatures:\n- Better tray\n## Android\n- Faster resume"),
        "Faster resume");
    equal(ReleaseMetadata.briefNotes(
        "## Windows\n**Features:**\n- Better tray\n## Android\n- Faster resume"),
        "Faster resume");
    equal(ReleaseMetadata.briefNotes(
        "## Windows\n- Improvements:\n  - Better tray\n## Android\n- Faster resume"),
        "Faster resume");
    equal(ReleaseMetadata.briefNotes(
        "## Windows\n- **Features:**\n  - Better tray\n## Android\n- Faster resume"),
        "Faster resume");
    equal(ReleaseMetadata.briefNotes(
        "## Windows\n- *Features:*\n  - Better tray\n## Android\n- Faster resume"),
        "Faster resume");
    equal(ReleaseMetadata.briefNotes(
        "## Windows\n- `Features:`\n  - Better tray\n## Android\n- Faster resume"),
        "Faster resume");
    equal(ReleaseMetadata.briefNotes(
        "## Windows\n  - Features:\n    - Better tray\n## Android\n- Faster resume"),
        "Faster resume");
    equal(ReleaseMetadata.briefNotes(
        "## Windows\n  Features:\n  - Better tray\n## Android\n- Faster resume"),
        "Faster resume");
    equal(ReleaseMetadata.briefNotes(
        "## Windows\n- Details:\n  - Better tray\n## Android\n- Faster resume"),
        "Faster resume");
    equal(ReleaseMetadata.briefNotes(
        "## Windows\nDetails:\n- Better tray\n## Android\n- Faster resume"),
        "Faster resume");
    equal(ReleaseMetadata.briefNotes(
        "## Windows\n**Details:**\n- Better tray\n## Android\n- Faster resume"),
        "Faster resume");
    equal(ReleaseMetadata.briefNotes(
        "## Downloads\n- Android:\n  - Run setup\n## Android\n- Resume fix"),
        "Resume fix");
    equal(ReleaseMetadata.briefNotes(
        "## Windows\n<details><summary>Features</summary>\n- Better tray\n</details>\n"
        + "## Android\n- Faster resume"), "Faster resume");
    equal(ReleaseMetadata.briefNotes(
        "## Downloads\n<details><summary>Android</summary>\n- Run setup\n</details>\n"
        + "## Android\n- Resume fix"), "Resume fix");
    equal(ReleaseMetadata.briefNotes(
        "- Windows:\n  - Features:\n    - Better tray\n- Android:\n  - Resume fix"),
        "Resume fix");
    equal(ReleaseMetadata.briefNotes(
        "- Windows:\n  - **Features:**\n    - Better tray\n- Android:\n  - Resume fix"),
        "Resume fix");
    equal(ReleaseMetadata.briefNotes(
        "- Downloads:\n  - Android:\n    - Run setup\n- What's new:\n  - Real fix"),
        "Real fix");
    equal(ReleaseMetadata.briefNotes(
        "## What's new\n- Windows:\n  - Features:\n    - Better tray\n"
        + "- Android:\n  - Resume fix"), "Resume fix");
    equal(ReleaseMetadata.briefNotes(
        "- Android:\n  - Features:\n    - Resume fix\n  - Fixes:\n"
        + "    - Clearer shelves\n- Windows:\n  - Tray fix"),
        "Resume fix\nClearer shelves");
    equal(ReleaseMetadata.briefNotes(
        "## Windows\n- Features:\n  - Details:\n    - Better tray\n"
        + "## Android\n- Faster resume"), "Faster resume");
    equal(ReleaseMetadata.briefNotes(
        "## Android\n- Installing:\n  - Run setup\n- Features:\n  - Resume fix"),
        "Resume fix");
    equal(ReleaseMetadata.briefNotes(
        "## Android\n- Windows:\n  - Tray fix\n- Features:\n  - Resume fix"),
        "Resume fix");
    // An unindented own-platform label under an other-platform
    // heading switches section; indented, it is nested and inherits.
    equal(ReleaseMetadata.briefNotes(
        "## Windows\n- Tray fix\n- Android:\n  - Resume fix"), "Resume fix");
    equal(ReleaseMetadata.briefNotes(
        "## Windows\n- Tray fix\nAndroid:\n- Resume fix"), "Resume fix");
    equal(ReleaseMetadata.briefNotes(
        "## Windows\n- Tray fix\n**Android**\n- Resume fix"), "Resume fix");
    equal(ReleaseMetadata.briefNotes(
        "## Windows\n  - Android:\n    - Resume fix\n## Android\n- Faster resume"),
        "Faster resume");
    equal(ReleaseMetadata.briefNotes(
        "## What's new\n### Windows\n- Tray fix\n- Android:\n  - Resume fix"),
        "Resume fix");
    equal(ReleaseMetadata.briefNotes(
        "## Downloads\n### Windows\n- Android:\n  - Resume fix\n"
        + "## Android\n- Faster resume"), "Faster resume");
    // Own-platform priority is keyed on structure, not bullets:
    // heading-structured plain prose puts the own section first,
    // while a flattened brief keeps its written order on reparse.
    equal(ReleaseMetadata.briefNotes(
        "## Shared improvements\nPlain one\nPlain two\nPlain three\n"
        + "## Android\nResume fix"), "Resume fix\nPlain one\nPlain two");
    equal(ReleaseMetadata.briefNotes(
        "## Shared improvements\nPlain one\nPlain two\nPlain three\n"
        + "Android:\nResume fix"), "Resume fix\nPlain one\nPlain two");
    equal(ReleaseMetadata.briefNotes(
        "Tray fix\nSyncs with Android desktop\nClearer shelves"),
        "Tray fix\nSyncs with Android desktop\nClearer shelves");
    equal(ReleaseMetadata.briefNotes(
        "- Shared one\n- Android tray fix\n- Clearer shelves"),
        "Android tray fix\nShared one\nClearer shelves");
    equal(ReleaseMetadata.briefNotes("Details:\nClearer shelves"),
        "Details:\nClearer shelves");
    equal(ReleaseMetadata.briefNotes(null), "");
    equal(ReleaseMetadata.briefNotes(42), "");
    // Large notes stay linear: thousands of plain possible-brief labels
    // (near the 128 KB cap) and 20k plain lines parse in bounded time
    // with the same verdicts as small notes. The old per-label rescan
    // (plus a Pattern.compile per label) froze the worker here.
    StringBuilder details = new StringBuilder();
    for (int i = 0; i < 14000; i++) details.append("Details:\n");
    StringBuilder detailsBullet = new StringBuilder();
    for (int i = 0; i < 2000; i++) detailsBullet.append("Details:\n");
    detailsBullet.append("- Real fix");
    StringBuilder installing = new StringBuilder();
    for (int i = 0; i < 2000; i++) installing.append("Installing\n");
    StringBuilder plain = new StringBuilder();
    for (int i = 0; i < 20000; i++) plain.append("Plain note number ").append(i).append(" here\n");
    // One near-cap line of repeated markup openers: unbounded
    // comment/image/link/tag spans in cleanOf (and the old summary
    // extraction) rescanned to end-of-line from every opener and
    // froze for tens of seconds; span bounds keep it linear and
    // the real note after the line still lands. Shared with the
    // vendor/desktop fixtures above.
    StringBuilder brackets = new StringBuilder();
    for (int i = 0; i < 128000; i++) brackets.append('[');
    StringBuilder images = new StringBuilder();
    for (int i = 0; i < 64000; i++) images.append("![");
    StringBuilder angles = new StringBuilder();
    for (int i = 0; i < 128000; i++) angles.append('<');
    StringBuilder comments = new StringBuilder();
    for (int i = 0; i < 32000; i++) comments.append("<!--");
    StringBuilder summaries = new StringBuilder();
    for (int i = 0; i < 16000; i++) summaries.append("<summary");
    String[][] largeNotes = {
        {details.toString(), "Details:"},
        {detailsBullet.toString(), "Real fix"},
        {installing.toString(), "Installing"},
        {installing + "- Real fix", ""},
        {plain.toString(),
            "Plain note number 0 here\nPlain note number 1 here\nPlain note number 2 here"},
        {brackets + "\n- Real fix", "Real fix"},
        {images + "\n- Real fix", "Real fix"},
        {angles + "\n- Real fix", "Real fix"},
        {comments + "\n- Real fix", "Real fix"},
        {summaries + "\n- Real fix", "Real fix"}};
    for (String[] fixture : largeNotes) {
      long parseStarted = System.nanoTime();
      equal(ReleaseMetadata.briefNotes(fixture[0]), fixture[1]);
      if (System.nanoTime() - parseStarted > 5_000_000_000L)
        throw new AssertionError("large notes (" + fixture[0].length()
            + " chars) parse bounded");
    }
    System.out.println("Android/JVM: gesture, origin/method, fixed anonymous GET, bounds, version fields and What's-new parity OK");
  }
}
