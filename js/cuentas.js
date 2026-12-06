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
/* Saldo de cada cuenta = saldo inicial (hoja «Cuentas») + movimientos posteriores hasta hoy (sin cuotas futuras).
   Sin «Fecha saldo inicial» (cuentas creadas en la app: parten en $0) suman todos sus movimientos, también los que se carguen con fecha anterior.
   Las archivadas (columna Oculta) quedan aparte en SALARCH: no se muestran ni se eligen, pero su historial sigue. */
var SALARCH=[];
function recalcSaldos(){
  var v=AUXD.Cuentas; if(!v || !ALL.length) return;
  var filas=tablaObj(v); if(!filas.length) return;
  var idx={};
  ALL.forEach(function(o){ var a=o.m.cuenta; (idx[a]=idx[a]||[]).push(o); if(o.m.tipoRaw==='T' && o.m.cat && o.m.cat!==a) (idx[o.m.cat]=idx[o.m.cat]||[]).push(o); });
  var todas=filas.map(function(f){
    var n=f['Cuenta'], mon=f['Moneda']||'CLP', s0=num(f['Saldo inicial'])||0, f0=fecha(f['Fecha saldo inicial'])||'0000-00-00', s=s0, sc=0, nm=0;
    (idx[n]||[]).forEach(function(o){ nm++; if(o.fecha<=f0 || o.fecha>FHOY) return; var e=efecto(o,n,mon); if(e==null) sc++; else s+=e; });
    var on=num(f['Orden']), ex=n===CTA_DEB && typeof cbSinMov==='function'?cbSinMov():0; s+=ex;   /* cobros sin movimiento (cobros.js) */
    return {n:n, t:GMAP[(f['Grupo']||'').toLowerCase()]||'cuenta', m:mon, s:Math.round(s*100)/100, s0:s0, f0:f0,
      dFac:+f['Día facturación']||0, dPago:+f['Día pago']||0, pago:f['Cuenta de pago']||'', incl:si(f['Incluir en total']),
      oculta:si(f['Oculta']), orden:on==null?999:on, extra:ex, sinConv:sc, nMov:nm, pareja:f['Tarjeta pareja']||'', d4:f['Últimos 4']||'', fila:f};
  }).sort(function(a,b){ return a.orden-b.orden; });
  SAL=todas.filter(function(a){ return !a.oculta; });
  SALARCH=todas.filter(function(a){ return a.oculta; });
  fuenteSal='vivo';
}
function infoCta(n){ for(var i=0;i<SAL.length;i++) if(SAL[i].n===n) return SAL[i]; for(var j=0;j<SALARCH.length;j++) if(SALARCH[j].n===n) return SALARCH[j]; return {n:n,t:'cuenta',m:/d[oó]lar/i.test(n)?'USD':'CLP',s:null}; }
function archivada(n){ return SALARCH.some(function(a){ return a.n===n; }); }
/* Qué suma (regla única, idea 7): las cuentas con «Incluir en el total»; las de dólares, convertidas al dólar de la hoja Config.
   La usan Cuentas (Capital / A deber / Balance), Plan («Hoy tienes», cierres, tarjetas) y la comparación con otros meses. */
