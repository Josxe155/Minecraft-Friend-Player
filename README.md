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

Cliente local que inicia sesión en Microsoft/Xbox y después permite elegir entre mundos multijugador y servidores Bedrock compatibles. No crea un servidor ni un Realm.

- 🌍 Inicio de sesión Microsoft unificado y selección entre mundos Xbox y servidores Bedrock; detección de NetherNet o RakNet cuando hay anuncios compatibles.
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
| Destino después de vincular Microsoft | Escribe `1` Mundo multijugador (Friend) o `2` Servidor Bedrock (Server). |
| Servidor | Solo en modo server, indica dominio o IP y puerto UDP; por defecto 19132. No proporciona acceso a servidores sin tu autorización. |
| Cuenta del bot | Vinculación Microsoft oficial primero; se reutiliza la sesión local. |
| Tu gamertag | El nombre exacto que aparece en Minecraft (cuenta del propietario). |
| Nombre para invocarlo | Siempre Nexus: escribe `Nexus hola`. No necesitas configurarlo. |
| Multijugador | Solo indica la versión; el bot muestra las partidas disponibles de Xbox para elegir una. |
| Versión | `26.52` por defecto; puedes escribir `26.60` u otra admitida. |
| Otros jugadores | Pueden invocar Nexus; las acciones administrativas siguen reservadas al propietario. |
| Groq | Pega una clave del plan gratuito si falta. Se verifica el acceso al modelo, no la facturación. Si ya existe no se pide otra vez. |
| ID de Firebase | Automático: `minecraft-friend-player`. No se pregunta en la consola. |
| URL de RTDB | Automática: `https://minecraft-friend-player-default-rtdb.firebaseio.com/`. |
| Credenciales Firebase | Pega todo el texto del JSON directamente cuando te lo pida. No hay rutas ni opciones de archivos. |
| Claves de IA | Pega las claves privadas en las preguntas de la terminal local. No se muestran al escribir. |
| Espera de mundo | Automática: si no hay mundo disponible, se comprueba cada 30 segundos hasta que lo abras o pulses Ctrl+C. |

