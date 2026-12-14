"use client";
import React, { useState, useEffect, useLayoutEffect, useMemo, useRef, useCallback } from "react";
import {
    Table, Tag, Card, Input, message, Button, Space, Select, Modal,
    Tabs, Upload, Steps, Form, Progress, Badge, Tooltip,
    Row, Col, Avatar, Popconfirm, DatePicker, Alert, Empty, Popover, Spin
} from "antd";
import type { UploadFile } from "antd/es/upload/interface";
import {
    SearchOutlined, PlusOutlined, SendOutlined, UploadOutlined,
    FileTextOutlined, UserOutlined, CheckCircleOutlined,
    CloseCircleOutlined, ClockCircleOutlined, EyeOutlined, EditOutlined,
    DeleteOutlined, TeamOutlined,
    BarChartOutlined,
    ReloadOutlined,
    SyncOutlined,
    CloudUploadOutlined, FormOutlined, VideoCameraOutlined, PictureOutlined,
    AppstoreOutlined, CalendarOutlined, ThunderboltOutlined,
    LinkOutlined, PhoneOutlined, CopyOutlined, MailOutlined,
    DownOutlined, UpOutlined, PoweroffOutlined,
    InfoCircleOutlined, SafetyCertificateOutlined,
    MessageOutlined, ExclamationCircleOutlined, KeyOutlined, SettingOutlined,
} from "@ant-design/icons";
import { MdWhatsapp } from "react-icons/md";
import { FaFileDownload } from "react-icons/fa";
import dayjs, { Dayjs } from "dayjs";
import { useSession } from "next-auth/react";
import WhatsappInbox from "../../../components/pages/dashboard/Whatsapp/WhatsappInbox";
import { isTrustedMetaOrigin } from "@/lib/trusted-origins";
import {
    WHATSAPP_CONTACTS_SYNC_CHANNEL,
    WHATSAPP_CONTACTS_STORAGE_KEY,
    WHATSAPP_CONTACTS_EVENT_NAME,
    type WhatsappContactUpdatePayload,
} from "../../../utils/whatsappSync";

declare global {
    interface Window {
        FB?: any;
        fbAsyncInit?: () => void;
    }
}

const { Option } = Select;
const { TabPane } = Tabs;
const { TextArea } = Input;
const { Step } = Steps;
const { Dragger } = Upload;
const COPY_CODE_MAX_LENGTH = 15;
const CAROUSEL_MIN_CARDS = 2;
const CAROUSEL_MAX_CARDS = 10;
const CAROUSEL_MAX_BUTTONS = 2;
const TEMPLATE_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const TEMPLATE_VIDEO_MAX_BYTES = 16 * 1024 * 1024;
const CAMPAIGN_POLL_INTERVAL_MS = 4000;
const RECENT_DRAFT_CAMPAIGN_MS = 5 * 60 * 1000;

const API_URL = (() => {
    const raw = (process.env.NEXT_PUBLIC_API_URL || process.env.NEXT_PUBLIC_BACKEND_URL || "").trim();
    if (!raw) return undefined;
    const trimmed = raw.replace(/\/+$/, "");
    return trimmed.endsWith("/api/v1") ? trimmed : `${trimmed}/api/v1`;
})();

interface ContactList {
    id: number;
    name: string;
    count: number;
    source: "csv" | "form";
    createdAt: string;
    tags?: string[];
}

interface ContactListContact {
    id?: number;
    name: string;
    phone: string;
    email?: string | null;
    variables?: Record<string, string>;
}

interface ContactImportResult {
    imported: number;
    skipped: number;
    errors: string[];
    detectedColumns?: {
        phone: string | null;
        name: string | null;
        email: string | null;
    };
}

interface Template {
    id: number;
    name: string;
    category: "utility" | "marketing" | "authentication" | "service";
    type: "text" | "image" | "video" | "carousel";
    status: "pending" | "approved" | "rejected";
    metaSubmissionStatus: "submitted" | "saved_locally_only" | "failed";
    metaSubmissionError?: string;
    externalId?: string | null;
    language?: string;
    content: string;
    variables?: string[];
    mediaUrl?: string;
    headerText?: string | null;
    headerType?: string | null;
    footerText?: string | null;
    carouselItems?: CarouselTemplateItem[] | null;
    buttons?: TemplateButtonConfig[] | null;
    createdAt: string;
}

interface CarouselTemplateItem {
    mediaUrl?: string;
    text: string;
    buttons?: TemplateButtonConfig[] | null;
}

interface CarouselDraftItem {
    id: string;
    text: string;
    file: File | null;
    mediaUrl?: string;
    buttons: TemplateButtonDraft[];
}

interface TemplateButtonConfig {
    type: "phone_number" | "url" | "copy_code";
    urlType?: "static" | "dynamic";
    text?: string;
    phoneNumber?: string;
    url?: string;
    urlSuffix?: string;
    offerCode?: string;
}

interface TemplateButtonDraft extends TemplateButtonConfig {
    id: string;
}

interface TemplateFormState {
    name: string;
    category: "utility" | "marketing" | "authentication" | "service";
    type: "text" | "image" | "video" | "carousel";
    content: string;
    headerText: string;
    headerType: "none" | "text" | "image" | "video";
    footerText: string;
    mediaFile: File | null;
    carouselItems: CarouselDraftItem[];
    buttons: TemplateButtonDraft[];
}

interface Campaign {
    id: number;
    name: string;
    templateId: number;
    templateName: string;
    templateCategory?: string;
    contactListId: number;
    contactListName: string;
    contactListIds?: number[];
    contactListNames?: string[];
    status: "draft" | "scheduled" | "sending" | "completed" | "failed";
    scheduledAt?: string;
    sentAt?: string;
    completedAt?: string;
    stats: {
        total: number;
        sent: number;
        delivered: number;
        failed: number;
    };
    cost?: {
        estimatedCostUsd: number;
        billableCount: number;
        unitRateUsd: number;
        currency: "USD";
        category: string;
    };
    createdAt: string;
    updatedAt?: string;
}

interface CampaignMessage {
    id: number;
    phone: string;
    status: "pending" | "sent" | "delivered" | "failed";
    errorMessage?: string | null;
    sentAt?: string | null;
    deliveredAt?: string | null;
    createdAt: string;
    updatedAt: string;
}

interface CampaignDetails extends Campaign {
    messages?: CampaignMessage[];
}

interface CampaignStats {
    totalCampaigns: number;
    activeCampaigns: number;
    totalSent: number;
    totalDelivered: number;
    totalFailed: number;
    deliveryRate: string;
    totalCampaignCostUsd?: number;
    totalInboxCostUsd?: number;
    totalCostUsd?: number;
    billableMessagesCount?: number;
    freeServiceMessagesCount?: number;
    currency?: "USD";
}

interface MetaPhoneDetails {
    id: string;
    displayPhoneNumber?: string;
    verifiedName?: string;
    nameStatus?: string;
    status?: string;
    qualityRating?: string;
    accountMode?: string;
    codeVerificationStatus?: string;
    isTestNumber: boolean;
    canSendMessages: boolean;
    warning?: string;
}

interface MetaConnectionStatus {
    connected: boolean;
    wabaLinked?: boolean;
    wabaAccessible?: boolean;
    wabaAccessWarning?: string;
    systemUserName?: string;
    appId?: string;
    businessAccountId?: string;
    phoneNumberId?: string;
    displayPhoneNumber?: string;
    hasAccessToken: boolean;
    hasPlatformToken?: boolean;
    partnerBusinessId?: string;
    partnerBusinessName?: string;
    webhookVerifyToken?: string;
    phoneDetails?: MetaPhoneDetails;
    availablePhoneNumbers?: MetaPhoneDetails[];
    availableWabas?: Array<{ id: string; name?: string }>;
}

const defaultCampaignStats: CampaignStats = {
    totalCampaigns: 0,
    activeCampaigns: 0,
    totalSent: 0,
    totalDelivered: 0,
    totalFailed: 0,
    deliveryRate: "0%",
    totalCampaignCostUsd: 0,
    totalInboxCostUsd: 0,
    totalCostUsd: 0,
    billableMessagesCount: 0,
    freeServiceMessagesCount: 0,
    currency: "USD",
};

const DEFAULT_USD_RATE_BY_CATEGORY: Record<string, number> = {
    marketing: 0.0499,
    utility: 0.0157,
    authentication: 0.0157,
    service: 0,
};

const formatUsdCost = (amount?: number | null): string => {
    const val = Number(amount ?? 0);
    if (!Number.isFinite(val) || val <= 0) return "$0.00";
    if (val < 0.01) return `$${val.toFixed(4)}`;
    return `$${val.toFixed(2)}`;
};

// Meta Embedded Signup popup wizard or direct OAuth login
const EMBEDDED_SIGNUP_ENABLED = process.env.NEXT_PUBLIC_META_EMBEDDED_SIGNUP_ENABLED !== "false";
const META_GRAPH_API_VERSION = process.env.NEXT_PUBLIC_META_GRAPH_API_VERSION || "v22.0";

interface ManualConnectFormValues {
    businessAccountId: string;
    phoneNumberId?: string;
    accessToken?: string;
}

const StatusTag = ({ status }: { status: string }) => {
    const map: Record<string, { color: string; icon: React.ReactNode; label: string }> = {
        approved: { color: "success", icon: <CheckCircleOutlined />, label: "Approved" },
        pending: { color: "warning", icon: <ClockCircleOutlined />, label: "Pending" },
        rejected: { color: "error", icon: <CloseCircleOutlined />, label: "Rejected" },
        completed: { color: "success", icon: <CheckCircleOutlined />, label: "Completed" },
        delivered: { color: "success", icon: <CheckCircleOutlined />, label: "Delivered" },
        sent: { color: "processing", icon: <SendOutlined />, label: "Sent" },
        sending: { color: "processing", icon: <SendOutlined />, label: "Sending" },
        scheduled: { color: "default", icon: <CalendarOutlined />, label: "Scheduled" },
        draft: { color: "default", icon: <EditOutlined />, label: "Draft" },
        failed: { color: "error", icon: <CloseCircleOutlined />, label: "Failed" },
    };
    const cfg = map[status] || { color: "default", icon: null, label: status };
    return <Tag color={cfg.color} icon={cfg.icon}>{cfg.label}</Tag>;
};

const TemplateTypeIcon = ({ type }: { type: string }) => {
    const icons: Record<string, React.ReactNode> = {
        text: <FileTextOutlined className="text-blue-500" />,
        image: <PictureOutlined className="text-green-500" />,
        video: <VideoCameraOutlined className="text-purple-500" />,
        carousel: <AppstoreOutlined className="text-orange-500" />,
    };
    return <span>{icons[type] || <FileTextOutlined />}</span>;
};

const MetaSubmissionTag = ({ status }: { status: Template["metaSubmissionStatus"] }) => {
    const map: Record<Template["metaSubmissionStatus"], { color: string; label: string }> = {
        submitted: { color: "success", label: "Submitted to Meta" },
        saved_locally_only: { color: "default", label: "Saved Locally Only" },
        failed: { color: "error", label: "Meta Submission Failed" },
    };

    const config = map[status];
    return <Tag color={config.color}>{config.label}</Tag>;
};

const createTemplateButtonDraft = (): TemplateButtonDraft => ({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    type: "url",
    urlType: "static",
    text: "",
    url: "",
    urlSuffix: "",
    phoneNumber: "",
    offerCode: "",
});

const createCarouselDraftItem = (buttonBlueprints?: TemplateButtonDraft[]): CarouselDraftItem => ({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    text: "",
    file: null,
    buttons: (buttonBlueprints?.length ? buttonBlueprints : [createTemplateButtonDraft()]).map((button) => ({
        ...createTemplateButtonDraft(),
        type: button.type === "copy_code" ? "url" : button.type,
        urlType: button.urlType || "static",
    })),
});

const createEmptyTemplateState = (): TemplateFormState => ({
    name: "",
    category: "marketing",
    type: "text",
    content: "",
    headerText: "",
    headerType: "none",
    footerText: "",
    mediaFile: null,
    carouselItems: [createCarouselDraftItem(), createCarouselDraftItem()],
    buttons: [],
});

const serializeTemplateButton = (button: TemplateButtonDraft) => {
    if (button.type === "phone_number") {
        return {
            type: "phone_number" as const,
            text: button.text?.trim(),
            phoneNumber: button.phoneNumber?.trim(),
        };
    }

    if (button.type === "copy_code") {
        return {
            type: "copy_code" as const,
            offerCode: button.offerCode?.trim(),
        };
    }

    return {
        type: "url" as const,
        urlType: button.urlType,
        text: button.text?.trim(),
        url: button.url?.trim(),
        urlSuffix: button.urlType === "dynamic" ? button.urlSuffix?.trim() : undefined,
    };
};

const getCarouselButtonSignature = (buttons: Array<Pick<TemplateButtonConfig, "type" | "urlType">>): string => (
    buttons.map((button) => (
        button.type === "url" ? `url:${button.urlType || "static"}` : button.type
    )).join("|")
);

const extractTemplateVariableTokens = (content: string): string[] => {
    const matches = content.match(/\{\{(\w+)\}\}/g) || [];
    return matches
        .map((match) => match.replace(/\{\{|\}\}/g, ""))
        .filter((token, index, list) => list.indexOf(token) === index);
};

const extractRawTemplatePlaceholders = (content: string): string[] => {
    const matches = String(content || "").match(/\{\{([^}]+)\}\}/g) || [];
    return matches.map((match) => match.slice(2, -2));
};

const canonicalizeTemplateVariableToken = (value: string): string | null => {
    const token = String(value || "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");

    if (!token || /^\d+$/.test(token) || token.length > 30 || !/^[a-z][a-z0-9_]*$/.test(token)) {
        return null;
    }

    return token;
};

