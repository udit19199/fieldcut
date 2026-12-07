import type { JsonObject, JsonSchema, JsonValue, ObjectSchema } from "../contract";

export const isObject = (value: JsonValue | undefined): value is JsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function typeOk(type: JsonSchema["type"], value: JsonValue): boolean {
  if (type === "number") {
    return typeof value === "number" && Number.isFinite(value);
  }
  if (type === "integer") {
    return Number.isInteger(value);
  }
  if (type === "array") {
    return Array.isArray(value);
  }
  if (type === "object") {
    return isObject(value);
  }
  return type === undefined || typeof value === type;
}

interface Measure {
  size: number;
  low?: number;
  high?: number;
  unit: string;
}

function measure(schema: JsonSchema, value: JsonValue): Measure | null {
  if (typeof value === "number") {
    return { size: value, low: schema.minimum, high: schema.maximum, unit: "" };
  }
  if (Array.isArray(value)) {
    return { size: value.length, low: schema.minItems, high: schema.maxItems, unit: " items" };
  }
  if (typeof value === "string") {
    return { size: value.length, low: schema.minLength, high: schema.maxLength, unit: " characters" };
  }
  return null;
}

function bounds(schema: JsonSchema, value: JsonValue, path: string): string | null {
  const m = measure(schema, value);
  if (m?.low !== undefined && m.size < m.low) {
    return `${path} must be at least ${m.low}${m.unit}`;
  }
  if (m?.high !== undefined && m.size > m.high) {
    return `${path} must be at most ${m.high}${m.unit}`;
  }
  return null;
}

function check(schema: JsonSchema, value: JsonValue, path: string): string | null {
  if (!typeOk(schema.type, value)) {
    return `${path} must be ${schema.type === "integer" ? "an" : "a"} ${schema.type}`;
  }
  if (schema.enum && !schema.enum.some((option) => option === value)) {
    return `${path} must be one of ${schema.enum.join(", ")}`;
  }
  const outside = bounds(schema, value, path);
  if (outside) {
    return outside;
  }
  if (Array.isArray(value) && schema.items) {
    for (const [index, item] of value.entries()) {
      const problem = check(schema.items, item, `${path}[${index}]`);
      if (problem) {
        return problem;
      }
    }
  }
  if (!isObject(value) || !schema.properties) {
    return null;
  }
  const accepted = Object.keys(schema.properties);
  const stray = Object.keys(value).find((key) => !accepted.includes(key));
  if (stray && schema.additionalProperties === false) {
    return `unknown argument ${path}.${stray}; accepted: ${accepted.join(", ") || "none"}`;
  }
  const missing = schema.required?.find((key) => value[key] === undefined);
  if (missing) {
    return `missing required argument ${path}.${missing}`;
  }
  for (const [key, child] of Object.entries(schema.properties)) {
    const field = value[key];
    if (field === undefined) {
      continue;
    }
    const problem = check(child, field, `${path}.${key}`);
    if (problem) {
      return problem;
    }
  }
  return null;
}

export const checkArgs = (schema: ObjectSchema, args: JsonObject, path = "arguments"): string | null =>
  check(schema, args, path);

export function checked<T>(
  schema: ObjectSchema,
  args: JsonObject,
): { ok: true; args: T } | { ok: false; error: string } {
  const problem = check(schema, args, "arguments");
  return problem ? { ok: false, error: problem } : { ok: true, args: args as T };
}
