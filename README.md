<div align="center">

<img src="assets/friend-player.svg" alt="Minecraft Friend Player" width="180"/>

# Minecraft Friend Player

**Tu compañero independiente en mundos multijugador de Minecraft Bedrock.**

![Minecraft Bedrock](https://img.shields.io/badge/Minecraft-Bedrock-4C9A2A?style=for-the-badge)
![Node.js](https://img.shields.io/badge/Node.js-24%2B-339933?style=for-the-badge&logo=node.js&logoColor=white)
![Termux](https://img.shields.io/badge/Termux-Android-121212?style=for-the-badge&logo=android&logoColor=white)
![Groq](https://img.shields.io/badge/IA-Groq-F55036?style=for-the-badge)
![OpenRouter](https://img.shields.io/badge/Fallback-OpenRouter%20Free-6D58D8?style=for-the-badge)
![Firebase](https://img.shields.io/badge/Memoria-Cloud%20Firestore-FFCA28?style=for-the-badge&logo=firebase&logoColor=black)
![Versión](https://img.shields.io/badge/Estado-Base%20en%20desarrollo-F3A712?style=for-the-badge)

</div>

> 🟩 Proyecto independiente, no afiliado con Mojang o Microsoft.

## ✨ Características actuales

Cliente local que intenta incorporarse como un jugador a mundos de amigos Xbox, LAN o servidores Bedrock compatibles configurados por el propietario. No crea un servidor ni un Realm.

- 🌍 Conexión a mundos de amigos mediante Xbox (Nethernet), LAN o servidores Bedrock RakNet configurados por dominio/IP y puerto.
- 🎯 Objetivos por cantidad de recursos comprobados en inventario y búsqueda de rutas planas conocidas.
- 📚 Consulta pública de Minecraft Wiki, guía de recetas y mapa de semillas autorizado.
- 🧠 Chat con Groq y respaldo exclusivamente gratuito de OpenRouter.
- 💾 Memoria en Cloud Firestore por jugador y mundo; Realtime Database para estado y cuotas.
- 🩺 Estado del jugador: salud, hambre, posición, dimensión, tiempo e inventario observados.
- 📋 Comandos de diagnóstico dentro del juego y terminal, sin consumir IA.
- 🚶 Controlador experimental de movimiento, seguimiento y giro con terreno observado.
- 🪓 Tareas pequeñas de tala, minería e instalación de bloques, verificadas por actualizaciones del mundo.
- 🔄 Detección de LAN en JavaScript y cierre controlado ante desconexiones.
- 📱 Runtime común para Termux, Windows, Linux y VS Code.
- 🔐 Configuración interactiva y credenciales excluidas de Git.

## 🚀 Guía de instalación completa

### 0. Antes de comenzar

| Requisito | Detalle |
|---|---|
| 🎮 Minecraft | Bedrock Edition; versión inicial 26.52 (no Java Edition) |
| 🖥️ Entorno | Node.js 24 o superior y Git |
| 💽 Espacio | Al menos 1 GiB libre para instalar dependencias, caché y archivos locales. La instalación verificada ocupa ~690 MiB por sí sola. |
| 🔑 Cuentas | Una cuenta Microsoft/Xbox independiente y autorizada para el bot, y el gamertag del anfitrión |
| 🔥 Firebase | Firestore Standard y Realtime Database, ambos en modo producción/bloqueado |
| 🧠 IA | Claves de Groq Free y/o OpenRouter Free, opcionales para el chat |
| 🌐 Red | Acceso a Internet para Xbox, Firebase e IA; conexión UDP/WebRTC para el modo amigo |

> No necesitas contratar un servidor dedicado de Minecraft ni un Realm. El bot puede intentar entrar al mundo de un amigo (el anfitrión debe mantenerlo abierto) o conectarse a un servidor Bedrock existente que autorice bots.

### ⚡ Arranque rápido (sin entrar a la carpeta)

En Termux o Linux, desde tu carpeta de inicio, una vez instalado Node y Git:

```sh
git clone https://github.com/Josxe155/Minecraft-Friend-Player.git
node ~/Minecraft-Friend-Player/start.js
```

En Windows PowerShell, desde tu carpeta de usuario:

```powershell
git clone https://github.com/Josxe155/Minecraft-Friend-Player.git
node "$HOME/Minecraft-Friend-Player/start.js"
```

El iniciador instala automáticamente las dependencias de manera segura si faltan o han cambiado, abre el asistente de configuración en el primer inicio y luego arranca el bot. Si ya clonaste, actualiza sin entrar a la carpeta:

```sh
git -C ~/Minecraft-Friend-Player pull --ff-only
node ~/Minecraft-Friend-Player/start.js
```

En PowerShell, usa `git -C "$HOME/Minecraft-Friend-Player" pull --ff-only` y el comando de arranque para Windows mostrado arriba. Para reconfigurar, añade `--setup` al comando; para instalar sin iniciar, añade `--install`. Para diagnosticar o ejecutar las pruebas sin entrar a la carpeta, añade `--doctor` o `--test`. Si clonaste el proyecto en otro lugar, usa la ruta real de `start.js`. Git no ejecuta automáticamente código al clonar, por lo que se necesita ese único comando después.

### 📱 A. Android con Termux

1. Instala Termux desde una [fuente oficial](https://github.com/termux/termux-app#installation). Abre la aplicación y ejecuta:

```sh
pkg update
pkg upgrade
pkg install nodejs-lts git
node -v
npm -v
git --version
```

Comprueba que Node indique `v24.x` o superior. Si no es así, actualiza los paquetes oficiales antes de continuar.

2. Descarga el proyecto a la carpeta privada de Termux (no a `/sdcard`):

```sh
cd ~
git clone https://github.com/Josxe155/Minecraft-Friend-Player.git
node ~/Minecraft-Friend-Player/start.js --doctor
node ~/Minecraft-Friend-Player/start.js --test
```

3. Configura el bot directamente en la terminal:

```sh
node ~/Minecraft-Friend-Player/start.js
```

El asistente de consola te pide todas las credenciales y los datos del mundo. Consulta la sección de configuración más abajo para saber qué responder.

4. Mantén Termux abierto durante las primeras pruebas. Si Android suspende la aplicación, puedes usar `termux-wake-lock` antes de iniciar y `termux-wake-unlock` al terminar; revisa la administración de batería de tu dispositivo. Esto no garantiza ejecución continua si Android mata el proceso.

### 💻 B. Windows (PowerShell o Visual Studio Code)

1. Instala [Node.js 24 LTS](https://nodejs.org/en/download) y [Git para Windows](https://git-scm.com/downloads/win). Si usas VS Code, abre una terminal integrada nueva.
2. Comprueba las herramientas y clona:

```powershell
node -v
npm -v
git --version
git clone https://github.com/Josxe155/Minecraft-Friend-Player.git
cd Minecraft-Friend-Player
npm ci
npm run doctor
npm test
```

3. Configura e inicia:

```powershell
npm run setup
npm start
```

Si PowerShell impide ejecutar `npm.ps1`, usa `npm.cmd ci`, `npm.cmd run setup` y `npm.cmd start` en vez de cambiar la política de seguridad del sistema. No es necesario instalar Python ni un compilador C++ para esta configuración.

### 🐧 C. Linux (incluye VS Code y WSL)

Instala Git mediante el gestor de paquetes de tu distribución y Node.js 24 desde las [instrucciones oficiales de Node.js](https://nodejs.org/en/download). Después:

```sh
node -v
git clone https://github.com/Josxe155/Minecraft-Friend-Player.git
cd Minecraft-Friend-Player
npm ci
npm run doctor
npm test
npm run setup
npm start
```

La configuración en terminal funciona igual que en Windows y Termux.

### ☁️ D. Bot-Hosting.net u otro servidor Node.js

1. Crea un alojamiento de Node.js, no un servidor de Minecraft. Selecciona Node 24+ y confirma que permita conexiones salientes UDP/WebRTC. 
2. Importa desde GitHub el repositorio `Josxe155/Minecraft-Friend-Player`, rama `main`. Si luego es privado, concede acceso al importador oficial de tu proveedor sin publicar tokens ni claves.
3. Reserva al menos 1 GiB de almacenamiento. **512 MB no alcanzan para la instalación completa.** No se ha verificado aún que 256 MB de RAM permitan una partida real.
4. Instala dependencias con `npm ci`. El archivo `.npmrc` evita scripts de compilación y dependencias opcionales innecesarias. Si el panel solicita el archivo principal, utiliza `src/index.js`; si permite definir un comando de arranque, usa `npm start` (también prepara las dependencias si faltan; para archivo principal puedes usar `start.js`).
5. Antes de iniciar, carga la configuración privada en el gestor de archivos del alojamiento o en sus variables de entorno:

| Archivo (privado en el alojamiento) | Qué contiene |
|---|---|
| `config.local.json` | Copia de `config.example.json`, con gamertags, mundo, versión y proyecto Firebase |
| `.data/secrets.json` | Copia de `secrets.example.json`, con claves Groq/OpenRouter |
| `.data/firebase-credentials.json` | JSON de cuenta de servicio de Firebase Admin |

Establece `firebaseCredentialPath` en `.data/firebase-credentials.json` dentro de `config.local.json`. Las claves también se pueden definir en el panel privado como variables `GROQ_API_KEY` y `OPENROUTER_API_KEY`; para la cuenta de servicio, `GOOGLE_APPLICATION_CREDENTIALS` apunta al archivo privado.

6. Inicia el proceso y revisa la consola. Si no dispone de entrada interactiva, no ejecutará el asistente de credenciales y utilizará esos archivos. Nunca incluyas secretos en los archivos publicados de GitHub, ni siquiera para un repositorio privado, ya que podrían quedar en su historial.

## ⚙️ Configurar y ejecutar

### Preguntas del asistente local

Ejecuta `npm run setup` en Termux, Windows o Linux. También se abre automáticamente con `npm start` si todavía no existe `config.local.json` y la terminal es interactiva. Si el bot ya está configurado pero falta Groq, lo pedirá al iniciar sin repetir Firebase ni los datos del mundo. La clave se guarda localmente en `.data/secrets.json`, sin mostrarla al escribir. Para hosting sin consola interactiva, usa variables privadas de entorno.

| Pregunta | Qué responder |
|---|---|
| Tipo de conexión | Escribe `1` Friend (multijugador Xbox), `2` Server (servidor Bedrock compatible) o `3` LAN (mismo dispositivo o red). |
| Servidor | Solo en modo server, indica dominio o IP y puerto UDP; por defecto 19132. No proporciona acceso a servidores sin tu autorización. |
| Semilla | Opcional para tu propio mundo LAN o de amigo; se guarda en config.local.json y no se envía al servidor ni a servicios de IA. |
| IP LAN | La IP privada del dispositivo anfitrión; si Minecraft y Termux están en el mismo teléfono, prueba `127.0.0.1`. Si no responde, prueba la IP Wi-Fi privada del anfitrión. |
| Transporte LAN | `nethernet` para Bedrock actual (descubrimiento UDP 7551 automático); `raknet` solo para mundos antiguos, con puerto 19132 si corresponde. |
| Cuenta del bot | El alias interno se configura automáticamente. La cuenta real se vincula con Microsoft después. |
| Tu gamertag | El nombre exacto que aparece en Minecraft (cuenta del propietario). |
| Nombre para invocarlo | Siempre Nexus: escribe `@Nexus hola`. No necesitas configurarlo. |
| Anfitrión | Gamertag del amigo cuyo mundo se abrirá. Puede ser el tuyo. |
| Mundo | Nombre exacto; si lo dejas vacío podrás elegir en terminal entre los mundos disponibles. En hosting usa nombre exacto. |
| Versión | `26.52` por defecto; puedes escribir `26.60` u otra admitida. |
| Otros jugadores | `s` si pueden invocar al bot; `n` para limitar el chat IA a tu gamertag. |
| Groq Free | Confirma `s` solo si tu cuenta usa el plan gratuito, sin facturación. Luego aparece una entrada oculta para la clave. |
| ID de Firebase | Automático: `minecraft-friend-player`. No se pregunta en la consola. |
| URL de RTDB | Automática: `https://minecraft-friend-player-default-rtdb.firebaseio.com/`. |
| Credenciales Firebase | Pega todo el texto del JSON directamente cuando te lo pida. No hay rutas ni opciones de archivos. |
| Claves de IA | Pega las claves privadas en las preguntas de la terminal local. No se muestran al escribir. |
| Reconexión | `s` solo si quieres reintentos limitados y configuraste anfitrión y mundo exactos. |

1. Abre [Cuentas de servicio de Firebase](https://console.firebase.google.com/project/minecraft-friend-player/settings/serviceaccounts/adminsdk), elige **Generar nueva clave privada** y abre el JSON con un editor de texto privado.
2. Copia el contenido completo del JSON, desde `{` hasta `}`. No copies el nombre del archivo ni la ruta.
3. Cuando el asistente diga **Pega aquí el texto JSON de Firebase**, pega directamente el contenido. Puede estar en una sola línea o en varias. Pulsa Enter. El bot lo valida y lo guarda automáticamente en su carpeta privada; no se imprime ni llega a GitHub. Si ya se configuró Firebase, no lo preguntará de nuevo. No necesitas Termux:API ni darle acceso a Descargas para este procedimiento.

En las claves de IA verás asteriscos al escribir o pegar. Pulsa Enter después de pegar. En Termux, mantén pulsada la pantalla y elige Pegar. El contenido real no se imprime.
- **Conservar:** mantiene una configuración anterior.

#### 🔐 Vincular la cuenta Microsoft del bot

- En la pregunta del alias local, escribe `nexus-bot` (o el nombre que prefieras). Ese alias solo identifica la sesión guardada en el dispositivo; no es un correo ni una contraseña.
- Una vez terminada la configuración de Firebase, el bot abrirá el flujo oficial de autenticación Microsoft cuando necesite vincular la cuenta. Abre el enlace que muestre la consola, introduce el código de dispositivo y elige la cuenta Microsoft/Xbox del bot, distinta de la que utiliza el anfitrión en Minecraft.
- El bot conserva su sesión en `.data/auth/`, dentro de la instalación local. Al actualizar con `git pull` se conserva esa carpeta; en una instalación nueva tendrás que vincular la cuenta nuevamente.
- No te pedirá la contraseña de Microsoft en Termux: introdúcela únicamente en el sitio oficial de Microsoft si es necesario. No publiques correos privados, contraseñas, códigos de vinculación ni sesiones en GitHub.

Las claves de Firebase y de IA se guardan en archivos locales ignorados por Git. No las compartas por chat ni las escribas en los comandos del terminal.

### Primer inicio y prueba de partida

1. Para mundos de amigos o LAN, abre el mundo y habilita multijugador. Para un servidor, confirma que admite clientes automatizados y configura su dirección y puerto en el asistente. Añade como amigo a la cuenta Microsoft/Xbox independiente que usará el bot.
2. Ejecuta `npm start`. La consola puede mostrar un enlace y un código de dispositivo para autorizar la cuenta del bot con Microsoft. Úsalos directamente en el sitio oficial indicado; nunca envíes el código a otra persona.
3. Si no has fijado un mundo exacto, selecciona el tuyo de la lista cuando aparezca. Espera el mensaje `Bot presente en el mundo multijugador`. Confirma que aparece como jugador en Minecraft.
4. Escribe `@Nexus hola`. Si Firebase y la IA están correctamente configurados, el bot intentará responder. En terminal interactiva, escribe `estado` para consultar su estado o `salir` para desconectarlo.

### Conexión LAN en Android

Activa multijugador y visibilidad LAN en el mundo, y mantén Minecraft abierto. El modo Nethernet busca únicamente en la IP privada indicada, sin usar módulos nativos; no requiere que escribas un puerto. Si el mundo anuncia otra versión, el bot cancela en vez de probar otra. El modo LAN continúa requiriendo una cuenta Microsoft/Xbox del bot, distinta de la cuenta del anfitrión. Android puede suspender Termux al cambiar de aplicación, y aún no se ha confirmado la conexión física desde el mismo teléfono. La prueba local de UDP está disponible con `node scripts/check-lan.js` desde la carpeta del proyecto, sin Minecraft abierto ni cuentas reales.

### Cambiar versión o recuperar la configuración

La versión inicial es **26.52** (protocolo 2193, con el esquema 1.26.51). En cada arranque interactivo se pregunta si quieres cambiarla; tienes 30 segundos para responder y el cambio se guarda en `config.local.json`. También puedes editar ese archivo directamente, o volver a ejecutar `npm run setup`.

En hosting no interactivo se conserva la versión configurada sin esperar respuesta. Si el panel sí permite entrada en consola, puedes definir `MFP_PROMPT_VERSION=1` para habilitar la pregunta. Las versiones no admitidas se rechazan; nunca se elige otra silenciosamente.

### Actualizar desde GitHub

Desde la carpeta local del proyecto:

```sh
git pull
npm ci
npm run doctor
npm test
npm start
```

Detén el bot antes de actualizar. Mantén `config.local.json` y `.data/` para conservar credenciales y sesión. Si el repositorio es privado, autentícate mediante el flujo oficial de GitHub o un token de acceso de mínimo privilegio en el prompt de Git; nunca pongas un secreto en la URL de clonación.

### Solución de problemas

| Síntoma | Qué comprobar |
|---|---|
| El proceso sale con código 1 | Lee el mensaje de inicio anterior a la salida. Comprueba Node 24+, espacio libre, `npm ci` y `config.local.json`. |
| Error durante la instalación de módulos | Revisa almacenamiento, conexión, versión de Node y que el panel no fuerce scripts de compilación nativa. |
| No aparece ningún mundo | La cuenta del bot debe ser amiga del anfitrión, el anfitrión tiene que estar dentro del mundo y los permisos y versiones deben ser compatibles. |
| No conecta por Nethernet | Verifica UDP 7551/WebRTC, IP privada, versión y permisos; no se ha confirmado que todos los proveedores de hosting lo admitan. |
| Firebase rechaza acceso | Revisa ID, URL, cuenta de servicio y permisos IAM; no abras las reglas públicas para solucionarlo. |
| No responde en Minecraft | Invoca el alias correcto, comprueba acceso del jugador, Firebase y las cuotas/credenciales gratuitas de la IA. |
| Termux deja de ejecutar el bot | Revisa si Android suspendió la app o cerró su proceso; mantén una sesión activa para la prueba. |

`npm run doctor` verifica la instalación y `npm test` ejecuta las pruebas sin entrar a ningún mundo ni usar tus credenciales. La conexión real requiere una prueba física; el movimiento y las interacciones experimentales se describen en la sección de acciones del propietario.

## 🔥 Firebase — Firestore y Realtime Database

1. Crea un proyecto Firebase con plan **Spark**. No necesitas registrar una app web ni Android para el SDK de servidor.
2. Crea **Cloud Firestore Standard** en modo de producción y **Realtime Database** en modo bloqueado. Conserva las reglas de cliente cerradas como en `firestore.rules` y `database.rules.json`.
3. En tu entorno de confianza, utiliza credenciales predeterminadas de Google (ADC) o, si trabajas en Termux, una cuenta de servicio dedicada con permisos mínimos de Firestore (por ejemplo, Cloud Datastore User y permisos limitados de Realtime Database; evita Owner/Editor). Guarda su JSON fuera del repositorio, en una carpeta privada, no lo pegues en chats.
4. Ejecuta `npm run setup`. El proyecto Minecraft Friend Player y su URL de Realtime Database ya vienen preconfigurados. El asistente acepta el contenido del JSON copiado directamente de forma privada. O establece `GOOGLE_APPLICATION_CREDENTIALS` en tu terminal local. El SDK Admin funciona mediante IAM: no abras el acceso público en las reglas. No se necesita habilitar Analytics, Hosting, Storage ni facturación.

El proyecto solo incluye configuración genérica y reglas, no tus credenciales. Firestore conserva la memoria por jugador y mundo. Realtime Database mantiene el estado de conexión y salud, un latido cada cinco minutos y las reservas atómicas del límite gratuito de IA. Si Firebase no puede leer la memoria o reservar cuota, el bot no ejecutará la consulta de IA sin ese control.

## 🎮 Consultas del estado del bot

Escribe `@Nexus estado`, `@Nexus salud`, `@Nexus hambre`, `@Nexus ubicación`, `@Nexus inventario`, `@Nexus hora` o `@Nexus ayuda`. También funcionan en la consola local sin el prefijo. Las consultas están limitadas según los permisos de chat y no requieren Groq/OpenRouter. Si el juego todavía no ha enviado un dato, el bot lo indica; no inventa valores. La observación de inventario no implica recoger ni transferir objetos.

## 💬 Chat y memoria en Firebase
Escribe `@Nexus hola`. Por defecto responde solo a tu gamertag y puedes habilitar otros interlocutores desde el asistente de configuración. Ignora mensajes generales y los propios para impedir bucles, y aplica límites locales para no saturar el chat. Solo envía los mensajes dirigidos al bot a los servicios de IA.

| Proveedor | Modelo | Función |
|---|---|---|
| Groq | `openai/gpt-oss-20b` | Principal, con la cuenta en plan Free confirmada |
| OpenRouter | `openrouter/free` | Respaldo exclusivamente de modelos gratuitos |

No activa cobros ni contrata servicios. Groq puede facturar si la cuenta fue configurada como Developer; usa únicamente el plan Free. OpenRouter solo utiliza su ruta gratuita. Los límites centralizados en Realtime Database son conservadores (Groq 8/min y 80/día; OpenRouter 10/min y 45/día). No se intenta un modelo de pago ni se envían claves a GitHub. Si se agotan ambas cuotas, el bot no inventa respuestas.

La ventana de memoria es de hasta siete días y veinte mensajes por interlocutor y mundo. Los documentos se identifican por un hash, no por el nombre del jugador. Los mensajes expirados no se usan y se sustituyen al volver a conversar; no se habilitan eliminaciones TTL de pago. Las claves de IA permanecen en `.data/` en tu dispositivo, ignorado por Git; el contador de cuota se comparte mediante Realtime Database. Las respuestas del modelo son texto, nunca instrucciones ejecutables.

## 🛠️ Alcance de esta base
Detecta autenticación, aparición y desconexión; observa posición, salud, hambre, dimensión, inventario y tiempo cuando los paquetes pertinentes están disponibles. El controlador experimental envía entradas de movimiento reales, selecciona objetos de la barra rápida y espera confirmaciones del mundo. La IA no puede emitir paquetes ni acciones arbitrarias: el control es determinista.

### 👷 Acciones experimentales del propietario (Bedrock 26.52, 26.60 y 26.70)

Con el bot dentro de un **mundo de prueba propio**, escribe estos mensajes (adapta Nexus al nombre configurado). Las acciones también están disponibles en la terminal local. No se activan automáticamente al entrar.

| Orden de chat | Qué intenta hacer |
|---|---|
| `@Nexus mírame` | Girar a la posición observada del propietario. |
| `@Nexus sígueme` | Caminar despacio en terreno plano, con suelo completo y aire comprobados; detenerse a dos bloques, al perder la señal, daño, obstáculo o corrección. Máximo 30 segundos y cuatro bloques sin nueva posición del servidor. |
| `@Nexus saluda` | Animación de brazo, sin atacar. |
| `@Nexus tala` | Romper un tronco visible y alcanzable, con hacha o mano libre; espera confirmación. |
| `@Nexus tala un árbol` | Hasta tres troncos alcanzables de la misma columna, uno después de otro; no promete talar toda la copa. |
| `@Nexus mina` / `@Nexus mina 3 bloques` | Uno o hasta tres bloques de piedra/mineral visibles, eligiendo un pico compatible de la barra rápida. |
| `@Nexus construye` / `@Nexus construye un muro` | Colocar uno o hasta tres bloques de material disponible sobre suelo conocido, con confirmación de inventario entre colocaciones; no crea objetos. |
| `@Nexus quieto` | Cancela seguimiento y tareas de bloques; tiene prioridad incluso si la IA está respondiendo. |
| `@Nexus comportamiento` | Estado de la tarea y causa de parada. |

### 🎯 Objetivos de recolección y navegación

- `@Nexus consigue 64 stacks de madera` registra una meta de **4096 troncos**; `@Nexus consigue 16 troncos`, `@Nexus anda a la madera`, `@Nexus consigue 10 diamantes`, `@Nexus consigue 32 piedra` o `@Nexus consigue 8 hierro` fijan otras metas.
- `@Nexus objetivo` consulta la cantidad real en inventario. `@Nexus reanuda objetivo` reanuda una meta pausada; `@Nexus cancela objetivo` o `@Nexus quieto` cancela.
- El planificador solo cuenta objetos reales del inventario. Puede buscar bloques del recurso en subchunks conocidos, rodear obstáculos en terreno plano, intentar acercarse a objetos caídos cercanos al bloque trabajado y esperar inventario confirmado. Se pausa al quedar sin herramientas, espacio, terreno seguro, confirmaciones o después de cinco minutos. No fabrica objetos ni cuenta roturas como botín.
- Una meta de 4096 troncos supera el espacio normal de un inventario de 36 ranuras (2304 unidades); el almacenamiento automático en cofres todavía está pendiente. El objetivo actual vive en la sesión y no se reanuda por sorpresa después de un reinicio.
- `@Nexus coloca una mesa de crafteo` intenta colocar una que ya exista en su barra rápida. `@Nexus craftea un hacha`, `@Nexus receta de mesa de crafteo`, `@Nexus receta de pico` consultan los materiales del inventario y el plan de fabricación. El bot registra los IDs de recetas que anuncia el mundo, pero todavía no envía transacciones de fabricación.
- `@Nexus en qué capa hay diamantes` ofrece una guía de altura basada en la generación moderna; `@Nexus busca en wiki Diamond Ore` hace una búsqueda explícita en la API pública de Minecraft Wiki sin clave ni historial privado. No es Google y no inventa resultados si la wiki no responde.
- `@Nexus Chunk Base` ofrece el [mapa de semillas](https://www.chunkbase.com/apps/seed-map). En la configuración privada puedes indicar la semilla numérica de tu propio mundo; escribe `semilla` solo en la terminal local para consultarla. No se descubre la semilla oculta de un servidor ni se envía una semilla automáticamente. Las predicciones de estructuras requieren la versión y semilla correctas; aún no hay navegación autónoma a ellas.

El controlador conserva hasta 96 subchunks, acepta paletas de red sin caché e identificadores de bloque normales o hash. Solicita solo pequeñas regiones cercanas si faltan datos. Trata zonas desconocidas, líquidos, desniveles y obstáculos como no transitables. No simula teletransporte, vuelo, modo creativo, consumo de objetos ni botín. Los comandos de acción no gastan cuotas de IA.

Las pruebas serializan/deserializan paquetes de las tres versiones y ejercitan subchunks, movimiento y confirmaciones simuladas. **No ha habido todavía una conexión de prueba con un mundo real de Minecraft.** No se garantiza que cada variante de red/servidor admita las acciones. La navegación plana con rutas pequeñas y recogida por aproximación está implementada de forma experimental. Quedan por desarrollar navegación vertical y global, saltos, crafteo confirmado, almacenamiento en cofres, comida, combate y supervivencia autónoma de largo plazo. Los comandos experimentales no deben probarse en un mundo importante hasta comprobarlos en uno de prueba.

La detección LAN se comprobó con un anuncio UDP real en un entorno local simulado. El anfitrión debe tener su mundo abierto, aceptar al bot como amigo e invitarlo/permitirle entrar según permisos de Minecraft. La conexión por Xbox está basada en la API documentada de bedrock-protocol 3.62.0; no se ha probado aún una partida real ni se ha autenticado ninguna cuenta.

Referencias de conocimiento: [Mojang — generación de minerales](https://www.minecraft.net/en-us/article/caves---cliffs--part-ii-out-today-java), [Minecraft Wiki](https://minecraft.wiki/), [Chunk Base — Seed Map](https://www.chunkbase.com/apps/seed-map).

Referencias de movimiento y bloques: [Mojang — Player Movement Overview](https://github.com/Mojang/bedrock-protocol-docs/blob/main/additional_docs/PlayerMovementOverview.md), [esquemas de Bedrock de Minecraft Data](https://github.com/PrismarineJS/minecraft-data), [Prismarine Registry](https://github.com/PrismarineJS/prismarine-registry), [codificación de paletas de Dragonfly](https://github.com/df-mc/dragonfly/blob/master/server/world/chunk/encoding.go).

Fuentes: [Firebase Admin](https://firebase.google.com/docs/admin/setup), [Firestore producción](https://firebase.google.com/docs/firestore/quickstart-server), [Groq Free y límites](https://console.groq.com/docs/rate-limits), [OpenRouter Free](https://openrouter.ai/openrouter/free), [bedrock-protocol](https://github.com/PrismarineJS/bedrock-protocol/blob/master/docs/API.md#nethernet-transport), [mundos de amigos Bedrock](https://help.minecraft.net/hc/en-us/articles/24122512131213), [Termux Node.js](https://github.com/termux/termux-packages/tree/master/packages/nodejs-lts).


### Referencias técnicas de conexión y autonomía

- [PrismarineJS/bedrock-protocol](https://github.com/PrismarineJS/bedrock-protocol/blob/master/docs/API.md): API de clientes, mundos de amigos mediante Xbox, Nethernet LAN y RakNet. El módulo se mantiene como base multiplataforma; se usa el flujo de autenticación Microsoft oficial y JavaScript para evitar dependencias nativas.
- [airscro/mineflayer-for-bedrock](https://github.com/airscro/mineflayer-for-bedrock): referencia para recetas, físicas y navegación; es un proyecto experimental, no se ha integrado como dependencia.
- [LiteLDev/bedboo](https://github.com/LiteLDev/bedboo): referencia para supervivencia y API tipo Mineflayer. Requiere un monorepositorio y parches; no se ha sustituido el transporte actual por esta biblioteca.
- Los servidores directos que solo admiten señalización HTTP de Nethernet no se deben confundir con LAN ni mundos de amigos: [seguimiento de soporte en bedrock-protocol](https://github.com/PrismarineJS/bedrock-protocol/issues/830). Se conserva RakNet para servidores compatibles hasta verificar otra ruta en Bedrock real.
