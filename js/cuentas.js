/* Pestaña Cuentas: saldos (hoja «Cuentas»), detalle de una cuenta y pagar tarjeta. */
/* ---------- Cuentas ---------- */
var GRUPOS=[['efectivo','Efectivo'],['cuenta','Cuentas'],['tarjeta','Tarjetas de crédito'],['cobrar','Me deben'],['inversion','Inversiones']];
var GMAP={'efectivo':'efectivo','cuentas':'cuenta','tarjetas de crédito':'tarjeta','tarjetas de credito':'tarjeta','inversiones':'inversion','por cobrar':'cobrar'};
/* Tabla de una hoja (encabezado + filas) -> lista de objetos por nombre de columna */
function tablaObj(v){
  var h=(v[0]||[]).map(function(x){return String(x).trim();});
  return v.slice(1).filter(function(r){ return r && r.length && String(r[0]||'').trim(); }).map(function(r){
    var o={}; h.forEach(function(k,i){ o[k]=r[i]==null?'':String(r[i]).trim(); }); return o; });
}
/* Saldo de cada cuenta = saldo inicial (hoja «Cuentas») + movimientos posteriores hasta hoy (sin cuotas futuras) */
function recalcSaldos(){
  var v=AUXD.Cuentas; if(!v || !ALL.length) return;
  var filas=tablaObj(v); if(!filas.length) return;
  var idx={};
  ALL.forEach(function(o){ var a=o.m.cuenta; (idx[a]=idx[a]||[]).push(o); if(o.m.tipoRaw==='T' && o.m.cat && o.m.cat!==a) (idx[o.m.cat]=idx[o.m.cat]||[]).push(o); });
  SAL=filas.map(function(f){
    var n=f['Cuenta'], mon=f['Moneda']||'CLP', s0=num(f['Saldo inicial'])||0, f0=fecha(f['Fecha saldo inicial'])||'0000-00-00', s=s0, sc=0;
    (idx[n]||[]).forEach(function(o){ if(o.fecha<=f0 || o.fecha>FHOY) return; var e=efecto(o,n,mon); if(e==null) sc++; else s+=e; });
    return {n:n, t:GMAP[(f['Grupo']||'').toLowerCase()]||'cuenta', m:mon, s:Math.round(s*100)/100, s0:s0, f0:f0,
      dFac:+f['Día facturación']||0, dPago:+f['Día pago']||0, pago:f['Cuenta de pago']||'', incl:si(f['Incluir en total']),
      oculta:si(f['Oculta']), orden:+f['Orden']||999, sinConv:sc};
  }).filter(function(a){ return !a.oculta; }).sort(function(a,b){ return a.orden-b.orden; });
  fuenteSal='vivo';
}
function infoCta(n){ for(var i=0;i<SAL.length;i++) if(SAL[i].n===n) return SAL[i]; return {n:n,t:'cuenta',m:/d[oó]lar/i.test(n)?'USD':'CLP',s:null}; }
function enTotal(a){ return a.incl===undefined ? (a.t!=='inversion' && a.m==='CLP') : (a.incl && a.m==='CLP'); }
/* «inversiones, cuentas en dólares y Me deben»: lo que no entra en Capital / A deber / Balance (ver enTotal) */
function noSuman(){
  var p=[], ya={}; function add(t){ if(!ya[t]){ ya[t]=1; p.push(t); } }
  SAL.forEach(function(a){ if(enTotal(a)) return; if(a.t==='inversion') add('inversiones'); else if(a.m!=='CLP') add(a.m==='USD'?'cuentas en dólares':'cuentas en '+a.m); else add(a.n); });
  return p.length>1?p.slice(0,-1).join(', ')+' ni '+p[p.length-1]:p[0]||'';
}
function dCuentas(){
  $('cueLista').hidden=!!CU.sel; $('cueDet').hidden=!CU.sel;
  if(CU.sel){ dCueDet(); return; }
  var nota=$('cueNota');
  nota.innerHTML='';
  if(fuenteSal==='vivo'){ nota.className='cue-ayuda'; var dd=el('details'); dd.appendChild(el('summary',null,'ⓘ Cómo calculo los saldos'));
    dd.appendChild(el('div','ayuda','Saldo de hoy = saldo inicial que anotaste + los movimientos posteriores (las cuotas futuras no cuentan). Toca una cuenta para ver sus movimientos.')); nota.appendChild(dd); }
  else { nota.className='note'; nota.textContent='Todavía no pude leer tus saldos iniciales; si no aparecen los saldos, toca «Actualizar».'; }
  var cap=0, deu=0;
  SAL.forEach(function(a){ if(!enTotal(a)) return; if(a.s<0) deu+=-a.s; else cap+=a.s; });
  $('gsum').innerHTML='';
  [['Capital',pesos(cap),'color:var(--accent)'],['A deber',pesos(deu),''],['Balance',pesos(cap-deu),'']].forEach(function(x,i){
    var d=el('div','tile'); d.appendChild(el('div','k',x[0])); var v=el('div','v'+(i===1?' g':''),x[1]); if(x[2]) v.setAttribute('style',x[2]); d.appendChild(v); $('gsum').appendChild(d); });
  var nx=noSuman(); $('gsumNo').textContent=nx?'Sin contar '+nx+'.':''; $('gsumNo').hidden=!nx;
  var host=$('grupos'); host.innerHTML='';
  GRUPOS.forEach(function(g){
    var its=SAL.filter(function(a){return a.t===g[0];}); if(!its.length) return; var sub=0;
    var otras={}; its.forEach(function(a){ if(a.m==='CLP') sub+=a.s; else if(a.s) otras[a.m]=(otras[a.m]||0)+a.s; });
    var box=el('article','grp'), h=el('h3'); h.appendChild(el('span',null,g[1]));
    var r=el('span','n',g[0]==='tarjeta'?(sub<0?'A pagar '+pesos(-sub):'Saldo '+pesos(sub)):pesos(sub)); r.style.fontFamily='var(--font-num)';
    Object.keys(otras).forEach(function(mn){ var v=otras[mn]; r.appendChild(el('small','aparte',(v<0?'− ':'+ ')+enMon(Math.abs(v),mn)+' aparte')); });   /* las cuentas en otra moneda no suman al subtotal en pesos */
    h.appendChild(r); box.appendChild(h);
    its.forEach(function(a){
      var row=el('button','arow'); row.type='button'; row.appendChild(el('span',null,a.n));
      /* Tarjetas: monto sin signo + «por pagar»/«a favor». El resto: saldo negativo con «−» (no solo el color) */
      var tj=g[0]==='tarjeta', ng=a.s<0 && !tj, v=el('span','n',(ng?'−':'')+(a.m==='CLP'?pesos(Math.abs(a.s)):simb(a.m)+cifra(Math.abs(a.s))));
      if(a.s===0) v.classList.add('zero'); else if(tj){ v.classList.add(a.s<0?'neg2':'pos'); v.appendChild(el('small',null,a.s<0?'por pagar':'a favor')); } else { v.classList.add(a.s>0?'pos':'neg2'); if(ng) v.appendChild(el('small',null,g[0]==='cobrar'?'les debes':'en contra')); }
      if(a.sinConv) v.appendChild(el('small',null,a.sinConv+' sin convertir'));
      row.appendChild(v); row.appendChild(el('span','go','›'));
      row.addEventListener('click',function(){ if(a.n===CTA_DEB){ irMeDeben(); return; } navEntrar(function(){ CU.sel=a.n; CU.modo='m'; CU.per=null; CU.anio=null; }); });
      box.appendChild(row);
    });
    host.appendChild(box);
  });
  var fut=ALL.filter(function(o){ return o.fecha>FHOY && !o.pend && o.tipo==='G'; });
  if(fut.length){
    var M={}; fut.forEach(function(o){ (M[o.k]=M[o.k]||[]).push(o); });
    var bx=el('article','grp'), hh=el('h3'), tf=fut.reduce(function(a,o){return a+o.monto;},0);
    hh.appendChild(el('span',null,'Compromisos futuros')); var rn=el('span','n',pesos(tf)); rn.style.fontFamily='var(--font-num)'; hh.appendChild(rn); bx.appendChild(hh);
    bx.appendChild(el('div','ayuda','Cuotas y cargos ya programados para los próximos meses (no cuentan en los saldos de hoy). Toca un mes para ver el detalle.')).style.padding='0 12px 6px';
    Object.keys(M).sort().forEach(function(k){
      var t=M[k].reduce(function(a,o){return a+o.monto;},0), row=el('button','arow'); row.type='button';
      row.appendChild(el('span',null,nombre(k)+' · '+M[k].length+' cargo'+(M[k].length>1?'s':''))); row.appendChild(el('span','n neg2',pesos(t))); row.appendChild(el('span','go','›'));
      var det=el('div'); det.hidden=true;
      row.addEventListener('click',function(){ det.hidden=!det.hidden; if(!det.hidden && !det.firstChild) pintarDias(det,M[k],false,0); });
      bx.appendChild(row); bx.appendChild(det); });
    host.appendChild(bx);
  }
}

