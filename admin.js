
(() => {
  let loading = false;
  let currentUser = null;
  let editingCourseId = null;
  let selectedCourseId = null;
  let editingLessonId = null;

  const client = () => window.supabaseClient;

  function status(message) {
    const el = document.getElementById("jambare-admin-status");
    if (el) el.textContent = message;
  }

  function make(tag, text, className) {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (className) el.className = className;
    return el;
  }

  async function initJambareAdmin(user) {
    if (loading) return;
    loading = true;

    try {
      const db = client();
      if (!db) throw new Error("Connexion Supabase introuvable.");

      if (!user) {
        const { data, error } = await db.auth.getUser();
        if (error) throw error;
        user = data.user;
      }

      if (!user) throw new Error("Aucun utilisateur connecté.");

      const { data: profile, error } = await db
        .from("profiles")
        .select("role, full_name")
        .eq("id", user.id)
        .maybeSingle();

      if (error) throw error;
      if (profile?.role !== "owner") {
        throw new Error("Accès réservé au propriétaire.");
      }

      currentUser = user;

      let panel = document.getElementById("jambare-admin");

      if (!panel) {
        panel = document.createElement("section");
        panel.id = "jambare-admin";
        const modules = document.getElementById("modules");

        if (modules) modules.after(panel);
        else document.body.appendChild(panel);
      }

      panel.innerHTML = `
        <div style="background:#14251b;color:white;padding:20px;margin:20px 0;border-radius:14px;">
          <h2>ESPACE PROPRIÉTAIRE JAMBARE</h2>
          <p id="jambare-owner-name"></p>
          <p id="jambare-admin-status">Chargement...</p>

          <hr>
          <h3>Gestion des militaires</h3>
          <button type="button" id="refresh-users">Actualiser les comptes</button>
          <div id="admin-users">Chargement...</div>

          <hr>
          <h3>Gestion des formations</h3>

          <form id="course-form" style="background:#fff;color:#222;padding:15px;border-radius:10px;">
            <h3 id="course-form-title">Ajouter une formation</h3>

            <label for="course-title">Titre de la formation *</label>
            <input id="course-title" type="text" required maxlength="200"
              placeholder="Ex. Règlement militaire"
              style="display:block;width:100%;padding:12px;margin:7px 0 14px;box-sizing:border-box;">

            <label for="course-description">Description</label>
            <textarea id="course-description" rows="4"
              placeholder="Présentez le contenu de la formation"
              style="display:block;width:100%;padding:12px;margin:7px 0 14px;box-sizing:border-box;"></textarea>

            <label for="course-category">Catégorie</label>
            <input id="course-category" type="text" maxlength="100"
              placeholder="Ex. Discipline, histoire, réglementation"
              style="display:block;width:100%;padding:12px;margin:7px 0 14px;box-sizing:border-box;">

            <label for="course-level">Niveau</label>
            <select id="course-level"
              style="display:block;width:100%;padding:12px;margin:7px 0 14px;box-sizing:border-box;">
              <option value="1">Niveau 1 - Débutant</option>
              <option value="2">Niveau 2 - Élémentaire</option>
              <option value="3">Niveau 3 - Intermédiaire</option>
              <option value="4">Niveau 4 - Avancé</option>
              <option value="5">Niveau 5 - Perfectionnement</option>
            </select>

            <label style="display:flex;gap:9px;align-items:center;margin:12px 0;">
              <input id="course-published" type="checkbox">
              Publier immédiatement cette formation
            </label>

            <button type="submit" id="save-course">Enregistrer la formation</button>
            <button type="button" id="cancel-course" hidden>Annuler la modification</button>
            <p id="course-message" role="status"></p>
          </form>

          <div style="display:flex;gap:10px;flex-wrap:wrap;margin:15px 0;">
            <button type="button" id="refresh-courses">Actualiser les formations</button>
          </div>

          <div id="admin-courses">Chargement des formations...</div>

          <hr>
          <div id="lesson-manager" hidden>
            <h3>Gestion des leçons</h3>
            <p id="lesson-course-name"></p>

            <form id="lesson-form" style="background:#fff;color:#222;padding:15px;border-radius:10px;">
              <h3 id="lesson-form-title">Ajouter une leçon</h3>

              <label for="lesson-title">Titre de la leçon *</label>
              <input id="lesson-title" type="text" required maxlength="200"
                placeholder="Titre de la leçon"
                style="display:block;width:100%;padding:12px;margin:7px 0 14px;box-sizing:border-box;">

              <label for="lesson-content">Contenu de la leçon *</label>
              <textarea id="lesson-content" rows="9" required
                placeholder="Écrivez ici le contenu pédagogique de la leçon..."
                style="display:block;width:100%;padding:12px;margin:7px 0 14px;box-sizing:border-box;"></textarea>

              <label for="lesson-position">Ordre d'affichage</label>
              <input id="lesson-position" type="number" min="1" step="1" value="1"
                style="display:block;width:100%;padding:12px;margin:7px 0 14px;box-sizing:border-box;">

              <label style="display:flex;gap:9px;align-items:center;margin:12px 0;">
                <input id="lesson-published" type="checkbox">
                Publier immédiatement cette leçon
              </label>

              <button type="submit" id="save-lesson">Enregistrer la leçon</button>
              <button type="button" id="cancel-lesson" hidden>Annuler la modification</button>
              <p id="lesson-message" role="status"></p>
            </form>

            <div style="margin:15px 0;">
              <button type="button" id="refresh-lessons">Actualiser les leçons</button>
              <button type="button" id="close-lessons">Fermer la gestion des leçons</button>
            </div>

            <div id="admin-lessons">Chargement des leçons...</div>
          </div>
        </div>
      `;

      document.getElementById("jambare-owner-name").textContent =
        "Propriétaire : " + (profile.full_name || "JAMBARE");

      document.getElementById("refresh-users").onclick = () =>
        loadUsers(db);

      document.getElementById("refresh-courses").onclick = () =>
        loadCourses(db);

      document.getElementById("course-form").onsubmit = event =>
        saveCourse(event, db);

      document.getElementById("cancel-course").onclick = resetCourseForm;

      document.getElementById("lesson-form").onsubmit = event =>
        saveLesson(event, db);

      document.getElementById("cancel-lesson").onclick = resetLessonForm;

      document.getElementById("refresh-lessons").onclick = () =>
        loadLessons(db);

      document.getElementById("close-lessons").onclick = closeLessonManager;

      await loadUsers(db);
      await loadCourses(db);

      status("Espace propriétaire chargé.");
    } catch (error) {
      console.error("JAMBARE ADMIN :", error);
      status("Erreur : " + error.message);
    } finally {
      loading = false;
    }
  }

  async function loadUsers(db) {
    const area = document.getElementById("admin-users");
    if (!area) return;

    area.textContent = "Chargement des comptes...";

    const { data, error } = await db
      .from("profiles")
      .select("id, full_name, nom_guerre, role, created_at")
      .order("created_at", { ascending: false });

    if (error) {
      area.textContent = "Erreur : " + error.message;
      return;
    }

    area.innerHTML = "";

    if (!data || data.length === 0) {
      area.textContent = "Aucun compte enregistré.";
      return;
    }

    data.forEach(user => {
      const card = make("div");
      card.style.cssText =
        "background:white;color:#222;padding:13px;margin:10px 0;border-radius:9px;";

      card.appendChild(make("strong", user.full_name || "Nom non renseigné"));
      card.appendChild(make("p",
        "Nom de guerre : " + (user.nom_guerre || "Non renseigné") +
        " | Rôle : " + user.role
      ));

      if (user.role !== "owner") {
        const select = document.createElement("select");
        select.style.cssText = "padding:9px;max-width:100%;";

        [
          ["pending", "En attente"],
          ["military", "Militaire autorisé"],
          ["trainer", "Formateur"],
          ["admin", "Administrateur"]
        ].forEach(([value, label]) => {
          const option = make("option", label);
          option.value = value;
          select.appendChild(option);
        });

        select.value = ["pending", "military", "trainer", "admin"]
          .includes(user.role) ? user.role : "pending";

        const button = make("button", "Enregistrer le rôle");
        button.type = "button";
        button.style.margin = "8px";

        button.onclick = async () => {
          button.disabled = true;

          const { error } = await db.rpc("set_jambare_role", {
            p_user_id: user.id,
            p_new_role: select.value
          });

          button.disabled = false;

          if (error) {
            alert("Modification impossible : " + error.message);
          } else {
            alert("Rôle mis à jour.");
            await loadUsers(db);
          }
        };

        card.append(select, button);
      }

      area.appendChild(card);
    });
  }

  async function loadCourses(db) {
    const area = document.getElementById("admin-courses");
    if (!area) return;

    area.textContent = "Chargement des formations...";

    const { data, error } = await db
      .from("courses")
      .select("id, title, description, category, level, is_published, created_at")
      .order("created_at", { ascending: false });

    if (error) {
      area.textContent = "Erreur : " + error.message;
      return;
    }

    area.innerHTML = "";

    if (!data || data.length === 0) {
      area.textContent = "Aucune formation enregistrée pour le moment.";
      return;
    }

    data.forEach(course => {
      const card = make("article");
      card.style.cssText =
        "background:white;color:#222;padding:15px;margin:12px 0;border-radius:10px;";

      card.appendChild(make("h3", course.title));
      card.appendChild(make("p", course.description || "Aucune description."));
      card.appendChild(make("p",
        "Catégorie : " + (course.category || "Non renseignée") +
        " | Niveau : " + course.level
      ));

      const publication = make("strong",
        course.is_published ? "Publié" : "Non publié"
      );
      publication.style.color = course.is_published ? "green" : "#9a5b00";
      card.appendChild(publication);

      const actions = make("div");
      actions.style.cssText =
        "display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;";

      const edit = make("button", "Modifier");
      edit.type = "button";
      edit.onclick = () => editCourse(course);

      const toggle = make("button",
        course.is_published ? "Dépublier" : "Publier"
      );
      toggle.type = "button";
      toggle.onclick = () => toggleCourse(db, course);

      const lessons = make("button", "Gérer les leçons");
      lessons.type = "button";
      lessons.onclick = () => openLessonManager(db, course);

      const remove = make("button", "Supprimer");
      remove.type = "button";
      remove.onclick = () => deleteCourse(db, course);

      actions.append(edit, toggle, lessons, remove);
      card.appendChild(actions);
      area.appendChild(card);
    });
  }

  async function saveCourse(event, db) {
    event.preventDefault();

    const message = document.getElementById("course-message");
    const button = document.getElementById("save-course");

    const title = document.getElementById("course-title").value.trim();
    const description = document.getElementById("course-description").value.trim();
    const category = document.getElementById("course-category").value.trim();
    const level = Number(document.getElementById("course-level").value);
    const is_published = document.getElementById("course-published").checked;

    if (!title) {
      message.textContent = "Le titre est obligatoire.";
      return;
    }

    const values = {
      title,
      description: description || null,
      category: category || null,
      level,
      is_published
    };

    button.disabled = true;
    message.textContent = "Enregistrement en cours...";

    try {
      let result;

      if (editingCourseId) {
        result = await db.from("courses")
          .update(values)
          .eq("id", editingCourseId);
      } else {
        result = await db.from("courses").insert(values);
      }

      if (result.error) throw result.error;

      message.textContent = "Formation enregistrée avec succès.";
      resetCourseForm();
      await loadCourses(db);
    } catch (error) {
      message.textContent = "Erreur : " + error.message;
    } finally {
      button.disabled = false;
    }
  }

  function editCourse(course) {
    editingCourseId = course.id;

    document.getElementById("course-title").value = course.title || "";
    document.getElementById("course-description").value = course.description || "";
    document.getElementById("course-category").value = course.category || "";
    document.getElementById("course-level").value = String(course.level || 1);
    document.getElementById("course-published").checked = !!course.is_published;

    document.getElementById("course-form-title").textContent =
      "Modifier la formation";

    document.getElementById("save-course").textContent =
      "Enregistrer les modifications";

    document.getElementById("cancel-course").hidden = false;

    document.getElementById("course-form").scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }

  function resetCourseForm() {
    editingCourseId = null;

    const form = document.getElementById("course-form");
    if (!form) return;

    form.reset();

    document.getElementById("course-form-title").textContent =
      "Ajouter une formation";

    document.getElementById("save-course").textContent =
      "Enregistrer la formation";

    document.getElementById("cancel-course").hidden = true;
    document.getElementById("course-message").textContent = "";
  }

  async function toggleCourse(db, course) {
    const action = course.is_published ? "dépublier" : "publier";

    if (!confirm("Confirmer : " + action + " « " + course.title + " » ?")) {
      return;
    }

    const { error } = await db.from("courses")
      .update({ is_published: !course.is_published })
      .eq("id", course.id);

    if (error) {
      alert("Modification impossible : " + error.message);
      return;
    }

    await loadCourses(db);
  }

  async function deleteCourse(db, course) {
    const confirmed = confirm(
      "Supprimer définitivement la formation « " +
      course.title +
      " » ? Cette action peut être irréversible."
    );

    if (!confirmed) return;

    const { error } = await db.from("courses")
      .delete()
      .eq("id", course.id);

    if (error) {
      alert("Suppression impossible : " + error.message);
      return;
    }

    if (editingCourseId === course.id) resetCourseForm();
    if (selectedCourseId === course.id) closeLessonManager();

    alert("Formation supprimée.");
    await loadCourses(db);
  }

  async function openLessonManager(db, course) {
    selectedCourseId = course.id;
    editingLessonId = null;

    const manager = document.getElementById("lesson-manager");
    manager.hidden = false;

    document.getElementById("lesson-course-name").textContent =
      "Formation sélectionnée : " + course.title;

    resetLessonForm();
    await loadLessons(db);

    manager.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }

  function closeLessonManager() {
    selectedCourseId = null;
    editingLessonId = null;

    const manager = document.getElementById("lesson-manager");
    if (manager) manager.hidden = true;

    const area = document.getElementById("admin-lessons");
    if (area) area.innerHTML = "";

    resetLessonForm();
  }

  async function loadLessons(db) {
    const area = document.getElementById("admin-lessons");
    if (!area || !selectedCourseId) return;

    area.textContent = "Chargement des leçons...";

    const { data, error } = await db
      .from("lessons")
      .select("id, course_id, title, content, position, is_published, created_at")
      .eq("course_id", selectedCourseId)
      .order("position", { ascending: true });

    if (error) {
      area.textContent = "Erreur de chargement des leçons : " + error.message;
      return;
    }

    area.innerHTML = "";

    if (!data || data.length === 0) {
      area.textContent = "Aucune leçon enregistrée pour cette formation.";
      return;
    }

    data.forEach(lesson => {
      const card = make("article");
      card.style.cssText =
        "background:white;color:#222;padding:15px;margin:12px 0;border-radius:10px;";

      card.appendChild(make("h4",
        lesson.position + ". " + lesson.title
      ));

      const preview = lesson.content || "";
      card.appendChild(make("p",
        preview.length > 250 ? preview.slice(0, 250) + "..." : preview
      ));

      const publication = make("strong",
        lesson.is_published ? "Publié" : "Non publié"
      );
      publication.style.color = lesson.is_published ? "green" : "#9a5b00";
      card.appendChild(publication);

      const actions = make("div");
      actions.style.cssText =
        "display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;";

      const edit = make("button", "Modifier");
      edit.type = "button";
      edit.onclick = () => editLesson(lesson);

      const toggle = make("button",
        lesson.is_published ? "Dépublier" : "Publier"
      );
      toggle.type = "button";
      toggle.onclick = () => toggleLesson(db, lesson);

      const remove = make("button", "Supprimer");
      remove.type = "button";
      remove.onclick = () => deleteLesson(db, lesson);

      actions.append(edit, toggle, remove);
      card.appendChild(actions);
      area.appendChild(card);
    });
  }

  async function saveLesson(event, db) {
    event.preventDefault();

    const message = document.getElementById("lesson-message");
    const button = document.getElementById("save-lesson");

    const title = document.getElementById("lesson-title").value.trim();
    const content = document.getElementById("lesson-content").value.trim();
    const position = Number(document.getElementById("lesson-position").value);
    const is_published = document.getElementById("lesson-published").checked;

    if (!selectedCourseId) {
      message.textContent = "Aucune formation sélectionnée.";
      return;
    }

    if (!title || !content) {
      message.textContent = "Le titre et le contenu sont obligatoires.";
      return;
    }

    if (!Number.isInteger(position) || position < 1) {
      message.textContent = "L'ordre doit être un nombre entier supérieur à zéro.";
      return;
    }

    const values = {
      course_id: selectedCourseId,
      title,
      content,
      position,
      is_published
    };

    button.disabled = true;
    message.textContent = "Enregistrement en cours...";

    try {
      let result;

      if (editingLessonId) {
        result = await db.from("lessons")
          .update(values)
          .eq("id", editingLessonId)
          .eq("course_id", selectedCourseId);
      } else {
        result = await db.from("lessons").insert(values);
      }

      if (result.error) throw result.error;

      message.textContent = "Leçon enregistrée avec succès.";
      resetLessonForm();
      await loadLessons(db);
    } catch (error) {
      message.textContent = "Erreur : " + error.message;
    } finally {
      button.disabled = false;
    }
  }

  function editLesson(lesson) {
    editingLessonId = lesson.id;

    document.getElementById("lesson-title").value = lesson.title || "";
    document.getElementById("lesson-content").value = lesson.content || "";
    document.getElementById("lesson-position").value = lesson.position || 1;
    document.getElementById("lesson-published").checked =
      !!lesson.is_published;

    document.getElementById("lesson-form-title").textContent =
      "Modifier la leçon";

    document.getElementById("save-lesson").textContent =
      "Enregistrer les modifications";

    document.getElementById("cancel-lesson").hidden = false;

    document.getElementById("lesson-form").scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }

  function resetLessonForm() {
    editingLessonId = null;

    const form = document.getElementById("lesson-form");
    if (!form) return;

    form.reset();

    document.getElementById("lesson-position").value = "1";

    document.getElementById("lesson-form-title").textContent =
      "Ajouter une leçon";

    document.getElementById("save-lesson").textContent =
      "Enregistrer la leçon";

    document.getElementById("cancel-lesson").hidden = true;
    document.getElementById("lesson-message").textContent = "";
  }

  async function toggleLesson(db, lesson) {
    const action = lesson.is_published ? "dépublier" : "publier";

    if (!confirm("Confirmer : " + action + " « " + lesson.title + " » ?")) {
      return;
    }

    const { error } = await db.from("lessons")
      .update({ is_published: !lesson.is_published })
      .eq("id", lesson.id)
      .eq("course_id", selectedCourseId);

    if (error) {
      alert("Modification impossible : " + error.message);
      return;
    }

    await loadLessons(db);
  }

  async function deleteLesson(db, lesson) {
    const confirmed = confirm(
      "Supprimer définitivement la leçon « " +
      lesson.title + " » ?"
    );

    if (!confirmed) return;

    const { error } = await db.from("lessons")
      .delete()
      .eq("id", lesson.id)
      .eq("course_id", selectedCourseId);

    if (error) {
      alert("Suppression impossible : " + error.message);
      return;
    }

    if (editingLessonId === lesson.id) resetLessonForm();

    alert("Leçon supprimée.");
    await loadLessons(db);
  }

  window.initJambareAdmin = initJambareAdmin;

  window.addEventListener("jambare:owner-ready", () => {
    initJambareAdmin(window.JAMBARE_AUTH_USER);
  });

  if (window.JAMBARE_AUTH_USER) {
    initJambareAdmin(window.JAMBARE_AUTH_USER);
  }
})();

