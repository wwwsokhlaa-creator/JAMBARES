
(() => {
  "use strict";

  const BUCKET = "jambare-library";

  const categories = [
    ["instruction-formation", "Instruction et formation"],
    ["reglementation", "Réglementation militaire"],
    ["organisation-commandement", "Organisation et commandement"],
    ["topographie", "Topographie et cartographie"],
    ["sante-secourisme", "Santé et secourisme"],
    ["transmissions-technologies", "Transmissions et technologies"],
    ["archives", "Archives et documents de référence"],
    ["images-illustrations", "Images et illustrations"],
    ["armement", "Armement"]
  ];

  const adminRoles = ["owner", "admin"];

  const types = {
    webp: "image/webp",
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    pdf: "application/pdf",
    doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xls: "application/vnd.ms-excel",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ppt: "application/vnd.ms-powerpoint",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    txt: "text/plain"
  };

  const db = () => window.supabaseClient;
  const storage = () => db().storage.from(BUCKET);

  const ext = name => name.split(".").pop().toLowerCase();

  const isImage = name =>
    ["webp", "png", "jpg", "jpeg"].includes(ext(name));

  let generation = 0;
  let viewerUrl = null;

  function el(tag, text) {
    const e = document.createElement(tag);
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function button(text, action) {
    const b = el("button", text);
    b.type = "button";
    b.style.margin = "6px 6px 6px 0";
    b.onclick = action;
    return b;
  }

  function clearViewer() {
    if (viewerUrl) {
      URL.revokeObjectURL(viewerUrl);
      viewerUrl = null;
    }
  }

  function getArea() {
    let area = document.getElementById("spaceContent");

    if (!area) {
      const modules = document.getElementById("modules");
      if (!modules) throw new Error("Espace introuvable.");

      area = el("section");
      area.id = "spaceContent";
      modules.append(area);
    }

    area.style.cssText =
      "background:white;color:#222;padding:18px;margin-top:18px;border-radius:14px;";

    area.hidden = false;
    return area;
  }

  async function authorize(admin = false) {
    const { data, error } = await db().auth.getUser();

    if (error || !data?.user) {
      throw new Error("Connexion requise.");
    }

    const { data: profile, error: profileError } =
      await db()
        .from("profiles")
        .select("role")
        .eq("id", data.user.id)
        .maybeSingle();

    if (profileError || !profile || !profile.role) {
      throw new Error("Profil non autorisé.");
    }

    if (admin && !adminRoles.includes(profile.role)) {
      throw new Error("Accès administrateur requis.");
    }

    return profile.role;
  }

  async function listFiles(prefix) {
    const files = [];
    let offset = 0;

    for (;;) {
      const { data, error } = await storage().list(prefix, {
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

      if (!data || data.length < 100) return files;

      offset += data.length;
    }
  }

  function displayName(name) {
    return name.replace(
      /^(?:[0-9]{13}-|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-)/i,
      ""
    );
  }

  async function downloadFile(file) {
    await authorize();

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

    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  async function openFile(file, back) {
    const token = ++generation;

    clearViewer();

    const area = getArea();
    const status = el("p", "Chargement du cours...");

    area.replaceChildren(
      el("h2", displayName(file.name)),
      button("← Retour à la bibliothèque", back),
      status
    );

    try {
      await authorize();

      const extension = ext(file.name);

      if (
        !isImage(file.name) &&
        extension !== "pdf" &&
        extension !== "txt"
      ) {
        status.textContent =
          "Ce format nécessite un téléchargement.";

        area.append(
          button("Télécharger", () =>
            downloadFile(file).catch(e => alert(e.message))
          )
        );

        return;
      }

      const { data, error } =
        await storage().download(file.path);

      if (error) throw error;

      if (
        token !== generation ||
        !status.isConnected
      ) return;

      if (extension === "txt") {
        const content = await data.text();

        if (token !== generation) return;

        const text = el("pre", content);
        text.style.whiteSpace = "pre-wrap";

        area.append(text);

      } else {
        viewerUrl = URL.createObjectURL(
          new Blob([data], {
            type: types[extension]
          })
        );

        if (isImage(file.name)) {
          const frame = el("div");

          frame.style.cssText =
            "overflow:auto;max-height:85vh;background:white;";

          const img = el("img");

          img.src = viewerUrl;
          img.alt = displayName(file.name);
          img.style.cssText =
            "display:block;width:100%;height:auto;";

          frame.append(img);

          let zoom = 100;

          function resize(value) {
            zoom = Math.max(50, Math.min(300, value));
            img.style.width = zoom + "%";
            img.style.maxWidth = "none";
          }

          area.append(
            button("Zoom −", () => resize(zoom - 25)),
            button("Zoom +", () => resize(zoom + 25)),
            button("Plein écran", () => {
              if (frame.requestFullscreen) {
                frame.requestFullscreen().catch(() =>
                  alert("Plein écran indisponible.")
                );
              } else {
                alert("Plein écran indisponible.");
              }
            }),
            frame
          );

        } else {
          const viewer = el("iframe");

          viewer.title = "Lecteur PDF JAMBARE";
          viewer.src = viewerUrl;

          viewer.style.cssText =
            "width:100%;height:75vh;border:0;";

          area.append(viewer);
        }
      }

      status.textContent = "Cours prêt à consulter.";

      area.append(
        button("Télécharger", () =>
          downloadFile(file).catch(e => alert(e.message))
        )
      );

    } catch (error) {
      status.textContent = "Erreur : " + error.message;
    }
  }

  async function validateFile(file) {
    const extension = ext(file.name);

    if (
      !types[extension] ||
      file.size === 0 ||
      file.size > 25 * 1024 * 1024
    ) {
      throw new Error(
        "Format non accepté ou taille supérieure à 25 Mo."
      );
    }

    if (isImage(file.name)) {
      const bytes = new Uint8Array(
        await file.slice(0, 12).arrayBuffer()
      );

      let valid = false;

      if (extension === "png") {
        valid = [137,80,78,71,13,10,26,10]
          .every((v, i) => bytes[i] === v);

      } else if (extension === "webp") {
        valid =
          String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
          String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";

      } else {
        valid = bytes[0] === 255 && bytes[1] === 216 &&
          bytes[2] === 255;
      }

      if (!valid) {
        throw new Error("Fichier image invalide.");
      }
    }

    return types[extension];
  }

  async function openLibrary(selected = "") {
    const token = ++generation;

    clearViewer();

    const area = getArea();

    area.replaceChildren(
      el("p", "Chargement de la bibliothèque...")
    );

    try {
      const role = await authorize();

      if (token !== generation) return;

      const isAdmin = adminRoles.includes(role);

      area.replaceChildren(
        el("h2", "📚 Bibliothèque JAMBARE"),
        button("← Retour aux espaces", () => {
          generation++;
          clearViewer();
          area.hidden = true;
        })
      );

      const select = el("select");
      select.setAttribute("aria-label", "Catégorie");

      select.style.cssText =
        "width:100%;padding:12px;margin:10px 0;";

      const allCategories = [
        ["", "Anciens documents non classés"],
        ...categories
      ];

      for (const [id, label] of allCategories) {
        const option = el("option", label);
        option.value = id;
        select.append(option);
      }

      select.value = selected;

      select.onchange = () =>
        openLibrary(select.value);

      area.append(
        el("h3", "Catégories pédagogiques"),
        select
      );

      const navigation = el("div");

      navigation.style.cssText =
        "display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;";

      for (const [id, label] of categories) {
        const b = button(label, () => openLibrary(id));

        b.style.cssText =
          "background:#284b35;color:white;padding:14px;border:0;border-radius:10px;";

        navigation.append(b);
      }

      area.append(navigation);

      const status = el("p");
      const search = el("input");
      const results = el("div");

      search.type = "search";
      search.placeholder = "Rechercher un cours...";
      search.setAttribute("aria-label", "Rechercher un cours");

      search.style.cssText =
        "width:100%;padding:12px;margin:10px 0;";

      if (isAdmin) {
        const input = el("input");

        input.type = "file";
        input.multiple = true;

        input.accept = Object.keys(types)
          .map(x => "." + x)
          .join(",");

        const upload = button(
          "Importer les fichiers",
          async () => {
            if (!selected) {
              status.textContent =
                "Choisis d'abord une catégorie.";
              return;
            }

            const files = Array.from(input.files);

            if (!files.length) {
              alert("Sélectionne les fichiers.");
              return;
            }

            upload.disabled = true;
            input.disabled = true;

            let success = 0;
            const failures = [];

            try {
              await authorize(true);

              for (const file of files) {
                try {
                  const contentType =
                    await validateFile(file);

                  const safeName = file.name
                    .normalize("NFKD")
                    .replace(/[^a-zA-Z0-9._-]/g, "_")
                    .slice(-150);

                  const path =
                    selected + "/" +
                    crypto.randomUUID() + "-" +
                    safeName;

                  const { error } =
                    await storage().upload(path, file, {
                      upsert: false,
                      contentType
                    });

                  if (error) throw error;

                  success++;

                } catch (error) {
                  failures.push(
                    file.name + " : " + error.message
                  );
                }

                status.textContent =
                  "Importation : " +
                  success + "/" + files.length;
              }

              input.value = "";

              await refresh();

              status.textContent =
                success + "/" + files.length +
                " fichier(s) importé(s). " +
                failures.join(" | ");

            } catch (error) {
              status.textContent = error.message;

            } finally {
              upload.disabled = false;
              input.disabled = false;
            }
          }
        );

        area.append(
          el("h3", "🔐 Espace administrateur"),
          el("p", "Importation multiple des cours et illustrations."),
          el("p", "25 Mo maximum par fichier."),
          input,
          upload
        );
      }

      area.append(
        status,
        el("h3", "Cours disponibles"),
        search,
        results
      );

      let files = [];

      function render() {
        results.replaceChildren();

        const query =
          search.value.toLocaleLowerCase("fr");

        const filtered = files.filter(file =>
          displayName(file.name)
            .toLocaleLowerCase("fr")
            .includes(query)
        );

        results.append(
          el("p", filtered.length + " fichier(s) disponible(s)")
        );

        if (!filtered.length) {
          results.append(
            el("p", "Aucun cours disponible dans cette catégorie.")
          );
        }

        for (const file of filtered) {
          const card = el("article");

          card.style.cssText =
            "border:1px solid #ddd;border-radius:12px;padding:14px;margin:12px 0;overflow-wrap:anywhere;";

          card.append(
            el(
              "h3",
              (isImage(file.name) ? "🖼️ " : "📄 ") +
              displayName(file.name)
            ),

            button("Consulter", () =>
              openFile(file, () => openLibrary(selected))
            ),

            button("Télécharger", () =>
              downloadFile(file).catch(e => alert(e.message))
            )
          );

          if (isAdmin) {
            card.append(
              button("Supprimer du serveur", async () => {
                if (!confirm(
                  "Supprimer définitivement " +
                  displayName(file.name) + " ?"
                )) return;

                try {
                  await authorize(true);

                  const { error } =
                    await storage().remove([file.path]);

                  if (error) throw error;

                  await refresh();

                } catch (error) {
                  alert(error.message);
                }
              })
            );
          }

          results.append(card);
        }
      }

      async function refresh() {
        results.textContent = "Chargement des cours...";

        files = await listFiles(selected);

        if (token === generation) render();
      }

      search.oninput = render;

      await refresh();

    } catch (error) {
      if (token === generation) {
        area.replaceChildren(
          el("p", "Erreur : " + error.message),
          button("Réessayer", () => openLibrary(selected))
        );
      }
    }
  }

  function activateLibrary() {
    const modules = document.getElementById("modules");

    if (!modules) return;

    modules.addEventListener("click", event => {
      const card = event.target.closest(".module");

      if (!card) return;

      const title = card.querySelector("h3");

      if (title?.textContent.trim() === "Bibliothèque") {
        event.stopImmediatePropagation();
        openLibrary();

      } else {
        generation++;
        clearViewer();
      }

    }, true);
  }

  activateLibrary();

  window.supabaseClient?.auth.onAuthStateChange(event => {
    if (event === "SIGNED_OUT") {
      generation++;
      clearViewer();

      const area = document.getElementById("spaceContent");

      if (area) {
        area.replaceChildren();
        area.hidden = true;
      }
    }
  });

})();
