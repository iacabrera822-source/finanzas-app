/* Formularios del plan: topes, gastos planeados, postergados, fijos (nuevo/editar/pausar) y metas (nueva/editar); fichas de un ítem y de un fijo. */
function mesesPlan(){ var r=[]; for(var k=-1;k<=12;k++){ var m=sumarMeses(KHOY,k); r.push([m,nombre(m)+(k===0?' (este mes)':k===1?' (próximo)':'')]); } return r; }
/* Categorías de gasto (las más usadas primero) o de ingreso */
function categoriasDe(tipo){ return ordenar(catalogo(tipo==='I'?'I':'G'),function(x){ return x.n; }); }
function mediosPlan(){ return [['Tarjeta','Tarjeta (cualquiera)']].concat(SAL.filter(function(a){ return a.t==='tarjeta'||a.t==='cuenta'; }).map(function(a){ return [a.n,a.n]; })); }
function leerMonto(i){ var n=pesosDe(i.value); return n==null?'':String(n); }
/* Monto de un fijo: en pesos sin decimales; en UF/USD se lee como num() («1.500» = mil quinientos, «2,5» o «2.5» = dos y medio) y se guarda con coma decimal */
function leerMontoMon(i,mo){ if(!mo || mo==='CLP') return leerMonto(i); var n=num(String(i.value||'').trim().replace(/[^\d.,]/g,'')); return (n==null || !(n>0))?'':String(n).replace('.',','); }
function filaNueva(h,obj){ var c=cabe(h), r=[]; for(var i=0;i<ncolHoja(h);i++){ var v=obj[c[i]]; r.push(v==null?'':String(v)); } return r; }
/* {op, det}: la fila con los cambios y el resumen legible; un número igual escrito distinto («100.000» = «100000») no cuenta como cambio */
function cambiosHoja(h,id,cam,etq){
  var k=nroFila(h,id); if(!k) return null;
  var a=filasHoja(h)[k-1], d=a.slice(), c=cabe(h), det=[];
  Object.keys(cam).forEach(function(n){
    var i=c.indexOf(n); if(i<0) return; var v=String(cam[n]==null?'':cam[n]);
    if(v===a[i] || (v!=='' && a[i]!=='' && num(v)!=null && num(v)===num(a[i]) && !/[a-z]/i.test(v))) return;
    d[i]=v; var nm=(etq&&etq[n])||n, fm=function(x){ return x===''?'—':(/monto|aporte|objetivo/i.test(n) && num(x)!=null && !/USD|UF/.test(cam.Moneda||'')?pesos(num(x)):x); };
    det.push(nm+': '+fm(a[i])+' → '+fm(v));
  });
  var ia=h==='Fijos'?c.indexOf('Activo'):-1; if(ia>=0 && /^(verdadero|falso|true|false)$/i.test(d[ia])) d[ia]=activoTxt(si(d[ia]));   /* casilla: siempre TRUE/FALSE */
  return {op:{id:id, antes:a, despues:d}, det:det};
}

