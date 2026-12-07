"use client";
import ProfilePictureUploader from "@/shared/components/profile-picture-uploader";
import Input from "@/shared/form/components/input";
import Select from "@/shared/form/components/select";
import { AddressPlaceAutocomplete } from "@/shared/components/maps/address-place-autocomplete";
import {
    AppButton,
    CascadingLocationFields,
    FieldGroup,
    FormFieldRow,
    SurfacePhoneField,
    surfaceInputClassName,
} from "@/shared/ui";
import FormSectionCard from "@/shared/ui/form-section-card";
import { usePhoneCountryFromAddresses } from "@/shared/hooks/use-phone-country-from-address";
import { FIELD_MAX_LENGTH } from "@/shared/form/field-max-length.util";
import { sanitizeAddressInput, sanitizeDigitsInput } from "@/shared/form/field-input.util";
import type { PlaceSuggestion } from "@/shared/types/place-suggestion.types";
import { buildAddressSearchContext } from "@/shared/utils/address-place-form.util";
import { cn } from "@/core/utils/http.util";
import {
    Calendar,
    Landmark,
    Mail,
    MapPin,
    Plus,
    ShieldAlert,
    Trash2,
} from "lucide-react";
import { forwardRef, useEffect, useImperativeHandle, useState } from "react";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { City, Country, State } from "country-state-city";
import { Inputs } from "../types/types";
import { updatePersonalProfile } from "../api/personal-profile.api";
import { useAuthStore } from "@/features/auth/store/auth.store";
import { toastSuccess } from "@/shared/feedback/app-toast";
import { reportFormSubmitApiError } from "@/shared/form/report-form-api-error.util";
import { useTranslations } from "next-intl";
import {
    emptyUserEmergencyContactFormRow,
    mapUserEmergencyContactApiToFormRow,
    mapUserEmergencyContactsFormToPayload,
} from "@/features/users/utils/user-emergency-contact.util";

const normalizeCountryIso = (rawCountry: string) => {
    const normalized = (rawCountry ?? "").trim();
    if (!normalized) return "";

    const byCode = Country.getCountryByCode(normalized);
    if (byCode) return byCode.isoCode;

    const byName = Country.getAllCountries().find(
        (country) => country.name.trim().toLowerCase() === normalized.toLowerCase(),
    );
    return byName?.isoCode ?? "";
};

const normalizeStateIso = (countryIso: string, rawState: string) => {
    const normalized = (rawState ?? "").trim();
    if (!countryIso || !normalized) return "";

    const subdivisions = State.getStatesOfCountry(countryIso);
    const byCode = subdivisions.find((state) => state.isoCode === normalized);
    if (byCode) return byCode.isoCode;

    const byName = subdivisions.find(
        (state) => state.name.trim().toLowerCase() === normalized.toLowerCase(),
    );
    return byName?.isoCode ?? "";
};

function applyPlaceToProfileAddress(
    setValue: ReturnType<typeof useForm<Inputs>>["setValue"],
    index: number,
    place: PlaceSuggestion,
    line: "1" | "2" = "1",
) {
    const opts = { shouldDirty: true, shouldTouch: true, shouldValidate: true } as const;
    const text = (value: string | null | undefined) => (value ?? "").trim();
    if (line === "1") {
        setValue(`addresses.${index}.address1`, text(place.line1), opts);
        setValue(`addresses.${index}.address2`, text(place.line2), opts);
    } else {
        setValue(
            `addresses.${index}.address2`,
            text(place.line1) || text(place.label) || text(place.line2),
            opts,
        );
    }
    setValue(`addresses.${index}.country_iso`, text(place.countryIso), opts);
    setValue(`addresses.${index}.state_iso`, text(place.stateIso), opts);
    setValue(`addresses.${index}.city`, text(place.city), opts);
    setValue(`addresses.${index}.pincode`, text(place.pincode), opts);
}

export interface PersonalProfileFormHandle {
    submit: () => void;
    isSaving: boolean;
}

const PersonalProfileForm = forwardRef<
    PersonalProfileFormHandle,
    {
        isEditing: boolean;
        initialData?: any;
        isLoading?: boolean;
        onSuccess?: () => void;
        isSaving?: boolean;
        setIsSaving?: (val: boolean) => void;
    }
