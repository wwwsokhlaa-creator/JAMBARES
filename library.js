
(() => {
  "use strict";

  // ==========================================
  // JAMBARE - BIBLIOTHEQUE MULTIFORMAT
  // ==========================================

  const BUCKET = "jambare-library";
  const MAX_MB = 50;
  const MAX_SIZE = MAX_MB * 1024 * 1024;

  const PDF_BASE =
    "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38";

  const db = () => window.supabaseClient;

  const storage = () =>
    db().storage.from(BUCKET);

  const formations = [
    ["instruction-formation", "Instruction et formation"],
    ["reglementation", "Réglementation militaire"],
    ["organisation-commandement", "Organisation et commandement"],
    ["topographie", "Topographie et cartographie"],
    ["sante-secourisme", "Santé et secourisme"],
    ["transmissions-technologies", "Transmissions et technologies"],
    ["armement", "Armement"]
  ];

  const archives = [
    ["archives", "Archives et documents de référence"],
    ["", "Anciens documents non classés"]
  ];

  const types = {
    pdf: "application/pdf",

    doc: "application/msword",

    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",

    ppt: "application/vnd.ms-powerpoint",

    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",

    xls: "application/vnd.ms-excel",

    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",

    csv: "text/csv",

    txt: "text/plain",
    log: "text/plain",
    md: "text/plain",
    json: "application/json",
    xml: "application/xml",

    rtf: "application/rtf",

    odt: "application/vnd.oasis.opendocument.text",

    ods: "application/vnd.oasis.opendocument.spreadsheet",

    odp: "application/vnd.oasis.opendocument.presentation",

    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    gif: "image/gif",
    bmp: "image/bmp"
  };

  const adminRoles = ["owner", "admin"];

  const imageTypes = [
    "jpg", "jpeg", "png",
    "webp", "gif", "bmp"
  ];

  const textTypes = [
    "txt", "log", "md",
    "json", "xml"
  ];

  const ext = name =>
    name.split(".").pop().toLowerCase();

  const isImage = name =>
    imageTypes.includes(ext(name));

  let generation = 0;
  let pdfTask = null;
  let pdfRender = null;
  let pdfLibrary = null;
  let pdfObserver = null;
  let bypassFormation = false;

  const objectUrls = new Set();
  const loadedScripts = new Map();

  // ==========================================
  // OUTILS GENERAUX
  // ==========================================

  function el(tag, text) {
    const node = document.createElement(tag);

    if (text !== undefined) {
      node.textContent = text;
    }

    return node;
  }

  function button(label, action) {
    const b = el("button", label);

    b.type = "button";
    b.style.margin = "6px 6px 6px 0";

    b.addEventListener("click", action);

    return b;
  }

  function objectUrl(blob) {
    const url = URL.createObjectURL(blob);

    objectUrls.add(url);

    return url;
  }

  function clearViewer() {
    if (pdfObserver) { pdfObserver.disconnect(); pdfObserver = null; }
    if (pdfRender) {
      try {
        pdfRender.cancel();
      } catch {}

      pdfRender = null;
    }

    if (pdfTask) {
      const task = pdfTask;

      pdfTask = null;

      Promise.resolve(task.destroy())
        .catch(() => {});
    }

    for (const url of objectUrls) {
      URL.revokeObjectURL(url);
    }

    objectUrls.clear();
  }

  function active(token) {
    return token === generation;
  }

  function getArea() {
    let area =
      document.getElementById("spaceContent");

    if (!area) {
      const modules =
        document.getElementById("modules");

      if (!modules) {
        throw new Error("Espace introuvable.");
      }

      area = el("section");
      area.id = "spaceContent";

      modules.append(area);
    }

    area.style.cssText =
      "background:white;color:#222;" +
      "padding:18px;margin-top:18px;" +
      "border-radius:14px;";

    area.hidden = false;

    return area;
  }

  function displayName(name) {
    return name.replace(
      /^(?:[0-9]{13}-|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-)/i,
      ""
    );
  }

  function loadScript(url, globalName) {
    if (window[globalName]) {
      return Promise.resolve(
        window[globalName]
      );
    }

    if (!loadedScripts.has(url)) {
      const promise = new Promise(
        (resolve, reject) => {
          const script = el("script");

          script.src = url;
          script.async = true;

          script.onload = () => {
            if (window[globalName]) {
              resolve(window[globalName]);
            } else {
              script.remove();

              reject(
                new Error(
                  "Lecteur indisponible."
                )
              );
            }
          };

          script.onerror = () => {
            script.remove();

            reject(
              new Error(
                "Impossible de charger le lecteur."
              )
            );
          };

          document.head.append(script);
        }
      ).catch(error => {
        loadedScripts.delete(url);
        throw error;
      });

      loadedScripts.set(url, promise);
    }

    return loadedScripts.get(url);
  }

  async function authorize(admin = false) {
    if (!db()) {
      throw new Error(
        "Connexion Supabase indisponible."
      );
    }

    const { data, error } =
      await db().auth.getUser();

    if (error || !data?.user) {
      throw new Error(
        "Connexion requise."
      );
    }

    const {
      data: profile,
      error: profileError
    } = await db()
      .from("profiles")
      .select("role")
      .eq("id", data.user.id)
      .maybeSingle();

    if (
      profileError ||
      !profile ||
      !profile.role
    ) {
      throw new Error(
        "Profil non autorisé."
      );
    }

    if (
      admin &&
      !adminRoles.includes(profile.role)
    ) {
      throw new Error(
        "Accès administrateur requis."
      );
    }

    return profile.role;
  }

  // ==========================================
  // STOCKAGE DES DOCUMENTS
  // ==========================================

  async function listFiles(prefix) {
    const files = [];
    let offset = 0;

    while (true) {
      const { data, error } =
        await storage().list(prefix, {
          limit: 100,
          offset,
          sortBy: {
            column: "name",
            order: "asc"
          }
        });

      if (error) throw error;

      files.push(
        ...(data || [])
          .filter(file => file.id)
          .map(file => ({
            ...file,
            path: prefix
              ? prefix + "/" + file.name
              : file.name
          }))
      );

      if (!data || data.length < 100) {
        return files;
      }

      offset += data.length;
    }
  }

  async function downloadFile(file) {
    await authorize();

    const cap = window.Capacitor;

    if (cap?.isNativePlatform?.() && cap.getPlatform() === "android") {
      const fs = cap.Plugins?.Filesystem;
      const transfer = cap.Plugins?.FileTransfer;
      const exporter = cap.Plugins?.JambareExport;
      if (!fs || !transfer || !exporter) {
        throw new Error("Téléchargement Android indisponible. Mettez JAMBARE à jour.");
      }

      const name = displayName(file.name)
        .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_")
        .replace(/^\.+/, "_") || "document";
      const path = "JAMBARE/" + Date.now() + "-" + name;
      const notice = el("div");
      notice.setAttribute("role", "status");
      notice.style.cssText = "position:fixed;top:20%;left:10%;right:10%;z-index:2147483647;background:#14291f;color:white;padding:16px;border-radius:12px;text-align:center;pointer-events:none";
      notice.textContent = "Préparation du téléchargement…";
      document.body.append(notice);
      let listener;
      let started = false;
      try {
        const signed = await storage().createSignedUrl(file.path, 600);
        if (signed.error || !signed.data?.signedUrl) {
          throw new Error("Accès au document refusé ou indisponible.");
        }
        try {
          await fs.mkdir({path: "JAMBARE", directory: "CACHE", recursive: true});
        } catch (_) {
          const folder = await fs.stat({path: "JAMBARE", directory: "CACHE"});
          if (folder.type !== "directory") throw new Error("Dossier inaccessible.");
        }
        const target = await fs.getUri({path, directory: "CACHE"});
        listener = await transfer.addListener("progress", event => {
          if (event.url && event.url !== signed.data.signedUrl) return;
          notice.textContent = event.contentLength > 0
            ? "Téléchargement : " + Math.min(100, Math.round(event.bytes / event.contentLength * 100)) + "%"
            : "Téléchargement en cours…";
        });
        started = true;
        await transfer.downloadFile({url: signed.data.signedUrl, path: target.uri, progress: true});
        const info = await fs.stat({path, directory: "CACHE"});
        if (!info.size) throw new Error("Fichier vide");
        notice.textContent = "Choisissez le dossier de destination…";
        const saved = await exporter.save({path, name});
        if (!saved.cancelled) {
          if (saved.bytes !== info.size) throw new Error("Copie incomplète");
          notice.textContent = "Téléchargement terminé : 100 %";
          alert("Document enregistré : " + name);
        }
      } catch (_) {
        throw new Error("Téléchargement impossible. Vérifiez la connexion et l’espace disponible.");
      } finally {
        if (started) { try { await fs.deleteFile({path, directory: "CACHE"}); } catch (_) {} }
        if (listener) { try { await listener.remove(); } catch (_) {} }
        notice.remove();
      }
      return;
    }

    const { data, error } =
      await storage().download(file.path);

    if (error) throw error;

    const url = URL.createObjectURL(data);

    const link = el("a");

    link.href = url;
    link.download = displayName(file.name);

    document.body.append(link);
    link.click();
    link.remove();

    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 60000);
  }

  // ==========================================
  // LECTEUR PDF
  // ==========================================

  async function loadPdf() {
    if (!pdfLibrary) {
      pdfLibrary = import(
        PDF_BASE + "/legacy/build/pdf.min.mjs"
      ).then(lib => {
        lib.GlobalWorkerOptions.workerSrc =
          PDF_BASE +
          "/legacy/build/pdf.worker.min.mjs";

        return lib;
      }).catch(error => {
        pdfLibrary = null;
        throw error;
      });
    }

    return pdfLibrary;
  }

  async function renderPdf(
    blob, area, status, token, filePath
  ) {
    status.textContent =
      "Chargement du lecteur PDF...";

    const lib = await loadPdf();

    if (!active(token)) return;

    const bytes = new Uint8Array(
      await blob.arrayBuffer()
    );

    if (!active(token)) return;

    const task = lib.getDocument({
      data: bytes,
      isEvalSupported: false,
      cMapUrl: PDF_BASE + "/cmaps/",
      cMapPacked: true,
      standardFontDataUrl:
        PDF_BASE + "/standard_fonts/"
    });

    pdfTask = task;

    const pdf = await task.promise;

    if (!active(token)) return;

    const info = el("p");
    const frame = el("div");
    frame.style.cssText = "overflow:auto;width:100%;height:72dvh;background:#ddd;padding:5px;overscroll-behavior:contain;touch-action:pan-x pan-y;overflow-anchor:none;position:relative;";
    frame.tabIndex = 0;
    frame.setAttribute("aria-label", "Lecteur PDF à défilement continu");
    const input = el("input");
    input.type = "number"; input.min = "1"; input.max = String(pdf.numPages);
    input.style.width = "85px"; input.setAttribute("aria-label", "Numéro de page");
    const controls = el("div");
    const first = await pdf.getPage(1);
    if (!active(token)) return;
    const initial = first.getViewport({scale:1});
    const aspect = initial.height / initial.width;
    first.cleanup();
    let zoom = 1, current = 1, running = false, scheduled = false, revision = 0;
    const pages = [], rendered = new Map();
    const ratios = new Map();
    const key = "jambare-pdf-page:" + filePath;
    try { current = Math.max(1, Math.min(pdf.numPages, Number(localStorage.getItem(key)) || 1)); } catch {}
    current = Math.floor(current);
    function width() { return Math.max(100, frame.clientWidth - 10) * zoom; }
    function size(n) {
      const box = pages[n-1];
      box.style.width = width() + "px";
      box.style.height = width() * (ratios.get(n) || aspect) + "px";
    }
    for (let n=1;n<=pdf.numPages;n++) {
      const box = el("div");
      box.style.cssText = "background:white;margin:0 auto 8px;position:relative;flex:none;";
      box.setAttribute("aria-label", "Page " + n);
      pages.push(box); frame.append(box);
    }
    function jump(n) {
      n = Math.max(1, Math.min(pdf.numPages, Math.floor(n || 1)));
      frame.scrollTop = pages[n-1].offsetTop - pages[0].offsetTop;
      schedule();
    }
    function locate() {
      const y = frame.scrollTop + Math.min(frame.clientHeight/3, 120);
      const base = pages[0].offsetTop;
      let lo=0, hi=pages.length-1;
      while(lo<hi) { const m=Math.floor((lo+hi+1)/2); if(pages[m].offsetTop-base<=y) lo=m; else hi=m-1; }
      return lo+1;
    }
    function discard(n) {
      const c = rendered.get(n); if(c) { c.remove(); c.width=0; c.height=0; rendered.delete(n); }
    }
    function resize(z) {
      const n=locate(), old=zoom;
      const fraction=(frame.scrollTop-(pages[n-1].offsetTop-pages[0].offsetTop))/Math.max(1,pages[n-1].offsetHeight);
      zoom=Math.max(1,Math.min(4,z)); if(old===zoom) return;
      revision++; if(pdfRender) { try {pdfRender.cancel();} catch {} }
      for(const n of rendered.keys()) discard(n);
      pages.forEach((_,i)=>size(i+1));
      frame.scrollTop=pages[n-1].offsetTop-pages[0].offsetTop+fraction*pages[n-1].offsetHeight;
      schedule();
    }
    function schedule() {
      if(scheduled || !active(token)) return;
      scheduled=true; requestAnimationFrame(()=>{scheduled=false; update();});
    }
    async function update() {
      if(!active(token)||!frame.isConnected) return;
      current=locate(); info.textContent=`Page ${current} / ${pdf.numPages} — Zoom ${Math.round(zoom*100)} %`;
      if(document.activeElement!==input) input.value=String(current);
      try {localStorage.setItem(key,String(current));} catch {}
      const wanted=[];
      const base=pages[0].offsetTop;
      for(let n=Math.max(1,current-2);n<=Math.min(pdf.numPages,current+8);n++) {
        const box=pages[n-1], top=box.offsetTop-base;
        if(top+box.offsetHeight>=frame.scrollTop-frame.clientHeight/2 && top<=frame.scrollTop+frame.clientHeight*1.5) wanted.push(n);
      }
      for(const n of rendered.keys()) if(!wanted.includes(n)) discard(n);
      if(running) return;
      const n=wanted.find(n=>!rendered.has(n)); if(!n) return;
      running=true; const rev=revision; let page, render, canvas; let failed=false;
      try {
        page=await pdf.getPage(n);
        if(!active(token)||rev!==revision||!frame.isConnected) return;
        const original=page.getViewport({scale:1});
        ratios.set(n,original.height/original.width);
        const box=pages[n-1], oldHeight=box.offsetHeight;
        size(n); if(n<current) frame.scrollTop+=box.offsetHeight-oldHeight;
        const viewport=page.getViewport({scale:width()/original.width});
        const ratio=Math.min(devicePixelRatio||1,2,4096/Math.max(viewport.width,viewport.height),Math.sqrt(3000000/(viewport.width*viewport.height)));
        canvas=el("canvas"); canvas.width=Math.max(1,Math.floor(viewport.width*ratio)); canvas.height=Math.max(1,Math.floor(viewport.height*ratio));
        canvas.style.cssText="display:block;width:100%;height:100%;";
        render=page.render({canvasContext:canvas.getContext("2d"),viewport,transform:[ratio,0,0,ratio,0,0]});
        pdfRender=render; await render.promise;
        if(!active(token)||rev!==revision||!frame.isConnected) return;
        box.append(canvas); rendered.set(n,canvas); canvas=null;
        status.textContent="PDF prêt à consulter.";
      } catch(error) {
        if(active(token)&&rev===revision) {failed=true;status.textContent="Erreur PDF : "+error.message;}
      } finally {
        if(pdfRender===render) pdfRender=null;
        if(canvas) {canvas.width=0;canvas.height=0;}
        if(page) try{page.cleanup();}catch{}
        running=false; if(!failed) schedule();
      }
    }
    controls.append(info,input,button("Aller",()=>jump(Number(input.value))),button("Ajuster",()=>resize(1)),button("Plein écran",()=>frame.requestFullscreen?.().catch(()=>alert("Plein écran indisponible."))));
    area.append(controls,frame);
    pages.forEach((_,i)=>size(i+1));
    frame.addEventListener("scroll",schedule,{passive:true});
    let pinch=null,lastTap=0,start=null;
    const distance=t=>Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY);
    frame.addEventListener("touchstart",e=>{
      if(e.touches.length===2){pinch={distance:distance(e.touches),zoom};start=null;lastTap=0; if(e.cancelable)e.preventDefault();}
      else if(e.touches.length===1) start={x:e.touches[0].clientX,y:e.touches[0].clientY};
    },{passive:false});
    frame.addEventListener("touchmove",e=>{
      if(pinch&&e.touches.length===2){if(e.cancelable)e.preventDefault();resize(pinch.zoom*distance(e.touches)/Math.max(1,pinch.distance));}
      else if(start&&e.touches.length===1&&Math.hypot(e.touches[0].clientX-start.x,e.touches[0].clientY-start.y)>12)start=null;
    },{passive:false});
    frame.addEventListener("touchend",e=>{
      if(pinch){if(!e.touches.length)pinch=null;start=null;return;}
      if(start&&!e.touches.length){const now=Date.now();if(now-lastTap<300){if(e.cancelable)e.preventDefault();resize(zoom>1?1:2);lastTap=0;}else lastTap=now;}start=null;
    },{passive:false});
    frame.addEventListener("touchcancel",()=>{pinch=null;start=null;lastTap=0;});
    frame.addEventListener("dblclick",e=>{if(e.sourceCapabilities?.firesTouchEvents)return;resize(zoom>1?1:2);});
    let lastWidth=frame.clientWidth;
    const observer=new ResizeObserver(()=>{if(!active(token)||!frame.isConnected){observer.disconnect();return;} if(frame.clientWidth===lastWidth)return;lastWidth=frame.clientWidth;const n=locate();revision++;if(pdfRender)try{pdfRender.cancel();}catch{};for(const k of rendered.keys())discard(k);pages.forEach((_,i)=>size(i+1));jump(n);});
    pdfObserver = observer;
    observer.observe(frame);
    jump(current);
  }

  // ==========================================
  // LECTEUR WORD DOCX
  // ==========================================

  async function renderWord(
    blob, area, status, token
  ) {
    status.textContent =
      "Chargement du lecteur Word...";

    const mammoth = await loadScript(
      "https://cdn.jsdelivr.net/npm/mammoth@1.9.0/mammoth.browser.min.js",
      "mammoth"
    );

    const purifier = await loadScript(
      "https://cdn.jsdelivr.net/npm/dompurify@3.2.6/dist/purify.min.js",
      "DOMPurify"
    );

    if (!active(token)) return;

    const result = await mammoth.convertToHtml(
      {
        arrayBuffer:
          await blob.arrayBuffer()
      },
      {
        externalFileAccess: false
      }
    );

    if (!active(token)) return;

    const reader = el("article");

    reader.style.cssText =
      "background:white;color:#222;" +
      "padding:14px;line-height:1.7;" +
      "overflow-wrap:anywhere;" +
      "overflow:auto;";

    reader.innerHTML = purifier.sanitize(
      result.value,
      {
        ALLOWED_TAGS: [
          "p", "h1", "h2", "h3",
          "h4", "h5", "h6",
          "strong", "b", "em", "i",
          "u", "s", "sup", "sub",
          "ul", "ol", "li",
          "table", "thead", "tbody",
          "tr", "td", "th",
          "img", "br", "hr",
          "div", "span",
          "blockquote"
        ],

        ALLOWED_ATTR: [
          "src", "alt",
          "colspan", "rowspan"
        ],

        ALLOW_DATA_ATTR: false
      }
    );

    reader.querySelectorAll("img")
      .forEach(image => {
        const src =
          image.getAttribute("src") || "";

        if (
          !/^data:image\/(?:png|jpeg|gif|webp|bmp);base64,/i
            .test(src)
        ) {
          image.remove();
          return;
        }

        image.style.maxWidth = "100%";
        image.style.height = "auto";
      });

    reader.querySelectorAll("table")
      .forEach(table => {
        table.style.borderCollapse =
          "collapse";

        table.style.width = "100%";
      });

    reader.querySelectorAll("td,th")
      .forEach(cell => {
        cell.style.cssText =
          "border:1px solid #ccc;" +
          "padding:8px;";
      });

    area.append(reader);

    status.textContent =
      "Document Word prêt à consulter. " +
      "Mise en page simplifiée.";
  }

  // ==========================================
  // LECTEUR EXCEL ET CSV
  // ==========================================

  async function renderExcel(
    blob, area, status, token
  ) {
    status.textContent =
      "Chargement du lecteur de tableaux...";

    const XLSX = await loadScript(
      "https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js",
      "XLSX"
    );

    if (!active(token)) return;

    const workbook = XLSX.read(
      await blob.arrayBuffer(),
      {
        type: "array",
        sheetRows: 10000,
        cellHTML: false,
        cellFormula: false
      }
    );

    if (!active(token)) return;

    const select = el("select");

    select.style.cssText =
      "width:100%;padding:12px;" +
      "margin:10px 0;";

    for (const name of workbook.SheetNames) {
      const option = el("option", name);

      option.value = name;

      select.append(option);
    }

    const frame = el("div");

    frame.style.cssText =
      "overflow:auto;max-height:75vh;";

    const pagination = el("div");

    let page = 0;
    let rows = [];

    const PAGE_SIZE = 100;

    function drawRows() {
      frame.replaceChildren();
      pagination.replaceChildren();

      const table = el("table");

      table.style.cssText =
        "border-collapse:collapse;" +
        "min-width:100%;font-size:14px;";

      const start = page * PAGE_SIZE;

      const selectedRows = rows.slice(
        start,
        start + PAGE_SIZE
      );

      selectedRows.forEach((row, index) => {
        const tr = el("tr");

        const number = el(
          "th",
          start + index + 1
        );

        number.style.cssText =
          "background:#e6ece6;" +
          "padding:8px;border:1px solid #ccc;";

        tr.append(number);

        row.slice(0, 100).forEach(value => {
          const td = el(
            "td",
            String(value ?? "")
          );

          td.style.cssText =
            "padding:8px;" +
            "border:1px solid #ccc;" +
            "min-width:70px;";

          tr.append(td);
        });

        table.append(tr);
      });

      frame.append(table);

      const totalPages = Math.max(
        1,
        Math.ceil(rows.length / PAGE_SIZE)
      );

      const prev = button(
        "← Précédent",
        () => {
          if (page > 0) {
            page--;
            drawRows();
          }
        }
      );

      const next = button(
        "Suivant →",
        () => {
          if (page + 1 < totalPages) {
            page++;
            drawRows();
          }
        }
      );

      prev.disabled = page === 0;

      next.disabled =
        page + 1 >= totalPages;

      pagination.append(
        el(
          "p",
          "Page " + (page + 1) +
          " / " + totalPages
        ),
        prev,
        next
      );
    }

    function selectSheet() {
      page = 0;

      rows = XLSX.utils.sheet_to_json(
        workbook.Sheets[select.value],
        {
          header: 1,
          defval: "",
          raw: false,
          range: {
            s: { r: 0, c: 0 },
            e: {
              r: Math.min(
                9999,
                XLSX.utils.decode_range(
                  workbook.Sheets[
                    select.value
                  ]["!ref"] || "A1"
                ).e.r
              ),
              c: Math.min(
                99,
                XLSX.utils.decode_range(
                  workbook.Sheets[
                    select.value
                  ]["!ref"] || "A1"
                ).e.c
              )
            }
          }
        }
      );

      drawRows();
    }

    select.onchange = selectSheet;

    area.append(
      el("h3", "Feuilles de calcul"),
      select,
      pagination,
      frame
    );

    if (workbook.SheetNames.length) {
      selectSheet();
    }

    status.textContent =
      "Tableau prêt à consulter. " +
      "Aperçu limité à 10 000 lignes " +
      "et 100 colonnes par feuille.";
  }

  // ==========================================
  // LECTEUR POWERPOINT PPTX
  // ==========================================

  async function renderPowerPoint(
    blob, area, status, token
  ) {
    status.textContent =
      "Chargement du lecteur PowerPoint...";

    const JSZip = await loadScript(
      "https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js",
      "JSZip"
    );

    if (!active(token)) return;

    const zip = await JSZip.loadAsync(
      await blob.arrayBuffer()
    );

    if (!active(token)) return;

    const parser = new DOMParser();

    function parseXml(text) {
      const xml = parser.parseFromString(
        text,
        "application/xml"
      );

      if (
        xml.getElementsByTagName(
          "parsererror"
        ).length
      ) {
        throw new Error(
          "Document XML invalide."
        );
      }

      return xml;
    }

    function resolvePath(base, target) {
      if (
        /^[a-z][a-z0-9+.-]*:/i.test(target) ||
        target.startsWith("//")
      ) {
        return null;
      }

      const parts = (
        target.startsWith("/")
          ? target.slice(1)
          : base + "/" + target
      ).split("/");

      const output = [];

      for (const part of parts) {
        if (part === "..") {
          output.pop();
        } else if (
          part !== "." &&
          part !== ""
        ) {
          output.push(part);
        }
      }

      return output.join("/");
    }

    async function readXml(path) {
      const file = zip.file(path);

      if (!file) return null;

      return parseXml(
        await file.async("string")
      );
    }

    let slides = [];

    const presentation = await readXml(
      "ppt/presentation.xml"
    );

    const presentationRels = await readXml(
      "ppt/_rels/presentation.xml.rels"
    );

    if (presentation && presentationRels) {
      const relationMap = new Map();

      for (
        const relation of
        presentationRels
          .getElementsByTagNameNS(
            "*", "Relationship"
          )
      ) {
        if (
          relation.getAttribute("TargetMode")
            === "External"
        ) continue;

        relationMap.set(
          relation.getAttribute("Id"),
          resolvePath(
            "ppt",
            relation.getAttribute("Target")
              || ""
          )
        );
      }

      for (
        const slide of
        presentation.getElementsByTagNameNS(
          "*", "sldId"
        )
      ) {
        const id =
          slide.getAttributeNS(
            "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
            "id"
          );

        const path = relationMap.get(id);

        if (path && zip.file(path)) {
          slides.push(path);
        }
      }
    }

    if (!slides.length) {
      slides = Object.keys(zip.files)
        .filter(path =>
          /^ppt\/slides\/slide\d+\.xml$/
            .test(path)
        )
        .sort((a, b) =>
          Number(
            a.match(/slide(\d+)/)[1]
          ) -
          Number(
            b.match(/slide(\d+)/)[1]
          )
        );
    }

    if (!slides.length) {
      throw new Error(
        "Aucune diapositive trouvée."
      );
    }

    let current = 0;
    let busy = false;
    let slideUrls = [];

    const info = el("p");

    const frame = el("article");

    frame.style.cssText =
      "background:#f4f6f4;" +
      "padding:18px;border-radius:12px;" +
      "line-height:1.6;";

    const previous = button(
      "← Précédente",
      () => {
        if (!busy && current > 0) {
          current--;
          draw();
        }
      }
    );

    const next = button(
      "Suivante →",
      () => {
        if (
          !busy &&
          current + 1 < slides.length
        ) {
          current++;
          draw();
        }
      }
    );

    area.append(
      info,
      previous,
      next,
      frame
    );

    async function draw() {
      if (busy || !active(token)) return;

      busy = true;

      previous.disabled = true;
      next.disabled = true;

      for (const url of slideUrls) {
        URL.revokeObjectURL(url);
        objectUrls.delete(url);
      }

      slideUrls = [];

      frame.replaceChildren();

      try {
        const path = slides[current];

        const xml = await readXml(path);

        if (!active(token)) return;

        if (!xml) {
          throw new Error(
            "Diapositive introuvable."
          );
        }

        info.textContent =
          "Diapositive " +
          (current + 1) +
          " / " + slides.length;

        const paragraphs =
          xml.getElementsByTagNameNS(
            "*", "p"
          );

        for (const paragraph of paragraphs) {
          const text = Array.from(
            paragraph
              .getElementsByTagNameNS(
                "*", "t"
              )
          ).map(node =>
            node.textContent
          ).join("");

          if (text.trim()) {
            frame.append(
              el("p", text)
            );
          }
        }

        const directory =
          path.slice(
            0,
            path.lastIndexOf("/")
          );

        const filename =
          path.split("/").pop();

        const rels = await readXml(
          directory +
          "/_rels/" +
          filename +
          ".rels"
        );

        if (!active(token)) return;

        const imageMap = new Map();

        if (rels) {
          for (
            const rel of
            rels.getElementsByTagNameNS(
              "*", "Relationship"
            )
          ) {
            if (
              rel.getAttribute("TargetMode")
                === "External"
            ) continue;

            if (
              (
                rel.getAttribute("Type") ||
                ""
              ).endsWith("/image")
            ) {
              imageMap.set(
                rel.getAttribute("Id"),
                resolvePath(
                  directory,
                  rel.getAttribute("Target")
                    || ""
                )
              );
            }
          }
        }

        const images =
          xml.getElementsByTagNameNS(
            "*", "blip"
          );

        for (const item of images) {
          const id = item.getAttributeNS(
            "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
            "embed"
          );

          const imagePath =
            imageMap.get(id);

          if (!imagePath) continue;

          const imageFile =
            zip.file(imagePath);

          if (
            !imageFile ||
            !isImage(imagePath)
          ) continue;

          const bytes =
            await imageFile.async(
              "uint8array"
            );

          if (!active(token)) return;

          const url = objectUrl(
            new Blob(
              [bytes],
              {
                type: types[ext(imagePath)]
              }
            )
          );

          slideUrls.push(url);

          const image = el("img");

          image.src = url;

          image.style.cssText =
            "display:block;" +
            "max-width:100%;height:auto;" +
            "margin:12px auto;";

          frame.append(image);
        }

        if (!frame.childNodes.length) {
          frame.append(
            el(
              "p",
              "Aucun texte ou image compatible."
            )
          );
        }

        status.textContent =
          "Présentation prête. " +
          "Affichage simplifié des textes " +
          "et images.";

      } catch (error) {
        if (active(token)) {
          status.textContent =
            "Erreur PowerPoint : " +
            error.message;
        }

      } finally {
        busy = false;

        if (active(token)) {
          previous.disabled =
            current === 0;

          next.disabled =
            current + 1 >= slides.length;
        }
      }
    }

    await draw();
  }

  // ==========================================
  // LECTEUR IMAGES
  // ==========================================

  function renderImage(
    blob, file, area, status
  ) {
    const frame = el("div");

    frame.style.cssText =
      "overflow:auto;max-height:85vh;" +
      "background:white;";

    const image = el("img");

    image.src = objectUrl(
      new Blob(
        [blob],
        { type: types[ext(file.name)] }
      )
    );

    image.alt = displayName(file.name);

    image.style.cssText =
      "display:block;width:100%;" +
      "height:auto;max-width:none;";

    frame.append(image);

    let zoom = 100;

    function resize(value) {
      zoom = Math.max(
        50, Math.min(300, value)
      );

      image.style.width = zoom + "%";
    }

    area.append(
      button(
        "Zoom −",
        () => resize(zoom - 25)
      ),

      button(
        "Zoom +",
        () => resize(zoom + 25)
      ),

      button(
        "Ajuster",
        () => resize(100)
      ),

      button("Plein écran", () => {
        if (frame.requestFullscreen) {
          frame.requestFullscreen()
            .catch(() =>
              alert(
                "Plein écran indisponible."
              )
            );
        }
      }),

      frame
    );

    status.textContent =
      "Illustration prête à consulter.";
  }

  // ==========================================
  // LECTEUR DE TEXTES
  // ==========================================

  async function renderText(
    blob, area, status, token
  ) {
    const limit = 2 * 1024 * 1024;

    const content = await blob
      .slice(0, limit)
      .text();

    if (!active(token)) return;

    const reader = el("pre", content);

    reader.style.cssText =
      "white-space:pre-wrap;" +
      "overflow-wrap:anywhere;" +
      "line-height:1.7;" +
      "font-size:16px;" +
      "padding:14px;" +
      "background:#f5f5f5;";

    area.append(reader);

    status.textContent =
      blob.size > limit
        ? "Aperçu des 2 premiers Mo. " +
          "Télécharge le fichier complet."
        : "Texte prêt à consulter.";
  }

  // ==========================================
  // OUVERTURE MULTIFORMAT
  // ==========================================

  async function openFile(file, back) {
    const token = ++generation;

    clearViewer();

    const area = getArea();

    const status = el(
      "p",
      "Chargement du document..."
    );

    area.replaceChildren(
      el("h2", displayName(file.name)),

      button("← Retour", back),

      button(
        "Télécharger le document original",
        () =>
          downloadFile(file)
            .catch(e => alert(e.message))
      ),

      status
    );

    try {
      await authorize();

      if (!active(token)) return;

      const extension = ext(file.name);

      const supported = [
        "pdf", "docx", "pptx",
        "xlsx", "xls", "csv",
        ...imageTypes,
        ...textTypes
      ];

      if (!supported.includes(extension)) {
        status.textContent =
          "Ce format nécessite un " +
          "téléchargement ou une " +
          "conversion préalable en PDF.";

        return;
      }

      const { data, error } =
        await storage().download(file.path);

      if (error) throw error;

      if (!active(token)) return;

      if (extension === "pdf") {
        await renderPdf(
          data, area, status, token, file.path
        );

      } else if (extension === "docx") {
        await renderWord(
          data, area, status, token
        );

      } else if (extension === "pptx") {
        await renderPowerPoint(
          data, area, status, token
        );

      } else if (
        ["xlsx", "xls", "csv"]
          .includes(extension)
      ) {
        await renderExcel(
          data, area, status, token
        );

      } else if (isImage(file.name)) {
        renderImage(
          data, file, area, status
        );

      } else {
        await renderText(
          data, area, status, token
        );
      }

    } catch (error) {
      if (!active(token)) return;

      status.textContent =
        "Impossible d'afficher le document : " +
        error.message;

      area.append(
        button(
          "Réessayer",
          () => openFile(file, back)
        )
      );
    }
  }

  // ==========================================
  // VALIDATION DES IMPORTATIONS
  // ==========================================

  async function validateFile(file) {
    const extension = ext(file.name);

    if (!types[extension]) {
      throw new Error(
        "Format non accepté."
      );
    }

    if (!file.size) {
      throw new Error(
        "Le fichier est vide."
      );
    }

    if (file.size > MAX_SIZE) {
      throw new Error(
        "Fichier supérieur à " +
        MAX_MB + " Mo."
      );
    }

    if (isImage(file.name)) {
      const bytes = new Uint8Array(
        await file.slice(0, 12).arrayBuffer()
      );

      let valid = false;

      if (extension === "png") {
        valid =
          [137,80,78,71,13,10,26,10]
            .every((v, i) =>
              bytes[i] === v
            );

      } else if (extension === "webp") {
        valid =
          String.fromCharCode(
            ...bytes.slice(0, 4)
          ) === "RIFF" &&
          String.fromCharCode(
            ...bytes.slice(8, 12)
          ) === "WEBP";

      } else if (extension === "gif") {
        valid = ["GIF87a", "GIF89a"]
          .includes(
            String.fromCharCode(
              ...bytes.slice(0, 6)
            )
          );

      } else if (extension === "bmp") {
        valid =
          bytes[0] === 66 &&
          bytes[1] === 77;

      } else {
        valid =
          bytes[0] === 255 &&
          bytes[1] === 216 &&
          bytes[2] === 255;
      }

      if (!valid) {
        throw new Error(
          "Fichier image invalide."
        );
      }
    }

    return types[extension];
  }

  // ==========================================
  // FORMATIONS ET BIBLIOTHEQUE
  // ==========================================

  async function openSpace(mode, selected) {
    const token = ++generation;

    clearViewer();

    const area = getArea();

    const training =
      mode === "formation";

    area.replaceChildren(
      el("p", "Chargement...")
    );

    try {
      const role = await authorize();

      if (!active(token)) return;

      const isAdmin =
        adminRoles.includes(role);

      const categories = training
        ? formations
        : archives;

      if (selected === undefined) {
        selected = categories[0][0];
      }

      if (
        !categories.some(
          ([id]) => id === selected
        ) &&
        !(
          training &&
          isAdmin &&
          selected === "images-illustrations"
        )
      ) {
        selected = categories[0][0];
      }

      area.replaceChildren(
        el(
          "h2",
          training
            ? "🎓 Formations JAMBARE"
            : "📚 Bibliothèque JAMBARE"
        ),

        button("← Retour aux espaces", () => {
          generation++;

          clearViewer();

          area.hidden = true;

          document
            .getElementById("modules")
            ?.scrollIntoView({
              behavior: "smooth"
            });
        })
      );

      if (training) {
        area.append(
          el(
            "p",
            "Cours, illustrations et " +
            "formations interactives."
          ),

          button(
            "📖 Cours et leçons interactives",
            () => {
              generation++;

              clearViewer();

              const card = Array.from(
                document.querySelectorAll(
                  "#modules .module"
                )
              ).find(node =>
                node.querySelector("h3")
                  ?.textContent.trim() ===
                    "Formations"
              );

              if (!card) {
                alert(
                  "Espace Formations introuvable."
                );

                return;
              }

              bypassFormation = true;

              try {
                card.click();
              } finally {
                bypassFormation = false;
              }
            }
          )
        );

      } else {
        area.append(
          el(
            "p",
            "Archives et documents de référence."
          )
        );
      }

      const navigation = el("div");

      navigation.style.cssText =
        "display:grid;" +
        "grid-template-columns:" +
        "repeat(auto-fit,minmax(140px,1fr));" +
        "gap:8px;";

      for (const [id, label] of categories) {
        const b = button(
          label,
          () => openSpace(mode, id)
        );

        b.style.cssText =
          "color:white;padding:14px;" +
          "border:0;border-radius:10px;" +
          (
            id === selected
              ? "background:#a38640;"
              : "background:#284b35;"
          );

        navigation.append(b);
      }

      area.append(navigation);

      if (training && isAdmin) {
        area.append(
          button(
            "🔐 Anciens fichiers à reclasser",
            () => openSpace(
              "formation",
              "images-illustrations"
            )
          )
        );
      }

      area.append(
        el(
          "h3",
          categories.find(
            ([id]) => id === selected
          )?.[1] ||
          "Anciens fichiers à reclasser"
        )
      );

      const status = el("p");
      const search = el("input");
      const results = el("div");

      search.type = "search";

      search.placeholder =
        "Rechercher un document...";

      search.style.cssText =
        "width:100%;padding:12px;" +
        "margin:10px 0;";

      // ======================================
      // IMPORTATION MULTIPLE
      // ======================================

      if (
        isAdmin &&
        selected !== "images-illustrations"
      ) {
        const input = el("input");

        input.type = "file";
        input.multiple = true;

        input.accept = Object.keys(types)
          .map(x => "." + x)
          .join(",");

        const progress = el("progress");

        progress.max = 100;
        progress.value = 0;
        progress.hidden = true;

        progress.style.cssText =
          "width:100%;height:18px;" +
          "margin:10px 0;";

        const upload = button(
          "Importer les fichiers",
          async () => {
            const files =
              Array.from(input.files);

            if (!files.length) {
              alert(
                "Sélectionne les fichiers."
              );

              return;
            }

            upload.disabled = true;
            input.disabled = true;

            progress.hidden = false;
            progress.value = 0;

            let success = 0;
            let processed = 0;

            const failures = [];

            try {
              await authorize(true);

              for (const file of files) {
                try {
                  const contentType =
                    await validateFile(file);

                  status.textContent =
                    "Importation de " +
                    file.name +
                    " (" +
                    (
                      file.size /
                      1024 / 1024
                    ).toFixed(1) +
                    " Mo)...";

                  const safeName = file.name
                    .normalize("NFKD")
                    .replace(
                      /[^a-zA-Z0-9._-]/g,
                      "_"
                    )
                    .slice(-150);

                  const filename =
                    crypto.randomUUID() +
                    "-" + safeName;

                  const path = selected
                    ? selected +
                      "/" + filename
                    : filename;

                  const { error } =
                    await storage().upload(
                      path,
                      file,
                      {
                        upsert: false,
                        contentType
                      }
                    );

                  if (error) throw error;

                  success++;

                } catch (error) {
                  failures.push(
                    file.name +
                    " : " + error.message
                  );
                }

                processed++;

                progress.value =
                  Math.round(
                    processed /
                    files.length * 100
                  );
              }

              input.value = "";

              await refresh();

              status.textContent =
                success + "/" +
                files.length +
                " fichier(s) importé(s). " +
                failures.join(" | ");

            } catch (error) {
              status.textContent =
                "Erreur : " +
                error.message;

            } finally {
              upload.disabled = false;
              input.disabled = false;
            }
          }
        );

        area.append(
          el(
            "h3",
            "🔐 Espace administrateur"
          ),

          el(
            "p",
            "Importation multiple des PDF, " +
            "Word, PowerPoint, Excel, " +
            "textes et images."
          ),

          el(
            "p",
            MAX_MB +
            " Mo maximum par fichier."
          ),

          input,
          upload,
          progress
        );
      }

      area.append(
        status,
        el("h3", "Documents disponibles"),
        search,
        results
      );

      let files = [];

      function render() {
        results.replaceChildren();

        const query =
          search.value
            .toLocaleLowerCase("fr");

        const filtered = files.filter(
          file =>
            displayName(file.name)
              .toLocaleLowerCase("fr")
              .includes(query)
        );

        results.append(
          el(
            "p",
            filtered.length +
            " fichier(s) disponible(s)"
          )
        );

        if (!filtered.length) {
          results.append(
            el(
              "p",
              "Aucun document dans cette catégorie."
            )
          );
        }

        for (const file of filtered) {
          const card = el("article");

          card.style.cssText =
            "border:1px solid #ddd;" +
            "border-radius:12px;" +
            "padding:14px;margin:12px 0;" +
            "overflow-wrap:anywhere;";

          const extension = ext(file.name);

          const icons = {
            pdf: "📕",
            doc: "📘",
            docx: "📘",
            ppt: "📙",
            pptx: "📙",
            xls: "📗",
            xlsx: "📗",
            csv: "📊"
          };

          card.append(
            el(
              "h3",
              (
                isImage(file.name)
                  ? "🖼️"
                  : icons[extension] || "📄"
              ) +
              " " + displayName(file.name)
            ),

            el(
              "p",
              "Format : " +
              extension.toUpperCase()
            )
          );

          const size =
            file.metadata?.size;

          if (typeof size === "number") {
            card.append(
              el(
                "p",
                "Taille : " +
                (
                  size / 1024 / 1024
                ).toFixed(2) +
                " Mo"
              )
            );
          }

          card.append(
            button(
              "Consulter",
              () => openFile(
                file,
                () => openSpace(
                  mode, selected
                )
              )
            ),

            button(
              "Télécharger",
              () =>
                downloadFile(file)
                  .catch(e =>
                    alert(e.message)
                  )
            )
          );

          // ==================================
          // RECLASSEMENT ADMINISTRATEUR
          // ==================================

          if (
            isAdmin &&
            selected === "images-illustrations"
          ) {
            const destination =
              el("select");

            const empty = el(
              "option",
              "Choisir une catégorie"
            );

            empty.value = "";

            destination.append(empty);

            for (
              const [id, label] of formations
            ) {
              const option =
                el("option", label);

              option.value = id;

              destination.append(option);
            }

            const move = button(
              "Reclasser",
              async () => {
                if (!destination.value) {
                  alert(
                    "Choisis une catégorie."
                  );

                  return;
                }

                if (!confirm(
                  "Déplacer ce fichier vers " +
                  "la catégorie choisie ?"
                )) return;

                move.disabled = true;

                try {
                  await authorize(true);

                  const target =
                    destination.value +
                    "/" +
                    crypto.randomUUID() +
                    "-" +
                    displayName(file.name);

                  const { error } =
                    await storage().move(
                      file.path,
                      target
                    );

                  if (error) throw error;

                  await refresh();

                } catch (error) {
                  alert(error.message);

                } finally {
                  move.disabled = false;
                }
              }
            );

            card.append(
              destination,
              move
            );
          }

          // ==================================
          // SUPPRESSION ADMINISTRATEUR
          // ==================================

          if (isAdmin) {
            card.append(
              button(
                "Supprimer du serveur",
                async () => {
                  if (!confirm(
                    "Supprimer définitivement " +
                    "ce document ?"
                  )) return;

                  try {
                    await authorize(true);

                    const { error } =
                      await storage().remove(
                        [file.path]
                      );

                    if (error) throw error;

                    await refresh();

                  } catch (error) {
                    alert(error.message);
                  }
                }
              )
            );
          }

          results.append(card);
        }
      }

      async function refresh() {
        results.textContent =
          "Chargement des documents...";

        files = await listFiles(selected);

        if (active(token)) {
          render();
        }
      }

      search.oninput = render;

      await refresh();

    } catch (error) {
      if (active(token)) {
        area.replaceChildren(
          el(
            "p",
            "Erreur : " + error.message
          ),

          button(
            "Réessayer",
            () => openSpace(
              mode, selected
            )
          )
        );
      }
    }
  }

  // ==========================================
  // NAVIGATION JAMBARE
  // ==========================================

  function activate() {
    const modules =
      document.getElementById("modules");

    if (!modules) return;

    modules.addEventListener(
      "click",
      event => {
        const card =
          event.target.closest(".module");

        if (!card) return;

        const name =
          card.querySelector("h3")
            ?.textContent.trim();

        if (
          name === "Formations" &&
          !bypassFormation
        ) {
          event.stopImmediatePropagation();

          openSpace("formation");

        } else if (
          name === "Bibliothèque"
        ) {
          event.stopImmediatePropagation();

          openSpace("bibliotheque");

        } else {
          generation++;

          clearViewer();
        }
      },
      true
    );
  }

  function initialize() {
    activate();

    window.supabaseClient
      ?.auth.onAuthStateChange(
        event => {
          if (event === "SIGNED_OUT") {
            generation++;

            clearViewer();

            const area =
              document.getElementById(
                "spaceContent"
              );

            if (area) {
              area.replaceChildren();
              area.hidden = true;
            }
          }
        }
      );
  }

  if (
    document.readyState === "loading"
  ) {
    document.addEventListener(
      "DOMContentLoaded",
      initialize,
      { once: true }
    );

  } else {
    initialize();
  }

})();
