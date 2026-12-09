window.AKDUI = (() => {
  let panel;
  let conversationId = null;
  let busy = false;

  const $ = id => document.getElementById(id);

  function init(client) {
    window.AKD.init(client);

    if ($("akd-panel")) return;

    panel = document.createElement("section");
    panel.id = "akd-panel";
    panel.hidden = true;

    panel.innerHTML = `
      <header class="akd-header">
        <button class="akd-button" id="akd-close">
          Retour
        </button>

        <div class="akd-brand">
          <h2>AKD IA</h2>
          <small>ABDOUL KHADRE DIOP IA</small>
        </div>

        <button class="akd-button" id="akd-history-btn">
          Historique
        </button>
      </header>

      <div class="akd-balance">
        <div id="akd-quota">Chargement...</div>

        <div class="akd-progress">
          <div class="akd-progress-fill"
               id="akd-progress-fill"></div>
        </div>
      </div>

      <div class="akd-messages" id="akd-messages"></div>

      <div class="akd-history" id="akd-history" hidden>
      </div>

      <div class="akd-composer" id="akd-composer">
        <div class="akd-input-row">

          <textarea
            class="akd-input"
            id="akd-question"
            maxlength="2000"
            placeholder="Posez votre question..."
            rows="2"></textarea>

          <button class="akd-send" id="akd-send">
            Envoyer
          </button>

        </div>

        <div class="akd-notice">
          Ne partagez aucune information confidentielle.
          Les messages sont traités par Gemini.
          Les réponses peuvent contenir des erreurs.
        </div>
      </div>
    `;

    document.body.appendChild(panel);

    $("akd-close").onclick = close;
    $("akd-send").onclick = send;
    $("akd-history-btn").onclick = history;

    $("akd-question").addEventListener(
      "keydown", event => {
        if (event.key === "Enter" && !event.shiftKey) {
          event.preventDefault();
          send();
        }
      }
    );

    welcome();
  }

  function welcome() {
    conversationId = null;

    $("akd-messages").innerHTML = `
      <div class="akd-welcome">

        <h2>Bienvenue sur AKD IA</h2>

        <p>Votre assistant pédagogique intelligent.</p>

        <div class="akd-topics">

          <button class="akd-topic">
            🎖️ Connaissances militaires générales
          </button>

          <button class="akd-topic">
            🌍 Géopolitique
          </button>

          <button class="akd-topic">
            🧭 Géostratégie
          </button>

          <button class="akd-topic">
            👥 Leadership et commandement
          </button>

        </div>
      </div>
    `;

    const prompts = [
      "Explique les principes du droit international humanitaire.",
      "Qu'est-ce que la géopolitique ?",
      "Qu'est-ce que la géostratégie ?",
      "Quelles sont les qualités d'un bon chef militaire ?"
    ];

    panel.querySelectorAll(".akd-topic")
      .forEach((button, index) => {
        button.onclick = () => {
          $("akd-question").value = prompts[index];
          $("akd-question").focus();
        };
      });
  }

  async function refreshBalance() {
    try {
      const balance = await AKD.getBalance();

      const free = balance.free_remaining || 0;
      const limit = balance.daily_limit ?? 10;
      const paid = balance.paid_remaining || 0;

      $("akd-quota").textContent =
        `Questions gratuites : ${free}/${limit}` +
        (paid > 0 ? ` | Crédits acquis : ${paid}` : "");

      const progress = limit > 0
        ? Math.max(0, Math.min(100, free / limit * 100))
        : 0;

      $("akd-progress-fill").style.width =
        progress + "%";

      $("akd-send").disabled =
        busy || !balance.enabled ||
        balance.total_remaining <= 0;

      if (!balance.enabled) {
        $("akd-quota").textContent =
          "AKD IA — En préparation";
      }

    } catch {
      $("akd-quota").textContent =
        "Solde indisponible";

      $("akd-send").disabled = true;
    }
  }

  function message(role, content) {
    const element = document.createElement("div");

    element.className = "akd-message " + role;
    element.textContent = content;

    $("akd-messages").appendChild(element);

    $("akd-messages").scrollTop =
      $("akd-messages").scrollHeight;

    return element;
  }

  async function send() {
    if (busy || $("akd-send").disabled) return;

    const question = $("akd-question").value.trim();

    if (!question) return;

    busy = true;

    $("akd-send").disabled = true;
    $("akd-history-btn").disabled = true;
    $("akd-question").disabled = true;

    panel.querySelector(".akd-welcome")?.remove();

    message("user", question);

    $("akd-question").value = "";

    const loading = message(
      "assistant",
      "AKD IA prépare votre réponse..."
    );

    try {
      const result = await AKD.ask(
        question,
        conversationId
      );

      loading.textContent =
        result.answer || "Réponse indisponible.";

      if (result.conversation_id) {
        conversationId = result.conversation_id;
      }

    } catch (error) {
      loading.textContent = error.message;

    } finally {
      busy = false;

      $("akd-history-btn").disabled = false;
      $("akd-question").disabled = false;

      await refreshBalance();
    }
  }

  function showChat() {
    $("akd-history").hidden = true;
    $("akd-messages").hidden = false;
    $("akd-composer").hidden = false;
  }

  async function history() {
    if (busy) return;

    $("akd-messages").hidden = true;
    $("akd-composer").hidden = true;
    $("akd-history").hidden = false;

    const area = $("akd-history");

    area.innerHTML = "";

    const newButton = document.createElement("button");

    newButton.className = "akd-button";
    newButton.textContent = "+ Nouvelle discussion";

    newButton.onclick = () => {
      welcome();
      showChat();
    };

    area.appendChild(newButton);

    try {
      const conversations =
        await AKD.getConversations();

      for (const item of conversations) {
        const row = document.createElement("div");

        row.className = "akd-history-item";

        const openButton =
          document.createElement("button");

        openButton.className = "akd-button";
        openButton.textContent = item.title;

        openButton.onclick = async () => {
          try {
            const messages =
              await AKD.getMessages(item.id);

            conversationId = item.id;

            $("akd-messages").innerHTML = "";

            for (const entry of messages) {
              message(entry.role, entry.content);
            }

            showChat();

          } catch {
            alert("Impossible de charger la discussion.");
          }
        };

        const deleteButton =
          document.createElement("button");

        deleteButton.className = "akd-button";
        deleteButton.textContent = "Supprimer";

        deleteButton.onclick = async () => {
          if (!confirm("Supprimer cette discussion ?")) {
            return;
          }

          try {
            await AKD.deleteConversation(item.id);

            if (conversationId === item.id) {
              welcome();
            }

            await history();

          } catch {
            alert("Suppression impossible.");
          }
        };

        row.append(openButton, deleteButton);
        area.appendChild(row);
      }

    } catch {
      const error = document.createElement("p");

      error.textContent = "Historique indisponible.";

      area.appendChild(error);
    }
  }

  async function open() {
    if (!panel) return;

    panel.hidden = false;

    showChat();

    await refreshBalance();
  }

  function close() {
    if (busy) {
      alert("Veuillez attendre la réponse.");
      return;
    }

    panel.hidden = true;
  }

  return { init, open, close };

})();


