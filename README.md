# 📄 GitHub, Notion & eXeLearning Sync / PDF (v1.4)

Extensión de navegador (Manifest V3) con panel lateral (`sidePanel`) diseñada para extraer, filtrar, unificar, imprimir en PDF con salto de página por sección y exportar contenidos educativos y técnicos entre **GitHub**, **GitHub Pages**, **Notion** y **eXeLearning** (incluyendo paquetes FPD alojados en Moodle / FP Virtual Aragón).

---

## ✨ Características Principales

### 1. 📦 Pestaña: Tema Completo (Unificador e Impresión PDF)
* **Detección automática de plataforma:** Escanea la pestaña activa y extrae todas las secciones disponibles desde repositorios de GitHub (`.md`), sitios de documentación en GitHub Pages (`*.github.io`), páginas y subpáginas de Notion, y paquetes de eXeLearning.
* **Selector interactivo con filtros:** Lista todas las secciones detectadas con casillas de verificación individuales y controles rápidos (**Todas / Ninguna**) para elegir exactamente qué apartados incluir.
* **Impresión PDF profesional por secciones:**
  * **Salto de página obligatorio por sección** (`break-before: page`).
  * **Protección anti-corte** (`break-inside: avoid`) para bloques de código, tablas, citas, imágenes e *iDevices* de eXeLearning (`CasopracticofpdIdevice`, `DestacadofpdIdevice`, etc.).
  * **Limpieza de interfaz:** Oculta barras laterales, menús de navegación, paginadores y pies de página al imprimir.
  * **Control de tipografía en vivo:** Permite ajustar el tamaño del texto (`12px` – `22px`) antes de generar el PDF.

### 2. 🔄 Pestaña: GitHub / Notion (Exportación Cruzada)
* **Exportación a Markdown (`.md`):** Convierte el HTML limpio de las secciones seleccionadas a Markdown estándar con tabla de contenidos automática, listo para importar en Notion o subir a un repositorio de GitHub.
* **Exportación a HTML estructurado (`.html`):** Genera un documento web autocontenido con estilos limpios compatible con importación en Notion o edición en eXeLearning.
* **Integración directa vía API oficial de Notion (Opcional):** Permite enviar las secciones directamente como bloques estructurados a una página padre de Notion mediante token de integración (`secret_...`) e ID de página.

### 3. 🎓 Pestaña: eXeLearning (Estándar y FP Virtual / Moodle)
* **Lectura estándar (`#siteNav`):** Extrae el árbol de navegación completo de cualquier recurso generado con eXeLearning.
* **Botón dedicado `🏛️ Leer eXe FP Virtual / Moodle (FPD)` (v1.4):**
  * Adaptado específicamente a paquetes eXeLearning 2.9 servidos desde Moodle (`pluginfile.php`), tanto en vista directa como dentro de `iframe` (`#resourceobject`).
  * Extrae los títulos reales del menú `#siteNav` y el contenido de `<section id="main">`.
  * Resuelve automáticamente todas las rutas relativas de imágenes (`<img>`) y enlaces (`<a>`) a URLs absolutas para evitar recursos rotos al exportar.
  * Elimina elementos auxiliares de navegación (`#skipNav`, `#topPagination`, `#bottomPagination`, `#made-with-eXe`, iconos `ico-nv.gif`) y evita encabezados duplicados.
* **Salida directa:** Permite imprimir directamente en PDF o exportar el temario de eXeLearning a `.md` (para Notion/GitHub) o `.html` limpio.

### 4. 🛠️ Diagnóstico y Exportación de Código
* **Consola de logs en tiempo real:** Registra cada acción, detección y posible error con marca de tiempo.
* **Descarga de logs (`.txt`):** Exporta un informe técnico completo con la configuración activa, URL analizada, secciones seleccionadas e historial de eventos.
* **Empaquetado de código fuente (`.txt`):** Permite descargar en un único archivo el código completo de todos los ficheros de la extensión instalados.

---

## 🗂️ Estructura de Archivos de la Extensión

| Archivo | Función |
| :--- | :--- |
| `manifest.json` | Configuración Manifest V3, permisos (`activeTab`, `scripting`, `sidePanel`, `storage`) y registro del panel lateral. |
| `background.js` | Service Worker que abre el `sidePanel` al pulsar el icono de la extensión y actúa como proxy para peticiones `POST` a la API de Notion. |
| `sidepanel.html` | Interfaz del panel lateral dividida en 3 pestañas (`Tema Completo`, `GitHub/Notion`, `eXeLearning`) y consola de diagnóstico. |
| `sidepanel.js` | Motor de extracción multiplataforma, parser específico para eXeLearning FP Virtual, generador de vista de impresión CSS y conversores HTML → Markdown/HTML. |
| `versiones.js` | Control de versión activa e historial detallado de cambios. |
| `README.md` | Documentación del proyecto. |

---

## 🚀 Instalación y Uso

1. Descarga o guarda todos los archivos (`manifest.json`, `background.js`, `sidepanel.html`, `sidepanel.js`, `versiones.js`) en una misma carpeta.
2. Abre Google Chrome (o cualquier navegador basado en Chromium) y ve a `chrome://extensions/`.
3. Activa el **Modo de desarrollador** en la esquina superior derecha.
4. Haz clic en **Cargar descomprimida** y selecciona la carpeta de la extensión.
5. Navega hasta un repositorio de GitHub, una web en GitHub Pages, una página de Notion o un tema en **eXeLearning / FP Virtual**, haz clic en el icono de la extensión para abrir el panel lateral y selecciona el botón correspondiente.

---

## 📋 Historial de Versiones

* **v1.4 (04/12/2026):**
  * Añadido botón dedicado **«Leer eXe FP Virtual / Moodle (FPD)»** en la pestaña *eXeLearning* sin alterar el funcionamiento previo.
  * Soporte para paquetes eXeLearning 2.9 alojados en Moodle (`pluginfile.php` e `iframes`), con resolución de URLs absolutas de imágenes y limpieza específica de *iDevices* FPD.
* **v1.3 (04/12/2026):**
  * Selector interactivo de secciones con checkboxes individuales y botones *Todas / Ninguna*.
  * Impresión PDF configurada exclusivamente con salto de página por sección (`break-before: page`) y protección anti-corte para código, tablas e *iDevices* FPD.
  * Exportación en doble formato: Markdown (`.md`) y HTML estructurado (`.html`).
  * Pestaña dedicada *eXeLearning* para extraer `#siteNav`, imprimir y exportar a Notion/GitHub.
* **v1.2 (04/12/2026):**
  * Rastreo del menú lateral (`sidebar`) en GitHub Pages (`*.github.io`) y repositorios de GitHub.
  * Generador nativo de Markdown (`.md`) importable en Notion.
* **v1.1 (04/12/2026):**
  * Soporte añadido para sitios de documentación alojados en GitHub Pages (`*.github.io`).
* **v1.0 (04/12/2026):**
  * Lanzamiento inicial con arquitectura de `sidePanel` y consola de depuración.