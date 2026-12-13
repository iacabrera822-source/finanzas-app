/* Planilla simulada con datos INVENTADOS para la prueba de humo.
   Nunca poner aquí datos reales: este repositorio es público. */
'use strict';

function dd(d) { return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear(); }
/* «Hoy» de la planilla ficticia: la prueba lo fija (fijarHoy) para que los números no cambien de un día a otro */
var HOY = null, CAMBIO = false;
function fijarHoy(d) { HOY = d; }
/* Simula que la planilla cambió mientras la app estaba abierta: llega un movimiento y cambia un saldo inicial (cambian sus firmas) */
function cambiar() { CAMBIO = true; }
function haceDias(n) { var d = HOY ? new Date(HOY.getTime()) : new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return d; }
function iso(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function mesClave(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2); }

var COLS = ['Fecha', 'Cuenta', 'Categoría', 'Subcategorías', 'Nota', 'CLP', 'Ingreso/Gasto', 'Descripción', 'Importe', 'Moneda',
  'Fuente', 'Revisar', 'Mes', 'ID', 'Clave', 'Tipo de cambio', 'Estado'];

function movimientos() {
  var filas = [COLS], id = 1;
  function mov(dias, cuenta, cat, sub, nota, clp, tipo, extra) {
    var d = haceDias(dias), e = extra || {};
    var monto = clp == null ? '' : String(clp);
    filas.push([dd(d), cuenta, cat, sub, nota, monto, tipo, e.desc || ('COMPRA ' + nota.toUpperCase()), e.importe != null ? String(e.importe) : monto,
      e.moneda || 'CLP', e.fuente || 'Correo BCI', e.revisar || '', e.mes || mesClave(d), e.id || ('f' + (id++)), e.clave || '', e.tc || '', e.estado || '']);
  }
  for (var m = 0; m < 4; m++) {
    var b = m * 30;
    mov(b + 2, 'Linea de crédito BCI', 'Sueldo', '', 'Sueldo de prueba', 2000000, 'Ingreso', { fuente: 'Telegram' });
    mov(b + 3, 'Linea de crédito BCI', 'Vivienda', 'Arriendo', 'Arriendo depto', 500000, 'Gasto');
    mov(b + 4, 'Lider BCI', 'Comida', 'Supermercado', 'Supermercado semana', 45990, 'Gasto');
    mov(b + 6, 'Lider BCI', 'Comida', 'Restaurant', 'Almuerzo con amigos', 18500, 'Gasto');
    mov(b + 8, 'Efectivo', 'Transporte', 'Micro', 'Carga tarjeta bip', 10000, 'Gasto', { fuente: 'Telegram' });
    mov(b + 10, 'Linea de crédito BCI', 'Fintual', '', 'Ahorro mensual viaje', 150000, 'Dinero gastado');
    mov(b + 12, 'Linea de crédito BCI', 'Lider BCI', '', 'Pago tarjeta', 64490, 'Dinero gastado', { clave: 'PAGO TARJETA 0000' });
    mov(b + 14, 'Lider BCI', 'Salud', 'Farmacia', 'Remedios', 12990, 'Gasto');
    mov(b + 16, 'Lider BCI', 'Comida', 'Supermercado', 'Devolución producto', -5990, 'Gasto');
    mov(b + 18, 'Linea de crédito BCI', 'Me deben', 'Amigo Uno', 'Pagué la cuenta del asado', 30000, 'Dinero gastado');
    mov(b + 20, 'Cuenta Dolares', 'Suscripciones', 'Software', 'Servicio en la nube', 9500, 'Gasto', { importe: 10, moneda: 'USD', tc: 950 });
  }
  mov(1, 'Me deben', 'Linea de crédito BCI', 'Amigo Uno', 'Me devolvió el asado', 30000, 'Dinero gastado');
  mov(0, 'Lider BCI', 'Comida', 'Restaurant', 'Pendiente por revisar', null, 'Gasto', { revisar: 'Sí (IA)', estado: 'Pendiente', fuente: 'Pantallazo' });
  mov(-20, 'Lider BCI', 'Hogar', 'Muebles', 'Silla (cuota 2/3)', 33000, 'Gasto', { fuente: 'Cuota programada' });
  /* Nota muy larga (ficticia): la fila debe medir lo mismo que una normal, con «…» */
  mov(35, 'Lider BCI', 'Hogar', 'Decoración', 'Cojines, cortinas, una lámpara de pie, dos maceteros grandes y un espejo redondo para el living comprados en la feria de diseño del domingo', 15990, 'Gasto', { id: 'flarga' });
  /* Un cobro (hoja «Cobros»): tu parte, la parte de otros en «Me deben», un pago ya hecho y uno por confirmar */
  mov(5, 'Lider BCI', 'Viajes', '', 'Pasajes playa (1/2 de $120.000)', 30000, 'Gasto', { id: 'fc1' });
  mov(5, 'Lider BCI', 'Me deben', 'Viaje playa', 'Viaje playa · pagado por otros (2/2 de $120.000)', 90000, 'Dinero gastado', { id: 'fc1-2' });
  mov(3, 'Me deben', 'Linea de crédito BCI', 'Viaje playa', 'Pago de Amigo Uno · Viaje playa', 30000, 'Dinero gastado', { id: 'fc2' });
  mov(1, 'Linea de crédito BCI', '', '', 'Transferencia de AMIGA DOS PRUEBA', 30000, 'Ingreso', { id: 'fc3', estado: 'Pendiente' });
  mov(2, 'Lider BCI', 'Comida', 'Restaurant', 'Pizza con amigos', 24000, 'Gasto', { id: 'fc4' });
  /* Un pago que llegó como «reembolso» (gasto negativo) y quedó confirmado: igual se reconoce (grupo 6) */
  mov(2, 'Linea de crédito BCI', 'Deporte', '', 'Transferencia de Amiga Dos — reembolso deporte', -50000, 'Gasto', { id: 'fc5', desc: 'Transferencia recibida de Amiga Dos Prueba' });
  /* Una compra dividida en 3 categorías (mismo ID base): se ve como una sola fila de $57.630 */
  mov(4, 'Lider BCI', 'Hogar', 'Cocina', 'Licuadora (1/3 de $57.630)', 30000, 'Gasto', { id: 'fd1', desc: 'COMPRA TIENDA DE PRUEBA' });
  mov(4, 'Lider BCI', 'Hogar', 'Cocina', 'Sartén (2/3 de $57.630)', 17630, 'Gasto', { id: 'fd1-2', desc: 'COMPRA TIENDA DE PRUEBA' });
  mov(4, 'Lider BCI', 'Hogar', 'Decoración', 'Adornos (3/3 de $57.630)', 10000, 'Gasto', { id: 'fd1-3', desc: 'COMPRA TIENDA DE PRUEBA' });
  /* Mes contable (grupo 8): un bono que llegó el 28 del mes pasado y cuenta en este (regla «Bonos desde el día 25») y uno de hoy que cuenta en el próximo (a mano) */
  var hoy = haceDias(0), d28 = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 28, 12);
  mov(Math.round((hoy - d28) / 86400000), 'Linea de crédito BCI', 'Bonos', '', 'Bono de prueba', 300000, 'Ingreso', { id: 'fm1', mes: mesClave(hoy) });
  mov(0, 'Linea de crédito BCI', 'Bonos', '', 'Bono adelantado de prueba', 100000, 'Ingreso', { id: 'fm2', mes: mesClave(new Date(hoy.getFullYear(), hoy.getMonth() + 1, 1)) });
  if (CAMBIO) mov(0, 'Efectivo', 'Comida', '', 'Movimiento que llegó después', 1234, 'Gasto', { id: 'fnuevo', fuente: 'Telegram' });
  return filas;
}

