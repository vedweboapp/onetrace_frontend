import React, { useRef, useState } from "react";
import { FIELD_TYPES } from "./fieldTypes";
import { AppButton as Button } from "@/shared/ui/app-button";
import { GripVertical, Plus, Trash2 } from "lucide-react";
import { useDrag, useDrop } from "react-dnd";
import { surfaceInputClassName, surfaceSelectClassName, surfaceTextareaClassName } from "@/shared/ui";

interface FieldConfigModalProps {
  fieldType: string;
  initialConfig: any;
  onSave: (config: any) => void;
  onClose: () => void;
}

function InfoIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      className="inline-block ml-1.5 mb-0.5 text-amber-500 shrink-0"
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="currentColor"
    >
      <path d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2zm0 4a1 1 0 1 1 0 2 1 1 0 0 1 0-2zm-1 4h2v6h-2v-6z" />
    </svg>
  );
}

const OPTION_DND_TYPE = "FIELD_CONFIG_OPTION";

export type OptionItem = {
  label: string;
  value: string;
};

const parseOptionsLines = (text: string): string[] =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");

const toOptionItem = (option: unknown): OptionItem => {
  if (typeof option === "string") return { label: option, value: option };
  const obj =
    typeof option === "object" && option !== null
      ? (option as { label?: unknown; value?: unknown })
      : {};
  const label = String(obj.label ?? obj.value ?? "");
  return { label, value: String(obj.value ?? obj.label ?? "") };
};

const normalizeOptionValue = (option: unknown): string => {
  if (typeof option === "string") return option;
  return String(
    (option as { label?: unknown; value?: unknown } | null)?.label ??
      (option as { label?: unknown; value?: unknown } | null)?.value ??
      "",
  );
};

type DraggableOptionRowProps = {
  option: OptionItem;
  index: number;
  onChange: (index: number, option: OptionItem) => void;
  onDelete: (index: number) => void;
  onMove: (fromIndex: number, toIndex: number) => void;
};

