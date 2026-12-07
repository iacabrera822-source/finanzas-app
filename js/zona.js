/* Zona de ingreso fija abajo (Ignacio, 7-dic-2026): al llenar un panel el teclado del celular no estorba. El formulario queda arriba
   (se desplaza solo) y abajo aparece lo que corresponde al campo tocado:
   - monto (todo campo numérico): teclado propio con 000 y calculadora (+ − × ÷), sin el teclado del sistema;
   - lista (todo <select>): grilla con las opciones; «Categoría» con su «Subcategoría» al lado: categorías a la izquierda y, al tocar una,
     sus subcategorías a la derecha;
   - texto: el teclado del sistema, con el panel encima (viewport interactive-widget=resizes-content en index.html).
   Transversal: no hay que tocar los formularios. Los <select> siguen en su lugar (el código lee .value y escucha change/input) pero no
   abren la lista nativa (clase .zsel); los numéricos llevan inputmode=none. Elegir o teclear escribe en el campo y dispara input/change.
   Sin avance automático entre campos (Ignacio). Un <select data-nativo> o un input data-nativo se queda como siempre. */
var ZN={z:null, campo:null, firma:null, dec:false, exp:'', sel:null};

/* ---------- Qué campos usan la zona ---------- */
function znEsNum(t){ return !!(t && t.tagName==='INPUT' && !t.readOnly && !t.disabled && !t.hasAttribute('data-nativo') && (t.type==='number' || !!t.dataset.zn || /^(numeric|decimal)$/.test(t.getAttribute('inputmode')||''))); }
function znEsTexto(t){ return !!(t && (t.tagName==='TEXTAREA' || (t.tagName==='INPUT' && !/^(checkbox|radio|button|submit|range|color|file|hidden|date|month|time)$/.test(t.type)))); }
function znPrep(t){   /* antes de enfocarlo: sin teclado del sistema (se recuerda si era con decimales) */
  var m=t.getAttribute('inputmode'); if(m && m!=='none') t.dataset.zn=m; else if(!t.dataset.zn) t.dataset.zn='numeric';
  if(m!=='none') t.setAttribute('inputmode','none');
}
function znMejorar(n){
  if(n.nodeType!==1) return;
  var S=n.tagName==='SELECT'?[n]:n.querySelectorAll('select'), I=n.tagName==='INPUT'?[n]:n.querySelectorAll('input');
  for(var i=0;i<S.length;i++) if(!S[i].hasAttribute('data-nativo')) S[i].classList.add('zsel');
  for(var j=0;j<I.length;j++) if(znEsNum(I[j])) znPrep(I[j]);
}
/* Etiqueta del campo: el texto de su <label> (o aria-label) */
function znEtq(t){
  var lb=t.closest('label'), s=lb && lb.querySelector('span');
  return ((s && s.textContent) || t.getAttribute('aria-label') || (lb && lb.textContent) || '').trim();
}

/* ---------- La zona ---------- */
function znZona(){
  if(ZN.z) return ZN.z;
  var z=el('div','zona'); z.id='zona'; z.hidden=true; z.setAttribute('role','dialog'); z.setAttribute('aria-label','Zona de ingreso');
  ['pointerdown','mousedown'].forEach(function(t){ z.addEventListener(t,function(e){ e.preventDefault(); }); });   /* tocar la zona no quita el foco del campo */
  document.body.appendChild(z); ZN.z=z; return z;
}
function znCab(z,tit,der,edit){
  var c=el('div','zcab'); c.appendChild(el('b',null,tit||''));
  var d=el('span','zder',der||''); d.id='znDer'; c.appendChild(d);
  if(edit){ var e=el('button','zx','✏️'); e.type='button'; e.setAttribute('aria-label',edit.t); e.addEventListener('click',function(){ znCerrar(); edit.fn(); }); c.appendChild(e); }
  var x=el('button','zx','✕'); x.type='button'; x.setAttribute('aria-label','Cerrar'); x.addEventListener('click',function(){ znCerrar(); }); c.appendChild(x);
  z.appendChild(c);
}
function znMostrar(foco){
  var z=ZN.z; z.hidden=false; document.body.classList.add('zona-on');
  document.documentElement.style.setProperty('--zona',z.offsetHeight+'px');
  if(foco) requestAnimationFrame(function(){ try{ foco.scrollIntoView({block:'nearest'}); }catch(e){} });
}
function znCerrar(){
  var t=ZN.campo; ZN.campo=null; ZN.sel=null; ZN.firma=null;
  if(ZN.z){ ZN.z.hidden=true; ZN.z.innerHTML=''; }
  document.body.classList.remove('zona-on'); document.documentElement.style.removeProperty('--zona');
  if(t && document.contains(t)){ t.dispatchEvent(new Event('change',{bubbles:true})); if(document.activeElement===t) t.blur(); }
}
function znAbierta(){ return !!(ZN.z && !ZN.z.hidden); }

