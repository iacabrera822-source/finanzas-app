/* Rango de Estadísticas y dibujar(): decide qué vista pintar según la pestaña. */
/* ---------- Rango de Estadísticas ---------- */
function mesesEntre(a,b){ var r=[], y=+a.slice(0,4), m=+a.slice(5,7); while(true){ var k=y+'-'+('0'+m).slice(-2); if(k>b) break; r.push(k); m++; if(m>12){m=1;y++;} if(r.length>600) break; } return r; }
function sumarMeses(k,n){ var y=+k.slice(0,4), m=+k.slice(5,7)+n; while(m<1){m+=12;y--;} while(m>12){m-=12;y++;} return y+'-'+('0'+m).slice(-2); }
/* Estadísticas solo cuenta lo ya ocurrido (hasta hoy): las cuotas futuras van en «Compromisos futuros». */
function limites(){ var md=mesesData(), mx=md[md.length-1]||KHOY; return {min:md[0]||KHOY, max:mx>KHOY?KHOY:mx}; }
function estMeses(){
  var L=limites(), a=E.anc||KHOY;
  if(E.modo==='mes') return [a];
  if(E.modo==='anio') return mesesEntre(a.slice(0,4)+'-01',a.slice(0,4)+'-12');
  if(E.modo==='6') return mesesEntre(sumarMeses(a,-5),a);
  if(E.modo==='12') return mesesEntre(sumarMeses(a,-11),a);
  if(E.modo==='todo') return mesesEntre(L.min,L.max);
  var d=E.desde||sumarMeses(KHOY,-11), h=E.hasta||KHOY; if(d>h){ var x=d; d=h; h=x; }
  return mesesEntre(d,h);
}
function estTitulo(ms){
  if(E.modo==='mes') return nombre(E.anc);
  if(E.modo==='anio') return 'Año '+E.anc.slice(0,4);
  var t=mesC(ms[0])+' – '+mesC(ms[ms.length-1]);
  return E.modo==='todo'?'Todo · '+t:t;
}
function estPuedeMover(d){
  if(E.modo==='todo'||E.modo==='rango') return false;
  var L=limites();
  if(E.modo==='anio'){ var y=+E.anc.slice(0,4)+d; return y>=+L.min.slice(0,4) && y<=+L.max.slice(0,4); }
  var k=sumarMeses(E.anc,d); return k>=L.min && k<=L.max;
}
function estMover(d){
  if(!estPuedeMover(d)) return;
  if(E.modo==='anio'){ var L=limites(), k=sumarMeses(E.anc,12*d); if(k<L.min) k=L.min; if(k>L.max) k=L.max; E.anc=k; }
  else E.anc=sumarMeses(E.anc,d);
}
function pintarRango(){
  Array.prototype.forEach.call($('eSeg').children,function(b){ b.setAttribute('aria-pressed',b.dataset.m===E.modo); });
  var box=$('eElegir'); box.hidden=E.modo!=='rango'; box.innerHTML='';
  if(E.modo!=='rango') return;
  var ops=mesesData().filter(function(k){ return k<=KHOY; });
  box.appendChild(el('span',null,'Desde'));
  box.appendChild(selMes(ops,E.desde||sumarMeses(KHOY,-11),function(v){E.desde=v;dibujar();}));
  box.appendChild(el('span',null,'hasta'));
  box.appendChild(selMes(ops,E.hasta||KHOY,function(v){E.hasta=v;dibujar();}));
}

/* ---------- Dibujo general ---------- */
function ajustarClave(){ var ks=claves(); if(ks.indexOf(clave)<0) clave=ks.filter(function(k){return k<=KHOY;})[0]||ks[0]; }
/* Flechas de mes con el nombre del mes al que llevan («‹ oct» / «dic ›»): no se confunden con «‹ Volver» */
function etqMes(k,ref){ return MESC[+k.slice(5,7)-1]+(ref && k.slice(0,4)!==ref.slice(0,4)?' '+k.slice(2,4):''); }
function flechasMes(a,b){ $('prev').textContent='‹'+(a?' '+a:''); $('next').textContent=(b?b+' ':'')+'›'; $('prev').setAttribute('aria-label','Anterior'+(a?': '+a:'')); $('next').setAttribute('aria-label','Siguiente'+(b?': '+b:'')); }
function busquedaGlobal(){ return vista==='det' && $('q').value.trim()!=='' && $('glob').checked; }

