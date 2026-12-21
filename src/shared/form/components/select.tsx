"use client";

import React, { SelectHTMLAttributes } from "react";
import { FieldError, UseFormRegisterReturn } from "react-hook-form";
import {
  CheckmarkSelect,
  FieldErrorText,
  FieldGroup,
} from "@/shared/ui";

type DropdownOption =
  | string
  | {
      label: string;
      value: string;
    };

type FormDropdownProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label?: React.ReactNode;
  register?: UseFormRegisterReturn;
  options?: DropdownOption[];
  errors?: FieldError;
  className?: string;
  readOnly?: boolean;
  fieldRequired?: boolean;
};

const formatLabel = (value: string) =>
  value
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

const labelLooksRequired = (label?: React.ReactNode) =>
  typeof label === "string" && /\*/.test(label);

const cleanLabelNode = (label?: React.ReactNode): React.ReactNode => {
  if (typeof label === "string") return label.replace(/[*:]/g, "").trim();
  return label;
};

const Select = ({
  label,
  register,
  options = [],
  errors,
  className = "",
  readOnly,
  fieldRequired,
  required,
  id,
  name,
  value: controlledValue,
  defaultValue,
  onChange,
  onBlur,
  disabled,
  ...rest
}: FormDropdownProps) => {
  const selectId = id ?? register?.name ?? name;
  const isRequired = Boolean(fieldRequired ?? required ?? labelLooksRequired(label));
  const displayLabel = cleanLabelNode(label);
  const isDisabled = Boolean(readOnly || disabled);

  const normalizedOptions = React.useMemo(
    () =>
      options.map((item) =>
        typeof item === "string"
          ? { value: item, label: formatLabel(item) }
          : { value: item.value, label: item.label },
      ),
    [options],
  );

  const hiddenSelectRef = React.useRef<HTMLSelectElement | null>(null);
  const [internalValue, setInternalValue] = React.useState<string>(() =>
    controlledValue != null
      ? String(controlledValue)
      : defaultValue != null
        ? String(defaultValue)
        : "",
  );

  const currentValue = controlledValue != null ? String(controlledValue) : internalValue;

  // Keep custom trigger in sync when react-hook-form calls reset() on the registered hidden select.
  React.useEffect(() => {
    if (controlledValue != null) return;
    const el = hiddenSelectRef.current;
    if (!el) return;
    if (el.value !== internalValue) {
      setInternalValue(el.value);
    }
  });

  const handleSelectChange = (nextVal: string) => {
    if (controlledValue == null) {
      setInternalValue(nextVal);
    }
    const el = hiddenSelectRef.current;
    if (el) {
      el.value = nextVal;
      const syntheticEvent = {
        target: el,
        currentTarget: el,
        type: "change",
      } as React.ChangeEvent<HTMLSelectElement>;
      register?.onChange?.(syntheticEvent);
      onChange?.(syntheticEvent);
    }
  };

  const handleSelectBlur = () => {
    const el = hiddenSelectRef.current;
    if (el) {
      const syntheticEvent = {
        target: el,
        currentTarget: el,
        type: "blur",
      } as React.FocusEvent<HTMLSelectElement>;
      register?.onBlur?.(syntheticEvent);
      onBlur?.(syntheticEvent);
    }
  };

  const control = (
    <div className="relative w-full min-w-0">
      <select
        {...rest}
        {...register}
        ref={(node) => {
          hiddenSelectRef.current = node;
          register?.ref?.(node);
        }}
        name={register?.name ?? name}
        value={controlledValue}
        defaultValue={controlledValue == null ? defaultValue : undefined}
        onChange={(e) => {
          setInternalValue(e.target.value);
          register?.onChange?.(e);
          onChange?.(e);
        }}
        onBlur={(e) => {
          register?.onBlur?.(e);
          onBlur?.(e);
        }}
        required={required}
        disabled={isDisabled}
        tabIndex={-1}
        aria-hidden="true"
        className="sr-only"
      >
        <option value="">Select...</option>
        {normalizedOptions.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      <CheckmarkSelect
        id={selectId}
        options={normalizedOptions}
        value={currentValue}
        onChange={handleSelectChange}
        onBlur={handleSelectBlur}
        disabled={isDisabled}
        invalid={Boolean(errors)}
        emptyLabel={
          typeof displayLabel === "string" && displayLabel.trim()
            ? `Select ${displayLabel.trim().toLowerCase()}`
            : "Select…"
        }
        portaled
        className={className}
      />
    </div>
  );

  if (!label) {
    return (
      <div className="relative w-full min-w-0 overflow-visible">
        {control}
        <FieldErrorText>{errors?.message}</FieldErrorText>
      </div>
    );
  }

  return (
    <FieldGroup label={displayLabel} htmlFor={selectId} required={isRequired} className="w-full">
      {control}
      <FieldErrorText>{errors?.message}</FieldErrorText>
    </FieldGroup>
  );
};

export default Select;
