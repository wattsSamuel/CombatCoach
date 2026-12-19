import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json" },
});

Deno.serve(async request => {
  const model = Deno.env.get("OPENAI_MODEL") ?? "gpt-4o-mini";
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return json({ error: "Authentication required" }, 401);
  const task = await request.json().catch(() => undefined);
  if (!task || typeof task !== "object" || !["class-plan", "progress-summary", "combo"].includes(task.type)) {
    return json({ error: "Invalid assistant task" }, 400);
  }
  const apiKey = typeof task.apiKey === "string" ? task.apiKey.trim() : "";
  if (!apiKey.startsWith("sk-") || apiKey.length > 512) {
    return json({ error: "A valid user OpenAI API key is required." }, 400);
  }
  delete task.apiKey;

  const prompt = task.type === "class-plan"
    ? `Create a combat coaching class plan. Class: ${task.className || "General training"}. Duration: ${task.durationMinutes || 60} minutes. Level: ${task.level || "mixed"}. Goals: ${task.goals || "general improvement"}. Return JSON only: {title,warmup,drills,sparring,notes}. Keep the plan safe, progressive, and appropriate for group coaching.`
    : task.type === "combo"
      ? `Create one combat-sports combination using only techniques from this allowlist: ${JSON.stringify(task.availableTechniques || [])}. Style: ${task.style || "All styles"}. Difficulty: ${task.difficulty || "mixed"}. Stance: ${task.stance || "Any"}. Tempo: ${task.tempo || "Technical"}. Equipment: ${task.equipment || "Any"}. Exact step count: ${task.length || 5}. Avoid repeating techniques: ${task.avoidRepeats !== false}. Goals: ${task.goals || "a realistic sequence"}. Return JSON only: {name,techniques,notes}. The technique strings must exactly match allowlisted values, and the sequence length must match exactly.`
      : `Summarize a student's coaching progress. Student: ${task.studentName || "Student"}. Goals: ${task.goals || "not specified"}. Ratings: ${JSON.stringify(task.ratings || [])}. Coach notes: ${JSON.stringify(task.notes || [])}. Return JSON only: {summary}. Be concise, factual, and avoid medical advice.`;
  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature: 0.3,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: "You are an assistant for qualified combat-sports coaches. Return valid JSON only." },
          { role: "user", content: prompt },
        ],
      }),
    });
    if (!response.ok) {
      if (response.status === 401) return json({ error: "OpenAI rejected your API key. Replace it in Settings." }, 401);
      if (response.status === 403) return json({ error: "Your OpenAI key or project does not have access to the selected model." }, 403);
      if (response.status === 429) return json({ error: "OpenAI rate or billing limit reached. Check your OpenAI usage and billing." }, 429);
      if (response.status >= 500) return json({ error: "OpenAI is temporarily unavailable. Try again shortly." }, 503);
      return json({ error: `OpenAI rejected the request (${response.status}). Check the selected model and API key permissions.` }, 400);
    }
    const result = await response.json();
    const content = result.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content) {
      return json({ error: "The assistant returned no content." }, 502);
    }
    try {
      return json(JSON.parse(content));
    } catch {
      return json({ error: "The assistant returned invalid JSON. Try again." }, 502);
    }
  } catch {
    return json({ error: "Could not reach OpenAI. Check your connection and try again." }, 502);
  }
});
