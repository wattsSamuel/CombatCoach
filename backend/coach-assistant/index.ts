import "jsr:@supabase/functions-js/edge-runtime.d.ts";

Deno.serve(async request => {
  const apiKey = Deno.env.get("OPENAI_API_KEY");
  const model = Deno.env.get("OPENAI_MODEL") ?? "gpt-4o-mini";
  if (!apiKey) return new Response("Coach assistant is not configured.", { status: 503 });
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });

  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return new Response("Authentication required", { status: 401 });
  const task = await request.json().catch(() => undefined);
  if (!task || typeof task !== "object" || !["class-plan", "progress-summary"].includes(task.type)) {
    return new Response("Invalid task", { status: 400 });
  }

  const prompt = task.type === "class-plan"
    ? `Create a combat coaching class plan. Class: ${task.className || "General training"}. Duration: ${task.durationMinutes || 60} minutes. Level: ${task.level || "mixed"}. Goals: ${task.goals || "general improvement"}. Return JSON only: {title,warmup,drills,sparring,notes}. Keep the plan safe, progressive, and appropriate for group coaching.`
    : `Summarize a student's coaching progress. Student: ${task.studentName || "Student"}. Goals: ${task.goals || "not specified"}. Ratings: ${JSON.stringify(task.ratings || [])}. Coach notes: ${JSON.stringify(task.notes || [])}. Return JSON only: {summary}. Be concise, factual, and avoid medical advice.`;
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
  if (!response.ok) return new Response(`Assistant provider failed (${response.status})`, { status: 502 });
  const result = await response.json();
  const content = result.choices?.[0]?.message?.content;
  if (!content) return new Response("Assistant returned no content", { status: 502 });
  return new Response(content, {
    headers: { "Content-Type": "application/json" },
  });
});
