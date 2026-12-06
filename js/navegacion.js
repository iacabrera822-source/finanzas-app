/* Navegación y retroceso: pila de sub-pantallas por pestaña, hojas apiladas (capas), botón/gesto «atrás» del celular y «‹ Volver».
   API (la usan todas las pestañas):
     navEntrar(fn,op)     entra a una sub-pantalla de la pestaña actual (fn cambia el estado: CU.sel, estCat, CB.v…). Atrás vuelve.
                          op.quieto: no sube al principio (el buscador 🔍 de Movimientos también es un paso).
     navSaltar(v,fn)      salta a otra pestaña (v) y entra a lo que fn deja; atrás regresa a la pestaña de origen.
     navSoltar()          tras borrar lo que se estaba viendo: cierra las hojas y sale de la sub-pantalla sin pasar por ella al ir atrás.
     capaAbrir(box,op)    abre una hoja (.ficha) sobre las demás (la anterior queda oculta, no se borra). op: {clave, borrador}
                          · clave: si la hoja de arriba tiene la misma clave, se reemplaza (redibujo de la misma hoja).
                          · borrador(): al cerrar con atrás, null si no hay cambios o una función que reabre lo escrito.
     capaBorrador(fn)     pone el borrador() de la hoja de arriba.   capaArriba(): la hoja (.ficha) visible.
     cerrarCapas()        cierra todas las hojas (al guardar con éxito), sin borradores.
     capasReservar()      como cerrarCapas, pero guarda la entrada de historial de la hoja para la próxima que se abra sola (sin toque),
                          p. ej. «Pagué por otros» tras recargar: así atrás también la cierra. reservaSoltar() la devuelve si al final no se abre.
     atras()              un paso atrás (= botón atrás del celular). Lo usan «‹ Volver», ✕, fondo oscuro, Escape y Cancelar.
     navTab(v)            toque en la barra inferior: siempre a la pantalla principal de esa pestaña (mes actual, arriba).
   Historial: cada paso (hoja, sub-pantalla, pestaña distinta de Movimientos, Plan fuera de Resumen o Pendientes en Me deben) tiene una entrada {app:1}. HN = entradas
   nuestras sobre la base. Nunca se agrega una entrada sin un toque del usuario (Chrome se las salta al ir atrás): si algo se
   abre solo (p. ej. tras guardar), su entrada queda debiéndose y se agrega en el siguiente toque (navSync en la captura). */
var PILA={det:[],est:[],pre:[],cue:[],pen:[]}, CAPAS=[], SCROLL={}, HN=0, IGN=0, COLA=[], EN_POP=false, PEND_BACK=0, tIGN=null;
var RESERVA=0;
var NOMV={det:'Movimientos',est:'Estadísticas',pre:'Plan',cue:'Cuentas',pen:'Pendientes'};
try{ history.scrollRestoration='manual'; }catch(e){}

/* ---------- historial ---------- */
function puedePush(){ return !EN_POP && (!navigator.userActivation || navigator.userActivation.isActive); }
function histHacer(fn){ if(IGN>0) COLA.push(fn); else fn(); }
function histPush(){ HN++; histHacer(function(){ history.pushState({app:1},''); }); return true; }
function histAtras(n){                      /* retrocede n entradas sin procesar el popstate */
  n=Math.min(n,HN); if(n<=0) return; HN-=n;
  histHacer(function(){ IGN++; clearTimeout(tIGN); tIGN=setTimeout(finIGN,1200); history.go(-n); });
}
function finIGN(){ IGN=0; clearTimeout(tIGN); var c=COLA; COLA=[]; c.forEach(function(f){ histHacer(f); }); }
window.addEventListener('popstate',function(e){
  if(IGN>0){ IGN--; if(!IGN) finIGN(); return; }
  HN=Math.max(0,HN-1); if(PEND_BACK>0) PEND_BACK--;
  if(RESERVA && !CAPAS.length){ RESERVA=0; TRAS_CARGA=null; return; }   /* atrás antes de que se abra la hoja reservada: ya no se abre */
  EN_POP=true; try{ deshacerPaso(e.state); } finally{ EN_POP=false; }
});
function atras(){ if(HN-PEND_BACK>0){ PEND_BACK++; histHacer(function(){ history.back(); }); } else deshacerPaso(null); }
/* Pasos sobre la base que corresponden a la pestaña v (sin hojas) */
function pasosDe(v){ var P=PILA[v]; if(P.length && P[0].salto) return P[0].base+P.length; return P.length+(v!=='det'?1:0)+(tabOtra(v)?1:0); }
/* Plan en Topes/Fijos/… o Pendientes en «Me deben» (como base de la pestaña, no tras un salto): un paso más; atrás lleva a Resumen / Por revisar */
function tabOtra(v){ var P=PILA[v]; if(P.length && P[0].salto) return false;
  if(v==='pre') return preTab!=='res'; if(v==='pen') return (P.length?P[0].foto.tab:CB.tab)!=='rev'; return false; }
