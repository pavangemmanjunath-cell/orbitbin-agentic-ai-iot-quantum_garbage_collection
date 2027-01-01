// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// A stand-in AI provider for the integration tests: an OpenAI-compatible
// /v1/chat/completions that answers with fixed rules, so every agent path can be tested with
// no real key, no cost and the same result every time.
//
// Rules: if the last message is a tool result, answer with text that quotes it. Otherwise find
// the first topic in the user's words whose tool this agent has, and call that tool. An agent
// with no matching tool answers with text. It records every request, so the tests can check
// which key was sent, from which page, and which tools each agent was offered.
import http from "node:http";

const TOPICS = [
  [/report a pile/i, ["street_agent", "website_report_pile"]],
  [/greenlane|private company/i, ["greenlane_haul", "website_get_quote"]],
  [/\byards?\b|fire risk/i, ["yards_and_energy", "website_get_yards"]],
  [/route|kilomet/i, ["field_agent", "website_compare_routes"]],
  [/street spot|bags left/i, ["street_agent", "website_get_street_spots"]],
  [/\bcost|\bprice/i, ["booking_agent", "website_check_pickup", "website_get_quote"]],
  [/\bregion\b/i, ["region_agent", "website_get_region"]],
];
const ARGS = {
  website_get_region: { region: "east" },
  website_compare_routes: { region: "north", households: 10 },
  website_check_pickup: { mode: "free_round", wet: 1 },
  website_get_quote: { region: "east", bags: 5 },
  website_report_pile: { place: "12.9716, 77.5946", bags: 3 },
};
export const MOCK_MODEL = "mock-model";

/** What to answer to one request body: {text} or {tool, args}. */
export function decide(body) {
  const messages = body.messages || [];
  const last = messages[messages.length - 1] || {};
  if (last.role === "tool") {
    const text = typeof last.content === "string" ? last.content : JSON.stringify(last.content);
    // A partner's answer arrives wrapped in layers of quoting: keep only the innermost tool output.
    const plain = text.replace(/\\+"/g, '"').replace(/\s+/g, " ");
    const inner = plain.split("The tool said: ").pop();
    return { text: `Mock answer. The tool said: ${inner.slice(0, 200)}` };
  }
  const user = [...messages].reverse().find((m) => m.role === "user");
  const words = typeof user?.content === "string" ? user.content : JSON.stringify(user?.content || "");
  const offered = new Set((body.tools || []).map((t) => t.function?.name));
  for (const [pattern, tools] of TOPICS) {
    if (!pattern.test(words)) continue;
    // Partner tools carry the partner's path when the sites share one address (hauler_greenlane_haul).
    const named = (t) => [...offered].find((o) => o === t || o?.endsWith(`_${t}`));
    const base = tools.find(named);
    if (base) return { tool: named(base), args: ARGS[base] || (base.startsWith("website_") ? {} : { request: words.slice(0, 130) }) };
  }
  return { text: "Mock answer: this agent needs no tool for that." };
}

/**
 * Start the stand-in provider.
 * :return: {url, requests, close}. url ends in /v1. requests lists every chat request.
 */
export async function startMockModel(port = 0) {
  const requests = [];
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type, anthropic-dangerous-direct-browser-access", "access-control-allow-methods": "GET, POST, OPTIONS" };
  const server = http.createServer(async (req, res) => {
    if (req.method === "OPTIONS") { res.writeHead(204, cors); res.end(); return; }
    if (req.method === "GET" && req.url.endsWith("/models")) {
      res.writeHead(200, { ...cors, "content-type": "application/json" });
      res.end(JSON.stringify({ object: "list", data: [{ id: MOCK_MODEL, object: "model" }] }));
      return;
    }
    if (req.method !== "POST" || !req.url.endsWith("/chat/completions")) { res.writeHead(404, cors); res.end(); return; }
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const body = JSON.parse(raw || "{}");
    const answer = decide(body);
    requests.push({ auth: req.headers.authorization || "", origin: req.headers.origin || "", model: body.model, stream: !!body.stream, tools: (body.tools || []).map((t) => t.function?.name), answer });
    const id = `mock-${requests.length}`;
    const message = answer.tool
      ? { role: "assistant", content: null, tool_calls: [{ id: `call_${requests.length}`, type: "function", function: { name: answer.tool, arguments: JSON.stringify(answer.args) } }] }
      : { role: "assistant", content: answer.text };
    const finish = answer.tool ? "tool_calls" : "stop";
    if (!body.stream) {
      res.writeHead(200, { ...cors, "content-type": "application/json" });
      res.end(JSON.stringify({ id, object: "chat.completion", model: body.model, choices: [{ index: 0, message, finish_reason: finish }], usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } }));
      return;
    }
    res.writeHead(200, { ...cors, "content-type": "text/event-stream", "cache-control": "no-cache" });
    const send = (delta, finishReason = null) => res.write(`data: ${JSON.stringify({ id, object: "chat.completion.chunk", model: body.model, choices: [{ index: 0, delta, finish_reason: finishReason }] })}\n\n`);
    if (answer.tool) send({ role: "assistant", tool_calls: [{ index: 0, ...message.tool_calls[0] }] });
    else { send({ role: "assistant", content: "" }); send({ content: answer.text }); }
    send({}, finish);
    res.write("data: [DONE]\n\n");
    res.end();
  });
  await new Promise((ok) => server.listen(port, "127.0.0.1", ok));
  return { url: `http://127.0.0.1:${server.address().port}/v1`, requests, close: () => new Promise((ok) => server.close(ok)) };
}
