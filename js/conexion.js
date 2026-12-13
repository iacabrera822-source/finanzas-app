/* Barra de estado, lectura de la planilla por el endpoint de Apps Script con token, y pedir el token. */
/* ---------- Estado de la conexión ---------- */
/* clase: 'on' | 'sync' (actualizando: el punto late) | 'warn' | 'err' | ''. El estado es solo el punto del encabezado (Ignacio, 7-dic-2026):
   tocarlo abre el globo con el mensaje y el botón. La línea amarilla aparece sola solo si es grave: un error, sin internet,
   sin datos todavía, o más de ~2 min sin poder actualizar (ULT_OK). Un tropiezo suelto solo pone el punto amarillo y se reintenta solo. */
var ULT_OK=0, GLOBO=false;
function estado(clase,msg,boton){
  var np=colaAtrasados();   /* guardados que aún no llegan a la planilla (cola.js): se dice siempre, con cualquier otro mensaje */
  if(np && clase!=='sync'){ if(clase!=='err') clase='warn'; msg=(np>1?np+' cambios sin guardar todavía: se guardan solos':'1 cambio sin guardar todavía: se guarda solo')+' apenas se pueda. '+msg; if(!boton || boton===BTN_ACT) boton={t:'Reintentar', f:colaYa}; }
  $('eDot').className='dot'+(clase?' '+clase:''); $('eMsg').textContent=msg;
  var b=$('eBtn'); if(boton){ b.hidden=false; b.textContent=boton.t; b.onclick=function(){ globo(false); boton.f(); }; } else b.hidden=true;
  var grave=clase==='err' || (clase==='warn' && (np>0 || navigator.onLine===false || !listo || Date.now()-ULT_OK>120000));
  var e=$('estado'); e.className='estado'+(clase?' '+clase:'')+(grave?' linea':GLOBO?' globo':'');
  $('eDotB').setAttribute('aria-label','Estado: '+msg);
}
function globo(on){ GLOBO=on; $('eDotB').setAttribute('aria-expanded',on); var e=$('estado'); if(!e.classList.contains('linea')) e.classList.toggle('globo',on); }
var BTN_ACT={t:'Actualizar',f:actualizar}, BTN_REI={t:'Reintentar',f:actualizar}, ULT_LECTURA=0;
var ERR_LEER='No pude leer la planilla. Toca Reintentar; si sigue, avísame.', SIN_RED='Sin conexión. Muestro lo último que cargué.';

/* Toda respuesta del endpoint llega como {payload}; una lectura trae payload.values (bot/src/PanelWeb.js) */
function valoresDe(res){ var p=res&&res.payload; return p && Array.isArray(p.values)?p.values:null; }

/* sq: número de la lectura (colaPidio). Lo que se dibuja = esta lectura + los guardados que aún no confirma la planilla (cola.js) */
function recibir(res,deCache,sq){
  var v=valoresDe(res);
  if(!v){ estado('err','La planilla respondió en un formato que no reconozco. Toca Reintentar; si sigue, avísame.',BTN_REI); return; }
  var hd=(v[0]||[]).map(function(x){return String(x).trim();});
  for(var i=0;i<COLS.length;i++){ if(hd[i]!==COLS[i]){ estado('err','Las columnas de «Movimientos» no son las esperadas («'+(hd[i]||'vacía')+'» en vez de «'+COLS[i]+'»). No muestro datos para no equivocarme. Avísame.',BTN_REI); return; } }
  if(!deCache && !colaLlego('Movimientos',sq)) return;   /* salió mientras un guardado iba en camino: se usa la que se pide al confirmarse */
  if(!deCache) HIST=null;   /* llegaron movimientos nuevos (de la app o del bot): «Últimos cambios» se vuelve a pedir */
  NUBE.mov={v:v, horas:(res&&res.payload&&res.payload.horas)||{}};   /* hora de cada fila que la tiene (bot/src/PanelWeb.js): va aparte para no cambiar los valores */
  colaVista();   /* arma los movimientos (desdeHoja) y llama a cargar() */
  if(deCache){ estado('on','Guardado en el teléfono ('+hora(deCache)+') · revisando cambios…',BTN_ACT); return; }
  ULT_LECTURA=ULT_OK=Date.now(); anotarFirma(INPUT.range,res);
  estado('on','Actualizado '+hora(ULT_LECTURA)+' · '+ALL.length.toLocaleString('es-CL')+' movimientos',BTN_ACT);
  colaEstado(); colaAndar();   /* si quedan guardados por mandar (p. ej. de antes de cerrar la app), siguen */
}

