/* Pestaña Movimientos: resumen, lista por día, calendario y gráfico de línea mensual. */
/* ---------- Movimientos ---------- */
var buscaAb=false, filtroAv=false;   /* 🔍 abierto · filtro «solo sin monto / sin pesos» (aviso amarillo) */
function dDetalle(){
  var q=sinT($('q').value.trim()), qn=/^\$?\s*\d[\d.,]*$/.test(q)?q.replace(/\D/g,''):'', glob=busquedaGlobal();
  var base=glob?ALL:ALL.filter(function(o){ return o.k===clave; });
  function pasa(o){
    if(!filPasa(o)) return false;    /* filtro del embudo (filAbrir) */
    if(q){ var s=sinT(o.cat+' '+o.sub+' '+o.nota+' '+o.m.desc+' '+o.cuenta+' '+(o.destino||'')+' '+(o.via||''));  /* sin tildes; «5990» o «5.990» encuentra ese monto */
      if(s.indexOf(q)<0 && !(qn && (String(Math.round(Math.abs(o.monto)))===qn || String(Math.round(Math.abs(o.m.importe||0)))===qn))) return false; }
    return true; }
  var filas=base.filter(pasa);
  /* Totales y aviso sin el filtro de tipo ni el del aviso: tocar «Gastos» no deja «Ingresos $0».
     Ingresos y gastos del mes van por mes contable (o.mc, igual que Estadísticas y Plan); la lista, en su fecha real. */
  var t=totales(filas), mcIn=[], mcFuera=[];
  if(!glob){ var tm=totales(ALL.filter(function(o){ if(o.mc!==clave && o.k!==clave) return false; if(!pasa(o)) return false; if(o.mc!==o.k && !o.pend){ if(o.mc===clave) mcIn.push(o); else mcFuera.push(o); } return o.mc===clave; })); t.I=tm.I; t.G=tm.G; }
  if(!t.sm && !t.sp) filtroAv=false;
  filas=filas.filter(function(o){ return (tipoDet==='todo' || o.tipo===tipoDet) && (!filtroAv || o.pend); });
  var R=$('resumen'); R.innerHTML='';
  [['I','Ingresos',t.I,'i'],['G','Gastos',t.G,'g']].forEach(function(x){
    var on=tipoDet===x[0], b=el('button','tt'+(on?' on':'')); b.type='button'; b.setAttribute('aria-pressed',on);
    b.setAttribute('aria-label',(on?'Quitar el filtro de ':'Ver solo ')+x[1].toLowerCase()+': '+pesos(x[2]));
    b.appendChild(el('span','k',x[1]+(on?' ✕':''))); b.appendChild(el('span','v '+x[3],pesos(x[2])));
    b.addEventListener('click',function(){ tipoDet=on?'todo':x[0]; dibujar(); }); R.appendChild(b); });
  var bl=el(glob?'div':'button','tt bal'), bk=el('span','k',glob?'Resultados':'Balance'); bl.appendChild(bk);
  if(!glob) bk.appendChild(el('span','inf',' ⓘ'));   /* se puede tocar: explica el balance y el mes contable (Ignacio, 7-dic-2026) */
  bl.appendChild(el('span','v',glob?filas.length.toLocaleString('es-CL')+' mov.':pesos(t.I-t.G))); R.appendChild(bl);
  if(!glob){ bl.type='button'; bl.setAttribute('aria-label','Balance: '+pesos(t.I-t.G)+'. Toca para ver cómo se calcula'); bl.addEventListener('click',function(){ abrirBalance(t,mcIn,mcFuera); }); }
  /* Sin monto / sin pesos: van al ⚠ del encabezado (avisoTop, dibujo.js); con el filtro puesto, una franja para quitarlo */
  var A=$('avisos'); A.innerHTML='';
  if(t.sm||t.sp){
    var verlos={t:'Ver solo esos', fn:function(){ filtroAv=true; dibujar(); }};
    if(t.sm) avisoTop(t.sm+(t.sm>1?' movimientos':' movimiento')+' sin monto','Le falta el monto: no suma a ningún total.',verlos);
    if(t.sp) avisoTop(t.sp+' en otra moneda sin pesos','Tiene el monto en otra moneda pero falta cuánto fue en pesos.',verlos);
  }
  if(filtroAv){
    var p=[]; if(t.sm) p.push(t.sm+' sin monto'); if(t.sp) p.push(t.sp+' en otra moneda sin pesos');
    var ba=el('button','avl on','Solo: '+p.join(' · ')+' ✕'); ba.type='button'; ba.setAttribute('aria-pressed','true');
    ba.title='Toca para ver todos los movimientos'; ba.addEventListener('click',function(){ filtroAv=false; dibujar(); }); A.appendChild(ba);
  }
  if(filActivo()){
    var fc=el('div','filchip'), fb=el('button','avl on','Filtro: '+filTexto()); fb.type='button'; fb.addEventListener('click',filAbrir);
    var fx=el('button','avl on','✕'); fx.type='button'; fx.setAttribute('aria-label','Quitar el filtro'); fx.addEventListener('click',function(){ filLimpiar(); dibujar(); });
    fc.appendChild(fb); fc.appendChild(fx); A.appendChild(fc);
  }
  var sc=$('schart'); sc.innerHTML='';
  if(glob && filas.length){
    var tipoG=t.G>=t.I?'G':'I';
    grafico(sc,'Cuánto por mes ('+(tipoG==='G'?'gastos':'ingresos')+')',function(o){ return o.tipo===tipoG; },tipoG==='G'?'var(--gasto)':'var(--ingreso)',filas);
  }
  if(!glob && vistaDet==='cal'){ calendario($('dias'),filas); return; }
  pintarDias($('dias'),filas,glob,glob?LIM:0,{compras:filaCompra, vacio:function(){ return hayFiltros()?vacio('No hay movimientos con estos filtros.','Quitar filtros',quitarFiltros):vacio('No hay movimientos este mes.'); }});
}
/* Filtros de la pestaña Movimientos (búsqueda, tipo, cuenta, categoría, origen, traspasos, «sin monto / sin pesos») */
function hayFiltros(){ return !!($('q').value.trim() || tipoDet!=='todo' || filtroAv || filActivo()); }
function quitarFiltros(){ $('q').value=''; filLimpiar(); tipoDet='todo'; filtroAv=false; dibujar(); }

