/* Pestaña Estadísticas: torta por categoría y detalle de una categoría. */
/* ---------- Estadísticas ---------- */
function delRango(){ var S={}; estMeses().forEach(function(k){ S[k]=1; }); return ALL.filter(function(o){ return S[o.k] && !o.pend && o.fecha<=FHOY; }); }
function dEstad(){
  $('estMain').hidden=!!estCat; $('estDet').hidden=!estCat;
  if(estCat){ dEstDet(); return; }
  var fs=delRango();
  var tot={G:0,I:0}, por={G:{},I:{}};
  fs.forEach(function(o){ if(o.tipo==='T') return; tot[o.tipo]+=o.monto; por[o.tipo][o.cat]=(por[o.tipo][o.cat]||0)+o.monto; });
  var bs=$('estSeg').children; bs[0].textContent='Gastos '+pesos(tot.G); bs[1].textContent='Ingresos '+pesos(tot.I);
  bs[0].setAttribute('aria-pressed',tipoEst==='G'); bs[1].setAttribute('aria-pressed',tipoEst==='I');
  var items=Object.keys(por[tipoEst]).map(function(k){return {n:k,v:por[tipoEst][k]};}).filter(function(x){return x.v>0;}).sort(function(a,b){return b.v-a.v;});
  var neg=Object.keys(por[tipoEst]).filter(function(k){return por[tipoEst][k]<=0;});
  var pos=items.reduce(function(a,x){return a+x.v;},0);
  items.forEach(function(x,i){ x.c='var(--s'+(i<8?i+1:9)+')'; x.p=pos?x.v/pos*100:0; });
  var pie=$('pie'); pie.innerHTML=''; $('tip').textContent=items.length?'Toca una categoría para ver su detalle':'';
  var lista=$('lista'); lista.innerHTML='';
  if(!items.length && !neg.length){ lista.appendChild(vacio('No hay '+(tipoEst==='G'?'gastos':'ingresos')+' en este rango. Prueba con otro mes o rango.')); return; }
  if(items.length){
    var svg=sv('svg',{viewBox:'-110 -110 220 220',role:'img','aria-label':'Gráfico circular por categoría'}), ang=-Math.PI/2;
    items.forEach(function(x){
      var a2=ang+x.p/100*2*Math.PI, R=100, p;
      if(items.length===1) p=sv('circle',{r:R});
      else p=sv('path',{d:'M0 0 L'+(R*Math.cos(ang)).toFixed(2)+' '+(R*Math.sin(ang)).toFixed(2)+' A'+R+' '+R+' 0 '+((a2-ang)>Math.PI?1:0)+' 1 '+(R*Math.cos(a2)).toFixed(2)+' '+(R*Math.sin(a2)).toFixed(2)+' Z'});
      p.setAttribute('fill',x.c); p.setAttribute('tabindex','0'); p.setAttribute('aria-label',x.n+' '+x.p.toFixed(1)+' %');
      p.addEventListener('mouseenter',function(){ $('tip').textContent=x.n+' · '+x.p.toFixed(1).replace('.',',')+' % · '+pesos(x.v); });
      p.addEventListener('click',function(){ abrir(x.n); });
      svg.appendChild(p); ang=a2;
    });
    pie.appendChild(svg);
  }
  items.forEach(function(x){ lista.appendChild(lfila(Math.round(x.p)+'%',x.c,x.n,pesos(x.v),function(){abrir(x.n);})); });
  neg.forEach(function(n){ lista.appendChild(lfila('—',null,n+' (reembolsos)',pesos(por[tipoEst][n]),function(){abrir(n);})); });
}
/* Texto legible sobre un color de serie (var(--sN)): oscuro o blanco según su luminancia (sirve en tema claro y oscuro) */
function tintaSobre(c){
  var m=/var\((--[\w-]+)\)/.exec(c), v=m?getComputedStyle(document.documentElement).getPropertyValue(m[1]).trim():c, h=/^#([\da-f]{6})$/i.exec(v); if(!h) return null;
  var L=[0,2,4].map(function(i){ var x=parseInt(h[1].substr(i,2),16)/255; return x<=0.03928?x/12.92:Math.pow((x+0.055)/1.055,2.4); });
  return 0.2126*L[0]+0.7152*L[1]+0.0722*L[2]>0.18?'#0b1416':'#fff';
}
function lfila(badge,color,nom,monto,cb,sel){
  var r=el('button','lrow'+(sel?' sel':'')); r.type='button';
  var b=el('span','badge'+(color?'':' plain'),badge); if(color){ b.style.background=color; var tc=tintaSobre(color); if(tc) b.style.color=tc; }
  r.appendChild(b); r.appendChild(el('span',null,nom)); r.appendChild(el('span','n',monto)); r.appendChild(el('span','go','›'));
  r.addEventListener('click',cb); return r;
}
function abrir(cat){ estCat=cat; estSub=null; dibujar(); window.scrollTo(0,0); }

function dEstDet(){
  var ms=estMeses();
  $('dNom').textContent=estCat+' · '+(tipoEst==='G'?'gastos':'ingresos');
  var fs=delRango().filter(function(o){ return o.tipo===tipoEst && o.cat===estCat; });
  var tot=fs.reduce(function(a,o){return a+o.monto;},0), subs={};
  fs.forEach(function(o){ var s=o.sub||'Sin subcategoría'; subs[s]=(subs[s]||0)+o.monto; });
  $('dTot').textContent=pesos(tot); $('dTot').appendChild(el('small',null,E.modo==='mes'?'en '+nombre(E.anc):E.modo==='anio'?'en '+E.anc.slice(0,4):(E.modo==='todo'?'en todo el registro':'entre '+mesC(ms[0])+' y '+mesC(ms[ms.length-1]))));
  var host=$('dSubs'); host.innerHTML='';
  host.appendChild(lfila('100%',null,'Todas',pesos(tot),function(){ estSub=null; dibujar(); },!estSub));
  Object.keys(subs).sort(function(a,b){return subs[b]-subs[a];}).forEach(function(s){
    var p=tot?Math.round(subs[s]/tot*100):0;
    host.appendChild(lfila(p+'%',null,s,pesos(subs[s]),function(){ estSub=s; dibujar(); },estSub===s));
  });
  var dc=$('dChart'); dc.innerHTML='';
  var cat=estCat, sub=estSub;
  var mg=ms.length>=2?ms:mesesEntre(sumarMeses(E.anc,-11),E.anc);
  grafico(dc,(sub||cat)+' por mes'+(ms.length<2?' (12 meses hasta '+mesC(E.anc)+')':''),function(o){ return o.fecha<=FHOY && o.tipo===tipoEst && o.cat===cat && (!sub || (o.sub||'Sin subcategoría')===sub); },tipoEst==='G'?'var(--gasto)':'var(--ingreso)',null,mg);
  var lst=fs.filter(function(o){ return !sub || (o.sub||'Sin subcategoría')===sub; });
  pintarDias($('dDias'),lst,ms.length>1&&ms[0].slice(0,4)!==ms[ms.length-1].slice(0,4)||E.modo==='anio',LIM);
}
