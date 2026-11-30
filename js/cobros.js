/* «Me deben» por cobro (hoja «Cobros»): cálculo, vista y acciones.
   Un cobro = algo que pagaste por otros («Pasajes Brasil»). En «Movimientos» la parte de otros es un traspaso
   a «Me deben» con Subcategoría = nombre del cobro; cada pago es un traspaso desde «Me deben» con la misma Subcategoría.
   La hoja «Cobros» guarda quién debe cuánto (partes), los pagos, lo asumido, las personas y el tope de diferencias.
   Cada acción va en un solo «lote» al endpoint: se guarda y se deshace de una vez. */
var CB_COLS=['ID','Tipo','Cobro','Parte','Persona','Monto','Fecha','Mov','Categoría','Apodo','Alias','Teléfono','Nota'];
var CB={tab:'rev', v:'lista', sel:null, sald:false, ocupado:false}, CBM=null, NC=null;
var CB_ICON={viaje:'✈️',vuelo:'✈️',comida:'🍔',restaurant:'🍔',regalo:'🎁',salida:'🍻',carrete:'🍻',super:'🛒',transporte:'🚕',uber:'🚕'};

/* ---------- utilidades ---------- */
function cbH(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(x){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]; }); }
function cbNorm(x){ return sinT(x).replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim(); }
function cbTitulo(s){ return String(s||'').toLowerCase().replace(/(^|\s)\S/g,function(x){ return x.toUpperCase(); }).trim(); }
function cbId(p){ var s=''; for(var i=0;i<12;i++) s+=Math.floor(Math.random()*16).toString(16); return p+s; }
function cbMonto(s){ var d=String(s==null?'':s).replace(/[^\d-]/g,''); return d&&d!=='-'?+d:0; }
function cbIx(c){ return COLS.indexOf(c); }
function cbIcon(c){ var k=sinT(c.cat+' '+c.n); for(var x in CB_ICON) if(k.indexOf(x)>=0) return CB_ICON[x]; return '🧾'; }
function cbMovId(id){ for(var i=0;i<ALL.length;i++) if(ALL[i].m.id===id) return ALL[i]; return null; }
function cbBase(id){ return String(id||'').replace(/-\d+$/,''); }

/* ---------- modelo (lee la hoja «Cobros») ---------- */
function cbFilas(){
  var v=AUXD.Cobros; if(!v||!v.length) return [];
  var enc=v[0].map(String);
  return v.slice(1).map(function(r){ var o={}; enc.forEach(function(c,j){ o[c]=r[j]==null?'':String(r[j]).trim(); }); return o; }).filter(function(o){ return o.ID; });
}
function cbModelo(){
  var F=cbFilas(), M={cobros:[], porId:{}, partes:{}, pers:[], persN:{}, ign:{}, usados:{}, tope:1000, topeFila:null};
  F.forEach(function(r){
    if(r.Tipo==='cobro'){ var c={id:r.ID, n:r.Cobro, total:num(r.Monto)||0, f:fecha(r.Fecha)||FHOY, mov:r.Mov, cat:r['Categoría'], g:[], row:r}; M.cobros.push(c); M.porId[c.id]=c; }
    else if(r.Tipo==='persona'){ var p={id:r.ID, n:r.Persona, ap:r.Apodo, al:r.Alias?r.Alias.split(' | ').filter(Boolean):[], tel:r['Teléfono'], row:r}; M.pers.push(p); M.persN[cbNorm(p.n)]=p; }
    else if(r.Tipo==='ignorar') M.ign[r.Mov]=1;
    else if(r.Tipo==='ajuste' && r.ID==='tope'){ M.tope=num(r.Monto)||1000; M.topeFila=r; }
  });
  F.forEach(function(r){ if(r.Tipo!=='parte') return; var c=M.porId[r.Cobro]; if(!c) return;
    var p={id:r.ID, c:c, n:r.Persona, toca:num(r.Monto)||0, pag:[], asu:[], row:r}; c.g.push(p); M.partes[p.id]=p; });
  F.forEach(function(r){ if(r.Tipo!=='pago' && r.Tipo!=='asumido') return; var p=M.partes[r.Parte]; if(!p) return;
    (r.Tipo==='pago'?p.pag:p.asu).push({id:r.ID, m:num(r.Monto)||0, f:fecha(r.Fecha)||'', mov:r.Mov, nota:r.Nota, row:r}); if(r.Mov) M.usados[r.Mov]=1; });
  M.cobros.sort(function(a,b){ return a.f<b.f?1:a.f>b.f?-1:0; });
  return M;
}
function cbM(){ if(!CBM || CBM._v!==AUXD.Cobros || CBM._a!==ALL){ CBM=cbModelo(); CBM._v=AUXD.Cobros; CBM._a=ALL; } return CBM; }
function cbSum(L){ return L.reduce(function(a,x){ return a+x.m; },0); }
function cbFalta(p){ return p.toca-cbSum(p.pag)-cbSum(p.asu); }            /* negativa = pagó de más */
function cbListo(p){ return cbFalta(p)<=0; }
function cbFaltaC(c){ return c.g.reduce(function(a,p){ return a+Math.max(0,cbFalta(p)); },0); }
function cbTocaC(c){ return c.g.reduce(function(a,p){ return a+p.toca; },0); }
function cbAbierto(c){ return c.g.some(function(p){ return !cbListo(p); }); }
function cbIguales(c){ return c.g.length>1 && c.g.every(function(p){ return Math.abs(p.toca-c.g[0].toca)<=1; }); }
function cbPct(c){ var t=cbTocaC(c); return t?Math.round((t-cbFaltaC(c))/t*100):100; }
function cbNom(p){ if(p.n) return p.n; var k=0; for(var i=0;i<p.c.g.length;i++){ if(!p.c.g[i].n) k++; if(p.c.g[i]===p) break; } return 'Sin nombre '+k; }
function cbPers(n){ return cbM().persN[cbNorm(n)]||null; }
function cbPendDe(n){ var L=[], k=cbNorm(n); cbM().cobros.forEach(function(c){ c.g.forEach(function(p){ if(p.n && cbNorm(p.n)===k && !cbListo(p)) L.push(p); }); }); return L; }
function cbTotal(){ return cbM().cobros.reduce(function(a,c){ return a+cbFaltaC(c); },0); }
/* Movimientos del cobro: la parte de otros (traspaso a «Me deben» con Subcategoría = cobro) y tu parte (mismo ID base) */
function cbMovsDeben(c){ return ALL.filter(function(o){ return o.m.tipoRaw==='T' && o.m.cat===CTA_DEB && o.m.cuenta!==CTA_DEB && o.m.sub===c.n; }); }
function cbMovsDelCobro(c){ return ALL.filter(function(o){ return o.m.tipoRaw==='T' && o.m.sub===c.n && (o.m.cat===CTA_DEB || o.m.cuenta===CTA_DEB); }); }
function cbTuParte(c){ var b=cbBase(c.mov); if(!b) return null; return ALL.filter(function(o){ return o.m.id && cbBase(o.m.id)===b && o.m.tipoRaw==='G'; })[0]||null; }
function cbGasto(c){ return cbMovId(c.mov)||cbTuParte(c)||cbMovsDeben(c)[0]||null; }
function cbNombres(){
  var S={}, L=[]; function add(n){ n=String(n||'').trim(); var k=cbNorm(n); if(!k||S[k]) return; S[k]=1; L.push(n); }
  var cob={}; cbM().cobros.forEach(function(c){ cob[c.n]=1; });
  cbM().pers.forEach(function(p){ add(p.n); }); cbM().cobros.forEach(function(c){ c.g.forEach(function(p){ add(p.n); }); }); personas().forEach(function(n){ if(!cob[n]) add(n); });
  return L;
}
function cbBuscar(q){ var w=cbNorm(q).split(' ').filter(Boolean); if(!w.length) return [];
  return cbNombres().filter(function(n){ var P=cbPers(n), hay=cbNorm([n,P&&P.ap||''].concat(P?P.al:[]).join(' ')).split(' ');
    return w.every(function(x){ return hay.some(function(y){ return y.indexOf(x)===0; }); }); }).slice(0,5); }

/* ---------- transferencias que parecen pagos ---------- */
function cbOrigen(o){ var m=/transferencia de\s+(.+?)(\s+[—-]\s|$)/i.exec(o.m.nota||''); return m?m[1].trim():(o.m.desc||o.m.nota||''); }
/* Por qué creo que la transferencia es de esa persona: '' (no la reconozco), 'Por su alias' (nombre con que llega del banco) o 'Por su nombre' */
function cbConoce(n,orig){
  var k=cbNorm(orig); if(!k||!n) return ''; var P=cbPers(n);
  if(P && P.al.some(function(a){ return cbNorm(a)===k; })) return 'Por su alias';
  var w=cbNorm(n).split(' '), hay=k.split(' '); return (w.length>=2 && w.every(function(x){ return hay.indexOf(x)>=0; }))?'Por su nombre':'';
}
function cbAbiertas(){ var L=[]; cbM().cobros.forEach(function(c){ c.g.forEach(function(p){ if(!cbListo(p)) L.push(p); }); }); return L; }
function cbSugerir(o,ya){
  var orig=cbOrigen(o), T=cbM().tope, ab=cbAbiertas().filter(function(p){ return !ya || cbFalta(p)-(ya[p.id]||0)>0; });
  function fal(p){ return cbFalta(p)-((ya&&ya[p.id])||0); }
  var nom=ab.filter(function(p){ return cbConoce(p.n,orig); }).sort(function(a,b){ return Math.abs(fal(a)-o.monto)-Math.abs(fal(b)-o.monto); });
  if(nom.length) return {p:nom[0], por:cbConoce(nom[0].n,orig)};
  var cal=ab.filter(function(p){ return Math.abs(fal(p)-o.monto)<=T; }), sn=cal.filter(function(p){ return !p.n; });
  if(sn.length && orig) return {p:sn[0], por:'Calza el monto', nuevo:cbTitulo(orig)};
  if(cal.length===1 && cal[0].n) return {p:cal[0], por:'Calza el monto'};
  return null;
}
function cbIngresos(){ var M=cbM(); return ALL.filter(function(o){ return o.m.tipoRaw==='I' && (o.pendEst||o.rev) && o.m.id && o.monto>0 && o.fecha<=FHOY && !M.ign[o.m.id] && !M.usados[o.m.id]; }); }
function cbInbox(){
  var ab=cbAbiertas(); if(!ab.length) return [];
  var max=Math.max.apply(null,ab.map(cbFalta))+cbM().tope;
  return cbIngresos().map(function(o){ return {o:o, s:cbSugerir(o)}; }).filter(function(x){ return x.s || (/^transferencia de/i.test(x.o.m.nota||'') && x.o.monto<=max); });
}

