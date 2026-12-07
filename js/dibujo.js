/* Rango de Estadísticas y dibujar(): decide qué vista pintar según la pestaña. */
/* ---------- Rango de Estadísticas ---------- */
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
function etqMes(k,ref){ return MESC[+k.slice(5,7)-1]+(ref && k.slice(0,4)!==ref.slice(0,4)?' ’'+k.slice(2,4):''); }   /* «ene ’27»: no se lee como fecha */
/* Flechas simples pegadas al mes («‹ oct 2026 ›», Ignacio 7-dic-2026): la etiqueta para lectores dice a qué período llevan */
function flechasMes(a,b){ $('prev').setAttribute('aria-label','Anterior'+(a?': '+a:'')); $('next').setAttribute('aria-label','Siguiente'+(b?': '+b:'')); }
/* ---------- La barra de mes: una sola, en el encabezado (regla 6 del plan UX) ----------
   Cada vista con período la pide al dibujarse con barraMes({t, sub, cap, a, b, pv, nx, mover}): t título; sub línea chica bajo
   él; cap: título con mayúscula inicial (nombre de mes); a/b: a qué período llevan las flechas; pv/nx: si hay anterior/siguiente;
   mover(d): pasa al anterior (-1) o al siguiente (1). fijo:true = sin flechas ni deslizar. La usan Movimientos, Estadísticas,
   Plan y el detalle de cuenta (mensual, anual y ciclo de tarjeta). Se cambia con las flechas o deslizando (navegacion.js).
   Va en la misma fila que el punto de estado, los íconos, el ⚠ y el ojo: un mes se muestra corto, «oct 2026». */
var BM=null;
function barraMes(op){ BM=op; }
function pintarBarraMes(){
  var nb=$('navbar'), t=$('titulo'); nb.classList.toggle('sinmes',!BM); t.removeAttribute('aria-label');
  if(!BM){ t.textContent=NOMV[vista]; t.className=''; $('tSub').hidden=true; return; }   /* sin período: el nombre de la pestaña */
  var m=/^(\S+) (\d{4})$/.exec(BM.t), i=m?MESES.indexOf(m[1]):-1;
  t.textContent=i>=0?MESC[i]+' '+m[2]:BM.t; t.className=i>=0?'':(BM.cap?'cap':'');
  if(i>=0) t.setAttribute('aria-label',BM.t);
  $('tSub').textContent=BM.sub||''; $('tSub').hidden=!BM.sub;
  $('prev').style.visibility=$('next').style.visibility=BM.fijo?'hidden':'';
  $('prev').disabled=!BM.pv; $('next').disabled=!BM.nx;
  flechasMes(BM.pv?BM.a:'',BM.nx?BM.b:'');
}
/* El punto de estado, el ⚠ y el ojo van en la fila del mes; en una sub-pantalla sin período (p. ej. Pendientes › Me deben),
   en la barra «‹ Volver», para no gastar una fila solo en ellos. */
function pintarCabecera(){
  var vb=$('vbar'), nb=$('navbar'), enV=!BM && !vb.hidden, dst=enV?vb:nb;
  nb.hidden=enV;
  if($('eDotB').parentNode!==dst) dst.insertBefore($('eDotB'),dst.firstChild);
  if($('hDer').parentNode!==dst) dst.appendChild($('hDer'));
  pintarAvisos();
}
/* ---------- Avisos (⚠ del encabezado) ----------
   Lo que antes eran franjas amarillas arriba de la lista: cada vista los anota al dibujarse con avisoTop(t, p, acc) y el ⚠ con
   número aparece solo si hay alguno; tocarlo abre un panel con cada aviso y su acción. */
var AVISOS=[];
function avisoTop(t,p,acc){ AVISOS.push({t:t, p:p||'', acc:acc||null}); }
function pintarAvisos(){
  var b=$('bAv'), n=AVISOS.length; b.hidden=!n; $('avNum').textContent=n;
  b.setAttribute('aria-label',n?(n===1?'1 aviso':n+' avisos'):'Avisos');
}
function abrirAvisos(){
  if(!AVISOS.length) return;
  var box=hojaBase(AVISOS.length===1?'Aviso':'Avisos',vista==='det'?'No suman a los totales hasta que los arregles':'');
  AVISOS.forEach(function(a){
    var it=el('div','avitem'); it.appendChild(el('b',null,a.t)); if(a.p) it.appendChild(el('p',null,a.p));
    if(a.acc){ var bt=el('button','btn',a.acc.t); bt.type='button'; bt.addEventListener('click',function(){ cerrarCapas(); a.acc.fn(); }); it.appendChild(bt); }
    box.appendChild(it);
  });
}
function mesIr(d){ if(!BM || BM.fijo || !(d<0?BM.pv:BM.nx)) return false; BM.mover(d); diaSel=null; dibujar(); window.scrollTo(0,0); return true; }
function busquedaGlobal(){ return vista==='det' && $('q').value.trim()!=='' && $('glob').checked; }

