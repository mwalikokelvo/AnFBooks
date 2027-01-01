'use strict';
/* Read embedded metadata locally. Never resolve URLs or execute book markup. */
window.ThingsImport = (() => {
  // Import hygiene: invisible/format characters (zero-width, bidi
  // controls, tag characters, variation selectors, soft hyphen, BOM)
  // never survive into titles, authors or other imported metadata,
  // where they can disguise one book as another.
  const INVISIBLE = /[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0\ufff0-\ufff8]|\udb40[\udc00-\udfff]/g;
  const stripInvisible = value => String(value ?? '').replace(INVISIBLE, '');
  const clean = (value, limit = 200) => stripInvisible(value).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, limit);
  function member(data, name, limit) {
    let count = 0, total = 0;
    const files = ThingsArchiveLib.unzipSync(new Uint8Array(data), {filter: entry => {
      // max(declared, stored): a stored entry is copied at `size` bytes
      // whatever its header claims (see the guard in vendor/epub-writer.js).
      const size = Math.max(entry.originalSize, entry.size);
      if (++count > 6000 || !Number.isSafeInteger(size) || entry.originalSize < 0 || entry.size < 0 || size > 40 * 1024 * 1024 || (total += size) > 180 * 1024 * 1024)
        throw new Error('This EPUB is too large when unpacked.');
      if (entry.name.includes('\\') || entry.name.startsWith('/') || entry.name.split('/').includes('..'))
        throw new Error('This EPUB contains invalid file paths.');
      if (entry.name !== name) return false;
      if (size > limit) throw new Error('The embedded metadata or cover is too large.');
      return true;
    }});
    const bytes = files[name];
    if (!bytes) throw new Error('Embedded book details are missing.');
    return bytes;
  }
  function format(name,data){
    const bytes=new Uint8Array(data),extension=String(name).split('.').pop().toLowerCase();
    if(new TextDecoder().decode(bytes.subarray(0,1024)).includes('%PDF-'))return 'PDF'
    // Kindle (MOBI 6, KF8/AZW3, combined): PalmDB type/creator 'BOOKMOBI'; converted to EPUB on import.
    if(bytes.length>68&&String.fromCharCode(...bytes.subarray(60,68))==='BOOKMOBI')return 'MOBI';
    // FictionBook (FB2): an XML book whose root element is <FictionBook>; converted to EPUB on import.
    {const start=bytes[0]===0xef&&bytes[1]===0xbb&&bytes[2]===0xbf?3:0;if(/^\s*(?:<\?xml[^?]*\?>\s*)?(?:<!--[\s\S]*?-->\s*)*<FictionBook[\s>]/.test(String.fromCharCode(...bytes.subarray(start,start+4096))))return 'FB2';}
    // Rich Text Format: "{\rtf" at the start; converted to EPUB on import.
    // (Detection is inline: the converters themselves load on first use.)
    if(bytes.length>5&&String.fromCharCode(...bytes.subarray(0,5))==='{\\rtf')return 'RTF';
    // DjVu: AT&T IFF container; its text layer becomes a page-by-page EPUB.
    if(bytes.length>16&&String.fromCharCode(...bytes.subarray(0,4))==='AT&T'&&String.fromCharCode(...bytes.subarray(4,8))==='FORM')return 'DJVU';
    // Single image page (JPEG/PNG/WebP by magic, never SVG).
    if((bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff)||(bytes[0]===0x89&&String.fromCharCode(...bytes.subarray(1,4))==='PNG')||(String.fromCharCode(...bytes.subarray(0,4))==='RIFF'&&String.fromCharCode(...bytes.subarray(8,12))==='WEBP'))return 'IMAGE';
    // Audiobook files go to the audiobook player, not the book reader.
    if(bytes.length>=12&&String.fromCharCode(...bytes.subarray(4,8))==='ftyp'&&['M4A ','M4B ','isom','iso2','mp41','mp42','dash'].includes(String.fromCharCode(...bytes.subarray(8,12))))return 'AUDIO';
    if(String.fromCharCode(...bytes.subarray(4,8))==='ftyp'&&String.fromCharCode(...bytes.subarray(8,12))==='M4P ')throw new Error('This audiobook is DRM-protected (M4P). Only DRM-free audio can be imported.');
    if(String.fromCharCode(...bytes.subarray(0,3))==='ID3'||(bytes[0]===0xff&&(bytes[1]&0xe0)===0xe0&&(bytes[1]&0x06)!==0))return 'AUDIO';
    if(String.fromCharCode(...bytes.subarray(0,4))==='OggS'||String.fromCharCode(...bytes.subarray(0,4))==='fLaC')return 'AUDIO';
    if(String.fromCharCode(...bytes.subarray(0,4))==='RIFF'&&String.fromCharCode(...bytes.subarray(8,12))==='WAVE')return 'AUDIO';
    if(bytes[0]===80&&bytes[1]===75&&bytes[2]===3&&bytes[3]===4){
      let container;
      try{container=member(data,'META-INF/container.xml',1024*1024);const doc=xml(container);if([...doc.getElementsByTagName('*')].some(n=>n.localName==='rootfile'&&n.getAttribute('full-path')))return 'EPUB';}
      catch{}
      finally{container?.fill(0);}
      // Word (.docx): converted to EPUB on import.
      let types;
      try{types=member(data,'[Content_Types].xml',1024*1024);if(new TextDecoder().decode(types).includes('wordprocessingml.document.main+xml'))return 'DOCX';}
      catch{}
      finally{types?.fill(0);}
      // OpenDocument text (.odt): converted to EPUB on import.
      try{const mime=member(data,'mimetype',256);if(new TextDecoder().decode(mime).trim()==='application/vnd.oasis.opendocument.text')return 'ODT';}catch{}
      // Names are listed without extracting. Zipped FictionBook (.fb2.zip, .fbz)
      // only when the .fb2 is the sole entry besides junk (__MACOSX, .DS_Store):
      // with anything else inside, the archive route imports every book and
      // names the rest in its receipt instead of silently dropping them.
      try{const names=[];ThingsArchiveLib.unzipSync(bytes,{filter:file=>{if(names.length>=10000||file.name.length>4096)throw new Error('Too many files in this archive.');names.push(file.name);return false;}});
      const files=names.filter(n=>!n.endsWith('/')&&!/(^|\/)(__MACOSX\/|\.DS_Store$|Thumbs\.db$)/i.test(n));
      if(files.length===1&&/\.fb2$/i.test(files[0]))return 'FB2';
      // Comic book archive (.cbz): only page images, plus an optional ComicInfo.xml.
      const isPage=n=>!/(^|\/)(__MACOSX|\.)/.test(n)&&['jpg','jpeg','png','gif','webp','avif'].includes(n.split('.').pop().toLowerCase());
      if(files.some(isPage)&&files.every(n=>isPage(n)||/(^|\/)ComicInfo\.xml$/i.test(n)))return 'CBZ';
      // A ZIP archive of supported books: each book inside is imported.
      // Hidden books count here so the receipt can name them as skipped.
      if(files.some(n=>['pdf','epub','txt','mobi','azw','azw3','prc','docx','odt','rtf','fb2','fbz','cbz','md','markdown','html','htm','xhtml','djvu','djv','zip','m4b','mp3','m4a','ogg','opus','wav','flac','jpg','jpeg','png','webp'].includes(n.split('.').pop().toLowerCase())||/\.fb2\.zip$/i.test(n)))return 'ZIP';}catch{}
      throw new Error('This file does not appear to be an EPUB archive, a comic, or a ZIP archive of supported books.');
    }
    // Compound File (legacy .doc, or an encrypted .docx): not readable without Word.
    if(bytes.length>8&&[0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1].every((b,i)=>bytes[i]===b))throw new Error('Older Word (.doc) files and password-protected Word documents are not supported. Save it as a .docx without a password, then import it.');
    // Allowlist by type AND content: the extension alone never earns
    // a text format. Programs, scripts and binary data renamed to a
    // book extension fail honestly, naming what the contents are.
    if(!bytes.length)throw new Error('This file is empty, so there is no book to import.');
    const head = bytes.subarray(0, 65536);
    const asciiHead = String.fromCharCode(...head.subarray(0, 8192));
    if((bytes[0]===0x4d&&bytes[1]===0x5a)||(bytes[0]===0x7f&&asciiHead.startsWith('\u007fELF'))||
       [0xfeedface,0xfeedfacf,0xcefaedfe,0xcffaedfe,0xcafebabe].includes((bytes[0]<<24|bytes[1]<<16|bytes[2]<<8|bytes[3])>>>0))
      throw new Error('This file is a program, not a book, whatever its name says. It was not imported. Choose PDF, EPUB or TXT books instead.');
    if(asciiHead.startsWith('#!'))
      throw new Error('This file is a script, not a book, whatever its name says. It was not imported. Choose PDF, EPUB or TXT books instead.');
    if(extension==='svg'||/^\s*(?:<\?xml[^?]*\?>\s*)?<svg[\s>]/i.test(asciiHead))
      throw new Error('SVG images are not imported as books (they can carry scripts). A JPEG, PNG or WebP page image will import.');
    const textLike = (() => {
      if(!head.length) return false;
      // UTF-16 text (with or without BOM) is a real book encoding
      // here: NULs sit on one side of every pair, not scattered.
      if(head.length>=4){
        let odd=0,even=0,pairs=Math.floor(head.length/2);
        for(let i=0;i<pairs;i++){ if(head[2*i]===0)even++; if(head[2*i+1]===0)odd++; }
        if(odd/pairs>0.3&&even/pairs<0.05) return true;
        if(even/pairs>0.3&&odd/pairs<0.05) return true;
      }
      let control = 0;
      for(const b of head){ if(b===0) return false; if(b<0x20&&![9,10,12,13].includes(b)) control++; }
      return control / head.length <= 0.02;
    })();
    const named = {docx:'Word (.docx)',odt:'OpenDocument (.odt)',cbz:'comic (.cbz)',zip:'ZIP archive',
      mobi:'Kindle (MOBI)',azw:'Kindle (AZW)',azw3:'Kindle (AZW3)',prc:'Kindle (PRC)',djvu:'DjVu',djv:'DjVu',
      rtf:'RTF',fb2:'FictionBook (.fb2)',fbz:'FictionBook (.fbz)',mp3:'audio',m4a:'audio',m4b:'audio',
      ogg:'audio',opus:'audio',wav:'audio',flac:'audio',jpg:'image',jpeg:'image',png:'image',webp:'image'};
    if(named[extension] && textLike)
      throw new Error(`This file is named like a ${named[extension]} file, but its contents are plain text, not ${named[extension]} data. It was not imported; rename it to .txt if it really is a text book.`);
    // Markdown and saved web pages: converted to EPUB on import.
    if(['md','markdown','mdown','mkd'].includes(extension)){
      if(!textLike)throw new Error('This file is named like Markdown, but its contents are binary data, not text. It was not imported.');
      return 'MD';
    }
    if(['html','htm','xhtml'].includes(extension)){
      if(!textLike)throw new Error('This file is named like a web page, but its contents are binary data, not a page. It was not imported.');
      if(!/(?:<!doctype\s+html|<\/?[a-z][a-z0-9-]*(\s[^>]*)?>)/i.test(asciiHead))
        throw new Error('This file is named like a web page (.html), but its contents contain no web-page markup. It was not imported; rename it to .txt if it really is a text book.');
      return 'HTML';
    }
    if(extension==='pdf')throw new Error('This file does not appear to be a valid PDF.');
    if(extension==='epub')throw new Error('This file does not appear to be an EPUB archive.');
    if(extension==='txt'){
      if(!textLike)throw new Error('This file is named like plain text (.txt), but its contents are binary data, not text. It was not imported.');
      return 'TXT';
    }
    // Named honestly instead of a generic refusal: these are not read yet.
    const parked={kfx:'Kindle KFX books are DRM-protected and cannot be opened here; use a DRM-free MOBI/AZW3 copy.',
      cbr:'Comic archives in RAR form (.cbr) are not read yet; a .cbz (ZIP) comic will import.',
      cb7:'Comic archives in 7z form (.cb7) are not read yet; a .cbz (ZIP) comic will import.',
      chm:'Compiled HTML Help (.chm) files are not read yet.',
      xps:'XPS documents are not read yet; a PDF of the same document will import.',
      oxps:'OpenXPS documents are not read yet; a PDF of the same document will import.',
      lit:'Microsoft Reader (.lit) books are not read yet.',
      pdb:'Palm Database (.pdb) books are not read yet.'};
    if(parked[extension])throw new Error(parked[extension]);
    throw new Error('Choose PDF, EPUB or TXT books, or DRM-free Kindle (MOBI/AZW/AZW3/PRC), Word (.docx), OpenDocument (.odt), RTF, FictionBook (.fb2), comic (.cbz), DjVu, Markdown (.md), web page (.html), image, audiobook, or ZIP-archive-of-books files; the file contents were not recognized.');
  }
  function xml(bytes) {
    const text = ReaderCore.decodeText(bytes);
    if (/<!\s*(?:DOCTYPE|ENTITY)/i.test(text)) throw new Error('Unsupported metadata declarations.');
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('Embedded book details are damaged.');
    return doc;
  }
  async function epub(data, convertCover) {
    const buffers = [];
    const read = (name, limit) => {const bytes = member(data, name, limit); buffers.push(bytes); return bytes;};
    try {
      const container = xml(read('META-INF/container.xml', 1024 * 1024));
      const root = [...container.getElementsByTagName('*')].find(n => n.localName === 'rootfile');
      const path = ReaderCore.cleanPath('', root?.getAttribute('full-path') || '');
      if (!path) throw new Error('The EPUB package is invalid.');
      const doc = xml(read(path, 2 * 1024 * 1024));
      if (doc.documentElement.localName !== 'package') throw new Error('The EPUB package is invalid.');
      const nodes = [...doc.getElementsByTagName('*')];
      const metadata = nodes.find(n => n.localName === 'metadata');
      if (!metadata) throw new Error('Embedded book details are missing.');
      const fields = [...metadata.children];
      const values = name => fields.filter(n => n.localName === name && (!n.namespaceURI || n.namespaceURI === 'http://purl.org/dc/elements/1.1/')).map(n => clean(n.textContent)).filter(Boolean);
      const meta = fields.filter(n => n.localName === 'meta');
      const property = (name, legacy) => meta.find(n => n.getAttribute('property') === name) || meta.find(n => n.getAttribute('name') === legacy);
      const field = node => clean(node?.getAttribute('content') || node?.textContent);
      const date = values('date')[0] || '', year = date.match(/^(\d{4})(?:-|$)/)?.[1];
      const isbn = (values('identifier').map(v => v.replace(/^urn:isbn:/i, '').replace(/^isbn[:\s]*/i, '').trim()).find(v => /^[0-9][0-9-]*[0-9xX]$/.test(v) && v.replace(/-/g, '').length >= 10) || '');
      const result = {title: values('title')[0] || '', author: clean(values('creator').join(', ')),
        series: field(property('belongs-to-collection', 'calibre:series')),
        seriesNumber: field(property('group-position', 'calibre:series_index')),
        publisher: values('publisher')[0] || '', subjects: values('subject'), isbn,
        description: values('description')[0] || '',
        year: year ? Number(year) : null, language: values('language')[0] || '', cover: null, warnings: []};
      const legacyCover = meta.find(n => n.getAttribute('name') === 'cover')?.getAttribute('content');
      const cover = nodes.find(n => n.localName === 'item' && n.getAttribute('properties')?.split(/\s+/).includes('cover-image')) ||
        nodes.find(n => n.localName === 'item' && legacyCover && n.getAttribute('id') === legacyCover);
      if (cover && convertCover) {
        try {
          const type = cover.getAttribute('media-type'), coverPath = ReaderCore.cleanPath(path, cover.getAttribute('href') || '');
          if (!coverPath || !['image/jpeg', 'image/png', 'image/webp'].includes(type)) throw new Error('Unsupported embedded cover.');
          result.cover = await convertCover(new Blob([read(coverPath, 10 * 1024 * 1024)], {type}));
        } catch {result.warnings.push('The embedded cover could not be used.');}
      }
      return result;
    } finally {for (const bytes of buffers) bytes.fill(0);}
  }
  // source: {size, read(begin,end)} reads a PDF by byte range instead of from data held in memory.
  async function pdf(data,{timeoutMs=10000,source=null}={}) {
    const result={title:'',author:'',year:null,language:'',pages:null,publisher:'',subjects:[],isbn:'',cover:null,warnings:[]};
    const controller=new AbortController();let doc,render,canvas,timer;
    const destroy=()=>{try{if(doc)Promise.resolve(doc.destroy()).catch(()=>{});}catch{}};
    const expired=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();try{render?.cancel();}catch{}destroy();reject(Object.assign(new Error('PDF details took too long'),{name:'TimeoutError'}));},Math.max(1,Math.min(10000,timeoutMs)));});
    const job=(async()=>{
      doc=await ThingsReader.inspectPdf(data,controller.signal,source);if(controller.signal.aborted){await doc.destroy();return;}
      result.pages=Number.isSafeInteger(doc.numPages)&&doc.numPages>0?doc.numPages:null;
      try{const metadata=await doc.getMetadata();if(controller.signal.aborted)return;const info=metadata.info||{},xmp=metadata.metadata;const value=(name)=>{try{return xmp?.get(name);}catch{return '';}};
        result.title=clean(typeof value('dc:title')==='string'?value('dc:title'):info.Title);
        result.author=clean(Array.isArray(value('dc:creator'))?value('dc:creator').filter(v=>typeof v==='string').join(', '):info.Author);
        result.language=clean(typeof value('dc:language')==='string'?value('dc:language'):info.Language,40);
        const subjects=[...(Array.isArray(value('dc:subject'))?value('dc:subject'):[]),info.Subject||'',info.Keywords||''].flatMap(v=>String(v).split(/[;,]/)).map(v=>clean(v)).filter(Boolean);
        result.subjects=[...new Set(subjects)];
        result.publisher=clean(Array.isArray(value('dc:publisher'))?value('dc:publisher')[0]:value('dc:publisher')||info.Publisher);
        const date=clean(value('prism:publicationDate')||value('dc:date')||value('xmp:CreateDate')||info.CreationDate,40),year=date.match(/^(?:D:)?(\d{4})/);result.year=year?Number(year[1]):null;
      }catch{if(!controller.signal.aborted)result.warnings.push('Embedded PDF details were unavailable.');}
      if(controller.signal.aborted)return;
      try{const page=await doc.getPage(1);if(controller.signal.aborted)return;const base=page.getViewport({scale:1});if(!Number.isFinite(base.width)||!Number.isFinite(base.height)||base.width<=0||base.height<=0)throw new Error('Invalid PDF dimensions');
        const viewport=page.getViewport({scale:Math.min(1,480/base.width,640/base.height)});canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.ceil(viewport.width));canvas.height=Math.max(1,Math.ceil(viewport.height));if(canvas.width>481||canvas.height>641)throw new Error('Invalid cover dimensions');
        render=page.render({canvasContext:canvas.getContext('2d'),viewport,background:'#ffffff',annotationMode:0});await render.promise;
        if(!controller.signal.aborted){const cover=canvas.toDataURL('image/jpeg',.8);if(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(cover)&&cover.length<=1024*1024)result.cover=cover;else throw new Error('Invalid PDF cover');}
      }catch{if(!controller.signal.aborted)result.warnings.push('The first-page cover could not be created.');}
    })();
    try{await Promise.race([job,expired]);}catch(error){result.warnings.push(error.name==='PasswordException'?'Protected PDF: open the book to enter its document password.':error.name==='TimeoutError'?'PDF details timed out; the original book is still saved.':'PDF details could not be read; you can edit them yourself.');}
    finally{clearTimeout(timer);controller.abort();try{render?.cancel();}catch{}destroy();if(canvas){canvas.width=0;canvas.height=0;}}
    return {...result,warnings:[...result.warnings]};
  }
  function txt(data){try{const lines=ReaderCore.decodeText(new Uint8Array(data).subarray(0,8192)).split(/\r?\n/).map(l=>l.trim()).filter(Boolean).slice(0,4);
    const by=lines.slice(1).map(l=>l.match(/^by\s+(.{2,80})$/i)?.[1]).find(Boolean);
    // A title needs following lines: a one-line file keeps its filename
    // title, and a long opening sentence is not a title without a by-line.
    return {title:lines.length>1&&lines[0].length<=120&&!/^chapter\s/i.test(lines[0])&&(by||(lines[0].length<=60&&!/[.!?…]$/.test(lines[0])))?clean(lines[0]):'',author:by?clean(by):'',warnings:[]};}catch{return {title:'',author:'',warnings:[]};}}
  return {format,epub,pdf,txt,clean,stripInvisible};
})();
