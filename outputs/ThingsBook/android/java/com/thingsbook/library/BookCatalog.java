package com.thingsbook.library;

import android.net.Uri;
import android.webkit.WebResourceResponse;
import java.io.*;
import java.net.*;
import java.util.*;

/** Narrow, cookie-free HTTPS transport for user-initiated legal free-book
 * catalogs and user-added reading feeds. */
final class BookCatalog {
 private static Map<String,String> params(URI u,String... keys)throws Exception{
  Map<String,String> out=new HashMap<>();String query=u.getRawQuery();
  if(query!=null&&!query.isEmpty())for(String part:query.split("&")){String[] pair=part.split("=",2);String k=URLDecoder.decode(pair[0],"UTF-8"),v=pair.length>1?URLDecoder.decode(pair[1],"UTF-8"):"";if(!Arrays.asList(keys).contains(k)||out.containsKey(k))return null;out.put(k,v);}
  return out;
 }
 // Free Shelf official sites, pinned EXACTLY (generated from the catalogue
 // in outputs/ThingsBook/vendor/free-shelf.js by
 // work/generate-free-shelf-allowlists.cjs — never hand-edit the block;
 // a test pins the sets equal and runs the generator --check in CI).
 // free-shelf-urls:start
 static final String[] FREE_SHELF_URLS={
  "https://www.gutenberg.org/",
  "https://standardebooks.org/",
  "https://en.wikisource.org/",
  "https://www.fadedpage.com/",
  "https://www.globalgreyebooks.com/",
  "https://www.loyalbooks.com/",
  "https://archive.org/",
  "https://openlibrary.org/",
  "https://dp.la/",
  "https://publicdomainreview.org/",
  "https://openstax.org/",
  "https://en.wikibooks.org/",
  "https://www.hathitrust.org/",
  "https://librivox.org/",
  "https://freeclassicaudiobooks.com/",
  "https://www.storynory.com/",
  "https://www.openculture.com/freeaudiobooks",
  "https://libbyapp.com/",
  "https://www.hoopladigital.com/",
  "https://www.audiobookshelf.org/",
  "https://www.khanacademy.org/",
  "https://ocw.mit.edu/",
  "https://www.edx.org/",
  "https://www.open.edu/openlearn/",
  "https://www.saylor.org/",
  "https://oyc.yale.edu/",
  "https://thecrashcourse.com/",
  "https://www.classcentral.com/",
  "https://libretexts.org/",
  "https://phet.colorado.edu/",
  "https://www.languagetransfer.org/complete-spanish",
  "https://fsi-languages.yojik.eu/",
  "https://www.dreamingspanish.com/",
  "https://cvc.cervantes.es/",
  "https://www.cervantesvirtual.com/",
  "https://www.bne.es/en",
  "https://www.wordreference.com/",
  "https://calibre-ebook.com/",
  "https://koreader.rocks/",
  "https://readest.com/",
  "https://apps.ankiweb.net/",
  "https://handbrake.fr/",
  "https://chatgpt.com/",
  "https://claude.ai/",
  "https://gemini.google.com/",
  "https://ollama.com/",
  "https://tubitv.com/",
  "https://pluto.tv/",
  "https://www.kanopy.com/",
  "https://www.arte.tv/en/",
  "https://plus.nasa.gov/",
  "https://bandcamp.com/",
  "https://www.jamendo.com/",
  "https://freemusicarchive.org/",
  "https://itch.io/games/free",
  "https://store.epicgames.com/en-US/free-games",
  "https://www.gog.com/",
  "https://github.com/gorhill/uBlock",
  "https://www.privacyguides.org/",
  "https://github.com/ggml-org/llama.cpp",
  "https://ffmpeg.org/",
  "https://obsproject.com/",
  "https://www.audacityteam.org/",
  "https://basicpitch.spotify.com/",
  "https://ccrma.stanford.edu/~tzfeng/webchuck-ide/",
  "https://citizen-dj.labs.loc.gov/",
  "https://freesound.org/",
  "https://audiomack.com/",
  "https://audionautix.com/",
  "https://audius.co/",
  "https://www.deezer.com/",
  "https://hypem.com/popular",
  "https://www.jiosaavn.com/",
  "https://mirlo.space/",
  "https://www.newgrounds.com/audio",
  "https://openwhyd.org/",
  "https://www.pandora.com/",
  "https://www.soundclick.com/default.cfm",
  "https://soundcloud.com/",
  "https://open.spotify.com/",
  "https://www.bbc.com/audio",
  "https://www.iheart.com/",
  "https://www.mixcloud.com/",
  "https://tunein.com/",
  "https://somafm.com/",
  "https://radio.garden/",
  "https://www.bensound.com/",
  "https://incompetech.com/music/royalty-free/music.html",
  "https://pixabay.com/music/",
  "https://cylinders.library.ucsb.edu/index.php",
  "https://www.npr.org/series/tiny-desk-concerts/",
  "https://www.nts.live/",
  "https://podcasts.apple.com/",
  "https://www.bbc.co.uk/sounds/podcasts",
  "https://www.podbean.com/",
  "https://adp.library.ucsb.edu/index.php",
  "https://daily.bandcamp.com/",
  "https://www.bbc.co.uk/orbitmusic",
  "https://m-selig.ae.illinois.edu/ads.html",
  "https://www.gresham.ac.uk/",
  "https://oli.cmu.edu/independent-learner-courses/",
  "https://learn.saylor.org/",
  "https://kernel.org/",
  "https://www.freecodecamp.org/",
  "https://www.geeksforgeeks.org/",
  "https://scratch.mit.edu/",
  "https://kernel.org/doc/",
  "https://appinventor.mit.edu/",
  "https://www.w3schools.com/",
  "https://huggingface.co/learn",
  "https://iailab.kaist.ac.kr/teaching/deep-learning",
  "https://code.org/",
  "https://cs50.harvard.edu/x/",
  "https://missing.csail.mit.edu/",
  "https://see.stanford.edu/",
  "https://www.nist.gov/itl/applied-cybersecurity/nice/resources/online-learning-content",
  "https://data.europa.eu/apps/data-visualisation-guide/",
  "https://www.cs.usfca.edu/~galles/visualization/Algorithms.html",
  "https://developer.mozilla.org/",
  "https://www.theodinproject.com/",
  "https://www.pbs.org/video/",
  "https://f-droid.org/packages/com.ferrarid.converterpro/",
  "https://www.desmos.com/",
  "https://www.geogebra.org/",
  "https://www.symbolab.com/",
  "https://ht.ac.uk/",
  "https://www.merriam-webster.com/",
  "https://www.wiktionary.org/",
  "https://www.britannica.com/",
  "https://www.wikipedia.org/",
  "https://storm.genie.stanford.edu/",
  "https://www.mendeley.com/",
  "https://www.zotero.org/",
  "https://www.bbc.co.uk/bitesize",
  "https://quizlet.com/",
  "https://siarchives.si.edu/",
  "https://fashionhistory.fitnyc.edu/",
  "https://digital-collections.princeton.edu/",
  "https://nuremberg.law.harvard.edu/",
  "https://anzacportal.dva.gov.au/",
  "https://history.army.mil/",
  "https://www.history.uscg.mil/",
  "https://sites.pitt.edu/~dash/folktexts.html",
  "https://www.bls.gov/",
  "https://atlas.hks.harvard.edu/",
  "https://comtradeplus.un.org/",
  "https://iep.utm.edu/",
  "https://plato.stanford.edu/index.html",
  "https://data.gov/",
  "https://volcano.si.edu/",
  "https://globaledge.msu.edu/",
  "https://data.un.org/",
  "https://data.census.gov/",
  "https://www.ilc.cuhk.edu.hk/workshop/Chinese/Cantonese/OnlineCantonese/",
  "https://www.polyu.edu.hk/clc/cantonese/home/?lang=en",
  "https://humanum.arts.cuhk.edu.hk/Lexis/lexi-mf/",
  "https://dict.concised.moe.edu.tw/",
  "https://humanum.arts.cuhk.edu.hk/Lexis/Lindict/",
  "https://www.bbc.co.uk/learningenglish/",
  "https://lrc.la.utexas.edu/",
  "https://learngerman.dw.com/en/learn-german/s-9528",
  "https://www.gavo.t.u-tokyo.ac.jp/ojad/eng/pages/home",
  "https://tsunagarujp.mext.go.jp/?lang_id=EN",
  "https://www.korean.go.kr/front_eng/main.do",
  "https://gloss.dliflc.edu/",
  "https://bslsignbank.ucl.ac.uk/",
  "https://alb-accmedia.austincc.edu/signs",
  "https://projects.lib.rochester.edu/lsf-asl-app/",
  "https://www.ssc.education.ed.ac.uk/BSL/",
  "https://lesco.cenarec.go.cr/index.php/diccionariolesco",
  "https://www.artic.edu/collection",
  "https://www.nga.gov/",
  "https://www.vam.ac.uk/",
  "https://naturalhistory.si.edu/visit/virtual-tour",
  "https://persepolis.getty.edu/",
  "https://3d.si.edu/",
  "https://mcn.edu/a-guide-to-virtual-museum-resources/",
  "https://boinc.berkeley.edu/",
  "https://numberfields.asu.edu/NumberFields/",
  "https://scied.ucar.edu/interactive",
  "https://birdnet.cornell.edu/",
  "https://f-droid.org/fr/packages/org.woheller69.whobird/",
  "https://species.wikimedia.org/",
  "https://biology.arizona.edu/",
  "https://www.chem.ucla.edu/~harding/IGOC/IGOC.html",
  "https://www.chm.bris.ac.uk/motm/motm.htm",
  "https://webbook.nist.gov/chemistry/",
  "https://www.chem.rochester.edu/notvoodoo/",
  "https://pubchem.ncbi.nlm.nih.gov/",
  "https://nptel.ac.in/courses",
  "https://tutorial.math.lamar.edu/",
  "https://seeing-theory.brown.edu/",
  "https://mathworld.wolfram.com/",
  "https://www.math.umd.edu/~immortal/",
  "https://mathnet.mit.edu/",
  "https://ximera.osu.edu/mooculus",
  "https://ecg.bidmc.harvard.edu/maven/mavenmain.asp",
  "https://library.med.utah.edu/kw/pharm/hyperheart/",
  "https://3d.nih.gov/",
  "https://tmedweb.tulane.edu/pharmwiki/doku.php/start",
  "https://sites.ucsd.edu/clinicalmedguide/",
  "https://histology.leeds.ac.uk/",
  "https://www.animations.physics.unsw.edu.au/",
  "https://www.feynmanlectures.caltech.edu/",
  "https://www.cs.hmc.edu/~keller/jazz/improvisor/",
  "https://www.lpi.usra.edu/resources/apollo/",
  "https://www.esa.int/",
  "https://images.nasa.gov/",
  "https://www.isro.gov.in/",
  "https://www.nasa.gov/",
  "https://www.nasa.gov/ebooks/",
  "https://science.nasa.gov/eyes/",
  "https://science.nasa.gov/apod/",
  "https://sky.esa.int/esasky/",
  "https://exoplanetarchive.ipac.caltech.edu/",
  "https://science.nasa.gov/mission/hubble/",
  "https://science.nasa.gov/mission/webb/",
  "https://www.jpl.nasa.gov/images",
  "https://science.nasa.gov/photojournal/",
  "https://sdo.gsfc.nasa.gov/data/dashboard/",
  "https://eyes.nasa.gov/apps/exo",
  "https://www.spaceweather.gov/",
  "https://science.nasa.gov/earth/earth-observatory/",
  "https://worldview.earthdata.nasa.gov/",
  "https://slider.cira.colostate.edu/",
  "https://www.nasa.gov/spot-the-station/",
  "https://albalearning.com/",
  "https://www.cervantesvirtual.com/portales/literatura/multimedia_videoteca_signada/",
  "https://www.ellibrototal.com/ltotal/",
  "https://www.elejandria.com/",
  "https://librivox.org/search?primary_key=5&search_category=language&search_page=1&search_form=get_results&search_order=alpha",
  "https://bdh.bne.es/",
  "https://www.textos.info/",
  "https://play.cine.ar/",
  "https://watch.plex.tv/es/live-tv",
  "https://watch.plex.tv/es/on-demand/category/en-espanol",
  "https://rtvcplay.co/",
  "https://tubitv.com/category/spanish_language",
  "https://archive.org/details/audio_bookspoetry",
  "https://www.goodreads.com/",
  "https://www.librarything.com/",
  "https://www.thestorygraph.com/",
  "https://search.worldcat.org/",
  "https://apps.npr.org/best-books/",
  "https://www.e-publishing.af.mil/product-index/",
  "https://armypubs.army.mil/",
  "https://www.cia.gov/resources/publications/",
  "https://einsteinpapers.press.princeton.edu/",
  "https://eric.ed.gov/",
  "https://www.marines.mil/News/Publications/MCPEL/",
  "https://nsarchive.gwu.edu/",
  "https://pandora.nla.gov.au/",
  "https://www.presidency.ucsb.edu/",
  "https://lil.law.harvard.edu/epa-archive-mirror/",
  "https://vault.fbi.gov/",
  "https://www.ck12.org/browse/",
  "https://onlinebooks.library.upenn.edu/",
  "https://v2.sherpa.ac.uk/opendoar/",
  "https://www.academia.edu/",
  "https://digital.library.ucsb.edu/",
  "https://arxiv.org/",
  "https://repository.alt.ac.uk/view/subjects/",
  "https://www.biorxiv.org/",
  "https://authors.library.caltech.edu/",
  "https://huggingface.co/papers",
  "https://scholar.archive.org/",
  "https://core.ac.uk/",
  "https://www.medrxiv.org/",
  "https://pubmed.ncbi.nlm.nih.gov/",
  "https://www.science.gov/",
  "https://acdc.amherst.edu/",
  "https://archives.gov/",
  "https://www.diamm.ac.uk/",
  "https://quod.lib.umich.edu/e/eebogroup/",
  "https://quod.lib.umich.edu/m/moa/",
  "https://d.lib.msu.edu/",
  "https://www.perseus.tufts.edu/hopper/",
  "https://radicalscatters.unl.edu/indices.html",
  "https://nationalarchives.gov.uk/",
  "https://repository.library.brown.edu/studio/collections/library/",
  "https://neurophysics.ucsd.edu/Manuals/",
  "https://softwarefoundations.cis.upenn.edu/",
  "https://poets.org/",
  "https://open.umn.edu/opentextbooks/",
  "https://sacred-texts.com/",
  "https://biblehub.com/",
  "https://www.biblegateway.com/",
  "https://www.ccel.org/",
  "https://quran.com/",
  "https://www.sefaria.org/",
  "https://sunnah.com/",
  "https://ufdc.ufl.edu/juv",
  "https://www.loc.gov/collections/chronicling-america/titles/",
  "https://www.europeana.eu/en/collections/topic/18-newspapers",
  "https://www.loc.gov/newspapers/",
  "https://komga.org/",
  "https://abookofcreatures.com/",
  "https://academica.edu.pl/",
  "https://activisthandbook.org/",
  "https://aftergleam.app/",
  "https://algorithmsbook.com/",
  "https://www.antiquepatternlibrary.org/",
  "https://anx.anxcye.com/",
  "https://basmo.app/",
  "https://www.biodiversitylibrary.org/",
  "https://bookofshapes.com/",
  "https://www.bookstackapp.com/",
  "https://github.com/Acclorite/book-story",
  "https://www.braceletbook.com/",
  "https://github.com/edeso/bubble2",
  "https://github.com/elementdavv/chaka",
  "https://chordbook.com/",
  "https://handbook.vantage.sh/",
  "https://www.comicbookcanon.com/",
  "https://archive.org/details/computermagazines",
  "https://cronobook.com/",
  "https://arcadia.net/Cruinne/DnD/Articles/worldbuilding.html",
  "https://www.shenouda.nl/cti-handbook/",
  "https://github.com/DataExpert-io/data-engineer-handbook",
  "https://www.drawingbooks.org/",
  "https://ebookfoundation.github.io/free-programming-books/",
  "https://github.com/DrewThomasson/ebook2audiobook",
  "https://eboox.app/",
  "https://elevenreader.io/",
  "https://fable.co/",
  "https://firesidereader.com/",
  "https://fivebooks.com/",
  "https://docs.freebsd.org/en/books/handbook/",
  "https://www.gitbook.com/",
  "https://play.google.com/books",
  "https://www.gutenberg.org/browse/categories/1",
  "https://hardcover.app/",
  "https://baileysnyder.com/interactive-4d/",
  "https://archive.org/details/texts",
  "https://github.com/JellyBookOrg/JellyBook",
  "https://browse.library.kiwix.org/",
  "https://www.koodoreader.com/",
  "https://lastbook.org/",
  "https://leagueofcomicgeeks.com/",
  "https://book.leveldesignbook.com/",
  "https://librera.mobi/",
  "https://libraryofjuggling.com/",
  "https://www.librarything.com/award",
  "https://github.com/Promises/LibriSync",
  "https://archive.org/details/magazine_rack",
  "https://mangabaka.org/",
  "https://github.com/mudlej/mj_pdf",
  "https://www.mlsysbook.ai/",
  "https://www.moondownload.com/",
  "https://myanimelist.net/",
  "https://github.com/Pool-Of-Tears/Myne",
  "https://ntrs.nasa.gov/collections/pubspace",
  "https://github.com/tfonteyn/NeverTooManyBooks",
  "https://github.com/trimstray/nginx-admins-handbook",
  "https://www.novelist.app/",
  "https://novelwriter.io/",
  "https://openlibrary.org/developers/api",
  "https://openfactbook.org/",
  "https://github.com/mateusz-bak/openreads",
  "https://pinouts.org/",
  "https://www.poetryfoundation.org/",
  "https://readwise.io/read",
  "https://readera.org/",
  "https://github.com/Sav22999/sav-pdf-viewer-pro",
  "https://senseis.xmp.net/",
  "https://www.serialreader.org/",
  "https://www.spacebook.com/",
  "https://www.survivorlibrary.com/",
  "https://github.com/trimstray/the-book-of-secret-knowledge",
  "https://thebookofshaders.com/",
  "https://thecopenhagenbook.com/",
  "https://www.thegreatestbooks.org/",
  "https://philological.cal.bham.ac.uk/library.html",
  "https://typebook.lol/",
  "https://udlbook.github.io/udlbook/",
  "https://voice.woitaschek.de/",
  "https://wikibooks.org/wiki/Category:Cookbook",
  "https://github.com/terrakok/Wikwok",
  "https://archive.org/details/ConstanceA.JonesJamesD.RyanEncyclopediaOfHinduism/",
  "https://archive.org/details/EdwardA.IronsEncyclopediaOfBuddhismEncyclopediaOfWorldReligions/",
  "https://sti.nasa.gov/",
  "https://library.mondecast.com/?price=free",
  "https://producerlibrary.carrd.co/",
  "https://comicsflow.com/",
  "https://github.com/unslothai/notebooks",
  "https://speechma.com/text-to-speech",
  "https://lovevoice.ai/pricing",
  "https://www.naturalreaders.com",
  "https://voicenotebook.com/"
 };
// free-shelf-urls:end
 static boolean isFreeShelfUrl(String url){
  if(url==null||url.indexOf('\\')>=0)return false;
  for(String exact:FREE_SHELF_URLS)if(url.equals(exact))return true;
  return false;
 }
 // Dead-link checker for exact catalogue URLs only: HEAD first, redirects
 // revalidated as plain https, no cookies, body never kept. Reachable only
 // on a real upstream answer; 404/410 and network failure are unreachable;
 // anything else is unknown, never a fake green.
 static WebResourceResponse checkFreeShelf(Uri outer){
  String result="unknown";int status=0;
  try{
   if(outer.getQueryParameterNames().size()==1){
    String url=outer.getQueryParameter("url");
    if(isFreeShelfUrl(url)){
     for(int hop=0;hop<6;hop++){
      HttpURLConnection c=(HttpURLConnection)new URL(url).openConnection();
      c.setInstanceFollowRedirects(false);c.setConnectTimeout(10000);c.setReadTimeout(10000);
      c.setUseCaches(false);c.setRequestMethod("HEAD");
      c.setRequestProperty("User-Agent","ThingsBook/1.20.0 (user-initiated free-shelf link check; contact alwaysnforeverapps@gmail.com)");
      status=c.getResponseCode();
      if(status==405||status==501){
       c.disconnect();
       c=(HttpURLConnection)new URL(url).openConnection();
       c.setInstanceFollowRedirects(false);c.setConnectTimeout(10000);c.setReadTimeout(10000);
       c.setUseCaches(false);c.setRequestProperty("Range","bytes=0-0");
       c.setRequestProperty("User-Agent","ThingsBook/1.20.0 (user-initiated free-shelf link check; contact alwaysnforeverapps@gmail.com)");
       status=c.getResponseCode();
      }
      String location=c.getHeaderField("Location");c.disconnect();
      if(status==301||status==302||status==303||status==307||status==308){
       if(location==null){result="unknown";break;}
       URI next=new URI(url).resolve(location);
       if(!"https".equals(next.getScheme())||next.getPort()!=-1||next.getUserInfo()!=null||next.getHost()==null){result="unknown";break;}
       boolean priv=false;
       for(InetAddress a:InetAddress.getAllByName(next.getHost()))
        if(a.isLoopbackAddress()||a.isSiteLocalAddress()||a.isLinkLocalAddress()||a.isAnyLocalAddress()||a.isMulticastAddress())priv=true;
       if(priv){result="unknown";break;}
       url=next.toString();continue;
      }
      if(status>=200&&status<400)result="reachable";
      else if(status==404||status==410)result="unreachable";
      else result="unknown";
      break;
     }
    }
   }
  }catch(Exception e){result="unreachable";status=0;}
  String json="{\"result\":\""+result+"\",\"httpStatus\":"+status+"}";
  WebResourceResponse r=new WebResourceResponse("application/json","UTF-8",
   new ByteArrayInputStream(json.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
  Map<String,String> h=new HashMap<>();h.put("Cache-Control","no-store");h.put("X-Content-Type-Options","nosniff");r.setResponseHeaders(h);
  return r;
 }
 static boolean allowed(String value){try{
  URI u=new URI(value);String host=u.getHost(),path=u.getRawPath();
  if(!"https".equals(u.getScheme())||host==null||u.getPort()!=-1||u.getUserInfo()!=null||u.getFragment()!=null||value.length()>1600)return false;
  if("www.gutenberg.org".equals(host)){
   if("/ebooks/search.opds/".equals(path)){Map<String,String> p=params(u,"query","start_index");if(p==null)return false;String q=p.get("query"),s=p.get("start_index");return(q==null||q.length()<=160)&&(s==null||s.matches("\\d{1,5}"));}
   if(u.getRawQuery()!=null)return false;
   return path.matches("/ebooks/[1-9]\\d{0,6}\\.(?:opds|epub\\.(?:images|noimages)|epub3\\.images|txt\\.utf-8)")||path.matches("/cache/epub/[1-9]\\d{0,6}/(?:pg[1-9]\\d{0,6}[a-zA-Z0-9._-]*\\.(?:epub|txt)|pg[1-9]\\d{0,6}\\.cover\\.(?:small|medium)\\.jpg)")||path.matches("/files/[1-9]\\d{0,6}/[a-zA-Z0-9._-]+\\.(?:epub|txt)");}
  if("librivox.org".equals(host)){if(!value.matches("https://librivox\\.org/api/feed/audiobooks/\\?title=([A-Za-z0-9!~*'()._-]|%[0-9A-F]{2})+&format=json&limit=20&fields=%7Bid%2Ctitle%2Cauthors%2Clanguage%2Curl_librivox%7D"))return false;Map<String,String> p=params(u,"title","format","limit","fields");if(p==null)return false;String q=p.get("title");return q!=null&&!q.isEmpty()&&q.length()<=160&&!q.startsWith(" ")&&!q.endsWith(" ")&&q.replaceAll("[\\x00-\\x1f\\x7f\\uFFFD]","").equals(q);}
  if("gutendex.com".equals(host)){if(!"/books".equals(path))return false;Map<String,String> p=params(u,"search","copyright","page");if(p==null||!"false".equals(p.get("copyright")))return false;String q=p.get("search"),pg=p.get("page");return(q==null||q.length()<=160)&&(pg==null||pg.matches("[1-9]\\d{0,3}"));}
  if("standardebooks.org".equals(host)){
   if("/feeds/atom/new-releases".equals(path))return u.getRawQuery()==null;
   return path.matches("/ebooks/[a-z0-9-]+/[a-z0-9-]+(?:/[a-z0-9-]+)?/downloads/[a-z0-9_-]+\\.epub")&&"source=download".equals(u.getRawQuery());}
  if("openlibrary.org".equals(host)){
   if("/search.json".equals(path)){Map<String,String> p=params(u,"q","page","limit","fields");if(p==null)return false;String q=p.get("q"),pg=p.get("page"),lim=p.get("limit"),f=p.get("fields");return(q==null||q.length()<=160)&&(pg==null||pg.matches("[1-9]\\d{0,3}"))&&(lim==null||lim.matches("(?:[1-9]|1\\d|20)"))&&(f==null||f.equals("key,title,author_name,cover_i,ia,ebook_access,language,first_publish_year,subject,availability"));}
   if(path.matches("/trending/(?:daily|weekly)\\.json")){Map<String,String> p=params(u,"limit");if(p==null)return false;String lim=p.get("limit");return lim==null||lim.matches("(?:[1-9]|1\\d|20)");}
   return false;}
  if("covers.openlibrary.org".equals(host))return u.getRawQuery()==null&&path.matches("/b/id/[1-9]\\d{0,12}-M\\.jpg");
  if("openstax.org".equals(host))return ("/apps/cms/api/books/".equals(path)&&"format=json".equals(u.getRawQuery()))||("/apps/cms/api/v2/pages/30/".equals(path)&&u.getRawQuery()==null);
  if("assets.openstax.org".equals(host))return u.getRawQuery()==null&&path.matches("/oscms-prodcms/media/documents/[A-Za-z0-9][A-Za-z0-9._-]*\\.pdf");
  if("archive.org".equals(host)){java.util.regex.Matcher m=java.util.regex.Pattern.compile("^/download/([A-Za-z0-9][A-Za-z0-9._-]{0,100})/([A-Za-z0-9][A-Za-z0-9._-]{0,100})_djvu\\.txt$").matcher(path);return u.getRawQuery()==null&&m.matches()&&m.group(1).equals(m.group(2));}
  return false;
 }catch(Exception e){return false;}}

 // User-added RSS/Atom feed: https, public host, feed-looking path only.
 // Private/loopback/link-local/CGNAT IP literals, localhost, local suffixes,
 // ports and credentials refused; redirects revalidated in fetch().
 static boolean allowedFeed(String value){try{
  URI u=new URI(value);String host=u.getHost(),path=u.getRawPath();
  if(host!=null&&host.toLowerCase(Locale.ROOT).matches("(?:.*\\.)?librivox\\.org\\.?")&&u.getPath().toLowerCase(Locale.ROOT).startsWith("/api/"))return false;
  if(!"https".equals(u.getScheme())||host==null||path==null||u.getPort()!=-1||u.getUserInfo()!=null||u.getFragment()!=null||value.length()>1600)return false;
  host=host.toLowerCase(Locale.ROOT);
  if(host.equals("localhost")||host.matches(".*\\.(local|internal|home|lan)")||!host.contains(".")||host.contains(":"))return false;
  if(!host.matches("[a-z0-9-]+(\\.[a-z0-9-]+)+"))return false;
  if(!path.toLowerCase(Locale.ROOT).matches(".*(feed|rss|atom)(\\.|/|$).*")&&!path.toLowerCase(Locale.ROOT).endsWith(".xml"))return false;
  boolean numericHost=true;for(String label:host.split("\\."))if(!label.matches("\\d+")&&!label.matches("0x[0-9a-f]+"))numericHost=false;
  if(numericHost&&!host.matches("\\d+\\.\\d+\\.\\d+\\.\\d+"))return false;
  java.util.regex.Matcher ip=java.util.regex.Pattern.compile("^(\\d+)\\.(\\d+)\\.\\d+\\.\\d+$").matcher(host);
  if(ip.matches()){int a=Integer.parseInt(ip.group(1)),b=Integer.parseInt(ip.group(2));
   if(a==0||a==10||a==127||a>=224||(a==169&&b==254)||(a==172&&b>=16&&b<=31)||(a==192&&b==168)||(a==100&&b>=64&&b<=127))return false;}
  return true;
 }catch(Exception e){return false;}}
 static boolean allowedAny(String value){return allowed(value)||allowedFeed(value);}
 // Resolve-and-reject before each feed hop (residual TOCTOU: the connection
 // resolves again; pinning is out of scope, noted honestly here).
 static boolean feedHostResolvesPublic(String value){
  try{String host=new URI(value).getHost();if(host==null)return false;
   for(InetAddress a:InetAddress.getAllByName(host)){
    if(a.isLoopbackAddress()||a.isSiteLocalAddress()||a.isLinkLocalAddress()||a.isMulticastAddress()||a.isAnyLocalAddress())return false;
    byte[] b=a.getAddress();
    if(b.length==4){int x=b[0]&255,y=b[1]&255;
     if(x==0||x>=224||(x==100&&y>=64&&y<=127)||(x==192&&y==0)||(x==198&&y>=18&&y<=19))return false;}
    if(b.length==16){
     if((b[0]&0xfe)==0xfc)return false; // unique-local fc00::/7
     boolean mapped=true;for(int i=0;i<10;i++)if(b[i]!=0)mapped=false;
     if(mapped&&(b[10]&255)==255&&(b[11]&255)==255){int x=b[12]&255,y=b[13]&255;
      if(x==0||x==10||x==127||x>=224||(x==169&&y==254)||(x==172&&y>=16&&y<=31)||(x==192&&y==168)||(x==100&&y>=64&&y<=127)||(x==192&&y==0)||(x==198&&y>=18&&y<=19))return false;}
    }
   }
   return true;
  }catch(Exception e){return false;}
 }
 private static String kind(String value){try{if(!allowed(value))return "feed";URI u=new URI(value);String path=u.getRawPath();if(path.contains(".opds")||path.startsWith("/feeds/atom/"))return "feed";if("librivox.org".equals(u.getHost())||"gutendex.com".equals(u.getHost())||"openlibrary.org".equals(u.getHost())||"openstax.org".equals(u.getHost()))return "json";if(path.endsWith(".jpg"))return "image";return "file";}catch(Exception e){return "file";}}
 static WebResourceResponse response(int code,String mime,byte[] bytes){Map<String,String> h=new HashMap<>();h.put("Cache-Control","no-store");h.put("X-Content-Type-Options","nosniff");return new WebResourceResponse(mime,"UTF-8",code,code==200?"OK":"Unavailable",h,new ByteArrayInputStream(bytes));}
// User-approved link audio: the player streams a direct-audio link the
 // user explicitly consented to (rights + exact origin, stored sealed in
 // the app) through this same-origin route, so the page policy never
 // widens beyond media-src 'self'. Every hop is revalidated: https
 // only, no credentials/ports, public host resolving to public
 // addresses, audio-file path, audio content type, no cookies. Range
 // requests pass through so seeking works without downloading first.
 static boolean allowedMedia(String value){try{
  URI u=new URI(value);String host=u.getHost(),path=u.getRawPath();
  if(!"https".equals(u.getScheme())||host==null||path==null||u.getPort()!=-1||u.getUserInfo()!=null||u.getFragment()!=null||value.length()>1600)return false;
  host=host.toLowerCase(Locale.ROOT);
  if(host.equals("localhost")||host.matches(".*\\.(local|internal|home|lan)")||!host.contains(".")||host.contains(":"))return false;
  if(!host.matches("[a-z0-9-]+(\\.[a-z0-9-]+)+"))return false;
  boolean numericHost=true;for(String label:host.split("\\."))if(!label.matches("\\d+")&&!label.matches("0x[0-9a-f]+"))numericHost=false;
  if(numericHost&&!host.matches("\\d+\\.\\d+\\.\\d+\\.\\d+"))return false;
  java.util.regex.Matcher ip=java.util.regex.Pattern.compile("^(\\d+)\\.(\\d+)\\.\\d+\\.\\d+$").matcher(host);
  if(ip.matches()){int a=Integer.parseInt(ip.group(1)),b=Integer.parseInt(ip.group(2));
   if(a==0||a==10||a==127||a>=224||(a==169&&b==254)||(a==172&&b>=16&&b<=31)||(a==192&&b==168)||(a==100&&b>=64&&b<=127)||(a==192&&b==0)||(a==198&&b>=18&&b<=19))return false;}
  return path.toLowerCase(Locale.ROOT).matches(".*\\.(mp3|m4a|m4b|ogg|oga|opus|wav|flac|aac)");
 }catch(Exception e){return false;}}
 private static String mediaType(String value){
  String path=value.toLowerCase(Locale.ROOT);
  int query=path.indexOf('?');if(query>=0)path=path.substring(0,query);
  if(path.endsWith(".mp3"))return "audio/mpeg";
  if(path.endsWith(".m4a")||path.endsWith(".m4b"))return "audio/mp4";
  if(path.endsWith(".ogg")||path.endsWith(".oga"))return "audio/ogg";
  if(path.endsWith(".opus"))return "audio/opus";
  if(path.endsWith(".wav"))return "audio/wav";
  if(path.endsWith(".flac"))return "audio/flac";
  if(path.endsWith(".aac"))return "audio/aac";
  return "application/octet-stream";
 }
 static WebResourceResponse fetchMedia(Uri outer,String range){
  String value=outer.getQueryParameter("url");
  if(outer.getQueryParameterNames().size()!=1||value==null||!allowedMedia(value))return response(403,"text/plain",new byte[0]);
  if(range!=null&&!range.matches("bytes=\\d*-\\d*"))return response(403,"text/plain",new byte[0]);
  try{for(int hop=0;hop<5;hop++){
   if(!allowedMedia(value)||!feedHostResolvesPublic(value))throw new IOException();
   HttpURLConnection c=(HttpURLConnection)new URL(value).openConnection();
   c.setInstanceFollowRedirects(false);c.setConnectTimeout(15000);c.setReadTimeout(30000);c.setUseCaches(false);
   c.setRequestProperty("User-Agent","ThingsBook/1.20.0 (user-approved link audio; contact alwaysnforeverapps@gmail.com)");
   c.setRequestProperty("Accept","audio/*");
   if(range!=null)c.setRequestProperty("Range",range);
   int status=c.getResponseCode();
   if(Arrays.asList(301,302,303,307,308).contains(status)){
    String location=c.getHeaderField("Location");c.disconnect();
    if(location==null)throw new IOException();
    value=new URL(new URL(value),location).toString();continue;
   }
   if(status!=200&&status!=206&&status!=416){c.disconnect();throw new IOException();}
   if(c.getContentLengthLong()>2L*1024*1024*1024){c.disconnect();throw new IOException();}
   String upstream=c.getContentType();
   if(status!=416&&upstream!=null){
    String type=upstream.split(";")[0].trim().toLowerCase(Locale.ROOT);
    if(!type.startsWith("audio/")&&!type.equals("application/octet-stream")&&!type.equals("binary/octet-stream")){c.disconnect();throw new IOException();}
   }
   Map<String,String> h=new HashMap<>();
   h.put("Cache-Control","no-store");h.put("X-Content-Type-Options","nosniff");h.put("Accept-Ranges","bytes");
   String contentRange=c.getHeaderField("Content-Range");if(contentRange!=null)h.put("Content-Range",contentRange);
   // A 416 carries an empty body here: never copy the upstream length,
   // or the WebView waits for bytes that will not arrive.
   long length=c.getContentLengthLong();if(status!=416&&length>=0)h.put("Content-Length",String.valueOf(length));
   InputStream in=status==416?new ByteArrayInputStream(new byte[0]):new CappedInputStream(c.getInputStream());
   return new WebResourceResponse(mediaType(value),"UTF-8",status,status==206?"Partial Content":status==416?"Range Not Satisfiable":"OK",h,in);
  }}catch(Exception e){}
  return response(502,"text/plain","The approved audio could not be streamed. Your library was not changed.".getBytes(java.nio.charset.StandardCharsets.UTF_8));
 }
 // In-stream byte cap for link audio: a lying or absent declared
 // length must not stream unbounded past the 2 GB ceiling.
 private static final class CappedInputStream extends FilterInputStream{
  private long left=2L*1024*1024*1024;
  CappedInputStream(InputStream in){super(in);}
  private int counted(int read)throws IOException{
   if(read>0){left-=read;if(left<0)throw new IOException("link audio over cap");}
   return read;
  }
  public int read()throws IOException{
   int b=super.read();
   if(b!=-1){left--;if(left<0)throw new IOException("link audio over cap");}
   return b;
  }
  public int read(byte[] b,int off,int len)throws IOException{
   if(len<=0)return 0;
   return counted(super.read(b,off,(int)Math.min(len,left+1)));
  }
  public boolean markSupported(){return false;}
  public long skip(long n)throws IOException{
   long skipped=super.skip(Math.min(n,left+1));
   if(skipped>0){left-=skipped;if(left<0)throw new IOException("link audio over cap");}
   return skipped;
  }
 }
 static WebResourceResponse fetch(Uri outer){
  String value=outer.getQueryParameter("url");if(outer.getQueryParameterNames().size()!=1||value==null||!allowedAny(value))return response(403,"text/plain",new byte[0]);boolean feedMode=!allowed(value),librivox=value.startsWith("https://librivox.org/api/feed/audiobooks/?");
  long deadline=System.currentTimeMillis()+45000;
  try{for(int hop=0;hop<5;hop++){
   if((feedMode?!allowedAny(value):!allowed(value))||System.currentTimeMillis()>deadline)throw new IOException();
   if(feedMode&&!feedHostResolvesPublic(value))throw new IOException();
   HttpURLConnection c=(HttpURLConnection)new URL(value).openConnection();c.setInstanceFollowRedirects(false);c.setConnectTimeout(15000);c.setReadTimeout(15000);c.setUseCaches(false);c.setRequestProperty("User-Agent","ThingsBook/1.18.5 (user-initiated free catalog reader; contact alwaysnforeverapps@gmail.com)");c.setRequestProperty("Accept","application/rss+xml, application/atom+xml, application/xml, text/xml, application/json, application/epub+zip, text/plain, image/jpeg, application/pdf");
   try{int status=c.getResponseCode();if(Arrays.asList(301,302,303,307,308).contains(status)){if(librivox)throw new IOException();String location=c.getHeaderField("Location");if(location==null)throw new IOException();value=new URL(new URL(value),location).toString();if(value.startsWith("https://librivox.org/api/feed/audiobooks/?"))throw new IOException();continue;}if(librivox&&status==429)return response(429,"text/plain",new byte[0]);if(status!=200)throw new IOException();
    String kind=feedMode?"feed":kind(value);int limit=feedMode?2*1024*1024:"file".equals(kind)?32*1024*1024:2*1024*1024;if(c.getContentLengthLong()>limit)throw new IOException();
    try(InputStream in=c.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){byte[] buffer=new byte[32768];try{int read;while((read=in.read(buffer))!=-1){if(System.currentTimeMillis()>deadline||out.size()+read>limit)throw new IOException();out.write(buffer,0,read);}return response(200,"feed".equals(kind)?"application/atom+xml":"json".equals(kind)?"application/json":"image".equals(kind)?"image/jpeg":"application/octet-stream",out.toByteArray());}finally{Arrays.fill(buffer,(byte)0);}}
   }finally{c.disconnect();}
  }}catch(Exception e){}
  return response(502,"text/plain","Download unavailable, timed out or over the 32 MB limit. Your library was not changed.".getBytes(java.nio.charset.StandardCharsets.UTF_8));
 }
}
