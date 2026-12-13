/* Botones y eventos generales; arranque de la app. Se carga al final: aquí ya existen todas las funciones. */
/* ---------- Eventos ---------- */
$('prev').addEventListener('click',function(){ mesIr(-1); });
$('next').addEventListener('click',function(){ mesIr(1); });
$('eSeg').addEventListener('click',function(e){ var b=e.target.closest('button'); if(!b) return; var m=b.dataset.m;
  if(m==='rango' && !E.desde){ var ms=estMeses(); E.desde=ms[0]; E.hasta=ms[ms.length-1]; }
  if(m==='mes'||m==='6'||m==='12'){ var L=limites(); if(E.anc>L.max) E.anc=L.max; }
  E.modo=m; dibujar(); });
document.querySelectorAll('#bnav button').forEach(function(b){ b.addEventListener('click',function(){ navTab(b.dataset.v); }); });
/* 🔍 abre el buscador como un paso (atrás lo cierra); tocarlo de nuevo lo cierra igual que atrás. Lo escrito queda. */
$('bBus').addEventListener('click',function(){
  if(!buscaAb){ navEntrar(function(){ buscaAb=true; },{quieto:true}); $('q').focus(); return; }
  var P=PILA.det, top=P[P.length-1]; if(top && !top.salto) atras(); else { raiz('det'); dibujar(); }
});
$('bCal').addEventListener('click',function(){ vistaDet=vistaDet==='cal'?'lista':'cal'; diaSel=null; dibujar(); });
$('estSeg').addEventListener('click',function(e){ var t=e.target.dataset.t; if(!t) return; tipoEst=t; dibujar(); });
var tq=null; $('q').addEventListener('input',function(){ clearTimeout(tq); tq=setTimeout(dibujar,250); });
$('glob').addEventListener('change',dibujar);
$('bFil').addEventListener('click',filAbrir);
$('fab').addEventListener('click',fabClic);
$('fab2').addEventListener('click',pagarTarjeta);
$('chatB').addEventListener('click',abrirChat);   /* chat: solo preguntas y pantallazos (chat.js) */
function pintarOjo(){ var b=$('ojo'); b.setAttribute('aria-pressed',PRIV); var t=PRIV?'Mostrar montos':'Ocultar montos'; b.title=t; b.setAttribute('aria-label',t); }
pintarOjo();
$('ojo').addEventListener('click',function(){ PRIV=!PRIV; try{ localStorage.setItem('finanzas.privado',PRIV?'1':'0'); }catch(e){} pintarOjo(); dibujar(); });

$('penSeg').addEventListener('click',function(e){ var b=e.target.closest('button'); if(!b) return; if(CB.tab===b.dataset.t) return; CB.tab=b.dataset.t; CB.v='lista'; PILA.pen=[]; dibujar(); navSync(); });
$('cbHost').addEventListener('click',cbClic);
$('cbHost').addEventListener('keydown',function(e){ if((e.key==='Enter'||e.key===' ') && e.target.matches('[role=button]')){ e.preventDefault(); e.target.click(); } });

/* Se mantiene al día sola: cada ~30 s con la app a la vista, y al volver a ella, revisa si algo cambió en la planilla (sondear, conexion.js) */
document.addEventListener('visibilitychange',function(){ if(document.visibilityState==='visible') sondear(Date.now()-ULT_SONDEO>10000); });
setInterval(sondear,5000);
window.addEventListener('online',function(){ if(PEDIR){ colaYa(); actualizar(); } });   /* volvió la conexión: sale lo que quedó por guardar (cola.js) */
setInterval(colaLatido,5000);
window.addEventListener('offline',function(){ if(listo) estado('warn',SIN_RED,BTN_REI); });
$('eDotB').addEventListener('click',function(e){ e.stopPropagation(); globo(!GLOBO); });   /* el punto de estado: abre o cierra el globo con el detalle y «Actualizar» */
document.addEventListener('click',function(e){ if(GLOBO && !$('estado').contains(e.target)) globo(false); });
$('bAv').addEventListener('click',abrirAvisos);

/* Arranque */
znIniciar();   /* zona de ingreso fija abajo: teclado de montos y grillas en vez del teclado y las listas del sistema (zona.js) */
document.documentElement.classList.add('app');
if('serviceWorker' in navigator && /github\.io$/.test(location.hostname)) navigator.serviceWorker.register('sw.js').catch(function(){});
colaCargar();   /* guardados que quedaron por mandar la última vez (cola.js): se ven al abrir y salen apenas haya conexión */
var tk=leerToken(); if(tk){ estado('sync','Conectando con tu planilla…',null); iniciar(enchufeToken(tk)); } else { estado('','Falta conectar con tu planilla.',null); pedirToken(); }
