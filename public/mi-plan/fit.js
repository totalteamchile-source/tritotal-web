/* Lector de actividades: .fit, .zip (Garmin "Exportar original"), .gpx, .tcx → resumen compacto */
(function(){
const FIT_EPOCH=631065600;
const TS={0:1,1:1,2:1,3:2,4:2,5:4,6:4,8:4,9:8,10:1,11:2,12:4,13:1,14:8,15:8,16:8};
function rv(dv,p,size,bt,le){
  const s=TS[bt];if(!s||size<s||bt===7)return null;
  let v;
  switch(bt){
    case 0:case 2:case 10:case 13:v=dv.getUint8(p);if(bt===10?v===0:v===255)return null;break;
    case 1:v=dv.getInt8(p);if(v===127)return null;break;
    case 3:v=dv.getInt16(p,le);if(v===32767)return null;break;
    case 4:case 11:v=dv.getUint16(p,le);if(bt===11?v===0:v===65535)return null;break;
    case 5:v=dv.getInt32(p,le);if(v===2147483647)return null;break;
    case 6:case 12:v=dv.getUint32(p,le);if(bt===12?v===0:v===4294967295)return null;break;
    case 8:v=dv.getFloat32(p,le);if(!isFinite(v))return null;break;
    case 9:v=dv.getFloat64(p,le);if(!isFinite(v))return null;break;
    default:return null}
  return v}
function parseFit(buf){
  const dv=new DataView(buf);const hs=dv.getUint8(0);
  if(String.fromCharCode(dv.getUint8(8),dv.getUint8(9),dv.getUint8(10),dv.getUint8(11))!=='.FIT')throw new Error('El archivo no es un .FIT válido');
  const end=Math.min(buf.byteLength,hs+dv.getUint32(4,true));
  const defs={},recs=[],sess=[];let p=hs,lastTs=0;
  while(p<end){
    const h=dv.getUint8(p++);let local,ts=null;
    if(h&0x80){local=(h>>5)&3;const off=h&31;ts=(lastTs&~31)+off;if(off<(lastTs&31))ts+=32;lastTs=ts}
    else{local=h&15;
      if(h&0x40){p++;const le=dv.getUint8(p++)===0;const gm=dv.getUint16(p,le);p+=2;const n=dv.getUint8(p++);const f=[];
        for(let i=0;i<n;i++){f.push([dv.getUint8(p),dv.getUint8(p+1),dv.getUint8(p+2)&31]);p+=3}
        let dsz=0;if(h&0x20){const nd=dv.getUint8(p++);for(let i=0;i<nd;i++){dsz+=dv.getUint8(p+1);p+=3}}
        defs[local]={le,gm,f,dsz};continue}}
    const d=defs[local];if(!d)throw new Error('Archivo .FIT dañado');
    const o={};for(const[num,size,bt]of d.f){if(p+size>buf.byteLength)break;o[num]=rv(dv,p,size,bt,d.le);p+=size}p+=d.dsz;
    if(ts==null&&o[253]!=null)lastTs=o[253];else if(ts!=null&&o[253]==null)o[253]=ts;
    if(d.gm===20)recs.push(o);else if(d.gm===18)sess.push(o)}
  const pts=recs.filter(o=>o[253]!=null).map(o=>({t:o[253]+FIT_EPOCH,hr:o[3]??null,pw:o[7]??null,cad:o[4]??null,d:o[5]!=null?o[5]/100:null,
    v:(o[73]??o[6])!=null?(o[73]??o[6])/1000:null,alt:(o[78]??o[2])!=null?(o[78]??o[2])/5-500:null}));
  if(pts.some(p=>p.alt!=null&&(p.alt>9000||p.alt<-500)))for(const p of pts)p.alt=null;
  const SPM={1:'run',2:'bike',5:'swim',11:'run'};
  const sports=[...new Set(sess.filter(s=>s[5]!==3).map(s=>SPM[s[5]]||'other'))];
  const sum=k=>sess.reduce((a,s)=>a+(s[k]||0),0);
  return {sess,pts,sport:sports.length>1?'brick':(sports[0]||null),
    timer:sess.length?sum(8)/1000:null,dist:sess.length&&sess.some(s=>s[9]!=null)?sum(9)/100:null,
    ranges:sess.map(s=>({sp:s[5]===3?'tr':(SPM[s[5]]||'other'),a:(s[2]??0)+FIT_EPOCH,e:(s[2]??0)+FIT_EPOCH+(s[7]||s[8]||0)/1000,dur:(s[8]||0)/1000,dist:s[9]!=null?s[9]/100:null,hr:s[16]??null,hrMax:s[17]??null,asc:s[22]??null,desc:s[23]??null,cad:s[18]??null})),
    legs:sess.length>1?sess.map(s=>({sp:s[5]===3?'tr':(SPM[s[5]]||'other'),dur:Math.round((s[8]||0)/1000),dist:s[9]!=null?Math.round(s[9]/100):null,hr:s[16]??null,hrMax:s[17]??null})):null,
    asc:sess.some(s=>s[22]!=null)?sum(22):null,start:sess[0]?.[2]!=null?sess[0][2]+FIT_EPOCH:null}}
async function unzipFit(buf){
  const dv=new DataView(buf);let e=-1;
  for(let i=buf.byteLength-22;i>=Math.max(0,buf.byteLength-66000);i--)if(dv.getUint32(i,true)===0x06054b50){e=i;break}
  if(e<0)throw new Error('No se pudo abrir el .zip');
  let cd=dv.getUint32(e+16,true);const n=dv.getUint16(e+10,true);
  for(let i=0;i<n;i++){
    const method=dv.getUint16(cd+10,true),csz=dv.getUint32(cd+20,true),nl=dv.getUint16(cd+28,true),xl=dv.getUint16(cd+30,true),cl=dv.getUint16(cd+32,true),lo=dv.getUint32(cd+42,true);
    const name=new TextDecoder().decode(new Uint8Array(buf,cd+46,nl));cd+=46+nl+xl+cl;
    if(!/\.fit$/i.test(name))continue;
    const start=lo+30+dv.getUint16(lo+26,true)+dv.getUint16(lo+28,true);const data=new Uint8Array(buf,start,csz);
    if(method===0)return data.slice().buffer;
    if(method!==8||typeof DecompressionStream==='undefined')throw new Error('Este navegador no puede abrir el .zip: sube el .fit de adentro');
    return await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()}
  throw new Error('El .zip no trae un archivo .fit')}
const q=(el,tag)=>el.getElementsByTagNameNS('*',tag)[0];
const num=el=>el?parseFloat(el.textContent):null;
function hav(a,b){const R=6371000,r=Math.PI/180,dl=(b.lat-a.lat)*r,dn=(b.lon-a.lon)*r;const x=Math.sin(dl/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(dn/2)**2;return 2*R*Math.asin(Math.sqrt(x))}
function parseXml(text,kind){
  const doc=new DOMParser().parseFromString(text,'application/xml');
  if(doc.getElementsByTagName('parsererror').length)throw new Error('No se pudo leer el archivo');
  const pts=[];let sport=null,timer=null,dist=null;
  if(kind==='gpx'){
    const ty=(q(doc,'type')?.textContent||'').toLowerCase();sport=/run|trail|walk/.test(ty)?'run':/cycl|bik|ride/.test(ty)?'bike':/swim/.test(ty)?'swim':null;
    let prev=null,acc=0;
    for(const tp of doc.getElementsByTagNameNS('*','trkpt')){
      const tm=q(tp,'time');if(!tm)continue;const pt={t:Date.parse(tm.textContent)/1000,lat:+tp.getAttribute('lat'),lon:+tp.getAttribute('lon'),alt:num(q(tp,'ele')),hr:num(q(tp,'hr')),pw:num(q(tp,'power'))??num(q(tp,'PowerInWatts')),v:null};
      if(prev&&isFinite(pt.lat)&&isFinite(prev.lat))acc+=hav(prev,pt);pt.d=acc;pts.push(pt);prev=pt}
  }else{
    const act=q(doc,'Activity');const s=(act?.getAttribute('Sport')||'').toLowerCase();sport=s==='running'?'run':s==='biking'?'bike':null;
    let tt=0;for(const l of doc.getElementsByTagNameNS('*','Lap'))tt+=num(q(l,'TotalTimeSeconds'))||0;timer=tt||null;
    for(const tp of doc.getElementsByTagNameNS('*','Trackpoint')){
      const tm=q(tp,'Time');if(!tm)continue;const hrb=q(tp,'HeartRateBpm');
      pts.push({t:Date.parse(tm.textContent)/1000,d:num(q(tp,'DistanceMeters')),alt:num(q(tp,'AltitudeMeters')),hr:hrb?num(q(hrb,'Value')):null,pw:num(q(tp,'Watts')),v:num(q(tp,'Speed'))})}
    const ld=[...doc.getElementsByTagNameNS('*','Lap')].reduce((a,l)=>a+(num(q(l,'DistanceMeters'))||0),0);dist=ld||null}
  return {pts,sport,timer,dist,asc:null,start:null}}
function segAnalysis(P,rg,sp){
  const S=P.filter(p=>p.t>=rg.a-1&&p.t<=rg.e+1);if(S.length<3)return null;
  const hasD=S.some(p=>p.d!=null);const d0=hasD?(S.find(p=>p.d!=null).d):0;
  const unit=sp==='swim'?100:sp==='bike'?5000:sp==='run'?1000:0;
  const out={sp,dur:Math.round(rg.dur||S[S.length-1].t-S[0].t),dist:rg.dist!=null?Math.round(rg.dist):(hasD?Math.round(S[S.length-1].d-d0):null),hr:rg.hr,hrMax:rg.hrMax,cad:rg.cad};
  // desnivel
  let up=0,dn=0,la=null;for(const p of S){if(p.alt==null)continue;if(la==null){la=p.alt;continue}if(p.alt-la>=2){up+=p.alt-la;la=p.alt}else if(la-p.alt>=2){dn+=la-p.alt;la=p.alt}}
  const noAlt=!S.some(p=>p.alt!=null);out.asc=noAlt?null:(rg.asc??(up?Math.round(up):null));out.desc=noAlt?null:(rg.desc??(dn?Math.round(dn):null));
  if(out.dist>1000&&out.asc!=null&&out.asc/out.dist>0.04){out.asc=null;out.desc=null;out.altBad=1}
  const avg=(arr,k)=>{let s=0,t=0;for(let i=1;i<arr.length;i++){const v=arr[i][k],dt=Math.min(arr[i].t-arr[i-1].t,10);if(v>0&&dt>0){s+=v*dt;t+=dt}}return t?s/t:null};
  if(unit&&hasD){const sp_=[];let k=1,last=S.find(p=>p.d!=null),seg=[last];
    for(const p of S){if(p.d==null)continue;seg.push(p);if(p.d-d0>=k*unit){const dt=p.t-last.t,dd=p.d-last.d;let a=0,l=null;for(const q of seg){if(q.alt==null)continue;if(l==null){l=q.alt;continue}if(q.alt-l>=2){a+=q.alt-l;l=q.alt}else if(l-q.alt>=2)l=q.alt}
        sp_.push({d:Math.round((p.d-d0)),t:Math.round(dt),dd:Math.round(dd),hr:Math.round(avg(seg,'hr')||0)||null,cad:Math.round(avg(seg,'cad')||0)||null,pw:Math.round(avg(seg,'pw')||0)||null,asc:Math.round(a)});last=p;seg=[p];k++}}
    const tail=S[S.length-1];if(tail.d!=null&&tail.d-last.d>unit*0.15&&tail.t>last.t){sp_.push({d:Math.round(tail.d-d0),t:Math.round(tail.t-last.t),dd:Math.round(tail.d-last.d),hr:Math.round(avg(seg,'hr')||0)||null,cad:Math.round(avg(seg,'cad')||0)||null,pw:Math.round(avg(seg,'pw')||0)||null,asc:0,part:1})}
    out.splits=sp_.length<=60?sp_:null}
  // mitades
  const mid=S[0].t+(S[S.length-1].t-S[0].t)/2;const H=[S.filter(p=>p.t<=mid),S.filter(p=>p.t>mid)].map(h=>{const dd=hasD&&h.length>1&&h[h.length-1].d!=null&&h[0].d!=null?h[h.length-1].d-h[0].d:null;const dt=h.length>1?h[h.length-1].t-h[0].t:0;return {v:dd&&dt?dd/dt:null,hr:avg(h,'hr'),pw:avg(h,'pw')}});
  out.half=H.map(h=>({v:h.v?Math.round(h.v*1000)/1000:null,hr:h.hr?Math.round(h.hr):null,pw:h.pw?Math.round(h.pw):null}));
  if((sp==='bike'||sp==='run')&&H[0].v&&H[1].v&&H[0].hr&&H[1].hr)out.dec=Math.round(((H[0].v/H[0].hr)/(H[1].v/H[1].hr)-1)*1000)/10;
  // series por distancia (o tiempo)
  const N=48,bh=Array.from({length:N},()=>[0,0,0,0,0,0]);const span=hasD?(S[S.length-1].d-d0)||1:(S[S.length-1].t-S[0].t)||1;
  for(let i=1;i<S.length;i++){const p=S[i],q=S[i-1];const x=hasD?(p.d!=null?p.d-d0:null):p.t-S[0].t;if(x==null)continue;const k=Math.min(N-1,Math.floor(x/span*N));
    if(p.hr>0){bh[k][0]+=p.hr;bh[k][1]++}const v=p.v!=null?p.v:(p.d!=null&&q.d!=null&&p.t>q.t?(p.d-q.d)/(p.t-q.t):null);if(v!=null&&v<30){bh[k][2]+=v;bh[k][3]++}if(p.alt!=null){bh[k][4]+=p.alt;bh[k][5]++}}
  out.ch={x:hasD?'d':'t',span:Math.round(span),hr:bh.map(b=>b[1]?Math.round(b[0]/b[1]):0),v:bh.map(b=>b[3]?Math.round(b[2]/b[3]*100)/100:0),alt:bh.some(b=>b[5])?bh.map(b=>b[5]?Math.round(b[4]/b[5]):0):null};
  return out}
function summarize(r){
  const P=r.pts.filter(p=>isFinite(p.t)).sort((a,b)=>a.t-b.t);
  const start=r.start||(P[0]?.t)||Date.now()/1000;
  let mov=0,hrS=0,hrT=0,hrMax=0,pwS=0,pwT=0,asc=0,lastAlt=null;
  const hb=Array(33).fill(0),pb=Array(31).fill(0),vb=Array(29).fill(0);
  // velocidad derivada si falta
  for(let i=1;i<P.length;i++){const a=P[i-1],b=P[i];if(b.v==null&&a.d!=null&&b.d!=null&&b.t>a.t)b.v=(b.d-a.d)/(b.t-a.t)}
  for(let i=1;i<P.length;i++){
    const a=P[i-1],b=P[i];const dt=Math.min(b.t-a.t,10);if(!(dt>0))continue;mov+=dt;
    if(b.hr>0){hrS+=b.hr*dt;hrT+=dt;hrMax=Math.max(hrMax,b.hr);hb[Math.max(0,Math.min(32,Math.floor((b.hr-60)/5)))]+=dt}
    if(b.pw!=null){pwS+=b.pw*dt;pwT+=dt;pb[Math.min(30,Math.floor(b.pw/20))]+=dt}
    if(b.v!=null&&b.v>=0&&b.v<30)vb[Math.min(28,Math.floor(b.v/.25))]+=dt;
    if(b.alt!=null){if(lastAlt==null)lastAlt=b.alt;else if(b.alt-lastAlt>=2){asc+=b.alt-lastAlt;lastAlt=b.alt}else if(lastAlt-b.alt>=2)lastAlt=b.alt}}
  // potencia normalizada (ventana móvil de 30 s)
  let np=null;const pwP=P.filter(p=>p.pw!=null);
  if(pwP.length>60){let j=0,s=0,acc=0,c=0;for(let i=0;i<pwP.length;i++){s+=pwP[i].pw;while(pwP[i].t-pwP[j].t>30){s-=pwP[j].pw;j++}if(pwP[i].t-pwP[0].t>=30){acc+=(s/(i-j+1))**4;c++}}if(c)np=Math.round((acc/c)**.25)}
  const last=P.filter(p=>p.d!=null).pop();
  const dist=r.dist??(last?last.d:null);const dur=r.timer||mov||(P.length?P[P.length-1].t-P[0].t:0);
  const N=60,sh=[],sv=[];
  if(P.length>1){const t0=P[0].t,span=P[P.length-1].t-t0||1;const bh=Array.from({length:N},()=>[0,0]),bv=Array.from({length:N},()=>[0,0]);
    for(const p of P){const k=Math.min(N-1,Math.floor((p.t-t0)/span*N));if(p.hr>0){bh[k][0]+=p.hr;bh[k][1]++}if(p.v!=null&&p.v<30){bv[k][0]+=p.v;bv[k][1]++}}
    for(let k=0;k<N;k++){sh.push(bh[k][1]?Math.round(bh[k][0]/bh[k][1]):0);sv.push(bv[k][1]?Math.round(bv[k][0]/bv[k][1]*100)/100:0)}}
  const avgV=dist&&dur?dist/dur:null;
  let sport=r.sport;if(!sport&&avgV)sport=avgV>5.5?'bike':avgV>1.6?'run':'swim';
  const rd=n=>Array.isArray(n)?n.map(x=>Math.round(x)):n;const multi=r.sport==='brick';
  return {start:Math.round(start),sp:sport||'other',dur:Math.round(dur),dist:dist!=null?Math.round(dist):null,
    asc:(()=>{const x=r.asc!=null?Math.round(r.asc):(asc?Math.round(asc):null);const dd=r.dist??(last?last.d:null);return x!=null&&dd>1000&&x/dd>0.04?null:x})(),hr:hrT?Math.round(hrS/hrT):null,hrMax:hrMax||null,
    pw:!multi&&pwT>60?Math.round(pwS/pwT):null,np:multi?null:np,v:avgV?Math.round(avgV*1000)/1000:null,
    hb:hrT?rd(hb):null,pb:!multi&&pwT>60?rd(pb):null,legs:r.legs||null,segs:(()=>{const rgs=(r.ranges&&r.ranges.length)?r.ranges:(P.length>1?[{sp:sport||'other',a:P[0].t,e:P[P.length-1].t,dur:r.timer||mov,dist:dist,hr:null,hrMax:null}]:[]);const sg=rgs.map(g=>{const x=segAnalysis(P,g,g.sp==='other'&&rgs.length===1?(sport||'other'):g.sp);if(x&&!x.hr&&rgs.length===1){x.hr=hrT?Math.round(hrS/hrT):null;x.hrMax=hrMax||null}return x}).filter(Boolean);return sg.length?sg:null})(),vb:vb.some(x=>x)?rd(vb):null,sh:sh.some(x=>x)?sh:null,sv:sv.some(x=>x)?sv:null}}
async function parseFile(file){
  if(file.size>60e6)throw new Error('El archivo es demasiado grande');
  const name=file.name.toLowerCase();let r;
  if(name.endsWith('.gpx'))r=parseXml(await file.text(),'gpx');
  else if(name.endsWith('.tcx'))r=parseXml(await file.text(),'tcx');
  else{let buf=await file.arrayBuffer();if(new DataView(buf).getUint32(0,true)===0x04034b50)buf=await unzipFit(buf);r=parseFit(buf)}
  if(!r.pts.length&&!r.timer)throw new Error('El archivo no trae datos de la actividad');
  return summarize(r)}
window.TriParse={parseFile,_fit:parseFit,_unzip:unzipFit};
})();
