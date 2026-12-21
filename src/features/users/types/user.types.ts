import type { EntityAttachment } from "@/shared/attachments/entity-attachment.types";
import type { EntityAddress, EntityAddressPayload } from "@/shared/types/entity-address.types";
import type { UserAvailabilityPayloadRow } from "@/features/users/types/user-availability.types";

export type AppUserRef = {
  id: number;
  email: string;
  username: string;
};

export type UserBasePayType = "fixed_amount" | "rate_per_hr";

export type UserEmergencyContact = {
  id?: number;
  emergency_contact_name: string;
  emergency_contact_relationship?: string | null;
  emergency_contact_work_phone?: string | null;
  emergency_contact_mobile_phone?: string | null;
  emergency_contact_alt_phone?: string | null;
  emergency_contact_address?: string | null;
};

export type UserDetail = {
  /** Present on some API shapes; list endpoints often omit this and only return profile `id`. */
  id?: number;
  uuid: string;
  first_name: string | null;
  last_name: string | null;
  email: string;
  phone_number: string | null;
  gender: string | null;
  user_image: string | null;
  invite_status: string | null;
  invitation_sent_at: string | null;
  invitation_expired: boolean;
  date_of_birth?: string | null;
  bank_account_name?: string | null;
  bank_sort_code?: string | null;
  bank_account_number?: string | null;
  addresses?: EntityAddress[] | null;
  base_pay?: string | number | null;
  base_pay_type?: UserBasePayType | string | null;
  available_days?: UserAvailabilityPayloadRow[] | null;
};

export type UserContactEmail = {
  id?: number;
  email: string;
  is_primary?: boolean;
};

export type UserContactPhone = {
  id?: number;
  phone: string;
  is_primary?: boolean;
};

export type Role = {
  id: number;
  name?: string;
  role_name?: string;
};

/** Nested settings profile on user-profile list/detail responses. */
export type UserProfileDetailRef = {
  id: number;
  profile_name?: string | null;
  name?: string | null;
};

export type UserProfile = {
  id: number;
  user_detail: UserDetail;
  role_detail: Role | null;
  /** Settings profile FK (when API returns id only). */
  profile?: number | null;
  profile_detail?: UserProfileDetailRef | null;
  organization_detail: { id: number; uuid: string; name: string } | null;
  created_at: string;
  addresses?: EntityAddress[] | null;
  emails?: UserContactEmail[] | null;
  phones?: UserContactPhone[] | null;
  base_pay?: string | number | null;
  base_pay_type?: UserBasePayType | string | null;
  available_days?: UserAvailabilityPayloadRow[] | null;
  emergency_contacts?: UserEmergencyContact[] | null;
  attachments?: EntityAttachment[] | null;
};

export type UserPagination = {
  total_records: number;
  total_pages: number;
  current_page: number;
  page_size: number;
  next: string | null;
  previous: string | null;
};

export type UserListResponse = {
  success: boolean;
  message: string;
  data: UserProfile[];
  pagination: UserPagination;
};

export type InviteUserPayload = {
  email: string;
  first_name: string;
  last_name: string;
  phone_number: string;
  gender: string;
  role: number;
  profile: number;
  addresses?: EntityAddressPayload[];
  base_pay?: number | null;
  base_pay_type?: UserBasePayType | null;
  available_days?: UserAvailabilityPayloadRow[];
  bank_account_name?: string | null;
  bank_sort_code?: string | null;
  bank_account_number?: string | null;
  emergency_contacts?: UserEmergencyContact[];
};

export type UpdateUserDetailPayload = Partial<{
  first_name: string;
  last_name: string;
  email: string;
  phone_number: string;
  gender: string;
  date_of_birth: string | null;
  bank_account_name: string | null;
  bank_sort_code: string | null;
  bank_account_number: string | null;
  available_days: UserAvailabilityPayloadRow[];
  base_pay: number | null;
  base_pay_type: UserBasePayType | null;
}>;

export type UpdateUserProfilePayload = {
  user_detail?: UpdateUserDetailPayload;
  role?: number;
  profile?: number;
  addresses?: EntityAddressPayload[];
  emails?: UserContactEmail[];
  phones?: UserContactPhone[];
  emergency_contacts?: UserEmergencyContact[];
  deleted_email_ids?: number[];
  deleted_phone_ids?: number[];
};
