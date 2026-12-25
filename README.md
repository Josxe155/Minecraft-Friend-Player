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

Cliente local que intenta incorporarse a un mundo multijugador de Bedrock ya abierto por un amigo de Xbox, o a un mundo visible en la red LAN; no crea un servidor dedicado ni un Realm.

- 🌍 Conexión a mundos de amigos mediante Xbox (Nethernet), con selección de mundo.
- 🧠 Chat con Groq y respaldo exclusivamente gratuito de OpenRouter.
- 💾 Memoria en Cloud Firestore por jugador y mundo; Realtime Database para estado y cuotas.
- 🩺 Estado del jugador: salud, hambre y posición observadas.
- 📱 Runtime común para Termux, Windows, Linux y VS Code.
- 🔐 Configuración interactiva y credenciales excluidas de Git.

## 🚀 Instalación
Requiere Node.js **24 o superior**. En Windows/Linux abre una terminal (puede ser la integrada de Visual Studio Code). En Termux instala Node.js y Git desde sus repositorios oficiales.

```sh
# Solo en Termux:
pkg update
pkg install nodejs-lts git
# En Windows/Linux, instala Node.js 24 y Git antes de seguir.
# En cualquier plataforma:
git clone https://github.com/Josxe155/Minecraft-Friend-Player.git
cd Minecraft-Friend-Player
npm ci --ignore-scripts --omit=optional
npm run doctor
npm test
```

La configuración usa los transportes JavaScript para evitar depender de compilación nativa. `.npmrc` desactiva los scripts de instalación y omite dependencias opcionales; no actives las compilaciones nativas para este cliente.

**Bot-Hosting:** la instalación completa verificada ocupa aproximadamente 690 MiB (sin contar caché ni datos privados); reserva al menos 1 GiB de almacenamiento. Un plan de 512 MB no permite instalarla completa. Los 256 MB de RAM y el soporte de UDP/WebRTC deben comprobarse en una partida real. Si la consola no es interactiva, configura primero `config.local.json` y los secretos privados y luego arranca con `npm start`. Comprueba la instalación real en tu dispositivo; Android puede suspender Termux en segundo plano. No se ha validado aún físicamente en Android.

## ⚙️ Configurar y ejecutar
Ejecuta `npm run setup` o `npm start` por primera vez. La terminal te pedirá tu gamertag, nombre para invocar al bot, anfitrión, mundo, versión y las claves gratuitas de IA (opcionales, no se muestran al teclear). Para reconfigurar, ejecuta `npm run setup`. Puedes elegir cómo cargar el JSON de Firebase: ruta de archivo, pegar el JSON compacto de una sola línea (entrada oculta) o ADC. El modo pegar lo valida y lo guarda exclusivamente en `.data/firebase-credentials.json`.

**Termux / Windows / Linux:** `npm run setup` → `npm start`. No necesitas editar código fuente. Las claves de Groq y OpenRouter se solicitan de forma oculta. No pegues secretos en GitHub, chats ni consolas de hosting compartidas.

**Bot-Hosting / servidor sin terminal interactiva:** en su gestor privado de archivos, copia `config.example.json` a `config.local.json`, completa proyecto, URL, gamertag y mundo; copia `secrets.example.json` a `.data/secrets.json` e introduce las claves allí. Sube el JSON de Firebase Admin a `.data/firebase-credentials.json` y pon esa ruta en `firebaseCredentialPath`. Alternativamente usa las variables `GROQ_API_KEY`, `OPENROUTER_API_KEY` y `GOOGLE_APPLICATION_CREDENTIALS`. Después inicia `npm start`. Los archivos privados no deben formar parte del repositorio.

Si prefieres configurarlo a mano, copia `config.example.json` a `config.local.json` (Windows: `Copy-Item config.example.json config.local.json`; Termux/Linux: `cp config.example.json config.local.json`).
- `connection: "friend"`: mundo compartido con tu cuenta de Xbox. Completa `friendHost` y `worldName` exactos o selecciona el mundo en terminal.
- `connection: "lan"`: dispositivo anfitrión conectado a tu red, con su IP y puerto disponibles.
- `version`: inicial `26.52`, compatible con el esquema 1.26.51 (protocolo 2193). Cambia a `26.60` u otra versión admitida cuando actualices Minecraft. Al arrancar en una terminal interactiva se pregunta si deseas cambiarla y guarda la elección en `config.local.json`. Si no hay terminal interactiva (por ejemplo Bot-Hosting), se lee el archivo privado sin esperar una respuesta; configura `MFP_PROMPT_VERSION=1` si la consola del alojamiento admite entrada de texto. La elección tiene 30 segundos de espera; si no respondes, conserva la anterior. No se cambia a una versión incompatible automáticamente.
- `account`: alias local de la cuenta del bot. Inicia sesión con una cuenta independiente y autorizada mediante el flujo oficial de Microsoft cuando se solicite. Nunca se piden contraseñas en el código.
- `autoReconnect`: desactivado inicialmente. Si lo activas, el modo de amigo exige un anfitrión y mundo exactos; se permiten hasta tres reintentos y no se reintenta una expulsión explícita.

