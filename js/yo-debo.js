/* «Yo debo» (Pendientes › Yo debo): lo que debes pagar y aún no pagas (recordatorios).
   Se guarda en la hoja «Cobros» con Tipo «debo», sin columnas nuevas: Cobro = qué es · Persona = a quién · Monto · Fecha (opcional) ·
   Mov = el pago enlazado (vacío = pendiente; «-» = pagado sin movimiento) · Nota. El ID lleva la fecha en que se anotó (dAAAAMMDD…).
   - Plan (plan-calculo.js): lo pendiente descuenta en el Plan de su mes como un gasto planeado: el mes de su fecha, o el actual si no
     tiene fecha o ya pasó (se sigue debiendo). Al enlazar el pago sale de la lista y del Plan (el pago ya cuenta como movimiento).
   - Pago: «¿Es este el pago?» propone un movimiento que calza (monto ±2 % o el nombre de la persona) y «Enlazar pago» abre el buscador.
   - Bot (bot/src/Estados.js, avisarYoDebo_): el día de su fecha manda un Telegram. */
var YD_PAGADO_SIN='-';
function ydLista(){
  return cbFilas().filter(function(r){ return r.Tipo==='debo'; }).map(function(r){
    var c=/^d(\d{4})(\d{2})(\d{2})/.exec(r.ID);
    return {id:r.ID, n:r.Cobro||'Sin nombre', p:r.Persona||'', monto:num(r.Monto)||0, f:fecha(r.Fecha)||'', mov:r.Mov||'', nota:r.Nota||'', row:r,
      desde:c?c[1]+'-'+c[2]+'-'+c[3]:''};
  });
}
function ydPend(){ return ydLista().filter(function(x){ return !x.mov; }).sort(function(a,b){ return (a.f||'9999')<(b.f||'9999')?-1:(a.f||'9999')>(b.f||'9999')?1:a.n.localeCompare(b.n); }); }
/* Mes del Plan en que descuenta: el de su fecha; si no tiene o ya pasó, el actual */
function ydMes(x){ var m=x.f?x.f.slice(0,7):''; return (!m || m<KHOY)?KHOY:m; }
function ydDelMes(M){ return ydPend().filter(function(x){ return ydMes(x)===M; }); }
function ydVence(x){
  if(!x.f) return 'sin fecha';
  if(x.f===FHOY) return 'vence hoy';
  var d=Math.round((new Date(x.f+'T12:00:00')-new Date(FHOY+'T12:00:00'))/864e5);
  return d<0?'venció el '+fechaCorta(x.f)+(d<-1?' ('+(-d)+' días)':''):d===1?'vence mañana':'vence el '+fechaCorta(x.f);
}
/* ¿Qué movimiento parece su pago? Sale plata (gasto o traspaso) desde que se anotó, no enlazado a otro «Yo debo»; primero monto y nombre */
function ydSugerido(x){
  var usados={}; ydLista().forEach(function(y){ if(y.mov) usados[y.mov]=1; });
  var desde=x.desde||sumarMeses(KHOY,-2)+'-01', nom=cbNorm(x.p).split(' ').filter(function(w){ return w.length>=3; });
  var L=ALL.filter(function(o){ return o.fecha>=desde && o.fecha<=FHOY && !o.pend && o.monto>0 && (o.tipo==='G'||o.tipo==='T') && !usados[o.m.id]; });
  function nombre(o){ var t=' '+cbNorm(o.m.nota+' '+o.m.desc+' '+(o.destino||''))+' '; return nom.length && nom.some(function(w){ return t.indexOf(' '+w+' ')>=0; }); }
  function monto(o,p){ return x.monto && Math.abs(o.monto-x.monto)<=x.monto*p; }
  return L.filter(function(o){ return monto(o,0.02) && nombre(o); })[0] || L.filter(function(o){ return monto(o,0.005); })[0]
    || L.filter(function(o){ return nombre(o) && monto(o,0.3); })[0] || null;
}

