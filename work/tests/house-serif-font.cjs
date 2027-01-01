// Always Forever Serif is the default reading face: bundled woff2, self-hosted, serif fallback.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const app=path.join(__dirname,'../../outputs/ThingsBook');
const css=fs.readFileSync(path.join(app,'reader.css'),'utf8');
const style=fs.readFileSync(path.join(app,'style.css'),'utf8');
for(const f of ['AlwaysForeverSerif-Regular.woff2','AlwaysForeverSerif-Bold.woff2','AlwaysForeverSerif-Italic.woff2','AlwaysForeverSerif-BoldItalic.woff2']){
  assert(style.includes(`url("vendor/fonts/${f}")`),f+' referenced once, in style.css');
  const b=fs.readFileSync(path.join(app,'vendor/fonts',f));
  assert(b.length>5000&&b.subarray(0,4).toString()==='wOF2',f+' is a real woff2');
}
assert(fs.existsSync(path.join(app,'vendor/fonts/AlwaysForeverSerif-OFL.txt')),'OFL bundled');
assert(css.includes('#reader-content .reading-article,#reader-content pre,.comparison-content{font-family:"Always Forever Serif",Georgia,'),'reading surface uses house serif with fallback');
assert(!/@font-face[^}]*https?:/.test(css+style),'no external font requests');
const html=fs.readFileSync(path.join(app,'index.html'),'utf8');
assert(html.includes('<option value="serif">Always Forever Serif</option>'),'typeface label honest, saved value unchanged');
console.log('house-serif-font: ok');