function fallo(err){
  var c=err&&err.code, hay=listo, sinRed=(err&&err.message==='sin conexión')||navigator.onLine===false;
  if(sinRed) estado('warn',hay?SIN_RED:'Sin conexión. Cuando vuelva, toca Reintentar.',BTN_REI);
  else if(c==='timeout') estado('warn','La planilla no respondió a tiempo'+(hay?'; muestro lo último que cargué':'')+'. Toca Reintentar; si sigue, avísame.',BTN_REI);
  else if(c==='tool_error') estado('err','No pude leer la planilla ('+(err.message||'sin detalle')+'). Toca Reintentar; si sigue, avísame.',BTN_REI);
  else if(c==='server_unavailable') estado('warn',(hay?'No pude actualizar: Google no responde. Muestro lo último que cargué.':'Google no responde.')+' Toca Reintentar en un rato.',BTN_REI);
  else estado('warn',ERR_LEER,BTN_REI);
  if(!hay) sinDatos();
}

function actualizar(){
  if(!PEDIR){ location.reload(); return; }
  estado('sync','Actualizando…',null);
  releer(INPUT.range);
}

/* ---------- Al día sola (casi en tiempo real) ----------
   Cada ~30 s con la app a la vista (y al volver a ella) pide solo la «firma» de cada hoja que muestra (bot/src/PanelWeb.js, panelWebFirmas_):
   si una cambió, relee esa hoja en silencio y redibuja sin perder pantalla ni scroll. Sin cambios no baja nada. */
var FIRMA={}, LEYENDO=0, SONDEO_MS=30000, ULT_SONDEO=0, SONDEANDO=false;
function anotarFirma(rg,res){ var p=res&&res.payload; if(p && typeof p==='object' && p.firma){ FIRMA[rg]=p.firma; localGuardar(rg,p); } }
function rangosVigilados(){ return [INPUT.range,'Config!A1:D20'].concat(HOJAS_AUX.map(function(h){ return h+'!A1:Z'; })); }
function sondear(forzar){
  var kv=hoyAlDia(); if(kv && listo){ if(clave===kv) clave=KHOY; if(PM.mes===kv) PM.mes=KHOY; recalcSaldos(); dibujar(); }   /* pasó la medianoche: lo del mes actual sigue en el mes actual */
  if(!PEDIR || !listo || SONDEANDO || LEYENDO || document.visibilityState==='hidden' || navigator.onLine===false) return;
  if(!forzar && Date.now()-Math.max(ULT_SONDEO,ULT_LECTURA)<SONDEO_MS-2000) return;
  SONDEANDO=true; ULT_SONDEO=Date.now();
  PEDIR('firmas',{spreadsheetId:INPUT.spreadsheetId, rangos:rangosVigilados()}).then(function(r){
    SONDEANDO=false; var f=(r&&r.payload&&r.payload.firmas)||{}, nada=true; ULT_OK=Date.now(); IDEM_OK=!!(r&&r.payload&&r.payload.idem);
    Object.keys(f).forEach(function(rg){ if(!f[rg]) return; if(!FIRMA[rg]){ FIRMA[rg]=f[rg]; return; } if(f[rg]!==FIRMA[rg]){ nada=false; releer(rg); } });
    if(nada && $('eDot').classList.contains('warn')) estado('on','Al día '+hora(ULT_OK)+' · '+ALL.length.toLocaleString('es-CL')+' movimientos',BTN_ACT);   /* se recuperó solo */
  },function(){ SONDEANDO=false;   /* sin red o Google lento: sigue con lo que tiene; el punto se pone amarillo y la línea solo si ya van ~2 min */
    if(!$('eDot').classList.contains('err')) estado('warn',navigator.onLine===false?SIN_RED:'No pude revisar si hay cambios (desde las '+hora(ULT_OK||ULT_LECTURA)+'). Lo reintento solo.',BTN_REI); });
}
/* ---------- Leer hojas: una sola puerta ----------
   leerRango pide un rango; releer lo pide y lo deja puesto («Movimientos» pasa por recibir; las demás hojas por ponerLeida).
   Lo usan el arranque, «Actualizar», el sondeo y, tras cada guardado confirmado, la cola (colaReleer, cola.js). */
function leerRango(rg){ return PEDIR('get_values',{spreadsheetId:INPUT.spreadsheetId, range:rg}); }
function ponerHoja(rg,v){ var h=rg.split('!')[0]; NUBE.aux[h]=v; if(colaHaySim()){ colaVista(); return; } AUXD[h]=v; if(h==='Cuentas'||h==='Cobros') recalcSaldos(); }
function ponerLeida(rg,res,sq){ var v=valoresDe(res); if(!v) return; if(!colaLlego(rg.split('!')[0],sq)) return; anotarFirma(rg,res); ponerHoja(rg,v); dibujar(); }
function releer(rg){
  var h=rg.split('!')[0], sq=colaPidio(h);   /* cada lectura lleva su número: una vieja que llega tarde no pisa a una nueva (cola.js) */
  LEYENDO++;
  leerRango(rg).then(function(r){ LEYENDO--; if(rg===INPUT.range) recibir(r,null,sq); else ponerLeida(rg,r,sq); },function(e){ LEYENDO--; colaNoLlego(h,sq,e); if(rg===INPUT.range) fallo(e); });
}

