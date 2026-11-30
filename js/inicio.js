/* Botones y eventos generales; arranque de la app. Se carga al final: aquí ya existen todas las funciones. */
/* ---------- Eventos ---------- */
function mover(d){
  if(vista==='est'){ estMover(d); dibujar(); window.scrollTo(0,0); return; }
  var ks=claves(), i=ks.indexOf(clave)-d; if(i>=0&&i<ks.length){ clave=ks[i]; dibujar(); window.scrollTo(0,0);} }
$('prev').addEventListener('click',function(){ mover(-1); });
$('next').addEventListener('click',function(){ mover(1); });
$('eSeg').addEventListener('click',function(e){ var b=e.target.closest('button'); if(!b) return; var m=b.dataset.m;
  if(m==='rango' && !E.desde){ var ms=estMeses(); E.desde=ms[0]; E.hasta=ms[ms.length-1]; }
  if(m==='mes'||m==='6'||m==='12'){ var L=limites(); if(E.anc>L.max) E.anc=L.max; }
  E.modo=m; dibujar(); });
document.querySelectorAll('#bnav button').forEach(function(b){ b.addEventListener('click',function(){ navTab(b.dataset.v); }); });
$('tipoSeg').addEventListener('click',function(e){ var t=e.target.dataset.t; if(!t) return; tipoDet=t; Array.prototype.forEach.call($('tipoSeg').children,function(b){ b.setAttribute('aria-pressed',b.dataset.t===t); }); dibujar(); });
$('estSeg').addEventListener('click',function(e){ var t=e.target.dataset.t; if(!t) return; tipoEst=t; dibujar(); });
var tq=null; $('q').addEventListener('input',function(){ clearTimeout(tq); tq=setTimeout(dibujar,250); });
['cta','fcat','fte','vtr','glob'].forEach(function(id){ $(id).addEventListener('change',dibujar); });
function pintarOjo(){ var b=$('ojo'); b.setAttribute('aria-pressed',PRIV); var t=PRIV?'Mostrar montos':'Ocultar montos'; b.title=t; b.setAttribute('aria-label',t); }
pintarOjo();
$('ojo').addEventListener('click',function(){ PRIV=!PRIV; try{ localStorage.setItem('finanzas.privado',PRIV?'1':'0'); }catch(e){} pintarOjo(); dibujar(); });
$('fBtn').addEventListener('click',function(){ var f=$('filtros'), a=!f.classList.contains('abierto'); f.classList.toggle('abierto',a); this.setAttribute('aria-expanded',a); });

$('penSeg').addEventListener('click',function(e){ var b=e.target.closest('button'); if(!b) return; if(CB.tab===b.dataset.t) return; CB.tab=b.dataset.t; CB.v='lista'; PILA.pen=[]; dibujar(); navSync(); });
$('cbHost').addEventListener('click',cbClic);
$('cbHost').addEventListener('keydown',function(e){ if((e.key==='Enter'||e.key===' ') && e.target.matches('[role=button]')){ e.preventDefault(); e.target.click(); } });

/* Al volver a la app (o al volver la conexión) se actualiza sola, sin perder pantalla ni scroll */
document.addEventListener('visibilitychange',function(){ if(document.visibilityState==='visible' && MCP && listo && ULT_LECTURA && Date.now()-ULT_LECTURA>5*60*1000) actualizar(); });
window.addEventListener('online',function(){ if(MCP) actualizar(); });
window.addEventListener('offline',function(){ if(listo) estado('warn',SIN_RED,BTN_REI); });
$('eMsg').addEventListener('click',function(){ $('estado').classList.toggle('abierto'); });   /* tocar el mensaje lo muestra completo */

/* Arranque */
document.documentElement.classList.add('app');
if('serviceWorker' in navigator && /github\.io$/.test(location.hostname)) navigator.serviceWorker.register('sw.js').catch(function(){});
var tk=leerToken(); if(tk){ estado('warn','Conectando con tu planilla…',null); iniciar(enchufeToken(tk)); } else { estado('','Falta conectar con tu planilla.',null); pedirToken(); }