function aux(hoja) {
  var kh = mesClave(haceDias(0));
  switch (hoja) {
    case 'Config': return [['Clave', 'Valor'], ['Dólar (USD)', '950']];
    case 'Cuentas': return [
      ['Cuenta', 'Grupo', 'Moneda', 'Saldo inicial', 'Fecha saldo inicial', 'Día facturación', 'Día pago', 'Cuenta de pago', 'Tarjeta pareja', 'Incluir en total', 'Oculta', 'Orden'],
      ['Efectivo', 'Efectivo', 'CLP', CAMBIO ? '60000' : '50000', '01/01/2026', '', '', '', '', 'Sí', '', '1'],
      ['Linea de crédito BCI', 'Cuentas', 'CLP', '800000', '01/01/2026', '', '', '', '', 'Sí', '', '2'],
      ['Lider BCI', 'Tarjetas de crédito', 'CLP', '0', '01/01/2026', '25', '5', 'Linea de crédito BCI', 'Lider BCI Dolares', 'Sí', '', '3'],
      ['Lider BCI Dolares', 'Tarjetas de crédito', 'USD', '-20', '01/01/2026', '25', '5', 'Linea de crédito BCI', 'Lider BCI', 'Sí', '', '3,5'],
      ['Cuenta Dolares', 'Cuentas', 'USD', '100', '01/01/2026', '', '', '', '', '', '', '4'],
      ['Me deben', 'Por cobrar', 'CLP', '0', '01/01/2026', '', '', '', '', '', '', '5'],
      ['Fintual', 'Inversiones', 'CLP', '1000000', '01/01/2026', '', '', '', '', '', '', '6'],
      ['Tarjeta Vieja', 'Tarjetas de crédito', 'CLP', '0', '01/01/2026', '', '', '', '', '', 'Sí', '7']];
    /* Presupuestos: columnas y valores que leen plan-calculo.js y plan-vista.js (Activo, Puntual, Objetivo, Estado).
       Mes actual con presupuestos; el siguiente queda sin ninguno. */
    case 'Fijos': return [
      ['ID', 'Nombre', 'Tipo', 'Categoría', 'Subcategoría', 'Monto', 'Moneda', 'Medio', 'Frecuencia', 'Día', 'Desde', 'Hasta', 'Buscar', 'Activo'],
      ['fx1', 'Arriendo', 'Gasto', 'Vivienda', 'Arriendo', '500000', 'CLP', 'Linea de crédito BCI', 'Mensual', '5', '2026-01', '', 'arriendo', 'TRUE'],   /* pagado: «Arriendo depto» */
      ['fx2', 'Sueldo', 'Ingreso', 'Sueldo', '', '2000000', 'CLP', 'Linea de crédito BCI', 'Mensual', '1', '2026-01', '', 'sueldo', 'TRUE'],         /* ingreso fijo */
      ['fx3', 'Servicio en la nube', 'Gasto', 'Suscripciones', 'Software', '10', 'USD', 'Tarjeta', 'Mensual', '20', '2026-01', '', 'nube', 'TRUE'],
      ['fx4', 'Gimnasio', 'Gasto', 'Deporte', '', '25000', 'CLP', 'Linea de crédito BCI', 'Mensual', '28', '2026-01', '', 'gimnasio', 'TRUE'],      /* pendiente: sin movimiento */
      ['fx5', 'Música en streaming', 'Gasto', 'Suscripciones', 'Música', '5000', 'CLP', 'Tarjeta', 'Mensual', '15', '2026-01', '', 'musica', 'FALSE']]; /* pausado */
    case 'Plan': return [
      ['ID', 'Mes', 'Tipo', 'Nombre', 'Categoría', 'Subcategoría', 'Monto', 'Medio', 'Estado', 'Nota'],
      ['p1', kh, 'Presupuesto', 'Comida', 'Comida', '', '300000', 'Tarjeta', 'Pendiente', ''],
      ['p2', kh, 'Presupuesto', 'Transporte', 'Transporte', '', '40000', 'Linea de crédito BCI', 'Pendiente', ''],
      ['p3', kh, 'Puntual', 'Regalo cumpleaños', 'Regalos', '', '25000', 'Tarjeta', 'Pendiente', ''],
      ['p4', '', 'Postergado', 'Bicicleta', 'Deporte', '', '200000', 'Linea de crédito BCI', 'Pendiente', ''],
      ['rm1', '', 'Regla mes', '', 'Bonos', '', '25', 'siguiente', 'Activa', '']];
    case 'Metas': return [
      ['ID', 'Nombre', 'Objetivo', 'Fecha objetivo', 'Aporte mensual', 'Acumulado inicial', 'Buscar', 'Activa'],
      ['m1', 'Ahorro general', '3000000', '31/12/2027', '100000', '500000', '', 'Sí'],
      ['m2', 'Viaje', '1500000', '30/06/2027', '50000', '0', 'viaje', 'Sí']];
    /* «Categorías» (categorias.js): orden fijo (Transporte antes que Comida), subcategorías ordenadas y una archivada */
    case 'Categorías': return [['ID', 'Tipo', 'Categoría', 'Subcategoría', 'Orden', 'Estado'],
      ['ct1', 'Gasto', 'Transporte', '', '1', ''], ['ct2', 'Gasto', 'Comida', '', '2', ''], ['ct3', 'Gasto', 'Deporte', '', '3', 'archivada'],
      ['ct4', 'Gasto', 'Comida', 'Supermercado', '1', ''], ['ct5', 'Gasto', 'Comida', 'Restaurant', '2', '']];
    case 'Cobros': var f5 = dd(haceDias(5)), f3 = dd(haceDias(3)); return [
      ['ID', 'Tipo', 'Cobro', 'Parte', 'Persona', 'Monto', 'Fecha', 'Mov', 'Categoría', 'Apodo', 'Alias', 'Teléfono', 'Nota'],
      ['c1', 'cobro', 'Viaje playa', '', '', '120000', f5, 'fc1', 'Viajes', '', '', '', ''],
      ['p1', 'parte', 'c1', '', 'Amigo Uno', '30000', '', '', '', '', '', '', ''],
      ['p2', 'parte', 'c1', '', 'Amiga Dos', '30000', '', '', '', '', '', '', ''],
      ['p3', 'parte', 'c1', '', '', '30000', '', '', '', '', '', '', ''],
      ['g1', 'pago', 'c1', 'p1', 'Amigo Uno', '30000', f3, 'fc2', '', '', '', '', 'agregado'],
      ['c2', 'cobro', 'Venta bicicleta', '', '', '50000', f3, '', 'Otros ingresos', '', '', '', 'Sin pago · ingreso'],
      ['p4', 'parte', 'c2', '', 'Amiga Dos', '50000', '', '', '', '', '', '', ''],
      ['n1', 'persona', '', '', 'Amigo Uno', '', '', '', '', 'Uno', '', '', ''],
      ['n2', 'persona', '', '', 'Amiga Dos', '', '', '', '', '', '', '', ''],
      ['tope', 'ajuste', '', '', '', '1000', '', '', '', '', '', '', ''],
      /* «Yo debo» (yo-debo.js): uno vencido, uno sin fecha y uno para el mes que viene */
      ['d' + iso(haceDias(6)).replace(/-/g, '') + 'aa01', 'debo', 'Mi parte del asado', '', 'Amigo Uno', '15000', f3, '', '', '', '', '', ''],
      ['d' + iso(haceDias(2)).replace(/-/g, '') + 'aa02', 'debo', 'Libro prestado', '', 'Amiga Dos', '12990', '', '', '', '', '', '', 'Lo perdí'],
      ['d' + iso(haceDias(1)).replace(/-/g, '') + 'aa03', 'debo', 'Cuota paseo', '', 'Amiga Dos', '40000', dd(haceDias(-35)), '', '', '', '', '', '']];
  }
  return null;
}

