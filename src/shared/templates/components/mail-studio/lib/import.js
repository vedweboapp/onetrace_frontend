import { icons, layouts, template, block, cell, uid } from "./model.js";
function requireShape(condition) {
  if (!condition) throw new Error("Invalid project structure");
}
function object(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function primitives(target, input) {
  for (const [key, initial] of Object.entries(target)) {
    if (typeof initial === "string" && typeof input[key] === "string")
      target[key] = input[key];
    if (typeof initial === "boolean" && typeof input[key] === "boolean")
      target[key] = input[key];
    if (typeof initial === "number" && Number.isFinite(Number(input[key])))
      target[key] = Number(input[key]);
  }
  return target;
}
export function validRecord(record, module) {
  return (
    object(record) &&
    Object.hasOwn(record, module) &&
    object(record[module]) &&
    Object.values(record).every((entry) =>
      (Array.isArray(entry) ? entry : [entry]).every(
        (row) =>
          object(row) &&
          Object.values(row).every(
            (v) =>
              v === null || ["string", "boolean", "number"].includes(typeof v),
          ),
      ),
    )
  );
}
export function importProject(source) {
  const input = JSON.parse(source);
  requireShape(
    object(input) &&
      input.version === 1 &&
      Array.isArray(input.blocks) &&
      Array.isArray(input.attachments) &&
      validRecord(input.record, input.module),
  );
  const doc = primitives(template("Blank template"), input);
  doc.id = uid();
  doc.updated = Date.now();
  doc.record = input.record;
  doc.blocks = input.blocks.map((raw) => {
    requireShape(object(raw) && Object.hasOwn(icons, raw.type));
    const b = primitives(block(raw.type), raw);
    b.id = uid();
    if (raw.type === "Columns") {
      requireShape(
        Object.hasOwn(layouts, b.layout) &&
          Array.isArray(raw.cells) &&
          raw.cells.length >= layouts[b.layout].length,
      );
      b.cells = raw.cells.map((c) => {
        requireShape(object(c) && ["Text", "Image"].includes(c.type));
        return primitives(cell(), c);
      });
    }
    if (raw.type === "Table") {
      requireShape(
        Array.isArray(raw.grid) &&
          raw.grid.length &&
          raw.grid.every(
            (r) =>
              Array.isArray(r) &&
              r.length &&
              r.length === raw.grid[0].length &&
              r.every((v) => typeof v === "string"),
          ),
      );
      b.grid = raw.grid;
    }
    if (raw.type === "Subform") {
      requireShape(
        Array.isArray(raw.keys) &&
          raw.keys.length &&
          raw.keys.every((k) => typeof k === "string"),
      );
      b.keys = raw.keys;
    }
    if (Array.isArray(raw.colWidths))
      b.colWidths = raw.colWidths.map((w) => Number(w) || 0);
    return b;
  });
  requireShape(
    doc.blocks.filter((b) => b.type === "Subform").length <= 5 &&
      input.attachments.length <= 10,
  );
  let bytes = 0;
  doc.attachments = input.attachments.map((a) => {
    requireShape(
      object(a) && typeof a.name === "string" && typeof a.data === "string",
    );
    const m = /^data:[^,]*;base64,([a-zA-Z0-9+/]*={0,2})$/.exec(a.data);
    requireShape(m && m[1].length % 4 === 0);
    const size =
      (m[1].length * 3) / 4 -
      (m[1].endsWith("==") ? 2 : m[1].endsWith("=") ? 1 : 0);
    bytes += size;
    return { name: a.name, data: a.data, size };
  });
  requireShape(bytes <= 3 * 1024 * 1024);
  return doc;
}
