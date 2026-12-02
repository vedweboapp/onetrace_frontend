/** File attached to an entity (`attachments` on read / multipart write). */
export type EntityAttachment = {
  id?: number;
  folder?: number | { id: number; name?: string } | string | null;
  /** Absolute or relative media URL from the API. */
  file?: string | null;
  file_name?: string | null;
  file_size?: number | null;
  content_type_value?: string | null;
  /** Legacy aliases */
  attachment?: string | null;
  file_url?: string | null;
  url?: string | null;
  created_at?: string | null;
  modified_at?: string | null;
  created_by?: {
    id?: number;
    email?: string | null;
    username?: string | null;
  } | null;
  modified_by?: {
    id?: number;
    email?: string | null;
    username?: string | null;
  } | null;
};

export type EntityAttachmentWriteRef =
  | { id: number; is_deleted: true }
  | { file: File; folder?: number | null };
