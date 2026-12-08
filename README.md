# Sticker Studio

Aplicación de escritorio para crear stickers de WhatsApp con audio. La interfaz usa Electron, React y Vite; el envío reutiliza el motor Baileys del proyecto original.

## Iniciar en Windows

1. Instala Node.js LTS (se recomienda Node.js 22 o superior) con npm.
2. En una terminal, desde la carpeta del repositorio, ejecuta:

   ```powershell
   npm install
   npm start
   ```

La primera instalación requiere Internet para descargar las dependencias y Electron. Usa npm install (no npm ci) para actualizar el archivo package-lock.json con las nuevas dependencias de la interfaz.

## Importar MP4

Instala FFmpeg (incluidos ffmpeg y ffprobe en PATH) si no lo tienes. En Windows puedes usar winget install Gyan.FFmpeg y reiniciar la aplicación.

En la sección de diseño, elige una duración de 1 a 10 segundos y pulsa «Importar video MP4». El programa convierte los primeros segundos del video en un WebP de 512 × 512 con fondo transparente cuando corresponda y extrae el audio como OGG Opus mono. Ajusta automáticamente la calidad para mantener el WebP por debajo de 500 KB. Los dos archivos quedan listos para la vista previa y el envío, sin modificar el MP4 original. Los videos sin pista de audio muestran un error.

## Crear un sticker

1. Selecciona una imagen WebP y un audio OGG con códec Opus.
2. Revisa la vista previa y desmarca «Sticker animado» si la imagen es estática.
3. Introduce tu número con código de país y pulsa «Conectar WhatsApp».
4. Vincula la aplicación como dispositivo desde WhatsApp con el código mostrado.
5. Pulsa «Enviar sticker» para enviarlo a tu propio chat.

La sesión de la interfaz se guarda localmente en el directorio de datos de Electron, separado de la sesión del CLI. Los archivos seleccionados no se suben hasta que solicitas el envío. Baileys no es una API oficial de WhatsApp; la compatibilidad puede cambiar.

## Desarrollo

- npm start: compila React y abre Electron.
- npm run build: genera la interfaz en dist/.
- npm test: ejecuta las pruebas de validación.
- npm run cli: inicia el programa original de terminal.
- npm run cli -- --send: usa el modo original de envío desde media/.

No incluyas en Git credenciales, capturas ni archivos multimedia privados.
