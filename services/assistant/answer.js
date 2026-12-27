// The conversation with the model: ask, run the tools it wants, and send the
// checked answer on as it arrives.
const { readFileSync } = require("fs");
const path = require("path");
const { complete } = require("./provider");
const { createToolbox } = require("./tools");
const { createGuard, createLineBuffer } = require("./guard");

const MAX_CALLS_PER_ROUND = 4;

// Only the Arabic prompt is sent; system-prompt.en.md is for review.
const readPrompt = () =>
  readFileSync(path.join(__dirname, "system-prompt.ar.md"), "utf8")
    .replace(/<!--[\s\S]*?-->/g, "")
    .trim();

// `emit` receives { type: "status" | "text" | "done", … }.
exports.answer = async ({ config, messages, locale, emit, signal }) => {
  const toolbox = createToolbox(config, signal);
  const guard = createGuard({ locale, allowedUrls: toolbox.sources });
  const lines = createLineBuffer((text) => emit({ type: "text", text: guard.check(text) }));
  const conversation = [{ role: "system", content: readPrompt() }, ...messages];

  let model = config.model;
  let wrote = false;

  const ask = async (toolChoice) => {
    const options = {
      config,
      messages: conversation,
      tools: toolbox.definitions,
      toolChoice,
      signal,
      onText: (part) => {
        wrote = true;
        lines.push(part);
      },
    };
    try {
      return await complete({ ...options, model });
    } catch (error) {
      // Once the reader has seen words, a second model would repeat them.
      const fallback = config.fallbackModel;
      if (!error.retry || wrote || !fallback || fallback === model) throw error;
      model = fallback;
      return complete({ ...options, model });
    }
  };

  let finishReason;
  for (let round = 0; ; round++) {
    const last = round >= config.maxToolRounds;
    const reply = await ask(last ? "none" : "auto");
    lines.flush();
    finishReason = reply.finishReason;
    const calls = last ? [] : reply.toolCalls.slice(0, MAX_CALLS_PER_ROUND);
    if (!calls.length) break;

    conversation.push({
      role: "assistant",
      content: reply.content || null,
      tool_calls: calls.map((call) => ({
        id: call.id,
        type: "function",
        function: { name: call.name, arguments: call.arguments },
      })),
    });
    for (const call of calls) {
      emit({ type: "status", tool: call.name });
      const result = await toolbox.call(call.name, call.arguments);
      conversation.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(result) });
    }
    if (reply.content) emit({ type: "text", text: "\n\n" });
  }

  emit({
    type: "done",
    model,
    refs: guard.refs,
    sources: [...toolbox.sources].map(([url, title]) => ({ url, title })),
    removed: guard.removed,
    cut: finishReason === "length",
    empty: !wrote,
  });
};
