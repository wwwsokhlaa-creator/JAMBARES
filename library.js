
(() => {
  "use strict";

  const BUCKET = "jambare-library";
  const MAX_MB = 50;
  const MAX_SIZE = MAX_MB * 1024 * 1024;

  const db = () => window.supabaseClient;
  const storage = () => db().storage.from(BUCKET);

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

  const adminRoles = ["owner", "admin"];

  const ext = name =>
    name.split(".").pop().toLowerCase();

  const isImage = name =>
    ["webp", "png", "jpg", "jpeg"].includes(ext(name));

  let generation = 0;
  let viewerUrl = null;
  let bypassFormation = false;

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

      if (!modules) {
        throw new Error("Espace introuvable.");
      }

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
    if (!db()) {
      throw new Error("Connexion Supabase indisponible.");
    }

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

  function displayName(name) {
    return name.replace(
      /^(?:[0-9]{13}-|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-)/i,
      ""
    );
  }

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

  async function openFile(file, back) {
    const token = ++generation;

    clearViewer();

    const area = getArea();
    const status = el("p", "Chargement du document...");

    area.replaceChildren(
      el("h2", displayName(file.name)),
      button("← Retour", back),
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

          const image = el("img");

          image.src = viewerUrl;
          image.alt = displayName(file.name);

          image.style.cssText =
            "display:block;width:100%;height:auto;";

          frame.append(image);

          let zoom = 100;

          function resize(value) {
            zoom = Math.max(50, Math.min(300, value));

            image.style.width = zoom + "%";
            image.style.maxWidth = "none";
          }

          area.append(
            button("Zoom −", () =>
              resize(zoom - 25)
            ),

            button("Zoom +", () =>
              resize(zoom + 25)
            ),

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

      status.textContent =
        "Document prêt à consulter.";

      area.append(
        button("Télécharger", () =>
          downloadFile(file).catch(e => alert(e.message))
        )
      );

    } catch (error) {
      status.textContent =
        "Erreur : " + error.message;
    }
  }

  async function validateFile(file) {
    const extension = ext(file.name);

    if (!types[extension]) {
      throw new Error("Format non accepté.");
    }

    if (file.size === 0) {
      throw new Error("Le fichier est vide.");
    }

    if (file.size > MAX_SIZE) {
      throw new Error(
        "Fichier supérieur à " + MAX_MB + " Mo."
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
        valid =
          bytes[0] === 255 &&
          bytes[1] === 216 &&
          bytes[2] === 255;
      }

      if (!valid) {
        throw new Error("Fichier image invalide.");
      }
    }

    return types[extension];
  }

  async function openSpace(mode, selected) {
    const token = ++generation;

    clearViewer();

    const area = getArea();
    const training = mode === "formation";

    area.replaceChildren(
      el("p", "Chargement...")
    );

    try {
      const role = await authorize();

      if (token !== generation) return;

      const isAdmin = adminRoles.includes(role);

      const categories = training
        ? formations
        : archives;

      if (selected === undefined) {
        selected = categories[0][0];
      }

      if (
        !categories.some(([id]) => id === selected) &&
        !(training && isAdmin &&
          selected === "images-illustrations")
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

          document.getElementById("modules")
            ?.scrollIntoView({
              behavior: "smooth"
            });
        })
      );

      if (training) {
        area.append(
          el(
            "p",
            "Cours PDF, illustrations pédagogiques et formations interactives."
          )
        );

        area.append(
          button("📖 Cours et leçons interactives", () => {
            generation++;

            clearViewer();

            const card = Array.from(
              document.querySelectorAll("#modules .module")
            ).find(node =>
              node.querySelector("h3")
                ?.textContent.trim() === "Formations"
            );

            if (!card) {
              alert("Espace Formations introuvable.");
              return;
            }

            bypassFormation = true;

            try {
              card.click();
            } finally {
              bypassFormation = false;
            }
          })
        );

      } else {
        area.append(
          el(
            "p",
            "Archives militaires et documents de référence."
          )
        );
      }

      const navigation = el("div");

      navigation.style.cssText =
        "display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;";

      for (const [id, label] of categories) {
        const b = button(
          label,
          () => openSpace(mode, id)
        );

        b.style.cssText =
          "color:white;padding:14px;border:0;border-radius:10px;" +
          (id === selected
            ? "background:#a38640;"
            : "background:#284b35;");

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

      const categoryName =
        categories.find(([id]) => id === selected)?.[1] ||
        "Anciens fichiers à reclasser";

      area.append(
        el("h3", categoryName)
      );

      const status = el("p");
      const search = el("input");
      const results = el("div");

      search.type = "search";
      search.placeholder =
        "Rechercher un document...";

      search.style.cssText =
        "width:100%;padding:12px;margin:10px 0;";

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

        progress.style.cssText =
          "width:100%;height:18px;margin:10px 0;";

        progress.hidden = true;

        const upload = button(
          "Importer les fichiers",
          async () => {
            const files = Array.from(input.files);

            if (!files.length) {
              alert("Sélectionne les fichiers.");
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
                    "Importation de " + file.name +
                    " (" +
                    (file.size / 1024 / 1024).toFixed(1) +
                    " Mo)...";

                  const safeName = file.name
                    .normalize("NFKD")
                    .replace(/[^a-zA-Z0-9._-]/g, "_")
                    .slice(-150);

                  const filename =
                    crypto.randomUUID() + "-" + safeName;

                  const path = selected
                    ? selected + "/" + filename
                    : filename;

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

                processed++;

                progress.value =
                  Math.round(
                    processed / files.length * 100
                  );

                status.textContent =
                  "Fichiers traités : " +
                  processed + "/" + files.length;
              }

              input.value = "";

              await refresh();

              status.textContent =
                success + "/" + files.length +
                " fichier(s) importé(s). " +
                failures.join(" | ");

            } catch (error) {
              status.textContent =
                "Erreur : " + error.message;

            } finally {
              upload.disabled = false;
              input.disabled = false;
            }
          }
        );

        area.append(
          el("h3", "🔐 Espace administrateur"),

          el(
            "p",
            "Importation multiple des PDF, images et documents."
          ),

          el(
            "p",
            MAX_MB + " Mo maximum par fichier."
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
          search.value.toLocaleLowerCase("fr");

        const filtered = files.filter(file =>
          displayName(file.name)
            .toLocaleLowerCase("fr")
            .includes(query)
        );

        results.append(
          el(
            "p",
            filtered.length + " fichier(s) disponible(s)"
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
            "border:1px solid #ddd;border-radius:12px;padding:14px;margin:12px 0;overflow-wrap:anywhere;";

          card.append(
            el(
              "h3",
              (isImage(file.name) ? "🖼️ " : "📄 ") +
              displayName(file.name)
            )
          );

          const size = file.metadata?.size;

          if (typeof size === "number") {
            card.append(
              el(
                "p",
                "Taille : " +
                (size / 1024 / 1024).toFixed(2) +
                " Mo"
              )
            );
          }

          card.append(
            button("Consulter", () =>
              openFile(
                file,
                () => openSpace(mode, selected)
              )
            ),

            button("Télécharger", () =>
              downloadFile(file).catch(e => alert(e.message))
            )
          );

          if (
            isAdmin &&
            selected === "images-illustrations"
          ) {
            const destination = el("select");

            destination.append(
              el("option", "Choisir une catégorie")
            );

            destination.options[0].value = "";

            for (const [id, label] of formations) {
              const option = el("option", label);

              option.value = id;

              destination.append(option);
            }

            const move = button(
              "Reclasser",
              async () => {
                if (!destination.value) {
                  alert("Choisis une catégorie.");
                  return;
                }

                if (!confirm(
                  "Déplacer ce fichier vers la catégorie choisie ?"
                )) return;

                move.disabled = true;

                try {
                  await authorize(true);

                  const target =
                    destination.value + "/" +
                    crypto.randomUUID() + "-" +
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

            card.append(destination, move);
          }

          if (isAdmin) {
            card.append(
              button(
                "Supprimer du serveur",
                async () => {
                  if (!confirm(
                    "Supprimer définitivement ce document ?"
                  )) return;

                  try {
                    await authorize(true);

                    const { error } =
                      await storage().remove([
                        file.path
                      ]);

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

        if (token === generation) {
          render();
        }
      }

      search.oninput = render;

      await refresh();

    } catch (error) {
      if (token === generation) {
        area.replaceChildren(
          el("p", "Erreur : " + error.message),

          button(
            "Réessayer",
            () => openSpace(mode, selected)
          )
        );
      }
    }
  }

  function activate() {
    const modules =
      document.getElementById("modules");

    if (!modules) return;

    modules.addEventListener("click", event => {
      const card =
        event.target.closest(".module");

      if (!card) return;

      const name = card.querySelector("h3")
        ?.textContent.trim();

      if (
        name === "Formations" &&
        !bypassFormation
      ) {
        event.stopImmediatePropagation();

        openSpace("formation");

      } else if (name === "Bibliothèque") {
        event.stopImmediatePropagation();

        openSpace("bibliotheque");

      } else {
        generation++;

        clearViewer();
      }

    }, true);
  }

  activate();

  window.supabaseClient?.auth.onAuthStateChange(
    event => {
      if (event === "SIGNED_OUT") {
        generation++;

        clearViewer();

        const area =
          document.getElementById("spaceContent");

        if (area) {
          area.replaceChildren();
          area.hidden = true;
        }
      }
    }
  );

})();