/* JAMBARE - Tableau de bord financier */

(() => {
    let version = 0;

    const fields = [
        ["revenue_today", "Recettes du jour", true],
        ["revenue_month", "Recettes du mois", true],
        ["revenue_year", "Recettes annuelles", true],
        ["revenue_total", "Recettes totales", true],
        ["revenue_wave", "Recettes Wave", true],
        ["revenue_orange_money", "Recettes Orange Money", true],
        ["active_subscriptions", "Abonnements actifs", false],
        ["paid_transactions", "Paiements réussis", false],
        ["pending_transactions", "Paiements en attente", false],
        ["failed_transactions", "Paiements échoués", false],
        ["cancelled_transactions", "Paiements annulés", false],
        ["refunded_transactions", "Paiements remboursés", false]
    ];

    function installFinance() {
        const admin = document.getElementById("jambare-admin");
        const owner = document.getElementById("jambare-owner-name");

        if (!admin || !owner) return;
        if (document.getElementById("jambare-finance")) return;

        const section = document.createElement("section");

        section.id = "jambare-finance";

        section.style.cssText = `
            background:#10291f;
            color:white;
            border:1px solid #d4af37;
            border-radius:14px;
            padding:15px;
            margin:20px 0;
        `;

        section.innerHTML = `
            <h2 style="color:#d4af37;margin-top:0;">
                JAMBARE FINANCES
            </h2>

            <p>Espace privé du propriétaire</p>

            <button type="button" id="finance-refresh"
                style="background:#d4af37;color:#10291f;
                border:0;border-radius:9px;padding:13px;
                width:100%;font-weight:bold;">
                Afficher / actualiser les finances
            </button>

            <p id="finance-status" role="status">
                Tableau de bord financier AKD IA
            </p>

            <div id="finance-grid"
                style="display:grid;
                grid-template-columns:repeat(2,minmax(0,1fr));
                gap:10px;">
            </div>

            <p style="font-size:12px;color:#ccc;">
                Montants des paiements validés,
                hors frais et coûts de fonctionnement.
                Fuseau horaire : Africa/Dakar.
            </p>
        `;

        owner.insertAdjacentElement("afterend", section);

        section.querySelector("#finance-refresh").onclick =
            () => loadFinance(section);
    }

    async function loadFinance(section) {
        const db = window.supabaseClient;
        const button = section.querySelector("#finance-refresh");
        const status = section.querySelector("#finance-status");
        const grid = section.querySelector("#finance-grid");
        const requestVersion = ++version;

        button.disabled = true;
        grid.replaceChildren();
        status.textContent = "Chargement des finances...";

        try {
            if (!db) throw new Error("Connexion indisponible.");

            const { data, error } = await db.rpc(
                "akd_owner_finance"
            );

            if (requestVersion !== version ||
                !section.isConnected) return;

            if (error) throw error;
            if (!data) throw new Error("Données indisponibles.");

            fields.forEach(([key, label, money]) => {
                const card = document.createElement("div");

                card.style.cssText = `
                    background:#203c2c;
                    border-radius:10px;
                    padding:12px;
                    overflow-wrap:anywhere;
                `;

                if (key === "revenue_wave") {
                    card.style.background = "#163d52";
                }

                if (key === "revenue_orange_money") {
                    card.style.background = "#60371b";
                }

                const title = document.createElement("div");
                title.textContent = label;
                title.style.fontSize = "13px";

                const value = document.createElement("strong");

                value.style.cssText = `
                    display:block;
                    color:#d4af37;
                    font-size:21px;
                    margin-top:9px;
                `;

                const number = Number(data[key]);

                value.textContent =
                    data[key] != null && Number.isFinite(number)
                    ? number.toLocaleString("fr-FR") +
                      (money ? " FCFA" : "")
                    : "Indisponible";

                card.append(title, value);
                grid.appendChild(card);
            });

            status.textContent = "Finances actualisées.";

        } catch (error) {
            if (requestVersion !== version) return;

            grid.replaceChildren();

            status.textContent =
                "Accès refusé ou finances indisponibles.";

            console.error("JAMBARE FINANCES :", error);

        } finally {
            if (requestVersion === version) {
                button.disabled = false;
            }
        }
    }

    function startFinance() {
        const observer = new MutationObserver(installFinance);

        observer.observe(document.body, {
            childList: true,
            subtree: true
        });

        installFinance();

        const db = window.supabaseClient;

        if (db) {
            db.auth.onAuthStateChange(() => {
                version++;

                const grid = document.getElementById("finance-grid");
                const status = document.getElementById("finance-status");
                const button = document.getElementById("finance-refresh");

                if (grid) grid.replaceChildren();
                if (status) status.textContent = "Actualisation nécessaire.";
                if (button) button.disabled = false;
            });
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", startFinance);
    } else {
        startFinance();
    }
})();


/* JAMBARE - Historique des transactions */

(() => {
    const pageSize = 50;
    let offset = 0;
    let version = 0;

    function installHistory() {
        const finance = document.getElementById("jambare-finance");

        if (!finance) return;
        if (document.getElementById("finance-history")) return;

        const section = document.createElement("section");

        section.id = "finance-history";

        section.style.cssText = `
            background:#10291f;
            color:white;
            border:1px solid #d4af37;
            border-radius:14px;
            padding:15px;
            margin:20px 0;
        `;

        section.innerHTML = `
            <h2 style="color:#d4af37;">
                HISTORIQUE DES TRANSACTIONS
            </h2>

            <label>Statut du paiement</label>

            <select id="transaction-status"
                style="width:100%;padding:12px;margin:8px 0;">
                <option value="">Tous les statuts</option>
                <option value="paid">Réussi</option>
                <option value="pending">En attente</option>
                <option value="failed">Échoué</option>
                <option value="cancelled">Annulé</option>
                <option value="refunded">Remboursé</option>
            </select>

            <label>Moyen de paiement</label>

            <select id="transaction-method"
                style="width:100%;padding:12px;margin:8px 0;">
                <option value="">Tous les moyens</option>
                <option value="wave">Wave</option>
                <option value="orange_money">Orange Money</option>
                <option value="free_money">Free Money</option>
                <option value="card">Carte bancaire</option>
            </select>

            <button type="button" id="transaction-refresh"
                style="background:#d4af37;color:#10291f;
                border:0;border-radius:9px;padding:13px;
                width:100%;font-weight:bold;">
                Afficher les transactions
            </button>

            <p id="transaction-message" role="status">
                Historique financier privé
            </p>

            <div id="transaction-list"></div>

            <div style="display:flex;gap:10px;
                justify-content:space-between;margin-top:15px;">

                <button type="button" id="transaction-prev" disabled>
                    Précédent
                </button>

                <button type="button" id="transaction-next" disabled>
                    Suivant
                </button>

            </div>

            <p style="font-size:12px;color:#ccc;">
                Accès réservé au propriétaire.
                Consultation uniquement.
            </p>
        `;

        finance.insertAdjacentElement("afterend", section);

        const $ = id => section.querySelector("#" + id);

        $("transaction-refresh").onclick = () => {
            offset = 0;
            loadHistory(section);
        };

        $("transaction-prev").onclick = () => {
            offset = Math.max(0, offset - pageSize);
            loadHistory(section);
        };

        $("transaction-next").onclick = () => {
            offset += pageSize;
            loadHistory(section);
        };

        ["transaction-status", "transaction-method"]
            .forEach(id => {
                $(id).onchange = () => {
                    offset = 0;
                    loadHistory(section);
                };
            });
    }

    function formatDate(value) {
        if (!value) return "Non renseignée";

        return new Date(value).toLocaleString("fr-FR", {
            timeZone: "Africa/Dakar"
        });
    }

    async function loadHistory(section) {
        const $ = id => section.querySelector("#" + id);
        const list = $("transaction-list");
        const message = $("transaction-message");
        const requestVersion = ++version;

        list.replaceChildren();

        message.textContent = "Chargement...";
        $("transaction-refresh").disabled = true;
        $("transaction-prev").disabled = true;
        $("transaction-next").disabled = true;

        try {
            const db = window.supabaseClient;

            if (!db) throw new Error("Connexion indisponible.");

            const { data, error } = await db.rpc(
                "akd_owner_transactions",
                {
                    p_status: $("transaction-status").value || null,
                    p_method: $("transaction-method").value || null,
                    p_limit: pageSize,
                    p_offset: offset
                }
            );

            if (requestVersion !== version ||
                !section.isConnected) return;

            if (error) throw error;

            if (!data || !Array.isArray(data.transactions)) {
                throw new Error("Données indisponibles.");
            }

            const transactions = data.transactions;
            const total = Number(data.total || 0);

            message.textContent = total + " transaction(s)";

            if (!transactions.length) {
                const empty = document.createElement("p");
                empty.textContent = "Aucune transaction trouvée.";
                empty.style.textAlign = "center";
                empty.style.padding = "25px";
                list.appendChild(empty);
            }

            const statuses = {
                paid: "Réussi",
                pending: "En attente",
                failed: "Échoué",
                cancelled: "Annulé",
                refunded: "Remboursé"
            };

            const methods = {
                wave: "Wave",
                orange_money: "Orange Money",
                free_money: "Free Money",
                card: "Carte bancaire"
            };

            transactions.forEach(item => {
                const card = document.createElement("article");

                card.style.cssText = `
                    background:#203c2c;
                    padding:15px;
                    margin:12px 0;
                    border-radius:10px;
                    overflow-wrap:anywhere;
                `;

                const amount = document.createElement("h2");

                amount.style.color = "#d4af37";

                amount.textContent =
                    Number(item.amount_fcfa)
                    .toLocaleString("fr-FR") + " FCFA";

                card.appendChild(amount);

                const rows = [
                    ["Abonné", item.full_name],
                    ["Nom de guerre", item.nom_guerre],
                    ["Offre", item.plan_name],
                    ["Paiement", methods[item.payment_method]],
                    ["Statut", statuses[item.status]],
                    ["Crédits achetés", item.questions_purchased],
                    ["Durée (heures)", item.duration_hours],
                    ["Création", formatDate(item.created_at)],
                    ["Paiement effectué", formatDate(item.paid_at)],
                    ["Référence", item.provider_reference],
                    ["Identifiant", item.id]
                ];

                rows.forEach(([label, value]) => {
                    const line = document.createElement("p");

                    line.style.cssText =
                        "font-size:14px;margin:7px 0;";

                    line.textContent =
                        label + " : " +
                        (value ?? "Non renseigné");

                    card.appendChild(line);
                });

                list.appendChild(card);
            });

            $("transaction-prev").disabled = offset === 0;

            $("transaction-next").disabled =
                offset + pageSize >= total;

        } catch (error) {
            if (requestVersion !== version) return;

            list.replaceChildren();

            message.textContent =
                "Accès refusé ou historique indisponible.";

            console.error("JAMBARE TRANSACTIONS :", error);

        } finally {
            if (requestVersion === version) {
                $("transaction-refresh").disabled = false;
            }
        }
    }

    function startHistory() {
        const observer = new MutationObserver(installHistory);

        observer.observe(document.body, {
            childList: true,
            subtree: true
        });

        installHistory();

        const db = window.supabaseClient;

        if (db) {
            db.auth.onAuthStateChange(() => {
                version++;
                offset = 0;

                const section =
                    document.getElementById("finance-history");

                if (!section) return;

                section.querySelector("#transaction-list")
                    .replaceChildren();

                section.querySelector("#transaction-message")
                    .textContent = "Actualisation nécessaire.";

                section.querySelector("#transaction-prev")
                    .disabled = true;

                section.querySelector("#transaction-next")
                    .disabled = true;

                section.querySelector("#transaction-refresh")
                    .disabled = false;
            });
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded", startHistory
        );
    } else {
        startHistory();
    }
})();

/* JAMBARE - Gestion des abonnes AKD IA */

(() => {
    const pageSize = 50;
    let offset = 0;
    let version = 0;

    const stats = [
        ["total_subscribers", "Abonnés distincts"],
        ["total_subscriptions", "Total des abonnements"],
        ["active", "Abonnements actifs"],
        ["expired", "Abonnements expirés"],
        ["exhausted", "Crédits épuisés"],
        ["cancelled", "Abonnements annulés"],
        ["pending", "Abonnements en attente"],
        ["scheduled", "Abonnements programmés"],
        ["questions_remaining", "Crédits disponibles"]
    ];

    const statuses = {
        active: "Actif",
        expired: "Expiré",
        exhausted: "Crédits épuisés",
        cancelled: "Annulé",
        pending: "En attente",
        scheduled: "Programmé"
    };

    function installSubscribers() {
        const history = document.getElementById(
            "finance-history"
        );

        if (!history) return;

        if (document.getElementById(
            "finance-subscribers"
        )) return;

        const section = document.createElement("section");

        section.id = "finance-subscribers";

        section.style.cssText = `
            background:#10291f;
            color:white;
            border:1px solid #d4af37;
            border-radius:14px;
            padding:15px;
            margin:20px 0;
        `;

        section.innerHTML = `
            <h2 style="color:#d4af37;">
                GESTION DES ABONNÉS
            </h2>

            <p>Abonnements et pass AKD IA</p>

            <div id="subscriber-stats"
                style="display:grid;
                grid-template-columns:repeat(2,minmax(0,1fr));
                gap:10px;margin-bottom:20px;">
            </div>

            <label for="subscriber-status">
                Statut de l'abonnement
            </label>

            <select id="subscriber-status"
                style="width:100%;padding:12px;margin:10px 0;">
                <option value="">Tous les abonnements</option>
                <option value="active">Actifs</option>
                <option value="expired">Expirés</option>
                <option value="exhausted">Crédits épuisés</option>
                <option value="cancelled">Annulés</option>
                <option value="pending">En attente</option>
                <option value="scheduled">Programmés</option>
            </select>

            <button type="button" id="subscriber-refresh"
                style="background:#d4af37;color:#10291f;
                border:0;border-radius:9px;padding:13px;
                width:100%;font-weight:bold;">
                Afficher / actualiser les abonnés
            </button>

            <p id="subscriber-message" role="status">
                Gestion privée des abonnements
            </p>

            <div id="subscriber-list"></div>

            <div style="display:flex;gap:10px;
                justify-content:space-between;margin-top:15px;">

                <button type="button"
                    id="subscriber-prev" disabled>
                    Précédent
                </button>

                <button type="button"
                    id="subscriber-next" disabled>
                    Suivant
                </button>

            </div>

            <p style="font-size:12px;color:#ccc;">
                Accès réservé au propriétaire.
                Consultation uniquement.
            </p>
        `;

        history.insertAdjacentElement("afterend", section);

        const $ = id => section.querySelector("#" + id);

        $("subscriber-refresh").onclick = () => {
            offset = 0;
            loadSubscribers(section);
        };

        $("subscriber-status").onchange = () => {
            offset = 0;
            loadSubscribers(section);
        };

        $("subscriber-prev").onclick = () => {
            offset = Math.max(0, offset - pageSize);
            loadSubscribers(section);
        };

        $("subscriber-next").onclick = () => {
            offset += pageSize;
            loadSubscribers(section);
        };
    }

    function formatDate(value) {
        if (!value) return "Non renseignée";

        return new Date(value).toLocaleString("fr-FR", {
            timeZone: "Africa/Dakar"
        });
    }

    function formatNumber(value) {
        if (value == null) return "Indisponible";

        const number = Number(value);

        return Number.isFinite(number)
            ? number.toLocaleString("fr-FR")
            : "Indisponible";
    }

    async function loadSubscribers(section) {
        const $ = id => section.querySelector("#" + id);

        const list = $("subscriber-list");
        const summary = $("subscriber-stats");
        const message = $("subscriber-message");

        const requestVersion = ++version;

        list.replaceChildren();
        summary.replaceChildren();

        message.textContent = "Chargement...";

        $("subscriber-refresh").disabled = true;
        $("subscriber-prev").disabled = true;
        $("subscriber-next").disabled = true;

        try {
            const db = window.supabaseClient;

            if (!db) {
                throw new Error("Connexion indisponible.");
            }

            const { data, error } = await db.rpc(
                "akd_owner_subscribers",
                {
                    p_status:
                        $("subscriber-status").value || null,
                    p_limit: pageSize,
                    p_offset: offset
                }
            );

            if (requestVersion !== version ||
                !section.isConnected) return;

            if (error) throw error;

            if (!data || !data.statistics ||
                !Array.isArray(data.subscribers)) {
                throw new Error("Données indisponibles.");
            }

            stats.forEach(([key, label]) => {
                const card = document.createElement("div");

                card.style.cssText = `
                    background:#203c2c;
                    border-radius:10px;
                    padding:12px;
                    overflow-wrap:anywhere;
                `;

                const title = document.createElement("div");
                title.textContent = label;
                title.style.fontSize = "13px";

                const value = document.createElement("strong");

                value.style.cssText = `
                    display:block;
                    color:#d4af37;
                    font-size:23px;
                    margin-top:8px;
                `;

                value.textContent =
                    formatNumber(data.statistics[key]);

                card.append(title, value);
                summary.appendChild(card);
            });

            const total = Number(data.total || 0);

            message.textContent =
                total + " abonnement(s) trouvé(s)";

            if (!data.subscribers.length) {
                const empty = document.createElement("p");

                empty.textContent =
                    "Aucun abonnement trouvé.";

                empty.style.cssText =
                    "text-align:center;padding:25px;";

                list.appendChild(empty);
            }

            data.subscribers.forEach(item => {
                const card = document.createElement("article");

                card.style.cssText = `
                    background:#203c2c;
                    padding:15px;
                    margin:12px 0;
                    border-radius:10px;
                    overflow-wrap:anywhere;
                `;

                const name = document.createElement("h3");

                name.textContent =
                    item.full_name || "Abonné non renseigné";

                name.style.color = "#d4af37";

                card.appendChild(name);

                const rows = [
                    ["Nom de guerre", item.nom_guerre],
                    ["Offre", item.plan_name],
                    ["Statut", statuses[item.status] || item.status],
                    ["Montant payé",
                        formatNumber(item.price_paid_fcfa) + " FCFA"],
                    ["Questions achetées", item.questions_total],
                    ["Questions utilisées", item.questions_used],
                    ["Questions restantes", item.questions_remaining],
                    ["Questions disponibles", item.available_questions],
                    ["Début", formatDate(item.starts_at)],
                    ["Expiration", formatDate(item.expires_at)],
                    ["Souscription", formatDate(item.created_at)]
                ];

                rows.forEach(([label, value]) => {
                    const line = document.createElement("p");

                    line.style.cssText =
                        "font-size:14px;margin:7px 0;";

                    line.textContent =
                        label + " : " +
                        (value ?? "Non renseigné");

                    card.appendChild(line);
                });

                const totalQuestions =
                    Number(item.questions_total);

                const usedQuestions =
                    Number(item.questions_used);

                const percentage = totalQuestions > 0
                    ? Math.min(100, Math.max(
                        0, usedQuestions / totalQuestions * 100
                    ))
                    : 0;

                const progress = document.createElement("div");

                progress.style.cssText = `
                    height:9px;
                    background:#10291f;
                    border-radius:10px;
                    margin-top:12px;
                    overflow:hidden;
                `;

                const fill = document.createElement("div");

                fill.style.cssText = `
                    height:100%;
                    background:#d4af37;
                    width:${percentage}%;
                `;

                progress.appendChild(fill);
                card.appendChild(progress);
                list.appendChild(card);
            });

            $("subscriber-prev").disabled = offset === 0;

            $("subscriber-next").disabled =
                offset + pageSize >= total;

        } catch (error) {
            if (requestVersion !== version) return;

            list.replaceChildren();
            summary.replaceChildren();

            message.textContent =
                "Accès refusé ou abonnements indisponibles.";

            console.error("JAMBARE ABONNES :", error);

        } finally {
            if (requestVersion === version) {
                $("subscriber-refresh").disabled = false;
            }
        }
    }

    function startSubscribers() {
        const observer =
            new MutationObserver(installSubscribers);

        observer.observe(document.body, {
            childList: true,
            subtree: true
        });

        installSubscribers();

        const db = window.supabaseClient;

        if (db) {
            db.auth.onAuthStateChange(() => {
                version++;
                offset = 0;

                const section = document.getElementById(
                    "finance-subscribers"
                );

                if (!section) return;

                const $ = id =>
                    section.querySelector("#" + id);

                $("subscriber-list").replaceChildren();
                $("subscriber-stats").replaceChildren();

                $("subscriber-message").textContent =
                    "Actualisation nécessaire.";

                $("subscriber-prev").disabled = true;
                $("subscriber-next").disabled = true;
                $("subscriber-refresh").disabled = false;
            });
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded", startSubscribers
        );
    } else {
        startSubscribers();
    }
})();

/* JAMBARE - Gestion des offres AKD IA */

(() => {
    let version = 0;

    function installPlans() {
        const subscribers = document.getElementById(
            "finance-subscribers"
        );

        if (!subscribers) return;
        if (document.getElementById("finance-plans")) return;

        const section = document.createElement("section");

        section.id = "finance-plans";

        section.style.cssText = `
            background:#10291f;
            color:white;
            border:1px solid #d4af37;
            border-radius:14px;
            padding:15px;
            margin:20px 0;
        `;

        section.innerHTML = `
            <h2 style="color:#d4af37;">
                GESTION DES OFFRES AKD IA
            </h2>

            <p>Gestion des tarifs, crédits et durées.</p>

            <button type="button" id="plans-refresh"
                style="background:#d4af37;color:#10291f;
                border:0;border-radius:9px;padding:13px;
                width:100%;font-weight:bold;">
                Afficher / actualiser les offres
            </button>

            <p id="plans-message" role="status">
                Gestion privée des offres
            </p>

            <div id="plans-list"></div>

            <p style="font-size:12px;color:#ccc;">
                Seules les offres inactives sont modifiables.
                Les paiements restent en préparation.
            </p>
        `;

        subscribers.insertAdjacentElement(
            "afterend", section
        );

        section.querySelector("#plans-refresh").onclick =
            () => loadPlans(section);
    }

    function makeInput(form, label, value, type, min, max) {
        const title = document.createElement("label");

        title.textContent = label;

        const input = document.createElement("input");

        input.type = type;
        input.value = value ?? "";
        input.required = true;

        if (type === "number") {
            input.min = min;
            input.max = max;
            input.step = "1";
        } else {
            input.maxLength = 100;
        }

        input.style.cssText = `
            display:block;
            width:100%;
            box-sizing:border-box;
            padding:12px;
            margin:7px 0 15px;
            border-radius:7px;
            background:white;
            color:#222;
        `;

        title.appendChild(input);
        form.appendChild(title);

        return input;
    }

    function renderPlan(section, plan) {
        const card = document.createElement("article");

        card.style.cssText = `
            background:#203c2c;
            border-radius:12px;
            padding:15px;
            margin:15px 0;
        `;

        const heading = document.createElement("h3");

        heading.textContent = plan.name;
        heading.style.color = "#d4af37";

        const state = document.createElement("p");

        state.textContent = plan.is_active
            ? "Statut : ACTIVE"
            : "Statut : INACTIVE";

        state.style.color = plan.is_active
            ? "#8de5a1"
            : "#d4af37";

        card.append(heading, state);

        const form = document.createElement("form");

        const name = makeInput(
            form, "Nom de l'offre",
            plan.name, "text"
        );

        const price = makeInput(
            form, "Tarif en FCFA",
            plan.price_fcfa, "number", 1, 1000000
        );

        const questions = makeInput(
            form, "Nombre de questions",
            plan.question_limit, "number", 1, 100000
        );

        const duration = makeInput(
            form, "Durée en heures",
            plan.duration_hours, "number", 1, 8760
        );

        const preview = document.createElement("p");

        preview.style.cssText = `
            background:#10291f;
            padding:12px;
            border-radius:8px;
            color:#d4af37;
        `;

        function updatePreview() {
            const p = Number(price.value);
            const q = Number(questions.value);
            const h = Number(duration.value);

            preview.textContent =
                q > 0 && p > 0 && h > 0
                ? p.toLocaleString("fr-FR") +
                  " FCFA | " + q + " questions | " +
                  h + " heures | " +
                  (p / q).toFixed(2) +
                  " FCFA par question"
                : "Valeurs invalides";
        }

        [price, questions, duration].forEach(input => {
            input.addEventListener("input", updatePreview);
        });

        updatePreview();

        const save = document.createElement("button");

        save.type = "submit";

        save.textContent = "Enregistrer les modifications";

        save.style.cssText = `
            background:#d4af37;
            color:#10291f;
            border:0;
            border-radius:9px;
            padding:13px;
            width:100%;
            font-weight:bold;
        `;

        const message = document.createElement("p");

        message.setAttribute("role", "status");

        form.append(preview, save, message);

        if (plan.is_active) {
            [name, price, questions, duration, save]
                .forEach(el => el.disabled = true);

            message.textContent =
                "Cette offre active est protégée.";
        }

        form.onsubmit = async event => {
            event.preventDefault();

            if (plan.is_active || save.disabled) return;
            if (!form.reportValidity()) return;

            if (!name.value.trim()) {
                message.textContent = "Nom obligatoire.";
                return;
            }

            if (!confirm(
                "Confirmer la modification de cette offre ?"
            )) return;

            const requestVersion = version;

            save.disabled = true;

            message.textContent = "Enregistrement...";

            try {
                const db = window.supabaseClient;

                if (!db) {
                    throw new Error("Connexion indisponible.");
                }

                const { data, error } = await db.rpc(
                    "akd_owner_update_plan",
                    {
                        p_plan_id: plan.id,
                        p_name: name.value.trim(),
                        p_price_fcfa: Number(price.value),
                        p_question_limit: Number(questions.value),
                        p_duration_hours: Number(duration.value)
                    }
                );

                if (requestVersion !== version ||
                    !card.isConnected) return;

                if (error) throw error;

                if (!data || data.success !== true) {
                    throw new Error("Modification non confirmée.");
                }

                heading.textContent = data.plan.name;

                name.value = data.plan.name;
                price.value = data.plan.price_fcfa;
                questions.value = data.plan.question_limit;
                duration.value = data.plan.duration_hours;

                updatePreview();

                message.textContent =
                    "Offre enregistrée avec succès.";

                message.style.color = "#8de5a1";

            } catch (error) {
                if (requestVersion !== version ||
                    !card.isConnected) return;

                message.textContent =
                    "Modification impossible.";

                message.style.color = "#ffb4b4";

                console.error("JAMBARE OFFRES :", error);

            } finally {
                if (requestVersion === version &&
                    card.isConnected) {
                    save.disabled = false;
                }
            }
        };

        card.appendChild(form);

        section.querySelector("#plans-list")
            .appendChild(card);
    }

    async function loadPlans(section) {
        const list = section.querySelector("#plans-list");
        const message = section.querySelector("#plans-message");
        const button = section.querySelector("#plans-refresh");

        const requestVersion = ++version;

        list.replaceChildren();
        button.disabled = true;

        message.textContent = "Chargement des offres...";

        try {
            const db = window.supabaseClient;

            if (!db) {
                throw new Error("Connexion indisponible.");
            }

            const { data, error } = await db.rpc(
                "akd_owner_plans"
            );

            if (requestVersion !== version ||
                !section.isConnected) return;

            if (error) throw error;

            if (!Array.isArray(data)) {
                throw new Error("Données indisponibles.");
            }

            message.textContent =
                data.length + " offre(s) enregistrée(s)";

            data.forEach(plan => renderPlan(section, plan));

        } catch (error) {
            if (requestVersion !== version) return;

            list.replaceChildren();

            message.textContent =
                "Accès refusé ou offres indisponibles.";

            console.error("JAMBARE OFFRES :", error);

        } finally {
            if (requestVersion === version) {
                button.disabled = false;
            }
        }
    }

    function startPlans() {
        const observer = new MutationObserver(installPlans);

        observer.observe(document.body, {
            childList: true,
            subtree: true
        });

        installPlans();

        const db = window.supabaseClient;

        if (db) {
            db.auth.onAuthStateChange(() => {
                version++;

                const section = document.getElementById(
                    "finance-plans"
                );

                if (!section) return;

                section.querySelector("#plans-list")
                    .replaceChildren();

                section.querySelector("#plans-message")
                    .textContent = "Actualisation nécessaire.";

                section.querySelector("#plans-refresh")
                    .disabled = false;
            });
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded", startPlans
        );
    } else {
        startPlans();
    }
})();




/* JAMBARE - Consommation et budgets AKD IA */
(() => {
  let version = 0, snapshot = null, bound = null;
  const id = 'finance-api-costs';
  const fmt = (v, money = false) => v == null || !Number.isFinite(Number(v))
    ? 'Indisponible' : Number(v).toLocaleString('fr-FR', {maximumFractionDigits: 6}) + (money ? ' FCFA' : '');
  function clear() {
    version++; snapshot = null;
    const s = document.getElementById(id);
    if (!s) return;
    s.querySelector('.cost-data').replaceChildren();
    s.querySelector('.cost-status').textContent = 'Actualisation nécessaire.';
    s.querySelector('.cost-refresh').disabled = false;
  }
  function render(s) {
    const area = s.querySelector('.cost-data');
    area.replaceChildren();
    if (!snapshot) return;
    const {statistics: stats, settings: cfg} = snapshot;
    const p = stats[s.querySelector('.cost-period').value];
    const el = (tag, text, parent, css = '') => {
      const n = document.createElement(tag); n.textContent = text; n.style.cssText = css; parent.appendChild(n); return n;
    };
    const grid = el('div', '', area, 'display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px');
    const fields = [
      ['Recettes validées','revenue_fcfa',true], ['Dépenses IA estimées','estimated_cost_fcfa',true],
      ['Marge estimée après réservations','estimated_margin_fcfa',true], ['Réservations non soldées','outstanding_reserve_fcfa',true],
      ['Tokens connus','total_tokens'], ['Requêtes','requests'], ['Réussies','successful'], ['Refusées','rejected'],
      ['Erreurs / délais','errors'], ['En attente','pending'], ['Tokens inconnus (requêtes)','unknown_tokens'],
      ['Tokens entrée','input_tokens'], ['Tokens sortie','output_tokens'], ['Tokens raisonnement','thinking_tokens']
    ];
    fields.forEach(([label,key,money]) => {
      const card = el('div','',grid,'background:#203c2c;padding:12px;border-radius:10px;overflow-wrap:anywhere');
      el('div',label,card,'font-size:13px'); el('strong',fmt(p[key],money),card,'display:block;color:#d4af37;font-size:20px;margin-top:8px');
    });
    el('h3','Plafonds et alertes',area,'color:#d4af37');
    const threshold = Number(cfg.alert_threshold);
    function bar(label, used, limit, money) {
      const valid = used != null && limit != null && Number.isFinite(Number(used)) && Number.isFinite(Number(limit)) && Number(limit)>0;
      const ratio = valid ? Number(used)/Number(limit)*100 : null;
      el('p',label+' : '+fmt(used,money)+' / '+fmt(limit,money),area,'margin-bottom:5px');
      const track = el('div','',area,'height:10px;background:#385448;border-radius:8px;overflow:hidden');
      if (valid) {
        el('div','',track,'height:100%;width:'+Math.max(0,Math.min(100,ratio))+'%;background:'+(ratio>=100?'#f87171':ratio>=threshold?'#fbbf24':'#8de5a1'));
        if (ratio>=threshold) el('p',ratio>=100?'Plafond atteint ou dépassé.':'Seuil d’alerte atteint.',area,'color:#fbbf24');
      } else el('p','Pourcentage indisponible.',area);
    }
    bar('Budget du jour',stats.today.budget_used_fcfa,cfg.daily_budget_fcfa,true);
    bar('Budget du mois',stats.month.budget_used_fcfa,cfg.monthly_budget_fcfa,true);
    bar('Requêtes du jour',stats.today.requests,cfg.daily_request_limit,false);
    el('p','Mode configuré : '+(cfg.billing_mode==='free'?'Gratuit':cfg.billing_mode==='paid'?'Payant':'Inconnu'),area);
    el('p','Blocage automatique : '+(cfg.auto_block===true?'Activé':cfg.auto_block===false?'Désactivé':'Inconnu')+' | Seuil : '+fmt(cfg.alert_threshold)+' %',area);
    const form = el('form','',area,'border-top:1px solid #d4af37;margin-top:20px;padding-top:12px');
    el('h3','Configuration financière',form,'color:#d4af37');
    function field(label,value,min,max,step) {
      const l=el('label',label,form,'display:block;margin:12px 0');
      const i=el('input','',l,'display:block;width:100%;box-sizing:border-box;padding:10px;color:#111;background:white');
      i.type='number'; i.required=true; i.min=min; i.max=max; i.step=step; i.value=value; return i;
    }
    const requests=field('Requêtes par jour',cfg.daily_request_limit,1,400,1);
    const daily=field('Budget quotidien (FCFA)',cfg.daily_budget_fcfa,0,1000000,0.01);
    const monthly=field('Budget mensuel (FCFA)',cfg.monthly_budget_fcfa,0,10000000,0.01);
    const alert=field('Seuil d’alerte (%)',cfg.alert_threshold,50,100,1);
    el('p','Blocage automatique obligatoire. Mode de facturation non modifiable ici.',form);
    const save=el('button','Enregistrer les paramètres',form,'background:#d4af37;color:#10291f;border:0;border-radius:9px;padding:13px;width:100%;font-weight:bold');
    save.type='submit';
    const message=el('p','',form); message.setAttribute('role','status');
    form.onsubmit=async (event)=>{
      event.preventDefault();
      if (!form.reportValidity() || save.disabled || !snapshot) return;
      const values={p_daily_request_limit:Number(requests.value),p_daily_budget_fcfa:Number(daily.value),p_monthly_budget_fcfa:Number(monthly.value),p_alert_threshold:Number(alert.value),p_auto_block:true};
      if(values.p_monthly_budget_fcfa<values.p_daily_budget_fcfa){message.textContent='Le budget mensuel doit être supérieur ou égal au budget quotidien.';return;}
      if(!window.confirm('Enregistrer ces nouveaux plafonds ?')) return;
      const v=version; save.disabled=true; message.textContent='Enregistrement…';
      try {
        const {data,error}=await window.supabaseClient.rpc('akd_owner_update_cost_settings',values);
        if(v!==version || !form.isConnected) return;
        if(error || !data?.success) throw Error('Enregistrement refusé');
        await load(s);
        if(s.isConnected && version===v+1 && snapshot) s.querySelector('.cost-status').textContent='Paramètres enregistrés et consommation actualisée.';
      } catch(e){if(v===version && form.isConnected) message.textContent='Enregistrement non confirmé. Actualisez avant de réessayer.';}
      finally {if(v===version && form.isConnected) save.disabled=false;}
    };
    el('p','Estimations internes, non rapprochées de la facture Google. Marge hors commissions, taxes et autres frais. Les tokens inconnus ne sont pas inclus dans les totaux connus. Alertes visuelles lors de l’actualisation uniquement. Fuseau Africa/Dakar.',area,'font-size:12px;color:#ddd');
  }
  async function load(s) {
    const db = window.supabaseClient;
    const v = ++version; snapshot = null;
    const button = s.querySelector('.cost-refresh'), status = s.querySelector('.cost-status');
    s.querySelector('.cost-data').replaceChildren(); button.disabled = true; status.textContent = 'Chargement…';
    try {
      if (!db) throw Error('Connexion indisponible');
      const {data,error} = await db.rpc('akd_owner_cost_dashboard');
      if (v!==version || !s.isConnected) return;
      if (error || !data?.success || !data.settings || !['today','month','year','total'].every(k=>data.statistics?.[k])) throw Error('Données indisponibles');
      snapshot = data; render(s); status.textContent = 'Consommation actualisée.';
    } catch(e) {
      if(v!==version || !s.isConnected) return;
      snapshot=null; s.querySelector('.cost-data').replaceChildren(); status.textContent='Accès refusé ou statistiques indisponibles.';
    } finally { if(v===version && s.isConnected) button.disabled=false; }
  }
  function install() {
    const db = window.supabaseClient;
    if (db && db!==bound) { bound=db; db.auth.onAuthStateChange(clear); }
    const finance = document.getElementById('jambare-finance');
    if (!finance || document.getElementById(id)) return;
    snapshot=null; version++;
    const s=document.createElement('section'); s.id=id;
    s.style.cssText='background:#10291f;color:white;border:1px solid #d4af37;border-radius:14px;padding:15px;margin:20px 0';
    s.innerHTML=`<h2 style="color:#d4af37">CONSOMMATION ET BUDGETS AKD IA</h2><p>Espace privé du propriétaire</p><label>Période <select class="cost-period" style="display:block;width:100%;padding:12px;margin:8px 0"><option value="today">Aujourd’hui</option><option value="month">Ce mois</option><option value="year">Cette année</option><option value="total">Depuis le début</option></select></label><button type="button" class="cost-refresh" style="background:#d4af37;color:#10291f;border:0;border-radius:9px;padding:13px;width:100%;font-weight:bold">Afficher / actualiser la consommation</button><p class="cost-status" role="status">Actualisation nécessaire.</p><div class="cost-data"></div>`;
    finance.insertAdjacentElement('afterend',s);
    s.querySelector('.cost-refresh').onclick=()=>load(s);
    s.querySelector('.cost-period').onchange=()=>render(s);
  }
  function start(){new MutationObserver(install).observe(document.body,{childList:true,subtree:true});install();}
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',start); else start();
})();

/* JAMBARE - Supervision des quotas AKD IA */
(() => {
  let bound, subscription, version = 0, busy = false, section;
  const fmt = n => Number(n).toLocaleString('fr-FR');
  const clear = () => {
    version++; busy = false;
    if (!section) return;
    section.querySelector('.live-data').replaceChildren();
    section.querySelector('.live-status').textContent = 'Actualisation nécessaire.';
    section.querySelector('.live-refresh').disabled = false;
    section.open = false;
  };
  function visible() {
    return section?.isConnected && section.open && !document.hidden && section.getClientRects().length > 0;
  }
  async function load() {
    if (!visible() || busy || !bound) return;
    const s = section, v = ++version;
    const area = s.querySelector('.live-data'), status = s.querySelector('.live-status'), button = s.querySelector('.live-refresh');
    busy = true; button.disabled = true;
    status.textContent = 'Actualisation…';
    try {
      const {data:d,error} = await bound.rpc('akd_owner_live_quotas');
      if (v !== version || s !== section || !visible()) return;
      if (error || !d?.success) throw Error('Accès refusé ou données indisponibles');
      const rows = [ ['Requêtes / minute','minute_requests','minute_request_limit','minute_requests_remaining'], ['Tokens / minute','minute_tokens','minute_token_limit','minute_tokens_remaining'], ['Requêtes / jour','daily_requests','daily_request_limit','daily_requests_remaining'] ];
      const threshold = Number(d.alert_threshold);
      if (!Number.isFinite(threshold) || threshold < 0 || threshold > 100 || rows.some(r => r.slice(1).some(k => d[k] == null || !Number.isFinite(Number(d[k])) || Number(d[k]) < 0) || Number(d[r[2]]) <= 0)) throw Error('Compteurs invalides');
      area.replaceChildren();
      const add = (tag,text,parent,css='') => { const e=document.createElement(tag); e.textContent=text; e.style.cssText=css; parent.append(e); return e; };
      let warning=false;
      for (const [label,used,limit,remaining] of rows) {
        const pct=Number(d[used])/Number(d[limit])*100;
        warning ||= pct>=threshold;
        add('p',label+' : '+fmt(d[used])+' / '+fmt(d[limit]),area,'font-weight:bold;margin-bottom:5px');
        const bar=add('div','',area,'height:10px;background:#385448;border-radius:8px;overflow:hidden');
        add('div','',bar,'height:100%;width:'+Math.min(100,pct)+'%;background:'+(pct>=100?'#f87171':pct>=threshold?'#fbbf24':'#8de5a1'));
        add('p',fmt(d[remaining])+' disponibles · '+pct.toLocaleString('fr-FR',{maximumFractionDigits:1})+' % utilisé',area,'font-size:13px');
      }
      add('strong',d.quota_saturated?'Plafond atteint':warning?'Seuil d’alerte atteint':'Quotas non saturés',area,'color:'+(d.quota_saturated?'#f87171':warning?'#fbbf24':'#8de5a1'));
      add('p','Mode configuré : '+(d.billing_mode==='free'?'Gratuit':d.billing_mode==='paid'?'Payant':'Inconnu')+' | Blocage automatique : '+(d.auto_block===true?'Activé':'Non confirmé')+' | Alerte : '+fmt(threshold)+' %',area);
      status.textContent='Actualisé : '+new Date(d.checked_at).toLocaleString('fr-FR',{timeZone:'Africa/Dakar'});
    } catch(e) {
      if(v===version && s===section) {area.replaceChildren();status.textContent='Accès refusé ou statistiques indisponibles.';}
    } finally {if(v===version){busy=false;button.disabled=false;}}
  }
  function install() {
    const db=window.supabaseClient;
    if(db && db!==bound){subscription?.unsubscribe();clear();bound=db;subscription=db.auth.onAuthStateChange(clear).data.subscription;}
    const owner=document.getElementById('jambare-owner-name');
    if(!owner || document.getElementById('akd-live-quotas')) return;
    clear();
    section=document.createElement('details'); section.id='akd-live-quotas';
    section.style.cssText='background:#10291f;color:white;border:1px solid #d4af37;border-radius:14px;padding:15px;margin:20px 0';
    section.innerHTML='<summary style="color:#d4af37;font-weight:bold;cursor:pointer;font-size:19px">SUPERVISION AKD IA</summary><p>Quotas internes · espace propriétaire</p><button type="button" class="live-refresh" style="background:#d4af37;color:#10291f;border:0;border-radius:9px;padding:13px;width:100%;font-weight:bold">Actualiser les quotas</button><p class="live-status" role="status">Ouvrez pour afficher les compteurs.</p><div class="live-data"></div><p style="font-size:12px;color:#ddd">Actualisation toutes les 10 secondes lorsque ce panneau est ouvert et visible. Réservations internes sur 60 secondes, non mesurées directement par Google. Les budgets figurent dans le tableau financier. Une capacité restante ne garantit pas une nouvelle requête autorisée.</p>';
    owner.insertAdjacentElement('afterend',section);
    const s=section;
    s.querySelector('.live-refresh').onclick=load;
    s.addEventListener('toggle',()=>{if(s!==section)return;if(s.open)load();else {version++;busy=false;s.querySelector('.live-data').replaceChildren();s.querySelector('.live-refresh').disabled=false;}});
  }
  function start(){new MutationObserver(install).observe(document.body,{childList:true,subtree:true});install();setInterval(()=>{if(visible())load();},10000);document.addEventListener('visibilitychange',()=>{if(visible())load();});}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();

/* JAMBARE - Centre de surveillance des incidents AKD IA */

(() => {
  "use strict";

  const ID = "akd-incident-center";
  let section = null;
  let bound = null;
  let subscription = null;
  let snapshot = null;
  let version = 0;
  let busy = false;

  const metrics = [
    ["total", "Total des incidents"],
    ["open", "Incidents ouverts"],
    ["critical", "Incidents critiques ouverts"],
    ["resolved", "Incidents résolus"],
    ["refunded", "Incidents avec remboursement"],
    ["last_24h", "Dernières 24 heures"]
  ];

  const types = {
    GEMINI_TIMEOUT: "Délai Gemini dépassé",
    GEMINI_UNAVAILABLE: "Gemini indisponible",
    INVALID_AI_RESPONSE: "Réponse IA invalide",
    RESERVATION_ERROR: "Erreur de réservation",
    SAVE_ERROR: "Erreur de sauvegarde",
    API_BUDGET_ERROR: "Erreur de budget API",
    API_FINALIZATION_ERROR: "Erreur financière API",
    REFUND_ERROR: "Erreur de remboursement",
    STUCK_REQUEST: "Requête bloquée",
    STALE_API_USAGE: "Réservation API abandonnée",
    RECOVERY_ERROR: "Erreur de récupération",
    TECHNICAL_ERROR: "Erreur technique"
  };

  const severities = {
    info: "Information",
    warning: "Avertissement",
    critical: "Critique"
  };

  const statuses = {
    open: "Ouvert",
    resolved: "Résolu"
  };

  function add(tag, text, parent, css = "") {
    const el = document.createElement(tag);
    el.textContent = text;
    el.style.cssText = css;
    parent.appendChild(el);
    return el;
  }

  function formatDate(value) {
    if (!value) return "Non renseignée";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "Date indisponible";
    }

    return date.toLocaleString("fr-FR", {
      timeZone: "Africa/Dakar"
    });
  }

  function formatNumber(value) {
    if (value == null ||
        !Number.isFinite(Number(value))) {
      return "Indisponible";
    }

    return Number(value).toLocaleString("fr-FR");
  }

  function visible() {
    return !!(
      section?.isConnected &&
      section.open &&
      !document.hidden &&
      section.getClientRects().length > 0
    );
  }

  function clear(close = true) {
    version++;
    busy = false;
    snapshot = null;

    if (!section) return;

    section.querySelector(".incident-stats")
      .replaceChildren();

    section.querySelector(".incident-list")
      .replaceChildren();

    section.querySelector(".incident-alert")
      .replaceChildren();

    section.querySelector(".incident-refresh")
      .disabled = false;

    section.querySelector(".incident-status")
      .textContent = "Actualisation nécessaire.";

    if (close) section.open = false;
  }

  function renderList() {
    if (!section || !snapshot || !visible()) return;

    const list = section.querySelector(".incident-list");

    const severity = section.querySelector(
      ".incident-severity"
    ).value;

    const state = section.querySelector(
      ".incident-state"
    ).value;

    list.replaceChildren();

    const incidents = snapshot.incidents.filter(item =>
      (!severity || item.severity === severity) &&
      (!state || item.status === state)
    );

    add(
      "p",
      incidents.length + " incident(s) affiché(s)",
      list,
      "color:#ddd;font-size:13px"
    );

    if (!incidents.length) {
      add(
        "p",
        "Aucun incident correspondant aux filtres.",
        list,
        "background:#203c2c;padding:22px;" +
        "border-radius:10px;text-align:center;" +
        "color:#8de5a1"
      );
      return;
    }

    for (const item of incidents) {
      const color = item.severity === "critical"
        ? "#f87171"
        : item.severity === "warning"
          ? "#fbbf24"
          : "#8de5a1";

      const card = add(
        "article",
        "",
        list,
        "background:#203c2c;padding:14px;" +
        "border-radius:10px;margin:12px 0;" +
        "overflow-wrap:anywhere;" +
        "border-left:4px solid " + color
      );

      add(
        "h3",
        types[item.incident_type] ||
          item.incident_type ||
          "Incident technique",
        card,
        "color:" + color + ";margin-top:0"
      );

      const rows = [
        [
          "Gravité",
          severities[item.severity] || item.severity
        ],
        [
          "Statut",
          statuses[item.status] || item.status
        ],
        ["Code", item.error_code],
        [
          "Crédit remboursé",
          item.credit_refunded === true
            ? "Oui"
            : item.credit_refunded === false
              ? "Non"
              : "Non confirmé"
        ],
        ["Détection", formatDate(item.created_at)],
        ["Résolution", formatDate(item.resolved_at)],
        ["Requête", item.request_id],
        ["Identifiant", item.id]
      ];

      for (const [label, value] of rows) {
        add(
          "p",
          label + " : " + (value ?? "Non renseigné"),
          card,
          "font-size:13px;margin:7px 0"
        );
      }
    }
  }

  function render() {
    if (!section || !snapshot || !visible()) return;

    const stats = section.querySelector(".incident-stats");
    const alert = section.querySelector(".incident-alert");

    stats.replaceChildren();
    alert.replaceChildren();

    for (const [key, label] of metrics) {
      const card = add(
        "div",
        "",
        stats,
        "background:#203c2c;padding:12px;" +
        "border-radius:10px;overflow-wrap:anywhere"
      );

      add("div", label, card, "font-size:13px");

      const value = snapshot.statistics[key];

      const color =
        key === "critical" && Number(value) > 0
          ? "#f87171"
          : key === "open" && Number(value) > 0
            ? "#fbbf24"
            : "#d4af37";

      add(
        "strong",
        formatNumber(value),
        card,
        "display:block;font-size:24px;" +
        "margin-top:8px;color:" + color
      );
    }

    const critical = Number(snapshot.statistics.critical);
    const open = Number(snapshot.statistics.open);

    if (critical > 0) {
      add(
        "strong",
        "ALERTE : incidents critiques à examiner.",
        alert,
        "display:block;color:#f87171;padding:12px 0"
      );
    } else if (open > 0) {
      add(
        "strong",
        "Des incidents nécessitent votre attention.",
        alert,
        "display:block;color:#fbbf24;padding:12px 0"
      );
    } else if (
      snapshot.statistics.open != null &&
      open === 0
    ) {
      add(
        "strong",
        "Aucun incident ouvert enregistré.",
        alert,
        "display:block;color:#8de5a1;padding:12px 0"
      );
    } else {
      add(
        "p",
        "État des incidents indisponible.",
        alert
      );
    }

    renderList();
  }

  async function load() {
    if (!visible() || busy || !bound) return;

    const s = section;
    const db = bound;
    const v = ++version;

    const button = s.querySelector(".incident-refresh");
    const status = s.querySelector(".incident-status");

    busy = true;
    button.disabled = true;
    status.textContent = "Actualisation…";

    try {
      const { data, error } = await db.rpc(
        "akd_owner_incidents"
      );

      if (
        v !== version ||
        s !== section ||
        db !== bound ||
        !visible()
      ) return;

      if (
        error ||
        !data?.success ||
        !data.statistics ||
        !Array.isArray(data.incidents)
      ) {
        throw new Error("Données indisponibles");
      }

      snapshot = data;

      render();

      status.textContent =
        "Dernière actualisation : " +
        formatDate(new Date());

    } catch {
      if (v !== version || s !== section) return;

      snapshot = null;

      s.querySelector(".incident-stats")
        .replaceChildren();

      s.querySelector(".incident-list")
        .replaceChildren();

      s.querySelector(".incident-alert")
        .replaceChildren();

      status.textContent =
        "Accès refusé ou registre indisponible.";

    } finally {
      if (v === version && s === section) {
        busy = false;
        button.disabled = false;
      }
    }
  }

  function install() {
    const db = window.supabaseClient;

    if (db && db !== bound) {
      subscription?.unsubscribe();
      clear();

      bound = db;

      subscription = db.auth.onAuthStateChange(
        (event) => {
          if (
            event === "SIGNED_OUT" ||
            event === "SIGNED_IN" ||
            event === "USER_UPDATED" ||
            event === "INITIAL_SESSION"
          ) {
            clear();
          }
        }
      ).data.subscription;
    }

    const anchor = document.getElementById(
      "akd-live-quotas"
    );

    if (!anchor) return;
    if (document.getElementById(ID)) return;

    clear();

    section = document.createElement("details");
    section.id = ID;

    section.style.cssText = `
      background:#10291f;
      color:white;
      border:1px solid #d4af37;
      border-radius:14px;
      padding:15px;
      margin:20px 0;
    `;

    section.innerHTML = `
      <summary style="color:#d4af37;
        font-size:19px;font-weight:bold;cursor:pointer;">
        CENTRE DE SURVEILLANCE AKD IA
      </summary>

      <p>Espace privé du propriétaire</p>

      <button type="button"
        class="incident-refresh"
        style="background:#d4af37;color:#10291f;
        border:0;border-radius:9px;padding:13px;
        width:100%;font-weight:bold;">
        Actualiser les incidents
      </button>

      <p class="incident-status" role="status">
        Ouvrez le panneau pour consulter le registre.
      </p>

      <div class="incident-stats"
        style="display:grid;
        grid-template-columns:repeat(2,minmax(0,1fr));
        gap:10px;">
      </div>

      <div class="incident-alert"></div>

      <hr>

      <h3 style="color:#d4af37;">
        SURVEILLANCE AUTOMATIQUE
      </h3>

      <p>Récupération des crédits :
        programmée toutes les minutes.</p>

      <p>Récupération des réservations API :
        programmée toutes les minutes.</p>

      <p style="font-size:12px;color:#ccc;">
        État réel des tâches à vérifier dans Supabase.
        Ce panneau ne contrôle pas leur exécution.
      </p>

      <hr>

      <h3 style="color:#d4af37;">
        REGISTRE DES INCIDENTS
      </h3>

      <label>Gravité
        <select class="incident-severity"
          style="display:block;width:100%;
          padding:12px;margin:8px 0;">
          <option value="">Toutes les gravités</option>
          <option value="critical">Critiques</option>
          <option value="warning">Avertissements</option>
          <option value="info">Informations</option>
        </select>
      </label>

      <label>Statut
        <select class="incident-state"
          style="display:block;width:100%;
          padding:12px;margin:8px 0;">
          <option value="">Tous les statuts</option>
          <option value="open">Ouverts</option>
          <option value="resolved">Résolus</option>
        </select>
      </label>

      <div class="incident-list"></div>

      <p style="font-size:12px;color:#ccc;">
        Actualisation automatique toutes les
        10 secondes lorsque le panneau est ouvert
        et visible. Filtres appliqués aux 100 derniers
        incidents. Les compteurs concernent
        l'ensemble du registre.
        Les remboursements comptabilisés sont
        des incidents associés à un remboursement,
        et non des crédits distincts.
        Consultation uniquement.
        Fuseau horaire : Africa/Dakar.
      </p>
    `;

    anchor.insertAdjacentElement("afterend", section);

    const s = section;

    s.querySelector(".incident-refresh")
      .onclick = load;

    s.querySelector(".incident-severity")
      .onchange = renderList;

    s.querySelector(".incident-state")
      .onchange = renderList;

    s.addEventListener("toggle", () => {
      if (s !== section) return;

      if (s.open) {
        load();
      } else {
        clear(false);
      }
    });
  }

  function start() {
    new MutationObserver(install).observe(
      document.body,
      {
        childList: true,
        subtree: true
      }
    );

    install();

    setInterval(() => {
      if (visible()) load();
    }, 10000);

    document.addEventListener(
      "visibilitychange",
      () => {
        if (document.hidden) {
          clear(false);
        } else if (visible()) {
          load();
        }
      }
    );
  }

  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",
      start
    );
  } else {
    start();
  }
})();
/* JAMBARE - Surveillance réelle des tâches automatiques */

