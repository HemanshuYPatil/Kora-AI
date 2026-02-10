import { SYSTEM_PROMPT } from "./prompts";
import type {
  AgentRunResult,
  ChatMessage,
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
    const messages: ChatMessage[] = [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: input.message },
    ];
    const traces: ToolExecutionTrace[] = [];

    for (let step = 1; step <= this.maxSteps; step += 1) {
      const assistantMessage = await this.modelClient.complete(
        messages,
        this.toolRegistry.getModelToolSpecs(),
      );
      messages.push(assistantMessage);

      const toolCalls = assistantMessage.tool_calls ?? [];
      if (toolCalls.length === 0) {
        return {
          finalResponse: normalizeFinalResponse(messages),
          traces,
          messages,
        };
      }

      for (const toolCall of toolCalls) {
        const trace = await this.executeToolCall(
          step,
          toolCall,
          input.userId,
          messages,
        );
        traces.push(trace);
      }
    }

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
  ): Promise<ToolExecutionTrace> {
    const rawArgs = safeParseJson(toolCall.function.arguments);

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

      return {
        step,
        toolName: toolCall.function.name,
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

      return {
        step,
        toolName: toolCall.function.name,
        args: rawArgs,
        ok: false,
        result: failureResult,
      };
    }
  }
}