/* ---------- pasos para el endpoint ---------- */
function cbFila(o){ return CB_COLS.map(function(c){ return o[c]==null?'':String(o[c]); }); }
function pAux(objs){ return {accion:'guardarAux', datos:{hoja:'Cobros', filas:objs.map(cbFila)}}; }
function pAuxBorrar(ids){ return {accion:'borrarAux', datos:{hoja:'Cobros', ids:ids}}; }
function pEditar(o,cam){ var v=filaMov(o.m.raw); v[0]=o.fecha; Object.keys(cam).forEach(function(k){ v[cbIx(k)]=String(cam[k]); }); return {accion:'editar', datos:{id:o.m.id, antes:o.m.raw, despues:v}}; }
function pBorrar(o){ return {accion:'borrar', datos:{id:o.m.id, antes:o.m.raw}}; }
function cbNuevoMov(x){ /* x: {fecha, cuenta, cat, sub, nota, monto, tipo, id} */
  var v=[x.fecha||FHOY, x.cuenta, x.cat, x.sub||'', x.nota||'', x.monto, x.tipo, '', x.monto, 'CLP', 'Panel', '', '', x.id, '', '', 'Confirmado'];
  return v.map(String);
}
function pAgregar(filas){ return {accion:'agregar', datos:{filas:filas}}; }
function cbFilaRow(r,cam){ var o={}; CB_COLS.forEach(function(c){ o[c]=r[c]||''; }); Object.keys(cam||{}).forEach(function(k){ o[k]=cam[k]; }); return o; }
/* callado: lo llama confirmarCambio, que ya muestra «Guardando…» y el error junto a sus botones */
function cbLote(pasos,desc,despues,callado){
  if(CB.ocupado) return Promise.reject(new Error('Espera: estoy guardando lo anterior.'));
  /* El botón tocado (cbClic lo deja en CB.btn) se desactiva y dice «Guardando…»; sin botón, aviso */
  var bt=(!callado && CB.btn && CB.btn.tagName==='BUTTON')?CB.btn:null, bt0=bt?bt.innerHTML:'';
  CB.ocupado=true; if(bt){ bt.disabled=true; bt.textContent='Guardando…'; } else if(!callado) aviso('Guardando…');
  return llamar('panel',{accion:'lote',datos:{pasos:pasos}}).then(function(r){
    ULT={mov:true, c:r&&r.cambio, desc:desc, hojas:['Cobros']}; actualizar(); return refrescarHoja('Cobros');
  }).then(function(){ CB.ocupado=false; CBM=null; if(despues) despues(); cerrarCapas(); dibujar(); aviso(desc,true); },
    function(e){ CB.ocupado=false; if(bt){ bt.disabled=false; bt.innerHTML=bt0; } if(!callado) aviso('No se pudo guardar: '+(e&&e.message||e),'error'); throw e; });
}
/* Diferencia chica tras un pago: si falta ≤ tope se asume (gasto desde «Me deben»); si sobra ≤ tope, reembolso (gasto negativo) */
function cbDiferencia(c,p,dif,nombre,pasos,filas){
  if(!dif || Math.abs(dif)>cbM().tope) return '';
  var idm=cbId('b');
  pasos.push(pAgregar([cbNuevoMov({cuenta:CTA_DEB, cat:c.cat, nota:(dif>0?'Diferencia asumida: ':'Sobró (reembolso): ')+nombre+' · '+c.n, monto:dif, tipo:'Gasto', id:idm})]));
  filas.push({ID:cbId('a'), Tipo:'asumido', Cobro:c.id, Parte:p.id, Persona:nombre, Monto:dif, Fecha:FHOY, Mov:idm});
  return dif>0?' · '+pesos(dif)+' asumidos en '+c.cat:' · sobraron '+pesos(-dif)+' (reembolso)';
}
/* Aprende el nombre con que llega del banco y crea la persona si no existe */
function cbPersonaFilas(nombre,banco,filas){
  if(!nombre) return; var P=cbPers(nombre);
  if(!P){ filas.push({ID:cbId('n'), Tipo:'persona', Persona:nombre, Alias:(banco && cbNorm(banco)!==cbNorm(nombre))?banco:''}); return; }
  if(banco && cbNorm(banco)!==cbNorm(P.n) && !P.al.some(function(a){ return cbNorm(a)===cbNorm(banco); }))
    filas.push(cbFilaRow(P.row,{Alias:P.al.concat([banco]).join(' | ')}));
}
/* Pago de una parte con una transferencia ya registrada (o) o con un monto nuevo (efectivo: monto + cuenta) */
function cbPasosPago(p,o,monto,cuenta,nombreNuevo,pasos,filas,ya){
  var c=p.c, real=nombreNuevo||p.n, nombre=real||cbNom(p), m=o?o.monto:monto, txt;
  if(nombreNuevo && !p.n) filas.push(cbFilaRow(p.row,{Persona:nombreNuevo}));
  if(o){
    pasos.push(pEditar(o,{'Ingreso/Gasto':'Dinero gastado', 'Cuenta':CTA_DEB, 'Categoría':o.m.cuenta, 'Subcategorías':c.n, 'Nota':'Pago de '+nombre+' · '+c.n, 'Estado':'Confirmado', 'Revisar':''}));
    filas.push({ID:cbId('g'), Tipo:'pago', Cobro:c.id, Parte:p.id, Persona:nombre, Monto:m, Fecha:o.fecha, Mov:o.m.id, Nota:JSON.stringify(o.m.raw)});
    cbPersonaFilas(real,cbOrigen(o),filas);
  } else {
    var idm=cbId('b');
    pasos.push(pAgregar([cbNuevoMov({cuenta:CTA_DEB, cat:cuenta, sub:c.n, nota:'Pago de '+nombre+' · '+c.n, monto:m, tipo:'Dinero gastado', id:idm})]));
    filas.push({ID:cbId('g'), Tipo:'pago', Cobro:c.id, Parte:p.id, Persona:nombre, Monto:m, Fecha:FHOY, Mov:idm, Nota:'agregado'});
    cbPersonaFilas(real,'',filas);
  }
  var fal=cbFalta(p)-((ya&&ya[p.id])||0), dif=fal-m; if(ya) ya[p.id]=(ya[p.id]||0)+m;
  txt=cbDiferencia(c,p,dif,nombre,pasos,filas);
  if(ya && txt && dif) ya[p.id]+=dif;
  if(!txt) txt=dif>0?' · faltan '+pesos(dif):dif<0?' · pagó '+pesos(-dif)+' de más':'';
  return nombre+(dif>0&&!/asumidos/.test(txt)?' pagó '+pesos(m):' ✓')+txt;
}
/* Cambia lo que le toca a cada uno: ajusta en «Movimientos» la parte de otros y tu parte para que sigan sumando el gasto */
function cbPasosMontos(c,nuevoTotal,pasos){
  var D=cbMovsDeben(c); if(D.length!==1) return 'No ajusté los montos en «Movimientos» (el cobro tiene '+D.length+' movimientos hacia «Me deben»).';
  var d=D[0], delta=nuevoTotal-d.monto; if(!delta) return '';
  var t=cbTuParte(c);
  if(t){ var nt=t.monto-delta; if(nt<0) throw new Error('Les cobrarías '+pesos(-nt)+' más que el gasto.');
    pasos.push(pEditar(d,{CLP:nuevoTotal, Importe:nuevoTotal}));
    pasos.push(nt===0?pBorrar(t):pEditar(t,{CLP:nt, Importe:nt})); }
  else { if(delta>0) throw new Error('Les cobrarías '+pesos(delta)+' más que el gasto.');
    pasos.push(pEditar(d,{CLP:nuevoTotal, Importe:nuevoTotal}));
    pasos.push(pAgregar([cbNuevoMov({fecha:d.fecha, cuenta:d.m.cuenta, cat:c.cat, nota:c.n+' (tu parte)', monto:-delta, tipo:'Gasto', id:cbId('b')})])); }
  return '';
}