/* Deja el historial con una entrada por paso abierto: agrega las que faltan (si hay toque) o retrocede las que sobran */
function navSync(soloAgregar){
  var d=CAPAS.length+RESERVA+pasosDe(vista)-HN;
  if(d>0 && puedePush()) for(var i=0;i<d;i++) histPush();
  else if(d<0 && !soloAgregar) histAtras(-d);
}
['click','touchend','keydown'].forEach(function(t){ document.addEventListener(t,function(){ if(!IGN && !EN_POP) navSync(true); },true); });

/* ---------- fotos del estado de sub-pantalla de cada pestaña ---------- */
function fotoDe(v){
  if(v==='est') return {cat:estCat, sub:estSub, tipo:tipoEst, E:{modo:E.modo, anc:E.anc, desde:E.desde, hasta:E.hasta}};
  if(v==='cue') return {sel:CU.sel, modo:CU.modo, per:CU.per, anio:CU.anio};
  if(v==='pen') return {tab:CB.tab, v:CB.v, sel:CB.sel};
  return {bus:buscaAb};
}
function fotoPoner(v,f,completo){
  if(v==='est'){ estCat=f.cat; estSub=f.sub; if(completo){ tipoEst=f.tipo; E.modo=f.E.modo; E.anc=f.E.anc; E.desde=f.E.desde; E.hasta=f.E.hasta; } }
  if(v==='cue'){ CU.sel=f.sel; CU.modo=f.modo; CU.per=f.per; CU.anio=f.anio; }
  if(v==='pen'){ CB.tab=f.tab; CB.v=f.v; CB.sel=f.sel; }
  if(v==='det'){ buscaAb=!!f.bus; if(!buscaAb) $('q').blur(); }
}
function enSub(v){ return v==='est'?!!estCat:v==='cue'?!!CU.sel:v==='pen'?(CB.tab==='deb' && CB.v!=='lista'):buscaAb; }
function raiz(v){ if(v==='est'){ estCat=null; estSub=null; } if(v==='cue') CU.sel=null; if(v==='pen') CB.v='lista'; if(v==='det'){ buscaAb=false; $('q').blur(); } }
/* Pantalla principal de una pestaña: sin sub-pantallas y en el mes actual. Movimientos además quita la búsqueda escrita,
   el filtro Ingresos/Gastos y el de «sin monto» (los de «Filtros» quedan). Se mantienen la sub-pestaña de Plan, «Por revisar /
   Me deben», Gastos/Ingresos y el rango de Estadísticas. */
function inicioDe(v){
  raiz(v); PILA[v]=[];
  if(v==='det'){ clave=KHOY; $('q').value=''; tipoDet='todo'; filtroAv=false; diaSel=null; }
  if(v==='est' && E.modo!=='todo' && E.modo!=='rango') E.anc=limites().max;
  if(v==='pre') PM.mes=KHOY;
}
function scrollA(y,suave){ requestAnimationFrame(function(){ try{ window.scrollTo({top:y||0, behavior:suave?'smooth':'auto'}); }catch(e){ window.scrollTo(0,y||0); } }); }

