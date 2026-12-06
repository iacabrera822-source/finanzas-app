/* «Me deben» por cobro (hoja «Cobros»): cálculo, vista y acciones.
   Un cobro = algo que pagaste por otros («Pasajes Brasil»). En «Movimientos» la parte de otros es un traspaso
   a «Me deben» con Subcategoría = nombre del cobro; cada pago es un traspaso desde «Me deben» con la misma Subcategoría.
   La hoja «Cobros» guarda quién debe cuánto (partes), los pagos, lo asumido, las personas y el tope de diferencias.
   Cada acción va en un solo «lote» al endpoint: se guarda y se deshace de una vez. */
var CB_COLS=['ID','Tipo','Cobro','Parte','Persona','Monto','Fecha','Mov','Categoría','Apodo','Alias','Teléfono','Nota'];
var CB={tab:'rev', v:'lista', sel:null, sald:false, ocupado:false}, CBM=null;
var CB_ICON={viaje:'✈️',vuelo:'✈️',comida:'🍔',restaurant:'🍔',regalo:'🎁',salida:'🍻',carrete:'🍻',super:'🛒',transporte:'🚕',uber:'🚕'};

/* ---------- utilidades ---------- */
function cbH(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(x){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]; }); }
function cbNorm(x){ return sinT(x).replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim(); }
function cbTitulo(s){ return String(s||'').toLowerCase().replace(/(^|\s)\S/g,function(x){ return x.toUpperCase(); }).trim(); }
function cbId(p){ var s=''; for(var i=0;i<12;i++) s+=Math.floor(Math.random()*16).toString(16); return p+s; }
function cbMonto(s){ var d=String(s==null?'':s).replace(/[^\d-]/g,''); return d&&d!=='-'?+d:0; }
function cbIx(c){ return COLS.indexOf(c); }
function cbIcon(c){ var k=sinT(c.cat+' '+c.n); for(var x in CB_ICON) if(k.indexOf(x)>=0) return CB_ICON[x]; return '🧾'; }
function cbMovId(id){ if(!id) return null; for(var i=0;i<ALL.length;i++) if(ALL[i].m.id===id) return ALL[i]; return null; }
function cbBase(id){ return String(id||'').replace(/-\d+$/,''); }

/* ---------- modelo (lee la hoja «Cobros») ---------- */
function cbFilas(){
  var v=AUXD.Cobros; if(!v||!v.length) return [];
  var enc=v[0].map(String);
  return v.slice(1).map(function(r){ var o={}; enc.forEach(function(c,j){ o[c]=r[j]==null?'':String(r[j]).trim(); }); return o; }).filter(function(o){ return o.ID; });
}
function cbModelo(){
  var F=cbFilas(), M={cobros:[], porId:{}, partes:{}, pers:[], persN:{}, ign:{}, usados:{}, pagosMov:{}, tope:1000, topeFila:null};
  F.forEach(function(r){
    if(r.Tipo==='cobro'){ var nt=r.Nota||'', c={id:r.ID, n:r.Cobro, total:num(r.Monto)||0, f:fecha(r.Fecha)||FHOY, mov:r.Mov, cat:r['Categoría'], g:[], row:r,
      modo:/^sin pago/i.test(nt)?'sinpago':/por llegar/i.test(nt)?'espera':'', refl:/rebaja/i.test(nt)?'G':'I'}; M.cobros.push(c); M.porId[c.id]=c; }
    else if(r.Tipo==='persona'){ var p={id:r.ID, n:r.Persona, ap:r.Apodo, al:r.Alias?r.Alias.split(' | ').filter(Boolean):[], tel:r['Teléfono'], row:r}; M.pers.push(p); M.persN[cbNorm(p.n)]=p; }
    else if(r.Tipo==='ignorar') M.ign[r.Mov]=1;
    else if(r.Tipo==='ajuste' && r.ID==='tope'){ M.tope=num(r.Monto)||1000; M.topeFila=r; }
  });
  F.forEach(function(r){ if(r.Tipo!=='parte') return; var c=M.porId[r.Cobro]; if(!c) return;
    var p={id:r.ID, c:c, n:r.Persona, toca:num(r.Monto)||0, pag:[], asu:[], row:r}; c.g.push(p); M.partes[p.id]=p; });
  F.forEach(function(r){ if(r.Tipo!=='pago' && r.Tipo!=='asumido') return; var p=M.partes[r.Parte]; if(!p) return;
    var x={id:r.ID, m:num(r.Monto)||0, f:fecha(r.Fecha)||'', mov:r.Mov, nota:r.Nota, row:r, p:p};
    (r.Tipo==='pago'?p.pag:p.asu).push(x); if(r.Mov) M.usados[r.Mov]=1;
    /* pagosMov: qué pagos trae cada movimiento (y sus filas «solo en la app» de un pago mezclado con un cobro sin pago) */
    if(r.Tipo==='pago' && r.Mov) [r.Mov].concat(cbInfoPago(r.Nota).extra).forEach(function(id){ M.usados[id]=1; (M.pagosMov[id]=M.pagosMov[id]||[]).push(x); }); });
  /* Lo pagado de más se anota en el último pago de esa persona: «incluye $60 de más» */
  Object.keys(M.partes).forEach(function(k){ var p=M.partes[k], ex=cbSum(p.pag)-p.toca; if(ex>0 && p.pag.length) p.pag[p.pag.length-1].demas=ex; });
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
/* Cobros sin movimiento en «Me deben» (grupo 5): «sin pago» (no salió de tu bolsillo: su pago es ingreso o rebaja) y «gasto por llegar»
   (sus pagos sí son traspasos desde «Me deben»). Cuentas suma esto al saldo de «Me deben» para que calce con lo que te deben. */
function cbSinMov(){ return cbM().cobros.reduce(function(a,c){ return a+(c.modo==='espera'?cbTocaC(c):c.modo==='sinpago'?cbFaltaC(c):0); },0); }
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
function cbBancoNombre(o){ var re=/transferencia (?:recibida )?de\s+(.+?)(\s+[—-]\s|$)/i, m=re.exec(o.m.nota||'')||re.exec(o.m.desc||''); return m?m[1].replace(/\*/g,'').trim():''; }
function cbOrigen(o){ return cbBancoNombre(o)||o.m.desc||o.m.nota||''; }
function cbMontoMov(o){ return Math.abs(o&&o.monto||0); }
function cbEsTrf(o){ return /transferencia/i.test((o.m.nota||'')+' '+(o.m.desc||'')); }
function cbHaceDias(n){ var d=new Date(FHOY+'T12:00:00'); d.setDate(d.getDate()-n); return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2); }
/* Lo que puede ser el pago de un cobro (grupo 6): un ingreso o un reembolso (gasto negativo, p. ej. una transferencia que el bot
   anotó como «reembolso»), en pesos, por revisar o ya confirmado, de cualquier cuenta menos «Me deben», no usado en otro pago */