/* ---------- vista: pestaña Pendientes ---------- */
function dPenSeg(){
  var nI=cbInbox().length, nR=ALL.filter(function(o){ return o.pendEst||o.rev; }).length, s=$('penSeg');
  s.innerHTML='<button data-t="rev" aria-pressed="'+(CB.tab==='rev')+'">Por revisar'+(nR?' <span class="cb-badge">'+nR+'</span>':'')+'</button>'+
    '<button data-t="deb" aria-pressed="'+(CB.tab==='deb')+'">Me deben'+(nI?' <span class="cb-badge">'+nI+'</span>':'')+'</button>';
  ['penRes','penNota','penDias','penHist'].forEach(function(id){ if(CB.tab!=='rev') $(id).hidden=true; else if(id==='penRes'||id==='penHist') $(id).hidden=false; });
  $('cbHost').hidden=CB.tab!=='deb';
}
function dCobros(){
  CBM=null; CBBAR=null; dPenSeg(); if(CB.tab!=='deb'){ pintarVolver(); return; }
  var host=$('cbHost'), c=CB.sel&&cbM().porId[CB.sel];
  if(CB.v==='det' && !c) CB.v='lista';
  host.innerHTML=CB.v==='det'?vCbDet(c):CB.v==='inbox'?vCbInbox():CB.v==='pers'?vCbPers():vCbLista();
  pintarVolver(); pintarFabPen();
}
/* Título (y botón extra) de la sub-pantalla: van en la barra «‹ Volver» del encabezado (navegacion.js) */
function cbBarra(t,der){ CBBAR={t:t, der:der||''}; return ''; }
function vCbLista(){
  var M=cbM(), ab=M.cobros.filter(cbAbierto), sd=M.cobros.filter(function(c){ return !cbAbierto(c); }), tot=cbTotal(), I=cbInbox(), o='';
  var L=cbAntiguos(), ant=L.reduce(function(a,x){ return a+x.s; },0);
  /* El total calza con el grupo «Me deben» de Cuentas: cobros + lo antiguo (por persona) */
  o+='<div class="cb-hero"><div><small>Te deben</small><div class="cb-big">'+pesos(tot+ant)+'</div>'+
    (L.length?'<small class="cb-desg">'+pesos(tot)+' en cobros '+(ant<0?'− ':'+ ')+pesos(Math.abs(ant))+' antiguos</small>':'')+
    '<small>'+(ab.length?ab.length+' cobro'+(ab.length>1?'s abiertos':' abierto'):'Ningún cobro abierto'+(tot+ant>0?'':' 🎉'))+'</small></div>'+
    '<div class="cb-herob"><button class="btn" data-a="pers">👥 Personas</button><button class="btn" data-a="ajustes" aria-label="Ajustes">⚙️</button></div></div>';
  if(I.length) o+='<button class="cb-banner" data-a="inbox"><span class="cb-ic">💸</span><span class="t"><b>'+I.length+' pago'+(I.length>1?'s':'')+' por confirmar</b><small>Transferencias que parecen de tus cobros</small></span><span>›</span></button>';
  ab.forEach(function(c){
    var pend=c.g.filter(function(p){ return !cbListo(p); });
    o+='<div class="cb-card cb-tap" tabindex="0" role="button" data-a="det" data-x="'+cbH(c.id)+'"><div class="cb-ch"><span class="cb-ic">'+cbIcon(c)+'</span><div class="t"><b>'+cbH(c.n)+'</b><small>'+fechaCorta(c.f)+' · '+cbH(c.cat)+'</small></div><div class="r cb-num">'+pesos(cbFaltaC(c))+'<small>falta</small></div></div>'+
      '<div class="cb-bar"><i style="width:'+cbPct(c)+'%"></i></div><div class="cb-mut">'+(c.g.length-pend.length)+' de '+c.g.length+' pagaron'+(cbIguales(c)?' · c/u '+pesos(c.g[0].toca):'')+'</div>'+
      /* Quién falta, como texto (sin botones dentro de la tarjeta): las acciones por persona están en el detalle */
      '<div class="cb-faltan"><span>Faltan: '+pend.map(function(p){ var pg=cbSum(p.pag); return cbH(cbNom(p))+(pg?' ('+pesos(cbFalta(p))+')':''); }).join(', ')+'</span><span class="cb-go">Ver ›</span></div></div>';
  });
  if(!ab.length) o+='<button class="btn pri cb-w" data-a="nuevo">+ Nuevo cobro</button>';
  if(sd.length){ o+='<button class="cb-lnk" data-a="sald"><span>Saldados ('+sd.length+')</span><span>'+(CB.sald?'▾':'›')+'</span></button>';
    if(CB.sald) sd.forEach(function(c){ o+='<div class="cb-card cb-tap" tabindex="0" role="button" data-a="det" data-x="'+cbH(c.id)+'"><div class="cb-ch"><span class="cb-ic">'+cbIcon(c)+'</span><div class="t"><b>'+cbH(c.n)+'</b><small>'+c.g.length+' persona'+(c.g.length>1?'s':'')+' · '+fechaCorta(c.f)+'</small></div><div class="r"><span class="cb-tag">✓ saldado</span></div></div></div>'; }); }
  if(L.length){ o+='<div class="cb-sec">Antiguos, por persona</div><div class="cb-card">';
    L.forEach(function(x,i){ o+='<button class="cb-prow cb-tap" data-a="antiguo" data-i="'+i+'"><span class="t">'+cbH(x.n)+'<small>'+(Math.round(x.s)===0?'al día':x.s>0?'te debe':'le debes tú')+'</small></span><span class="cb-num">'+pesos(x.s)+'</span></button>'; });
    o+='<div class="cb-mut" style="margin-top:6px">Lo registrado antes de los cobros (Subcategoría = persona). Toca para ver el detalle o registrar un pago.</div></div>'; }
  return o;
}
function cbAntiguos(){ var nom={}; cbM().cobros.forEach(function(c){ nom[c.n]=1; }); return deudores().lista.filter(function(x){ return !nom[x.n] && Math.round(x.s)!==0; }); }
function cbItemPago(x){
  var o=x.o, s=x.s, r='<div class="cb-card"><div class="cb-ch"><div class="t"><b class="cb-num cb-pos">+'+pesos(o.monto)+'</b><small>De '+cbH(cbOrigen(o))+' · '+cbH(o.cuenta)+'</small></div><div class="r cb-mut">'+fechaCorta(o.fecha)+'</div></div>';
  if(s){ var nuevo=s.nuevo&&!s.p.n;
    r+='<div class="cb-sug">'+cbIcon(s.p.c)+' <b>'+cbH(s.p.c.n)+'</b> · '+cbH(nuevo?s.nuevo:cbNom(s.p))+'<span class="cb-tag">'+s.por+(nuevo?' · nombre nuevo':'')+'</span>'+cbPrevia(s.p,o.monto)+'</div>'+
      '<div class="cb-acts"><button class="btn pri" data-a="conf" data-x="'+cbH(o.m.id)+'">Confirmar</button><button class="btn" data-a="elegir" data-x="'+cbH(o.m.id)+'">Cambiar</button><button class="btn" data-a="noes" data-x="'+cbH(o.m.id)+'">No es deuda</button></div>';
  } else r+='<div class="cb-sug cb-mut">No sé de quién es.</div><div class="cb-acts"><button class="btn pri" data-a="elegir" data-x="'+cbH(o.m.id)+'">Elegir cobro</button><button class="btn" data-a="noes" data-x="'+cbH(o.m.id)+'">No es deuda</button></div>';
  return r+'</div>';
}
function cbPrevia(p,m,ya){
  var d=cbFalta(p)-((ya&&ya[p.id])||0)-m, T=cbM().tope;
  if(!m||d===0) return '';
  if(d>0 && d<=T) return '<div class="cb-note ok">Faltan '+pesos(d)+' → se asumen</div>';
  if(d<0 && -d<=T) return '<div class="cb-note ok">Sobran '+pesos(-d)+' → reembolso</div>';
  if(d>0) return '<div class="cb-note">Quedará debiendo '+pesos(d)+'</div>';
  return '<div class="cb-note">Paga '+pesos(-d)+' de más</div>';
}
function vCbInbox(){
  var I=cbInbox(), o=cbBarra('Pagos por confirmar');
  if(!I.length) return o+'<div class="cb-card empty vacio">No hay pagos por confirmar. 🎉</div>';
  var n=I.filter(function(x){ return x.s; }).length;
  if(n>=2) o+='<button class="btn pri cb-w" data-a="confTodos">Confirmar los '+n+' sugeridos</button>';
  I.forEach(function(x){ o+=cbItemPago(x); });
  return o+'<div class="cb-mut">Al confirmar, la transferencia pasa a ser un traspaso desde «Me deben» (no cuenta como ingreso).</div>';
}
function vCbDet(c){
  var g=cbGasto(c), t=cbTuParte(c), o=cbBarra(cbIcon(c)+' '+cbH(c.n),'<button class="btn" data-a="editC" aria-label="Editar cobro">✎</button>');
  o+='<div class="cb-card"><span class="cb-mut">'+(cbAbierto(c)?'Falta':'Saldado')+'</span><div class="cb-big2">'+pesos(cbFaltaC(c))+'</div><div class="cb-bar"><i style="width:'+cbPct(c)+'%"></i></div>'+
    '<div class="cb-mut">Pagaste '+pesos(c.total)+(g?' con '+cbH(g.m.cuenta):'')+(t?' · tu parte '+pesos(t.monto)+' en '+cbH(t.m.cat):' · todo por otros')+'</div>'+
    (g?'<button class="btn cb-quiet" data-a="verGasto">Ver el gasto ›</button>':'')+'</div><div class="cb-card">';
  c.g.forEach(function(p){
    var ok=cbListo(p), sp=cbSum(p.pag), sa=cbSum(p.asu), info;
    if(ok) info=(sp?'Pagó '+pesos(sp)+(p.pag.length?' · '+fechaCorta(p.pag[p.pag.length-1].f):''):'')+(sa?(sp?' · ':'')+pesos(sa)+(sa>0?' asumidos':' reembolso'):'')+(cbFalta(p)<0?' · '+pesos(-cbFalta(p))+' de más':'');
    else info=sp?'Pagó '+pesos(sp)+' · falta '+pesos(cbFalta(p)):'Le toca '+pesos(p.toca);
    o+='<div class="cb-prow"><span class="cb-st'+(ok?' ok':'')+'">'+(ok?'✓':'')+'</span><button class="cb-pt" data-a="persona" data-x="'+cbH(p.id)+'"><span class="cb-ptn">'+(p.n?cbH(p.n):'<i>'+cbH(cbNom(p))+'</i>')+' <span class="cb-go">›</span></span><small>'+info+'</small></button>';
    if(!ok){ if(p.n) o+='<button class="btn" data-a="rec" data-x="'+cbH(p.id)+'" aria-label="Recordar por WhatsApp">💬</button>'; o+='<button class="btn pri" data-a="pagar" data-x="'+cbH(p.id)+'">Pagó</button>'; }
    o+='</div>';
  });
  o+='<button class="btn cb-w" style="margin-top:8px" data-a="editp" data-x="">+ Agregar persona</button></div>';
  var pend=c.g.filter(function(p){ return !cbListo(p); });
  if(pend.length>=2 && pend.some(function(p){ return p.n; })) o+='<button class="btn cb-w" data-a="recGrupo">💬 Recordar en el grupo</button>';
  if(cbAbierto(c)) o+='<button class="btn cb-quiet cb-w" data-a="cerrarC">Cerrar y asumir lo que falta</button>';
  return o;
}