/* ---------- vista ---------- */
function dYoDebo(){
  var host=$('ydHost'); host.innerHTML=''; if(CB.tab!=='debo') return;
  var P=ydPend(), tot=P.reduce(function(s,x){ return s+x.monto; },0);
  if(!P.length) host.appendChild(vacio('No tienes nada anotado por pagar. Anota aquí lo que debes (a quién, cuánto y, si quieres, para cuándo) y te lo recuerdo.','+ Yo debo',function(){ ydForm(null); }));
  else {
    host.appendChild(el('p','yd-res','Debes '+pesos(tot)+' en '+P.length+' pendiente'+(P.length>1?'s':'')+'.'));
    var c=el('div','lcard'); P.forEach(function(x){ c.appendChild(ydFila(x)); }); host.appendChild(c);
    host.appendChild(el('div','ayuda','Cuentan en el Plan de su mes (sin fecha o vencidos, en el actual). Con fecha, el bot te avisa ese día por Telegram.'));
  }
  var pag=ydLista().filter(function(x){ return x.mov; }).reverse().slice(0,15);
  if(pag.length){
    var d=plegable(host,'Pagados ('+pag.length+')','yd-pag'), c2=el('div','lcard'); d.appendChild(c2);
    pag.forEach(function(x){ c2.appendChild(ydFila(x)); });
  }
}
function ydFila(x){
  var r=el('div','pl rowc'), a=el('span',null,x.n), venc=!x.mov && x.f && x.f<FHOY, sg=!x.mov && ydSugerido(x);
  r.tabIndex=0; r.setAttribute('role','button');
  var s=el('small',venc?'yd-venc':null,(x.p?'a '+x.p+' · ':'')+(x.mov?(x.mov===YD_PAGADO_SIN?'pagado':'pagado ✓'):ydVence(x))); a.appendChild(s);
  if(sg) a.appendChild(el('small','parec','¿Ya lo pagaste? '+fechaCorta(sg.fecha)+' · '+pesos(sg.monto)+' ›'));
  r.appendChild(a); r.appendChild(el('span','n'+(x.mov?' dim':''),pesos(x.monto)));
  r.addEventListener('click',function(){ ydFicha(x); });
  r.addEventListener('keydown',function(e){ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); ydFicha(x); } });
  return r;
}
function ydFicha(x){
  var box=hojaBase(x.n,(x.p?'a '+x.p+' · ':'')+(x.mov?'pagado':ydVence(x)));
  box.appendChild(el('div','fmon amt g',pesos(x.monto)));
  if(x.nota) box.appendChild(el('p','yd-nota',x.nota));
  var mv=x.mov && x.mov!==YD_PAGADO_SIN ? cbMovId(x.mov) : null;
  if(x.mov){
    box.appendChild(el('div','ffec',x.mov===YD_PAGADO_SIN?'Marcado como pagado, sin movimiento enlazado.':(mv?'Pagado con:':'Pagado (su movimiento ya no está en la planilla).')));
    if(mv) box.appendChild(fila(mv,{clic:function(){ ficha(mv); }}));
    botones(box,[['Desenlazar (vuelve a pendiente)',function(){ ydGuardar([cbFilaRow(x.row,{Mov:''})],'«'+x.n+'» vuelve a pendiente'); }]]);
  } else {
    var sg=ydSugerido(x);
    if(sg){
      var q=el('div','yd-sug'); q.appendChild(el('div','ftit','¿Es este el pago?')); q.appendChild(fila(sg,{clic:function(){ ficha(sg); }}));
      var b=el('button','btn pri','Sí, es este: enlazar'); b.type='button'; b.addEventListener('click',function(){ ydEnlazar(x,sg); }); q.appendChild(b); box.appendChild(q);
    }
    botones(box,[['Enlazar pago',function(){ ydElegirPago(x); }],['Editar',function(){ ydForm(x); }]]);
    botones(box,[['Ya lo pagué (sin movimiento)',function(){ ydGuardar([cbFilaRow(x.row,{Mov:YD_PAGADO_SIN})],'«'+x.n+'» pagado'); }]]);
  }
  var bb=el('div','acc-borrar'), bo=el('button','btn peligro-borde','Borrar'); bo.type='button'; bb.appendChild(bo); box.appendChild(bb);
  bo.addEventListener('click',function(){ ydLote([pAuxBorrar([x.id])],'Borrado: «'+x.n+'»'); });
}
function ydEnlazar(x,o){ ydGuardar([cbFilaRow(x.row,{Mov:o.m.id})],'«'+x.n+'» pagado: enlazado a '+fechaCorta(o.fecha)+' · '+pesos(o.monto)); }
function ydElegirPago(x){
  var box=hojaBase('¿Con qué movimiento lo pagaste?',x.n+(x.p?' · a '+x.p:'')+' · '+pesos(x.monto));
  var usados={}; ydLista().forEach(function(y){ if(y.mov && y.id!==x.id) usados[y.mov]=1; });
  buscadorMov(box,{filtro:function(o){ return !o.pend && !usados[o.m.id]; }, texto:'', onPick:function(o){ ydEnlazar(x,o); }});
}
function ydGuardar(filas,desc){ return ydLote([pAux(filas)],desc); }
function ydLote(pasos,desc){ return cbLote(pasos,desc).catch(function(){}); }

