/* Mes contable (grupo 8, 6-dic-2026): en qué mes cuenta un movimiento para Estadísticas y Plan (columna «Mes», o.mc).
   Movimientos, Cuentas y saldos siguen en la fecha real. A mano: «Cuenta en» de la ficha (y un segundo paso: ¿solo este o regla?).
   Reglas: hoja «Plan», Tipo «Regla mes» (mismo formato que bot/src/MesContable.js: Nombre = texto, Categoría, Subcategoría,
   Monto = día, Medio «siguiente» (desde ese día) / «anterior» (hasta ese día), Estado). El bot las aplica a lo nuevo; aquí se
   crean, editan y borran (Estadísticas › «+ Regla» y Plan › Fijos) y se aplican a lo ya registrado desde que existe el bot (no a Money Manager). */
var REGLA_MES='Regla mes', MC_MAX=60;
function mcNorm(s){ return sinT(s).replace(/\s+/g,' ').trim(); }
function mcNombreMes(K){ return MESES[+K.slice(5,7)-1]+(K.slice(0,4)!==FHOY.slice(0,4)?' '+K.slice(0,4):''); }
/* La etiqueta de Estadísticas y Plan: la fecha real destacada */
function chipMc(o){
  var c=el('span','chip mc','↪ '+fechaCorta(o.fecha)+(o.fecha.slice(0,4)!==FHOY.slice(0,4)?' '+o.fecha.slice(0,4):''));
  c.setAttribute('aria-label','Fecha real '+fechaCorta(o.fecha)+'; cuenta en '+mcNombreMes(o.mc)); return c;
}
/* ---------- Reglas ---------- */
function reglaDe(p){
  var dia=Math.round(+String(p.Monto||'').replace(',','.'))||0;
  return {p:p, txt:mcNorm(p.Nombre), cat:mcNorm(p['Categoría']), sub:mcNorm(p['Subcategoría']), dia:dia, dir:/^ant/i.test(p.Medio||'')?-1:1,
    activa:!/paus/i.test(p.Estado||'') && dia>=1 && dia<=31 && !!(mcNorm(p.Nombre)||mcNorm(p['Categoría']))};
}
function reglasMes(){ return (AUXD.Plan?tablaObj(AUXD.Plan):[]).filter(function(p){ return p.Tipo===REGLA_MES; }).map(reglaDe); }
/* x: {fecha, cat, sub, desc, nota} */
function reglaCalza(r,x){
  if(!r.activa) return false;
  if((r.cat && r.cat!==mcNorm(x.cat)) || (r.sub && r.sub!==mcNorm(x.sub))) return false;
  if(r.txt && (mcNorm(x.desc)+' · '+mcNorm(x.nota)).indexOf(r.txt)<0) return false;
  var d=+x.fecha.slice(8); return r.dir>0?d>=r.dia:d<=r.dia;
}
function mcMonto(o){ return o.pend?'sin monto':pesos(Math.abs(o.monto)); }
function datosMc(o){ return {fecha:o.fecha, cat:o.m.cat, sub:o.m.sub, desc:o.m.desc, nota:o.m.nota}; }
function mesPorReglas(x,rs){ rs=rs||reglasMes(); for(var i=0;i<rs.length;i++) if(reglaCalza(rs[i],x)) return sumarMeses(x.fecha.slice(0,7),rs[i].dir); return x.fecha.slice(0,7); }
/* Al editar un movimiento: si cambió la fecha o la categoría, mandan las reglas; si no, conserva su mes contable */
function mesAlEditar(m,v){
  var k=v[0].slice(0,7);
  if(v[0]===m.fecha && v[2]===String(m.raw[2]||'') && v[3]===String(m.raw[3]||'')) return mesCont(m.raw[12],k);
  return mesPorReglas({fecha:v[0], cat:v[2], sub:v[3], desc:v[7], nota:v[4]});
}
function textoRegla(r){
  var q=[]; if(r.p['Categoría']) q.push(r.p['Categoría']+(r.p['Subcategoría']?' › '+r.p['Subcategoría']:'')); if(r.p.Nombre) q.push('solo si dice «'+r.p.Nombre+'»');
  return q.join(' · ')+(r.dir>0?' · desde el día ':' · hasta el día ')+r.dia+' → mes '+(r.dir>0?'siguiente':'anterior');
}
/* Ya registrados (desde que existe el bot) que calzan y siguen en su mes; y los que la regla movió */
function mcSinAplicar(r,salvo){ return ALL.filter(function(o){ return o!==salvo && o.m.fuente && o.tipo!=='T' && o.mc===o.k && reglaCalza(r,datosMc(o)); }); }
function mcMovidos(r){ return ALL.filter(function(o){ return o.m.fuente && o.tipo!=='T' && o.mc===sumarMeses(o.k,r.dir) && reglaCalza(r,datosMc(o)); }); }
/* ---------- Guardar ---------- */
function pasoMes(o,K){ var v=filaMov(o.m.raw); v[0]=o.fecha; v[12]=K; return {accion:'editar', datos:{id:o.m.id, antes:o.m.raw, despues:v}}; }
function pasoRegla(fila){ return {accion:'guardarAux', datos:{hoja:'Plan', columnas:PLAN_COLS, filas:[fila]}}; }
function mcLote(pasos,desc,bt){
  var t0=bt?bt.textContent:''; if(bt){ bt.disabled=true; bt.textContent='Guardando…'; }
  return llamar('panel',{accion:'lote',datos:{pasos:pasos}}).then(function(r){
    ULT={mov:true, c:r&&r.cambio, desc:desc, hojas:['Plan']}; actualizar(); return refrescarHoja('Plan');
  }).then(function(){ cerrarCapas(); dibujar(); aviso(desc,true); },
    function(e){ if(bt){ bt.disabled=false; bt.textContent=t0; } aviso('No se pudo guardar: '+(e&&e.message||e),'error'); });
}
/* ---------- Ficha: «Cuenta en [nov] [dic] [ene]» ---------- */
function fichaMesCont(dl,o){
  if(o.tipo==='T' || !o.m.raw) return;
  dl.appendChild(el('dt',null,'Cuenta en'));
  var dd=el('dd'), seg=el('div','seg mcseg'); seg.setAttribute('role','group'); seg.setAttribute('aria-label','Mes en que cuenta para Estadísticas y Plan');
  [-1,0,1].forEach(function(d){ var K=sumarMeses(o.k,d), b=el('button',null,MESC[+K.slice(5,7)-1]); b.type='button'; b.setAttribute('aria-pressed',o.mc===K);
    b.setAttribute('aria-label',mcNombreMes(K)+(d?'':' (su mes)')); b.addEventListener('click',function(){ if(o.mc!==K) mcElegir(o,K,b); }); seg.appendChild(b); });
  dd.appendChild(seg);
  dd.appendChild(el('div','ayudac',o.mc!==o.k?'En Estadísticas y Plan cuenta en '+mcNombreMes(o.mc)+'.':'Estadísticas y Plan. Movimientos y Cuentas siguen en su fecha.'));
  dl.appendChild(dd);
}
function mcElegir(o,K,bt){
  var desc=tituloNota(o)+' cuenta en '+mcNombreMes(K);
  if(K===o.k){ mcLote([pasoMes(o,K)],desc,bt); return; }           /* volver a su mes: al tiro, con Deshacer */
  var dir=K>o.k?1:-1, d=+o.fecha.slice(8);
  var box=hojaBase('Cuenta en '+mcNombreMes(K),tituloNota(o)+' · '+fechaCorta(o.fecha));
  box.appendChild(el('p','mcp','En Estadísticas y Plan cuenta en '+mcNombreMes(K)+'. En Movimientos y Cuentas sigue el '+fechaCorta(o.fecha)+'.'));
  box.appendChild(el('p','mcp','¿Y la próxima vez que llegue algo así?'));
  /* Si ya hay una regla igual (misma categoría, sin texto, misma dirección), se edita esa en vez de crear otra */
  var ya=reglasMes().filter(function(r){ return r.dir===dir && !r.txt && r.cat && r.cat===mcNorm(o.m.cat) && (!r.sub || r.sub===mcNorm(o.m.sub)); })[0];
  var acc=botones(box,[['Solo este',function(){ mcLote([pasoMes(o,K)],desc,acc.firstChild); }],
    [ya?'Siempre (ajustar regla)':'Siempre (crear regla)',function(){
      abrirReglaMes(ya?ya.p:null,{o:o, K:K, pre:ya?{dia:dir>0?Math.min(ya.dia,d):Math.max(ya.dia,d)}:{cat:o.m.cat, sub:'', txt:'', dia:d, dir:dir}}); }]]);
  fijarPie(acc);
}
/* ---------- Lista de reglas (Estadísticas › «+ Regla» y Plan › Fijos) ---------- */
function btnReglasMes(host){
  var n=reglasMes().length, b=el('button','btn link mcbtn','⚙️ Mes contable'+(n?' · '+n+' regla'+(n>1?'s':''):'')); b.type='button';
  b.setAttribute('aria-label','Mes contable: reglas para que un movimiento cuente en otro mes'); b.addEventListener('click',abrirReglasMes); host.appendChild(b); return b;
}
/* Regla sugerida del sueldo: la categoría de tus ingresos fijos activos, desde el día 25 (Ignacio, 6-dic-2026) */
function reglaSugerida(){
  var f=(AUXD.Fijos?tablaObj(AUXD.Fijos):[]).filter(function(x){ return x.Tipo==='Ingreso' && si(x.Activo) && x['Categoría']; })[0];
  return f?{cat:f['Categoría'], sub:f['Subcategoría']||'', txt:'', dia:25, dir:1}:null;
}
function tarjetaSugerida(host){
  if(reglasMes().length) return;
  var s=reglaSugerida(); if(!s) return;
  var c=el('div','info mcsug'); c.appendChild(el('span',null,'Nuevo: el sueldo que llega a fin de mes puede contar para el mes siguiente. Hasta crear la regla, cuenta en el mes en que llega.'));
  var b=el('button','btn pri','Crear «'+s.cat+' desde el día 25 → mes siguiente»'); b.type='button'; b.addEventListener('click',function(){ abrirReglaMes(null,{pre:s}); });
  c.appendChild(b); host.appendChild(c);
}
function abrirReglasMes(){
  var rs=reglasMes(), box=hojaBase('Mes contable','En qué mes cuenta cada movimiento en Estadísticas y Plan');
  box.appendChild(el('p','mcp','Movimientos y Cuentas siguen en la fecha real. Las reglas se aplican solas a lo nuevo; para uno solo, cámbialo en su ficha («Cuenta en»).'));
  var l=el('div','lcard');
  rs.forEach(function(r){
    var row=el('button','lrow mcrow'), pend=mcSinAplicar(r).length, mov=mcMovidos(r).length; row.type='button';
    row.appendChild(el('span',null,'📅'));
    var t=el('span'); t.appendChild(el('b',null,textoRegla(r)));
    t.appendChild(el('small',null,(r.activa?'':'Pausada · ')+mov+' movido'+(mov===1?'':'s')+(pend?' · '+pend+' sin aplicar':''))); row.appendChild(t);
    row.appendChild(el('span','go','›')); row.addEventListener('click',function(){ abrirReglaMes(r.p); }); l.appendChild(row);
  });
  if(rs.length) box.appendChild(l);
  else { box.appendChild(el('p','mcp','Todavía no tienes reglas.')); var s=reglaSugerida();
    if(s){ var bs=el('button','btn fanc','Sugerida: «'+s.cat+' desde el día 25 → mes siguiente»'); bs.type='button'; bs.addEventListener('click',function(){ abrirReglaMes(null,{pre:s}); }); box.appendChild(bs); } }
  fijarPie(botones(box,[['+ Regla',function(){ abrirReglaMes(null); }]]));
}
/* ---------- Una regla: crear = editar ---------- */
function mcCats(){
  var c={}; ['I','G'].forEach(function(t){ var x=catalogo(t); Object.keys(x).forEach(function(k){ var y=c[k]=c[k]||{n:0,subs:{}}; y.n+=x[k].n;
    Object.keys(x[k].subs).forEach(function(s){ y.subs[s]=(y.subs[s]||0)+x[k].subs[s]; }); }); });
  return c;
}
/* p: fila de Plan (editar) o null (nueva). opt: {pre:{cat,sub,txt,dia,dir}, o: movimiento de la ficha, K: su mes elegido} */
function abrirReglaMes(p,opt){
  opt=opt||{}; var nueva=!p, r0=p?reglaDe(p):null, pre=opt.pre||{};
  var V={cat:pre.cat!=null?pre.cat:(p?p['Categoría']:''), sub:pre.sub!=null?pre.sub:(p?p['Subcategoría']:''), txt:pre.txt!=null?pre.txt:(p?p.Nombre:''),
    dia:pre.dia||(r0?r0.dia:25), dir:pre.dir||(r0?r0.dir:1)};
  var box=hojaBase(nueva?'Nueva regla de mes':'Regla de mes','Lo nuevo la sigue solo · Estadísticas y Plan');
  var C=mcCats(), cats=ordenar(C,function(x){ return x.n; }); if(V.cat && !C[V.cat]){ cats.unshift(V.cat); C[V.cat]={subs:{}}; }
  var cat=opciones(campo(box,'Categoría','select'),[['','(cualquiera)']].concat(cats.map(function(k){ return [k,k]; })),V.cat);
  var sub=campo(box,'Subcategoría','select');
  function pintarSubs(){ sub.innerHTML=''; var s=cat.value&&C[cat.value]?ordenar(C[cat.value].subs,function(n){ return n; }):[];
    if(V.sub && cat.value===V.cat && s.indexOf(V.sub)<0) s.unshift(V.sub);
    opciones(sub,[['','(todas)']].concat(s.map(function(k){ return [k,k]; })),cat.value===V.cat?V.sub:''); sub.disabled=!s.length; }
  pintarSubs();
  var txt=campo(box,'Solo si el texto dice (opcional)','text',V.txt,'vacío = toda la categoría'); txt.maxLength=40; txt.autocomplete='off';
  txt.parentNode.appendChild(el('span','ayudac','Filtra por la nota o la descripción del banco. No es el nombre de la regla: si lo llenas, solo calzan los que digan eso.'));
  var dw=el('div','creal'); dw.appendChild(el('span',null,'Cuenta en')); box.appendChild(dw);
  var seg=el('div','seg full'); seg.setAttribute('role','group'); seg.setAttribute('aria-label','Cuenta en'); dw.appendChild(seg);
  [[1,'Mes siguiente'],[-1,'Mes anterior']].forEach(function(x){ var b=el('button',null,x[1]); b.type='button'; b.dataset.d=x[0]; seg.appendChild(b);
    b.addEventListener('click',function(){ V.dir=x[0]; pintar(); }); });
  var dia=campo(box,'','select'), dlab=dia.parentNode.firstChild, ds=[]; for(var i=1;i<=31;i++) ds.push([String(i),String(i)]); opciones(dia,ds,String(V.dia));
  var prev=el('div','prev mcprev'); box.appendChild(prev);
  function regla(){ return reglaDe({Nombre:txt.value.trim(), 'Categoría':cat.value, 'Subcategoría':sub.disabled?'':sub.value, Monto:dia.value, Medio:V.dir>0?'siguiente':'anterior', Estado:'Activa'}); }
  function pintar(){
    seg.querySelectorAll('button').forEach(function(b){ b.setAttribute('aria-pressed',+b.dataset.d===V.dir); });
    dlab.textContent=V.dir>0?'Si llega desde el día':'Si llega hasta el día';
    var r=regla(), l=r.activa?mcSinAplicar(r,opt.o):[]; prev.innerHTML='';
    if(!r.activa){ prev.appendChild(el('div',null,'Elige una categoría o escribe un texto.')); return; }
    prev.appendChild(el('div',null,l.length?l.length+' ya registrado'+(l.length>1?'s':'')+' calza'+(l.length>1?'n':'')+' (desde que existe el bot): al guardar te pregunto si moverlos.':'Ninguno ya registrado calza todavía.'));
    l.slice(0,3).forEach(function(o){ prev.appendChild(el('div','ayudac',fechaCorta(o.fecha)+' '+o.fecha.slice(0,4)+' · '+tituloNota(o)+' · '+mcMonto(o))); });
  }
  [cat,sub,dia].forEach(function(x){ x.addEventListener('change',function(){ if(x===cat) pintarSubs(); pintar(); }); });
  txt.addEventListener('input',pintar);
  pintar();
  if(!nueva){ var ab=el('div','acc-borrar'), bb=el('button','btn peligro-borde','Borrar regla'); bb.type='button'; bb.addEventListener('click',function(){ borrarReglaMes(r0); }); ab.appendChild(bb); box.appendChild(ab); }
  var acc=botones(box,[['Cancelar',atras],[nueva?'Crear regla':'Guardar',function(){
    var r=regla(); if(!r.activa){ errorCampo(txt,'Elige una categoría o escribe un texto.'); return; }
    var fila=[p?p.ID:'RM'+Date.now().toString(36),'',REGLA_MES,txt.value.trim(),cat.value,sub.disabled?'':sub.value,dia.value,V.dir>0?'siguiente':'anterior',p&&p.Estado&&!/paus/i.test(p.Estado)?p.Estado:'Activa',p?p.Nota||'':''];
    var pasos=[pasoRegla(fila)]; if(opt.o) pasos.push(pasoMes(opt.o,opt.K));
    var desc=(nueva?'Regla creada: ':'Regla guardada: ')+textoRegla(reglaDe(PLAN_COLS.reduce(function(o,c,i){ o[c]=fila[i]; return o; },{})));
    mcPreguntarAplicar(r,pasos,desc,opt.o,acc.lastChild);
  }]]);
  acc.lastChild.classList.add('pri'); fijarPie(acc);
}
/* ¿Aplicarla también a lo ya registrado? (resumen para revisar; máx. MC_MAX por vez, los más recientes) */
function mcPreguntarAplicar(r,pasos,desc,salvo,bt){
  var l=mcSinAplicar(r,salvo).sort(function(a,b){ return a.fecha<b.fecha?1:-1; });
  if(!l.length){ mcLote(pasos,desc,bt); return; }
  var lot=l.slice(0,MC_MAX), K=function(o){ return sumarMeses(o.k,r.dir); };
  var box=hojaBase('¿Aplicarla a lo ya registrado?',l.length+' movimiento'+(l.length>1?'s':'')+' desde que existe el bot');
  var pv=el('div','prev'); box.appendChild(pv);
  lot.slice(0,8).forEach(function(o){ pv.appendChild(el('div',null,fechaCorta(o.fecha)+' '+o.fecha.slice(0,4)+' · '+tituloNota(o)+' '+mcMonto(o)+' → '+mcNombreMes(K(o)))); });
  if(lot.length>8) pv.appendChild(el('div',null,'… y '+(lot.length-8)+' más.'));
  box.appendChild(el('div','pie2',(l.length>MC_MAX?'Muevo los '+MC_MAX+' más recientes; el resto, volviendo a abrir la regla. ':'')+'Lo de Money Manager no se toca. '+PIE_DESHACER));
  var acc=botones(box,[['Solo a lo nuevo',function(){ mcLote(pasos,desc,acc.firstChild); }],
    ['Aplicar a '+lot.length,function(){ mcLote(pasos.concat(lot.map(function(o){ return pasoMes(o,K(o)); })),desc+' · '+lot.length+' movido'+(lot.length>1?'s':''),acc.lastChild); }]]);
  acc.lastChild.classList.add('pri'); fijarPie(acc);
}
function borrarReglaMes(r){
  var l=mcMovidos(r).sort(function(a,b){ return a.fecha<b.fecha?1:-1; }).slice(0,MC_MAX), paso={accion:'borrarAux', datos:{hoja:'Plan', ids:[r.p.ID]}}, desc='Regla borrada: '+textoRegla(r);
  var box=hojaBase('Borrar regla',textoRegla(r));
  box.appendChild(el('p','mcp',l.length?l.length+' movimiento'+(l.length>1?'s':'')+' que calza'+(l.length>1?'n':'')+' con ella cuenta'+(l.length>1?'n':'')+' en otro mes. ¿Los devuelvo a su mes?':'Lo nuevo dejará de seguirla.'));
  var acc=botones(box,l.length?[['Solo borrar la regla',function(){ mcLote([paso],desc,acc.firstChild); }],
    ['Borrar y devolver '+l.length,function(){ mcLote([paso].concat(l.map(function(o){ return pasoMes(o,o.k); })),desc+' · '+l.length+' de vuelta a su mes',acc.lastChild); }]]
    :[['Cancelar',atras],['Borrar regla',function(){ mcLote([paso],desc,acc.lastChild); }]]);
  acc.lastChild.classList.add('peligro'); fijarPie(acc);
}
