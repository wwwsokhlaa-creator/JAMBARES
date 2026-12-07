
/* JAMBARE - AKD IA PREMIUM - WAVE BUSINESS */

window.AKDPlans = (() => {
    "use strict";

    let version = 0;
    let subscription = null;

    const db = () => window.supabaseClient;

    function close() {
        version++;
        document.getElementById(
            "akd-plans-panel"
        )?.remove();
    }

    function money(value) {
        return Number(value)
            .toLocaleString("fr-FR") + " FCFA";
    }

    function formatDuration(hours) {
        const h = Number(hours);

        if (h > 24 && h % 24 === 0) {
            return (h / 24) + " jours";
        }

        return h + " heures";
    }

    function element(tag, text, className) {
        const node = document.createElement(tag);

        if (text !== undefined) {
            node.textContent = text;
        }

        if (className) {
            node.className = className;
        }

        return node;
    }

    function button(text, color, background) {
        const node = element("button", text);

        node.type = "button";

        Object.assign(node.style, {
            width: "100%",
            padding: "13px",
            border: "0",
            borderRadius: "9px",
            fontWeight: "bold",
            marginTop: "10px",
            color: color,
            background: background
        });

        return node;
    }

    function validWaveUrl(plan) {
        try {
            const url = new URL(
                plan.wave_payment_url
            );

            return (
                url.protocol === "https:" &&
                url.hostname === "pay.wave.com" &&
                url.pathname ===
                "/m/M_sn_bpLC-zi4xalB/c/sn/" &&
                url.searchParams.get("amount") ===
                String(plan.price_fcfa)
            );
        } catch {
            return false;
        }
    }

    function errorMessage(error) {
        const message = String(
            error?.message || ""
        );

        const errors = {
            LOGIN_REQUIRED:
                "Veuillez vous reconnecter.",

            INVALID_REFERENCE:
                "Référence Wave incorrecte.",

            PLAN_UNAVAILABLE:
                "Cette offre est indisponible.",

            REFERENCE_ALREADY_USED:
                "Cette référence a déjà été utilisée.",

            ALREADY_SUBMITTED:
                "Ce paiement a déjà été déclaré.",

            TOO_MANY_PENDING_PAYMENTS:
                "Vous avez déjà trois paiements en attente."
        };

        for (const key of Object.keys(errors)) {
            if (message.includes(key)) {
                return errors[key];
            }
        }

        return "Opération impossible. Réessayez.";
    }

    function renderPlan(container, plan, panel) {
        const card = element(
            "div", undefined, "akd-plan-card"
        );

        const name = element("h3", plan.name);

        const price = element(
            "div",
            money(plan.price_fcfa),
            "akd-plan-price"
        );

        const questions = element(
            "p",
            Number(plan.question_limit)
                .toLocaleString("fr-FR") +
                " questions"
        );

        const duration = element(
            "p",
            "Validité : " +
            formatDuration(plan.duration_hours)
        );

        card.append(
            name, price, questions, duration
        );

        const enabled =
            plan.purchase_enabled === true &&
            validWaveUrl(plan);

        const pay = button(
            enabled
                ? "Payer avec Wave"
                : "Bientôt disponible",
            "#ffffff",
            enabled ? "#1da1f2" : "#52635a"
        );

        pay.disabled = !enabled;

        card.appendChild(pay);

        container.appendChild(card);

        if (!enabled) return;

        const notice = element(
            "p",
            "Après paiement, saisissez la référence " +
            "de transaction figurant sur votre reçu Wave."
        );

        notice.style.fontSize = "13px";

        const reference = element("input");

        reference.type = "text";
        reference.placeholder = "Référence Wave";
        reference.maxLength = 100;
        reference.autocomplete = "off";

        Object.assign(reference.style, {
            width: "100%",
            boxSizing: "border-box",
            padding: "12px",
            borderRadius: "8px",
            border: "1px solid #718477",
            marginTop: "8px"
        });

        const submit = button(
            "Déclarer mon paiement",
            "#10291f",
            "#d4af37"
        );

        const status = element("p", "");

        status.setAttribute("role", "status");

        card.append(
            notice,
            reference,
            submit,
            status
        );

        pay.onclick = () => {
            if (!validWaveUrl(plan)) return;

            window.open(
                plan.wave_payment_url,
                "_blank",
                "noopener,noreferrer"
            );
        };

        submit.onclick = async () => {
            const value = reference.value
                .trim()
                .toUpperCase();

            if (!/^[A-Z0-9_-]{5,100}$/.test(value)) {
                status.textContent =
                    "Saisissez une référence Wave valide.";
                return;
            }

            if (!window.confirm(
                "Confirmer la déclaration de " +
                money(plan.price_fcfa) + " ?"
            )) return;

            const currentVersion = version;

            submit.disabled = true;
            reference.disabled = true;

            status.textContent =
                "Envoi de votre déclaration...";

            try {
                const { data, error } =
                    await db().rpc(
                        "akd_submit_wave_payment",
                        {
                            p_plan_code: plan.code,
                            p_reference: value
                        }
                    );

                if (
                    currentVersion !== version ||
                    !panel.isConnected
                ) return;

                if (error) throw error;

                if (data?.success !== true) {
                    throw new Error("SUBMISSION_FAILED");
                }

                reference.value = "";

                status.textContent =
                    "Paiement déclaré. En attente " +
                    "de vérification du propriétaire.";

                await loadHistory(panel);

            } catch (error) {
                if (
                    currentVersion !== version ||
                    !panel.isConnected
                ) return;

                status.textContent =
                    errorMessage(error);

            } finally {
                if (
                    currentVersion === version &&
                    panel.isConnected
                ) {
                    submit.disabled = false;
                    reference.disabled = false;
                }
            }
        };
    }

    async function loadHistory(panel) {
        const container = panel.querySelector(
            "#akd-wave-history"
        );

        const currentVersion = version;

        container.replaceChildren(
            element("p", "Chargement des paiements...")
        );

        try {
            const client = db();

            if (!client) {
                throw new Error("LOGIN_REQUIRED");
            }

            const { data: authData, error: authError } =
                await client.auth.getUser();

            if (authError || !authData?.user) {
                throw new Error("LOGIN_REQUIRED");
            }

            if (
                currentVersion !== version ||
                !panel.isConnected
            ) return;

            const { data, error } = await client
                .from("akd_payments")
                .select(
                    "id,amount_fcfa,status," +
                    "submitted_reference,submitted_at," +
                    "questions_purchased,review_note"
                )
                .eq("user_id", authData.user.id)
                .eq("payment_method", "wave")
                .eq("verification_method", "manual")
                .order("submitted_at", {
                    ascending: false
                })
                .limit(50);

            if (
                currentVersion !== version ||
                !panel.isConnected
            ) return;

            if (error) throw error;

            container.replaceChildren();

            if (!data?.length) {
                container.appendChild(
                    element(
                        "p",
                        "Aucun paiement déclaré."
                    )
                );

                return;
            }

            const labels = {
                pending: "En attente de validation",
                paid: "Validé",
                failed: "Refusé",
                cancelled: "Annulé",
                refunded: "Remboursé"
            };

            data.forEach(payment => {
                const card = element(
                    "div",
                    undefined,
                    "akd-plan-card"
                );

                const state = element(
                    "strong",
                    labels[payment.status] ||
                    payment.status
                );

                state.style.color =
                    payment.status === "paid"
                        ? "#86efac"
                        : payment.status === "failed"
                        ? "#fca5a5"
                        : "#d4af37";

                card.append(
                    element(
                        "h3",
                        money(payment.amount_fcfa)
                    ),
                    state,
                    element(
                        "p",
                        Number(
                            payment.questions_purchased || 0
                        ) + " questions"
                    ),
                    element(
                        "p",
                        "Référence : " +
                        (payment.submitted_reference || "—")
                    )
                );

                if (payment.submitted_at) {
                    card.appendChild(
                        element(
                            "p",
                            new Date(payment.submitted_at)
                                .toLocaleString("fr-FR", {
                                    timeZone: "Africa/Dakar"
                                })
                        )
                    );
                }

                if (payment.review_note) {
                    card.appendChild(
                        element("p", payment.review_note)
                    );
                }

                container.appendChild(card);
            });

        } catch {
            if (
                currentVersion !== version ||
                !panel.isConnected
            ) return;

            container.replaceChildren(
                element(
                    "p",
                    "Historique indisponible. " +
                    "Veuillez actualiser."
                )
            );
        }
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

        panel.querySelector(
            "#akd-wave-history"
        ).replaceChildren();

        refresh.disabled = true;

        status.textContent =
            "Chargement des offres...";

        try {
            if (!db()) {
                throw new Error("LOGIN_REQUIRED");
            }

            const { data, error } = await db().rpc(
                "akd_get_wave_plans"
            );

            if (
                requestVersion !== version ||
                !panel.isConnected
            ) return;

            if (error) throw error;

            if (!Array.isArray(data)) {
                throw new Error("INVALID_PLANS");
            }

            data.forEach(plan => {
                renderPlan(container, plan, panel);
            });

            const available = data.some(plan =>
                plan.purchase_enabled === true &&
                validWaveUrl(plan)
            );

            status.textContent = available
                ? "Offres actualisées."
                : "Paiements Wave en préparation.";

            panel.querySelector(
                "#akd-wave-availability"
            ).textContent = available
                ? "Wave — Disponible"
                : "Wave — En préparation";

            await loadHistory(panel);

        } catch {
            if (
                requestVersion !== version ||
                !panel.isConnected
            ) return;

            container.replaceChildren();

            status.textContent =
                "Impossible de charger les offres.";

        } finally {
            if (
                requestVersion === version &&
                panel.isConnected
            ) {
                refresh.disabled = false;
            }
        }
    }

    function open() {
        close();

        const panel = element("section");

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
                    style="display:grid;gap:15px;">
                </div>

                <div class="akd-payment-methods">
                    <h3>Moyens de paiement</h3>

                    <div class="akd-payment-wave"
                        id="akd-wave-availability">
                        Wave — En préparation
                    </div>

                    <div class="akd-payment-orange">
                        Orange Money — En préparation
                    </div>
                </div>

                <p class="akd-plans-notice">
                    Les crédits sont attribués après
                    vérification du paiement.
                    Ne communiquez jamais votre
                    code secret Wave.
                </p>

                <h2>Mes paiements</h2>

                <button type="button"
                    id="akd-wave-refresh"
                    style="
                        width:100%;
                        padding:12px;
                        background:#d4af37;
                        color:#10291f;
                        border:0;
                        border-radius:8px;
                        font-weight:bold;
                    ">
                    Actualiser mes paiements
                </button>

                <div id="akd-wave-history"
                    style="
                        display:grid;
                        gap:12px;
                        margin-top:12px;
                    ">
                </div>

            </div>
        `;

        document.body.appendChild(panel);

        panel.querySelector(
            "#akd-plans-close"
        ).onclick = close;

        panel.querySelector(
            "#akd-plans-refresh"
        ).onclick = () => loadPlans(panel);

        panel.querySelector(
            "#akd-wave-refresh"
        ).onclick = () => loadHistory(panel);

        loadPlans(panel);
    }

    function watchSession() {
        const client = db();

        if (!client || subscription) return;

        const { data } =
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

        subscription = data.subscription;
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
