import { SYSTEM_PROMPT } from "./prompts";
import type {
  AgentHistoryMessage,
  AgentRunEvent,
  AgentRunResult,
  ChatMessage,
  ModelToolSpec,
  ToolCall,
  ToolExecutionTrace,
} from "./types";
import { OpenRouterClient } from "../model/openrouter";
import { ToolRegistry } from "../tools/registry";

export interface AgentOrchestratorOptions {
  modelClient: OpenRouterClient;
  toolRegistry: ToolRegistry;
  dataDir: string;
  maxSteps: number;
  toolTimeoutMs: number;
}

export interface AgentRunInput {
  userId: string;
  message: string;
  history?: AgentHistoryMessage[];
  onEvent?: (event: AgentRunEvent) => void;
}

function safeParseJson(input: string): Record<string, unknown> {
  if (!input || input.trim().length === 0) {
    return {};
  }

  try {
    const parsed = JSON.parse(input);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    return parsed as Record<string, unknown>;
  } catch {
    return {};
  }
}

function normalizeFinalResponse(messages: ChatMessage[]): string {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message.role === "assistant" && message.content.trim().length > 0) {
      return message.content.trim();
    }
  }

  return "No final response generated.";
}

function normalizeHistoryMessages(history: AgentHistoryMessage[] | undefined): ChatMessage[] {
  if (!Array.isArray(history) || history.length === 0) {
    return [];
  }

  return history
    .filter((message) => message && (message.role === "user" || message.role === "assistant"))
    .map((message) => ({
      role: message.role,
      content: typeof message.content === "string" ? message.content.trim() : "",
    }))
    .filter((message) => message.content.length > 0);
}

function buildToolAvailabilitySystemMessage(toolSpecs: ModelToolSpec[]): string {
  const lines = toolSpecs.map(
    (tool) => `- ${tool.function.name}: ${tool.function.description}`,
  );
  return [
    "Available runtime tools (authoritative list):",
    ...(lines.length > 0 ? lines : ["- (none registered)"]),
    "Constraint: Never claim capabilities outside this list except normal text reasoning.",
  ].join("\n");
}

function isToolInventoryQuestion(message: string): boolean {
  const normalized = message.trim().toLowerCase();
  if (!normalized) {
    return false;
  }

  const asksForTools =
    (normalized.includes("what") || normalized.includes("which") || normalized.includes("list")) &&
    (normalized.includes("tool") || normalized.includes("capabilit"));

  const asksAboutAvailability =
    (normalized.includes("do you have") || normalized.includes("available")) &&
    (normalized.includes("tool") || normalized.includes("capabilit"));

  return asksForTools || asksAboutAvailability;
}

function formatToolInventoryResponse(toolSpecs: ModelToolSpec[]): string {
  if (toolSpecs.length === 0) {
    return "No runtime tools are currently registered.";
  }

  const lines = toolSpecs.map(
    (tool, index) => `${index + 1}. ${tool.function.name} - ${tool.function.description}`,
  );

  return `Available runtime tools:\n${lines.join("\n")}`;
}

export class AgentOrchestrator {
  private readonly modelClient: OpenRouterClient;
  private readonly toolRegistry: ToolRegistry;
  private readonly dataDir: string;
  private readonly maxSteps: number;
  private readonly toolTimeoutMs: number;

  constructor(options: AgentOrchestratorOptions) {
    this.modelClient = options.modelClient;
    this.toolRegistry = options.toolRegistry;
    this.dataDir = options.dataDir;
    this.maxSteps = options.maxSteps;
    this.toolTimeoutMs = options.toolTimeoutMs;
  }

  async run(input: AgentRunInput): Promise<AgentRunResult> {
    const toolSpecs = this.toolRegistry.getModelToolSpecs();
    const priorMessages = normalizeHistoryMessages(input.history);
    const messages: ChatMessage[] = [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "system", content: buildToolAvailabilitySystemMessage(toolSpecs) },
      ...priorMessages,
      { role: "user", content: input.message },
    ];
    const traces: ToolExecutionTrace[] = [];

