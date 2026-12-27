package com.thingsbook.library;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

/** Account-sync requests for the library page through the native shell, so a
 *  user-entered remote HTTPS (or loopback) sync server works without widening
 *  the page CSP to arbitrary origins. Narrow by design: only the account-sync
 *  API paths/methods below, only to the exact server the user entered and
 *  consented to in the panel, no URL credentials, no cookies, no redirects.
 *  Bodies are the client's already-encrypted JSON. */
final class AccountSync {
 private static final int LIMIT=16*1024*1024,TIMEOUT=60000;

 static String server(String value){
  try{
   String text=value==null?"":value.trim();
   URI u=new URI(text);
   String host=u.getHost();
   if(host==null||u.getUserInfo()!=null||u.getRawQuery()!=null||u.getRawFragment()!=null||text.length()>500)return null;
   boolean loopback=host.equals("localhost")||host.equals("127.0.0.1")||host.equals("::1");
   if(!"https".equals(u.getScheme())&&!("http".equals(u.getScheme())&&loopback))return null;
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
  if((method.equals("GET")||method.equals("PUT"))
    &&path.matches("/api/sync/(anf|books|spanish|kevoroom)"))return true;
  return false;
 }

 /** Returns {"status":…,"bodyText":…} or {"error":plain message} as JSON text. */
 static String request(JSONObject value){
  try{
   String base=server(value.optString("server"));
   if(base==null)throw new IOException("Enter the sync server address: an https address, or http on this device (localhost).");
   String method=value.optString("method"),path=value.optString("path");
   if(!allowedCall(method,path))throw new IOException("Invalid account-sync request.");
   String token=value.has("token")&&!value.isNull("token")?value.optString("token"):null;
   if(token!=null&&(token.isEmpty()||token.length()>4096||token.matches("(?s).*[\\u0000-\\u001f].*")))
     throw new IOException("Invalid account-sync request.");
   String bodyText=value.has("bodyText")&&!value.isNull("bodyText")?value.optString("bodyText"):null;
   byte[] body=null;
   if(bodyText!=null){
    if(bodyText.length()>LIMIT)throw new IOException("The account-sync request is too large.");
    body=bodyText.getBytes(StandardCharsets.UTF_8);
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
