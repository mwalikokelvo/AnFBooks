package com.thingsbook.library;
import android.content.Context;import android.os.Build;import android.webkit.WebResourceResponse;import org.json.*;import java.io.*;import java.nio.*;import java.nio.charset.StandardCharsets;import java.util.*;import java.util.concurrent.*;import java.util.concurrent.atomic.AtomicLong;
/** Offline speech and bounded RAM-only PCM transport. No recording uploads. Pack voices read
 * through Pocket (the private pack/model) when installed, else the reader uses a clearly
 * labelled device-voice fallback. An explicit Pocket choice that is not installed fails
 * plainly here, never silently substituting another engine. */
final class PersonalVoices {
 private static volatile boolean SUPPORTED=false;
 private static synchronized void initialize(Context context){if(SUPPORTED)return;if(!android.os.Process.is64Bit()||!Arrays.asList(Build.SUPPORTED_ABIS).contains("arm64-v8a"))return;try{
  File dir=new File(context.getCodeCacheDir(),"thingsbook-native");if(!dir.isDirectory()&&!dir.mkdirs())return;File library=new File(dir,"voices-9781590e22d0bbb40540795e6abd1c742bdeafac4446f3a9fe41b1107dfe4a52.so");
  if(!library.exists()||!nativeHash(library).equals("9781590e22d0bbb40540795e6abd1c742bdeafac4446f3a9fe41b1107dfe4a52")){File pending=new File(dir,"pending-"+UUID.randomUUID()+".so");boolean installed=false;try{try(InputStream in=context.getAssets().open("native/arm64-v8a/libthingsbook_voices.so");FileOutputStream out=new FileOutputStream(pending)){byte[] buffer=new byte[65536];long total=0;int n;while((n=in.read(buffer))!=-1){total+=n;if(total>9950160)throw new IOException("Invalid native runtime size");out.write(buffer,0,n);}out.getFD().sync();if(total!=9950160)throw new IOException("Incomplete native runtime");}if(!nativeHash(pending).equals("9781590e22d0bbb40540795e6abd1c742bdeafac4446f3a9fe41b1107dfe4a52")||!pending.setReadOnly())throw new IOException("Native runtime integrity failure");if(library.exists()&&!library.delete())throw new IOException("Native runtime replacement failed");if(!pending.renameTo(library))throw new IOException("Native runtime installation failed");installed=true;}finally{if(!installed)pending.delete();}}
  if(!library.setReadOnly())return;System.load(library.getAbsolutePath());SUPPORTED=true;
 }catch(Exception|LinkageError ignored){SUPPORTED=false;}}
 private static String nativeHash(File file)throws Exception{if(file.length()!=9950160)return "";java.security.MessageDigest digest=java.security.MessageDigest.getInstance("SHA-256");try(InputStream in=new FileInputStream(file)){byte[] b=new byte[65536];int n;while((n=in.read(b))!=-1)digest.update(b,0,n);}return PersonalVoicePack.hex(digest.digest());}
 static boolean arm64(){return android.os.Process.is64Bit()&&Arrays.asList(Build.SUPPORTED_ABIS).contains("arm64-v8a");}
 static native boolean load(String directory);static native float[] synthesize(String text,byte[] state,long epoch);static native byte[] deriveState(String audioPath);static native long generation();static native void cancel();static native void dispose();
 interface Reply{void done(String id,JSONObject value,String error);}
 private final Context context;private final PersonalVoicePack pack;private final ExecutorService worker=Executors.newSingleThreadExecutor();private final Map<String,byte[]> derived=new ConcurrentHashMap<>();private final AtomicLong epoch=new AtomicLong();private final Map<String,byte[]> audio=new LinkedHashMap<>();private volatile boolean loaded=false;private final Reply reply;
 PersonalVoices(Context context,Reply r){initialize(context);this.context=context.getApplicationContext();pack=new PersonalVoicePack(context);reply=r;}
 // The Kevo voice pack, mirrored from vendor/voice-pack.js (a test pins the two together):
 // neural id -> {shipped sample asset file, display name}. With the private voice model
 // installed, each pack voice is derived from its sample on first use and reads in the real
 // pack voice; the model is never downloaded, and without it the reader uses a clearly
 // labelled device-voice fallback.
 static final Map<String,String[]> PACK=new LinkedHashMap<>();static{
  PACK.put("pack-owner",new String[]{"Kevo - Young & deep.mp3","Kevo (Young & Deep)"});
  PACK.put("pack-nath-british-calm",new String[]{"Nath - engaging, british and calm.mp3","Nath (British & Calm)"});
  PACK.put("pack-burt-deep-smooth",new String[]{"Burt - deep, smooth and clear.mp3","Burt (Deep, Smooth & Clear)"});
  PACK.put("pack-dav-movie-trailer",new String[]{"Dav - movie trailer narrator.mp3","Dav (Movie Trailer Narrator)"});
  PACK.put("pack-cart-rugged",new String[]{"Cart - rich, smooth and rugged.mp3","Cart (Rich, Smooth & Rugged)"});
  PACK.put("pack-bria-resonant",new String[]{"Bria - deep, resonant and comforting.mp3","Bria (Deep, Resonant & Comforting)"});
  PACK.put("pack-jean-audiobook",new String[]{"Jean - audiobook narrator.mp3","Jean (Audiobook Narrator)"});
  PACK.put("pack-aust-raspy",new String[]{"Aust - deep, raspy and authentic.wav","Aust (Deep, Raspy & Authentic)"});
  PACK.put("pack-bra-gentle",new String[]{"Bra - romantic & gentle.mp3","Bra (Gentle & Romantic)"});
  PACK.put("pack-lil-velvety",new String[]{"Lil - velvety actress.mp3","Lil (Velvety Actress)"});
  PACK.put("pack-seraf-sensual",new String[]{"Seraf - sensual temptress.mp3","Seraf (Melodic & Warm)"});
  PACK.put("pack-husky-bold",new String[]{"Husky, engaging and bold.mp3","Husky (Engaging & Bold)"});
  PACK.put("pack-grandpa",new String[]{"grandpa.mp3","Grandpa (Wise & Gentle)"});
  PACK.put("pack-thili-espanol",new String[]{"Thili - Español cinematic storyteller.mp3","Thili (Español · Cinematic Storyteller)"});
  PACK.put("pack-llive-espanol",new String[]{"Llive - Español friendly southern narrator.mp3","Llive (Español · Friendly Southern Narrator)"});
  PACK.put("pack-rosa-espanol",new String[]{"Rosa - Español cozy, soft and intimate.mp3","Rosa (Español · Cozy, Soft & Intimate)"});
  PACK.put("pack-yil-espanol",new String[]{"Yil - Español storyteller.mp3","Yil (Español · Storyteller)"});
  PACK.put("pack-flo-espanol",new String[]{"Flo - Español polished and confident.mp3","Flo (Español · Polished & Confident · short sample)"});
 }
 private boolean pocketInstalled(){return SUPPORTED&&pack.installed();}
 // The engine a pack voice must use, honouring the reader's choice. Auto and Pocket
 // both mean Pocket here; explicit but unavailable, Auto without Pocket, and unknown
 // values all throw plainly so no substitute engine ever speaks behind the user's back.
 private String packEngine(String requested)throws IOException{String engine=requested==null||requested.isEmpty()?"auto":requested;if("pocket".equals(engine)||"auto".equals(engine)){if(!pocketInstalled())throw new IOException("Pocket is not installed on this device, so it cannot read this pack voice. Install the private Pocket pack, or use the labelled device-voice fallback.");return "pocket";}throw new IOException("Unknown pack voice engine. Choose Auto or Pocket.");}
 private void personalEngine(String requested)throws IOException{String engine=requested==null||requested.isEmpty()?"auto":requested;if(!"auto".equals(engine)&&!"pocket".equals(engine))throw new IOException("Personal voices read through Pocket, not "+engine+". Choose Auto or Pocket for a personal voice.");}
 JSONArray voices(){if(!arm64())return new JSONArray();JSONArray voices=new JSONArray();try{if(SUPPORTED)voices=pack.catalog().getJSONArray("voices");}catch(Exception ignored){voices=new JSONArray();}try{if(pocketInstalled())for(Map.Entry<String,String[]> entry:PACK.entrySet())voices.put(new JSONObject().put("id",entry.getKey()).put("name",entry.getValue()[1]));}catch(Exception ignored){}return voices;}
 // The derived state for a pack voice: memory, then the sealed cache, then derivation from
 // the shipped sample with the installed model. The sample is extracted and hashed first
 // (once per process per voice; the memory hit above skips it) because the sealed cache is
 // keyed by that hash, so a replaced sample re-derives instead of reusing the old voice.
 // Callers zero the returned bytes, so always hand out a copy. An older native library
 // without deriveState fails plainly, never crashes.
 private byte[] packState(String voice)throws Exception{
  byte[] cached=derived.get(voice);if(cached!=null)return cached.clone();
  File sample=new File(context.getCacheDir(),"pack-sample-"+voice+(PACK.get(voice)[0].endsWith(".wav")?".wav":".mp3"));
  byte[] sealed=null;
  try{
   java.security.MessageDigest digest=java.security.MessageDigest.getInstance("SHA-256");
   try(InputStream in=context.getAssets().open("web/vendor/voice-pack/"+PACK.get(voice)[0]);FileOutputStream out=new FileOutputStream(sample)){byte[] buffer=new byte[65536];long total=0;int n;while((n=in.read(buffer))!=-1){total+=n;if(total>16*1024*1024)throw new IOException("Pack voice sample is too large.");digest.update(buffer,0,n);out.write(buffer,0,n);}out.getFD().sync();}
   String sampleHash=PersonalVoicePack.hex(digest.digest());
   sealed=pack.derivedState(voice,sampleHash);
   if(sealed==null){
    try{sealed=deriveState(sample.getAbsolutePath());}catch(UnsatisfiedLinkError missing){throw new IOException("The real pack voice needs the updated voice engine. Choose an offline device voice for now (fallback).");}
    if(sealed==null)throw new IOException("The pack voice could not be prepared. Choose an offline device voice for now (fallback).");
    try{PersonalVoicePack.validateState(sealed);pack.cacheDerivedState(voice,sampleHash,sealed);}catch(Exception e){Arrays.fill(sealed,(byte)0);throw e;}
   }
  }finally{sample.delete();}
  derived.put(voice,sealed);return sealed.clone();
 }
 String status(){try{return new JSONObject().put("supported",SUPPORTED).put("voices",voices()).put("loaded",loaded).put("pocket",new JSONObject().put("installed",pocketInstalled())).toString();}catch(Exception e){return "{}";}}
 private void fresh(long value)throws IOException{if(epoch.get()!=value)throw new IOException("Personal narration cancelled.");}
 private void ready(long value)throws Exception{fresh(value);if(!SUPPORTED)throw new IOException("Personal voices require a compatible64-bit ARM Android device. Offline system voices remain available.");if(!loaded){pack.verifyModels(()->fresh(value));if(!load(pack.modelDirectory()))throw new IOException("The local voice model could not open.");fresh(value);loaded=true;}}
 void request(String id,JSONObject message){final long current=epoch.get(),nativeEpoch=SUPPORTED?generation():0;worker.execute(()->{JSONObject value=null;String error=null;float[] pcm=null;byte[] state=null,wav=null;boolean stored=false;try{fresh(current);String action=message.optString("action");if("warm".equals(action)){String warmVoice=message.optString("voice");if(PACK.containsKey(warmVoice))packEngine(message.optString("engine"));else personalEngine(message.optString("engine"));ready(current);if(PACK.containsKey(warmVoice)){byte[] warmState=packState(warmVoice);Arrays.fill(warmState,(byte)0);fresh(current);}value=new JSONObject().put("ready",true);}else if("synthesize".equals(action)){String text=message.optString("text"),voice=message.optString("voice");if(text.trim().isEmpty()||text.length()>600)throw new IOException("Choose a shorter reading passage.");if("heading".equals(message.optString("kind"))&&!text.matches("(?s).*[.!?:;]$"))text+=".";if(PACK.containsKey(voice))packEngine(message.optString("engine"));else personalEngine(message.optString("engine"));ready(current);state=PACK.containsKey(voice)?packState(voice):pack.state(voice);fresh(current);pcm=synthesize(text,state,nativeEpoch);fresh(current);if(pcm==null||pcm.length==0||pcm.length>720000)throw new IOException("Personal voice returned an invalid audio segment.");wav=new byte[44+pcm.length*2];ByteBuffer b=ByteBuffer.wrap(wav).order(ByteOrder.LITTLE_ENDIAN);b.put("RIFF".getBytes(StandardCharsets.US_ASCII)).putInt(wav.length-8).put("WAVEfmt ".getBytes(StandardCharsets.US_ASCII)).putInt(16).putShort((short)1).putShort((short)1).putInt(24000).putInt(48000).putShort((short)2).putShort((short)16).put("data".getBytes(StandardCharsets.US_ASCII)).putInt(pcm.length*2);for(float sample:pcm){if(!Float.isFinite(sample))throw new IOException("Personal narration contained invalid audio.");b.putShort((short)Math.round(Math.max(-1f,Math.min(1f,sample))*32767));}String ticket=UUID.randomUUID().toString();synchronized(audio){fresh(current);if(audio.size()>=3){Arrays.fill(wav,(byte)0);throw new IOException("Finish or stop the current narration before preparing more audio.");}audio.put(ticket,wav);stored=true;}value=new JSONObject().put("ticket",ticket);}else throw new IOException("Unsupported personal voice action.");}
 catch(Exception|LinkageError e){error=e instanceof IOException?e.getMessage():"Personal voice preparation failed. Check the private pack or choose an offline device voice.";}finally{if(state!=null)Arrays.fill(state,(byte)0);if(pcm!=null)Arrays.fill(pcm,0f);if(wav!=null&&!stored)Arrays.fill(wav,(byte)0);}if(epoch.get()==current)reply.done(id,value,error);});}
 void stop(boolean release){epoch.incrementAndGet();if(SUPPORTED)cancel();synchronized(audio){for(byte[] bytes:audio.values())Arrays.fill(bytes,(byte)0);audio.clear();}if(release){worker.execute(()->{if(SUPPORTED)dispose();loaded=false;});}}
 void release(String ticket){synchronized(audio){byte[] bytes=audio.remove(ticket);if(bytes!=null)Arrays.fill(bytes,(byte)0);}}
 void install(InputStream input,String id){stop(true);final long value=epoch.get();worker.execute(()->{try(InputStream source=input){fresh(value);int count=pack.install(source,()->fresh(value));fresh(value);reply.done(id,new JSONObject().put("installed",count),null);}catch(Exception e){if(epoch.get()==value)reply.done(id,null,"Private voice installation did not finish. The previous installed pack is preserved; check free space and use the supplied AnF Books pack.");}});}
 WebResourceResponse serve(String ticket,String range){byte[] bytes;synchronized(audio){byte[] source=audio.get(ticket);if(source==null)return BookCatalog.response(404,"text/plain",new byte[0]);bytes=source.clone();}int start=0,end=bytes.length-1,status=200;Map<String,String> headers=new HashMap<>();headers.put("Accept-Ranges","bytes");headers.put("Cache-Control","no-store");headers.put("X-Content-Type-Options","nosniff");if(range!=null&&!range.isEmpty()){try{if(!range.matches("bytes=[0-9]+-[0-9]*"))throw new IOException();String[] parts=range.substring(6).split("-",-1);start=Integer.parseInt(parts[0]);end=parts[1].isEmpty()?end:Math.min(end,Integer.parseInt(parts[1]));if(start>end||start>=bytes.length)throw new IOException();status=206;headers.put("Content-Range","bytes "+start+"-"+end+"/"+bytes.length);}catch(Exception e){Arrays.fill(bytes,(byte)0);return BookCatalog.response(416,"text/plain",new byte[0]);}}headers.put("Content-Length",String.valueOf(end-start+1));final byte[] owned=bytes;InputStream stream=new ByteArrayInputStream(bytes,start,end-start+1){@Override public void close()throws IOException{Arrays.fill(owned,(byte)0);super.close();}};return new WebResourceResponse("audio/wav",null,status,status==206?"Partial Content":"OK",headers,stream);}
 void close(){stop(true);worker.shutdown();}
}
