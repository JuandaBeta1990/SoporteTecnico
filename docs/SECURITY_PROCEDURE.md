# Procedimiento de Mitigación de Fuga de Secretos y Políticas de Seguridad
**Documento Técnico Oficial — Control de Seguridad [E0]**

---

## 1. Contexto del Incidente

Se detectó una fuga involuntaria de credenciales de producción y claves administrativas debido a la inclusión de archivos de configuración local (`.env` y `.env.local`) dentro de los respaldos comprimidos (archivos ZIP) y repositorios compartidos:
1. **Proyecto de Soporte Técnico:** Fuga de la clave administrativa `SUPABASE_SERVICE_ROLE_KEY` en el ZIP del backend.
2. **Proyecto Gestiona2:** Fuga de secretos críticos de producción incluyendo credenciales de OpenAI, Anthropic, Supabase Service Role, WhatsApp Business API, Resend, integraciones de Conecta2 y llaves simétricas de cifrado.

Este documento detalla los pasos de remediación inmediata realizados y los procedimientos que debe seguir el equipo técnico para completar la rotación en los paneles respectivos, así como las directrices para prevenir futuros incidentes.

---

## 2. [SEG-01] Rotación de Supabase Service Role Key (Proyecto de Soporte)

### Impacto de la Fuga
La `SUPABASE_SERVICE_ROLE_KEY` permite saltarse por completo las políticas de Row Level Security (RLS) en la base de datos de Supabase. Quien tenga esta clave tiene control total de lectura, escritura y borrado de todas las tablas de la base de datos.

### Procedimiento de Remediación