const normalizeTemplateVariableToken = (value: string): string => (
    String(value || "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "")
);

const TEMPLATE_VARIABLE_SUGGESTIONS = [
    { token: "name", label: "Contact name" },
    { token: "firstname", label: "First name" },
    { token: "lastname", label: "Last name" },
    { token: "email", label: "Email" },
    { token: "phone", label: "Phone" },
] as const;

const SUPPORTED_TEMPLATE_VARIABLE_TOKENS = new Set([
    "name",
    "fullname",
    "full_name",
    "guestname",
    "guest_name",
    "customername",
    "customer_name",
    "firstname",
    "first_name",
    "givenname",
    "given_name",
    "lastname",
    "last_name",
    "surname",
    "familyname",
    "family_name",
    "email",
    "emailaddress",
    "email_address",
    "mail",
    "phone",
    "phonenumber",
    "phone_number",
    "mobile",
    "mobile_number",
    "mobilenumber",
    "whatsapp",
    "whatsappnumber",
    "whatsapp_number",
]);

const getTemplateVariableHelpText = (token: string): string => {
    const normalized = normalizeTemplateVariableToken(token);

    if (["name", "fullname", "guestname", "customername"].includes(normalized)) {
        return "Filled from the contact's saved name when the campaign sends.";
    }

    if (["firstname", "givenname"].includes(normalized)) {
        return "Filled from the first word of the contact name when the campaign sends.";
    }

    if (["lastname", "surname", "familyname"].includes(normalized)) {
        return "Filled from the remaining part of the contact name after the first word.";
    }

    if (["email", "emailaddress", "mail"].includes(normalized)) {
        return "Filled from the contact email when the campaign sends.";
    }

    if (["phone", "phonenumber", "mobile", "whatsapp", "whatsappnumber"].includes(normalized)) {
        return "Filled from the contact phone/WhatsApp number when the campaign sends.";
    }

    return `Filled from a matching imported custom field. Use lowercase with underscores, e.g. {{booking_id}}.`;
};

const isSupportedTemplateVariable = (token: string): boolean => {
    const canonical = canonicalizeTemplateVariableToken(token);
    if (!canonical) return false;

    return SUPPORTED_TEMPLATE_VARIABLE_TOKENS.has(canonical)
        || SUPPORTED_TEMPLATE_VARIABLE_TOKENS.has(normalizeTemplateVariableToken(canonical))
        || /^[a-z][a-z0-9_]*$/.test(canonical);
};

const getTemplateVariableValidationError = (
    content: string,
    extraTexts: string[] = [],
    options?: { allowBodyVariables?: boolean; staticOnlyLabel?: string },
): string | null => {
    const allowBodyVariables = options?.allowBodyVariables !== false;
    const texts = [content, ...extraTexts];
    const rawPlaceholders = texts.flatMap((value) => extractRawTemplatePlaceholders(value));

    for (const raw of rawPlaceholders) {
        const canonical = canonicalizeTemplateVariableToken(raw);
        if (!canonical) {
            return `Invalid parameter "{{${String(raw).trim()}}}". Use {{name}}, {{firstname}}, {{lastname}}, {{email}}, or {{phone}}. Custom fields must look like {{booking_id}}.`;
        }
        if (!isSupportedTemplateVariable(canonical)) {
            return `Unsupported parameter {{${canonical}}}. Only contact fields WhatsApp can fill are allowed.`;
        }
    }

    if (!allowBodyVariables && rawPlaceholders.length) {
        return options?.staticOnlyLabel || "This field cannot include template variables.";
    }

    if (!allowBodyVariables) {
        return null;
    }

    if (/\{\{\w+\}\}\{\{\w+\}\}/.test(content)) {
        return "Variables cannot sit next to each other. Add text or a space between them.";
    }

    if (extractTemplateVariableTokens(content).length && !content.replace(/\{\{\w+\}\}/g, "").trim()) {
        return "Message text cannot be only variables. Add surrounding text so Meta can approve the template.";
    }

    if (extractTemplateVariableTokens(content).length) {
        let hasLeadingVar = false;
        let hasTrailingVar = false;
        try {
            hasLeadingVar = new RegExp('^[^\\p{L}\\p{N}]*\\{\\{', 'u').test(content);
            hasTrailingVar = new RegExp('\\}\\}[^\\p{L}\\p{N}]*$', 'u').test(content);
        } catch {
            hasLeadingVar = /^[^a-zA-Z0-9]*\{\{/.test(content);
            hasTrailingVar = /\}\}[^a-zA-Z0-9]*$/.test(content);
        }

        if (hasLeadingVar) {
            return "Variables cannot be at the start of the message text. Meta requires static text (like 'Hi {{name}}') before the first variable.";
        }
        if (hasTrailingVar) {
            return "Variables cannot be at the end of the message text. Meta requires static text after the last variable (for example, 'Choose the best promo for you, {{name}}! Book now to save.').";
        }
    }

    return null;
};

const getTemplateMediaAccept = (type: "image" | "video" | "carousel"): string => (
    type === "video" ? "video/mp4,.mp4" : "image/jpeg,image/png,.jpg,.jpeg,.png"
);

const getTemplateMediaHelpText = (type: "image" | "video" | "carousel"): string => {
    if (type === "video") return "MP4 only, max 16MB. WhatsApp rejects other video formats.";
    if (type === "carousel") return "JPG or PNG, max 5MB per card.";
    return "JPG or PNG only, max 5MB. WhatsApp rejects GIF, WebP, and other formats.";
};

const getTemplateMediaValidationError = (file: File, type: "image" | "video" | "carousel"): string | null => {
    const mime = String(file.type || "").toLowerCase();
    const extension = file.name.split(".").pop()?.toLowerCase() || "";
    const isJpeg = mime === "image/jpeg" || mime === "image/jpg" || ["jpg", "jpeg"].includes(extension);
    const isPng = mime === "image/png" || extension === "png";
    const isMp4 = mime === "video/mp4" || extension === "mp4";

    if (type === "video") {
        if (!isMp4) return "Video templates must use an MP4 file";
        if (file.size > TEMPLATE_VIDEO_MAX_BYTES) return "Video templates must be 16MB or smaller";
        return null;
    }

    if (!isJpeg && !isPng) {
        return type === "carousel"
            ? "Carousel cards must use a JPG or PNG file"
            : "Image templates must use a JPG or PNG file";
    }

    if (file.size > TEMPLATE_IMAGE_MAX_BYTES) {
        return type === "carousel"
            ? "Carousel images must be 5MB or smaller"
            : "Image templates must be 5MB or smaller";
    }

    return null;
};

const getCopyCodeValidationError = (value?: string): string | null => {
    const normalized = value?.trim() || "";
    if (!normalized) return "Copy offer code is required";
    if (normalized.length > COPY_CODE_MAX_LENGTH) {
        return `Copy offer code must be ${COPY_CODE_MAX_LENGTH} characters or fewer`;
    }
    if (/\{\{\w+\}\}/.test(normalized)) {
        return "Copy offer code must be a fixed value. Template variables are not allowed here";
    }
    return null;
};

const getUploadFileList = (file: File | null): UploadFile[] => (
    file ? [{ uid: `${file.name}-${file.size}-${file.lastModified}`, name: file.name, status: "done" }] : []
);

const RESERVED_CONTACT_FIELD_KEYS = ["name", "phone", "email"] as const;

const normalizeContactFieldKey = (value: string): string => (
    String(value || "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "")
);

const getContactVariableKeys = (rows: ContactListContact[]): string[] => {
    const keys: string[] = [];

    rows.forEach((row) => {
        Object.keys(row.variables || {}).forEach((key) => {
            const normalizedKey = normalizeContactFieldKey(key);

            if (!normalizedKey || RESERVED_CONTACT_FIELD_KEYS.includes(normalizedKey as typeof RESERVED_CONTACT_FIELD_KEYS[number])) {
                return;
            }

            if (!keys.some((existingKey) => normalizeContactFieldKey(existingKey) === normalizedKey)) {
                keys.push(key);
            }
        });
    });

    return keys;
};

const prepareContactRowsForEdit = (rows: ContactListContact[], variableKeys: string[]): ContactListContact[] => (
    rows.map((row) => {
        const variables = variableKeys.reduce<Record<string, string>>((acc, key) => {
            acc[key] = String(row.variables?.[key] ?? "");
            return acc;
        }, {});

        return {
            ...row,
            name: normalizeEditableContactName(row.name),
            email: row.email || "",
            variables: Object.keys(variables).length ? variables : undefined,
        };
    })
);

const createEmptyContactRow = (variableKeys: string[] = []): ContactListContact => ({
    name: "",
    phone: "",
    email: "",
    variables: variableKeys.length
        ? variableKeys.reduce<Record<string, string>>((acc, key) => {
            acc[key] = "";
            return acc;
        }, {})
        : undefined,
});

const formatContactFieldLabel = (value: string): string => {
    const normalized = String(value || "").trim().replace(/[_-]+/g, " ");
    if (!normalized) return "Custom Field";

    return normalized
        .split(/\s+/)
        .filter(Boolean)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(" ");
};

const getFilledCustomFieldCount = (row: ContactListContact): number => (
    Object.values(row.variables || {}).filter((value) => String(value || "").trim()).length
);

const getContactPreviewText = (row: ContactListContact): string => {
    const parts = [row.phone, row.email]
        .map((value) => String(value || "").trim())
        .filter(Boolean);

    return parts.join("  •  ") || "No primary details yet";
};

const sanitizeDownloadFilename = (value: string): string => (
    String(value || "contact-list")
        .trim()
        .replace(/[^a-z0-9]+/gi, "-")
        .replace(/^-+|-+$/g, "")
        .toLowerCase() || "contact-list"
);

const getDownloadFilename = (contentDisposition: string | null, fallback: string): string => {
    if (!contentDisposition) return fallback;

    const utfMatch = contentDisposition.match(/filename\*=UTF-8''([^;]+)/i);
    if (utfMatch?.[1]) {
        return decodeURIComponent(utfMatch[1]);
    }

    const plainMatch = contentDisposition.match(/filename="?([^"]+)"?/i);
    return plainMatch?.[1] || fallback;
};

const normalizeEditableContactName = (value?: string | null): string => {
    const normalized = String(value || "").trim();
    return normalized.toLowerCase() === "unknown" ? "" : normalized;
};

const matchesContactListSearch = (list: ContactList, rawSearch: string): boolean => {
    const normalizedSearch = rawSearch.trim().toLowerCase();
    if (!normalizedSearch) return true;

    if (list.name.toLowerCase().includes(normalizedSearch)) {
        return true;
    }

    return (list.tags || []).some((tag) => tag.toLowerCase().includes(normalizedSearch));
};

const MediaPreviewCard = ({
    type,
    src,
    label,
}: {
    type: "image" | "video";
    src?: string;
    label?: string;
}) => {
    if (src) {
        return (
            <div className="rounded-lg mb-2 overflow-hidden" style={{ background: "#d0c8c0", height: type === "video" ? 168 : 120 }}>
                {type === "image" ? (
                    <img
                        src={src}
                        alt={label || "Template media"}
                        className="w-full h-full object-cover"
                    />
                ) : (
                    <video
                        src={src}
                        className="w-full h-full object-cover"
                        controls
                        muted
                        playsInline
                    />
                )}
            </div>
        );
    }

    return (
        <div
            className="rounded-lg mb-2 overflow-hidden"
            style={{ background: "#d0c8c0", height: type === "video" ? 168 : 120, display: "flex", alignItems: "center", justifyContent: "center" }}
        >
            <div className="text-center px-4">
                {type === "image" ? (
                    <PictureOutlined style={{ fontSize: 36, color: "#999" }} />
                ) : (
                    <VideoCameraOutlined style={{ fontSize: 36, color: "#999" }} />
                )}
                <div className="text-xs text-gray-500 mt-2">
                    {label || (type === "image" ? "Image upload preview" : "Video upload preview")}
                </div>
            </div>
        </div>
    );
};

const getButtonActionValue = (button: Pick<TemplateButtonConfig, "type" | "urlType">): "phone_number" | "url_static" | "url_dynamic" | "copy_code" => {
    if (button.type === "phone_number") return "phone_number";
    if (button.type === "copy_code") return "copy_code";
    return button.urlType === "dynamic" ? "url_dynamic" : "url_static";
};

const getPreviewButtonLabel = (button: TemplateButtonConfig): string => {
    if (button.type === "copy_code") return "Copy code";
    return button.text?.trim() || (
        button.type === "phone_number"
            ? "Call now"
            : button.urlType === "dynamic"
                ? "Visit personalized link"
                : "Visit website"
    );
};

const getPreviewButtonIcon = (button: TemplateButtonConfig) => {
    if (button.type === "phone_number") return <PhoneOutlined />;
    if (button.type === "copy_code") return <CopyOutlined />;
    return <LinkOutlined />;
};

const WhatsAppPreview = ({
    content,
    type,
    headerText,
    footerText,
    mediaSrc,
    mediaLabel,
    carouselItems,
    buttons,
}: {
    content: string;
    type: string;
    headerText?: string;
    footerText?: string;
    mediaSrc?: string;
    mediaLabel?: string;
    carouselItems?: Array<{ text: string; mediaUrl?: string; buttons?: TemplateButtonConfig[] | null }>;
    buttons?: TemplateButtonConfig[];
}) => (
    <div className="flex justify-center py-2">
        <div
            className="relative rounded-3xl shadow-2xl overflow-hidden flex flex-col"
            style={{ width: 290, maxHeight: 560, background: "#1a1a2e", border: "8px solid #2d2d44" }}
        >
            <div className="flex justify-between items-center px-4 py-1 text-white text-xs" style={{ background: "#128C7E" }}>
                <span className="font-semibold">9:41</span>
                <div className="flex gap-1 items-center"><span>●●●</span></div>
            </div>
            <div className="flex items-center gap-3 px-3 py-2" style={{ background: "#128C7E" }}>
                <Avatar size={34} style={{ background: "#075E54" }} icon={<MdWhatsapp />} />
                <div className="min-w-0 flex-1">
                    <div className="text-white text-xs font-semibold truncate">Nobstacle Business</div>
                    <div className="text-green-100 text-[10px]">Official Business Account</div>
                </div>
            </div>
            <div className="p-2.5 flex-1 overflow-y-auto" style={{ background: "#ECE5DD", maxHeight: 440 }}>
                {type === "image" && (
                    <MediaPreviewCard type="image" src={mediaSrc} label={mediaLabel} />
                )}
                {type === "video" && (
                    <MediaPreviewCard type="video" src={mediaSrc} label={mediaLabel} />
                )}
                <div className="rounded-lg rounded-tl-none p-2.5 text-xs shadow-sm max-w-full" style={{ background: "#fff", color: "#333" }}>
                    {headerText ? (
                        <div className="font-bold text-[13px] text-gray-900 pb-1 border-b border-gray-100 mb-1.5 leading-snug">
                            {headerText}
                        </div>
                    ) : null}
                    <p className="m-0 leading-relaxed" style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                        {content || (type === "carousel" ? "Carousel card previews will appear below..." : "Your message preview will appear here...")}
                    </p>
                    {footerText ? (
                        <div className="text-[10px] text-gray-400 mt-1.5 pt-1 border-t border-gray-50 italic">
                            {footerText}
                        </div>
                    ) : null}
                    <div className="flex justify-end mt-1">
                        <span className="text-gray-400" style={{ fontSize: 9 }}>{dayjs().format("HH:mm")} ✓✓</span>
                    </div>
                </div>
                {type === "carousel" && (
                    <div className="mt-2 flex gap-2 overflow-x-auto pb-1.5 scrollbar-thin" style={{ scrollSnapType: "x mandatory" }}>
                        {(carouselItems?.length ? carouselItems : [{ text: "Card 1" }, { text: "Card 2" }]).map((item, index) => (
                            <div
                                key={`${item.text}-${index}`}
                                className="flex flex-col flex-shrink-0 w-36 rounded-lg overflow-hidden shadow-xs border border-gray-200 bg-white"
                                style={{ scrollSnapAlign: "start" }}
                            >
                                {item.mediaUrl ? (
                                    <img
                                        src={item.mediaUrl}
                                        alt={item.text || `Card ${index + 1}`}
                                        className="h-20 w-full object-cover"
                                    />
                                ) : (
                                    <div className="flex items-center justify-center h-20 bg-gray-100 text-gray-400">
                                        <AppstoreOutlined style={{ fontSize: 20 }} />
                                    </div>
                                )}
                                <div className="p-1.5 flex-1 flex flex-col justify-between">
                                    <div className="text-[11px] text-gray-800 font-medium line-clamp-2 leading-tight" style={{ wordBreak: "break-word" }}>
                                        {item.text || `Card ${index + 1}`}
                                    </div>
                                    {item.buttons && item.buttons.length > 0 ? (
                                        <div className="mt-1.5 pt-1 border-t border-gray-100 space-y-0.5">
                                            {item.buttons.map((btn, bIdx) => (
                                                <div key={bIdx} className="text-[10px] font-semibold text-[#00a884] flex items-center justify-center gap-1 py-0.5">
                                                    {getPreviewButtonIcon(btn)}
                                                    <span className="truncate">{getPreviewButtonLabel(btn)}</span>
                                                </div>
                                            ))}
                                        </div>
                                    ) : null}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
                {buttons?.length ? (
                    <div className="mt-2 space-y-1.5">
                        {buttons.map((button, index) => (
                            <div
                                key={`${button.type}-${button.text || button.offerCode || index}`}
                                className="flex items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-medium text-blue-600 shadow-xs"
                            >
                                {getPreviewButtonIcon(button)}
                                <span className="truncate">{getPreviewButtonLabel(button)}</span>
                            </div>
                        ))}
                    </div>
                ) : null}
            </div>
            <div className="flex items-center gap-2 px-3 py-2" style={{ background: "#F0F0F0" }}>
                <div className="flex-1 rounded-full bg-white px-3 py-1 text-gray-400 text-[11px]">Type a message</div>
                <div className="w-7 h-7 rounded-full flex items-center justify-center" style={{ background: "#128C7E" }}>
                    <SendOutlined style={{ color: "white", fontSize: 11 }} />
                </div>
            </div>
        </div>
    </div>
);

const parseErrorMessage = (error: any) => {
    if (error instanceof Error) return error.message;
    return "Something went wrong";
};

const getDeliveryFailureReason = (errorMessage?: string | null) => (
    errorMessage?.trim() || "WhatsApp did not return a specific failure reason for this recipient."
);

const getFailedCampaignMessages = (campaign?: CampaignDetails | null) => (
    (campaign?.messages || []).filter((item) => item.status === "failed")
);

const TEMPLATE_CONTENT_WORD_CHAR = (() => {
    try {
        return new RegExp("^[\\p{L}\\p{N}]", "u");
    } catch {
        return /^[A-Za-z0-9]/;
    }
})();

const buildContentWithVariable = (content: string, token: string, start: number, end: number) => {
    const nextToken = `{{${token}}}`;
    const safeStart = Math.max(0, Math.min(start, content.length));
    const safeEnd = Math.max(safeStart, Math.min(end, content.length));
    const before = content.slice(0, safeStart);
    const after = content.slice(safeEnd);
    const needsLeadingSpace = before.length > 0 && !/\s$/.test(before);
    const needsTrailingSpace = after.length > 0 && (TEMPLATE_CONTENT_WORD_CHAR.test(after) || after.startsWith("{{"));
    const insertion = `${needsLeadingSpace ? " " : ""}${nextToken}${needsTrailingSpace ? " " : ""}`;

    return {
        content: `${before}${insertion}${after}`,
        cursor: before.length + insertion.length,
    };
};

const useBrowserLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

const summarizeFailureReasons = (messages: CampaignMessage[]) => {
    const counts = messages.reduce<Record<string, number>>((acc, item) => {
        const reason = getDeliveryFailureReason(item.errorMessage);
        acc[reason] = (acc[reason] || 0) + 1;
        return acc;
    }, {});

    return Object.entries(counts)
        .map(([reason, count]) => ({ reason, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 3);
};

const truncateReason = (reason: string, limit = 72) => (
    reason.length > limit ? `${reason.slice(0, limit).trimEnd()}...` : reason
);

export default function WhatsAppPage() {
    const { data: session, status: sessionStatus } = useSession();
    const token = session?.user?.backendTokens?.at;

    const [activeTab, setActiveTab] = useState("inbox");
    const [contactLists, setContactLists] = useState<ContactList[]>([]);
    const [templates, setTemplates] = useState<Template[]>([]);
    const [campaigns, setCampaigns] = useState<Campaign[]>([]);
    const [stats, setStats] = useState<CampaignStats>(defaultCampaignStats);
    const [metaConnection, setMetaConnection] = useState<MetaConnectionStatus>({
        connected: false,
        hasAccessToken: false,
    });
    const [metaStatusLoaded, setMetaStatusLoaded] = useState(false);
    const [connectingMeta, setConnectingMeta] = useState(false);
    const [checkingMetaStatus, setCheckingMetaStatus] = useState(false);
    const [selectingPhoneNumber, setSelectingPhoneNumber] = useState(false);
    const [manualPhoneIdInput, setManualPhoneIdInput] = useState("");
    const [manualWabaIdInput, setManualWabaIdInput] = useState("");
    const [linkingManualWaba, setLinkingManualWaba] = useState(false);
    const [manualConnectOpen, setManualConnectOpen] = useState(false);
    const [connectMode, setConnectMode] = useState<"partner" | "coexistence" | "oauth" | "token">("partner");
    const [oauthWabaIdInput, setOauthWabaIdInput] = useState("");
    const [manualConnectSubmitting, setManualConnectSubmitting] = useState(false);
    const [manualConnectForm] = Form.useForm<ManualConnectFormValues>();
    const [unresolvedCount, setUnresolvedCount] = useState<number>(0);

    const handleUnresolvedCountChange = useCallback((count: number) => {
        setUnresolvedCount((prev) => (prev === count ? prev : count));
    }, []);

    const handleNavigateToTemplates = useCallback(() => {
        setActiveTab("templates");
    }, []);

    const metaConnected = metaConnection.connected;
    const isCheckingInitialConnection =
        sessionStatus === "loading" || (Boolean(token) && !metaStatusLoaded);
    const metaWabaLinked = Boolean(metaConnection.wabaLinked || (metaConnection.businessAccountId && metaConnection.hasAccessToken));
    const isDisplayNamePending = Boolean(
        metaConnected
        && metaConnection.phoneDetails
        && !metaConnection.phoneDetails.canSendMessages
        && metaConnection.phoneDetails.nameStatus === "PENDING_REVIEW"
    );
    const hasPendingSubmittedTemplates = templates.some(
        (template) => template.metaSubmissionStatus === "submitted" && template.status === "pending",
    );
    const hasActiveCampaigns = campaigns.some((campaign) => {
        if (campaign.status === "sending" || campaign.status === "scheduled") return true;

        if (
            campaign.status === "completed"
            && campaign.stats.sent > (campaign.stats.delivered + campaign.stats.failed)
        ) {
            const updatedAt = Date.parse(campaign.updatedAt || campaign.completedAt || campaign.createdAt);
            return Number.isFinite(updatedAt) && Date.now() - updatedAt < RECENT_DRAFT_CAMPAIGN_MS;
        }

        if (campaign.status !== "draft") return false;
        const createdAt = Date.parse(campaign.createdAt);
        return Number.isFinite(createdAt) && Date.now() - createdAt < RECENT_DRAFT_CAMPAIGN_MS;
    });

    const [contactSearch, setContactSearch] = useState("");
    const [templateSearch, setTemplateSearch] = useState("");
    const [templateStatusFilter, setTemplateStatusFilter] = useState<string | undefined>();
    const [templateTypeFilter, setTemplateTypeFilter] = useState<string | undefined>();

    const [loading, setLoading] = useState(false);
    const [contactListLoading, setContactListLoading] = useState(false);

    const [contactModal, setContactModal] = useState(false);
    const [contactSource, setContactSource] = useState<"csv" | "form" | null>(null);
    const [contactForm, setContactForm] = useState({ name: "", tags: "", formId: "" });
    const [csvFile, setCsvFile] = useState<File | null>(null);
    const [contactEditModal, setContactEditModal] = useState(false);
    const [editingContactListId, setEditingContactListId] = useState<number | null>(null);
    const [contactEditLoading, setContactEditLoading] = useState(false);
    const [contactEditRows, setContactEditRows] = useState<ContactListContact[]>([]);
    const [contactEditVariableKeys, setContactEditVariableKeys] = useState<string[]>([]);
    const [expandedContactEditCards, setExpandedContactEditCards] = useState<number[]>([]);
    const [contactDownloadLoadingId, setContactDownloadLoadingId] = useState<number | null>(null);

    const [templateModal, setTemplateModal] = useState(false);
    const [templatePreviewModal, setTemplatePreviewModal] = useState(false);
    const [selectedTemplate, setSelectedTemplate] = useState<Template | null>(null);
    const [editingTemplate, setEditingTemplate] = useState<Template | null>(null);
    const [newTemplate, setNewTemplate] = useState<TemplateFormState>(createEmptyTemplateState());
    const templateContentRef = useRef<React.ElementRef<typeof TextArea> | null>(null);
    const templateContentCaretRef = useRef({ start: 0, end: 0, placed: false });
    const pendingTemplateCaretRef = useRef<number | null>(null);
    const [templateMediaPreviewUrl, setTemplateMediaPreviewUrl] = useState<string>();
    const [carouselMediaPreviewUrls, setCarouselMediaPreviewUrls] = useState<Record<string, string>>({});

    const [campaignModal, setCampaignModal] = useState(false);
    const [campaignStep, setCampaignStep] = useState(0);
    const [campaignForm, setCampaignForm] = useState<{
        name?: string;
        contactListIds?: number[];
        templateId?: number;
        templateName?: string;
        sendType?: "now" | "schedule";
        scheduledAt?: Dayjs;
    }>({ sendType: "now" });
    const [campaignReportModal, setCampaignReportModal] = useState(false);
    const [campaignReportLoading, setCampaignReportLoading] = useState(false);
    const [selectedCampaignReport, setSelectedCampaignReport] = useState<CampaignDetails | null>(null);
    const [campaignReportCache, setCampaignReportCache] = useState<Record<number, CampaignDetails>>({});
    const [submittingTemplate, setSubmittingTemplate] = useState(false);

    useBrowserLayoutEffect(() => {
        const cursor = pendingTemplateCaretRef.current;
        if (cursor == null) return;

        const textarea = templateContentRef.current?.resizableTextArea?.textArea;
        if (!textarea) return;

        pendingTemplateCaretRef.current = null;
        const next = Math.max(0, Math.min(cursor, textarea.value.length));
        textarea.focus();
        textarea.setSelectionRange(next, next);
        templateContentCaretRef.current = { start: next, end: next, placed: true };
    }, [newTemplate.content]);

    const hasTrailingVariable = useMemo(() => {
        if (newTemplate.type === "carousel") return false;
        const content = newTemplate.content || "";
        if (!extractTemplateVariableTokens(content).length) return false;
        try {
            return new RegExp('\\}\\}[^\\p{L}\\p{N}]*$', 'u').test(content);
        } catch {
            return /\}\}[^a-zA-Z0-9]*$/.test(content);
        }
    }, [newTemplate.content, newTemplate.type]);

    const hasCopyCodeButton = newTemplate.buttons.some((button) => button.type === "copy_code");
    const extractedTemplateVariables = extractTemplateVariableTokens(newTemplate.content);
    const invalidTemplatePlaceholders = extractRawTemplatePlaceholders(newTemplate.content)
        .filter((raw, index, items) => items.indexOf(raw) === index && !canonicalizeTemplateVariableToken(raw));
    const dynamicUrlSuffixes = [
        ...newTemplate.buttons
            .filter((button) => button.type === "url" && button.urlType === "dynamic")
            .map((button) => button.urlSuffix || ""),
        ...newTemplate.carouselItems.flatMap((item) => (
            (item.buttons || [])
                .filter((button) => button.type === "url" && button.urlType === "dynamic")
                .map((button) => button.urlSuffix || "")
        )),
    ];
    const selectedCampaignContactLists = contactLists.filter((list) => (
        (campaignForm.contactListIds || []).includes(list.id)
    ));
    const selectedCampaignContactListNames = selectedCampaignContactLists.map((list) => list.name);
    const selectedCampaignRecipientCount = selectedCampaignContactLists.reduce((total, list) => total + list.count, 0);

    const apiRequest = async <T,>(path: string, options: RequestInit = {}): Promise<T> => {
        if (!API_URL) throw new Error("NEXT_PUBLIC_API_URL (or NEXT_PUBLIC_BACKEND_URL) is not configured");
        if (!token) throw new Error("Authentication token missing");

        const isFormData = options.body instanceof FormData;
        const isString = typeof options.body === "string";
        const serializedBody = isFormData || isString || !options.body
            ? options.body
            : JSON.stringify(options.body);

        const response = await fetch(`${API_URL}${path}`, {
            ...options,
            body: serializedBody,
            headers: {
                Authorization: `Bearer ${token}`,
                ...(isFormData ? {} : { "Content-Type": "application/json" }),
                ...(options.headers || {}),
            },
        });

        const contentType = response.headers.get("content-type") || "";
        const payload = contentType.includes("application/json") ? await response.json() : await response.text();

        if (!response.ok) {
            const serverMessage = typeof payload === "object"
                ? Array.isArray(payload?.message)
                    ? payload.message.join(", ")
                    : payload?.message
                : payload;
            throw new Error(serverMessage || `Request failed (${response.status})`);
        }

        return payload as T;
    };

    const loadContactLists = async (showLoading = false) => {
        if (!token) return;
        if (showLoading) setContactListLoading(true);
        try {
            const response = await apiRequest<{ items: ContactList[] }>("/whatsapp/contacts?page=1&limit=200");
            setContactLists(response.items || []);
        } catch (error) {
            console.error("Failed to load contact lists:", error);
        } finally {
            if (showLoading) setContactListLoading(false);
        }
    };

    const loadContactListContacts = async (contactListId: number, limit = 500) => {
        return apiRequest<{ items: ContactListContact[] }>(`/whatsapp/contacts/${contactListId}/contacts?page=1&limit=${limit}`);
    };

    const loadTemplates = async () => {
        const response = await apiRequest<{ items: Template[] }>("/whatsapp/templates?page=1&limit=200");
        setTemplates(response.items || []);
    };

    const loadCampaigns = async () => {
        const response = await apiRequest<{ items: Campaign[] }>("/whatsapp/campaigns?page=1&limit=200");
        setCampaigns(response.items || []);
    };

    const loadCampaignReport = async (campaignId: number) => {
        const response = await apiRequest<CampaignDetails>(`/whatsapp/campaigns/${campaignId}`);
        setCampaignReportCache((prev) => ({ ...prev, [campaignId]: response }));
        return response;
    };

    const loadStats = async () => {
        const response = await apiRequest<CampaignStats>("/whatsapp/campaigns/stats");
        setStats(response);
    };

    const loadMetaSettings = async () => {
        try {
            const response = await apiRequest<MetaConnectionStatus>("/whatsapp/settings");
            setMetaConnection(response);
            return response;
        } finally {
            setMetaStatusLoaded(true);
        }
    };

    const handleManualCheckStatus = async () => {
        setCheckingMetaStatus(true);
        try {
            const res = await apiRequest<MetaConnectionStatus>("/whatsapp/settings");
            setMetaConnection(res);
            if (res.phoneDetails?.canSendMessages) {
                message.success("Meta display name has been approved! WhatsApp messaging is now ready.");
                void loadAll();
            } else {
                message.info("Meta is still reviewing your display name. The system will continue checking automatically.");
            }
        } catch {
            message.error("Could not check Meta status. Please try again.");
        } finally {
            setCheckingMetaStatus(false);
        }
    };

    // ── Facebook JavaScript SDK for WhatsApp Embedded Signup ─────────────────
    useEffect(() => {
        if (typeof window === "undefined" || window.FB) return;

        window.fbAsyncInit = function () {
            window.FB.init({
                appId: process.env.NEXT_PUBLIC_META_APP_ID || "897802113101882",
                cookie: true,
                xfbml: true,
                version: META_GRAPH_API_VERSION,
            });
        };

        const existingScript = document.getElementById("facebook-jssdk");
        if (!existingScript) {
            const script = document.createElement("script");
            script.id = "facebook-jssdk";
            script.src = "https://connect.facebook.net/en_US/sdk.js";
            script.async = true;
            script.defer = true;
            document.body.appendChild(script);
        }
    }, []);

    const launchStandardFacebookOAuth = () => {
        const appId = process.env.NEXT_PUBLIC_META_APP_ID || "897802113101882";

        if (!window.FB) {
            message.error("Meta SDK is not loaded. Please check if your browser blocked scripts or adblockers.");
            return;
        }

        try {
            window.FB.init({
                appId,
                cookie: true,
                xfbml: true,
                version: META_GRAPH_API_VERSION,
            });
        } catch (e) {
            console.warn("FB re-init notice:", e);
        }

        setConnectingMeta(true);
        const safetyTimer = setTimeout(() => {
            setConnectingMeta(false);
        }, 180000);

        try {
            window.FB.login(
                (response: any) => {
                    void (async () => {
                        clearTimeout(safetyTimer);
                        const directAccessToken = response?.authResponse?.accessToken;
                        const code = response?.authResponse?.code;
                        const prefilledWaba = oauthWabaIdInput.replace(/[^0-9]/g, "") || undefined;

                        if (directAccessToken || code) {
                            try {
                                message.loading({
                                    content: "Authenticating with Meta & discovering WhatsApp Business Account...",
                                    key: "embedded-signup",
                                });
                                const linkedStatus = await apiRequest<MetaConnectionStatus>("/whatsapp/settings/embedded-signup", {
                                    method: "POST",
                                    body: JSON.stringify({
                                        accessToken: directAccessToken,
                                        code,
                                        wabaId: prefilledWaba,
                                    }),
                                });
                                setMetaConnection(linkedStatus);
                                if (linkedStatus.connected) {
                                    setManualConnectOpen(false);
                                    message.success({
                                        content: `WhatsApp account linked${linkedStatus.displayPhoneNumber ? ` (${linkedStatus.displayPhoneNumber})` : ""}!`,
                                        key: "embedded-signup",
                                    });
                                } else if (linkedStatus.wabaLinked) {
                                    setManualConnectOpen(false);
                                    message.warning({
                                        content: "WhatsApp Business Account linked! Please select or verify a phone number in the banner.",
                                        key: "embedded-signup",
                                        duration: 6,
                                    });
                                } else if (linkedStatus.hasAccessToken) {
                                    message.success({
                                        content: "Meta login authenticated! Enter or select your WhatsApp Business Account (WABA) ID below to complete linking.",
                                        key: "embedded-signup",
                                        duration: 6,
                                    });
                                }
                                await loadMetaSettings();
                                await loadAll();
                            } catch (err) {
                                message.error({
                                    content: parseErrorMessage(err) || "Failed to link WhatsApp account",
                                    key: "embedded-signup",
                                    duration: 8,
                                });
                            } finally {
                                setConnectingMeta(false);
                            }
                        } else {
                            setConnectingMeta(false);
                            if (response?.status !== "connected") {
                                message.warning("Facebook login popup was closed or not completed.");
                            }
                        }
                    })();
                },
                {
                    scope:
                        process.env.NEXT_PUBLIC_META_OAUTH_SCOPES ||
                        "whatsapp_business_management,whatsapp_business_messaging",
                    return_scopes: true,
                },
            );
        } catch (err) {
            clearTimeout(safetyTimer);
            setConnectingMeta(false);
            console.error("Error calling FB.login:", err);
            message.error("Failed to open Facebook login popup.");
        }
    };

    const launchWhatsAppSignup = (
        forcePopup?: boolean | React.MouseEvent<HTMLElement>,
        options?: { coexistence?: boolean },
    ) => {
        const isForcePopup = forcePopup === true;
        const isCoexistenceRequested = Boolean(options?.coexistence);
        if (!isForcePopup && !EMBEDDED_SIGNUP_ENABLED) {
            setManualConnectOpen(true);
            return;
        }

        const configId =
            (isCoexistenceRequested
                ? process.env.NEXT_PUBLIC_META_COEXISTENCE_CONFIG_ID || process.env.NEXT_PUBLIC_META_EMBEDDED_CONFIG_ID
                : process.env.NEXT_PUBLIC_META_EMBEDDED_CONFIG_ID) || "2298223317579621";
        const appId = process.env.NEXT_PUBLIC_META_APP_ID || "897802113101882";

        if (!window.FB) {
            message.error("Meta SDK is not loaded. Please check if your browser blocked scripts or adblockers.");
            return;
        }

        try {
            window.FB.init({
                appId,
                cookie: true,
                xfbml: true,
                version: META_GRAPH_API_VERSION,
            });
        } catch (e) {
            console.warn("FB re-init notice:", e);
        }

        setConnectingMeta(true);
        let capturedWabaId: string | undefined = oauthWabaIdInput.replace(/[^0-9]/g, "") || undefined;
        let capturedPhoneNumberId: string | undefined = undefined;
        let capturedBusinessId: string | undefined = undefined;
        let capturedOnboardingEvent: string | undefined = undefined;

        // Safety timeout so button never hangs indefinitely if popup is blocked
        const safetyTimer = setTimeout(() => {
            setConnectingMeta(false);
        }, 180000);

        const parseEmbeddedSignupMessage = (rawData: any): any => {
            if (!rawData) return null;
            if (typeof rawData === "object") return rawData;
            if (typeof rawData !== "string") return null;

            const trimmed = rawData.trim();
            if (trimmed.startsWith("{")) {
                try {
                    return JSON.parse(trimmed);
                } catch {
                    // fallthrough
                }
            }

            // Handle URL-encoded cross-domain messages from Facebook SDK
            try {
                const params = new URLSearchParams(trimmed);
                const embeddedJson = params.get("data") || params.get("params") || params.get("session_info");
                if (embeddedJson && embeddedJson.trim().startsWith("{")) {
                    return JSON.parse(embeddedJson);
                }
                const wabaParam = params.get("waba_id") || params.get("business_account_id");
                const phoneParam = params.get("phone_number_id");
                const bizParam = params.get("business_id");
                if (wabaParam || phoneParam || bizParam || params.get("type") === "WA_EMBEDDED_SIGNUP") {
                    return {
                        type: "WA_EMBEDDED_SIGNUP",
                        event: params.get("event") || "FINISH",
                        data: {
                            waba_id: wabaParam || undefined,
                            phone_number_id: phoneParam || undefined,
                            business_id: bizParam || undefined,
                        },
                    };
                }
            } catch {
                // Ignore
            }
            return null;
        };

        const sessionInfoListener = (event: MessageEvent) => {
            if (!isTrustedMetaOrigin(event.origin)) return;
            try {
                const data = parseEmbeddedSignupMessage(event.data);
                if (!data) return;
                console.log("WA_EMBEDDED_SIGNUP event:", data);

                const payload = data?.data || data?.session_info || data || {};
                const wabaCandidate =
                    payload.waba_id
                    || payload.wabaId
                    || (Array.isArray(payload.waba_ids) && payload.waba_ids[0])
                    || payload.business_account_id
                    || payload.whatsapp_business_account_id
                    || data?.waba_id;
                const phoneCandidate =
                    payload.phone_number_id
                    || payload.phoneNumberId
                    || (Array.isArray(payload.phone_number_ids) && payload.phone_number_ids[0])
                    || data?.phone_number_id;
                const businessCandidate =
                    payload.business_id
                    || payload.businessId
                    || data?.business_id;

                if (phoneCandidate) {
                    capturedPhoneNumberId = String(phoneCandidate);
                }
                if (wabaCandidate) {
                    capturedWabaId = String(wabaCandidate);
                }
                if (businessCandidate) {
                    capturedBusinessId = String(businessCandidate);
                }
                if (typeof data?.event === "string" && data.event.trim()) {
                    capturedOnboardingEvent = data.event.trim();
                }

                if (data?.type === "WA_EMBEDDED_SIGNUP" && data?.event === "CANCEL") {
                    clearTimeout(safetyTimer);
                    setConnectingMeta(false);
                    message.info("WhatsApp setup was cancelled.");
                }
            } catch {
                // Ignore non-JSON messages
            }
        };

        window.addEventListener("message", sessionInfoListener);

        try {
            window.FB.login(
                (response: any) => {
                    void (async () => {
                        clearTimeout(safetyTimer);
                        // Wait up to 1500ms for any in-flight postMessage from the closing Meta popup
                        for (let attempt = 0; attempt < 15; attempt++) {
                            if (capturedWabaId) break;
                            await new Promise((resolve) => setTimeout(resolve, 100));
                        }
                        window.removeEventListener("message", sessionInfoListener);
                        console.log("FB.login response:", response, {
                            capturedWabaId,
                            capturedPhoneNumberId,
                            capturedBusinessId,
                        });

                        const code = response?.authResponse?.code;
                        const directAccessToken = response?.authResponse?.accessToken;

                        if (code || directAccessToken) {
                            try {
                                const isCoexistence =
                                    isCoexistenceRequested
                                    || capturedOnboardingEvent === "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING";
                                message.loading({
                                    content: isCoexistence
                                        ? "Linking WhatsApp Business App in Coexistence mode..."
                                        : "Linking WhatsApp account with Nobstacle...",
                                    key: "embedded-signup",
                                });
                                const linkedStatus = await apiRequest<MetaConnectionStatus>("/whatsapp/settings/embedded-signup", {
                                    method: "POST",
                                    body: JSON.stringify({
                                        code,
                                        accessToken: directAccessToken,
                                        wabaId: capturedWabaId,
                                        phoneNumberId: capturedPhoneNumberId,
                                        businessId: capturedBusinessId,
                                        isCoexistence,
                                        onboardingEvent: capturedOnboardingEvent,
                                    }),
                                });
                                setMetaConnection(linkedStatus);
                                if (linkedStatus.connected) {
                                    setManualConnectOpen(false);
                                    message.success({
                                        content: isCoexistence
                                            ? "WhatsApp Business App linked in Coexistence mode! Mobile app and dashboard inbox will stay synced."
                                            : "WhatsApp account linked successfully!",
                                        key: "embedded-signup",
                                    });
                                } else if (linkedStatus.wabaLinked) {
                                    setManualConnectOpen(false);
                                    message.warning({
                                        content: "WhatsApp Business Account linked! No phone number was found on the account yet—please add or select a phone number.",
                                        key: "embedded-signup",
                                        duration: 6,
                                    });
                                } else if (linkedStatus.hasAccessToken) {
                                    message.warning({
                                        content: "Meta token connected! Please confirm your WhatsApp Business Account ID below to finish linking.",
                                        key: "embedded-signup",
                                        duration: 6,
                                    });
                                } else {
                                    message.success({ content: "WhatsApp account linked!", key: "embedded-signup" });
                                }
                                await loadMetaSettings();
                                await loadAll();
                            } catch (err) {
                                message.error({ content: parseErrorMessage(err) || "Failed to link WhatsApp account", key: "embedded-signup" });
                            } finally {
                                setConnectingMeta(false);
                            }
                        } else {
                            setConnectingMeta(false);
                            if (response?.status !== "connected") {
                                message.warning("Meta popup was closed or not completed.");
                            }
                        }
                    })();
                },
                {
                    config_id: configId,
                    response_type: "code",
                    override_default_response_type: true,
                    extras: {
                        setup: {},
                        ...(isCoexistenceRequested ? { featureType: "whatsapp_business_app_onboarding" } : {}),
                        sessionInfoVersion: "3",
                    },
                }
            );
        } catch (err) {
            clearTimeout(safetyTimer);
            setConnectingMeta(false);
            console.error("Error calling FB.login:", err);
            message.error("Failed to open Facebook login popup.");
        }
    };

    const handleManualConnect = async (values: ManualConnectFormValues) => {
        setManualConnectSubmitting(true);
        try {
            message.loading({ content: "Verifying WhatsApp account with Meta...", key: "manual-connect" });
            const trimmedToken = values.accessToken?.trim() || undefined;
            const updated = await apiRequest<MetaConnectionStatus>("/whatsapp/settings/connect", {
                method: "POST",
                body: JSON.stringify({
                    businessAccountId: values.businessAccountId.replace(/[^0-9]/g, ""),
                    phoneNumberId: values.phoneNumberId?.replace(/[^0-9]/g, "") || undefined,
                    accessToken: trimmedToken,
                }),
            });
            setMetaConnection(updated);
            setManualConnectOpen(false);
            manualConnectForm.resetFields();
            if (updated.wabaAccessible === false && updated.wabaAccessWarning) {
                message.warning({
                    content: updated.wabaAccessWarning,
                    key: "manual-connect",
                    duration: 10,
                });
            } else {
                message.success({
                    content: updated.connected
                        ? `WhatsApp connected${updated.displayPhoneNumber ? ` (${updated.displayPhoneNumber})` : ""}!`
                        : "WhatsApp Business Account linked.",
                    key: "manual-connect",
                });
            }
            await loadAll();
        } catch (err) {
            message.error({
                content: parseErrorMessage(err) || "Could not connect WhatsApp. Please check the details and try again.",
                key: "manual-connect",
                duration: 10,
            });
        } finally {
            setManualConnectSubmitting(false);
        }
    };

    const openUpdateConnectionModal = (preferredMode?: "partner" | "oauth" | "token") => {
        if (preferredMode) {
            setConnectMode(preferredMode);
        }
        manualConnectForm.setFieldsValue({
            businessAccountId: metaConnection.businessAccountId || "",
            phoneNumberId: metaConnection.phoneNumberId || "",
            accessToken: "",
        });
        setManualConnectOpen(true);
    };

    const handleSelectWaba = async (wabaIdInput?: string) => {
        const rawWaba = (wabaIdInput ?? manualWabaIdInput).trim();
        const wabaId = rawWaba.replace(/[^0-9]/g, "");
        if (!wabaId) {
            message.error("Please enter your numeric WhatsApp Business Account (WABA) ID");
            return;
        }
        setLinkingManualWaba(true);
        try {
            message.loading({ content: "Linking WhatsApp Business Account...", key: "select-waba" });
            const updated = await apiRequest<MetaConnectionStatus>("/whatsapp/settings/select-waba", {
                method: "POST",
                body: JSON.stringify({ wabaId }),
            });
            setMetaConnection(updated);
            setManualWabaIdInput("");
            message.success({
                content: updated.connected
                    ? "WhatsApp Business Account and phone number linked!"
                    : "WhatsApp Business Account linked!",
                key: "select-waba",
            });
            await loadAll();
        } catch (err) {
            message.error({ content: parseErrorMessage(err) || "Could not link WABA ID", key: "select-waba" });
        } finally {
            setLinkingManualWaba(false);
        }
    };

    const handleSelectPhoneNumber = async (phoneNumberId: string) => {
        if (!phoneNumberId || phoneNumberId === metaConnection.phoneNumberId) return;
        setSelectingPhoneNumber(true);
        try {
            message.loading({ content: "Switching active WhatsApp phone number...", key: "select-wa-phone" });
            const updated = await apiRequest<MetaConnectionStatus>("/whatsapp/settings/select-phone-number", {
                method: "POST",
                body: JSON.stringify({ phoneNumberId }),
            });
            setMetaConnection(updated);
            message.success({
                content: `Active WhatsApp phone number set to ${updated.phoneDetails?.displayPhoneNumber || phoneNumberId}`,
                key: "select-wa-phone",
            });
            await loadAll();
        } catch (err) {
            message.error({ content: parseErrorMessage(err) || "Failed to switch phone number", key: "select-wa-phone" });
        } finally {
            setSelectingPhoneNumber(false);
        }
    };

    const handleDisconnectMeta = async () => {
        try {
            message.loading({ content: "Disconnecting WhatsApp...", key: "disconnect-wa" });
            await apiRequest("/whatsapp/settings/disconnect", {
                method: "DELETE",
            });
            message.success({ content: "WhatsApp disconnected successfully", key: "disconnect-wa" });
            setTemplates([]);
            setCampaigns([]);
            setStats(defaultCampaignStats);
            setUnresolvedCount(0);
            await loadMetaSettings();
            await loadAll();
        } catch (err) {
            message.error({ content: parseErrorMessage(err) || "Failed to disconnect WhatsApp", key: "disconnect-wa" });
        }
    };

    const loadAll = async () => {
        if (!token) return;
        setLoading(true);
        try {
            const metaRes = await loadMetaSettings();
            if (metaRes?.connected) {
                const results = await Promise.allSettled([
                    loadContactLists(),
                    loadTemplates(),
                    loadCampaigns(),
                    loadStats(),
                ]);
                results.forEach((res, idx) => {
                    if (res.status === "rejected") {
                        console.warn(`WhatsApp data section ${idx} failed to load:`, res.reason);
                    }
                });
            } else {
                await loadContactLists();
                setTemplates([]);
                setCampaigns([]);
                setStats(defaultCampaignStats);
                setUnresolvedCount(0);
            }
        } catch (error) {
            message.error(parseErrorMessage(error));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (sessionStatus === "unauthenticated") {
            setMetaStatusLoaded(true);
            return;
        }
        if (token) {
            void loadAll();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [token, sessionStatus]);

    const editingContactListIdRef = useRef<number | null>(editingContactListId);
    useEffect(() => {
        editingContactListIdRef.current = editingContactListId;
    }, [editingContactListId]);

    // Automatically refresh contact lists when navigating to the Contact Lists tab
    useEffect(() => {
        if (!token) return;
        if (activeTab === "contacts") {
            void loadContactLists();
        }
    }, [activeTab, token]);

    // Dynamic auto-sync across tabs/windows, SPA navigation, and modal updates
    useEffect(() => {
        if (!token) return;

        const refreshContactsAndModal = (payload?: WhatsappContactUpdatePayload) => {
            void loadContactLists();
            const currentEditingId = editingContactListIdRef.current;
            if (currentEditingId) {
                loadContactListContacts(currentEditingId, 500)
                    .then((res) => {
                        const baseRows = res.items?.length ? res.items : [];
                        const variableKeys = getContactVariableKeys(baseRows);
                        setContactEditVariableKeys(variableKeys);
                        setContactEditRows(
                            baseRows.length
                                ? prepareContactRowsForEdit(baseRows, variableKeys)
                                : [createEmptyContactRow(variableKeys)]
                        );
                    })
                    .catch((err) => {
                        console.error("Failed to refresh editing contact list modal:", err);
                    });
            }
        };

        // 1. Cross-tab instant communication via BroadcastChannel
        let channel: BroadcastChannel | null = null;
        if (typeof window !== "undefined" && "BroadcastChannel" in window) {
            try {
                channel = new BroadcastChannel(WHATSAPP_CONTACTS_SYNC_CHANNEL);
                channel.onmessage = (event) => {
                    refreshContactsAndModal(event.data);
                };
            } catch {
                // Ignore channel creation failure
            }
        }

        // 2. Cross-tab fallback via localStorage storage event
        const handleStorage = (event: StorageEvent) => {
            if (event.key === WHATSAPP_CONTACTS_STORAGE_KEY && event.newValue) {
                try {
                    const parsed = JSON.parse(event.newValue);
                    refreshContactsAndModal(parsed);
                } catch {
                    refreshContactsAndModal();
                }
            }
        };
        window.addEventListener("storage", handleStorage);

        // 3. Same-tab CustomEvent
        const handleCustomEvent = (event: Event) => {
            const detail = (event as CustomEvent<WhatsappContactUpdatePayload>).detail;
            refreshContactsAndModal(detail);
        };
        window.addEventListener(WHATSAPP_CONTACTS_EVENT_NAME, handleCustomEvent);

        // 4. Focus & visibility change (auto-refresh when user clicks back into this tab/window)
        const handleVisibilityChange = () => {
            if (document.visibilityState === "visible") {
                void loadContactLists();
            }
        };
        document.addEventListener("visibilitychange", handleVisibilityChange);
        window.addEventListener("focus", handleVisibilityChange);

        return () => {
            if (channel) {
                try {
                    channel.close();
                } catch {}
            }
            window.removeEventListener("storage", handleStorage);
            window.removeEventListener(WHATSAPP_CONTACTS_EVENT_NAME, handleCustomEvent);
            document.removeEventListener("visibilitychange", handleVisibilityChange);
            window.removeEventListener("focus", handleVisibilityChange);
        };
    }, [token]);

    useEffect(() => {
        if (!token || !hasPendingSubmittedTemplates) return;

        const interval = window.setInterval(() => {
            loadTemplates().catch((error) => {
                console.error("Template status polling failed:", error);
            });
        }, 30000);

        return () => window.clearInterval(interval);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [token, hasPendingSubmittedTemplates]);

    useEffect(() => {
        if (!token || !isDisplayNamePending) return;

        const interval = window.setInterval(() => {
            loadMetaSettings()
                .then((res) => {
                    if (res?.phoneDetails?.canSendMessages) {
                        message.success("Meta display name has been approved! WhatsApp messaging is ready.");
                        void loadAll();
                    }
                })
                .catch((error) => {
                    console.error("Meta status polling failed:", error);
                });
        }, 30000);

        return () => window.clearInterval(interval);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [token, isDisplayNamePending]);

    useEffect(() => {
        if (!token || !API_URL || !metaConnected) {
            if (!metaConnected) {
                setUnresolvedCount(0);
            }
            return;
        }

        const fetchInboxStats = async () => {
            try {
                const res = await fetch(`${API_URL}/whatsapp/inbox/stats`, {
                    headers: { Authorization: `Bearer ${token}` },
                });
                if (res.ok) {
                    const data = await res.json();
                    if (typeof data.unresolvedCount === "number") {
                        setUnresolvedCount(data.unresolvedCount);
                    }
                }
            } catch {
                // silent
            }
        };

        fetchInboxStats();
        const interval = window.setInterval(fetchInboxStats, 10000);

        const handleCountEvent = (e: any) => {
            if (typeof e.detail?.count === "number") {
                setUnresolvedCount(e.detail.count);
            }
        };

        window.addEventListener("whatsapp_unresolved_count_updated", handleCountEvent);

        return () => {
            window.clearInterval(interval);
            window.removeEventListener("whatsapp_unresolved_count_updated", handleCountEvent);
        };
    }, [token, metaConnected]);

    useEffect(() => {
        if (!token || !hasActiveCampaigns) return;

        const interval = window.setInterval(() => {
            Promise.all([loadCampaigns(), loadStats()]).catch((error) => {
                console.error("Campaign status polling failed:", error);
            });
        }, CAMPAIGN_POLL_INTERVAL_MS);

        return () => window.clearInterval(interval);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [token, hasActiveCampaigns]);

    useEffect(() => {
        if (!token || !campaignReportModal || !selectedCampaignReport) return;

        const shouldPollReport = ["draft", "sending", "scheduled"].includes(selectedCampaignReport.status)
            || (selectedCampaignReport.stats.delivered + selectedCampaignReport.stats.failed < selectedCampaignReport.stats.sent);

        if (!shouldPollReport) return;

        const campaignId = selectedCampaignReport.id;
        const interval = window.setInterval(() => {
            Promise.all([
                loadCampaignReport(campaignId),
                loadCampaigns(),
                loadStats(),
            ])
                .then(([report]) => {
                    setSelectedCampaignReport(report);
                })
                .catch((error) => {
                    console.error("Campaign report polling failed:", error);
                });
        }, CAMPAIGN_POLL_INTERVAL_MS);

        return () => window.clearInterval(interval);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [token, campaignReportModal, selectedCampaignReport?.id, selectedCampaignReport?.status, selectedCampaignReport?.stats.sent, selectedCampaignReport?.stats.delivered, selectedCampaignReport?.stats.failed]);

    useEffect(() => {
        if (!newTemplate.mediaFile) {
            setTemplateMediaPreviewUrl(editingTemplate?.mediaUrl || undefined);
            return;
        }

        const previewUrl = URL.createObjectURL(newTemplate.mediaFile);
        setTemplateMediaPreviewUrl(previewUrl);

        return () => {
            URL.revokeObjectURL(previewUrl);
        };
    }, [newTemplate.mediaFile, editingTemplate?.mediaUrl]);

    useEffect(() => {
        const nextPreviewUrls = Object.fromEntries(
            newTemplate.carouselItems
                .filter((item) => item.file)
                .map((item) => [item.id, URL.createObjectURL(item.file as File)]),
        ) as Record<string, string>;

        setCarouselMediaPreviewUrls(nextPreviewUrls);

        return () => {
            Object.values(nextPreviewUrls).forEach((url) => {
                URL.revokeObjectURL(url);
            });
        };
    }, [newTemplate.carouselItems]);

    const createContactList = async () => {
        try {
            if (!contactForm.name.trim()) {
                message.error("List name is required");
                return;
            }

            const tags = contactForm.tags
                .split(",")
                .map((t) => t.trim())
                .filter(Boolean);

            if (contactSource === "csv") {

                if (!csvFile) {
                    message.error("Please select a contact file");
                    return;
                }

                const created = await apiRequest<ContactList>("/whatsapp/contacts", {
                    method: "POST",
                    body: JSON.stringify({
                        name: contactForm.name.trim(),
                        source: "csv",
                        tags,
                    }),
                });

                const formData = new FormData();
                formData.append("file", csvFile);

                const result = await apiRequest<ContactImportResult>(`/whatsapp/contacts/${created.id}/import-csv`, {
                    method: "POST",
                    body: formData,
                });

                const detectedSummary = result.detectedColumns?.phone
                    ? ` (Detected phone column: ${result.detectedColumns.phone})`
                    : "";
                message.success(`Contact list created. Imported ${result.imported} contact${result.imported === 1 ? "" : "s"}${detectedSummary}.`);

                if (result.errors.length || result.skipped) {
                    Modal.info({
                        title: "Import completed with notes",
                        width: 560,
                        content: (
                            <div className="space-y-2">
                                <p className="mb-0">
                                    Imported {result.imported}, skipped {result.skipped}, issues {result.errors.length}.
                                </p>
                                {result.errors.length ? (
                                    <div className="max-h-56 overflow-auto rounded-lg border border-gray-200 bg-gray-50 p-3 text-xs text-gray-700">
                                        {result.errors.slice(0, 10).map((item, index) => (
                                            <div key={`${item}-${index}`}>{item}</div>
                                        ))}
                                        {result.errors.length > 10 && (
                                            <div className="mt-2 text-gray-500">
                                                {result.errors.length - 10} more issue(s) not shown.
                                            </div>
                                        )}
                                    </div>
                                ) : null}
                            </div>
                        ),
                    });
                }
            }

            if (contactSource === "form") {
                if (!contactForm.formId.trim()) {
                    message.error("Form ID is required for form import");
                    return;
                }

                await apiRequest<ContactList>("/whatsapp/contacts", {
                    method: "POST",
                    body: JSON.stringify({
                        name: contactForm.name.trim(),
                        source: "form",
                        formId: contactForm.formId.trim(),
                        tags,
                    }),
                });

                message.success("Contact list exported from form");
            }

            setContactModal(false);
            setContactSource(null);
            setContactForm({ name: "", tags: "", formId: "" });
            setCsvFile(null);
            await loadContactLists();
        } catch (error) {
            message.error(parseErrorMessage(error));
        }
    };

    const deleteContactList = async (id: number) => {
        try {
            await apiRequest(`/whatsapp/contacts/${id}`, { method: "DELETE" });
            message.success("Contact list deleted");
            await loadContactLists();
        } catch (error) {
            message.error(parseErrorMessage(error));
        }
    };

    const downloadContactList = async (record: ContactList) => {
        try {
            if (!API_URL) throw new Error("NEXT_PUBLIC_API_URL (or NEXT_PUBLIC_BACKEND_URL) is not configured");
            if (!token) throw new Error("Authentication token missing");

            setContactDownloadLoadingId(record.id);

            const response = await fetch(`${API_URL}/whatsapp/contacts/${record.id}/export`, {
                headers: {
                    Authorization: `Bearer ${token}`,
                },
            });

            if (!response.ok) {
                const contentType = response.headers.get("content-type") || "";
                const payload = contentType.includes("application/json") ? await response.json() : await response.text();
                const serverMessage = typeof payload === "object"
                    ? Array.isArray(payload?.message)
                        ? payload.message.join(", ")
                        : payload?.message
                    : payload;
                throw new Error(serverMessage || `Request failed (${response.status})`);
            }

            const blob = await response.blob();
            const downloadUrl = window.URL.createObjectURL(blob);
            const link = document.createElement("a");
            const fallbackFilename = `${sanitizeDownloadFilename(record.name)}-contacts.csv`;

            link.href = downloadUrl;
            link.download = getDownloadFilename(response.headers.get("content-disposition"), fallbackFilename);
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(downloadUrl);
        } catch (error) {
            message.error(parseErrorMessage(error));
        } finally {
            setContactDownloadLoadingId(null);
        }
    };

    const openEditContactList = async (record: ContactList) => {
        try {
            setContactEditLoading(true);
            setEditingContactListId(record.id);
            setContactForm({
                name: record.name,
                tags: (record.tags || []).join(", "),
                formId: "",
            });

            const response = await loadContactListContacts(record.id, Math.max(record.count || 0, 200));
            const baseRows = response.items?.length ? response.items : [];
            const variableKeys = getContactVariableKeys(baseRows);

            setContactEditVariableKeys(variableKeys);
            setContactEditRows(
                baseRows.length
                    ? prepareContactRowsForEdit(baseRows, variableKeys)
                    : [createEmptyContactRow(variableKeys)],
            );
            setExpandedContactEditCards(
                baseRows.length ? [0] : [0],
            );
            setContactEditModal(true);
        } catch (error) {
            message.error(parseErrorMessage(error));
        } finally {
            setContactEditLoading(false);
        }
    };

    const updateContactEditRow = (index: number, patch: Partial<ContactListContact>) => {
        setContactEditRows((prev) => prev.map((row, rowIndex) => (
            rowIndex === index ? { ...row, ...patch } : row
        )));
    };

    const updateContactEditVariable = (index: number, key: string, value: string) => {
        setContactEditRows((prev) => prev.map((row, rowIndex) => (
            rowIndex === index
                ? {
                    ...row,
                    variables: {
                        ...(row.variables || {}),
                        [key]: value,
                    },
                }
                : row
        )));
    };

    const addContactEditRow = () => {
        setContactEditRows((prev) => {
            const nextRows = [...prev, createEmptyContactRow(contactEditVariableKeys)];
            setExpandedContactEditCards((expanded) => (
                expanded.includes(nextRows.length - 1) ? expanded : [...expanded, nextRows.length - 1]
            ));
            return nextRows;
        });
    };

    const removeContactEditRow = (index: number) => {
        setContactEditRows((prev) => (
            prev.length === 1 ? prev : prev.filter((_, rowIndex) => rowIndex !== index)
        ));
        setExpandedContactEditCards((prev) => prev
            .filter((item) => item !== index)
            .map((item) => (item > index ? item - 1 : item)));
    };

    const toggleContactEditCard = (index: number) => {
        setExpandedContactEditCards((prev) => (
            prev.includes(index)
                ? prev.filter((item) => item !== index)
                : [...prev, index]
        ));
    };

    const closeContactEditModal = () => {
        setContactEditModal(false);
        setEditingContactListId(null);
        setContactEditRows([]);
        setContactEditVariableKeys([]);
        setExpandedContactEditCards([]);
        setContactForm({ name: "", tags: "", formId: "" });
    };

    const saveEditedContactList = async () => {
        if (!editingContactListId) return;

        try {
            setContactEditLoading(true);
            const name = contactForm.name.trim();
            if (!name) {
                message.error("List name is required");
                return;
            }

            const contacts = contactEditRows
                .map((row) => {
                    const variables = contactEditVariableKeys.reduce<Record<string, string>>((acc, key) => {
                        const value = String(row.variables?.[key] ?? "").trim();
                        if (value) {
                            acc[key] = value;
                        }
                        return acc;
                    }, {});

                    return {
                        name: row.name.trim(),
                        phone: row.phone.trim(),
                        email: row.email?.trim() || undefined,
                        variables: Object.keys(variables).length ? variables : undefined,
                    };
                })
                .filter((row) => row.name || row.phone || row.email || Object.keys(row.variables || {}).length);

            if (!contacts.length) {
                message.error("At least one contact is required");
                return;
            }

            if (contacts.some((row) => !row.phone)) {
                message.error("Each contact needs a phone number");
                return;
            }

            const tags = contactForm.tags
                .split(",")
                .map((tag) => tag.trim())
                .filter(Boolean);

            await apiRequest(`/whatsapp/contacts/${editingContactListId}`, {
                method: "PUT",
                body: JSON.stringify({
                    name,
                    tags,
                    contacts,
                }),
            });

            message.success("Contact list updated");
            closeContactEditModal();
            await loadContactLists();
        } catch (error) {
            message.error(parseErrorMessage(error));
        } finally {
            setContactEditLoading(false);
        }
    };

    const isTemplateEditable = (template: Template): boolean => {
        if (template.metaSubmissionStatus === "submitted" && template.status === "pending") {
            return false;
        }
        return true;
    };

    const resetTemplateContentCaret = () => {
        templateContentCaretRef.current = { start: 0, end: 0, placed: false };
        pendingTemplateCaretRef.current = null;
    };

    const closeTemplateModal = () => {
        setTemplateModal(false);
        setEditingTemplate(null);
        setNewTemplate(createEmptyTemplateState());
        setTemplateMediaPreviewUrl(undefined);
        setCarouselMediaPreviewUrls({});
        resetTemplateContentCaret();
    };

    const openEditTemplate = (record: Template) => {
        resetTemplateContentCaret();
        setEditingTemplate(record);

        const buttonDrafts: TemplateButtonDraft[] = (record.buttons || []).map((btn) => ({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            type: btn.type,
            urlType: btn.urlType || "static",
            text: btn.text || "",
            url: btn.url || "",
            urlSuffix: btn.urlSuffix || "",
            phoneNumber: btn.phoneNumber || "",
            offerCode: btn.offerCode || "",
        }));

        const initialCarouselMediaUrls: Record<string, string> = {};
        const carouselDraftItems: CarouselDraftItem[] = record.type === "carousel" && record.carouselItems?.length
            ? record.carouselItems.map((item) => {
                const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
                if (item.mediaUrl) {
                    initialCarouselMediaUrls[id] = item.mediaUrl;
                }
                return {
                    id,
                    text: item.text || "",
                    file: null,
                    mediaUrl: item.mediaUrl,
                    buttons: (item.buttons || []).map((btn) => ({
                        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                        type: btn.type,
                        urlType: btn.urlType || "static",
                        text: btn.text || "",
                        url: btn.url || "",
                        urlSuffix: btn.urlSuffix || "",
                        phoneNumber: btn.phoneNumber || "",
                        offerCode: btn.offerCode || "",
                    })),
                };
            })
            : [createCarouselDraftItem(), createCarouselDraftItem()];

        setCarouselMediaPreviewUrls(initialCarouselMediaUrls);
        setNewTemplate({
            name: record.name,
            category: record.category,
            type: record.type,
            content: record.content || "",
            headerText: record.headerText || "",
            headerType: (record.headerType as any) || (record.type === "image" || record.type === "video" ? record.type : record.headerText ? "text" : "none"),
            footerText: record.footerText || "",
            mediaFile: null,
            carouselItems: carouselDraftItems,
            buttons: buttonDrafts,
        });

        setTemplateMediaPreviewUrl(record.mediaUrl || undefined);
        setTemplateModal(true);
    };

    const createTemplate = async () => {
        try {
            setSubmittingTemplate(true);
            if (!newTemplate.name.trim()) {
                message.error("Template name is required");
                return;
            }

            if (newTemplate.type !== "carousel" && !newTemplate.content.trim()) {
                message.error("Template content is required");
                return;
            }

            if (hasTrailingVariable) {
                message.error("Variables cannot be at the end of the message text. Meta requires static text after the last variable (for example, 'Choose the best promo for you, {{name}}! Book now to save.').");
                return;
            }

            if (newTemplate.category === "authentication" && extractTemplateVariableTokens(newTemplate.content).length) {
                message.error("Authentication templates cannot include variables like {{name}}. Use Utility or Marketing instead.");
                return;
            }

            const bodyVariableError = getTemplateVariableValidationError(
                newTemplate.content,
                dynamicUrlSuffixes,
                { allowBodyVariables: newTemplate.category !== "authentication" },
            );
            if (bodyVariableError) {
                message.error(bodyVariableError);
                return;
            }

            if (newTemplate.type === "carousel") {
                const cardWithVariables = newTemplate.carouselItems.find((item) => extractRawTemplatePlaceholders(item.text).length);
                if (cardWithVariables) {
                    message.error("Carousel card text must be static. Put variables like {{name}} in the intro text only.");
                    return;
                }

                if (newTemplate.carouselItems.length < CAROUSEL_MIN_CARDS) {
                    message.error(`Carousel templates need at least ${CAROUSEL_MIN_CARDS} cards`);
                    return;
                }

                if (newTemplate.carouselItems.length > CAROUSEL_MAX_CARDS) {
                    message.error(`Carousel templates can have at most ${CAROUSEL_MAX_CARDS} cards`);
                    return;
                }
            }

            if ((newTemplate.type === "image" || newTemplate.type === "video") && !newTemplate.mediaFile && !editingTemplate?.mediaUrl) {
                message.error(`Please upload a ${newTemplate.type} file`);
                return;
            }

            if (newTemplate.mediaFile && (newTemplate.type === "image" || newTemplate.type === "video")) {
                const mediaError = getTemplateMediaValidationError(newTemplate.mediaFile, newTemplate.type);
                if (mediaError) {
                    message.error(mediaError);
                    return;
                }
            }

            if (newTemplate.type === "carousel") {
                const invalidCard = newTemplate.carouselItems.find((item) => !item.text.trim() || (!item.file && !item.mediaUrl));
                if (invalidCard) {
                    message.error("Each carousel card needs both text and a file/image");
                    return;
                }

                const invalidMediaCard = newTemplate.carouselItems.find((item) => (
                    item.file ? getTemplateMediaValidationError(item.file, "carousel") : null
                ));
                if (invalidMediaCard?.file) {
                    message.error(getTemplateMediaValidationError(invalidMediaCard.file, "carousel"));
                    return;
                }

                const cardMissingButtons = newTemplate.carouselItems.find((item) => !(item.buttons || []).length);
                if (cardMissingButtons) {
                    message.error("Each carousel card needs at least one button. Meta rejects cards without buttons.");
                    return;
                }

                const cardWithTooManyButtons = newTemplate.carouselItems.find((item) => (item.buttons || []).length > CAROUSEL_MAX_BUTTONS);
                if (cardWithTooManyButtons) {
                    message.error(`Each carousel card can have at most ${CAROUSEL_MAX_BUTTONS} buttons`);
                    return;
                }

                const cardWithCopyCode = newTemplate.carouselItems.find((item) => (
                    (item.buttons || []).some((button) => button.type === "copy_code")
                ));
                if (cardWithCopyCode) {
                    message.error("Carousel cards cannot use copy code buttons. Use a website or phone button.");
                    return;
                }

                const expectedButtonSignature = getCarouselButtonSignature(newTemplate.carouselItems[0].buttons || []);
                const mismatchedCard = newTemplate.carouselItems.find((item) => (
                    getCarouselButtonSignature(item.buttons || []) !== expectedButtonSignature
                ));
                if (mismatchedCard) {
                    message.error("Every carousel card must use the same button types in the same order");
                    return;
                }
            }

            if (newTemplate.buttons.length > 3) {
                message.error("You can add up to 3 call-to-action buttons");
                return;
            }

            const phoneButtons = newTemplate.buttons.filter((button) => button.type === "phone_number");
            const urlButtons = newTemplate.buttons.filter((button) => button.type === "url");
            const copyCodeButtons = newTemplate.buttons.filter((button) => button.type === "copy_code");

            if (phoneButtons.length > 1) {
                message.error("Only one phone number CTA button is allowed");
                return;
            }

            if (urlButtons.length > 2) {
                message.error("Only two website CTA buttons are allowed");
                return;
            }

            if (copyCodeButtons.length > 1) {
                message.error("Only one copy code CTA button is allowed");
                return;
            }

            if (copyCodeButtons.length > 0 && newTemplate.category !== "marketing") {
                message.error("Copy offer code CTA buttons are only supported for marketing templates");
                return;
            }

            if (newTemplate.type === "carousel" && newTemplate.buttons.length > 0) {
                message.error("Add buttons on each carousel card instead of template-level CTA buttons");
                return;
            }

            const invalidCopyCodeButton = copyCodeButtons.find((button) => getCopyCodeValidationError(button.offerCode));
            if (invalidCopyCodeButton) {
                message.error(getCopyCodeValidationError(invalidCopyCodeButton.offerCode) || "Copy offer code is invalid");
                return;
            }

            const invalidButton = newTemplate.buttons.find((button) => {
                if (button.type === "phone_number") {
                    return !button.text?.trim() || !button.phoneNumber?.trim();
                }

                if (button.type === "copy_code") {
                    return false;
                }

                return !button.text?.trim()
                    || !button.url?.trim()
                    || (button.urlType === "dynamic" && !button.urlSuffix?.trim());
            });

            if (invalidButton) {
                message.error("Please complete all CTA button fields before submitting");
                return;
            }

            if (newTemplate.type === "carousel") {
                const invalidCarouselButton = newTemplate.carouselItems
                    .flatMap((item) => item.buttons || [])
                    .find((button) => {
                        if (button.type === "phone_number") {
                            return !button.text?.trim() || !button.phoneNumber?.trim();
                        }

                        return !button.text?.trim()
                            || !button.url?.trim()
                            || (button.urlType === "dynamic" && !button.urlSuffix?.trim());
                    });

                if (invalidCarouselButton) {
                    message.error("Please complete all carousel card button fields before submitting");
                    return;
                }
            }

            const formData = new FormData();
            if (!editingTemplate) {
                formData.append("name", newTemplate.name.trim());
                formData.append("type", newTemplate.type);
            }
            formData.append("category", newTemplate.category);
            formData.append("content", newTemplate.content.trim());

            if (newTemplate.type === "text" && newTemplate.headerText?.trim()) {
                formData.append("headerText", newTemplate.headerText.trim());
                formData.append("headerType", "text");
            }

            if (newTemplate.type !== "carousel" && newTemplate.footerText?.trim()) {
                formData.append("footerText", newTemplate.footerText.trim());
            }

            if (newTemplate.buttons.length > 0) {
                formData.append(
                    "buttons",
                    JSON.stringify(
                        newTemplate.buttons.map(serializeTemplateButton),
                    ),
                );
            }

            if (newTemplate.type === "image" || newTemplate.type === "video") {
                if (newTemplate.mediaFile) {
                    formData.append("files", newTemplate.mediaFile);
                }
            }

            if (newTemplate.type === "carousel") {
                let fileIdx = 0;
                formData.append(
                    "carouselItems",
                    JSON.stringify(
                        newTemplate.carouselItems.map((item) => {
                            const hasNewFile = Boolean(item.file);
                            return {
                                mediaUrl: item.mediaUrl,
                                fileIndex: hasNewFile ? fileIdx++ : undefined,
                                text: item.text.trim(),
                                buttons: (item.buttons || []).map(serializeTemplateButton),
                            };
                        }),
                    ),
                );

                newTemplate.carouselItems.forEach((item) => {
                    if (item.file) {
                        formData.append("files", item.file);
                    }
                });
            }

            const savedTemplate = editingTemplate
                ? await apiRequest<Template>(`/whatsapp/templates/${editingTemplate.id}`, {
                    method: "PUT",
                    body: formData,
                })
                : await apiRequest<Template>("/whatsapp/templates", {
                    method: "POST",
                    body: formData,
                });

            if (savedTemplate.metaSubmissionStatus === "submitted") {
                message.success(
                    editingTemplate
                        ? "Template was updated and resubmitted to Meta for approval"
                        : "Template was created and submitted to Meta for approval"
                );
            } else if (savedTemplate.metaSubmissionError) {
                message.warning(savedTemplate.metaSubmissionError);
            } else {
                message.warning(
                    editingTemplate
                        ? "Template was updated locally only. Meta update did not complete."
                        : "Template was saved locally only. Meta submission did not complete."
                );
            }
            closeTemplateModal();
            await loadTemplates();
        } catch (error) {
            message.error(parseErrorMessage(error));
        } finally {
            setSubmittingTemplate(false);
        }
    };

    const deleteTemplate = async (id: number) => {
        try {
            await apiRequest(`/whatsapp/templates/${id}`, { method: "DELETE" });
            message.success("Template deleted");
            await loadTemplates();
        } catch (error) {
            message.error(parseErrorMessage(error));
        }
    };

    const launchCampaign = async () => {
        try {
            if (!metaConnected) {
                message.error("WhatsApp Meta is not assigned for this company. Ask your Super Admin to assign it.");
                return;
            }

            if (!(campaignForm.contactListIds || []).length || !campaignForm.templateId) {
                message.error("Please select at least one contact list and a template");
                return;
            }

            const payload: Record<string, string | number | number[]> = {
                name: (campaignForm.name || "New Campaign").trim(),
                templateId: campaignForm.templateId,
                contactListIds: campaignForm.contactListIds || [],
            };

            if (campaignForm.sendType === "schedule") {
                if (!campaignForm.scheduledAt) {
                    message.error("Please choose scheduled date/time");
                    return;
                }
                payload.scheduledAt = campaignForm.scheduledAt.toISOString();
            }

            await apiRequest<Campaign>("/whatsapp/campaigns", {
                method: "POST",
                body: JSON.stringify(payload),
            });

            message.success("Campaign created successfully");
            setCampaignModal(false);
            setCampaignStep(0);
            setCampaignForm({ sendType: "now" });
            await Promise.all([loadCampaigns(), loadStats()]);
        } catch (error) {
            message.error(parseErrorMessage(error));
        }
    };

    const deleteCampaign = async (id: number) => {
        try {
            await apiRequest(`/whatsapp/campaigns/${id}`, { method: "DELETE" });
            message.success("Campaign deleted");
            await Promise.all([loadCampaigns(), loadStats()]);
        } catch (error) {
            message.error(parseErrorMessage(error));
        }
    };

    const closeCampaignReport = () => {
        setCampaignReportModal(false);
        setSelectedCampaignReport(null);
        setCampaignReportLoading(false);
    };

    const openCampaignReport = async (campaign: Campaign) => {
        const cachedReport = campaignReportCache[campaign.id];

        setCampaignReportModal(true);
        setSelectedCampaignReport(cachedReport || null);
        setCampaignReportLoading(true);

        try {
            const report = await loadCampaignReport(campaign.id);
            setSelectedCampaignReport(report);
            void loadStats();
        } catch (error) {
            message.error(parseErrorMessage(error));
            if (!cachedReport) {
                setCampaignReportModal(false);
            }
        } finally {
            setCampaignReportLoading(false);
        }
    };

    const getCampaignFailureTooltip = (campaign: Campaign) => {
        const cachedReport = campaignReportCache[campaign.id];
        const topReasons = summarizeFailureReasons(getFailedCampaignMessages(cachedReport));

        if (!topReasons.length) {
            return campaign.stats.failed > 0
                ? "View exact failure reasons"
                : "No failed deliveries";
        }

        return (
            <div className="max-w-xs">
                <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                    Top failure reasons
                </div>
                <div className="space-y-1">
                    {topReasons.map((item) => (
                        <div key={item.reason} className="text-xs text-gray-700">
                            {item.count}x {truncateReason(item.reason, 56)}
                        </div>
                    ))}
                </div>
            </div>
        );
    };

    const updateTemplateType = (type: TemplateFormState["type"]) => {
        setNewTemplate((prev) => {
            const nextCarouselItems = prev.carouselItems.map((item) => ({
                ...item,
                buttons: item.buttons?.length ? item.buttons : [createTemplateButtonDraft()],
            }));

            while (nextCarouselItems.length < CAROUSEL_MIN_CARDS) {
                nextCarouselItems.push(createCarouselDraftItem(nextCarouselItems[0]?.buttons));
            }

            return {
                ...prev,
                type,
                mediaFile: null,
                carouselItems: type === "carousel" ? nextCarouselItems : prev.carouselItems,
                buttons: type === "carousel" ? [] : prev.buttons,
            };
        });
    };

    const updateCarouselItem = (id: string, patch: Partial<CarouselDraftItem>) => {
        setNewTemplate((prev) => ({
            ...prev,
            carouselItems: prev.carouselItems.map((item) => item.id === id ? { ...item, ...patch } : item),
        }));
    };

    const addCarouselItem = () => {
        setNewTemplate((prev) => {
            if (prev.carouselItems.length >= CAROUSEL_MAX_CARDS) {
                message.warning(`A maximum of ${CAROUSEL_MAX_CARDS} carousel cards is allowed`);
                return prev;
            }

            return {
                ...prev,
                carouselItems: [...prev.carouselItems, createCarouselDraftItem(prev.carouselItems[0]?.buttons)],
            };
        });
    };

    const removeCarouselItem = (id: string) => {
        setNewTemplate((prev) => ({
            ...prev,
            carouselItems: prev.carouselItems.length <= CAROUSEL_MIN_CARDS
                ? prev.carouselItems
                : prev.carouselItems.filter((item) => item.id !== id),
        }));
    };

    const updateCarouselCardButton = (cardId: string, buttonId: string, patch: Partial<TemplateButtonDraft>) => {
        setNewTemplate((prev) => ({
            ...prev,
            carouselItems: prev.carouselItems.map((item) => (
                item.id === cardId
                    ? {
                        ...item,
                        buttons: (item.buttons || []).map((button) => button.id === buttonId ? { ...button, ...patch } : button),
                    }
                    : item
            )),
        }));
    };

    const updateCarouselButtonActionAtIndex = (buttonIndex: number, action: "phone_number" | "url_static" | "url_dynamic") => {
        setNewTemplate((prev) => ({
            ...prev,
            carouselItems: prev.carouselItems.map((item) => ({
                ...item,
                buttons: (item.buttons || []).map((button, index) => {
                    if (index !== buttonIndex) return button;

                    if (action === "phone_number") {
                        return { ...button, type: "phone_number", urlType: undefined, url: "", urlSuffix: "" };
                    }

                    return {
                        ...button,
                        type: "url",
                        urlType: action === "url_dynamic" ? "dynamic" : "static",
                        phoneNumber: "",
                        urlSuffix: action === "url_dynamic" ? button.urlSuffix : "",
                    };
                }),
            })),
        }));
    };

    const addCarouselButtonsToAllCards = () => {
        setNewTemplate((prev) => {
            if (prev.carouselItems.some((item) => (item.buttons || []).length >= CAROUSEL_MAX_BUTTONS)) {
                message.warning(`Each carousel card can have at most ${CAROUSEL_MAX_BUTTONS} buttons`);
                return prev;
            }

            return {
                ...prev,
                carouselItems: prev.carouselItems.map((item) => ({
                    ...item,
                    buttons: [...(item.buttons || []), createTemplateButtonDraft()],
                })),
            };
        });
    };

    const removeCarouselButtonAtIndex = (buttonIndex: number) => {
        setNewTemplate((prev) => {
            if (prev.carouselItems.some((item) => (item.buttons || []).length <= 1)) {
                message.warning("Each carousel card needs at least one button");
                return prev;
            }

            return {
                ...prev,
                carouselItems: prev.carouselItems.map((item) => ({
                    ...item,
                    buttons: (item.buttons || []).filter((_button, index) => index !== buttonIndex),
                })),
            };
        });
    };

    const updateTemplateButton = (id: string, patch: Partial<TemplateButtonDraft>) => {
        setNewTemplate((prev) => ({
            ...prev,
            buttons: prev.buttons.map((button) => button.id === id ? { ...button, ...patch } : button),
        }));
    };

    const rememberTemplateContentCaret = () => {
        const textarea = templateContentRef.current?.resizableTextArea?.textArea;
        if (!textarea) return;
        templateContentCaretRef.current = {
            start: textarea.selectionStart ?? 0,
            end: textarea.selectionEnd ?? textarea.selectionStart ?? 0,
            placed: true,
        };
    };

    const handleTemplateContentChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
        const target = event.target;
        templateContentCaretRef.current = {
            start: target.selectionStart ?? 0,
            end: target.selectionEnd ?? target.selectionStart ?? 0,
            placed: true,
        };
        setNewTemplate({ ...newTemplate, content: target.value });
    };

    const insertTemplateVariable = (token: string) => {
        if (newTemplate.category === "authentication") {
            message.warning("Authentication templates cannot include contact variables");
            return;
        }

        const textarea = templateContentRef.current?.resizableTextArea?.textArea;
        const focused = Boolean(textarea && document.activeElement === textarea);
        const savedCaret = templateContentCaretRef.current;
        const liveStart = focused ? textarea?.selectionStart : undefined;
        const liveEnd = focused ? textarea?.selectionEnd : undefined;

        setNewTemplate((prev) => {
            const content = prev.content || "";
            const useSavedCaret = !focused && savedCaret.placed;
            const start = focused
                ? (liveStart ?? content.length)
                : (useSavedCaret ? savedCaret.start : content.length);
            const end = focused
                ? (liveEnd ?? start)
                : (useSavedCaret ? savedCaret.end : content.length);
            const next = buildContentWithVariable(content, token, start, end);
            pendingTemplateCaretRef.current = next.cursor;
            templateContentCaretRef.current = { start: next.cursor, end: next.cursor, placed: true };
            return { ...prev, content: next.content };
        });
    };

    const updateTemplateCategory = (category: TemplateFormState["category"]) => {
        if (hasCopyCodeButton && category !== "marketing") {
            message.warning("Copy offer code CTA buttons must stay under the Marketing category");
            return;
        }

        setNewTemplate((prev) => ({ ...prev, category }));
    };

    const updateTemplateButtonAction = (id: string, action: "phone_number" | "url_static" | "url_dynamic" | "copy_code") => {
        if (action === "copy_code" && newTemplate.category !== "marketing") {
            message.info("Switched this template to Marketing because Copy offer code buttons are approved there more reliably");
        }

        setNewTemplate((prev) => ({
            ...prev,
            category: action === "copy_code" ? "marketing" : prev.category,
            buttons: prev.buttons.map((button) => {
                if (button.id !== id) return button;

                if (action === "phone_number") {
                    return {
                        ...button,
                        type: "phone_number",
                        urlType: undefined,
                        url: "",
                        urlSuffix: "",
                        offerCode: "",
                    };
                }

                if (action === "copy_code") {
                    return {
                        ...button,
                        type: "copy_code",
                        text: "",
                        phoneNumber: "",
                        urlType: undefined,
                        url: "",
                        urlSuffix: "",
                    };
                }

                return {
                    ...button,
                    type: "url",
                    urlType: action === "url_dynamic" ? "dynamic" : "static",
                    phoneNumber: "",
                    offerCode: "",
                };
            }),
        }));
    };

    const addTemplateButton = () => {
        setNewTemplate((prev) => {
            if (prev.buttons.length >= 3) {
                message.warning("A maximum of 3 CTA buttons is allowed");
                return prev;
            }

            return {
                ...prev,
                buttons: [...prev.buttons, createTemplateButtonDraft()],
            };
        });
    };

    const removeTemplateButton = (id: string) => {
        setNewTemplate((prev) => ({
            ...prev,
            buttons: prev.buttons.filter((button) => button.id !== id),
        }));
    };

    const filteredTemplates = templates.filter((t) => {
        const matchesSearch = !templateSearch || t.name.toLowerCase().includes(templateSearch.toLowerCase()) || t.content.toLowerCase().includes(templateSearch.toLowerCase());
        const matchesStatus = !templateStatusFilter || t.status === templateStatusFilter;
        const matchesType = !templateTypeFilter || t.type === templateTypeFilter;
        return matchesSearch && matchesStatus && matchesType;
    });
    const liveCarouselPreviewItems = newTemplate.carouselItems.map((item) => ({
        text: item.text,
        mediaUrl: carouselMediaPreviewUrls[item.id] || item.mediaUrl,
        buttons: item.buttons?.map(({ id, ...button }) => button),
    }));
    const liveButtonPreviewItems: TemplateButtonConfig[] = newTemplate.buttons.map(({ id, ...button }) => button);

    const filteredContactLists = contactLists.filter((contactList) => matchesContactListSearch(contactList, contactSearch));

    const contactColumns = [
        {
            title: "List Name", dataIndex: "name", key: "name",
            render: (name: string, record: ContactList) => (
                <div className="flex items-center gap-2">
                    <Avatar size={32} style={{ background: "#1890ff" }} icon={<TeamOutlined />} />
                    <div>
                        <div className="font-medium text-gray-800">{name}</div>
                        <div className="text-xs text-gray-500">{record.tags?.join(", ") || "-"}</div>
                    </div>
                </div>
            ),
        },
        {
            title: "Contacts", dataIndex: "count", key: "count",
            render: (count: number) => <Badge count={count} style={{ backgroundColor: "#1890ff" }} overflowCount={99999} />,
        },
        {
            title: "Source", dataIndex: "source", key: "source",
            render: (src: string) => (
                <Tag icon={src === "csv" ? <UploadOutlined /> : <FormOutlined />} color={src === "csv" ? "blue" : "green"}>
                    {src === "csv" ? "CSV Upload" : "Form Export"}
                </Tag>
            ),
        },
        {
            title: "Created", dataIndex: "createdAt", key: "createdAt",
            render: (d: string) => <span className="text-sm text-gray-600">{dayjs(d).format("MMM DD, YYYY")}</span>,
        },
        {
            title: "Actions", key: "actions",
            render: (_: any, record: ContactList) => (
                <Space>
                    <Tooltip title="Download CSV">
                        <Button
                            size="small"
                            icon={<FaFileDownload />}
                            loading={contactDownloadLoadingId === record.id}
                            onClick={() => { void downloadContactList(record); }}
                        />
                    </Tooltip>
                    <Tooltip title="Edit Contacts">
                        <Button size="small" icon={<EditOutlined />} onClick={() => openEditContactList(record)} />
                    </Tooltip>
                    <Popconfirm title="Delete this list?" onConfirm={() => deleteContactList(record.id)}>
                        <Button size="small" danger icon={<DeleteOutlined />} />
                    </Popconfirm>
                </Space>
            ),
        },
    ];

    const templateColumns = [
        {
            title: "Template", dataIndex: "name", key: "name",
            render: (name: string, record: Template) => (
                <div className="flex items-center gap-2">
                    <TemplateTypeIcon type={record.type} />
                    <div>
                        <div className="font-medium text-gray-800">{name}</div>
                        <div className="text-xs text-gray-400 truncate max-w-xs">{record.content.slice(0, 60)}...</div>
                        {record.metaSubmissionStatus !== "submitted" && record.metaSubmissionError ? (
                            <div className="text-xs text-amber-700 max-w-sm mt-1" style={{ whiteSpace: "normal" }}>
                                {record.metaSubmissionError}
                            </div>
                        ) : null}
                    </div>
                </div>
            ),
        },
        {
            title: "Type", dataIndex: "type", key: "type",
            render: (type: string) => <Tag color="blue" className="capitalize">{type}</Tag>,
        },
        {
            title: "Category", dataIndex: "category", key: "category",
            render: (category: string) => <Tag color="geekblue" className="capitalize">{category}</Tag>,
        },
        {
            title: "Meta Submission", dataIndex: "metaSubmissionStatus", key: "metaSubmissionStatus",
            render: (_: string, record: Template) => (
                <div>
                    <MetaSubmissionTag status={record.metaSubmissionStatus} />
                    {record.metaSubmissionError ? (
                        <div className="text-xs text-gray-500 mt-1 max-w-xs" style={{ whiteSpace: "normal" }}>
                            {record.metaSubmissionError}
                        </div>
                    ) : null}
                </div>
            ),
        },
        { title: "Status", dataIndex: "status", key: "status", render: (s: string) => <StatusTag status={s} /> },
        {
            title: "Variables", dataIndex: "variables", key: "variables",
            render: (vars: string[]) => vars?.map(v => <Tag key={v} color="purple">{"{{" + v + "}}"}</Tag>),
        },
        {
            title: "Created", dataIndex: "createdAt", key: "createdAt",
            render: (d: string) => <span className="text-sm text-gray-600">{dayjs(d).format("MMM DD, YYYY")}</span>,
        },
        {
            title: "Actions", key: "actions",
            render: (_: any, record: Template) => (
                <Space>
                    <Tooltip title="Preview">
                        <Button size="small" icon={<EyeOutlined />} onClick={() => { setSelectedTemplate(record); setTemplatePreviewModal(true); }} />
                    </Tooltip>
                    {(record.metaSubmissionStatus !== "submitted" || record.status === "pending") && (
                        <Tooltip title={record.metaSubmissionStatus === "submitted" ? "Refresh Meta Review Status" : "Retry Submitting Template to Meta"}>
                            <Button
                                size="small"
                                icon={<ReloadOutlined />}
                                onClick={() => {
                                    message.loading({ content: "Syncing template with Meta...", key: `sync-tpl-${record.id}` });
                                    Promise.all([loadMetaSettings(), loadTemplates()])
                                        .then(() => {
                                            message.success({ content: "Template status synced with Meta", key: `sync-tpl-${record.id}` });
                                        })
                                        .catch((err) => {
                                            message.error({ content: parseErrorMessage(err) || "Failed to sync template", key: `sync-tpl-${record.id}` });
                                        });
                                }}
                            />
                        </Tooltip>
                    )}
                    <Tooltip title={isTemplateEditable(record) ? "Edit Template" : "Templates currently in review by Meta cannot be edited"}>
                        <Button
                            size="small"
                            icon={<EditOutlined />}
                            disabled={!isTemplateEditable(record)}
                            onClick={() => openEditTemplate(record)}
                        />
                    </Tooltip>
                    <Popconfirm title="Delete template?" onConfirm={() => deleteTemplate(record.id)}>
                        <Button size="small" danger icon={<DeleteOutlined />} />
                    </Popconfirm>
                </Space>
            ),
        },
    ];

    const campaignColumns = [
        {
            title: "Campaign", dataIndex: "name", key: "name",
            render: (name: string, record: Campaign) => (
                <div>
                    <div className="font-semibold text-gray-800">{name}</div>
                    <div className="text-xs text-gray-500">
                        {record.templateName} · {(record.contactListNames?.join(", ") || record.contactListName)}
                    </div>
                </div>
            ),
        },
        {
            title: "Status",
            dataIndex: "status",
            key: "status",
            render: (s: string, record: Campaign) => {
                if (record.status === "completed" && record.stats.delivered === 0 && record.stats.sent > 0) {
                    return (
                        <Tooltip title="Dispatched to Meta Cloud API. Awaiting delivery confirmation from recipient device.">
                            <Tag color="cyan" icon={<SendOutlined />}>Sent (Pending Delivery)</Tag>
                        </Tooltip>
                    );
                }
                return <StatusTag status={s} />;
            },
        },
        {
            title: "Progress", key: "progress",
            render: (_: any, record: Campaign) => {
                const total = record.stats.total;
                const inFlight = record.status === "sending" || record.status === "draft";
                const isSentPendingDelivery = record.status === "completed" && record.stats.delivered === 0 && record.stats.sent > 0;
                const isFullyDelivered = total > 0 && record.stats.delivered >= total;

                const numerator = inFlight || isSentPendingDelivery ? record.stats.sent : record.stats.delivered;
                const pct = total > 0
                    ? Math.round((numerator / total) * 100)
                    : (record.status === "sending" ? 5 : 0);

                const progressStatus = record.status === "failed" || record.stats.failed > 0
                    ? "exception"
                    : isFullyDelivered
                        ? "success"
                        : (inFlight ? "active" : "normal");

                return (
                    <div style={{ minWidth: 140 }}>
                        <Progress
                            percent={pct}
                            size="small"
                            status={progressStatus}
                        />
                        <div className="text-xs text-gray-500">
                            {inFlight
                                ? `${record.stats.sent}/${total || 0} sent`
                                : isSentPendingDelivery
                                    ? `${record.stats.sent}/${total || 0} sent · 0 delivered`
                                    : `${record.stats.delivered}/${total || 0} delivered`}
                        </div>
                    </div>
                );
            },
        },
        {
            title: "Stats", key: "stats",
            render: (_: any, record: Campaign) => (
                <Space size={4}>
                    <Tooltip title="Sent"><Tag color="blue"><SendOutlined /> {record.stats.sent}</Tag></Tooltip>
                    <Tooltip title="Delivered"><Tag color="green"><CheckCircleOutlined /> {record.stats.delivered}</Tag></Tooltip>
                    <Tooltip title={getCampaignFailureTooltip(record)}>
                        <Tag
                            color={record.stats.failed > 0 ? "error" : "default"}
                            className={record.stats.failed > 0 ? "cursor-pointer select-none" : ""}
                            onClick={record.stats.failed > 0 ? () => { void openCampaignReport(record); } : undefined}
                        >
                            <CloseCircleOutlined /> {record.stats.failed}
                            {record.stats.failed > 0 ? <EyeOutlined className="ml-1" /> : null}
                        </Tag>
                    </Tooltip>
                </Space>
            ),
        },
        {
            title: "Est. Cost",
            key: "cost",
            render: (_: any, record: Campaign) => {
                const costUsd = record.cost?.estimatedCostUsd ?? 0;
                const billable = record.cost?.billableCount ?? record.stats.sent;
                const category = record.cost?.category || record.templateCategory || "marketing";
                const unitRate = record.cost?.unitRateUsd ?? (DEFAULT_USD_RATE_BY_CATEGORY[category] ?? 0.0499);
                return (
                    <Tooltip
                        title={`Estimated Meta Cloud API cost (${category}): ${billable} billable message${billable === 1 ? "" : "s"} × avg ${formatUsdCost(unitRate)}/msg`}
                    >
                        <div className="text-xs font-semibold text-emerald-700 whitespace-nowrap">
                            {formatUsdCost(costUsd)}
                            <div className="text-[10px] font-normal text-gray-400 capitalize">
                                {category}
                            </div>
                        </div>
                    </Tooltip>
                );
            },
        },
        {
            title: "Date", key: "date",
            render: (_: any, record: Campaign) => (
                <div className="text-xs">
                    {record.scheduledAt
                        ? <><CalendarOutlined className="mr-1" />{dayjs(record.scheduledAt).format("MMM DD, YYYY HH:mm")}</>
                        : record.sentAt
                            ? <><CheckCircleOutlined className="mr-1 text-green-500" />{dayjs(record.sentAt).format("MMM DD, YYYY HH:mm")}</>
                            : <span className="text-gray-400">Not set</span>}
                </div>
            ),
        },
        {
            title: "Actions", key: "actions",
            render: (_: any, record: Campaign) => (
                <Space>
                    <Tooltip title="View delivery report">
                        <Button size="small" icon={<BarChartOutlined />} onClick={() => { void openCampaignReport(record); }} />
                    </Tooltip>
                    <Popconfirm title="Delete campaign?" onConfirm={() => deleteCampaign(record.id)}>
                        <Button size="small" danger icon={<DeleteOutlined />} />
                    </Popconfirm>
                </Space>
            ),
        },
    ];

    const renderCampaignSteps = () => (
        <div>
            {metaConnection.phoneDetails && !metaConnection.phoneDetails.canSendMessages && (
                <div className="mb-4 rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 flex items-start gap-3">
                    <InfoCircleOutlined className="text-blue-600 text-base mt-0.5 flex-shrink-0" />
                    <div className="text-xs text-blue-900 leading-relaxed">
                        <span className="font-semibold block text-sm text-blue-950 mb-0.5">Meta Display Name Review in Progress</span>
                        Meta is currently reviewing your WhatsApp business display name <strong>&quot;{metaConnection.phoneDetails.verifiedName}&quot;</strong>. You can configure and save your campaign now. Outbound delivery will automatically activate as soon as Meta completes verification.
                    </div>
                </div>
            )}
            <Steps current={campaignStep} size="small" className="mb-6">
                <Step title="Contact Lists" icon={<TeamOutlined />} />
                <Step title="Template" icon={<FileTextOutlined />} />
                <Step title="Schedule" icon={<CalendarOutlined />} />
                <Step title="Review" icon={<CheckCircleOutlined />} />
            </Steps>

            {campaignStep === 0 && (
                <div className="space-y-4">
                    <div className="text-sm font-medium text-gray-700 mb-2">Select One or More Contact Lists</div>
                    <Select
                        mode="multiple"
                        className="w-full"
                        placeholder="Choose contact lists..."
                        value={campaignForm.contactListIds || []}
                        onChange={(values: number[]) => setCampaignForm((prev) => ({
                            ...prev,
                            contactListIds: values,
                        }))}
                        optionFilterProp="label"
                    >
                        {contactLists.map(c => (
                            <Option key={c.id} value={c.id} label={c.name}>
                                <TeamOutlined className="mr-2 text-blue-500" />{c.name} <span className="text-gray-400 text-xs ml-2">({c.count} contacts)</span>
                            </Option>
                        ))}
                    </Select>
                    <div className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-600">
                        {selectedCampaignContactLists.length
                            ? `${selectedCampaignContactLists.length} list${selectedCampaignContactLists.length === 1 ? "" : "s"} selected · ${selectedCampaignRecipientCount} total contacts`
                            : "No contact lists selected yet."}
                    </div>
                </div>
            )}

            {campaignStep === 1 && (
                <div className="space-y-4">
                    <div className="text-sm font-medium text-gray-700 mb-2">Select an Approved Template</div>
                    <div className="space-y-3">
                        {templates.filter(t => t.status === "approved").map(t => (
                            <div
                                key={t.id}
                                onClick={() => setCampaignForm((prev) => ({ ...prev, templateId: t.id, templateName: t.name }))}
                                className={`p-3 rounded-lg border-2 cursor-pointer transition-all ${campaignForm.templateId === t.id ? "border-blue-500 bg-blue-50" : "border-gray-200 hover:border-blue-300"}`}
                            >
                                <div className="flex items-center gap-2">
                                    <TemplateTypeIcon type={t.type} />
                                    <div>
                                        <div className="font-medium text-sm">{t.name}</div>
                                        <div className="text-xs text-gray-500 truncate">{t.content.slice(0, 50)}...</div>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {campaignStep === 2 && (
                <div className="space-y-4">
                    <Form layout="vertical">
                        <Form.Item label="Campaign Name">
                            <Input
                                placeholder="E.g. Spring Promo"
                                value={campaignForm.name}
                                onChange={(e) => setCampaignForm((prev) => ({ ...prev, name: e.target.value }))}
                            />
                        </Form.Item>
                        <Form.Item label="Send">
                            <Select
                                value={campaignForm.sendType || "now"}
                                onChange={(v: "now" | "schedule") => setCampaignForm((prev) => ({ ...prev, sendType: v }))}
                            >
                                <Option value="now"><ThunderboltOutlined className="mr-2 text-yellow-500" />Send Immediately</Option>
                                <Option value="schedule"><CalendarOutlined className="mr-2 text-blue-500" />Schedule for Later</Option>
                            </Select>
                        </Form.Item>
                        {campaignForm.sendType === "schedule" && (
                            <Form.Item label="Scheduled At" required>
                                <DatePicker
                                    showTime
                                    className="w-full"
                                    value={campaignForm.scheduledAt}
                                    onChange={(value) => setCampaignForm((prev) => ({ ...prev, scheduledAt: value || undefined }))}
                                />
                            </Form.Item>
                        )}
                    </Form>
                </div>
            )}

            {campaignStep === 3 && (() => {
                const chosenTemplate = templates.find((t) => t.id === campaignForm.templateId);
                const category = chosenTemplate?.category || "marketing";
                const unitRate = DEFAULT_USD_RATE_BY_CATEGORY[category] ?? 0.0499;
                const estimatedTotal = selectedCampaignRecipientCount * unitRate;
                return (
                <div className="space-y-4">
                    <div className="text-sm font-semibold text-gray-700 mb-3">Campaign Summary</div>
                    <div className="space-y-2">
                        {[
                            { label: "Campaign Name", value: campaignForm.name || "Unnamed Campaign" },
                            { label: "Contact Lists", value: selectedCampaignContactListNames.join(", ") || "-" },
                            { label: "Template", value: campaignForm.templateName || "-" },
                            { label: "Template Category", value: category.charAt(0).toUpperCase() + category.slice(1) },
                            { label: "Send Type", value: campaignForm.sendType === "schedule" ? "Scheduled" : "Immediately" },
                            { label: "Scheduled At", value: campaignForm.scheduledAt ? campaignForm.scheduledAt.format("MMM DD, YYYY HH:mm") : "-" },
                            { label: "Total Recipients", value: selectedCampaignRecipientCount },
                            {
                                label: "Estimated Cost (USD)",
                                value: `${formatUsdCost(estimatedTotal)} (~${formatUsdCost(unitRate)}/msg)`,
                            },
                        ].map(item => (
                            <div key={item.label} className="flex justify-between py-2 border-b border-gray-100">
                                <span className="text-gray-500 text-sm">{item.label}</span>
                                <span className="text-gray-800 text-sm font-medium">{item.value}</span>
                            </div>
                        ))}
                    </div>
                    <div className="text-[11px] text-gray-400">
                        Estimate is based on Meta WhatsApp Cloud API per-message rates; actual Meta billing varies by recipient country code.
                    </div>
                </div>
                );
            })()}

            <div className="flex justify-between mt-6">
                <Button disabled={campaignStep === 0} onClick={() => setCampaignStep(s => s - 1)}>Back</Button>
                {campaignStep < 3
                    ? <Button type="primary" onClick={() => setCampaignStep(s => s + 1)}>Next</Button>
                    : (
                        <Tooltip title={metaConnection.phoneDetails && !metaConnection.phoneDetails.canSendMessages ? "Outbound delivery is temporarily paused while Meta completes display name review. The campaign can be launched once approved." : undefined}>
                            <Button
                                type="primary"
                                icon={<SendOutlined />}
                                onClick={launchCampaign}
                                disabled={Boolean(metaConnection.phoneDetails && !metaConnection.phoneDetails.canSendMessages)}
                            >
                                Launch Campaign
                            </Button>
                        </Tooltip>
                    )
                }
            </div>
        </div>
    );

    const failedMessages = getFailedCampaignMessages(selectedCampaignReport);
    const failureSummary = summarizeFailureReasons(failedMessages);
    const failureColumns = [
        {
            title: "Recipient",
            dataIndex: "phone",
            key: "phone",
            render: (phone: string) => (
                <div>
                    <div className="font-medium text-gray-800">{phone}</div>
                    <div className="text-xs text-gray-500">WhatsApp recipient</div>
                </div>
            ),
        },
        {
            title: "Failure Reason",
            dataIndex: "errorMessage",
            key: "errorMessage",
            render: (value: string | null | undefined) => {
                const reason = getDeliveryFailureReason(value);

                return (
                    <Tooltip title={<div className="max-w-md whitespace-pre-wrap">{reason}</div>}>
                        <div
                            className="rounded-2xl border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700"
                            style={{
                                display: "-webkit-box",
                                WebkitLineClamp: 2,
                                WebkitBoxOrient: "vertical",
                                overflow: "hidden",
                            }}
                        >
                            {reason}
                        </div>
                    </Tooltip>
                );
            },
        },
        {
            title: "Last Updated",
            key: "updatedAt",
            render: (_: any, record: CampaignMessage) => (
                <div className="text-xs text-gray-600">
                    {dayjs(record.updatedAt || record.createdAt).format("MMM DD, YYYY HH:mm")}
                </div>
            ),
        },
        {
            title: "Status",
            dataIndex: "status",
            key: "status",
            render: (status: CampaignMessage["status"]) => <StatusTag status={status} />,
        },
    ];

    return (
        <div className="min-h-screen min-w-0 overflow-x-hidden p-3 sm:p-4" style={{ background: "linear-gradient(135deg, #f0f7ff 0%, #f5f5f5 100%)" }}>
            <div className="mx-auto space-y-3 min-w-0" style={{ maxWidth: 1500 }}>
                {!isCheckingInitialConnection && !metaConnected && !metaWabaLinked && !metaConnection.hasAccessToken && (
                    <Alert
                        message="Connect your Hotel's WhatsApp Account (No System User Required)"
                        description="Connect via Partner Business Sharing (enter only your WABA ID after sharing access in Meta Business Settings) or sign in directly with Meta OAuth."
                        type="info"
                        showIcon
                        icon={<MdWhatsapp className="text-2xl" style={{ color: "#25D366" }} />}
                        action={
                            <Space wrap>
                                <Button
                                    type="primary"
                                    style={{ backgroundColor: "#25D366", borderColor: "#25D366" }}
                                    icon={<MdWhatsapp size={16} />}
                                    onClick={() => {
                                        setConnectMode("partner");
                                        setManualConnectOpen(true);
                                    }}
                                >
                                    Connect WhatsApp
                                </Button>
                                <Button
                                    onClick={() => {
                                        setConnectMode("coexistence");
                                        setManualConnectOpen(true);
                                    }}
                                    loading={connectingMeta}
                                >
                                    Mobile + API (Coexistence)
                                </Button>
                                <Button
                                    onClick={launchStandardFacebookOAuth}
                                    loading={connectingMeta}
                                >
                                    One-Click Meta Login
                                </Button>
                            </Space>
                        }
                        className="rounded-xl border-green-200 bg-green-50 shadow-sm"
                    />
                )}

                {!isCheckingInitialConnection && !metaConnected && !metaWabaLinked && metaConnection.hasAccessToken && (
                    <Alert
                        message="Meta Login Authenticated — Link Your WhatsApp Business Account (WABA) ID"
                        description={
                            <div className="space-y-2.5">
                                <p className="m-0 text-sm text-gray-700">
                                    Your Meta login is active. Enter or select your <strong>WhatsApp Business Account (WABA) ID</strong> below to complete linking—no System User token is needed.
                                </p>
                                {metaConnection.availableWabas && metaConnection.availableWabas.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-xs font-medium text-gray-600">Discovered WABAs:</span>
                                        {metaConnection.availableWabas.map((waba) => (
                                            <Button
                                                key={waba.id}
                                                size="small"
                                                type="primary"
                                                ghost
                                                loading={linkingManualWaba}
                                                onClick={() => void handleSelectWaba(waba.id)}
                                            >
                                                {waba.name ? `${waba.name} (${waba.id})` : waba.id}
                                            </Button>
                                        ))}
                                    </div>
                                )}
                                <div className="flex flex-wrap items-center gap-2 pt-1">
                                    <Input
                                        placeholder="Enter WhatsApp Business Account (WABA) ID (e.g. 1068716125739705)"
                                        value={manualWabaIdInput}
                                        onChange={(e) => setManualWabaIdInput(e.target.value)}
                                        style={{ maxWidth: 360 }}
                                        className="font-mono text-xs"
                                        onPressEnter={() => void handleSelectWaba()}
                                    />
                                    <Button
                                        type="primary"
                                        style={{ backgroundColor: "#25D366", borderColor: "#25D366" }}
                                        loading={linkingManualWaba}
                                        onClick={() => void handleSelectWaba()}
                                    >
                                        Link WABA ID
                                    </Button>
                                    <Button
                                        icon={<SettingOutlined />}
                                        onClick={() => setManualConnectOpen(true)}
                                    >
                                        Other Connection Options
                                    </Button>
                                    <Popconfirm
                                        title="Reset Meta connection?"
                                        description="This will clear the current session so you can start fresh."
                                        onConfirm={handleDisconnectMeta}
                                        okText="Reset"
                                        cancelText="Cancel"
                                    >
                                        <Button danger icon={<PoweroffOutlined />}>
                                            Reset Session
                                        </Button>
                                    </Popconfirm>
                                </div>
                            </div>
                        }
                        type="warning"
                        showIcon
                        className="rounded-xl border-amber-200 bg-amber-50 shadow-sm"
                    />
                )}

                {!isCheckingInitialConnection && !metaConnected && metaWabaLinked && (
                    <Alert
                        message={`WhatsApp Business Account Linked (WABA ID: ${metaConnection.businessAccountId}) — Phone Number Required`}
                        description={
                            <div className="space-y-2.5">
                                <p className="m-0 text-sm text-gray-700">
                                    Your Meta WhatsApp Business Account is linked, but no active phone number is currently registered under this WABA in Meta (a phone number already used on another WhatsApp account or mobile app will not appear automatically until migrated).
                                    {metaConnection.availablePhoneNumbers && metaConnection.availablePhoneNumbers.length > 0
                                        ? " Please choose a phone number below to complete setup:"
                                        : " Add/verify a phone number in Meta WhatsApp Manager, or enter an existing Cloud API Phone Number ID below:"}
                                </p>
                                {metaConnection.availablePhoneNumbers && metaConnection.availablePhoneNumbers.length > 0 && (
                                    <div className="pt-1">
                                        <Select
                                            placeholder="Select a phone number from your WABA"
                                            loading={selectingPhoneNumber}
                                            onChange={(val) => void handleSelectPhoneNumber(val)}
                                            style={{ minWidth: 280 }}
                                        >
                                            {metaConnection.availablePhoneNumbers.map((phone) => (
                                                <Option key={phone.id} value={phone.id}>
                                                    {phone.displayPhoneNumber || phone.id}
                                                    {phone.verifiedName ? ` (${phone.verifiedName})` : ""}
                                                </Option>
                                            ))}
                                        </Select>
                                    </div>
                                )}
                                <div className="flex flex-wrap items-center gap-2 pt-1">
                                    <Input
                                        placeholder="Enter existing Phone Number ID (e.g. 149349568263516)"
                                        value={manualPhoneIdInput}
                                        onChange={(e) => setManualPhoneIdInput(e.target.value)}
                                        style={{ maxWidth: 340 }}
                                        className="font-mono text-xs"
                                        onPressEnter={() => {
                                            const cleaned = manualPhoneIdInput.replace(/[^0-9]/g, "");
                                            if (cleaned) void handleSelectPhoneNumber(cleaned);
                                        }}
                                    />
                                    <Button
                                        type="primary"
                                        size="middle"
                                        style={{ backgroundColor: "#25D366", borderColor: "#25D366" }}
                                        loading={selectingPhoneNumber}
                                        disabled={!manualPhoneIdInput.replace(/[^0-9]/g, "")}
                                        onClick={() => {
                                            const cleaned = manualPhoneIdInput.replace(/[^0-9]/g, "");
                                            if (cleaned) void handleSelectPhoneNumber(cleaned);
                                        }}
                                    >
                                        Link Phone Number ID
                                    </Button>
                                </div>
                            </div>
                        }
                        type="warning"
                        showIcon
                        action={
                            <Space direction="vertical" size="small">
                                <Button size="small" icon={<ReloadOutlined />} onClick={handleManualCheckStatus} loading={checkingMetaStatus}>
                                    Refresh Numbers
                                </Button>
                                <Button
                                    size="small"
                                    type="primary"
                                    style={{ backgroundColor: "#25D366", borderColor: "#25D366" }}
                                    icon={<MdWhatsapp size={14} />}
                                    onClick={() => setManualConnectOpen(true)}
                                    loading={connectingMeta}
                                >
                                    Add / Change Number
                                </Button>
                            </Space>
                        }
                        className="rounded-xl border-amber-200 bg-amber-50 shadow-sm"
                    />
                )}

                {metaConnected && metaConnection.wabaAccessible === false && (
                    <Alert
                        message={`WhatsApp Business Account Permission Required (WABA ID: ${metaConnection.businessAccountId || "Unknown"})`}
                        description={
                            <div className="space-y-2 text-xs text-amber-950 leading-relaxed">
                                <p className="m-0 text-sm text-gray-800">
                                    Your phone number <strong>{metaConnection.phoneDetails?.displayPhoneNumber || metaConnection.displayPhoneNumber || metaConnection.phoneNumberId}</strong> is linked, and <code>{metaConnection.businessAccountId}</code> is the valid WhatsApp Business Account ID, but Meta Graph API reports that system user <strong>&quot;{metaConnection.systemUserName || "Nobstacle-user"}&quot;</strong> does not yet have template/messaging permission on this WABA.
                                </p>
                                <div className="p-2.5 bg-white/90 rounded-lg border border-amber-200 space-y-1">
                                    <div className="font-semibold text-amber-900">How to complete Meta Partner access:</div>
                                    <ol className="list-decimal pl-4 space-y-1 m-0 text-gray-700">
                                        <li>
                                            In the hotel&apos;s <a href="https://business.facebook.com/settings/partners" target="_blank" rel="noopener noreferrer" className="underline font-semibold text-amber-800">Meta Business Settings → Users → Partners</a>, ensure WhatsApp Business Account <code>{metaConnection.businessAccountId}</code> is shared with <strong>{metaConnection.partnerBusinessName || "Nobstacle"}</strong> (Business ID <code>{metaConnection.partnerBusinessId || "854560954266234"}</code>) with <strong>Full Control (Manage WhatsApp Business Account)</strong>.
                                        </li>
                                        <li>
                                            Switch the <strong>top-left Business Portfolio dropdown</strong> in Meta Business Settings to <strong>{metaConnection.partnerBusinessName || "Nobstacle"} ({metaConnection.partnerBusinessId || "854560954266234"})</strong> → open <a href="https://business.facebook.com/settings/whatsapp-business-accounts" target="_blank" rel="noopener noreferrer" className="underline font-semibold text-amber-800">Accounts → WhatsApp accounts</a> → select WABA <code>{metaConnection.businessAccountId}</code> → click <strong>Assign system users</strong> → assign <strong>{metaConnection.systemUserName || "Nobstacle-user"}</strong> with <strong>Full Control</strong>.
                                        </li>
                                        <li>
                                            If you generated a new System User or admin token after assigning access, click <strong>Update Token / Connection</strong> to paste it, or click <strong>Re-verify &amp; Sync Templates</strong> to automatically submit any locally saved templates.
                                        </li>
                                    </ol>
                                </div>
                            </div>
                        }
                        type="warning"
                        showIcon
                        action={
                            <Space direction="vertical" size="small">
                                <Button
                                    size="small"
                                    type="primary"
                                    icon={<SyncOutlined spin={loading} />}
                                    onClick={() => void loadAll()}
                                    loading={loading}
                                    style={{ backgroundColor: "#25D366", borderColor: "#25D366" }}
                                >
                                    Re-verify &amp; Sync Templates
                                </Button>
                                <Button
                                    size="small"
                                    icon={<KeyOutlined />}
                                    onClick={() => openUpdateConnectionModal("partner")}
                                >
                                    Update Token / Connection
                                </Button>
                            </Space>
                        }
                        className="rounded-xl border-amber-300 bg-amber-50/90 shadow-sm"
                    />
                )}

                {metaConnected && metaConnection.phoneDetails && !metaConnection.phoneDetails.canSendMessages && (
                    isDisplayNamePending ? (
                        <div className="rounded-2xl border border-blue-200/90 bg-gradient-to-r from-blue-50/90 via-indigo-50/40 to-white p-5 shadow-sm transition-all">
                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                                <div className="flex items-start gap-3.5">
                                    <div className="w-10 h-10 rounded-xl bg-blue-100/90 text-blue-600 flex items-center justify-center flex-shrink-0 mt-0.5 shadow-sm">
                                        <SafetyCertificateOutlined className="text-xl" />
                                    </div>
                                    <div className="space-y-1.5">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h3 className="text-base font-semibold text-gray-800 m-0">
                                                WhatsApp Display Name Verification in Progress
                                            </h3>
                                            <Tag color="blue" className="text-xs font-medium rounded-full px-2.5 py-0.5 border-blue-200 bg-blue-100/60 text-blue-700">
                                                Meta Reviewing
                                            </Tag>
                                        </div>
                                        <p className="text-sm text-gray-600 m-0 leading-relaxed max-w-3xl">
                                            Meta is reviewing your official business display name <strong>&quot;{metaConnection.phoneDetails.verifiedName}&quot;</strong> for number <strong>{metaConnection.phoneDetails.displayPhoneNumber || metaConnection.phoneNumberId}</strong>. This standard verification typically completes in a few hours.
                                        </p>
                                        <p className="text-xs text-gray-500 m-0 leading-relaxed">
                                            Your contacts, templates, and campaign drafts are fully saved. Outbound messaging will automatically activate the moment Meta approves the display name.
                                        </p>
                                        {metaConnection.phoneDetails.isTestNumber && (
                                            <div className="mt-2 inline-flex items-center gap-1.5 text-xs text-amber-800 bg-amber-50/90 border border-amber-200/80 px-3 py-1 rounded-lg">
                                                <span>ℹ️ Sandbox Testing: <strong>{metaConnection.phoneDetails.displayPhoneNumber}</strong> is in Meta test mode. Messages can be delivered to test numbers added in your Meta Developer setup.</span>
                                            </div>
                                        )}
                                    </div>
                                </div>
                                <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-start gap-2.5 flex-shrink-0 pt-1">
                                    <Button
                                        type="primary"
                                        size="middle"
                                        icon={<SyncOutlined spin={checkingMetaStatus} />}
                                        onClick={handleManualCheckStatus}
                                        loading={checkingMetaStatus}
                                        className="rounded-xl shadow-sm font-medium"
                                        style={{ backgroundColor: "#1677ff" }}
                                    >
                                        Check Status Now
                                    </Button>
                                    <div className="inline-flex items-center gap-1.5 text-xs text-blue-600 font-medium">
                                        <span className="relative flex h-2 w-2">
                                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
                                            <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-500"></span>
                                        </span>
                                        Auto-sync active (30s)
                                    </div>
                                </div>
                            </div>
                        </div>
                    ) : null
                )}

                <Card className="shadow-sm border-gray-200 w-full max-w-full min-w-0 overflow-hidden" bodyStyle={{ padding: 0 }}>
                    <Tabs
                        activeKey={activeTab}
                        onChange={setActiveTab}
                        className="w-full max-w-full min-w-0 [&_.ant-tabs-content-holder]:min-w-0 [&_.ant-tabs-content-holder]:overflow-hidden [&_.ant-tabs-tabpane]:min-w-0 [&_.ant-tabs-tabpane]:max-w-full"
                        tabBarStyle={{ padding: "0 16px", marginBottom: 0 }}
                        tabBarExtraContent={
                            <div className="pr-2 py-2 flex items-center gap-2 flex-wrap justify-end">
                                {/* Phone Number Selector / Display */}
                                {metaConnection.availablePhoneNumbers && metaConnection.availablePhoneNumbers.length > 1 ? (
                                    <Select
                                        size="small"
                                        value={metaConnection.phoneNumberId || undefined}
                                        placeholder="Select Phone Number"
                                        loading={selectingPhoneNumber}
                                        disabled={selectingPhoneNumber}
                                        onChange={(val) => void handleSelectPhoneNumber(val)}
                                        style={{ minWidth: 200 }}
                                        optionLabelProp="label"
                                    >
                                        {metaConnection.availablePhoneNumbers.map((phone) => {
                                            const labelText = `${phone.displayPhoneNumber || phone.id}${phone.verifiedName ? ` (${phone.verifiedName})` : ""}`;
                                            return (
                                                <Option key={phone.id} value={phone.id} label={`📞 ${labelText}`}>
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="font-medium text-xs">{phone.displayPhoneNumber || phone.id}</span>
                                                        {phone.verifiedName && (
                                                            <span className="text-[11px] text-gray-500 truncate">{phone.verifiedName}</span>
                                                        )}
                                                    </div>
                                                </Option>
                                            );
                                        })}
                                    </Select>
                                ) : (metaConnection.phoneDetails?.displayPhoneNumber || metaConnection.displayPhoneNumber) ? (
                                    <Tag color="cyan" className="px-2.5 py-0.5 text-xs font-medium inline-flex items-center gap-1.5 m-0">
                                        <PhoneOutlined />
                                        <span>
                                            {metaConnection.phoneDetails?.displayPhoneNumber || metaConnection.displayPhoneNumber}
                                            {metaConnection.phoneDetails?.verifiedName ? ` · ${metaConnection.phoneDetails.verifiedName}` : ""}
                                        </span>
                                    </Tag>
                                ) : null}

                                {/* Meta Connection Status */}
                                {isCheckingInitialConnection ? (
                                    <Tag color="blue" className="px-2.5 py-0.5 text-xs font-medium inline-flex items-center gap-1.5 m-0">
                                        <SyncOutlined spin className="text-xs" />
                                        <span>Checking Connection...</span>
                                    </Tag>
                                ) : !metaConnected && !metaWabaLinked ? (
                                    <Tag color="orange" className="px-2.5 py-0.5 text-xs font-medium m-0">
                                        Meta Not Connected
                                    </Tag>
                                ) : !metaConnected && metaWabaLinked ? (
                                    <Tag color="gold" className="px-2.5 py-0.5 text-xs font-medium m-0">
                                        WABA Linked (No Phone Number)
                                    </Tag>
                                ) : isDisplayNamePending ? (
                                    <Tag color="blue" className="px-2.5 py-0.5 text-xs font-medium border-blue-200 bg-blue-50 text-blue-700 inline-flex items-center gap-1.5 m-0">
                                        <SyncOutlined spin className="text-blue-500 text-xs" />
                                        Meta Reviewing
                                    </Tag>
                                ) : metaConnection.phoneDetails && !metaConnection.phoneDetails.canSendMessages ? (
                                    <Popover
                                        placement="bottomRight"
                                        trigger={["hover", "click"]}
                                        content={
                                            <div className="max-w-sm p-1.5 space-y-2">
                                                <div className="flex items-center gap-2 text-amber-700 font-semibold text-xs">
                                                    <ExclamationCircleOutlined className="text-amber-500" />
                                                    <span>WhatsApp Verification Notice</span>
                                                </div>
                                                <p className="text-xs text-gray-600 m-0 leading-relaxed">
                                                    {metaConnection.phoneDetails.warning || "Your WhatsApp phone number is awaiting verification."}
                                                </p>
                                                <div className="pt-1 flex items-center justify-between border-t border-gray-100">
                                                    <span className="text-[11px] text-gray-400">Meta Business Manager</span>
                                                    <Button size="small" type="primary" onClick={handleManualCheckStatus} loading={checkingMetaStatus} className="text-xs rounded-lg">
                                                        Check Status
                                                    </Button>
                                                </div>
                                            </div>
                                        }
                                    >
                                        <Tag color="orange" className="px-2.5 py-0.5 text-xs font-medium cursor-pointer inline-flex items-center gap-1.5 border-orange-200 bg-orange-50/90 text-orange-800 m-0">
                                            <ExclamationCircleOutlined className="text-orange-500" />
                                            <span>Verification Pending</span>
                                            <InfoCircleOutlined className="text-xs text-orange-400 ml-0.5" />
                                        </Tag>
                                    </Popover>
                                ) : metaConnection.wabaAccessible === false ? (
                                    <Tooltip title={metaConnection.wabaAccessWarning || "System user permission or updated token is needed on this WhatsApp Business Account to submit templates"}>
                                        <Tag
                                            color="orange"
                                            onClick={() => openUpdateConnectionModal("partner")}
                                            className="px-2.5 py-0.5 text-xs font-medium cursor-pointer inline-flex items-center gap-1.5 m-0"
                                        >
                                            <ExclamationCircleOutlined />
                                            <span>WABA Permission Needed</span>
                                        </Tag>
                                    </Tooltip>
                                ) : (
                                    <Tag color="green" className="px-2.5 py-0.5 text-xs font-medium m-0">
                                        Meta Connected
                                    </Tag>
                                )}

                                {/* Connect / Update / Disconnect */}
                                {isCheckingInitialConnection ? null : metaConnected || metaWabaLinked || metaConnection.hasAccessToken ? (
                                    <>
                                        <Tooltip title="Update WABA, Phone Number, or Access Token without deleting templates or conversations">
                                            <Button
                                                size="small"
                                                icon={<SettingOutlined />}
                                                onClick={() => openUpdateConnectionModal()}
                                                className="text-xs"
                                            >
                                                Update Token
                                            </Button>
                                        </Tooltip>
                                        <Popconfirm
                                            title="Disconnect WhatsApp?"
                                            description="Disconnecting will unlink your WhatsApp account and remove test data and messaging records. Do you wish to proceed?"
                                            onConfirm={handleDisconnectMeta}
                                            okText="Disconnect"
                                            cancelText="Cancel"
                                        >
                                            <Button size="small" danger icon={<PoweroffOutlined />} className="text-xs">
                                                Disconnect
                                            </Button>
                                        </Popconfirm>
                                    </>
                                ) : (
                                    <Button
                                        type="primary"
                                        size="small"
                                        style={{ backgroundColor: "#25D366", borderColor: "#25D366" }}
                                        icon={<MdWhatsapp size={14} />}
                                        onClick={() => setManualConnectOpen(true)}
                                        loading={connectingMeta}
                                        className="text-xs"
                                    >
                                        Connect WhatsApp
                                    </Button>
                                )}

                                <Button size="small" icon={<ReloadOutlined />} onClick={loadAll} loading={loading} />

                                {/* Tab Actions */}
                                {activeTab === "contacts" && (
                                    <Button
                                        type="primary"
                                        size="small"
                                        icon={<PlusOutlined />}
                                        onClick={() => setContactModal(true)}
                                        style={{ backgroundColor: '#3b5998', borderColor: '#3b5998' }}
                                    >
                                        New Contact List
                                    </Button>
                                )}
                                {activeTab === "templates" && (
                                    <Button
                                        type="primary"
                                        size="small"
                                        style={{ backgroundColor: '#3b5998', borderColor: '#3b5998' }}
                                        icon={<PlusOutlined />}
                                        disabled={!metaConnected}
                                        onClick={() => {
                                            setEditingTemplate(null);
                                            setNewTemplate(createEmptyTemplateState());
                                            setTemplateMediaPreviewUrl(undefined);
                                            setCarouselMediaPreviewUrls({});
                                            resetTemplateContentCaret();
                                            setTemplateModal(true);
                                        }}
                                    >
                                        New Template
                                    </Button>
                                )}
                                {activeTab === "campaigns" && (
                                    <Button
                                        type="primary"
                                        size="small"
                                        icon={<SendOutlined />}
                                        style={{ backgroundColor: '#3b5998', borderColor: '#3b5998' }}
                                        disabled={!metaConnected}
                                        onClick={() => { setCampaignModal(true); setCampaignStep(0); setCampaignForm({ sendType: "now" }); }}
                                    >
                                        New Campaign
                                    </Button>
                                )}
                            </div>
                        }
                    >
                        <TabPane
                            tab={
                                <span className="inline-flex items-center">
                                    <MessageOutlined />
                                    <span className="ml-1.5">Inbox</span>
                                    {metaConnected && unresolvedCount > 0 && (
                                        <Badge
                                            count={unresolvedCount}
                                            size="small"
                                            style={{
                                                marginLeft: 6,
                                                backgroundColor: "#f5222d",
                                                fontSize: "11px",
                                                height: "16px",
                                                minWidth: "16px",
                                                lineHeight: "16px",
                                                padding: "0 4px",
                                                verticalAlign: "middle",
                                            }}
                                        />
                                    )}
                                </span>
                            }
                            key="inbox"
                        >
                            <div className="p-0 sm:p-2 min-w-0 overflow-hidden">
                                <WhatsappInbox
                                    token={token}
                                    apiUrl={API_URL}
                                    currentUserId={session?.user?.id ? Number(session.user.id) : undefined}
                                    metaConnected={metaConnected}
                                    loadingConnection={isCheckingInitialConnection}
                                    onNavigateToTemplates={handleNavigateToTemplates}
                                    onUnresolvedCountChange={handleUnresolvedCountChange}
                                />
                            </div>
                        </TabPane>
                        <TabPane
                            tab={
                                <span className="inline-flex items-center">
                                    <TeamOutlined />
                                    <span className="ml-1.5">Contact Lists</span>
                                    <Badge
                                        count={contactLists.length}
                                        size="small"
                                        style={{
                                            marginLeft: 6,
                                            backgroundColor: "#1890ff",
                                            fontSize: "11px",
                                            height: "16px",
                                            minWidth: "16px",
                                            lineHeight: "16px",
                                            padding: "0 4px",
                                            verticalAlign: "middle",
                                        }}
                                    />
                                </span>
                            }
                            key="contacts"
                        >
                            <div className="p-6">
                                <div className="flex items-center gap-3 mb-4">
                                    <Input
                                        placeholder="Search contact lists..."
                                        prefix={<SearchOutlined className="text-gray-400" />}
                                        value={contactSearch}
                                        onChange={e => setContactSearch(e.target.value)}
                                        style={{ maxWidth: 300 }}
                                    />
                                    <Tooltip title="Refresh contact lists">
                                        <Button
                                            icon={<ReloadOutlined />}
                                            loading={contactListLoading}
                                            onClick={() => { void loadContactLists(true); }}
                                        />
                                    </Tooltip>
                                </div>
                                <Table
                                    rowKey="id"
                                    columns={contactColumns}
                                    dataSource={filteredContactLists}
                                    pagination={false}
                                    size="small"
                                    bordered={false}
                                    loading={loading || contactListLoading}
                                />
                            </div>
                        </TabPane>

                        <TabPane
                            tab={
                                <span className="inline-flex items-center">
                                    <FileTextOutlined />
                                    <span className="ml-1.5">Templates</span>
                                    {metaConnected && templates.length > 0 && (
                                        <Badge
                                            count={templates.length}
                                            size="small"
                                            style={{
                                                marginLeft: 6,
                                                backgroundColor: "#722ed1",
                                                fontSize: "11px",
                                                height: "16px",
                                                minWidth: "16px",
                                                lineHeight: "16px",
                                                padding: "0 4px",
                                                verticalAlign: "middle",
                                            }}
                                        />
                                    )}
                                </span>
                            }
                            key="templates"
                        >
                            <div className="p-6">
                                {isCheckingInitialConnection ? (
                                    <div className="flex flex-col items-center justify-center p-12 text-center bg-gray-50 rounded-2xl border border-gray-100">
                                        <Spin size="large" />
                                        <div className="text-sm text-gray-500 mt-3">Connecting to WhatsApp Business...</div>
                                    </div>
                                ) : !metaConnected ? (
                                    <div className="flex flex-col items-center justify-center p-12 text-center bg-gray-50 rounded-2xl border border-gray-100">
                                        <div className="w-16 h-16 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center mb-4 text-3xl shadow-sm">
                                            <FileTextOutlined />
                                        </div>
                                        <h3 className="text-xl font-bold text-gray-800 mb-2">WhatsApp Business Not Connected</h3>
                                        <p className="text-gray-500 max-w-md mb-6">
                                            Connect your official WhatsApp Business Account using the button in the header above to create, manage, and submit message templates to Meta.
                                        </p>
                                        <Button
                                            type="primary"
                                            style={{ backgroundColor: "#25D366", borderColor: "#25D366" }}
                                            icon={<MdWhatsapp size={16} />}
                                            onClick={() => {
                                                setConnectMode("coexistence");
                                                setManualConnectOpen(true);
                                            }}
                                            loading={connectingMeta}
                                            className="rounded-xl h-10 px-6 font-medium shadow-sm hover:shadow"
                                        >
                                            Connect WhatsApp Business
                                        </Button>
                                    </div>
                                ) : (
                                    <>
                                        <div className="flex gap-3 mb-4">
                                            <Input
                                                placeholder="Search templates..."
                                                prefix={<SearchOutlined className="text-gray-400" />}
                                                style={{ maxWidth: 300 }}
                                                value={templateSearch}
                                                onChange={(e) => setTemplateSearch(e.target.value)}
                                            />
                                            <Select placeholder="Filter by status" allowClear style={{ width: 150 }} value={templateStatusFilter} onChange={setTemplateStatusFilter}>
                                                <Option value="approved">Approved</Option>
                                                <Option value="pending">Pending</Option>
                                                <Option value="rejected">Rejected</Option>
                                            </Select>
                                            <Select placeholder="Filter by type" allowClear style={{ width: 150 }} value={templateTypeFilter} onChange={setTemplateTypeFilter}>
                                                <Option value="text">Text</Option>
                                                <Option value="image">Image</Option>
                                                <Option value="video">Video</Option>
                                                <Option value="carousel">Carousel</Option>
                                            </Select>
                                        </div>
                                        <Table
                                            rowKey="id"
                                            columns={templateColumns}
                                            dataSource={filteredTemplates}
                                            pagination={false}
                                            size="small"
                                            bordered={false}
                                            loading={loading}
                                        />
                                    </>
                                )}
                            </div>
                        </TabPane>

                        <TabPane
                            tab={
                                <span className="inline-flex items-center">
                                    <SendOutlined />
                                    <span className="ml-1.5">Campaigns</span>
                                    {metaConnected && campaigns.length > 0 && (
                                        <Badge
                                            count={campaigns.length}
                                            size="small"
                                            style={{
                                                marginLeft: 6,
                                                backgroundColor: "#fa8c16",
                                                fontSize: "11px",
                                                height: "16px",
                                                minWidth: "16px",
                                                lineHeight: "16px",
                                                padding: "0 4px",
                                                verticalAlign: "middle",
                                            }}
                                        />
                                    )}
                                </span>
                            }
                            key="campaigns"
                        >
                            <div className="p-6">
                                {isCheckingInitialConnection ? (
                                    <div className="flex flex-col items-center justify-center p-12 text-center bg-gray-50 rounded-2xl border border-gray-100">
                                        <Spin size="large" />
                                        <div className="text-sm text-gray-500 mt-3">Connecting to WhatsApp Business...</div>
                                    </div>
                                ) : !metaConnected ? (
                                    <div className="flex flex-col items-center justify-center p-12 text-center bg-gray-50 rounded-2xl border border-gray-100">
                                        <div className="w-16 h-16 rounded-2xl bg-orange-50 text-orange-600 flex items-center justify-center mb-4 text-3xl shadow-sm">
                                            <SendOutlined />
                                        </div>
                                        <h3 className="text-xl font-bold text-gray-800 mb-2">WhatsApp Business Not Connected</h3>
                                        <p className="text-gray-500 max-w-md mb-6">
                                            Connect your official WhatsApp Business Account using the button in the header above to create, schedule, and launch broadcast campaigns.
                                        </p>
                                        <Button
                                            type="primary"
                                            style={{ backgroundColor: "#25D366", borderColor: "#25D366" }}
                                            icon={<MdWhatsapp size={16} />}
                                            onClick={() => {
                                                setConnectMode("coexistence");
                                                setManualConnectOpen(true);
                                            }}
                                            loading={connectingMeta}
                                            className="rounded-xl h-10 px-6 font-medium shadow-sm hover:shadow"
                                        >
                                            Connect WhatsApp Business
                                        </Button>
                                    </div>
                                ) : (
                                    <div className="space-y-4">
                                        {/* Cost & Delivery Summary Strip */}
                                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3">
                                                <div className="flex items-center justify-between text-xs font-medium text-emerald-800">
                                                    <span>Total Est. Spend (USD)</span>
                                                    <Tooltip title="Estimated Meta WhatsApp Cloud API charges across all campaigns and direct Inbox templates, calculated by template category and recipient country code. Freeform replies inside the 24h customer service window are $0.00.">
                                                        <InfoCircleOutlined className="text-emerald-600 cursor-pointer" />
                                                    </Tooltip>
                                                </div>
                                                <div className="mt-1 text-2xl font-bold text-emerald-700">
                                                    {formatUsdCost(stats.totalCostUsd)}
                                                </div>
                                                <div className="text-[11px] text-emerald-700/80 mt-0.5">
                                                    {stats.billableMessagesCount ?? stats.totalSent} billable · {stats.freeServiceMessagesCount ?? 0} free 24h replies
                                                </div>
                                            </div>
                                            <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3">
                                                <div className="text-xs font-medium text-blue-800">Campaigns Est. Cost</div>
                                                <div className="mt-1 text-2xl font-bold text-blue-700">
                                                    {formatUsdCost(stats.totalCampaignCostUsd)}
                                                </div>
                                                <div className="text-[11px] text-blue-700/80 mt-0.5">
                                                    {stats.totalCampaigns} campaign{stats.totalCampaigns === 1 ? "" : "s"} · {stats.totalSent} sent
                                                </div>
                                            </div>
                                            <div className="rounded-xl border border-purple-200 bg-purple-50/70 px-4 py-3">
                                                <div className="text-xs font-medium text-purple-800">Inbox Templates Est. Cost</div>
                                                <div className="mt-1 text-2xl font-bold text-purple-700">
                                                    {formatUsdCost(stats.totalInboxCostUsd)}
                                                </div>
                                                <div className="text-[11px] text-purple-700/80 mt-0.5">
                                                    24h service window replies are $0.00
                                                </div>
                                            </div>
                                            <div className="rounded-xl border border-orange-200 bg-orange-50/70 px-4 py-3">
                                                <div className="text-xs font-medium text-orange-800">Delivery Rate</div>
                                                <div className="mt-1 text-2xl font-bold text-orange-700">
                                                    {stats.deliveryRate}
                                                </div>
                                                <div className="text-[11px] text-orange-700/80 mt-0.5">
                                                    {stats.totalDelivered} delivered · {stats.totalFailed} failed
                                                </div>
                                            </div>
                                        </div>

                                        <Table
                                            rowKey="id"
                                            columns={campaignColumns}
                                            dataSource={campaigns}
                                            pagination={false}
                                            size="small"
                                            bordered={false}
                                            scroll={{ x: 960 }}
                                            loading={loading}
                                        />
                                    </div>
                                )}
                            </div>
                        </TabPane>
                    </Tabs>
                </Card>
            </div>

            <Modal
                title={<span><TeamOutlined className="mr-2 text-blue-500" />Create Contact List</span>}
                open={contactModal}
                onCancel={() => { setContactModal(false); setContactSource(null); }}
                footer={null}
                width={500}
            >
                {!contactSource ? (
                    <div className="space-y-3 py-4">
                        <p className="text-gray-500 text-sm mb-4">How would you like to import contacts?</p>
                        <button
                            onClick={() => setContactSource("csv")}
                            className="w-full flex items-center gap-4 p-4 rounded-xl border-2 border-gray-200 hover:border-blue-400 hover:bg-blue-50 transition-all text-left cursor-pointer bg-white"
                        >
                            <div className="w-12 h-12 rounded-xl bg-blue-100 flex items-center justify-center">
                                <CloudUploadOutlined className="text-blue-500 text-xl" />
                            </div>
                            <div>
                                <div className="font-semibold text-gray-800">Upload File</div>
                                <div className="text-xs text-gray-500">Import contacts from text, CSV, Excel, or Word</div>
                            </div>
                        </button>
                        <button
                            type="button"
                            disabled
                            className="w-full flex items-center gap-4 p-4 rounded-xl border-2 border-gray-200 text-left bg-gray-50 opacity-60 cursor-not-allowed"
                        >
                            <div className="w-12 h-12 rounded-xl bg-green-100 flex items-center justify-center">
                                <FormOutlined className="text-green-500 text-xl" />
                            </div>
                            <div>
                                <div className="font-semibold text-gray-800">Export from Forms</div>
                                <div className="text-xs text-gray-500">Disabled here for now. Export directly from the Forms page.</div>
                            </div>
                        </button>
                    </div>
                ) : (
                    <div className="space-y-4 py-2">
                        <Form layout="vertical">
                            <Form.Item label="List Name" required>
                                <Input placeholder="E.g. VIP Guests March" value={contactForm.name} onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })} />
                            </Form.Item>
                            <Form.Item label="Tags (comma separated)">
                                <Input placeholder="vip, hotel" value={contactForm.tags} onChange={(e) => setContactForm({ ...contactForm, tags: e.target.value })} />
                            </Form.Item>
                            {contactSource === "csv" && (
                                <Form.Item label="Upload File">
                                    <Dragger
                                        accept=".csv,.txt,.tsv,.xlsx,.docx"
                                        className="rounded-xl"
                                        fileList={csvFile ? [{ uid: '-1', name: csvFile.name, status: 'done' } as UploadFile] : []}
                                        beforeUpload={(file) => {
                                            setCsvFile(file);
                                            return false;
                                        }}
                                        onRemove={() => {
                                            setCsvFile(null);
                                            return true;
                                        }}
                                    >
                                        <p className="text-4xl mb-2">📂</p>
                                        <p className="font-medium">Click or drag a contact file here</p>
                                        <p className="text-gray-400 text-xs">Supports .csv, .txt, .tsv, .xlsx, .docx · Max 10MB</p>
                                        <p className="text-gray-400 text-xs">Smart auto-detection recognizes phone, mobile, tel, WhatsApp, guest name, split first/last names, and email columns—even with custom or non-English headers.</p>
                                    </Dragger>
                                </Form.Item>
                            )}
                            {contactSource === "form" && (
                                <Form.Item label="Form ID" required>
                                    <Input placeholder="Enter JotForm/Form ID" value={contactForm.formId} onChange={(e) => setContactForm({ ...contactForm, formId: e.target.value })} />
                                </Form.Item>
                            )}
                        </Form>
                        <div className="flex gap-2 justify-end">
                            <Button onClick={() => setContactSource(null)}>Back</Button>
                            <Button type="primary" icon={contactSource === "csv" ? <UploadOutlined /> : <FormOutlined />} onClick={createContactList}>
                                {contactSource === "csv" ? "Import Contacts" : "Export from Form"}
                            </Button>
                        </div>
                    </div>
                )}
            </Modal>

            <Modal
                title={<span><EditOutlined className="mr-2 text-blue-500" />Edit Contact List</span>}
                open={contactEditModal}
                onCancel={closeContactEditModal}
                onOk={() => { void saveEditedContactList(); }}
                confirmLoading={contactEditLoading}
                okText="Save Changes"
                width={1040}
            >
                <div className="space-y-4 py-2">
                    <div
                        className="rounded-2xl border border-blue-100 p-4 sm:p-5"
                        style={{ background: "linear-gradient(135deg, #f8fbff 0%, #ffffff 55%, #f5f9ff 100%)" }}
                    >
                        <Form layout="vertical">
                            <Row gutter={[16, 8]} align="middle">
                                <Col xs={24} lg={11}>
                                    <Form.Item label="List Name" required className="mb-3">
                                        <Input
                                            size="large"
                                            placeholder="E.g. VIP Guests March"
                                            value={contactForm.name}
                                            onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
                                        />
                                    </Form.Item>
                                </Col>
                                <Col xs={24} lg={13}>
                                    <Form.Item label="Tags (comma separated)" className="mb-3">
                                        <Input
                                            size="large"
                                            placeholder="vip, hotel"
                                            value={contactForm.tags}
                                            onChange={(e) => setContactForm({ ...contactForm, tags: e.target.value })}
                                        />
                                    </Form.Item>
                                </Col>
                            </Row>
                        </Form>

                        <div className="grid gap-3 sm:grid-cols-3">
                            <div className="rounded-2xl border border-white bg-white/80 px-4 py-3 shadow-sm">
                                <div className="text-xs font-medium uppercase tracking-wide text-gray-400">Contacts</div>
                                <div className="mt-1 text-2xl font-semibold text-gray-900">{contactEditRows.length}</div>
                                <div className="text-xs text-gray-500">Rows in this list</div>
                            </div>
                            <div className="rounded-2xl border border-white bg-white/80 px-4 py-3 shadow-sm">
                                <div className="text-xs font-medium uppercase tracking-wide text-gray-400">Custom Fields</div>
                                <div className="mt-1 text-2xl font-semibold text-gray-900">{contactEditVariableKeys.length}</div>
                                <div className="text-xs text-gray-500">Imported columns preserved</div>
                            </div>
                            <div className="rounded-2xl border border-white bg-white/80 px-4 py-3 shadow-sm">
                                <div className="text-xs font-medium uppercase tracking-wide text-gray-400">Editing Mode</div>
                                <div className="mt-1 text-sm font-semibold text-gray-900">Structured contact editor</div>
                                <div className="text-xs text-gray-500">Default details plus all detected custom fields</div>
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-col gap-3 rounded-2xl border border-gray-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                            <div className="text-base font-semibold text-gray-900">Contacts</div>
                            <div className="text-sm text-gray-500">Each contact now has a cleaner card layout. Expand cards to update all fields.</div>
                        </div>
                        <Button type="primary" icon={<PlusOutlined />} onClick={addContactEditRow} style={{ background: "#1677ff" }}>
                            Add Contact
                        </Button>
                    </div>

                    {contactEditVariableKeys.length ? (
                        <div className="rounded-2xl border border-gray-200 bg-gray-50/80 p-4">
                            <div className="mb-2 text-sm font-semibold text-gray-800">Detected Custom Fields</div>
                            <div className="mb-3 text-xs text-gray-500">These imported columns are preserved for every contact and shown inside each card.</div>
                            <div className="flex flex-wrap gap-2">
                                {contactEditVariableKeys.slice(0, 10).map((key) => (
                                    <Tag key={key} color="blue" className="rounded-full px-2 py-1">
                                        {formatContactFieldLabel(key)}
                                    </Tag>
                                ))}
                                {contactEditVariableKeys.length > 10 ? (
                                    <Tag color="default" className="rounded-full px-2 py-1">
                                        +{contactEditVariableKeys.length - 10} more
                                    </Tag>
                                ) : null}
                            </div>
                        </div>
                    ) : null}

                    <div className="max-h-[500px] overflow-auto rounded-2xl border border-gray-200 bg-gray-50/60 p-3 sm:p-4">
                        <div className="space-y-4">
                            {contactEditRows.map((row, index) => {
                                const isExpanded = expandedContactEditCards.includes(index);
                                const filledCustomFieldCount = getFilledCustomFieldCount(row);
                                const title = row.name?.trim() || `Contact ${index + 1}`;

                                return (
                                    <div
                                        key={`${row.id || "new"}-${index}`}
                                        className="overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-sm transition-shadow hover:shadow-md"
                                    >
                                        <div className="flex flex-col gap-3 border-b border-gray-100 px-4 py-4 sm:px-5">
                                            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                                                <div className="flex items-start gap-3">
                                                    <div
                                                        className="flex h-11 w-11 items-center justify-center rounded-2xl text-sm font-semibold text-white shadow-sm"
                                                        style={{ background: "linear-gradient(135deg, #1677ff 0%, #69b1ff 100%)" }}
                                                    >
                                                        {index + 1}
                                                    </div>
                                                    <div>
                                                        <div className="text-base font-semibold text-gray-900">{title}</div>
                                                        <div className="mt-1 text-sm text-gray-500">{getContactPreviewText(row)}</div>
                                                        <div className="mt-2 flex flex-wrap gap-2">
                                                            <Tag color="blue" className="rounded-full px-2 py-1">Basic Fields</Tag>
                                                            {contactEditVariableKeys.length ? (
                                                                <Tag color={filledCustomFieldCount ? "cyan" : "default"} className="rounded-full px-2 py-1">
                                                                    {filledCustomFieldCount}/{contactEditVariableKeys.length} custom fields filled
                                                                </Tag>
                                                            ) : null}
                                                        </div>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-2 self-end sm:self-start">
                                                    <Button
                                                        size="small"
                                                        icon={isExpanded ? <UpOutlined /> : <DownOutlined />}
                                                        onClick={() => toggleContactEditCard(index)}
                                                    >
                                                        {isExpanded ? "Collapse" : "Expand"}
                                                    </Button>
                                                    <Button
                                                        size="small"
                                                        danger
                                                        icon={<DeleteOutlined />}
                                                        disabled={contactEditRows.length === 1}
                                                        onClick={() => removeContactEditRow(index)}
                                                    />
                                                </div>
                                            </div>
                                        </div>

                                        {isExpanded ? (
                                            <div className="space-y-5 px-4 py-4 sm:px-5 sm:py-5">
                                                <div>
                                                    <div className="mb-3 text-sm font-semibold text-gray-800">Primary Details</div>
                                                    <Row gutter={[14, 14]}>
                                                        <Col xs={24} md={8}>
                                                            <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                                                                <UserOutlined />
                                                                Name
                                                            </div>
                                                            <Input
                                                                size="large"
                                                                placeholder="Contact name"
                                                                value={row.name}
                                                                onChange={(e) => updateContactEditRow(index, { name: e.target.value })}
                                                            />
                                                        </Col>
                                                        <Col xs={24} md={8}>
                                                            <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                                                                <PhoneOutlined />
                                                                Phone
                                                            </div>
                                                            <Input
                                                                size="large"
                                                                placeholder="e.g. +122233344455"
                                                                value={row.phone}
                                                                onChange={(e) => updateContactEditRow(index, { phone: e.target.value })}
                                                            />
                                                        </Col>
                                                        <Col xs={24} md={8}>
                                                            <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                                                                <MailOutlined />
                                                                Email
                                                            </div>
                                                            <Input
                                                                size="large"
                                                                placeholder="Email address"
                                                                value={row.email || ""}
                                                                onChange={(e) => updateContactEditRow(index, { email: e.target.value })}
                                                            />
                                                        </Col>
                                                    </Row>
                                                </div>

                                                {contactEditVariableKeys.length ? (
                                                    <div className="rounded-2xl border border-gray-200 bg-gray-50/80 p-4">
                                                        <div className="mb-1 text-sm font-semibold text-gray-800">Custom Fields</div>
                                                        <div className="mb-4 text-xs text-gray-500">Imported values stay attached to this contact and can be edited here.</div>
                                                        <Row gutter={[14, 14]}>
                                                            {contactEditVariableKeys.map((key) => (
                                                                <Col xs={24} md={12} xl={8} key={key}>
                                                                    <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                                                                        {formatContactFieldLabel(key)}
                                                                    </div>
                                                                    <Input
                                                                        size="large"
                                                                        placeholder={formatContactFieldLabel(key)}
                                                                        value={row.variables?.[key] || ""}
                                                                        onChange={(e) => updateContactEditVariable(index, key, e.target.value)}
                                                                    />
                                                                </Col>
                                                            ))}
                                                        </Row>
                                                    </div>
                                                ) : null}
                                            </div>
                                        ) : null}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            </Modal>

            <Modal
                title={<span><FileTextOutlined className="mr-2 text-purple-500" />{editingTemplate ? `Edit Template: ${editingTemplate.name}` : "Create Template"}</span>}
                open={templateModal}
                onCancel={closeTemplateModal}
                closable={!submittingTemplate}
                maskClosable={!submittingTemplate}
                width="min(1120px, calc(100vw - 24px))"
                footer={null}
            >
                <Row gutter={[24, 24]} align="top">
                    <Col xs={24} lg={14}>
                        <div
                            className="space-y-4 pr-1 lg:pr-3"
                            style={{ maxHeight: "calc(100vh - 220px)", overflowY: "auto" }}
                        >
                            <Form layout="vertical">
                                <Form.Item
                                    label="Template Name"
                                    required
                                    extra={editingTemplate ? "Template name cannot be modified after creation" : undefined}
                                >
                                    <Input
                                        placeholder="E.g. Welcome Message"
                                        value={newTemplate.name}
                                        disabled={Boolean(editingTemplate)}
                                        onChange={(e) => setNewTemplate({ ...newTemplate, name: e.target.value })}
                                    />
                                </Form.Item>
                                <Form.Item label="Template Type">
                                    <Select
                                        value={newTemplate.category}
                                        onChange={updateTemplateCategory}
                                    >
                                        <Option value="utility">Utility</Option>
                                        <Option value="marketing">Marketing</Option>
                                        <Option value="authentication">Authentication</Option>
                                        <Option value="service">Service</Option>
                                    </Select>
                                </Form.Item>
                                {hasCopyCodeButton ? (
                                    <Alert
                                        showIcon
                                        type="info"
                                        message={`Copy offer code templates are safest as Marketing. Use a fixed code up to ${COPY_CODE_MAX_LENGTH} characters; WhatsApp controls the button label.`}
                                    />
                                ) : null}
                                {newTemplate.category === "authentication" ? (
                                    <Alert
                                        showIcon
                                        type="warning"
                                        message="Authentication templates cannot include variables like {{name}}. Use Utility or Marketing if you need contact fields."
                                    />
                                ) : null}
                                <Form.Item
                                    label="Media Type"
                                    extra={editingTemplate ? "Media type cannot be modified after creation" : undefined}
                                >
                                    <Select
                                        value={newTemplate.type}
                                        disabled={Boolean(editingTemplate)}
                                        onChange={updateTemplateType}
                                    >
                                        <Option value="text"><FileTextOutlined className="mr-2" />Text</Option>
                                        <Option value="image"><PictureOutlined className="mr-2" />Image</Option>
                                        <Option value="video"><VideoCameraOutlined className="mr-2" />Video</Option>
                                        <Option value="carousel"><AppstoreOutlined className="mr-2" />Carousel</Option>
                                    </Select>
                                </Form.Item>
                                {(newTemplate.type === "image" || newTemplate.type === "video") && (
                                    <Form.Item
                                        label={`Upload ${newTemplate.type === "image" ? "Image" : "Video"}`}
                                        required={!editingTemplate?.mediaUrl}
                                        extra={getTemplateMediaHelpText(newTemplate.type)}
                                    >
                                        {editingTemplate?.mediaUrl && !newTemplate.mediaFile && (
                                            <div className="mb-2 flex items-center gap-2 text-xs text-green-700 bg-green-50 p-2 rounded border border-green-200">
                                                <CheckCircleOutlined /> Current {newTemplate.type} retained (upload new file to replace)
                                            </div>
                                        )}
                                        <Upload
                                            accept={getTemplateMediaAccept(newTemplate.type)}
                                            beforeUpload={(file) => {
                                                const mediaError = getTemplateMediaValidationError(file as File, newTemplate.type as "image" | "video");
                                                if (mediaError) {
                                                    message.error(mediaError);
                                                    return false;
                                                }
                                                setNewTemplate((prev) => ({ ...prev, mediaFile: file as File }));
                                                return false;
                                            }}
                                            onRemove={() => {
                                                setNewTemplate((prev) => ({ ...prev, mediaFile: null }));
                                            }}
                                            maxCount={1}
                                            fileList={getUploadFileList(newTemplate.mediaFile)}
                                        >
                                            <Button icon={<UploadOutlined />}>
                                                {editingTemplate?.mediaUrl ? "Replace File" : "Choose File"}
                                            </Button>
                                        </Upload>
                                    </Form.Item>
                                )}
                                {newTemplate.type === "text" && (
                                    <Form.Item
                                        label="Header (Optional)"
                                        extra="Optional text headline shown at the top of your message in bold (max 60 characters)."
                                    >
                                        <Input
                                            maxLength={60}
                                            showCount
                                            placeholder="e.g. Special Announcement or Welcome"
                                            value={newTemplate.headerText}
                                            onChange={(e) => setNewTemplate({ ...newTemplate, headerText: e.target.value })}
                                        />
                                    </Form.Item>
                                )}
                                {newTemplate.type !== "carousel" && (
                                    <Form.Item label="Message Content" required>
                                        <div className="space-y-3">
                                            <TextArea
                                                ref={templateContentRef}
                                                rows={5}
                                                placeholder={"Hi {{name}}, your booking is confirmed."}
                                                value={newTemplate.content}
                                                onChange={handleTemplateContentChange}
                                                onSelect={rememberTemplateContentCaret}
                                                onKeyUp={rememberTemplateContentCaret}
                                                onClick={rememberTemplateContentCaret}
                                                onBlur={rememberTemplateContentCaret}
                                            />
                                            {hasTrailingVariable && (
                                                <Alert
                                                    showIcon
                                                    type="warning"
                                                    message="Meta WhatsApp Restriction: Trailing Variable Detected"
                                                    description={(
                                                        <div className="space-y-1 text-xs">
                                                            <div>
                                                                WhatsApp Meta requires closing static text after the last variable. Templates ending with a variable like <code>{"{{name}}"}</code> will be rejected by Meta.
                                                            </div>
                                                            <div>
                                                                <strong>Fix:</strong> Add closing static words after the variable, e.g. <code>{"{{name}}, thank you for reaching out!"}</code> instead of <code>{"{{name}}"}</code>.
                                                            </div>
                                                        </div>
                                                    )}
                                                />
                                            )}
                                            <Alert
                                                showIcon
                                                type="info"
                                                message="Insert only supported contact parameters"
                                                description={(
                                                    <div className="space-y-3">
                                                        <div>
                                                            These values are filled from each contact when the campaign sends. Unsupported tokens are blocked so Meta does not reject the template.
                                                        </div>
                                                        <div className="flex flex-wrap gap-2">
                                                            {TEMPLATE_VARIABLE_SUGGESTIONS.map((item) => (
                                                                <Button
                                                                    key={item.token}
                                                                    size="small"
                                                                    disabled={newTemplate.category === "authentication"}
                                                                    onMouseDown={(event) => event.preventDefault()}
                                                                    onClick={() => insertTemplateVariable(item.token)}
                                                                >
                                                                    Insert {"{{" + item.token + "}}"}
                                                                </Button>
                                                            ))}
                                                        </div>
                                                        <div className="text-xs text-gray-600">
                                                            Supported: <code>{"{{name}}"}</code>, <code>{"{{firstname}}"}</code>, <code>{"{{lastname}}"}</code>, <code>{"{{email}}"}</code>, and <code>{"{{phone}}"}</code>. Custom imported fields are allowed if they look like <code>{"{{booking_id}}"}</code>.
                                                        </div>
                                                        {invalidTemplatePlaceholders.length ? (
                                                            <div className="space-y-2">
                                                                <div className="text-xs font-medium text-red-600">These parameters will be rejected</div>
                                                                <div className="flex flex-wrap gap-2">
                                                                    {invalidTemplatePlaceholders.map((token) => (
                                                                        <Tag key={token} color="error">{"{{" + token + "}}"}</Tag>
                                                                    ))}
                                                                </div>
                                                            </div>
                                                        ) : null}
                                                        {extractedTemplateVariables.length ? (
                                                            <div className="space-y-2">
                                                                <div className="text-xs font-medium text-gray-700">Detected variables</div>
                                                                <div className="flex flex-wrap gap-2">
                                                                    {extractedTemplateVariables.map((token) => (
                                                                        <Tooltip key={token} title={getTemplateVariableHelpText(token)}>
                                                                            <Tag color={canonicalizeTemplateVariableToken(token) ? "purple" : "error"}>{"{{" + token + "}}"}</Tag>
                                                                        </Tooltip>
                                                                    ))}
                                                                </div>
                                                            </div>
                                                        ) : null}
                                                    </div>
                                                )}
                                            />
                                        </div>
                                    </Form.Item>
                                )}
                                {newTemplate.type !== "carousel" && (
                                    <Form.Item
                                        label="Footer (Optional)"
                                        extra="Optional short, muted text shown at the bottom of the message bubble (max 60 characters)."
                                    >
                                        <Input
                                            maxLength={60}
                                            showCount
                                            placeholder="e.g. Reply STOP to opt out"
                                            value={newTemplate.footerText}
                                            onChange={(e) => setNewTemplate({ ...newTemplate, footerText: e.target.value })}
                                        />
                                    </Form.Item>
                                )}
                                {newTemplate.type === "carousel" && (
                                    <>
                                        <Form.Item label="Intro Text">
                                            <div className="space-y-3">
                                                <TextArea
                                                    ref={templateContentRef}
                                                    rows={3}
                                                    placeholder="Optional text above the carousel"
                                                    value={newTemplate.content}
                                                    onChange={handleTemplateContentChange}
                                                    onSelect={rememberTemplateContentCaret}
                                                    onKeyUp={rememberTemplateContentCaret}
                                                    onClick={rememberTemplateContentCaret}
                                                    onBlur={rememberTemplateContentCaret}
                                                />
                                                <Alert
                                                    showIcon
                                                    type="info"
                                                    message="Variable tips"
                                                    description={(
                                                        <div className="space-y-2">
                                                            <div>
                                                                Carousel intro text supports the same contact variables, such as <code>{"{{name}}"}</code>. Card text must stay static.
                                                            </div>
                                                            <div className="flex flex-wrap gap-2">
                                                                {TEMPLATE_VARIABLE_SUGGESTIONS.map((item) => (
                                                                    <Button
                                                                        key={item.token}
                                                                        size="small"
                                                                        disabled={newTemplate.category === "authentication"}
                                                                        onMouseDown={(event) => event.preventDefault()}
                                                                        onClick={() => insertTemplateVariable(item.token)}
                                                                    >
                                                                        Insert {"{{" + item.token + "}}"}
                                                                    </Button>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    )}
                                                />
                                            </div>
                                        </Form.Item>
                                        <div className="space-y-3">
                                            {newTemplate.carouselItems.map((item, index) => (
                                                <Card key={item.id} size="small" title={`Card ${index + 1}`}>
                                                    <div className="space-y-3">
                                                        {item.mediaUrl && !item.file && (
                                                            <div className="flex items-center gap-2 text-xs text-green-700 bg-green-50 p-2 rounded border border-green-200">
                                                                <CheckCircleOutlined /> Current image retained (upload new file to replace)
                                                            </div>
                                                        )}
                                                        <Upload
                                                            accept={getTemplateMediaAccept("carousel")}
                                                            beforeUpload={(file) => {
                                                                const mediaError = getTemplateMediaValidationError(file as File, "carousel");
                                                                if (mediaError) {
                                                                    message.error(mediaError);
                                                                    return false;
                                                                }
                                                                updateCarouselItem(item.id, { file: file as File });
                                                                return false;
                                                            }}
                                                            onRemove={() => {
                                                                updateCarouselItem(item.id, { file: null });
                                                            }}
                                                            maxCount={1}
                                                            fileList={getUploadFileList(item.file)}
                                                        >
                                                            <Button icon={<UploadOutlined />}>
                                                                {item.mediaUrl ? "Replace Card Image" : "Upload Card Image"}
                                                            </Button>
                                                        </Upload>
                                                        <TextArea
                                                            rows={3}
                                                            placeholder="Card text"
                                                            value={item.text}
                                                            onChange={(e) => updateCarouselItem(item.id, { text: e.target.value })}
                                                        />
                                                        <div className="space-y-2">
                                                            <div className="text-xs font-medium text-gray-600">Card buttons</div>
                                                            {(item.buttons || []).map((button, buttonIndex) => (
                                                                <div key={button.id} className="space-y-2 rounded-xl border border-gray-200 p-3">
                                                                    <Select
                                                                        value={getButtonActionValue(button)}
                                                                        onChange={(value) => updateCarouselButtonActionAtIndex(buttonIndex, value as "phone_number" | "url_static" | "url_dynamic")}
                                                                        className="w-full"
                                                                    >
                                                                        <Option value="phone_number">Call phone number</Option>
                                                                        <Option value="url_static">Visit website (static)</Option>
                                                                        <Option value="url_dynamic">Visit website (dynamic)</Option>
                                                                    </Select>
                                                                    {button.type === "phone_number" && (
                                                                        <Row gutter={12}>
                                                                            <Col span={12}>
                                                                                <Input
                                                                                    placeholder="Button label"
                                                                                    value={button.text}
                                                                                    onChange={(e) => updateCarouselCardButton(item.id, button.id, { text: e.target.value })}
                                                                                />
                                                                            </Col>
                                                                            <Col span={12}>
                                                                                <Input
                                                                                    placeholder="e.g. +122233344455"
                                                                                    value={button.phoneNumber}
                                                                                    onChange={(e) => updateCarouselCardButton(item.id, button.id, { phoneNumber: e.target.value })}
                                                                                />
                                                                            </Col>
                                                                        </Row>
                                                                    )}
                                                                    {button.type === "url" && (
                                                                        <>
                                                                            <Input
                                                                                placeholder="Button label"
                                                                                value={button.text}
                                                                                onChange={(e) => updateCarouselCardButton(item.id, button.id, { text: e.target.value })}
                                                                            />
                                                                            <Input
                                                                                placeholder="https://example.com/path"
                                                                                value={button.url}
                                                                                onChange={(e) => updateCarouselCardButton(item.id, button.id, { url: e.target.value })}
                                                                            />
                                                                            {button.urlType === "dynamic" ? (
                                                                                <Input
                                                                                    placeholder="{{booking_id}} or offer/{{promo_code}}"
                                                                                    value={button.urlSuffix}
                                                                                    onChange={(e) => updateCarouselCardButton(item.id, button.id, { urlSuffix: e.target.value })}
                                                                                />
                                                                            ) : null}
                                                                        </>
                                                                    )}
                                                                    <div className="flex justify-end">
                                                                        <Button
                                                                            danger
                                                                            size="small"
                                                                            icon={<DeleteOutlined />}
                                                                            onClick={() => removeCarouselButtonAtIndex(buttonIndex)}
                                                                        >
                                                                            Remove from all cards
                                                                        </Button>
                                                                    </div>
                                                                </div>
                                                            ))}
                                                        </div>
                                                        <div className="flex justify-end">
                                                            <Button
                                                                danger
                                                                icon={<DeleteOutlined />}
                                                                disabled={newTemplate.carouselItems.length <= CAROUSEL_MIN_CARDS}
                                                                onClick={() => removeCarouselItem(item.id)}
                                                            >
                                                                Remove Card
                                                            </Button>
                                                        </div>
                                                    </div>
                                                </Card>
                                            ))}
                                            <Button
                                                type="dashed"
                                                block
                                                icon={<PlusOutlined />}
                                                onClick={addCarouselButtonsToAllCards}
                                                disabled={newTemplate.carouselItems.some((item) => (item.buttons || []).length >= CAROUSEL_MAX_BUTTONS)}
                                            >
                                                Add Button To All Cards
                                            </Button>
                                            <Button
                                                type="dashed"
                                                block
                                                icon={<PlusOutlined />}
                                                onClick={addCarouselItem}
                                                disabled={newTemplate.carouselItems.length >= CAROUSEL_MAX_CARDS}
                                            >
                                                Add Carousel Card
                                            </Button>
                                        </div>
                                    </>
                                )}
                                {newTemplate.type !== "carousel" && (
                                    <Form.Item label="Call To Action Buttons">
                                        <div className="space-y-3">
                                            {newTemplate.buttons.length === 0 ? (
                                                <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50 px-4 py-3 text-sm text-gray-500">
                                                    Add up to 3 CTA buttons. Supported types: Phone Number, Static URL, Dynamic URL, and Copy Code.
                                                </div>
                                            ) : null}
                                            {newTemplate.buttons.map((button, index) => (
                                                <Card key={button.id} size="small" title={`CTA Button ${index + 1}`}>
                                                    <div className="space-y-3">
                                                        <Select
                                                            value={getButtonActionValue(button)}
                                                            onChange={(value) => updateTemplateButtonAction(button.id, value)}
                                                            className="w-full"
                                                        >
                                                            <Option value="phone_number">Call phone number</Option>
                                                            <Option value="url_static">Visit website (static)</Option>
                                                            <Option value="url_dynamic">Visit website (dynamic)</Option>
                                                            <Option value="copy_code">Copy offer code</Option>
                                                        </Select>

                                                        {button.type === "phone_number" && (
                                                            <Row gutter={12}>
                                                                <Col span={12}>
                                                                    <Input
                                                                        placeholder="Button label"
                                                                        value={button.text}
                                                                        onChange={(e) => updateTemplateButton(button.id, { text: e.target.value })}
                                                                    />
                                                                </Col>
                                                                <Col span={12}>
                                                                    <Input
                                                                        placeholder="e.g. +122233344455"
                                                                        value={button.phoneNumber}
                                                                        onChange={(e) => updateTemplateButton(button.id, { phoneNumber: e.target.value })}
                                                                    />
                                                                </Col>
                                                            </Row>
                                                        )}

                                                        {button.type === "url" && (
                                                            <>
                                                                <Input
                                                                    placeholder="Button label"
                                                                    value={button.text}
                                                                    onChange={(e) => updateTemplateButton(button.id, { text: e.target.value })}
                                                                />
                                                                <Input
                                                                    placeholder="https://example.com/path"
                                                                    value={button.url}
                                                                    onChange={(e) => updateTemplateButton(button.id, { url: e.target.value })}
                                                                />
                                                                {button.urlType === "dynamic" ? (
                                                                    <Input
                                                                        placeholder="{{booking_id}} or offer/{{promo_code}}"
                                                                        value={button.urlSuffix}
                                                                        onChange={(e) => updateTemplateButton(button.id, { urlSuffix: e.target.value })}
                                                                    />
                                                                ) : null}
                                                            </>
                                                        )}

                                                        {button.type === "copy_code" && (
                                                            <Input
                                                                placeholder={`Fixed offer code, e.g. SUMMER20 (${COPY_CODE_MAX_LENGTH} max)`}
                                                                value={button.offerCode}
                                                                onChange={(e) => updateTemplateButton(button.id, { offerCode: e.target.value })}
                                                                maxLength={COPY_CODE_MAX_LENGTH}
                                                                showCount
                                                            />
                                                        )}

                                                        <div className="flex justify-end">
                                                            <Button
                                                                danger
                                                                icon={<DeleteOutlined />}
                                                                onClick={() => removeTemplateButton(button.id)}
                                                            >
                                                                Remove Button
                                                            </Button>
                                                        </div>
                                                    </div>
                                                </Card>
                                            ))}
                                            <Button
                                                type="dashed"
                                                block
                                                icon={<PlusOutlined />}
                                                onClick={addTemplateButton}
                                                disabled={newTemplate.buttons.length >= 3}
                                            >
                                                Add CTA Button
                                            </Button>
                                        </div>
                                    </Form.Item>
                                )}
                                {newTemplate.type === "carousel" && (
                                    <Alert
                                        type="info"
                                        showIcon
                                        message="Each carousel card needs 1-2 buttons (website or phone). All cards must use the same button types in the same order."
                                    />
                                )}
                            </Form>
                            <div className="sticky bottom-0 bg-white pt-2">
                                <div className="flex gap-2 justify-end">
                                    <Button onClick={closeTemplateModal} disabled={submittingTemplate}>
                                        Cancel
                                    </Button>
                                    <Button
                                        type="primary"
                                        style={{ backgroundColor: '#3b5998' }}
                                        loading={submittingTemplate}
                                        disabled={submittingTemplate}
                                        onClick={createTemplate}
                                    >
                                        {submittingTemplate
                                            ? "Submitting to Meta..."
                                            : editingTemplate
                                                ? "Save & Resubmit to Meta"
                                                : "Submit for Approval"}
                                    </Button>
                                </div>
                            </div>
                        </div>
                    </Col>
                    <Col xs={24} lg={10}>
                        <div className="lg:sticky lg:top-0">
                            <div className="text-sm font-medium text-gray-600 mb-2 flex items-center gap-2"><EyeOutlined />Live Preview</div>
                            <WhatsAppPreview
                                content={newTemplate.content}
                                type={newTemplate.type}
                                headerText={newTemplate.type === "text" ? newTemplate.headerText : undefined}
                                footerText={newTemplate.footerText}
                                mediaSrc={templateMediaPreviewUrl}
                                mediaLabel={newTemplate.mediaFile?.name}
                                carouselItems={liveCarouselPreviewItems}
                                buttons={liveButtonPreviewItems}
                            />
                        </div>
                    </Col>
                </Row>
            </Modal>

            <Modal
                title={
                    <div className="flex flex-wrap items-center justify-between gap-3 pr-6">
                        <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-[#128C7E] flex items-center justify-center text-lg">
                                <MdWhatsapp />
                            </div>
                            <div>
                                <span className="font-bold text-gray-900 text-base">{selectedTemplate?.name}</span>
                                <span className="ml-2 text-xs text-gray-400 font-mono">ID: #{selectedTemplate?.id}</span>
                            </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                            {selectedTemplate && <StatusTag status={selectedTemplate.status} />}
                            {selectedTemplate && <Tag color="geekblue" className="capitalize m-0">{selectedTemplate.category}</Tag>}
                            {selectedTemplate && <Tag className="capitalize m-0">{selectedTemplate.type}</Tag>}
                            {selectedTemplate?.language && (
                                <Tag className="m-0 uppercase font-mono text-[11px]">{selectedTemplate.language}</Tag>
                            )}
                        </div>
                    </div>
                }
                open={templatePreviewModal}
                onCancel={() => setTemplatePreviewModal(false)}
                width="min(1080px, calc(100vw - 32px))"
                centered
                footer={
                    <div className="flex items-center justify-between">
                        <div className="text-xs text-gray-400">
                            {selectedTemplate?.createdAt ? `Created ${dayjs(selectedTemplate.createdAt).format("MMM D, YYYY [at] HH:mm")}` : ""}
                        </div>
                        <Space>
                            <Button onClick={() => setTemplatePreviewModal(false)}>Close</Button>
                            {selectedTemplate && (
                                <Tooltip title={isTemplateEditable(selectedTemplate) ? "Edit and modify this template" : "Templates currently in review by Meta cannot be modified"}>
                                    <Button
                                        type="primary"
                                        icon={<EditOutlined />}
                                        disabled={!isTemplateEditable(selectedTemplate)}
                                        onClick={() => {
                                            const tmpl = selectedTemplate;
                                            setTemplatePreviewModal(false);
                                            openEditTemplate(tmpl);
                                        }}
                                    >
                                        Edit Template
                                    </Button>
                                </Tooltip>
                            )}
                        </Space>
                    </div>
                }
            >
                {selectedTemplate && (
                    <div className="py-1">
                        <Row gutter={[24, 24]} className="items-start">
                            {/* Left Column: Details, Status, Message Body, Variables, Cards */}
                            <Col xs={24} lg={14}>
                                <div className="space-y-4">
                                    {/* Meta Submission Status Banner */}
                                    {selectedTemplate.metaSubmissionStatus === "submitted" ? (
                                        <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 flex items-start gap-3">
                                            <CloudUploadOutlined className="text-blue-600 text-lg mt-0.5" />
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="font-semibold text-blue-900 text-sm">Submitted to WhatsApp Meta for Approval</span>
                                                    <MetaSubmissionTag status={selectedTemplate.metaSubmissionStatus} />
                                                </div>
                                                <div className="mt-1 text-xs text-blue-800 leading-relaxed">
                                                    {selectedTemplate.externalId ? (
                                                        <span>Meta Template ID: <code className="bg-blue-100 text-blue-900 px-1.5 py-0.5 rounded font-mono font-semibold">{selectedTemplate.externalId}</code>. </span>
                                                    ) : null}
                                                    Meta review is currently pending. Status updates automatically upon approval.
                                                </div>
                                            </div>
                                        </div>
                                    ) : selectedTemplate.metaSubmissionStatus === "failed" ? (
                                        <div className="rounded-xl border border-rose-200 bg-rose-50/80 p-3.5 flex items-start gap-3">
                                            <CloseCircleOutlined className="text-rose-600 text-lg mt-0.5" />
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="font-semibold text-rose-900 text-sm">Meta Submission Failed / Rejected</span>
                                                    <MetaSubmissionTag status={selectedTemplate.metaSubmissionStatus} />
                                                </div>
                                                <div className="mt-1 text-xs text-rose-800 leading-relaxed font-mono bg-white/70 p-2 rounded-lg border border-rose-100">
                                                    {selectedTemplate.metaSubmissionError || "Meta rejected the template configuration."}
                                                </div>
                                                <div className="mt-2 text-xs text-rose-700 font-medium">
                                                    Click &ldquo;Edit Template&rdquo; below to correct parameters and resubmit to Meta.
                                                </div>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 flex items-start gap-3">
                                            <ClockCircleOutlined className="text-amber-600 text-base mt-0.5" />
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="font-semibold text-amber-900 text-xs">Saved Locally Only</span>
                                                    <MetaSubmissionTag status={selectedTemplate.metaSubmissionStatus} />
                                                </div>
                                                <div className="mt-0.5 text-xs text-amber-700">
                                                    This template has not been sent to Meta yet. Edit and submit to activate for messaging.
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {selectedTemplate.headerText && (
                                        <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-xs">
                                            <div className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">
                                                Header
                                            </div>
                                            <div className="font-semibold text-gray-900 text-sm">{selectedTemplate.headerText}</div>
                                        </div>
                                    )}

                                    {/* Message Body Content Card */}
                                    <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-xs">
                                        <div className="flex items-center justify-between mb-2">
                                            <span className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
                                                <FileTextOutlined className="text-gray-400" />
                                                Message Content
                                            </span>
                                            {selectedTemplate.variables && selectedTemplate.variables.length > 0 && (
                                                <span className="text-[11px] text-purple-600 bg-purple-50 px-2 py-0.5 rounded-full font-medium">
                                                    {selectedTemplate.variables.length} Dynamic {selectedTemplate.variables.length === 1 ? "Variable" : "Variables"}
                                                </span>
                                            )}
                                        </div>
                                        <div className="rounded-lg bg-gray-50/80 border border-gray-100 p-3.5 text-sm text-gray-800 leading-relaxed whitespace-pre-wrap font-sans">
                                            {selectedTemplate.content ? (
                                                selectedTemplate.content.split(/(\{\{[a-zA-Z0-9_]+\}\})/g).map((part, i) =>
                                                    /^\{\{[a-zA-Z0-9_]+\}\}$/.test(part) ? (
                                                        <span
                                                            key={i}
                                                            className="inline-block mx-0.5 px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 font-mono text-xs font-semibold border border-purple-200"
                                                        >
                                                            {part}
                                                        </span>
                                                    ) : (
                                                        part
                                                    )
                                                )
                                            ) : (
                                                <span className="text-gray-400 italic">No text content</span>
                                            )}
                                        </div>
                                    </div>

                                    {selectedTemplate.footerText && (
                                        <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-xs">
                                            <div className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">
                                                Footer
                                            </div>
                                            <div className="text-xs text-gray-600 italic">{selectedTemplate.footerText}</div>
                                        </div>
                                    )}

                                    {/* Dynamic Variables Pill Box */}
                                    {selectedTemplate.variables && selectedTemplate.variables.length > 0 && (
                                        <div className="rounded-xl border border-gray-200 bg-white p-3.5 shadow-xs">
                                            <div className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                                                Dynamic Parameters ({selectedTemplate.variables.length})
                                            </div>
                                            <div className="flex flex-wrap gap-1.5">
                                                {selectedTemplate.variables.map((v) => (
                                                    <Tag key={v} color="purple" className="font-mono text-xs px-2.5 py-1 rounded-md m-0">
                                                        {"{{" + v + "}}"}
                                                    </Tag>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* Template-level CTA Buttons */}
                                    {selectedTemplate.buttons && selectedTemplate.buttons.length > 0 && (
                                        <div className="rounded-xl border border-gray-200 bg-white p-3.5 shadow-xs">
                                            <div className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                                                Template Action Buttons ({selectedTemplate.buttons.length})
                                            </div>
                                            <div className="flex flex-wrap gap-2">
                                                {selectedTemplate.buttons.map((button, index) => (
                                                    <div
                                                        key={`${button.type}-${index}`}
                                                        className="flex items-center gap-2 rounded-lg border border-blue-100 bg-blue-50/50 px-3 py-1.5 text-xs text-blue-700 font-medium"
                                                    >
                                                        {getPreviewButtonIcon(button)}
                                                        <span className="font-semibold">{button.text || (button.type === "copy_code" ? "Copy Code" : "Action")}</span>
                                                        {button.type === "phone_number" && button.phoneNumber && (
                                                            <span className="text-gray-500 text-[11px] font-mono">({button.phoneNumber})</span>
                                                        )}
                                                        {button.type === "url" && button.url && (
                                                            <span className="text-gray-500 text-[11px] font-mono truncate max-w-[140px]">({button.url})</span>
                                                        )}
                                                        {button.type === "copy_code" && button.offerCode && (
                                                            <span className="text-purple-600 text-[11px] font-mono font-bold bg-white px-1.5 py-0.5 rounded border border-purple-200">
                                                                {button.offerCode}
                                                            </span>
                                                        )}
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* Carousel Cards 2-Column Grid */}
                                    {selectedTemplate.type === "carousel" && selectedTemplate.carouselItems && selectedTemplate.carouselItems.length > 0 && (
                                        <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-xs">
                                            <div className="flex items-center justify-between mb-3">
                                                <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                                                    Carousel Cards ({selectedTemplate.carouselItems.length})
                                                </span>
                                                <span className="text-[11px] text-gray-400">
                                                    Swipeable in WhatsApp
                                                </span>
                                            </div>
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                {selectedTemplate.carouselItems.map((item, index) => (
                                                    <div
                                                        key={`${item.mediaUrl}-${index}`}
                                                        className="rounded-xl border border-gray-200 bg-gray-50/50 overflow-hidden shadow-xs flex flex-col hover:border-blue-300 transition-colors"
                                                    >
                                                        <div className="relative h-28 w-full bg-gray-200 overflow-hidden">
                                                            {item.mediaUrl ? (
                                                                <img
                                                                    src={item.mediaUrl}
                                                                    alt={item.text || `Card ${index + 1}`}
                                                                    className="h-full w-full object-cover"
                                                                />
                                                            ) : (
                                                                <div className="flex h-full w-full items-center justify-center text-gray-400">
                                                                    <AppstoreOutlined style={{ fontSize: 24 }} />
                                                                </div>
                                                            )}
                                                            <span className="absolute top-2 left-2 rounded-md bg-black/60 backdrop-blur-xs px-2 py-0.5 text-[10px] font-semibold text-white">
                                                                Card {index + 1}
                                                            </span>
                                                        </div>
                                                        <div className="p-3 flex-1 flex flex-col justify-between">
                                                            <div className="text-xs font-medium text-gray-800 leading-snug line-clamp-3">
                                                                {item.text || <span className="text-gray-400 italic">No card text</span>}
                                                            </div>
                                                            {item.buttons && item.buttons.length > 0 && (
                                                                <div className="mt-2.5 pt-2 border-t border-gray-200 space-y-1">
                                                                    {item.buttons.map((button, buttonIndex) => (
                                                                        <div
                                                                            key={`${button.type}-${buttonIndex}`}
                                                                            className="flex items-center gap-1.5 text-[11px] text-blue-600 bg-white rounded-md px-2 py-1 border border-gray-200 font-medium truncate"
                                                                        >
                                                                            {getPreviewButtonIcon(button)}
                                                                            <span className="font-semibold truncate">{button.text || "Action"}</span>
                                                                            <span className="text-gray-400 text-[10px] ml-auto truncate max-w-[100px]">
                                                                                {button.type === "phone_number" ? button.phoneNumber : button.url}
                                                                            </span>
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </Col>

                            {/* Right Column: Sticky WhatsApp Mobile Phone Mockup */}
                            <Col xs={24} lg={10}>
                                <div className="lg:sticky lg:top-2 flex flex-col items-center">
                                    <div className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                                        <EyeOutlined className="text-green-600" />
                                        Interactive Phone Preview
                                    </div>
                                    <WhatsAppPreview
                                        content={selectedTemplate.content}
                                        type={selectedTemplate.type}
                                        headerText={selectedTemplate.headerText ?? undefined}
                                        footerText={selectedTemplate.footerText ?? undefined}
                                        mediaSrc={selectedTemplate.mediaUrl}
                                        mediaLabel={selectedTemplate.mediaUrl ? "Uploaded media attached" : undefined}
                                        carouselItems={selectedTemplate.carouselItems ?? undefined}
                                        buttons={selectedTemplate.buttons ?? undefined}
                                    />
                                    <div className="text-[11px] text-gray-400 mt-1 text-center">
                                        {selectedTemplate.type === "carousel"
                                            ? "Swipe horizontally across cards to preview"
                                            : "Realistic WhatsApp message render"}
                                    </div>
                                </div>
                            </Col>
                        </Row>
                    </div>
                )}
            </Modal>

            <Modal
                title={<span><BarChartOutlined className="mr-2 text-orange-500" />Delivery Report</span>}
                open={campaignReportModal}
                onCancel={closeCampaignReport}
                width={940}
                footer={[
                    <Button
                        key="refresh"
                        icon={<ReloadOutlined />}
                        loading={campaignReportLoading}
                        onClick={() => {
                            if (selectedCampaignReport) {
                                void openCampaignReport(selectedCampaignReport);
                                void loadCampaigns();
                                void loadStats();
                            }
                        }}
                    >
                        Refresh
                    </Button>,
                    <Button key="close" type="primary" onClick={closeCampaignReport}>
                        Close
                    </Button>,
                ]}
            >
                {campaignReportLoading && !selectedCampaignReport ? (
                    <div className="py-10 text-center text-sm text-gray-500">Loading delivery details...</div>
                ) : selectedCampaignReport ? (
                    <div className="space-y-4">
                        <div
                            className="rounded-3xl border p-5"
                            style={{
                                background: "linear-gradient(135deg, #fff7e6 0%, #fff1f0 100%)",
                                borderColor: "#ffd8bf",
                            }}
                        >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                                <div>
                                    <div className="text-lg font-semibold text-gray-800">{selectedCampaignReport.name}</div>
                                    <div className="text-sm text-gray-500">
                                        {selectedCampaignReport.templateName} · {(selectedCampaignReport.contactListNames?.join(", ") || selectedCampaignReport.contactListName)}
                                    </div>
                                </div>
                                <StatusTag status={selectedCampaignReport.status} />
                            </div>

                            <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
                                {[
                                    { label: "Sent", value: selectedCampaignReport.stats.sent, color: "#1677ff", bg: "#e6f4ff" },
                                    { label: "Delivered", value: selectedCampaignReport.stats.delivered, color: "#389e0d", bg: "#f6ffed" },
                                    { label: "Failed", value: selectedCampaignReport.stats.failed, color: "#cf1322", bg: "#fff1f0" },
                                    {
                                        label: `Est. Cost (${selectedCampaignReport.cost?.category || selectedCampaignReport.templateCategory || "marketing"})`,
                                        value: formatUsdCost(selectedCampaignReport.cost?.estimatedCostUsd),
                                        color: "#047857",
                                        bg: "#ecfdf5",
                                    },
                                ].map((item) => (
                                    <div
                                        key={item.label}
                                        className="rounded-2xl px-4 py-3"
                                        style={{ background: item.bg }}
                                    >
                                        <div className="text-xs uppercase tracking-wide text-gray-500">{item.label}</div>
                                        <div className="mt-1 text-2xl font-semibold" style={{ color: item.color }}>
                                            {item.value}
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {failedMessages.length > 0 ? (
                                <div className="mt-4">
                                    <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                                        Failure Summary
                                    </div>
                                    <div className="mt-2 flex flex-wrap gap-2">
                                        {failureSummary.map((item) => (
                                            <Tooltip key={item.reason} title={<div className="max-w-md whitespace-pre-wrap">{item.reason}</div>}>
                                                <Tag color="volcano" className="rounded-full px-3 py-1">
                                                    {item.count}x {truncateReason(item.reason, 54)}
                                                </Tag>
                                            </Tooltip>
                                        ))}
                                    </div>
                                </div>
                            ) : selectedCampaignReport.stats.sent > 0 && selectedCampaignReport.stats.delivered === 0 ? (
                                <Alert
                                    className="mt-4"
                                    type="info"
                                    showIcon
                                    message="Messages Dispatched to Meta (Awaiting Delivery Confirmation)"
                                    description="Meta Cloud API accepted these messages. Delivery confirmation webhooks from the recipient devices have not been received yet. Note: If using a Meta test number (+1 555...), ensure recipient phone numbers are in your sandbox 'To' list, and that your display name review is approved by Meta."
                                />
                            ) : (
                                <Alert
                                    className="mt-4"
                                    type="success"
                                    showIcon
                                    message="No failed deliveries in this campaign"
                                    description="All processed messages were delivered successfully or are awaiting final delivery confirmation."
                                />
                            )}
                        </div>

                        <div>
                            <div className="mb-2 flex items-center justify-between">
                                <div className="text-sm font-semibold text-gray-700">Failed recipients</div>
                                <div className="text-xs text-gray-500">
                                    Showing {failedMessages.length} failed contact{failedMessages.length === 1 ? "" : "s"}
                                </div>
                            </div>
                            <Table
                                rowKey="id"
                                columns={failureColumns}
                                dataSource={failedMessages}
                                loading={campaignReportLoading}
                                pagination={{ pageSize: 6, hideOnSinglePage: true }}
                                locale={{
                                    emptyText: (
                                        <Empty
                                            image={Empty.PRESENTED_IMAGE_SIMPLE}
                                            description="No failed recipients for this campaign"
                                        />
                                    ),
                                }}
                                scroll={{ x: 720 }}
                            />
                        </div>
                    </div>
                ) : (
                    <Empty
                        image={Empty.PRESENTED_IMAGE_SIMPLE}
                        description="Campaign details are not available right now"
                    />
                )}
            </Modal>

            <Modal
                title={<span><SendOutlined className="mr-2 text-blue-500" />Create Campaign</span>}
                open={campaignModal}
                onCancel={() => { setCampaignModal(false); setCampaignStep(0); setCampaignForm({ sendType: "now" }); }}
                footer={null}
                width={560}
            >
                {renderCampaignSteps()}
            </Modal>

            {/* Modal: Connect WhatsApp Business (Partner Sharing / One-Click Meta OAuth / API Token) */}
            <Modal
                title={
                    <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-lg bg-green-50 flex items-center justify-center text-green-600">
                            <MdWhatsapp size={20} />
                        </div>
                        <div>
                            <div className="font-semibold text-base text-gray-800">Connect WhatsApp Business</div>
                            <div className="text-xs text-gray-400 font-normal">Connect without creating a System User or use direct API credentials</div>
                        </div>
                    </div>
                }
                open={manualConnectOpen}
                onCancel={() => {
                    if (!manualConnectSubmitting && !connectingMeta) {
                        setManualConnectOpen(false);
                        manualConnectForm.resetFields();
                    }
                }}
                footer={null}
                width={640}
                destroyOnClose
            >
                <div className="mt-3 space-y-4">
                    {/* Connection Mode Selector */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-1 bg-gray-100 rounded-xl">
                        <button
                            type="button"
                            onClick={() => setConnectMode("partner")}
                            className={`py-2 px-2.5 rounded-lg text-xs font-semibold transition-all text-center ${
                                connectMode === "partner"
                                    ? "bg-white text-emerald-700 shadow-sm border border-emerald-200"
                                    : "text-gray-600 hover:text-gray-800"
                            }`}
                        >
                            🤝 Partner Sharing
                            <span className="block text-[10px] font-normal opacity-80">No Hotel Token Needed</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setConnectMode("coexistence")}
                            className={`py-2 px-2.5 rounded-lg text-xs font-semibold transition-all text-center ${
                                connectMode === "coexistence"
                                    ? "bg-white text-green-700 shadow-sm border border-green-300"
                                    : "text-gray-600 hover:text-gray-800"
                            }`}
                        >
                            📱 Mobile + API
                            <span className="block text-[10px] font-normal opacity-80">WhatsApp Coexistence</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setConnectMode("oauth")}
                            className={`py-2 px-2.5 rounded-lg text-xs font-semibold transition-all text-center ${
                                connectMode === "oauth"
                                    ? "bg-white text-blue-700 shadow-sm border border-blue-200"
                                    : "text-gray-600 hover:text-gray-800"
                            }`}
                        >
                            ⚡ One-Click Meta
                            <span className="block text-[10px] font-normal opacity-80">Cloud API Login</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setConnectMode("token")}
                            className={`py-2 px-2.5 rounded-lg text-xs font-semibold transition-all text-center ${
                                connectMode === "token"
                                    ? "bg-white text-gray-800 shadow-sm border border-gray-200"
                                    : "text-gray-600 hover:text-gray-800"
                            }`}
                        >
                            🔑 API Token
                            <span className="block text-[10px] font-normal opacity-80">User or System Token</span>
                        </button>
                    </div>

                    {/* MODE 1B: WhatsApp Coexistence (Keep Mobile App + Cloud API Together) */}
                    {connectMode === "coexistence" && (
                        <div className="space-y-4">
                            <div className="p-3.5 bg-green-50/80 border border-green-200 rounded-xl text-xs text-green-950 leading-relaxed space-y-2">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <div className="font-semibold text-green-900 flex items-center gap-1.5">
                                        <MdWhatsapp className="text-green-600 text-base" />
                                        <span>Keep Using WhatsApp Business Mobile App + Cloud API Together</span>
                                    </div>
                                    <Tag color="green" className="m-0 text-[11px]">Coexistence</Tag>
                                </div>
                                <ol className="list-decimal pl-4 space-y-1 m-0 text-green-900">
                                    <li><strong>Do not delete</strong> your existing WhatsApp Business mobile app account.</li>
                                    <li>Click <strong>Connect WhatsApp Business App</strong> below to launch Meta&apos;s Embedded Signup wizard.</li>
                                    <li>Select <strong>&ldquo;Connect your existing WhatsApp Business App&rdquo;</strong> and enter your current number.</li>
                                    <li>Scan the QR code shown by Meta using your phone&apos;s WhatsApp Business app to pair both channels.</li>
                                </ol>
                            </div>

                            <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-xl text-xs text-amber-900 leading-relaxed">
                                <strong>Note:</strong> Replies sent from your mobile app will automatically sync into this dashboard Inbox (requires <code>smb_message_echoes</code> &amp; <code>smb_app_state_sync</code> webhooks enabled on your Meta App). Once linked, Meta disables disappearing messages, view-once media, and mobile broadcast lists on the paired app.
                            </div>

                            <div className="pt-2 flex items-center justify-end gap-2 border-t border-gray-100">
                                <Button
                                    onClick={() => setManualConnectOpen(false)}
                                    disabled={connectingMeta}
                                >
                                    Cancel
                                </Button>
                                <Button
                                    type="primary"
                                    size="large"
                                    loading={connectingMeta}
                                    onClick={() => launchWhatsAppSignup(true, { coexistence: true })}
                                    style={{ backgroundColor: "#25D366", borderColor: "#25D366" }}
                                    icon={<MdWhatsapp size={18} />}
                                >
                                    Connect WhatsApp Business App (Coexistence)
                                </Button>
                            </div>
                        </div>
                    )}

                    {/* MODE 1: Partner Business Sharing (No System User / No Hotel Token Needed) */}
                    {connectMode === "partner" && (
                        <>
                            <div className="p-3.5 bg-emerald-50/80 border border-emerald-200 rounded-xl text-xs text-emerald-950 leading-relaxed space-y-2.5">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <div className="font-semibold text-emerald-900 flex items-center gap-1.5">
                                        <SafetyCertificateOutlined className="text-emerald-600 text-sm" />
                                        <span>Recommended: Meta Partner Business Sharing (No System User or Token Needed)</span>
                                    </div>
                                    <Tag color="green" className="m-0 text-[11px]">Meta-Compliant</Tag>
                                </div>
                                <div className="p-2.5 bg-white rounded-lg border border-emerald-200 flex items-center justify-between gap-2">
                                    <div>
                                        <div className="text-[11px] text-gray-500">Nobstacle Partner Business Portfolio ID</div>
                                        <div className="font-mono font-bold text-sm text-gray-900">
                                            {metaConnection.partnerBusinessId || "854560954266234"}
                                        </div>
                                    </div>
                                    <Button
                                        size="small"
                                        icon={<CopyOutlined />}
                                        onClick={() => {
                                            const partnerId = metaConnection.partnerBusinessId || "854560954266234";
                                            void navigator.clipboard.writeText(partnerId);
                                            message.success(`Copied Partner Business ID: ${partnerId}`);
                                        }}
                                    >
                                        Copy Partner ID
                                    </Button>
                                </div>
                                <ol className="list-decimal pl-4 space-y-1 m-0 text-emerald-900">
                                    <li>
                                        Open <a href="https://business.facebook.com/settings/partners" target="_blank" rel="noopener noreferrer" className="underline font-semibold text-emerald-700">Meta Business Settings → Users → Partners</a>.
                                    </li>
                                    <li>
                                        Click <strong>Add</strong> → <strong>Give a partner access to your assets</strong> and enter Partner ID <code>{metaConnection.partnerBusinessId || "854560954266234"}</code>.
                                    </li>
                                    <li>
                                        Select <strong>WhatsApp Business Accounts</strong> → check your hotel&apos;s WhatsApp account → toggle on <strong>Manage WhatsApp Business Account (Full Control)</strong> → click <strong>Save Changes</strong>.
                                    </li>
                                    <li>
                                        Switch the <strong>top-left Business Portfolio dropdown</strong> in Meta Business Settings to <strong>{metaConnection.partnerBusinessName || "Nobstacle"} ({metaConnection.partnerBusinessId || "854560954266234"})</strong> → open <strong>Accounts → WhatsApp accounts</strong> → select your hotel&apos;s shared WABA → click <strong>Assign system users</strong> → assign <strong>{metaConnection.systemUserName || "Nobstacle-user"}</strong> with <strong>Full Control</strong>.
                                    </li>
                                    <li>
                                        Paste your hotel&apos;s <strong>WhatsApp Business Account (WABA) ID</strong> below (and optionally a newly generated token if you refreshed it) and click <strong>Verify &amp; Connect WhatsApp</strong>.
                                    </li>
                                </ol>
                            </div>

                            <Form
                                form={manualConnectForm}
                                layout="vertical"
                                onFinish={handleManualConnect}
                                requiredMark={false}
                            >
                                <Form.Item
                                    name="businessAccountId"
                                    label={<span className="font-medium text-gray-700">Hotel WhatsApp Business Account (WABA) ID</span>}
                                    rules={[
                                        { required: true, message: "Please enter the hotel's WhatsApp Business Account (WABA) ID" },
                                        {
                                            validator: (_, val) => {
                                                if (val && !/^\d+$/.test(val.trim())) {
                                                    return Promise.reject("WABA ID must contain numbers only");
                                                }
                                                return Promise.resolve();
                                            },
                                        },
                                    ]}
                                    extra={<span className="text-xs text-gray-400">Found in Meta Business Settings → Accounts → WhatsApp accounts (15–18 digits).</span>}
                                >
                                    <Input
                                        placeholder="e.g. 122093011742019123"
                                        size="large"
                                        className="rounded-lg font-mono text-sm"
                                    />
                                </Form.Item>

                                <Form.Item
                                    name="phoneNumberId"
                                    label={
                                        <span className="font-medium text-gray-700">
                                            Phone Number ID <span className="text-xs text-gray-400 font-normal">(Optional — auto-detected from WABA)</span>
                                        </span>
                                    }
                                    extra={<span className="text-xs text-gray-400">Leave blank to automatically detect and connect the primary phone number on this WABA.</span>}
                                >
                                    <Input
                                        placeholder="e.g. 149349568263516 (optional)"
                                        size="large"
                                        className="rounded-lg font-mono text-sm"
                                    />
                                </Form.Item>

                                <Form.Item
                                    name="accessToken"
                                    label={
                                        <span className="font-medium text-gray-700">
                                            New System User / Access Token <span className="text-xs text-gray-400 font-normal">(Optional — only if you generated a new token)</span>
                                        </span>
                                    }
                                    extra={<span className="text-xs text-gray-400">Leave blank to use Nobstacle&apos;s platform system user token, or paste a newly generated token if you regenerated it after assigning the WABA.</span>}
                                >
                                    <Input.Password
                                        placeholder="EAAG... (leave blank to use default Nobstacle-user token)"
                                        size="large"
                                        className="rounded-lg font-mono text-xs"
                                    />
                                </Form.Item>

                                <div className="pt-2 flex items-center justify-end gap-2 border-t border-gray-100">
                                    <Button
                                        onClick={() => {
                                            setManualConnectOpen(false);
                                            manualConnectForm.resetFields();
                                        }}
                                        disabled={manualConnectSubmitting}
                                    >
                                        Cancel
                                    </Button>
                                    <Button
                                        type="primary"
                                        htmlType="submit"
                                        loading={manualConnectSubmitting}
                                        style={{ backgroundColor: "#25D366", borderColor: "#25D366" }}
                                        icon={<CheckCircleOutlined />}
                                    >
                                        Verify &amp; Connect WhatsApp
                                    </Button>
                                </div>
                            </Form>
                        </>
                    )}

                    {/* MODE 2: One-Click Meta Login (OAuth — No System User Required) */}
                    {connectMode === "oauth" && (
                        <div className="space-y-4">
                            <div className="p-3.5 bg-blue-50/80 border border-blue-200 rounded-xl text-xs text-blue-950 leading-relaxed space-y-2">
                                <div className="font-semibold text-blue-900 flex items-center gap-1.5">
                                    <InfoCircleOutlined className="text-blue-600" />
                                    <span>Sign in directly with your Facebook / Meta Business Account</span>
                                </div>
                                <p className="m-0 text-blue-800">
                                    Log in with the Facebook account that manages your hotel&apos;s WhatsApp Business Account. You do <strong>not</strong> need to create a System User or generate an admin token manually—Nobstacle will automatically exchange your login for a secure 60-day WhatsApp token.
                                </p>
                            </div>

                            <div>
                                <label className="block font-medium text-gray-700 text-sm mb-1">
                                    WhatsApp Business Account (WABA) ID <span className="text-xs text-gray-400 font-normal">(Optional — speeds up linking)</span>
                                </label>
                                <Input
                                    placeholder="e.g. 1068716125739705 (or leave blank to auto-discover)"
                                    value={oauthWabaIdInput}
                                    onChange={(e) => setOauthWabaIdInput(e.target.value)}
                                    size="large"
                                    className="rounded-lg font-mono text-sm"
                                />
                                <div className="text-xs text-gray-400 mt-1">
                                    Found in <a href="https://business.facebook.com/settings/whatsapp-business-accounts" target="_blank" rel="noopener noreferrer" className="underline text-blue-600">Meta Business Settings → WhatsApp accounts</a>.
                                </div>
                            </div>

                            {metaConnection.hasAccessToken && !metaConnected && (
                                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl space-y-2">
                                    <div className="text-xs font-semibold text-amber-900">
                                        ✓ Meta Login Token Already Active — Link Your WABA ID Now:
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Input
                                            placeholder="Enter WABA ID (e.g. 1068716125739705)"
                                            value={oauthWabaIdInput || manualWabaIdInput}
                                            onChange={(e) => {
                                                setOauthWabaIdInput(e.target.value);
                                                setManualWabaIdInput(e.target.value);
                                            }}
                                            className="font-mono text-xs"
                                        />
                                        <Button
                                            type="primary"
                                            loading={linkingManualWaba}
                                            onClick={() => void handleSelectWaba(oauthWabaIdInput || manualWabaIdInput)}
                                            style={{ backgroundColor: "#25D366", borderColor: "#25D366" }}
                                        >
                                            Link WABA
                                        </Button>
                                    </div>
                                </div>
                            )}

                            <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-2 border-t border-gray-100">
                                <Button
                                    size="middle"
                                    onClick={() => launchWhatsAppSignup(true)}
                                    loading={connectingMeta}
                                >
                                    Launch Embedded Signup Wizard
                                </Button>
                                <div className="flex items-center gap-2">
                                    <Button
                                        onClick={() => setManualConnectOpen(false)}
                                        disabled={connectingMeta}
                                    >
                                        Cancel
                                    </Button>
                                    <Button
                                        type="primary"
                                        size="large"
                                        loading={connectingMeta}
                                        onClick={launchStandardFacebookOAuth}
                                        style={{ backgroundColor: "#1877F2", borderColor: "#1877F2" }}
                                        icon={<MdWhatsapp size={18} />}
                                    >
                                        Continue with Facebook
                                    </Button>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* MODE 3: Direct API Token (User Access Token or System User Token) */}
                    {connectMode === "token" && (
                        <>
                            <div className="p-3 bg-blue-50/70 border border-blue-200/80 rounded-xl text-xs text-blue-900 leading-relaxed">
                                <div className="font-semibold mb-1 flex items-center gap-1.5">
                                    <InfoCircleOutlined className="text-blue-600" />
                                    <span>Connect with a User Access Token or System User Token:</span>
                                </div>
                                <ol className="list-decimal pl-4 space-y-1 m-0 text-blue-800">
                                    <li>Go to <a href="https://business.facebook.com/settings/whatsapp-business-accounts" target="_blank" rel="noopener noreferrer" className="underline font-medium text-blue-700">Meta Business Settings → WhatsApp accounts</a> and copy your <strong>WhatsApp Business Account ID</strong>.</li>
                                    <li>Paste either a <strong>User Access Token</strong> (automatically exchanged for a 60-day token) or a <strong>System User Token</strong> with <code>whatsapp_business_management</code> &amp; <code>whatsapp_business_messaging</code> permissions.</li>
                                </ol>
                            </div>

                            <Form
                                form={manualConnectForm}
                                layout="vertical"
                                onFinish={handleManualConnect}
                                requiredMark={false}
                            >
                                <Form.Item
                                    name="businessAccountId"
                                    label={<span className="font-medium text-gray-700">WhatsApp Business Account (WABA) ID</span>}
                                    rules={[
                                        { required: true, message: "Please enter your WhatsApp Business Account ID" },
                                        {
                                            validator: (_, val) => {
                                                if (val && !/^\d+$/.test(val.trim())) {
                                                    return Promise.reject("WABA ID must contain numbers only");
                                                }
                                                return Promise.resolve();
                                            },
                                        },
                                    ]}
                                    extra={<span className="text-xs text-gray-400">Found in Meta Business Suite → Accounts → WhatsApp accounts (typically 15-16 digits).</span>}
                                >
                                    <Input
                                        placeholder="e.g. 1068716125739705"
                                        size="large"
                                        className="rounded-lg font-mono text-sm"
                                    />
                                </Form.Item>

                                <Form.Item
                                    name="accessToken"
                                    label={<span className="font-medium text-gray-700">Meta Access Token (User Token or System User Token)</span>}
                                    rules={[{ required: true, message: "Please enter your Meta Access Token" }]}
                                    extra={<span className="text-xs text-gray-400">Supports both User Access Tokens (auto-upgraded to 60-day tokens) and System User tokens.</span>}
                                >
                                    <Input.Password
                                        placeholder="EAAM..."
                                        size="large"
                                        className="rounded-lg font-mono text-sm"
                                    />
                                </Form.Item>

                                <Form.Item
                                    name="phoneNumberId"
                                    label={
                                        <span className="font-medium text-gray-700">
                                            Phone Number ID <span className="text-xs text-gray-400 font-normal">(Optional)</span>
                                        </span>
                                    }
                                    extra={<span className="text-xs text-gray-400">Leave blank to automatically use the primary phone number on this account.</span>}
                                >
                                    <Input
                                        placeholder="e.g. 149349568263516"
                                        size="large"
                                        className="rounded-lg font-mono text-sm"
                                    />
                                </Form.Item>

                                <div className="pt-2 flex items-center justify-end gap-2 border-t border-gray-100">
                                    <Button
                                        onClick={() => {
                                            setManualConnectOpen(false);
                                            manualConnectForm.resetFields();
                                        }}
                                        disabled={manualConnectSubmitting}
                                    >
                                        Cancel
                                    </Button>
                                    <Button
                                        type="primary"
                                        htmlType="submit"
                                        loading={manualConnectSubmitting}
                                        style={{ backgroundColor: "#25D366", borderColor: "#25D366" }}
                                        icon={<CheckCircleOutlined />}
                                    >
                                        Verify &amp; Connect WhatsApp
                                    </Button>
                                </div>
                            </Form>
                        </>
                    )}
                </div>
            </Modal>
        </div>
    );
}