function dibujar(){
  if(!listo) return;
  ajustarClave(); var ks=claves();
  document.querySelectorAll('#bnav button').forEach(function(b){ if(b.dataset.v===vista) b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current'); });
  VISTAS.forEach(function(v){ $('v'+v).hidden=vista!==v; });
  var glob=busquedaGlobal(), det=vista==='det';
  BM=null; AVISOS=[]; if($('avisos').dataset.extra) avisoTop($('avisos').dataset.extra);
  /* 🔍 despliega buscador y filtros; 📅 alterna lista/calendario. Solo en Movimientos. */
  $('filtros').hidden=!det || !buscaAb;
  $('bBus').hidden=!det; $('bCal').hidden=!det || glob; $('bFil').hidden=!det;
  var nf=filActivo(); $('bFil').classList.toggle('punto',nf); $('bFil').setAttribute('aria-label',nf?'Filtrar (hay un filtro puesto)':'Filtrar');
  $('bBus').setAttribute('aria-expanded',buscaAb); $('bBus').classList.toggle('punto',!buscaAb && !!$('q').value.trim());
  $('bBus').setAttribute('aria-label',buscaAb?'Cerrar buscador':'Buscar'+($('q').value.trim()?' (hay una búsqueda puesta)':''));
  $('bCal').setAttribute('aria-pressed',vistaDet==='cal'); $('bCal').setAttribute('aria-label',vistaDet==='cal'?'Ver como lista':'Ver calendario');
  $('estRango').hidden=vista!=='est'; $('foot').hidden=vista!=='det';
  $('lglob').hidden=!(vista==='det' && $('q').value.trim()!=='');
  try{ history.replaceState(history.state,'','#'+vista+'/'+clave); }catch(e){}
  if(vista==='est'){
    pintarRango(); var an=E.modo==='anio', y=+E.anc.slice(0,4);
    barraMes({t:estTitulo(estMeses()), cap:E.modo==='mes', fijo:E.modo==='todo'||E.modo==='rango', pv:estPuedeMover(-1), nx:estPuedeMover(1),
      a:an?String(y-1):etqMes(sumarMeses(E.anc,-1),E.anc), b:an?String(y+1):etqMes(sumarMeses(E.anc,1),E.anc), mover:estMover});
  } else if(det && glob) barraMes({t:'Todos los meses', fijo:true});
  else if(det){
    var i=ks.indexOf(clave);
    barraMes({t:nombre(clave), cap:true, pv:i<ks.length-1, nx:i>0, a:ks[i+1]?etqMes(ks[i+1],clave):'', b:i>0?etqMes(ks[i-1],clave):'',
      mover:function(d){ var k=claves(), j=k.indexOf(clave)-d; if(j>=0 && j<k.length) clave=k[j]; }});
  }
  if(vista==='det') dDetalle(); else if(vista==='est') dEstad(); else if(vista==='cue') dCuentas(); else if(vista==='pen') dPend(); else if(vista==='pre') dPre();
  pintarBarraMes(); pintarFab(); pintarVolver(); pintarChatB();
}

/* El «+» (regla 1 del plan UX): siempre en el mismo lugar, solo donde agregar es natural: Movimientos, dentro de una cuenta
   (con esa cuenta), Me deben («+ Cobro») y Plan › Topes/Fijos/Planeados/Metas. No en Estadísticas, Plan › Resumen, Por revisar
   ni la lista de Cuentas (Ignacio, 6-dic-2026). El redondo agrega un movimiento; si agrega otra cosa, lo dice. */
var FAB_ACC=null;
function pintarFab(){
  var f=$('fab'), a=null;
  if(vista==='pre') a=PRE_FAB;
  else if(vista==='pen' && CB.tab==='deb') a={t:'+ Cobro', fn:shCbNuevoTipo};
  else if(vista==='pen' && CB.tab==='debo') a={t:'+ Yo debo', fn:function(){ ydForm(null); }};
  else if(vista==='est' && !estCat) a={t:'+ Regla', fn:function(){ if(reglasMes().length) abrirReglasMes(); else abrirReglaMes(null); }};   /* mes contable: un solo acceso, sus reglas y crear otra (Ignacio, 6-dic-2026) */
  var sin=(vista==='est' && !a) || (vista==='pre' && !a) || (vista==='pen' && CB.tab==='rev') || (vista==='cue' && !CU.sel);
  FAB_ACC=a; f.classList.toggle('on',!sin); f.classList.toggle('ext',!!a); f.textContent=a?a.t:'+';
  f.setAttribute('aria-label',a?a.t.replace(/^\+ (.)/,function(x,c){ return 'Agregar '+c.toLowerCase(); }):'Agregar movimiento'+(vista==='cue' && CU.sel?' en '+CU.sel:''));
  /* Dentro de una tarjeta en pesos, «Pagar» redondo junto al «+» (idea 7; reemplaza el botón ancho de arriba) */
  var inf=vista==='cue' && CU.sel?infoCta(CU.sel):null;
  $('fab2').classList.toggle('on',!!(inf && inf.t==='tarjeta' && inf.m==='CLP' && inf.fila && !archivada(inf.n)));
}
function fabClic(){
  if(FAB_ACC){ FAB_ACC.fn(); return; }
  if(vista==='cue' && CU.sel){ abrirMov({m:{tipoRaw:'G', cuenta:CU.sel, cat:'', sub:'', nota:'', clp:null, moneda:'CLP', desc:''}, dstDef:CU.sel},'prefill'); return; }
  abrirMov(null,'nuevo');
}

/* Filas sin pesos: «sin monto» (no hay cifra) o «sin pesos» (hay importe en otra moneda, falta el CLP). No suman a los totales. */
function sinPesos(o){ return !!(o.pend && (o.m.moneda||'CLP')!=='CLP' && o.m.importe); }
function sinMonto(o){ return !!(o.pend && !sinPesos(o)); }
function totales(lst){ var t={I:0,G:0,T:0,sm:0,sp:0}; lst.forEach(function(o){ if(o.pend){ if(sinPesos(o)) t.sp++; else t.sm++; return; } t[o.tipo]+=o.monto; }); return t; }

/* Lista de movimientos agrupados por día.
   conAnio: muestra el año en el encabezado. opt.fila: cómo dibujar cada fila. opt.totDia: totales del día.
   opt.compras(L,en): si 2 o más partes de una compra dividida (partes.js) están en el día, van en UNA fila con el monto del banco. */
var LIM=60;
/* Totales del día con el mismo signo que las filas: «Ingresos +$», «Gastos -$»; si los reembolsos superan a los gastos, «Reembolsos +$» */
function totDiaStd(l){
  var g=0, ii=0, r=[];
  l.forEach(function(o){ if(o.pend) return; if(o.tipo==='G') g+=o.monto; else if(o.tipo==='I') ii+=o.monto; });
  if(ii) r.push(['i','Ingresos '+(ii<0?'-':'+')+pesos(Math.abs(ii))]);
  if(g>0) r.push(['g','Gastos -'+pesos(g)]); else if(g<0) r.push(['neg','Reembolsos +'+pesos(-g)]);  /* día con solo traspasos o filas sin monto: sin «Gastos $0» */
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
    var hechas={};
    l.forEach(function(o){
      var L=opt.compras&&compraDe(o);
      if(L){ var b=cbBase(o.m.id); if(hechas[b]) return; var en=l.filter(function(y){ return L.indexOf(y)>=0; });
        if(en.length>1){ hechas[b]=1; box.appendChild(opt.compras(L,en)); return; } }
      box.appendChild(mkFila(o)); });
    host.appendChild(box);
  });
  if(limite && orden.length>limite){
    var b=el('button','btn mas','Ver '+Math.min(LIM,orden.length-limite)+' días más ('+(orden.length-limite)+' restantes)');
    b.addEventListener('click',function(){ pintarDias(host,lst,conAnio,limite+LIM,opt); });
    host.appendChild(b);
  }
}
function tocable(r,o,fn){
  var ir=function(){ if(fn) fn(o); else ficha(o); };
  r.classList.add('rowc'); r.tabIndex=0; r.setAttribute('role','button');
  r.addEventListener('click',ir);
  r.addEventListener('keydown',function(e){ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); ir(); } });
  return r;
}
/* Etiquetas de una fila: una sola «Por revisar» (pendiente de confirmar o marcada Revisar) y «Sin monto» / «Sin pesos» */
function etiquetas(s,o){
  if(o.pendEst||o.rev) s.appendChild(el('span','chip rev','Por revisar'));
  if(sinPesos(o)) s.appendChild(el('span','chip rev','Sin pesos')); else if(sinMonto(o)) s.appendChild(el('span','chip rev','Sin monto'));
  /* Pagos de cobros (cobros.js): lo que trajo de más y lo que vive solo en «Me deben» */
  var dm=cbDemas(o); if(dm>0) s.appendChild(el('span','chip','incluye '+pesos(dm)+' de más'));
  if(cbSoloApp(o)) s.appendChild(el('span','chip','solo en la app'));
}
function catSub(o){ return o.cat+(o.sub?' · '+o.sub:''); }
/* titulo(o): qué es, sin la nota (confirmaciones, avisos, Pendientes). En las filas y la ficha manda la nota: tituloNota(o). */
function titulo(o){ return o.tipo==='T'?('Traspaso: '+o.origen+' → '+o.destino):catSub(o); }
function tituloNota(o){ return o.nota?ocTxt(o.nota):(o.tipo==='T'?'Traspaso':catSub(o)); }
/* 2.ª línea: traspasos «Origen → Destino»; el resto Categoría · Sub (si el título ya es la nota) y, en Inversiones, de qué cuenta */
function lineaSub(o){
  var lp=cbLineaPago(o); if(lp) return lp;   /* pago de un cobro: «💸 Kine diciembre · Benjamín» */
  if(o.tipo==='T') return o.origen+' → '+o.destino;
  var p=[]; if(o.nota) p.push(catSub(o)); if(o.via) p.push(o.via); return p.join(' · ');
}
function montoTxt(o){
  if(o.pend) return o.m.importe?{t:simb(o.m.moneda)+cifra(Math.abs(o.m.importe)), c:'t'}:{t:'Sin monto', c:'sm'};
  if(o.tipo==='G') return {t:(o.monto<0?'+':'-')+pesos(Math.abs(o.monto)), c:o.monto<0?'neg':'g'};
  if(o.tipo==='I') return {t:(o.monto<0?'-':'+')+pesos(Math.abs(o.monto)), c:'i'};
  return {t:pesos(Math.abs(o.monto)), c:'t'};
}
/* La fila de movimiento, la misma en todas las listas (regla 6 del plan UX): título = Nota en una sola línea cortada con «…»
   (se lee completa al tocarla: ficha); 2.ª línea = Cat · Sub o «Origen → Destino» + etiquetas. Sin la cuenta (salvo traspasos).
   opt.fecha: lista sin encabezados por día → la fecha va al inicio de la 2.ª línea. opt.monto {t,c,small}: el monto visto desde
   otro lado (en una cuenta, lo que entró o salió de ella y el saldo). opt.clic(o): qué hace al tocarla (por defecto, la ficha). */