function cbPuedePago(o){ return !!(o && o.m.id && !o.pend && (o.m.moneda||'CLP')==='CLP' && o.fecha<=FHOY && o.m.cuenta!==CTA_DEB &&
  ((o.m.tipoRaw==='I' && o.monto>0) || (o.m.tipoRaw==='G' && o.monto<0)) && !compraDe(o) && !cbM().usados[o.m.id]); }
/* Por qué creo que la transferencia es de esa persona: '' (no la reconozco), 'Por su alias' (nombre con que llega del banco) o 'Por su nombre' */
function cbConoce(n,orig){
  var k=cbNorm(orig); if(!k||!n) return ''; var P=cbPers(n);
  if(P && P.al.some(function(a){ return cbNorm(a)===k; })) return 'Por su alias';
  var w=cbNorm(n).split(' '), hay=k.split(' '); return (w.length>=2 && w.every(function(x){ return hay.indexOf(x)>=0; }))?'Por su nombre':'';
}
function cbAbiertas(){ var L=[]; cbM().cobros.forEach(function(c){ c.g.forEach(function(p){ if(!cbListo(p)) L.push(p); }); }); return L; }
function cbSugerir(o,ya){
  var orig=cbOrigen(o), T=cbM().tope, mo=cbMontoMov(o), ab=cbAbiertas().filter(function(p){ return !ya || cbFalta(p)-(ya[p.id]||0)>0; });
  function fal(p){ return cbFalta(p)-((ya&&ya[p.id])||0); }
  var nom=ab.filter(function(p){ return cbConoce(p.n,orig); }).sort(function(a,b){ return Math.abs(fal(a)-mo)-Math.abs(fal(b)-mo); });
  if(nom.length) return {p:nom[0], por:cbConoce(nom[0].n,orig)};
  var cal=ab.filter(function(p){ return Math.abs(fal(p)-mo)<=T; }), sn=cal.filter(function(p){ return !p.n; });
  if(sn.length && orig) return {p:sn[0], por:'Calza el monto', nuevo:cbTitulo(orig)};
  if(cal.length===1 && cal[0].n) return {p:cal[0], por:'Calza el monto'};
  return null;
}
/* «Pagos por confirmar»: los por revisar que reconozco (o transferencias de un monto posible) y, de los últimos 30 días ya
   confirmados, solo los que reconozco por el nombre (así se pasó el pago de Benjamín: llegó por pantallazo como «reembolso» y quedó confirmado) */
