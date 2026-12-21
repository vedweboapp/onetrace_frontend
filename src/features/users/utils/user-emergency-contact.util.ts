import type { UserEmergencyContact, UserProfile } from "@/features/users/types/user.types";

export type UserEmergencyContactFormRow = {
  id?: number;
  emergency_contact_name: string;
  emergency_contact_relationship: string;
  emergency_contact_work_phone: string;
  emergency_contact_mobile_phone: string;
  emergency_contact_alt_phone: string;
  emergency_contact_address: string;
};

export function emptyUserEmergencyContactFormRow(): UserEmergencyContactFormRow {
  return {
    emergency_contact_name: "",
    emergency_contact_relationship: "",
    emergency_contact_work_phone: "",
    emergency_contact_mobile_phone: "",
    emergency_contact_alt_phone: "",
    emergency_contact_address: "",
  };
}

function asTrimmed(value: unknown): string {
  return typeof value === "string" ? value.trim() : value == null ? "" : String(value).trim();
}

export function mapUserEmergencyContactApiToFormRow(
  row: UserEmergencyContact,
): UserEmergencyContactFormRow {
  return {
    ...(typeof row.id === "number" && row.id > 0 ? { id: row.id } : {}),
    emergency_contact_name: asTrimmed(row.emergency_contact_name),
    emergency_contact_relationship: asTrimmed(row.emergency_contact_relationship),
    emergency_contact_work_phone: asTrimmed(row.emergency_contact_work_phone),
    emergency_contact_mobile_phone: asTrimmed(row.emergency_contact_mobile_phone),
    emergency_contact_alt_phone: asTrimmed(row.emergency_contact_alt_phone),
    emergency_contact_address: asTrimmed(row.emergency_contact_address),
  };
}

export function mapUserEmergencyContactFormRowToPayload(
  row: UserEmergencyContactFormRow,
): UserEmergencyContact | null {
  const name = row.emergency_contact_name.trim();
  const relationship = row.emergency_contact_relationship.trim();
  const work = row.emergency_contact_work_phone.trim();
  const mobile = row.emergency_contact_mobile_phone.trim();
  const alt = row.emergency_contact_alt_phone.trim();
  const address = row.emergency_contact_address.trim();
  if (!name && !relationship && !work && !mobile && !alt && !address) return null;
  return {
    ...(typeof row.id === "number" && row.id > 0 ? { id: row.id } : {}),
    emergency_contact_name: name,
    emergency_contact_relationship: relationship || null,
    emergency_contact_work_phone: work || null,
    emergency_contact_mobile_phone: mobile || null,
    emergency_contact_alt_phone: alt || null,
    emergency_contact_address: address || null,
  };
}

export function mapUserEmergencyContactsFormToPayload(
  rows: UserEmergencyContactFormRow[] | null | undefined,
): UserEmergencyContact[] {
  if (!Array.isArray(rows)) return [];
  return rows
    .map((row) => mapUserEmergencyContactFormRowToPayload(row))
    .filter((row): row is UserEmergencyContact => row != null);
}

export function resolveUserEmergencyContacts(row: UserProfile): UserEmergencyContact[] {
  if (Array.isArray(row.emergency_contacts) && row.emergency_contacts.length > 0) {
    return row.emergency_contacts;
  }
  const nested = (
    row.user_detail as UserProfile["user_detail"] & {
      emergency_contacts?: UserEmergencyContact[] | null;
    }
  )?.emergency_contacts;
  return Array.isArray(nested) ? nested : [];
}
