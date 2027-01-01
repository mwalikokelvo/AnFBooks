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
    String notesBody = "## Download\n- Windows: run the .exe\n"
        + "## Windows and Android\n- Shared sync fix\n"
        + "## Shared improvements\n- Faster downloads for everyone\n"
        + "Android:\n- Android-only polish\nWindows:\n- Windows-only polish\n"
        + "- A fourth change\n- SHA256SUMS";
    equal(ReleaseMetadata.briefNotes(notesBody),
        "Shared sync fix\nAndroid-only polish\nFaster downloads for everyone");
    equal(ReleaseMetadata.briefNotes(
        "## Downloads\n- Run the setup wizard\n## Checksums\n- abc\n"
        + "## SHA256SUMS\n- def\n## What changed\n- Faster sync"),
        "Faster sync");
    equal(ReleaseMetadata.briefNotes(null), "");
    System.out.println("Android/JVM: gesture, origin/method, fixed anonymous GET, bounds and version fields OK");
  }
}
