/* Formularios para agregar y editar ítems del plan (presupuestos, planeados, postergados, fijos). */
/* ---------- Formularios: agregar y editar ítems del plan ---------- */
function campo(box,etq,tipo,valor,ph){
  var w=el('label','creal'); w.appendChild(el('span',null,etq));
  var i=document.createElement(tipo==='select'?'select':'input'); if(tipo!=='select'){ i.type=tipo; if(tipo==='number') i.inputMode='numeric'; }
  if(ph) i.placeholder=ph; if(valor!=null && tipo!=='select') i.value=valor;
  w.appendChild(i); box.appendChild(w); return i;
}
function opciones(sel,lst,valor){ lst.forEach(function(x){ var o=document.createElement('option'); o.value=x[0]; o.textContent=x[1]; sel.appendChild(o); }); if(valor!=null) sel.value=valor; return sel; }
function mesesPlan(){ var r=[]; for(var k=-1;k<=12;k++){ var m=sumarMeses(KHOY,k); r.push([m,nombre(m)+(k===0?' (este mes)':k===1?' (próximo)':'')]); } return r; }
function categoriasUsadas(){
  var c={}; ALL.forEach(function(o){ if(o.m.tipoRaw==='T' || !o.m.cat || o.k<sumarMeses(KHOY,-12)) return; c[o.m.cat]=(c[o.m.cat]||0)+1; });
  return [['','(sin categoría)']].concat(Object.keys(c).sort(function(a,b){ return c[b]-c[a]; }).map(function(k){ return [k,k]; }));
}
function mediosPlan(){ return [['Tarjeta','Tarjeta (cualquiera)']].concat(SAL.filter(function(a){ return a.t==='tarjeta'||a.t==='cuenta'; }).map(function(a){ return [a.n,a.n]; })); }
function leerMonto(i){ var v=String(i.value||'').replace(/[^\d]/g,''); return v===''?'':v; }
function abrirNuevo(M,tipo0){
  var box=hojaBase('Agregar al plan','Puedes cambiarlo o descartarlo cuando quieras.');
  var tipo=opciones(campo(box,'¿Qué es?','select'),[['Puntual','Gasto planeado para un mes'],['Postergado','Postergado (lista de deseos, sin mes)'],['Por cobrar','Plata que te deben o un reembolso'],['Presupuesto','Tope mensual para una categoría']],tipo0||'Puntual');
  var nom=campo(box,'Nombre','text','','Ej.: Regalo de navidad para papá');
  var mon=campo(box,'Monto estimado','number','','Ej.: 50000');
  var mes=opciones(campo(box,'Mes','select'),mesesPlan(),M>=KHOY?M:KHOY);
  var cat=opciones(campo(box,'Categoría','select'),categoriasUsadas(),'');
  var med=opciones(campo(box,'Con qué lo pagas o dónde llega','select'),mediosPlan(),'Tarjeta');
  function ajustar(){ mes.parentNode.hidden=tipo.value==='Postergado'; if(tipo.value==='Por cobrar' && med.value==='Tarjeta') med.value='Linea de crédito BCI'; nom.parentNode.hidden=tipo.value==='Presupuesto'; }
  tipo.addEventListener('change',ajustar); ajustar();
  fijarPie(botones(box,[['Agregar',function(){
    var t=tipo.value, n=t==='Presupuesto'?(cat.value||''):nom.value.trim(), m=leerMonto(mon), ms=t==='Postergado'?'':mes.value;
    if(!n){ if(t==='Presupuesto') errorCampo(cat,'Elige la categoría del presupuesto.'); else errorCampo(nom,'Falta el nombre.'); return; }
    if(t==='Presupuesto' && !m){ errorCampo(mon,'Falta el monto del presupuesto.'); return; }
    var id=(t==='Postergado'?'post-':'p-'+ms+'-')+Date.now().toString(36);
    var fila=[id,ms,t,n,cat.value||'','',m,med.value,'Pendiente',''];
    confirmarCambio('Agregar: '+n,[t+(ms?' · '+nombre(ms):''),'Monto: '+(m?pesos(+m):'sin monto'),(cat.value?'Categoría: '+cat.value:'Sin categoría'),'Medio: '+med.value],
      function(){ return escribirPlan([],[fila],n+' agregado'); });
  }]])).lastChild.classList.add('pri');
  if(tipo.value!=='Presupuesto') nom.focus();
}
/* Editar nombre, monto y mes de un ítem existente */
function bloqueEditar(box,p,conMes){
  box.appendChild(el('h2',null,'Editar'));
  var nom=campo(box,'Nombre','text',p.Nombre), mon=campo(box,'Monto presupuestado','number',num(p.Monto)!=null?Math.round(num(p.Monto)):'','sin monto');
  var mes=conMes?opciones(campo(box,'Mes','select'),mesesPlan(),p.Mes):null;
  botones(box,[['Guardar cambios',function(){
    var antes=filaDePlan(p), despues=antes.slice(); despues[3]=nom.value.trim()||p.Nombre; despues[6]=leerMonto(mon); if(mes) despues[1]=mes.value;
    var det=[]; if(despues[3]!==antes[3]) det.push('Nombre: '+antes[3]+' → '+despues[3]);
    if(despues[6]!==antes[6]) det.push('Monto: '+(antes[6]?pesos(num(antes[6])):'—')+' → '+(despues[6]?pesos(+despues[6]):'—'));
    if(mes && despues[1]!==antes[1]) det.push('Mes: '+nombre(antes[1])+' → '+nombre(despues[1]));
    if(!det.length){ aviso('No cambiaste nada.'); return; }
    confirmarCambio(p.Nombre+': editado',det,function(){ return escribirPlan([{id:p.ID, antes:antes, despues:despues}],[],p.Nombre+' editado'); });
  }]]);
}
function abrirPostergado(p,M){
  var box=hojaBase(p.Nombre,'Postergado · '+(num(p.Monto)?pesos(num(p.Monto)):'sin monto'));
  var destino=M>=KHOY?M:KHOY;
  botones(box,[
    ['Pasar a '+nombre(destino).split(' ')[0],function(){ moverPostergado(p,destino); }],
    ['Pasar a '+nombre(sumarMeses(destino,1)).split(' ')[0],function(){ moverPostergado(p,sumarMeses(destino,1)); }],
    ['Descartar',function(){ var a=filaDePlan(p), d=a.slice(); d[8]='Descartado'; confirmarCambio(p.Nombre+': descartado',['Sale de la lista de postergados.'],function(){ return escribirPlan([{id:p.ID, antes:a, despues:d}],[],p.Nombre+' descartado'); }); }]
  ]);
  bloqueEditar(box,p,false);
}
function abrirPresup(x,M){
  var p=x.p, box=hojaBase(p['Categoría'],'Presupuesto de '+nombre(M)+' · gastado '+pesos(x.gastado)+' de '+pesos(x.monto));
  botones(box,[
    ['Ver los gastos',function(){ cerrarFicha(); vista='est'; E.modo='mes'; E.anc=M; tipoEst='G'; estCat=p['Categoría']; estSub=null; dibujar(); window.scrollTo(0,0); }],
    ['Quitar este presupuesto',function(){ var a=filaDePlan(p), d=a.slice(); d[8]='Descartado'; confirmarCambio(p['Categoría']+': sin presupuesto',['Deja de tener tope en '+nombre(M)+'.'],function(){ return escribirPlan([{id:p.ID, antes:a, despues:d}],[],'presupuesto quitado'); }); }]
  ]);
  box.appendChild(el('h2',null,'Cambiar el monto'));
  var mon=campo(box,'Tope para '+nombre(M),'number',Math.round(x.monto));
  fijarPie(botones(box,[['Guardar monto',function(){
    var a=filaDePlan(p), d=a.slice(); d[6]=leerMonto(mon); if(!d[6] || d[6]===a[6]){ errorCampo(mon,'Escribe un monto distinto.'); return; }
    confirmarCambio(p['Categoría']+': nuevo tope',['Tope: '+pesos(x.monto)+' → '+pesos(+d[6])],function(){ return escribirPlan([{id:p.ID, antes:a, despues:d}],[],'tope cambiado'); });
  }]]));
}
/* Fijo: cambiar el monto de este mes (hoja Plan) o el de siempre (hoja Fijos) */
function bloqueMontoFijo(box,x,M){
  box.appendChild(el('h2',null,'Cambiar el monto'));
  var ms=campo(box,'Monto de '+nombre(M).split(' ')[0]+' (solo este mes)','number',x.ajMonto?Math.round(x.monto):'','Ej.: '+(x.monto!=null?Math.round(x.monto):''));
  var fs=null;
  if(x.f.Moneda==='CLP') fs=campo(box,'Monto de siempre (todos los meses)','number',Math.round(num(x.f.Monto)||0));
  else box.appendChild(el('div','ffec','El monto de siempre está en '+x.f.Moneda+' ('+x.orig+'); cámbialo directo en la hoja Fijos.'));
  var bs=[['Guardar monto del mes',function(){
    var r=leerReal(ms); if(r==null){ errorCampo(ms,'Escribe el monto de este mes.'); return; }
    guardarAjusteFijo(x,M,x.aj==='hecho'?'Hecho':(x.aj==='descartado'?'Descartado':'Pendiente'),{mov:x.mov&&x.aj?claveMov(x.mov):null, real:r},x.nombre+': monto de '+nombre(M).split(' ')[0],['Este mes cuenta '+pesos(r)+' en vez de '+pesos(x.monto)+'.','Los demás meses siguen con el monto de siempre.']);
  }]];
  if(fs) bs.push(['Guardar monto de siempre',function(){
    var v=leerMonto(fs), k=nroFila('Fijos',x.f.ID); if(!v || !k){ errorCampo(fs,'Escribe el monto.'); return; }
    var a=filasHoja('Fijos')[k-1], d=a.slice(); d[3]=v; if(d[3]===a[3]){ errorCampo(fs,'Es el mismo monto.'); return; }
    confirmarCambio(x.nombre+': monto de siempre',['Monto: '+pesos(num(a[3]))+' → '+pesos(+v),'Vale desde ahora en adelante.'],function(){ return escribirHoja('Fijos',[{id:x.f.ID, antes:a, despues:d}],[],x.nombre+' monto de siempre'); });
  }]);
  botones(box,bs);
}
function moverPostergado(p,M){
  var x={p:p}, antes=filaDePlan(p), despues=antes.slice();
  despues[1]=M; despues[2]='Puntual';
  confirmarCambio(p.Nombre+' → '+nombre(M),['Pasa de «Postergado» a gasto puntual de '+nombre(M)+'.','Monto: '+(num(p.Monto)?pesos(num(p.Monto)):'sin monto')],
    function(){ return escribirPlan([{id:p.ID, antes:antes, despues:despues}],[],p.Nombre+' movido a '+nombre(M)); });
}
function copiarPresupuestos(prev,M){
  var nuevas=prev.map(function(p,i){ var r=filaDePlan(p); r[0]='p-'+M+'-'+('00'+(i+1)).slice(-3)+'-'+Math.random().toString(36).slice(2,5); r[1]=M; r[8]='Pendiente'; r[9]='Copiado de '+p.Mes; return r; });
  confirmarCambio('Copiar presupuestos a '+nombre(M),nuevas.map(function(r){ return r[4]+': '+pesos(num(r[6])||0); }),
    function(){ return escribirPlan([],nuevas,'presupuestos copiados a '+nombre(M)); });
}