    if (isToolInventoryQuestion(input.message)) {
      const finalResponse = formatToolInventoryResponse(toolSpecs);
      messages.push({ role: "assistant", content: finalResponse });
      return {
        finalResponse,
        traces,
        messages,
      };
    }

    input.onEvent?.({
      type: "status",
      message: "Agent started reasoning.",
    });

    for (let step = 1; step <= this.maxSteps; step += 1) {
      const assistantMessage = await this.modelClient.complete(
        messages,
        toolSpecs,
      );
      messages.push(assistantMessage);

      const toolCalls = assistantMessage.tool_calls ?? [];
      if (toolCalls.length === 0) {
        input.onEvent?.({
          type: "status",
          message: "Agent generated final response.",
        });
        return {
          finalResponse: normalizeFinalResponse(messages),
          traces,
          messages,
        };
      }

      input.onEvent?.({
        type: "status",
        message:
          toolCalls.length === 1
            ? "Agent selected 1 tool call."
            : `Agent selected ${toolCalls.length} tool calls.`,
      });

      for (const toolCall of toolCalls) {
        const trace = await this.executeToolCall(
          step,
          toolCall,
          input.userId,
          messages,
          input.onEvent,
        );
        traces.push(trace);
      }
    }

    input.onEvent?.({
      type: "status",
      message: "Agent stopped at maximum tool steps.",
    });

    return {
      finalResponse:
        "Stopped after maximum tool steps. Refine the request or run again with higher limits.",
      traces,
      messages,
    };
  }

  private async executeToolCall(
    step: number,
    toolCall: ToolCall,
    userId: string,
    messages: ChatMessage[],
    onEvent?: (event: AgentRunEvent) => void,
  ): Promise<ToolExecutionTrace> {
    const rawArgs = safeParseJson(toolCall.function.arguments);
    const startedAt = Date.now();
    const toolDisplayName = this.toolRegistry.getToolDisplayName(
      toolCall.function.name,
    );

    onEvent?.({
      type: "tool_start",
      step,
      toolCallId: toolCall.id,
      toolName: toolCall.function.name,
      toolDisplayName,
      args: rawArgs,
    });

    try {
      const result = await this.toolRegistry.execute(
        toolCall.function.name,
        rawArgs,
        {
          userId,
          dataDir: this.dataDir,
        },
        this.toolTimeoutMs,
      );

      messages.push({
        role: "tool",
        name: toolCall.function.name,
        tool_call_id: toolCall.id,
        content: JSON.stringify({ ok: true, result }),
      });

      const durationMs = Date.now() - startedAt;
      onEvent?.({
        type: "tool_result",
        step,
        toolCallId: toolCall.id,
        toolName: toolCall.function.name,
        toolDisplayName,
        ok: true,
        result,
        durationMs,
      });

      return {
        step,
        toolCallId: toolCall.id,
        toolName: toolCall.function.name,
        toolDisplayName,
        args: rawArgs,
        ok: true,
        result,
      };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Unknown tool execution error.";
      const failureResult = { ok: false, error: errorMessage };

      messages.push({
        role: "tool",
        name: toolCall.function.name,
        tool_call_id: toolCall.id,
        content: JSON.stringify(failureResult),
      });

      const durationMs = Date.now() - startedAt;
      onEvent?.({
        type: "tool_result",
        step,
        toolCallId: toolCall.id,
        toolName: toolCall.function.name,
        toolDisplayName,
        ok: false,
        result: failureResult,
        durationMs,
      });

      return {
        step,
        toolCallId: toolCall.id,
        toolName: toolCall.function.name,
        toolDisplayName,
        args: rawArgs,
        ok: false,
        result: failureResult,
      };
    }
  }
}
