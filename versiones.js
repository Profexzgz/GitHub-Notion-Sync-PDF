const EXTENSION_VERSION_DATA = {
  current: "1.4",
  history: [
    {
      version: "1.4",
      date: "04/12/2026",
      changes: [
        "Añadido botón dedicado 'Leer eXe FP Virtual / Moodle (FPD)' en la pestaña eXeLearning sin alterar el resto de funciones.",
        "Soporte para paquetes eXeLearning 2.9 alojados en Moodle (pluginfile.php / iframes), resolviendo rutas absolutas de imágenes, títulos de #siteNav y limpieza de iDevices FPD."
      ]
    },
    {
      version: "1.3",
      date: "04/12/2026",
      changes: [
        "Selector interactivo de secciones en 'Tema Completo' con checkboxes individuales y botones 'Todas / Ninguna' antes de unificar.",
        "Impresión PDF configurada exclusivamente con salto de página por sección (break-before: page) y protección anti-corte para código, tablas e iDevices FPD.",
        "Exportación desde GitHub/Notion en doble formato: Markdown (.md) y HTML estructurado (.html).",
        "Nueva pestaña dedicada 'Desde eXeLearning' para extraer #siteNav, imprimir por salto de secciones y exportar a Markdown (.md) para Notion/GitHub o HTML limpio."
      ]
    },
    {
      version: "1.2",
      date: "04/12/2026",
      changes: [
        "Rastreo completo del menú lateral (sidebar) en GitHub Pages (*.github.io) y repositorios GitHub.",
        "Generador nativo de archivo Markdown (.md) importable en Notion."
      ]
    },
    {
      version: "1.1",
      date: "04/12/2026",
      changes: [
        "Soporte añadido para sitios alojados en GitHub Pages (*.github.io)."
      ]
    },
    {
      version: "1.0",
      date: "04/12/2026",
      changes: [
        "Lanzamiento inicial replicando la arquitectura de SidePanel y Debugger."
      ]
    }
  ]
};