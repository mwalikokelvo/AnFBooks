package com.thingsbook.library;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.SharedPreferences;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.json.JSONObject;

/** Account-sync requests for the library page through the native shell, so a
 *  user-entered remote HTTPS (or loopback) sync server works without widening
 *  the page CSP to arbitrary origins. Narrow by design: only the account-sync
 *  API paths/methods below, only to the server the user entered (the panel
 *  remembers the exact address; this shell consents per origin), no URL
 *  credentials, no cookies, no redirects.
 *  Bodies are the client's already-encrypted JSON. */
final class AccountSync {
 private static final int LIMIT=16*1024*1024,TIMEOUT=60000;

 static String server(String value){
  try{
   String text=value==null?"":value.trim();
   URI u=new URI(text);
   String host=u.getHost()==null?null:u.getHost().toLowerCase(Locale.ROOT);
   if(host==null||u.getUserInfo()!=null||u.getRawQuery()!=null||u.getRawFragment()!=null||text.length()>500)return null;
   boolean loopback=host.equals("localhost")||host.equals("127.0.0.1")||host.equals("::1");
   String scheme=u.getScheme()==null?"":u.getScheme().toLowerCase(Locale.ROOT);
   if(!"https".equals(scheme)&&!("http".equals(scheme)&&loopback))return null;
   return text.replaceAll("/+$","");
  }catch(Exception e){return null;}
 }

 // The complete account-sync API surface. Anything else is refused, so
 // this bridge can never become a general-purpose request proxy.
 static boolean allowedCall(String method,String path){
  if(method==null||path==null||path.length()>200||path.contains("?")||path.contains("#"))return false;
  if(method.equals("POST")){
   if(path.equals("/api/account/register")||path.equals("/api/account/login")
     ||path.equals("/api/account/salt")||path.equals("/api/account/reset")
     ||path.equals("/api/account/signout-everywhere")
     ||path.equals("/api/account/passkey/register/options")
     ||path.equals("/api/account/passkey/register/verify")
     ||path.equals("/api/account/passkey/login/options")
     ||path.equals("/api/account/passkey/login/verify"))return true;
   if(path.matches("/api/account/devices/[A-Za-z0-9._-]{1,100}/revoke"))return true;
  }
  if(method.equals("GET")&&(path.equals("/api/account/devices")||path.equals("/api/account/export")))return true;
  if(method.equals("DELETE")&&path.equals("/api/account"))return true;
  // Reads span namespaces (proof/reset); this app writes only its own.
  if(method.equals("GET")&&path.matches("/api/sync/(anf|books|spanish|kevoroom)"))return true;
  if(method.equals("PUT")&&path.equals("/api/sync/books"))return true;
  return false;
 }

 // Shell-side consent registry: remote origins the user approved in
 // the native dialog. Page script alone cannot add one; forget
 // revokes. Loopback needs no consent, matching the panel.
 private static SharedPreferences prefs(Context context){
  return context.getSharedPreferences("account-sync-consent",Context.MODE_PRIVATE);
 }
 static void forgetOrigin(Context context,String origin){
  if(context==null||origin==null)return;
  Set<String> set=new HashSet<>(prefs(context).getStringSet("origins",new HashSet<>()));
  // Sweep case-insensitively: a mixed-case entry stored by an
  // older build must still be revocable by forget.
  set.removeIf(entry->entry.equalsIgnoreCase(origin));
  prefs(context).edit().putStringSet("origins",set).apply();
 }
 private static boolean shellConsent(Activity activity,String base)throws IOException{
  URI u;
  try{u=new URI(base);}catch(Exception e){return false;}
  // Host case is normalised so the stored origin always matches
  // the lowercased origin the panel passes to forget.
  String host=u.getHost()==null?null:u.getHost().toLowerCase(Locale.ROOT);
  boolean loopback="localhost".equals(host)||"127.0.0.1".equals(host)||"::1".equals(host);
  if(!"https".equalsIgnoreCase(u.getScheme())||loopback)return true;
  if(host==null||activity==null||activity.isFinishing()||activity.isDestroyed())return false;
  String origin="https://"+(host.contains(":")?"["+host+"]":host)+(u.getPort()>0?":"+u.getPort():"");
  if(prefs(activity).getStringSet("origins",new HashSet<>()).contains(origin))return true;
  // Native dialog on the UI thread; this worker thread waits, but
  // never forever: a finishing activity or an ignored dialog
  // refuses the request instead of wedging the sync worker.
  CountDownLatch latch=new CountDownLatch(1);
  boolean[] approved={false};
  AlertDialog[] dialog={null};
  long deadline=System.currentTimeMillis()+60000;
  activity.runOnUiThread(()->{
   if(activity.isFinishing()||activity.isDestroyed()){latch.countDown();return;}
   dialog[0]=new AlertDialog.Builder(activity)
   .setTitle("Account sync server")
   .setMessage("Connect AnF Books to your sync server at "+origin+"?\n\n"
     +"It will send your account email, a password proof (never the password), "
     +"and your library metadata encrypted on this device. This app shell "
     +"approves the server origin (scheme, host and port) and will only contact "
     +"that origin for account sync; the Account sync panel remembers the exact "
     +"address you entered. You can forget it later in Account sync.")
   .setPositiveButton("Connect",(d,which)->{
     // A tap after the refusal deadline is not consent for a
     // request already refused; it must not store approval either.
     if(System.currentTimeMillis()>deadline){latch.countDown();return;}
     approved[0]=true;
     Set<String> set=new HashSet<>(prefs(activity).getStringSet("origins",new HashSet<>()));
     set.add(origin);
     prefs(activity).edit().putStringSet("origins",set).apply();
     latch.countDown();})
   .setNegativeButton("Cancel",(d,which)->latch.countDown())
   .setOnCancelListener(d->latch.countDown())
   .show();});
  try{
   if(!latch.await(60,TimeUnit.SECONDS)){
    // Refusal means refusal: dismiss the still-showing dialog so
    // no late tap can approve the next sync unseen.
    activity.runOnUiThread(()->{if(dialog[0]!=null)dialog[0].dismiss();});
    return false;
   }
  }catch(InterruptedException e){Thread.currentThread().interrupt();return false;}
  return approved[0];
 }

