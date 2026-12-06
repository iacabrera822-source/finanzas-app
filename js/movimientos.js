/* Pestaña Movimientos: resumen, lista por día, calendario y gráfico de línea mensual. */
/* ---------- Movimientos ---------- */
var buscaAb=false, filtroAv=false;   /* 🔍 abierto · filtro «solo sin monto / sin pesos» (aviso amarillo) */
function dDetalle(){
  var q=sinT($('q').value.trim()), qn=/^\$?\s*\d[\d.,]*$/.test(q)?q.replace(/\D/g,''):'', cta=$('cta').value, fte=$('fte').value, fcat=$('fcat').value, vtr=$('vtr').checked, glob=busquedaGlobal();
  var base=glob?ALL:ALL.filter(function(o){ return o.k===clave; });
  function pasa(o){
    if(cta && o.cuenta!==cta && o.destino!==cta) return false;
    if(fte && fuenteDe(o)!==fte) return false;
    if(fcat && o.cat!==fcat) return false;
    if(!vtr && o.tipo==='T') return false;
    if(q){ var s=sinT(o.cat+' '+o.sub+' '+o.nota+' '+o.m.desc+' '+o.cuenta+' '+(o.destino||'')+' '+(o.via||''));  /* sin tildes; «5990» o «5.990» encuentra ese monto */
      if(s.indexOf(q)<0 && !(qn && (String(Math.round(Math.abs(o.monto)))===qn || String(Math.round(Math.abs(o.m.importe||0)))===qn))) return false; }
    return true; }
  var filas=base.filter(pasa);
  /* Totales y aviso sin el filtro de tipo ni el del aviso: tocar «Gastos» no deja «Ingresos $0».
     Ingresos y gastos del mes van por mes contable (o.mc, igual que Estadísticas y Plan); la lista, en su fecha real. */
  var t=totales(filas), mcIn=0, mcFuera=0;
  if(!glob){ var tm=totales(ALL.filter(function(o){ if(o.mc!==clave && o.k!==clave) return false; if(!pasa(o)) return false; if(o.mc!==o.k && !o.pend){ if(o.mc===clave) mcIn++; else mcFuera++; } return o.mc===clave; })); t.I=tm.I; t.G=tm.G; }
  if(!t.sm && !t.sp) filtroAv=false;
  filas=filas.filter(function(o){ return (tipoDet==='todo' || o.tipo===tipoDet) && (!filtroAv || o.pend); });
  var R=$('resumen'); R.innerHTML='';
  [['I','Ingresos',t.I,'i'],['G','Gastos',t.G,'g']].forEach(function(x){
    var on=tipoDet===x[0], b=el('button','tt'+(on?' on':'')); b.type='button'; b.setAttribute('aria-pressed',on);
    b.setAttribute('aria-label',(on?'Quitar el filtro de ':'Ver solo ')+x[1].toLowerCase()+': '+pesos(x[2]));
    b.appendChild(el('span','k',x[1]+(on?' ✕':''))); b.appendChild(el('span','v '+x[3],pesos(x[2])));
    b.addEventListener('click',function(){ tipoDet=on?'todo':x[0]; dibujar(); }); R.appendChild(b); });
  var bl=el('div','tt bal'); bl.appendChild(el('span','k',glob?'Resultados':'Balance'));
  bl.appendChild(el('span','v',glob?filas.length.toLocaleString('es-CL')+' mov.':pesos(t.I-t.G))); R.appendChild(bl);
  var A=$('avisos'); A.innerHTML='';
  if(t.sm||t.sp){
    var p=[]; if(t.sm) p.push(t.sm+' sin monto'); if(t.sp) p.push(t.sp+' en otra moneda sin pesos');
    var ba=el('button','avl'+(filtroAv?' on':''),(filtroAv?'Solo: ':'⚠ ')+p.join(' · ')+(filtroAv?' ✕':' ›')); ba.type='button'; ba.setAttribute('aria-pressed',filtroAv);
    ba.title='No suman a los totales. Toca para '+(filtroAv?'ver todos los movimientos':'ver solo esos');
    ba.addEventListener('click',function(){ filtroAv=!filtroAv; dibujar(); }); A.appendChild(ba);
  }
  if(mcIn||mcFuera) A.appendChild(el('div','note','Totales por mes contable'+(mcIn?': suman '+mcIn+' de otro mes':'')+(mcFuera?(mcIn?' y':':')+' no suman '+mcFuera+' que cuentan en otro':'')+'.'));
  if(A.dataset.extra) A.appendChild(el('div','note',A.dataset.extra));
  var sc=$('schart'); sc.innerHTML='';
  if(glob && filas.length){
    var tipoG=t.G>=t.I?'G':'I';
    grafico(sc,'Cuánto por mes ('+(tipoG==='G'?'gastos':'ingresos')+')',function(o){ return o.tipo===tipoG; },tipoG==='G'?'var(--gasto)':'var(--ingreso)',filas);
  }
  if(!glob && vistaDet==='cal'){ calendario($('dias'),filas); return; }
  pintarDias($('dias'),filas,glob,glob?LIM:0,{compras:filaCompra, vacio:function(){ return hayFiltros()?vacio('No hay movimientos con estos filtros.','Quitar filtros',quitarFiltros):vacio('No hay movimientos este mes.'); }});
}
/* Filtros de la pestaña Movimientos (búsqueda, tipo, cuenta, categoría, origen, traspasos, «sin monto / sin pesos») */
function hayFiltros(){ return !!($('q').value.trim() || tipoDet!=='todo' || filtroAv || $('cta').value || $('fte').value || $('fcat').value || !$('vtr').checked); }
function quitarFiltros(){ $('q').value=''; $('cta').value=''; $('fte').value=''; $('fcat').value=''; $('vtr').checked=true; tipoDet='todo'; filtroAv=false; dibujar(); }
var vistaDet='lista', diaSel=null;
function calendario(host,filas){
  host.innerHTML='';
  var y=+clave.slice(0,4), mo=+clave.slice(5,7), n=dim(y,mo), pri=(new Date(y,mo-1,1).getDay()+6)%7, D={};
  filas.forEach(function(o){ var d=+o.fecha.slice(8,10), x=D[d]=D[d]||{g:0,i:0,l:[]}; x.l.push(o); if(o.pend) return; if(o.tipo==='G') x.g+=o.monto; else if(o.tipo==='I') x.i+=o.monto; });
  var g=el('div','cal'); ['L','M','M','J','V','S','D'].forEach(function(d){ g.appendChild(el('div','cdow',d)); });
  for(var i=0;i<pri;i++) g.appendChild(el('div','cday vacio'));
  for(var d=1;d<=n;d++){ (function(d){
    var x=D[d], f=clave+'-'+('0'+d).slice(-2), c=el('button','cday'+(f===FHOY?' hoy':'')+(diaSel===d?' sel':'')+(f>FHOY?' fut':'')); c.type='button';
    c.appendChild(el('span','cn',String(d)));
    if(x){ if(x.i) c.appendChild(el('span','ci',corto(x.i))); if(x.g) c.appendChild(el('span','cg',corto(x.g))); if(!x.i&&!x.g) c.appendChild(el('span','ct','·')); }
    c.setAttribute('aria-label',d+' de '+MESES[mo-1]+(x?': gastos '+pesos(x.g)+', ingresos '+pesos(x.i):': sin movimientos'));
    c.addEventListener('click',function(){ diaSel=diaSel===d?null:d; dibujar(); });
    g.appendChild(c); })(d); }
  host.appendChild(g);
  var det=el('div'); host.appendChild(det);
  if(diaSel && D[diaSel]) pintarDias(det,D[diaSel].l,false,0,{compras:filaCompra});
  else det.appendChild(el('p','ayuda',diaSel?'Ese día no tiene movimientos.':'Toca un día para ver sus movimientos. En rojo lo gastado y en verde lo que entró (sin traspasos).'));
}

