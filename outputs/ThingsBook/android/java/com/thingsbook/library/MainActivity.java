package com.thingsbook.library;

import android.app.Activity;
import android.app.AlertDialog;
import android.os.Bundle;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import android.webkit.*;
import android.speech.tts.TextToSpeech;
import android.speech.tts.Voice;
import android.speech.tts.UtteranceProgressListener;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.*;
import java.util.*;

/** Bundled offline UI; public catalog has a separate, allowlisted HTTPS transport. */
public class MainActivity extends Activity {
  private WebView web;
  private static java.lang.ref.WeakReference<MainActivity> current=new java.lang.ref.WeakReference<>(null);
  private volatile boolean backgroundRunning,backgroundPlaying;private boolean stopped;
  public static void foregroundEnded(){MainActivity a=current.get();if(a!=null)a.runOnUiThread(()->{a.backgroundRunning=false;if(a.stopped&&!a.closing)mediaCommand("stop");});}
  public static boolean listeningPlaying(){MainActivity a=current.get();return a!=null&&a.backgroundPlaying;}
  public static void mediaCommand(String command){MainActivity a=current.get();if(a!=null)a.runOnUiThread(()->{if(!a.closing&&a.web!=null)a.web.evaluateJavascript("window.ThingsBackground && window.ThingsBackground.command("+JSONObject.quote(command)+")",null);});}