/* ---------- hojas (ventana inferior) ---------- */
/* clave: redibujar la misma hoja (no apila otra) */
function cbHoja(html,clave){
  var box=el('div','ficha cb-sheet'); box.setAttribute('role','dialog'); box.setAttribute('aria-modal','true');
  box.innerHTML='<div class="asa"></div>'+html; box.addEventListener('click',cbClic); box.addEventListener('input',cbInput);
  capaAbrir(box,{clave:clave}); var pa=box.querySelector('.pie-acc'); if(pa) fijarPie(pa); return box;
}
function cbCab(t,sub,der){ return '<div class="cb-shh"><div class="t"><div class="ftit">'+t+'</div>'+(sub?'<div class="ffec">'+sub+'</div>':'')+'</div>'+(der||'')+'<button class="btn" data-a="cerrar" aria-label="Cerrar">✕</button></div>'; }
function shCbPersona(p){
  var c=p.c, o=cbCab(cbH(cbNom(p)),cbIcon(c)+' '+cbH(c.n)+' · le toca '+pesos(p.toca),'<button class="btn" data-a="editp" data-x="'+cbH(p.id)+'">Editar</button>');
  o+='<div class="cb-big2" style="margin:10px 0 2px">'+(cbListo(p)?'✓ Pagado':'Falta '+pesos(cbFalta(p)))+'</div>';
  if(p.pag.length||p.asu.length){ o+='<div class="cb-sec">Pagos</div>';
    p.pag.forEach(function(x){ o+='<div class="cb-prow"><div class="t cb-num">'+pesos(x.m)+'<small>'+(x.f?fechaCorta(x.f):'')+(x.nota==='agregado'?' · efectivo u otro medio':' · transferencia')+'</small></div><button class="btn" data-a="quitarPago" data-x="'+cbH(x.id)+'">Quitar</button></div>'; });
    p.asu.forEach(function(x){ o+='<div class="cb-prow"><div class="t cb-num">'+pesos(x.m)+'<small>'+(x.m>0?'Asumido por ti':'Reembolso (pagó de más)')+'</small></div><button class="btn" data-a="quitarAsu" data-x="'+cbH(x.id)+'">Quitar</button></div>'; }); }
  if(!cbListo(p)) o+='<div class="cb-acts" style="margin-top:14px">'+(p.n?'<button class="btn" data-a="rec" data-x="'+cbH(p.id)+'">💬 Recordar</button>':'<button class="btn" data-a="editp" data-x="'+cbH(p.id)+'">✏️ Ponerle nombre</button>')+
    '<button class="btn pri" style="flex:1" data-a="pagar" data-x="'+cbH(p.id)+'">Pagó</button></div><button class="btn cb-quiet cb-w" data-a="asumirP" data-x="'+cbH(p.id)+'">No me va a pagar: asumo '+pesos(cbFalta(p))+'</button>';
  cbHoja(o);
}
var CBP={p:null, pick:null, efm:'', cta:'Efectivo'};
function shCbPagar(p){
  CBP.p=p; var f=cbFalta(p), I=cbIngresos().sort(function(a,b){ return Math.abs(a.monto-f)-Math.abs(b.monto-f); }).slice(0,8);
  if(CBP.pick==null){ var b=I.filter(function(x){ return Math.abs(x.monto-f)<=cbM().tope; })[0]; CBP.pick=b?b.m.id:''; }
  var o=cbCab('Pago de '+cbH(cbNom(p)),cbIcon(p.c)+' '+cbH(p.c.n)+' · falta '+pesos(f))+'<div class="cb-sec">¿Cuál transferencia?</div>';
  if(!I.length) o+='<div class="cb-mut">No hay transferencias por revisar. Si te pagó de otra forma, elige «En efectivo u otro medio».</div>';
  I.forEach(function(x){ o+='<button class="cb-opt" data-a="pick" data-x="'+cbH(x.m.id)+'" aria-pressed="'+(CBP.pick===x.m.id)+'"><span class="t">De '+cbH(cbOrigen(x))+'<small>'+fechaCorta(x.fecha)+' · '+cbH(x.cuenta)+(Math.abs(x.monto-f)<=cbM().tope?' <span class="cb-tag">calza</span>':'')+'</small></span><b class="cb-num">'+pesos(x.monto)+'</b></button>'; });
  o+='<button class="cb-opt" data-a="pick" data-x="ef" aria-pressed="'+(CBP.pick==='ef')+'"><span class="t">En efectivo u otro medio<small>Escribes el monto y dónde llegó</small></span></button>';
  if(CBP.pick==='ef'){ var cs=cuentasMov().filter(function(n){ return n!==CTA_DEB; });
    o+='<label class="cb-fld"><span>Monto</span><input id="cbEfm" data-in="efm" inputmode="numeric" value="'+cbH(CBP.efm)+'"></label>'+
      '<label class="cb-fld"><span>Llegó a</span><select id="cbCta">'+cs.map(function(n){ return '<option'+(n===CBP.cta?' selected':'')+'>'+cbH(n)+'</option>'; }).join('')+'</select></label>'; }
  var m=cbMontoPick();
  o+='<div id="cbPrev">'+(m?cbPrevia(p,m):'')+'</div><div class="cb-acts pie-acc"><button class="btn" data-a="cerrar">Cancelar</button><button class="btn pri" style="flex:1" data-a="okpag" id="cbOkPag"'+(m?'':' disabled')+'>Confirmar</button></div>';
  cbHoja(o,'pagar');
}
function cbMontoPick(){ if(!CBP.pick) return 0; if(CBP.pick==='ef') return cbMonto(CBP.efm); var x=cbMovId(CBP.pick); return x?x.monto:0; }
function shCbElegir(id){
  var x=cbMovId(id); if(!x) return; var s=cbSugerir(x), o=cbCab('¿Quién te pagó?',pesos(x.monto)+' de '+cbH(cbOrigen(x)));
  cbM().cobros.filter(cbAbierto).sort(function(a,b){ return s&&a===s.p.c?-1:s&&b===s.p.c?1:0; }).forEach(function(c){
    o+='<div class="cb-sec">'+cbIcon(c)+' '+cbH(c.n)+'</div>';
    c.g.forEach(function(p){ if(cbListo(p)) return; o+='<button class="cb-opt" data-a="elige" data-x="'+cbH(p.id)+'" data-y="'+cbH(id)+'"><span class="t">'+(p.n?cbH(p.n):'<i>'+cbH(cbNom(p))+'</i> → '+cbH(cbTitulo(cbOrigen(x))))+'<small>falta '+pesos(cbFalta(p))+'</small></span></button>'; }); });
  cbHoja(o+'<button class="btn cb-w" style="margin-top:10px" data-a="cerrar">Cancelar</button>');
}
function cbMsgPersona(n){
  var P=cbPers(n)||{}, L=cbPendDe(n), nom=P.ap||n.split(' ')[0];
  return {nom:nom, tel:cbTelNorm(P.tel), L:L, msg:'Hola '+nom+'! Te faltan '+L.map(function(p){ return pesosReal(cbFalta(p))+' de '+p.c.n.toLowerCase(); }).join(' y ')+' 🙌'};
}
/* Texto del mensaje: en pantalla respeta el modo privado; lo que se envía o copia lleva la cifra real */
function cbMsgDiv(m){ return '<div class="cb-msg" id="cbMsg" data-t="'+cbH(m)+'">'+cbH(ocTxt(m))+'</div>'; }
function shCbRec(n){
  var R=cbMsgPersona(n), url='https://wa.me/'+(R.tel||'')+'?text='+encodeURIComponent(R.msg);
  cbHoja(cbCab('Recordar a '+cbH(n),R.L.length>1?'Junta los '+R.L.length+' cobros que te debe.':'')+cbMsgDiv(R.msg)+
    (R.tel?'<a class="btn pri cb-w" target="_blank" rel="noopener" href="'+cbH(url)+'">Abrir chat con '+cbH(R.nom)+'</a>':
      '<div class="cb-acts"><a class="btn" style="flex:1" target="_blank" rel="noopener" href="'+cbH(url)+'">Elegir chat</a>'+
      (cbHayCtc()?'<button class="btn pri" style="flex:1" data-a="ctc" data-x="rec" data-y="'+cbH(n)+'">📇 Vincular contacto</button>':'<button class="btn pri" style="flex:1" data-a="pedit" data-x="'+cbH(n)+'">📱 Anotar su número</button>')+
      '</div><div class="cb-mut" style="margin-top:6px">Con su WhatsApp guardado, la próxima vez abre directo su chat.</div>')+
    '<div class="cb-acts" style="margin-top:8px"><button class="btn" data-a="copiar">Copiar texto</button><button class="btn" style="flex:1" data-a="cerrar">Cerrar</button></div>');
}
function shCbRecGrupo(c){
  var pend=c.g.filter(function(p){ return !cbListo(p); }), nom=pend.filter(function(p){ return p.n; }).map(function(p){ var P=cbPers(p.n); return (P&&P.ap)||p.n; }), sn=pend.length-nom.length;
  var msg='Hola! Para cerrar '+c.n.toLowerCase()+' faltan '+nom.join(', ')+(sn?(nom.length?' y ':'')+sn+' más':'')+(cbIguales(c)?' ('+pesosReal(c.g[0].toca)+' c/u)':'')+' 🙌';
  cbHoja(cbCab('Recordar en el grupo','Un solo mensaje para pegar en el grupo de WhatsApp.')+cbMsgDiv(msg)+
    '<a class="btn pri cb-w" target="_blank" rel="noopener" href="'+cbH('https://wa.me/?text='+encodeURIComponent(msg))+'">Elegir el grupo en WhatsApp</a>'+
    '<div class="cb-acts" style="margin-top:8px"><button class="btn" data-a="copiar">Copiar texto</button><button class="btn" style="flex:1" data-a="cerrar">Cerrar</button></div>');
}
function cbCampoNombre(id,valor){ return '<label class="cb-fld"><span>Nombre</span><input id="'+id+'" data-ac="1" autocomplete="off" value="'+cbH(valor)+'" placeholder="Nombre y apellido"></label><div id="'+id+'-ac" class="cb-acl"></div>'; }
function shCbEditP(c,p){
  var toca=p?p.toca:(c.g.length?c.g[0].toca:0), conPagos=p&&(p.pag.length||p.asu.length);
  cbHoja(cbCab(p?'Editar persona':'Agregar persona',cbIcon(c)+' '+cbH(c.n))+cbCampoNombre('cbPnom',p?p.n:'')+
    (cbHayCtc()?'<button class="btn cb-w" data-a="ctc" data-x="slot">📇 Elegir de mis contactos</button>':'')+
    '<label class="cb-fld"><span>Le toca</span><input id="cbPtoca" inputmode="numeric" value="'+cbH(fmt.format(toca))+'"></label>'+
    '<div class="cb-mut">Si cambia el total que te deben, ajusto tu parte del gasto para que todo siga sumando '+pesos(c.total)+'.</div>'+
    '<div class="cb-acts" style="margin-top:12px">'+(p&&!conPagos?'<button class="btn" data-a="quitp" data-x="'+cbH(p.id)+'">Quitar del cobro</button>':'<button class="btn" data-a="cerrar">Cancelar</button>')+
    '<button class="btn pri" style="flex:1" data-a="okp" data-x="'+cbH(p?p.id:'')+'">Guardar</button></div>');
}
function cbCats(){ return ordenar(catalogo('G'),function(x){ return x.n; }); }
function shCbEditC(c){
  var con=c.g.some(function(p){ return p.pag.length||p.asu.length; }), cats=cbCats(); if(cats.indexOf(c.cat)<0) cats.unshift(c.cat);
  cbHoja(cbCab('Editar cobro')+'<label class="cb-fld"><span>Nombre</span><input id="cbCnom" value="'+cbH(c.n)+'"></label>'+
    '<label class="cb-fld"><span>Categoría (para lo que asumas)</span><select id="cbCcat">'+cats.map(function(x){ return '<option'+(x===c.cat?' selected':'')+'>'+cbH(x)+'</option>'; }).join('')+'</select></label>'+
    (con?'<div class="cb-mut">Tiene pagos, así que no se puede borrar. Para borrarlo, primero quita los pagos.</div>':'<div class="cb-mut">Al borrarlo, lo que pagaste por otros vuelve a quedar como gasto tuyo en '+cbH(c.cat)+'.</div>')+
    '<div class="cb-acts" style="margin-top:12px"><button class="btn" data-a="cerrar">Cancelar</button><button class="btn pri" style="flex:1" data-a="okEditC">Guardar</button></div>'+
    (con?'':'<div class="cb-acts" style="margin-top:18px"><button class="btn peligro-borde" data-a="borrarC">Borrar cobro</button></div>'));
}
function shCbAjustes(){
  var T=cbM().tope;
  cbHoja(cbCab('Ajustes de Me deben')+'<label class="cb-fld"><span>Diferencias chicas se asumen solas hasta</span><select id="cbTope">'+[0,500,1000,2000,5000].map(function(v){ return '<option value="'+v+'"'+(v===T?' selected':'')+'>'+(v?pesos(v):'Nunca')+'</option>'; }).join('')+'</select></label>'+
    '<div class="cb-mut">Si alguien paga un poco menos, queda ✓ y la diferencia va como gasto tuyo en la categoría del cobro. Si paga un poco más, se registra como reembolso.</div>'+
    '<div class="cb-acts" style="margin-top:12px"><button class="btn" data-a="cerrar">Cancelar</button><button class="btn pri" style="flex:1" data-a="okTope">Guardar</button></div>'+
    '<button class="cb-opt" data-a="pers" style="margin-top:14px"><span class="t">Personas<small>'+cbPersLista().length+' en tu lista · nombres, apodos y WhatsApp</small></span><span>›</span></button>');
}

