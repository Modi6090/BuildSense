import { createDecipheriv, createHash } from "node:crypto";
import { logLimit } from "../collect.ts";

export type EvidenceLine = {
  line: number;
  text: string;
  step: string | null;
};

export interface Evidence {
  primary: number | null;
  lines: EvidenceLine[];
  truncated: boolean;
}

export function openLog(encrypted: Uint8Array, key: Buffer, organizationId: string, jobId: string, bytes: number, digest: string) {
  if (bytes < 0 || bytes > logLimit || encrypted.length !== bytes + 28) throw new Error("invalid_log");
  const decipher = createDecipheriv("aes-256-gcm", key, encrypted.subarray(0, 12));
  decipher.setAAD(Buffer.from(JSON.stringify(["job-log-v1", organizationId, jobId])));
  decipher.setAuthTag(encrypted.subarray(-16));
  const plain = Buffer.concat([decipher.update(encrypted.subarray(12, -16)), decipher.final()]);
  if (createHash("sha256").update(plain).digest("hex") !== digest) throw new Error("invalid_log");
  return plain;
}

export function redact(value: string) {
  return value
    .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\|$)|\x1b\[[0-?]*[ -/]*[@-~]/g, "")
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, "")
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
      match => "[REDACTED]" + "\n".repeat((match.match(/\n/g) ?? []).length))
    .replace(/\b(?:https?|postgres(?:ql)?|redis|mongodb(?:\+srv)?|mysql):\/\/[^\s<>"']+/gi, "[REDACTED URL]")
    .replace(/::add-mask::[^\r\n]*|##\[add-mask\][^\r\n]*/gi, "[REDACTED MASK]")
    .replace(/\b(?:authorization|cookie|set-cookie)\s*:\s*[^\r\n]*/gi, "[REDACTED HEADER]")
    .replace(/\b(?:bearer|basic)\s+[^\s,;]+/gi, "[REDACTED AUTH]")
    .replace(/(?<![\w.-])((?:["']?[\w.-]{0,80}(?:token|secret|password|passwd|api[_-]?key|credential|private[_-]?key)[\w.-]{0,80}["']?)\s*[:=]\s*)(?:"[^"\r\n]*"?|'[^'\r\n]*'?|[^\s,;]+)/gi, "$1[REDACTED]")
    .replace(/\b(?:gh[pousr]_[A-Za-z0-9_]{8,}|github_pat_[A-Za-z0-9_]{8,}|(?:AKIA|ASIA)[A-Z0-9]{16}|sk-[A-Za-z0-9_-]{12,}|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)\b/g, "[REDACTED]")
    .replace(/\b[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}\b/g, "[REDACTED EMAIL]");
}

const error = /(?:##\[error\]|::error\b|\berror\b|\bfailed\b|\bfailure\b|exception|traceback|panic:|\b(?:ENOTFOUND|ECONNRESET|ETIMEDOUT|OOMKilled)\b)/i;
const exception = /\b(?:[A-Za-z.]*Error|[A-Za-z.]*Exception):/;
const exit = /process completed with exit code|command failed with exit code/i;
const evidenceLimit = 30;
const stepPreviewLimit = 12;
const timestamp = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z\s?/;

export function extractEvidence(raw: Buffer, truncated: boolean): Evidence {
  const input = redact(raw.subarray(0, logLimit).toString("utf8").replace(/\r\n?/g, "\n"));
  const rows = input.split("\n");
  if (truncated || raw.length > logLimit) rows.pop();
  let step: string | null = null;
  let stepStart: number | null = null;
  let inCommandPreview = false;
  let inRunnerMetadata = false;
  const candidates: { index: number; score: number }[] = [];
  const lines = rows.map((value, index) => {
    const text = value.replace(timestamp, "").trim().slice(0, 320);
    const group = /^##\[group\]Run\s+(.+)/.exec(text);
    if (group) {
      step = group[1].slice(0, 140);
      stepStart = index;
      inCommandPreview = true;
      inRunnerMetadata = false;
    } else if (/^##\[(?:endgroup|group)\]/.test(text)) {
      inCommandPreview = false;
      inRunnerMetadata = false;
      if (/^##\[group\](?:Post|Cleanup)/.test(text)) {
        step = null;
        stepStart = null;
      }
    } else if (inCommandPreview && /^(?:shell|env):(?:\s|$)/.test(text)) {
      inRunnerMetadata = true;
    }

    const preview = inCommandPreview && !inRunnerMetadata;
    if (!inRunnerMetadata && (error.test(text) || exception.test(text))) {
      const score = exit.test(text) ? 1 : /^(?:##\[error\]|::error)/.test(text) ? 4 : exception.test(text) ? 3 : 2;
      candidates.push({ index, score });
    }
    return { evidence: { line: index + 1, step, text }, stepStart, preview, inRunnerMetadata };
  });
  candidates.sort((left, right) => right.score - left.score || right.index - left.index);
  const selected = new Set<number>();
  const primary = candidates[0]?.index;
  function addWindow(index: number) {
    for (let i = index - 2; i <= index + 3 && selected.size < evidenceLimit; i++) {
      const row = lines[i];
      if (row?.evidence.text && !row.inRunnerMetadata && row.stepStart === lines[index].stepStart) selected.add(i);
    }
  }

  if (primary !== undefined) {
    addWindow(primary);
    const start = lines[primary].stepStart;
    if (start !== null) {
      for (let i = start; i < start + stepPreviewLimit && lines[i]?.preview && lines[i].stepStart === start; i++) {
        if (lines[i].evidence.text) selected.add(i);
      }
    }
    for (const { index } of candidates.slice(1, 5)) addWindow(index);
  }

  return {
    primary: primary === undefined ? null : primary + 1,
    lines: [...selected].sort((a, b) => a - b).map(index => lines[index].evidence),
    truncated: truncated || raw.length > logLimit,
  };
}