/* Respuesta del endpoint simulado, con la misma forma que la del Apps Script */
function responder(peticion) {
  var w = peticion && peticion.web;
  if (!w) return { error: 'peticion' };
  if (w.tool === 'panel' && w.input && w.input.accion === 'bot') return { payload: { avisos: ['Lider BCI', 'Lider BCI Dolares'], estados: ['Lider BCI'] } };   /* solo lectura */
  if (w.tool === 'panel' && w.input && w.input.accion === 'preguntar')   /* chat (solo lectura) */
    return { payload: w.input.datos && w.input.datos.imagen ? { respuesta: '📷 **Lider BCI**: leí 3 movimientos · 2 ya estaban · **1 falta**.\n\nFaltan:\n• 2026-12-01 · COMPRA PRUEBA · $1.000', faltan: 1, clave: 'pant_prueba' }
      : { respuesta: 'En comida llevas **$123.456** este mes (prueba).' } };
  if (w.tool === 'firmas') {   /* solo lectura: la firma de cada rango (la app relee solo lo que cambió) */
    var f = {}; ((w.input && w.input.rangos) || []).forEach(function (rg) { var x = valores(rg); f[rg] = x ? firma(x) : ''; });
    return { payload: { firmas: f } };
  }
  if (w.tool !== 'get_values') {   /* escritura: la prueba la cuenta (y, en la parte de guardar, graba qué se mandó); responde como el Apps Script */
    if (w.tool === 'panel') return { escritura: true, payload: { ok: true, cambio: 'cambio-de-prueba' } };
    return { escritura: true, payload: w.tool === 'append_values' ? { updates: { updatedRange: 'Cambios!A9:G9' } } : { updatedRange: w.input && w.input.range } };
  }
  var rango = (w.input && w.input.range) || '', v = valores(rango);
  if (!v) return { error: 'hoja', mensaje: 'Hoja desconocida: ' + rango.split('!')[0] };
  var out = { values: v, firma: firma(v) };
  if (/^Movimientos/.test(rango)) out.horas = { 1: '13:23', 2: '09:05' };   /* hora del aviso (PanelWeb manda «horas» aparte) */
  return { payload: out };
}
/* «Hoja!A3:J3» devuelve solo esas filas (la app relee una fila antes de cambiarla); sin fila final, toda la hoja */
function valores(rango) {
  var hoja = String(rango).split('!')[0], v = hoja === 'Movimientos' ? movimientos() : aux(hoja), m = /![A-Z]+(\d+):[A-Z]+(\d+)$/.exec(String(rango));
  return v && m ? v.slice(+m[1] - 1, +m[2]) : v;
}
function firma(v) { var s = JSON.stringify(v), h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return String(h); }

