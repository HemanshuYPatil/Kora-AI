export type ChatRole = "system" | "user" | "assistant" | "tool";

export interface ToolCall {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string;
  };
}

export interface ChatMessage {
  role: ChatRole;
  content: string;
  name?: string;
  tool_call_id?: string;
  tool_calls?: ToolCall[];
}

export interface ModelToolSpec {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export interface ToolContext {
  userId: string;
  dataDir: string;
}

export interface ToolExecutionTrace {
  step: number;
  toolCallId: string;
  toolName: string;
  toolDisplayName?: string;
  args: Record<string, unknown>;
  ok: boolean;
  result: unknown;
}

export interface AgentHistoryMessage {
  role: "user" | "assistant";
  content: string;
}

export type AgentRunEvent =
  | {
      type: "status";
      message: string;
    }
  | {
      type: "tool_start";
      step: number;
      toolCallId: string;
      toolName: string;
      toolDisplayName?: string;
      args: Record<string, unknown>;
    }
  | {
      type: "tool_result";
      step: number;
      toolCallId: string;
      toolName: string;
      toolDisplayName?: string;
      ok: boolean;
      result: unknown;
      durationMs: number;
    };

export interface AgentRunResult {
  finalResponse: string;
  traces: ToolExecutionTrace[];
  messages: ChatMessage[];
}
