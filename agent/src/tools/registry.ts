import type { ModelToolSpec, ToolContext } from "../agent/types";
import {
  createMcpServerFromPrompt,
  getLiveUserProfileAndSessions,
  getServerHealth,
  listGeneratedServers,
  queryLocalJsonDbReadonly,
  saveOauthConnection,
  validateGeneratedCode,
} from "./implementations";
import {
  validateCreateMcpServerArgs,
  validateEmptyObjectArgs,
  validateGeneratedCodeArgs,
  validateGetServerHealthArgs,
  validateQueryReadonlyDbArgs,
  validateSaveOauthConnectionArgs,
} from "./validators";

type ToolValidator<TArgs> = (args: unknown) => TArgs;
type ToolHandler<TArgs> = (
  args: TArgs,
  context: ToolContext,
) => Promise<Record<string, unknown>>;

interface RegisteredTool<TArgs> {
  spec: ModelToolSpec;
  displayName: string;
  validate: ToolValidator<TArgs>;
  execute: ToolHandler<TArgs>;
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error(`Tool execution timed out after ${timeoutMs}ms.`));
    }, timeoutMs);

    promise
      .then((value) => {
        clearTimeout(timeout);
        resolve(value);
      })
      .catch((error) => {
        clearTimeout(timeout);
        reject(error);
      });
  });
}

export class ToolRegistry {
  private readonly tools = new Map<string, RegisteredTool<unknown>>();

  constructor() {
    this.register({
      displayName: "Create MCP Server",
      spec: {
        type: "function",
        function: {
          name: "create_mcp_server_from_prompt",
          description:
            "Generate an MCP server scaffold from natural language requirements.",
          parameters: {
            type: "object",
            properties: {
              name: { type: "string" },
              description: { type: "string" },
              runtime: { type: "string", enum: ["typescript", "python"] },
              tools: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    name: { type: "string" },
                    description: { type: "string" },
                  },
                  required: ["name", "description"],
                  additionalProperties: false,
                },
              },
            },
            required: ["name", "description"],
            additionalProperties: false,
          },
        },
      },
      validate: validateCreateMcpServerArgs,
      execute: createMcpServerFromPrompt,
    });

    this.register({
      displayName: "Validate Generated Code",
      spec: {
        type: "function",
        function: {
          name: "validate_generated_code",
          description:
            "Run static denylist checks on generated server code to identify unsafe patterns.",
          parameters: {
            type: "object",
            properties: {
              serverName: { type: "string" },
            },
            required: ["serverName"],
            additionalProperties: false,
          },
        },
      },
      validate: validateGeneratedCodeArgs,
      execute: validateGeneratedCode,
    });

    this.register({
      displayName: "List Generated Servers",
      spec: {
        type: "function",
        function: {
          name: "list_generated_servers",
          description:
            "List generated MCP servers from local storage with manifest metadata.",
          parameters: {
            type: "object",
            properties: {},
            additionalProperties: false,
          },
        },
      },
      validate: validateEmptyObjectArgs,
      execute: listGeneratedServers,
    });

    this.register({
      displayName: "Check Server Health",
      spec: {
        type: "function",
        function: {
          name: "get_server_health",
          description:
            "Check local generated server existence and optional remote endpoint reachability.",
          parameters: {
            type: "object",
            properties: {
              serverName: { type: "string" },
              endpointUrl: { type: "string" },
            },
            additionalProperties: false,
          },
        },
      },
      validate: validateGetServerHealthArgs,
      execute: getServerHealth,
    });

    this.register({
      displayName: "Query Local JSON DB",
      spec: {
        type: "function",
        function: {
          name: "query_local_json_db_readonly",
          description:
            "Query local JSON database tables in read-only mode with optional equality filters.",
          parameters: {
            type: "object",
            properties: {
              table: { type: "string" },
              filters: { type: "object", additionalProperties: true },
              limit: { type: "number" },
            },
            required: ["table"],
            additionalProperties: false,
          },
        },
      },
      validate: validateQueryReadonlyDbArgs,
      execute: queryLocalJsonDbReadonly,
    });

    this.register({
      displayName: "Save OAuth Connection",
      spec: {
        type: "function",
        function: {
          name: "save_oauth_connection",
          description:
            "Store OAuth connection metadata and hashed token material for a provider account.",
          parameters: {
            type: "object",
            properties: {
              provider: { type: "string" },
              accountId: { type: "string" },
              accessToken: { type: "string" },
              refreshToken: { type: "string" },
              scopes: { type: "array", items: { type: "string" } },
            },
            required: ["provider", "accountId"],
            additionalProperties: false,
          },
        },
      },
      validate: validateSaveOauthConnectionArgs,
      execute: saveOauthConnection,
    });

    this.register({
      displayName: "Fetch Live User Sessions",
      spec: {
        type: "function",
        function: {
          name: "get_live_user_profile_and_sessions",
          description:
            "Fetch the current user's profile and active auth sessions from the live database.",
          parameters: {
            type: "object",
            properties: {},
            additionalProperties: false,
          },
        },
      },
      validate: validateEmptyObjectArgs,
      execute: getLiveUserProfileAndSessions,
    });
  }

  private register<TArgs>(tool: RegisteredTool<TArgs>): void {
    this.tools.set(tool.spec.function.name, tool as RegisteredTool<unknown>);
  }

  getModelToolSpecs(): ModelToolSpec[] {
    return Array.from(this.tools.values()).map((tool) => tool.spec);
  }

  getToolDisplayName(toolName: string): string {
    const registered = this.tools.get(toolName);
    if (!registered) {
      return toolName;
    }
    return registered.displayName;
  }

  async execute(
    toolName: string,
    rawArgs: unknown,
    context: ToolContext,
    timeoutMs: number,
  ): Promise<Record<string, unknown>> {
    const tool = this.tools.get(toolName);
    if (!tool) {
      throw new Error(`Unknown tool: ${toolName}`);
    }

    const args = tool.validate(rawArgs);
    return withTimeout(tool.execute(args, context), timeoutMs);
  }
}
