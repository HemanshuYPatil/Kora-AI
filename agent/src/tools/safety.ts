export const DANGEROUS_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /\bchild_process\b/i, reason: "child_process usage is blocked." },
  { pattern: /\bsubprocess\b/i, reason: "subprocess usage is blocked." },
  { pattern: /\beval\s*\(/i, reason: "eval usage is blocked." },
  { pattern: /\bos\.system\s*\(/i, reason: "os.system usage is blocked." },
  { pattern: /\bexec\s*\(/i, reason: "exec usage is blocked." },
  { pattern: /\bspawn\s*\(/i, reason: "spawn usage is blocked." },
  { pattern: /\bpopen\s*\(/i, reason: "popen usage is blocked." },
];

export function scanUnsafePatterns(source: string): string[] {
  const issues: string[] = [];

  for (const item of DANGEROUS_PATTERNS) {
    if (item.pattern.test(source)) {
      issues.push(item.reason);
    }
  }

  return issues;
}
