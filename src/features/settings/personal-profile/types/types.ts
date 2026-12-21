export type PersonalProfileHeaderTabKey = {
    id: string;
    label: string;
};
export type ContactEmail = { email: string; is_primary?: boolean; id?:string | number };
export type ContactPhone = { phone: string; label?: string; is_primary?: boolean; id?: string| number };
export type ContactAddress = {
    id?: string | number;
    address1: string;
    address2?: string;
    country_iso?: string;
    state_iso?: string;
    city?: string;
    pincode?: string;
    is_primary?: boolean;
};

export type EmergencyContactInput = {
    id?: number;
    emergency_contact_name: string;
    emergency_contact_relationship?: string;
    emergency_contact_work_phone?: string;
    emergency_contact_mobile_phone?: string;
    emergency_contact_alt_phone?: string;
    emergency_contact_address?: string;
};


export type Inputs = {
    firstName: string;
    lastName: string;
    date_of_birth: string;
    id?: number;
    gender: string;
    role: string;
    joiningDate: string;
    bank_account_name: string;
    bank_sort_code: string;
    bank_account_number: string;
    emails: ContactEmail[];
    phones: ContactPhone[];
    addresses: ContactAddress[];
    emergency_contacts: EmergencyContactInput[];
};

export type PersonalProfileResponse = {
    id: string;
    user_detail: {
        id: string;
        gender?: string;
        user_image?: string | null;
        user_description?: string | null;
        phone_number?: string | null;
        secondary_phone?: string | null;
        tertiary_phone?: string | null;
        first_name?: string;
        last_name?: string;
        bank_account_name?: string | null;
        bank_sort_code?: string | null;
        bank_account_number?: string | null;
        date_of_birth?: string | null;
        user?: {
            email?: string;
            first_name?: string;
            last_name?: string;
            date_of_birth?: string | null;
            phone_number?: string | null; // This might be different from user_detail.phone_number, handle carefully
            is_verified?: boolean;
        };
    };
    emergency_contacts?: EmergencyContactInput[] | null;
    created_at?: string;
    last_login?: string | null;
    /**
     * Backend may return flat preference fields on `appearance_settings`,
     * or nested under `appearance_settings.preferences`.
     */
    appearance_settings?: {
        font?: { size?: string; family?: string };
        accent?: {
            type?: "preset" | "custom";
            preset_id?: string;
            custom_hex?: string;
        };
        language?: string;
        theme_mode?: "light" | "dark";
        error_message?: {
            color_mode?: "default" | "custom";
            custom_hex?: string;
        };
        dashboard_layout?: string;
        page_label_position?: string;
        mandatory_field_display?: string;
        detail_row_line?: {
            width?: string;
            style?: string;
        };
        tab_layouts?: Record<string, { order?: string[]; hidden?: string[] }>;
        preferences?: {
            font?: { size?: string; family?: string };
            accent?: {
                type?: "preset" | "custom";
                preset_id?: string;
                custom_hex?: string;
            };
            language?: string;
            theme_mode?: "light" | "dark";
            error_message?: {
                color_mode?: "default" | "custom";
                custom_hex?: string;
            };
            dashboard_layout?: string;
            page_label_position?: string;
            mandatory_field_display?: string;
            detail_row_line?: {
                width?: string;
                style?: string;
            };
            tab_layouts?: Record<string, { order?: string[]; hidden?: string[] }>;
        };
        available_options?: Record<string, unknown>;
    };
    // ... other top-level fields
};