/* ---------- entrar, saltar, soltar ---------- */
/* Cierra las hojas sin borradores: sus entradas de historial las reaprovecha navSync para el paso siguiente */
function capasSoltar(){ while(CAPAS.length) capaCerrar(true); RESERVA=0; }
function navEntrar(fn,op){
  var x={foto:fotoDe(vista), y:window.scrollY};
  capasSoltar(); PILA[vista].push(x); fn(); dibujar(); navSync(); if(!(op && op.quieto)) scrollA(0);
}
function navSaltar(v,fn){
  if(v===vista){ navEntrar(fn); return; }
  var x={salto:vista, base:pasosDe(vista), foto:fotoDe(v), pilaPrev:PILA[v], yDest:SCROLL[v]||0};
  SCROLL[vista]=window.scrollY; capasSoltar();
  PILA[v]=[x]; vista=v; fn(); dibujar(); navSync(); scrollA(0);
}
function navSoltar(){
  capasSoltar();
  var P=PILA[vista], x=P[P.length-1];
  if(x && !x.salto){ P.pop(); fotoPoner(vista,x.foto); } else raiz(vista);
  navSync();
}
/* Un paso atrás (lo llama el popstate, o atras() si no hay historial propio) */
function deshacerPaso(st){
  if(CAPAS.length){ capaCerrar(false); return; }
  var P=PILA[vista];
  if(P.length){
    var x=P.pop();
    if(x.salto){ PILA[vista]=x.pilaPrev; fotoPoner(vista,x.foto,true); SCROLL[vista]=x.yDest; vista=x.salto; dibujar(); scrollA(SCROLL[vista]); return; }
    fotoPoner(vista,x.foto); dibujar(); scrollA(x.y); return;
  }
  if(enSub(vista)){ var y=vista==='det'?window.scrollY:0; raiz(vista); dibujar(); scrollA(y); return; }
  if(tabOtra(vista)){ if(vista==='pre') preTab='res'; else { CB.tab='rev'; CB.v='lista'; } dibujar(); scrollA(0); return; }
  if(vista!=='det'){ SCROLL[vista]=window.scrollY; vista='det'; dibujar(); scrollA(SCROLL.det); return; }
  if(st && st.app) history.back();          /* entradas viejas de antes de recargar: seguir hacia atrás */
}
/* Barra inferior: siempre lleva a la pantalla principal de esa pestaña, venga de la misma o de otra (no recuerda dónde se dejó).
   Cierra lo abierto (un formulario a medio llenar queda como borrador). Si ya estaba ahí, vuelve a Resumen / Por revisar y sube al principio. */
function firmaNav(){ return JSON.stringify([vista,clave,E.anc,PM.mes,CU.sel,CB.tab,CB.v,preTab,buscaAb,$('q').value,tipoDet,filtroAv,estCat,HN]); }
function navTab(v){
  var rec=null;
  while(CAPAS.length){ var c=CAPAS[CAPAS.length-1]; if(!rec && c.borrador) rec=c.borrador(); capaCerrar(true); }
  if(RESERVA){ RESERVA=0; TRAS_CARGA=null; }
  var antes=v===vista?firmaNav():'';
  if(v!==vista){ SCROLL[vista]=window.scrollY; if(vista==='det'){ PILA.det=[]; raiz('det'); } else inicioDe(vista); }   /* Movimientos queda como estaba: atrás vuelve ahí */
  if(v===vista){ if(v==='pre') preTab='res'; if(v==='pen') CB.tab='rev'; }   /* ya estaba en la pestaña: a Resumen / Por revisar (desde otra, recuerda la sub-pestaña) */
  inicioDe(v); vista=v; dibujar(); navSync(); scrollA(0,antes===firmaNav());
  if(rec) aviso('Borrador guardado',{boton:'Recuperar', fn:rec, ms:10000});
}