/* ---------- Gráfico de línea mensual ---------- */
function rangoMeses(fuente){
  var todos={}; (fuente||ALL).forEach(function(o){ todos[o.k]=1; }); var ks=Object.keys(todos).sort();
  var min=ks[0]||KHOY, max=KHOY;
  if(rango.modo==='6') return mesesEntre(sumarMeses(KHOY,-5),KHOY);
  if(rango.modo==='12') return mesesEntre(sumarMeses(KHOY,-11),KHOY);
  if(rango.modo==='todo') return mesesEntre(min<=max?min:max,max);
  var d=rango.desde||sumarMeses(KHOY,-11), h=rango.hasta||KHOY; if(d>h){ var x=d; d=h; h=x; }
  return mesesEntre(d,h);
}
/* fijos: lista de meses ya decidida (sin controles propios de rango) */
/* mc: suma por mes contable (Estadísticas); sin él, por la fecha real (Movimientos) */
function grafico(host,titulo,filtro,color,fuente,fijos,ref,mc){
  var box=el('div','chartbox'), ctrl=el('div','ctrl'); ctrl.appendChild(el('span','ttl',titulo));
  if(!fijos){
    var seg=el('div','seg'); seg.setAttribute('role','group'); seg.setAttribute('aria-label','Rango del gráfico');
    [['6','6 meses'],['12','12 meses'],['todo','Todo'],['rango','Elegir']].forEach(function(x){
      var b=el('button',null,x[1]); b.setAttribute('aria-pressed',rango.modo===x[0]); b.style.padding='4px 9px'; b.style.fontSize='13px';
      b.addEventListener('click',function(){ rango.modo=x[0]; dibujar(); }); seg.appendChild(b); });
    ctrl.appendChild(seg);
  }
  box.appendChild(ctrl);
  if(!fijos && rango.modo==='rango'){
    var opciones=mesesData();
    var rg=el('div','rng'); rg.appendChild(el('span',null,'Desde'));
    rg.appendChild(selMes(opciones,rango.desde||sumarMeses(KHOY,-11),function(v){rango.desde=v;dibujar();}));
    rg.appendChild(el('span',null,'hasta'));
    rg.appendChild(selMes(opciones,rango.hasta||KHOY,function(v){rango.hasta=v;dibujar();}));
    box.appendChild(rg);
  }
  var ms=fijos||rangoMeses(fuente), val={}; ms.forEach(function(k){ val[k]=0; });
  (fuente||ALL).forEach(function(o){ var k=mc?o.mc:o.k; if(o.pend||!(k in val)) return; if(filtro(o)) val[k]+=o.monto; });
  var pts=ms.map(function(k){ return {k:k,v:val[k]}; });
  var tip=el('div','ctip');
  var tot=pts.reduce(function(a,p){return a+p.v;},0), prom=pts.length?tot/pts.length:0;
  tip.textContent='Promedio mensual '+pesos(prom)+' · total '+pesos(tot);
  box.appendChild(svgLinea(pts,color,prom,function(p){ tip.innerHTML=''; tip.appendChild(document.createTextNode(nombre(p.k)+': ')); tip.appendChild(el('b',null,pesos(p.v))); },ref));
  box.appendChild(tip); host.appendChild(box);
}
function selMes(ops,v,cb){ var s=document.createElement('select'); ops.forEach(function(k){ var o=document.createElement('option'); o.value=k; o.textContent=mesC(k); s.appendChild(o); }); s.value=ops.indexOf(v)>=0?v:ops[ops.length-1]; s.addEventListener('change',function(){cb(s.value);}); return s; }
var NS='http://www.w3.org/2000/svg';
function sv(tag,at){ var e=document.createElementNS(NS,tag); for(var k in at) e.setAttribute(k,at[k]); return e; }
function svgLinea(pts,color,prom,onSel,ref){  /* ref: {v, t} línea de referencia (el tope) */
  var W=340,H=190,L=46,R=10,T=10,B=26, w=W-L-R, h=H-T-B;
  var svg=sv('svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':'Gráfico de línea por mes'});
  var vs=pts.map(function(p){return p.v;}).concat(ref?[ref.v]:[]), mx=Math.max.apply(null,vs.concat([0])), mn=Math.min.apply(null,vs.concat([0]));
  if(mx===mn) mx=mn+1;
  var paso=niceStep((mx-mn)/4), top=Math.ceil(mx/paso)*paso, bot=Math.floor(mn/paso)*paso;
  function Y(v){ return T+h-(v-bot)/(top-bot)*h; }
  function X(i){ return L+(pts.length<2?w/2:i*w/(pts.length-1)); }
  for(var g=bot; g<=top+1e-6; g+=paso){ svg.appendChild(sv('line',{x1:L,x2:W-R,y1:Y(g),y2:Y(g),'class':'grid'})); var tx=sv('text',{x:L-6,y:Y(g)+3,'text-anchor':'end','class':'ax'}); tx.textContent=corto(g); svg.appendChild(tx); }
  if(pts.length>1) svg.appendChild(sv('line',{x1:L,x2:W-R,y1:Y(prom),y2:Y(prom),'class':'avg'}));
  if(ref){ svg.appendChild(sv('line',{x1:L,x2:W-R,y1:Y(ref.v),y2:Y(ref.v),'class':'tope'})); var rt=sv('text',{x:W-R,y:Y(ref.v)-4,'text-anchor':'end','class':'ax tope'}); rt.textContent=ref.t; svg.appendChild(rt); }
  var cada=Math.max(1,Math.ceil(pts.length/7));
  pts.forEach(function(p,i){ if(i%cada!==0 && i!==pts.length-1) return; if(i!==pts.length-1 && pts.length-1-i<cada*0.6) return; var m=+p.k.slice(5,7); var tx=sv('text',{x:X(i),y:H-8,'text-anchor':'middle','class':'ax'}); tx.textContent=MESC[m-1]+(m===1||i===0?' '+p.k.slice(2,4):''); svg.appendChild(tx); });
  var d=pts.map(function(p,i){ return (i?'L':'M')+X(i).toFixed(1)+' '+Y(p.v).toFixed(1); }).join(' ');
  svg.appendChild(sv('path',{d:d,'class':'ln',stroke:color}));
  var r=pts.length>36?0:3, sel=null;
  pts.forEach(function(p,i){
    var c=sv('circle',{cx:X(i),cy:Y(p.v),r:r,'class':'pt',fill:color}); svg.appendChild(c);
    var bw=pts.length<2?w:w/(pts.length-1);
    var hit=sv('rect',{x:X(i)-bw/2,y:T,width:bw,height:h,'class':'hit'});
    function act(){ if(sel) sel.setAttribute('r',r); c.setAttribute('r',5); sel=c; onSel(p); }
    hit.addEventListener('click',act); hit.addEventListener('mouseenter',act); svg.appendChild(hit);
  });
  return svg;
}
function niceStep(x){ if(x<=0) return 1; var e=Math.pow(10,Math.floor(Math.log10(x))), f=x/e; return (f<=1?1:f<=2?2:f<=2.5?2.5:f<=5?5:10)*e; }