function sinDatos(){ if(!listo && !$('cargando').querySelector('.tokbox')) $('cargando').textContent='No pude leer la planilla. Toca «Reintentar» arriba o vuelve a abrir la app.'; }

/* ---------- Enchufe: endpoint de Apps Script con token ----------
   enchufeToken(token) devuelve la función que hace las peticiones: PEDIR(tool,input) → promesa con {payload}.
   PEDIR es null mientras no haya token. Para escribir se usa llamar() (escritura.js), que devuelve el payload. */
var PEDIR=null;
function leerToken(){ try{ return localStorage.getItem(TOKEN_KEY)||''; }catch(e){ return ''; } }
function guardarToken(t){ try{ if(t) localStorage.setItem(TOKEN_KEY,t); else localStorage.removeItem(TOKEN_KEY); }catch(e){} }
/* POST text/plain para evitar el preflight de CORS */
/* Tiempo máximo de espera: 25 s al leer; al escribir 90 s (cortar antes no detiene el guardado en la planilla y se arriesga un duplicado) */
var ESPERA_LEER=25000, ESPERA_ESCRIBIR=90000;
function enchufeToken(tok){
  function run(tool,input){
    var ctl=window.AbortController?new AbortController():null, ms=(tool==='get_values'||tool==='firmas')?ESPERA_LEER:ESPERA_ESCRIBIR, venc=false;
    var tm=ctl?setTimeout(function(){ venc=true; ctl.abort(); },ms):null;
    var cuerpo=JSON.stringify({token:tok, web:{tool:tool, input:input}});
    /* keepalive: un guardado chico termina de salir aunque se cierre la app justo después de tocar «Guardar» */
    return fetch(ENDPOINT,{method:'POST', headers:{'Content-Type':'text/plain;charset=utf-8'}, body:cuerpo, signal:ctl?ctl.signal:undefined, keepalive:tool==='panel' && cuerpo.length<30000})
      .then(function(r){ if(!r.ok) throw {code:'server_unavailable', message:'HTTP '+r.status}; return r.json(); },function(e){
        if(venc) throw {code:'timeout', message:tool==='get_values'?'la planilla no respondió en '+(ms/1000)+' s':'la planilla no respondió en '+(ms/1000)+' s; puede que sí se haya guardado: revisa antes de reintentar'};
        throw {code:'server_unavailable', message:navigator.onLine===false?'sin conexión':'no pude conectar'}; })
      .then(function(r){ clearTimeout(tm); return r; },function(e){ clearTimeout(tm); if(venc && e && e.code!=='timeout') e={code:'timeout', message:'la planilla no respondió a tiempo'}; throw e; })
      .then(function(r){
        /* resp: la planilla respondió (ese guardado NO se hizo); sin resp no se sabe si alcanzó a guardarse (cola.js) */
        if(r.error==='token'){ if(leerToken()===tok){ guardarToken(''); pedirToken('El token guardado ya no es válido. Pégalo de nuevo.'); } throw {code:'tool_error', message:'token no válido', resp:true}; }
        if(r.error) throw {code:r.error==='ocupado'?'server_unavailable':'tool_error', message:r.mensaje||r.error, resp:true, err:r.error};
        return {payload:r.payload};
      });
  }
  return run;
}
function pedirToken(msg){
  var c=$('cargando'); c.hidden=false; c.innerHTML='';
  var b=el('div','tokbox'); b.appendChild(el('h2',null,'Conectar con tu planilla'));
  b.appendChild(el('p',null,msg||'Pega el token del panel (te llegó por Telegram). Se guarda solo en este celular; no tendrás que volver a ponerlo.'));
  var i=document.createElement('input'); i.type='password'; i.autocomplete='off'; i.placeholder='Token'; i.setAttribute('aria-label','Token del panel'); b.appendChild(i);
  var ok=el('button','btn pri','Conectar'); b.appendChild(ok);
  var nota=el('p','ayuda',''); b.appendChild(nota);
  ok.addEventListener('click',function(){
    var t=i.value.trim(); if(t.length<20){ nota.textContent='Ese token se ve incompleto.'; return; }
    ok.disabled=true; ok.textContent='Probando…'; nota.textContent='';
    enchufeToken(t)('get_values',{spreadsheetId:INPUT.spreadsheetId, range:'Config!A1:B2'}).then(function(){
      guardarToken(t); c.innerHTML=''; c.textContent='Cargando tus movimientos…'; iniciar(enchufeToken(t));
    },function(e){ ok.disabled=false; ok.textContent='Conectar'; nota.textContent=(e&&e.message==='token no válido')?'El token no es válido.':'No pude conectar: '+((e&&e.message)||e); });
  });
  c.appendChild(b); setTimeout(function(){ i.focus(); },50);
}
/* ---------- Datos en el teléfono (IndexedDB «finanzas») ----------
   Cada hoja que llega de la nube se guarda tal cual ({values, horas, firma}). Al abrir la app se dibuja al instante con eso y, en
   segundo plano, se pregunta la firma de cada hoja: solo se baja lo que cambió (si la consulta de firmas falla, se baja todo, como antes).
   Abierta desde Telegram (#mov=…) no usa lo guardado: el movimiento recién avisado aún no está ahí. Aquí se guarda solo lo que dijo la
   nube (nunca un cambio aún sin confirmar: esos viven en la cola, cola.js). Editar sigue verificando contra la nube (si algo cambió,
   la planilla lo rechaza y la app vuelve a lo que dice la planilla). */