#### Paso 1: Revocación y Regeneración en Supabase
El administrador de la base de datos de Supabase debe realizar la rotación en el panel oficial:
1. Acceder al panel de administración de [Supabase Dashboard](https://supabase.com/dashboard).
2. Seleccionar el proyecto correspondiente a **Soporte**.
3. En la barra lateral izquierda, ir a **Project Settings** (icono de engranaje) > **API**.
4. En la sección **Project API keys**, ubicar la clave de rol de servicio (`service_role`, etiquetada como `secret`).
5. Hacer clic en el botón **Roll key** al lado de la clave.
6. Confirmar la operación. *Esto invalidará inmediatamente la clave anterior e impedirá que cualquier atacante la utilice, generando una nueva clave de forma segura.*

#### Paso 2: Configuración en el Servidor de Producción (Server-Side Only)
> [!WARNING]
> La nueva clave **NUNCA** debe guardarse en repositorios ni empaquetarse en archivos ZIP de respaldo.

- Configurar la nueva clave únicamente como una variable de entorno del sistema en el servidor de producción (ej. variables de entorno de Netlify, Vercel, Render o del entorno del sistema de la máquina virtual/VPS).
- Nombre de la variable de entorno: `SUPABASE_SERVICE_ROLE_KEY`

#### Paso 3: Configuración en Desarrollo Local
1. En el entorno local, actualice el archivo `backend/.env` reemplazando el valor anterior con la nueva clave obtenida.
2. Asegúrese de que el archivo `.env` local no se rastree ni se incluya en respaldos (ver Sección 4).

---

## 3. [SEG-02] Rotación de Secretos de Gestiona2

Dado que el respaldo de Gestiona2 contenía múltiples credenciales de producción críticas, cada una de ellas debe ser rotada en su respectivo proveedor de servicios.

### Guía de Rotación por Servicio

| Proveedor / Servicio | Variable de Entorno Común | Enlace al Panel de Administración | Procedimiento de Rotación |
| :--- | :--- | :--- | :--- |
| **OpenAI** | `OPENAI_API_KEY` | [OpenAI API Keys](https://platform.openai.com/api-keys) | 1. Iniciar sesión.<br>2. Borrar la API Key comprometida (marcada con estado revocado).<br>3. Crear una nueva clave secreta (`Create new secret key`). |
| **Anthropic** | `ANTHROPIC_API_KEY` | [Anthropic Console](https://console.anthropic.com/settings/keys) | 1. Ir a la sección de API Keys.<br>2. Revocar la clave expuesta inmediatamente.<br>3. Generar una nueva clave para producción. |
| **Supabase** | `SUPABASE_SERVICE_ROLE_KEY` | [Supabase API Settings](https://supabase.com/dashboard) | 1. Ir a Configuración del Proyecto > API.<br>2. Hacer clic en **Roll key** en `service_role`. |
| **Meta / WhatsApp** | `WHATSAPP_API_TOKEN` | [Meta Developers Console](https://developers.facebook.com/) | 1. Ir a Mis aplicaciones > WhatsApp > Configuración.<br>2. Generar un nuevo token de acceso del sistema (System User Access Token).<br>3. Invalidar el token anterior en el Administrador Comercial. |
| **Resend** | `RESEND_API_KEY` | [Resend API Keys Dashboard](https://resend.com/api-keys) | 1. Identificar la clave API filtrada.<br>2. Hacer clic en `Delete` o `Revoke` en el panel.<br>3. Crear una nueva clave con los permisos específicos requeridos. |
| **Conecta2** | `CONECTA2_SECRET_KEY` | *Panel interno de Conecta2* | 1. Solicitar la invalidación de las llaves de integración anteriores al administrador del portal.<br>2. Emitir nuevas credenciales de cliente. |
| **Cifrado (Simétrico/AES)**| `ENCRYPTION_KEY` | *Generado de forma interna* | 1. Generar una nueva clave aleatoria de 32 bytes de alta entropía (por ejemplo, ejecutando `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).<br>2. Reemplazar la clave anterior en producción.<br>3. *Importante:* Si hay datos históricos cifrados con la clave vieja, se debe ejecutar un script de migración para descifrar con la clave vieja y cifrar de nuevo con la nueva. |

---

## 4. [SEG-03] Exclusión de Archivos de Entorno y Respaldos Seguros

Para garantizar que este tipo de fuga no vuelva a ocurrir, se han aplicado estrictas políticas de exclusión automatizadas y manuales.

### 4.1. Exclusión en Git (`.gitignore`)

Hemos configurado políticas robustas en ambos proyectos del espacio de trabajo para evitar que Git rastree archivos sensibles de variables de entorno.

#### Configuración del Proyecto de Frontend (grateful-gamma)
El archivo [grateful-gamma/.gitignore](file:///c:/Users/juand/OneDrive/Desktop/SoporteTecnicoSimplificalo/grateful-gamma/.gitignore) ha sido configurado para excluir cualquier archivo `.env` mediante un patrón de comodín:
```gitignore
# environment variables
.env
.env.*
```

#### Configuración del Proyecto de Backend (backend)
Se ha creado un archivo nuevo [backend/.gitignore](file:///c:/Users/juand/OneDrive/Desktop/SoporteTecnicoSimplificalo/backend/.gitignore) con las siguientes reglas para asegurar la exclusión total:
```gitignore
# dependencies
node_modules/

# logs
npm-debug.log*

# environment variables
.env
.env.*
```

*Nota:* Si un archivo `.env` fue accidentalmente rastreado en el historial de Git previamente, se debe remover del índice (sin borrarlo del disco local) ejecutando en la terminal:
```bash
git rm --cached backend/.env
git rm --cached grateful-gamma/.env
```

---

### 4.2. Procedimiento para Generar Respaldos Manuales Seguros (ZIP)

Cuando se requiera compartir un respaldo del proyecto en formato comprimido sin usar Git, **NUNCA** se debe hacer clic derecho y comprimir directamente la carpeta completa si esta contiene archivos `.env`. 

Utilice uno de los siguientes métodos profesionales para generar respaldos seguros:

#### Método A: Usando Git Archive (Recomendado si hay repositorio Git)
Git cuenta con un comando nativo para exportar la base de código limpia respetando todas las exclusiones de `.gitignore`.
Ejecute en la raíz del proyecto:
```bash
git archive -o ../SoporteTecnicoSimplificalo_Backup.zip HEAD
```
*Este comando generará un archivo ZIP en el directorio padre conteniendo únicamente los archivos controlados por Git, omitiendo por completo carpetas como `node_modules` y archivos `.env`.*

#### Método B: Compresión a través de PowerShell (Excluyendo `.env`)
Si no se ha inicializado Git, se puede ejecutar el siguiente script de PowerShell para comprimir el proyecto excluyendo los archivos de variables de entorno y dependencias pesadas:
```powershell
$sourcePath = "C:\Users\juand\OneDrive\Desktop\SoporteTecnicoSimplificalo"
$destinationZip = "C:\Users\juand\OneDrive\Desktop\SoporteTecnicoSimplificalo_Backup.zip"

# Obtener archivos excluyendo node_modules y archivos .env
Get-ChildItem -Path $sourcePath -Recurse -Force | 
    Where-Object { 
        $_.FullName -notmatch '\\node_modules' -and 
        $_.Name -notmatch '^\.env' -and
        $_.FullName -notmatch '\\\.git'
    } | 
    Compress-Archive -DestinationPath $destinationZip -Force
```

#### Método C: Creación Manual Temporal
1. Duplique la carpeta del proyecto en una ubicación temporal (ej. Escritorio).
2. Entre a la carpeta duplicada y elimine manualmente todos los archivos `.env`, `.env.local`, `.env.*` y la carpeta `node_modules/`.
3. Comprima la carpeta temporal limpia.
4. Elimine la carpeta temporal una vez creado el archivo `.zip`.
