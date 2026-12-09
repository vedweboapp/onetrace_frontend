/** Removes browser-only and legacy image-option data before serializing options. */
function processOption(opt: any): any {
  if (!opt || typeof opt !== "object") {
    return opt;
  }

  const cleanOption = { ...opt };
  [
    "fileObject",
    "fileName",
    "fileType",
    "fileSize",
    "file",
    "image",
    "image_value",
    "associated_value",
  ].forEach((key) => delete cleanOption[key]);
  return cleanOption;
}

/**
 * Walks a single section's fields and processes every option.
 *
 * @param section    - The section object
 * @param fd         - FormData to append files to
 * @param groupKey   - "create" or "update"
 * @param sectionIdx - Index of this section within create/update array
 */
function extractSectionFiles(
  section: any,
  fd: FormData,
  groupKey: string,
  sectionIdx: number,
): any {
  if (!section || typeof section !== "object") return section;

  const clone: any = { ...section };

  if (Array.isArray(clone.fields)) {
    clone.fields = clone.fields.map((field: any, fieldIdx: number) => {
      const cloneField = { ...field };
      delete cloneField.associated_options;
      delete cloneField.associated_value_type;

      // field.config.options  (config object wrapping the options array)
      if (cloneField.config?.options) {
        const config = { ...cloneField.config };
        delete config.associated_options;
        delete config.associated_value_type;
        cloneField.config = {
          ...config,
          options: (config.options as any[]).map((opt: any) => processOption(opt)),
        };
      }

      // field.options  (options directly on the field)
      if (Array.isArray(cloneField.options)) {
        cloneField.options = (cloneField.options as any[]).map((opt: any) =>
          processOption(opt),
        );
      }

      // Direct field file (image_upload / file_upload)
      if (cloneField.fileObject instanceof File) {
        const fileKey = `${groupKey}[${sectionIdx}]field[${fieldIdx}]file`;
        fd.append(fileKey, cloneField.fileObject, cloneField.fileObject.name ?? cloneField.fileName ?? "upload");
        delete cloneField.fileObject;
      }

      return cloneField;
    });
  }

  return clone;
}

/**
 * Converts a sections payload (array or differential object) into FormData.
 * Direct image_upload and file_upload field files are appended as binary.
 */
export function sectionPayloadToFormData(sectionsPayload: any): FormData {
  const fd = new FormData();

  // Normalise array → { create }
  const payload: { create?: any[]; update?: any[]; delete?: any[] } =
    Array.isArray(sectionsPayload)
      ? { create: sectionsPayload }
      : (sectionsPayload ?? {});

  if (payload.create && payload.create.length > 0) {
    const processed = payload.create.map((sec: any, sectionIdx: number) =>
      extractSectionFiles(sec, fd, "create", sectionIdx)
    );
    fd.append("create", JSON.stringify(processed));
  }

  if (payload.update && payload.update.length > 0) {
    const processed = payload.update.map((sec: any, sectionIdx: number) =>
      extractSectionFiles(sec, fd, "update", sectionIdx)
    );
    fd.append("update", JSON.stringify(processed));
  }

  if (payload.delete && payload.delete.length > 0) {
    fd.append("delete", JSON.stringify(payload.delete));
  }

  return fd;
}