/* ---------- Filtro de Movimientos (como Registro Contable) ----------
   Embudo del encabezado → hoja con el mes (‹ dic 2026 ›), resumen de lo filtrado (ingresos, gastos, balance; el anillo = % del total del mes)
   y tres pestañas: Ingresos y Gastos (casillas por categoría y «Todas»; cada categoría se despliega en sus subcategorías) y Cuenta (casillas
   por cuenta agrupadas como en Cuentas, y si mirar lo que entra, lo que sale o ambos). Abajo: traspasos y origen. Al cerrar, la lista y los
   totales de Movimientos muestran solo lo filtrado; el filtro se mantiene al cambiar de mes hasta quitarlo (✕ o «Limpiar»).
   FIL.I / FIL.G: null = todas · {cat:true | {sub:true}} = solo esas. FIL.ctas: null = todas · {cuenta:true}. */
var FIL, FILV={tab:'G', abiertas:{}};
function filLimpiar(){ FIL={I:null, G:null, ctas:null, dir:'ambas', fte:'', vtr:true}; }
filLimpiar();
function filActivo(){ return !!(FIL.I||FIL.G||FIL.ctas||FIL.fte||!FIL.vtr); }
function filPasa(o){
  if(FIL.fte && fuenteDe(o)!==FIL.fte) return false;
  if(o.tipo==='T'){ if(!FIL.vtr || FIL.I || FIL.G) return false; }        /* un traspaso no es ingreso ni gasto: sale si se filtran categorías */
  else { var s=FIL[o.tipo]; if(s){ var v=s[o.cat]; if(!v || (v!==true && !v[o.sub||SINSUB])) return false; } }
  if(FIL.ctas){ var S=FIL.ctas, m=o.m, t=m.tipoRaw, sale=t!=='I' && !!S[m.cuenta], entra=t==='I'?!!S[m.cuenta]:(t==='T' && !!S[m.cat]);
    if(FIL.dir==='sale'?!sale:FIL.dir==='entra'?!entra:!(sale||entra)) return false; }
  return true;
}
function filNombres(o,n){ var k=Object.keys(o); return k.length?k.slice(0,n).join(', ')+(k.length>n?' +'+(k.length-n):''):'ninguna'; }
function filTexto(){
  var p=[];
  if(FIL.G) p.push('gastos '+filNombres(FIL.G,2)); if(FIL.I) p.push('ingresos '+filNombres(FIL.I,2));
  if(FIL.ctas) p.push(filNombres(FIL.ctas,2)+(FIL.dir==='sale'?' (lo que sale)':FIL.dir==='entra'?' (lo que entra)':''));
  if(!FIL.vtr) p.push('sin traspasos'); if(FIL.fte) p.push('origen '+FIL.fte);
  return p.join(' · ');
}
/* Categorías de un tipo en los últimos 12 meses (y las del mes a la vista); monto = el del mes, por mes contable como los totales */
function filCats(t){
  var desde=sumarMeses(clave,-12), C={};
  ALL.forEach(function(o){ if(o.tipo!==t || (o.k<desde && o.mc!==clave)) return; var c=C[o.cat]=C[o.cat]||{n:o.cat, m:0, subs:{}}, sb=o.sub||SINSUB;
    if(!(sb in c.subs)) c.subs[sb]=0; if(o.mc===clave && !o.pend){ c.m+=o.monto; c.subs[sb]+=o.monto; } });
  return Object.keys(C).map(function(k){ return C[k]; }).sort(function(a,b){ return (b.m-a.m)||a.n.localeCompare(b.n); });
}
function filCtas(){
  var vis={}, G=GRUPOS.map(function(g){ return {k:g[0], t:g[1], l:[]}; }), otras={k:'', t:'Otras', l:[]}, desde=sumarMeses(clave,-12);
  SAL.forEach(function(a){ vis[a.n]=1; (G.filter(function(x){ return x.k===a.t; })[0]||otras).l.push(a.n); });
  ALL.forEach(function(o){ if(o.k<desde) return; [o.m.cuenta, o.m.tipoRaw==='T'?o.m.cat:''].forEach(function(n){ if(n && !vis[n]){ vis[n]=1; otras.l.push(n); } }); });
  otras.l.sort(); return G.concat([otras]).filter(function(g){ return g.l.length; });
}
/* Casillas: «Todas» = null; al quitar una se materializa la lista; si vuelven a estar todas, null otra vez */
function filTodas(o,todas){ return todas.length && todas.every(function(k){ return o[k]===true; }) && Object.keys(o).length===todas.length; }
function filTogCat(t,cats,c){
  var n=cats.map(function(x){ return x.n; }), s=FIL[t]; if(!s){ s={}; n.forEach(function(k){ s[k]=true; }); }
  if(s[c]) delete s[c]; else s[c]=true; FIL[t]=filTodas(s,n)?null:s;
}
function filTogSub(t,cats,c,sb){
  var n=cats.map(function(x){ return x.n; }), subs=Object.keys(cats.filter(function(x){ return x.n===c; })[0].subs), s=FIL[t];
  if(!s){ s={}; n.forEach(function(k){ s[k]=true; }); }
  var v=s[c]; if(v===true){ v={}; subs.forEach(function(x){ v[x]=true; }); } else if(!v) v={};
  if(v[sb]) delete v[sb]; else v[sb]=true;
  if(!Object.keys(v).length) delete s[c]; else s[c]=subs.every(function(x){ return v[x]; })?true:v;
  FIL[t]=filTodas(s,n)?null:s;
}
function filCasilla(txt,est,fn,cls,monto){
  var r=el('label','fchk'+(cls?' '+cls:'')), i=document.createElement('input'); i.type='checkbox';
  i.checked=est===true||est==='si'; i.indeterminate=est==='parte'; i.addEventListener('change',fn); r.appendChild(i);
  r.appendChild(el('span','n',txt)); if(monto) r.appendChild(el('span','m',pesos(monto))); return r;
}
function anillo(p,color){
  var r=14, c=2*Math.PI*r, s=sv('svg',{viewBox:'0 0 36 36',width:22,height:22,'aria-hidden':'true'});
  s.appendChild(sv('circle',{cx:18,cy:18,r:r,fill:'none',stroke:'var(--line)','stroke-width':4}));
  if(p>0) s.appendChild(sv('circle',{cx:18,cy:18,r:r,fill:'none',stroke:color,'stroke-width':4,'stroke-linecap':'round','stroke-dasharray':(c*Math.min(1,p))+' '+c,transform:'rotate(-90 18 18)'}));
  return s;
}
function filAbrir(){
  if(CAPAS.length) return;
  var box=hojaBase('Filtrar movimientos','La lista y los totales de Movimientos muestran solo lo que marques'), cuerpo=el('div','fil'); box.appendChild(cuerpo);
  var acc=el('div','acc'), bl=el('button','btn','Limpiar'), bv=el('button','btn pri','Ver'); acc.style.gridTemplateColumns='1fr 2fr';
  bl.addEventListener('click',function(){ filLimpiar(); cambio(); }); bv.addEventListener('click',atras);
  acc.appendChild(bl); acc.appendChild(bv); box.appendChild(acc); fijarPie(acc);
  function cambio(){ dibujar(); pintar(); }
  function pintar(){
    var y=cuerpo.closest('.ficha'), sc=y?y.scrollTop:0; cuerpo.innerHTML='';
    if(!busquedaGlobal()){
      var ks=claves(), i=ks.indexOf(clave), mb=el('div','fil-mes'), bp=el('button','btn mesb','‹'), bn=el('button','btn mesb','›');
      bp.setAttribute('aria-label','Mes anterior'); bn.setAttribute('aria-label','Mes siguiente'); bp.disabled=!(i<ks.length-1); bn.disabled=!(i>0);
      bp.addEventListener('click',function(){ mesIr(-1); pintar(); }); bn.addEventListener('click',function(){ mesIr(1); pintar(); });
      mb.appendChild(bp); mb.appendChild(el('b',null,nombre(clave))); mb.appendChild(bn); cuerpo.appendChild(mb);
    }
    var a={I:0,G:0}, f={I:0,G:0}, nl=0;
    ALL.forEach(function(o){ if(o.k===clave && filPasa(o)) nl++; if(o.mc!==clave || o.pend || (o.tipo!=='I' && o.tipo!=='G')) return; a[o.tipo]+=o.monto; if(filPasa(o)) f[o.tipo]+=o.monto; });
    var rs=el('div','fil-res');
    [['Ingresos',f.I,a.I,'var(--ingreso)','i'],['Gastos',f.G,a.G,'var(--gasto)','g']].forEach(function(x){
      var t=el('div','tile'), pc=x[2]?x[1]/x[2]:0; t.appendChild(anillo(pc,x[3])); t.title=Math.round(pc*100)+'% de los '+x[0].toLowerCase()+' del mes';
      t.appendChild(el('div','k',x[0])); t.appendChild(el('div','v '+x[4],pesos(x[1]))); rs.appendChild(t); });
    var tb=el('div','tile'); tb.appendChild(el('div','k','Balance')); tb.appendChild(el('div','v',pesos(f.I-f.G))); rs.appendChild(tb);
    cuerpo.appendChild(rs);
    bv.textContent=busquedaGlobal()?'Ver resultados':'Ver '+nl.toLocaleString('es-CL')+' movimiento'+(nl===1?'':'s');
    var seg=el('div','seg full'); seg.setAttribute('role','group'); seg.setAttribute('aria-label','Qué filtrar');
    [['I','Ingresos'],['G','Gastos'],['C','Cuenta']].forEach(function(x){
      var on=FILV.tab===x[0], b=el('button',null,x[1]+((x[0]==='C'?FIL.ctas:FIL[x[0]])?' •':'')); b.type='button'; b.setAttribute('aria-pressed',on);
      b.addEventListener('click',function(){ FILV.tab=x[0]; pintar(); }); seg.appendChild(b); });
    cuerpo.appendChild(seg);
    var L=el('div','fil-l'); cuerpo.appendChild(L);
    if(FILV.tab!=='C'){
      var t=FILV.tab, cats=filCats(t);
      if(!cats.length) L.appendChild(el('div','ayuda','No hay '+(t==='I'?'ingresos':'gastos')+' en los últimos 12 meses.'));
      else L.appendChild(filCasilla('Todas',!FIL[t]?'si':Object.keys(FIL[t]).length?'parte':'no',function(){ FIL[t]=FIL[t]?null:{}; cambio(); },'ftod'));
      cats.forEach(function(c){
        var subs=Object.keys(c.subs), ab=!!FILV.abiertas[t+c.n], st=!FIL[t]?'si':!FIL[t][c.n]?'no':FIL[t][c.n]===true?'si':'parte';
        var r=filCasilla(c.n,st,function(){ filTogCat(t,cats,c.n); cambio(); },null,c.m);
        if(subs.length>1 || (subs.length===1 && subs[0]!==SINSUB)){
          var ex=el('button','btn exp',ab?'▴':'▾'); ex.type='button'; ex.setAttribute('aria-expanded',ab); ex.setAttribute('aria-label',(ab?'Ocultar':'Ver')+' subcategorías de '+c.n);
          ex.addEventListener('click',function(e){ e.preventDefault(); FILV.abiertas[t+c.n]=!ab; pintar(); }); r.appendChild(ex);
        }
        L.appendChild(r);
        if(ab) subs.sort(function(x,y){ return (c.subs[y]-c.subs[x])||(x===SINSUB?1:y===SINSUB?-1:x.localeCompare(y)); }).forEach(function(sb){
          var v=FIL[t]&&FIL[t][c.n], on=!FIL[t] || v===true || !!(v && v[sb]);
          L.appendChild(filCasilla(sb,on,function(){ filTogSub(t,cats,c.n,sb); cambio(); },'fsub',c.subs[sb])); });
      });
    } else {
      var dir=el('div','seg full'); dir.setAttribute('role','group'); dir.setAttribute('aria-label','Qué mirar de las cuentas');
      [['ambas','Entra y sale'],['entra','Lo que entra'],['sale','Lo que sale']].forEach(function(x){
        var b=el('button',null,x[1]); b.type='button'; b.setAttribute('aria-pressed',FIL.dir===x[0]); b.addEventListener('click',function(){ FIL.dir=x[0]; cambio(); }); dir.appendChild(b); });
      L.appendChild(dir);
      var grs=filCtas(), todas=[]; grs.forEach(function(g){ todas=todas.concat(g.l); });
      function togCtas(lst,on){ var s=FIL.ctas; if(!s){ s={}; todas.forEach(function(k){ s[k]=true; }); } lst.forEach(function(k){ if(on) s[k]=true; else delete s[k]; }); FIL.ctas=filTodas(s,todas)?null:s; cambio(); }
      L.appendChild(filCasilla('Todas',!FIL.ctas?'si':Object.keys(FIL.ctas).length?'parte':'no',function(){ FIL.ctas=FIL.ctas?null:{}; cambio(); },'ftod'));
      grs.forEach(function(g){
        var n=g.l.filter(function(k){ return !FIL.ctas || FIL.ctas[k]; }).length;
        L.appendChild(filCasilla(g.t,n===g.l.length?'si':n?'parte':'no',function(){ togCtas(g.l,n!==g.l.length); },'fgrp'));
        g.l.forEach(function(k){ L.appendChild(filCasilla(k,!FIL.ctas || !!FIL.ctas[k],function(){ togCtas([k],!(!FIL.ctas || FIL.ctas[k])); },'fsub')); });
      });
    }
    var mas=el('div','fil-mas'); mas.appendChild(el('div','fil-gt','Más'));
    mas.appendChild(filCasilla('Incluir traspasos entre tus cuentas'+((FIL.I||FIL.G)?' (no se ven al filtrar categorías)':''),FIL.vtr,function(){ FIL.vtr=!FIL.vtr; cambio(); }));
    var fs={}; ALL.forEach(function(o){ var k=fuenteDe(o); fs[k]=(fs[k]||0)+1; });
    var sf=document.createElement('select'); sf.setAttribute('aria-label','Origen'); sf.appendChild(new Option('Cualquier origen',''));
    Object.keys(fs).sort(function(x,y){ return fs[y]-fs[x]; }).forEach(function(k){ sf.appendChild(new Option(k+' ('+fs[k].toLocaleString('es-CL')+')',k)); });
    sf.value=FIL.fte; sf.addEventListener('change',function(){ FIL.fte=sf.value; cambio(); }); mas.appendChild(sf); cuerpo.appendChild(mas);
    if(y) y.scrollTop=sc;
  }
  pintar();
}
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
/* Tocar «Balance» (Ignacio, 7-dic-2026): cómo se calcula y qué es el mes contable, con los movimientos que este mes suma de otro
   mes o que cuentan en otro. Reemplaza la franja amarilla «Totales por mes contable…» de arriba de la lista. */