function cbInbox(){
  var ab=cbAbiertas(); if(!ab.length) return [];
  var M=cbM(), max=Math.max.apply(null,ab.map(cbFalta))+M.tope, d=cbHaceDias(30);
  return ALL.filter(function(o){ return (o.pendEst||o.rev||o.fecha>=d) && cbPuedePago(o) && !M.ign[o.m.id]; }).map(function(o){ return {o:o, s:cbSugerir(o)}; })
    .filter(function(x){ var o=x.o; if(o.pendEst||o.rev) return x.s || (cbEsTrf(o) && cbMontoMov(o)<=max); return x.s && /^Por su/.test(x.s.por) && o.fecha>=x.s.p.c.f; });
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
  if(c.modo==='sinpago'){ filas.push({ID:cbId('a'), Tipo:'asumido', Cobro:c.id, Parte:p.id, Persona:nombre, Monto:dif, Fecha:FHOY, Mov:''}); return dif>0?' · '+pesos(dif)+' asumidos (sin gasto)':' · '+pesos(-dif)+' de más'; }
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
/* Qué dice la Nota de una fila «pago» de la hoja «Cobros»: 'agregado' (se creó el movimiento), la fila original del movimiento
   (para dejarlo como estaba al quitar el pago) o, si el pago trajo filas «solo en la app», {raw|a, x: [ids]} */
function cbInfoPago(n){ var r={agregado:n==='agregado', raw:null, extra:[]}; n=String(n||'');
  if(r.agregado || (n.charAt(0)!=='[' && n.charAt(0)!=='{')) return r;
  try{ var j=JSON.parse(n); if(Array.isArray(j)) r.raw=j; else { r.raw=j.raw||null; r.agregado=!!j.a; r.extra=j.x||[]; } }catch(e){}
  return r; }
function cbUniq(L){ var s={}; return L.filter(function(x){ var k=cbNorm(x); if(!k||s[k]) return false; s[k]=1; return true; }); }
function cbY(L){ return L.length<2?L.join(''):L.slice(0,-1).join(', ')+' y '+L[L.length-1]; }
/* Título del pago: se respeta si lo escribiste tú; si solo trae el texto del banco, «Pago de Benjamín · Kine diciembre» */
function cbNotaPropia(o){ var n=String(o&&o.m.nota||'').trim(); return !!n && cbNorm(n)!==cbNorm(o.m.desc) && !/^transferencia\b/i.test(n); }
function cbNotaAuto(A){ return 'Pago de '+cbY(cbUniq(A.map(function(a){ return a.nom; })))+' · '+cbY(cbUniq(A.map(function(a){ return a.p.c.n; }))); }
function cbNotaPago(o,A){ return o&&cbNotaPropia(o)?o.m.nota:cbNotaAuto(A); }
/* Registrar un pago (grupo 6). R = {o: el movimiento que ya llegó (ingreso o reembolso) | null, monto y cuenta (si no hay movimiento),
   A: [{p: parte, m: monto, nuevo: nombre para una parte sin nombre}], nota}. El pago queda en UNA fila con el monto real (el de la
   cartola): traspaso desde «Me deben» a la cuenta donde llegó (Subcategoría = el cobro principal); quién pagó cuánto de qué cobro
   va en la hoja «Cobros». Si todo es de cobros sin pago de una misma categoría, esa fila es el ingreso (o la rebaja) en su categoría.
   Mezclado: lo de cada cobro sin pago entra a «Me deben» como ingreso/rebaja «solo en la app», para que el traspaso no la deje corta. */
function cbPasosReparto(R,pasos,filas,ya){
  ya=ya||{}; var o=R.o, M=o?cbMontoMov(o):R.monto, A=R.A, fch=o?o.fecha:FHOY, cta=o?o.m.cuenta:R.cuenta, idm=o?o.m.id:cbId('b'), extra=[], txt=[];
  A.forEach(function(a){ a.real=a.nuevo||a.p.n; a.nom=a.real||cbNom(a.p); if(a.nuevo && !a.p.n) filas.push(cbFilaRow(a.p.row,{Persona:a.nuevo})); });
  var nota=R.nota||cbNotaPago(o,A);
  function sp(a){ return a.p.c.modo==='sinpago'; }
  function kS(a){ return a.p.c.refl+'|'+a.p.c.cat; }
  function sg(c){ return c.refl==='G'?{s:-1, t:'Gasto'}:{s:1, t:'Ingreso'}; }
  var S=A.filter(sp), N=A.filter(function(a){ return !sp(a); }), ks=cbUniq(S.map(kS));
  if(!N.length && ks.length===1){
    var c=S[0].p.c, g=sg(c);
    if(o) pasos.push(pEditar(o,{'Ingreso/Gasto':g.t, 'Categoría':c.cat, 'Subcategorías':'', CLP:g.s*M, Importe:g.s*M, Nota:nota, Estado:'Confirmado', Revisar:''}));
    else pasos.push(pAgregar([cbNuevoMov({cuenta:cta, cat:c.cat, nota:nota, monto:g.s*M, tipo:g.t, id:idm})]));
  } else {
    var sub=(N[0]||A[0]).p.c.n;
    if(o) pasos.push(pEditar(o,{'Ingreso/Gasto':'Dinero gastado', 'Cuenta':CTA_DEB, 'Categoría':o.m.cuenta, 'Subcategorías':sub, CLP:M, Importe:M, Nota:nota, Estado:'Confirmado', Revisar:''}));
    else pasos.push(pAgregar([cbNuevoMov({cuenta:CTA_DEB, cat:cta, sub:sub, nota:nota, monto:M, tipo:'Dinero gastado', id:idm})]));
    ks.forEach(function(k){ var L=S.filter(function(a){ return kS(a)===k; }), c=L[0].p.c, g=sg(c), id=cbId('b'); extra.push(id);
      pasos.push(pAgregar([cbNuevoMov({fecha:fch, cuenta:CTA_DEB, cat:c.cat, nota:cbNotaAuto(L), monto:g.s*cbSum(L), tipo:g.t, id:id})])); });
  }
  var info=extra.length?JSON.stringify(o?{raw:o.m.raw, x:extra}:{a:1, x:extra}):o?JSON.stringify(o.m.raw):'agregado';
  A.forEach(function(a){ var p=a.p, c=p.c;
    filas.push({ID:cbId('g'), Tipo:'pago', Cobro:c.id, Parte:p.id, Persona:a.nom, Monto:a.m, Fecha:fch, Mov:idm, Nota:info});
    var dif=cbFalta(p)-(ya[p.id]||0)-a.m; ya[p.id]=(ya[p.id]||0)+a.m;
    var t=cbDiferencia(c,p,dif,a.nom,pasos,filas); if(t && dif) ya[p.id]+=dif;
    if(!t) t=dif>0?' · faltan '+pesos(dif):dif<0?' · pagó '+pesos(-dif)+' de más':'';
    txt.push(a.nom+(dif>0&&!/asumidos/.test(t)?' pagó '+pesos(a.m):' ✓')+t); });
  /* Aprende el nombre con que llega del banco solo si el pago es de una sola persona */
  var reales=cbUniq(A.map(function(a){ return a.real||''; }));
  if(reales.length===1 && A.every(function(a){ return a.real; })) cbPersonaFilas(reales[0],o?cbBancoNombre(o):'',filas); else reales.forEach(function(n){ cbPersonaFilas(n,'',filas); });
  return A.length>1?'Pago repartido: '+txt.join(' · '):txt[0];
}
/* Un pago de una sola parte (Pagos por confirmar) */
function cbPasosPago(p,o,monto,cuenta,nombreNuevo,pasos,filas,ya){ var m=o?cbMontoMov(o):monto; return cbPasosReparto({o:o, monto:m, cuenta:cuenta, A:[{p:p, m:m, nuevo:nombreNuevo}]},pasos,filas,ya); }
/* Cambia lo que le toca a cada uno: ajusta en «Movimientos» la parte de otros y tu parte para que sigan sumando el gasto */
function cbPasosMontos(c,nuevoTotal,pasos){
  if(c.modo==='espera' && nuevoTotal>c.total) throw new Error('Les cobrarías '+pesos(nuevoTotal-c.total)+' más de lo que pagaste.');
  if(c.modo) return '';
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

/* ---------- marcas en las filas y la ficha (grupo 6) ---------- */
function cbPagosMov(o){ var P=o&&o.m&&o.m.id?cbM().pagosMov[o.m.id]||null:null;
  /* fila «solo en la app» de un pago mezclado: solo los cobros sin pago de su categoría */
  if(P && cbSoloApp(o)){ P=P.filter(function(x){ return x.p.c.modo==='sinpago' && x.p.c.cat===o.m.cat; }); if(!P.length) P=null; }
  return P; }
/* 2.ª línea de un pago: «💸 Kine diciembre · Benjamín» */
function cbLineaPago(o){ var P=cbPagosMov(o); if(!P) return '';
  return '💸 '+cbUniq(P.map(function(x){ return x.p.c.n; })).join(', ')+' · '+cbUniq(P.map(function(x){ return cbNom(x.p); })).join(', '); }
/* Lo que el pago trajo de más («incluye $60 de más») */
function cbDemas(o){ var P=cbPagosMov(o); return P?P.reduce(function(s,x){ return s+(x.mov===o.m.id&&x.demas||0); },0):0; }
/* Filas de «Me deben» que no son traspasos (sobró, diferencia asumida, parte sin pago de un pago mezclado): no están en la cartola */
function cbSoloApp(o){ return o.m.cuenta===CTA_DEB && o.m.tipoRaw!=='T'; }
function cbIrCobro(c){ navSaltar('pen',function(){ CB.tab='deb'; CB.v='det'; CB.sel=c.id; }); }
/* «💸 Paga parte de: Kine diciembre (compra del 30 nov, $268.800)»: un botón por cobro, lleva a la compra (o al cobro) */
function cbPagaParte(o){
  var P=cbPagosMov(o), vis={}, L=[]; if(!P) return L;
  P.forEach(function(x){ var c=x.p.c; if(vis[c.id]) return; vis[c.id]=1; var g=cbGasto(c), G=g&&compraDe(g);
    L.push({t:'💸 Paga parte de: '+c.n+(G?' (compra del '+fechaCorta(G[0].fecha)+', '+pesos(Math.abs(cpTotal(G)))+')':g?' (gasto del '+fechaCorta(g.fecha)+', '+pesos(Math.abs(g.monto))+')':c.modo==='sinpago'?' (sin pago tuyo)':c.modo==='espera'?' (gasto por llegar)':''),
      ir:function(){ if(G) shCompra(G); else cbIrCobro(c); }}); });
  return L;
}

/* ---------- vista: pestaña Pendientes ---------- */
function dPenSeg(){
  var nI=cbInbox().length, nR=ALL.filter(function(o){ return o.pendEst||o.rev; }).length, s=$('penSeg'), nD=ydPend().filter(function(x){ return x.f && x.f<=FHOY; }).length;
  s.innerHTML='<button data-t="rev" aria-pressed="'+(CB.tab==='rev')+'">Por revisar'+(nR?' <span class="cb-badge">'+nR+'</span>':'')+'</button>'+
    '<button data-t="deb" aria-pressed="'+(CB.tab==='deb')+'">Me deben'+(nI?' <span class="cb-badge">'+nI+'</span>':'')+'</button>'+
    '<button data-t="debo" aria-pressed="'+(CB.tab==='debo')+'">Yo debo'+(nD?' <span class="cb-badge">'+nD+'</span>':'')+'</button>';   /* yo-debo.js; insignia = vencen hoy o vencidos */
  ['penRes','penNota','penDias','penHist'].forEach(function(id){ if(CB.tab!=='rev') $(id).hidden=true; else if(id==='penRes'||id==='penHist') $(id).hidden=false; });
  $('cbHost').hidden=CB.tab!=='deb'; $('ydHost').hidden=CB.tab!=='debo';
}
function dCobros(){
  CBM=null; CBBAR=null; dPenSeg(); dYoDebo(); if(CB.tab!=='deb'){ pintarVolver(); return; }
  var host=$('cbHost'), c=CB.sel&&cbM().porId[CB.sel];
  if(CB.v==='det' && !c) CB.v='lista';
  host.innerHTML=CB.v==='det'?vCbDet(c):CB.v==='inbox'?vCbInbox():CB.v==='pers'?vCbPers():vCbLista();
  pintarVolver(); pintarFab();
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
    o+='<div class="cb-card cb-tap" tabindex="0" role="button" data-a="det" data-x="'+cbH(c.id)+'"><div class="cb-ch"><span class="cb-ic">'+cbIcon(c)+'</span><div class="t"><b>'+cbH(c.n)+'</b><small>'+fechaCorta(c.f)+' · '+cbH(c.cat)+cbModoTxt(c)+'</small></div><div class="r cb-num">'+pesos(cbFaltaC(c))+'<small>falta</small></div></div>'+
      '<div class="cb-bar"><i style="width:'+cbPct(c)+'%"></i></div><div class="cb-mut">'+(c.g.length-pend.length)+' de '+c.g.length+' pagaron'+(cbIguales(c)?' · c/u '+pesos(c.g[0].toca):'')+'</div>'+
      /* Quién falta, como texto (sin botones dentro de la tarjeta): las acciones por persona están en el detalle */
      '<div class="cb-faltan"><span>Faltan: '+pend.map(function(p){ var pg=cbSum(p.pag); return cbH(cbNom(p))+(pg?' ('+pesos(cbFalta(p))+')':''); }).join(', ')+'</span><span class="cb-go">Ver ›</span></div></div>';
  });
  if(!ab.length) o+='<button class="btn pri cb-w" data-a="nuevo">+ Cobro</button>';
  if(sd.length){ o+='<button class="cb-lnk" data-a="sald"><span>Saldados ('+sd.length+')</span><span>'+(CB.sald?'▾':'›')+'</span></button>';
    if(CB.sald) sd.forEach(function(c){ o+='<div class="cb-card cb-tap" tabindex="0" role="button" data-a="det" data-x="'+cbH(c.id)+'"><div class="cb-ch"><span class="cb-ic">'+cbIcon(c)+'</span><div class="t"><b>'+cbH(c.n)+'</b><small>'+c.g.length+' persona'+(c.g.length>1?'s':'')+' · '+fechaCorta(c.f)+'</small></div><div class="r"><span class="cb-tag">✓ saldado</span></div></div></div>'; }); }
  if(L.length){ o+='<div class="cb-sec">Antiguos, por persona</div><div class="cb-card">';
    L.forEach(function(x,i){ o+='<button class="cb-prow cb-tap" data-a="antiguo" data-i="'+i+'"><span class="t">'+cbH(x.n)+'<small>'+(Math.round(x.s)===0?'al día':x.s>0?'te debe':'le debes tú')+'</small></span><span class="cb-num">'+pesos(x.s)+'</span></button>'; });
    o+='<div class="cb-mut" style="margin-top:6px">Lo registrado antes de los cobros (Subcategoría = persona). Toca para ver el detalle o registrar un pago.</div></div>'; }
  return o;
}
function cbModoTxt(c){ return c.modo==='sinpago'?' · sin pago tuyo':c.modo==='espera'?' · ⏳ gasto por llegar':''; }
function cbAntiguos(){ var nom={}; cbM().cobros.forEach(function(c){ nom[c.n]=1; }); return deudores().lista.filter(function(x){ return !nom[x.n] && Math.round(x.s)!==0; }); }
function cbItemPago(x){
  var o=x.o, s=x.s, r='<div class="cb-card cb-conmov">'+filaHTML(o,{fecha:true});
  if(s){ var nuevo=s.nuevo&&!s.p.n;
    r+='<div class="cb-sug">'+cbIcon(s.p.c)+' <b>'+cbH(s.p.c.n)+'</b> · '+cbH(nuevo?s.nuevo:cbNom(s.p))+'<span class="cb-tag">'+s.por+(nuevo?' · nombre nuevo':'')+'</span>'+cbPrevia(s.p,cbMontoMov(o))+'</div>'+
      '<div class="cb-acts"><button class="btn pri" data-a="conf" data-x="'+cbH(o.m.id)+'">Confirmar</button><button class="btn" data-a="elegir" data-x="'+cbH(o.m.id)+'">Cambiar</button><button class="btn" data-a="noes" data-x="'+cbH(o.m.id)+'">No es deuda</button></div>';
  } else r+='<div class="cb-sug cb-mut">No sé de quién es.</div><div class="cb-acts"><button class="btn pri" data-a="elegir" data-x="'+cbH(o.m.id)+'">Elegir cobro</button><button class="btn" data-a="noes" data-x="'+cbH(o.m.id)+'">No es deuda</button></div>';
  return r+'</div>';
}
function cbPrevia(p,m,ya){
  var d=cbFalta(p)-((ya&&ya[p.id])||0)-m, T=cbM().tope;
  if(!(m>0)||d===0) return '';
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
  return o+'<div class="cb-mut">Al confirmar, el movimiento queda como pago del cobro: traspaso desde «Me deben» (no cuenta como ingreso) o, si el cobro no salió de tu bolsillo, ingreso o rebaja en su categoría. También aparecen los de los últimos 30 días ya confirmados que reconozco por el nombre.</div>';
}
function vCbDet(c){
  var g=cbGasto(c), t=cbTuParte(c), o=cbBarra(cbIcon(c)+' '+cbH(c.n),'<button class="btn" data-a="editC" aria-label="Editar cobro">✎</button>');
  o+='<div class="cb-card"><span class="cb-mut">'+(cbAbierto(c)?'Falta':'Saldado')+'</span><div class="cb-big2">'+pesos(cbFaltaC(c))+'</div><div class="cb-bar"><i style="width:'+cbPct(c)+'%"></i></div>'+
    '<div class="cb-mut">'+(c.modo==='sinpago'?'No salió de tu bolsillo · al cobrarlo: '+(c.refl==='G'?'rebaja de gasto':'ingreso')+' en '+cbH(c.cat):
      c.modo==='espera'?'Pagaste '+pesos(c.total)+' · el gasto aún no llega'+(c.total>cbTocaC(c)?' · tu parte '+pesos(c.total-cbTocaC(c))+' en '+cbH(c.cat):''):
      'Pagaste '+pesos(c.total)+(g?' con '+cbH(g.m.cuenta):'')+(t?' · tu parte '+pesos(t.monto)+' en '+cbH(t.m.cat):' · todo por otros'))+'</div>'+
    (c.modo==='espera'?'<button class="btn cb-w" style="margin-top:8px" data-a="cbEnlazar">⏳ Enlazar el gasto, cuando llegue</button>':'')+
    '<div class="cb-acts">'+(g?'<button class="btn cb-quiet" data-a="verGasto">Ver el gasto ›</button>':'')+'<button class="btn cb-quiet" data-a="cpAjC">Ajustar partes ›</button></div></div><div class="cb-card">';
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
    p.pag.forEach(function(x){ var I=cbInfoPago(x.nota), mv=cbMovId(x.mov), rep=(cbM().pagosMov[x.mov]||[]).length>1;
      o+='<div class="cb-prow"><div class="t cb-num">'+pesos(x.m)+'<small>'+(x.f?fechaCorta(x.f):'')+(mv?' · llegó a '+cbH(mv.m.cuenta===CTA_DEB?mv.m.cat:mv.m.cuenta):'')+(I.agregado?' · agregado a mano':'')+(rep?' · repartido':'')+(x.demas?' · '+pesos(x.demas)+' de más':'')+'</small></div>'+
        (mv?'<button class="btn" data-a="mov" data-x="'+cbH(x.mov)+'">Ver</button>':'')+'<button class="btn" data-a="quitarPago" data-x="'+cbH(x.id)+'">Quitar</button></div>'; });
    p.asu.forEach(function(x){ o+='<div class="cb-prow"><div class="t cb-num">'+pesos(x.m)+'<small>'+(x.m>0?'Asumido por ti':'Reembolso (pagó de más)')+'</small></div><button class="btn" data-a="quitarAsu" data-x="'+cbH(x.id)+'">Quitar</button></div>'; }); }
  if(!cbListo(p)) o+='<div class="cb-acts" style="margin-top:14px">'+(p.n?'<button class="btn" data-a="rec" data-x="'+cbH(p.id)+'">💬 Recordar</button>':'<button class="btn" data-a="editp" data-x="'+cbH(p.id)+'">✏️ Ponerle nombre</button>')+
    '<button class="btn pri" style="flex:1" data-a="pagar" data-x="'+cbH(p.id)+'">Pagó</button></div><button class="btn cb-quiet cb-w" data-a="asumirP" data-x="'+cbH(p.id)+'">No me va a pagar: asumo '+pesos(cbFalta(p))+'</button>';
  cbHoja(o);
}
/* ---------- Registrar pago: un solo panel (grupo 6) ----------
   Se abre desde la persona de un cobro («Pagó»), desde un movimiento (ficha «Es pago de un cobro», Pagos por confirmar) o desde
   el formulario (cuenta «Me deben»). Eliges el movimiento con el buscador único (cualquier ingreso o reembolso, por revisar o ya
   confirmado) o «en efectivo», y de quién y de qué cobro es; se puede repartir entre personas o cobros (la 1.ª se lleva lo que queda). */