1. Abre [Cuentas de servicio de Firebase](https://console.firebase.google.com/project/minecraft-friend-player/settings/serviceaccounts/adminsdk), elige **Generar nueva clave privada** y abre el JSON con un editor de texto privado.
2. Copia el contenido completo del JSON, desde `{` hasta `}`. No copies el nombre del archivo ni la ruta.
3. Cuando el asistente diga **Pega aquí el texto JSON de Firebase**, pega directamente el contenido. Puede estar en una sola línea o en varias. Pulsa Enter. El bot lo valida y lo guarda automáticamente en su carpeta privada; no se imprime ni llega a GitHub. Si ya se configuró Firebase, no lo preguntará de nuevo. No necesitas Termux:API ni darle acceso a Descargas para este procedimiento.

En las claves de IA verás asteriscos al escribir o pegar. Pulsa Enter después de pegar. En Termux, mantén pulsada la pantalla y elige Pegar. El contenido real no se imprime.

#### 🔐 Vincular la cuenta Microsoft del bot

- En la pregunta del alias local, escribe `nexus-bot` (o el nombre que prefieras). Ese alias solo identifica la sesión guardada en el dispositivo; no es un correo ni una contraseña.
- Al iniciar, antes de escoger destino, el bot comprobará la cuenta Microsoft/Xbox y abrirá el flujo oficial cuando necesite vincularla. Abre el enlace que muestre la consola, introduce el código de dispositivo y elige la cuenta Microsoft/Xbox del bot, distinta de la que utiliza el anfitrión en Minecraft.
- El bot conserva su sesión en `.data/auth/`, dentro de la instalación local. Al actualizar con `git pull` se conserva esa carpeta; en una instalación nueva tendrás que vincular la cuenta nuevamente.
- No te pedirá la contraseña de Microsoft en Termux: introdúcela únicamente en el sitio oficial de Microsoft si es necesario. No publiques correos privados, contraseñas, códigos de vinculación ni sesiones en GitHub.

Las claves de Firebase y de IA se guardan en archivos locales ignorados por Git. No las compartas por chat ni las escribas en los comandos del terminal.

### Primer inicio y prueba de partida

1. Para mundos de amigos, abre el mundo y habilita multijugador. Para un servidor, confirma que admite clientes automatizados y configura su dirección y puerto en el asistente. Añade como amigo a la cuenta Microsoft/Xbox independiente que usará el bot.
2. Ejecuta `npm start`. La consola puede mostrar un enlace y un código de dispositivo para autorizar la cuenta del bot con Microsoft. Úsalos directamente en el sitio oficial indicado; nunca envíes el código a otra persona.
3. Si no has fijado un mundo exacto, selecciona el tuyo de la lista cuando aparezca. Espera el mensaje `Bot presente en el mundo multijugador`. Confirma que aparece como jugador en Minecraft.
4. Escribe `Nexus hola`. Si Firebase y la IA están correctamente configurados, el bot intentará responder. En terminal interactiva, escribe `estado` para consultar su estado o `salir` para desconectarlo.

### Compatibilidad LAN heredada (configuración manual)

LAN no aparece en el selector nuevo. La configuración manual heredada sigue disponible para instalaciones no interactivas. Activa multijugador y visibilidad LAN en el mundo, y mantén Minecraft abierto. El modo Nethernet busca únicamente en la IP privada indicada, sin usar módulos nativos; no requiere que escribas un puerto. Si el mundo anuncia otra versión, el bot cancela en vez de probar otra. El modo LAN continúa requiriendo una cuenta Microsoft/Xbox del bot, distinta de la cuenta del anfitrión. Android puede suspender Termux al cambiar de aplicación, y aún no se ha confirmado la conexión física desde el mismo teléfono. La prueba local de UDP está disponible con `node scripts/check-lan.js` desde la carpeta del proyecto, sin Minecraft abierto ni cuentas reales.

### Cambiar versión o recuperar la configuración

La versión inicial es **26.52** (protocolo 2193, con el esquema 1.26.51). En cada arranque interactivo, después de Microsoft, se eligen el destino y la versión; Enter conserva la última versión. También puedes editar ese archivo directamente, o volver a ejecutar `npm run setup`.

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
| Servidor Aternos sin conexión | Copia el dominio completo (nombre.aternos.me). Con NetherNet Aternos usa el puerto público 19132; Nexus comprueba esa ruta y el puerto indicado. El servidor debe estar encendido; no necesitas estar jugando dentro. |
| No conecta por NetherNet | Friend usa señalización Xbox; Server usa HTTP/HTTPS y luego UDP WebRTC. Si recibes código 9, la respuesta llegó pero la conexión de datos no se estableció. El código 14 indica que no llegó la respuesta a tiempo. |
| Firebase rechaza acceso | Revisa ID, URL, cuenta de servicio y permisos IAM; no abras las reglas públicas para solucionarlo. |
| No responde en Minecraft | Invoca el alias correcto, comprueba acceso del jugador, Firebase y las cuotas/credenciales gratuitas de la IA. |
| Termux deja de ejecutar el bot | Revisa si Android suspendió la app o cerró su proceso; mantén una sesión activa para la prueba. |

`npm run doctor` verifica la instalación y `npm test` ejecuta las pruebas locales, incluyendo un enlace WebRTC real sin usar tus credenciales. La prueba de entrada con un servidor oficial se ejecuta por separado; el movimiento y las interacciones experimentales se describen en la sección de acciones del propietario.

## 🔥 Firebase — Firestore y Realtime Database

1. Crea un proyecto Firebase con plan **Spark**. No necesitas registrar una app web ni Android para el SDK de servidor.
2. Crea **Cloud Firestore Standard** en modo de producción y **Realtime Database** en modo bloqueado. Conserva las reglas de cliente cerradas como en `firestore.rules` y `database.rules.json`.
3. En tu entorno de confianza, utiliza credenciales predeterminadas de Google (ADC) o, si trabajas en Termux, una cuenta de servicio dedicada con permisos mínimos de Firestore (por ejemplo, Cloud Datastore User y permisos limitados de Realtime Database; evita Owner/Editor). Guarda su JSON fuera del repositorio, en una carpeta privada, no lo pegues en chats.
4. Ejecuta `npm run setup`. El proyecto Minecraft Friend Player y su URL de Realtime Database ya vienen preconfigurados. El asistente acepta el contenido del JSON copiado directamente de forma privada. O establece `GOOGLE_APPLICATION_CREDENTIALS` en tu terminal local. El SDK Admin funciona mediante IAM: no abras el acceso público en las reglas. No se necesita habilitar Analytics, Hosting, Storage ni facturación.

El proyecto solo incluye configuración genérica y reglas, no tus credenciales. Firestore conserva la memoria por jugador y mundo. Realtime Database mantiene el estado de conexión y salud, un latido cada cinco minutos y las reservas atómicas del límite gratuito de IA. Si Firebase no puede leer la memoria o reservar cuota, el bot no ejecutará la consulta de IA sin ese control.

## 🎮 Consultas del estado del bot

Escribe `Nexus estado`, `Nexus salud`, `Nexus hambre`, `Nexus ubicación`, `Nexus inventario`, `Nexus hora` o `Nexus ayuda`. También funcionan en la consola local sin el prefijo. Las consultas están limitadas según los permisos de chat y no requieren Groq/OpenRouter. Si no hay una partida abierta, Nexus volverá a consultar cada 30 segundos sin reiniciar la sesión Microsoft. Ctrl+C cancela la espera. Si el juego todavía no ha enviado un dato, el bot lo indica; no inventa valores. La observación de inventario no implica recoger ni transferir objetos.

## 💬 Chat y memoria en Firebase
Escribe `Nexus hola`. Todos los jugadores pueden invocarlo por Nexus; las acciones del propietario siguen protegidas. Ignora mensajes generales y los propios para impedir bucles, y aplica límites locales para no saturar el chat. Solo envía los mensajes dirigidos al bot a los servicios de IA.

| Proveedor | Modelo | Función |
|---|---|---|
| Groq | `openai/gpt-oss-20b` | Principal, con la cuenta en plan Free confirmada |
| OpenRouter | `openrouter/free` | Respaldo exclusivamente de modelos gratuitos |

No activa cobros ni contrata servicios. Groq puede facturar si la cuenta fue configurada como Developer; usa únicamente el plan Free. La consulta de modelos verifica la clave y el modelo sin generar texto, pero no demuestra cuál es el plan. OpenRouter solo utiliza su ruta gratuita. Los límites centralizados en Realtime Database son conservadores (Groq 8/min y 80/día; OpenRouter 10/min y 45/día). No se intenta un modelo de pago ni se envían claves a GitHub. Si se agotan ambas cuotas, el bot no inventa respuestas.

La ventana de memoria es de hasta siete días y veinte mensajes por interlocutor y mundo. Los documentos se identifican por un hash, no por el nombre del jugador. Los mensajes expirados no se usan y se sustituyen al volver a conversar; no se habilitan eliminaciones TTL de pago. Las claves de IA permanecen en `.data/` en tu dispositivo, ignorado por Git; el contador de cuota se comparte mediante Realtime Database. Las respuestas del modelo son texto, nunca instrucciones ejecutables.

## 🛠️ Alcance de esta base
Detecta autenticación, aparición y desconexión; observa posición, salud, hambre, dimensión, inventario y tiempo cuando los paquetes pertinentes están disponibles. El controlador experimental envía entradas de movimiento reales, selecciona objetos de la barra rápida y espera confirmaciones del mundo. La IA no puede emitir paquetes ni acciones arbitrarias: el control es determinista.

### 👷 Acciones experimentales del propietario (Bedrock 26.52, 26.60 y 26.70)

Con el bot dentro de un **mundo de prueba propio**, escribe estos mensajes (adapta Nexus al nombre configurado). Las acciones también están disponibles en la terminal local. No se activan automáticamente al entrar.

| Orden de chat | Qué intenta hacer |
|---|---|
| `Nexus mírame` | Girar a la posición observada del propietario. |
| `Nexus sígueme` | Caminar despacio en terreno plano, con suelo completo y aire comprobados; detenerse a dos bloques, al perder la señal, daño, obstáculo o corrección. Máximo 30 segundos y cuatro bloques sin nueva posición del servidor. |
| `Nexus saluda` | Animación de brazo, sin atacar. |
| `Nexus tala` | Romper un tronco visible y alcanzable, con hacha o mano libre; espera confirmación. |
| `Nexus tala un árbol` | Hasta tres troncos alcanzables de la misma columna, uno después de otro; no promete talar toda la copa. |
| `Nexus mina` / `Nexus mina 3 bloques` | Uno o hasta tres bloques de piedra/mineral visibles, eligiendo un pico compatible de la barra rápida. |
| `Nexus construye` / `Nexus construye un muro` | Colocar uno o hasta tres bloques de material disponible sobre suelo conocido, con confirmación de inventario entre colocaciones; no crea objetos. |
| `Nexus quieto` | Cancela seguimiento y tareas de bloques; tiene prioridad incluso si la IA está respondiendo. |
| `Nexus comportamiento` | Estado de la tarea y causa de parada. |

### 🎯 Objetivos de recolección y navegación

- `Nexus consigue 64 stacks de madera` registra una meta de **4096 troncos**; `Nexus consigue 16 troncos`, `Nexus anda a la madera`, `Nexus consigue 10 diamantes`, `Nexus consigue 32 piedra` o `Nexus consigue 8 hierro` fijan otras metas.
- `Nexus objetivo` consulta la cantidad real en inventario. `Nexus reanuda objetivo` reanuda una meta pausada; `Nexus cancela objetivo` o `Nexus quieto` cancela.
- El planificador solo cuenta objetos reales del inventario. Puede buscar bloques del recurso en subchunks conocidos, rodear obstáculos en terreno plano, intentar acercarse a objetos caídos cercanos al bloque trabajado y esperar inventario confirmado. Se pausa al quedar sin herramientas, espacio, terreno seguro, confirmaciones o después de cinco minutos. No fabrica objetos ni cuenta roturas como botín.
- Una meta de 4096 troncos supera el espacio normal de un inventario de 36 ranuras (2304 unidades); el almacenamiento automático en cofres todavía está pendiente. El objetivo actual vive en la sesión y no se reanuda por sorpresa después de un reinicio.
- `Nexus coloca una mesa de crafteo` intenta colocar una que ya exista en su barra rápida. `Nexus craftea un hacha`, `Nexus receta de mesa de crafteo`, `Nexus receta de pico` consultan los materiales del inventario y el plan de fabricación. El bot registra los IDs de recetas que anuncia el mundo, pero todavía no envía transacciones de fabricación.
- `Nexus en qué capa hay diamantes` ofrece una guía de altura basada en la generación moderna; `Nexus busca en wiki Diamond Ore` hace una búsqueda explícita en la API pública de Minecraft Wiki sin clave ni historial privado. No es Google y no inventa resultados si la wiki no responde.
- `Nexus Chunk Base` ofrece el [mapa de semillas](https://www.chunkbase.com/apps/seed-map). En la configuración privada puedes indicar la semilla numérica de tu propio mundo; escribe `semilla` solo en la terminal local para consultarla. No se descubre la semilla oculta de un servidor ni se envía una semilla automáticamente. Las predicciones de estructuras requieren la versión y semilla correctas; aún no hay navegación autónoma a ellas.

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
- Los servidores directos que utilizan NetherNet HTTP tienen una ruta independiente de LAN y Friend, siguiendo la [guía oficial de Mojang](https://mojang.github.io/bedrock-protocol-docs/guides/nether-net-onboarding-guide/). Se conserva RakNet para servidores compatibles. La detección automática comprueba NetherNet HTTP en el puerto elegido para versiones modernas y RakNet en paralelo. NetherNet confirmado por HTTP tiene prioridad. RakNet sigue disponible cuando corresponde; LAN solo se selecciona en puertos estándar. Si no hay anuncio de versión, no se inventa una versión.

> La cuenta de servicio JSON se valida y se convierte en un cliente JWT mediante Google Auth. Firestore y Realtime Database comparten esa identidad con los SDK oficiales, sin usar la carga genérica obsoleta ni ocultar advertencias. No es necesario volver a pegar tus credenciales.

### Diagnóstico de conexión

- **NetherNet HTTP:** la primera conexión por HTTP no cifrado requiere verificar y aprobar la huella de la clave del operador. Nexus la guarda localmente y rechaza cualquier cambio inesperado; HTTPS valida el certificado. Para Aternos, la ruta moderna se verifica en 19132 sin sustituir otros servidores ni inventar anuncios. Nunca se omite la verificación del servidor. El soporte HTTP usa un commit fijado de node-nethernet y Werift 0.29.4, que corrige la asociación de candidatos ICE con sus interfaces de red. La conexión con la cuenta real de Microsoft en cada proveedor depende también de sus permisos y red.

- `node start.js --doctor` verifica si Node puede leer las interfaces de red que WebRTC necesita. Si Android o el entorno lo impiden, una detección UDP exitosa no garantiza que NetherNet establezca la sesión. Se informa la restricción sin alterar permisos del sistema.
- `node scripts/check-transports.js` ejecuta anuncios UDP reales en loopback para ambos transportes (requiere puertos libres, sin cuenta Microsoft).
- Validación física: [laboratorio Bedrock 26.52](https://github.com/Josxe155/Minecraft-Friend-Player/actions/runs/51811827866) con el servidor oficial 1.26.52.3. El cliente completó HTTP, ICE, DTLS y SCTP, después recibió `start_game` y `spawn`; el servidor registró `Player connected` y `Player Spawned`. La prueba emplea una identidad de laboratorio en un servidor local aislado, no la cuenta Xbox real del usuario. La compatibilidad completa con cada red, Aternos y mundos Friend sigue requiriendo sus respectivas pruebas.
- [Defecto upstream #814 y corrección #847](https://github.com/shinyoshiaki/werift-webrtc/pull/847): en versiones antiguas de Werift un candidato podía anunciar una IP diferente de la dirección del socket UDP. Esto afecta especialmente equipos con varias interfaces, como los teléfonos. Se usa una versión actualizada y se prueba la asociación real de cada candidato, sin añadir servidores STUN externos ni desactivar la verificación de identidad.

### Si aparece CONNECTERROR 14 o un código Microsoft vencido

- En mundos de amigos que anuncian el tipo 7 y un identificador de mensajería válido, Nexus selecciona JSON-RPC y distingue el destinatario de mensajería del identificador interno de NetherNet. Se amplía el plazo de oferta a 40 segundos; la consola indica si se envió la oferta, si llegó respuesta y cuántos candidatos ICE llegaron, sin mostrar credenciales ni direcciones. El error 14 indica que venció la espera de respuesta, no demuestra que el teléfono sea incompatible. [Referencia de señalización del tipo 7](https://github.com/lactyy2/pia/blob/main/world.go).

El código 14 significa que se agotó la negociación WebRTC, no que la contraseña sea incorrecta. Antes de intentar el mundo se verifica por separado la autorización de Minecraft Bedrock para la versión elegida. Las llamadas de autenticación se realizan en serie con la misma sesión y los reintentos de red no generan solicitudes de autorización concurrentes.

Microsoft controla el tiempo del código de dispositivo. Si vence, autoriza el código nuevo en la página oficial; no borres `.data/auth/`. La sesión vinculada utiliza la caché y renovación de tokens oficiales cuando están disponibles. Si la cuenta requiere una nueva autorización, el bot detiene la conexión en vez de seguir intentando la red.
