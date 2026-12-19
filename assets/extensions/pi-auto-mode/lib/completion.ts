import type { CompletionOptions, CompletionRequest } from "./classifier.ts";

/**
 * Request LLM của bộ phân loại theo dạng streamSimple/completeSimple của pi-ai. Dùng chung cho extension, pi-agent và
 * scripts/eval-auto-mode.mjs để cả ba gửi cùng một request.
 */

export interface ClassifierModel {
  reasoning?: boolean;
  thinkingLevelMap?: Record<string, string | null | undefined>;
}

const LEVELS = ["off", "minimal", "low", "medium", "high", "xhigh", "max"];

/**
 * Mức suy luận thấp nhất model nhận: "off" khi tắt được. Model luôn suy luận (Sonnet 5.5: off và minimal là null) mà
 * không gửi mức nào thì pi-ai dùng effort "high", nên giai đoạn 1 gửi mức thấp nhất còn lại.
 */
export function lowestReasoning(model: ClassifierModel): string {
  if (!model.reasoning) return "off";
  const map = model.thinkingLevelMap ?? {};
  return LEVELS.find((level) => map[level] !== null) ?? "off";
}

type Block = Record<string, unknown> & { type?: unknown; text?: unknown; cache_control?: unknown };

// Claude chấp nhận tối đa 4 dấu, kể cả dấu tự động ở cấp request.
// Chỉ đếm metadata của các khối, không dò chuỗi trong nội dung tool.
function cacheSlotsUsed(payload: Block, messages: Block[]): number {
  const count = (blocks: unknown): number => Array.isArray(blocks)
    ? blocks.filter((block) => block?.cache_control).length : 0;
  return Number(!!payload.cache_control) + count(payload.system) + count(payload.tools) +
    messages.reduce((n, message) => n + count(message?.content), 0);
}

// buildTranscript ghi một JSON trên mỗi dòng. Tách từ đầu để các ranh giới đã
// ghi vào cache vẫn khớp khi lịch sử dài thêm. Giữ meta và lệnh cuối cùng nhau.
// Giới hạn số khối, không cắt nội dung kể cả khi lịch sử có hàng nghìn lệnh.
function transcriptParts(text: string): string[] {
  if (!text.startsWith("<transcript>\n") || !text.endsWith("\n</transcript>")) return [text];
  const lines = text.split("\n");
  const action = lines.length - 2;
  const tail = lines[action - 1]?.startsWith('{"meta":') ? action - 1 : action;
  if (tail <= 1) return [text];
  const history = lines.slice(1, Math.min(tail, 129));
  history[0] = lines[0] + "\n" + history[0];
  return [...history.map(line => line + "\n"), lines.slice(history.length + 1).join("\n")];
}

/** Dấu cuối cho hai bước duyệt cùng hành động, dấu trước cho các hành động kế tiếp. */
export function cacheBeforeSuffix(payload: unknown, suffix: string): unknown {
  const messages = (payload as { messages?: unknown } | undefined)?.messages;
  if (!Array.isArray(messages)) return undefined;
  for (let index = messages.length - 1; index >= 0; index--) {
    const message = messages[index] as { role?: unknown; content?: unknown };
    if (message?.role !== "user") continue;
    const blocks = Array.isArray(message.content) ? (message.content as Block[]) : [];
    const last = blocks.at(-1);
    const transcript = blocks.at(-2);
    if (last?.type !== "text" || last.text !== suffix || !last.cache_control ||
        transcript?.type !== "text" || typeof transcript.text !== "string") return undefined;
    const { cache_control, ...plain } = last;
    const content = blocks.slice(0, -2);
    const spare = cacheSlotsUsed(payload as Block, messages) < 4;
    const parts = spare ? transcriptParts(transcript.text) : [transcript.text];
    const tail = parts.pop();
    for (const text of parts) content.push({ type: "text", text });
    const prefix = content.at(-1);
    if (spare && prefix?.type === "text" && !prefix.cache_control &&
        (parts.length || (typeof prefix.text === "string" && /^<(?:user_instructions|root_user_messages)>/u.test(prefix.text)
          && transcript.text.startsWith("<transcript>")))) {
      content[content.length - 1] = { ...prefix, cache_control };
    }
    content.push({ ...transcript, text: tail, cache_control }, plain);
    const copy = [...messages];
    copy[index] = { ...message, content };
    return { ...(payload as object), messages: copy };
  }
  return undefined;
}

/**
 * Context và options cho một request: một tin nhắn user gồm các khối (chỉ dẫn, transcript) rồi câu dặn của giai đoạn.
 * Mỗi lần phân loại là một request độc lập, nên tắt message threads của pi-ai (từ 1.5.1 request có sessionId sẽ tạo
 * một thread trên server mà không lượt nào nối tiếp); sessionId vẫn cần cho prompt cache.
 */
export function completionRequest(model: ClassifierModel, request: CompletionRequest, options: CompletionOptions, cacheKey: string) {
  const reasoning = !options.reasoning || options.reasoning === "off" ? lowestReasoning(model) : options.reasoning;
  return {
    context: {
      systemPrompt: request.systemPrompt,
      messages: [{
        role: "user" as const,
        content: [...request.blocks, request.suffix].map((text) => ({ type: "text" as const, text })),
        timestamp: Date.now(),
      }],
    },
    options: {
      maxTokens: options.maxTokens, signal: options.signal, sessionId: cacheKey, cacheRetention: "short" as const,
      disableContinuation: true,
      ...(reasoning !== "off" ? { reasoning } : {}),
      onPayload: (payload: unknown) => cacheBeforeSuffix(payload, request.suffix),
    },
  };
}

/** Văn bản trả lời; request lỗi hoặc bị huỷ thì ném lỗi (bộ phân loại chặn). */
export function completionText(message: { stopReason?: string; errorMessage?: string; content: { type: string }[] }): string {
  if (message.stopReason === "error" || message.stopReason === "aborted") {
    throw new Error(message.errorMessage || `classifier request ${message.stopReason}`);
  }
  return message.content.filter((part) => part.type === "text").map((part) => (part as { type: string; text: string }).text).join("");
}
