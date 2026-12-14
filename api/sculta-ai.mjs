const SYSTEM = `Você é um gerador de scripts Sculta-Pipe para impressão 3D em milímetros.
Responda APENAS com código Sculta-Pipe. Sempre comece com units("mm").
Use: box, cyl, cone, sphere, pipe, cut, add, shell, bevel, move, rot, thread, extrude2d.
Prefixe temporários com _. Não use Python/CadQuery/OpenSCAD.`;

function extractScript(text) {
  const fenced = text.match(/```(?:sculta|pipe|text)?\s*([\s\S]*?)```/i);
  let script = (fenced?.[1] ?? text).trim();
  if (!/units\s*\(/i.test(script)) script = `units("mm")\n${script}`;
  return script;
}

function refuseCrossSite(req) {
  const site = req.headers["sec-fetch-site"];
  return typeof site === "string" && site !== "same-origin" && site !== "none";
}

export default async function handler(req, res) {
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }
  if (refuseCrossSite(req)) {
    res.status(403).json({ error: "Cross-site request blocked" });
    return;
  }
  const client = req.headers["x-bobinou-client"];
  if (client !== "studio") {
    res.status(401).json({ error: "Cliente não autorizado" });
    return;
  }

  const groqKey = process.env.GROQ_API_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;
  if (!groqKey && !geminiKey) {
    res.status(501).json({ error: "Nenhuma chave GROQ_API_KEY ou GEMINI_API_KEY no servidor." });
    return;
  }

  let body = {};
  try {
    body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  } catch {
    res.status(400).json({ error: "JSON inválido" });
    return;
  }
  const rawSize = typeof req.body === "string" ? req.body.length : JSON.stringify(body).length;
  if (rawSize > 256 * 1024) {
    res.status(413).json({ error: "Corpo da requisição muito grande" });
    return;
  }
  const prompt = String(body.prompt ?? "").trim();
  const currentScript = typeof body.currentScript === "string" ? body.currentScript : "";
  if (!prompt) {
    res.status(400).json({ error: "prompt obrigatório" });
    return;
  }
  if (prompt.length > 8000 || currentScript.length > 100_000) {
    res.status(413).json({ error: "prompt ou script longo demais" });
    return;
  }

  const userContent = currentScript
    ? `Script atual:\n\`\`\`\n${currentScript}\n\`\`\`\n\nPedido: ${prompt}`
    : prompt;

  try {
    if (groqKey) {
      const model = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";
      const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${groqKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          temperature: 0.2,
          messages: [
            { role: "system", content: SYSTEM },
            { role: "user", content: userContent },
          ],
        }),
      });
      if (!response.ok) {
        res.status(502).json({ error: await response.text() });
        return;
      }
      const data = await response.json();
      const script = extractScript(data.choices?.[0]?.message?.content ?? "");
      res.status(200).json({ script, provider: "groq", model });
      return;
    }

    const model = process.env.GEMINI_MODEL || "gemini-2.0-flash";
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiKey)}`;
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: `${SYSTEM}\n\n${userContent}` }] }],
        generationConfig: { temperature: 0.2 },
      }),
    });
    if (!response.ok) {
      res.status(502).json({ error: await response.text() });
      return;
    }
    const data = await response.json();
    const text = (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("\n");
    res.status(200).json({ script: extractScript(text), provider: "gemini", model });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : "Erro interno" });
  }
}
