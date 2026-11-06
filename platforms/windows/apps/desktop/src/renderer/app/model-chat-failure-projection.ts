import { isModelGatewayTimeoutError } from "../../shared/model-user-facing-error.ts";

export interface FailedAssistantProjectionInput {
  content?: string;
  reasoningSummary?: string;
}

function preserveAssistantPartial(message: FailedAssistantProjectionInput, livePartial = "") {
  const currentContent = String(message.content || "");
  const partialContent = String(livePartial || "");
  return currentContent.trim().length >= partialContent.trim().length
    ? currentContent
    : partialContent;
}

export function projectModelChatFailure(
  message: FailedAssistantProjectionInput,
  errorMessage: string,
  livePartial = ""
) {
  const preservedContent = preserveAssistantPartial(message, livePartial);
  const gatewayTimeout = isModelGatewayTimeoutError(errorMessage);
  // Design: gateway wait timeouts keep the timeout copy visible without inventing
  // a generic 「请求未能完成」 wrapper that hides the 「生成超时中断」 card branch.
  const visibleContent = preservedContent.trim()
    ? preservedContent
    : gatewayTimeout
      ? errorMessage
      : `请求未能完成：${errorMessage}`;
  const existingReasoning = String(message.reasoningSummary || "").trim();
  const reasoningSuffix = gatewayTimeout
    ? `本轮因网关/上游等待超时中断：${errorMessage}`
    : `本轮在完成前发生异常：${errorMessage}`;
  return {
    content: visibleContent,
    reasoningSummary: existingReasoning
      ? `${existingReasoning}\n\n${reasoningSuffix}`
      : reasoningSuffix,
    excludeFromModelContext: true as const
  };
}

/** Manual stop keeps any streamed progress and does not invent failure copy. */
export function projectModelChatCancellation(
  message: FailedAssistantProjectionInput,
  livePartial = ""
) {
  return {
    content: preserveAssistantPartial(message, livePartial),
    reasoningSummary: String(message.reasoningSummary || ""),
    excludeFromModelContext: true as const
  };
}
