import api from "@/core/api/axios";

export interface VariableItem {
  key: string;
  label: string;
  tag: string;
  category: string;
  categoryLabel: string;
  parentModule: string;
  isRelated?: boolean;
  description?: string;
  hasChildren?: boolean;
  children?: VariableItem[];
  relationType?: "single" | "multivalues";
  modelName?: string;
}

export interface RelatedModuleMeta {
  type: "single" | "multivalues";
  modelName: string;
  fields: VariableItem[];
}

export interface ModuleVariablesData {
  moduleName: string;
  primaryKeys: VariableItem[];
  relatedModules: Record<string, VariableItem[]>;
  allVariables: VariableItem[];
  multivalueModules: Record<string, VariableItem[]>;
  singleModules: Record<string, VariableItem[]>;
  relatedModulesMeta: Record<string, RelatedModuleMeta>;
  formTemplateName?: string;
}

export function formatFieldLabel(key: string): string {
  if (!key) return "";
  return key
    .replace(/[._-]+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function formatModuleDisplayName(name: string): string {
  if (!name) return "";
  const lower = name.toLowerCase().trim();
  if (lower === "quotations" || lower === "quotation") return "Quotation";
  if (lower === "orders" || lower === "order") return "Orders";
  return formatFieldLabel(lower);
}

function buildTag(moduleName: string, fieldKey: string, isRelated: boolean): string {
  const cleanField = fieldKey.trim().replace(/^<|>$/g, "").replace(/\s+/g, "_").toLowerCase();
  if (isRelated) {
    const cleanMod = moduleName.trim().replace(/\s+/g, "_").toLowerCase();
    return `<${cleanMod}.${cleanField}>`;
  }
  return `<${cleanField}>`;
}

/**
 * Normalizes backend response from `listmodules?module_name=quotations` (or orders)
 * Handles:
 * {
 *   "Module": "quotations",
 *   "Module_Keys": ["comment", "created_at", ...],
 *   "Related_Modules": {
 *     "sections": ["block", "name", ...],
 *     "sites": [...]
 *   }
 * }
 */
export function parseModuleVariables(raw: unknown, defaultModuleName = "quotations"): ModuleVariablesData {
  const empty: ModuleVariablesData = {
    moduleName: defaultModuleName,
    primaryKeys: [],
    relatedModules: {},
    allVariables: [],
    multivalueModules: {},
    singleModules: {},
    relatedModulesMeta: {},
  };

  if (!raw || typeof raw !== "object") return empty;

  // Unwrap envelope data if present (e.g. { success: true, data: { ... } })
  const payload: any =
    "data" in (raw as any) && (raw as any).data && typeof (raw as any).data === "object"
      ? (raw as any).data
      : raw;

  const rawModule = payload.Module ?? payload.module ?? payload.module_name ?? defaultModuleName;
  const moduleName = String(rawModule).trim().toLowerCase();

  const primaryKeysRaw =
    payload.Module_Keys ??
    payload.module_keys ??
    payload.ModuleKeys ??
    payload.keys ??
    payload.fields;

  // New API: related_fields = { key: { type, model_name, fields: string[] } }
  // Old API: Related_Modules / related_modules = { key: string[] | object[] }
  const relatedFieldsRaw: any =
    payload.related_fields ??
    payload.Related_Modules ??
    payload.related_modules ??
    payload.RelatedModules ??
    payload.related;

  const primaryKeys: VariableItem[] = [];
  const relatedModules: Record<string, VariableItem[]> = {};
  const multivalueModules: Record<string, VariableItem[]> = {};
  const singleModules: Record<string, VariableItem[]> = {};
  const relatedModulesMeta: Record<string, RelatedModuleMeta> = {};
  const allVariables: VariableItem[] = [];
  const seenTags = new Set<string>();

  const createFieldItem = (
    fieldInput: any,
    currentModule: string,
    isRelated: boolean,
  ): VariableItem | null => {
    if (!fieldInput) return null;

    let fieldKey = "";
    let fieldLabel = "";
    let desc: string | undefined;

    if (typeof fieldInput === "string") {
      fieldKey = fieldInput.trim().replace(/^<|>$/g, "");
      fieldLabel = formatFieldLabel(fieldKey);
    } else if (typeof fieldInput === "object") {
      const rawKey =
        fieldInput.field_name ??
        fieldInput.api_name ??
        fieldInput.name ??
        fieldInput.key ??
        fieldInput.value ??
        fieldInput.id;
      if (!rawKey) return null;
      fieldKey = String(rawKey).trim().replace(/^<|>$/g, "");
      fieldLabel =
        fieldInput.label ??
        fieldInput.display_name ??
        fieldInput.title ??
        formatFieldLabel(fieldKey);
      desc =
        fieldInput.description ??
        fieldInput.help_text ??
        (fieldInput.type ? `Type: ${fieldInput.type}` : undefined);
    } else {
      return null;
    }

    if (!fieldKey) return null;

    const tag = buildTag(currentModule, fieldKey, isRelated);
    if (seenTags.has(tag)) return null;
    seenTags.add(tag);

    const category = currentModule.toLowerCase();
    const categoryLabel = formatFieldLabel(category);

    return {
      key: isRelated ? `${category}.${fieldKey}` : fieldKey,
      label: fieldLabel,
      tag,
      category,
      categoryLabel,
      parentModule: category,
      isRelated,
      description: desc,
    };
  };

  // Build a map of related fields keyed by field name for quick lookup
  // Used to attach children to primary keys that match a "single" relation
  const singleRelationMap: Record<string, { modelName: string; children: VariableItem[] }> = {};

  // 1. Process related_fields (new format) or legacy related modules
  if (relatedFieldsRaw && typeof relatedFieldsRaw === "object") {
    for (const [relModName, relData] of Object.entries(relatedFieldsRaw)) {
      const relKey = relModName.toLowerCase();
      const items: VariableItem[] = [];

      // New API format: { type, model_name, fields: string[] }
      if (
        relData &&
        typeof relData === "object" &&
        "type" in (relData as any) &&
        "fields" in (relData as any)
      ) {
        const typedRelData = relData as { type: string; model_name: string; fields: any[] };
        const relType = typedRelData.type as "single" | "multivalues";
        const modelName = typedRelData.model_name ?? relKey;

        // Build VariableItem[] for this relation's fields
        if (Array.isArray(typedRelData.fields)) {
          for (const fieldInput of typedRelData.fields) {
            const item = createFieldItem(fieldInput, relKey, true);
            if (item) {
              item.relationType = relType;
              item.modelName = modelName;
              items.push(item);
              allVariables.push(item);
            }
          }
        }

        // Store meta
        relatedModulesMeta[relKey] = { type: relType, modelName, fields: items };

        if (relType === "multivalues") {
          multivalueModules[relKey] = items;
          relatedModules[relKey] = items; // keep backward compat
        } else if (relType === "single") {
          singleModules[relKey] = items;
          relatedModules[relKey] = items; // keep backward compat
          singleRelationMap[relKey] = { modelName, children: items };
        }
      } else {
        // Legacy format: relData is string[] | object[]
        const legacyFields = Array.isArray(relData) ? relData : [];
        for (const fieldInput of legacyFields) {
          const item = createFieldItem(fieldInput, relKey, true);
          if (item) {
            items.push(item);
            allVariables.push(item);
          }
        }
        relatedModules[relKey] = items;
        // Legacy has no type info - treat as multivalues for subform
        multivalueModules[relKey] = items;
        relatedModulesMeta[relKey] = { type: "multivalues", modelName: relKey, fields: items };
      }
    }
  }

  // Additional project-form variable groups are returned as
  // { api_name: display_label } maps rather than arrays of fields.
  for (const groupName of ["general_data", "action_plan", "computed_fields"] as const) {
    const groupData = payload[groupName];
    if (!groupData || typeof groupData !== "object" || Array.isArray(groupData)) {
      continue;
    }

    const groupKey = groupName.toLowerCase();
    const items: VariableItem[] = [];
    for (const [fieldKey, displayLabel] of Object.entries(groupData)) {
      const item = createFieldItem(
        {
          api_name: fieldKey,
          label: typeof displayLabel === "string" ? displayLabel : undefined,
        },
        groupKey,
        true,
      );
      if (!item) continue;

      item.relationType = "single";
      item.modelName = groupKey;
      items.push(item);
      allVariables.push(item);
    }

    if (items.length > 0) {
      singleModules[groupKey] = items;
      relatedModules[groupKey] = items;
      relatedModulesMeta[groupKey] = {
        type: "single",
        modelName: groupKey,
        fields: items,
      };
    }
  }

  // 2. Process Primary Module Keys
  if (Array.isArray(primaryKeysRaw)) {
    for (const item of primaryKeysRaw) {
      const fieldItem = createFieldItem(item, moduleName, false);
      if (fieldItem) {
        // Check if this primary field name matches a "single" relation
        const fieldName = fieldItem.key.toLowerCase();
        if (singleRelationMap[fieldName]) {
          fieldItem.hasChildren = true;
          fieldItem.children = singleRelationMap[fieldName].children;
          fieldItem.modelName = singleRelationMap[fieldName].modelName;
          fieldItem.relationType = "single";
        }
        primaryKeys.push(fieldItem);
        allVariables.unshift(fieldItem); // primary keys first
      }
    }
  }

  // 3. Process form_template if present (project_forms module)
  const formTemplateRaw = payload.form_template ?? payload.formTemplate;
  let formTemplateName: string | undefined;
  if (formTemplateRaw && typeof formTemplateRaw === "object") {
    formTemplateName = formTemplateRaw.name || formTemplateRaw.api_name || "Form Template";
    const ftSections = Array.isArray(formTemplateRaw.sections) ? formTemplateRaw.sections : [];
    const formTemplateItems: VariableItem[] = [];

    for (const ftSection of ftSections) {
      const sectionName = ftSection.name || `Section ${ftSection.sequence || ""}`;
      const sectionFields = Array.isArray(ftSection.fields) ? ftSection.fields : [];
      const children: VariableItem[] = [];

      for (const field of sectionFields) {
        const apiName = field.api_name;
        if (!apiName) continue;
        const tag = buildTag("form_template", apiName, true);
        if (seenTags.has(tag)) continue;
        seenTags.add(tag);

        const child: VariableItem = {
          key: `form_template.${apiName}`,
          label: field.field_label || formatFieldLabel(apiName),
          tag,
          category: "form_template",
          categoryLabel: formTemplateName!,
          parentModule: "form_template",
          isRelated: true,
          description: field.field_type ? `Type: ${field.field_type}` : undefined,
        };
        children.push(child);
        allVariables.push(child);
      }

      if (children.length > 0) {
        formTemplateItems.push({
          key: `form_template.section.${ftSection.s_id || ftSection.id || ftSection.sequence}`,
          label: sectionName,
          tag: `${children.length} fields`,
          category: "form_template",
          categoryLabel: formTemplateName!,
          parentModule: "form_template",
          isRelated: true,
          hasChildren: true,
          children,
        });
      }
    }

    if (formTemplateItems.length > 0) {
      singleModules["form_template"] = formTemplateItems;
      relatedModules["form_template"] = formTemplateItems;
      relatedModulesMeta["form_template"] = {
        type: "single",
        modelName: formTemplateName!,
        fields: formTemplateItems.flatMap((s) => s.children || []),
      };
    }
  }

  return {
    moduleName,
    primaryKeys,
    relatedModules,
    allVariables,
    multivalueModules,
    singleModules,
    relatedModulesMeta,
    formTemplateName,
  };
}

/**
 * Fetch variables/options dynamically from listmodules API endpoint.
 * GET listmodules?module_name=quotations (or orders)
 */
export async function fetchModuleVariables(
  moduleName = "quotations",
  formId?: string | number | null,
): Promise<ModuleVariablesData> {
  try {
    const params: Record<string, string | number> = { module_name: moduleName };
    if (formId && moduleName.toLowerCase() === "project_forms") {
      params.id = formId;
    }
    const { data } = await api.get("listmodules", {
      params,
      skipErrorToast: true,
    });
    return parseModuleVariables(data, moduleName);
  } catch (err) {
    console.warn(`[fetchModuleVariables] Failed to load variables for ${moduleName}:`, err);
    throw err;
  }
}

// ── Template Keys Extraction ───────────────────────────────────────────────────

export interface TemplateKeyItem {
  Key: string;
  module?: string;
  Module?: string;
  Type?: string;
  Columns?: string[];
  tax_id?: number | string | null;
  tax?: number | string | null;
  with_label?: boolean;
  [key: string]: unknown;
}

/**
 * Known HTML element names to exclude from variable extraction.
 * These are real HTML tags, NOT template variables.
 */
const HTML_ELEMENTS = new Set([
  "a","abbr","address","area","article","aside","audio","b","base","bdi","bdo",
  "blockquote","body","br","button","canvas","caption","cite","code","col",
  "colgroup","data","datalist","dd","del","details","dfn","dialog","div","dl",
  "dt","em","embed","fieldset","figcaption","figure","footer","form","h1","h2",
  "h3","h4","h5","h6","head","header","hgroup","hr","html","i","iframe","img",
  "input","ins","kbd","label","legend","li","link","main","map","mark","menu",
  "meta","meter","nav","noscript","object","ol","optgroup","option","output","p",
  "picture","pre","progress","q","rp","rt","ruby","s","samp","script","section",
  "select","small","source","span","strong","style","sub","summary","sup","table",
  "tbody","td","template","textarea","tfoot","th","thead","time","title","tr",
  "track","u","ul","var","video","wbr",
]);

function parseSerializedTableAttribute(attrs: string): Record<string, unknown> | null {
  const match = attrs.match(/\battribute="([^"]*)"|\battribute='([^']*)'/i);
  if (!match) return null;

  const value = (match[1] ?? match[2])
    .replace(/&quot;|&#34;/gi, '"')
    .replace(/&apos;|&#39;/gi, "'")
    .replace(/&amp;/gi, "&");

  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    const attributes: Record<string, unknown> = {};
    for (const key of ["type", "tax"] as const) {
      const property = value.match(
        new RegExp(`\\b${key}\\s*:\\s*'((?:\\\\.|[^'\\\\])*)'`, "i"),
      );
      if (property) attributes[key] = property[1].replace(/\\(.)/g, "$1");
    }
    return Object.keys(attributes).length > 0 ? attributes : null;
  }

  return parsed && typeof parsed === "object" && !Array.isArray(parsed)
    ? parsed as Record<string, unknown>
    : null;
}

/**
 * Parses the TipTap HTML content and extracts all unique variable tags,
 * as well as items/pins table blocks with their configured columns.
 *
 * Handles:
 *  - Raw tag inserted into text:  &lt;comment&gt;  (HTML-encoded in saved HTML)
 *  - Unencoded (edge cases):      <comment>
 *  - Items / Pins Table blocks with type/tax in the `attribute` value
 *
 * Returns an array matching the required request shape:
 * { Keys: [{ Key, Type, Module, Columns }] }
 */
export function extractTemplateKeys(
  htmlContent: string,
  primaryModule = "quotations",
  withLabelKeys?: Set<string>,
): TemplateKeyItem[] {
  if (!htmlContent) return [];

  const seen = new Set<string>();
  const keys: TemplateKeyItem[] = [];
  const normalizedWithLabelKeys = new Set(
    Array.from(withLabelKeys ?? [], (key) => key.toLowerCase()),
  );

  // 1. Match signature blocks first:
  //    <div data-signature-block="true" data-image-key="..." data-label="...">
  //    or <div data-signature-block="true" ...><img src="<key>" ... /></div>
  const SIGNATURE_BLOCK_REGEX =
    /<div\b([^>]*\bdata-signature-block=["']?true["']?[^>]*)>(?:([\s\S]*?)<\/div\s*>|)/gi;
  let sigMatch: RegExpExecArray | null;
  while ((sigMatch = SIGNATURE_BLOCK_REGEX.exec(htmlContent)) !== null) {
    const attrsStr = sigMatch[1];
    const innerHtml = sigMatch[2] || "";

    const imgKeyMatch = attrsStr.match(/\bdata-image-key=["']([^"']*)["']/i);
    const innerSrcMatch = innerHtml.match(/<img\b[^>]*\bsrc=["'](?:&lt;|<)?([^"'>]+?)(?:&gt;|>)?["']/i);
    const rawKey = imgKeyMatch?.[1] || innerSrcMatch?.[1] || "";
    const cleanKey = rawKey.replace(/^[<]|>$|^&lt;|&gt;$/g, "").trim();

    const dedupeKey = `signature:${cleanKey.toLowerCase()}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    let mod = primaryModule;
    let field = cleanKey || "signature";
    if (cleanKey.includes(".")) {
      const parts = cleanKey.split(".");
      mod = parts[0];
      field = parts.slice(1).join(".");
    }

    if (cleanKey) {
      seen.add(cleanKey.toLowerCase());
      seen.add(field.toLowerCase());
      seen.add(`&lt;${cleanKey.toLowerCase()}&gt;`);
    }

    keys.push({
      Key: field,
      Type: "signature",
      Module: mod,
    } as TemplateKeyItem);
  }

  // 2. Match items table / pins table / subform table blocks:
  //    <div data-pins-table="true" data-key="..." data-module="..." data-type="..." data-columns="..." data-aggregate-columns="...">
  //    or <div data-subform-table="true" data-key="..." data-module="..." data-type="subformtable" data-columns="...">
  const PINS_TABLE_REGEX = /<div\b([^>]*\b(?:data-pins-table|data-subform-table)=["']?true["']?[^>]*)>/gi;
  let tableMatch: RegExpExecArray | null;
  while ((tableMatch = PINS_TABLE_REGEX.exec(htmlContent)) !== null) {
    const attrsStr = tableMatch[1];
    const tableAttrs = htmlContent
      .slice(tableMatch.index + tableMatch[0].length)
      .match(/^\s*<table\b([^>]*)>/i)?.[1];
    const serializedAttributes =
      parseSerializedTableAttribute(attrsStr) ||
      (tableAttrs ? parseSerializedTableAttribute(tableAttrs) : null);

    const keyMatch = attrsStr.match(/\bdata-key=["']([^"']*)["']/i);
    const tableKey = keyMatch?.[1] || "items_table";

    const typeMatch =
      attrsStr.match(/\stype=["']([^"']*)["']/i) ||
      attrsStr.match(/\bdata-type=["']([^"']*)["']/i);
    const rawType =
      typeof serializedAttributes?.type === "string"
        ? serializedAttributes.type
        : typeMatch?.[1];
    const isSubform =
      rawType === "subformtable" ||
      rawType === "subform_table" ||
      /\bdata-subform-table=["']?true["']?/i.test(attrsStr);
    const tableType = isSubform
      ? "subformtable"
      : !rawType || rawType === "table"
      ? "item_table"
      : rawType;

    const modMatch = attrsStr.match(/\bdata-module=["']([^"']*)["']/i);
    const tableModule = modMatch?.[1] || (isSubform ? (keyMatch?.[1] || "sections") : "pins");

    // Deduplicate if already extracted
    const dedupeKey = isSubform
      ? `subform:${tableModule.toLowerCase()}`
      : `table:${tableKey.toLowerCase()}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const colsMatch = attrsStr.match(/\bdata-columns=["']([^"']*)["']/i);
    let columnsList: string[] = [];
    if (colsMatch && colsMatch[1]) {
      const rawCols = colsMatch[1];
      if (rawCols.startsWith("[") && rawCols.endsWith("]")) {
        try {
          const parsed = JSON.parse(rawCols);
          if (Array.isArray(parsed)) columnsList = parsed;
        } catch {
          columnsList = rawCols.split(",").map((s) => s.trim()).filter(Boolean);
        }
      } else {
        columnsList = rawCols.split(",").map((s) => s.trim()).filter(Boolean);
      }
    }

    if (isSubform) {
      keys.push({
        Key: "subform",
        module: tableModule,
        Columns: columnsList,
      });
      continue;
    }

    if (columnsList.length === 0) {
      columnsList = ["snapshot", "location", "item_name", "variation", "quantity", "unit_price", "total_price"];
    }

    // Extract tax_id from data-tax-id attribute
    const taxIdMatch =
      attrsStr.match(/\stax=["']([^"']*)['"]/i) ||
      attrsStr.match(/\bdata-tax-id=["']([^"']*)['"]/i);
    const serializedTaxId = serializedAttributes?.tax;
    const rawTaxId =
      typeof serializedTaxId === "string" || typeof serializedTaxId === "number"
        ? String(serializedTaxId)
        : taxIdMatch?.[1];
    const taxId = rawTaxId
      ? (isNaN(Number(rawTaxId)) ? rawTaxId : Number(rawTaxId))
      : null;

    keys.push({
      Key: tableKey,
      Type: tableType,
      Module: tableModule,
      Columns: columnsList,
      tax_id: taxId,
    });
  }

  // 3. Match dynamic image variable blocks or comments:
  //    <!--Image key="key" width="..." scale="..." ... --> or <div data-image-variable="true" ...>
  const IMAGE_BLOCK_REGEX =
    /(?:<!--\s*Image\b([^>]*?)\s*(?:-->|--1>)|<div\b([^>]*\bdata-image-variable=["']?true["']?[^>]*)>)/gi;
  let imgMatch: RegExpExecArray | null;
  while ((imgMatch = IMAGE_BLOCK_REGEX.exec(htmlContent)) !== null) {
    const rawAttrs = imgMatch[1] || imgMatch[2] || "";
    const keyMatch =
      rawAttrs.match(/\b(?:key|data-key|data-image-key)=["']([^"']+)["']/i);
    const rawKey = keyMatch?.[1] || "";
    const cleanKey = rawKey.replace(/^[<]|>$|^&lt;|&gt;$/g, "").trim();
    if (!cleanKey) continue;

    const dedupeKey = `image:${cleanKey.toLowerCase()}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const widthMatch = rawAttrs.match(/\b(?:width|data-width)=["']([^"']+)["']/i);
    const width = widthMatch?.[1] || "360px";

    const heightMatch = rawAttrs.match(/\b(?:height|data-height)=["']([^"']+)["']/i);
    const height = heightMatch?.[1] || "auto";

    const scaleMatch = rawAttrs.match(/\b(?:scale|data-scale)=["']([^"']+)["']/i);
    const scale = scaleMatch?.[1] ? Number(scaleMatch[1]) : 1;

    const alignMatch = rawAttrs.match(/\b(?:alignment|data-alignment)=["']([^"']+)["']/i);
    const alignment = alignMatch?.[1] || "left";

    const rotateMatch = rawAttrs.match(/\b(?:rotate|data-rotate)=["']([^"']+)["']/i);
    const rotate = Number(rotateMatch?.[1]) || 0;

    const flipMatch = rawAttrs.match(/\b(?:flipH|data-flip-h)=["']([^"']+)["']/i);
    const flipH = flipMatch?.[1] === "true";

    let mod = primaryModule;
    let field = cleanKey;
    if (cleanKey.includes(".")) {
      const parts = cleanKey.split(".");
      mod = parts[0];
      field = parts.slice(1).join(".");
    }

    seen.add(cleanKey.toLowerCase());
    seen.add(field.toLowerCase());
    seen.add(`&lt;${cleanKey.toLowerCase()}&gt;`);

    keys.push({
      Key: field,
      Type: "image",
      Module: mod,
      Width: width,
      width: width,
      Height: height,
      height: height,
      Scale: scale,
      scale: scale,
      Alignment: alignment,
      alignment: alignment,
      Rotate: rotate,
      rotate: rotate,
      FlipH: flipH,
      flipH: flipH,
    } as TemplateKeyItem);
  }

  const processMatch = (raw: string) => {
    const lower = raw.toLowerCase();
    // Skip known HTML element names
    if (HTML_ELEMENTS.has(lower)) return;
    // Skip if already processed
    if (seen.has(lower)) return;
    seen.add(lower);

    if (lower.includes(".")) {
      // Related field: <module.field>
      const dotIdx = lower.indexOf(".");
      const mod = lower.slice(0, dotIdx);
      const field = lower.slice(dotIdx + 1);
      const item: TemplateKeyItem = {
        Key: field,
        Type: "text",
        Module: mod,
        ...(normalizedWithLabelKeys.has(lower) || normalizedWithLabelKeys.has(field)
          ? { with_label: true }
          : {}),
      };
      keys.push(item);
    } else {
      // Primary field: <field>
      keys.push({
        Key: lower,
        Type: "text",
        Module: primaryModule,
        ...(normalizedWithLabelKeys.has(lower) ? { with_label: true } : {}),
      });
    }
  };

  // Variables inserted from the editor use a serialized ${key:"...",type:"..."} token.
  const SERIALIZED_VARIABLE_REGEX =
    /\$\{key:"([^"]+)",type:"([^"]*)"(?:,with_label:(true|false))?\}/g;
  let serializedMatch: RegExpExecArray | null;
  while ((serializedMatch = SERIALIZED_VARIABLE_REGEX.exec(htmlContent)) !== null) {
    const rawKey = serializedMatch[1];
    const lowerKey = rawKey.toLowerCase();
    const withLabel =
      serializedMatch[3] === "true" ||
      normalizedWithLabelKeys.has(lowerKey);
    if (seen.has(lowerKey)) {
      if (withLabel) {
        const existing = keys.find(
          (item) =>
            `${item.Module ?? item.module ?? ""}.${item.Key}`.toLowerCase() === lowerKey ||
            item.Key.toLowerCase() === lowerKey,
        );
        if (existing) existing.with_label = true;
      }
      continue;
    }

    seen.add(lowerKey);
    const dotIndex = rawKey.indexOf(".");
    const moduleName = dotIndex >= 0 ? rawKey.slice(0, dotIndex) : primaryModule;
    const field = dotIndex >= 0 ? rawKey.slice(dotIndex + 1) : rawKey;
    keys.push({
      Key: field.toLowerCase(),
      Type: serializedMatch[2] || "text",
      Module: moduleName,
      ...(withLabel ? { with_label: true } : {}),
    });
  }

  // 3. Match HTML-encoded tags: &lt;comment&gt; or &lt;sections.deleted_at&gt;
  const ENCODED_REGEX = /&lt;([a-z_][a-z0-9_.]*(?:\.[a-z_][a-z0-9_]*)?)&gt;/gi;
  let match: RegExpExecArray | null;
  while ((match = ENCODED_REGEX.exec(htmlContent)) !== null) {
    processMatch(match[1]);
  }

  // 4. Match raw unencoded tags: <comment> or <sections.deleted_at>
  const RAW_REGEX = /<([a-z_][a-z0-9_.]*(?:\.[a-z_][a-z0-9_]*)?)>/gi;
  while ((match = RAW_REGEX.exec(htmlContent)) !== null) {
    processMatch(match[1]);
  }

  return keys;
}


/**
 * Replaces preview divs of the items/pins table in the HTML content with
 * clean comments (<!-- items_table -->). Signature blocks are preserved as styled divs
 * with the key name in the image src (<key>) so the backend can fill in the real signature,
 * omitting any editor configuration UI.
 */
export function serializeContentWithTableComments(html: string): string {
  if (!html) return html;

    // 1. Serialize pins/items/subform table blocks → <!-- key --> or <!-- subform -->
  let result = html.replace(
    /<div\b[^>]*\b(?:data-pins-table|data-subform-table)=["']?true["']?[^>]*>(?:[\s\S]*?<\/div>|)/gi,
    (match) => {
      const isSubformBlock = /\bdata-subform-table=["']?true["']?/i.test(match);
      if (isSubformBlock) {
        // Always emit <!-- subform --> for subform table blocks
        return `<!-- subform -->`;
      }
      const keyMatch = match.match(/\bdata-key=["']([^"']*)["']/i);
      const key = keyMatch?.[1] || "items_table";
      return `<!-- ${key} -->`;
    },
  );

  // 2. Format signature blocks: Do NOT send comment!
  // Send the clean signature div with the key name in the image src (<key>),
  // without any configuration UI or toolbar divs.
  result = result.replace(
    /<div\b([^>]*\bdata-signature-block=["']?true["']?[^>]*)>(?:([\s\S]*?)<\/div\s*>|)/gi,
    (match, attrsStr, innerContent) => {
      const imgKeyMatch = attrsStr.match(/\bdata-image-key=["']([^"']*)["']/i);
      const innerSrcMatch = (innerContent || "").match(/<img\b[^>]*\bsrc=["'](?:&lt;|<)?([^"'>]+?)(?:&gt;|>)?["']/i);
      const rawKey = imgKeyMatch?.[1] || innerSrcMatch?.[1] || "";
      const cleanKey = rawKey.replace(/^[<]|>$|^&lt;|&gt;$/g, "").trim() || "signature";

      const widthMatch = attrsStr.match(/\bdata-width=["']([^"']*)["']/i);
      const width = widthMatch?.[1] || "320px";

      const alignMatch = attrsStr.match(/\bdata-alignment=["']([^"']*)["']/i);
      const alignment = alignMatch?.[1] || "left";

      const rotateMatch = attrsStr.match(/\bdata-rotate=["']([^"']*)["']/i);
      const rotate = Number(rotateMatch?.[1]) || 0;

      const flipMatch = attrsStr.match(/\bdata-flip-h=["']([^"']*)["']/i);
      const flipH = flipMatch?.[1] === "true";

      const alignMargin =
        alignment === "center"
          ? "margin: 16px auto;"
          : alignment === "right"
          ? "margin: 16px 0 16px auto;"
          : "margin: 16px 0;";

      const transformStyle =
        rotate || flipH
          ? `transform: rotate(${rotate}deg) scaleX(${flipH ? -1 : 1}); transform-origin: center center;`
          : "";

      return `<div data-signature-block="true" data-image-key="${cleanKey}" data-width="${width}" data-alignment="${alignment}" data-rotate="${rotate}" data-flip-h="${flipH}" class="signature-block" style="width: ${width}; max-width: 100%; ${alignMargin} box-sizing: border-box; page-break-inside: avoid;"><div class="signature-preview-container" style="border: 2px dashed #cbd5e1; border-radius: 8px; background-color: #f8fafc; padding: 14px; min-height: 100px; display: flex; align-items: center; justify-content: center; box-sizing: border-box;"><img src="<${cleanKey}>" alt="signature" class="signature-image" style="max-width: 100%; height: auto; max-height: 120px; object-fit: contain; display: block; margin: 0 auto; ${transformStyle}" /></div></div>`;
    },
  );

  // 3. Serialize dynamic image variable blocks → <!--Image key="key" width="..." scale="..." alignment="..." rotate="..." flipH="..." -->
  result = result.replace(
    /<div\b([^>]*\bdata-image-variable=["']?true["']?[^>]*)>(?:[\s\S]*?<\/div\s*>|)/gi,
    (match, attrsStr) => {
      const src = attrsStr || match;
      const keyMatch = src.match(/\bdata-key=["']([^"']*)["']/i);
      const key = keyMatch?.[1] || "image_key";

      const widthMatch = src.match(/\bdata-width=["']([^"']*)["']/i);
      const width = widthMatch?.[1] || "360px";

      const heightMatch = src.match(/\bdata-height=["']([^"']*)["']/i);
      const height = heightMatch?.[1] || "auto";

      const scaleMatch = src.match(/\bdata-scale=["']([^"']*)["']/i);
      const scale = scaleMatch?.[1] ? Number(scaleMatch[1]) : 1;

      const alignMatch = src.match(/\bdata-alignment=["']([^"']*)["']/i);
      const alignment = alignMatch?.[1] || "left";

      const rotateMatch = src.match(/\bdata-rotate=["']([^"']*)["']/i);
      const rotate = Number(rotateMatch?.[1]) || 0;

      const flipMatch = src.match(/\bdata-flip-h=["']([^"']*)["']/i);
      const flipH = flipMatch?.[1] === "true";

      const parts = [`key="${key}"`];
      if (width) parts.push(`width="${width}"`);
      if (height && height !== "auto") parts.push(`height="${height}"`);
      if (scale !== undefined && !isNaN(scale)) parts.push(`scale="${scale}"`);
      if (alignment) parts.push(`alignment="${alignment}"`);
      if (rotate) parts.push(`rotate="${rotate}"`);
      if (flipH) parts.push(`flipH="true"`);

      return `<!--Image ${parts.join(" ")} -->`;
    },
  );

  return result;
}

/**
 * Detects items table signature comments or tags in the saved HTML content
 * (e.g. <!-- items_table --> or <!-- item_table --> or <items_table>)
 * and fetches the configuration from the keys array to dynamically render
 * the preview table with the configured columns in the editor.
 */
export function hydrateTablesFromKeys(
  html: string,
  keys?: { Key?: string; Type?: string; Module?: string; Columns?: string[]; columns?: string[] }[],
): string {
  if (!html) return html;

  const tableKeyItems = Array.isArray(keys)
    ? keys.filter(
        (k) =>
          k.Type === "item_table" ||
        k.Type === "item-table" ||
          k.Key === "items_table" ||
          k.Key === "pins_table" ||
        (k as any).type === "item_table" ||
        (k as any).type === "item-table",
      )
    : [];

  const defaultTableKeyItem = tableKeyItems[0];

  const SIGNATURE_REGEX =
    /(?:<!--\s*(items?_table|pins(?:_table)?)\s*-->|&lt;\s*(items?_table|pins(?:_table)?)\s*&gt;|<\s*(items?_table|pins(?:_table)?)\s*>)/gi;

  const replaceWithDiv = (sigKey: string) => {
    const matchedKeyItem =
      tableKeyItems.find(
        (k) => k.Key?.toLowerCase() === sigKey.toLowerCase(),
      ) || defaultTableKeyItem;

    const rawCols =
      matchedKeyItem?.Columns ||
      matchedKeyItem?.columns ||
      ["snapshot", "location", "item_name", "variation", "quantity", "unit_price", "total_price"];

    const cols = Array.from(new Set(rawCols));

    const key = matchedKeyItem?.Key || sigKey || "items_table";
    const type = matchedKeyItem?.Type || "item-table";
    const module = matchedKeyItem?.Module || "pins";

    const taxId = (matchedKeyItem as any)?.tax_id ?? (matchedKeyItem as any)?.tax;
    const escapeValue = (value: string) => value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
    const attribute = `{type: '${escapeValue(type)}'${
      taxId != null ? `, tax: '${escapeValue(String(taxId))}'` : ""
    }}`;

    return `<div data-pins-table="true" data-key="${key}" data-module="${module}" data-columns="${cols.join(",")}" data-title="Pins List" data-include-total="true"><table attribute="${attribute}"></table></div>`;
  };

  // If already contains <div data-pins-table="true", synchronize columns from keys if present
  if (/<div\b[^>]*\bdata-pins-table=["']?true["']?/i.test(html)) {
    return html.replace(
      /<div\b([^>]*\bdata-pins-table=["']?true["']?[^>]*)>/gi,
      (match, attrsStr) => {
        const keyMatch = attrsStr.match(/\bdata-key=["']([^"']*)["']/i);
        const key = keyMatch?.[1] || "items_table";
        const matchedKeyItem =
          tableKeyItems.find(
            (k) => k.Key?.toLowerCase() === key.toLowerCase(),
          ) || defaultTableKeyItem;

        if (matchedKeyItem) {
          let updated = match;
          const cols = matchedKeyItem.Columns || matchedKeyItem.columns;
          if (cols && cols.length > 0) {
            updated = updated.replace(
              /\bdata-columns=["'][^"']*["']/i,
              `data-columns="${cols.join(",")}"`,
            );
          }
          const itemTaxId = (matchedKeyItem as any)?.tax_id ?? (matchedKeyItem as any)?.tax;
          if (itemTaxId != null) {
            if (/\bdata-tax-id=["'][^"']*["']/i.test(updated)) {
              updated = updated.replace(
                /\bdata-tax-id=["'][^"']*["']/i,
                `data-tax-id="${itemTaxId}"`,
              );
            } else {
              updated = updated.replace(/>$/, ` data-tax-id="${itemTaxId}">`);
            }
          }
          return updated;
        }
        return match;
      },
    );
  }

  // Replace table signature comments -> preview divs
  let result = html.replace(SIGNATURE_REGEX, (_full, g1, g2, g3) => {
    const sigKey = g1 || g2 || g3 || "items_table";
    return replaceWithDiv(sigKey);
  });

  // Replace subform table comments from keys (<!-- subform --> or <!-- key --> -> <div data-subform-table="true" ...>)
  if (Array.isArray(keys)) {
    const subformKeys = keys.filter(
      (k) =>
        k.Type === "subformtable" ||
        (k as any).type === "subformtable" ||
        k.Key === "subform" ||
        (k as any).key === "subform",
    );
    for (const sk of subformKeys) {
      const skKey = sk.Key || (sk as any).key || "subform";
      const skCols = sk.Columns || (sk as any).columns || [];
      const skMod = sk.Module || (sk as any).module || (skKey !== "subform" ? skKey : "sections");
      const subformRegex = new RegExp(`<!--\\s*(?:subform|${skKey}|${skMod})\\s*-->`, "i");
      result = result.replace(
        subformRegex,
        `<div data-subform-table="true" data-key="subform" data-type="subformtable" data-module="${skMod}" data-columns="${skCols.join(",")}" data-title="${formatFieldLabel(skMod)} Details"></div>`,
      );
    }
  }

  // Replace legacy signature block comments -> signature preview divs
  // Pattern: <!-- signature:imageKey:encodedLabel -->
  result = result.replace(
    /<!--\s*signature:([^:\s]*):?([^-\s]*)\s*-->/gi,
    (_full, imageKey) => {
      const cleanKey = (imageKey || "signature").replace(/^[<]|>$|^&lt;|&gt;$/g, "").trim();
      return `<div data-signature-block="true" data-image-key="${cleanKey}" data-width="320px" data-alignment="left"><div class="signature-preview-container" style="border: 2px dashed #cbd5e1; border-radius: 8px; background-color: #f8fafc; padding: 14px; min-height: 100px; display: flex; align-items: center; justify-content: center; box-sizing: border-box;"><img src="<${cleanKey}>" alt="signature" class="signature-image" style="max-width: 100%; height: auto; max-height: 120px; object-fit: contain; display: block; margin: 0 auto;" /></div></div>`;
    },
  );

  // Replace dynamic image comments <!--Image ... --> -> dynamic image preview divs
  result = result.replace(
    /<!--\s*Image\b([^>]*?)\s*(?:-->|--1>)/gi,
    (_full, attrsStr) => {
      const keyMatch = attrsStr.match(/\bkey=["']([^"']*)["']/i);
      const key = keyMatch?.[1] || "image_key";

      const widthMatch = attrsStr.match(/\bwidth=["']([^"']*)["']/i);
      const width = widthMatch?.[1] || "360px";

      const heightMatch = attrsStr.match(/\bheight=["']([^"']*)["']/i);
      const height = heightMatch?.[1] || "auto";

      const scaleMatch = attrsStr.match(/\bscale=["']([^"']*)["']/i);
      const scale = scaleMatch?.[1] || "1";

      const alignMatch = attrsStr.match(/\balignment=["']([^"']*)["']/i);
      const alignment = alignMatch?.[1] || "left";

      const rotateMatch = attrsStr.match(/\brotate=["']([^"']*)["']/i);
      const rotate = rotateMatch?.[1] || "0";

      const flipMatch = attrsStr.match(/\bflipH=["']([^"']*)["']/i);
      const flipH = flipMatch?.[1] === "true";

      return `<div data-image-variable="true" data-key="${key}" data-width="${width}" data-height="${height}" data-scale="${scale}" data-alignment="${alignment}" data-rotate="${rotate}" data-flip-h="${flipH}"></div>`;
    },
  );

  return result;
}


/**
 * Builds the template save payload as a plain object including Keys extracted from content.
 * Content is sent with a clean comment signature <!-- items_table --> instead of the preview div.
 */
export function buildTemplateSaveObject(params: {
  name: string;
  content: string;
  moduleName?: string;
  category?: string;
  description?: string;
  withLabelKeys?: Set<string>;
  [key: string]: unknown;
}) {
  const { name, content, moduleName = "quotations", withLabelKeys, ...rest } = params;
  const keys = extractTemplateKeys(content, moduleName, withLabelKeys);

  // Send clean signature comment <!-- items_table --> instead of the preview div
  const payloadContent = serializeContentWithTableComments(content);

  return {
    template_name: name,
    content: payloadContent,
    module_name: moduleName,
    ...rest,
    keys,
    Keys: keys,
  };
}

/**
 * Converts a base64 data URL into a binary File object.
 */
export function dataUrlToFile(dataUrl: string, fileName?: string): File | null {
  try {
    const [header, base64] = dataUrl.split(",");
    if (!header || !base64) return null;
    const mimeMatch = header.match(/:(.*?);/);
    const mime = mimeMatch?.[1] || "image/png";
    const ext = mime.split("/")[1]?.replace("+xml", "") || "png";

    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const name =
      fileName && fileName.includes(".")
        ? fileName
        : `image_${Date.now()}_${Math.random().toString(36).substring(2, 6)}.${ext}`;
    return new File([bytes], name, { type: mime });
  } catch {
    return null;
  }
}

/**
 * Scans HTML content for embedded data URLs (e.g. data:image/png;base64,...),
 * converts each into a binary File object, and replaces the massive base64 in the HTML
 * with a clean filename reference.
 */
export function extractBinaryFilesFromHtml(html: string): {
  files: File[];
  cleanHtml: string;
} {
  if (!html) return { files: [], cleanHtml: html };

  const files: File[] = [];
  const DATA_URL_REGEX = /<img\b([^>]*?)\bsrc=["'](data:([^;]+);base64,([^"']+))["']([^>]*?)>/gi;

  let index = 0;
  const cleanHtml = html.replace(
    DATA_URL_REGEX,
    (fullMatch, preAttrs, fullDataUrl, mimeType, base64Data, postAttrs) => {
      index++;
      const ext = mimeType.split("/")[1]?.replace("+xml", "") || "png";
      const altMatch = (preAttrs + postAttrs).match(/\balt=["']([^"']+)["']/i);
      const dataNameMatch = (preAttrs + postAttrs).match(/\bdata-filename=["']([^"']+)["']/i);
      const rawName = dataNameMatch?.[1] || altMatch?.[1];
      const fileName =
        rawName && rawName.includes(".") ? rawName : `image_${index}.${ext}`;

      const file = dataUrlToFile(fullDataUrl, fileName);
      if (file) {
        files.push(file);
      }
      return `<img ${preAttrs}src="${fileName}" data-filename="${fileName}"${postAttrs}>`;
    }
  );

  return { files, cleanHtml };
}

/**
 * Builds the full template save payload as FormData with binary files attached.
 */
export function buildTemplateFormData(params: {
  name: string;
  content: string;
  moduleName?: string;
  category?: string;
  description?: string;
  files?: (File | Blob)[];
  file?: File | Blob;
  images?: (File | Blob)[];
  attachments?: (File | Blob)[];
  [key: string]: unknown;
}): FormData {
  const {
    name,
    content,
    moduleName = "quotations",
    files: explicitFiles,
    file: explicitFile,
    images: explicitImages,
    attachments: explicitAttachments,
    withLabelKeys,
    ...rest
  } = params;

  const keys = extractTemplateKeys(content, moduleName, withLabelKeys as Set<string> | undefined);

  // 1. Extract any embedded base64 data-URL images from the HTML and convert them to binary Files
  const { files: extractedFiles, cleanHtml } = extractBinaryFilesFromHtml(content);

  // 2. Aggregate all binary files
  const allBinaryFiles: File[] = [...extractedFiles];

  const collectFile = (item: unknown, fallbackName = "file") => {
    if (item instanceof File) {
      allBinaryFiles.push(item);
    } else if (item instanceof Blob) {
      allBinaryFiles.push(
        new File([item], fallbackName, { type: item.type || "application/octet-stream" })
      );
    }
  };

  if (Array.isArray(explicitFiles)) {
    explicitFiles.forEach((f, i) => collectFile(f, `file_${i + 1}`));
  }
  if (explicitFile) {
    collectFile(explicitFile, "file_primary");
  }
  if (Array.isArray(explicitImages)) {
    explicitImages.forEach((f, i) => collectFile(f, `image_${i + 1}`));
  }
  if (Array.isArray(explicitAttachments)) {
    explicitAttachments.forEach((f, i) => collectFile(f, `attachment_${i + 1}`));
  }

  // 3. Assemble FormData (Pure multipart with NO base64 strings)
  const fd = new FormData();
  fd.append("template_name", name);
  // Send clean HTML content without base64 strings and with signature comments instead of preview divs
  const payloadHtml = serializeContentWithTableComments(cleanHtml);
  fd.append("content", payloadHtml);
  fd.append("module_name", moduleName);
  fd.append("keys", JSON.stringify(keys));

  // Deduplicate files by name and size
  const seenFileKeys = new Set<string>();
  const uniqueBinaryFiles: File[] = [];
  for (const file of allBinaryFiles) {
    const key = `${file.name}:${file.size}`;
    if (!seenFileKeys.has(key)) {
      seenFileKeys.add(key);
      uniqueBinaryFiles.push(file);
    }
  }

  // 4. Append all binary files under the plain repeated "attachments" key
  uniqueBinaryFiles.forEach((file) => {
    fd.append("attachments", file, file.name);
  });

  // 6. Append any remaining fields in rest
  for (const [key, value] of Object.entries(rest)) {
    if (value === undefined || value === null) continue;
    if (
      key === "files" ||
      key === "file" ||
      key === "images" ||
      key === "attachments"
    ) {
      continue;
    }

    if (value instanceof File) {
      fd.append(key, value, value.name);
    } else if (value instanceof Blob) {
      fd.append(key, value, (value as File).name || "blob");
    } else if (Array.isArray(value) && value.some((v) => v instanceof Blob || v instanceof File)) {
      for (const item of value) {
        if (item instanceof File) {
          fd.append(key, item, item.name);
        } else if (item instanceof Blob) {
          fd.append(key, item, "blob");
        }
      }
    } else if (typeof value === "object") {
      fd.append(key, JSON.stringify(value));
    } else {
      fd.append(key, String(value));
    }
  }

  return fd;
}

/**
 * Default payload builder returning FormData for template creation/update.
 */
export const buildTemplateSavePayload = buildTemplateFormData;


