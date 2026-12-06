
window.AKDPlans = (() => {
    "use strict";

    const plans = [
        {
            name: "Pass journalier",
            price: 200,
            questions: 50,
            duration: "24 heures"
        },
        {
            name: "Pass hebdomadaire",
            price: 1000,
            questions: 200,
            duration: "7 jours"
        },
        {
            name: "Pass Plus",
            price: 3000,
            questions: 1000,
            duration: "30 jours"
        },
        {
            name: "Pass Pro",
            price: 6000,
            questions: 3000,
            duration: "30 jours"
        }
    ];

    function close() {
        document.getElementById(
            "akd-plans-panel"
        )?.remove();
    }

    function open() {
        close();

        const panel =
            document.createElement("section");

        panel.id = "akd-plans-panel";
        panel.className = "akd-plans-panel";

        panel.innerHTML = `
            <header class="akd-plans-header">
                <button id="akd-plans-close">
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

                ${plans.map(plan => `
                    <div class="akd-plan-card">
                        <h3>${plan.name}</h3>

                        <div class="akd-plan-price">
                            ${plan.price.toLocaleString("fr-FR")}
                            FCFA
                        </div>

                        <p>
                            ${plan.questions} questions
                        </p>

                        <p>
                            Validité : ${plan.duration}
                        </p>

                        <button
                            class="akd-plan-buy"
                            disabled>
                            Bientôt disponible
                        </button>
                    </div>
                `).join("")}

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

        document.getElementById(
            "akd-plans-close"
        ).onclick = close;
    }

    return { open, close };
})();