/* ---------- Teclado de montos (con calculadora) ---------- */
function znFirma(t){ return {id:t.id, din:t.dataset.in||'', di:t.dataset.i||'', dj:t.dataset.j||''}; }
/* Si el panel se redibujó (p. ej. Registrar pago o Partes), vuelve a encontrar el mismo campo */
function znCampo(){
  var t=ZN.campo; if(!t) return null; if(document.contains(t)) return t;
  var f=ZN.firma, n=null;
  if(f && f.id) n=document.getElementById(f.id);
  else if(f && f.din) n=document.querySelector('input[data-in="'+f.din+'"]'+(f.di?'[data-i="'+f.di+'"]':'')+(f.dj?'[data-j="'+f.dj+'"]':''));
  if(n){ ZN.campo=n; znPrep(n); try{ n.focus({preventScroll:true}); }catch(e){} }
  return n;
}
/* Valor del campo → expresión interna (dígitos, «,» decimal) */
function znDeValor(t){
  var v=String(t.value||'').trim(); if(t.type==='number') v=v.replace('.',','); else v=v.replace(/\./g,'');
  v=v.replace(/[^\d,\-]/g,''); var neg=v.charAt(0)==='-'; v=v.replace(/-/g,'');
  if(!ZN.dec) v=v.split(',')[0];
  return (neg?'-':'')+v;
}
var ZN_OPS='+−×÷';
function znEval(x){
  var s=x.replace(/[+−×÷,]$/,'').replace(/−/g,'-').replace(/×/g,'*').replace(/÷/g,'/').replace(/,/g,'.');
  if(!/^-?(\d+(\.\d+)?)([+\-*\/]\d+(\.\d+)?)*$/.test(s)) return null;
  var v=Function('return ('+s+')')(); return isFinite(v)?v:null;   /* solo dígitos y + − × ÷ (validado arriba) */
}
function znTieneOp(x){ return /[+−×÷]/.test(x.slice(1)); }
function znNum(v){ return (ZN.dec?Math.round(v*100)/100:Math.round(v)); }
function znExpDe(v){ return String(znNum(v)).replace('.',','); }
function znVerExp(x){ return x.replace(/\d+/g,function(d,i,s){ return s.charAt(i-1)===','?d:fmt.format(+d); }).replace(/([+−×÷])/g,' $1 '); }
function znEscribir(){
  var t=znCampo(); if(!t) return; var x=ZN.exp, v=znEval(x), s;
  if(v==null) s=(x==='-'||x==='')?'':t.value;
  else if(!znTieneOp(x) && t.maxLength>0) s=x.replace(/[^\d]/g,'');     /* «Últimos 4 dígitos»: tal cual, con ceros adelante */
  else if(t.type==='number') s=String(znNum(v));
  else if(ZN.dec) s=String(znNum(v)).replace('.',',')+(!znTieneOp(x) && /,$/.test(x)?',':'');
  else s=fmt.format(znNum(v));
  if(t.value!==s){ t.value=s; t.dispatchEvent(new Event('input',{bubbles:true})); }
  var d=$('znDer'); if(d) d.textContent=znTieneOp(x)?znVerExp(x)+(v!=null?' = '+fmt.format(znNum(v)):''):'';
}
function znTecla(k){
  var x=ZN.exp, ult=x.slice(-1), num=x.split(/[+−×÷]/).pop();
  if(/^\d+$/.test(k)){ if(num==='0'||num==='-0'){ x=x.slice(0,-1); num=num.slice(0,-1); } if(!num || num==='-'){ if(/^0+$/.test(k)) k='0'; } x+=k; }
  else if(k===','){ if(ZN.dec && num.indexOf(',')<0) x+=(num?'':'0')+','; }
  else if(ZN_OPS.indexOf(k)>=0){ if(!x || x==='-'){ x=k==='−'?'-':''; } else if(ZN_OPS.indexOf(ult)>=0 || ult===',') x=x.slice(0,-1)+k; else x+=k; }
  else if(k==='⌫') x=x.slice(0,-1);
  else if(k==='='){ var v=znEval(x); x=v==null?x:znExpDe(v); }
  else if(k==='ok'){ var w=znEval(x); ZN.exp=w==null?'':znExpDe(w); znEscribir(); znCerrar(); return; }
  ZN.exp=x; znEscribir();
}
function znTeclado(t){
  if(ZN.campo===t && znAbierta()) return;
  var z=znZona(); z.innerHTML=''; ZN.sel=null; ZN.campo=t; ZN.firma=znFirma(t); ZN.dec=t.dataset.zn==='decimal'; ZN.exp=znDeValor(t);
  znCab(z,znEtq(t)||'Monto','');
  var g=el('div','zkeys'), K=['1','2','3','÷','⌫','4','5','6','×','=','7','8','9','−','ok','000','0',ZN.dec?',':'00','+'];
  K.forEach(function(k){
    var b=el('button','zk'+(ZN_OPS.indexOf(k)>=0||k==='='||k==='⌫'?' op':'')+(k==='ok'?' ok':''),k==='ok'?'Listo':k); b.type='button'; b.dataset.k=k;
    if(k==='⌫') b.setAttribute('aria-label','Borrar'); g.appendChild(b); });
  g.addEventListener('click',function(e){ var b=e.target.closest('button'); if(b) znTecla(b.dataset.k); });
  z.appendChild(g); znMostrar(t.closest('label')||t);
}

