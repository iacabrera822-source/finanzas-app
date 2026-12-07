/* Pestaña Pendientes: por revisar, «Me deben» antiguo (por persona) e historial de cambios. */
/* ---------- Pendientes ---------- */
function dPend(){
  var l=ALL.filter(function(o){ return o.pendEst||o.rev; });
  /* Un solo número (el detalle va en la etiqueta de cada fila) */
  $('penRes').textContent=l.length?(l.length+' por revisar'):'No tienes movimientos pendientes ni por revisar. 🎉';
  var cb={}; if(listo) cbInbox().forEach(function(x){ cb[x.o.m.id]=1; });
  $('penDias').hidden=$('penNota').hidden=!l.length; if(l.length) pintarDias($('penDias'),l,true,LIM,{fila:function(o){ return filaRev(o,cb[o.m.id]); }});
  dHist();
  var pn=$('penNota'); pn.innerHTML=''; pn.className='pen-acc'; if(listo && l.length){
    var ncb=Object.keys(cb).length, norm=l.filter(function(o){ return !cb[o.m.id] && o.m.id; }), ids=norm.map(function(o){ return o.m.id; });
    pn.appendChild(el('div','pen-ay','Toca uno para corregirlo (al guardar queda confirmado) o ✓ si está bien.'));
    var bar=el('div','pen-bar');
    if(ids.length){ var b=el('button','btn pri','✓ Confirmar '+ids.length+(ncb?' (sin los 💸)':'')); b.type='button'; bar.appendChild(b);
      b.addEventListener('click',function(){ confirmarCambio('Confirmar '+ids.length+' movimiento'+(ids.length>1?'s':''),norm.slice(0,8).map(function(o){ return fechaCorta(o.fecha)+' · '+titulo(o)+' · '+montoTxt(o).t; }).concat(ids.length>8?['… y '+(ids.length-8)+' más']:[]),
        function(){ return guardarMov('confirmar',{ids:ids},ids.length+' confirmado'+(ids.length>1?'s':'')); },'Quedan confirmados y salen de Pendientes'+(ncb?' (los 💸 se confirman en «Pagos por confirmar»)':'')+'. '+PIE_DESHACER,{hecho:ids.length+' confirmado'+(ids.length>1?'s':'')}); }); }
    if(ncb){ var bc=el('button','btn','💸 '+ncb+' pago'+(ncb>1?'s':'')+' de cobros ›'); bc.type='button'; bar.appendChild(bc); bc.addEventListener('click',irPagosCobro); }
    if(bar.firstChild) pn.appendChild(bar);
  }
  dCobros();
}
function irPagosCobro(){ navEntrar(function(){ CB.tab='deb'; CB.v='inbox'; }); }
/* Fila de «Por revisar»: la fila normal (abre la ficha) y, al lado (no dentro), ✓ para confirmar en un toque
   o la marca «💸 pago de cobro» que lleva a «Pagos por confirmar» (esas no se confirman como ingreso normal). */
function filaRev(o,esCobro){
  var w=el('div','penrow'); w.appendChild(fila(o));
  if(esCobro){ var m=el('button','btn pen-cb','💸 pago de cobro'); m.type='button'; m.setAttribute('aria-label','Parece pago de un cobro: ver «Pagos por confirmar»'); m.addEventListener('click',irPagosCobro); w.appendChild(m); w.classList.add('con-cb'); }
  else if(o.m.id){ var b=el('button','btn pen-ok','✓'); b.type='button'; b.setAttribute('aria-label','Confirmar: '+tituloNota(o));
    b.addEventListener('click',function(){ b.disabled=true; b.textContent='…';
      guardarMov('confirmar',{ids:[o.m.id]},titulo(o)+' confirmado').then(function(){ aviso('Confirmado: '+tituloNota(o),true); },function(e){ b.disabled=false; b.textContent='✓'; aviso('No se pudo confirmar: '+(e&&e.message||e),'error'); }); });
    w.appendChild(b); }
  return w;
}

