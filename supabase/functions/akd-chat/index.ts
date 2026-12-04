Deno.serve(async (req) => {
  const reply = (data: object, status = 200) =>
    Response.json(data, { status });

  if (req.method !== "POST") {
    return reply({ error: "POST_REQUIRED" }, 405);
  }

  const testKey = Deno.env.get("AKD_TEST_KEY");

  if (!testKey ||
      req.headers.get("x-akd-test-key") !== testKey) {
    return reply({ error: "ACCESS_DENIED" }, 403);
  }

  const key = Deno.env.get("GEMINI_API_KEY")?.trim();

  if (!key) {
    return reply({ error: "GEMINI_KEY_MISSING" }, 500);
  }

  try {
    const res = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": key
        },
        body: JSON.stringify({
          contents: [{
            parts: [{
              text: "Reponds uniquement : Connexion AKD IA reussie."
            }]
          }]
        })
      }
    );

    if (!res.ok) {
      return reply({
        success: false,
        error: "GEMINI_API_ERROR",
        google_status: res.status
      }, 502);
    }

    const data = await res.json();

    const answer = data.candidates?.[0]?.content?.parts
      ?.filter((p: any) => !p.thought)
      ?.map((p: any) => p.text || "")
      .join("");

    return reply({
      success: Boolean(answer),
      assistant: "ABDOUL KHADRE DIOP IA",
      answer: answer || "Reponse vide"
    });

  } catch (error) {
    return reply({
      success: false,
      error: "CONNECTION_OR_RUNTIME_ERROR",
      type: error instanceof Error
        ? error.name : "UnknownError"
    }, 500);
  }
});