```sh
npm start
```

El terminal permite `estado` y `salir`. Configuración local, tokens de la cuenta y claves quedan excluidos de Git.

## 🔥 Firebase — Firestore y Realtime Database

1. Crea un proyecto Firebase con plan **Spark**. No necesitas registrar una app web ni Android para el SDK de servidor.
2. Crea **Cloud Firestore Standard** en modo de producción y **Realtime Database** en modo bloqueado. Conserva las reglas de cliente cerradas como en `firestore.rules` y `database.rules.json`.
3. En tu entorno de confianza, utiliza credenciales predeterminadas de Google (ADC) o, si trabajas en Termux, una cuenta de servicio dedicada con permisos mínimos de Firestore (por ejemplo, Cloud Datastore User y permisos limitados de Realtime Database; evita Owner/Editor). Guarda su JSON fuera del repositorio, en una carpeta privada, no lo pegues en chats.
4. Ejecuta `npm run setup` e indica el ID del proyecto, la URL de Realtime Database y la ruta privada del JSON. O establece `GOOGLE_APPLICATION_CREDENTIALS` en tu terminal local. El SDK Admin funciona mediante IAM: no abras el acceso público en las reglas. No se necesita habilitar Analytics, Hosting, Storage ni facturación.

El proyecto solo incluye configuración genérica y reglas, no tus credenciales. Firestore conserva la memoria por jugador y mundo. Realtime Database mantiene el estado de conexión y salud, un latido cada cinco minutos y las reservas atómicas del límite gratuito de IA. Si Firebase no puede leer la memoria o reservar cuota, el bot no ejecutará la consulta de IA sin ese control.

## 💬 Chat y memoria en Firebase
Escribe `@Friend hola` (o el nombre que hayas elegido). Por defecto responde solo a tu gamertag y puedes habilitar otros interlocutores desde el asistente de configuración. Ignora mensajes generales y los propios para impedir bucles, y aplica límites locales para no saturar el chat. Solo envía los mensajes dirigidos al bot a los servicios de IA.

| Proveedor | Modelo | Función |
|---|---|---|
| Groq | `openai/gpt-oss-20b` | Principal, con la cuenta en plan Free confirmada |
| OpenRouter | `openrouter/free` | Respaldo exclusivamente de modelos gratuitos |

No activa cobros ni contrata servicios. Groq puede facturar si la cuenta fue configurada como Developer; usa únicamente el plan Free. OpenRouter solo utiliza su ruta gratuita. Los límites centralizados en Realtime Database son conservadores (Groq 8/min y 80/día; OpenRouter 10/min y 45/día). No se intenta un modelo de pago ni se envían claves a GitHub. Si se agotan ambas cuotas, el bot no inventa respuestas.

La ventana de memoria es de hasta siete días y veinte mensajes por interlocutor y mundo. Los documentos se identifican por un hash, no por el nombre del jugador. Los mensajes expirados no se usan y se sustituyen al volver a conversar; no se habilitan eliminaciones TTL de pago. Las claves de IA permanecen en `.data/` en tu dispositivo, ignorado por Git; el contador de cuota se comparte mediante Realtime Database. Las respuestas del modelo son texto, nunca instrucciones ejecutables.

## 🛠️ Alcance de esta base
Detecta autenticación, aparición y desconexión; observa posición, salud y hambre cuando los paquetes pertinentes están disponibles y evalúa prioridades. Caminar, recoger recursos, alimentarse, construir y tomar decisiones del mundo serán controladores posteriores, todavía no implementados: no se fingen acciones ni se envían paquetes de movimiento sin probar el protocolo.

El anfitrión debe tener su mundo abierto, aceptar al bot como amigo e invitarlo/permitirle entrar según permisos de Minecraft. La conexión por Xbox está basada en la API documentada de bedrock-protocol 3.62.0; no se ha probado aún una partida real ni se ha autenticado ninguna cuenta.

Fuentes: [Firebase Admin](https://firebase.google.com/docs/admin/setup), [Firestore producción](https://firebase.google.com/docs/firestore/quickstart-server), [Groq Free y límites](https://console.groq.com/docs/rate-limits), [OpenRouter Free](https://openrouter.ai/openrouter/free), [bedrock-protocol](https://github.com/PrismarineJS/bedrock-protocol/blob/master/docs/API.md#nethernet-transport), [mundos de amigos Bedrock](https://help.minecraft.net/hc/en-us/articles/24122512131213), [Termux Node.js](https://github.com/termux/termux-packages/tree/master/packages/nodejs-lts).