/* ---------- Topes (hoja Plan, Tipo «Presupuesto») ---------- */
function abrirTope(M,pre){
  pre=pre||{};
  var box=hojaBase('Nuevo tope','Te aviso si vas gastando más rápido de lo que alcanza.');
  var cs=categoriasDe('G'); if(pre.cat && cs.indexOf(pre.cat)<0) cs.unshift(pre.cat);
  var cat=opciones(campo(box,'Categoría','select'),[['','Elige una categoría']].concat(cs.map(function(c){ return [c,c]; })),pre.cat||'');
  var mon=campo(box,'Tope','number',pre.monto!=null?Math.round(pre.monto):'','Ej.: 200000'); mon.parentNode.classList.add('big');
  var sug=el('div','tsug'); mon.parentNode.appendChild(sug);
  var mes=opciones(campo(box,'Mes','select'),mesesPlan().filter(function(x){ return x[0]>=KHOY; }),M>=KHOY?M:KHOY);
  var dup=el('div','note'); dup.hidden=true; box.appendChild(dup);
  function revisar(){
    sug.innerHTML=''; dup.innerHTML=''; dup.hidden=true; if(!cat.value) return;
    var pr=promedio3(mes.value)[cat.value];
    if(pr>=1000){ sug.appendChild(el('span',null,'Promedio de los 3 meses anteriores: '+pesos(pr)));
      var u=el('button','btn','Usar '+pesos(redondeoTope(pr))); u.type='button'; u.addEventListener('click',function(){ mon.value=redondeoTope(pr); limpiarErrorCampo(mon); }); sug.appendChild(u); }
    var ya=topeDe(mes.value,cat.value);
    if(ya){ dup.hidden=false; dup.appendChild(el('span',null,'Ya tienes un tope de '+pesos(num(ya.Monto)||0)+' para '+cat.value+' en '+mesCorto(mes.value)+'.'));
      var e=el('button','btn','Editarlo'); e.type='button'; e.addEventListener('click',function(){ abrirPresup(presupX(ya,mes.value),mes.value); }); dup.appendChild(e); }
  }
  cat.addEventListener('change',revisar); mes.addEventListener('change',revisar); revisar();
  fijarPie(botones(box,[['Agregar tope',function(){
    var c=cat.value, m=leerMonto(mon), ms=mes.value;
    if(!c){ errorCampo(cat,'Elige la categoría.'); return; }
    if(!m){ errorCampo(mon,'Escribe el tope.'); return; }
    if(topeDe(ms,c)){ errorCampo(cat,'Ya tienes un tope para '+c+' en '+mesCorto(ms)+'. Edítalo en vez de crear otro.'); return; }
    var fila=['p-'+ms+'-'+Date.now().toString(36),ms,'Presupuesto',c,c,'',m,'Tarjeta','Pendiente',''];   /* medio: da igual en la vista neta */
    guardarDirecto(this,function(){ return escribirPlan([],[fila],'tope de '+c); },'Tope agregado: '+c+' '+pesos(+m));
  }]])).lastChild.classList.add('pri');
  if(!pre.cat) cat.focus();
}
/* Hoja del tope: monto arriba, los gastos del mes de esa categoría y «Quitar tope» */
function abrirPresup(x,M){
  var p=x.p, nom=p['Categoría']+(p['Subcategoría']?' · '+p['Subcategoría']:''), over=x.gastado>x.monto;
  var box=hojaBase(nom,'Tope de '+nombre(M)+' · gastado '+pesos(x.gastado)+' de '+pesos(x.monto)+(over?' · te pasaste '+pesos(x.gastado-x.monto):''));
  var mon=campo(box,'Tope para '+mesCorto(M),'number',Math.round(x.monto)); mon.parentNode.classList.add('big');
  box.appendChild(el('h2',null,'Gastos de '+mesCorto(M)+' ('+x.movs.length+')'));
  var l=el('div','lcard');
  x.movs.slice().sort(function(a,b){ return a.fecha<b.fecha?1:-1; }).forEach(function(o){ l.appendChild(fila(o,{fecha:true, mc:true})); });
  if(!x.movs.length) l.appendChild(el('div','empty','Todavía no hay gastos en '+nom+' este mes.'));
  box.appendChild(l);
  var ab=el('div','acc-borrar'), q=el('button','btn peligro-borde','Quitar tope'); q.type='button';
  q.addEventListener('click',function(){ var a=filaDePlan(p), d=a.slice(); d[8]='Descartado';
    confirmarCambio(nom+': sin tope',['Deja de tener tope en '+nombre(M)+'.','Los gastos no cambian.'],function(){ return escribirPlan([{id:p.ID, antes:a, despues:d}],[],'tope de '+nom+' quitado'); },null,{etiqueta:'Quitar tope',peligro:true,hecho:'Tope quitado: '+nom}); });
  ab.appendChild(q); box.appendChild(ab);
  fijarPie(botones(box,[['Guardar tope',function(){
    var a=filaDePlan(p), d=a.slice(); d[6]=leerMonto(mon); if(!d[6] || num(d[6])===num(a[6])){ errorCampo(mon,'Escribe un monto distinto.'); return; }
    guardarDirecto(this,function(){ return escribirPlan([{id:p.ID, antes:a, despues:d}],[],'tope de '+nom); },'Tope de '+nom+': '+pesos(+d[6]));
  }]])).lastChild.classList.add('pri');
}
/* Copia los topes que faltan (del mes anterior) */
function copiarPresupuestos(prev,M,btn){
  var nuevas=prev.map(function(p,i){ var r=filaDePlan(p); r[0]='p-'+M+'-'+('00'+(i+1)).slice(-3)+'-'+Math.random().toString(36).slice(2,5); r[1]=M; r[8]='Pendiente'; r[9]='Copiado de '+p.Mes; return r; });
  guardarDirecto(btn,function(){ return escribirPlan([],nuevas,'topes copiados a '+nombre(M)); },(nuevas.length>1?'Copiados '+nuevas.length+' topes a ':'Copiado 1 tope a ')+mesCorto(M)+': '+nuevas.map(function(r){ return r[4]; }).join(', '));
}