/* Planilla que SÍ guarda, para probar el guardado instantáneo (app/js/cola.js): aplica agregar / editar / borrar / confirmar sobre
   Movimientos como el panel (fechas como las muestra la planilla, el «antes» debe calzar, un ID no se repite y cada guardado —idem—
   se hace una sola vez). viva.sinIdem = true: como un panel antiguo, que no reconoce un guardado repetido. */
var ESCRITURAS = ['agregar', 'editar', 'dividir', 'borrar', 'confirmar', 'deshacer', 'guardarAux', 'borrarAux', 'lote', 'recategorizar'];
function planillaViva() {
  var mov = movimientos(), hechos = {}, nc = 0, viva = { hechas: 0, sinIdem: false };
  function dmy(s) { var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(String(s)); return m ? m[3] + '/' + m[2] + '/' + m[1] : String(s); }
  function isoDe(s) { var m = /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(String(s)); return m ? m[3] + '-' + m[2] + '-' + m[1] : String(s); }
  function fila(a) { var r = []; for (var i = 0; i < COLS.length; i++) r.push(a[i] == null ? '' : String(a[i])); r[0] = dmy(r[0]); return r; }
  function buscar(id) { for (var i = 1; i < mov.length; i++) if (mov[i][13] === id) return i; return 0; }
  function ubicar(d) {
    var i = buscar(String(d.id || '')); if (!i) throw { error: 'no_encontrado', mensaje: 'No encuentro ese movimiento.' };
    if (!mov[i].every(function (x, j) { return String(x).trim() === String(d.antes[j] == null ? '' : d.antes[j]).trim(); }))
      throw { error: 'conflicto', mensaje: 'El movimiento cambió desde que lo cargaste. Actualiza y vuelve a intentarlo.' };
    return i;
  }
  function hacer(accion, d) {
    if (accion === 'lote') return { resultados: d.pasos.map(function (p) { return hacer(p.accion, p.datos); }) };
    if (accion === 'agregar') return { ids: d.filas.map(function (a) {
      var r = fila(a); if (!r[13]) r[13] = 'srv' + (++nc);
      if (buscar(r[13])) throw { error: 'duplicado', mensaje: 'Ese movimiento ya estaba guardado.' };
      if (!r[10]) r[10] = 'Panel'; if (!r[12]) r[12] = isoDe(r[0]).slice(0, 7);
      var p = mov.length; for (var i = 1; i < mov.length; i++) if (isoDe(mov[i][0]) <= isoDe(r[0])) { p = i; break; }   /* en su lugar por fecha, como el bot */
      mov.splice(p, 0, r); return r[13];
    }) };
    if (accion === 'editar') { var i = ubicar(d), r = fila(d.despues); r[13] = mov[i][13]; mov[i] = r; return { id: d.id }; }
    if (accion === 'borrar') { mov.splice(ubicar(d), 1); return { id: d.id }; }
    if (accion === 'confirmar') { d.ids.forEach(function (id) { var i = buscar(id); if (i) { mov[i][16] = 'Confirmado'; mov[i][11] = ''; } }); return { ids: d.ids }; }
    return {};   /* lo demás (hojas auxiliares, deshacer…) se acepta sin aplicarlo */
  }
  viva.responder = function (peticion) {
    var w = peticion && peticion.web; if (!w) return { error: 'peticion' };
    if (w.tool === 'get_values' && /^Movimientos/.test((w.input && w.input.range) || '')) return { payload: { values: mov, firma: firma(mov), horas: {} } };
    if (w.tool === 'firmas') {
      var f = {}; ((w.input && w.input.rangos) || []).forEach(function (rg) { var x = /^Movimientos/.test(rg) ? mov : valores(rg); f[rg] = x ? firma(x) : ''; });
      return { payload: viva.sinIdem ? { firmas: f } : { firmas: f, idem: 1 } };
    }
    if (w.tool === 'panel' && w.input && ESCRITURAS.indexOf(w.input.accion) >= 0) {
      var idem = !viva.sinIdem && w.input.idem, copia = mov.map(function (r) { return r.slice(); });
      if (idem && hechos[idem]) return { escritura: true, payload: hechos[idem] };
      try { var r = hacer(w.input.accion, w.input.datos || {}); r.cambio = 'cambio-' + (++viva.hechas); if (idem) hechos[idem] = r; return { escritura: true, payload: r }; }
      catch (e) { if (!e || !e.error) throw e; mov = copia; return { escritura: true, error: e.error, mensaje: e.mensaje }; }   /* como el panel: o todo o nada */
    }
    return responder(peticion);
  };
  viva.filas = function (txt) { return mov.filter(function (r) { return r.join('|').indexOf(txt) >= 0; }); };   /* para mirar qué quedó guardado */
  viva.olvidar = function () { hechos = {}; };                                                                     /* pasaron las 6 h que el panel recuerda cada guardado */
  viva.cambiarNota = function (id, nota) { var i = buscar(id); if (i) mov[i][4] = nota; };                        /* como si el bot la cambiara por detrás */
  return viva;
}

module.exports = { responder: responder, fijarHoy: fijarHoy, cambiar: cambiar, planillaViva: planillaViva };