function dim(y,m){ return new Date(y,m,0).getDate(); }
/* Periodo de facturación (clave = mes en que cierra) */
function perDe(f,D){
  if(!D) return f.slice(0,7);
  var y=+f.slice(0,4), m=+f.slice(5,7), d=+f.slice(8,10);
  return d<=Math.min(D,dim(y,m))?f.slice(0,7):sumarMeses(f.slice(0,7),1);
}
function perFechas(k,D){
  var y=+k.slice(0,4), m=+k.slice(5,7), fin=new Date(y,m-1,Math.min(D,dim(y,m)));
  var p=sumarMeses(k,-1), py=+p.slice(0,4), pm=+p.slice(5,7), ini=new Date(py,pm-1,Math.min(D,dim(py,pm))+1);
  return {ini:ini, fin:fin};
}
/* Efecto de un movimiento en el saldo de una cuenta (en la moneda de la cuenta). null = sin convertir. */
function efecto(o,acc,mon){
  var m=o.m, v;
  if(mon==='CLP') v=(m.clp!=null)?m.clp:(m.moneda==='CLP'?m.importe:null);
  else if(m.moneda===mon) v=m.importe;
  else if(m.tc && m.tc>20){ var p=(m.clp!=null)?m.clp:m.importe; v=p==null?null:Math.round(p/m.tc*100)/100; }
  else v=null;
  if(v==null) return null;
  if(m.cuenta===acc) return m.tipoRaw==='I'?v:-v;
  return v; /* traspaso que entra */
}
function movsCuenta(acc){ return ALL.filter(function(o){ return o.m.cuenta===acc || (o.m.tipoRaw==='T' && o.m.cat===acc); }); }