function fila(o,opt){
  opt=opt||{};
  var r=el('div','row'+(o.tipo==='T'?' tr':'')), t=el('div','t');
  t.appendChild(el('b',null,tituloNota(o)));
  var s=el('div','sub'), ls=lineaSub(o);
  /* opt.mc (Estadísticas y Plan): si cuenta en otro mes, la fecha real va destacada al inicio: «↪ 28 nov» (mes-contable.js) */
  var mov=opt.mc && o.mc!==o.k;
  if(opt.fecha && !mov) ls=fechaCorta(o.fecha)+(o.fecha.slice(0,4)!==FHOY.slice(0,4)?' '+o.fecha.slice(0,4):'')+(ls?' · '+ls:'');
  if(mov) s.appendChild(chipMc(o));
  if(ls) s.appendChild(el('span','ls',ls)); etiquetas(s,o);
  if(s.firstChild) t.appendChild(s); r.appendChild(t);
  var mt=opt.monto||montoTxt(o), a=el('div','amt '+mt.c,!opt.monto && sinMonto(o)?'—':mt.t);
  if(mt.small) a.appendChild(el('small',null,mt.small));
  r.appendChild(a);
  return tocable(r,o,opt.clic);
}
/* La misma fila como texto, para las vistas de «Me deben» (se arman como HTML): al tocarla abre la ficha (data-a="mov", cobros.js) */
function filaHTML(o,opt){ var r=fila(o,opt); r.dataset.a='mov'; r.dataset.x=o.m.id||''; return r.outerHTML; }
