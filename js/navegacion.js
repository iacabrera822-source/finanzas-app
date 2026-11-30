/* Navegación y retroceso: pila de sub-pantallas por pestaña, hojas apiladas (capas), botón/gesto «atrás» del celular y «‹ Volver».
   API (la usan todas las pestañas):
     navEntrar(fn)        entra a una sub-pantalla de la pestaña actual (fn cambia el estado: CU.sel, estCat, CB.v…). Atrás vuelve.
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
     navTab(v)            toque en la barra inferior.
   Historial: cada paso (hoja, sub-pantalla o pestaña distinta de Movimientos) tiene una entrada {app:1}. HN = entradas
   nuestras sobre la base. Nunca se agrega una entrada sin un toque del usuario (Chrome se las salta al ir atrás). */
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
function pasosDe(v){ var P=PILA[v]; if(P.length && P[0].salto) return P[0].base+P.length; return P.length+(v!=='det'?1:0); }
function navSync(){
  var d=CAPAS.length+RESERVA+pasosDe(vista)-HN;
  if(d>0 && puedePush()) for(var i=0;i<d;i++) histPush();
  else if(d<0) histAtras(-d);
}

/* ---------- fotos del estado de sub-pantalla de cada pestaña ---------- */
function fotoDe(v){
  if(v==='est') return {cat:estCat, sub:estSub, tipo:tipoEst, E:{modo:E.modo, anc:E.anc, desde:E.desde, hasta:E.hasta}};
  if(v==='cue') return {sel:CU.sel, modo:CU.modo, per:CU.per, anio:CU.anio};
  if(v==='pen') return {tab:CB.tab, v:CB.v, sel:CB.sel};
  return {};
}
function fotoPoner(v,f,completo){
  if(v==='est'){ estCat=f.cat; estSub=f.sub; if(completo){ tipoEst=f.tipo; E.modo=f.E.modo; E.anc=f.E.anc; E.desde=f.E.desde; E.hasta=f.E.hasta; } }
  if(v==='cue'){ CU.sel=f.sel; CU.modo=f.modo; CU.per=f.per; CU.anio=f.anio; }
  if(v==='pen'){ CB.tab=f.tab; CB.v=f.v; CB.sel=f.sel; }
}
function enSub(v){ return v==='est'?!!estCat:v==='cue'?!!CU.sel:v==='pen'?(CB.tab==='deb' && CB.v!=='lista'):false; }
function raiz(v){ if(v==='est'){ estCat=null; estSub=null; } if(v==='cue') CU.sel=null; if(v==='pen') CB.v='lista'; }
function scrollA(y,suave){ requestAnimationFrame(function(){ try{ window.scrollTo({top:y||0, behavior:suave?'smooth':'auto'}); }catch(e){ window.scrollTo(0,y||0); } }); }

/* ---------- entrar, saltar, soltar ---------- */
function capasAPantalla(){                  /* la última hoja abierta pasa a ser la entrada de la sub-pantalla */
  var n=0, h=false; while(CAPAS.length){ var c=CAPAS[CAPAS.length-1]; if(c.h){ if(h) n++; else h=true; } capaCerrar(true); }
  histAtras(n); return h;
}
function reservaUsar(){ if(!RESERVA) return false; RESERVA=0; return true; }
function navEntrar(fn){
  var x={foto:fotoDe(vista), y:window.scrollY};
  if(!(CAPAS.length && capasAPantalla()) && !reservaUsar() && puedePush()) histPush();
  PILA[vista].push(x); fn(); dibujar(); scrollA(0);
}
function navSaltar(v,fn){
  if(v===vista){ navEntrar(fn); return; }
  var x={salto:vista, base:pasosDe(vista), foto:fotoDe(v), pilaPrev:PILA[v], yDest:SCROLL[v]||0};
  SCROLL[vista]=window.scrollY;
  if(!(CAPAS.length && capasAPantalla()) && !reservaUsar() && puedePush()) histPush();
  PILA[v]=[x]; vista=v; fn(); dibujar(); scrollA(0);
}
function navSoltar(){
  var n=0; while(CAPAS.length){ if(CAPAS[CAPAS.length-1].h) n++; capaCerrar(true); }
  var P=PILA[vista], x=P[P.length-1];
  if(x && !x.salto){ P.pop(); fotoPoner(vista,x.foto); n++; } else raiz(vista);
  histAtras(n);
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
  if(enSub(vista)){ raiz(vista); dibujar(); scrollA(0); return; }
  if(vista!=='det'){ SCROLL[vista]=window.scrollY; vista='det'; dibujar(); scrollA(SCROLL.det); return; }
  if(st && st.app) history.back();          /* entradas viejas de antes de recargar: seguir hacia atrás */
}
/* Al dejar una pestaña por la barra inferior, un salto desde otra pestaña pasa a ser un paso normal de esta */
function sinSaltos(v){
  var P=PILA[v]; if(!P.length || !P[0].salto) return;
  var x=P[0], luego=P.length>1?P[1].foto:fotoDe(v), nueva=x.pilaPrev.slice();
  if(JSON.stringify(x.foto)!==JSON.stringify(luego)) nueva.push({foto:x.foto, y:x.yDest});
  PILA[v]=nueva.concat(P.slice(1));
}
/* Barra inferior: la pestaña activa retrocede un paso (sin volver a otra pestaña) o sube al principio; otra pestaña conserva pila y scroll */
function navTab(v){
  if(v===vista){
    var P=PILA[v], top=P[P.length-1];
    if(top && !top.salto) atras();
    else if(enSub(v) && !top){ raiz(v); dibujar(); scrollA(0); }
    else scrollA(0,true);
    return;
  }
  SCROLL[vista]=window.scrollY; sinSaltos(vista);
  if(v==='est' && vista==='det') E.anc=clave>KHOY?KHOY:clave;      /* Estadísticas parte en el mes que estabas viendo */
  if(v==='det' && vista==='est' && E.modo==='mes' && claves().indexOf(E.anc)>=0) clave=E.anc;
  /* Plan usa el mismo mes que Movimientos/Estadísticas (hasta el mes que viene), y al revés */
  var kv=vista==='det'?clave:(vista==='est' && E.modo==='mes')?E.anc:null, mx=sumarMeses(KHOY,1);
  if(v==='pre' && kv) PM.mes=kv>mx?mx:kv;
  if(vista==='pre' && PM.mes){ if(v==='det' && claves().indexOf(PM.mes)>=0) clave=PM.mes; if(v==='est') E.anc=PM.mes>KHOY?KHOY:PM.mes; }
  vista=v; dibujar(); navSync(); scrollA(SCROLL[v]||0);
}

