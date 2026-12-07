/* Ficha de un movimiento: monto, nota y categoría arriba; datos útiles; «Más detalles» plegado; acciones en el pie fijo. */
/* ---------- Ficha de un movimiento ---------- */
/* «Silla (cuota 2/3)» (o el formato antiguo «Silla(2/3) cuota programada») y «Licuadora (1/3 de $57.630)» */
function cuotaDe(n){ var c=/\(cuota (\d+)\/(\d+)\)/i.exec(n)||/\((\d+)\/(\d+)\)\s*cuota/i.exec(n); return c?'Cuota '+c[1]+' de '+c[2]:''; }
function divDe(n){ var d=/\((\d+)\/(\d+) de (\$\s?[\d.]+)\)/.exec(n); return d?'Parte '+d[1]+' de '+d[2]+' de una compra de '+ocTxt(d[3]):''; }
function ficha(o){
  var m=o.m, ext=(m.moneda||'CLP')!=='CLP', mt=montoTxt(o), tr=o.tipo==='T';
  var box=el('div','ficha'); box.setAttribute('role','dialog'); box.setAttribute('aria-modal','true'); box.setAttribute('aria-label','Ficha del movimiento');
  box.appendChild(el('div','asa'));
  /* Encabezado: monto grande (en otra moneda: «US$ 10,00 · $9.500»), título = nota, subtítulo = Cat · Sub o «Origen → Destino» */
  var fh=el('div','fh'), x=el('div','x');
  x.appendChild(el('div','fmon amt '+mt.c,(ext && !o.pend && m.importe)?enMon(Math.abs(m.importe),m.moneda)+' · '+mt.t:mt.t));
  x.appendChild(el('div','ftit',tituloNota(o)));
  var sb=lineaSub(o); if(sb) x.appendChild(el('div','fsub',sb));
  var et=el('div','fet'); etiquetas(et,o); if(et.firstChild) x.appendChild(et);
  var cerrar=el('button','btn','✕'); cerrar.setAttribute('aria-label','Cerrar'); cerrar.addEventListener('click',atras);
  fh.appendChild(x); fh.appendChild(cerrar); box.appendChild(fh);
  if((o.pendEst||o.rev) && m.id){ var bc=el('button','btn pri fconf','✓ Está bien, confirmar');
    bc.addEventListener('click',function(){ bc.disabled=true; bc.textContent='Confirmando…'; guardarMov('confirmar',{ids:[m.id]},titulo(o)+' confirmado').then(function(){ cerrarCapas(); aviso('Confirmado: '+titulo(o),true); },function(e){ bc.disabled=false; bc.textContent='✓ Está bien, confirmar'; aviso('No se pudo confirmar: '+(e.message||e),'error'); }); });
    box.appendChild(bc); }
  /* Datos útiles */
  function par(dl,k,v){ dl.appendChild(el('dt',null,k)); dl.appendChild(el('dd',v===''?'vac':null,v===''?'—':v)); }
  var dl=el('dl'), dt=new Date(o.fecha+'T12:00:00');
  par(dl,'Fecha',DIAS[dt.getDay()].replace(/^./,function(c){ return c.toUpperCase(); })+' '+dt.getDate()+' de '+MESES[dt.getMonth()].toLowerCase()+' de '+dt.getFullYear()+(m.hora?', '+m.hora:''));   /* hora: la del aviso del banco (PanelWeb manda «horas») */
  if(!tr) par(dl,'Cuenta',m.cuenta);
  fichaMesCont(dl,o);   /* «Cuenta en [nov] [dic] [ene]»: mes contable para Estadísticas y Plan (mes-contable.js) */
  if(m.desc && sinT(m.desc).trim()!==sinT(m.nota).trim()) par(dl,'Descripción del banco',ocTxt(m.desc));
  var cu=cuotaDe(m.nota), dv=divDe(m.nota); if(cu) par(dl,'Cuotas',cu); if(dv) par(dl,'División',dv);
  if(cbSoloApp(o)) par(dl,'Cartola','Solo en la app · no sale en la cartola');
  if(ext){
    var imp=Math.abs(m.importe||0);
    if(!m.importe) par(dl,'Tipo de cambio','Sin monto en '+m.moneda);
    else if(o.pend) par(dl,'Tipo de cambio',enMon(imp,m.moneda)+' · aún sin pesos');
    else { var tc=m.tc||Math.abs(m.clp)/imp; par(dl,'Tipo de cambio',enMon(imp,m.moneda)+' × '+cifra(tc)+' = '+pesos(Math.abs(m.clp))+' · '+(m.tc?'fijado':'estimado')); }
  }
  box.appendChild(dl);
  /* Más detalles (plegado): columnas crudas de la planilla */
  var md=el('details','fmd'); md.appendChild(el('summary',null,'Más detalles'));
  var dl2=el('dl');
  [['Fuente',10],['Mes',12],['ID',13],['Clave',14],['Importe',8],['Moneda',9],['Tipo de cambio',15],['Revisar',11]].forEach(function(c){
    var v=(m.raw&&m.raw[c[1]]!=null)?String(m.raw[c[1]]):''; if(PRIV&&v!=='') v=COLS_MONTO[c[0]]?OCU:ocTxt(v); par(dl2,c[0],v); });
  if(m.nfila) par(dl2,'Fila en la planilla',String(m.nfila));
  md.appendChild(dl2);
  /* «Hacer fijo»: abre «Nuevo fijo» lleno con este movimiento (se repite cada mes) */
  if(!tr && !o.pend && o.monto>0 && o.cat!=='Inversiones' && o.cat!=='Retiro desde Fintual'){
    var hf=el('button','btn fanc','Hacer fijo (se repite cada mes)'); hf.type='button';
    hf.addEventListener('click',function(){ abrirNuevoFijo({tipo:o.tipo==='I'?'Ingreso':'Gasto', nombre:o.nota||o.cat, cat:m.cat, sub:m.sub, monto:Math.abs(o.monto), dia:+o.fecha.slice(8), medio:m.cuenta, buscar:o.nota, desde:o.k}); });
    md.appendChild(hf);
  }
  box.appendChild(md);
  /* Parte de una compra dividida: lleva a la compra completa (sus partes y «Ajustar partes») */
  var G=compraDe(o);
  if(G){ var bg=el('button','btn fanc','🧾 Parte de una compra de '+pesos(Math.abs(cpTotal(G)))+' · ver la compra'); bg.addEventListener('click',function(){ shCompra(G); }); box.appendChild(bg); }
  /* Me deben, por cobro: «Pagué por otros» y «Dividir» abren el mismo panel de partes (partes.js) */
  if(cbPuedeCobro(o) && !cbM().cobros.some(function(c){ return cbBase(c.mov)===cbBase(m.id); })){ var bo=el('button','btn fanc','🤝 Pagué por otros'); bo.addEventListener('click',function(){ nuevoCobro(o); }); box.appendChild(bo); }
  /* Pago de un cobro: «Paga parte de…» lleva a la compra; un ingreso o reembolso que aún no lo es: «Es pago de un cobro» (un solo panel) */
  cbPagaParte(o).forEach(function(x){ var b=el('button','btn fanc',x.t+' ›'); b.addEventListener('click',x.ir); box.appendChild(b); });
  if(cbPuedePago(o) && cbAbiertas().length){ var bp=el('button','btn fanc','🤝 Es pago de un cobro'); bp.addEventListener('click',function(){ cbPagoAbrir({o:o}); }); box.appendChild(bp); }
  /* Dividir: solo gastos o ingresos en pesos con monto; si no se puede, se dice por qué. Si ya es parte de una compra: sus partes */
  var div=G?function(){ shCompra(G); }:(m.tipoRaw!=='T' && !ext && m.clp>0)?function(){ abrirPartes({o:o, puerta:'cats'}); }:null;
  if(!div) box.appendChild(el('div','pie2',m.tipoRaw==='T'?'Los traspasos no se dividen.':ext?'Los movimientos en otra moneda no se dividen.':m.clp<0?'Un reembolso no se divide.':'Un movimiento sin monto no se divide.'));
  /* Borrar: en su propia fila, con estilo de peligro, lejos del pulgar */
  var ab=el('div','acc-borrar'), bb=el('button','btn peligro-borde','Borrar'); bb.addEventListener('click',function(){ borrarMov(o); }); ab.appendChild(bb); box.appendChild(ab);
  /* Editar · Dividir · Copiar en el pie fijo (al alcance del pulgar) */
  var acc=el('div','acc');
  [['Editar',function(){ abrirMov(o,'editar'); }],[G?'Partes':'Dividir',div],['Copiar',function(){ abrirMov(o,'copiar'); }]].forEach(function(y){
    var b=el('button','btn',y[0]); b.disabled=!y[1]; if(y[1]) b.addEventListener('click',y[1]); acc.appendChild(b); });
  box.appendChild(acc); fijarPie(acc);
  capaAbrir(box);
  cerrar.focus();
}