/* ---------- «‹ Volver» (en el encabezado fijo) ---------- */
var CBBAR=null;   /* título y botón extra de la sub-pantalla de Me deben (cbBarra en cobros.js) */
function nombreFoto(v,f){
  if(v==='est') return f.cat||'Estadísticas';
  if(v==='cue') return f.sel?(f.sel===CU.sel && f.modo==='a'?'Año '+f.anio:f.sel):'Cuentas';
  if(v==='pen'){ if(f.tab==='debo') return 'Yo debo'; if(f.tab!=='deb') return 'Por revisar'; if(f.v==='det'){ var c=cbM().porId[f.sel]; return c?c.n:'Cobro'; } return f.v==='pers'?'Personas':f.v==='inbox'?'Pagos por confirmar':'Me deben'; }
  return NOMV[v];
}
function tituloSub(v){
  if(v==='est') return estCat?estCat+' · '+(tipoEst==='G'?'gastos':'ingresos'):'';
  if(v==='cue') return CU.sel||'';
  if(v==='pen') return CB.tab==='debo'?'Yo debo':CB.tab!=='deb'?'Por revisar':(CBBAR?CBBAR.t:'Me deben');
  return '';
}
function pintarVolver(){
  var P=PILA[vista], top=P[P.length-1], vb=$('vbar');
  if(vista==='det'?!(top && top.salto):(!top && !enSub(vista))){ vb.hidden=true; return; }   /* el 🔍 no lleva «‹ Volver» */
  vb.hidden=false;
  $('vBtn').textContent='‹ '+(top?(top.salto?NOMV[top.salto]:nombreFoto(vista,top.foto)):NOMV[vista]);
  $('vBtn').setAttribute('aria-label','Volver');
  $('vTit').innerHTML=''; $('vTit').textContent=tituloSub(vista).replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'");
  $('vDer').innerHTML=(vista==='pen' && CB.tab==='deb' && CBBAR && CBBAR.der)||'';
  if(vista==='cue' && CU.sel && infoCta(CU.sel).fila){    /* ✏️ editar la cuenta abierta (crear = editar: fichaCuenta, cuentas-ficha.js) */
    var ed=el('button','btn','✏️'); ed.type='button'; ed.setAttribute('aria-label','Editar cuenta '+CU.sel); ed.addEventListener('click',function(){ fichaCuenta(infoCta(CU.sel)); }); $('vDer').appendChild(ed); }
}

