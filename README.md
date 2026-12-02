# Policlínico Alteviora

**Demo en vivo:** https://alteviora.giomaru.workers.dev · Panel: [/admin](https://alteviora.giomaru.workers.dev/admin) (`admin@alteviora.demo` / `Alteviora2026!`)

![Sitio web de Policlínico Alteviora](docs/web.png)

Sitio web y sistema de citas para un policlínico ficticio en Lima: reservas en línea en tres pasos, consulta y reprogramación de citas, y un panel de administración para recepción.

**Tecnologías:** Node.js 24 (sin dependencias externas) · SQLite (`node:sqlite`) · Cloudflare Workers + Durable Objects · HTML, CSS y JavaScript · Autenticación con scrypt y cookies HttpOnly · 13 pruebas de integración con `node:test` · Imágenes generadas con IA

Proyecto de demostración de **[WebFons](https://webfons.com)**, desarrollado por **[Giomar Ramirez](https://github.com/Giomaru)**.

| Panel de administración | Vista en celular |
|---|---|
| ![Panel](docs/panel.png) | ![Celular](docs/nosotros-movil.png) |

Demo local en español con sitio de pacientes y administración conectados a una base de datos SQLite. Negocio, profesionales, pacientes y tarifas ficticios.

## Inicio

Requisito: **Node.js 24 o superior**. No hay dependencias que instalar.

```powershell
npm start
```

- Sitio público: http://localhost:3000
- Panel interno: http://localhost:3000/admin
- Correo: `admin@alteviora.demo`
- Contraseña: `Alteviora2026!`

Detén el servidor con `Ctrl+C`. Para desarrollo con reinicio automático: `npm run dev`.

## Flujos disponibles

- Especialidades, equipo, propuesta de atención, servicios, preguntas frecuentes y diseño adaptable a móvil.
- Reserva en tres pasos: profesional y horario, datos del paciente, revisión y confirmación. Comprobante de texto descargable.
- «Mis citas»: consulta con código de reserva y correo, reprogramación o cancelación de citas confirmadas.
- Panel: resumen, filtros de citas por fecha y estado, búsqueda, reservas desde recepción y cambios de horario/estado; alta y edición de pacientes y profesionales; activación/desactivación de perfiles; excepciones de disponibilidad por fecha.
- El servidor valida fechas, horarios, datos y consentimiento; una transacción SQLite y un índice único impiden reservar dos veces el mismo profesional y horario. El cierre de agenda se rechaza si afecta citas confirmadas.
- Horario base: lunes a viernes, de 09:00 a 17:00, intervalos de 30 minutos. Zona horaria: Lima. Reservas hasta 90 días hacia adelante.

Los cambios se comparten entre las páginas usando la API del mismo servidor. El resumen administrativo se actualiza automáticamente cada 15 segundos; para otras vistas vuelve a seleccionarlas para cargar los últimos registros. Los horarios de reserva se consultan al cambiar profesional o fecha y se validan nuevamente al confirmar.

## Demo en vivo (Cloudflare)

La demo pública corre en **Cloudflare Workers** (plan gratuito): `npm run deploy`.

- `public/` se sirve como archivos estáticos desde el CDN de Cloudflare.
- La lógica de la clínica (esquema, datos de demo, reservas, horarios y panel) está en `core.js` y no depende de Node: la usan igual el servidor local (`server.js`, con `node:sqlite`) y el Worker (`worker/index.js`).
- En Cloudflare la base es la SQLite propia de un **Durable Object**, una sola instancia que guarda pacientes, citas y horarios. Las reservas usan `transactionSync`, el equivalente de `BEGIN IMMEDIATE` en el servidor local.
- Las cookies llevan `Secure` y el límite de intentos usa la IP real del visitante (`CF-Connecting-IP`).
- Para probar la versión de Cloudflare en local: `npx wrangler dev`.

## Datos y mantenimiento

Los datos persisten en `data/alteviora.sqlite` (más archivos WAL temporales). El primer inicio crea doce profesionales (dos por especialidad), tres pacientes y tres citas de muestra. Para comenzar de nuevo, detén el servidor y elimina **únicamente la carpeta `data` de este proyecto**. No hay borrado de pacientes ni de citas desde la interfaz; cancelar conserva el historial.

Las sesiones administrativas duran ocho horas, usan cookies HttpOnly/SameSite y se invalidan al reiniciar. La contraseña se compara mediante scrypt; puede reemplazarse al iniciar con la variable de entorno `ADMIN_PASSWORD`. El puerto puede cambiarse con `PORT`. Por defecto el servidor escucha solo en `127.0.0.1`; para publicarlo se usa `HOST=0.0.0.0` y, detrás de un proxy, `TRUST_PROXY=1` para que el límite de intentos use la IP real del visitante.

## Verificación

```powershell
npm test
```

Pruebas de integración con servidor y base separados: reservas, errores de datos, conflicto y concurrencia, consulta privada, reprogramación, cancelación, agenda, edición, autenticación y persistencia tras reinicio. No modifican la base de la demo.

## Alcance real

Proyecto demostrativo, sin correo, SMS, pagos ni atención médica real. Usa datos ficticios. No es una historia clínica ni un producto listo para operar con datos de pacientes. El acceso es un único rol administrativo de demostración; no incorpora recuperación de cuentas, auditoría completa, backups automáticos ni despliegue HTTPS. Las tipografías usan Google Fonts con alternativas locales; el resto de la experiencia funciona sin servicios externos. No se ha publicado el sitio.

## Identidad y recursos

Logo vectorial propio: `public/logo.svg`. Fotografías: `public/assets/*.webp`. La portada original se conserva en `public/assets/consulta.png`. La web incorpora doce retratos ficticios y fotografías de recepción y consultorio generadas con ImageGen integrado. Los recursos se sirven localmente en WebP con versiones pequeñas, carga diferida y recortes adaptables; la portada también se optimizó. Los prompts completos y las rutas de salida figuran en `docs/image-prompts.json`. No se afirma exclusividad de la marca.

Prompt utilizado (ImageGen, modo integrado):

> Use case: photorealistic-natural. Asset type: wide website hero photograph for a fictional Peruvian outpatient clinic, Policlínico Alteviora. A warm approachable Latina female physician age 38 in white coat and muted sage scrubs, wearing stethoscope, speaking attentively with a female adult patient seen from side/back in a bright modern consultation room, natural candid interaction. Editorial healthcare photography, soft daylight, premium understated interiors, cream walls, sage green details, indoor plant, no hospital bed. Landscape 3:2 composition, doctor on center right, realistic hands, natural skin texture. No text, logos, watermarks, collage or graphic overlays. Calm humane trustworthy mood.


## Ampliación de la demo

- Doce profesionales, dos por cada especialidad, con retratos de personas ficticias. Todos tienen agenda independiente y se pueden reservar desde la web y recepción. Los filtros del equipo permiten comparar los dos perfiles de una especialidad.
- `team-seed.js` aplica una migración aditiva e idempotente: añade los perfiles faltantes y sus fotos sin eliminar pacientes o citas ni reemplazar la presentación o tarifa de perfiles existentes. La asociación a la fotografía persiste aunque se cambie el nombre del profesional.
- DNI como texto de ocho dígitos: teclado numérico, limpieza al escribir/pegar, conservación de ceros iniciales y rechazo de letras o longitud incorrecta desde el servidor. En pacientes existentes el DNI es de solo lectura.
- En el login, «Usar datos de demostración» rellena las credenciales; se debe pulsar «Ingresar» para autenticarse. Los endpoints administrativos siguen requiriendo sesión.
- WhatsApp, Instagram y Facebook muestran canales ficticios, sin enlaces a cuentas, teléfonos o terceros. Después de guardar una cita puede utilizarse «Simular envío por WhatsApp»: muestra un resumen y confirma explícitamente que no se envió ningún mensaje real. La cita sigue guardada en SQLite y visible en administración.
- Botón «Volver arriba» a partir de 480 píxeles de desplazamiento; accesible por teclado y con respeto a la preferencia de movimiento reducido.

La suite incluye las validaciones de DNI, la ampliación de equipo y su idempotencia, junto a los flujos de citas y autenticación originales. Las imágenes originales se generaron con la herramienta integrada ImageGen; `scripts/prepare-images.py` solo produce los tamaños y la compresión WebP a partir del manifiesto `docs/image-sources.json` (requiere Pillow si se desea repetir esa optimización).


La próxima disponibilidad se calcula desde SQLite para los siguientes 14 días, considerando cierres, excepciones y citas ocupadas. Se indica expresamente si no hay cupos en ese intervalo; al reservar se vuelve a verificar el horario. La reserva iniciada desde una tarjeta conserva el profesional y especialidad elegidos. Los avisos sin cupos permiten cambiar fecha o profesional sin descartar los datos ya introducidos. No hay aviso global de demostración en el encabezado; los avisos de simulación permanecen en sus acciones correspondientes.

La escala de lectura se amplió en web y administración: contenido principal de 18–20 px, formularios de 18 px, botones de 16–17 px y secundarios con contraste reforzado. La hoja final `public/legibility.css` prevalece sobre las escalas anteriores y lleva una URL versionada para evitar estilos obsoletos en caché. En teléfonos las tarjetas pasan a una columna para conservar la legibilidad.


### Verificación de la última ronda

13 pruebas aprobadas. En navegador se verificaron los doce retratos y filtros, los dos profesionales seleccionables por especialidad, la conservación de selección desde tarjeta, el saneamiento y pegado de DNI con ceros, la reserva persistente y su aparición en el panel, el autorrelleno del login, las redes de demostración, WhatsApp simulado y los avisos sin cupos. Se revisaron fotografías de Nosotros y equipo en escritorio y móvil. El último incremento de tipografía no pudo volver a inspeccionarse visualmente porque el control de navegador quedó deshabilitado en los ajustes de Work; se verificaron por HTTP los estilos versionados servidos y se volvió a ejecutar la suite funcional.