function abrirBalance(t,mcIn,mcFuera){
  var box=hojaBase('Balance de '+nombre(clave),'Ingresos − Gastos del mes contable');
  box.appendChild(el('p','balcuenta',pesos(t.I)+' − '+pesos(t.G)+' = '+pesos(t.I-t.G)));
  box.appendChild(el('p','mcp','Mes contable: algunos movimientos cuentan en otro mes que el de su fecha (por ejemplo, el sueldo que llega a fin de mes cuenta en el siguiente), según tus reglas o lo que elegiste en su ficha («Cuenta en»). Así los totales muestran con qué plata viviste cada mes. En la lista se siguen viendo en su fecha real.'));
  function lista(tit,l){ if(!l.length) return; box.appendChild(el('div','balsec',tit)); var c=el('div','lcard'); l.forEach(function(o){ c.appendChild(fila(o,{fecha:true, mc:true})); }); box.appendChild(c); }
  lista('Suma '+mcIn.length+' de otro mes',mcIn);
  lista('No suma '+mcFuera.length+' que cuenta'+(mcFuera.length>1?'n':'')+' en otro mes',mcFuera);
  if(!mcIn.length && !mcFuera.length) box.appendChild(el('p','mcp','Este mes no hay movimientos que cuenten en otro mes.'));
  botones(box,[[reglasMes().length?'Ver las reglas de mes contable':'Crear una regla de mes contable',function(){ if(reglasMes().length) abrirReglasMes(); else abrirReglaMes(null); }]]).style.marginTop='12px';
}