(() => {
  "use strict";

  const ID = "akd-cron-monitor";
  let panel = null;
  let section = null;
  let db = null;
  let subscription = null;
  let version = 0;
  let busy = false;

  const jobs = [
    [
      "akd-recover-requests",
      "Récupération automatique des crédits"
    ],
    [
      "akd-recover-api-usage",
      "Récupération des réservations API"
    ]
  ];

  function add(tag, text, parent, css = "") {
    const el = document.createElement(tag);
    el.textContent = text;
    el.style.cssText = css;
    parent.appendChild(el);
    return el;
  }

  function formatDate(value) {
    if (!value) return "Non disponible";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "Date indisponible";
    }

    return date.toLocaleString("fr-FR", {
      timeZone: "Africa/Dakar"
    });
  }

  function visible() {
    return !!(
      panel?.isConnected &&
      section?.isConnected &&
      section.open &&
      !document.hidden &&
      panel.getClientRects().length > 0
    );
  }

  function clear() {
    version++;
    busy = false;

    if (!panel) return;

    panel.querySelector(".cron-results")
      .replaceChildren();

    panel.querySelector(".cron-message")
      .textContent = "Actualisation nécessaire.";

    panel.querySelector(".cron-refresh")
      .disabled = false;
  }

  function render(data) {
    const area = panel.querySelector(".cron-results");

    area.replaceChildren();

    let healthyCount = 0;

    for (const [name, label] of jobs) {

      const matches = data.jobs.filter(
        item => item.jobname === name
      );

      const job = matches[0];

      let state = "État non confirmé";
      let color = "#fbbf24";

      if (!job) {
        state = "Tâche absente";
        color = "#f87171";

      } else if (matches.length !== 1) {
        state = "Configuration en double";
        color = "#f87171";

      } else if (job.active !== true) {
        state = "Tâche désactivée";
        color = "#f87171";

      } else if (job.schedule !== "* * * * *") {
        state = "Programmation modifiée";
        color = "#fbbf24";

      } else if (job.last_status === "failed") {
        state = "Échec d'exécution";
        color = "#f87171";

      } else if (job.healthy === true) {
        state = "Opérationnelle";
        color = "#8de5a1";
        healthyCount++;

      } else if (job.last_status === "running") {
        state = "Exécution en cours";

      } else if (!job.last_end) {
        state = "Exécution non confirmée";

      } else if (job.last_status === "succeeded") {
        state = "Retard d'exécution";
        color = "#f87171";
      }

      const card = add(
        "article",
        "",
        area,
        "background:#203c2c;" +
        "padding:15px;margin:12px 0;" +
        "border-radius:10px;" +
        "overflow-wrap:anywhere;" +
        "border-left:4px solid " + color
      );

      add(
        "h4",
        label,
        card,
        "color:white;margin-top:0"
      );

      add(
        "strong",
        state,
        card,
        "display:block;color:" + color +
        ";font-size:18px;margin:10px 0"
      );

      if (!job) continue;

      add(
        "p",
        "Activation : " +
        (job.active === true ? "Active" : "Inactive"),
        card
      );

      add(
        "p",
        "Fréquence : " +
        (job.schedule === "* * * * *"
          ? "Toutes les minutes"
          : job.schedule || "Inconnue"),
        card
      );

      add(
        "p",
        "Dernier début : " +
        formatDate(job.last_start),
        card,
        "font-size:13px"
      );

      add(
        "p",
        "Dernière fin : " +
        formatDate(job.last_end),
        card,
        "font-size:13px"
      );
    }

    add(
      "strong",
      healthyCount === jobs.length
        ? "Toutes les tâches SQL sont opérationnelles."
        : "Attention : état normal non confirmé pour toutes les tâches.",
      area,
      "display:block;padding:12px 0;color:" +
      (healthyCount === jobs.length
        ? "#8de5a1"
        : "#fbbf24")
    );
  }

  async function load() {
    if (!visible() || busy || !db) return;

    const p = panel;
    const client = db;
    const v = ++version;

    const button = p.querySelector(".cron-refresh");
    const message = p.querySelector(".cron-message");

    busy = true;
    button.disabled = true;
    message.textContent = "Vérification en cours...";

    try {
      const { data, error } = await client.rpc(
        "akd_owner_cron_status"
      );

      if (
        v !== version ||
        p !== panel ||
        client !== db ||
        !visible()
      ) return;

      if (
        error ||
        data?.success !== true ||
        !Array.isArray(data.jobs)
      ) {
        throw new Error("Surveillance indisponible");
      }

      render(data);

      message.textContent =
        "Dernière vérification : " +
        formatDate(data.checked_at);

    } catch (error) {

      if (v !== version || p !== panel) return;

      p.querySelector(".cron-results")
        .replaceChildren();

      message.textContent =
        "Accès refusé ou surveillance indisponible.";

    } finally {

      if (v === version && p === panel) {
        busy = false;
        button.disabled = false;
      }
    }
  }

  function install() {
    const client = window.supabaseClient;

    if (client !== db) {
      subscription?.unsubscribe();
      clear();

      db = client;

      if (db) {
        subscription = db.auth.onAuthStateChange(
          event => {
            if (
              event === "SIGNED_OUT" ||
              event === "SIGNED_IN" ||
              event === "USER_UPDATED" ||
              event === "INITIAL_SESSION"
            ) {
              clear();
              if (section) section.open = false;
            }
          }
        ).data.subscription;
      }
    }

    const center = document.getElementById(
      "akd-incident-center"
    );

    if (!center) {
      if (panel) {
        clear();
        panel = null;
        section = null;
      }
      return;
    }

    if (
      panel?.isConnected &&
      section === center
    ) return;

    const heading = Array.from(
      center.querySelectorAll("h3")
    ).find(el =>
      el.textContent.trim() ===
      "SURVEILLANCE AUTOMATIQUE"
    );

    if (!heading) return;

    clear();

    section = center;

    let next = heading.nextElementSibling;

    while (next && next.tagName === "P") {
      const old = next;
      next = next.nextElementSibling;
      old.remove();
    }

    panel = document.createElement("div");
    panel.id = ID;

    panel.innerHTML = `
      <button type="button"
        class="cron-refresh"
        style="background:#d4af37;
        color:#10291f;border:0;
        border-radius:9px;padding:13px;
        width:100%;font-weight:bold;">
        Vérifier les tâches automatiques
      </button>

      <p class="cron-message" role="status">
        Actualisation nécessaire.
      </p>

      <div class="cron-results"></div>

      <p style="font-size:12px;color:#ccc;">
        Surveillance toutes les 10 secondes
        lorsque le panneau est ouvert et visible.
        Seuil de retard : 3 minutes.
        Les résultats concernent les exécutions SQL.
        Ils ne garantissent pas la réussite
        de toutes les récupérations internes.
        Fuseau horaire : Africa/Dakar.
      </p>
    `;

    heading.insertAdjacentElement(
      "afterend",
      panel
    );

    panel.querySelector(".cron-refresh")
      .onclick = load;

    const currentSection = section;

    currentSection.addEventListener(
      "toggle",
      () => {
        if (currentSection !== section) return;

        if (visible()) {
          load();
        } else {
          clear();
        }
      }
    );

    if (visible()) load();
  }

  function start() {

    new MutationObserver(install).observe(
      document.body,
      {
        childList: true,
        subtree: true
      }
    );

    install();

    setInterval(() => {
      if (visible()) load();
      else if (busy) clear();
    }, 10000);

    document.addEventListener(
      "visibilitychange",
      () => {
        if (document.hidden) {
          clear();
        } else if (visible()) {
          load();
        }
      }
    );
  }

  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",
      start
    );
  } else {
    start();
  }

})();

