/* Ficha de un movimiento (ventana con todas sus columnas y acciones). */
/* ---------- Ficha de un movimiento ---------- */
var antesFicha=null;
function ficha(o){
  var m=o.m, f=$('fondo'); f.innerHTML=''; antesFicha=document.activeElement;
  var box=el('div','ficha'); box.setAttribute('role','dialog'); box.setAttribute('aria-modal','true'); box.setAttribute('aria-label','Ficha del movimiento');
  box.appendChild(el('div','asa'));
  var fh=el('div','fh'), x=el('div','x'), mt=montoTxt(o);
  var mo=el('div','fmon amt '+mt.c,mt.t); x.appendChild(mo);
  x.appendChild(el('div','ftit',titulo(o)));
  var dt=new Date(o.fecha+'T12:00:00');
  x.appendChild(el('div','ffec',DIAS[dt.getDay()]+' '+dt.getDate()+' de '+MESES[dt.getMonth()]+' de '+dt.getFullYear()+(m.nfila?' · fila '+m.nfila+' de la planilla':'')));
  var cerrar=el('button','btn','✕'); cerrar.setAttribute('aria-label','Cerrar'); cerrar.addEventListener('click',cerrarFicha);
  fh.appendChild(x); fh.appendChild(cerrar); box.appendChild(fh);
  var dl=el('dl');
  COLS.forEach(function(c,i){ var v=(m.raw&&m.raw[i]!=null)?String(m.raw[i]):''; if(PRIV&&v!=='') v=COLS_MONTO[c]?OCU:ocTxt(v); dl.appendChild(el('dt',null,c)); dl.appendChild(el('dd',v===''?'vac':null,v===''?'—':v)); });
  box.appendChild(dl);
  var acc=el('div','acc'), puede=true;
  [['Editar',function(){ abrirMov(o,'editar'); }],['Dividir',(o.m.tipoRaw!=='T' && (o.m.moneda||'CLP')==='CLP' && o.m.clp)?function(){ abrirDividir(o); }:null],['Copiar',function(){ abrirMov(o,'copiar'); }]].forEach(function(x){
    var b=el('button','btn',x[0]); b.disabled=!puede||!x[1]; if(x[1]) b.addEventListener('click',x[1]); acc.appendChild(b); });
  box.appendChild(acc);
  /* Borrar: última acción, en su propia fila y con estilo de peligro (borde/texto) para no tocarlo por error */
  var ab=el('div','acc-borrar'), bb=el('button','btn peligro-borde','Borrar'); bb.disabled=!puede; bb.addEventListener('click',function(){ borrarMov(o); }); ab.appendChild(bb);
  if(cbPuedeCobro(o) && !cbM().cobros.some(function(c){ return cbBase(c.mov)===cbBase(m.id); })){ var bo=el('button','btn','🤝 Pagué por otros'); bo.style.cssText='width:100%;margin:8px 0 0;padding:10px'; bo.addEventListener('click',function(){ nuevoCobro(o); }); box.appendChild(bo); }
  if(m.tipoRaw==='I' && m.id && o.monto>0 && !cbM().usados[m.id] && cbAbiertas().length){ var bp=el('button','btn','🤝 Es pago de un cobro'); bp.style.cssText='width:100%;margin:8px 0 0;padding:10px'; bp.addEventListener('click',function(){ shCbElegir(m.id); }); box.appendChild(bp); }
  if(puede && (o.pendEst||o.rev) && m.id){ var bc=el('button','btn pri','✓ Está bien, confirmar'); bc.style.cssText='width:100%;margin:10px 0 0;padding:11px;font-size:15px';
    bc.addEventListener('click',function(){ bc.disabled=true; bc.textContent='Confirmando…'; guardarMov('confirmar',{ids:[m.id]},titulo(o)+' confirmado').then(function(){ cerrarFicha(); aviso('Confirmado: '+titulo(o),true); },function(e){ bc.disabled=false; bc.textContent='✓ Está bien, confirmar'; aviso('No se pudo confirmar: '+(e.message||e),'error'); }); });
    box.insertBefore(bc,dl); }
  box.appendChild(el('div','pie2',puede?((o.m.tipoRaw==='T'||(o.m.moneda||'CLP')!=='CLP')?'Los traspasos y los movimientos en otra moneda no se dividen.':'Dividir separa este cobro en varias categorías; la suma debe dar el total.'):'Editar, copiar y borrar movimientos se hace desde la app (el ícono en tu celular).'));
  box.appendChild(ab);
  f.appendChild(box); f.hidden=false; document.body.style.overflow='hidden';
  cerrar.focus();
}
function cerrarFicha(){ var f=$('fondo'); f.hidden=true; f.innerHTML=''; document.body.style.overflow=''; if(antesFicha&&antesFicha.focus) try{antesFicha.focus();}catch(e){} }
$('fondo').addEventListener('click',function(e){ if(e.target===this) cerrarFicha(); });
document.addEventListener('keydown',function(e){ if(e.key==='Escape' && !$('fondo').hidden) cerrarFicha(); });
