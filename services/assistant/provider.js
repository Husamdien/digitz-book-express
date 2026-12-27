// One streamed request to an OpenAI-compatible chat endpoint.
// Shapes follow https://melious.ai/docs/reference/chat-completions.

class ProviderError extends Error {
  constructor(code, { retry = false, status } = {}) {
    super(code);
    this.code = code;
    this.status = status;
    // May another model be tried?
    this.retry = retry;
  }
}

const refused = async (response) => {
  const body = await response.json().catch(() => ({}));
  const type = body?.error?.type;
  // No balance or a bad key: another model would fail the same way.
  if (type === "billing_error" || [401, 403].includes(response.status)) {
    return new ProviderError("provider_account", { status: response.status });
  }
  return new ProviderError("provider_error", { retry: true, status: response.status });
};

// Calls onText for each piece of the answer. Returns the whole answer and the
// tools the model asks for.
const readStream = async (body, onText) => {
  const decoder = new TextDecoder();
  const calls = [];
  let buffer = "";
  let content = "";
  let finished = false;

  const handle = (line) => {
    if (!line.startsWith("data:")) return; // blank lines and keep-alives
    const data = line.slice(5).trim();
    if (data === "[DONE]") return;
    const chunk = JSON.parse(data);
    if (chunk.error) throw new ProviderError("provider_error", { retry: true });
    const choice = chunk.choices?.[0];
    if (!choice) return; // the usage chunk
    if (choice.finish_reason) finished = choice.finish_reason;
    const { content: part, tool_calls: toolCalls } = choice.delta || {};
    if (part) {
      content += part;
      onText(part);
    }
    // Arguments arrive in pieces.
    for (const piece of toolCalls || []) {
      const call = (calls[piece.index ?? 0] ||= { id: "", name: "", arguments: "" });
      if (piece.id) call.id = piece.id;
      if (piece.function?.name) call.name = piece.function.name;
      call.arguments += piece.function?.arguments || "";
    }
  };

  for await (const bytes of body) {
    buffer += decoder.decode(bytes, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop();
    lines.forEach(handle);
  }
  handle(buffer);
  if (!finished) throw new ProviderError("provider_error", { retry: true });

  return { content, toolCalls: calls.filter(Boolean), finishReason: finished };
};

const complete = async ({ config, model, messages, tools, toolChoice, signal, onText }) => {
  let response;
  try {
    response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        tools,
        tool_choice: toolChoice,
        stream: true,
        max_tokens: config.maxAnswerTokens,
        temperature: 0.3,
        ...(config.reasoningEffort && { reasoning_effort: config.reasoningEffort }),
      }),
      signal,
    });
    if (!response.ok) throw await refused(response);
    return await readStream(response.body, onText);
  } catch (error) {
    if (error instanceof ProviderError) throw error;
    if (signal.aborted) throw new ProviderError("timeout");
    throw new ProviderError("provider_error", { retry: true });
  }
};

module.exports = { complete, ProviderError };
