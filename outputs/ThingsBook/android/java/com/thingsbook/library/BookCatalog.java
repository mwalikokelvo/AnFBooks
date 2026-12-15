package com.thingsbook.library;

import android.net.Uri;
import android.webkit.WebResourceResponse;
import java.io.*;
import java.net.*;
import java.util.*;

/** Narrow, cookie-free HTTPS transport for user-initiated legal free-book
 * catalogs: Project Gutenberg, Standard Ebooks, Open Library. */
final class BookCatalog {
 private static Map<String,String> params(URI u,String... keys)throws Exception{
  Map<String,String> out=new HashMap<>();String query=u.getRawQuery();
  if(query!=null&&!query.isEmpty())for(String part:query.split("&")){String[] pair=part.split("=",2);String k=URLDecoder.decode(pair[0],"UTF-8"),v=pair.length>1?URLDecoder.decode(pair[1],"UTF-8"):"";if(!Arrays.asList(keys).contains(k)||out.containsKey(k))return null;out.put(k,v);}
  return out;
 }
 static boolean allowed(String value){try{
  URI u=new URI(value);String host=u.getHost(),path=u.getRawPath();
  if(!"https".equals(u.getScheme())||host==null||u.getPort()!=-1||u.getUserInfo()!=null||u.getFragment()!=null||value.length()>1600)return false;
  if("www.gutenberg.org".equals(host)){
   if("/ebooks/search.opds/".equals(path)){Map<String,String> p=params(u,"query","start_index");if(p==null)return false;String q=p.get("query"),s=p.get("start_index");return(q==null||q.length()<=160)&&(s==null||s.matches("\\d{1,5}"));}
   if(u.getRawQuery()!=null)return false;
   return path.matches("/ebooks/[1-9]\\d{0,6}\\.(?:opds|epub\\.(?:images|noimages)|epub3\\.images|txt\\.utf-8)")||path.matches("/cache/epub/[1-9]\\d{0,6}/(?:pg[1-9]\\d{0,6}[a-zA-Z0-9._-]*\\.(?:epub|txt)|pg[1-9]\\d{0,6}\\.cover\\.(?:small|medium)\\.jpg)")||path.matches("/files/[1-9]\\d{0,6}/[a-zA-Z0-9._-]+\\.(?:epub|txt)");}
  if("gutendex.com".equals(host)){if(!"/books".equals(path))return false;Map<String,String> p=params(u,"search","copyright","page");if(p==null||!"false".equals(p.get("copyright")))return false;String q=p.get("search"),pg=p.get("page");return(q==null||q.length()<=160)&&(pg==null||pg.matches("[1-9]\\d{0,3}"));}
  if("standardebooks.org".equals(host)){
   if("/feeds/atom/new-releases".equals(path))return u.getRawQuery()==null;
   return path.matches("/ebooks/[a-z0-9-]+/[a-z0-9-]+(?:/[a-z0-9-]+)?/downloads/[a-z0-9_-]+\\.epub")&&"source=download".equals(u.getRawQuery());}
  if("openlibrary.org".equals(host)){
   if("/search.json".equals(path)){Map<String,String> p=params(u,"q","page","limit","fields");if(p==null)return false;String q=p.get("q"),pg=p.get("page"),lim=p.get("limit"),f=p.get("fields");return(q==null||q.length()<=160)&&(pg==null||pg.matches("[1-9]\\d{0,3}"))&&(lim==null||lim.matches("(?:[1-9]|1\\d|20)"))&&(f==null||f.equals("key,title,author_name,cover_i,ia,ebook_access,language,first_publish_year,subject,availability"));}
   if(path.matches("/trending/(?:daily|weekly|monthly|yearly)\\.json")||path.matches("/subjects/[a-z0-9_]{1,80}\\.json")){Map<String,String> p=params(u,"limit");if(p==null)return false;String lim=p.get("limit");return lim==null||lim.matches("(?:[1-9]|1\\d|20)");}
   return false;}
  if("covers.openlibrary.org".equals(host))return u.getRawQuery()==null&&path.matches("/b/id/[1-9]\\d{0,12}-M\\.jpg");
  if("archive.org".equals(host)){java.util.regex.Matcher m=java.util.regex.Pattern.compile("^/download/([A-Za-z0-9][A-Za-z0-9._-]{0,100})/([A-Za-z0-9][A-Za-z0-9._-]{0,100})_djvu\\.txt$").matcher(path);return u.getRawQuery()==null&&m.matches()&&m.group(1).equals(m.group(2));}
  return false;
 }catch(Exception e){return false;}}
 private static String kind(String value){try{URI u=new URI(value);String path=u.getRawPath();if(path.contains(".opds")||path.startsWith("/feeds/atom/"))return "feed";if("gutendex.com".equals(u.getHost())||"openlibrary.org".equals(u.getHost()))return "json";if(path.endsWith(".jpg"))return "image";return "file";}catch(Exception e){return "file";}}
 static WebResourceResponse response(int code,String mime,byte[] bytes){Map<String,String> h=new HashMap<>();h.put("Cache-Control","no-store");h.put("X-Content-Type-Options","nosniff");return new WebResourceResponse(mime,"UTF-8",code,code==200?"OK":"Unavailable",h,new ByteArrayInputStream(bytes));}
 static WebResourceResponse fetch(Uri outer){
  String value=outer.getQueryParameter("url");if(outer.getQueryParameterNames().size()!=1||value==null||!allowed(value))return response(403,"text/plain",new byte[0]);
  long deadline=System.currentTimeMillis()+45000;
  try{for(int hop=0;hop<5;hop++){
   if(!allowed(value)||System.currentTimeMillis()>deadline)throw new IOException();
   HttpURLConnection c=(HttpURLConnection)new URL(value).openConnection();c.setInstanceFollowRedirects(false);c.setConnectTimeout(15000);c.setReadTimeout(15000);c.setUseCaches(false);c.setRequestProperty("User-Agent","ThingsBook/1.18.5 (user-initiated free catalog reader; contact alwaysnforeverapps@gmail.com)");c.setRequestProperty("Accept","application/atom+xml, application/json, application/epub+zip, text/plain, image/jpeg");
   try{int status=c.getResponseCode();if(Arrays.asList(301,302,303,307,308).contains(status)){String location=c.getHeaderField("Location");if(location==null)throw new IOException();value=new URL(new URL(value),location).toString();continue;}if(status!=200)throw new IOException();
    String kind=kind(value);int limit="file".equals(kind)?32*1024*1024:2*1024*1024;if(c.getContentLengthLong()>limit)throw new IOException();
    try(InputStream in=c.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){byte[] buffer=new byte[32768];try{int read;while((read=in.read(buffer))!=-1){if(System.currentTimeMillis()>deadline||out.size()+read>limit)throw new IOException();out.write(buffer,0,read);}return response(200,"feed".equals(kind)?"application/atom+xml":"json".equals(kind)?"application/json":"image".equals(kind)?"image/jpeg":"application/octet-stream",out.toByteArray());}finally{Arrays.fill(buffer,(byte)0);}}
   }finally{c.disconnect();}
  }}catch(Exception e){}
  return response(502,"text/plain","Download unavailable, timed out or over the 32 MB limit. Your library was not changed.".getBytes(java.nio.charset.StandardCharsets.UTF_8));
 }
}
