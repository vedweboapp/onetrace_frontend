import { TAG_TYPES, type Tag, type TagType } from "@/features/tags/types/tag.types";

export function isTagType(value: unknown): value is TagType {
  return typeof value === "string" && (TAG_TYPES as readonly string[]).includes(value);
}

export function normalizeTagType(value: unknown, fallback: TagType = "customer_tags"): TagType {
  return isTagType(value) ? value : fallback;
}

export function tagTypeOf(row: Pick<Tag, "type"> | null | undefined, fallback: TagType = "customer_tags"): TagType {
  return normalizeTagType(row?.type, fallback);
}
