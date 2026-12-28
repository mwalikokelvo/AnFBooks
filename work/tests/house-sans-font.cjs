// Always Forever Sans: bundled woff2 UI face + opt-in reader typeface, never forced.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const app=path.join(__dirname,'../../outputs/ThingsBook');
const style=fs.readFileSync(path.join(app,'style.css'),'utf8');
const reader=fs.readFileSync(path.join(app,'reader.css'),'utf8');
const html=fs.readFileSync(path.join(app,'index.html'),'utf8');
for(const f of ['AlwaysForeverSans-Regular.woff2','AlwaysForeverSans-Bold.woff2','AlwaysForeverSans-Italic.woff2','AlwaysForeverSans-BoldItalic.woff2']){
  assert(style.includes(`url("vendor/fonts/${f}")`),f+' referenced in style.css');
  const b=fs.readFileSync(path.join(app,'vendor/fonts',f));
  assert(b.length>5000&&b.subarray(0,4).toString()==='wOF2',f+' is a real woff2');
}
assert(fs.existsSync(path.join(app,'vendor/fonts/AlwaysForeverSans-OFL.txt')),'OFL bundled');
assert(style.includes('font-family:"Always Forever Sans",Segoe UI,Arial,sans-serif;font-size:14px'),'UI body uses house sans with fallback');
assert(style.includes('h1,h2{font-family:"Always Forever Serif",Georgia,serif;'),'headings use house serif with fallback');
assert(html.includes('<option value="house-sans">Always Forever Sans</option>'),'reader option present');
assert(html.includes('<option value="serif">Always Forever Serif</option>'),'existing serif value unchanged');
assert(html.includes('<option value="sans">Modern Sans</option>'),'existing sans choice untouched, not silently swapped');
assert(reader.includes('#reader-dialog[data-typeface=house-sans] .reading-article{font-family:"Always Forever Sans"'),'reader house-sans rule');
assert(!/@font-face[^}]*https?:/.test(style+reader),'no external font requests');
assert(!reader.includes('@font-face{font-family:"Always Forever Sans"'),'sans faces declared once, in style.css');
assert(style.includes('@font-face{font-family:"Always Forever Serif"'),'headings self-contained in style.css');
console.log('house-sans-font: ok');
