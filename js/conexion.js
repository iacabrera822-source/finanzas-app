/* Barra de estado, lectura de la planilla por el endpoint de Apps Script con token, y pedir el token. */
/* ---------- Estado de la conexión ---------- */
function estado(clase,msg,boton){
  $('eDot').className='dot'+(clase?' '+clase:''); $('eMsg').textContent=msg;
  var b=$('eBtn'); if(boton){ b.hidden=false; b.textContent=boton.t; b.onclick=boton.f; } else b.hidden=true;
}
var BTN_ACT={t:'Actualizar',f:actualizar};

function valoresDe(res){
  var p=res&&res.payload;
  if(p===undefined && res && res.content && res.content[0] && typeof res.content[0].text==='string'){ try{ p=JSON.parse(res.content[0].text); }catch(e){ p=null; } }
  if(typeof p==='string'){ try{ p=JSON.parse(p); }catch(e){ return null; } }
  if(!p) return null;
  if(Array.isArray(p.values)) return p.values;
  if(p.content && Array.isArray(p.content.values)) return p.content.values;
  if(p.result && Array.isArray(p.result.values)) return p.result.values;
  return null;
}

function recibir(res){
  var v=valoresDe(res);
  if(!v){ estado('err','La planilla respondió en un formato que no reconozco.',BTN_ACT); return; }
  var hd=(v[0]||[]).map(function(x){return String(x).trim();});
  for(var i=0;i<COLS.length;i++){ if(hd[i]!==COLS[i]){ estado('err','Las columnas de «Movimientos» no son las esperadas («'+(hd[i]||'vacía')+'» en vez de «'+COLS[i]+'»). No muestro datos para no equivocarme.',BTN_ACT); return; } }
  var movs=[], malas=0;
  for(var j=1;j<v.length;j++){ var r=v[j]; if(!r||!r.length||!String(r[0]||'').trim()) continue; var m=desdeHoja(r,j+1); if(m) movs.push(m); else malas++; }
  cargar(movs, malas?(malas+' fila'+(malas>1?'s':'')+' con una fecha que no entiendo quedaron fuera.'):'');
  estado('on','En vivo · '+movs.length.toLocaleString('es-CL')+' movimientos · '+hora(Date.now()),BTN_ACT);
}

function fallo(err){
  var c=err&&err.code, hay=listo;
  if(c==='tool_error') estado('err','La planilla respondió con un error: '+(err.message||'sin detalle')+'.',BTN_ACT);
  else if(c==='server_unavailable') estado('warn',(hay?'No se pudo actualizar':'Google Sheets no responde')+'. Intenta de nuevo en un rato.',BTN_ACT);
  else estado('warn','No se pudo leer la planilla ('+(c||'error')+').',BTN_ACT);
  if(!hay) sinDatos();
}

function actualizar(){
  if(!MCP){ location.reload(); return; }
  estado('warn','Actualizando…',null);
  MCP.callTool(SRV,TOOL,INPUT).then(recibir,fallo);
}

function sinDatos(){ if(!listo && !$('cargando').querySelector('.tokbox')) $('cargando').textContent='No pude leer la planilla. Toca «Actualizar» o vuelve a abrir la app.'; }

/* ---------- Enchufe: endpoint de Apps Script con token ---------- */
function leerToken(){ try{ return localStorage.getItem(TOKEN_KEY)||''; }catch(e){ return ''; } }
function guardarToken(t){ try{ if(t) localStorage.setItem(TOKEN_KEY,t); else localStorage.removeItem(TOKEN_KEY); }catch(e){} }
/* POST text/plain para evitar el preflight de CORS */
function enchufeToken(tok){
  function run(tool,input){
    return fetch(ENDPOINT,{method:'POST', headers:{'Content-Type':'text/plain;charset=utf-8'}, body:JSON.stringify({token:tok, web:{tool:tool, input:input}})})
      .then(function(r){ if(!r.ok) throw {code:'server_unavailable', message:'HTTP '+r.status}; return r.json(); },function(e){ throw {code:'server_unavailable', message:'sin conexión'}; })
      .then(function(r){
        if(r.error==='token'){ if(leerToken()===tok){ guardarToken(''); pedirToken('El token guardado ya no es válido. Pégalo de nuevo.'); } throw {code:'tool_error', message:'token no válido'}; }
        if(r.error) throw {code:r.error==='ocupado'?'server_unavailable':'tool_error', message:r.mensaje||r.error};
        return {payload:r.payload};
      });
  }
  return {
    callTool:function(srv,tool,input){ return run(tool,input); },
    watchTool:function(srv,tool,input,handler){
      run(tool,input).then(function(r){ handler({type:'data',result:r}); },function(e){ handler({type:'error',error:e}); });
      return {unsubscribe:function(){}};
    }
  };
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
    enchufeToken(t).callTool(SRV,TOOL,{spreadsheetId:INPUT.spreadsheetId, range:'Config!A1:B2'}).then(function(){
      guardarToken(t); c.innerHTML=''; c.textContent='Cargando tus movimientos…'; iniciar(enchufeToken(t));
    },function(e){ ok.disabled=false; ok.textContent='Conectar'; nota.textContent=(e&&e.message==='token no válido')?'El token no es válido.':'No pude conectar: '+((e&&e.message)||e); });
  });
  c.appendChild(b); setTimeout(function(){ i.focus(); },50);
}
function iniciar(m){
  MCP=m;
  m.watchTool(SRV,TOOL,INPUT,function(ev){ if(ev.type==='data') recibir(ev.result); else fallo(ev.error); });
  m.watchTool(SRV,TOOL,{spreadsheetId:INPUT.spreadsheetId, range:'Config!A1:D20'},function(ev){
    if(ev.type!=='data') return; var v=valoresDe(ev.result); if(v){ AUXD.Config=v; if(listo&&vista==='pre') dibujar(); }
  });
  HOJAS_AUX.forEach(function(h){
    m.watchTool(SRV,TOOL,{spreadsheetId:INPUT.spreadsheetId, range:h+'!A1:Z'},function(ev){
      if(ev.type!=='data') return;                 /* si falla, el panel sigue con lo que tenga */
      var v=valoresDe(ev.result); if(!v) return;
      AUXD[h]=v; if(h==='Cuentas') recalcSaldos(); if(listo) dibujar();
    });
  });
}