/* ---------- «‹ Volver» (en el encabezado fijo) ---------- */
var CBBAR=null;   /* título y botón extra de la sub-pantalla de Me deben (cbBarra en cobros.js) */
function nombreFoto(v,f){
  if(v==='est') return f.cat||'Estadísticas';
  if(v==='cue') return f.sel?(f.sel===CU.sel && f.modo==='a'?'Año '+f.anio:f.sel):'Cuentas';
  if(v==='pen'){ if(f.tab!=='deb') return 'Por revisar'; if(f.v==='det'){ var c=cbM().porId[f.sel]; return c?c.n:'Cobro'; } return f.v==='pers'?'Personas':f.v==='inbox'?'Pagos por confirmar':'Me deben'; }
  return NOMV[v];
}
function tituloSub(v){
  if(v==='est') return estCat?estCat+' · '+(tipoEst==='G'?'gastos':'ingresos'):'';
  if(v==='cue') return CU.sel||'';
  if(v==='pen') return CB.tab!=='deb'?'Por revisar':(CBBAR?CBBAR.t:'Me deben');
  return '';
}
function pintarVolver(){
  var P=PILA[vista], top=P[P.length-1], vb=$('vbar');
  if(!top && !enSub(vista)){ vb.hidden=true; return; }
  vb.hidden=false;
  $('vBtn').textContent='‹ '+(top?(top.salto?NOMV[top.salto]:nombreFoto(vista,top.foto)):NOMV[vista]);
  $('vBtn').setAttribute('aria-label','Volver');
  $('vTit').innerHTML=''; $('vTit').textContent=tituloSub(vista).replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'");
  $('vDer').innerHTML=(vista==='pen' && CB.tab==='deb' && CBBAR && CBBAR.der)||'';
}

/* ---------- hojas apiladas ---------- */
function capaArriba(){ var c=CAPAS[CAPAS.length-1]; return c?c.box:null; }
function capaAbrir(box,op){
  op=op||{}; var f=$('fondo'), top=CAPAS[CAPAS.length-1];
  if(op.clave && top && top.clave===op.clave){ f.replaceChild(box,top.box); top.box=box; if(op.borrador) top.borrador=op.borrador; arrastre(box); return box; }
  if(top) top.box.hidden=true;
  var c={box:box, clave:op.clave||'', borrador:op.borrador||null, foco:document.activeElement, h:false};
  CAPAS.push(c); f.appendChild(box); f.hidden=false; document.body.style.overflow='hidden'; arrastre(box);
  if(reservaUsar()) c.h=true; else if(puedePush()) c.h=histPush();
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
function cerrarCapas(){ var n=0; while(CAPAS.length){ if(CAPAS[CAPAS.length-1].h) n++; capaCerrar(true); } histAtras(n); }
function capasReservar(){ var n=0; while(CAPAS.length){ if(CAPAS[CAPAS.length-1].h) n++; capaCerrar(true); } if(n>0){ RESERVA=1; n--; } histAtras(n); }
function reservaSoltar(){ if(RESERVA){ RESERVA=0; histAtras(1); } }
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
