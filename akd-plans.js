
/* JAMBARE V1.0 - AKD IA GRATUIT */

window.AKDPlans = (() => {
    "use strict";

    function close() {
        document.getElementById(
            "akd-plans-panel"
        )?.remove();
    }

    function open() {
        close();

        const panel = document.createElement("section");

        panel.id = "akd-plans-panel";
        panel.className = "akd-plans-panel";

        panel.innerHTML = `
            <header class="akd-plans-header">
                <button type="button"
                    id="akd-plans-close">
                    Retour
                </button>

                <h2>AKD IA</h2>
                <p>Apprendre. Progresser. Exceller.</p>
            </header>

            <div class="akd-plans-content">

                <div class="akd-plan-card">
                    <h3>Accès gratuit</h3>

                    <div class="akd-plan-price">
                        0 FCFA
                    </div>

                    <p>10 questions gratuites par jour</p>
                    <p>Renouvellement quotidien à minuit</p>
                    <p>Heure du Sénégal</p>
                </div>

                <div class="akd-plan-card">
                    <h3>AKD IA PREMIUM</h3>
                    <p>Prochainement disponible.</p>
                    <p>De nouvelles fonctionnalités seront
                    proposées lors d'une future mise à jour.</p>
                </div>

                <p class="akd-plans-notice">
                    Profitez gratuitement de votre
                    assistant pédagogique AKD IA.
                </p>

                <p style="text-align:center;">
                    JAMBARE V1.0
                </p>

            </div>
        `;

        document.body.appendChild(panel);

        panel.querySelector(
            "#akd-plans-close"
        ).onclick = close;
    }

    function watchSession() {
        const client = window.supabaseClient;

        if (!client) return;

        client.auth.onAuthStateChange(event => {
            if (
                event === "SIGNED_OUT" ||
                event === "SIGNED_IN" ||
                event === "USER_UPDATED" ||
                event === "INITIAL_SESSION"
            ) {
                close();
            }
        });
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
