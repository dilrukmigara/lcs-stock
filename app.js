'use strict';
const $=s=>document.querySelector(s), icons={backup:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',search:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0m-2 6 6 6',scan:'M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5M7 8v8m3-8v8m4-8v8m3-8v8',plus:'M12 4v16M4 12h16',camera:'M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',photo:'M3 3h18v18H3zM3 17l6-6 5 5 3-3 4 4M16 8h.1',box:'M2 7l10-5 10 5v10l-10 5-10-5zM2 7l10 5 10-5M12 12v10M7 4.5l10 5V14'};
const icon=k=>'<i><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[k]+'"/></svg></i>';
document.querySelectorAll('[data-i]').forEach(e=>e.outerHTML=icon(e.dataset.i));
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),rs=n=>'Rs '+Number(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}),day=t=>new Date(t).toDateString();
let db,items=[],current,photo='',processing=false,timer,dirty=false;
const edit=$('#edit'),form=$('#form'),reader=$('#reader'),backup=$('#backup');
function say(s){clearTimeout(timer);$('#toast').textContent=s;$('#toast').hidden=false;timer=setTimeout(()=>$('#toast').hidden=true,2800)}
let nextCode=101;
const validCode=n=>Number.isSafeInteger(n)&&n>=101&&n<=999999999;
function validStock(x){
 return Number.isFinite(x.qty)&&x.qty>=0&&x.qty<=999999999&&
 (x.unit==='pc'?Number.isInteger(x.qty):x.unit==='kg'&&Math.round(x.qty*1000)/1000===x.qty)
}
function stockLabel(x){return x.qty+' '+(x.unit==='kg'?'kg':x.qty===1?'Unit':'Units')}
function openDB(){return new Promise((resolve,reject)=>{
 const r=indexedDB.open('lcs-stock',2)
 r.onblocked=()=>$('#list').textContent='Close other LCS Stock windows, then reopen this one.'
 r.onerror=()=>reject(r.error)
 r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();resolve(r.result)}
 r.onupgradeneeded=e=>{
  const d=r.result,meta=d.createObjectStore('settings')
  function migrate(rows){
   if(d.objectStoreNames.contains('products'))d.deleteObjectStore('products')
   const p=d.createObjectStore('products',{keyPath:'itemCode'})
   p.createIndex('sourceId','id',{unique:true})
   p.createIndex('barcode','barcodeKey',{unique:true})
   let n=101
   for(const x of rows.sort((a,b)=>a.created-b.created||a.id.localeCompare(b.id))){
    x.itemCode=n++;x.qty=0;x.unit='pc';if(x.code)x.barcodeKey=x.code;else delete x.barcodeKey;p.add(x)
   }
   meta.put(n,'next')
  }
  if(!e.oldVersion)migrate([])
  else r.transaction.objectStore('products').getAll().onsuccess=ev=>migrate(ev.target.result)
 }
})}
function writeItems(rows,editing=false,floor=101){
 return new Promise((resolve,reject)=>{
  const t=db.transaction(['settings','products'],'readwrite'),p=t.objectStore('products'),m=t.objectStore('settings')
  t.onabort=()=>reject(t.error||Error('Invalid item'))
  t.oncomplete=()=>resolve(rows)
  m.get('next').onsuccess=ev=>{
   let n=Math.max(ev.target.result,floor)
   for(const x of rows)if(validCode(x.itemCode))n=Math.max(n,x.itemCode+1)
   for(const x of rows){
    if(!x.itemCode)x.itemCode=n++
    if(!validCode(x.itemCode)||!validStock(x)){t.abort();return}
    if(x.code)x.barcodeKey=x.code;else delete x.barcodeKey
    if(editing){
     p.get(x.itemCode).onsuccess=e=>{if(e.target.result?.id===x.id)p.put(x);else t.abort()}
    }else p.add(x)
   }
   m.put(n,'next')
  }
 })
}
function unitChanged(){
 const kg=$('#unit').value==='kg',q=$('#qty')
 q.step=kg?'0.001':'1';q.inputMode=kg?'decimal':'numeric';q.placeholder=kg?'1.250':'12'
 $('#basis').textContent=kg?'Price and profit per kg':'Price and profit per unit'
}
$('#unit').onchange=unitChanged