>(({ isEditing, initialData, isLoading, onSuccess, isSaving: externalIsSaving, setIsSaving: externalSetIsSaving }, ref) => {
    const t = useTranslations("Dashboard.settingsPersonalProfile");
    const [image, setImage] = useState<File | Blob | string | null | undefined>(
        undefined,
    );
    const [localIsSaving, setLocalIsSaving] = useState(false);
    const isSaving = externalIsSaving ?? localIsSaving;
    const setIsSaving = externalSetIsSaving ?? setLocalIsSaving;
    const [isMounted, setIsMounted] = useState(false);
    const [deletedEmails, setDeletedEmails] = useState([]);
    const [deletedPhones, setDeletedPhones] = useState([]);
    const [deletedAddress, setDeletedAddress] = useState([]);
    useEffect(() => {
        setIsMounted(true);
    }, []);

    const {
        register,
        handleSubmit,
        control,
        reset,
        setValue,
        setError,
        clearErrors,
        formState: { errors },
    } = useForm<Inputs>({
        mode: "onChange",
        reValidateMode: "onChange",
        defaultValues: {
            firstName: "",
            lastName: "",
            date_of_birth: "",
            gender: "male",
            // role: "Senior Driver",
            joiningDate: "",
            bank_account_name: "",
            bank_sort_code: "",
            bank_account_number: "",
            emails: [{ email: "", is_primary: true }],
            phones: [{ phone: "", is_primary: true }],
            addresses: [
                {
                    address1: "",
                    address2: "",
                    country_iso: "",
                    state_iso: "",
                    city: "",
                    pincode: "",
                    is_primary: true,
                },
            ],
            emergency_contacts: [emptyUserEmergencyContactFormRow()],
        },
    });

    // Reset form when initialData is loaded
    useEffect(() => {
        if (initialData) {
            const rawPhone = initialData.user_detail?.phone_number || "";
            const formattedPhone =
                rawPhone && !rawPhone.startsWith("+") ? `+${rawPhone}` : rawPhone;
            setImage(initialData.user_detail?.user_image);
            reset({
                role:initialData?.role_detail?.role_name,
                firstName:
                    initialData.user_detail?.user?.first_name ||
                    initialData.user_detail?.first_name ||
                    "",
                lastName:
                    initialData.user_detail?.user?.last_name ||
                    initialData.user_detail?.last_name ||
                    "",
                gender: initialData.user_detail?.gender?.toLowerCase() || "male",
                emails: initialData?.emails?.length
                    ? initialData.emails.map((email: any) => ({
                          id: email?.id,
                          email: email.email,
                          is_primary: email?.is_primary,
                      }))
                    : [{ email: "", is_primary: true }],
                phones: initialData?.phones?.length
                    ? initialData.phones.map((phone: any) => ({
                          id: phone?.id,
                          phone: phone?.phone,
                          is_primary: phone?.is_primary,
                      }))
                    : [{ phone: "", is_primary: true }],
                joiningDate: initialData.created_at?.split("T")[0] || "",
                // role: "Senior Driver",
                date_of_birth: initialData?.user_detail?.date_of_birth,
                bank_account_name: initialData?.user_detail?.bank_account_name ?? "",
                bank_sort_code: initialData?.user_detail?.bank_sort_code ?? "",
                bank_account_number: initialData?.user_detail?.bank_account_number ?? "",
                addresses: initialData?.addresses?.length
                    ? initialData.addresses.map((address: any) => {
                          const rawCountry = (address?.country_iso ?? address?.country ?? "").trim();
                          const countryIso = normalizeCountryIso(rawCountry);
                          const rawState = (address?.state_iso ?? address?.state ?? "").trim();
                          const stateIso = normalizeStateIso(countryIso || rawCountry, rawState);

                          return {
                              id: address?.id,
                              address1: address?.address1 ?? address?.address_1 ?? "",
                              address2: address?.address2 ?? address?.address_2 ?? "",
                              country_iso: countryIso || rawCountry,
                              state_iso: stateIso || rawState,
                              city: address?.city ?? "",
                              pincode: address?.pincode ?? "",
                              is_primary: address?.is_primary || false,
                          };
                      })
                    : [
                          {
                              address1: "",
                              address2: "",
                              country_iso: "",
                              state_iso: "",
                              city: "",
                              pincode: "",
                              is_primary: true,
                          },
                      ],
                emergency_contacts: Array.isArray(initialData?.emergency_contacts) &&
                initialData.emergency_contacts.length > 0
                    ? initialData.emergency_contacts.map((contact: any) =>
                          mapUserEmergencyContactApiToFormRow(contact),
                      )
                    : [emptyUserEmergencyContactFormRow()],
            });
        }
    }, [initialData, reset]);

    const {
        fields: emailFields,
        append: appendEmail,
        remove: removeEmail,
    } = useFieldArray({
        control,
        name: "emails",
    });

    const {
        fields: phoneFields,
        append: appendPhone,
        remove: removePhone,
    } = useFieldArray({
        control,
        name: "phones",
    });

    const {
        fields: addressFields,
        append: appendAddress,
        remove: removeAddress,
    } = useFieldArray({
        control,
        name: "addresses",
    });

    const {
        fields: emergencyContactFields,
        append: appendEmergencyContact,
        remove: removeEmergencyContact,
    } = useFieldArray({
        control,
        name: "emergency_contacts",
    });

    // Helper function to convert image to base64
    const imageToBase64 = async (file: File | Blob): Promise<string> => {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as string);
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
    };

    const handleActualSubmit = async (data: Inputs) => {
        if (!initialData?.id) return;

        setIsSaving(true);
        try {
            // Build JSON payload
            const formData = new FormData();
            const payload: any = {
                user_detail: {
                    id: initialData?.user_detail?.id,
                    first_name: data.firstName,
                    last_name: data.lastName,
                    date_of_birth: data.date_of_birth,
                    gender: data.gender.charAt(0).toUpperCase() + data.gender.slice(1),
                    bank_account_name: data.bank_account_name?.trim() || null,
                    bank_sort_code: data.bank_sort_code?.trim() || null,
                    bank_account_number: data.bank_account_number?.trim() || null,
                },
                emergency_contacts: mapUserEmergencyContactsFormToPayload(
                    (data.emergency_contacts ?? []).map((row) => ({
                        ...(typeof row.id === "number" && row.id > 0 ? { id: row.id } : {}),
                        emergency_contact_name: row.emergency_contact_name ?? "",
                        emergency_contact_relationship: row.emergency_contact_relationship ?? "",
                        emergency_contact_work_phone: row.emergency_contact_work_phone ?? "",
                        emergency_contact_mobile_phone: row.emergency_contact_mobile_phone ?? "",
                        emergency_contact_alt_phone: row.emergency_contact_alt_phone ?? "",
                        emergency_contact_address: row.emergency_contact_address ?? "",
                    })),
                ),

                // Primary email (first marked as primary or first email)
                // email:
                //     data.emails?.find((e) => e.is_primary)?.email ||
                //     data.emails?.[0]?.email ||
                //     "",
                // Primary phone (first marked as primary or first phone)
                // phone_number: (
                //     data.phones?.find((p) => p.is_primary)?.phone ||
                //     data.phones?.[0]?.phone ||
                //     ""
                // ).replace("+", ""),
                // All emails as array of objects
                emails:
                    data.emails
                        ?.filter((e) => e.email)
                        ?.map((e) => ({
                            ...(e?.id && { id: e.id }),
                            email: e.email,
                            is_primary: e.is_primary || false,
                        })) || [],
                // All phones as array of objects
                phones:
                    data.phones
                        ?.filter((p) => p.phone)
                        ?.map((p) => ({
                            ...(p?.id && { id: p?.id }),
                            phone: p.phone,
                            is_primary: p.is_primary || false,
                        })) || [],
                addresses:
                    data.addresses
                        ?.filter(
                            (a) =>
                                a.address1 ||
                                a.address2 ||
                                a.country_iso ||
                                a.state_iso ||
                                a.city ||
                                a.pincode,
                        )
                        ?.map((address) => {
                            const country = Country.getCountryByCode(address.country_iso ?? "");
                            const subdivisions = address.country_iso
                                ? State.getStatesOfCountry(address.country_iso)
                                : [];
                            const stateTrimmed = (address.state_iso ?? "").trim();
                            const stateName = subdivisions.length > 0
                                ? subdivisions.find((s) => s.isoCode === stateTrimmed)?.name ?? stateTrimmed
                                : stateTrimmed;
                            const cities =
                                subdivisions.length > 0 && stateTrimmed
                                    ? City.getCitiesOfState(address.country_iso ?? "", stateTrimmed)
                                    : [];
                            const cityName = cities.length > 0 ? (address.city ?? "").trim() : address.city ?? "";

                            return {
                                ...(address?.id ? { id: address.id } : {}),
                                address_1: address.address1,
                                address_2: address.address2,
                                country: country?.name ?? address.country_iso ?? "",
                                state: stateName,
                                city: cityName,
                                pincode: address.pincode ?? "",
                                is_primary: address.is_primary || false,
                            };
                        }) || []
            };
            formData.append("data", JSON.stringify(payload));
            // Convert image to base64 if it's a new file
            if (image instanceof File) {
                formData.append("user_image", image);
            }

            await updatePersonalProfile(String(initialData.id), formData);

            toastSuccess(t("updatedToast"));
            useAuthStore.getState().patchUser({
                first_name: data.firstName?.trim() || undefined,
                last_name: data.lastName?.trim() || undefined,
            });
            if (onSuccess) onSuccess();
        } catch (error) {
            console.error("Failed to update profile:", error);
            reportFormSubmitApiError(error, setError);
        } finally {
            setIsSaving(false);
        }
    };
    const watchedEmails = useWatch({ control, name: "emails" });
    const watchedPhones = useWatch({ control, name: "phones" });
    const watchedAddresses = useWatch({ control, name: "addresses" });
    const watchedBankAccountName = useWatch({ control, name: "bank_account_name" });
    const watchedBankSortCode = useWatch({ control, name: "bank_sort_code" });
    const watchedBankAccountNumber = useWatch({ control, name: "bank_account_number" });
    const watchedEmergencyContacts = useWatch({ control, name: "emergency_contacts" });
    const phoneCountry = usePhoneCountryFromAddresses(control);

    const hasContactEmails = (watchedEmails ?? []).some(
        (row) => typeof row?.email === "string" && row.email.trim().length > 0,
    );
    const hasContactPhones = (watchedPhones ?? []).some(
        (row) => typeof row?.phone === "string" && row.phone.trim().length > 0,
    );
    const hasBankDetails = Boolean(
        watchedBankAccountName?.trim() ||
            watchedBankSortCode?.trim() ||
            watchedBankAccountNumber?.trim(),
    );
    const hasEmergencyContacts = (watchedEmergencyContacts ?? []).some(
        (row) =>
            Boolean(row?.emergency_contact_name?.trim()) ||
            Boolean(row?.emergency_contact_relationship?.trim()) ||
            Boolean(row?.emergency_contact_work_phone?.trim()) ||
            Boolean(row?.emergency_contact_mobile_phone?.trim()) ||
            Boolean(row?.emergency_contact_alt_phone?.trim()) ||
            Boolean(row?.emergency_contact_address?.trim()),
    );
    // View: hide when empty. Edit: always show so users can add email/phone.
    const showContactDetails = isEditing || hasContactEmails || hasContactPhones;
    const showBankDetails = isEditing || hasBankDetails;
    const showEmergencyContacts = isEditing || hasEmergencyContacts;

    // Ensure editable blank rows exist when entering edit with no contacts.
    useEffect(() => {
        if (!isEditing) return;
        if (emailFields.length === 0) {
            appendEmail({ email: "", is_primary: true });
        }
        if (phoneFields.length === 0) {
            appendPhone({ phone: "", is_primary: true });
        }
        if (emergencyContactFields.length === 0) {
            appendEmergencyContact(emptyUserEmergencyContactFormRow());
        }
    }, [
        isEditing,
        emailFields.length,
        phoneFields.length,
        emergencyContactFields.length,
        appendEmail,
        appendPhone,
        appendEmergencyContact,
    ]);

    useImperativeHandle(ref, () => ({
        submit: () => handleSubmit(handleActualSubmit)(),
        isSaving,
    }), [isSaving, handleSubmit, handleActualSubmit]);
    if (isLoading) {
        return (
            <div className="w-full space-y-6 animate-pulse">
                <div className="h-32 bg-slate-100 rounded-xl dark:bg-slate-800" />
                <div className="h-64 bg-slate-100 rounded-xl dark:bg-slate-800" />
                <div className="h-96 bg-slate-100 rounded-xl dark:bg-slate-800" />
            </div>
        );
    }

    return (
        <form
            className={`flex w-full flex-col pb-10 transition-opacity duration-500 ${isMounted ? "animate-in fade-in duration-500 opacity-100" : "opacity-0"}`}
            onSubmit={handleSubmit(handleActualSubmit)}
        >
            <div
                className={cn(
                    "settings-aligned-fields flex w-full min-w-0 flex-col overflow-x-hidden rounded-xl border border-slate-200/90 bg-white",
                    "px-5 py-2 dark:border-slate-700 dark:bg-slate-950 sm:px-8",
                )}
            >
            {/* Header / Basic Info Summary */}
            <div className="flex w-full items-center gap-6 border-b border-slate-200/90 py-6 dark:border-slate-700/80">
                <ProfilePictureUploader
                    image={image}
                    setImage={setImage}
                    size={110}
                    readOnly={!isEditing}
                />
                <div className="flex flex-col gap-2">
                    <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
                        {initialData?.user_detail?.first_name || "Alex"}{" "}
                        {initialData?.user_detail?.last_name || "Morgan"}
                    </h1>
                    <div className="mt-1 flex gap-5">
                        <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                            <Calendar size={16} />
                            <span className="text-[length:var(--dash-body-size,0.875rem)]">
                                Joined{" "}
                                {initialData?.created_at
                                    ? new Date(initialData.created_at).toLocaleDateString(
                                        "en-US",
                                        { month: "short", year: "numeric" },
                                    )
                                    : "Oct 2023"}
                            </span>
                        </div>
                    </div>
                </div>
            </div>
            {/* Basic Information */}
            <FormSectionCard title={t("BasicInfo")} icon={<Calendar size={20} />}>
                <FormFieldRow cols="2">
                    <Input
                        label={t("FirstName")}
                        register={register("firstName", { onChange: () => clearErrors("firstName") })}
                        errors={errors.firstName}
                        readOnly={!isEditing}
                        fieldRequired
                    />
                    <Input
                        label={t("LastName")}
                        register={register("lastName", { onChange: () => clearErrors("lastName") })}
                        errors={errors.lastName}
                        readOnly={!isEditing}
                        fieldRequired
                    />
                    <Input
                        label={t("DateOfBirth")}
                        type="date"
                        register={register("date_of_birth")}
                        errors={errors.date_of_birth}
                        readOnly={!isEditing}
                    />
                    <Select
                        label={t("Gender")}
                        register={register("gender")}
                        readOnly={!isEditing}
                        options={[
                            { label: "Male", value: "male" },
                            { label: "Female", value: "female" },
                            { label: "Other", value: "other" },
                        ]}
                    />
                    <Input
                        label={t("Role")}
                        register={register("role")}
                        errors={errors.role}
                        readOnly={true}
                    />
                    <Input
                        label={t("JoiningDate")}
                        type="date"
                        register={register("joiningDate")}
                        errors={errors.joiningDate}
                        readOnly={!isEditing}
                    />
                </FormFieldRow>
            </FormSectionCard>

            {showBankDetails ? (
            <FormSectionCard title={t("BankDetails")} icon={<Landmark size={20} />}>
                <FormFieldRow cols="2">
                    <Input
                        label={t("BankAccountName")}
                        register={register("bank_account_name", {
                            onChange: () => clearErrors("bank_account_name"),
                        })}
                        errors={errors.bank_account_name}
                        readOnly={!isEditing}
                    />
                    <Input
                        label={t("BankSortCode")}
                        register={register("bank_sort_code", {
                            onChange: () => clearErrors("bank_sort_code"),
                        })}
                        errors={errors.bank_sort_code}
                        readOnly={!isEditing}
                        placeholder={t("placeholders.bankSortCode")}
                    />
                    <Input
                        label={t("BankAccountNumber")}
                        register={register("bank_account_number", {
                            onChange: () => clearErrors("bank_account_number"),
                        })}
                        errors={errors.bank_account_number}
                        readOnly={!isEditing}
                        placeholder={t("placeholders.bankAccountNumber")}
                    />
                </FormFieldRow>
            </FormSectionCard>
            ) : null}

            {showEmergencyContacts ? (
            <FormSectionCard title={t("EmergencyContacts")} icon={<ShieldAlert size={20} />}>
                <div className="space-y-4">
                    {emergencyContactFields.map((contactField, index) => (
                        <div
                            key={contactField.id}
                            className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700"
                        >
                            <div className="flex items-center justify-between gap-3">
                                <h3 className="text-[length:var(--dash-body-size,0.875rem)] font-semibold text-slate-900 dark:text-slate-100">
                                    {t("EmergencyContactN", { n: index + 1 })}
                                </h3>
                                {isEditing && emergencyContactFields.length > 1 ? (
                                    <AppButton
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        className="gap-1.5 text-slate-500 hover:text-red-600"
                                        onClick={() => removeEmergencyContact(index)}
                                    >
                                        <Trash2 size={14} /> {t("RemoveEmergencyContact")}
                                    </AppButton>
                                ) : null}
                            </div>
                            <FormFieldRow cols="2">
                                <Input
                                    label={t("EmergencyContactName")}
                                    register={register(
                                        `emergency_contacts.${index}.emergency_contact_name` as const,
                                    )}
                                    readOnly={!isEditing}
                                />
                                <Input
                                    label={t("EmergencyContactRelationship")}
                                    register={register(
                                        `emergency_contacts.${index}.emergency_contact_relationship` as const,
                                    )}
                                    readOnly={!isEditing}
                                />
                                <FieldGroup
                                    label={t("EmergencyContactMobilePhone")}
                                    htmlFor={`profile-emergency-mobile-${index}`}
                                >
                                    <SurfacePhoneField
                                        control={control}
                                        name={`emergency_contacts.${index}.emergency_contact_mobile_phone` as const}
                                        id={`profile-emergency-mobile-${index}`}
                                        label=""
                                        disabled={!isEditing}
                                        countryIso={phoneCountry}
                                    />
                                </FieldGroup>
                                <FieldGroup
                                    label={t("EmergencyContactWorkPhone")}
                                    htmlFor={`profile-emergency-work-${index}`}
                                >
                                    <SurfacePhoneField
                                        control={control}
                                        name={`emergency_contacts.${index}.emergency_contact_work_phone` as const}
                                        id={`profile-emergency-work-${index}`}
                                        label=""
                                        disabled={!isEditing}
                                        countryIso={phoneCountry}
                                    />
                                </FieldGroup>
                                <FieldGroup
                                    label={t("EmergencyContactAltPhone")}
                                    htmlFor={`profile-emergency-alt-${index}`}
                                >
                                    <SurfacePhoneField
                                        control={control}
                                        name={`emergency_contacts.${index}.emergency_contact_alt_phone` as const}
                                        id={`profile-emergency-alt-${index}`}
                                        label=""
                                        disabled={!isEditing}
                                        countryIso={phoneCountry}
                                    />
                                </FieldGroup>
                                <Input
                                    label={t("EmergencyContactAddress")}
                                    register={register(
                                        `emergency_contacts.${index}.emergency_contact_address` as const,
                                    )}
                                    readOnly={!isEditing}
                                />
                            </FormFieldRow>
                        </div>
                    ))}
                    {isEditing ? (
                        <AppButton
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => appendEmergencyContact(emptyUserEmergencyContactFormRow())}
                            className="gap-2"
                        >
                            <Plus size={14} /> {t("AddEmergencyContact")}
                        </AppButton>
                    ) : null}
                </div>
            </FormSectionCard>
            ) : null}

            {/* Contact Details — hide empty shell in view mode when no emails/phones */}
            {showContactDetails ? (
            <FormSectionCard title={t("ContactDetails")} icon={<Mail size={20} />}>
                <div className="form-fields-host">
                    <div className="profile-contact-columns grid grid-cols-1 gap-8">
                        {(isEditing || hasContactEmails) ? (
                        <div className="min-w-0 space-y-3">
                            <h3 className="text-[length:var(--dash-body-size,0.875rem)] font-semibold text-slate-900 dark:text-slate-100">
                                {t("Emails")}
                            </h3>
                            <div className="space-y-3">
                                {emailFields.map((emailField, index) => (
                                    <div
                                        key={emailField.id}
                                        className="flex min-w-0 items-center gap-2"
                                    >
                                        <div className="relative min-w-0 flex-1">
                                            <Input
                                                id={`profile-email-${index}`}
                                                register={register(`emails.${index}.email` as const)}
                                                placeholder="Enter email address"
                                                className={cn(
                                                    "flex-1",
                                                    emailField.is_primary && !isEditing && "pr-20",
                                                )}
                                                readOnly={!isEditing}
                                            />
                                            {emailField.is_primary && !isEditing ? (
                                                <p className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded bg-blue-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-tight text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">
                                                    {t("Primary")}
                                                </p>
                                            ) : null}
                                        </div>
                                        {isEditing ? (
                                            <label className="inline-flex h-[var(--form-control-height,2.5rem)] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-slate-50 px-3 text-sm dark:bg-slate-700">
                                                <input
                                                    type="radio"
                                                    name="email_primary"
                                                    checked={!!watchedEmails?.[index]?.is_primary}
                                                    onChange={() => {
                                                        emailFields.forEach((_, i) => {
                                                            setValue(`emails.${i}.is_primary`, i === index, {
                                                                shouldValidate: true,
                                                            });
                                                        });
                                                    }}
                                                    className="h-4 w-4 cursor-pointer"
                                                />
                                                <span className="text-slate-600 dark:text-slate-300">
                                                    {t("Primary")}
                                                </span>
                                            </label>
                                        ) : null}
                                        {isEditing && emailFields.length > 1 ? (
                                            <AppButton
                                                type="button"
                                                variant="ghost"
                                                size="sm"
                                                className="size-[var(--form-control-height,2.5rem)] shrink-0 p-0 text-slate-400 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/30"
                                                onClick={() => removeEmail(index)}
                                            >
                                                <Trash2 size={18} />
                                            </AppButton>
                                        ) : null}
                                    </div>
                                ))}
                            </div>
                            {isEditing ? (
                                <AppButton
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => appendEmail({ email: "", is_primary: false })}
                                    className="gap-2"
                                >
                                    <Plus size={14} /> {t("AddEmail")}
                                </AppButton>
                            ) : null}
                        </div>
                        ) : null}

                        {(isEditing || hasContactPhones) ? (
                        <div className="min-w-0 space-y-3">
                            <h3 className="text-[length:var(--dash-body-size,0.875rem)] font-semibold text-slate-900 dark:text-slate-100">
                                {t("Phones")}
                            </h3>
                            <div className="space-y-3">
                                {phoneFields.map((phoneField, index) => (
                                    <div
                                        key={phoneField.id}
                                        className="flex min-w-0 items-center gap-2"
                                    >
                                        <div className="relative min-w-0 flex-1">
                                            <SurfacePhoneField
                                                control={control}
                                                name={`phones.${index}.phone` as const}
                                                id={`phone-${index}`}
                                                label=""
                                                className="flex-1"
                                                disabled={!isEditing}
                                                countryIso={phoneCountry}
                                            />
                                            {phoneField.is_primary && !isEditing ? (
                                                <p className="pointer-events-none absolute right-2 top-1/2 z-[1] -translate-y-1/2 rounded bg-blue-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-tight text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">
                                                    {t("Primary")}
                                                </p>
                                            ) : null}
                                        </div>
                                        {isEditing ? (
                                            <label className="inline-flex h-[var(--form-control-height,2.5rem)] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-slate-50 px-3 text-sm dark:bg-slate-700">
                                                <input
                                                    type="radio"
                                                    name="phone_primary"
                                                    checked={!!watchedPhones?.[index]?.is_primary}
                                                    onChange={() => {
                                                        phoneFields.forEach((_, i) => {
                                                            setValue(`phones.${i}.is_primary`, i === index, {
                                                                shouldValidate: true,
                                                            });
                                                        });
                                                    }}
                                                    className="h-4 w-4 cursor-pointer"
                                                />
                                                <span className="text-slate-600 dark:text-slate-300">
                                                    {t("Primary")}
                                                </span>
                                            </label>
                                        ) : null}
                                        {isEditing && phoneFields.length > 1 ? (
                                            <AppButton
                                                type="button"
                                                variant="ghost"
                                                size="sm"
                                                className="size-[var(--form-control-height,2.5rem)] shrink-0 p-0 text-slate-400 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/30"
                                                onClick={() => removePhone(index)}
                                            >
                                                <Trash2 size={18} />
                                            </AppButton>
                                        ) : null}
                                    </div>
                                ))}
                            </div>
                            {isEditing ? (
                                <AppButton
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => appendPhone({ phone: "", is_primary: false })}
                                    className="gap-2"
                                >
                                    <Plus size={14} /> {t("AddPhone")}
                                </AppButton>
                            ) : null}
                        </div>
                        ) : null}
                    </div>
                </div>
            </FormSectionCard>
            ) : null}

            <FormSectionCard
                title={t("Addresses")}
                icon={<MapPin size={20} />}
                action={
                    isEditing ? (
                        <AppButton
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() =>
                                appendAddress({
                                    address1: "",
                                    address2: "",
                                    country_iso: "",
                                    state_iso: "",
                                    city: "",
                                    pincode: "",
                                    is_primary: addressFields.length === 0,
                                })
                            }
                        >
                            <Plus className="size-4" aria-hidden />
                            {t("AddAddress")}
                        </AppButton>
                    ) : null
                }
            >
                    <div className="space-y-5">
                        <div className="space-y-0">
                            {addressFields.map((field, index) => {
                                const row = watchedAddresses?.[index];
                                const countryIso = row?.country_iso ?? "";
                                const searchContext = buildAddressSearchContext({
                                    countryIso,
                                    stateIso: row?.state_iso ?? "",
                                    city: row?.city ?? "",
                                    pincode: row?.pincode ?? "",
                                });
                                const rowIdPrefix = `profile-address-${index}`;

                                return (
                                    <div
                                        key={field.id}
                                        className="w-full space-y-4 border-b border-slate-100 py-5 first:pt-0 last:border-b-0 last:pb-0 dark:border-slate-800"
                                    >
                                        <div className="flex flex-wrap items-center justify-between gap-3">
                                            <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                                                {t("AddressN", { n: index + 1 })}
                                            </span>
                                            {isEditing && addressFields.length > 1 ? (
                                                <AppButton
                                                    type="button"
                                                    variant="secondary"
                                                    size="sm"
                                                    onClick={() => removeAddress(index)}
                                                >
                                                    <Trash2 className="size-4" aria-hidden />
                                                    {t("RemoveAddress")}
                                                </AppButton>
                                            ) : null}
                                        </div>

                                        <FormFieldRow cols="2">
                                            <Controller
                                                control={control}
                                                name={`addresses.${index}.address1`}
                                                render={({ field: f }) => (
                                                    <FieldGroup
                                                        label={t("fields.address1")}
                                                        htmlFor={`${rowIdPrefix}-line1`}
                                                        required
                                                    >
                                                        <AddressPlaceAutocomplete
                                                            id={`${rowIdPrefix}-line1`}
                                                            value={f.value ?? ""}
                                                            onChange={(next) => {
                                                                f.onChange(sanitizeAddressInput(next));
                                                                setValue(`addresses.${index}.address1`, sanitizeAddressInput(next), {
                                                                    shouldDirty: true,
                                                                    shouldTouch: true,
                                                                    shouldValidate: true,
                                                                });
                                                            }}
                                                            onBlur={f.onBlur}
                                                            countryIso={countryIso}
                                                            contextCity={searchContext.city}
                                                            contextState={searchContext.state}
                                                            contextCountry={searchContext.country}
                                                            contextPincode={searchContext.pincode}
                                                            disabled={!isEditing}
                                                            onSelectPlace={(place) =>
                                                                applyPlaceToProfileAddress(setValue, index, place, "1")
                                                            }
                                                            maxLength={FIELD_MAX_LENGTH.ADDRESS_LINE}
                                                        />
                                                    </FieldGroup>
                                                )}
                                            />
                                            <Controller
                                                control={control}
                                                name={`addresses.${index}.address2`}
                                                render={({ field: f }) => (
                                                    <FieldGroup
                                                        label={t("fields.address2")}
                                                        htmlFor={`${rowIdPrefix}-line2`}
                                                    >
                                                        <AddressPlaceAutocomplete
                                                            id={`${rowIdPrefix}-line2`}
                                                            value={f.value ?? ""}
                                                            onChange={(next) => {
                                                                f.onChange(sanitizeAddressInput(next));
                                                                setValue(
                                                                    `addresses.${index}.address2`,
                                                                    sanitizeAddressInput(next),
                                                                    {
                                                                        shouldDirty: true,
                                                                        shouldTouch: true,
                                                                        shouldValidate: true,
                                                                    },
                                                                );
                                                            }}
                                                            onBlur={f.onBlur}
                                                            countryIso={countryIso}
                                                            contextCity={searchContext.city}
                                                            contextState={searchContext.state}
                                                            contextCountry={searchContext.country}
                                                            contextPincode={searchContext.pincode}
                                                            disabled={!isEditing}
                                                            onSelectPlace={(place) =>
                                                                applyPlaceToProfileAddress(setValue, index, place, "2")
                                                            }
                                                            maxLength={FIELD_MAX_LENGTH.ADDRESS_LINE}
                                                        />
                                                    </FieldGroup>
                                                )}
                                            />
                                        </FormFieldRow>

                                        <CascadingLocationFields
                                            control={control}
                                            setValue={setValue}
                                            countryIsoName={`addresses.${index}.country_iso`}
                                            stateIsoName={`addresses.${index}.state_iso`}
                                            cityName={`addresses.${index}.city`}
                                            rowClassName="mt-4"
                                            labels={{
                                                country: t("fields.country"),
                                                state: t("fields.state"),
                                                city: t("fields.city"),
                                            }}
                                            placeholders={{
                                                country: t("placeholders.country"),
                                                state: t("placeholders.state"),
                                                city: t("placeholders.city"),
                                            }}
                                            disabled={!isEditing}
                                            errors={{
                                                country: undefined,
                                                state: undefined,
                                                city: undefined,
                                            }}
                                            trailingSlot={
                                                <FieldGroup
                                                    label={t("fields.pincode")}
                                                    htmlFor={`${rowIdPrefix}-pincode`}
                                                    required
                                                >
                                                    <Controller
                                                        control={control}
                                                        name={`addresses.${index}.pincode`}
                                                        render={({ field: f }) => (
                                                            <input
                                                                id={`${rowIdPrefix}-pincode`}
                                                                autoComplete="postal-code"
                                                                maxLength={FIELD_MAX_LENGTH.PINCODE}
                                                                value={f.value ?? ""}
                                                                onChange={(e) =>
                                                                    f.onChange(
                                                                        sanitizeDigitsInput(
                                                                            e.target.value,
                                                                            FIELD_MAX_LENGTH.PINCODE,
                                                                        ),
                                                                    )
                                                                }
                                                                onBlur={f.onBlur}
                                                                disabled={!isEditing}
                                                                className={cn(
                                                                    surfaceInputClassName,
                                                                    !isEditing && "bg-slate-50 dark:bg-slate-900/60",
                                                                )}
                                                            />
                                                        )}
                                                    />
                                                </FieldGroup>
                                            }
                                        />
                                    </div>
                                );
                            })}
                        </div>
                    </div>
            </FormSectionCard>
            </div>
        </form>
    );
});

PersonalProfileForm.displayName = "PersonalProfileForm";

export default PersonalProfileForm;