/* ---------- formulario: nuevo / editar ---------- */
function ydForm(x){
  var box=hojaBase(x?'Editar «Yo debo»':'Yo debo','Lo que debes pagar y aún no pagas');
  function campo(etq,tipo,val,ph){
    var w=el('label','cb-fld'); w.appendChild(el('span',null,etq)); var i=document.createElement('input'); i.type=tipo; i.autocomplete='off';
    if(val!=null) i.value=val; if(ph) i.placeholder=ph; w.appendChild(i); box.appendChild(w); return i;
  }
  var iq=campo('Qué es','text',x?x.n:'','Ej.: Mi parte del asado');
  var ip=campo('A quién','text',x?x.p:'','Nombre'); var dl=document.createElement('datalist'); dl.id='ydPers';
  (typeof cbPersLista==='function'?cbPersLista():[]).forEach(function(p){ dl.appendChild(new Option(p.n)); }); box.appendChild(dl); ip.setAttribute('list','ydPers');
  var im=campo('Monto','number',x?Math.round(x.monto):'','$'); im.inputMode='numeric';
  var iff=campo('Para cuándo (opcional)','date',x?x.f:''); box.appendChild(el('div','ayuda','Con fecha, el bot te avisa ese día por Telegram y cuenta en el Plan de ese mes.'));
  var inn=campo('Nota (opcional)','text',x?x.nota:'');
  var acc=el('div','acc'); acc.style.gridTemplateColumns='1fr 2fr';
  var bc=el('button','btn','Cancelar'), bg=el('button','btn pri','Guardar'); bc.type=bg.type='button'; acc.appendChild(bc); acc.appendChild(bg); box.appendChild(acc); fijarPie(acc);
  bc.addEventListener('click',atras);
  bg.addEventListener('click',function(){
    var q=iq.value.trim(), m=Math.round(+String(im.value).replace(/[^\d.-]/g,'')||0);
    if(!q) return errorCampo(iq,'Escribe qué es.');
    if(!(m>0)) return errorCampo(im,'Pon el monto (mayor que 0).');
    var cam={Tipo:'debo', Cobro:q, Persona:cbLimpio?cbLimpio(ip.value):ip.value.trim(), Monto:m, Fecha:iff.value||'', Nota:inn.value.trim()};
    var row=x?cbFilaRow(x.row,cam):cbFilaRow({ID:'d'+FHOY.replace(/-/g,'')+cbId('').slice(0,6)},cam);
    bg.disabled=true; bg.textContent='Guardando…';
    cbLote([pAux([row])],(x?'Editado':'Anotado')+': «'+q+'» '+pesos(m)).catch(function(e){ bg.disabled=false; bg.textContent='Guardar'; });
  });
  setTimeout(function(){ if(!x) iq.focus(); },60);
}
function irYoDebo(){ navSaltar('pen',function(){ CB.tab='debo'; CB.v='lista'; CB.sel=null; }); }