/* ---------- Gastos planeados y postergados ---------- */
function abrirNuevo(M,tipo0){
  var box=hojaBase('Gasto planeado','Lo descuento de «Te sobran» hasta que aparezca el gasto.');
  var tipo=opciones(campo(box,'¿Para cuándo?','select'),[['Puntual','Para un mes'],['Postergado','Algún día (sin mes)']],tipo0==='Postergado'?'Postergado':'Puntual');
  var nom=campo(box,'Nombre','text','','Ej.: Regalo de navidad para papá');
  var mon=campo(box,'Monto estimado','number','','Ej.: 50000');
  var mes=opciones(campo(box,'Mes','select'),mesesPlan(),M>=KHOY?M:KHOY);
  var mas=plegable(box,'Más opciones');
  var cat=opciones(campo(mas,'Categoría','select'),[['','(sin categoría)']].concat(categoriasDe('G').map(function(c){ return [c,c]; })),'');
  var med=opciones(campo(mas,'Con qué lo pagas','select'),mediosPlan(),'Tarjeta');
  function ajustar(){ mes.parentNode.hidden=tipo.value==='Postergado'; }
  tipo.addEventListener('change',ajustar); ajustar();
  fijarPie(botones(box,[['Agregar',function(){
    var t=tipo.value, n=nom.value.trim(), m=leerMonto(mon), ms=t==='Postergado'?'':mes.value;
    if(!n){ errorCampo(nom,'Falta el nombre.'); return; }
    var fila=[(t==='Postergado'?'post-':'p-'+ms+'-')+Date.now().toString(36),ms,t,n,cat.value||'','',m,med.value,'Pendiente',''];
    guardarDirecto(this,function(){ return escribirPlan([],[fila],n+' agregado'); },'Agregado: '+n+(ms?' ('+mesCorto(ms)+')':' (algún día)'));
  }]])).lastChild.classList.add('pri');
  nom.focus();
}
/* Editar nombre, monto y mes de un ítem existente */
function bloqueEditar(box,p,conMes){
  var ed=plegable(box,'Editar');
  var nom=campo(ed,'Nombre','text',p.Nombre), mon=campo(ed,'Monto planeado','number',num(p.Monto)!=null?Math.round(num(p.Monto)):'','sin monto');
  var ms=mesesPlan(); if(conMes && p.Mes && !ms.some(function(x){ return x[0]===p.Mes; })) ms.unshift([p.Mes,nombre(p.Mes)]);   /* su propio mes, aunque sea antiguo: si no está en la lista, el selector quedaba vacío y al guardar perdía el mes */
  var mes=conMes?opciones(campo(ed,'Mes','select'),ms,p.Mes):null;
  botones(ed,[['Guardar cambios',function(){
    var antes=filaDePlan(p), despues=antes.slice(); despues[3]=nom.value.trim()||p.Nombre; despues[6]=leerMonto(mon); if(mes) despues[1]=mes.value;
    var det=[]; if(despues[3]!==antes[3]) det.push('Nombre: '+antes[3]+' → '+despues[3]);
    if(num(despues[6])!==num(antes[6])) det.push('Monto: '+(antes[6]?pesos(num(antes[6])):'—')+' → '+(despues[6]?pesos(+despues[6]):'—')); else despues[6]=antes[6];
    if(mes && despues[1]!==antes[1]) det.push('Mes: '+nombre(antes[1])+' → '+nombre(despues[1]));
    if(!det.length){ aviso('No cambiaste nada.'); return; }
    confirmarCambio(p.Nombre+': editado',det,function(){ return escribirPlan([{id:p.ID, antes:antes, despues:despues}],[],p.Nombre+' editado'); });
  }]]);
}
function abrirPostergado(p,M){
  var box=hojaBase(p.Nombre,'Algún día · '+(num(p.Monto)?pesos(num(p.Monto)):'sin monto'));
  var destino=M>=KHOY?M:KHOY;
  botones(box,[
    ['Pasar a '+mesCorto(destino),function(){ moverPostergado(p,destino); }],
    ['Pasar a '+mesCorto(sumarMeses(destino,1)),function(){ moverPostergado(p,sumarMeses(destino,1)); }],
    ['Descartar',function(){ var a=filaDePlan(p), d=a.slice(); d[8]='Descartado'; confirmarCambio(p.Nombre+': descartado',['Sale de la lista «Algún día».'],function(){ return escribirPlan([{id:p.ID, antes:a, despues:d}],[],p.Nombre+' descartado'); }); }]
  ]);
  bloqueEditar(box,p,false);
}
function moverPostergado(p,M){
  var antes=filaDePlan(p), despues=antes.slice();
  despues[1]=M; despues[2]='Puntual';
  confirmarCambio(p.Nombre+' → '+nombre(M),['Pasa a gasto planeado de '+nombre(M)+'.','Monto: '+(num(p.Monto)?pesos(num(p.Monto)):'sin monto')],
    function(){ return escribirPlan([{id:p.ID, antes:antes, despues:despues}],[],p.Nombre+' movido a '+nombre(M)); });
}

