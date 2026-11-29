/* Planilla simulada con datos INVENTADOS para la prueba de humo.
   Nunca poner aquí datos reales: este repositorio es público. */
'use strict';

function dd(d) { return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear(); }
function haceDias(n) { var d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return d; }
function mesClave(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2); }

var COLS = ['Fecha', 'Cuenta', 'Categoría', 'Subcategorías', 'Nota', 'CLP', 'Ingreso/Gasto', 'Descripción', 'Importe', 'Moneda',
  'Fuente', 'Revisar', 'Mes', 'ID', 'Clave', 'Tipo de cambio', 'Estado'];

function movimientos() {
  var filas = [COLS], id = 1;
  function mov(dias, cuenta, cat, sub, nota, clp, tipo, extra) {
    var d = haceDias(dias), e = extra || {};
    var monto = clp == null ? '' : String(clp);
    filas.push([dd(d), cuenta, cat, sub, nota, monto, tipo, e.desc || ('COMPRA ' + nota.toUpperCase()), e.importe != null ? String(e.importe) : monto,
      e.moneda || 'CLP', e.fuente || 'Correo BCI', e.revisar || '', mesClave(d), 'f' + (id++), e.clave || '', e.tc || '', e.estado || '']);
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
  return filas;
}

function aux(hoja) {
  var kh = mesClave(haceDias(0));
  switch (hoja) {
    case 'Config': return [['Clave', 'Valor'], ['Dólar (USD)', '950']];
    case 'Cuentas': return [
      ['Cuenta', 'Grupo', 'Moneda', 'Saldo inicial', 'Fecha saldo inicial', 'Día facturación', 'Día pago', 'Cuenta de pago', 'Incluir en total', 'Oculta', 'Orden'],
      ['Efectivo', 'Efectivo', 'CLP', '50000', '01/01/2026', '', '', '', 'Sí', '', '1'],
      ['Linea de crédito BCI', 'Cuentas', 'CLP', '800000', '01/01/2026', '', '', '', 'Sí', '', '2'],
      ['Lider BCI', 'Tarjetas de crédito', 'CLP', '0', '01/01/2026', '25', '5', 'Linea de crédito BCI', 'Sí', '', '3'],
      ['Cuenta Dolares', 'Cuentas', 'USD', '100', '01/01/2026', '', '', '', '', '', '4'],
      ['Me deben', 'Por cobrar', 'CLP', '0', '01/01/2026', '', '', '', '', '', '5'],
      ['Fintual', 'Inversiones', 'CLP', '1000000', '01/01/2026', '', '', '', '', '', '6']];
    case 'Fijos': return [
      ['ID', 'Nombre', 'Tipo', 'Categoría', 'Subcategoría', 'Monto', 'Moneda', 'Medio', 'Frecuencia', 'Día', 'Desde', 'Hasta', 'Buscar'],
      ['fx1', 'Arriendo', 'Gasto', 'Vivienda', 'Arriendo', '500000', 'CLP', 'Linea de crédito BCI', 'Mensual', '5', '2026-01', '', 'arriendo'],
      ['fx2', 'Sueldo', 'Ingreso', 'Sueldo', '', '2000000', 'CLP', 'Linea de crédito BCI', 'Mensual', '1', '2026-01', '', 'sueldo'],
      ['fx3', 'Servicio en la nube', 'Gasto', 'Suscripciones', 'Software', '10', 'USD', 'Tarjeta', 'Mensual', '20', '2026-01', '', 'nube']];
    case 'Plan': return [
      ['ID', 'Mes', 'Tipo', 'Nombre', 'Categoría', 'Subcategoría', 'Monto', 'Medio', 'Estado', 'Nota'],
      ['p1', kh, 'Presupuesto', '', 'Comida', '', '300000', '', '', ''],
      ['p2', kh, 'Presupuesto', '', 'Transporte', '', '40000', '', '', ''],
      ['p3', kh, 'Planeado', 'Regalo cumpleaños', 'Regalos', '', '25000', 'Tarjeta', '', ''],
      ['p4', '', 'Postergado', 'Bicicleta', 'Deporte', '', '200000', '', '', '']];
    case 'Metas': return [
      ['ID', 'Nombre', 'Meta', 'Fecha objetivo', 'Aporte mensual', 'Acumulado inicial', 'Buscar', 'Activa'],
      ['m1', 'Ahorro general', '3000000', '31/12/2027', '100000', '500000', '', 'Sí'],
      ['m2', 'Viaje', '1500000', '30/06/2027', '50000', '0', 'viaje', 'Sí']];
  }
  return null;
}

/* Respuesta del endpoint simulado, con la misma forma que la del Apps Script */
function responder(peticion) {
  var w = peticion && peticion.web;
  if (!w) return { error: 'peticion' };
  if (w.tool !== 'get_values') return { escritura: true, payload: {} };
  var rango = (w.input && w.input.range) || '', hoja = rango.split('!')[0];
  var v = hoja === 'Movimientos' ? movimientos() : aux(hoja);
  if (!v) return { error: 'hoja', mensaje: 'Hoja desconocida: ' + hoja };
  return { payload: { values: v } };
}

module.exports = { responder: responder };