/* JAMBARE V1.0 - Accès gratuit AKD IA */

(() => {

    function installPlansButton() {

        const panel =
            document.getElementById("akd-panel");

        if (!panel) return;

        if (document.getElementById("akd-plans-btn")) {
            return;
        }

        const balance =
            panel.querySelector(".akd-balance");

        if (!balance) return;

        const button =
            document.createElement("button");

        button.id = "akd-plans-btn";
        button.type = "button";

        button.textContent =
            "🎁 Accès gratuit AKD IA";

        button.style.cssText = `
            display: block;
            width: calc(100% - 24px);
            margin: 10px 12px;
            padding: 14px;
            background: #d4af37;
            color: #10291f;
            border: none;
            border-radius: 10px;
            font-size: 15px;
            font-weight: bold;
            cursor: pointer;
            flex-shrink: 0;
        `;

        button.onclick = () => {

            if (
                window.AKDPlans &&
                typeof window.AKDPlans.open === "function"
            ) {

                window.AKDPlans.open();

            } else {

                alert(
                    "Les informations sur l'accès gratuit sont temporairement indisponibles."
                );

            }
        };

        balance.insertAdjacentElement(
            "afterend",
            button
        );
    }

    const observer = new MutationObserver(
        installPlansButton
    );

    observer.observe(document.body, {
        childList: true,
        subtree: true
    });

    installPlansButton();

})();
/* JAMBARE - Adaptation au clavier Android */

(() => {
    "use strict";

    const viewport = window.visualViewport;

    let frame = 0;

    function updateViewport() {

        const panel =
            document.getElementById("akd-panel");

        if (!panel || panel.hidden) return;

        const height = viewport
            ? viewport.height
            : window.innerHeight;

        const top = viewport
            ? viewport.offsetTop
            : 0;

        panel.style.setProperty(
            "--akd-viewport-height",
            Math.round(height) + "px"
        );

        panel.style.setProperty(
            "--akd-viewport-top",
            Math.round(top) + "px"
        );
    }

    function scheduleUpdate() {

        cancelAnimationFrame(frame);

        frame = requestAnimationFrame(
            updateViewport
        );
    }

    window.addEventListener(
        "resize",
        scheduleUpdate
    );

    if (viewport) {

        viewport.addEventListener(
            "resize",
            scheduleUpdate
        );

        viewport.addEventListener(
            "scroll",
            scheduleUpdate
        );
    }

    document.addEventListener(
        "focusin",
        event => {

            if (event.target.id === "akd-question") {

                scheduleUpdate();

                setTimeout(scheduleUpdate, 150);
                setTimeout(scheduleUpdate, 350);
                setTimeout(scheduleUpdate, 600);
            }
        }
    );

    document.addEventListener(
        "focusout",
        event => {

            if (event.target.id === "akd-question") {

                scheduleUpdate();

                setTimeout(scheduleUpdate, 350);
                setTimeout(scheduleUpdate, 600);
            }
        }
    );

    const observer = new MutationObserver(
        scheduleUpdate
    );

    observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["hidden"]
    });

    scheduleUpdate();

})();