/* ---------- hojas apiladas ---------- */
function capaArriba(){ var c=CAPAS[CAPAS.length-1]; return c?c.box:null; }
function capaAbrir(box,op){
  op=op||{}; var f=$('fondo'), top=CAPAS[CAPAS.length-1];
  if(op.clave && top && top.clave===op.clave){ f.replaceChild(box,top.box); top.box=box; if(op.borrador) top.borrador=op.borrador; arrastre(box); return box; }
  if(top) top.box.hidden=true;
  CAPAS.push({box:box, clave:op.clave||'', borrador:op.borrador||null, foco:document.activeElement});
  f.appendChild(box); f.hidden=false; document.body.style.overflow='hidden'; arrastre(box);
  RESERVA=0; navSync();          /* usa la entrada reservada, o agrega una si hubo toque (si no, se agrega en el próximo) */
  return box;
}
function capaBorrador(fn){ var c=CAPAS[CAPAS.length-1]; if(c) c.borrador=fn; }
function capaCerrar(silencio){
  var c=CAPAS.pop(); if(!c) return; var f=$('fondo'), rec=(!silencio && c.borrador)?c.borrador():null;
  if(c.box.parentNode) c.box.parentNode.removeChild(c.box);
  var top=CAPAS[CAPAS.length-1];
  if(top) top.box.hidden=false; else { f.hidden=true; document.body.style.overflow=''; }
  if(c.foco && c.foco.focus && document.contains(c.foco)) try{ c.foco.focus({preventScroll:true}); }catch(e){}
  if(rec) aviso('Borrador guardado',{boton:'Recuperar', fn:rec, ms:10000});
}
function cerrarCapas(){ while(CAPAS.length) capaCerrar(true); navSync(); }
function capasReservar(){ var tenia=HN>RESERVA+pasosDe(vista); while(CAPAS.length) capaCerrar(true); if(tenia) RESERVA=1; navSync(); }
function reservaSoltar(){ if(RESERVA){ RESERVA=0; navSync(); } }
function cerrarFicha(){ cerrarCapas(); }   /* nombre antiguo */
/* Borrador de un formulario: valores de sus campos y de sus selectores .seg */
function formFoto(box){
  return {seg:[].map.call(box.querySelectorAll('.seg'),function(s){ var b=s.querySelector('[aria-pressed=true]'); return b?(b.dataset.t||b.textContent):''; }),
    v:[].map.call(box.querySelectorAll('input,select,textarea'),function(i){ return (i.type==='checkbox'||i.type==='radio')?i.checked:(i.hidden?'':i.value); })};
}
function formCambio(a,b){ if(a.seg.join('|')!==b.seg.join('|')) return true; for(var i=0;i<Math.max(a.v.length,b.v.length);i++){ var x=a.v[i], y=b.v[i]; if(x===undefined) x=''; if(y===undefined) y=''; if(x!==y && !(x===false&&y==='') && !(y===false&&x==='')) return true; } return false; }
function formRestaurar(box,f){
  [].forEach.call(box.querySelectorAll('.seg'),function(s,i){ [].forEach.call(s.querySelectorAll('button'),function(b){ if((b.dataset.t||b.textContent)===f.seg[i] && b.getAttribute('aria-pressed')!=='true') b.click(); }); });
  for(var i=0;i<f.v.length;i++){
    var e=box.querySelectorAll('input,select,textarea')[i], v=f.v[i]; if(!e) break;
    if(e.type==='checkbox'||e.type==='radio'){ if(e.checked!==v){ e.checked=v; e.dispatchEvent(new Event('change',{bubbles:true})); } }
    else if(e.tagName==='SELECT'){ if(e.value!==v){ e.value=v; e.dispatchEvent(new Event('change',{bubbles:true})); } }
    else if(v!=='' || !e.hidden) e.value=v;
  }
}
/* Borrador para un formulario hecho con hojaBase: reabrir() lo vuelve a abrir vacío y se le ponen los valores */
function borradorForm(box,reabrir){
  var ini=formFoto(box);
  capaBorrador(function(){ var f=formFoto(box); if(!formCambio(ini,f)) return null; return function(){ reabrir(); var b=capaArriba(); if(b) formRestaurar(b,f); }; });
}
/* Arrastrar la hoja hacia abajo desde el asa o la cabecera la cierra */
function arrastre(box){
  if(box._arr) return; box._arr=1; var y0=0, t0=0, dy=0, on=false;
  box.addEventListener('touchstart',function(e){
    var t=e.target; if(e.touches.length!==1 || !t.closest('.asa,.fh,.cb-shh') || (t.closest('button,input,select,textarea,a') && !t.closest('.asa'))) return;
    if(box.scrollTop>0 && !t.closest('.asa')) return;
    y0=e.touches[0].clientY; t0=Date.now(); dy=0; on=true; box.style.transition='none';
  },{passive:true});
  box.addEventListener('touchmove',function(e){ if(!on) return; dy=Math.max(0,e.touches[0].clientY-y0); box.style.transform=dy?'translateY('+dy+'px)':''; if(dy>0 && e.cancelable) e.preventDefault(); },{passive:false});
  function fin(){ if(!on) return; on=false; var vel=dy/Math.max(1,Date.now()-t0); box.style.transition='transform .18s ease';
    if(dy>80 || (dy>25 && vel>0.6)){ box.style.transform='translateY(100%)'; atras(); } else box.style.transform=''; }
  box.addEventListener('touchend',fin); box.addEventListener('touchcancel',function(){ dy=0; fin(); });
}
$('fondo').addEventListener('click',function(e){ if(e.target===this) atras(); });
document.addEventListener('keydown',function(e){ if(e.key==='Escape' && CAPAS.length) atras(); });
$('vBtn').addEventListener('click',atras);
$('vDer').addEventListener('click',function(e){ cbClic(e); });