/* ---------- Personas: lista única (filas «persona» de la hoja «Cobros» + nombres usados en cobros) ---------- */
var CBE=null, CBT={};   /* CBE: ficha de persona en edición · CBT: WhatsApp elegido de contactos, por nombre, para guardarlo con el cobro */
function cbLimpio(s){ return String(s||'').replace(/\s+/g,' ').trim(); }
function cbTelNorm(t){ var d=String(t||'').replace(/\D/g,'').replace(/^0+/,''); if(/^9\d{8}$/.test(d)) d='56'+d; else if(/^\d{8}$/.test(d)) d='569'+d; return d.length>=10?d:''; }
function cbTelFmt(t){ var d=cbTelNorm(t); return /^569\d{8}$/.test(d)?'+56 9 '+d.slice(3,7)+' '+d.slice(7):d?'+'+d:''; }
function cbPersLista(){
  var M=cbM(), L=M.pers.slice(), S={}; L.forEach(function(p){ S[cbNorm(p.n)]=1; });
  M.cobros.forEach(function(c){ c.g.forEach(function(p){ var k=cbNorm(p.n); if(k && !S[k]){ S[k]=1; L.push({id:'', n:p.n, ap:'', al:[], tel:'', row:null}); } }); });
  return L;
}
function cbPersona(n){ var k=cbNorm(n); return cbPersLista().filter(function(p){ return cbNorm(p.n)===k; })[0]||null; }
/* Alguien de la lista que se llama así (nombre, apodo o nombre del banco), sin contar a «menos» */
function cbExacta(n,menos){ var k=cbNorm(n), m=cbNorm(menos); if(!k) return null;
  return cbPersLista().filter(function(p){ return cbNorm(p.n)!==m && (cbNorm(p.n)===k || (p.ap && cbNorm(p.ap)===k) || p.al.some(function(a){ return cbNorm(a)===k; })); })[0]||null; }
function cbDebe(n){ return cbPendDe(n).reduce(function(a,p){ return a+Math.max(0,cbFalta(p)); },0); }
function cbCobrosDe(n){ var k=cbNorm(n); return cbM().cobros.filter(function(c){ return c.g.some(function(p){ return cbNorm(p.n)===k; }); }); }
function cbPersFila(P,cam){ return cbFilaRow(P&&P.row?P.row:{ID:cbId('n'), Tipo:'persona'},cam); }
/* Filas de partes, pagos y lo asumido que pasan de un nombre a otro */
function cbRenombrar(viejo,nuevo){ var k=cbNorm(viejo);
  return cbFilas().filter(function(r){ return /^(parte|pago|asumido)$/.test(r.Tipo) && cbNorm(r.Persona)===k; }).map(function(r){ return cbFilaRow(r,{Persona:nuevo}); }); }
/* Crea la persona al usarla en un cobro (con el WhatsApp si vino de contactos) */
function cbPersNueva(nm,filas){ if(!nm) return; var P=cbPers(nm), tel=CBT[cbNorm(nm)]||'';
  if(!P) filas.push({ID:cbId('n'), Tipo:'persona', Persona:nm, 'Teléfono':tel});
  else if(tel && tel!==P.tel) filas.push(cbFilaRow(P.row,{'Teléfono':tel})); }
/* Contact Picker (Chrome en Android): solo lo que el usuario elige */
function cbHayCtc(){ return !!(navigator.contacts && navigator.contacts.select); }
function cbContacto(){
  return navigator.contacts.select(['name','tel'],{multiple:false}).then(function(L){ var k=L&&L[0]; if(!k) return null;
    return {n:cbTitulo(cbLimpio((k.name||[])[0])), tel:cbTelFmt((k.tel||[]).filter(cbTelNorm)[0])}; });
}
/* Lo antiguo (Subcategoría = persona, antes de los cobros) de alguien: por su nombre, apodo o nombre del banco */
function cbAntiguoDe(n){ var P=cbPersona(n), ks={}; [n,P&&P.ap].concat(P?P.al:[]).forEach(function(x){ var k=cbNorm(x); if(k) ks[k]=1; });
  return cbAntiguos().filter(function(x){ return ks[cbNorm(x.n)]; }); }
function cbSumAnt(L){ return L.reduce(function(a,x){ return a+x.s; },0); }
/* «Te debe $60.000 + $90.000 antiguos» / «Al día» */
function cbDebeTxt(d,ant){
  ant=Math.round(ant||0); var t=d?'Te debe '+pesos(d):'';
  if(ant>0) t+=(t?' + ':'Te debe ')+pesos(ant)+' antiguos'; else if(ant<0) t+=(t?' · ':'')+'le debes '+pesos(-ant)+' (antiguo)';
  return t||'Al día';
}
function vCbPers(){
  var L=cbPersLista().map(function(p){ var a=cbSumAnt(cbAntiguoDe(p.n)); return {p:p, d:cbDebe(p.n), a:a}; }).sort(function(a,b){ return (b.d+Math.max(0,b.a))-(a.d+Math.max(0,a.a)) || a.p.n.localeCompare(b.p.n,'es'); }), o=cbBarra('Personas');
  o+='<div class="cb-acts" style="margin:4px 0 10px"><button class="btn pri" style="flex:1" data-a="pnueva">+ Agregar persona</button>'+(cbHayCtc()?'<button class="btn" style="flex:1" data-a="ctc" data-x="pers">📇 De mis contactos</button>':'')+'</div>';
  if(!L.length) return o+'<div class="cb-card empty vacio">No hay personas todavía. Se agregan solas al crear un cobro, o agrégalas arriba.</div>';
  o+='<div class="cb-card">';
  L.forEach(function(x){ var p=x.p; o+='<button class="cb-prow cb-tap" data-a="pres" data-x="'+cbH(p.n)+'"><span class="t">'+cbH(p.n)+(p.ap?' <span class="cb-mut">('+cbH(p.ap)+')</span>':'')+(p.tel?' 📱':'')+
    '<small>'+cbDebeTxt(x.d,x.a)+'</small></span><span class="cb-go">›</span></button>'; });
  return o+'</div><div class="cb-mut">¿Alguien aparece dos veces (por ejemplo, con su apodo y con su nombre completo)? Ábrelo y elige «Juntar con».</div>';
}
/* Resumen de una persona: cuánto debe, en qué cobros, sus pagos; «💬 Recordar» y «Editar» */
function shCbPersRes(n){
  var P=cbPersona(n); if(!P){ cbAbrirE(n); return; }
  var d=cbDebe(P.n), LA=cbAntiguoDe(P.n), a=cbSumAnt(LA), cs=cbCobrosDe(P.n), k=cbNorm(P.n), pend=cbPendDe(P.n).length;
  var o=cbCab(cbH(P.n),(P.ap?'«'+cbH(P.ap)+'»':'')+(P.tel?(P.ap?' · ':'')+'📱 '+cbH(cbTelFmt(P.tel)):''));
  o+='<div class="cb-big2" style="margin:10px 0 2px">'+cbH(cbDebeTxt(d,a))+'</div>';
  if(cs.length){ o+='<div class="cb-sec">Cobros</div>';
    cs.forEach(function(c){ c.g.forEach(function(p){ if(cbNorm(p.n)!==k) return; var sp=cbSum(p.pag), ok=cbListo(p);
      o+='<button class="cb-opt" data-a="det" data-x="'+cbH(c.id)+'"><span class="t">'+cbIcon(c)+' '+cbH(c.n)+'<small>Le toca '+pesos(p.toca)+(sp?' · pagó '+pesos(sp)+(p.pag.length?' ('+fechaCorta(p.pag[p.pag.length-1].f)+')':''):'')+'</small></span>'+
        '<span class="cb-num">'+(ok?'<span class="cb-tag">✓ pagado</span>':'falta '+pesos(cbFalta(p)))+'</span><span class="cb-go">›</span></button>'; }); }); }
  if(LA.length){ o+='<div class="cb-sec">Antiguos (antes de los cobros)</div>';
    LA.forEach(function(x){ o+='<button class="cb-opt" data-a="antN" data-x="'+cbH(x.n)+'"><span class="t">'+cbH(x.n)+'<small>'+(x.s>0?'te debe':'le debes tú')+' · '+x.l.length+' movimiento'+(x.l.length>1?'s':'')+'</small></span><span class="cb-num">'+pesos(Math.abs(x.s))+'</span><span class="cb-go">›</span></button>'; }); }
  if(!cs.length && !LA.length) o+='<div class="cb-mut" style="margin:8px 0">No está en ningún cobro.</div>';
  o+='<div class="cb-acts pie-acc"><button class="btn" style="flex:1" data-a="pedit" data-x="'+cbH(P.n)+'">✏️ Editar</button>'+(pend?'<button class="btn pri" style="flex:1" data-a="recN" data-x="'+cbH(P.n)+'">💬 Recordar</button>':'')+'</div>';
  cbHoja(o,'pres');
}
function cbLeerE(){ if(!CBE || !$('cbEn')) return; CBE.nom=$('cbEn').value; CBE.ap=$('cbEap').value; CBE.tel=$('cbEtel').value; CBE.merge=$('cbEmerge').value; }
function cbAbrirE(n,cam){ var P=n?cbPersona(n):null; CBE={k:P?P.n:'', nom:P?P.n:'', ap:P?P.ap||'':'', tel:P?P.tel||'':'', al:P?P.al.slice():[], merge:''};
  Object.keys(cam||{}).forEach(function(k){ CBE[k]=cam[k]; }); shCbPers(); }
