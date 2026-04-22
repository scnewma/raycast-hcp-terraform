import * as fs from "fs";
import * as path from "path";

export type AccessLog = Record<string, number[]>;

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;
const PRUNE_AGE = 90 * DAY;

function getWeight(ageMs: number): number {
  if (ageMs < HOUR) return 16;
  if (ageMs < DAY) return 8;
  if (ageMs < WEEK) return 4;
  if (ageMs < 2 * WEEK) return 2;
  return 1;
}

export function computeFrecencyScore(timestamps: number[], now: number = Date.now()): number {
  let score = 0;
  for (const ts of timestamps) {
    score += getWeight(now - ts);
  }
  return score;
}

export function readAccessLog(logPath: string): AccessLog {
  try {
    const raw = fs.readFileSync(logPath, "utf-8");
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function writeAccessLog(logPath: string, log: AccessLog): void {
  const dir = path.dirname(logPath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = logPath + ".tmp";
  fs.writeFileSync(tmpPath, JSON.stringify(log));
  fs.renameSync(tmpPath, logPath);
}

export function recordAccess(logPath: string, workspaceId: string): void {
  const log = readAccessLog(logPath);
  if (!log[workspaceId]) {
    log[workspaceId] = [];
  }
  log[workspaceId].push(Date.now());
  writeAccessLog(logPath, log);
}

export function pruneAccessLog(logPath: string, now: number = Date.now()): void {
  const log = readAccessLog(logPath);
  const cutoff = now - PRUNE_AGE;

  for (const key of Object.keys(log)) {
    log[key] = log[key].filter((ts) => ts >= cutoff);
    if (log[key].length === 0) {
      delete log[key];
    }
  }

  writeAccessLog(logPath, log);
}

export function rankByFrecency(keys: string[], accessLog: AccessLog, now: number = Date.now()): string[] {
  const scored = keys.map((key, index) => ({
    key,
    score: computeFrecencyScore(accessLog[key] || [], now),
    rank: index,
  }));

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.rank - b.rank;
  });

  return scored.map((item) => item.key);
}