/* ---------- Deslizar para cambiar de período (Movimientos, Estadísticas, Plan y detalle de cuenta) ----------
   La pantalla sigue al dedo; al soltar pasa al período anterior (dedo a la derecha) o al siguiente (a la izquierda), o vuelve a
   su lugar si el gesto fue corto. Hacia un lado sin período se estira poco y vuelve. Manda una zona que ya se desplaza de lado
   (o con data-nosw). Los bordes de la pantalla quedan para el «atrás» de Android. Usa la barra de mes (BM, mesIr en dibujo.js). */
(function(){
  var s=null, x0=0, y0=0, t0=0, dx=0, eje='', ocupado=false, fin=0;
  var calma=window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function zona(t){
    if(ocupado || CAPAS.length || !BM || BM.fijo) return null;
    var sec=$('v'+vista); if(!sec || !t.closest || t.closest('header.top,.bnav,#fondo,.fab,.toast,input,select,textarea,[data-nosw]')) return null;   /* también bajo una lista corta */
    for(var e=t; e && e!==sec; e=e.parentElement) if(e.scrollWidth>e.clientWidth+2 && /auto|scroll/.test(getComputedStyle(e).overflowX)) return null;
    return sec;
  }
  function poner(sec,x,ms){ sec.style.transition=ms?'transform '+ms+'ms ease-out':'none'; sec.style.transform=x?'translateX('+x+'px)':''; }
  document.addEventListener('touchstart',function(e){
    s=null; if(e.touches.length!==1) return; var p=e.touches[0];
    if(p.clientX<20 || p.clientX>window.innerWidth-20) return;
    s=zona(e.target); x0=p.clientX; y0=p.clientY; t0=Date.now(); dx=0; eje='';
  },{passive:true});
  document.addEventListener('touchmove',function(e){
    if(!s || e.touches.length!==1) return; var p=e.touches[0], mx=p.clientX-x0, my=p.clientY-y0;
    if(!eje){ if(Math.abs(mx)<12 && Math.abs(my)<12) return; eje=Math.abs(mx)>Math.abs(my)*1.3?'x':'y'; if(eje==='y'){ s=null; return; } }
    dx=(mx>0?BM.pv:BM.nx)?mx:mx/4; poner(s,dx,0);
  },{passive:true});
  document.addEventListener('touchend',function(){
    var sec=s; s=null; if(!sec || eje!=='x') return;
    fin=Date.now(); var w=sec.clientWidth||window.innerWidth, d=dx>0?-1:1, vel=Math.abs(dx)/Math.max(1,fin-t0);
    if(!(d<0?BM.pv:BM.nx) || !(Math.abs(dx)>w*0.25 || (Math.abs(dx)>40 && vel>0.35))){ poner(sec,0,180); return; }
    if(calma){ poner(sec,0,0); mesIr(d); return; }
    ocupado=true; poner(sec,d<0?w:-w,140);
    setTimeout(function(){
      mesIr(d); poner(sec,d<0?-w:w,0); void sec.offsetWidth; poner(sec,0,180);
      setTimeout(function(){ sec.style.transition=''; ocupado=false; },200);
    },140);
  });
  document.addEventListener('touchcancel',function(){ if(s){ poner(s,0,180); s=null; } });
  document.addEventListener('click',function(e){ if(Date.now()-fin<400){ e.preventDefault(); e.stopPropagation(); } },true);   /* el gesto no toca la fila de abajo */
})();
