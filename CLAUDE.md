# Finanzas App (PWA)

App personal de finanzas del usuario, instalada en su Android. Responde en español, simple y al grano: el usuario no es programador experto y **cuida su cuota semanal de tokens**.

## Reglas para gastar pocos tokens
- **No leas todos los archivos.** Usa la tabla de abajo, busca con `grep -n` y lee solo el archivo (o el rango de líneas) de la pestaña involucrada.
- Nunca vuelques a la conversación la planilla completa, JSON grandes ni capturas. Si necesitas mirar una pantalla, usa `--fotos` y abre solo la que importa.

## Cómo funciona
- Se publica con **GitHub Pages desde `main`** (raíz del repo). Un merge a `main` llega al celular en ~1 minuto; el service worker (`sw.js`) pide todo a la red primero.
- Lee y escribe la «Planilla Finanzas» (Google Sheets) mediante el **endpoint de Apps Script** (despliegue «Panel Finanzas v1»): `POST` text/plain `{token, web:{tool, input}}`. Las herramientas son `get_values`, `update_values` y `append_values` (hojas Cuentas, Fijos, Plan, Metas, Config) y `panel` (acciones sobre Movimientos: agregar, editar, dividir, borrar, confirmar, deshacer). El token vive solo en el teléfono (`localStorage` `finanzas.token`).
- El código del backend (Apps Script: parsers de correo, bot de Telegram, `PanelApi.gs`) **no está aquí**: va en un repo privado aparte (en preparación; nombre sugerido `contablin`).
- **Este repo es PÚBLICO:** nunca subas datos reales, tokens, números de cuenta ni de tarjeta. Las pruebas usan datos ficticios.

## Dónde está cada cosa
| Qué | Archivo |
|---|---|
| HTML de la página (estructura y pestañas) | `index.html` |
| Estilos | `app.css` |
| Configuración, formatos, lectura de filas de «Movimientos» | `js/base.js` |
| Barra de estado, endpoint con token, pedir token | `js/conexion.js` |
| `dibujar()` (qué vista pintar) y rango de Estadísticas | `js/dibujo.js` |
| Pestaña Movimientos (lista, calendario, gráfico) | `js/movimientos.js` |
| Pestaña Estadísticas | `js/estadisticas.js` |
| Pestaña Cuentas (saldos, detalle, pagar tarjeta) | `js/cuentas.js` |
| Presupuestos: cálculo (`planMes`, fijos, metas, cierre de mes) | `js/plan-calculo.js` |
| Presupuestos: dibujo de sus pestañas | `js/plan-vista.js` |
| Escritura en la planilla, deshacer, avisos, confirmaciones | `js/escritura.js` |
| Formularios del plan (presupuestos, planeados, fijos…) | `js/plan-formularios.js` |
| Agregar / editar / copiar / dividir / borrar movimientos | `js/movimiento-editar.js` |
| Pestaña Pendientes, «Me deben», historial de cambios | `js/pendientes.js` |
| Ficha de un movimiento | `js/ficha.js` |
| Eventos de botones y arranque | `js/inicio.js` |
| Prueba de humo y planilla ficticia | `pruebas/humo.js`, `pruebas/datos-ficticios.js` |

## Reglas del código
- Sin build, sin npm, sin módulos: los `js/` se cargan en orden como scripts normales y todo es global. Estilo ES5 compacto (`var`, `function`), como el resto.
- Una función nueva va en el archivo de su pestaña. El código que se ejecuta al cargar la página va en `js/inicio.js` (el último en cargarse).
- **Al cambiar cualquier `js/*.js` o `app.css`, sube el número `?v=` en todas las etiquetas de `index.html` (el mismo número en todas)**, para que el celular no mezcle archivos nuevos y viejos.
- «Movimientos» tiene 17 columnas fijas (lista en `COLS`, `js/base.js`). No cambies la estructura de la planilla sin acordarlo con el usuario.
- Convenciones contables: un traspaso es «Dinero gastado», con Cuenta = origen y Categoría = destino. Un reembolso es un Gasto negativo. Lo que le deben va en la cuenta virtual «Me deben», con la persona en Subcategorías. Un traspaso a Fintual cuenta como gasto en Inversiones y uno desde Fintual como ingreso.

## Antes de cada commit
```bash
node pruebas/humo.js
```
Abre la app con la planilla ficticia, recorre 17 vistas y falla si hay errores de JavaScript, archivos que faltan o estilos que no cargan. Para comparar el antes y el después de un cambio, usa `--guardar antes.json` y `--guardar despues.json` y compara los dos archivos. Para guardar capturas, usa `--fotos carpeta`.
