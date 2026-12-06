
/* JAMBARE - Offres AKD IA synchronisees */

window.AKDPlans = (() => {
    "use strict";

    let version = 0;

    function close() {
        version++;

        document.getElementById(
            "akd-plans-panel"
        )?.remove();
    }

    function formatDuration(hours) {
        const h = Number(hours);

        if (h > 24 && h % 24 === 0) {
            return (h / 24) + " jours";
        }

        return h + " heures";
    }

    function renderPlan(container, plan) {
        const card = document.createElement("div");
        card.className = "akd-plan-card";

        const name = document.createElement("h3");
        name.textContent = plan.name;

        const price = document.createElement("div");
        price.className = "akd-plan-price";

        price.textContent =
            Number(plan.price_fcfa)
                .toLocaleString("fr-FR") + " FCFA";

        const questions = document.createElement("p");

        questions.textContent =
            Number(plan.question_limit)
                .toLocaleString("fr-FR") + " questions";

        const duration = document.createElement("p");

        duration.textContent =
            "Validité : " +
            formatDuration(plan.duration_hours);

        const button = document.createElement("button");

        button.type = "button";
        button.className = "akd-plan-buy";
        button.disabled = true;
        button.textContent = "Bientôt disponible";

        card.append(
            name,
            price,
            questions,
            duration,
            button
        );

        container.appendChild(card);
    }

    async function loadPlans(panel) {
        const container = panel.querySelector(
            "#akd-dynamic-plans"
        );

        const status = panel.querySelector(
            "#akd-plans-status"
        );

        const refresh = panel.querySelector(
            "#akd-plans-refresh"
        );

        const requestVersion = ++version;

        container.replaceChildren();

        refresh.disabled = true;

        status.textContent =
            "Chargement des offres...";

        try {
            const db = window.supabaseClient;

            if (!db) {
                throw new Error(
                    "Connexion indisponible."
                );
            }

            const { data, error } = await db.rpc(
                "akd_get_preview_plans"
            );

            if (requestVersion !== version ||
                !panel.isConnected) return;

            if (error) throw error;

            if (!Array.isArray(data)) {
                throw new Error(
                    "Offres indisponibles."
                );
            }

            if (!data.length) {
                status.textContent =
                    "Aucune offre disponible.";
                return;
            }

            data.forEach(plan => {
                renderPlan(container, plan);
            });

            status.textContent =
                "Offres actualisées.";

        } catch (error) {
            if (requestVersion !== version ||
                !panel.isConnected) return;

            container.replaceChildren();

            status.textContent =
                "Impossible de charger les offres. " +
                "Vérifiez votre connexion et réessayez.";

            console.error(
                "AKD PREMIUM :", error
            );

        } finally {
            if (requestVersion === version &&
                panel.isConnected) {
                refresh.disabled = false;
            }
        }
    }

    function open() {
        close();

        const panel =
            document.createElement("section");

        panel.id = "akd-plans-panel";
        panel.className = "akd-plans-panel";

        panel.innerHTML = `
            <header class="akd-plans-header">
                <button type="button"
                    id="akd-plans-close">
                    Retour
                </button>

                <h2>AKD IA PREMIUM</h2>

                <p>Apprendre. Progresser. Exceller.</p>
            </header>

            <div class="akd-plans-content">

                <div class="akd-plan-card">
                    <h3>Accès gratuit</h3>

                    <div class="akd-plan-price">
                        0 FCFA
                    </div>

                    <p>5 questions par jour</p>

                    <p>Renouvellement quotidien</p>
                </div>

                <button type="button"
                    id="akd-plans-refresh"
                    style="
                        background:#d4af37;
                        color:#10291f;
                        border:0;
                        border-radius:9px;
                        padding:13px;
                        width:100%;
                        font-weight:bold;
                        margin-bottom:10px;
                    ">
                    Actualiser les offres
                </button>

                <p id="akd-plans-status"
                    role="status">
                    Chargement...
                </p>

                <div id="akd-dynamic-plans"
                    style="
                        display:grid;
                        gap:15px;
                    ">
                </div>

                <div class="akd-payment-methods">
                    <h3>Moyens de paiement</h3>

                    <div class="akd-payment-wave">
                        Wave — En préparation
                    </div>

                    <div class="akd-payment-orange">
                        Orange Money — En préparation
                    </div>
                </div>

                <p class="akd-plans-notice">
                    Les tarifs sont provisoires.
                    Aucun paiement n'est actuellement
                    accepté.
                </p>

            </div>
        `;

        document.body.appendChild(panel);

        panel.querySelector(
            "#akd-plans-close"
        ).onclick = close;

        panel.querySelector(
            "#akd-plans-refresh"
        ).onclick = () => loadPlans(panel);

        loadPlans(panel);
    }

    function watchSession() {
        const db = window.supabaseClient;

        if (db) {
            db.auth.onAuthStateChange((event) => {
                if (
                    event === "SIGNED_OUT" ||
                    event === "SIGNED_IN"
                ) {
                    close();
                }
            });
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded", watchSession
        );
    } else {
        watchSession();
    }

    return { open, close };
})();