function shCbPers(){
  var E=CBE, P=E.k?cbPersona(E.k):null, cs=P?cbCobrosDe(P.n):[], d=P?cbDebe(P.n):0;
  var L=cbPersLista().filter(function(q){ return !P || cbNorm(q.n)!==cbNorm(P.n); }).sort(function(a,b){ return a.n.localeCompare(b.n,'es'); });
  var o=cbCab(P?cbH(P.n):'Nueva persona',P?cbH(cbDebeTxt(d,cbSumAnt(cbAntiguoDe(P.n))))+(cs.length?' · '+cs.map(function(c){ return cbH(c.n); }).join(', '):''):'');
  o+='<label class="cb-fld"><span>Nombre</span><input id="cbEn"'+(P?'':' data-ac="1"')+' autocomplete="off" value="'+cbH(E.nom)+'" placeholder="Nombre y apellido"></label>'+(P?'':'<div id="cbEn-ac" class="cb-acl"></div>')+
    '<label class="cb-fld"><span>Apodo (para los mensajes)</span><input id="cbEap" autocomplete="off" value="'+cbH(E.ap)+'"></label>'+
    '<div class="cb-fld"><span>WhatsApp</span><div class="cb-inl"><input id="cbEtel" type="tel" inputmode="tel" autocomplete="off" value="'+cbH(E.tel)+'" placeholder="+56 9 1234 5678" aria-label="WhatsApp">'+
      (cbHayCtc()?'<button class="btn" data-a="ctc" data-x="pers1" aria-label="Elegir de mis contactos">📇</button>':'')+'</div></div>';
  if(E.al.length) o+='<div class="cb-fld"><span>Otros nombres (como llega del banco)</span><div class="cb-chips">'+E.al.map(function(a,j){ return '<button class="cb-chip" data-a="paldel" data-x="'+j+'" aria-label="Quitar '+cbH(a)+'">'+cbH(a)+' ✕</button>'; }).join('')+'</div></div>';
  if(L.length) o+='<label class="cb-fld"><span>'+(P?'¿Es la misma persona que otra? Juntar con':'¿Ya está en tu lista con otro nombre?')+'</span><select id="cbEmerge"><option value="">'+(P?'No':'No, es nueva')+'</option>'+
    L.map(function(q){ return '<option value="'+cbH(q.n)+'"'+(cbNorm(q.n)===cbNorm(E.merge)?' selected':'')+'>'+cbH(q.n)+(q.ap?' ('+cbH(q.ap)+')':'')+'</option>'; }).join('')+'</select></label>'+
    '<div class="cb-mut">'+(P?'Al juntar, sus cobros y pagos pasan a la otra persona y este nombre queda como apodo o como otro nombre suyo.':'Si eliges a alguien, le guardo el WhatsApp y no se crea otra persona.')+'</div>';
  else o+='<select id="cbEmerge" hidden><option value=""></option></select>';
  o+='<div class="cb-acts" style="margin-top:12px"><button class="btn" data-a="cerrar">Cancelar</button><button class="btn pri" style="flex:1" data-a="okpers">Guardar</button></div>'+
    (P&&P.id&&!cs.length?'<div class="cb-acts" style="margin-top:18px"><button class="btn peligro-borde" data-a="pquitar">Borrar persona</button></div>':'');
  cbHoja(o,'pers');
}
function cbGastosRecientes(){
  var usados={}; cbM().cobros.forEach(function(c){ usados[cbBase(c.mov)]=1; });
  return ALL.filter(function(o){ return cbPuedeCobro(o) && !usados[cbBase(o.m.id)] && o.fecha>=sumarMeses(KHOY,-2)+'-01'; }).slice(0,40);
}
function cbPuedeCobro(o){ return o && o.m.tipoRaw==='G' && o.m.id && (o.m.moneda||'CLP')==='CLP' && o.monto>0 && o.fecha<=FHOY; }
function shCbPickGasto(){
  var o=cbCab('¿Qué gasto pagaste por otros?','Tus gastos de los últimos 2 meses. Escribe para buscar en todos (nota, comercio, categoría, cuenta o monto).');
  o+='<input type="search" id="cbPgQ" data-in="pgq" class="cb-busca" placeholder="Buscar" autocomplete="off" aria-label="Buscar gasto"><div id="cbPgL">'+cbPgLista('')+'</div>';
  cbHoja(o);
}
/* Sin texto: los recientes; con texto, todos los meses (sin tildes; también por monto, con o sin puntos) */
function cbPgLista(q){
  var t=sinT(String(q||'').trim()), L;
  if(!t) L=cbGastosRecientes();
  else { var usados={}; cbM().cobros.forEach(function(c){ usados[cbBase(c.mov)]=1; }); var tn=t.replace(/[.$\s]/g,'');
    L=ALL.filter(function(o){ if(!cbPuedeCobro(o) || usados[cbBase(o.m.id)]) return false;
      return (textoMov(o)+' '+sinT(o.cat+' '+o.sub+' '+o.cuenta)).indexOf(t)>=0 || (/^\d+$/.test(tn) && String(Math.round(o.monto)).indexOf(tn)>=0); }).slice(0,60); }
  if(!L.length) return '<div class="cb-mut" style="margin:8px 0">'+(t?'No hay gastos que calcen.':'No encuentro gastos recientes. Escribe para buscar en todos.')+'</div>';
  return L.map(function(g){ return '<button class="cb-opt" data-a="pickG" data-x="'+cbH(g.m.id)+'"><span class="t">'+cbH(ocTxt(g.nota||g.cat))+'<small>'+fechaCorta(g.fecha)+(g.k!==KHOY && g.k<sumarMeses(KHOY,-1)?' '+g.fecha.slice(0,4):'')+' · '+cbH(g.cat)+' · '+cbH(g.cuenta)+'</small></span><b class="cb-num">'+pesos(g.monto)+'</b></button>'; }).join('');
}
/* Nuevo cobro (desde un gasto) */
function cbPartes(){ var m=NC.o.monto, n=NC.entre, slots=NC.incl?n-1:n, ex=Math.round(m/n), cada=NC.cada!=null?NC.cada:ex;
  if(NC.cada==null && !NC.incl) return {ex:ex, cada:cada, tuya:0, slots:slots, toca:function(j){ return j===slots-1?m-cada*(slots-1):cada; }};
  return {ex:ex, cada:cada, tuya:m-cada*slots, slots:slots, toca:function(){ return cada; }}; }
function nuevoCobro(o){ NC={o:o, nom:'', cat:o.m.cat, incl:true, entre:2, gente:[], cada:null}; var ini=cbNCtxt(NC); shCbNuevo();
  capaBorrador(function(){ var x={o:NC.o, nom:NC.nom, cat:NC.cat, incl:NC.incl, entre:NC.entre, gente:NC.gente.slice(), cada:NC.cada}; if(cbNCtxt(x)===ini) return null; return function(){ NC=x; shCbNuevo(); }; }); }
function cbNCtxt(x){ return JSON.stringify([x.nom,x.cat,x.incl,x.entre,x.gente,x.cada]); }
function shCbNuevo(){
  var g=NC.o, pt=cbPartes(), cats=cbCats(), o=cbCab('Pagué por otros');
  if(cats.indexOf(NC.cat)<0) cats.unshift(NC.cat);
  o+='<div class="cb-card"><div class="cb-ch"><div class="t"><b>'+cbH(ocTxt(g.nota||g.cat))+'</b><small>'+fechaCorta(g.fecha)+' · '+cbH(g.cuenta)+' · '+cbH(g.cat)+'</small></div><div class="r cb-num">'+pesos(g.monto)+'</div></div></div>';
  o+='<label class="cb-fld"><span>¿Qué es?</span><input id="cbNcNom" data-in="ncnom" value="'+cbH(NC.nom)+'" placeholder="Ej: Asado del sábado" autocomplete="off"></label>'+
    '<label class="cb-chk"><input type="checkbox" data-a="incl"'+(NC.incl?' checked':'')+'> Yo también pago mi parte</label>'+
    (NC.incl?'<label class="cb-fld"><span>Categoría de tu parte</span><select id="cbNcCat" data-in="nccat">'+cats.map(function(x){ return '<option'+(x===NC.cat?' selected':'')+'>'+cbH(x)+'</option>'; }).join('')+'</select></label>':'')+
    '<div class="cb-fld"><span>¿Entre cuántos?'+(NC.incl?' (contándote)':'')+'</span><div class="cb-inl"><button class="btn" data-a="menos" aria-label="Uno menos">−</button><b class="cb-num">'+NC.entre+'</b><button class="btn" data-a="mas" aria-label="Uno más">+</button></div></div>'+
    '<div class="cb-fld"><span>Cada uno te paga</span><input id="cbNcCada" data-in="nccada" inputmode="numeric" value="'+cbH(fmt.format(pt.cada))+'"><div class="cb-chips">';
  var ops=[[null,'Exacto '+pesos(pt.ex)]], ab=Math.floor(pt.ex/1000)*1000, ar=Math.ceil(pt.ex/1000)*1000;
  if(ab!==pt.ex && ab>0) ops.push([ab]); if(ar!==pt.ex && ar!==ab) ops.push([ar]);
  ops.forEach(function(v){ var on=v[0]===null?NC.cada==null:NC.cada===v[0]; o+='<button class="cb-chip'+(on?' on':'')+'" data-a="setCada" data-x="'+(v[0]===null?'':v[0])+'">'+(v[1]||pesos(v[0]))+'</button>'; });
  o+='</div></div><div class="cb-fld"><span>¿Quiénes? · '+NC.gente.length+' de '+pt.slots+' (puedes completarlo después)</span><div class="cb-chips">';
  var lst=cbNombres().slice(0,8); NC.gente.forEach(function(n){ if(lst.indexOf(n)<0) lst.push(n); });
  lst.forEach(function(n){ var on=NC.gente.indexOf(n)>=0; o+='<button class="cb-chip'+(on?' on':'')+'" data-a="tg" data-x="'+cbH(n)+'" aria-pressed="'+on+'">'+(on?'✓ ':'')+cbH(n)+'</button>'; });
  o+='</div><div class="cb-inl" style="margin-top:8px"><input id="cbOtra" data-ac="1" autocomplete="off" placeholder="Otra persona: escribe y te sugiero"><button class="btn" data-a="ncadd">Agregar</button></div><div id="cbOtra-ac" class="cb-acl"></div>'+
    (cbHayCtc()?'<button class="btn cb-w" style="margin-top:6px" data-a="ctc" data-x="nc">📇 Elegir de mis contactos</button>':'')+'</div>'+
    '<div class="cb-mut">¿Montos distintos? Se ajustan después tocando a cada persona.</div>';
  o+='<div class="cb-card" id="cbNcRes" style="margin-top:10px">'+cbNcRes(pt)+'</div>';
  o+='<div class="cb-mut" style="margin:8px 0">Lo de otros pasa a «Me deben» (no cuenta como gasto tuyo).</div><div class="pie-acc"><button class="btn pri cb-w" style="margin:0" data-a="crear"'+(pt.tuya<0||pt.slots<1?' disabled':'')+'>Crear cobro</button></div>';
  var y=CAPAS.length&&CAPAS[CAPAS.length-1].clave==='nc'?capaArriba():null, sc=y?y.scrollTop:0; var b=cbHoja(o,'nc'); b.scrollTop=sc;
}
/* «Tu parte → Cat · $ / Te deben $»: se actualiza solo al teclear «Cada uno te paga» (sin redibujar la hoja ni perder el foco) */
function cbNcRes(pt){
  var g=NC.o, deb=g.monto-pt.tuya;
  return '<div class="cb-kv">'+(NC.incl||pt.tuya?'<span>'+(NC.incl?'Tu parte':'Diferencia, queda tuya')+' → '+cbH(NC.incl?NC.cat:g.cat)+'</span><span>'+pesos(pt.tuya)+'</span>':'')+'<span class="em">Te deben</span><span class="em">'+pesos(deb)+'</span></div>'+
    (pt.tuya<0?'<div class="cb-note">Les cobras '+pesos(-pt.tuya)+' más que el gasto. Baja «Cada uno te paga».</div>':'');
}
function cbNcRefrescar(){
  var b=capaArriba(), pt=cbPartes(); if(!b || !$('cbNcRes')) return;
  $('cbNcRes').innerHTML=cbNcRes(pt);
  [].forEach.call(b.querySelectorAll('[data-a=setCada]'),function(c){ var x=c.dataset.x; c.classList.toggle('on',x===''?NC.cada==null:NC.cada===+x); });
  var cr=b.querySelector('[data-a=crear]'); if(cr) cr.disabled=pt.tuya<0||pt.slots<1;
}
function cbSumarGente(n){ if(NC.gente.indexOf(n)<0) NC.gente.push(n); var pt=cbPartes(); if(NC.gente.length>pt.slots) NC.entre+=NC.gente.length-pt.slots; }
function cbNombreUnico(n){ var M=cbM(), k=n, i=2; while(M.cobros.some(function(c){ return cbNorm(c.n)===cbNorm(k); })) k=n+' '+(i++); return k; }