var LOCAL={db:null, ver:1};
function localAbrir(){
  return new Promise(function(ok){
    try{ var r=indexedDB.open('finanzas',1); r.onupgradeneeded=function(){ r.result.createObjectStore('hojas'); };
      r.onsuccess=function(){ LOCAL.db=r.result; ok(); }; r.onerror=function(){ ok(); }; r.onblocked=function(){ ok(); }; }catch(e){ ok(); }
    setTimeout(ok,1500);   /* si IndexedDB no responde, la app sigue sin lo guardado */
  });
}
function localGuardar(rg,p){
  if(!LOCAL.db || !p || !p.values || !p.firma) return;
  try{ LOCAL.db.transaction('hojas','readwrite').objectStore('hojas').put({p:{values:p.values, horas:p.horas||null, firma:p.firma}, t:Date.now(), id:INPUT.spreadsheetId, v:LOCAL.ver},rg); }catch(e){}
}
function localLeer(){
  return new Promise(function(ok){
    if(!LOCAL.db) return ok({});
    try{ var out={}, c=LOCAL.db.transaction('hojas','readonly').objectStore('hojas').openCursor();
      c.onsuccess=function(){ var cur=c.result; if(!cur) return ok(out); var x=cur.value; if(x && x.id===INPUT.spreadsheetId && x.v===LOCAL.ver && x.p && x.p.firma) out[cur.key]=x; cur.continue(); };
      c.onerror=function(){ ok({}); }; }catch(e){ ok({}); }
    setTimeout(function(){ ok({}); },3000);
  });
}
/* Dibuja con lo guardado; devuelve true si había Movimientos */
function desdeLocal(C){
  var mov=C[INPUT.range]; if(!mov) return false;
  rangosVigilados().forEach(function(rg){ var x=C[rg]; if(!x || rg===INPUT.range) return; ponerHoja(rg,x.p.values); FIRMA[rg]=x.p.firma; });
  FIRMA[INPUT.range]=mov.p.firma; recibir({payload:mov.p},mov.t);
  return listo;
}
/* En segundo plano: baja solo las hojas cuya firma cambió (o que no estaban guardadas) */
function sincronizar(C){
  var R=rangosVigilados(), mov=false; SONDEANDO=true; ULT_SONDEO=Date.now();
  function leer(rg){ if(rg===INPUT.range) mov=true; releer(rg); }
  function fin(){ SONDEANDO=false; if(!mov){ ULT_LECTURA=ULT_OK=Date.now(); estado('on','Al día '+hora(ULT_LECTURA)+' · '+ALL.length.toLocaleString('es-CL')+' movimientos',BTN_ACT); colaEstado(); colaAndar(); } }   /* si se relee Movimientos, recibir() pone «Actualizado» (y sigue con la cola) */
  PEDIR('firmas',{spreadsheetId:INPUT.spreadsheetId, rangos:R}).then(function(r){
    var f=(r&&r.payload&&r.payload.firmas)||{}; IDEM_OK=!!(r&&r.payload&&r.payload.idem);
    R.forEach(function(rg){ if(!C[rg] || !f[rg] || f[rg]!==C[rg].p.firma) leer(rg); });
    fin();
  },function(){ R.forEach(leer); fin(); });
}
function iniciar(pedir){
  PEDIR=pedir;
  if(/mov=/.test(ENLACE) || !window.indexedDB){ iniciarRed(); return; }
  localAbrir().then(localLeer).then(function(C){
    var ok=false; try{ ok=desdeLocal(C); }catch(e){ console.warn(e); }
    if(ok) sincronizar(C); else iniciarRed();
  });
}
/* Sin datos guardados: baja todas las hojas */
function iniciarRed(){ rangosVigilados().forEach(releer); }
