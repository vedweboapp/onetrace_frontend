import api from "@/core/api/axios";
import {
  formatFieldLabel,
  parseModuleVariables,
  type VariableItem,
} from "@/shared/templates/api/template-variables.api";
import type { EmailVariable, EmailVariableGroup } from "@/features/email-templates/types/email-template.types";

export function emailVariableToken(key: string): string {
  return `{{${key}}}`;
}

function toVariable(item: VariableItem): EmailVariable {
  return { key: item.key, label: item.label || formatFieldLabel(item.key), token: emailVariableToken(item.key) };
}

function flatten(items: VariableItem[]): VariableItem[] {
  return items.flatMap((item) =>
    item.key.includes(".section.") && item.children ? flatten(item.children) : [item],
  );
}

export function buildEmailVariableGroups(
  raw: unknown,
  moduleName: string,
  moduleLabel: string,
): EmailVariableGroup[] {
  const payload =
    Array.isArray(raw) ? { fields: raw } : raw && typeof raw === "object" && Array.isArray((raw as { data?: unknown }).data)
      ? { fields: (raw as { data: unknown[] }).data }
      : raw;
  const data = parseModuleVariables(payload, moduleName);
  const groups: EmailVariableGroup[] = [];
  if (data.primaryKeys.length > 0) {
    groups.push({ key: "__primary", label: moduleLabel || formatFieldLabel(moduleName), variables: data.primaryKeys.map(toVariable) });
  }
  for (const [key, items] of Object.entries(data.relatedModules)) {
    const variables = flatten(items).map(toVariable);
    if (variables.length > 0) groups.push({ key, label: formatFieldLabel(key), variables });
  }
  return groups;
}

/** GET listmodules/?module_name= — fields available as merge variables. */
export async function fetchEmailVariables(moduleName: string, moduleLabel: string): Promise<EmailVariableGroup[]> {
  const { data } = await api.get("listmodules/", {
    params: { module_name: moduleName },
    skipErrorToast: true,
  });
  return buildEmailVariableGroups(data, moduleName, moduleLabel);
}