function DraggableOptionRow({
  option,
  index,
  onChange,
  onDelete,
  onMove,
}: DraggableOptionRowProps) {
  const rowRef = useRef<HTMLDivElement | null>(null);

  const [, drop] = useDrop(
    () => ({
      accept: OPTION_DND_TYPE,
      hover: (item: { index: number }, monitor) => {
        if (!rowRef.current) return;
        const fromIndex = item.index;
        const toIndex = index;
        if (fromIndex === toIndex) return;

        const rect = rowRef.current.getBoundingClientRect();
        const midpoint = (rect.bottom - rect.top) / 2;
        const clientOffset = monitor.getClientOffset();
        if (!clientOffset) return;
        const hoverY = clientOffset.y - rect.top;

        if (fromIndex < toIndex && hoverY < midpoint) return;
        if (fromIndex > toIndex && hoverY > midpoint) return;

        onMove(fromIndex, toIndex);
        item.index = toIndex;
      },
    }),
    [index, onMove],
  );

  const [{ isDragging }, drag] = useDrag(
    () => ({
      type: OPTION_DND_TYPE,
      item: { index },
      collect: (monitor) => ({ isDragging: monitor.isDragging() }),
    }),
    [index],
  );

  const setRowNode = React.useCallback(
    (node: HTMLDivElement | null) => {
      rowRef.current = node;
      drop(node);
    },
    [drop],
  );

  return (
    <div
      ref={setRowNode}
      className={`flex flex-col gap-2 rounded-md border border-gray-200 bg-white p-2.5 transition dark:border-slate-700 dark:bg-slate-900 ${
        isDragging ? "opacity-50" : ""
      }`}
    >
      <div className="flex items-center gap-2">
        <button
          ref={drag as unknown as React.Ref<HTMLButtonElement>}
          type="button"
          aria-label="Drag option"
          className="flex size-8 shrink-0 cursor-grab items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-600 active:cursor-grabbing dark:hover:bg-slate-800 dark:hover:text-slate-200"
        >
          <GripVertical className="size-4" />
        </button>

        {/* Option text input */}
        <input
          type="text"
          value={option.label}
          onChange={(e) =>
            onChange(index, {
              ...option,
              label: e.target.value,
              value: e.target.value,
            })
          }
          placeholder="Option label"
          className="min-w-0 flex-1 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:ring-2 focus:ring-[color:var(--dash-accent)] dark:border-slate-600 dark:bg-slate-800 dark:text-gray-100"
        />

        <button
          type="button"
          aria-label="Delete option"
          onClick={() => onDelete(index)}
          className="flex size-8 shrink-0 items-center justify-center rounded text-red-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30"
        >
          <Trash2 className="size-4" />
        </button>
      </div>

    </div>
  );
}
export default function FieldConfigModal({
  fieldType,
  initialConfig,
  onSave,
  onClose,
}: FieldConfigModalProps) {
  const typeConfig = FIELD_TYPES[fieldType] || FIELD_TYPES.single_line;
  
  const [config, setConfig] = useState<any>(() => {
    const base = initialConfig || (typeConfig ? typeConfig.defaultConfig() : FIELD_TYPES.single_line.defaultConfig());
    const hasLegacyColorOptions =
      base.associated_value_type === "color" ||
      base.associated_options?.[0]?.associated_value_type === "color";
    const legacyOptions =
      Array.isArray(base.associated_options) && base.associated_options.length > 0
        ? base.associated_options
        : base.options || [];
    const initialOptions = hasLegacyColorOptions
      ? legacyOptions.map((option: unknown) => {
          const label = normalizeOptionValue(option);
          return { label, value: label };
        })
      : Array.isArray(base.options)
        ? base.options
        : [];

    const normalized = {
      ...base,
      field_label: base.field_label || base.label || "",
      api_name: base.api_name || base.name || "",
      field_type: base.field_type || base.type || fieldType,
      options: initialOptions,
    };
    delete normalized.label;
    delete normalized.name;
    delete normalized.type;
    delete normalized.is_composite;
    delete normalized.composite_items;
    delete normalized.fill_field;
    delete normalized.fill_field_id;
    delete normalized.target_image_field;
    delete normalized.target_field;
    delete normalized.fillField;
    delete normalized.fillFieldId;
    delete normalized.targetImageField;
    delete normalized.targetField;
    delete normalized.associated_options;
    delete normalized.associated_value_type;
    delete normalized.associatedValueType;

    normalized.api_name = (normalized.api_name || normalized.field_label || "").trim().replace(/\s+/g, "_").toLowerCase();
    return normalized;
  });

  const [optionsText, setOptionsText] = useState(
    (config.options || []).map(normalizeOptionValue).join("\n")
  );
  const [optionsMode, setOptionsMode] = useState<"normal" | "mass">("normal");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [debounceTimer, setDebounceTimer] = useState<NodeJS.Timeout | null>(null);

  const handleChange = (key: string, value: any) => {
    setConfig((prev: any) => {
      let mappedKey = key;
      if (key === "label") mappedKey = "field_label";
      if (key === "name") mappedKey = "api_name";
      if (key === "type") mappedKey = "field_type";

      const newConfig = { ...prev, [mappedKey]: value };
      if (mappedKey === "field_label") {
        newConfig.api_name = value.trim().replace(/\s+/g, "_").toLowerCase();
      }
      return newConfig;
    })
  };



  const getOptionsList = (): string[] => {
    const fromText = parseOptionsLines(optionsText);
    if (fromText.length > 0) return fromText;
    return (config.options || []).map((o: any) =>
      typeof o === "string" ? o : String(o.label ?? o.value ?? ""),
    );
  };

  const applyOptionsUpdate = (lines: string[]) => {
    setConfig((prev: any) => {
      const nextOptions: OptionItem[] = lines.map((line) => ({
        label: line,
        value: line,
      }));

      const next = { ...prev, options: nextOptions };
      const currentDefault = prev.defaultValue;

      if (typeof currentDefault === "string" && currentDefault !== "") {
        if (!lines.includes(currentDefault)) {
          next.defaultValue = "";
        }
      } else if (Array.isArray(currentDefault)) {
        next.defaultValue = currentDefault.filter((v: string) => lines.includes(v));
      }

      return next;
    });
  };

  const handleNormalOptionChange = (index: number, updated: OptionItem) => {
    const nextOptions = (config.options || []).map(toOptionItem);
    nextOptions[index] = updated;
    setConfig((prev: any) => {
      const next = { ...prev, options: nextOptions };
      const optLabels = nextOptions.map((o: OptionItem) => o.label);
      if (typeof prev.defaultValue === "string" && prev.defaultValue !== "" && !optLabels.includes(prev.defaultValue)) {
        next.defaultValue = "";
      } else if (Array.isArray(prev.defaultValue)) {
        next.defaultValue = prev.defaultValue.filter((v: string) => optLabels.includes(v));
      }
      return next;
    });
    setOptionsText(nextOptions.map((o: OptionItem) => o.label).join("\n"));
  };

  const handleAddNormalOption = () => {
    const newOpt: OptionItem = { label: "", value: "" };
    const nextOptions = [...(config.options || []).map(toOptionItem), newOpt];
    setConfig((prev: any) => ({ ...prev, options: nextOptions }));
    setOptionsText(nextOptions.map((o: OptionItem) => o.label).join("\n"));
  };

  const _unusedAdd = () => {
    const nextOptions = [...(config.options || []).map(toOptionItem), { label: "", value: "" }];
    setConfig((prev: any) => ({ ...prev, options: nextOptions }));
    setOptionsText(nextOptions.map((o: OptionItem) => o.label).join("\n"));
  };

  const handleDeleteNormalOption = (index: number) => {
    const nextOptions = (config.options || []).map(toOptionItem);
    nextOptions.splice(index, 1);
    setConfig((prev: any) => {
      const next = { ...prev, options: nextOptions };
      const optLabels = nextOptions.map((o: OptionItem) => o.label);
      if (typeof prev.defaultValue === "string" && prev.defaultValue !== "" && !optLabels.includes(prev.defaultValue)) {
        next.defaultValue = "";
      } else if (Array.isArray(prev.defaultValue)) {
        next.defaultValue = prev.defaultValue.filter((v: string) => optLabels.includes(v));
      }
      return next;
    });
    setOptionsText(nextOptions.map((o: OptionItem) => o.label).join("\n"));
  };

  const handleMoveNormalOption = (fromIndex: number, toIndex: number) => {
    const nextOptions = (config.options || []).map(toOptionItem);
    const [moved] = nextOptions.splice(fromIndex, 1);
    nextOptions.splice(toIndex, 0, moved);
    setConfig((prev: any) => ({ ...prev, options: nextOptions }));
    setOptionsText(nextOptions.map((o: OptionItem) => o.label).join("\n"));
  };

  const switchOptionsMode = (mode: "normal" | "mass") => {
    if (mode === "normal") {
      if (debounceTimer) clearTimeout(debounceTimer);
      applyOptionsUpdate(parseOptionsLines(optionsText));
    } else {
      setOptionsText((config.options || []).map(normalizeOptionValue).join("\n"));
    }
    setOptionsMode(mode);
  };
  const handleOptionsTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setOptionsText(e.target.value);
    if (debounceTimer) clearTimeout(debounceTimer);
    const timer = setTimeout(() => {
      applyOptionsUpdate(parseOptionsLines(e.target.value));
    }, 800);
    setDebounceTimer(timer);
  };

  const handleOptionsBlur = () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    applyOptionsUpdate(parseOptionsLines(optionsText));
  };

  const handleSave = () => {
    let finalOptions: any[];
    if (optionsMode === "normal") {
      finalOptions = (config.options || []).map((option: unknown) => {
        const normalized = toOptionItem(option);
        const value = normalized.value || normalized.label;
        return { label: normalized.label, value };
      });
    } else {
      finalOptions = parseOptionsLines(optionsText).map((line) => ({
        label: line,
        value: line,
      }));
    }

    const finalConfig = {
      ...config,
      options: finalOptions,
      field_type: config.field_type || fieldType,
    };

    const newErrors: Record<string, string> = {};
    (typeConfig.configFields || []).forEach((f: any) => {
      let mappedKey = f.key;
      if (f.key === "label") mappedKey = "field_label";
      if (f.key === "name") mappedKey = "api_name";
      if (f.key === "type") mappedKey = "field_type";

      const val = finalConfig[mappedKey];
      if (f.required) {
        if (f.type === "checkbox") {
          if (!val) newErrors[f.key] = "Required";
        } else if (f.type === "options") {
          if (!finalConfig.options || finalConfig.options.length === 0) {
            newErrors[f.key] = "At least one option required";
          }
        } else {
          if (val === undefined || val === null || String(val).trim() === "")
            newErrors[f.key] = "Required";
        }
      }
      if (
        f.maxLength &&
        f.type === "text" &&
        val !== undefined && val !== null &&
        String(val).length > f.maxLength
      ) {
        newErrors[f.key] = `Maximum ${f.maxLength} characters allowed`;
      }
    });

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setErrors({});
    onSave(finalConfig);
  };

  const renderField = (field: any) => {
    let mappedKey = field.key;
    if (field.key === "label") mappedKey = "field_label";
    if (field.key === "name") mappedKey = "api_name";
    if (field.key === "type") mappedKey = "field_type";

    switch (field.type) {
      case "text":
        return (
          <div key={field.key}>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              {field.label}
              <span className="text-red-500">{field.required ? "*" : ""}</span>
            </label>
            <input
              type="text"
              value={config[mappedKey] || ""}
              onChange={(e) => handleChange(field.key, e.target.value)}
              aria-required={field.required}
              maxLength={field.maxLength || undefined}
            className={`${surfaceInputClassName} ${errors[field.key] ? "border-red-500" : ""}`}

            />
            {field.maxLength && (
              <p className="text-xs text-gray-400 mt-1 text-right">
                {String(config[mappedKey] || "").length} / {field.maxLength}
              </p>
            )}
            {errors[field.key] && (
              <p className="text-red-600 text-sm mt-1">{errors[field.key]}</p>
            )}
          </div>
        );

      case "textarea":
        return (
          <div key={field.key}>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              {field.label}
            </label>
            <textarea
              value={config[mappedKey] || ""}
              onChange={(e) => handleChange(field.key, e.target.value)}
              rows={3}
              className={`${surfaceTextareaClassName} ${errors[field.key] ? "border-red-500" : ""}`}
            />
            {errors[field.key] && (
              <p className="text-red-600 text-sm mt-1">{errors[field.key]}</p>
            )}
          </div>
        );

      case "number":
        return (
          <div key={field.key}>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              {field.label}
            </label>
            <input
              type="number"
              value={config[mappedKey] || ""}
              onChange={(e) =>
                handleChange(field.key, parseInt(e.target.value) || 0)
              }
              className={`${surfaceInputClassName} ${errors[field.key] ? "border-red-500" : ""}`}
            />
            {errors[field.key] && (
              <p className="text-red-600 text-sm mt-1">{errors[field.key]}</p>
            )}
          </div>
        );

      case "checkbox":
        return (
          <div key={field.key}>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={config[mappedKey] || false}
                onChange={(e) => handleChange(field.key, e.target.checked)}
                className="w-4 h-4 accent-[color:var(--dash-accent,#111111)]"
              />
              <span className="text-sm text-gray-700">{field.label}</span>
              {field.showInfoIcon && <InfoIcon />}
            </label>
            {errors[field.key] && (
              <p className="text-red-600 text-sm mt-1">{errors[field.key]}</p>
            )}
          </div>
        );

      case "checkbox-with-panel":
        return (
          <div key={field.key}>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                id={`chk-${field.key}`}
                checked={config[mappedKey] || false}
                onChange={(e) => handleChange(field.key, e.target.checked)}
                className="w-4 h-4"
              />
              <span className="text-sm text-gray-700">{field.label}</span>
              {field.showInfoIcon && <InfoIcon />}
            </label>
            {config[mappedKey] && field.panelFields?.length > 0 && (
              <div className="mt-3 ml-1 p-4 bg-gray-50 border border-gray-200 rounded-lg space-y-3">
                {field.panelFields.map((pf: any) => renderField(pf))}
              </div>
            )}
          </div>
        );

      case "radio-group":
        return (
          <div key={field.key}>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              {field.label}
            </label>
            <div className="flex items-center gap-6">
              {field.options.map((opt: any) => (
                <label
                  key={opt.value}
                  className="flex items-center gap-2 cursor-pointer text-sm text-gray-700"
                >
                  <input
                    type="radio"
                    name={field.key}
                    value={opt.value}
                    checked={config[mappedKey] === opt.value}
                    onChange={() => handleChange(field.key, opt.value)}
                    className="w-4 h-4 accent-[color:var(--dash-accent)] border-[color:var(--dashed-accent,#111111)]"
                  />
                  {opt.label}
                </label>
              ))}
            </div>
          </div>
        );

      case "drop-down":
        return (
          <div key={field.key}>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              {field.label}
            </label>
            <select
              value={config[mappedKey] ?? ""}
              onChange={(e) => {
                const val = isNaN(Number(e.target.value))
                  ? e.target.value
                  : Number(e.target.value);
                handleChange(field.key, val);
              }}
                            className={`${surfaceSelectClassName} ${errors[field.key] ? "border-red-500" : ""}`}
            >
              {field.options?.map((option: any, index: number) => (
                <option value={option.value} key={index} className="hover:bg-[color:var(--dash-accent,#111111)]">
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        );

      case "option-default": {
        const options: { label: string; value: string }[] = getOptionsList().map((opt) => ({
          label: opt,
          value: opt,
        }));
        const current = config[mappedKey] != null ? String(config[mappedKey]) : "";
        const validValue = options.some((o) => o.value === current) ? current : "";

        return (
          <div key={field.key}>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              {field.label}
            </label>
            <select
              value={validValue}
              onChange={(e) => handleChange(field.key, e.target.value)}
              disabled={options.length === 0}
              className="w-full px-4 py-2 border border-gray-300 dark:border-slate-600 rounded-[8px] focus:ring-2 focus:ring-[color:var(--dash-accent)] outline-none bg-white dark:bg-slate-800 text-gray-900 dark:text-gray-100 disabled:bg-gray-50 dark:disabled:bg-slate-800 disabled:text-gray-400"
            >
              <option value="">— None —</option>
              {options.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            {options.length === 0 ? (
              <p className="text-xs text-gray-500 mt-1">
                {isComposite
                  ? "Select prebuilds above to choose a default"
                  : "Add options above to choose a default"}
              </p>
            ) : null}
          </div>
        );
      }

      case "option-default-multi": {
        const options: { label: string; value: string }[] = getOptionsList().map((opt) => ({
          label: opt,
          value: opt,
        }));
        const rawSelected: string[] = Array.isArray(config[mappedKey])
          ? config[mappedKey].map(String)
          : config[mappedKey] != null && config[mappedKey] !== ""
            ? [String(config[mappedKey])]
            : [];
        const selected = rawSelected.filter((v: string) => options.some((o) => o.value === v));

        return (
          <div key={field.key}>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              {field.label}
            </label>
            {options.length === 0 ? (
              <p className="text-sm text-gray-500">
                {isComposite
                  ? "Select prebuilds above to choose defaults"
                  : "Add options above to choose defaults"}
              </p>
            ) : (
              <div className="flex flex-col gap-2 p-3 border border-gray-200 dark:border-slate-600 rounded-[8px] bg-gray-50 dark:bg-slate-800 max-h-40 overflow-y-auto">
                {options.map((opt) => (
                  <label
                    key={opt.value}
                    className="flex items-center gap-2 cursor-pointer text-sm text-gray-700 dark:text-gray-300"
                  >
                    <input
                      type="checkbox"
                      checked={selected.includes(opt.value)}
                      onChange={(e) => {
                        const next = e.target.checked
                          ? [...selected, opt.value]
                          : selected.filter((v) => v !== opt.value);
                        handleChange(field.key, next);
                      }}
                      className="w-4 h-4 accent-[color:var(--dash-accent)]"
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
        );
      }

      case "options": {
        const normalOptions: OptionItem[] = (config.options || []).map(toOptionItem);

        return (
          <div key={field.key} className="space-y-3">
            {/* ── Composite toggle (picklist / multi-select only) ── */}
            {isPicklistOrMulti && (
              <div className="rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
                {/* Toggle row */}
                <div
                  onClick={() => handleCompositeToggle(!isComposite)}
                  className="flex items-center justify-between gap-3 px-4 py-3 cursor-pointer select-none hover:bg-gray-50/50 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="p-1.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
                      <Layers className="size-4" />
                    </div>
                    <div>
                      <span className="text-sm font-semibold text-gray-800 dark:text-gray-200 block">
                        Is Prebuild
                      </span>
                      <span className="text-xs text-gray-500 dark:text-gray-400">
                        Link prebuilds from catalogue to this picklist
                      </span>
                    </div>
                  </div>

                  {/* Toggle switch */}
                  <div
                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                      isComposite
                        ? "bg-indigo-600"
                        : "bg-gray-200 dark:bg-slate-700"
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block size-4 rounded-full bg-white shadow-sm transform transition-transform ${
                        isComposite ? "translate-x-4" : "translate-x-0"
                      }`}
                    />
                  </div>
                </div>

                {/* Items lookup panel */}
                {isComposite && (
                  <div className="border-t border-gray-200 dark:border-slate-700 px-4 py-3 space-y-3 bg-slate-50/50 dark:bg-slate-800/20">
                    {/* Search box */}
                    <div className="relative">
                      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-gray-400 pointer-events-none" />
                      <input
                        type="text"
                        value={itemSearch}
                        onChange={(e) => setItemSearch(e.target.value)}
                        placeholder="Search prebuilds by name..."
                        className="w-full rounded-md border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-800 pl-8 pr-3 py-1.5 text-sm text-gray-900 dark:text-gray-100 outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>

                    {/* Selected chips */}
                    {compositeItems.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto p-1">
                        {compositeItems.map((ci) => (
                          <span
                            key={ci.id}
                            className="inline-flex items-center gap-1 rounded-full border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/60 px-2.5 py-0.5 text-xs font-medium text-indigo-800 dark:text-indigo-200"
                          >
                            <span>{ci.name}</span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleCompositeItem(ci);
                              }}
                              className="ml-0.5 rounded-full p-0.5 text-indigo-500 hover:text-indigo-700 dark:hover:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50"
                            >
                              <X className="size-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Items list */}
                    <div className="max-h-48 overflow-y-auto rounded-md border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 divide-y divide-gray-100 dark:divide-slate-700/60 shadow-inner">
                      {itemsLoading ? (
                        <div className="px-3 py-4 text-center text-sm text-gray-500 dark:text-gray-400">
                          Loading prebuilds from catalogue...
                        </div>
                      ) : filteredPool.length === 0 ? (
                        <div className="px-3 py-4 text-center text-sm text-gray-500 dark:text-gray-400">
                          {itemsPool.length === 0 ? "No prebuilds available" : "No prebuilds match your search"}
                        </div>
                      ) : (
                        filteredPool.map((item) => {
                          const selected = compositeItems.some((ci) => ci.id === item.id);
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => toggleCompositeItem(item)}
                              className={`w-full flex items-center justify-between px-3 py-2 text-sm text-left transition-colors ${
                                selected
                                  ? "bg-indigo-50 dark:bg-indigo-950/50 text-indigo-800 dark:text-indigo-200 font-medium"
                                  : "text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-slate-700/50"
                              }`}
                            >
                              <span className="truncate">{item.name}</span>
                              {selected ? (
                                <Check className="size-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                              ) : (
                                <span className="text-xs text-gray-400">ID: {item.id}</span>
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>

                    <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400 pt-1">
                      <span>
                        {compositeItems.length} selected
                      </span>
                      <span className="font-mono text-indigo-600 dark:text-indigo-400 text-[11px]">
                        payload: composite_items: [{compositeItems.map(c => c.id).join(", ")}]
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* When isComposite is true, hide the manual option adding menu */}
            {!isComposite && (
              <>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                      {field.label}
                      <span className="text-red-500">{field.required ? "*" : ""}</span>
                    </label>
                  </div>

                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    {/* Add Options / Add Mass Options */}
                    <div className="inline-flex rounded-md border border-gray-200 bg-gray-50 p-1 dark:border-slate-700 dark:bg-slate-800">
                      <button
                        type="button"
                        onClick={() => switchOptionsMode("normal")}
                        className={`rounded px-3 py-1.5 text-xs font-medium transition ${
                          optionsMode === "normal"
                            ? "bg-white text-gray-900 shadow-sm dark:bg-slate-900 dark:text-gray-100 font-semibold"
                            : "text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
                        }`}
                      >
                        Add Options
                      </button>
                      <button
                        type="button"
                        onClick={() => switchOptionsMode("mass")}
                        className={`rounded px-3 py-1.5 text-xs font-medium transition ${
                          optionsMode === "mass"
                            ? "bg-white text-gray-900 shadow-sm dark:bg-slate-900 dark:text-gray-100 font-semibold"
                            : "text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
                        }`}
                      >
                        Add Mass Options
                      </button>
                    </div>

                  </div>

                </div>

                {optionsMode === "normal" ? (
                  <div className="rounded-md border border-gray-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60">
                    <div className="space-y-2">
                      {normalOptions.length > 0 ? (
                        normalOptions.map((option, index) => (
                          <DraggableOptionRow
                            key={`option-${index}`}
                            option={option}
                            index={index}
                            onChange={handleNormalOptionChange}
                            onDelete={handleDeleteNormalOption}
                            onMove={handleMoveNormalOption}
                          />
                        ))
                      ) : (
                        <div className="rounded-md border border-dashed border-gray-300 bg-white px-3 py-5 text-center text-sm text-gray-500 dark:border-slate-700 dark:bg-slate-900 dark:text-gray-400">
                          No options added yet
                        </div>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      className="mt-3"
                      onClick={handleAddNormalOption}
                    >
                      <Plus className="size-4" /> Add option
                    </Button>
                  </div>
                ) : (
                  <textarea
                    value={optionsText}
                    onChange={handleOptionsTextChange}
                    onBlur={handleOptionsBlur}
                    placeholder="One option per line"
                    rows={6}
                    className={`w-full px-4 py-2 border border-gray-300 dark:border-slate-600 rounded-[8px] bg-white dark:bg-slate-800 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 font-mono text-sm resize-none outline-none ${errors[field.key] ? "border-red-500" : ""}`}
                  />
                )}
                {errors[field.key] && (
                  <p className="text-red-600 text-sm mt-1">{errors[field.key]}</p>
                )}
                {config.options && config.options.length > 0 && (
                  <div className="p-4 bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-blue-950/40 dark:to-indigo-950/40 rounded-md border border-blue-200 dark:border-blue-800">
                    <div className="flex items-center justify-between mb-3">
                      <p className="text-sm font-semibold text-gray-700 dark:text-gray-200">
                        Options Preview
                      </p>
                      <span className="px-2.5 py-0.5 bg-blue-600 text-white text-xs font-medium rounded-full">
                        {config.options.length}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {config.options.map((opt: any, idx: number) => {
                        const item = toOptionItem(opt);
                        return (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1.5 px-3 py-1 bg-white dark:bg-slate-800 text-gray-700 dark:text-gray-300 rounded-full text-xs font-medium border border-gray-200 dark:border-slate-700 shadow-sm"
                          >
                            <span>{item.label || item.value}</span>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}
          </div>
        );
      }

      case "tooltip-panel":
        return (
          <div key="tooltip-panel">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                id="chk-show_tooltip"
                checked={config.show_tooltip || false}
                onChange={(e) => handleChange("show_tooltip", e.target.checked)}
                className="w-4 h-4"
              />
              <span className="text-sm text-gray-700">Show Tooltip</span>
            </label>

            {config.show_tooltip && (
              <div className="mt-3 space-y-2">
                <div className="flex justify-end">
                  <span className="text-xs text-gray-400">
                    Max of 255 characters
                  </span>
                </div>
                <textarea
                  value={config.tool_tip || ""}
                  onChange={(e) => handleChange("tool_tip", e.target.value)}
                  maxLength={255}
                  placeholder="Type tooltip message"
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none resize-none placeholder-gray-400"
                />
              </div>
            )}
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50">
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl w-full max-w-2xl max-h-screen overflow-y-auto">
        <div className="p-6 border-b border-gray-200 dark:border-slate-700">
          <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
            Configure {typeConfig?.label || "Field Properties"}
          </h2>
        </div>

        <div className="p-6 space-y-6">
          {(typeConfig?.configFields || []).map((field: any) => renderField(field))}
        </div>

        <div className="p-6 border-t border-gray-200 dark:border-slate-700 flex justify-end gap-4">
          <Button onClick={onClose} variant="secondary">
            Cancel
          </Button>
          <Button onClick={handleSave}>
            {initialConfig ? "Update Field" : "Add Field"}
          </Button>
        </div>
      </div>
    </div>
  );
}