/* ---------- Listas (grilla) ---------- */
function znOpciones(s){   /* sin los textos de relleno «(elige…)» */
  return [].slice.call(s.options).filter(function(o){ return !o.disabled && !(o.value==='' && /^\(?\s*elige/i.test(o.textContent)); });
}
function znReales(s){ return s?[].slice.call(s.options).filter(function(o){ return o.value!=='' && o.value!=='__otra' && !o.disabled; }):[]; }
function znEsCat(s){ return /^categor[ií]a$/i.test(znEtq(s)); }
/* La «Subcategoría» que va con una «Categoría»: el siguiente <select> con esa etiqueta, en el mismo panel */
function znSubDe(s){
  var raiz=s.closest('.ficha')||document, L=raiz.querySelectorAll('select.zsel'), i=[].indexOf.call(L,s);
  for(var j=i+1;j<L.length && j<=i+2;j++) if(/^subcategor/i.test(znEtq(L[j]))) return L[j];
  return null;
}
function znUsable(s){ return !!(s && !s.disabled && s.offsetParent && znReales(s).length); }
function znElegir(s,v){ s.value=v; s.dispatchEvent(new Event('input',{bubbles:true})); s.dispatchEvent(new Event('change',{bubbles:true})); }
function znBoton(o,on,mas){ var b=el('button','zop'+(on?' on':''),o.textContent+(mas?' ›':'')); b.type='button'; b.dataset.v=o.value; if(on) b.setAttribute('aria-pressed','true'); return b; }
function znLista(s){
  var z=znZona(); ZN.campo=null; ZN.sel=s; z.innerHTML='';
  var cat=znEsCat(s), tipo=cat && typeof ctSincronizarSelect==='function'?ctSincronizarSelect(s):null;   /* orden fijo de la pantalla Categorías */
  var sub=cat?znSubDe(s):null, edit=tipo?{t:'Editar categorías', fn:function(){ abrirCategorias(tipo); }}:null;
  znCab(z,znEtq(s)||'Elige',null,edit);
  if(!sub){
    var L=znOpciones(s), largo=L.some(function(o){ return o.textContent.length>16; }), g=el('div','zgrid'+(largo?' c2':''));
    L.forEach(function(o){ g.appendChild(znBoton(o,o.value===s.value && o.selected)); });
    g.addEventListener('click',function(e){ var b=e.target.closest('button'); if(!b) return; var t=ZN.sel; znCerrar(); znElegir(t,b.dataset.v); });
    z.appendChild(g); znMostrar(s.closest('label')||s); return;
  }
  /* Dos columnas: categorías a la izquierda; al tocar una se elige y a la derecha aparecen sus subcategorías */
  var dos=el('div','zdos'), izq=el('div','zcol'), der=el('div','zcol der'); dos.appendChild(izq); dos.appendChild(der); z.appendChild(dos);
  var sc=znCatsSubs();
  function pintar(cs,ss){
    izq.innerHTML=''; der.innerHTML='';
    znOpciones(cs).forEach(function(o){ izq.appendChild(znBoton(o,o.value===cs.value && !!cs.value,!!(sc && sc[o.value]))); });
    if(tipo && cs.value && cs.value!=='__otra') ctSincronizarSub(cs.value,ss,tipo);
    if(znUsable(ss)) znOpciones(ss).forEach(function(o){ der.appendChild(znBoton(o,o.value===ss.value && !!cs.value)); });
    else der.appendChild(el('div','zvac',cs.value && cs.value!=='__otra'?'Sin subcategorías':'Elige una categoría'));
  }
  pintar(s,sub);
  izq.addEventListener('click',function(e){
    var b=e.target.closest('button'); if(!b) return; var cs=ZN.sel, raiz=cs.closest('.ficha')||document, i=[].indexOf.call(raiz.querySelectorAll('select.zsel'),cs);
    znElegir(cs,b.dataset.v);
    var c2=raiz.querySelectorAll('select.zsel')[i]; if(!c2 || !document.contains(c2)) c2=cs;    /* el panel pudo redibujarse */
    var s2=znSubDe(c2);
    if(b.dataset.v==='__otra' || !znUsable(s2)){ znCerrar(); return; }
    ZN.sel=c2; pintar(c2,s2);
  });
  der.addEventListener('click',function(e){ var b=e.target.closest('button'); if(!b) return; var s2=znSubDe(ZN.sel); znCerrar(); if(s2) znElegir(s2,b.dataset.v); });
  znMostrar(s.closest('label')||s);
}
/* Qué categorías tienen subcategorías (para la «›»): lo da la pantalla de Categorías si existe */
function znCatsSubs(){ return typeof catsConSubs==='function'?catsConSubs():null; }

/* ---------- Eventos (en toda la app) ---------- */
function znSelDe(e){
  var t=e.target; if(!t || !t.closest) return null;
  if(t.tagName==='SELECT') return t.classList.contains('zsel') && !t.disabled?t:null;
  if(t.closest('input,textarea,button,a,.zona')) return null;
  var lb=t.closest('label'), c=lb && lb.control;
  if(c) return c.tagName==='SELECT' && c.classList.contains('zsel') && !c.disabled?c:null;
  for(var n=t,k=0;n && n.querySelectorAll && k<3;n=n.parentElement,k++){
    var L=n.querySelectorAll('select.zsel');
    for(var i=0;i<L.length;i++){ var r=L[i].getBoundingClientRect(); if(!L[i].disabled && r.width && e.clientX>=r.left && e.clientX<=r.right && e.clientY>=r.top && e.clientY<=r.bottom) return L[i]; }
  }
  return null;
}
function znIniciar(){
  znMejorar(document.body);
  new MutationObserver(function(ms){
    ms.forEach(function(m){
      if(m.type==='attributes'){ var t=m.target; if(znEsNum(t) && t.getAttribute('inputmode')!=='none') znPrep(t); return; }
      for(var i=0;i<m.addedNodes.length;i++) znMejorar(m.addedNodes[i]);
    });
    if(znAbierta() && ((ZN.campo && !znCampo()) || (ZN.sel && !document.contains(ZN.sel)))) znCerrar();   /* se cerró el panel */
  }).observe(document.body,{childList:true, subtree:true, attributes:true, attributeFilter:['inputmode']});
  document.addEventListener('pointerdown',function(e){ if(znEsNum(e.target)) znPrep(e.target); },true);
  document.addEventListener('click',function(e){
    var s=znSelDe(e); if(s){ e.preventDefault(); e.stopPropagation(); znLista(s); return; }
    if(znEsNum(e.target) && ZN.campo!==e.target) znTeclado(e.target);
  },true);
  document.addEventListener('focusin',function(e){
    var t=e.target;
    if(znEsNum(t)){ znPrep(t); znTeclado(t); return; }
    if(znEsTexto(t)){ if(znAbierta()) znCerrar(); document.body.classList.add('tecleando'); }
  });
  document.addEventListener('focusout',function(e){ if(znEsTexto(e.target)) document.body.classList.remove('tecleando'); });
  document.addEventListener('keydown',function(e){
    if(e.key==='Escape' && znAbierta()){ e.preventDefault(); e.stopImmediatePropagation(); znCerrar(); return; }
    var t=e.target;
    if(t.tagName==='SELECT' && t.classList.contains('zsel') && /^(Enter| |ArrowDown)$/.test(e.key)){ e.preventDefault(); znLista(t); return; }
    if(ZN.campo && t===ZN.campo && !e.ctrlKey && !e.metaKey){   /* teclado físico (computador): sigue funcionando */
      var k=e.key==='Enter'?'ok':e.key==='Backspace'?'⌫':e.key==='*'?'×':e.key==='/'?'÷':e.key==='-'?'−':e.key==='.'?',':e.key;
      if(/^(\d|ok|⌫|×|÷|−|\+|,|=)$/.test(k)){ e.preventDefault(); znTecla(k); }
    }
  },true);
}