/* ---------- Fijos (hoja Fijos) ---------- */
var FRECS=[['Mensual','Todos los meses'],['Bimestral','Cada 2 meses']];   /* los valores de la planilla (un «Anual» que ya exista se respeta al editar) */
var MONEDAS_FIJO=[['CLP','Pesos'],['UF','UF'],['USD','Dólares (US$)']];
/* Activo en «Fijos» es casilla (booleano): se escribe TRUE/FALSE y el endpoint lo guarda como verdadero/falso */
function activoTxt(b){ return b?'TRUE':'FALSE'; }
function primeraCuenta(){ var a=SAL.filter(function(x){ return x.t==='cuenta' && x.m==='CLP'; })[0]; return a?a.n:'Tarjeta'; }
/* pre: {tipo, nombre, cat, sub, monto, dia, medio, buscar, desde} (desde la ficha de un movimiento: «Hacer fijo») */
function abrirNuevoFijo(pre){
  pre=pre||{};
  if(!AUXD.Fijos){ aviso('No puedo leer tus fijos. Revisa la conexión arriba.','error'); return; }
  var box=hojaBase('Nuevo fijo','Lo que se repite cada mes. Te aviso si falta pagarlo.');
  var tipo=opciones(campo(box,'¿Qué es?','select'),[['Gasto','Un gasto (arriendo, plan del celular…)'],['Ingreso','Un ingreso (sueldo…)']],pre.tipo||'Gasto');
  var nom=campo(box,'Nombre','text',pre.nombre||'','Ej.: Plan del celular');
  var mon=campo(box,'Monto','number',pre.monto!=null?Math.round(pre.monto):'','Ej.: 15990');
  var mnd=tieneCol('Fijos','Moneda')?opciones(campo(box,'Moneda','select'),MONEDAS_FIJO,'CLP'):null;
  if(mnd) mnd.addEventListener('change',function(){ var ext=mnd.value!=='CLP'; mon.type=ext?'text':'number'; mon.inputMode=ext?'decimal':'numeric'; mon.placeholder=ext?'Ej.: 16,5':'Ej.: 15990'; mon.previousSibling.textContent=ext?'Monto (en '+mnd.value+')':'Monto'; });
  var dia=campo(box,'Día del mes (opcional)','number',pre.dia||'','Ej.: 5');
  var cat=campo(box,'Categoría','select');
  var med=opciones(campo(box,'Con qué lo pagas o dónde llega','select'),conValor(mediosPlan(),pre.medio),pre.medio||'Tarjeta');
  var mas=plegable(box,'Más opciones');
  var bus=campo(mas,'Palabra para encontrarlo','text',pre.buscar||'','Ej.: entel');
  mas.appendChild(el('div','ffec','La busco en la nota o en el texto del banco para marcarlo pagado solo. Varias: sepáralas con |. Vacío = el nombre.'));
  var fre=tieneCol('Fijos','Frecuencia')?opciones(campo(mas,'Cada cuánto','select'),FRECS,'Mensual'):null;
  function cats(){ var v=cat.value||pre.cat||''; cat.innerHTML=''; opciones(cat,[['','(sin categoría)']].concat(conValor(categoriasDe(tipo.value==='Ingreso'?'I':'G').map(function(c){ return [c,c]; }),pre.cat)),v); }
  tipo.addEventListener('change',function(){ cats(); if(tipo.value==='Ingreso' && /tarjeta/i.test(med.value)) med.value=primeraCuenta(); }); cats();
  fijarPie(botones(box,[['Agregar fijo',function(){
    var mo=mnd?mnd.value:'CLP', n=nom.value.trim(), m=leerMontoMon(mon,mo), d=String(dia.value||'').replace(/[^\d]/g,'');
    if(!n){ errorCampo(nom,'Falta el nombre.'); return; }
    if(!m || !(num(m)>0)){ errorCampo(mon,'Escribe el monto.'); return; }
    if(d && (+d<1 || +d>31)){ errorCampo(dia,'El día va de 1 a 31.'); return; }
    var o={ID:'fx'+Date.now().toString(36), Nombre:n, Tipo:tipo.value, 'Categoría':cat.value, 'Subcategoría':(cat.value===pre.cat?pre.sub||'':''), Monto:m, Moneda:mo,
      Medio:med.value, Frecuencia:fre?fre.value:'Mensual', 'Día':d, Desde:pre.desde||KHOY, Hasta:'', Buscar:bus.value.trim()||n, Activo:activoTxt(true)};
    guardarDirecto(this,function(){ return escribirHoja('Fijos',[],[filaNueva('Fijos',o)],'fijo '+n); },'Fijo agregado: '+n);
  }]])).lastChild.classList.add('pri');
  if(!pre.nombre) nom.focus();
}
/* «Editar fijo ▸»: nombre, monto, día, medio, palabra y frecuencia (vale para todos los meses) */
function bloqueEditarFijo(host,x){
  var f=x.f, mone=(f.Moneda&&f.Moneda!=='CLP')?f.Moneda:'';
  var nom=campo(host,'Nombre','text',f.Nombre);
  var mon=campo(host,'Monto de siempre'+(mone?' (en '+mone+')':''),mone?'text':'number',mone?f.Monto:(num(f.Monto)!=null?Math.round(num(f.Monto)):''));
  var dia=campo(host,'Día del mes','number',f['Día']);
  var med=opciones(campo(host,'Con qué lo pagas o dónde llega','select'),conValor(mediosPlan(),f.Medio),f.Medio);
  var bus=campo(host,'Palabra para encontrarlo','text',f.Buscar);
  var fre=tieneCol('Fijos','Frecuencia')?opciones(campo(host,'Cada cuánto','select'),conValor(FRECS.slice(),f.Frecuencia),f.Frecuencia||'Mensual'):null;
  botones(host,[['Guardar cambios',function(){
    var cam={Nombre:nom.value.trim()||f.Nombre, Monto:leerMontoMon(mon,mone), 'Día':String(dia.value||'').replace(/[^\d]/g,''), Medio:med.value, Buscar:bus.value.trim()};
    if(fre) cam.Frecuencia=fre.value;
    if(!cam.Monto){ errorCampo(mon,'Escribe el monto.'); return; }
    if(cam['Día'] && (+cam['Día']<1 || +cam['Día']>31)){ errorCampo(dia,'El día va de 1 a 31.'); return; }
    if(mone) cam.Moneda=mone;
    var r=cambiosHoja('Fijos',f.ID,cam,{Medio:'Medio de pago', Buscar:'Palabra', 'Día':'Día', Frecuencia:'Cada cuánto', Monto:'Monto de siempre'});
    if(!r){ aviso('No encuentro este fijo en tu planilla. Actualiza y vuelve a intentarlo.','error'); return; }
    if(!r.det.length){ aviso('No cambiaste nada.'); return; }
    confirmarCambio(x.nombre+': editado',r.det.concat(['Vale para todos los meses.']),function(){ return escribirHoja('Fijos',[r.op],[],x.nombre+' editado'); });
  }]]).lastChild.classList.add('pri');
}
function pausarFijo(x,btn){
  var pausar=si(x.f.Activo), r=cambiosHoja('Fijos',x.f.ID,{Activo:activoTxt(!pausar)});
  if(!r){ aviso('No encuentro este fijo en tu planilla. Actualiza y vuelve a intentarlo.','error'); return; }
  guardarDirecto(btn,function(){ return escribirHoja('Fijos',[r.op],[],x.nombre+(pausar?' pausado':' reanudado')); },(pausar?'Pausado: ':'Reanudado: ')+x.nombre);
}