 /** Returns {"status":…,"bodyText":…} or {"error":plain message} as JSON text. */
 static String request(Activity activity,JSONObject value){
  try{
   String base=server(value.optString("server"));
   if(base==null)throw new IOException("Enter the sync server address: an https address, or http on this device (localhost).");
   if(!shellConsent(activity,base))
    throw new IOException("Connection to that sync server was not approved in the app, so nothing was sent there.");
   String method=value.optString("method"),path=value.optString("path");
   if(!allowedCall(method,path))throw new IOException("Invalid account-sync request.");
   String token=value.has("token")&&!value.isNull("token")?value.optString("token"):null;
   if(token!=null&&(token.isEmpty()||token.length()>4096||token.matches("(?s).*[\\u0000-\\u001f].*")))
     throw new IOException("Invalid account-sync request.");
   String bodyText=value.has("bodyText")&&!value.isNull("bodyText")?value.optString("bodyText"):null;
   byte[] body=null;
   if(bodyText!=null){
    body=bodyText.getBytes(StandardCharsets.UTF_8);
    if(body.length>LIMIT)throw new IOException("The account-sync request is too large.");
   }
   HttpURLConnection c=(HttpURLConnection)new URL(base+path).openConnection();
   try{
    c.setInstanceFollowRedirects(false);c.setConnectTimeout(TIMEOUT);c.setReadTimeout(TIMEOUT);
    c.setUseCaches(false);c.setRequestMethod(method);
    c.setRequestProperty("Accept","application/json");
    if(token!=null)c.setRequestProperty("Authorization","Bearer "+token);
    if(body!=null){
     c.setDoOutput(true);c.setRequestProperty("Content-Type","application/json");
     c.setFixedLengthStreamingMode(body.length);
     try(OutputStream out=c.getOutputStream()){out.write(body);}
    }
    int status;
    try{status=c.getResponseCode();}
    catch(IOException e){throw new IOException("Could not reach the sync server.");}
    if(c.getContentLengthLong()>LIMIT)throw new IOException("The sync server sent too much data.");
    InputStream in=status>=400?c.getErrorStream():c.getInputStream();
    String reply="";
    if(in!=null){
     ByteArrayOutputStream out=new ByteArrayOutputStream();
     try(InputStream stream=in){
      byte[] buffer=new byte[8192];int read;
      while((read=stream.read(buffer))!=-1){
       if(out.size()+read>LIMIT)throw new IOException("The sync server sent too much data.");
       out.write(buffer,0,read);
      }
     }
     reply=out.toString("UTF-8");
    }
    return new JSONObject().put("status",status).put("bodyText",reply).toString();
   }finally{c.disconnect();}
  }catch(IOException e){return error(e.getMessage());}
  catch(Exception e){return error("Could not reach the sync server.");}
 }
 private static String error(String message){
  try{return new JSONObject().put("error",message).toString();}
  catch(Exception e){return "{}";}
 }
}