function dibujar(){
  if(!listo) return;
  ajustarClave(); var ks=claves();
  document.querySelectorAll('#bnav button').forEach(function(b){ if(b.dataset.v===vista) b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current'); });
  VISTAS.forEach(function(v){ $('v'+v).hidden=vista!==v; });
  var glob=busquedaGlobal();
  $('navbar').hidden=!(vista==='det'&&!glob || vista==='est');
  $('filtros').hidden=vista!=='det';
  $('fab').classList.toggle('on',vista==='det'||vista==='pen');
  var nf=(tipoDet!=='todo'?1:0)+($('cta').value?1:0)+($('fte').value?1:0)+($('fcat').value?1:0)+($('vtr').checked?0:1); $('fBtn').textContent=nf?'Filtros ('+nf+')':'Filtros'; $('fBtn').classList.toggle('act',!!nf);
  $('estRango').hidden=vista!=='est'; $('foot').hidden=vista!=='det';
  $('lglob').hidden=!(vista==='det' && $('q').value.trim()!=='');
  try{ history.replaceState(history.state,'','#'+vista+'/'+clave); }catch(e){}
  var t=$('titulo');
  if(vista==='est'){
    pintarRango(); var ms=estMeses();
    t.textContent=estTitulo(ms); t.className=E.modo==='mes'?'cap':'';
    $('prev').disabled=!estPuedeMover(-1); $('next').disabled=!estPuedeMover(1);
    if(E.modo==='anio') flechasMes(String(+E.anc.slice(0,4)-1),String(+E.anc.slice(0,4)+1)); else flechasMes(etqMes(sumarMeses(E.anc,-1),E.anc),etqMes(sumarMeses(E.anc,1),E.anc));
    $('prev').style.visibility=$('next').style.visibility=(E.modo==='todo'||E.modo==='rango')?'hidden':'';
  } else {
    t.textContent=nombre(clave); t.className='cap';
    $('prev').style.visibility=$('next').style.visibility='';
    var i=ks.indexOf(clave); $('prev').disabled=(i>=ks.length-1); $('next').disabled=(i<=0);
    flechasMes(ks[i+1]?etqMes(ks[i+1],clave):'',i>0?etqMes(ks[i-1],clave):'');
  }
  if(vista==='det') dDetalle(); else if(vista==='est') dEstad(); else if(vista==='cue') dCuentas(); else if(vista==='pen') dPend(); else if(vista==='pre') dPre();
  pintarVolver();
}

function totales(lst){ var t={I:0,G:0,T:0,pend:0}; lst.forEach(function(o){ if(o.pend){ if(o.tipo!=='T') t.pend++; return; } t[o.tipo]+=o.monto; }); return t; }

/* Lista de movimientos agrupados por día.
   conAnio: muestra el año en el encabezado. opt.fila: cómo dibujar cada fila. opt.totDia: totales del día. */
var LIM=60;
function totDiaStd(l){
  var g=0, ii=0, r=[];
  l.forEach(function(o){ if(o.pend) return; if(o.tipo==='G') g+=o.monto; else if(o.tipo==='I') ii+=o.monto; });
  if(ii) r.push(['i','Ingresos '+pesos(ii)]);
  if(g) r.push(['g','Gastos '+pesos(g)]);  /* día con solo traspasos o filas sin monto: sin «Gastos $0» */
  return r;
}
function pintarDias(host,lst,conAnio,limite,opt){
  opt=opt||{}; var mkFila=opt.fila||fila, mkTot=opt.totDia||totDiaStd;
  host.innerHTML='';
  if(!lst.length){ host.appendChild(opt.vacio?opt.vacio():vacio('No hay movimientos.')); return; }
  var dias={}, orden=[];
  lst.forEach(function(o){ if(!dias[o.fecha]){ dias[o.fecha]=[]; orden.push(o.fecha); } dias[o.fecha].push(o); });
  orden.sort().reverse();
  var mostrar=limite?orden.slice(0,limite):orden;
  mostrar.forEach(function(f){
    var l=dias[f];
    var dt=new Date(f+'T12:00:00'), box=el('article','day'), h=el('h3');
    h.appendChild(el('span',null,dt.getDate()+' de '+MESES[dt.getMonth()]+(conAnio?' '+dt.getFullYear():'')+' · '+DIAS[dt.getDay()]));
    var tt=el('span','tot'); mkTot(l).forEach(function(x){ tt.appendChild(el('span',x[0],x[1])); });
    h.appendChild(tt); box.appendChild(h);
    l.forEach(function(o){ box.appendChild(mkFila(o)); });
    host.appendChild(box);
  });
  if(limite && orden.length>limite){
    var b=el('button','btn mas','Ver '+Math.min(LIM,orden.length-limite)+' días más ('+(orden.length-limite)+' restantes)');
    b.addEventListener('click',function(){ pintarDias(host,lst,conAnio,limite+LIM,opt); });
    host.appendChild(b);
  }
}
function tocable(r,o){
  r.classList.add('rowc'); r.tabIndex=0; r.setAttribute('role','button');
  r.addEventListener('click',function(){ ficha(o); });
  r.addEventListener('keydown',function(e){ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); ficha(o); } });
  return r;
}
function chips(s,o,conCuenta){
  if(conCuenta) s.appendChild(el('span','chip',o.cuenta));
  if(o.pendEst) s.appendChild(el('span','chip rev','Pendiente'));
  if(o.rev) s.appendChild(el('span','chip rev','Revisar'));
  if(o.nota) s.appendChild(document.createTextNode(ocTxt(o.nota)));
}
function titulo(o){ return o.tipo==='T'?('Traspaso: '+o.origen+' → '+o.destino):(o.cat+(o.sub?' · '+o.sub:'')); }
function montoTxt(o){
  if(o.pend) return o.m.importe?{t:simb(o.m.moneda)+cifra(Math.abs(o.m.importe)), c:'t'}:{t:'Sin monto', c:'sm'};
  if(o.tipo==='G') return {t:(o.monto<0?'+':'-')+pesos(Math.abs(o.monto)), c:o.monto<0?'neg':'g'};
  if(o.tipo==='I') return {t:(o.monto<0?'-':'+')+pesos(Math.abs(o.monto)), c:'i'};
  return {t:pesos(Math.abs(o.monto)), c:'t'};
}
function fila(o){
  var r=el('div','row'+(o.tipo==='T'?' tr':'')), t=el('div','t');
  t.appendChild(el('b',null,titulo(o)));
  var s=el('div','sub'); chips(s,o,o.tipo!=='T'); t.appendChild(s); r.appendChild(t);
  var mt=montoTxt(o); r.appendChild(el('div','amt '+mt.c,mt.t));
  return tocable(r,o);
}