var CBP={A:[]};
function cbCandPago(){ return ALL.filter(cbPuedePago); }
function cbPagoAbrir(x){
  x=x||{}; CBP={o:x.o?x.o.m.id:x.ef?'ef':null, efm:x.monto?String(x.monto):'', cta:x.cta||'', q:'', A:[], nota:null, cambiar:false, add:false};
  if(x.p) CBP.A.push({id:x.p.id, m:''});
  else if(x.o && !x.sinSug) cbPgSugerir(x.o);
  /* Desde la persona: si hay un movimiento suyo (por su nombre) o uno por revisar que calza, queda elegido */
  if(x.p && CBP.o==null){ var f=cbFalta(x.p), T=cbM().tope, d=cbHaceDias(60), M=cbM();
    var L=cbCandPago().filter(function(o){ return o.fecha>=d && !M.ign[o.m.id] && (cbConoce(x.p.n,cbOrigen(o)) || ((o.pendEst||o.rev) && Math.abs(cbMontoMov(o)-f)<=T)); });
    L.sort(function(a,b){ return (cbConoce(x.p.n,cbOrigen(b))?1:0)-(cbConoce(x.p.n,cbOrigen(a))?1:0) || Math.abs(cbMontoMov(a)-f)-Math.abs(cbMontoMov(b)-f); });
    if(L[0]){ CBP.o=L[0].m.id; var b=x.p.n?'':cbBancoNombre(L[0]); if(b) CBP.A[0].nuevo=cbTitulo(b); } }
  shPago();
}
function cbPgSugerir(o){ var s=cbSugerir(o); if(s) CBP.A.push({id:s.p.id, m:'', nuevo:s.nuevo&&!s.p.n?s.nuevo:''}); }
/* Lo elegido en el panel: movimiento, monto total y cada parte con su monto (la 1.ª, lo que queda) */
function cbPgA(){
  var o=CBP.o&&CBP.o!=='ef'?cbMovId(CBP.o):null, M=o?cbMontoMov(o):CBP.o==='ef'?cbMonto(CBP.efm):0;
  var A=CBP.A.map(function(a){ return {p:cbP(a.id), m:cbMonto(a.m), nuevo:a.nuevo||''}; }).filter(function(a){ return a.p; });
  if(A.length) A[0].m=M-A.slice(1).reduce(function(s,a){ return s+a.m; },0);
  A.forEach(function(a){ a.nom=a.nuevo||a.p.n||cbNom(a.p); });
  return {o:o, M:M, A:A};
}
function cbPgErr(R){ if(R.A.length>1 && R.M && R.A[0].m<=0) return 'Lo repartido suma más que el pago ('+pesos(R.M)+').'; if(R.A.slice(1).some(function(a){ return !a.m; })) return 'Escribe cuánto es de cada uno.'; return ''; }
function cbPgListo(R){ return !!((R.o || CBP.o==='ef') && R.M>0 && R.A.length && R.A.every(function(a){ return a.m>0; })); }
function shPago(){
  var R=cbPgA(), o=R.o, T=cbM().tope, a0=R.A[0], h;
  h=cbCab('Registrar pago',R.A.length===1?cbIcon(a0.p.c)+' '+cbH(a0.p.c.n)+' · '+cbH(a0.nom)+' · falta '+pesos(cbFalta(a0.p)):o?pesos(R.M)+' de '+cbH(cbOrigen(o)):'');
  h+='<div class="cb-sec">¿Qué movimiento?</div>';
  if(o && !CBP.cambiar) h+='<div class="cb-card cb-conmov">'+filaHTML(o,{fecha:true})+'<div class="cb-acts"><button class="btn cb-quiet" data-a="pgCambiar">Cambiar el movimiento</button></div></div>';
  else {
    h+='<div id="cbPgB"></div><button class="cb-opt" data-a="pick" data-x="ef" aria-pressed="'+(CBP.o==='ef')+'"><span class="t">En efectivo u otro medio<small>Escribes el monto y dónde llegó (se agrega el movimiento)</small></span></button>';
    if(CBP.o==='ef'){ var cs=cuentasMov().filter(function(n){ return n!==CTA_DEB; }); if(cs.indexOf(CBP.cta)<0) CBP.cta=cs.indexOf('Efectivo')>=0?'Efectivo':cs[0]||'';
      h+='<label class="cb-fld"><span>Monto</span><input id="cbEfm" data-in="efm" inputmode="numeric" value="'+cbH(CBP.efm)+'"></label>'+
        '<label class="cb-fld"><span>Llegó a</span><select id="cbCta" data-in="cta">'+cs.map(function(n){ return '<option'+(n===CBP.cta?' selected':'')+'>'+cbH(n)+'</option>'; }).join('')+'</select></label>'; }
  }
  h+='<div class="cb-sec">¿De quién y de qué cobro?</div>';
  if(R.A.length){ h+='<div class="cb-card cb-pgas">';
    R.A.forEach(function(a,i){ var p=a.p, nv=a.nuevo&&!p.n;
      h+='<div class="cb-prow"><span class="t">'+(nv?'<i>'+cbH(cbNom(p))+'</i> → '+cbH(a.nuevo):cbH(cbNom(p)))+'<small>'+cbIcon(p.c)+' '+cbH(p.c.n)+' · falta '+pesos(cbFalta(p))+'</small></span>';
      if(R.A.length>1) h+=i===0?'<span class="cb-num" id="cbPg0">'+(R.M?pesos(a.m):'—')+'<small>lo que queda</small></span>':
        '<input class="cb-pgin" data-in="pgm" data-i="'+i+'" inputmode="numeric" placeholder="$0" aria-label="Monto de '+cbH(a.nom)+'" value="'+cbH(CBP.A[i].m?fmt.format(cbMonto(CBP.A[i].m)):'')+'">';
      h+='<button class="btn" data-a="pgQuitar" data-i="'+i+'" aria-label="Quitar a '+cbH(a.nom)+'">✕</button></div><div id="cbPgPv'+i+'">'+(R.M?cbPrevia(p,a.m):'')+'</div>'; });
    h+='</div>';
  }
  if(!R.A.length || CBP.add) h+=cbPgPicker(R); else h+='<button class="btn cb-w" data-a="pgMas">+ Repartir con otra persona o cobro</button>';
  if(R.A.length) h+='<label class="cb-fld"><span>Título del pago (así se ve en tus movimientos)</span><input id="cbPgNota" data-in="pgnota" autocomplete="off" value="'+cbH(CBP.nota!=null?CBP.nota:cbNotaPago(o,R.A))+'"></label>';
  var er=cbPgErr(R);
  h+='<div class="cb-note" id="cbPgErr"'+(er?'':' hidden')+'>'+cbH(er)+'</div>';
  h+='<div class="cb-acts pie-acc"><button class="btn" data-a="cerrar">Cancelar</button><button class="btn pri" data-a="okpag" id="cbOkPag"'+(cbPgListo(R)?'':' disabled')+'>Confirmar</button></div>';
  var y=CAPAS.length&&CAPAS[CAPAS.length-1].clave==='pagar'?capaArriba():null, sc=y?y.scrollTop:0, box=cbHoja(h,'pagar'), bx=box.querySelector('#cbPgB');
  if(bx){ var f=a0?cbFalta(a0.p):0, M=cbM();
    buscadorMov(bx,{lista:cbCandPago(), texto:CBP.q, onTexto:function(v){ CBP.q=v; }, max:40,
      inicial:function(L){ var d=cbHaceDias(60); L=L.filter(function(x){ return x.fecha>=d && !M.ign[x.m.id]; });
        if(f) L=L.slice().sort(function(a,b){ return Math.abs(cbMontoMov(a)-f)-Math.abs(cbMontoMov(b)-f); }); return L.slice(0,8); },
      ayuda:'Ingresos y reembolsos de los últimos 2 meses (por revisar o ya confirmados)'+(f?', primero los que más se parecen a lo que falta':'')+'. Escribe para buscar en todos.',
      vacio:'No encuentro ingresos ni reembolsos recientes. Escribe para buscar, o elige «En efectivo u otro medio».',
      sel:function(){ return CBP.o; }, marca:function(x){ return f&&Math.abs(cbMontoMov(x)-f)<=T?'calza':''; },
      onPick:function(x){ CBP.o=x.m.id; CBP.cambiar=false; CBP.q=''; CBP.nota=null;
        if(!CBP.A.length) cbPgSugerir(x); else if(CBP.A.length===1){ var p=cbP(CBP.A[0].id), b=cbBancoNombre(x); if(p && !p.n) CBP.A[0].nuevo=b?cbTitulo(b):''; }
        shPago(); }}); }
  box.scrollTop=sc;
}
/* Elegir de quién es (o a quién más se le abona): las partes abiertas, por cobro; primero la sugerida y los cobros de la misma persona */
function cbPgPicker(R){
  var ya={}; CBP.A.forEach(function(a){ ya[a.id]=1; });
  var s=R.o&&!R.A.length?cbSugerir(R.o):null, k0=R.A.length?cbNorm(R.A[0].p.n):'', T=cbM().tope;
  var ref=!R.A.length?R.M:R.M-cbFalta(R.A[0].p)-R.A.slice(1).reduce(function(x,a){ return x+a.m; },0);
  function rk(c){ return s&&c===s.p.c?0:k0&&c.g.some(function(p){ return cbNorm(p.n)===k0 && !cbListo(p) && !ya[p.id]; })?1:2; }
  var cs=cbM().cobros.filter(cbAbierto).sort(function(a,b){ return rk(a)-rk(b); }), h='<div class="cb-pgpick">', n=0;
  if(R.A.length) h+='<div class="cb-mut">¿A quién más le abonas parte de este pago?</div>';
  cs.forEach(function(c){ var L=c.g.filter(function(p){ return !cbListo(p) && !ya[p.id]; }); if(!L.length) return;
    if(k0) L.sort(function(a,b){ return (cbNorm(b.n)===k0?1:0)-(cbNorm(a.n)===k0?1:0); });
    h+='<div class="cb-sec">'+cbIcon(c)+' '+cbH(c.n)+cbModoTxt(c)+'</div>';
    L.forEach(function(p){ n++; var f=cbFalta(p), tag=s&&s.p===p?s.por:(ref>0&&Math.abs(f-ref)<=T?'calza':'');
      h+='<button class="cb-opt" data-a="pgAdd" data-x="'+cbH(p.id)+'"><span class="t">'+(p.n?cbH(p.n):'<i>'+cbH(cbNom(p))+'</i>')+'<small>falta '+pesos(f)+'</small></span>'+(tag?'<span class="cb-tag">'+cbH(tag)+'</span>':'')+'</button>'; }); });
  if(!n) h+='<div class="cb-mut">No hay '+(R.A.length?'más ':'')+'cobros abiertos.</div>';
  if(CBP.add) h+='<button class="btn cb-quiet cb-w" data-a="pgMenos">No repartir más</button>';
  return h+'</div>';
}
/* Al escribir montos: actualiza «lo que queda», las previas y el botón sin redibujar (no se pierde el foco) */
function cbPgRefrescar(){
  var R=cbPgA(), e=$('cbPg0'); if(e) e.innerHTML=(R.M?pesos(R.A[0].m):'—')+'<small>lo que queda</small>';
  R.A.forEach(function(a,i){ var v=$('cbPgPv'+i); if(v) v.innerHTML=R.M?cbPrevia(a.p,a.m):''; });
  var er=$('cbPgErr'), t=cbPgErr(R); if(er){ er.textContent=t; er.hidden=!t; }
  var b=$('cbOkPag'); if(b) b.disabled=!cbPgListo(R);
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
    (con?'<div class="cb-mut">Tiene pagos, así que no se puede borrar. Para borrarlo, primero quita los pagos.</div>':'<div class="cb-mut">'+(c.modo?'Al borrarlo solo se quita el cobro: no tiene movimientos.':'Al borrarlo, lo que pagaste por otros vuelve a quedar como gasto tuyo en '+cbH(c.cat)+'.')+'</div>')+
    (con?'':'<div class="acc-borrar"><button class="btn peligro-borde" data-a="borrarC">Borrar cobro</button></div>')+
    '<div class="cb-acts pie-acc"><button class="btn" data-a="cerrar">Cancelar</button><button class="btn pri" data-a="okEditC">Guardar</button></div>');
}
function shCbAjustes(){
  var T=cbM().tope;
  cbHoja(cbCab('Ajustes de Me deben')+'<label class="cb-fld"><span>Diferencias chicas se asumen solas hasta</span><select id="cbTope">'+[0,500,1000,2000,5000].map(function(v){ return '<option value="'+v+'"'+(v===T?' selected':'')+'>'+(v?pesos(v):'Nunca')+'</option>'; }).join('')+'</select></label>'+
    '<div class="cb-mut">Si alguien paga un poco menos, queda ✓ y la diferencia va como gasto tuyo en la categoría del cobro. Si paga un poco más, se registra como reembolso.</div>'+
    '<button class="cb-opt" data-a="pers" style="margin-top:14px"><span class="t">Personas<small>'+cbPersLista().length+' en tu lista · nombres, apodos y WhatsApp</small></span><span>›</span></button>'+
    '<div class="cb-acts pie-acc"><button class="btn" data-a="cerrar">Cancelar</button><button class="btn pri" data-a="okTope">Guardar</button></div>');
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
  if(P&&P.id&&!cs.length) o+='<div class="acc-borrar"><button class="btn peligro-borde" data-a="pquitar">Borrar persona</button></div>';
  o+='<div class="cb-acts pie-acc"><button class="btn" data-a="cerrar">Cancelar</button><button class="btn pri" data-a="okpers">Guardar</button></div>';
  cbHoja(o,'pers');
}
function cbGastosRecientes(){
  var usados={}; cbM().cobros.forEach(function(c){ usados[cbBase(c.mov)]=1; });
  return ALL.filter(function(o){ return cbPuedeCobro(o) && !usados[cbBase(o.m.id)] && o.fecha>=sumarMeses(KHOY,-2)+'-01'; }).slice(0,40);
}
function cbPuedeCobro(o){ return o && o.m.tipoRaw==='G' && o.m.id && (o.m.moneda||'CLP')==='CLP' && o.monto>0 && o.fecha<=FHOY && !compraDe(o); }
function shCbPickGasto(){
  var usados={}; cbM().cobros.forEach(function(c){ usados[cbBase(c.mov)]=1; });
  var box=cbHoja(cbCab('¿Qué gasto pagaste por otros?')+'<div id="cbPgB"></div>');
  buscadorMov(box.querySelector('#cbPgB'),{filtro:function(o){ return cbPuedeCobro(o) && !usados[cbBase(o.m.id)]; }, inicial:cbGastosRecientes, max:60,
    ayuda:'Tus gastos de los últimos 2 meses. Escribe para buscar en todos (nota, comercio, categoría, cuenta o monto).',
    vacio:'No encuentro gastos recientes. Escribe para buscar en todos.', onPick:nuevoCobro});
}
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
  pagar:function(t,x){ var p=cbP(x); if(p) cbPagoAbrir({p:p}); },
  pick:function(t,x){ CBP.o=x; CBP.cambiar=false; CBP.nota=null; shPago(); },
  pgCambiar:function(){ CBP.cambiar=true; shPago(); },
  pgMas:function(){ CBP.add=true; shPago(); },
  pgMenos:function(){ CBP.add=false; shPago(); },
  pgQuitar:function(t,x,i){ CBP.A.splice(i,1); CBP.add=false; shPago(); },
  pgAdd:function(t,x){ var p=cbP(x); if(!p) return; var R=cbPgA(), a={id:x, m:''};
    if(!R.A.length){ var b=R.o&&!p.n?cbBancoNombre(R.o):''; if(b) a.nuevo=cbTitulo(b); }
    else { var f=cbFalta(p), rest=R.M-cbFalta(R.A[0].p)-R.A.slice(1).reduce(function(s,y){ return s+y.m; },0); a.m=String(rest>0?Math.min(f,rest):R.M?'':f); }
    CBP.A.push(a); CBP.add=false; shPago(); },
  okpag:function(){ var R=cbPgA(); if(!cbPgListo(R)) return; var pasos=[], filas=[], nt=String(CBP.nota||'').trim();
    var txt=cbPasosReparto({o:R.o, monto:R.M, cuenta:R.o?'':CBP.cta, A:R.A, nota:nt},pasos,filas); pasos.push(pAux(filas));
    return cbLote(pasos,txt); },
  asumirP:function(t,x){ var p=cbP(x); if(!p) return; var pasos=[], filas=[], f=cbFalta(p), sp=p.c.modo==='sinpago', idm=sp?'':cbId('b'), n=p.n||cbNom(p);
    if(!sp) pasos.push(pAgregar([cbNuevoMov({cuenta:CTA_DEB, cat:p.c.cat, nota:'Asumido: '+n+' · '+p.c.n, monto:f, tipo:'Gasto', id:idm})]));
    filas.push({ID:cbId('a'), Tipo:'asumido', Cobro:p.c.id, Parte:p.id, Persona:n, Monto:f, Fecha:FHOY, Mov:idm}); pasos.push(pAux(filas));
    return cbLote(pasos,n+' ✓ · '+(sp?'dejaste de cobrar '+pesos(f):'asumiste '+pesos(f)+' en '+p.c.cat)); },
  /* Quitar un pago: el movimiento vuelve a como estaba (o se borra, si se agregó aquí), con las filas «solo en la app» y lo
     asumido de esas personas. Si el movimiento pagaba a varios (repartido), se quitan todos sus pagos. */
  quitarPago:function(t,x){ var r=cbFilaDe(x), p=r&&cbP(r.Parte); if(!p) return; var pasos=[], ids=[], I=cbInfoPago(r.Nota), o=cbMovId(r.Mov), partes={};
    var G=r.Mov?cbFilas().filter(function(y){ return y.Tipo==='pago' && y.Mov===r.Mov; }):[r]; if(!G.length) G=[r];
    if(o){ if(I.agregado) pasos.push(pBorrar(o)); else {
      if(!I.raw||I.raw.length!==17){ aviso('No tengo cómo dejar el movimiento como estaba; edítalo en Movimientos.','error'); return; }
      var v=filaMov(I.raw); v[0]=fecha(I.raw[0])||o.fecha; pasos.push({accion:'editar', datos:{id:o.m.id, antes:o.m.raw, despues:v}}); } }
    I.extra.forEach(function(id){ var e=cbMovId(id); if(e) pasos.push(pBorrar(e)); });
    G.forEach(function(y){ ids.push(y.ID); partes[y.Parte]=1; });
    Object.keys(partes).forEach(function(k){ var q=cbP(k); if(q) q.asu.forEach(function(y){ ids.push(y.id); var oa=cbMovId(y.mov); if(oa) pasos.push(pBorrar(oa)); }); });
    pasos.push(pAuxBorrar(ids));
    var otros=cbUniq(G.filter(function(y){ return y.ID!==x; }).map(function(y){ var q=cbP(y.Parte); return (q&&q.n)||y.Persona; }));
    return cbLote(pasos,'Pago quitado'+(otros.length?' (también '+cbY(otros)+': venía en el mismo movimiento)':'')+(I.agregado?'':': el movimiento quedó como antes')); },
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
    confirmarCambio('Borrar «'+c.n+'»',['Se borra el cobro y lo que cada uno te debía.',c.modo?'No tiene movimientos que cambiar.':'Lo que pagaste por otros vuelve a quedar como gasto tuyo en '+c.cat+'.'],
      function(){ return cbLote(pasos,'«'+c.n+'» borrado',function(){ navSoltar(); },true); },null,{etiqueta:'Borrar', peligro:true, avisa:false}); },
  cerrarC:function(){ var c=cbM().porId[CB.sel], q=c.g.filter(function(p){ return !cbListo(p); });
    cbHoja(cbCab('Cerrar '+cbH(c.n))+'<div class="cb-msg">'+(c.modo==='sinpago'?'Dejas de cobrar <b>'+pesos(cbFaltaC(c))+'</b> (no se anota ningún gasto).':'Asumes <b>'+pesos(cbFaltaC(c))+'</b> como gasto tuyo en '+cbH(c.cat)+'.')+'<br><span class="cb-mut">Faltaban: '+cbH(q.map(cbNom).join(', '))+'</span></div>'+
      '<div class="cb-acts pie-acc"><button class="btn" data-a="cerrar">Cancelar</button><button class="btn pri" data-a="okcerr">Cerrar cobro</button></div>'); },
  okcerr:function(){ var c=cbM().porId[CB.sel], pasos=[], filas=[], movs=[], tot=cbFaltaC(c);
    c.g.forEach(function(p){ var f=cbFalta(p); if(f<=0) return; var idm=c.modo==='sinpago'?'':cbId('b'), n=p.n||cbNom(p);
      if(idm) movs.push(cbNuevoMov({cuenta:CTA_DEB, cat:c.cat, nota:'Asumido: '+n+' · '+c.n, monto:f, tipo:'Gasto', id:idm}));
      filas.push({ID:cbId('a'), Tipo:'asumido', Cobro:c.id, Parte:p.id, Persona:n, Monto:f, Fecha:FHOY, Mov:idm}); });
    if(!filas.length) return; if(movs.length) pasos.push(pAgregar(movs)); pasos.push(pAux(filas));
    return cbLote(pasos,c.n+' cerrado · '+pesos(tot)+' asumidos'); },
  verGasto:function(){ var c=cbM().porId[CB.sel], g=c&&cbGasto(c), G=g&&compraDe(g); if(G) shCompra(G); else if(g) ficha(g); },
  conf:function(t,x){ var o=cbMovId(x), s=o&&cbSugerir(o); if(!s) return; var pasos=[], filas=[], txt=cbPasosPago(s.p,o,0,'',s.nuevo&&!s.p.n?s.nuevo:'',pasos,filas); pasos.push(pAux(filas)); return cbLote(pasos,txt); },
  confTodos:function(){ var pasos=[], filas=[], ya={}, n=0;
    cbInbox().forEach(function(x){ var s=cbSugerir(x.o,ya); if(!s) return; cbPasosPago(s.p,x.o,0,'',s.nuevo&&!s.p.n?s.nuevo:'',pasos,filas,ya); n++; });
    if(!n) return; pasos.push(pAux(filas)); return cbLote(pasos,n+' pagos confirmados'); },
  elegir:function(t,x){ var o=cbMovId(x); if(o) cbPagoAbrir({o:o, sinSug:true}); },
  noes:function(t,x){ return cbLote([pAux([{ID:cbId('i'), Tipo:'ignorar', Mov:x, Fecha:FHOY, Nota:'No es pago de un cobro'}])],'Listo: queda en «Por revisar» como ingreso normal'); },
  nuevo:function(){ shCbNuevoTipo(); },
  mov:function(t,x){ var o=cbMovId(x); if(o) ficha(o); },
  acpick:function(t,x){ var y=t.dataset.y; if(y==='cbOtra'){ ptSumar(x); ptPintar(); return; } $(y).value=x; $(y+'-ac').innerHTML=''; },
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
      if(x==='nc'){ ptSumar(n); ptPintar(); return; }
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
  if(k && k.indexOf('pt')===0){ ptInput(t,k); return; }   /* panel de partes (partes.js) */
  /* Registrar pago */
  if(k==='efm'){ CBP.efm=t.value; cbPgRefrescar(); }
  if(k==='cta') CBP.cta=t.value;
  if(k==='pgnota') CBP.nota=t.value;
  if(k==='pgm'){ var d=t.value.replace(/[^\d]/g,''); t.value=d?fmt.format(+d):''; CBP.A[+t.dataset.i].m=d; cbPgRefrescar(); }
  if(t.dataset.ac){ var box=$(t.id+'-ac'); if(!box) return; var v=t.value, L=cbBuscar(v), o='';
    L.forEach(function(n){ var P=cbPers(n); o+='<button class="cb-aci" data-a="acpick" data-x="'+cbH(n)+'" data-y="'+t.id+'"><b>'+cbH(n)+'</b>'+(P&&P.ap?' <span class="cb-mut">('+cbH(P.ap)+')</span>':'')+(P&&P.al.length?'<small>Banco: '+cbH(P.al.join(' · '))+'</small>':'')+'</button>'; });
    if(cbNorm(v) && !L.some(function(n){ return cbNorm(n)===cbNorm(v); })) o+='<div class="cb-mut">'+(L.length?'⚠️ Ya tienes gente parecida. Si es otra persona, sigue escribiendo.':'Persona nueva.')+'</div>';
    box.innerHTML=o; }
}
/* Ir a «Me deben» desde Cuentas */
function irMeDeben(){ navSaltar('pen',function(){ CB.tab='deb'; CB.v='lista'; }); }
