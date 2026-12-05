
window.AKD = (() => {
  let supabase = null;

  function init(client) {
    supabase = client;
  }

  function getClient() {
    if (!supabase) {
      throw new Error("AKD IA non initialisee");
    }
    return supabase;
  }

  async function getBalance() {
    const { data, error } = await getClient()
      .rpc("akd_get_balance");

    if (error) throw error;
    return data;
  }

  async function ask(
    question,
    conversationId = null,
    requestId = crypto.randomUUID()
  ) {
    const text = String(question || "").trim();

    if (!text || text.length > 2000) {
      throw new Error("Question invalide");
    }

    const client = getClient();

    const { data: sessionData } =
      await client.auth.getSession();

    const session = sessionData?.session;

    if (!session) {
      throw new Error("Connexion obligatoire");
    }

    const { data, error } =
      await client.functions.invoke("akd-chat", {
        headers: {
          Authorization:
            "Bearer " + session.access_token
        },
        body: {
          question: text,
          conversation_id: conversationId,
          request_id: requestId
        }
      });

    if (error) {
      let details = null;

      try {
        details = await error.context?.json();
      } catch {}

      const messages = {
        IA_DISABLED: "AKD IA est en preparation.",
        QUOTA_EXHAUSTED: "Quota quotidien epuise.",
        LOGIN_REQUIRED: "Connectez-vous.",
        INVALID_SESSION: "Session expiree.",
        DUPLICATE_REQUEST: "Question deja transmise."
      };

      throw new Error(
        messages[details?.error] ||
        details?.message ||
        "AKD IA est temporairement indisponible."
      );
    }

    return data;
  }

  async function getConversations() {
    const { data, error } = await getClient()
      .from("akd_conversations")
      .select("id,title,created_at,updated_at")
      .order("updated_at", { ascending: false });

    if (error) throw error;
    return data || [];
  }

  async function getMessages(conversationId) {
    const { data, error } = await getClient()
      .from("akd_messages")
      .select("id,role,content,topic,created_at")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: true });

    if (error) throw error;
    return data || [];
  }

  async function deleteConversation(id) {
    const { error } = await getClient()
      .from("akd_conversations")
      .delete()
      .eq("id", id);

    if (error) throw error;
    return true;
  }

  return {
    init,
    ask,
    getBalance,
    getConversations,
    getMessages,
    deleteConversation
  };
})();
