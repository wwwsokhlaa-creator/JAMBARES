
/* JAMBARE - AKD IA PREMIUM - COMMANDES WAVE */

window.AKDPlans = (() => {
    "use strict";

    let version = 0;
    let historyVersion = 0;
    let subscription = null;
    let busy = false;

    const db = () => window.supabaseClient;

    function close() {
        version++;
        historyVersion++;
        busy = false;

        document.getElementById(
            "akd-plans-panel"
        )?.remove();
    }

    function money(value) {
        return Number(value)
            .toLocaleString("fr-FR") + " FCFA";
    }

    function duration(hours) {
        const h = Number(hours);

        return h > 24 && h % 24 === 0
            ? (h / 24) + " jours"
            : h + " heures";
    }

    function date(value) {
        return new Date(value)
            .toLocaleString("fr-FR", {
                timeZone: "Africa/Dakar"
            });
    }

    function node(tag, text, className) {
        const el = document.createElement(tag);

        if (text !== undefined) {
            el.textContent = text;
        }

        if (className) {
            el.className = className;
        }

        return el;
    }

    function button(text, background, color) {
        const el = node("button", text);

        el.type = "button";

        Object.assign(el.style, {
            width: "100%",
            padding: "13px",
            border: "0",
            borderRadius: "9px",
            fontWeight: "bold",
            marginTop: "10px",
            background,
            color
        });

        return el;
    }

    function input(placeholder, type = "text") {
        const el = node("input");

        el.type = type;
        el.placeholder = placeholder;
        el.autocomplete = "off";
        el.setAttribute("aria-label", placeholder);

        Object.assign(el.style, {
            width: "100%",
            boxSizing: "border-box",
            padding: "13px",
            marginTop: "10px",
            border: "1px solid #718477",
            borderRadius: "8px"
        });

        return el;
    }

    function valid(panel, current) {
        return panel.isConnected &&
            current === version;
    }

    function validWaveUrl(url, amount) {
        try {
            return url ===
                "https://pay.wave.com/m/" +
                "M_sn_bpLC-zi4xalB/c/sn/?amount=" +
                String(amount);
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

            INVALID_PHONE:
                "Numero de telephone incorrect.",

            INVALID_REFERENCE:
                "Reference Wave incorrecte.",

            PLAN_UNAVAILABLE:
                "Cette offre est indisponible.",

            INVALID_PAYMENT_LINK:
                "Lien de paiement indisponible.",

            ORDER_NOT_FOUND:
                "Commande introuvable.",

            INVALID_ORDER:
                "Commande non valide.",

            ALREADY_SUBMITTED:
                "Paiement deja declare.",

            REFERENCE_ALREADY_USED:
                "Reference deja utilisee.",

            TOO_MANY_PENDING_PAYMENTS:
                "Vous avez deja trois commandes en attente."
        };

        for (const key of Object.keys(errors)) {
            if (message.includes(key)) {
                return errors[key];
            }
        }

        return "Operation impossible. Actualisez.";
    }

    function renderPlan(container, plan, panel) {
        const card = node(
            "div", undefined, "akd-plan-card"
        );

        card.append(
            node("h3", plan.name),
            node(
                "div",
                money(plan.price_fcfa),
                "akd-plan-price"
            ),
            node(
                "p",
                Number(plan.question_limit)
                    .toLocaleString("fr-FR") +
                " questions"
            ),
            node(
                "p",
                "Validite : " +
                duration(plan.duration_hours)
            )
        );

        const enabled =
            plan.purchase_enabled === true &&
            validWaveUrl(
                plan.wave_payment_url,
                plan.price_fcfa
            );

        const create = button(
            enabled
                ? "Creer ma commande"
                : "Bientot disponible",
            enabled ? "#d4af37" : "#52635a",
            enabled ? "#10291f" : "#ffffff"
        );

        create.disabled = !enabled;

        container.appendChild(card);

        if (!enabled) {
            card.appendChild(create);
            return;
        }

        const phone = input(
            "Numero Wave : +221...", "tel"
        );

        phone.maxLength = 20;

        const status = node("p", "");

        status.setAttribute("role", "status");

        card.append(
            node(
                "p",
                "Numero du compte Wave qui effectuera le paiement"
            ),
            phone,
            create,
            status
        );

        create.onclick = async () => {
            if (busy) return;

            const value = phone.value
                .trim()
                .replace(/\s/g, "");

            if (!/^(\+221|221)?[0-9]{9}$/.test(value)) {
                status.textContent =
                    "Saisissez un numero senegalais valide.";
                return;
            }

            if (!window.confirm(
                "Creer une commande de " +
                money(plan.price_fcfa) + " ?"
            )) return;

            const current = version;

            busy = true;
            create.disabled = true;
            phone.disabled = true;

            status.textContent =
                "Creation de la commande...";

            try {
                const { data, error } =
                    await db().rpc(
                        "akd_create_wave_order",
                        {
                            p_plan_code: plan.code,
                            p_payer_phone: value
                        }
                    );

                if (!valid(panel, current)) return;

                if (error) throw error;

                if (
                    data?.success !== true ||
                    !data.order_id
                ) {
                    throw new Error("ORDER_FAILED");
                }

                status.textContent =
                    "Commande creee. Retrouvez-la " +
                    "dans Mes paiements.";

                phone.value = "";

                await loadHistory(panel);

                if (!valid(panel, current)) return;

                panel.querySelector(
                    "#akd-wave-history"
                ).scrollIntoView({
                    behavior: "smooth"
                });

            } catch (error) {
                if (!valid(panel, current)) return;

                status.textContent =
                    errorMessage(error);

            } finally {
                if (valid(panel, current)) {
                    busy = false;
                    create.disabled = false;
                    phone.disabled = false;
                }
            }
        };
    }

    function renderOrder(
        container, payment, panel, plans
    ) {
        const card = node(
            "div", undefined, "akd-plan-card"
        );

        const labels = {
            pending: "En attente de validation",
            paid: "Valide",
            failed: "Refuse",
            cancelled: "Annule",
            refunded: "Rembourse"
        };

        const awaitingReference =
            payment.status === "pending" &&
            !payment.submitted_reference &&
            payment.order_created_at;

        const expired =
            payment.order_expires_at &&
            Date.parse(payment.order_expires_at)
                <= Date.now();

        const state = node(
            "strong",
            awaitingReference
                ? expired
                    ? "Commande expiree"
                    : "En attente de paiement"
                : labels[payment.status] ||
                    payment.status
        );

        state.style.color =
            payment.status === "paid"
                ? "#86efac"
                : payment.status === "failed"
                ? "#fca5a5"
                : "#d4af37";

        card.append(
            node(
                "h3",
                money(payment.amount_fcfa)
            ),
            state,
            node(
                "p",
                payment.questions_purchased +
                " questions"
            ),
            node(
                "p",
                "Commande : " + payment.id
            )
        );

        card.style.overflowWrap = "anywhere";

        if (payment.order_created_at) {
            card.appendChild(
                node(
                    "p",
                    "Creation : " +
                    date(payment.order_created_at)
                )
            );
        }

        if (payment.submitted_reference) {
            card.appendChild(
                node(
                    "p",
                    "Reference : " +
                    payment.submitted_reference
                )
            );
        }

        if (payment.review_note) {
            card.appendChild(
                node("p", payment.review_note)
            );
        }

        container.appendChild(card);

        if (!awaitingReference) return;

        const plan = plans.find(p =>
            p.code === payment.plan_code &&
            Number(p.price_fcfa) ===
                Number(payment.amount_fcfa) &&
            p.purchase_enabled === true
        );

        if (payment.order_expires_at) {
            card.appendChild(
                node(
                    "p",
                    "Paiement avant : " +
                    date(payment.order_expires_at)
                )
            );
        }

        if (
            !expired &&
            plan &&
            validWaveUrl(
                plan.wave_payment_url,
                payment.amount_fcfa
            )
        ) {
            const pay = button(
                "Payer avec Wave",
                "#1da1f2",
                "#ffffff"
            );

            pay.onclick = () => {
                if (
                    Date.parse(
                        payment.order_expires_at
                    ) <= Date.now()
                ) {
                    window.alert(
                        "Commande expiree."
                    );
                    return;
                }

                if (!window.confirm(
                    "Payer " +
                    money(payment.amount_fcfa) +
                    " avec le numero Wave declare ? " +
                    "Ne payez pas deux fois."
                )) return;

                window.open(
                    plan.wave_payment_url,
                    "_blank",
                    "noopener,noreferrer"
                );
            };

            card.appendChild(pay);
        }

        const reference = input(
            "Reference de transaction Wave"
        );

        reference.maxLength = 100;

        const submit = button(
            "Declarer mon paiement",
            "#166534",
            "#ffffff"
        );

        const status = node("p", "");

        status.setAttribute("role", "status");

        card.append(
            node(
                "p",
                "Si vous avez deja paye, " +
                "saisissez la reference du recu."
            ),
            reference,
            submit,
            status
        );

        submit.onclick = async () => {
            if (busy) return;

            const value = reference.value
                .trim()
                .toUpperCase();

            if (!/^[A-Z0-9_-]{5,100}$/.test(value)) {
                status.textContent =
                    "Reference incorrecte.";
                return;
            }

            if (!window.confirm(
                "Confirmer cette declaration ?"
            )) return;

            const current = version;

            busy = true;
            submit.disabled = true;
            reference.disabled = true;

            status.textContent =
                "Envoi de la declaration...";

            try {
                const { data, error } =
                    await db().rpc(
                        "akd_submit_wave_order",
                        {
                            p_order_id: payment.id,
                            p_reference: value
                        }
                    );

                if (!valid(panel, current)) return;

                if (error) throw error;

                if (data?.success !== true) {
                    throw new Error("SUBMIT_FAILED");
                }

                await loadHistory(panel);

            } catch (error) {
                if (!valid(panel, current)) return;

                status.textContent =
                    errorMessage(error);

            } finally {
                if (valid(panel, current)) {
                    busy = false;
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

        const current = version;
        const history = ++historyVersion;

        const active = () =>
            valid(panel, current) &&
            history === historyVersion;

        container.replaceChildren(
            node("p", "Chargement des commandes...")
        );

        try {
            const client = db();

            const {
                data: authData,
                error: authError
            } = await client.auth.getUser();

            if (authError || !authData?.user) {
                throw new Error("LOGIN_REQUIRED");
            }

            if (!active()) return;

            const { data, error } = await client
                .from("akd_payments")
                .select(
                    "id,plan_id,amount_fcfa,status," +
                    "submitted_reference,submitted_at," +
                    "questions_purchased,review_note," +
                    "order_created_at,order_expires_at"
                )
                .eq("user_id", authData.user.id)
                .eq("payment_method", "wave")
                .eq("verification_method", "manual")
                .order("created_at", {
                    ascending: false
                })
                .limit(100);

            if (!active()) return;

            if (error) throw error;

            container.replaceChildren();

            if (!data?.length) {
                container.appendChild(
                    node(
                        "p",
                        "Aucun paiement declare."
                    )
                );

                return;
            }

            const { data: planRows } = await client
                .from("akd_plans")
                .select("id,code")
                .eq("is_active", true);

            if (!active()) return;

            const plans = panel.wavePlans || [];

            data.forEach(payment => {
                const plan = (planRows || [])
                    .find(p => p.id === payment.plan_id);

                payment.plan_code =
                    plan?.code || null;

                renderOrder(
                    container,
                    payment,
                    panel,
                    plans
                );
            });

        } catch {
            if (!active()) return;

            container.replaceChildren(
                node(
                    "p",
                    "Historique indisponible. Actualisez."
                )
            );
        }
    }

    async function loadPlans(panel) {
        if (busy) return;

        const current = ++version;

        const container = panel.querySelector(
            "#akd-dynamic-plans"
        );

        const status = panel.querySelector(
            "#akd-plans-status"
        );

        const refresh = panel.querySelector(
            "#akd-plans-refresh"
        );

        refresh.disabled = true;

        container.replaceChildren();

        panel.wavePlans = [];

        panel.querySelector(
            "#akd-wave-history"
        ).replaceChildren();

        status.textContent =
            "Chargement des offres...";

        try {
            const { data, error } = await db().rpc(
                "akd_get_wave_plans"
            );

            if (!valid(panel, current)) return;

            if (error) throw error;

            if (!Array.isArray(data)) {
                throw new Error("INVALID_PLANS");
            }

            panel.wavePlans = data;

            data.forEach(plan =>
                renderPlan(
                    container, plan, panel
                )
            );

            const available = data.some(plan =>
                plan.purchase_enabled === true &&
                validWaveUrl(
                    plan.wave_payment_url,
                    plan.price_fcfa
                )
            );

            status.textContent = available
                ? "Offres actualisees."
                : "Paiements Wave en preparation.";

            panel.querySelector(
                "#akd-wave-availability"
            ).textContent = available
                ? "Wave - Disponible"
                : "Wave - En preparation";

            await loadHistory(panel);

        } catch {
            if (!valid(panel, current)) return;

            status.textContent =
                "Impossible de charger les offres.";

        } finally {
            if (valid(panel, current)) {
                refresh.disabled = false;
            }
        }
    }

    function open() {
        close();

        const panel = node("section");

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
                        width:100%;
                        padding:13px;
                        border:0;
                        border-radius:9px;
                        background:#d4af37;
                        color:#10291f;
                        font-weight:bold;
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
                        padding:13px;
                        border:0;
                        border-radius:9px;
                        background:#d4af37;
                        color:#10291f;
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
        ).onclick = () => {
            if (!busy) loadHistory(panel);
        };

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