function tasaCta(a){ return a.m==='CLP'?1:a.m==='USD'?cfgUSD():null; }
function inclCta(a){ return a.incl===undefined ? a.t!=='inversion' : !!a.incl; }
function enTotal(a){ return inclCta(a) && tasaCta(a)!=null; }
function enPesos(a,v){ var r=tasaCta(a); return r==null||v==null?null:Math.round(v*r); }
/* Lo que no entra en Capital / A deber / Balance: «Dolares, Euros y Colombia» */
function noSuman(){
  var p=SAL.filter(function(a){ return !enTotal(a) && a.s; }).map(function(a){ return a.n+(inclCta(a)?' (sin tipo de cambio)':''); });
  if(p.length>4) p=p.slice(0,3).concat([(p.length-3)+' más']);
  return p.length>1?p.slice(0,-1).join(', ')+' y '+p[p.length-1]:p[0]||'';
}
function dCuentas(){
  $('cueLista').hidden=!!CU.sel; $('cueDet').hidden=!CU.sel;
  if(CU.sel){ dCueDet(); return; }
  var nota=$('cueNota'), usd=cfgUSD();
  nota.innerHTML='';
  if(fuenteSal==='vivo'){
    /* Arriba: la ayuda y ⚙️ para administrar las cuentas (agregar, editar, archivar, desarchivar): en la lista no va el «+» */
    nota.className='cue-top'; var dd=el('details','cue-ayuda'); dd.appendChild(el('summary',null,'ⓘ Cómo calculo los saldos'));
    dd.appendChild(el('div','ayuda','Saldo de hoy = saldo inicial que anotaste + los movimientos posteriores (las cuotas futuras no cuentan); las cuentas creadas en la app parten en $0 y suman todos sus movimientos. Capital, A deber y Balance suman las cuentas con «Incluir en el total»'+(usd?'; las de dólares, convertidas a '+pesos(usd)+' por dólar (hoja Config)':'')+'. Las que no suman se ven con fondo gris. Toca una cuenta para ver sus movimientos.'));
    nota.appendChild(dd);
    var ga=el('button','btn cue-adm','⚙️ Administrar'); ga.type='button'; ga.setAttribute('aria-label','Administrar cuentas: agregar, editar, archivar o desarchivar');
    ga.addEventListener('click',adminCuentas); nota.appendChild(ga); }
  else { nota.className='note'; nota.textContent='Todavía no pude leer tus saldos iniciales; si no aparecen los saldos, toca «Actualizar».'; }
  var cap=0, deu=0;
  SAL.forEach(function(a){ if(!enTotal(a)) return; var v=enPesos(a,a.s); if(v<0) deu+=-v; else cap+=v; });
  $('gsum').innerHTML='';
  [['Capital',pesos(cap),'color:var(--accent)'],['A deber',pesos(deu),''],['Balance',pesos(cap-deu),'']].forEach(function(x,i){
    var d=el('div','tile'); d.appendChild(el('div','k',x[0])); var v=el('div','v'+(i===1?' g':''),x[1]); if(x[2]) v.setAttribute('style',x[2]); d.appendChild(v); $('gsum').appendChild(d); });
  var nx=noSuman(); $('gsumNo').textContent=nx?'Sin contar '+nx+'.':''; $('gsumNo').hidden=!nx;
  var host=$('grupos'); host.innerHTML='';
  GRUPOS.forEach(function(g){
    var its=SAL.filter(function(a){return a.t===g[0];}); if(!its.length) return; var sub=0;
    its.forEach(function(a){ if(enTotal(a)) sub+=enPesos(a,a.s); });     /* subtotal = lo que suma (dólares convertidos) */
    var box=el('article','grp'), h=el('h3'); h.appendChild(el('span',null,g[1]));
    var r=el('span','n',g[0]==='tarjeta'?(sub<0?'A pagar '+pesos(-sub):'Saldo '+pesos(sub)):pesos(sub)); r.style.fontFamily='var(--font-num)';
    h.appendChild(r); box.appendChild(h);
    its.forEach(function(a){
      /* «Incluir en el total» apagado: la cuenta queda en su lugar, con fondo gris y «no suma» */
      var suma=enTotal(a), row=el('button','arow'+(suma?'':' nosuma')); row.type='button';
      var nm=el('span',null,a.n); if(!suma) nm.appendChild(el('small','ns',inclCta(a)?'no suma: falta el dólar en Config':'no suma al total')); row.appendChild(nm);
      /* Tarjetas: monto sin signo + «por pagar»/«a favor». El resto: saldo negativo con «−» (no solo el color) */
      var tj=g[0]==='tarjeta', ng=a.s<0 && !tj, v=el('span','n',(ng?'−':'')+(a.m==='CLP'?pesos(Math.abs(a.s)):simb(a.m)+cifra(Math.abs(a.s))));
      if(a.s===0) v.classList.add('zero'); else if(tj){ v.classList.add(a.s<0?'neg2':'pos'); v.appendChild(el('small',null,a.s<0?'por pagar':'a favor')); } else { v.classList.add(a.s>0?'pos':'neg2'); if(ng) v.appendChild(el('small',null,g[0]==='cobrar'?'les debes':'en contra')); }
      if(suma && a.m!=='CLP' && a.s) v.appendChild(el('small',null,'≈ '+pesos(Math.abs(enPesos(a,a.s)))));
      if(a.sinConv) v.appendChild(el('small',null,a.sinConv+' sin convertir'));
      if(a.extra) v.appendChild(el('small',null,'incluye '+pesos(a.extra)+' de cobros sin movimiento aún'));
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

/* «Pagar» (abajo, junto al «+») en una tarjeta en pesos: traspaso desde su cuenta de pago por lo que debes hoy */
function pagarTarjeta(){
  var inf=infoCta(CU.sel), acc=inf.n, desde=inf.pago||(SAL.filter(function(a){ return a.t==='cuenta'; })[0]||{}).n||'';
  abrirMov({titulo:'Pagar '+acc, ayuda:'Revisa el monto: parte con todo lo que debes hoy (sin cuotas futuras). Si el bot ya registró este pago desde el correo, no lo agregues de nuevo.',
    m:{tipoRaw:'T', cuenta:desde, cat:acc, sub:'', nota:'Pago tarjeta '+acc, clp:inf.s<0?Math.round(-inf.s):null, moneda:'CLP', desc:''}},'prefill');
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
  /* Cabecera compacta (idea 7): saldo (tocarlo abre «Cuadrar saldo») y Mes/Año en una línea; Entradas/Salidas/Neto en una franja
     delgada; ✏️ arriba (barra «‹ Volver»); «+» y, en tarjetas, «Pagar» abajo (pintarFab) */
  var cab=el('div','cdet');
  if(inf.s!=null){
    var sb=el('button','csal'), et=tarj?(inf.s<0?'por pagar':inf.s>0?'a favor':'al día'):'saldo hoy'; sb.type='button';
    if(mon!=='CLP' && inf.s && tasaCta(inf)) et+=' · ≈ '+pesos(Math.abs(enPesos(inf,inf.s)));
    sb.appendChild(el('b',null,tarj?enMon(Math.abs(inf.s),mon):enMon(inf.s,mon))); sb.appendChild(el('small',null,et));
    if(inf.fila){ sb.appendChild(el('span','cua','Cuadrar ›')); sb.setAttribute('aria-label','Saldo '+(tarj?enMon(Math.abs(inf.s),mon)+' '+et:enMon(inf.s,mon))+'. Toca para cuadrarlo con el banco');
      sb.addEventListener('click',function(){ cuadrarSaldo(inf); }); }
    else sb.disabled=true;
    cab.appendChild(sb);
  }
  var seg=el('div','seg mini'); seg.setAttribute('role','group'); seg.setAttribute('aria-label','Vista');
  [['m','Mes','Mensual'],['a','Año','Anual']].forEach(function(x){ var b=el('button',null,x[1]); b.type='button'; b.setAttribute('aria-pressed',CU.modo===x[0]); b.setAttribute('aria-label',x[2]);
    b.addEventListener('click',function(){ CU.modo=x[0]; if(x[0]==='a') CU.anio=CU.per.slice(0,4); dibujar(); }); seg.appendChild(b); });
  cab.appendChild(seg); host.appendChild(cab);

  if(archivada(acc)) host.appendChild(el('div','note','Cuenta archivada: no aparece en Cuentas ni al elegir cuenta. Para desarchivarla, toca ✏️.'));
  if(tarj && !D) host.appendChild(el('div','note','Sin día de facturación: agrupo por mes calendario. Ponlo con ✏️.'));

  function sumar(l){ var e=0,s=0,p=0; l.forEach(function(x){ if(x.v==null){p++;return;} if(x.v>=0) e+=x.v; else s+=-x.v; }); return {e:e,s:s,p:p}; }
  function tiles(t){
    var box=el('div','franja');
    [[tarj?'Pagos':'Entradas',t.e,'i','+'],[tarj?'Cargos':'Salidas',t.s,'g','−'],['Neto',t.e-t.s,'','']].forEach(function(x){
      var sp=el('span'); sp.appendChild(el('small',null,x[0])); sp.appendChild(el('b',x[1]?x[2]:'',(x[3]&&x[1]?x[3]:'')+enMon(x[1],mon))); box.appendChild(sp); });
    host.appendChild(box);
    if(t.p) host.appendChild(el('div','note',t.p+' movimiento'+(t.p>1?'s':'')+' en otra moneda sin convertir; no suman a estos totales.'));
  }

  if(CU.modo==='m'){
    /* Barra de mes: en tarjetas con día de facturación, el período es el ciclo que cierra ese mes */
    var i=keys.indexOf(CU.per), bm={cap:true, pv:i>0, nx:i<keys.length-1, a:i>0?etqMes(keys[i-1],CU.per):'', b:i<keys.length-1?etqMes(keys[i+1],CU.per):'',
      mover:function(d){ var k=keys[keys.indexOf(CU.per)+d]; if(k) CU.per=k; }};
    if(tarj && D){
      var pf=perFechas(CU.per,D);
      bm.t='Factura ~'+fechaC(pf.fin)+(pf.fin.getFullYear()!==hoy.getFullYear()?' '+pf.fin.getFullYear():''); bm.cap=false;
      bm.sub=(CU.per===actual?'En curso · ':'Compras ')+fechaC(pf.ini)+' – '+fechaC(pf.fin)+(inf.dPago?' · se paga ~'+inf.dPago+' '+MESC[+sumarMeses(CU.per,1).slice(5,7)-1]:'');
    } else { bm.t=nombre(CU.per); bm.sub=CU.per===actual?'mes en curso':''; }
    barraMes(bm);
    var dl=lst.filter(function(x){ return x.per===CU.per; });
    tiles(sumar(dl));
    var dd=el('div'); host.appendChild(dd);
    var map=new Map(); dl.forEach(function(x){ map.set(x.o,x); });
    pintarDias(dd,dl.map(function(x){return x.o;}),false,0,{
      fila:function(o){ return filaCta(o,map.get(o),acc,mon); },
      compras:function(L,en){ var v=0, x0=map.get(en[0]); en.forEach(function(o){ v+=map.get(o).v||0; });   /* una compra dividida: lo que salió de esta cuenta y el saldo después */
        return filaCompra(L,{monto:{t:(v<0?'-':'+')+enMon(Math.abs(v),mon), c:v<0?'g':'i', small:x0.saldo!=null?'saldo '+enMon(x0.saldo,mon):''}}); },
      totDia:function(l){ var t=sumar(l.map(function(o){return map.get(o);})), n=t.e-t.s; return [[n<0?'g':'i',(n<0?'':'+')+enMon(n,mon)]]; }
    });
  } else {
    var anios={}; keys.forEach(function(k){ anios[k.slice(0,4)]=1; }); var ay=Object.keys(anios).sort(), j=ay.indexOf(CU.anio);
    if(j<0){ CU.anio=ay[ay.length-1]; j=ay.length-1; }
    barraMes({t:'Año '+CU.anio, sub:tarj&&D?'por periodo de facturación':'por mes', pv:j>0, nx:j<ay.length-1, a:j>0?ay[j-1]:'', b:j<ay.length-1?ay[j+1]:'',
      mover:function(d){ var y=ay[ay.indexOf(CU.anio)+d]; if(y) CU.anio=y; }});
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
/* En una cuenta: la misma fila de siempre, con lo que entró o salió de esta cuenta y el saldo después */
function filaCta(o,x,acc,mon){
  var m=o.m, mt=x.v==null?{t:simb(m.moneda)+cifra(Math.abs(m.importe||0)), c:'t'}:{t:(x.v<0?'-':'+')+enMon(Math.abs(x.v),mon), c:x.v<0?'g':'i'};
  mt.small=x.saldo!=null?'saldo '+enMon(x.saldo,mon):o.fecha>FHOY?'futuro':'';
  return fila(o,{monto:mt});
}