/* ---------- acciones ---------- */
function cbP(id){ return cbM().partes[id]; }
function cbFilaDe(id){ var r=null; cbFilas().forEach(function(x){ if(x.ID===id) r=x; }); return r; }
var CBA={
  volver:function(){ atras(); },
  det:function(t,x){ navEntrar(function(){ CB.v='det'; CB.sel=x; }); },
  inbox:function(){ navEntrar(function(){ CB.v='inbox'; }); },
  sald:function(){ CB.sald=!CB.sald; dCobros(); },
  antiguo:function(t,x,i){ abrirDeudor(cbAntiguos()[i]); },
  ajustes:function(){ shCbAjustes(); },
  okTope:function(){ var v=+$('cbTope').value, M=cbM();
    return cbLote([pAux([M.topeFila?cbFilaRow(M.topeFila,{Monto:v}):{ID:'tope', Tipo:'ajuste', Monto:v, Nota:'Diferencias que se asumen solas'}])],'Tope de diferencias: '+(v?pesos(v):'nunca')); },
  persona:function(t,x){ var p=cbP(x); if(p) shCbPersona(p); },
  pagar:function(t,x){ var p=cbP(x); if(!p) return; CBP.pick=null; CBP.efm=''; shCbPagar(p); },
  pick:function(t,x){ CBP.pick=x; shCbPagar(CBP.p); },
  okpag:function(){ var p=CBP.p, m=cbMontoPick(); if(!p||!m) return; var pasos=[], filas=[], o=CBP.pick==='ef'?null:cbMovId(CBP.pick);
    if(!o && CBP.pick!=='ef') return; var txt=cbPasosPago(p,o,m,o?'':$('cbCta').value,'',pasos,filas); pasos.push(pAux(filas));
    return cbLote(pasos,txt); },
  asumirP:function(t,x){ var p=cbP(x); if(!p) return; var pasos=[], filas=[], f=cbFalta(p), idm=cbId('b'), n=p.n||cbNom(p);
    pasos.push(pAgregar([cbNuevoMov({cuenta:CTA_DEB, cat:p.c.cat, nota:'Asumido: '+n+' · '+p.c.n, monto:f, tipo:'Gasto', id:idm})]));
    filas.push({ID:cbId('a'), Tipo:'asumido', Cobro:p.c.id, Parte:p.id, Persona:n, Monto:f, Fecha:FHOY, Mov:idm}); pasos.push(pAux(filas));
    return cbLote(pasos,n+' ✓ · asumiste '+pesos(f)+' en '+p.c.cat); },
  quitarPago:function(t,x){ var r=cbFilaDe(x), p=r&&cbP(r.Parte); if(!p) return; var pasos=[], ids=[x], o=cbMovId(r.Mov);
    if(o){ if(r.Nota==='agregado') pasos.push(pBorrar(o)); else { var a=null; try{ a=JSON.parse(r.Nota); }catch(e){}
      if(!a||a.length!==17){ aviso('No tengo cómo dejar la transferencia como estaba; edítala en Movimientos.','error'); return; }
      var v=filaMov(a); v[0]=fecha(a[0])||o.fecha; pasos.push({accion:'editar', datos:{id:o.m.id, antes:o.m.raw, despues:v}}); } }
    p.asu.forEach(function(y){ ids.push(y.id); var oa=cbMovId(y.mov); if(oa) pasos.push(pBorrar(oa)); });
    pasos.push(pAuxBorrar(ids));
    return cbLote(pasos,'Pago quitado'+(r.Nota==='agregado'?'':': la transferencia volvió a «Por revisar»')); },
  quitarAsu:function(t,x){ var r=cbFilaDe(x); if(!r) return; var pasos=[], o=cbMovId(r.Mov); if(o) pasos.push(pBorrar(o)); pasos.push(pAuxBorrar([x]));
    return cbLote(pasos,'Ya no está asumido'); },
  rec:function(t,x){ var p=cbP(x); if(p&&p.n) shCbRec(p.n); },
  recGrupo:function(){ var c=cbM().porId[CB.sel]; if(c) shCbRecGrupo(c); },
  copiar:function(t){ var tx=$('cbMsg').getAttribute('data-t')||$('cbMsg').textContent; function sel(){ var r=document.createRange(); r.selectNodeContents($('cbMsg')); var s=getSelection(); s.removeAllRanges(); s.addRange(r); }
    try{ navigator.clipboard.writeText(tx).then(function(){ t.textContent='Copiado ✓'; },sel); }catch(e){ sel(); } },
  editp:function(t,x){ var c=x?cbP(x).c:cbM().porId[CB.sel]; if(c) shCbEditP(c,x?cbP(x):null); },
  okp:function(t,x){ var p=x?cbP(x):null, c=p?p.c:cbM().porId[CB.sel], nm=String($('cbPnom').value||'').replace(/\s+/g,' ').trim(), tc=cbMonto($('cbPtoca').value);
    if(!p && !tc){ errorCampo($('cbPtoca'),'Escribe cuánto le toca.'); return; }
    var e=cbBuscar(nm).filter(function(n){ return cbNorm(n)===cbNorm(nm); })[0]; if(e) nm=e;
    var pasos=[], filas=[], nuevoTot=cbTocaC(c)-(p?p.toca:0)+tc, msg;
    try{ msg=cbPasosMontos(c,nuevoTot,pasos); }catch(er){ aviso(er.message); return; }
    filas.push(p?cbFilaRow(p.row,{Persona:nm||p.n, Monto:tc}):{ID:cbId('p'), Tipo:'parte', Cobro:c.id, Persona:nm, Monto:tc});
    cbPersNueva(nm,filas);
    pasos.push(pAux(filas)); return cbLote(pasos,'Guardado'+(msg?'. '+msg:'')); },
  quitp:function(t,x){ var p=cbP(x); if(!p) return; var pasos=[], msg;
    try{ msg=cbPasosMontos(p.c,cbTocaC(p.c)-p.toca,pasos); }catch(er){ aviso(er.message); return; }
    pasos.push(pAuxBorrar([p.id])); return cbLote(pasos,cbNom(p)+' quitado del cobro'+(msg?'. '+msg:'')); },
  editC:function(){ var c=cbM().porId[CB.sel]; if(c) shCbEditC(c); },
  okEditC:function(){ var c=cbM().porId[CB.sel], n=String($('cbCnom').value||'').replace(/\s+/g,' ').trim()||c.n, cat=$('cbCcat').value, pasos=[];
    if(n!==c.n){ if(cbM().cobros.some(function(z){ return z!==c && cbNorm(z.n)===cbNorm(n); })){ errorCampo($('cbCnom'),'Ya hay un cobro con ese nombre.'); return; }
      cbMovsDelCobro(c).forEach(function(o){ pasos.push(pEditar(o,{'Subcategorías':n})); }); }
    pasos.push(pAux([cbFilaRow(c.row,{Cobro:n, 'Categoría':cat})])); return cbLote(pasos,'Cobro actualizado'); },
  borrarC:function(){ var c=cbM().porId[CB.sel], pasos=[];
    cbMovsDeben(c).forEach(function(o){ pasos.push(pEditar(o,{'Ingreso/Gasto':'Gasto', 'Categoría':c.cat, 'Subcategorías':'', 'Nota':c.n})); });
    pasos.push(pAuxBorrar([c.id].concat(c.g.map(function(p){ return p.id; }))));
    confirmarCambio('Borrar «'+c.n+'»',['Se borra el cobro y lo que cada uno te debía.','Lo que pagaste por otros vuelve a quedar como gasto tuyo en '+c.cat+'.'],
      function(){ return cbLote(pasos,'«'+c.n+'» borrado',function(){ navSoltar(); },true); },null,{etiqueta:'Borrar', peligro:true, avisa:false}); },
  cerrarC:function(){ var c=cbM().porId[CB.sel], q=c.g.filter(function(p){ return !cbListo(p); });
    cbHoja(cbCab('Cerrar '+cbH(c.n))+'<div class="cb-msg">Asumes <b>'+pesos(cbFaltaC(c))+'</b> como gasto tuyo en '+cbH(c.cat)+'.<br><span class="cb-mut">Faltaban: '+cbH(q.map(cbNom).join(', '))+'</span></div>'+
      '<div class="cb-acts"><button class="btn" data-a="cerrar">Cancelar</button><button class="btn pri" style="flex:1" data-a="okcerr">Cerrar cobro</button></div>'); },
  okcerr:function(){ var c=cbM().porId[CB.sel], pasos=[], filas=[], movs=[], tot=cbFaltaC(c);
    c.g.forEach(function(p){ var f=cbFalta(p); if(f<=0) return; var idm=cbId('b'), n=p.n||cbNom(p);
      movs.push(cbNuevoMov({cuenta:CTA_DEB, cat:c.cat, nota:'Asumido: '+n+' · '+c.n, monto:f, tipo:'Gasto', id:idm}));
      filas.push({ID:cbId('a'), Tipo:'asumido', Cobro:c.id, Parte:p.id, Persona:n, Monto:f, Fecha:FHOY, Mov:idm}); });
    if(!movs.length) return; pasos.push(pAgregar(movs)); pasos.push(pAux(filas));
    return cbLote(pasos,c.n+' cerrado · '+pesos(tot)+' asumidos'); },
  verGasto:function(){ var c=cbM().porId[CB.sel], g=c&&cbGasto(c); if(g) ficha(g); },
  conf:function(t,x){ var o=cbMovId(x), s=o&&cbSugerir(o); if(!s) return; var pasos=[], filas=[], txt=cbPasosPago(s.p,o,0,'',s.nuevo&&!s.p.n?s.nuevo:'',pasos,filas); pasos.push(pAux(filas)); return cbLote(pasos,txt); },
  confTodos:function(){ var pasos=[], filas=[], ya={}, n=0;
    cbInbox().forEach(function(x){ var s=cbSugerir(x.o,ya); if(!s) return; cbPasosPago(s.p,x.o,0,'',s.nuevo&&!s.p.n?s.nuevo:'',pasos,filas,ya); n++; });
    if(!n) return; pasos.push(pAux(filas)); return cbLote(pasos,n+' pagos confirmados'); },
  elegir:function(t,x){ shCbElegir(x); },
  elige:function(t,x){ var p=cbP(x), o=cbMovId(t.dataset.y); if(!p||!o) return; var pasos=[], filas=[], txt=cbPasosPago(p,o,0,'',p.n?'':cbTitulo(cbOrigen(o)),pasos,filas); pasos.push(pAux(filas)); return cbLote(pasos,txt); },
  noes:function(t,x){ return cbLote([pAux([{ID:cbId('i'), Tipo:'ignorar', Mov:x, Fecha:FHOY, Nota:'No es pago de un cobro'}])],'Listo: queda en «Por revisar» como ingreso normal'); },
  nuevo:function(){ shCbPickGasto(); },
  pickG:function(t,x){ var o=cbMovId(x); if(o) nuevoCobro(o); },
  menos:function(){ NC.entre=Math.max(NC.incl?2:1,NC.entre-1); NC.gente=NC.gente.slice(0,cbPartes().slots); shCbNuevo(); },
  mas:function(){ NC.entre=Math.min(40,NC.entre+1); shCbNuevo(); },
  setCada:function(t,x){ NC.cada=x===''?null:+x; shCbNuevo(); },
  incl:function(t){ NC.incl=t.checked; if(NC.incl && NC.entre<2) NC.entre=2; shCbNuevo(); },
  tg:function(t,x){ var k=NC.gente.indexOf(x); if(k>=0) NC.gente.splice(k,1); else cbSumarGente(x); shCbNuevo(); },
  ncadd:function(){ var n=String($('cbOtra').value||'').replace(/\s+/g,' ').trim(); if(!n) return; var e=cbBuscar(n).filter(function(z){ return cbNorm(z)===cbNorm(n); })[0]; cbSumarGente(e||n); shCbNuevo(); },
  acpick:function(t,x){ var y=t.dataset.y; if(y==='cbOtra'){ cbSumarGente(x); shCbNuevo(); return; } $(y).value=x; $(y+'-ac').innerHTML=''; },
  crear:function(){ var g=NC.o, pt=cbPartes(), nom=cbNombreUnico(String(NC.nom||'').trim()||cbTitulo(g.nota||g.cat)), cid=cbId('c'), filas=[], deb=0, cat=NC.incl?NC.cat:g.m.cat;
    if(pt.tuya<0) return;
    for(var j=0;j<pt.slots;j++){ var n=NC.gente[j]||'', tc=pt.toca(j); deb+=tc; filas.push({ID:cbId('p'), Tipo:'parte', Cobro:cid, Persona:n, Monto:tc});
      cbPersNueva(n,filas); }
    filas.unshift({ID:cid, Tipo:'cobro', Cobro:nom, Monto:g.monto, Fecha:g.fecha, Mov:g.m.id, 'Categoría':cat});
    var tuya=g.monto-deb, pasos=[];
    if(tuya>0) pasos.push({accion:'dividir', datos:{id:g.m.id, antes:g.m.raw, partes:[{categoria:cat, sub:cat===g.m.cat?g.m.sub:'', nota:g.m.nota||nom, monto:tuya},{categoria:CTA_DEB, sub:nom, nota:nom+' · pagado por otros', monto:deb}]}});
    else pasos.push(pEditar(g,{'Ingreso/Gasto':'Dinero gastado', 'Categoría':CTA_DEB, 'Subcategorías':nom, 'Nota':nom+' · pagado por otros', 'Estado':'Confirmado', 'Revisar':''}));
    pasos.push(pAux(filas));
    return cbLote(pasos,'Cobro «'+nom+'» creado',function(){ navSaltar('pen',function(){ CB.tab='deb'; CB.v='det'; CB.sel=cid; }); }); },
  pers:function(){ navEntrar(function(){ CB.v='pers'; }); },
  pedit:function(t,x){ cbAbrirE(x); },
  pres:function(t,x){ shCbPersRes(x); },
  recN:function(t,x){ shCbRec(x); },
  antN:function(t,x){ var y=cbAntiguos().filter(function(z){ return z.n===x; })[0]; if(y) abrirDeudor(y); },
  pnueva:function(){ cbAbrirE(''); },
  paldel:function(t,x){ cbLeerE(); CBE.al.splice(+x,1); shCbPers(); },
  okpers:function(){ cbLeerE(); var E=CBE, P=E.k?cbPersona(E.k):null, nom=cbLimpio(E.nom), ap=cbLimpio(E.ap), tel=cbTelFmt(E.tel), filas=[], borrar=[], msg;
    if(cbLimpio(E.tel) && !tel){ errorCampo($('cbEtel'),'Ese número no me sirve para WhatsApp: escríbelo con código de país o como 9 1234 5678.'); return; }
    var Q=E.merge?cbPersona(E.merge):null;
    if(!Q && !P && nom) Q=cbExacta(nom);   /* nueva pero ya estaba: se completa la que había */
    if(Q){ var viejo=P?P.n:nom, qap=Q.ap||'', al=Q.al.slice(), sum=function(a){ a=cbLimpio(a); if(a && cbNorm(a)!==cbNorm(Q.n) && cbNorm(a)!==cbNorm(qap) && !al.some(function(b){ return cbNorm(b)===cbNorm(a); })) al.push(a); };
      if(viejo && cbNorm(viejo)!==cbNorm(Q.n)){ if(!qap && viejo.indexOf(' ')<0) qap=viejo; else sum(viejo); }
      if(!qap) qap=ap; else if(ap) sum(ap);
      E.al.forEach(sum);
      filas.push(cbPersFila(Q,{Persona:Q.n, Apodo:qap, Alias:al.join(' | '), 'Teléfono':P?(Q.tel||tel):(tel||Q.tel)}));
      if(P){ filas=filas.concat(cbRenombrar(P.n,Q.n)); if(P.id) borrar.push(P.id); msg=P.n+' quedó junto con '+Q.n; }
      else msg=Q.n+' actualizado';
    } else {
      if(!nom){ errorCampo($('cbEn'),'Escribe el nombre.'); return; }
      var X=cbExacta(nom,P&&P.n); if(X){ errorCampo($('cbEn'),'Ya tienes a '+X.n+'. Si es la misma persona, elige «Juntar con».'); return; }
      filas.push(cbPersFila(P,{Persona:nom, Apodo:ap, Alias:E.al.join(' | '), 'Teléfono':tel}));
      if(P && nom!==P.n) filas=filas.concat(cbRenombrar(P.n,nom));
      msg=P?'Guardado':nom+' está en tu lista';
    }
    var pasos=[pAux(filas)]; if(borrar.length) pasos.push(pAuxBorrar(borrar));
    return cbLote(pasos,msg); },
  pquitar:function(){ var P=CBE&&cbPersona(CBE.k); if(!P||!P.id||cbCobrosDe(P.n).length) return;
    confirmarCambio('Borrar a '+P.n,['Se borra de tu lista de personas, con su apodo y su WhatsApp.','No tiene cobros.'],
      function(){ return cbLote([pAuxBorrar([P.id])],P.n+' borrado de tu lista',null,true); },null,{etiqueta:'Borrar', peligro:true, avisa:false}); },
  ctc:function(t,x){ if(!cbHayCtc()) return; var y=t.dataset.y;
    return cbContacto().then(function(k){ if(!k) return; var X=cbExacta(k.n), n=X?X.n:k.n;
      if(x==='pers'){ if(X) cbAbrirE(X.n,{tel:k.tel||X.tel||''}); else { var s=cbBuscar(k.n).filter(cbPersona)[0]; cbAbrirE('',{nom:k.n, tel:k.tel, merge:s||''}); } return; }
      if(x==='pers1'){ cbLeerE(); if(k.tel) CBE.tel=k.tel; if(!cbLimpio(CBE.nom)) CBE.nom=k.n; shCbPers(); if(!k.tel) aviso('Ese contacto no tiene un número que sirva.'); return; }
      if(!k.tel && x==='rec'){ aviso('Ese contacto no tiene un número que sirva.'); return; }
      if(x==='rec'){ var P=cbPersona(y); return cbLote([pAux([cbPersFila(P,{Persona:P?P.n:y, 'Teléfono':k.tel})])],'WhatsApp de '+y+' guardado').then(function(){ shCbRec(y); }); }
      if(k.tel) CBT[cbNorm(n)]=k.tel;
      if(x==='nc'){ cbSumarGente(n); shCbNuevo(); return; }
      if(x==='slot'){ $('cbPnom').value=n; $('cbPnom-ac').innerHTML=''; }
    },function(){ aviso('No pude abrir tus contactos.','error'); }); },
  cerrar:function(){ atras(); }
};
function cbClic(e){
  var t=e.target.closest('[data-a]'); if(!t || !CBA[t.dataset.a]) return;
  if(t.tagName==='INPUT' && t.type!=='checkbox') return;
  e.stopPropagation(); if(t.disabled) return;
  CB.btn=t; var r; try{ r=CBA[t.dataset.a](t,t.dataset.x,t.dataset.i!=null?+t.dataset.i:-1); } finally{ CB.btn=null; }
  if(r && r.catch) r.catch(function(){});
}
function cbInput(e){
  var t=e.target, k=t.dataset.in;
  if(k==='ncnom') NC.nom=t.value;
  if(k==='nccat') NC.cat=t.value;
  if(k==='nccada'){ var d=t.value.replace(/\D/g,''); NC.cada=d?+d:null; cbNcRefrescar(); }
  if(k==='nccat'){ cbNcRefrescar(); }
  if(k==='pgq'){ $('cbPgL').innerHTML=cbPgLista(t.value); }
  if(k==='efm'){ CBP.efm=t.value; var m=cbMontoPick(); $('cbPrev').innerHTML=m?cbPrevia(CBP.p,m):''; $('cbOkPag').disabled=!m; }
  if(t.dataset.ac){ var box=$(t.id+'-ac'); if(!box) return; var v=t.value, L=cbBuscar(v), o='';
    L.forEach(function(n){ var P=cbPers(n); o+='<button class="cb-aci" data-a="acpick" data-x="'+cbH(n)+'" data-y="'+t.id+'"><b>'+cbH(n)+'</b>'+(P&&P.ap?' <span class="cb-mut">('+cbH(P.ap)+')</span>':'')+(P&&P.al.length?'<small>Banco: '+cbH(P.al.join(' · '))+'</small>':'')+'</button>'; });
    if(cbNorm(v) && !L.some(function(n){ return cbNorm(n)===cbNorm(v); })) o+='<div class="cb-mut">'+(L.length?'⚠️ Ya tienes gente parecida. Si es otra persona, sigue escribiendo.':'Persona nueva.')+'</div>';
    box.innerHTML=o; }
}
/* Botón flotante en Pendientes › Me deben: «+ Nuevo cobro» en la lista; en las sub-pantallas no hay (tienen sus propios botones) */
function pintarFabPen(){
  var f=$('fab'); if(vista!=='pen' || CB.tab!=='deb') return;
  var on=CB.v==='lista'; f.classList.toggle('on',on); f.classList.toggle('ext',on);
  if(on){ f.textContent='+ Nuevo cobro'; f.setAttribute('aria-label','Nuevo cobro'); }
}
/* Ir a «Me deben» desde Cuentas */
function irMeDeben(){ navSaltar('pen',function(){ CB.tab='deb'; CB.v='lista'; }); }
