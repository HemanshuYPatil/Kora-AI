import fs from "node:fs/promises";
import path from "node:path";

export async function ensureDir(dirPath: string): Promise<void> {
  await fs.mkdir(dirPath, { recursive: true });
}

export async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

export async function readJsonFile<T>(filePath: string, fallback: T): Promise<T> {
  if (!(await fileExists(filePath))) {
    return fallback;
  }

  const raw = await fs.readFile(filePath, "utf-8");
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function writeJsonFile(filePath: string, value: unknown): Promise<void> {
  await ensureDir(path.dirname(filePath));
  await fs.writeFile(filePath, JSON.stringify(value, null, 2), "utf-8");
}

export async function appendLine(filePath: string, line: string): Promise<void> {
  await ensureDir(path.dirname(filePath));
  await fs.appendFile(filePath, `${line}\n`, "utf-8");
}

export async function listDirectories(dirPath: string): Promise<string[]> {
  if (!(await fileExists(dirPath))) {
    return [];
  }

  const entries = await fs.readdir(dirPath, { withFileTypes: true });
  return entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
}

export async function ensureDataLayout(dataDir: string): Promise<void> {
  await ensureDir(dataDir);
  await ensureDir(path.join(dataDir, "generated"));

  const dbPath = path.join(dataDir, "db.json");
  if (!(await fileExists(dbPath))) {
    await writeJsonFile(dbPath, {
      tables: {
        users: [
          {
            id: "u_demo",
            email: "demo@kora.ai",
            plan: "free",
          },
        ],
        servers: [
          {
            id: "srv_demo",
            name: "gmail-label-helper",
            status: "draft",
            ownerId: "u_demo",
          },
        ],
      },
    });
  }

  const oauthPath = path.join(dataDir, "oauth_connections.json");
  if (!(await fileExists(oauthPath))) {
    await writeJsonFile(oauthPath, { connections: [] });
  }
}