  private PersonalVoices personal;private boolean personalPicker,bundledVoicesChecked;
  // Books opened with, or shared to, ThingsBook: one-time tickets the page fetches from /shared-file.
  private static final class SharedFile{Uri uri;String name;long size;long expires;boolean listed;}
  private final Map<String,SharedFile> shared=new LinkedHashMap<>();
  private final java.util.concurrent.ExecutorService syncWorker=java.util.concurrent.Executors.newSingleThreadExecutor();
  private ValueCallback<Uri[]> picker;
  private boolean closing;
  private boolean pdfActive;
  private final String origin=ReleaseMetadata.PAGE;
  // The only external pages the app may open in the system browser: the
  // voluntary Ko-fi tip jar, the GitHub issue links from the library footer,
  // LibriVox recording pages, and Open Library work pages for borrowable
  // catalog titles. Updates download in-app; no release page is opened.
  // Everything else outside the app origin stays blocked, exactly as before.
  private static final String[] EXTERNAL_LINKS={
    "https://ko-fi.com/alwaysnforever1",
    "https://github.com/mwalikokelvo/AnFBooks/issues/new",
    "mailto:alwaysnforeverapps@gmail.com"};
  // Writing-course official pages, pinned EXACTLY (no suffix variants).
  private static final String[] EXACT_EXTERNAL_LINKS={
    "https://www.youtube.com/playlist?list=PLSH_xM-KC3ZvzkfVo_Dls0B5GiE2oMcLY",
    "https://www.youtube.com/playlist?list=PLSH_xM-KC3Zv-79sVZTTj-YA6IAqh8qeQ",
    "https://www.brandonsanderson.com/blogs/blog/brandon-sandersons-writing-class-2025-week-1",
    "https://www.brandonsanderson.com/pages/byu-class-information",
    "https://podcasts.apple.com/au/podcast/on-writing-with-brandon-sanderson-full-writing/id1798308121"};
  private static boolean isExternalLink(String url){
    if(url==null)return false;
    // Same rule as the desktop allowlist: a dot segment ("..", ".", %2e spellings)
    // or a backslash lets the browser climb out of the allowed page, so block it.
    if(url.indexOf('\\')>=0)return false;
    for(String exact:EXACT_EXTERNAL_LINKS)if(url.equals(exact))return true;
    // LibriVox recording-page shape only.
    if(url.matches("https://librivox\\.org/[a-z0-9][a-z0-9-]{0,180}-by-[a-z0-9][a-z0-9-]{0,100}/?"))return true;
    // Borrow deep-link: exactly a work page, nothing beyond it.
    if(url.matches("https://openlibrary\\.org/works/OL[1-9][0-9]{0,12}W"))return true;
    // Library borrowing search pages only (Reading Radar), same rule as desktop.
    if(url.matches("https://openlibrary\\.org/search\\?q=[^&#\\s]{1,300}"))return true;
    if(url.matches("https://search\\.worldcat\\.org/search\\?q=[^&#\\s]{1,300}"))return true;
    if(BookCatalog.isFreeShelfUrl(url))return true;
    String path=url.split("[?#]",2)[0];
    for(String seg:path.split("/",-1)){String d=seg.replace("%2e",".").replace("%2E",".");if(d.equals(".")||d.equals(".."))return false;}
    for(String allowed:EXTERNAL_LINKS){
      if(url.equals(allowed))return true;
      if(url.startsWith(allowed)){String rest=url.substring(allowed.length());if(rest.startsWith("/")||rest.startsWith("?")||rest.startsWith("#"))return true;}
    }
    return false;
  }
  private void openExternal(String url){try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(url)));}catch(Exception ignored){}}
  private volatile EncryptedTransfer staged;
  private boolean checkingRelease,manualReleaseWanted,closeReleaseWanted;
  private static boolean launchReleaseChecked;
  private static long lastReleaseCheckMs;
  private final java.util.concurrent.ExecutorService releaseWorker=java.util.concurrent.Executors.newSingleThreadExecutor();
  // One-tap in-app update (Dec 28): asset pinned from release metadata, APK
  // downloaded and SHA-256-verified in the app, then Android's own installer
  // screen confirms. Never a browser or release page.
  private volatile JSONObject pendingUpdate;
  private volatile UpdateDownload updateDownload;
  private void sendUpdateProgress(String state,long received,long total,String error){
    runOnUiThread(()->{if(closing||web==null)return;try{
      JSONObject value=new JSONObject().put("state",state).put("received",received).put("total",total)
        .put("percent",total>0?Math.min(100,received*100/total):0);
      if(error!=null)value.put("error",error);
      web.evaluateJavascript("window.ThingsUpdateProgress && window.ThingsUpdateProgress("+JSONObject.quote(value.toString())+")",null);
    }catch(Exception ignored){}});
  }
  private void updateAction(String action){
    if(action==null)return;
    if("pause".equals(action)){if(updateDownload!=null)updateDownload.pause();return;}
    if("cancel".equals(action)){if(updateDownload!=null)updateDownload.cancel();return;}
    if("install".equals(action)){
      runOnUiThread(()->{
        if(updateDownload==null||!"done".equals(updateDownload.state())){
          sendUpdateProgress("error",0,0,"Download the update in the app first; nothing is ready to install.");return;}
        try{
          Intent install=new Intent(Intent.ACTION_VIEW);
          install.setDataAndType(UpdateFileProvider.uriFor(updateDownload.dest()),
            "application/vnd.android.package-archive");
          install.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_ACTIVITY_NEW_TASK);
          startActivity(install);
          sendUpdateProgress("installer-opened",updateDownload.dest().length(),updateDownload.dest().length(),null);
        }catch(Exception e){
          sendUpdateProgress("error",0,0,"Android could not open its installer for the verified update. Allow installs from AnF Books in system settings, then tap Install again.");
        }
      });
      return;
    }
    if(!"start".equals(action)&&!"resume".equals(action))return;
    JSONObject asset=pendingUpdate;
    if(asset==null){sendUpdateProgress("error",0,0,"Check for an update first; nothing was downloaded.");return;}
    try{
      if(updateDownload==null||"error".equals(updateDownload.state())||"cancelled".equals(updateDownload.state())||!updateDownload.dest().getName().equals(asset.getString("name"))){
        File dest=new File(new File(getFilesDir(),"updates"),asset.getString("name"));
        updateDownload=new UpdateDownload(asset.getString("url"),dest,asset.getString("sha256"),
          asset.getLong("size"),this::sendUpdateProgress);
      }
      updateDownload.start();
    }catch(Exception e){
      sendUpdateProgress("error",0,0,"No verified Android installer was listed for the latest release. Nothing was downloaded; retry later.");
    }
  }
  private void checkRelease() { checkRelease(false); }
  private void checkRelease(boolean launch) {
    if (closing) return;
    if (checkingRelease) { if (!launch) manualReleaseWanted=true; return; }
    checkingRelease=true; lastReleaseCheckMs=System.currentTimeMillis();
    releaseWorker.execute(() -> {
      JSONObject info=null;
      try {
        pendingUpdate=null; // a fresh check replaces any earlier pin; never download a stale asset
        String response=ReleaseMetadata.fetch();
        if (response!=null) {
          JSONObject release=new JSONObject(response);
          String version=ReleaseMetadata.stableVersion(release.opt("draft"),release.opt("prerelease"),release.opt("tag_name"));
          if (version!=null) {
            info=new JSONObject().put("version",version)
              .put("notes",ReleaseMetadata.briefNotes(release.optString("body","")));
            // Pin the exact Android asset: name, size, SHA-256 digest and
            // address must all match this app's own release shape.
            String name="AnF-Books-Android-"+version+".apk";
            String url="https://github.com/mwalikokelvo/AnFBooks/releases/download/v"+version+"/"+name;
            JSONArray assets=release.optJSONArray("assets");
            if (assets!=null) for (int i=0;i<assets.length();i++) {
              JSONObject asset=assets.optJSONObject(i);
              if (asset==null||!name.equals(asset.optString("name"))) continue;
              String digest=asset.optString("digest","");
              long size=asset.optLong("size",0);
              if (digest.matches("sha256:[0-9a-f]{64}")&&url.equals(asset.optString("browser_download_url"))
                  &&size>0&&size<=512L*1024*1024) {
                pendingUpdate=new JSONObject().put("name",name).put("url",url)
                  .put("sha256",digest.substring(7)).put("size",size);
                info.put("size",size).put("name",name);
              }
            }
          }
        }
      } catch (Exception ignored) {}
      final JSONObject result=info;
      runOnUiThread(() -> {
        checkingRelease=false;
        boolean manual=manualReleaseWanted; manualReleaseWanted=false;
        boolean closeWanted=closeReleaseWanted; closeReleaseWanted=false;
        if (!closing && web!=null && ReleaseMetadata.isLibrary(web.getUrl())) {
          String arg=result==null ? "null" : result.toString();
          if (closeWanted) web.evaluateJavascript("window.ThingsUpdateAndroidAuto && window.ThingsUpdateAndroidAuto("+arg+",true)",null);
          else if (launch) web.evaluateJavascript("window.ThingsUpdateAndroidAuto && window.ThingsUpdateAndroidAuto("+arg+")",null);
          if (manual || (!launch && !closeWanted)) web.evaluateJavascript("window.ThingsUpdateAndroid && window.ThingsUpdateAndroid("+arg+")",null);
        } else if (closeWanted && !closing) moveTaskToBack(true);
      });
    });
  }
  private final LocalFiles localFiles = new LocalFiles();
  private boolean transfer;
  private String transferName, transferMime, transferMode, transferId;
  private long transferSize;
  private static final long MAX_TRANSFER = 1024L*1024*1024;
  private TextToSpeech speech;
  private volatile boolean speechReady;
  private volatile float speechVolume=1f;
  private android.media.AudioManager audioManager;private android.media.AudioFocusRequest speechFocus;
  private final android.content.BroadcastReceiver noisy=new android.content.BroadcastReceiver(){@Override public void onReceive(android.content.Context c,Intent i){if(speech!=null)speech.stop();mediaCommand("pause");}};


  @Override public void onCreate(Bundle state) {
    super.onCreate(state);current=new java.lang.ref.WeakReference<>(this);
    // Screenshots and screen recording stay allowed: the user needs them for visual bug reports (#108).
    // Remove interrupted staging files; new transfers contain only ciphertext.
    File[] old=getCacheDir().listFiles();
    if(old!=null)for(File f:old)if(f.getName().startsWith("thingsbook-"))f.delete();
    receive(getIntent());
    web=new WebView(this);setContentView(web);
    personal=new PersonalVoices(this,(id,value,error)->runOnUiThread(()->{if(closing)return;try{if("pack-import".equals(id)){web.evaluateJavascript("window.nativePersonalPackResult && window.nativePersonalPackResult("+JSONObject.quote(error==null?"Private personal voices installed. Select one from Voice.":error)+")",null);}else{String result=new JSONObject().put(error==null?"value":"error",error==null?value:error).toString();web.evaluateJavascript("window.ThingsAndroidNeural && window.ThingsAndroidNeural.receive("+JSONObject.quote(id)+","+JSONObject.quote(result)+")",null);}}catch(Exception ignored){}}));
    web.setOnApplyWindowInsetsListener((v,insets)->{v.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());return insets;});
    WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false); // Narration continues after the original Play tap expires.
    s.setAllowFileAccess(false);s.setAllowContentAccess(true);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setSupportMultipleWindows(true);
    web.addJavascriptInterface(localFiles,"ThingsBookAndroid");
    web.setWebViewClient(new WebViewClient(){
      // One launch notice check per process, started by native code only:
      // fixed GitHub metadata endpoint, no polling; the download starts only
      // on the user's tap and stays in the app.
      @Override public void onPageFinished(WebView w,String url){
        if(w==web && !launchReleaseChecked && ReleaseMetadata.isLibrary(url)){
          launchReleaseChecked=true; checkRelease(true);
        }
      }
      @Override public void onReceivedError(WebView w,WebResourceRequest r,WebResourceError e){if(w==web&&r.isForMainFrame()&&!origin.equals(r.getUrl().toString())&&!r.getUrl().toString().endsWith("/index.html"))w.loadUrl(origin);}
      @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){
        String url=r.getUrl().toString();
        if(ReleaseMetadata.ACTION.equals(url)){
          if(w==web && !r.isRedirect() && ReleaseMetadata.allows(w.getUrl(),url,r.getMethod(),r.isForMainFrame(),r.hasGesture()))checkRelease();
          return true;
        }
        if(isExternalLink(url)){openExternal(url);return true;}
        return !url.startsWith(origin);
      }
      // If Android ends the page's renderer (for example to free memory during long background reading), the
      // app restarts its window instead of crashing; the library is locked and the reading place was saved.
      @Override public boolean onRenderProcessGone(WebView w,RenderProcessGoneDetail detail){if(w!=web)return true;stopService(new Intent(MainActivity.this,ListeningService.class));backgroundRunning=false;try{((android.view.ViewGroup)w.getParent()).removeView(w);}catch(Exception ignored){}w.destroy();finish();startActivity(new Intent(MainActivity.this,MainActivity.class));return true;}
      @Override public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest r){
        Uri u=r.getUrl();
        if(!"https".equals(u.getScheme())||!"appassets.androidplatform.net".equals(u.getHost()))return blocked();
        String path=u.getPath();if("/shared-file".equals(path))return "GET".equals(r.getMethod())&&u.getQueryParameterNames().size()==1?sharedFile(u.getQueryParameter("ticket")):blocked();if("/personal-audio".equals(path))return "GET".equals(r.getMethod())&&u.getQueryParameterNames().size()==1?personal.serve(u.getQueryParameter("ticket"),r.getRequestHeaders().get("Range")):blocked();if("/catalog".equals(path))return "GET".equals(r.getMethod())?BookCatalog.fetch(u):blocked();if("/link-media".equals(path))return "GET".equals(r.getMethod())?BookCatalog.fetchMedia(u,r.getRequestHeaders().get("Range")):blocked();if("/free-shelf-check".equals(path))return "GET".equals(r.getMethod())?BookCatalog.checkFreeShelf(u):blocked();if("/".equals(path))path="/index.html";
        if(path==null||path.contains("..")||path.contains("\\"))return blocked();
        if(!Arrays.asList("/index.html","/tools.html","/style.css","/app.js","/reader.js","/reader.css","/thumb-targets.css","/pdf.worker.mjs").contains(path)&&!path.startsWith("/vendor/")&&!path.startsWith("/cmaps/")&&!path.startsWith("/wasm/")&&!path.startsWith("/standard_fonts/"))return blocked();
        String mime=path.endsWith(".js")||path.endsWith(".mjs")?"text/javascript":path.endsWith(".css")?"text/css":path.endsWith(".wasm")?"application/wasm":path.endsWith(".html")?"text/html":path.endsWith(".mp3")?"audio/mpeg":path.endsWith(".wav")?"audio/wav":"application/octet-stream";
        try{return new WebResourceResponse(mime,"UTF-8",getAssets().open("web"+path));}catch(IOException e){return blocked();}
      }
    });
    web.setWebChromeClient(new WebChromeClient(){
      // Footer links use target=_blank, so they arrive here, not in
      // shouldOverrideUrlLoading: route them through a throwaway window whose
      // client opens allowed external links in the system browser and blocks
      // everything else. Without this the tap does nothing at all.
      @Override public boolean onCreateWindow(WebView w,boolean dialog,boolean userGesture,android.os.Message resultMsg){
        WebView transport=new WebView(MainActivity.this);
        transport.setWebViewClient(new WebViewClient(){
          @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){
            String url=r.getUrl().toString();
            if(isExternalLink(url))openExternal(url);
            return true;
          }
        });
        ((WebView.WebViewTransport)resultMsg.obj).setWebView(transport);
        resultMsg.sendToTarget();
        return true;
      }
      @Override public boolean onShowFileChooser(WebView w,ValueCallback<Uri[]> cb,FileChooserParams params){
        if(picker!=null)picker.onReceiveValue(null);picker=cb;
        try{Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,params.getMode()==FileChooserParams.MODE_OPEN_MULTIPLE);startActivityForResult(i,1);}
        catch(Exception e){picker.onReceiveValue(null);picker=null;notice("A document picker could not be opened.");}return true;
      }
      @Override public boolean onJsConfirm(WebView w,String url,String message,JsResult result){new AlertDialog.Builder(MainActivity.this).setTitle("AnF Books").setMessage(message).setPositiveButton("Continue",(d,which)->result.confirm()).setNegativeButton("Cancel",(d,which)->result.cancel()).setOnCancelListener(d->result.cancel()).show();return true;}
    });
    audioManager=(android.media.AudioManager)getSystemService(AUDIO_SERVICE);speechFocus=new android.media.AudioFocusRequest.Builder(android.media.AudioManager.AUDIOFOCUS_GAIN).setAudioAttributes(new android.media.AudioAttributes.Builder().setUsage(android.media.AudioAttributes.USAGE_MEDIA).setContentType(android.media.AudioAttributes.CONTENT_TYPE_SPEECH).build()).setWillPauseWhenDucked(true).setOnAudioFocusChangeListener(change->{if(change<0){if(speech!=null)speech.stop();mediaCommand("pause");}}).build();
    if(android.os.Build.VERSION.SDK_INT>=33)registerReceiver(noisy,new android.content.IntentFilter(android.media.AudioManager.ACTION_AUDIO_BECOMING_NOISY),android.content.Context.RECEIVER_NOT_EXPORTED);else registerReceiver(noisy,new android.content.IntentFilter(android.media.AudioManager.ACTION_AUDIO_BECOMING_NOISY));
    speech=new TextToSpeech(this,status->{speechReady=status==TextToSpeech.SUCCESS;if(speechReady){speech.setOnUtteranceProgressListener(new UtteranceProgressListener(){public void onStart(String id){}public void onRangeStart(String id,int start,int end,int frame){runOnUiThread(()->{if(!closing)web.evaluateJavascript("window.nativeSpeechBoundary && window.nativeSpeechBoundary("+JSONObject.quote(id)+","+start+")",null);});}public void onDone(String id){runOnUiThread(()->{if(!closing)web.evaluateJavascript("window.nativeSpeechEnded && window.nativeSpeechEnded("+JSONObject.quote(id)+")",null);});}public void onError(String id){runOnUiThread(()->{if(!closing)web.evaluateJavascript("window.nativeSpeechError && window.nativeSpeechError("+JSONObject.quote(id)+")",null);});}});runOnUiThread(()->web.evaluateJavascript("window.nativeSpeechReady && window.nativeSpeechReady()",null));}});
    web.loadUrl(origin);
  }
  private WebResourceResponse blocked(){return new WebResourceResponse("text/plain","UTF-8",403,"Blocked",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));}
  @Override protected void onNewIntent(Intent intent){super.onNewIntent(intent);receive(intent);}
  // Accepts content:// files from VIEW ("Open with"), SEND and SEND_MULTIPLE (share sheet); at most 20, kept 30 minutes.
  private void receive(Intent intent){
    if(intent==null)return;String action=intent.getAction();List<Uri> uris=new ArrayList<>();
    if(Intent.ACTION_VIEW.equals(action)&&intent.getData()!=null)uris.add(intent.getData());
    else if(Intent.ACTION_SEND.equals(action)){Uri u=intent.getParcelableExtra(Intent.EXTRA_STREAM);if(u!=null)uris.add(u);else if(intent.hasExtra(Intent.EXTRA_TEXT))notice("AnF Books imports shared files; this share contained only text.");}
    else if(Intent.ACTION_SEND_MULTIPLE.equals(action)){ArrayList<Uri> list=intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);if(list!=null)uris.addAll(list);}
    if(uris.isEmpty())return;
    synchronized(shared){
      long now=System.currentTimeMillis();shared.values().removeIf(f->f.expires<now);
      for(Uri u:uris){
        if(shared.size()>=20)break;if(u==null||!"content".equals(u.getScheme()))continue;
        String name=null;long size=-1;
        try(android.database.Cursor c=getContentResolver().query(u,new String[]{android.provider.OpenableColumns.DISPLAY_NAME,android.provider.OpenableColumns.SIZE},null,null,null)){if(c!=null&&c.moveToFirst()){int n=c.getColumnIndex(android.provider.OpenableColumns.DISPLAY_NAME),s=c.getColumnIndex(android.provider.OpenableColumns.SIZE);if(n>=0&&!c.isNull(n))name=c.getString(n);if(s>=0&&!c.isNull(s))size=c.getLong(s);}}catch(Exception ignored){}
        if(name==null||name.trim().isEmpty())name="Shared book";
        name=name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]","_").trim();
        if(name.indexOf('.')<0){String ext=null;try{ext=android.webkit.MimeTypeMap.getSingleton().getExtensionFromMimeType(getContentResolver().getType(u));}catch(Exception ignored){}if(ext!=null&&ext.matches("[a-z0-9]{1,8}"))name=name+"."+ext;}
        if(name.length()>200)name=name.substring(name.length()-200);
        SharedFile f=new SharedFile();f.uri=u;f.name=name;f.size=size;f.expires=now+30*60*1000;shared.put(UUID.randomUUID().toString(),f);
      }
    }
    setIntent(new Intent());
    if(web!=null)web.post(()->{if(!closing)web.evaluateJavascript("window.nativeSharedFiles && window.nativeSharedFiles()",null);});
  }
  // Streams one shared file to the page, once; the ticket is removed when it is used.
  // Capped at the largest book import accepts (a 500 MB PDF): a declared size over
  // the cap is refused outright, and the stream itself is cut off at the cap, so a
  // sending app that lies about (or omits) the size cannot stream gigabytes into
  // the page. The page caps its side too (vendor/shared-files.js).
  private static final long MAX_SHARED_BYTES=500L*1024*1024;
  private static final class CappedStream extends FilterInputStream{
    private long left=MAX_SHARED_BYTES;
    CappedStream(InputStream in){super(in);}
    @Override public int read() throws IOException{int b=super.read();if(b>=0&&--left<0)throw new IOException("shared file too large");return b;}
    @Override public int read(byte[] bytes,int offset,int length) throws IOException{int n=super.read(bytes,offset,length);if(n>0&&(left-=n)<0)throw new IOException("shared file too large");return n;}
  }
  private WebResourceResponse sharedFile(String ticket){
    SharedFile f;synchronized(shared){f=ticket==null?null:shared.remove(ticket);}
    if(f==null||f.expires<System.currentTimeMillis())return BookCatalog.response(404,"text/plain",new byte[0]);
    if(f.size>MAX_SHARED_BYTES)return BookCatalog.response(413,"text/plain","The shared file is too large.".getBytes(java.nio.charset.StandardCharsets.UTF_8));
    try{InputStream in=getContentResolver().openInputStream(f.uri);if(in==null)throw new IOException();Map<String,String> h=new HashMap<>();h.put("Cache-Control","no-store");h.put("X-Content-Type-Options","nosniff");return new WebResourceResponse("application/octet-stream",null,200,"OK",h,new CappedStream(in));}
    catch(Exception e){return BookCatalog.response(410,"text/plain","The shared file could not be opened.".getBytes(java.nio.charset.StandardCharsets.UTF_8));}
  }
  private void notice(String text){runOnUiThread(()->{if(!closing)web.evaluateJavascript("window.nativeNotice && window.nativeNotice("+JSONObject.quote(text)+")",null);});}
  // Automatic check on close: back-to-background first checks for an update;
  // the popup's Remind me later / Skip version then closes via closeApp(),
  // Download now stays in the app. A hung check never traps the user.
  private void checkReleaseOnClose(){
    if (checkingRelease) { closeReleaseWanted=true; }
    else { closeReleaseWanted=true; checkRelease(true); }
    web.postDelayed(() -> { if (closeReleaseWanted) { closeReleaseWanted=false; moveTaskToBack(true); } }, 6000);
  }
  @Override public void onBackPressed(){String url=web.getUrl();if(url!=null&&!origin.equals(url)&&!url.endsWith("/index.html")&&web.canGoBack()){web.goBack();return;}web.evaluateJavascript("window.nativeBack && window.nativeBack()",handled->{if(!"true".equals(handled))checkReleaseOnClose();});}

  public class LocalFiles {
    @JavascriptInterface public void backgroundListening(boolean enabled,boolean reading,boolean playing){runOnUiThread(()->{backgroundPlaying=playing;if(enabled&&reading&&(playing||backgroundRunning)){try{if(!backgroundRunning&&android.os.Build.VERSION.SDK_INT>=33&&checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=android.content.pm.PackageManager.PERMISSION_GRANTED)requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},98);Intent service=new Intent(MainActivity.this,ListeningService.class);if(!backgroundRunning)startForegroundService(service);else startService(service);backgroundRunning=true;web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT,false);}catch(Exception e){backgroundRunning=false;stopService(new Intent(MainActivity.this,ListeningService.class));web.evaluateJavascript("window.ThingsBackground && window.ThingsBackground.disabled()",null);notice("Android did not allow background listening. Keep the app open and try again.");}}else{backgroundRunning=false;stopService(new Intent(MainActivity.this,ListeningService.class));if(web!=null)web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT,true);}});}

    @JavascriptInterface public String personalStatus(){return personal.status();}
    @JavascriptInterface public void updateDownload(String action){updateAction(action);}
    @JavascriptInterface public void closeApp(){runOnUiThread(()->moveTaskToBack(true));}
    @JavascriptInterface public void personalRequest(String id,String payload){if(id==null||!id.matches("[a-zA-Z0-9-]{1,80}")||payload==null||payload.length()>4000)return;try{personal.request(id,new JSONObject(payload));}catch(Exception ignored){}}
    @JavascriptInterface public void cancelPersonal(boolean release){personal.stop(release);}
    @JavascriptInterface public void releasePersonal(String ticket){personal.release(ticket);}
    // A private build can carry the voice pack as assets/voices/personal-pack.zip (work/build-apps.py
    // --voice-pack). When no personal voices are installed yet, it goes through the same installer as a
    // chosen pack: pinned model hashes, size limits, states sealed with the Android Keystore. Checked once
    // per launch, after the page is ready to show progress; an installed pack is never replaced.
    @JavascriptInterface public void installBundledVoices(){synchronized(this){if(bundledVoicesChecked)return;bundledVoicesChecked=true;}
      try{JSONObject status=new JSONObject(personal.status());if(!status.optBoolean("supported"))return;JSONArray installed=status.optJSONArray("voices");if(installed!=null)for(int i=0;i<installed.length();i++)if(!installed.getJSONObject(i).optString("id").startsWith("pack-"))return;}catch(Exception e){return;}
      InputStream input;try{input=getAssets().open("voices/personal-pack.zip");}catch(IOException missing){return;}
      notice("Installing the built-in private voices on this device. This can take a minute…");personal.install(input,"pack-import");}
    // Files handed over by "Open with" or the share sheet, not yet given to the page.
    @JavascriptInterface public String sharedFiles(){JSONArray list=new JSONArray();synchronized(shared){long now=System.currentTimeMillis();for(Map.Entry<String,SharedFile> e:shared.entrySet()){SharedFile f=e.getValue();if(f.expires<now||f.listed)continue;f.listed=true;try{list.put(new JSONObject().put("ticket",e.getKey()).put("name",f.name).put("size",f.size));}catch(Exception ignored){}}}return list.toString();}
    @JavascriptInterface public void choosePersonalPack(){runOnUiThread(()->{if(personalPicker)return;personalPicker=true;personal.stop(true);try{startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),4);}catch(Exception e){personalPicker=false;notice("A private voice pack picker could not open.");}});}


    // KOReader progress sync (vendor/kosync.js): only to the https server the owner entered.
    @JavascriptInterface public void kosyncRequest(String id,String json){
      if(id==null||!id.matches("[a-zA-Z0-9-]{1,80}")||json==null||json.length()>4000)return;
      syncWorker.execute(()->{String answer;try{answer=KoreaderSync.request(new JSONObject(json));}catch(Exception e){answer="{\"error\":\"Invalid sync request.\"}";}final String result=answer;runOnUiThread(()->{if(!closing)web.evaluateJavascript("window.ThingsKosync && window.ThingsKosync.receive("+JSONObject.quote(id)+","+JSONObject.quote(result)+")",null);});});
    }
    @JavascriptInterface public void accountSyncRequest(String id,String json){
      if(id==null||!id.matches("[a-zA-Z0-9-]{1,80}")||json==null||json.length()>16*1024*1024+8192)return;
      syncWorker.execute(()->{String answer;try{answer=AccountSync.request(MainActivity.this,new JSONObject(json));}catch(Exception e){answer="{\"error\":\"Invalid account-sync request.\"}";}final String result=answer;runOnUiThread(()->{if(!closing)web.evaluateJavascript("window.ThingsAccountSyncNative && window.ThingsAccountSyncNative.receive("+JSONObject.quote(id)+","+JSONObject.quote(result)+")",null);});});
    }
    @JavascriptInterface public void accountSyncForgetOrigin(String origin){
      if(origin!=null&&origin.length()<=500)AccountSync.forgetOrigin(MainActivity.this,origin);
    }
    @JavascriptInterface public String protectAccess(String secret) { return DeviceAccess.protect(secret); }
    @JavascriptInterface public String revealAccess(String wrapped) { return DeviceAccess.reveal(wrapped); }
    @JavascriptInterface public boolean acquireSpeechFocus(){return audioManager!=null&&speechFocus!=null&&audioManager.requestAudioFocus(speechFocus)==android.media.AudioManager.AUDIOFOCUS_REQUEST_GRANTED;}
    @JavascriptInterface public void setSpeechVolume(double level){if(Double.isFinite(level))speechVolume=(float)Math.max(0,Math.min(1,level));}
    @JavascriptInterface public void openSpeechSettings(){runOnUiThread(()->{try{startActivity(new Intent("com.android.settings.TTS_SETTINGS"));}catch(Exception e){startActivity(new Intent(android.provider.Settings.ACTION_SETTINGS));}});}
    @JavascriptInterface public String getSpeechVoices(){JSONArray list=new JSONArray();if(!speechReady)return list.toString();try{Set<Voice> voices=speech.getVoices();if(voices!=null)for(Voice voice:voices)if(!voice.isNetworkConnectionRequired()){JSONObject item=new JSONObject();item.put("id",voice.getName());item.put("name",voice.getLocale().getDisplayName()+" · "+voice.getName());item.put("language",voice.getLocale().toLanguageTag());list.put(item);}}catch(Exception ignored){}return list.toString();}
    @JavascriptInterface public boolean speak(String text,String voiceName,double rate,String id,double pitch){if(!speechReady||text.length()>TextToSpeech.getMaxSpeechInputLength())return false;runOnUiThread(()->{boolean found=false;Set<Voice> available=speech.getVoices();if(available==null){notice("Install an offline voice in Android speech settings.");web.evaluateJavascript("window.nativeSpeechError && window.nativeSpeechError("+JSONObject.quote(id)+")",null);return;}for(Voice voice:available)if(voice.getName().equals(voiceName)&&!voice.isNetworkConnectionRequired()){found=speech.setVoice(voice)!=TextToSpeech.ERROR;break;}if(found){speech.setSpeechRate((float)Math.max(.5,Math.min(2.5,rate)));speech.setPitch((float)Math.max(.5,Math.min(2.0,pitch)));Bundle speechParams=new Bundle();speechParams.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME,speechVolume);int result=audioManager.requestAudioFocus(speechFocus)==android.media.AudioManager.AUDIOFOCUS_REQUEST_GRANTED?speech.speak(text,TextToSpeech.QUEUE_FLUSH,speechParams,id):TextToSpeech.ERROR;if(result==TextToSpeech.ERROR)web.evaluateJavascript("window.nativeSpeechError && window.nativeSpeechError("+JSONObject.quote(id)+")",null);}else{notice("This offline voice is no longer installed.");web.evaluateJavascript("window.nativeSpeechError && window.nativeSpeechError("+JSONObject.quote(id)+")",null);}});return true;}
    @JavascriptInterface public void panic(){runOnUiThread(()->{if(speech!=null)speech.stop();moveTaskToBack(true);});}
    @JavascriptInterface public void stopSpeech(){runOnUiThread(()->{if(speech!=null)speech.stop();if(audioManager!=null&&speechFocus!=null)audioManager.abandonAudioFocusRequest(speechFocus);});}
    // Returns "ok", "busy" (another save is staged), "type" (the picker
    // cannot take this type) or "failed", so the page can say which.
    // The page-generated id is echoed in the result callback: a stale
    // result can never settle a later save.
    @JavascriptInterface public synchronized String beginTransfer(String name,String mime,String mode,String id){
      if(staged!=null)return "busy";
      if(!"export".equals(mode)||id==null||!id.matches("[A-Za-z0-9-]{1,64}"))return "failed";
      // application/octet-stream: streaming (version 2) encrypted backups of large libraries.
      if(!Arrays.asList("application/pdf","application/epub+zip","text/plain","text/markdown","text/csv","text/x-opml","text/html","application/json","application/octet-stream","application/zip","audio/wav","audio/x-wav","audio/mpeg","image/jpeg","image/jpg","image/pjpeg","image/png","image/x-png","image/gif","image/webp","image/bmp","image/x-ms-bmp","image/avif","image/heic","image/heif","image/tiff","image/svg+xml","image/jxl","image/x-icon","image/vnd.microsoft.icon").contains(mime))return "type";
      try{staged=new EncryptedTransfer(getCacheDir());transfer=true;transferSize=0;transferName=name.replaceAll("[^\\p{L}\\p{N}._ -]","_");if(transferName.length()>200){int dot=transferName.lastIndexOf('.');String ext=dot>0&&transferName.length()-dot<=10?transferName.substring(dot):"";transferName=transferName.substring(0,200-ext.length())+ext;}transferMime=mime;transferMode=mode;transferId=id;return "ok";}
      catch(Exception e){cancelTransfer();return "failed";}
    }
    @JavascriptInterface public synchronized boolean writeChunk(String data){
      if(!transfer||data.length()>140000)return false;
      try{byte[] bytes=Base64.decode(data,Base64.NO_WRAP);transferSize+=bytes.length;if(transferSize>MAX_TRANSFER)throw new IOException();staged.write(bytes);return true;}
      catch(Exception e){cancelTransfer();return false;}
    }
    @JavascriptInterface public synchronized boolean finishTransfer(){
      if(!transfer||staged==null)return false;
      try{staged.seal();transfer=false;}catch(IOException e){cancelTransfer();return false;}
      final EncryptedTransfer file=staged;final String id=transferId;
      runOnUiThread(()->{
        // Cancelled/replaced before the picker opened: still answer the
        // page for this transfer, or its save hangs to the timeout.
        if(staged!=file){transferResult("failed",id);return;}
        try{
          Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(transferMime).putExtra(Intent.EXTRA_TITLE,transferName);startActivityForResult(i,2);
        }catch(Exception e){cancelTransfer();notice("Could not open the reader or save picker.");transferResult("failed",id);}
      });return true;
    }
    @JavascriptInterface public synchronized void cancelTransfer(){transfer=false;transferId=null;if(staged!=null)staged.close();staged=null;}
  }
  // Save truth for the page: "saved" only after the chosen file is fully
  // written, "cancelled" when the user backs out of the picker, "failed"
  // otherwise. The page must not claim Done before this arrives.
  private void transferResult(String state,String id){runOnUiThread(()->{if(!closing&&web!=null)web.evaluateJavascript("window.ThingsTransferResult && window.ThingsTransferResult("+JSONObject.quote(state)+","+JSONObject.quote(id==null?"":id)+")",null);});}
  @Override protected void onActivityResult(int request,int result,Intent data){
    super.onActivityResult(request,result,data);
    if(request==1&&picker!=null){
      List<Uri> uris=new ArrayList<>();if(result==RESULT_OK&&data!=null){if(data.getClipData()!=null)for(int n=0;n<data.getClipData().getItemCount();n++)uris.add(data.getClipData().getItemAt(n).getUri());else if(data.getData()!=null)uris.add(data.getData());}
      picker.onReceiveValue(uris.isEmpty()?null:uris.toArray(new Uri[0]));picker=null;
    }
    if(request==2){
      if(result==RESULT_OK&&data!=null&&data.getData()!=null&&staged!=null){final EncryptedTransfer file=staged;final String id=transferId;final Uri destination=data.getData();new Thread(()->{String state;try(OutputStream out=getContentResolver().openOutputStream(destination)){if(out==null)throw new IOException();file.copyTo(out);state="saved";}catch(Exception e){state="failed";}file.close();synchronized(localFiles){if(staged==file){staged=null;transferId=null;}}notice("saved".equals(state)?"File saved to your chosen location.":"Could not save this file. Check free space and try again.");transferResult(state,id);}).start();}
      else if(result==RESULT_OK){String id=transferId;localFiles.cancelTransfer();notice("Could not save this file. Check free space and try again.");transferResult("failed",id);}
      else{String id=transferId;localFiles.cancelTransfer();notice("Save cancelled.");transferResult("cancelled",id);}
    }
    if(request==3)pdfActive=false;
    if(request==4){personalPicker=false;if(result==RESULT_OK&&data!=null&&data.getData()!=null){try{InputStream input=getContentResolver().openInputStream(data.getData());if(input==null)throw new IOException();notice("Installing and protecting your private voices on this device…");personal.install(input,"pack-import");}catch(Exception e){notice("The selected voice pack could not open.");}}}

  }
  @Override protected void onResume(){super.onResume();stopped=false;if(web!=null)web.evaluateJavascript("window.nativeSpeechReady && window.nativeSpeechReady()",null);
    // Returning to a still-running app rechecks at most every 6 hours, so a
    // release published while the process sat in recents still prompts.
    // Event-driven (resume), never polling; same metadata-only request.
    if(launchReleaseChecked&&web!=null&&ReleaseMetadata.isLibrary(web.getUrl())
        &&System.currentTimeMillis()-lastReleaseCheckMs>6L*60*60*1000)checkRelease(true);}
  @Override protected void onStop(){super.onStop();stopped=true;if(!backgroundRunning&&picker==null&&!personalPicker&&staged==null&&!pdfActive&&web!=null){if(personal!=null)personal.stop(true);web.evaluateJavascript("window.nativeLock && window.nativeLock()",null);}}
  @Override protected void onDestroy(){closing=true;try{unregisterReceiver(noisy);}catch(Exception ignored){}releaseWorker.shutdownNow();if(audioManager!=null&&speechFocus!=null)audioManager.abandonAudioFocusRequest(speechFocus);stopService(new Intent(this,ListeningService.class));if(current.get()==this)current.clear();if(personal!=null)personal.close();syncWorker.shutdownNow();if(picker!=null)picker.onReceiveValue(null);localFiles.cancelTransfer();if(speech!=null){speech.stop();speech.shutdown();}if(web!=null)web.destroy();super.onDestroy();}
}
