
(() => {
  const client = window.supabaseClient;
  const modules = document.getElementById("modules");
  const welcome = document.getElementById("jambareWelcome");

  if (!client || !modules) {
    console.error("Supabase indisponible.");
    return;
  }

  modules.hidden = true;
  if (welcome) welcome.hidden = true;

  const area = document.createElement("section");
  area.id = "authArea";
  area.className = "jambare-auth";
  modules.before(area);

  let accessCheck = Promise.resolve();
  let adminInitializedFor = null;

  function showMessage(text) {
    const message = document.getElementById("authMessage");
    if (message) message.textContent = text;
  }

  function isEmail(value) {
    return value.includes("@");
  }

  function normalizePhone(value) {
    return value.replace(/[\s().-]/g, "");
  }

  function credentials(identifier, password) {
    return isEmail(identifier)
      ? { email: identifier, password }
      : { phone: normalizePhone(identifier), password };
  }

  function passwordToggle(buttonId, inputId) {
    const button = document.getElementById(buttonId);
    const input = document.getElementById(inputId);

    button.addEventListener("click", () => {
      const visible = input.type === "password";
      input.type = visible ? "text" : "password";
      button.textContent = visible ? "Masquer" : "Afficher";
      button.setAttribute("aria-pressed", String(visible));
    });
  }

  function showLogin(text) {
    modules.hidden = true;
    if (welcome) welcome.hidden = true;

    window.JAMBARE_AUTH_USER = null;

    area.className = "jambare-auth";
    area.hidden = false;

    area.innerHTML = `
      <div class="auth-hero">

        <img class="auth-portrait"
          src="jambare-portrait.jpg"
          alt="Portrait militaire">

        <img class="auth-logo"
          src="jambare-logo.png"
          alt="Logo JAMBARE">

      </div>

      <div class="auth-brand">JAMBARE</div>

      <p class="auth-subtitle">
        Plateforme de formation et de
        connaissances militaires
      </p>

      <div class="auth-decoration">★</div>

      <h2>Bienvenue sur JAMBARE</h2>

      <p class="auth-motto">
        Le savoir fait la force du soldat.
      </p>

      <p id="authMessage" role="status"></p>

      <form id="loginForm">

        <input id="loginIdentifier"
          type="text"
          autocomplete="username"
          placeholder="E-mail ou téléphone (+221...)"
          aria-label="E-mail ou téléphone"
          required>

        <div class="password-field">

          <input id="loginPassword"
            type="password"
            autocomplete="current-password"
            placeholder="Mot de passe"
            aria-label="Mot de passe"
            required>

          <button type="button"
            id="toggleLoginPassword"
            class="password-toggle"
            aria-pressed="false">
            Afficher
          </button>

        </div>

        <button type="submit"
          class="auth-primary">
          Se connecter
        </button>

        <div class="auth-separator">OU</div>

        <button type="button"
          id="openSignup"
          class="auth-secondary">
          Créer un compte
        </button>

      </form>

      <form id="signupForm" hidden>

        <h3>Créer un compte militaire</h3>

        <input id="fullName"
          type="text"
          autocomplete="name"
          placeholder="Prénom et nom"
          aria-label="Prénom et nom"
          required>

        <input id="nomGuerre"
          type="text"
          placeholder="Nom de guerre"
          aria-label="Nom de guerre"
          required>

        <input id="newIdentifier"
          type="text"
          placeholder="E-mail ou téléphone (+221...)"
          aria-label="E-mail ou téléphone"
          required>

        <div class="password-field">

          <input id="newPassword"
            type="password"
            autocomplete="new-password"
            placeholder="Mot de passe (8 caractères minimum)"
            aria-label="Nouveau mot de passe"
            minlength="8"
            required>

          <button type="button"
            id="toggleNewPassword"
            class="password-toggle"
            aria-pressed="false">
            Afficher
          </button>

        </div>

        <button type="submit"
          class="auth-primary">
          Créer mon compte
        </button>

        <button type="button"
          id="backLogin"
          class="auth-secondary">
          Retour à la connexion
        </button>

      </form>

      <p class="auth-values">
        Apprendre • Progresser • Exceller
      </p>

      <div class="auth-flag"></div>

      <p class="auth-version">
        JAMBARE — VERSION 1.0
      </p>
    `;

    showMessage(text || "Connecte-toi pour continuer.");

    passwordToggle(
      "toggleLoginPassword",
      "loginPassword"
    );

    passwordToggle(
      "toggleNewPassword",
      "newPassword"
    );

    const loginForm =
      document.getElementById("loginForm");

    const signupForm =
      document.getElementById("signupForm");

    document.getElementById("openSignup")
      .addEventListener("click", () => {
        loginForm.hidden = true;
        signupForm.hidden = false;
        showMessage("Rejoins la communauté JAMBARE.");
      });

    document.getElementById("backLogin")
      .addEventListener("click", () => {
        signupForm.hidden = true;
        loginForm.hidden = false;
        showMessage("Connecte-toi pour continuer.");
      });

    loginForm.addEventListener("submit", async event => {
      event.preventDefault();

      const identifier =
        document.getElementById("loginIdentifier")
          .value.trim();

      const password =
        document.getElementById("loginPassword").value;

      const button = loginForm.querySelector(
        'button[type="submit"]'
      );

      button.disabled = true;
      showMessage("Connexion en cours...");

      try {
        const { data, error } =
          await client.auth.signInWithPassword(
            credentials(identifier, password)
          );

        if (error) throw error;

        await queueAccessCheck(data.session);

      } catch (error) {
        showMessage(
          "Connexion impossible : " + error.message
        );
      } finally {
        button.disabled = false;
      }
    });

    signupForm.addEventListener("submit", async event => {
      event.preventDefault();

      const fullName =
        document.getElementById("fullName").value.trim();

      const nomGuerre =
        document.getElementById("nomGuerre").value.trim();

      const identifier =
        document.getElementById("newIdentifier")
          .value.trim();

      const password =
        document.getElementById("newPassword").value;

      if (!fullName || !nomGuerre) {
        showMessage("Renseigne ton identité et ton nom de guerre.");
        return;
      }

      if (password.length < 8) {
        showMessage("Mot de passe : 8 caractères minimum.");
        return;
      }

      if (
        !isEmail(identifier) &&
        !/^\+[1-9]\d{7,14}$/.test(
          normalizePhone(identifier)
        )
      ) {
        showMessage(
          "Utilise le format international : +221771234567."
        );
        return;
      }

      const button = signupForm.querySelector(
        'button[type="submit"]'
      );

      button.disabled = true;
      showMessage("Création du compte en cours...");

      try {
        const { data, error } = await client.auth.signUp({
          ...credentials(identifier, password),
          options: {
            data: {
              full_name: fullName,
              nom_guerre: nomGuerre
            }
          }
        });

        if (error) throw error;

        if (!data.session) {
          showMessage(
            "Compte créé. Une confirmation est nécessaire."
          );
          return;
        }

        await queueAccessCheck(data.session);

      } catch (error) {
        showMessage(
          "Inscription impossible : " + error.message
        );
      } finally {
        button.disabled = false;
      }
    });
  }

  function greeting() {
    const hour = Number(
      new Intl.DateTimeFormat("fr-FR", {
        timeZone: "Africa/Dakar",
        hour: "2-digit",
        hourCycle: "h23"
      }).format(new Date())
    );

    return hour >= 18 || hour < 5
      ? "Bonsoir"
      : "Bonjour";
  }

  async function checkAccess(session) {
    if (!session) {
      adminInitializedFor = null;

      showLogin(
        "Connecte-toi ou crée ton compte militaire."
      );

      return;
    }

    const user = session.user;

    const { data, error } = await client
      .from("profiles")
      .select("full_name, nom_guerre, role")
      .eq("id", user.id)
      .maybeSingle();

    if (error || !data) {
      showLogin(
        "Profil introuvable. Contacte le propriétaire."
      );
      return;
    }

    const allowed = [
      "owner",
      "admin",
      "trainer",
      "military"
    ];

    if (!allowed.includes(data.role)) {
      await client.auth.signOut();

      showLogin(
        "Ton compte est en attente d'autorisation."
      );

      return;
    }

    window.JAMBARE_AUTH_USER = user;

    const roles = {
      owner: "Propriétaire",
      admin: "Administrateur",
      trainer: "Formateur",
      military: "Membre militaire"
    };

    const name =
      data.nom_guerre || data.full_name || "Jambar";

    const welcomeKey =
      "jambare_welcome_" + user.id;

    let firstVisit = true;

    try {
      firstVisit = !localStorage.getItem(welcomeKey);
    } catch {}

    area.className = "jambare-connected";

    area.innerHTML = `
      <img class="connected-logo"
        src="jambare-logo.png"
        alt="Logo JAMBARE">

      <h2 id="personalGreeting"></h2>

      <p id="welcomeRole"></p>

      <p id="welcomeText"></p>

      <p class="auth-values">
        Apprendre • Progresser • Exceller
      </p>

      <button id="logoutButton">
        Se déconnecter
      </button>
    `;

    document.getElementById("personalGreeting")
      .textContent = greeting() + ", " + name + " !";

    document.getElementById("welcomeRole")
      .textContent = roles[data.role];

    document.getElementById("welcomeText")
      .textContent = firstVisit
        ? "Bienvenue dans la communauté JAMBARE ! Développe tes connaissances, renforce tes compétences et cultive la discipline, le courage et l'excellence."
        : "Bon retour ! Chaque jour est une nouvelle occasion de progresser.";

    try {
      localStorage.setItem(welcomeKey, "1");
    } catch {}

    area.hidden = false;
    modules.hidden = false;

    document.getElementById("logoutButton")
      .addEventListener("click", async () => {
        const { error } = await client.auth.signOut();

        if (error) {
          alert("Déconnexion impossible.");
          return;
        }

        location.reload();
      });

    if (
      data.role === "owner" &&
      adminInitializedFor !== user.id
    ) {
      adminInitializedFor = user.id;

      if (
        typeof window.initJambareAdmin === "function"
      ) {
        await window.initJambareAdmin(user);
      } else {
        window.dispatchEvent(
          new Event("jambare:owner-ready")
        );
      }
    }
  }

  function queueAccessCheck(session) {
    accessCheck = accessCheck
      .then(() => checkAccess(session))
      .catch(error => {
        console.error(error);
        showLogin("Erreur : " + error.message);
      });

    return accessCheck;
  }

  showLogin("Vérification de la session...");

  client.auth.onAuthStateChange((event, session) => {
    if (
      event === "SIGNED_IN" ||
      event === "SIGNED_OUT" ||
      event === "TOKEN_REFRESHED"
    ) {
      setTimeout(() => {
        queueAccessCheck(session);
      }, 0);
    }
  });

  client.auth.getSession().then(({ data, error }) => {
    if (error) {
      showLogin("Impossible de vérifier la session.");
      return;
    }

    queueAccessCheck(data.session);
  });
})();