function tx(mode,fn){return new Promise((ok,no)=>{let t=db.transaction('products',mode),r=fn(t.objectStore('products'));t.oncomplete=()=>ok(r?.result);t.onabort=()=>no(t.error)})}
async function refresh(){items=await tx('readonly',s=>s.getAll());nextCode=await new Promise((ok,no)=>{let r=db.transaction('settings').objectStore('settings').get('next');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});render()}
function render(){
 let q=$('#q').value.toLowerCase().trim(),a=items.filter(x=>[x.si,x.en,x.code,'#'+x.itemCode].join(' ').toLowerCase().includes(q));
 a.sort([(x,y)=>y.updated-x.updated,(x,y)=>(x.en||x.si).localeCompare(y.en||y.si),(x,y)=>x.price-y.price,(x,y)=>y.price-x.price,(x,y)=>(y.profit??-Infinity)-(x.profit??-Infinity),(x,y)=>x.itemCode-y.itemCode][$('#order').selectedIndex]);
 $('#count').textContent=items.length;$('#today').textContent=items.filter(x=>day(x.created)===day(Date.now())).length;$('#coded').textContent=items.filter(x=>x.code).length;$('#title').textContent=q?'Results ('+a.length+')':'All items';
 $('#list').innerHTML=a.map(x=>`<button class=item data-id="${x.id}">${x.photo?'<img alt="" loading=lazy src="'+x.photo+'">':'<span class=placeholder>'+icon('box')+'</span>'}<span class=grow><span class=badge>#${x.itemCode}</span> ${esc(x.en||x.si)}<small>${x.en?esc(x.si):''}</small><small>${esc(x.code)}</small></span><span class=amount><span class="quantity ${x.qty===0?'zero':''}">${stockLabel(x)}</span>${rs(x.price)}${x.profit===null?'':'<small>Profit '+rs(x.profit)+'</small>'}</span></button>`).join('')||'<div class=empty>'+icon(q?'search':'box')+'<h2>'+(q?'No matches':'Add your first item')+'</h2><p>'+(q?'Try a different name or code.':'Tap New Item or scan a barcode.')+'</p></div>'
}
async function init(){
 try{
 db=await openDB();
 await refresh();$('#new').disabled=$('#quick').disabled=false
 }catch{$('#list').textContent='Local storage unavailable. Open in a regular Safari window.'}
}
$('#q').oninput=render;$('#order').onchange=render;
function preview(){ $('#photo').innerHTML=photo?'<img src="'+photo+'" alt="Selected product">':icon('photo');$('#remove').hidden=!photo }
function openItem(x=null,code=''){
 current=x;form.reset();$('#itemCode').textContent='#'+(x?.itemCode??nextCode);$('#qty').value=x?.qty??0;$('#unit').value=x?.unit||'pc';unitChanged();dirty=false;$('#err').textContent='';$('#heading').textContent=x?'Edit item':'New item';$('#del').hidden=!x;
 for(let k of ['en','si','price','profit','code'])$('#'+k).value=x?.[k]??(k==='code'?code:'');
 photo=x?.photo||'';preview();edit.showModal();edit.scrollTop=0
}
$('#new').onclick=()=>openItem();$('#list').onclick=e=>{let b=e.target.closest('[data-id]');if(b)openItem(items.find(x=>x.id===b.dataset.id))};
form.oninput=()=>dirty=true;
function discard(){return !processing&&(!dirty||confirm('Discard unsaved changes?'))}
document.querySelectorAll('.close').forEach(b=>b.onclick=()=>{let d=b.closest('dialog');if(d!==edit||discard())d.close()});
edit.oncancel=e=>{if(!discard())e.preventDefault()};
$('#remove').onclick=()=>{dirty=true;photo='';preview()};
$('#choose').onclick=()=>$('#gallery').click();$('#take').onclick=()=>$('#cam').click();
async function choose(e){
 let f=e.target.files[0];if(!f||processing)return;processing=true;$('#save').disabled=true;let url=URL.createObjectURL(f);
 try{let img=new Image();img.src=url;await img.decode();let c=document.createElement('canvas'),k=Math.min(1,1024/Math.max(img.naturalWidth,img.naturalHeight));c.width=Math.max(1,Math.round(img.naturalWidth*k));c.height=Math.max(1,Math.round(img.naturalHeight*k));let g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(img,0,0,c.width,c.height);let data=c.toDataURL('image/jpeg',.76);if(!data.startsWith('data:image/jpeg;base64,'))throw Error();photo=data;dirty=true;preview();$('#err').textContent=''}catch{$('#err').textContent='Cannot open photo. Try another photo or JPEG.'}finally{URL.revokeObjectURL(url);e.target.value='';processing=false;$('#save').disabled=false}
}
$('#cam').onchange=$('#gallery').onchange=choose;
form.onsubmit=async e=>{
 e.preventDefault();if(processing)return;
 let x={itemCode:current?.itemCode,qty:$('#qty').valueAsNumber,unit:$('#unit').value,id:current?.id||crypto.randomUUID(),created:current?.created||Date.now(),updated:Date.now(),photo};
 for(let k of ['en','si','code'])x[k]=$('#'+k).value.trim();
 x.price=Number($('#price').value);x.profit=$('#profit').value===''?null:Number($('#profit').value);
 if(!validStock(x)){$('#err').textContent='Use whole units or kg with up to 3 decimal places.';return}
 if(!x.en&&!x.si){$('#err').textContent='Enter a name in Sinhala or English.';return}
 let duplicate=items.find(y=>x.code&&x.code===y.code&&x.id!==y.id);
 if(duplicate){$('#err').textContent='Barcode already saved for '+(duplicate.en||duplicate.si);return}
 $('#save').disabled=true;
 try{await writeItems([x],!!current);$('#q').value='';await refresh();edit.close();say('#'+x.itemCode+' saved • '+stockLabel(x))}catch{$('#err').textContent='Save failed. Check device storage and try again.'}finally{$('#save').disabled=false}
};
$('#del').onclick=async()=>{if(!processing&&current&&confirm('Delete '+(current.en||current.si)+'?')){await tx('readwrite',s=>s.delete(current.itemCode));edit.close();await refresh();say('Item deleted')}};
let stream,scanner,run=0,mode,library;
function stop(){run++;scanner?.reset();scanner=null;stream?.getTracks().forEach(t=>t.stop());stream=null;$('video').srcObject=null}
reader.onclose=stop;
function finish(value){
 let target=mode;stop();reader.close();
 if(target==='input'){$('#code').value=value;dirty=true;return}
 let x=items.find(x=>x.code===value);
 if(target==='search'){$('#q').value=value;render();return}
 openItem(x,value);if(x)$('#err').textContent='Barcode already saved. Editing existing item.'
}
$('#type').onclick=()=>{let m=mode;stop();reader.close();if(m==='search')$('#q').focus();else{if(m==='new')openItem();$('#code').focus()}};
async function scan(m){
 mode=m;let id=++run;reader.showModal();$('#hint').textContent='Opening camera…';
 try{
 const promise=library??=new Promise((resolve,reject)=>{let s=document.createElement('script');s.onload=resolve;s.onerror=reject;s.src='zxing.js';document.head.append(s)});
 const [media]=await Promise.all([navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280}},audio:false}).then(v=>{if(run!==id)v.getTracks().forEach(t=>t.stop());else stream=v;return v}),promise]);
 if(id!==run)return;
 scanner=new ZXing.BrowserMultiFormatReader(undefined,250);
 $('#hint').textContent='Centre the barcode. Keep the bars vertical and hold steady.';
 await scanner.decodeFromStream(media,$('video'),r=>{if(id===run&&r&&r.getText().length<=80)finish(r.getText())})
 }catch{if(run===id){stop();$('#hint').textContent='Camera unavailable. Allow camera access in Safari or enter the code manually.'}}
}
$('#scan').onclick=()=>scan('input');$('#quick').onclick=()=>scan('new');$('#findCode').onclick=()=>scan('search');
function makeHTML(rows){
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>LCS Stock backup</title><style>body{font:16px/1.5 system-ui;margin:20px auto;max-width:760px;color:#093f38;padding:12px}article{display:flex;align-items:center;gap:16px;border-bottom:1px solid #ccc;padding:16px 0;overflow-wrap:anywhere;break-inside:avoid}img{width:30%;height:auto;border-radius:10px}b{display:block}</style></head><body><h1>LCS Stock</h1>'+new Date().toLocaleString()+' · '+rows.length+' items<!--LCS-STOCK-1--><!--NEXT-'+nextCode+'-->'+rows.map(x=>{
 const {photo,...rest}=x;
 return '<article data-lcs="'+encodeURIComponent(JSON.stringify(rest))+'">'+(photo?'<img alt="" src="'+photo+'">':'')+'<div><b>#'+x.itemCode+' · '+stockLabel(x)+'</b><b>'+esc(x.en)+'</b><b>'+esc(x.si)+'</b>'+esc(x.code)+'<br>Price '+rs(x.price)+(x.profit===null?'':'<br>Profit '+rs(x.profit))+'</div></article>'
 }).join('')+'<!--LCS-END--></body></html>'
}
function readHTML(s){
 if(!s.includes('<!--LCS-STOCK-1-->')||!s.includes('<!--LCS-END-->'))throw Error();
 let rows=Array.from(s.matchAll(/<article data-lcs="([^"]+)">(?:<img alt="" src="([^"]+)">)?<div>/g),m=>{
 let x=JSON.parse(decodeURIComponent(m[1]));x.photo=m[2]||'';
 if(typeof x.id!=='string'||!/^[-a-zA-Z0-9]{1,80}$/.test(x.id)||!['en','si','code'].every(k=>typeof x[k]==='string'&&x[k].length<=120)||!(x.en||x.si)||!Number.isFinite(x.price)||x.price<0||!(x.profit===null||Number.isFinite(x.profit))||![x.created,x.updated].every(Number.isFinite)||(x.photo&&!/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(x.photo)))throw Error();
 if(x.itemCode===undefined){x.qty=0;x.unit='pc'}else if(!validCode(x.itemCode)||!validStock(x))throw Error()
 return x
 });
 if(!rows.length||rows.length!==s.split('<article data-lcs=').length-1||rows.length!==Number(s.match(/(\d+) items<!--LCS-STOCK-1-->/)?.[1]))throw Error();
 return rows
}
function file(){return new File([makeHTML(items)],'LCS-Stock-'+new Date().toISOString().slice(0,10)+'.html',{type:'text/html'})}
$('#back').onclick=()=>{
 $('#summary').textContent=items.length+' items · '+items.filter(x=>x.photo).length+' photos';$('#report').textContent='';
 $('#download').disabled=!items.length;$('#share').hidden=!navigator.share||!items.length;backup.showModal()
};
$('#download').onclick=()=>{let f=file(),a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;backup.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);$('#report').textContent='Check Downloads in Files before removing any data.'};
$('#share').onclick=async()=>{try{await navigator.share({files:[file()]})}catch(e){if(e.name!=='AbortError')$('#report').textContent='Use Download HTML instead.'}};
$('#restore').onclick=()=>$('#import').click();
$('#import').onchange=async e=>{
 let f=e.target.files[0];if(!f)return;e.target.value='';let rows,floor=101;
 try{let raw=await f.text();rows=readHTML(raw);let seq=Number(raw.match(/<!--NEXT-(\d+)-->/)?.[1]);if(validCode(seq))floor=seq}catch{$('#report').textContent='Choose a complete LCS Stock HTML backup.';return}
 let keys=new Set(items.map(x=>x.itemCode)),ids=new Set(items.map(x=>x.id)),codes=new Set(items.map(x=>x.code));
 let incoming=rows.filter(x=>{if(keys.has(x.itemCode)||ids.has(x.id)||(x.code&&codes.has(x.code)))return false;if(x.itemCode)keys.add(x.itemCode);ids.add(x.id);codes.add(x.code);return true});
 $('#report').textContent=incoming.length+' new · '+(rows.length-incoming.length)+' skipped';
 if(!incoming.length||!confirm('Restore '+incoming.length+' items?'))return;
 try{await writeItems(incoming,false,floor);$('#q').value='';await refresh();backup.close();say('Restored '+incoming.length+' items')}catch{$('#report').textContent='Restore failed. Check free storage.'}
};
$('#help').onclick=()=>$('#info').showModal();
$('#offline').textContent='Open online first to prepare offline access.';
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>$('#offline').textContent='Offline files ready on this device.').catch(()=>$('#offline').textContent='Offline files unavailable. Keep an internet connection.');
init()