/* ---------- Me deben antiguo (Subcategorías = persona); lo nuevo, por cobro, está en cobros.js ---------- */
function personas(){
  var P={}, desde=sumarMeses(KHOY,-12);
  ALL.forEach(function(o){ var m=o.m; if(!m.sub) return;
    if((m.tipoRaw==='T' && (m.cat===CTA_DEB || m.cuenta===CTA_DEB)) || (/quedan debiendo/i.test(m.cat) && o.k>=desde && !/[^\wáéíóúñÁÉÍÓÚÑ .'-]/.test(m.sub))) P[m.sub]=Math.max(P[m.sub]||'',o.fecha); });
  return Object.keys(P).sort(function(a,b){ return P[b]<P[a]?-1:1; });
}
function deudores(){
  var P={}, tot=0, hay=SAL.some(function(a){ return a.n===CTA_DEB; });
  ALL.forEach(function(o){ var m=o.m; if(m.tipoRaw!=='T' || o.pend || o.fecha>FHOY) return;
    var v=m.cat===CTA_DEB?o.monto:(m.cuenta===CTA_DEB?-o.monto:0); if(!v) return;
    var k=m.sub||'(sin nombre)', x=P[k]=P[k]||{n:k,s:0,l:[]}; x.s+=v; x.l.push({o:o,v:v}); tot+=v; });
  return {hay:hay||Object.keys(P).length>0, tot:tot, lista:Object.keys(P).map(function(k){ return P[k]; }).filter(function(x){ return Math.round(x.s)!==0 || x.l.length; }).sort(function(a,b){ return b.s-a.s; })};
}
function pagoRecibido(persona,monto){
  abrirMov({titulo:persona?'Pago recibido de '+persona:'Pago recibido', ayuda:'Es un traspaso desde «'+CTA_DEB+'» a la cuenta donde llegó la plata: baja lo que te deben y no cuenta como ingreso.',
    m:{tipoRaw:'T', cuenta:CTA_DEB, cat:'Linea de crédito BCI', sub:persona, nota:persona?'Pago de '+persona:'', clp:monto, moneda:'CLP', desc:''}},'prefill');
}
function abrirDeudor(x){
  var box=hojaBase(x.n,Math.round(x.s)===0?'Al día':x.s>0?'Te debe '+pesos(x.s):'Le debes '+pesos(-x.s));
  if(x.s>0){ var b=el('button','btn pri','Registrar pago recibido'); b.style.cssText='width:100%;margin:8px 0;padding:10px';
    b.addEventListener('click',function(){ pagoRecibido(x.n==='(sin nombre)'?'':x.n,Math.round(x.s)); }); box.appendChild(b); }
  var l=el('div','lcard'); x.l.slice().reverse().slice(0,40).forEach(function(y){ l.appendChild(fila(y.o,{fecha:true, monto:{t:(y.v<0?'-':'+')+pesos(Math.abs(y.v)), c:y.v<0?'i':'t'}})); });
  box.appendChild(l);
}
/* ---------- Historial de cambios (hoja «Cambios») ---------- */
var HIST=null;
function resumenCambio(r){
  var acc=String(r[2]||''), j=null; try{ j=JSON.parse(r[5]&&r[5]!=='null'?r[5]:r[4]); }catch(e){}
  var qu='';
  if(Array.isArray(j) && j.length>=17) qu=(j[2]||'')+(j[4]?' · '+ocTxt(j[4]):'')+(j[5]!==''&&j[5]!=null?' · '+pesos(+j[5]||0):'');
  else if(Array.isArray(j)) qu=String(r[3]||'').split(':')[0]+': '+(j[3]||j[0]||'');
  else if(j && j.ids) qu=j.ids.length+' movimiento'+(j.ids.length>1?'s':'');
  var nom={agregar:'Agregado',cambiar:'Editado',borrar:'Borrado',dividir:'Dividido',aux:'Plan/hojas'}[acc]||acc;
  return {t:nom+(qu?': '+qu:''), f:String(r[0]||''), d:String(r[6]||'')==='sí'};
}
var HIST_AB=false;
function dHist(){
  var host=$('penHist'); host.innerHTML='';
  var d=el('details','pen-hist'); d.open=HIST_AB; d.appendChild(el('summary',null,'🕘 Últimos cambios (app y bot)')); host.appendChild(d);
  var c=el('div'); d.appendChild(c);
  d.addEventListener('toggle',function(){ HIST_AB=d.open; if(d.open && !HIST) cargar(); });
  function cargar(){ c.innerHTML=''; c.appendChild(el('div','ayuda','Cargando…'));
    llamar('get_values',{spreadsheetId:INPUT.spreadsheetId, range:'Cambios!A1:G'}).then(function(p){ HIST=((p&&p.values)||[]).slice(1).reverse().slice(0,25); dHist(); },function(e){ c.innerHTML=''; c.appendChild(el('div','ayuda','No se pudo cargar: '+(e.message||e))); var b=el('button','btn','Reintentar'); b.addEventListener('click',cargar); c.appendChild(b); }); }
  if(!HIST){ if(d.open) cargar(); return; }
  c.appendChild(el('div','ayuda','Lo que se cambió desde la app o el bot. Los deshechos aparecen tachados.'));
  if(!HIST.length){ c.appendChild(el('div','ayuda','Todavía no hay cambios registrados.')); return; }
  HIST.forEach(function(r){ var x=resumenCambio(r), f=el('div','pl'), a=el('span',null,x.t); a.appendChild(el('small',null,x.f+(x.d?' · deshecho':''))); f.appendChild(a); if(x.d) a.style.textDecoration='line-through'; c.appendChild(f); });
}
function dPenSeg(){
  var nI=cbInbox().length, nR=ALL.filter(function(o){ return o.pendEst||o.rev; }).length, s=$('penSeg'), nD=ydPend().filter(function(x){ return x.f && x.f<=FHOY; }).length;
  s.innerHTML='<button data-t="rev" aria-pressed="'+(CB.tab==='rev')+'">Por revisar'+(nR?' <span class="cb-badge">'+nR+'</span>':'')+'</button>'+
    '<button data-t="deb" aria-pressed="'+(CB.tab==='deb')+'">Me deben'+(nI?' <span class="cb-badge">'+nI+'</span>':'')+'</button>'+
    '<button data-t="debo" aria-pressed="'+(CB.tab==='debo')+'">Yo debo'+(nD?' <span class="cb-badge">'+nD+'</span>':'')+'</button>';   /* yo-debo.js; insignia = vencen hoy o vencidos */
  ['penRes','penNota','penDias','penHist'].forEach(function(id){ if(CB.tab!=='rev') $(id).hidden=true; else if(id==='penRes'||id==='penHist') $(id).hidden=false; });
  $('cbHost').hidden=CB.tab!=='deb'; $('ydHost').hidden=CB.tab!=='debo';
}
