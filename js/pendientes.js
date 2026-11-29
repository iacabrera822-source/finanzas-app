/* Pestaña Pendientes: por revisar, «Me deben» antiguo (por persona) e historial de cambios. */
/* ---------- Pendientes ---------- */
function dPend(){
  var l=ALL.filter(function(o){ return o.pendEst||o.rev; });
  var np=l.filter(function(o){return o.pendEst;}).length, nr=l.filter(function(o){return o.rev;}).length;
  $('penRes').textContent=l.length?(l.length+' movimiento'+(l.length>1?'s':'')+' por revisar: '+np+' pendiente'+(np===1?'':'s')+' de confirmar y '+nr+' marcado'+(nr===1?'':'s')+' «Revisar».'):'No tienes movimientos pendientes ni por revisar. 🎉';
  $('penDias').hidden=$('penNota').hidden=!l.length; if(l.length) pintarDias($('penDias'),l,true,LIM);
  dHist();
  var pn=$('penNota'); if(listo){
    var cb={}; cbInbox().forEach(function(x){ cb[x.o.m.id]=1; }), ncb=Object.keys(cb).length;
    pn.textContent='Toca uno para corregirlo: al guardar queda confirmado. Si todos están bien, confírmalos de una vez. ';
    if(ncb){ var bc=el('button','btn','💸 '+ncb+' parece'+(ncb>1?'n':'')+' pago'+(ncb>1?'s':'')+' de tus cobros'); pn.appendChild(bc); bc.addEventListener('click',function(){ CB.tab='deb'; CB.v='inbox'; dibujar(); window.scrollTo(0,0); }); }
    l=l.filter(function(o){ return !cb[o.m.id]; });
    var ids=l.filter(function(o){ return o.m.id; }).map(function(o){ return o.m.id; });
    if(ids.length){ var b=el('button','btn','Confirmar '+(ids.length===1?(ncb?'el normal':'el pendiente'):'los '+ids.length+(ncb?' normales':''))); pn.appendChild(b);
      b.addEventListener('click',function(){ confirmarCambio('Confirmar '+ids.length+' movimiento'+(ids.length>1?'s':''),l.filter(function(o){return o.m.id;}).slice(0,8).map(function(o){ return fechaCorta(o.fecha)+' · '+titulo(o)+' · '+montoTxt(o).t; }).concat(ids.length>8?['… y '+(ids.length-8)+' más']:[]),
        function(){ return guardarMov('confirmar',{ids:ids},ids.length+' confirmado'+(ids.length>1?'s':'')); },'Quedan con Estado «Confirmado» y sin marca «Revisar»'+(ncb?' (los 💸 se confirman en «Me deben»)':'')+'. Queda respaldo en «Cambios» y puedes deshacerlo.'); }); }
  }
  dCobros();
}

/* ---------- Me deben antiguo (Subcategorías = persona); lo nuevo, por cobro, está en cobros.js ---------- */
var CTA_DEB='Me deben';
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
  var l=el('div','lcard'); x.l.slice().reverse().slice(0,40).forEach(function(y){ var o=y.o; var r=filaLinea(ocTxt(o.nota||'(sin nota)'),y.v,y.v<0?'i':'',fechaCorta(o.fecha)+' · '+(y.v>0?'pagaste tú desde '+o.cuenta:'te pagó a '+o.m.cat),y.v<0?'-':'+'); l.appendChild(r); });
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
function dHist(){
  var host=$('penHist'); host.innerHTML='';
  var c=caja(host,'Últimos cambios','Lo que se cambió desde el panel o el bot (hoja «Cambios»). Los deshechos aparecen tachados.');
  if(!HIST){ var b=el('button','btn','Ver los últimos cambios'); c.c.appendChild(b);
    b.addEventListener('click',function(){ b.disabled=true; b.textContent='Cargando…';
      llamar('get_values',{spreadsheetId:INPUT.spreadsheetId, range:'Cambios!A1:G'}).then(function(p){ HIST=((p&&p.values)||[]).slice(1).reverse().slice(0,25); dHist(); },function(e){ b.disabled=false; b.textContent='No se pudo cargar: '+(e.message||e); }); });
    return; }
  if(!HIST.length){ c.c.appendChild(el('div','ayuda','Todavía no hay cambios registrados.')); return; }
  HIST.forEach(function(r){ var x=resumenCambio(r), f=el('div','pl'), a=el('span',null,x.t); a.appendChild(el('small',null,x.f+(x.d?' · deshecho':''))); f.appendChild(a); if(x.d) a.style.textDecoration='line-through'; c.c.appendChild(f); });
}