function dCueDet(){
  var acc=CU.sel, inf=infoCta(acc), mon=inf.m||'CLP', tarj=inf.t==='tarjeta', D=tarj?(inf.dFac||0):0;
  var lst=movsCuenta(acc).map(function(o){ return {o:o, per:perDe(o.fecha,D), v:efecto(o,acc,mon)}; });
  if(inf.f0){                                   /* saldo después de cada movimiento (lst va de más nuevo a más antiguo) */
    var s=inf.s0;
    lst.slice().reverse().forEach(function(x){ if(x.o.fecha>inf.f0 && x.o.fecha<=FHOY){ if(x.v!=null) s+=x.v; x.saldo=s; } });
    s=inf.s0;
    lst.forEach(function(x){ if(x.o.fecha<=inf.f0){ x.saldo=s; if(x.v!=null) s-=x.v; } });
  }
  var keysS={}; lst.forEach(function(x){ keysS[x.per]=1; });
  var actual=perDe(FHOY,D); keysS[actual]=1;
  var keys=Object.keys(keysS).sort();
  if(!CU.per || !keysS[CU.per]) CU.per=keysS[actual]&&actual<=keys[keys.length-1]?actual:keys[keys.length-1];
  if(!CU.anio) CU.anio=CU.per.slice(0,4);
  var host=$('cueDet'); host.innerHTML='';

  if(inf.s!=null){ var cuando='hoy', sd=el('div','dtot',enMon(inf.s,mon)); sd.appendChild(el('small',null,(tarj?(inf.s<0?'por pagar':'a favor'):'saldo')+' · '+cuando)); host.appendChild(sd); }
  if(tarj && mon==='CLP' && inf.s<0){
    var bp=el('button','btn pri','Pagar tarjeta'); bp.style.cssText='width:100%;margin:4px 0 10px;padding:10px';
    bp.addEventListener('click',function(){ abrirMov({titulo:'Pagar '+acc, ayuda:'Revisa el monto: parte con todo lo que debes hoy (sin cuotas futuras). Si el bot ya registró este pago desde el correo, no lo agregues de nuevo.',
      m:{tipoRaw:'T', cuenta:inf.pago||'Linea de crédito BCI', cat:acc, sub:'', nota:'Pago tarjeta '+acc, clp:Math.round(-inf.s), moneda:'CLP', desc:''}},'prefill'); });
    host.appendChild(bp); }

  var seg=el('div','seg full'); seg.setAttribute('role','group'); seg.setAttribute('aria-label','Vista');
  [['m','Mensual'],['a','Anual']].forEach(function(x){ var b=el('button',null,x[1]); b.setAttribute('aria-pressed',CU.modo===x[0]);
    b.addEventListener('click',function(){ CU.modo=x[0]; if(x[0]==='a') CU.anio=CU.per.slice(0,4); dibujar(); }); seg.appendChild(b); });
  host.appendChild(seg);

  if(tarj && !D) host.appendChild(el('div','note','Sin día de facturación en la hoja «Cuentas»: agrupo por mes calendario.'));

  var nav=el('div','cnav'), pv=el('button','btn mesb','‹'), nx=el('button','btn mesb','›'), ti=el('div','ti');
  pv.setAttribute('aria-label','Anterior'); nx.setAttribute('aria-label','Siguiente');
  nav.appendChild(pv); nav.appendChild(ti); nav.appendChild(nx); host.appendChild(nav);

  function sumar(l){ var e=0,s=0,p=0; l.forEach(function(x){ if(x.v==null){p++;return;} if(x.v>=0) e+=x.v; else s+=-x.v; }); return {e:e,s:s,p:p}; }
  function tiles(t){
    var box=el('section','sum');
    [[tarj?'Pagos y abonos':'Entradas',t.e,'i'],[tarj?'Cargos':'Salidas',t.s,'g'],['Neto',t.e-t.s,'']].forEach(function(x){
      var d=el('div','tile'); d.appendChild(el('div','k',x[0])); d.appendChild(el('div','v '+x[2],enMon(x[1],mon))); box.appendChild(d); });
    host.appendChild(box);
    if(t.p) host.appendChild(el('div','note',t.p+' movimiento'+(t.p>1?'s':'')+' en otra moneda sin convertir; no suman a estos totales.'));
  }

  if(CU.modo==='m'){
    var i=keys.indexOf(CU.per);
    pv.disabled=i<=0; nx.disabled=i>=keys.length-1;
    pv.addEventListener('click',function(){ CU.per=keys[i-1]; dibujar(); });
    nx.addEventListener('click',function(){ CU.per=keys[i+1]; dibujar(); });
    pv.textContent='‹'+(i>0?' '+etqMes(keys[i-1],CU.per):''); nx.textContent=(i<keys.length-1?etqMes(keys[i+1],CU.per)+' ':'')+'›';
    if(tarj && D){
      var pf=perFechas(CU.per,D);
      ti.appendChild(el('b',null,'Factura ~'+fechaC(pf.fin)+' '+pf.fin.getFullYear()));
      var pg=inf.dPago?(' · se paga ~'+inf.dPago+' '+MESC[+sumarMeses(CU.per,1).slice(5,7)-1]):'';
      ti.appendChild(el('span',null,'Compras del '+fechaC(pf.ini)+' al '+fechaC(pf.fin)+pg+(CU.per===actual?' · en curso':'')));
    } else {
      var b=el('b',null,nombre(CU.per)); b.style.textTransform='capitalize'; ti.appendChild(b);
      if(CU.per===actual) ti.appendChild(el('span',null,'mes en curso'));
    }
    var dl=lst.filter(function(x){ return x.per===CU.per; });
    tiles(sumar(dl));
    var dd=el('div'); host.appendChild(dd);
    var map=new Map(); dl.forEach(function(x){ map.set(x.o,x); });
    pintarDias(dd,dl.map(function(x){return x.o;}),false,0,{
      fila:function(o){ return filaCta(o,map.get(o),acc,mon); },
      totDia:function(l){ var t=sumar(l.map(function(o){return map.get(o);})), n=t.e-t.s; return [[n<0?'g':'i',(n<0?'':'+')+enMon(n,mon)]]; }
    });
  } else {
    var anios={}; keys.forEach(function(k){ anios[k.slice(0,4)]=1; }); var ay=Object.keys(anios).sort(), j=ay.indexOf(CU.anio);
    if(j<0){ CU.anio=ay[ay.length-1]; j=ay.length-1; }
    pv.disabled=j<=0; nx.disabled=j>=ay.length-1;
    pv.addEventListener('click',function(){ CU.anio=ay[j-1]; dibujar(); });
    nx.addEventListener('click',function(){ CU.anio=ay[j+1]; dibujar(); });
    pv.textContent='‹'+(j>0?' '+ay[j-1]:''); nx.textContent=(j<ay.length-1?ay[j+1]+' ':'')+'›';
    ti.appendChild(el('b',null,'Año '+CU.anio));
    ti.appendChild(el('span',null,tarj&&D?'por periodo de facturación':'por mes'));
    var dela=lst.filter(function(x){ return x.per.slice(0,4)===CU.anio; });
    tiles(sumar(dela));
    var card=el('div','lcard');
    for(var mm=12; mm>=1; mm--){
      var k=CU.anio+'-'+('0'+mm).slice(-2), l=dela.filter(function(x){ return x.per===k; });
      if(!l.length && !keysS[k]) continue;
      var t=sumar(l), n=t.e-t.s, lab=MESES[mm-1];
      if(tarj&&D){ var f2=perFechas(k,D); lab='Factura ~'+fechaC(f2.fin); }
      var r=el('button','lrow'+(l.length?'':' dim')); r.type='button';
      r.appendChild(el('span','badge plain',String(l.length)));
      var nm=el('span',null,lab); nm.style.textTransform=tarj&&D?'':'capitalize'; r.appendChild(nm);
      var nn=el('span','n',enMon(n,mon)); nn.classList.add(n<0?'neg2':n>0?'pos':'zero');
      nn.appendChild(el('small',null,(tarj?'cargos ':'salidas ')+enMon(t.s,mon))); r.appendChild(nn);
      r.appendChild(el('span','go','›'));
      (function(k){ r.addEventListener('click',function(){ navEntrar(function(){ CU.modo='m'; CU.per=k; }); }); })(k);
      card.appendChild(r);
    }
    if(!card.children.length) card.appendChild(vacio('No hay movimientos este año.'));
    host.appendChild(card);
  }
}
function filaCta(o,x,acc,mon){
  var m=o.m, r=el('div','row'+(m.tipoRaw==='T'?' tr':'')), t=el('div','t'), tit;
  if(m.tipoRaw==='T') tit=m.cuenta===acc?('Traspaso a '+(m.cat||'cuenta sin identificar')):('Traspaso desde '+m.cuenta);
  else tit=o.cat+(o.sub?' · '+o.sub:'');
  t.appendChild(el('b',null,tit));
  var s=el('div','sub'); chips(s,o,false); t.appendChild(s); r.appendChild(t);
  var a;
  if(x.v==null) a=el('div','amt t',simb(m.moneda)+cifra(Math.abs(m.importe||0)));
  else a=el('div','amt '+(x.v<0?'g':'i'),(x.v<0?'-':'+')+enMon(Math.abs(x.v),mon));
  if(x.saldo!=null) a.appendChild(el('small',null,'saldo '+enMon(x.saldo,mon)));
  else if(o.fecha>FHOY) a.appendChild(el('small',null,'futuro'));
  r.appendChild(a);
  return tocable(r,o);
}
