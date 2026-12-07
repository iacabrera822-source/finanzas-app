/* Chat de la app: un globito 💬 sobre el «+», en toda la app. Solo para PREGUNTAR («¿cuánto gasto en promedio en comida los últimos meses?»)
   y subir pantallazos del banco; nunca cambia lo registrado. App → endpoint (PanelApi «preguntar», bot/src/ChatApp.js) → Claude → respuesta
   (~5-15 s). Un pantallazo se compara con la planilla y, si falta algo, un botón lo agrega a Por revisar (como el bot de Telegram).
   La conversación dura mientras la app esté abierta (sessionStorage). */
var CHAT={msgs:[], ocupado:false}, CHAT_KEY='finanzas.chat';
try{ CHAT.msgs=JSON.parse(sessionStorage.getItem(CHAT_KEY)||'[]')||[]; }catch(e){ CHAT.msgs=[]; }
var CHAT_EJ=['¿Cuánto gasté en comida este mes?','¿Cuánto gasto en promedio en transporte los últimos 3 meses?','¿Cuánto debo en las tarjetas?','¿Cuáles fueron mis 5 gastos más grandes del mes pasado?'];
function chatGuardar(){ try{ sessionStorage.setItem(CHAT_KEY,JSON.stringify(CHAT.msgs.slice(-30))); }catch(e){} }
function pintarChatB(){ var b=$('chatB'); if(b) b.classList.toggle('on',!!(listo && PEDIR)); }
/* **negrita** y saltos de línea; el resto, texto escapado */
function chatHTML(t){ return String(t||'').replace(/[&<>"']/g,function(x){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]; }).replace(/\*\*([^*\n]+)\*\*/g,'<b>$1</b>').replace(/\n/g,'<br>'); }
function abrirChat(){
  if(CAPAS.length) return;
  var box=hojaBase('Pregúntale a tu planilla','Solo responde: no cambia nada de lo registrado'), L=el('div','chat-l'); box.appendChild(L); box.classList.add('chat');
  var pie=el('div','chat-pie'), inp=document.createElement('textarea'), fot=el('button','btn chat-f','📎'), env=el('button','btn pri chat-e','➤'), fi=document.createElement('input');
  inp.rows=1; inp.placeholder='Escribe tu pregunta'; inp.setAttribute('aria-label','Tu pregunta');
  fot.type=env.type='button'; fot.setAttribute('aria-label','Subir un pantallazo del banco'); env.setAttribute('aria-label','Enviar');
  fi.type='file'; fi.accept='image/*'; fi.hidden=true;
  pie.appendChild(fot); pie.appendChild(inp); pie.appendChild(env); pie.appendChild(fi); box.appendChild(pie); fijarPie(pie);
  function pintar(){
    L.innerHTML='';
    if(!CHAT.msgs.length){
      L.appendChild(el('div','ayuda','Pregúntame por tus gastos, ingresos, promedios o saldos, o sube un pantallazo del banco y te digo qué falta en la planilla.'));
      var ej=el('div','chat-ej'); CHAT_EJ.forEach(function(t){ var b=el('button','btn',t); b.type='button'; b.addEventListener('click',function(){ inp.value=t; enviar(); }); ej.appendChild(b); }); L.appendChild(ej);
    }
    CHAT.msgs.forEach(function(m){
      var d=el('div','chat-m '+(m.rol==='yo'?'yo':'app')+(m.err?' err':'')); d.innerHTML=chatHTML(m.texto);
      if(m.clave && m.faltan){ var b=el('button','btn pri',m.hecho?'✓ Agregados a Por revisar':'Agregar '+(m.faltan>1?'los '+m.faltan+' que faltan':'el que falta')+' a Por revisar'); b.type='button'; b.disabled=!!m.hecho;
        b.addEventListener('click',function(){ agregar(m,b); }); d.appendChild(b); }
      L.appendChild(d);
    });
    if(CHAT.ocupado) L.appendChild(el('div','chat-m app pens','Pensando…'));
    setTimeout(function(){ var f=box.closest('.ficha')||box; f.scrollTop=f.scrollHeight; },0);
  }
  function pedir(datos,yo){
    CHAT.msgs.push(yo); CHAT.ocupado=true; env.disabled=fot.disabled=true; chatGuardar(); pintar();
    llamar('panel',{accion:'preguntar', datos:datos}).then(function(r){
      r=r||{}; CHAT.msgs.push({rol:'app', texto:r.respuesta||'No tengo respuesta para eso.', clave:r.clave||'', faltan:r.faltan||0});
    },function(e){ CHAT.msgs.push({rol:'app', err:true, texto:'No pude responder: '+((e&&e.message)||e)+'. Intenta de nuevo.'}); })
    .then(function(){ CHAT.ocupado=false; env.disabled=fot.disabled=false; chatGuardar(); if(box.isConnected) pintar(); });
  }
  function enviar(){
    var t=inp.value.trim(); if(!t || CHAT.ocupado) return; inp.value=''; ajustar();
    var hist=CHAT.msgs.filter(function(m){ return !m.err; }).concat([{rol:'yo',texto:t}]).slice(-10).map(function(m){ return {rol:m.rol, texto:m.texto}; });
    pedir({mensajes:hist},{rol:'yo',texto:t});
  }
  function agregar(m,b){
    b.disabled=true; b.textContent='Agregando…';
    llamar('panel',{accion:'pantallazoAgregar', datos:{clave:m.clave}}).then(function(r){
      m.hecho=true; CHAT.msgs.push({rol:'app', texto:'Listo: '+((r&&r.agregados)||0)+' en Por revisar (también te llegan por Telegram).'}); chatGuardar(); pintar(); actualizar();
    },function(e){ b.disabled=false; b.textContent='Reintentar'; aviso('No se pudo agregar: '+((e&&e.message)||e),'error'); });
  }
  function ajustar(){ inp.style.height='auto'; inp.style.height=Math.min(120,inp.scrollHeight)+'px'; }
  inp.addEventListener('input',ajustar);
  inp.addEventListener('keydown',function(e){ if(e.key==='Enter' && !e.shiftKey){ e.preventDefault(); enviar(); } });
  env.addEventListener('click',enviar);
  fot.addEventListener('click',function(){ if(!CHAT.ocupado) fi.click(); });
  fi.addEventListener('change',function(){
    var f=fi.files&&fi.files[0]; fi.value=''; if(!f) return;
    chatImagen(f).then(function(img){ var t=inp.value.trim(); inp.value=''; ajustar(); pedir({imagen:img, texto:t},{rol:'yo',texto:'📷 Pantallazo'+(t?': '+t:'')}); },
      function(){ aviso('No pude leer esa imagen.','error'); });
  });
  pintar(); setTimeout(function(){ inp.focus(); },80);
}
/* La imagen se achica en el teléfono (máx. 1600 px, JPEG) antes de subirla */
function chatImagen(f){
  return new Promise(function(ok,mal){
    var u=URL.createObjectURL(f), im=new Image();
    im.onload=function(){ var k=Math.min(1,1600/Math.max(im.width,im.height)), c=document.createElement('canvas'); c.width=Math.round(im.width*k); c.height=Math.round(im.height*k);
      c.getContext('2d').drawImage(im,0,0,c.width,c.height); URL.revokeObjectURL(u); ok({mime:'image/jpeg', b64:c.toDataURL('image/jpeg',0.85).split(',')[1]}); };
    im.onerror=function(){ URL.revokeObjectURL(u); mal(); }; im.src=u;
  });
}