/* ---------- Metas (hoja Metas) ---------- */
function abrirMeta(x){
  var m=x.m, obj=num(m.Objetivo), ap0=num(m['Aporte mensual']);
  var box=hojaBase(m.Nombre,'Llevas '+pesos(x.acum)+(obj?' de '+pesos(obj):'')+' · este mes '+pesos(x.mes)+' de '+pesos(x.plan));
  var ap=campo(box,'Aporte mensual','number',ap0!=null?Math.round(ap0):'','Ej.: 100000');
  var ob=campo(box,'Objetivo (total a juntar)','number',obj!=null?Math.round(obj):'','Opcional');
  var fe=campo(box,'Fecha objetivo','text',m['Fecha objetivo'],'Ej.: 31/12/2027');
  fijarPie(botones(box,[['Guardar cambios',function(){
    var r=cambiosHoja('Metas',m.ID,{'Aporte mensual':leerMonto(ap), Objetivo:leerMonto(ob), 'Fecha objetivo':fe.value.trim()});
    if(!r){ aviso('No encuentro esta meta en tu planilla. Actualiza y vuelve a intentarlo.','error'); return; }
    if(!r.det.length){ aviso('No cambiaste nada.'); return; }
    confirmarCambio(m.Nombre+': editada',r.det,function(){ return escribirHoja('Metas',[r.op],[],m.Nombre+' editada'); });
  }]])).lastChild.classList.add('pri');
}
function abrirNuevaMeta(){
  if(!AUXD.Metas){ aviso('No puedo leer tus metas. Revisa la conexión arriba.','error'); return; }
  var box=hojaBase('Nueva meta','Lo que traspasas a Fintual cuenta para tus metas.');
  var nom=campo(box,'Nombre','text','','Ej.: Viaje a Japón');
  var ap=campo(box,'Aporte mensual','number','','Ej.: 100000');
  var ob=campo(box,'Objetivo (total a juntar)','number','','Opcional');
  var fe=campo(box,'Fecha objetivo','text','','Opcional, ej.: 31/12/2027');
  var bus=campo(box,'Palabra en la nota del traspaso','text','','Opcional, ej.: japon');
  box.appendChild(el('div','ffec','Si la nota del traspaso a Fintual tiene esta palabra, va a esta meta.'));
  fijarPie(botones(box,[['Agregar meta',function(){
    var n=nom.value.trim(), a=leerMonto(ap);
    if(!n){ errorCampo(nom,'Falta el nombre.'); return; }
    if(!a){ errorCampo(ap,'Escribe cuánto quieres aportar al mes.'); return; }
    var o={ID:'m'+Date.now().toString(36), Nombre:n, Objetivo:leerMonto(ob), 'Fecha objetivo':fe.value.trim(), 'Aporte mensual':a, 'Acumulado inicial':'0', Buscar:bus.value.trim(), Activa:'Sí'};
    guardarDirecto(this,function(){ return escribirHoja('Metas',[],[filaNueva('Metas',o)],'meta '+n); },'Meta agregada: '+n);
  }]])).lastChild.classList.add('pri');
  nom.focus();
}
/* ---------- Ítems del Plan y fijos: fichas y cambios de estado ---------- */
function cambiarItem(x,cambios,titulo,detalle){
  var antes=filaDePlan(x.p), despues=antes.slice();
  Object.keys(cambios).forEach(function(k){ despues[PLAN_COLS.indexOf(k)]=cambios[k]; });
  confirmarCambio(titulo,detalle,function(){ return escribirPlan([{id:x.p.ID, antes:antes, despues:despues}],[],titulo); });
}
/* Campo «monto real» (opcional): para cuando lo que costó no es el movimiento completo o no hay movimiento */
function campoReal(box,valor,ayuda,etq){
  var w=el('label','creal'); w.appendChild(el('span',null,etq||'Monto real (opcional)'));
  var i=document.createElement('input'); i.type='number'; i.inputMode='numeric'; i.placeholder=ayuda; if(valor!=null) i.value=Math.round(valor);
  w.appendChild(i); box.appendChild(w); return i;
}
function leerReal(i){ return pesosDe(i.value,true); }
/* Gasto planeado (o reembolso esperado antiguo): solo los botones que cambian algo según su estado */
function abrirItem(x,R){
  var cobro=x.tipo==='Por cobrar', hecho=cobro?'Recibido':'Hecho', tipoTxt=cobro?'Reembolso esperado':'Gasto planeado';
  var box=hojaBase(x.p.Nombre,tipoTxt+' · '+pesos(x.monto)+' · '+nombre(x.p.Mes)+(x.mov?' · '+(x.estado==='detectado'?'parece ser':'asociado a')+': '+ocTxt(x.mov.nota||x.mov.cat):''));
  var ir=campoReal(box,realDe(x.p),'vacío = monto del movimiento'), b=[];
  if(x.estado!=='hecho') b.push(['Marcar '+hecho.toLowerCase(),function(){ var r=leerReal(ir); cambiarItem(x,{Estado:'Hecho', Nota:notaCon(x.p.Nota,{mov:x.mov?claveMov(x.mov):null, real:r})},x.p.Nombre+': '+hecho.toLowerCase(),['Estado: '+(x.p.Estado||'—')+' → Hecho'].concat(r!=null?['Monto real: '+pesos(r)+' (planeado '+pesos(x.monto)+')']:[])); }]);
  if(x.estado!=='descartado') b.push(['Descartar',function(){ cambiarItem(x,{Estado:'Descartado'},x.p.Nombre+': descartado',['Estado: '+(x.p.Estado||'—')+' → Descartado','Deja de contar en el plan.']); }]);
  if(x.estado==='hecho'||x.estado==='descartado') b.push(['Volver a pendiente',function(){ cambiarItem(x,{Estado:'Pendiente', Nota:notaCon(x.p.Nota,{})},x.p.Nombre+': pendiente',['Estado: '+(x.p.Estado||'—')+' → Pendiente','Se quita la asociación y el monto real.']); }]);
  botones(box,b);
  bloqueEditar(box,x.p,true);
  var as=plegable(box,'Asociar a otro movimiento');
  buscadorMov(as,{filtro:cobro?R.esMovCobro:R.esMovPunt, mes:x.p.Mes, onPick:function(o){
    var r=leerReal(ir);
    cambiarItem(x,{Estado:'Hecho', Nota:notaCon(x.p.Nota,{mov:claveMov(o), real:r})},x.p.Nombre+': asociado',
      ['Asociar a: '+(o.nota||o.cat)+' ('+pesos(o.monto)+', '+fechaCorta(o.fecha)+')','Estado: '+(x.p.Estado||'—')+' → Hecho',
       'Monto que cuenta: '+pesos(r!=null?r:Math.abs(o.monto))+' (planeado '+pesos(x.monto)+')']);
  }});
}
/* Fijo: ajuste solo para este mes, guardado como fila Tipo «Fijo» en la hoja Plan */
function ajusteFijo(x,M,estado,marcas){
  var mk=Object.assign({fijo:x.f.ID},marcas), r0=x.fila?realDe(x.fila):null; if(!('real' in marcas) && !marcas.mov && r0!=null) mk.real=r0;   /* el monto de este mes que ya anotaste se conserva al marcarlo pagado (si lo asocias a un movimiento, manda el del movimiento) */
  var nota=notaCon(x.fila?x.fila.Nota:'',mk);
  if(x.fila){ var antes=filaDePlan(x.fila), despues=antes.slice(); despues[8]=estado; despues[9]=nota; return {ops:[{id:x.fila.ID, antes:antes, despues:despues}], nuevas:[]}; }
  return {ops:[], nuevas:[['f-'+x.f.ID+'-'+M, M, 'Fijo', x.nombre, x.f['Categoría']||'', x.f['Subcategoría']||'', x.monto!=null?String(Math.round(x.monto)):'', x.f.Medio||'', estado, nota]]};
}
/* Sin confirmación: un toque, aviso con «Deshacer» */
function marcarFijo(x,M,estado,marcas,txt,btn){
  var a=ajusteFijo(x,M,estado,marcas);
  return guardarDirecto(btn,function(){ return escribirPlan(a.ops,a.nuevas,txt); },txt);
}
/* Hoja del fijo: estado → acciones principales → plegados (otro monto, asociar, editar) → pausar */
function abrirFijo(x,R){
  var M=R.M, I=x.tipo==='I', pag=I?'recibido':'pagado', mesN=mesCorto(M);
  var est={pagado:I?'Recibido':'Pagado', pendiente:atrasado(x,M)?'Atrasado':'Pendiente', omitido:'No toca este mes', pausado:'Pausado', no:'No toca este mes', falto:'No lo encontré'}[x.estado]||x.estado;
  var box=hojaBase(x.nombre,(x.monto!=null?pesos(x.monto):'¿?')+(x.orig?' ('+x.orig+')':'')+' · '+(I?'ingreso':'gasto')+' fijo'+(x.dia?' · día '+x.dia:'')+(x.f.Medio?' · '+x.f.Medio:''));
  var st=el('div','fest'); st.appendChild(el('span',null,mesN+': ')); st.appendChild(chipE(est+(x.aj?' (a mano)':''),x.estado==='pagado'?'ok':(x.estado==='pendiente'||x.estado==='falto')?(atrasado(x,M)?'mal':'rev'):null)); box.appendChild(st);
  if(x.mov){ var vm=el('button','btn fanc','Ver movimiento: '+ocTxt(x.mov.nota||x.mov.cat)+' · '+fechaCorta(x.mov.fecha)); vm.addEventListener('click',function(){ ficha(x.mov); }); box.appendChild(vm); }
  var pendiente=x.estado==='pendiente'||x.estado==='falto';
  if(pendiente && x.parecido){
    var pa=el('div','info pav'); pa.appendChild(el('span',null,'¿Es este? '+ocTxt(x.parecido.nota||x.parecido.cat)+' · '+fechaCorta(x.parecido.fecha)+' · '+pesos(x.parecido.monto)));
    var si1=el('button','btn','Sí, es este'); si1.addEventListener('click',function(){ marcarFijo(x,M,'Hecho',{mov:claveMov(x.parecido)},(I?'Recibido: ':'Pagado: ')+x.nombre,si1); }); pa.appendChild(si1); box.appendChild(pa);
  }
  var b=[];
  if(pendiente) b.push(['Marcar '+pag,function(){ marcarFijo(x,M,'Hecho',{},(I?'Recibido: ':'Pagado: ')+x.nombre,this); }],
    ['Este mes no toca',function(){ marcarFijo(x,M,'Descartado',{},x.nombre+': no toca en '+mesN,this); }]);
  else if(x.aj==='hecho') b.push(['Volver a pendiente',function(){ marcarFijo(x,M,'Pendiente',{},x.nombre+': pendiente',this); }]);
  else if(x.aj==='descartado') b.push(['Sí toca este mes',function(){ marcarFijo(x,M,'Pendiente',{},x.nombre+': vuelve a '+mesN,this); }]);
  if(b.length){ var ac=botones(box,b); ac.classList.add('grande'); if(pendiente) ac.firstChild.classList.add('pri'); }
  if(x.t!=='pausado' && x.estado!=='no'){
    var om=plegable(box,(I?'Recibido':'Pagado')+' con otro monto');
    var ir=campoReal(om,x.aj?x.real:(x.ajMonto?x.monto:null),'Ej.: '+(x.monto!=null?Math.round(x.monto):''),'Monto de '+mesN);
    var bo=[['Marcar '+pag+' con este monto',function(){ var r=leerReal(ir); if(r==null){ errorCampo(ir,'Escribe el monto.'); return; } marcarFijo(x,M,'Hecho',{mov:x.mov?claveMov(x.mov):null, real:r},x.nombre+': '+pag+' '+pesos(r),this); }]];
    if(pendiente) bo.push(['Solo cambiar lo que espero',function(){ var r=leerReal(ir); if(r==null){ errorCampo(ir,'Escribe el monto.'); return; } marcarFijo(x,M,'Pendiente',{real:r},x.nombre+': este mes '+pesos(r),this); }]);
    botones(om,bo);
    var as=plegable(box,'Asociar a otro movimiento');
    buscadorMov(as,{filtro:function(o){ return I?o.tipo==='I':(o.tipo==='G' && o.monto>0); }, mes:M, onPick:function(o){
      marcarFijo(x,M,'Hecho',{mov:claveMov(o)},x.nombre+': '+pag+' con '+(o.nota||o.cat)+' ('+fechaCorta(o.fecha)+')');
    }});
  }
  bloqueEditarFijo(plegable(box,'Editar fijo'),x);
  var ab=el('div','acc-borrar'), pz=el('button','btn',si(x.f.Activo)?'Pausar este fijo':'Reanudar este fijo'); pz.type='button';
  pz.addEventListener('click',function(){ pausarFijo(x,pz); }); ab.appendChild(pz); box.appendChild(ab);
  if(x.t==='pausado') box.appendChild(el('div','ffec','Pausado: no cuenta en el plan hasta que lo reanudes.'));
}
