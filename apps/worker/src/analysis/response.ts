import { categories } from "./classify.ts";
import type { Category } from "./classify.ts";
import { redact } from "./evidence.ts";
import type { Evidence } from "./evidence.ts";

const text = { type: "string", minLength: 1, maxLength: 700 } as const;
const nullableText = { anyOf: [text, { type: "null" }] };
const lineList = { type: "array", items: { type: "integer", minimum: 1 }, maxItems: 8, uniqueItems: true };
const fixFields = ["recommendation", "rationale", "location", "example", "risk", "verification"] as const;

export type Fix = {
  recommendation: string;
  rationale: string;
  location: string | null;
  example: string | null;
  risk: string;
  verification: string;
};

interface Diagnosis {
  category: Category;
  rootCause: string | null;
  explanation: string;
  confidence: number;
  evidenceLines: number[];
  relatedLines: number[];
  alternatives: string[];
  fixes: Fix[];
}

const properties = {
  category: { type: "string", enum: categories },
  rootCause: nullableText,
  explanation: text,
  confidence: { type: "number", minimum: 0, maximum: 1 },
  evidenceLines: { ...lineList, minItems: 1 },
  relatedLines: lineList,
  alternatives: { type: "array", items: text, maxItems: 3 },
  fixes: {
    type: "array", maxItems: 3,
    items: {
      type: "object", additionalProperties: false, required: fixFields,
      properties: { recommendation: text, rationale: text, location: nullableText, example: nullableText, risk: text, verification: text },
    },
  },
};

export const responseSchema = { type: "object", additionalProperties: false, properties, required: Object.keys(properties) };

export function schemaForEvidence(evidence: Evidence) {
  const items = { type: "integer", enum: evidence.lines.map(line => line.line) };
  return {
    ...responseSchema,
    properties: {
      ...properties,
      evidenceLines: { ...properties.evidenceLines, items },
      relatedLines: { ...properties.relatedLines, items },
    },
  };
}

function invalid(): never {
  throw new Error("invalid_model_output");
}

function record(value: unknown, keys: readonly string[]): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)
      || Object.keys(value).length !== keys.length || !keys.every(key => Object.hasOwn(value, key))) invalid();
  return value as Record<string, unknown>;
}

function clean(value: unknown): string {
  if (typeof value !== "string" || value.length > 700) invalid();
  const result = redact(value).trim();
  if (!result || result.length > 700) invalid();
  return result;
}

function nullable(value: unknown) {
  return value === null ? null : clean(value);
}

function list<T>(value: unknown, max: number, parse: (item: unknown) => T) {
  if (!Array.isArray(value) || value.length > max) invalid();
  return value.map(parse);
}

export function validateResponse(value: unknown, evidence: Evidence): Diagnosis {
  const model = record(value, responseSchema.required);
  const { category, confidence } = model;
  if (typeof category !== "string" || !categories.includes(category as Category) ||
      typeof confidence !== "number" || !Number.isFinite(confidence) || confidence < 0 || confidence > 1) invalid();

  const lineNumbers = new Set(evidence.lines.map(line => line.line));
  function references(value: unknown) {
    const ids = list(value, 8, item => {
      if (typeof item !== "number" || !lineNumbers.has(item)) invalid();
      return item;
    });
    if (new Set(ids).size !== ids.length) invalid();
    return ids;
  }

  const rootCause = nullable(model.rootCause);
  const evidenceLines = references(model.evidenceLines);
  const fixes = list(model.fixes, 3, item => {
    const fix = record(item, fixFields);
    return {
      recommendation: clean(fix.recommendation), rationale: clean(fix.rationale),
      location: nullable(fix.location), example: nullable(fix.example), risk: clean(fix.risk),
      verification: clean(fix.verification),
    };
  });
  if (!evidenceLines.length || (rootCause === null ? confidence !== 0 || fixes.length > 0 : confidence === 0)) invalid();
  return {
    category: category as Category, rootCause, explanation: clean(model.explanation), confidence, evidenceLines,
    relatedLines: references(model.relatedLines), alternatives: list(model.alternatives, 3, clean), fixes,
  };
}
