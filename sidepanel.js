document.addEventListener('DOMContentLoaded', () => {
  const APP_VERSION = (typeof EXTENSION_VERSION_DATA !== 'undefined') ? EXTENSION_VERSION_DATA.current : '1.4';
  const versionBadge = document.getElementById('appVersion');
  if (versionBadge) versionBadge.innerText = `v${APP_VERSION}`;

  const debugLog = document.getElementById('debugLog');
  const logHistory = [];
  let allExtractedSections = []; // [{ id, title, html, text, sourceType }]

  function log(msg, type = 'info') {
    const timestamp = new Date().toISOString();
    const shortTime = new Date().toLocaleTimeString().split(' ')[0];
    const formatted = `[${timestamp}] [${type.toUpperCase()}] ${msg}`;
    logHistory.push(formatted);

    const entry = document.createElement('div');
    entry.className = `log-entry ${type === 'err' ? 'log-err' : type === 'ok' ? 'log-ok' : ''}`;
    entry.innerText = `[${shortTime}] ${msg}`;
    debugLog.appendChild(entry);
    debugLog.scrollTop = debugLog.scrollHeight;
  }

  log(`SidePanel inicializado (Versión ${APP_VERSION})`, "ok");

  chrome.storage.local.get(['notionToken', 'notionParentId'], (res) => {
    if (res.notionToken) document.getElementById('notionToken').value = res.notionToken;
    if (res.notionParentId) document.getElementById('notionParentId').value = res.notionParentId;
  });

  // Control de Pestañas
  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById(tab.dataset.tab).classList.add('active');
      log(`Cambio de pestaña: ${tab.innerText.trim()}`);
    });
  });

  // Ajuste en vivo del tamaño de fuente del documento unificado
  document.getElementById('unifyFontSize').addEventListener('input', (e) => {
    const size = e.target.value;
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (!tabs[0]) return;
      chrome.scripting.executeScript({
        target: { tabId: tabs[0].id },
        func: (s) => {
          const container = document.getElementById('unified-pdf-container');
          if (container) container.style.fontSize = s + 'px';
        },
        args: [size]
      });
    });
  });

  // =========================================================================
  // RENDERIZADO DEL SELECTOR DE SECCIONES CON CHECKBOXES
  // =========================================================================
  function updateSelectedCounter() {
    const checked = document.querySelectorAll('#sectionsChecklist input[type="checkbox"]:checked').length;
    document.getElementById('selectedCount').innerText = `${checked}/${allExtractedSections.length}`;
  }

  function renderSectionsChecklist(sections) {
    const container = document.getElementById('sectionsChecklist');
    container.innerHTML = '';

    sections.forEach((sec, idx) => {
      const row = document.createElement('div');
      row.className = 'sec-item';
      row.innerHTML = `
        <input type="checkbox" id="sec_chk_${idx}" data-idx="${idx}" checked>
        <label for="sec_chk_${idx}"><b>${idx + 1}.</b> ${sec.title}</label>
      `;
      row.querySelector('input').addEventListener('change', updateSelectedCounter);
      container.appendChild(row);
    });

    document.getElementById('sectionSelectorBox').style.display = 'block';
    updateSelectedCounter();
  }

  function getSelectedSections() {
    const checkboxes = Array.from(document.querySelectorAll('#sectionsChecklist input[type="checkbox"]:checked'));
    return checkboxes.map(chk => allExtractedSections[parseInt(chk.dataset.idx, 10)]).filter(Boolean);
  }

  document.getElementById('btnSelectAll').addEventListener('click', () => {
    document.querySelectorAll('#sectionsChecklist input[type="checkbox"]').forEach(c => c.checked = true);
    updateSelectedCounter();
  });

  document.getElementById('btnSelectNone').addEventListener('click', () => {
    document.querySelectorAll('#sectionsChecklist input[type="checkbox"]').forEach(c => c.checked = false);
    updateSelectedCounter();
  });

  // =========================================================================
  // MOTOR DE EXTRACCIÓN UNIVERSAL (GITHUB, GITHUB PAGES, NOTION Y EXELEARNING)
  // =========================================================================
  function scanCurrentPageSections(onSuccessCallback) {
    document.getElementById('progressBox').style.display = 'block';
    document.getElementById('pStatus').innerText = 'Detectando secciones...';
    document.getElementById('pFill').style.width = '30%';
    document.getElementById('pPercent').innerText = '30%';

    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (!tabs[0]) {
        log("ERROR: No se encontró pestaña activa.", "err");
        return;
      }

      log(`Escaneando secciones en tabId=${tabs[0].id} (${tabs[0].url})`);

      chrome.scripting.executeScript({
        target: { tabId: tabs[0].id },
        func: async () => {
          const host = window.location.hostname;
          const sections = [];

          // --- 1. EXELEARNING (#siteNav o estructura .node / #main) ---
          const exeNavLinks = Array.from(document.querySelectorAll('#siteNav a'))
            .map(a => a.getAttribute('href'))
            .filter(h => h && h.endsWith('.html'));

          if (exeNavLinks.length > 0 || document.querySelector('#nodeDecoration, .iDevice_wrapper')) {
            const uniqueUrls = exeNavLinks.length > 0
              ? [...new Set(exeNavLinks.map(l => new URL(l, window.location.href).href))]
              : [window.location.href];

            for (let i = 0; i < uniqueUrls.length; i++) {
              try {
                const res = await fetch(uniqueUrls[i]);
                const text = await res.text();
                const doc = new DOMParser().parseFromString(text, 'text/html');
                const mainContent = doc.querySelector('#main') || doc.querySelector('#content') || doc.body;
                doc.querySelectorAll('.pagination, #topPagination, #bottomPagination, #skipNav, #siteNav').forEach(el => el.remove());

                const title = doc.querySelector('#nodeTitle')?.innerText.trim() ||
                              doc.querySelector('h1')?.innerText.trim() ||
                              doc.title ||
                              `Sección eXe ${i + 1}`;

                sections.push({
                  title,
                  html: mainContent.innerHTML,
                  text: mainContent.innerText,
                  sourceType: 'exelearning'
                });
              } catch (e) {
                console.error("Error leyendo nodo eXeLearning:", uniqueUrls[i], e);
              }
            }
            return { ok: true, sections, platform: 'eXeLearning' };
          }

          // --- 2. GITHUB.COM (REPOSITORIOS) ---
          if (host === 'github.com' || host.endsWith('.github.com')) {
            const repoLinks = Array.from(document.querySelectorAll('a[href*="/blob/"]'))
              .map(a => a.href)
              .filter(href => href.endsWith('.md') || href.endsWith('.markdown'));

            const uniqueUrls = [...new Set(repoLinks)];
            if (uniqueUrls.length === 0) uniqueUrls.push(window.location.href);

            for (let i = 0; i < uniqueUrls.length; i++) {
              try {
                const res = await fetch(uniqueUrls[i]);
                const htmlText = await res.text();
                const doc = new DOMParser().parseFromString(htmlText, 'text/html');
                const article = doc.querySelector('article.markdown-body') || doc.querySelector('#readme');
                const title = decodeURIComponent(uniqueUrls[i].split('/').pop().replace('.md', ''));

                if (article) {
                  article.querySelectorAll('a.anchor').forEach(el => el.remove());
                  sections.push({
                    title,
                    html: article.innerHTML,
                    text: article.innerText,
                    sourceType: 'github'
                  });
                }
              } catch (e) {
                console.error("Error leyendo GitHub:", uniqueUrls[i], e);
              }
            }
            return { ok: true, sections, platform: 'GitHub' };
          }

          // --- 3. GITHUB PAGES (*.github.io) ---
          if (host.endsWith('.github.io')) {
            const pathParts = window.location.pathname.split('/').filter(Boolean);
            const moduleBase = pathParts.length >= 2
              ? '/' + pathParts.slice(0, -1).join('/') + '/'
              : '/';

            const sidebarSelectors = 'aside a[href], nav.menu a[href], .theme-doc-sidebar-container a[href], .md-sidebar--primary a[href], [class*="sidebar"] a[href]';
            const rawLinks = Array.from(document.querySelectorAll(sidebarSelectors))
              .map(a => {
                try {
                  const u = new URL(a.href, window.location.href);
                  u.hash = '';
                  return u;
                } catch { return null; }
              })
              .filter(u => u && u.hostname === host && u.pathname.startsWith(moduleBase));

            let targetUrls = [...new Set(rawLinks.map(u => u.href))];
            if (targetUrls.length === 0) {
              const cleanCurrent = new URL(window.location.href);
              cleanCurrent.hash = '';
              targetUrls = [cleanCurrent.href];
            }

            for (let i = 0; i < targetUrls.length; i++) {
              try {
                const res = await fetch(targetUrls[i]);
                const htmlText = await res.text();
                const doc = new DOMParser().parseFromString(htmlText, 'text/html');

                const rawMain = doc.querySelector('article') ||
                                doc.querySelector('.theme-doc-markdown') ||
                                doc.querySelector('.md-content__inner') ||
                                doc.querySelector('.markdown-body') ||
                                doc.querySelector('main');

                if (rawMain) {
                  const clone = rawMain.cloneNode(true);
                  clone.querySelectorAll('nav, .theme-doc-breadcrumbs, .theme-doc-toc-mobile, .table-of-contents, .pagination-nav, .md-nav, details.toc, .headerlink, a.anchor, button').forEach(el => el.remove());

                  const pageTitle = clone.querySelector('h1')?.innerText.trim() || doc.title.split('|')[0].trim() || `Unidad ${i + 1}`;
                  sections.push({
                    title: pageTitle,
                    html: clone.innerHTML,
                    text: clone.innerText,
                    sourceType: 'github-pages'
                  });
                }
              } catch (e) {
                console.error("Error descargando unidad GitHub Pages:", targetUrls[i], e);
              }
            }
            return { ok: true, sections, platform: 'GitHub Pages' };
          }

          // --- 4. NOTION ---
          if (host.includes('notion.so') || host.includes('notion.site')) {
            const pageContent = document.querySelector('.notion-page-content') || document.querySelector('main');
            if (!pageContent) {
              return { error: "No se detectó contenido de Notion en la vista actual." };
            }

            const subpageLinks = Array.from(pageContent.querySelectorAll('.notion-page-block a[href]')).map(a => a.href);
            const uniqueNotionUrls = [...new Set(subpageLinks)];

            if (uniqueNotionUrls.length > 0) {
              const mainTitle = document.querySelector('.notion-page-block h1')?.innerText || document.title;
              sections.push({
                title: mainTitle,
                html: pageContent.innerHTML,
                text: pageContent.innerText,
                sourceType: 'notion'
              });

              for (const url of uniqueNotionUrls) {
                try {
                  const res = await fetch(url);
                  const htmlText = await res.text();
                  const doc = new DOMParser().parseFromString(htmlText, 'text/html');
                  const subContent = doc.querySelector('.notion-page-content');
                  const subTitle = doc.title || 'Subsección Notion';
                  if (subContent) {
                    sections.push({
                      title: subTitle,
                      html: subContent.innerHTML,
                      text: subContent.innerText,
                      sourceType: 'notion'
                    });
                  }
                } catch (e) {
                  console.warn("Subpágina Notion omitida:", url);
                }
              }
            } else {
              const blocks = Array.from(pageContent.children);
              let currentSec = { title: document.title.replace(' | Notion', ''), html: '', text: '', sourceType: 'notion' };

              blocks.forEach(block => {
                const isHeading = block.classList.contains('notion-header-block') || block.querySelector('h1, h2');
                if (isHeading && currentSec.html.trim() !== '') {
                  sections.push(currentSec);
                  currentSec = { title: block.innerText.trim(), html: block.outerHTML, text: block.innerText, sourceType: 'notion' };
                } else {
                  currentSec.html += block.outerHTML;
                  currentSec.text += '\n' + block.innerText;
                }
              });
              if (currentSec.html.trim() !== '') sections.push(currentSec);
            }
            return { ok: true, sections, platform: 'Notion' };
          }

          return { error: `Plataforma no reconocida (${host}). Abre GitHub, *.github.io, Notion o eXeLearning.` };
        }
      }).then((results) => {
        const res = results[0]?.result;
        if (!res || res.error || !res.sections || res.sections.length === 0) {
          log(`Error: ${res?.error || 'No se encontraron secciones.'}`, "err");
          document.getElementById('pStatus').innerText = 'Sin secciones';
          return;
        }

        allExtractedSections = res.sections;
        renderSectionsChecklist(allExtractedSections);

        document.getElementById('pFill').style.width = '60%';
        document.getElementById('pPercent').innerText = '60%';
        document.getElementById('pStatus').innerText = 'Secciones cargadas';
        document.getElementById('pPages').innerText = `${allExtractedSections.length} detectadas (${res.platform})`;
        log(`Detectadas ${allExtractedSections.length} secciones desde ${res.platform}. Selecciona las que deseas agrupar.`, "ok");

        if (typeof onSuccessCallback === 'function') onSuccessCallback(allExtractedSections);
      }).catch(err => log(`Error Scripting: ${err.message}`, "err"));
    });
  }

  // =========================================================================
  // EXTRACTOR ESPECÍFICO: EXELEARNING FP VIRTUAL / MOODLE (FPD - eXe 2.9)
  // =========================================================================
  function scanExeFpVirtualSections(onSuccessCallback) {
    document.getElementById('progressBox').style.display = 'block';
    document.getElementById('pStatus').innerText = 'Extrayendo eXe FP Virtual...';
    document.getElementById('pFill').style.width = '30%';
    document.getElementById('pPercent').innerText = '30%';

    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (!tabs[0]) {
        log("ERROR: No se encontró pestaña activa.", "err");
        return;
      }

      log(`Extrayendo estructura eXeLearning FP Virtual en tabId=${tabs[0].id}`);

      chrome.scripting.executeScript({
        target: { tabId: tabs[0].id },
        func: async () => {
          const sections = [];

          // Detecta tanto página directa de Moodle pluginfile como iframe interno si lo hubiera
          let targetDoc = document;
          let baseHref = window.location.href;
          const innerIframe = document.querySelector('iframe#resourceobject, iframe[src*="pluginfile.php"]');
          if (innerIframe && innerIframe.contentDocument) {
            targetDoc = innerIframe.contentDocument;
            baseHref = innerIframe.src || window.location.href;
          }

          const navAnchors = Array.from(targetDoc.querySelectorAll('#siteNav a[href]'))
            .filter(a => {
              const h = a.getAttribute('href') || '';
              return h.endsWith('.html') && !h.startsWith('#');
            });

          const entries = [];
          const seenUrls = new Set();

          if (navAnchors.length > 0) {
            navAnchors.forEach(a => {
              const absUrl = new URL(a.getAttribute('href'), baseHref).href;
              if (!seenUrls.has(absUrl)) {
                seenUrls.add(absUrl);
                entries.push({ url: absUrl, navTitle: a.innerText.trim() });
              }
            });
          } else {
            entries.push({ url: baseHref, navTitle: '' });
          }

          for (let i = 0; i < entries.length; i++) {
            const item = entries[i];
            try {
              const res = await fetch(item.url);
              const htmlText = await res.text();
              const doc = new DOMParser().parseFromString(htmlText, 'text/html');

              const mainNode = doc.querySelector('section#main') || doc.querySelector('#main') || doc.querySelector('#content');
              if (!mainNode) continue;

              const clone = mainNode.cloneNode(true);

              // Limpiar elementos de navegación, scripts, pies e iconos auxiliares de FPD
              clone.querySelectorAll(
                '#skipNav, #siteNav, #topPagination, #bottomPagination, .pagination, #made-with-eXe, script, style, img[src*="ico-nv.gif"]'
              ).forEach(el => el.remove());

              // Resolver rutas relativas de imágenes y enlaces contra la URL de cada sección
              clone.querySelectorAll('img[src]').forEach(img => {
                const rawSrc = img.getAttribute('src');
                if (rawSrc) {
                  try { img.setAttribute('src', new URL(rawSrc, item.url).href); } catch {}
                }
              });
              clone.querySelectorAll('a[href]').forEach(a => {
                const rawHref = a.getAttribute('href');
                if (rawHref && !rawHref.startsWith('#') && !rawHref.startsWith('javascript:')) {
                  try { a.setAttribute('href', new URL(rawHref, item.url).href); } catch {}
                }
              });

              const title = item.navTitle ||
                            clone.querySelector('#nodeTitle')?.innerText.trim() ||
                            clone.querySelector('h1')?.innerText.trim() ||
                            `Apartado ${i + 1}`;

              // Evitar duplicar el H1 si ya lo pinta la cabecera de sección
              const nodeHeader = clone.querySelector('#nodeDecoration');
              if (nodeHeader) nodeHeader.remove();

              sections.push({
                title,
                html: clone.innerHTML,
                text: clone.innerText,
                sourceType: 'exelearning-fpd'
              });
            } catch (e) {
              console.error("Error leyendo sección eXe FP Virtual:", item.url, e);
            }
          }

          if (sections.length === 0) {
            return { error: "No se detectó estructura #siteNav / #main de eXeLearning FP Virtual en esta página." };
          }

          return { ok: true, sections, platform: 'eXeLearning FP Virtual' };
        }
      }).then((results) => {
        const res = results[0]?.result;
        if (!res || res.error || !res.sections || res.sections.length === 0) {
          log(`Error: ${res?.error || 'No se encontraron secciones FPD.'}`, "err");
          document.getElementById('pStatus').innerText = 'Sin secciones';
          return;
        }

        allExtractedSections = res.sections;
        renderSectionsChecklist(allExtractedSections);

        document.getElementById('pFill').style.width = '60%';
        document.getElementById('pPercent').innerText = '60%';
        document.getElementById('pStatus').innerText = 'eXe FP Virtual cargado';
        document.getElementById('pPages').innerText = `${allExtractedSections.length} secciones (${res.platform})`;
        log(`Extraídas ${allExtractedSections.length} secciones desde ${res.platform}.`, "ok");

        if (typeof onSuccessCallback === 'function') onSuccessCallback(allExtractedSections);
      }).catch(err => log(`Error Scripting FP Virtual: ${err.message}`, "err"));
    });
  }

  // Botón 1: Cargar secciones en Tema Completo
  document.getElementById('btnScanSections').addEventListener('click', () => {
    scanCurrentPageSections();
  });

  // =========================================================================
  // AGRUPAR SECCIONES SELECCIONADAS E IMPRIMIR POR SALTO DE SECCIÓN
  // =========================================================================
  function buildUnifiedDocument(selectedSections, triggerPrintAfter = false) {
    if (!selectedSections || selectedSections.length === 0) {
      log("Selecciona al menos 1 sección para agrupar.", "err");
      return;
    }

    const avoidBreak = document.getElementById('unifyAvoidBreak').checked;
    const hideFooter = document.getElementById('unifyHideFooter').checked;
    const fontSize = document.getElementById('unifyFontSize').value;

    log(`Agrupando ${selectedSections.length} secciones seleccionadas con salto de página por sección...`, "ok");

    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (!tabs[0]) return;

      chrome.scripting.executeScript({
        target: { tabId: tabs[0].id },
        func: (sectionsToRender, noBreak, noFooter, fSize, shouldPrint) => {
          const stylesheets = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
            .map(el => el.outerHTML).join('\n');

          let container = document.getElementById('unified-pdf-container');
          if (container) container.remove();
          container = document.createElement('div');
          container.id = 'unified-pdf-container';
          container.style.fontSize = fSize + 'px';
          container.innerHTML = stylesheets;
          document.body.appendChild(container);

          sectionsToRender.forEach((sec, idx) => {
            const block = document.createElement('div');
            // Siempre salto de página a partir de la segunda sección
            block.className = `pdf-page-block markdown-body md-typeset ${idx > 0 ? 'fp-page-break' : ''}`;
            block.style.padding = '10px 18px';
            block.innerHTML = `
              <div class="section-banner" style="border-bottom: 2px solid #cbd5e1; margin-bottom: 14px; padding-bottom: 4px; font-size: 11px; color: #64748b; font-weight: bold;">
                SECCIÓN ${idx + 1} DE ${sectionsToRender.length} — ${sec.title}
              </div>
              <h1 style="margin-top:0; color:#1e3a8a;">${sec.title}</h1>
              ${sec.html}
            `;
            container.appendChild(block);
          });

          let stylePrint = document.getElementById('fp-style-unified-print');
          if (!stylePrint) {
            stylePrint = document.createElement('style');
            stylePrint.id = 'fp-style-unified-print';
            document.head.appendChild(stylePrint);
          }

          // Protección anti-corte (incluye iDevices FPD de eXeLearning y bloques de código/tablas)
          const breakAvoidCSS = noBreak ? `
            [class*="iDevice_"][class*="fpd"],
            .iDevice_destacadofpd, .iDevice_casopracticofpd, .iDevice_parasabermasfpd,
            .iDevice_debesconocerfpd, .iDevice_ejercicioresueltofpd, .iDevice_contenido,
            .iDevice_header, pre, code, .highlighted-code, table, blockquote, figure, img,
            .admonition, .callout, .highlight, .codehilite,
            [class*="admonition"], [class*="alert"], [class*="codeBlock"],
            .notion-code-block, .notion-callout-block, .notion-table-block {
              break-inside: avoid !important;
              page-break-inside: avoid !important;
            }
          ` : '';

          const headingProtectionCSS = `
            #nodeDecoration, #nodeTitle, header#nodeDecoration,
            #unified-pdf-container h1, #unified-pdf-container h2, #unified-pdf-container h3,
            .iDevice_header, .iDeviceTitle, .section-banner, .admonition-title, .notion-header-block {
              break-after: avoid !important;
              page-break-after: avoid !important;
              break-inside: avoid !important;
            }
          `;

          const hideUICSS = noFooter ? `
            .section-banner, nav, aside, .navbar, .footer, .pagination, #topPagination, #bottomPagination,
            #siteNav, .pagination-nav, .md-header, .md-sidebar, .md-footer, .md-top,
            .notion-topbar, .notion-sidebar-container { display: none !important; }
          ` : '';

          stylePrint.textContent = `
            @media print {
              * {
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
              }
              body > *:not(#unified-pdf-container) { display: none !important; }
              #unified-pdf-container {
                display: block !important;
                width: 100% !important;
                max-width: 100% !important;
                margin: 0 !important;
                background: #fff !important;
                color: #0f172a !important;
              }
              .fp-page-break {
                break-before: page !important;
                page-break-before: always !important;
              }
              ${hideUICSS}
              ${headingProtectionCSS}
              ${breakAvoidCSS}
            }
          `;

          if (shouldPrint) {
            setTimeout(() => window.print(), 150);
          }
        },
        args: [selectedSections, avoidBreak, hideFooter, fontSize, triggerPrintAfter]
      }).then(() => {
        document.getElementById('pFill').style.width = '100%';
        document.getElementById('pPercent').innerText = '100%';
        document.getElementById('pStatus').innerText = '¡Documento Listo!';
        document.getElementById('pPages').innerText = `${selectedSections.length}/${allExtractedSections.length} agrupadas`;
        document.getElementById('btnPrintUnified').style.display = 'block';
        log(`Documento unificado preparado con ${selectedSections.length} secciones.`, "ok");
      });
    });
  }

  document.getElementById('btnBuildUnified').addEventListener('click', () => {
    buildUnifiedDocument(getSelectedSections(), false);
  });

  document.getElementById('btnPrintUnified').addEventListener('click', () => {
    buildUnifiedDocument(getSelectedSections(), true);
  });

  // =========================================================================
  // CONVERSORES DE EXPORTACIÓN: MARKDOWN (.MD) Y HTML (.HTML)
  // =========================================================================
  function htmlToMarkdown(htmlString) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(htmlString, 'text/html');

    function walk(node) {
      if (node.nodeType === Node.TEXT_NODE) return node.textContent;
      if (node.nodeType !== Node.ELEMENT_NODE) return '';

      const tag = node.tagName.toLowerCase();
      const childrenMd = Array.from(node.childNodes).map(walk).join('');

      switch (tag) {
        case 'h1': return `\n# ${childrenMd.trim()}\n\n`;
        case 'h2': return `\n## ${childrenMd.trim()}\n\n`;
        case 'h3': return `\n### ${childrenMd.trim()}\n\n`;
        case 'h4': return `\n#### ${childrenMd.trim()}\n\n`;
        case 'p': return `\n${childrenMd.trim()}\n\n`;
        case 'strong':
        case 'b': return `**${childrenMd.trim()}**`;
        case 'em':
        case 'i': return `*${childrenMd.trim()}*`;
        case 'code':
          if (node.parentElement && node.parentElement.tagName.toLowerCase() === 'pre') return childrenMd;
          return `\`${childrenMd.trim()}\``;
        case 'pre': {
          const codeEl = node.querySelector('code');
          const langClass = codeEl?.className.match(/language-(\w+)/);
          const lang = langClass ? langClass[1] : '';
          return `\n\`\`\`${lang}\n${node.textContent.trim()}\n\`\`\`\n\n`;
        }
        case 'ul':
          return '\n' + Array.from(node.children).map(li => `- ${walk(li).trim()}`).join('\n') + '\n\n';
        case 'ol':
          return '\n' + Array.from(node.children).map((li, i) => `${i + 1}. ${walk(li).trim()}`).join('\n') + '\n\n';
        case 'blockquote':
          return `\n> ${childrenMd.trim().replace(/\n/g, '\n> ')}\n\n`;
        case 'a': {
          const href = node.getAttribute('href') || '';
          return href ? `[${childrenMd.trim()}](${href})` : childrenMd;
        }
        case 'img': {
          const alt = node.getAttribute('alt') || 'imagen';
          const src = node.getAttribute('src') || '';
          return src ? `\n![${alt}](${src})\n` : '';
        }
        case 'table': {
          const rows = Array.from(node.querySelectorAll('tr'));
          if (rows.length === 0) return '';
          const mdRows = rows.map((tr, rIdx) => {
            const cells = Array.from(tr.querySelectorAll('th, td')).map(c => c.textContent.trim().replace(/\n/g, ' '));
            const line = `| ${cells.join(' | ')} |`;
            if (rIdx === 0) return `${line}\n| ${cells.map(() => '---').join(' | ')} |`;
            return line;
          });
          return `\n${mdRows.join('\n')}\n\n`;
        }
        case 'br': return '\n';
        case 'hr': return '\n---\n\n';
        default: return childrenMd;
      }
    }

    return walk(doc.body).replace(/\n{3,}/g, '\n\n').trim();
  }

  function exportAsMarkdown(sections, prefixName = 'export-notion-github') {
    if (!sections || sections.length === 0) {
      log("Primero carga y selecciona secciones antes de exportar a .md.", "err");
      return;
    }

    const toc = sections.map((s, i) => `- [${i + 1}. ${s.title}](#${i + 1}-${s.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')})`).join('\n');
    const body = sections.map((sec, idx) => `# ${idx + 1}. ${sec.title}\n\n${htmlToMarkdown(sec.html)}`).join('\n\n---\n\n');
    const fullMd = `# Índice de Contenidos\n\n${toc}\n\n---\n\n${body}`;

    const blob = new Blob([fullMd], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${prefixName}-v${APP_VERSION}.md`;
    a.click();
    URL.revokeObjectURL(url);
    log(`Archivo Markdown (${a.download}) descargado con ${sections.length} secciones.`, "ok");
  }

  function exportAsHtml(sections, prefixName = 'export-web-notion') {
    if (!sections || sections.length === 0) {
      log("Primero carga y selecciona secciones antes de exportar a .html.", "err");
      return;
    }

    const htmlSections = sections.map((sec, idx) => `
      <section class="node level-1-node" id="sec-${idx + 1}">
        <header class="nodeDecoration">
          <h1 id="nodeTitle">${idx + 1}. ${sec.title}</h1>
        </header>
        <article class="iDevice_wrapper textIdevice em_iDevice">
          <div class="iDevice_content">
            ${sec.html}
          </div>
        </article>
      </section>
    `).join('\n<hr/>\n');

    const fullHtml = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>${sections[0]?.title || 'Documento Exportado'}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; line-height: 1.6; max-width: 920px; margin: 24px auto; padding: 0 20px; color: #1e293b; }
    h1 { color: #1e40af; border-bottom: 2px solid #e2e8f0; padding-bottom: 6px; }
    pre, code { background: #f1f5f9; padding: 8px; border-radius: 5px; overflow-x: auto; }
    table { border-collapse: collapse; width: 100%; margin: 12px 0; }
    th, td { border: 1px solid #cbd5e1; padding: 8px; text-align: left; }
    section { margin-bottom: 36px; }
  </style>
</head>
<body>
  ${htmlSections}
</body>
</html>`;

    const blob = new Blob([fullHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${prefixName}-v${APP_VERSION}.html`;
    a.click();
    URL.revokeObjectURL(url);
    log(`Archivo HTML (${a.download}) descargado con ${sections.length} secciones.`, "ok");
  }

  // Botones pestaña GitHub / Notion
  document.getElementById('btnDownloadMd').addEventListener('click', () => {
    exportAsMarkdown(getSelectedSections(), 'github-notion-import');
  });

  document.getElementById('btnDownloadHtml').addEventListener('click', () => {
    exportAsHtml(getSelectedSections(), 'github-notion-import');
  });

  // Envío directo API Notion
  document.getElementById('btnExportNotionApi').addEventListener('click', () => {
    const selected = getSelectedSections();
    const token = document.getElementById('notionToken').value.trim();
    const parentId = document.getElementById('notionParentId').value.trim().replace(/-/g, '');

    if (!token || !parentId) {
      log("Falta el Token de Notion o el ID de la página padre.", "err");
      return;
    }
    if (selected.length === 0) {
      log("Selecciona al menos 1 sección en 'Tema Completo'.", "err");
      return;
    }

    chrome.storage.local.set({ notionToken: token, notionParentId: parentId });
    log(`Enviando ${selected.length} secciones vía API a Notion...`, "ok");

    const childrenBlocks = [];
    selected.forEach(sec => {
      childrenBlocks.push({
        object: 'block',
        type: 'heading_2',
        heading_2: { rich_text: [{ type: 'text', text: { content: sec.title.slice(0, 200) } }] }
      });
      const chunks = sec.text.match(/[\s\S]{1,1800}/g) || [];
      chunks.slice(0, 15).forEach(chunk => {
        childrenBlocks.push({
          object: 'block',
          type: 'paragraph',
          paragraph: { rich_text: [{ type: 'text', text: { content: chunk } }] }
        });
      });
    });

    const payload = {
      parent: { page_id: parentId },
      properties: {
        title: { title: [{ text: { content: `${selected[0]?.title || 'Tema'} (${new Date().toLocaleDateString()})` } }] }
      },
      children: childrenBlocks.slice(0, 95)
    };

    chrome.runtime.sendMessage({ type: 'NOTION_CREATE_PAGE', token, payload }, (response) => {
      if (response && response.ok) {
        log(`¡Página creada en Notion con éxito! URL: ${response.data.url}`, "ok");
      } else {
        log(`Error enviando a Notion: ${response?.error || 'Sin respuesta'}`, "err");
      }
    });
  });

  // =========================================================================
  // PESTAÑA 3: DESDE EXELEARNING -> NOTION / GITHUB E IMPRIMIR
  // =========================================================================
  document.getElementById('btnExeScan').addEventListener('click', () => {
    scanCurrentPageSections((sections) => {
      document.getElementById('exeActionsBox').style.display = 'block';
      document.getElementById('exeDetectedCount').innerText = sections.length;
    });
  });

  // Nuevo botón específico para eXeLearning FP Virtual / Moodle (FPD)
  document.getElementById('btnExeFpVirtualScan').addEventListener('click', () => {
    scanExeFpVirtualSections((sections) => {
      document.getElementById('exeActionsBox').style.display = 'block';
      document.getElementById('exeDetectedCount').innerText = sections.length;
    });
  });

  document.getElementById('btnExePrint').addEventListener('click', () => {
    buildUnifiedDocument(getSelectedSections(), true);
  });

  document.getElementById('btnExeToNotionMd').addEventListener('click', () => {
    exportAsMarkdown(getSelectedSections(), 'exelearning-para-notion-github');
  });

  document.getElementById('btnExeToGithubHtml').addEventListener('click', () => {
    exportAsHtml(getSelectedSections(), 'exelearning-para-github-web');
  });

  // =========================================================================
  // DEBUGGER GLOBAL: DESCARGAR LOGS Y CÓDIGO FUENTE
  // =========================================================================
  document.getElementById('btnDownloadLogs').addEventListener('click', () => {
    log("Exportando archivo de logs...", "ok");
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const activeUrl = tabs[0] ? tabs[0].url : 'Desconocida';
      const selected = getSelectedSections();
      const configSnapshot = {
        version: APP_VERSION,
        url: activeUrl,
        avoidBreak: document.getElementById('unifyAvoidBreak').checked,
        hideFooter: document.getElementById('unifyHideFooter').checked,
        fontSize: document.getElementById('unifyFontSize').value,
        totalSections: allExtractedSections.length,
        selectedSections: selected.map(s => s.title)
      };

      const report = [
        `=== REPORTE DE DIAGNÓSTICO - GitHub · Notion · eXe Sync v${APP_VERSION} ===`,
        `Fecha: ${new Date().toLocaleString()}`,
        `Configuración activa: ${JSON.stringify(configSnapshot, null, 2)}`,
        `\n=== HISTORIAL DE LOGS ===`,
        ...logHistory
      ].join('\n');

      const blob = new Blob([report], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `logs-sync-pdf-v${APP_VERSION}.txt`;
      a.click();
      URL.revokeObjectURL(url);
    });
  });

  document.getElementById('btnDownloadCode').addEventListener('click', async () => {
    log("Empaquetando código fuente de la extensión...", "ok");
    const filesToExport = ['manifest.json', 'background.js', 'sidepanel.html', 'sidepanel.js', 'versiones.js'];
    let bundle = `=== CÓDIGO FUENTE COMPLETO - GitHub · Notion · eXe Sync v${APP_VERSION} ===\nFecha de exportación: ${new Date().toLocaleString()}\n\n`;

    for (const file of filesToExport) {
      try {
        const res = await fetch(chrome.runtime.getURL(file));
        if (res.ok) {
          const content = await res.text();
          bundle += `====================================================================\n`;
          bundle += `ARCHIVO: ${file}\n`;
          bundle += `====================================================================\n`;
          bundle += `${content}\n\n`;
        }
      } catch (e) {
        bundle += `--- No se pudo leer ${file}: ${e.message} ---\n\n`;
      }
    }

    const blob = new Blob([bundle], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `codigo-fuente-sync-pdf-v${APP_VERSION}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    log("Código fuente descargado correctamente.", "ok");
  });
});