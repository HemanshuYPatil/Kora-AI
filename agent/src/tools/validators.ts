function requireObject(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} must be an object.`);
  }
  return value as Record<string, unknown>;
}

function requireString(value: unknown, label: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`${label} must be a non-empty string.`);
  }
  return value.trim();
}

function optionalString(value: unknown, label: string): string | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== "string") {
    throw new Error(`${label} must be a string.`);
  }
  return value.trim();
}

function optionalStringArray(value: unknown, label: string): string[] | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (!Array.isArray(value)) {
    throw new Error(`${label} must be an array of strings.`);
  }
  return value.map((item, index) => requireString(item, `${label}[${index}]`));
}

export interface CreateMcpServerArgs {
  name: string;
  description: string;
  runtime: "typescript" | "python";
  tools?: Array<{
    name: string;
    description: string;
  }>;
}

export function validateCreateMcpServerArgs(input: unknown): CreateMcpServerArgs {
  const body = requireObject(input, "create_mcp_server_from_prompt arguments");
  const runtimeRaw = optionalString(body.runtime, "runtime") ?? "typescript";
  if (runtimeRaw !== "typescript" && runtimeRaw !== "python") {
    throw new Error("runtime must be either 'typescript' or 'python'.");
  }

  const rawTools = body.tools;
  let tools: CreateMcpServerArgs["tools"];
  if (rawTools !== undefined) {
    if (!Array.isArray(rawTools)) {
      throw new Error("tools must be an array.");
    }
    tools = rawTools.map((tool, index) => {
      const toolObj = requireObject(tool, `tools[${index}]`);
      return {
        name: requireString(toolObj.name, `tools[${index}].name`),
        description: requireString(
          toolObj.description,
          `tools[${index}].description`,
        ),
      };
    });
  }

  return {
    name: requireString(body.name, "name"),
    description: requireString(body.description, "description"),
    runtime: runtimeRaw,
    tools,
  };
}

export interface ValidateGeneratedCodeArgs {
  serverName: string;
}

export function validateGeneratedCodeArgs(input: unknown): ValidateGeneratedCodeArgs {
  const body = requireObject(input, "validate_generated_code arguments");
  return {
    serverName: requireString(body.serverName, "serverName"),
  };
}

export interface GetServerHealthArgs {
  serverName?: string;
  endpointUrl?: string;
}

export function validateGetServerHealthArgs(input: unknown): GetServerHealthArgs {
  const body = requireObject(input, "get_server_health arguments");
  const serverName = optionalString(body.serverName, "serverName");
  const endpointUrl = optionalString(body.endpointUrl, "endpointUrl");

  if (!serverName && !endpointUrl) {
    throw new Error("Provide at least one of serverName or endpointUrl.");
  }

  return { serverName, endpointUrl };
}

export interface QueryReadonlyDbArgs {
  table: string;
  filters?: Record<string, string | number | boolean>;
  limit?: number;
}

export function validateQueryReadonlyDbArgs(input: unknown): QueryReadonlyDbArgs {
  const body = requireObject(input, "query_local_json_db_readonly arguments");
  const table = requireString(body.table, "table");
  const limitRaw = body.limit;
  let limit: number | undefined;
  if (limitRaw !== undefined) {
    if (typeof limitRaw !== "number" || !Number.isFinite(limitRaw)) {
      throw new Error("limit must be a number.");
    }
    limit = Math.max(1, Math.min(100, Math.floor(limitRaw)));
  }

  let filters: QueryReadonlyDbArgs["filters"];
  if (body.filters !== undefined) {
    const filterObj = requireObject(body.filters, "filters");
    filters = {};
    for (const [key, value] of Object.entries(filterObj)) {
      if (
        typeof value !== "string" &&
        typeof value !== "number" &&
        typeof value !== "boolean"
      ) {
        throw new Error(`filters.${key} must be string, number, or boolean.`);
      }
      filters[key] = value;
    }
  }

  return { table, filters, limit };
}

export interface SaveOauthConnectionArgs {
  provider: string;
  accountId: string;
  accessToken?: string;
  refreshToken?: string;
  scopes?: string[];
}

export function validateSaveOauthConnectionArgs(
  input: unknown,
): SaveOauthConnectionArgs {
  const body = requireObject(input, "save_oauth_connection arguments");
  return {
    provider: requireString(body.provider, "provider"),
    accountId: requireString(body.accountId, "accountId"),
    accessToken: optionalString(body.accessToken, "accessToken"),
    refreshToken: optionalString(body.refreshToken, "refreshToken"),
    scopes: optionalStringArray(body.scopes, "scopes"),
  };
}

export function validateEmptyObjectArgs(input: unknown): Record<string, never> {
  if (input === undefined || input === null) {
    return {};
  }
  const body = requireObject(input, "arguments");
  if (Object.keys(body).length > 0) {
    throw new Error("This tool does not accept arguments.");
  }
  return {};
}
