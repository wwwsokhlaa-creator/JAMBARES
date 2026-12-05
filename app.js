
(() => {
  const client = () => window.supabaseClient;
  const modules = document.getElementById("modules");
  const startButton = document.getElementById("startButton");

  if (!modules) return;

  let currentUser = null;
  let currentRole = null;

  let content = document.getElementById("spaceContent");

  if (!content) {
    content = document.createElement("section");
    content.id = "spaceContent";
    content.style.cssText =
      "background:white;padding:18px;margin-top:18px;border-radius:14px;";

    const grid = modules.querySelector(".module-grid");
    if (grid) grid.after(content);
    else modules.appendChild(content);
  }

  content.hidden = true;

  function showMessage(message) {
    content.replaceChildren();
    const p = document.createElement("p");
    p.textContent = message;
    content.appendChild(p);
    content.hidden = false;
  }

  function makeButton(label, action) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.addEventListener("click", action);
    return button;
  }

  function backButton() {
    return makeButton("← Retour aux espaces", () => {
      content.hidden = true;
      modules.scrollIntoView({ behavior: "smooth" });
    });
  }

  // FORMATIONS ET LEÇONS
  async function openFormations() {
    if (!currentUser) {
      showMessage("Connecte-toi pour consulter les formations.");
      return;
    }

    showMessage("Chargement des formations...");

    try {
      const { data: courses, error } = await client()
        .from("courses")
        .select("id,title,description,category,level")
        .eq("is_published", true)
        .order("created_at", { ascending: false });

      if (error) throw error;

      content.replaceChildren();

      const heading = document.createElement("h2");
      heading.textContent = "Formations JAMBARE";
      content.append(heading, backButton());

      if (!courses || courses.length === 0) {
        const p = document.createElement("p");
        p.textContent = "Aucune formation publiée pour le moment.";
        content.appendChild(p);
      }

      for (const course of courses || []) {
        const card = document.createElement("article");
        card.style.cssText =
          "border:1px solid #ddd;padding:14px;margin:14px 0;border-radius:12px;";

        const title = document.createElement("h3");
        title.textContent = course.title;

        const description = document.createElement("p");
        description.textContent =
          course.description || "Aucune description.";

        const details = document.createElement("p");
        details.textContent =
          "Catégorie : " + (course.category || "Non renseignée") +
          " | Niveau : " + course.level;

        const lessonArea = document.createElement("div");
        lessonArea.hidden = true;

        const lessonButton = makeButton("Voir les leçons", async () => {
          if (!lessonArea.hidden) {
            lessonArea.hidden = true;
            lessonButton.textContent = "Voir les leçons";
            return;
          }

          lessonArea.hidden = false;
          lessonArea.textContent = "Chargement des leçons...";
          lessonButton.textContent = "Masquer les leçons";

          const { data: lessons, error: lessonError } = await client()
            .from("lessons")
            .select("id,title,content,position")
            .eq("course_id", course.id)
            .eq("is_published", true)
            .order("position", { ascending: true });

          lessonArea.replaceChildren();

          if (lessonError) {
            lessonArea.textContent =
              "Erreur : " + lessonError.message;
            return;
          }

          if (!lessons || lessons.length === 0) {
            lessonArea.textContent = "Aucune leçon publiée.";
            return;
          }

          lessons.forEach((lesson, index) => {
            const item = document.createElement("div");
            item.style.cssText =
              "border-top:1px solid #ddd;padding:12px 0;";

            const h = document.createElement("h4");
            h.textContent = (index + 1) + ". " + lesson.title;

            const p = document.createElement("p");
            p.textContent = lesson.content || "";
            p.style.whiteSpace = "pre-wrap";

            item.append(h, p);
            lessonArea.appendChild(item);
          });
        });

        card.append(
          title,
          description,
          details,
          lessonButton,
          lessonArea
        );

        content.appendChild(card);
      }

      content.hidden = false;
    } catch (error) {
      console.error("Formations JAMBARE :", error);
      showMessage("Erreur lors du chargement : " + error.message);
    }
  }

  // HISTORIQUE DES EXAMENS
  async function openHistory() {
    if (!currentUser) {
      showMessage("Connecte-toi pour consulter ton historique.");
      return;
    }

    showMessage("Chargement de ton historique...");

    try {
      const { data: history, error } = await client()
        .rpc("get_my_assessment_history");

      if (error) throw error;

      content.replaceChildren();

      const heading = document.createElement("h2");
      heading.textContent = "Mon historique des examens";

      content.append(heading, backButton());

      if (!history || history.length === 0) {
        const p = document.createElement("p");
        p.textContent = "Tu n'as pas encore passé d'examen.";
        content.appendChild(p);
        content.hidden = false;
        return;
      }

      history.forEach(attempt => {
        const card = document.createElement("article");
        card.style.cssText =
          "border:1px solid #ddd;border-radius:12px;padding:16px;margin:14px 0;";

        const title = document.createElement("h3");
        title.textContent = attempt.assessment_title || "Examen";

        const score = document.createElement("p");
        score.textContent =
          "Score : " + attempt.score + " / " + attempt.total_questions;

        const percentage = document.createElement("p");
        percentage.textContent =
          "Résultat : " + attempt.percentage + " %";

        const date = document.createElement("p");
        date.textContent = "Date : " +
          (attempt.completed_at
            ? new Date(attempt.completed_at).toLocaleString("fr-FR")
            : "Non renseignée");

        const status = document.createElement("p");
        status.textContent = Number(attempt.percentage) >= 70
          ? "Réussite"
          : "À améliorer";

        card.append(title, score, percentage, date, status);
        content.appendChild(card);
      });

      content.hidden = false;
    } catch (error) {
      console.error("Historique JAMBARE :", error);
      showMessage(
        "Impossible de charger l'historique : " + error.message
      );
    }
  }

  // CLASSEMENT JAMBARE
  async function openLeaderboard() {
    if (!currentUser) {
      showMessage("Connecte-toi pour consulter le classement.");
      return;
    }

    showMessage("Chargement du classement...");

    try {
      const { data, error } = await client()
        .rpc("get_jambare_leaderboard");

      if (error) throw error;

      content.replaceChildren();

      const heading = document.createElement("h2");
      heading.textContent = "🏆 Classement JAMBARE";

      content.append(heading, backButton());

      if (!data || data.length === 0) {
        const p = document.createElement("p");
        p.textContent =
          "Aucun résultat disponible pour le moment.";
        content.appendChild(p);
        content.hidden = false;
        return;
      }

      const table = document.createElement("table");
      table.style.cssText =
        "width:100%;border-collapse:collapse;margin-top:18px;";

      const headers = [
        "Rang",
        "Nom de guerre",
        "Examens",
        "Réussite"
      ];

      const thead = document.createElement("thead");
      const headerRow = document.createElement("tr");

      headers.forEach(label => {
        const th = document.createElement("th");
        th.textContent = label;
        th.style.cssText =
          "padding:10px;border-bottom:2px solid #c7a65b;text-align:left;";
        headerRow.appendChild(th);
      });

      thead.appendChild(headerRow);
      table.appendChild(thead);

      const tbody = document.createElement("tbody");

      data.forEach(player => {
        const tr = document.createElement("tr");

        [
          player.rang,
          player.nom_guerre,
          player.examens,
          Number(player.taux_reussite).toFixed(1) + " %"
        ].forEach(value => {
          const td = document.createElement("td");
          td.textContent = String(value);
          td.style.cssText =
            "padding:12px 8px;border-bottom:1px solid #ddd;";
          tr.appendChild(td);
        });

        tbody.appendChild(tr);
      });

      table.appendChild(tbody);

      const wrapper = document.createElement("div");
      wrapper.style.cssText = "overflow-x:auto;";
      wrapper.appendChild(table);

      content.appendChild(wrapper);
      content.hidden = false;

    } catch (error) {
      console.error("Classement JAMBARE :", error);
      showMessage(
        "Impossible de charger le classement : " + error.message
      );
    }
  }

  // LISTE DES EXAMENS
  async function openEvaluations() {
    if (!currentUser) {
      showMessage("Connecte-toi pour accéder aux évaluations.");
      return;
    }

    showMessage("Chargement des examens...");

    try {
      const { data: exams, error } = await client()
        .from("assessments")
        .select("id,title,description,duration_minutes,seconds_per_question,planned_questions")
        .eq("is_published", true)
        .order("title", { ascending: true });

      if (error) throw error;

      content.replaceChildren();

      const heading = document.createElement("h2");
      heading.textContent = "Évaluations JAMBARE";

      content.append(
        heading,
        backButton(),
        makeButton("📊 Mon historique", openHistory),
        makeButton("🏆 Classement", openLeaderboard)
      );

      if (!exams || exams.length === 0) {
        const p = document.createElement("p");
        p.textContent = "Aucun examen publié pour le moment.";
        content.appendChild(p);
        content.hidden = false;
        return;
      }

      const parcours = ["VERS LE CAT1", "VERS LE CAT2", "VERS LE CIA", "AUGMENTATION DE CONNAISSANCES", "Autres examens"];
      const groupOf = exam => parcours.slice(0, 4).find(p => exam.title.startsWith(p)) || parcours[4];
      const series = exam => Number(exam.title.match(/Série\s+(\d+)/i)?.[1] || 0);
      exams.sort((a,b) => parcours.indexOf(groupOf(a)) - parcours.indexOf(groupOf(b)) || series(a)-series(b) || a.title.localeCompare(b.title, "fr", {numeric:true}));
      let previousGroup = null;
      exams.forEach(exam => {
        const group = groupOf(exam);
        if (group !== previousGroup) {
          const h = document.createElement("h3");
          h.textContent = group;
          content.appendChild(h);
          previousGroup = group;
        }
        const card = document.createElement("article");
        card.style.cssText =
          "border:1px solid #ddd;padding:16px;margin:14px 0;border-radius:12px;";

        const title = document.createElement("h3");
        title.textContent = exam.title;

        const description = document.createElement("p");
        description.textContent =
          exam.description || "Évaluation de connaissances.";

        const duration = document.createElement("p");
        const seconds = Number(exam.planned_questions) * Number(exam.seconds_per_question);
        duration.textContent = seconds > 0 ? `Durée : ${Math.floor(seconds/60)} min ${seconds%60} s` : `Durée : ${exam.duration_minutes || "Non précisée"} min`;

        const start = makeButton(
          "Commencer l'examen",
          () => startExam(exam)
        );

        card.append(title, description, duration, start);
        content.appendChild(card);
      });

      content.hidden = false;
    } catch (error) {
      console.error("Évaluations JAMBARE :", error);
      showMessage(
        "Impossible de charger les examens : " + error.message
      );
    }
  }

  // DEMARRER UN EXAMEN
  async function startExam(exam) {
    showMessage("Chargement des questions...");

    try {
      const { data: questions, error } = await client()
        .from("assessment_questions")
        .select("id,prompt,options,position")
        .eq("assessment_id", exam.id)
        .order("position", { ascending: true });

      if (error) throw error;

      if (!questions || questions.length === 0) {
        showMessage("Cet examen ne contient aucune question.");
        return;
      }

      renderExam(exam, questions);
    } catch (error) {
      console.error("Questions JAMBARE :", error);
      showMessage(
        "Erreur lors du chargement des questions : " + error.message
      );
    }
  }

  // AFFICHER LES QUESTIONS
  function renderExam(exam, questions) {
    const answers = {};
    const seconds = Math.max(1, Number(exam.seconds_per_question) || 10);
    const userId = currentUser?.id;
    let index = 0, timer = null, busy = false, stopped = false;
    const root = document.createElement("div");
    content.replaceChildren(root);
    content.hidden = false;
    const active = () => !stopped && root.isConnected && !content.hidden && currentUser?.id === userId;
    const stop = () => { clearInterval(timer); stopped = true; };
    function heading(text, tag = "h2") {
      const el = document.createElement(tag); el.textContent = text; root.appendChild(el); return el;
    }
    async function finish() {
      clearInterval(timer);
      if (!active() || busy) return;
      busy = true;
      root.replaceChildren();
      heading("Correction en cours...");
      try {
        const {data,error} = await client().rpc("grade_assessment", {p_assessment_id:exam.id,p_answers:answers});
        if (error) throw error;
        const result = Array.isArray(data) ? data[0] : data;
        if (!result) throw new Error("Aucun résultat reçu.");
        if (active()) { stop(); showResults(result,questions); }
      } catch(error) {
        if (!active()) return;
        root.replaceChildren();
        heading("Impossible de confirmer le résultat : " + error.message, "p");
        root.append(makeButton("Consulter mon historique", () => {stop(); openHistory();}), makeButton("Retour aux examens", () => {stop(); openEvaluations();}));
      } finally { busy = false; }
    }
    function showQuestion() {
      if (!active()) {stop(); return;}
      if (index >= questions.length) {finish(); return;}
      root.replaceChildren();
      heading(exam.title);
      root.appendChild(makeButton("Abandonner l’examen", () => {if(confirm("Abandonner cet examen ?")){stop();openEvaluations();}}));
      heading(`Question ${index+1}/${questions.length}`, "p");
      const clock = heading("", "h3");
      clock.style.cssText = "color:#a52222;font-variant-numeric:tabular-nums;";
      const progress = document.createElement("progress"); progress.max=seconds; progress.value=seconds; progress.style.width="100%"; root.appendChild(progress);
      const q = questions[index];
      heading(q.prompt,"h3");
      let options = q.options;
      if(typeof options === "string") {try {options=JSON.parse(options);} catch {options=[];}}
      if(!Array.isArray(options)) options=[];
      const deadline = Date.now()+seconds*1000;
      let locked=false;
      function advance(value) {
        if(locked || !active()) return;
        locked=true; clearInterval(timer);
        answers[q.id] = Date.now() >= deadline ? -1 : value;
        index++; showQuestion();
      }
      options.forEach((option,i)=>{
        const btn=makeButton(String.fromCharCode(65+i)+". "+String(option),()=>advance(i));
        btn.style.cssText="display:block;width:100%;text-align:left;margin:10px 0;white-space:normal;";
        root.appendChild(btn);
      });
      function tick(){
        if(!active()){stop();return;}
        const left=Math.max(0,Math.ceil((deadline-Date.now())/1000));
        clock.textContent=`Temps restant : ${left} s`; progress.value=left;
        if(left===0) advance(-1);
      }
      timer=setInterval(tick,100); tick();
    }
    showQuestion();
  }

  // RESULTATS ET CORRECTIONS
  function showResults(result, questions) {
    content.replaceChildren();

    const heading = document.createElement("h2");
    heading.textContent = "Résultat de ton examen";
    content.appendChild(heading);

    const score = document.createElement("h3");
    score.textContent =
      "Score : " + result.score + " / " + result.total_questions;
    content.appendChild(score);

    const percentage = Math.round(
      (result.score / result.total_questions) * 100
    );

    const percent = document.createElement("p");
    percent.textContent = "Résultat : " + percentage + " %";
    content.appendChild(percent);

    const status = document.createElement("p");
    status.textContent = percentage >= 70
      ? "Félicitations ! Seuil de réussite atteint."
      : "Continue tes révisions et réessaie.";

    content.appendChild(status);

    (result.results || []).forEach((item, index) => {
      const question = questions.find(
        q => q.id === item.question_id
      );

      const card = document.createElement("article");
      card.style.cssText =
        "border:1px solid #ddd;border-radius:10px;padding:14px;margin:12px 0;";

      const title = document.createElement("h4");
      title.textContent =
        (index + 1) + ". " +
        (question ? question.prompt : "Question");

      const answer = document.createElement("p");
      answer.textContent = item.is_correct
        ? "Bonne réponse"
        : "Réponse incorrecte";

      let options = question ? question.options : [];

      if (typeof options === "string") {
        try {
          options = JSON.parse(options);
        } catch {
          options = [];
        }
      }

      if (!Array.isArray(options)) options = [];

      const correct = document.createElement("p");
      correct.textContent =
        "Bonne réponse : " +
        String(
          options[item.correct_index] ?? item.correct_index
        );

      const explanation = document.createElement("p");
      explanation.textContent =
        item.explanation || "Aucune explication disponible.";

      card.append(title, answer, correct, explanation);
      content.appendChild(card);
    });

    content.append(
      makeButton("Retour aux examens", openEvaluations),
      makeButton("📊 Mon historique", openHistory),
      makeButton("🏆 Classement", openLeaderboard)
    );

    content.hidden = false;
  }

  // AUTRES ESPACES
  function openOtherSpace(name) {
    if (!currentUser) {
      showMessage("Connecte-toi pour accéder à cet espace.");
      return;
    }

    if (name === "Bibliothèque") {
      showMessage(
        "L'espace Bibliothèque sera activé dans la prochaine étape."
      );
      return;
    }

    if (name === "Administration") {
      if (
        currentRole !== "owner" &&
        currentRole !== "admin"
      ) {
        showMessage(
          "Accès réservé au propriétaire et aux administrateurs."
        );
        return;
      }

      const panel = document.getElementById("jambareAdminPanel");

      if (panel) {
        panel.scrollIntoView({ behavior: "smooth" });
      } else {
        showMessage(
          "Le panneau d'administration n'est pas disponible."
        );
      }
    }
  }

  // AKD IA : accès depuis les espaces JAMBARE
  let akdUserId = null;

  const akdGrid = modules.querySelector(".module-grid");
  if (akdGrid && !document.getElementById("akd-module")) {
    const card = document.createElement("article");
    card.id = "akd-module";
    card.className = "module";
    const title = document.createElement("h3");
    title.textContent = "AKD IA";
    const description = document.createElement("p");
    description.textContent = "ABDOUL KHADRE DIOP IA — Assistant pédagogique intelligent";
    card.append(title, description);
    akdGrid.appendChild(card);
  }

  async function openAKD() {
    try {
      const { data, error } = await client().auth.getSession();
      if (error || !data?.session?.user) {
        showMessage("Connecte-toi pour accéder à AKD IA.");
        return;
      }
      if (!window.AKD || !window.AKDUI) {
        alert("AKD IA indisponible. Actualise la page.");
        return;
      }
      const id = data.session.user.id;
      if (akdUserId && akdUserId !== id) {
        location.reload();
        return;
      }
      if (!content.hidden && content.querySelector("progress")) {
        alert("Termine ou abandonne ton examen avant d’ouvrir AKD IA.");
        return;
      }
      window.AKDUI.init(client());
      akdUserId = id;
      await window.AKDUI.open();
    } catch (error) {
      console.error("AKD IA :", error);
      alert("Impossible d’ouvrir AKD IA.");
    }
  }

  // CLIC SUR LES ESPACES
  modules.addEventListener("click", event => {
    const card = event.target.closest(".module");
    if (!card) return;

    const heading = card.querySelector("h3");
    if (!heading) return;

    const name = heading.textContent.trim();

    if (name === "AKD IA") {
      openAKD();
    } else if (name === "Formations") {
      openFormations();
    } else if (name === "Évaluations") {
      openEvaluations();
    } else {
      openOtherSpace(name);
    }
  });

  if (startButton) {
    startButton.addEventListener("click", () => {
      modules.scrollIntoView({ behavior: "smooth" });
    });
  }

  // IDENTIFICATION DE L'UTILISATEUR
  async function updateUser(session) {
    if (akdUserId && akdUserId !== session?.user?.id) {
      const panel = document.getElementById("akd-panel");
      if (panel) panel.hidden = true;
      location.reload();
      return;
    }
    currentUser = session?.user || null;
    currentRole = null;

    if (!currentUser) {
      content.hidden = true;
      return;
    }

    const { data, error } = await client()
      .from("profiles")
      .select("role")
      .eq("id", currentUser.id)
      .maybeSingle();

    if (error) {
      console.error("Profil JAMBARE :", error);
      return;
    }

    currentRole = data?.role || null;
  }

  // INITIALISATION
  async function initialize() {
    if (!client()) {
      console.error("Connexion Supabase introuvable.");
      return;
    }

    const { data, error } = await client().auth.getSession();

    if (error) {
      console.error(error);
      return;
    }

    await updateUser(data.session);

    client().auth.onAuthStateChange((event, session) => {
      if (
        event === "SIGNED_IN" ||
        event === "SIGNED_OUT" ||
        event === "TOKEN_REFRESHED"
      ) {
        setTimeout(() => updateUser(session), 0);
      }
    });
  }

  initialize();
})();