/* JAMBARE - GESTION DES PAIEMENTS WAVE */

(() => {
    "use strict";

    const ID = "akd-wave-admin";
    const db = () => window.supabaseClient;

    let version = 0;
    let busy = false;
    let bound = null;

    function node(tag, text) {
        const el = document.createElement(tag);
        if (text !== undefined) {
            el.textContent = text;
        }
        return el;
    }

    function money(value) {
        return Number(value)
            .toLocaleString("fr-FR") + " FCFA";
    }

    function button(text, background, color) {
        const el = node("button", text);
        el.type = "button";

        Object.assign(el.style, {
            width: "100%",
            padding: "13px",
            marginTop: "8px",
            border: "0",
            borderRadius: "8px",
            fontWeight: "bold",
            background,
            color
        });

        return el;
    }

    function visible(section) {
        return section.isConnected &&
            section.open &&
            !document.hidden &&
            section.getClientRects().length > 0;
    }

    function clear(section) {
        version++;
        busy = false;

        section.querySelector(
            ".wave-list"
        ).replaceChildren();

        section.querySelector(
            ".wave-count"
        ).textContent = "—";

        section.querySelector(
            ".wave-status"
        ).textContent =
            "Actualisation nécessaire.";

        section.querySelector(
            ".wave-refresh"
        ).disabled = false;
    }

    function valid(section, current) {
        return current === version &&
            visible(section);
    }

    function errorMessage(error) {
        const message = String(
            error?.message || ""
        );

        const errors = {
            ACCESS_DENIED:
                "Accès réservé au propriétaire.",

            REFERENCE_MISMATCH:
                "La référence ne correspond pas.",

            AMOUNT_MISMATCH:
                "Le montant ne correspond pas.",

            REFERENCE_ALREADY_USED:
                "Cette référence est déjà utilisée.",

            PAYMENT_ALREADY_PROCESSED:
                "Ce paiement a déjà été traité.",

            PAYMENT_NOT_PENDING:
                "Ce paiement n'est plus en attente.",

            INVALID_REFERENCE:
                "Référence incorrecte.",

            INVALID_REASON:
                "Motif de refus incorrect.",

            PAYER_MISMATCH: "Le numéro du payeur ne correspond pas.",
            INVALID_TRANSACTION_DATE: "Date du paiement invalide ou hors délai.",
            INVALID_ORDER: "Commande incomplète ou invalide.",
            ACTIVATION_FAILED:
                "Activation des crédits impossible."
        };

        for (const key of Object.keys(errors)) {
            if (message.includes(key)) {
                return errors[key];
            }
        }

        if (error?.code === "23505") {
            return "Transaction déjà utilisée.";
        }

        return "Opération impossible. Actualisez.";
    }

    async function action(
        section, rpc, parameters
    ) {
        if (busy || !visible(section)) return;

        busy = true;

        const current = ++version;

        const status = section.querySelector(
            ".wave-status"
        );

        const refresh = section.querySelector(
            ".wave-refresh"
        );

        section.querySelectorAll("button")
            .forEach(b => b.disabled = true);

        status.textContent =
            "Traitement en cours...";

        try {
            const { data, error } =
                await db().rpc(rpc, parameters);

            if (!valid(section, current)) return;

            if (error) throw error;

            if (data?.success !== true) {
                throw new Error("ACTION_FAILED");
            }

            busy = false;

            await load(section);

            if (visible(section)) {
                status.textContent =
                    "Opération enregistrée. " +
                    status.textContent;
            }

        } catch (error) {
            if (!valid(section, current)) return;

            status.textContent =
                errorMessage(error);

        } finally {
            if (current === version) {
                busy = false;

                section.querySelectorAll("button")
                    .forEach(b => b.disabled = false);

                refresh.disabled = false;
            }
        }
    }

    function render(section, payments) {
        const list = section.querySelector(
            ".wave-list"
        );

        list.replaceChildren();

        section.querySelector(
            ".wave-count"
        ).textContent =
            payments.length === 100
                ? "100 ou plus"
                : String(payments.length);

        if (!payments.length) {
            list.appendChild(
                node(
                    "p",
                    "Aucun paiement Wave en attente."
                )
            );
            return;
        }

        payments.forEach(payment => {
            const card = node("div");

            Object.assign(card.style, {
                padding: "15px",
                marginTop: "12px",
                border: "1px solid #587060",
                borderRadius: "10px",
                background: "#203d2e",
                color: "#ffffff",
                overflowWrap: "anywhere"
            });

            const title = node(
                "h3",
                payment.plan_name || "Pass AKD IA"
            );

            title.style.color = "#d4af37";

            const amount = node(
                "h2",
                money(payment.amount_fcfa)
            );

            amount.style.color = "#d4af37";

            card.append(
                title,
                amount,
                node(
                    "p",
                    payment.questions_purchased +
                    " questions"
                ),
                node(
                    "p",
                    "Durée : " +
                    payment.duration_hours +
                    " heures"
                ),
                node(
                    "p",
                    "Utilisateur : " +
                    payment.user_id
                ),
                node(
                    "p",
                    "Référence déclarée : " +
                    payment.submitted_reference
                ),
                node(
                    "p",
                    "Déclaration : " +
                    new Date(payment.submitted_at)
                        .toLocaleString("fr-FR", {
                            timeZone: "Africa/Dakar"
                        })
                )
            );

            card.append(
                node("p", "Commande : " + payment.id),
                node("p", "Numéro déclaré : " + (payment.payer_phone || "Non renseigné")),
                node("p", "Création : " + (payment.order_created_at || "Non renseignée")),
                node("p", "Expiration : " + (payment.order_expires_at || "Non renseignée"))
            );

            const state = node(
                "strong",
                "EN ATTENTE DE VALIDATION"
            );

            state.style.color = "#facc15";

            card.appendChild(state);

            const validate = button(
                "Valider le paiement",
                "#166534",
                "#ffffff"
            );

            const reject = button(
                "Refuser la déclaration",
                "#991b1b",
                "#ffffff"
            );

            validate.onclick = () => {
                if (busy || !visible(section)) return;
                if (!payment.payer_phone || !payment.order_created_at ||
                    !payment.order_expires_at) {
                    alert("Commande incomplète. Validation impossible.");
                    return;
                }
                const reference = prompt("Référence réellement constatée dans Wave Business :");
                if (reference === null) return;
                const normalized = reference.trim().toUpperCase();
                if (normalized !== payment.submitted_reference) {
                    alert("La référence ne correspond pas."); return;
                }
                const received = prompt("Montant réellement payé en FCFA avant frais :");
                if (received === null) return;
                const amount = Number(received);
                if (!/^\d+$/.test(received.trim()) || !Number.isSafeInteger(amount) ||
                    amount <= 0 || amount !== Number(payment.amount_fcfa)) {
                    alert("Montant incorrect."); return;
                }
                const phone = prompt("Numéro complet du payeur constaté dans Wave Business :");
                if (phone === null) return;
                const cleaned = phone.trim().replace(/\s/g, "");
                if (!/^(\+221|221)?[0-9]{9}$/.test(cleaned)) {
                    alert("Numéro incorrect."); return;
                }
                const verifiedPhone = "+221" + cleaned.slice(-9);
                if (verifiedPhone !== payment.payer_phone) {
                    alert("Le numéro ne correspond pas."); return;
                }
                const date = prompt("Date et heure réelles du paiement à Dakar : AAAA-MM-JJ HH:MM:SS");
                if (date === null) return;
                const value = date.trim();
                const iso = value.replace(" ", "T") + "Z";
                const t = Date.parse(iso);
                if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value) ||
                    !Number.isFinite(t) || new Date(t).toISOString().slice(0,19) !== value.replace(" ", "T") ||
                    t < Date.parse(payment.order_created_at) || t > Date.parse(payment.order_expires_at) || t > Date.now()) {
                    alert("Date invalide ou hors délai. Ne pas valider ; vérifier avec le support."); return;
                }
                if (!confirm("Confirmez uniquement après vérification directe dans Wave Business : paiement finalisé, marchand JAMBARE, devise XOF, référence, montant brut, numéro et date.\n\nAvez-vous aussi établi indépendamment le lien entre le payeur et le compte JAMBARE ? Une déclaration seule ne suffit pas. En cas de doute, annulez.\n\nCrédits : " + payment.questions_purchased)) return;
                action(section, "akd_owner_validate_wave_order", {
                    p_payment_id: payment.id,
                    p_verified_reference: normalized,
                    p_received_amount: amount,
                    p_verified_phone: verifiedPhone,
                    p_transaction_at: iso
                });
            };

            reject.onclick = () => {
                if (busy || !visible(section)) return;

                const reason = window.prompt(
                    "Motif du refus :"
                );

                if (reason === null) return;

                if (
                    reason.trim().length < 3 ||
                    reason.length > 500
                ) {
                    window.alert(
                        "Saisissez un motif de 3 à 500 caractères."
                    );
                    return;
                }

                if (!window.confirm(
                    "Refuser cette déclaration ? " +
                    "Cette opération ne rembourse " +
                    "pas automatiquement l'argent."
                )) return;

                action(
                    section,
                    "akd_owner_reject_wave_payment",
                    {
                        p_payment_id: payment.id,
                        p_reason: reason.trim()
                    }
                );
            };

            card.append(validate, reject);
            list.appendChild(card);
        });
    }

    async function load(section) {
        if (busy || !visible(section)) return;

        busy = true;

        const current = ++version;

        const status = section.querySelector(
            ".wave-status"
        );

        const refresh = section.querySelector(
            ".wave-refresh"
        );

        refresh.disabled = true;

        section.querySelector(
            ".wave-list"
        ).replaceChildren();

        section.querySelector(
            ".wave-count"
        ).textContent = "—";

        status.textContent =
            "Chargement des paiements Wave...";

        try {
            if (!db()) {
                throw new Error("ACCESS_DENIED");
            }

            const { data, error } =
                await db().rpc(
                    "akd_owner_pending_wave_payments"
                );

            if (!valid(section, current)) return;

            if (error) throw error;

            if (
                data?.success !== true ||
                !Array.isArray(data.payments)
            ) {
                throw new Error("INVALID_RESPONSE");
            }

            render(section, data.payments);

            status.textContent =
                "Dernière actualisation : " +
                new Date().toLocaleTimeString(
                    "fr-FR",
                    { timeZone: "Africa/Dakar" }
                );

        } catch (error) {
            if (!valid(section, current)) return;

            status.textContent =
                errorMessage(error);

        } finally {
            if (current === version) {
                busy = false;
                refresh.disabled = false;
            }
        }
    }

    function install() {
        const owner = document.getElementById(
            "jambare-admin"
        );

        const anchor = document.getElementById(
            "jambare-finance"
        );

        if (
            !owner ||
            !anchor ||
            !owner.contains(anchor) ||
            document.getElementById(ID)
        ) return;

        const section = node("details");

        section.id = ID;

        Object.assign(section.style, {
            background: "#10291f",
            color: "#ffffff",
            border: "1px solid #d4af37",
            borderRadius: "12px",
            padding: "15px",
            marginTop: "15px"
        });

        section.innerHTML = `
            <summary style="
                color:#d4af37;
                font-weight:bold;
                cursor:pointer;
            ">
                GESTION DES PAIEMENTS WAVE
            </summary>

            <p>Paiements déclarés en attente</p>

            <h2 class="wave-count"
                style="color:#d4af37;">
                —
            </h2>

            <button type="button"
                class="wave-refresh"
                style="
                    width:100%;
                    padding:13px;
                    border:0;
                    border-radius:8px;
                    background:#d4af37;
                    color:#10291f;
                    font-weight:bold;
                ">
                Actualiser les paiements
            </button>

            <p class="wave-status" role="status">
                Actualisation nécessaire.
            </p>

            <div class="wave-list"></div>

            <p style="font-size:12px;">
                Vérifiez chaque transaction dans
                Wave Business avant de la valider.
                Une déclaration ou une capture
                seule ne constitue pas une preuve
                de paiement.
            </p>
        `;

        anchor.insertAdjacentElement(
            "afterend", section
        );

        section.querySelector(
            ".wave-refresh"
        ).onclick = () => load(section);

        section.addEventListener(
            "toggle", () => {
                clear(section);

                if (visible(section)) {
                    load(section);
                }
            }
        );
    }

    function watchAuth() {
        const client = db();

        if (!client || bound === client) return;

        bound = client;

        client.auth.onAuthStateChange(event => {
            if (
                event === "SIGNED_OUT" ||
                event === "SIGNED_IN" ||
                event === "USER_UPDATED" ||
                event === "INITIAL_SESSION"
            ) {
                const section =
                    document.getElementById(ID);

                if (section) {
                    clear(section);
                    section.open = false;
                }
            }
        });
    }

    function start() {
        install();
        watchAuth();

        new MutationObserver(() => {
            install();
            watchAuth();
        }).observe(document.body, {
            childList: true,
            subtree: true
        });

        document.addEventListener(
            "visibilitychange", () => {
                const section =
                    document.getElementById(ID);

                if (!section) return;

                clear(section);

                if (visible(section)) {
                    load(section);
                }
            }
        );
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded", start
        );
    } else {
        start();
    }

})();


