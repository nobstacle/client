"use client";

import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
    Input,
    Button,
    Badge,
    Avatar,
    Tag,
    Tooltip,
    Spin,
    Dropdown,
    Menu,
    Modal,
    Select,
    message,
    Image,
    Popconfirm,
    Popover,
} from "antd";
import {
    SearchOutlined,
    SendOutlined,
    UserOutlined,
    ClockCircleOutlined,
    CheckOutlined,
    SyncOutlined,
    CheckCircleTwoTone,
    SmileOutlined,
    CheckCircleOutlined,
    UndoOutlined,
    TagOutlined,
    MessageOutlined,
    PaperClipOutlined,
    DownOutlined,
    CloseCircleOutlined,
    PlusOutlined,
    ThunderboltOutlined,
    DeleteOutlined,
    FileTextOutlined,
    LoadingOutlined,
    SettingOutlined,
    PictureOutlined,
    VideoCameraOutlined,
    FileOutlined,
    ExclamationCircleOutlined,
} from "@ant-design/icons";
import { MdWhatsapp } from "react-icons/md";
import { FaAt, FaFileDownload } from "react-icons/fa";
import { BsCheck2, BsCheck2All, BsReply } from "react-icons/bs";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import whatsappChatBg from "../../../../../public/whatsapp-chat-bg.jpg";
import {
    getGeoHeadersIfAvailable,
    notifyAccessRestricted,
} from "../../../../lib/access-restriction";

dayjs.extend(relativeTime);

// ── Outlook Color Category Palette ──────────────────────────────────────────
export interface OutlookColor {
    name: string;
    bg: string;
    border: string;
    text: string;
    bar: string;
    swatch: string;
}

export const OUTLOOK_COLORS: OutlookColor[] = [
    { name: "Purple", bg: "#F4EDFB", border: "#D4B8F7", text: "#5C2D91", bar: "#7C3AED", swatch: "#7C3AED" }, // SPA / Wellness
    { name: "Teal", bg: "#EDF7F6", border: "#80D5CB", text: "#00695C", bar: "#0D9488", swatch: "#0D9488" }, // Bookings
    { name: "Blue", bg: "#EBF3FC", border: "#93C5FD", text: "#1E40AF", bar: "#2563EB", swatch: "#2563EB" }, // Front Desk
    { name: "Orange", bg: "#FEF3EC", border: "#FDBA74", text: "#9A3412", bar: "#EA580C", swatch: "#EA580C" }, // VIP
    { name: "Green", bg: "#EDF8F1", border: "#86EFAC", text: "#166534", bar: "#16A34A", swatch: "#16A34A" }, // Confirmed
    { name: "Red", bg: "#FDF0F0", border: "#FCA5A5", text: "#991B1B", bar: "#DC2626", swatch: "#DC2626" }, // Urgent / Complaint
    { name: "Pink", bg: "#FDEDF7", border: "#F9A8D4", text: "#9D174D", bar: "#DB2777", swatch: "#DB2777" }, // Room Service
    { name: "Yellow", bg: "#FEF9E6", border: "#FDE047", text: "#854D0E", bar: "#CA8A04", swatch: "#CA8A04" }, // Pending
    { name: "Indigo", bg: "#EEF1FD", border: "#A5B4FC", text: "#3730A3", bar: "#4F46E5", swatch: "#4F46E5" }, // Marketing
    { name: "Emerald", bg: "#ECFDF5", border: "#6EE7B7", text: "#065F46", bar: "#059669", swatch: "#059669" }, // Inquiries
];

export interface InboxCategory {
    id: number;
    name: string;
    color?: string | null;
}

export const getCategoryOutlookColor = (cat?: InboxCategory | null | number): OutlookColor => {
    if (!cat) {
        return { name: "Default", bg: "#F3F4F6", border: "#D1D5DB", text: "#374151", bar: "#9CA3AF", swatch: "#9CA3AF" };
    }
    if (typeof cat === "object") {
        if (cat.color) {
            const matched = OUTLOOK_COLORS.find(c => c.bar.toLowerCase() === cat.color?.toLowerCase());
            if (matched) return { ...matched, name: cat.name || matched.name };
            return {
                name: cat.name || "Category",
                bg: `${cat.color}15`,
                border: `${cat.color}40`,
                text: cat.color,
                bar: cat.color,
                swatch: cat.color,
            };
        }
        return getCategoryOutlookColor(cat.id);
    }
    const id = cat;
    const index = Math.abs(id) % OUTLOOK_COLORS.length;
    return OUTLOOK_COLORS[index];
};

export interface InboxUser {
    id: number;
    firstName?: string | null;
    lastName?: string | null;
    email: string;
}

export interface QuotedMessagePreview {
    id: number | null;
    direction: "inbound" | "outbound" | null;
    senderName?: string | null;
    messageType: string;
    content: string;
    mediaUrl?: string | null;
    externalId?: string | null;
    createdAt?: string | null;
}

export interface ConversationMessage {
    id: number;
    conversationId: number;
    direction: "inbound" | "outbound";
    senderUserId?: number | null;
    senderName?: string | null;
    messageType: string;
    content: string;
    mediaUrl?: string | null;
    externalId?: string | null;
    replyToMessageId?: number | null;
    replyToExternalId?: string | null;
    replyTo?: QuotedMessagePreview | null;
    status: "sent" | "delivered" | "read" | "failed";
    createdAt: string;
}

export interface Conversation {
    id: number;
    companyId: number;
    contactPhone: string;
    contactName?: string | null;
    assignedUserId?: number | null;
    categoryId?: number | null;
    status: "open" | "resolved" | "pending";
    lastMessageAt: string;
    lastMessageText?: string | null;
    unreadCount: number;
    windowExpiresAt?: string | null;
    createdAt: string;
    updatedAt: string;
    assignedUser?: InboxUser | null;
    category?: InboxCategory | null;
}

interface AttachmentFile {
    file: File;
    previewUrl?: string;
    mediaType: "image" | "video" | "audio" | "document";
}

export const EMOJI_CATEGORIES = [
    {
        name: "Smileys",
        icon: "😊",
        emojis: [
            "😀", "😃", "😄", "😁", "😆", "😅", "😂", "🤣", "🥲", "🥹",
            "😊", "😇", "🙂", "🙃", "😉", "😌", "😍", "🥰", "😘", "😗",
            "😋", "😛", "😜", "🤪", "😝", "🤑", "🤗", "🤭", "🤫", "🤔",
            "🫡", "🤐", "🤨", "😐", "😑", "😶", "🫥", "😏", "😒", "🙄",
            "😬", "🤥", "😌", "😔", "😪", "🤤", "😴", "😷", "🤒", "🤕",
            "🤢", "🤮", "🤧", "🥵", "🥶", "🥴", "😵", "🤯", "🤠", "🥳",
            "🥸", "😎", "🤓", "🧐", "😕", "🫤", "😟", "🙁", "😮", "😯",
            "😲", "😳", "🥺", "😦", "😧", "😨", "😰", "😥", "😢", "😭",
            "😱", "😖", "😣", "😞", "😓", "😩", "😫", "🥱", "😤", "😡",
        ],
    },
    {
        name: "Gestures",
        icon: "👍",
        emojis: [
            "👍", "👎", "👌", "🤌", "🤏", "✌️", "🤞", "🫰", "🤟", "🤘",
            "🤙", "👈", "👉", "👆", "👇", "☝️", "🫵", "👋", "🤚", "🖐️",
            "✋", "🖖", "🫱", "🫲", "👏", "🙌", "👐", "🤲", "🤝", "🙏",
            "✍️", "💅", "🤳", "💪", "🦾", "🦵", "🦶", "👂", "👃", "🧠",
            "👀", "👁️", "👅", "👄", "💋", "🫂", "👤", "👥", "🗣️", "👣",
        ],
    },
    {
        name: "Hearts & Joy",
        icon: "❤️",
        emojis: [
            "❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "🤍", "🤎", "💔",
            "❤️‍🔥", "❤️‍🩹", "❣️", "💕", "💞", "💓", "💗", "💖", "💘", "💝",
            "💟", "🎉", "🎊", "🎈", "🎂", "🎁", "✨", "⭐", "🌟", "💫",
            "💥", "🔥", "💯", "🏆", "🥇", "🥈", "🥉", "👑", "💎", "💐",
            "🌹", "🥀", "🌺", "🌸", "🌼", "🌻", "☀️", "🌙", "⭐", "🌈",
        ],
    },
    {
        name: "Work & Tech",
        icon: "💼",
        emojis: [
            "💼", "📁", "📂", "📄", "📃", "📑", "📊", "📈", "📉", "📜",
            "📝", "📆", "📅", "📇", "📋", "📌", "📍", "📎", "🖇️", "📏",
            "🔒", "🔓", "🔑", "🗝️", "💡", "🔦", "📱", "📲", "☎️", "📞",
            "💻", "🖥️", "🖨️", "⌨️", "🖱️", "💽", "💾", "💿", "📀", "🛎️",
            "🏨", "🏢", "🚗", "🚕", "✈️", "🚀", "🕒", "⏰", "⏱️", "🧭",
        ],
    },
    {
        name: "Food & Drinks",
        icon: "☕",
        emojis: [
            "☕", "🍵", "🧃", "🥤", "🧋", "🍾", "🍷", "🍸", "🍹", "🍺",
            "🍻", "🥂", "🥃", "🧊", "🍽️", "🍴", "🥄", "🍕", "🍔", "🍟",
            "🌭", "🍿", "🥞", "🧇", "🧀", "🥗", "🥪", "🍝", "🍜", "🍲",
            "🍣", "🍱", "🥟", "🍧", "🍨", "🍦", "🎂", "🍰", "🧁", "🍫",
        ],
    },
];

export const EMOJI_KEYWORD_MAP: Record<string, string[]> = {
    smile: ["😀", "😃", "😄", "😁", "😆", "😅", "😂", "🤣", "😊", "😇", "🙂"],
    happy: ["😀", "😃", "😄", "😁", "😆", "😊", "🥳", "🎉"],
    laugh: ["😆", "😅", "😂", "🤣"],
    love: ["😍", "🥰", "😘", "❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "🤍", "🤎", "💔", "❣️", "💕", "💞", "💓", "💗", "💖"],
    heart: ["❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "🤍", "🤎", "💔", "❣️", "💕", "💞", "💓", "💗", "💖", "💘", "💝"],
    thumbs: ["👍", "👎"],
    ok: ["👌", "👍", "✅"],
    yes: ["👍", "✅", "🙌"],
    no: ["👎", "❌", "🚫"],
    clap: ["👏", "🙌"],
    fire: ["🔥", "💥"],
    check: ["✅", "✔️"],
    party: ["🎉", "🎊", "🥳", "🎈", "🎂"],
    star: ["⭐", "🌟", "✨"],
    coffee: ["☕", "🍵"],
    food: ["🍕", "🍔", "🍟", "🥗", "🥪", "🍣", "🍱", "🍰", "🍦"],
    hotel: ["🛎️", "🏨"],
    call: ["📞", "📱", "📲", "☎️"],
    car: ["🚗", "🚕"],
};

const WHATSAPP_CHAT_BG_URL =
    (process.env.NEXT_PUBLIC_WHATSAPP_CHAT_BG_URL || whatsappChatBg.src || "/whatsapp-chat-bg.jpg").trim();

const detectMediaKindFromUrl = (url?: string | null): "image" | "video" | "audio" | "document" => {
    if (!url) return "document";
    try {
        const cleanPath = new URL(url, "http://localhost").pathname.toLowerCase();
        if (/\.(jpe?g|png|gif|webp|bmp|svg|avif)$/.test(cleanPath)) return "image";
        if (/\.(mp4|webm|mov|m4v|3gp)$/.test(cleanPath)) return "video";
        if (/\.(mp3|wav|ogg|m4a|aac|opus)$/.test(cleanPath)) return "audio";
    } catch {
        const lower = url.toLowerCase();
        if (/\.(jpe?g|png|gif|webp|avif)(\?|$)/.test(lower)) return "image";
        if (/\.(mp4|webm|mov)(\?|$)/.test(lower)) return "video";
        if (/\.(mp3|wav|ogg|m4a)(\?|$)/.test(lower)) return "audio";
    }
    return "document";
};

const WhatsAppChatImage: React.FC<{
    src: string;
    alt?: string;
    onRetry?: () => void;
}> = ({ src, alt = "WhatsApp Attachment", onRetry }) => {
    const [hasError, setHasError] = useState(false);

    useEffect(() => {
        setHasError(false);
    }, [src]);

    if (hasError) {
        return (
            <div className="flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg bg-black/5 border border-black/10 text-[#54656f] min-w-[180px] max-w-full">
                <div className="flex items-center gap-2 min-w-0">
                    <PictureOutlined className="text-base text-[#8696a0] flex-shrink-0" />
                    <span className="text-xs font-medium truncate">Image unavailable</span>
                </div>
                {onRetry && (
                    <button
                        type="button"
                        onClick={() => {
                            setHasError(false);
                            onRetry();
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#008069] hover:text-[#00a884] bg-white/80 hover:bg-white px-2 py-0.5 rounded border border-black/10 cursor-pointer flex-shrink-0"
                    >
                        <SyncOutlined className="text-[10px]" />
                        Retry
                    </button>
                )}
            </div>
        );
    }

    return (
        <Image
            src={src}
            alt={alt}
            className="max-h-64 max-w-full object-cover rounded-lg"
            onError={() => setHasError(true)}
        />
    );
};

const WhatsAppThumbnailImage: React.FC<{
    src: string;
    alt: string;
}> = ({ src, alt }) => {
    const [hasError, setHasError] = useState(false);

    useEffect(() => {
        setHasError(false);
    }, [src]);

    if (hasError) {
        return (
            <div
                aria-label={alt}
                className="w-10 h-10 rounded bg-black/5 flex items-center justify-center text-[#667781] flex-shrink-0"
            >
                <PictureOutlined className="text-sm" />
            </div>
        );
    }

    return (
        <img
            src={src}
            alt={alt}
            onError={() => setHasError(true)}
            className="w-10 h-10 rounded object-cover flex-shrink-0"
        />
    );
};

const getAttachmentDisplayLabel = (content?: string | null, messageType?: string | null): string => {
    const raw = String(content || "").trim();
    if (!raw) return "Document";
    const firstLine = raw.split(/\r?\n/)[0]?.trim() || raw;
    if (messageType === "template" && firstLine.startsWith("[Template:")) {
        return firstLine.length > 60 ? `${firstLine.slice(0, 57)}...` : firstLine;
    }
    return firstLine.length > 60 ? `${firstLine.slice(0, 57)}...` : firstLine;
};

interface WhatsappInboxProps {
    token?: string;
    apiUrl?: string;
    currentUserId?: number;
    metaConnected: boolean;
    loadingConnection?: boolean;
    onNavigateToTemplates?: () => void;
    onUnresolvedCountChange?: (count: number) => void;
}

export const WhatsappInbox: React.FC<WhatsappInboxProps> = ({
    token,
    apiUrl,
    currentUserId,
    metaConnected,
    loadingConnection = false,
    onNavigateToTemplates,
    onUnresolvedCountChange,
}) => {
    // ── States ──────────────────────────────────────────────────────────────
    const [conversations, setConversations] = useState<Conversation[]>([]);
    const [counts, setCounts] = useState<{
        all: number;
        mine: number;
        unassigned: number;
        open: number;
        resolved: number;
    }>({ all: 0, mine: 0, unassigned: 0, open: 0, resolved: 0 });
    const [activeConversationId, setActiveConversationId] = useState<number | null>(null);
    const [messages, setMessages] = useState<ConversationMessage[]>([]);
    const [isWindowOpen, setIsWindowOpen] = useState(false);
    const [windowExpiresAt, setWindowExpiresAt] = useState<string | null>(null);

    const [loadingConversations, setLoadingConversations] = useState(false);
    const [loadingMessages, setLoadingMessages] = useState(false);
    const [messagesError, setMessagesError] = useState<string | null>(null);
    const activeMessagesRequestRef = useRef<number>(0);
    const [sendingReply, setSendingReply] = useState(false);
    const [replyText, setReplyText] = useState("");

    // Scope filter: "all" | "mine" (Assigned to me) | "unassigned"
    const [scope, setScope] = useState<"all" | "mine" | "unassigned">("all");
    const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
    const [statusFilter, setStatusFilter] = useState<"open" | "resolved" | undefined>("open");
    const [searchQuery, setSearchQuery] = useState("");

    // Search filters within dropdown menus
    const [categorySearchText, setCategorySearchText] = useState("");
    const [assigneeSearchText, setAssigneeSearchText] = useState("");

    // Data lists
    const [categories, setCategories] = useState<InboxCategory[]>([]);
    const [teamUsers, setTeamUsers] = useState<InboxUser[]>([]);

    // Category Management Modal
    const [categoryModalOpen, setCategoryModalOpen] = useState(false);
    const [newCategoryName, setNewCategoryName] = useState("");
    const [newCategoryColor, setNewCategoryColor] = useState(OUTLOOK_COLORS[0].bar);
    const [creatingCategory, setCreatingCategory] = useState(false);
    const [deletingCategoryId, setDeletingCategoryId] = useState<number | null>(null);

    // Reply bar media attachment, quote-reply, & emoji picker
    const [replyingToMessage, setReplyingToMessage] = useState<ConversationMessage | null>(null);
    const [highlightedMessageId, setHighlightedMessageId] = useState<number | null>(null);
    const [replyAttachment, setReplyAttachment] = useState<AttachmentFile | null>(null);
    const [uploadingReplyAttachment, setUploadingReplyAttachment] = useState(false);
    const replyFileInputRef = useRef<HTMLInputElement>(null);
    const replyTextInputRef = useRef<HTMLInputElement>(null);
    const messageRowRefs = useRef<Record<number, HTMLDivElement | null>>({});
    const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
    const [activeEmojiCategory, setActiveEmojiCategory] = useState(0);
    const [emojiSearch, setEmojiSearch] = useState("");

    // New Chat Modal & Attachment States
    const [newChatModalOpen, setNewChatModalOpen] = useState(false);
    const [newChatPhone, setNewChatPhone] = useState("");
    const [newChatName, setNewChatName] = useState("");
    const [newChatCategoryId, setNewChatCategoryId] = useState<number | null>(null);
    const [newChatUserId, setNewChatUserId] = useState<number | null>(null);
    const [newChatMode, setNewChatMode] = useState<"template" | "custom" | "none">("template");
    const [newChatTemplate, setNewChatTemplate] = useState<any | null>(null);
    const [newChatTemplateVars, setNewChatTemplateVars] = useState<Record<string, string>>({});
    const [newChatInitialMessage, setNewChatInitialMessage] = useState("");
    const [newChatAttachment, setNewChatAttachment] = useState<AttachmentFile | null>(null);
    const [creatingChat, setCreatingChat] = useState(false);
    const newChatFileInputRef = useRef<HTMLInputElement>(null);

    // Sync & simulate states
    const [syncingContacts, setSyncingContacts] = useState(false);
    const [simulatingInbound, setSimulatingInbound] = useState(false);

    const messagesEndRef = useRef<HTMLDivElement>(null);
    const pollingTimerRef = useRef<NodeJS.Timeout | null>(null);
    const activeConversationIdRef = useRef<number | null>(activeConversationId);
    activeConversationIdRef.current = activeConversationId;
    const onUnresolvedCountChangeRef = useRef(onUnresolvedCountChange);
    onUnresolvedCountChangeRef.current = onUnresolvedCountChange;
    const prevMsgCountRef = useRef(0);
    const prevConvIdRef = useRef<number | null>(null);

    // Template sending modal states
    const [templateModalOpen, setTemplateModalOpen] = useState(false);
    const [availableTemplates, setAvailableTemplates] = useState<any[]>([]);
    const [loadingTemplates, setLoadingTemplates] = useState(false);
    const [selectedTemplate, setSelectedTemplate] = useState<any | null>(null);
    const [templateVariables, setTemplateVariables] = useState<Record<string, string>>({});
    const [sendingTemplate, setSendingTemplate] = useState(false);

    // ── API Helper ──────────────────────────────────────────────────────────
    const authFetch = useCallback(
        async <T,>(path: string, options: RequestInit = {}): Promise<T> => {
            if (!apiUrl || !token) throw new Error("API configuration or token missing");

            const hasBody = options.body !== undefined && options.body !== null;
            const headers: Record<string, string> = {
                Authorization: `Bearer ${token}`,
                ...getGeoHeadersIfAvailable(),
                ...(hasBody ? { "Content-Type": "application/json" } : {}),
                ...((options.headers as Record<string, string>) || {}),
            };

            const response = await fetch(`${apiUrl}${path}`, {
                ...options,
                headers,
            });

            if (!response.ok) {
                const data = await response.json().catch(() => ({}));
                if (response.status === 403 && data?.code === "ACCESS_RESTRICTED") {
                    notifyAccessRestricted({
                        message: data.message,
                        requireGps: Boolean(data.requireGps),
                        detectedIp: data.detectedIp,
                    });
                }
                const err = data?.message || `Request failed with status ${response.status}`;
                throw new Error(Array.isArray(err) ? err.join(", ") : err);
            }

            return response.json();
        },
        [apiUrl, token]
    );

    // ── File Upload Helper ──────────────────────────────────────────────────
    const uploadFile = async (
        file: File
    ): Promise<{ url: string; filename: string; mediaType: "image" | "video" | "audio" | "document" }> => {
        if (!apiUrl || !token) throw new Error("API or authorization token missing");

        const formData = new FormData();
        formData.append("file", file);
        formData.append("tag", "whatsapp_inbox");
        formData.append("langCode", "en");
        formData.append("defaultLangCode", "en");

        const res = await fetch(`${apiUrl}/uploads/company-file`, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${token}`,
            },
            body: formData,
        });

        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err?.message || "File upload failed");
        }

        const data = await res.json();
        const url = data?.url || data?.signedUrl;
        if (!url) throw new Error("Did not receive URL from file upload");

        let mediaType: "image" | "video" | "audio" | "document" = "document";
        if (file.type.startsWith("image/")) {
            mediaType = "image";
        } else if (file.type.startsWith("video/")) {
            mediaType = "video";
        } else if (file.type.startsWith("audio/")) {
            mediaType = "audio";
        }

        return { url, filename: file.name, mediaType };
    };

    // ── Fetch WhatsApp Categories ───────────────────────────────────────────
    const loadCategories = useCallback(async () => {
        if (!token || !apiUrl) return;
        try {
            const res: any = await authFetch("/whatsapp/inbox/categories");
            const list = Array.isArray(res) ? res : res?.categories || res?.data || [];
            setCategories(list);
        } catch (err) {
            console.error("Failed to load WhatsApp categories", err);
        }
    }, [token, apiUrl, authFetch]);

    // ── Fetch Team Users ────────────────────────────────────────────────────
    const loadTeamUsers = useCallback(async () => {
        if (!token || !apiUrl) return;
        try {
            const res: any = await authFetch("/iam/user?take=100");
            const rawUsers = Array.isArray(res) ? res : res?.data || res?.users || [];
            setTeamUsers(
                rawUsers.map((u: any) => ({
                    id: u.id,
                    firstName: u.firstName,
                    lastName: u.lastName,
                    email: u.email,
                }))
            );
        } catch (err) {
            console.error("Failed to load team users", err);
        }
    }, [token, apiUrl, authFetch]);

    useEffect(() => {
        loadCategories();
        loadTeamUsers();
    }, [loadCategories, loadTeamUsers]);

    useEffect(() => {
        if (categoryModalOpen) {
            loadCategories();
        }
    }, [categoryModalOpen, loadCategories]);

    // ── Fetch Conversations ─────────────────────────────────────────────────
    const loadConversations = useCallback(
        async (silent = false) => {
            if (!token || !apiUrl) return;
            if (!silent) setLoadingConversations(true);

            try {
                const params = new URLSearchParams();
                if (scope) params.set("scope", scope);
                if (statusFilter) params.set("status", statusFilter);
                if (selectedCategoryId) params.set("categoryId", String(selectedCategoryId));
                if (searchQuery.trim()) params.set("search", searchQuery.trim());

                const res: any = await authFetch(`/whatsapp/inbox/conversations?${params.toString()}`);
                const items: Conversation[] = res?.items || [];
                setConversations(items);
                if (res?.counts) {
                    setCounts({
                        all: res.counts.all ?? 0,
                        mine: res.counts.mine ?? 0,
                        unassigned: res.counts.unassigned ?? 0,
                        open: res.counts.open ?? 0,
                        resolved: res.counts.resolved ?? 0,
                    });
                    const unresolved = res.counts.open ?? 0;
                    onUnresolvedCountChangeRef.current?.(unresolved);
                    if (typeof window !== "undefined") {
                        window.dispatchEvent(
                            new CustomEvent("whatsapp_unresolved_count_updated", {
                                detail: { count: unresolved },
                            })
                        );
                    }
                }

                // Auto-select conversation if none selected or if previously active is no longer in view
                const curId = activeConversationIdRef.current;
                if (items.length > 0) {
                    if (!curId || !items.some((it) => it.id === curId)) {
                        setActiveConversationId(items[0].id);
                    }
                } else {
                    setActiveConversationId(null);
                }
            } catch (err: any) {
                if (!silent) message.error(err?.message || "Failed to load conversations");
            } finally {
                if (!silent) setLoadingConversations(false);
            }
        },
        [token, apiUrl, scope, statusFilter, selectedCategoryId, searchQuery, authFetch]
    );

    useEffect(() => {
        loadConversations();
    }, [scope, statusFilter, selectedCategoryId, searchQuery, loadConversations]);

    // ── Fetch Messages for Active Conversation ──────────────────────────────
    const loadMessages = useCallback(
        async (conversationId: number, silent = false) => {
            if (!token || !apiUrl || !conversationId) return;
            const requestId = ++activeMessagesRequestRef.current;
            if (!silent) {
                setLoadingMessages(true);
                setMessagesError(null);
            }

            try {
                const res: any = await authFetch(`/whatsapp/inbox/conversations/${conversationId}/messages`);
                // Ignore stale responses if the agent already switched to another conversation
                if (requestId !== activeMessagesRequestRef.current) return;
                setMessages(Array.isArray(res?.messages) ? res.messages : []);
                setMessagesError(null);
                setIsWindowOpen(Boolean(res?.isWindowOpen));
                setWindowExpiresAt(res?.windowExpiresAt || null);

                // Update unread count locally for selected conversation
                setConversations((prev) =>
                    prev.map((c) => (c.id === conversationId ? { ...c, unreadCount: 0 } : c))
                );
            } catch (err: any) {
                if (requestId !== activeMessagesRequestRef.current) return;
                const errMsg = err?.message || "Failed to load messages";
                if (!silent) {
                    setMessagesError(errMsg);
                    message.error(errMsg);
                }
            } finally {
                if (!silent && requestId === activeMessagesRequestRef.current) {
                    setLoadingMessages(false);
                }
            }
        },
        [token, apiUrl, authFetch]
    );

    useEffect(() => {
        setReplyingToMessage(null);
        setHighlightedMessageId(null);
        setMessagesError(null);
        if (activeConversationId) {
            setMessages([]);
            loadMessages(activeConversationId);
        } else {
            setMessages([]);
        }
    }, [activeConversationId, loadMessages]);

    useEffect(() => {
        return () => {
            if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
        };
    }, []);

    const getQuoteSenderLabel = useCallback(
        (target: { direction?: "inbound" | "outbound" | null; senderName?: string | null }) => {
            if (target.senderName && target.senderName.trim()) return target.senderName.trim();
            if (target.direction === "inbound") {
                const activeConv = conversations.find((c) => c.id === activeConversationId);
                return activeConv?.contactName || activeConv?.contactPhone || "Customer";
            }
            if (target.direction === "outbound") return "Team";
            return "Message";
        },
        [conversations, activeConversationId]
    );

    const getQuoteSnippetText = useCallback(
        (target: { messageType?: string; content?: string; mediaUrl?: string | null }) => {
            const raw = String(target.content || "").trim();
            const isPlaceholder =
                !raw ||
                raw === target.mediaUrl ||
                raw.startsWith("Attachment (");
            if (!isPlaceholder) return raw;
            const kind =
                target.messageType === "image" ||
                target.messageType === "video" ||
                target.messageType === "audio"
                    ? target.messageType
                    : detectMediaKindFromUrl(target.mediaUrl);
            if (kind === "image") return "Photo";
            if (kind === "video") return "Video";
            if (kind === "audio") return "Audio";
            if (target.mediaUrl || target.messageType === "document") return "Document";
            return raw || "Message";
        },
        []
    );

    const handleStartQuoteReply = useCallback((msg: ConversationMessage) => {
        setReplyingToMessage(msg);
        setTimeout(() => {
            replyTextInputRef.current?.focus();
        }, 0);
    }, []);

    const handleJumpToMessage = useCallback((targetId?: number | null) => {
        if (!targetId) return;
        const rowEl = messageRowRefs.current[targetId];
        if (!rowEl) return;
        rowEl.scrollIntoView({ behavior: "smooth", block: "center" });
        setHighlightedMessageId(targetId);
        if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
        highlightTimerRef.current = setTimeout(() => {
            setHighlightedMessageId((curr) => (curr === targetId ? null : curr));
        }, 1800);
    }, []);

    // ── Auto-scroll to bottom of chat only when needed ───────────────────────
    useEffect(() => {
        const isNewChat = activeConversationId !== prevConvIdRef.current;
        const hasNewMessages = messages.length > prevMsgCountRef.current;

        if (isNewChat) {
            messagesEndRef.current?.scrollIntoView({ behavior: "auto" });
        } else if (hasNewMessages) {
            messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
        }

        prevMsgCountRef.current = messages.length;
        prevConvIdRef.current = activeConversationId;
    }, [messages, activeConversationId]);

    // ── Polling Interval (Every 5 seconds) ──────────────────────────────────
    useEffect(() => {
        if (!metaConnected || !token) return;

        pollingTimerRef.current = setInterval(() => {
            loadConversations(true);
            if (activeConversationId) {
                loadMessages(activeConversationId, true);
            }
        }, 5000);

        return () => {
            if (pollingTimerRef.current) clearInterval(pollingTimerRef.current);
        };
    }, [metaConnected, token, activeConversationId, loadConversations, loadMessages]);

    // ── Template Picker Handlers ────────────────────────────────────────────
    const fetchApprovedTemplates = useCallback(async () => {
        setLoadingTemplates(true);
        try {
            const res: any = await authFetch("/whatsapp/templates?limit=100");
            const list = Array.isArray(res) ? res : res?.items || res?.templates || [];
            const approved = list.filter((t: any) => String(t.status || "").toUpperCase() === "APPROVED");
            setAvailableTemplates(approved);
            return approved;
        } catch (err: any) {
            message.error(err?.message || "Failed to load approved templates");
            return [];
        } finally {
            setLoadingTemplates(false);
        }
    }, [authFetch]);

    const extractTemplateVarDefaults = useCallback(
        (tmpl: any, contactNameHint?: string) => {
            const bodyText =
                tmpl?.content ||
                tmpl?.bodyText ||
                tmpl?.components?.find((c: any) => c.type === "BODY")?.text ||
                "";
            const explicitVars: string[] = Array.isArray(tmpl?.variables) ? tmpl.variables : [];
            const matches = bodyText.match(/{{\s*([a-zA-Z0-9_]+)\s*}}/g) || [];
            const keys = Array.from(
                new Set([
                    ...explicitVars,
                    ...matches.map((m: string) => m.replace(/[{}]/g, "").trim()),
                ])
            ).filter(Boolean);

            const vars: Record<string, string> = {};
            keys.forEach((key: string) => {
                if (key === "1" || key.toLowerCase().includes("name")) {
                    vars[key] = contactNameHint || "";
                } else {
                    vars[key] = "";
                }
            });
            return vars;
        },
        []
    );

    const handleOpenTemplateModal = async (targetConvId?: number | React.MouseEvent<HTMLElement>) => {
        const convId = typeof targetConvId === "number" ? targetConvId : activeConversationId;
        const activeC = conversations.find((c) => c.id === convId);
        const nameHint =
            activeC?.contactName && activeC.contactName !== activeC.contactPhone
                ? activeC.contactName
                : "";

        setTemplateModalOpen(true);
        setSelectedTemplate(null);
        setTemplateVariables({});
        const approved = await fetchApprovedTemplates();
        if (approved.length > 0) {
            setSelectedTemplate(approved[0]);
            setTemplateVariables(extractTemplateVarDefaults(approved[0], nameHint));
        }
    };

    const handleSelectTemplate = (tmpl: any) => {
        setSelectedTemplate(tmpl);
        const activeC = conversations.find((c) => c.id === activeConversationId);
        const nameHint =
            activeC?.contactName && activeC.contactName !== activeC.contactPhone
                ? activeC.contactName
                : "";
        setTemplateVariables(extractTemplateVarDefaults(tmpl, nameHint));
    };

    const handleSelectNewChatTemplate = useCallback(
        (tmpl: any, nameOverride?: string) => {
            setNewChatTemplate(tmpl);
            const hint = (nameOverride !== undefined ? nameOverride : newChatName).trim();
            setNewChatTemplateVars(extractTemplateVarDefaults(tmpl, hint));
        },
        [extractTemplateVarDefaults, newChatName]
    );

    useEffect(() => {
        if (newChatModalOpen) {
            fetchApprovedTemplates().then((approved) => {
                if (approved.length > 0) {
                    setNewChatTemplate((prev: any) => {
                        const chosen = prev || approved[0];
                        setNewChatTemplateVars(extractTemplateVarDefaults(chosen, newChatName.trim()));
                        return chosen;
                    });
                }
            });
        }
    }, [newChatModalOpen, fetchApprovedTemplates, extractTemplateVarDefaults]);

    const handleSendTemplate = async () => {
        if (!selectedTemplate || !activeConversationId) return;
        setSendingTemplate(true);
        try {
            await authFetch(`/whatsapp/inbox/conversations/${activeConversationId}/template`, {
                method: "POST",
                body: JSON.stringify({
                    templateName: selectedTemplate.name,
                    languageCode: selectedTemplate.language || "en_US",
                    type: selectedTemplate.type || "text",
                    mediaUrl: selectedTemplate.mediaUrl,
                    variables: templateVariables,
                    bodyVariableNames: Array.isArray(selectedTemplate.variables)
                        ? selectedTemplate.variables
                        : undefined,
                    buttons: selectedTemplate.buttons,
                    replyToMessageId: replyingToMessage?.id || undefined,
                }),
            });
            message.success(`Template "${selectedTemplate.name}" sent successfully!`);
            setTemplateModalOpen(false);
            setReplyingToMessage(null);
            await loadMessages(activeConversationId, true);
            await loadConversations(true);
        } catch (err: any) {
            message.error(err?.message || "Failed to send template");
        } finally {
            setSendingTemplate(false);
        }
    };

    // ── Send Reply (with Media Attachment support) ──────────────────────────
    const handleSendReply = async () => {
        if ((!replyText.trim() && !replyAttachment) || !activeConversationId) return;
        setSendingReply(true);

        try {
            let mediaUrl: string | undefined;
            let mediaType: string | undefined;
            let filename: string | undefined;

            if (replyAttachment) {
                setUploadingReplyAttachment(true);
                const uploaded = await uploadFile(replyAttachment.file);
                mediaUrl = uploaded.url;
                mediaType = uploaded.mediaType;
                filename = uploaded.filename;
            }

            await authFetch(`/whatsapp/inbox/conversations/${activeConversationId}/reply`, {
                method: "POST",
                body: JSON.stringify({
                    text: replyText.trim() || undefined,
                    mediaUrl,
                    mediaType,
                    filename,
                    replyToMessageId: replyingToMessage?.id || undefined,
                }),
            });

            setReplyText("");
            setReplyingToMessage(null);
            setReplyAttachment(null);
            if (replyFileInputRef.current) replyFileInputRef.current.value = "";
            setIsWindowOpen(true);
            await loadMessages(activeConversationId, true);
            await loadConversations(true);
            message.success("Message sent");
        } catch (err: any) {
            const errorMsg = String(err?.message || "");
            if (errorMsg.includes("24-hour") || errorMsg.includes("131047") || errorMsg.includes("Template") || errorMsg.includes("template")) {
                message.warning("The Meta 24-hour customer window is closed for freeform text. Please select an approved template to message this customer.", 5);
                handleOpenTemplateModal();
            } else {
                message.error(err?.message || "Failed to send message");
            }
        } finally {
            setSendingReply(false);
            setUploadingReplyAttachment(false);
        }
    };

    // ── Handle File Selection for Reply Bar ─────────────────────────────────
    const handleSelectReplyFile = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        let mediaType: "image" | "video" | "audio" | "document" = "document";
        let previewUrl: string | undefined;

        if (file.type.startsWith("image/")) {
            mediaType = "image";
            previewUrl = URL.createObjectURL(file);
        } else if (file.type.startsWith("video/")) {
            mediaType = "video";
        } else if (file.type.startsWith("audio/")) {
            mediaType = "audio";
        }

        setReplyAttachment({ file, previewUrl, mediaType });
    };

    // ── Start New Chat (with Approved Template or Direct Message) ───────────
    const handleStartNewChat = async () => {
        if (!newChatPhone.trim()) {
            message.error("Please enter a phone number with country code");
            return;
        }

        if (newChatMode === "template" && !newChatTemplate) {
            message.error("Please select an approved WhatsApp template, or switch to 'Chat Thread Only'");
            return;
        }

        setCreatingChat(true);
        try {
            let mediaUrl: string | undefined;
            let mediaType: string | undefined;
            let filename: string | undefined;

            if (newChatMode === "custom" && newChatAttachment) {
                const uploaded = await uploadFile(newChatAttachment.file);
                mediaUrl = uploaded.url;
                mediaType = uploaded.mediaType;
                filename = uploaded.filename;
            }

            const payload: Record<string, any> = {
                contactPhone: newChatPhone.trim(),
                contactName: newChatName.trim() || undefined,
                categoryId: newChatCategoryId || undefined,
                assignedUserId: newChatUserId || undefined,
            };

            if (newChatMode === "template" && newChatTemplate) {
                payload.templateName = newChatTemplate.name;
                payload.languageCode = newChatTemplate.language || "en_US";
                payload.templateType = newChatTemplate.type || "text";
                payload.mediaUrl = newChatTemplate.mediaUrl || undefined;
                payload.templateVariables = newChatTemplateVars;
                payload.bodyVariableNames = Array.isArray(newChatTemplate.variables)
                    ? newChatTemplate.variables
                    : undefined;
                payload.buttons = newChatTemplate.buttons;
            } else if (newChatMode === "custom") {
                payload.initialMessage = newChatInitialMessage.trim() || undefined;
                payload.mediaUrl = mediaUrl;
                payload.mediaType = mediaType;
                payload.filename = filename;
            }

            const newConv: any = await authFetch("/whatsapp/inbox/conversations", {
                method: "POST",
                body: JSON.stringify(payload),
            });

            setNewChatModalOpen(false);
            setNewChatPhone("");
            setNewChatName("");
            setNewChatInitialMessage("");
            setNewChatCategoryId(null);
            setNewChatUserId(null);
            setNewChatAttachment(null);
            if (newChatFileInputRef.current) newChatFileInputRef.current.value = "";

            setStatusFilter("open");
            if (scope === "mine" && newChatUserId && newChatUserId !== currentUserId) {
                setScope("all");
            }
            if (selectedCategoryId && newChatCategoryId !== selectedCategoryId) {
                setSelectedCategoryId(null);
            }

            await loadConversations(false);
            if (newConv?.id) {
                setActiveConversationId(newConv.id);
                await loadMessages(newConv.id, false);
            }

            if (newConv?.requiresTemplate) {
                message.warning(
                    "Chat created! Because this contact has not messaged you in the last 24 hours, Meta requires an approved template to initiate the conversation.",
                    6
                );
                await handleOpenTemplateModal(newConv?.id);
            } else if (newConv?.initialMessageWarning) {
                message.warning(`Chat created, but initial message could not be sent: ${newConv.initialMessageWarning}`, 6);
            } else {
                message.success(`Chat started with ${newConv?.contactName || newConv?.contactPhone}`);
            }
        } catch (err: any) {
            const errorMsg = String(err?.message || "");
            if (errorMsg.includes("24-hour") || errorMsg.includes("131047") || errorMsg.includes("Template") || errorMsg.includes("template")) {
                message.warning("Chat created, but freeform text outside the Meta 24-hour window requires an approved template. Please select an approved template.", 5);
                setNewChatModalOpen(false);
                setStatusFilter("open");
                await loadConversations(false);
                handleOpenTemplateModal();
            } else {
                message.error(err?.message || "Failed to start chat");
            }
        } finally {
            setCreatingChat(false);
        }
    };

    // ── Handle File Selection for New Chat Modal ────────────────────────────
    const handleSelectNewChatFile = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        let mediaType: "image" | "video" | "audio" | "document" = "document";
        let previewUrl: string | undefined;

        if (file.type.startsWith("image/")) {
            mediaType = "image";
            previewUrl = URL.createObjectURL(file);
        } else if (file.type.startsWith("video/")) {
            mediaType = "video";
        } else if (file.type.startsWith("audio/")) {
            mediaType = "audio";
        }

        setNewChatAttachment({ file, previewUrl, mediaType });
    };

    // ── Create New Dedicated WhatsApp Category ──────────────────────────────
    const handleCreateCategory = async () => {
        if (!newCategoryName.trim()) {
            message.error("Please enter a category name");
            return;
        }

        setCreatingCategory(true);
        try {
            await authFetch("/whatsapp/inbox/categories", {
                method: "POST",
                body: JSON.stringify({
                    name: newCategoryName.trim(),
                    color: newCategoryColor,
                }),
            });
            message.success(`Category "${newCategoryName.trim()}" created`);
            setNewCategoryName("");
            await loadCategories();
        } catch (err: any) {
            message.error(err?.message || "Failed to create category");
        } finally {
            setCreatingCategory(false);
        }
    };

    // ── Delete Category ─────────────────────────────────────────────────────
    const handleDeleteCategory = async (id: number) => {
        setDeletingCategoryId(id);
        try {
            await authFetch(`/whatsapp/inbox/categories/${id}`, {
                method: "DELETE",
            });
            message.success("Category deleted");
            if (selectedCategoryId === id) setSelectedCategoryId(null);
            await loadCategories();
            await loadConversations(true);
        } catch (err: any) {
            message.error(err?.message || "Failed to delete category");
        } finally {
            setDeletingCategoryId(null);
        }
    };

    // ── Sync Existing Contacts Into Inbox ───────────────────────────────────
    const handleSyncContacts = async () => {
        setSyncingContacts(true);
        try {
            const res: any = await authFetch("/whatsapp/inbox/conversations/sync", {
                method: "POST",
                body: JSON.stringify({}),
            });
            message.success(`Synced ${res.syncedCount || 0} contacts into the inbox`);
            await loadConversations(false);
        } catch (err: any) {
            message.error(err?.message || "Failed to sync contacts");
        } finally {
            setSyncingContacts(false);
        }
    };

    // ── Simulate Inbound Test Message ───────────────────────────────────────
    const handleSimulateInbound = async () => {
        setSimulatingInbound(true);
        try {
            await authFetch("/whatsapp/inbox/conversations/simulate", {
                method: "POST",
                body: JSON.stringify({
                    from: "+971588784735",
                    senderName: "Gokce",
                    text: "Hi! I would like to book a SPA treatment for tomorrow at 4 PM.",
                }),
            });
            message.success("Simulated inbound message from Gokce received!");
            await loadConversations(false);
        } catch (err: any) {
            message.error(err?.message || "Failed to simulate message");
        } finally {
            setSimulatingInbound(false);
        }
    };

    // ── Assign Conversation (with @ user tag) ───────────────────────────────
    const handleAssignUser = async (userId: number | null) => {
        if (!activeConversationId) return;

        try {
            const updated: any = await authFetch(
                `/whatsapp/inbox/conversations/${activeConversationId}/assign`,
                {
                    method: "PUT",
                    body: JSON.stringify({ assignedUserId: userId }),
                }
            );

            setConversations((prev) =>
                prev.map((c) =>
                    c.id === activeConversationId
                        ? { ...c, assignedUser: updated.assignedUser, assignedUserId: userId }
                        : c
                )
            );
            const assignedName = getUserDisplayName(updated.assignedUser);
            message.success(userId ? `Assigned to @${assignedName}` : "Conversation unassigned");
        } catch (err: any) {
            message.error(err?.message || "Failed to update assignment");
        }
    };

    // ── Assign Category (Outlook Color-Coded) ───────────────────────────────
    const handleAssignCategory = async (categoryId: number | null) => {
        if (!activeConversationId) return;

        try {
            const updated: any = await authFetch(
                `/whatsapp/inbox/conversations/${activeConversationId}/category`,
                {
                    method: "PUT",
                    body: JSON.stringify({ categoryId }),
                }
            );

            setConversations((prev) =>
                prev.map((c) =>
                    c.id === activeConversationId
                        ? { ...c, category: updated.category, categoryId }
                        : c
                )
            );
            message.success(categoryId ? `Category set to "${updated.category?.name}"` : "Category removed");
        } catch (err: any) {
            message.error(err?.message || "Failed to update category");
        }
    };

    // ── Toggle Status (Open / Resolved) ─────────────────────────────────────
    const handleToggleStatus = async (newStatus: "open" | "resolved") => {
        if (!activeConversationId) return;

        try {
            await authFetch(`/whatsapp/inbox/conversations/${activeConversationId}/status`, {
                method: "PUT",
                body: JSON.stringify({ status: newStatus }),
            });

            setConversations((prev) =>
                prev.map((c) => (c.id === activeConversationId ? { ...c, status: newStatus } : c))
            );
            message.success(
                newStatus === "resolved"
                    ? "Conversation marked as Resolved"
                    : "Conversation unresolved (moved to Open inbox)"
            );
            await loadConversations(true);
        } catch (err: any) {
            message.error(err?.message || "Failed to update status");
        }
    };

    // ── Cycle Message Delivery / Read Receipt (sent -> delivered -> read) ────
    const handleCycleMessageStatus = async (messageId: number, currentStatus: string) => {
        const nextStatusMap: Record<string, "sent" | "delivered" | "read"> = {
            pending: "sent",
            sent: "delivered",
            delivered: "read",
            read: "sent",
            failed: "sent",
        };
        const nextStatus = nextStatusMap[currentStatus] || "sent";

        // Optimistically update message in active view
        setMessages((prev) =>
            prev.map((msg) => (msg.id === messageId ? { ...msg, status: nextStatus } : msg))
        );

        try {
            await authFetch(`/whatsapp/inbox/messages/${messageId}/status`, {
                method: "PUT",
                body: JSON.stringify({ status: nextStatus }),
            });
            message.info(
                nextStatus === "read"
                    ? "Receipt: Double Blue Tick (Read)"
                    : nextStatus === "delivered"
                    ? "Receipt: Double Gray Tick (Delivered)"
                    : "Receipt: Single Gray Tick (Sent)"
            );
        } catch {
            // Silently fallback if offline
        }
    };

    // ── Helpers ─────────────────────────────────────────────────────────────
    const activeConversation = conversations.find((c) => c.id === activeConversationId);

    const formatRemainingWindow = () => {
        if (!windowExpiresAt) return null;
        const diffMs = new Date(windowExpiresAt).getTime() - Date.now();
        if (diffMs <= 0) return "Expired";
        const hours = Math.floor(diffMs / (1000 * 60 * 60));
        const mins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
        return `${hours}h ${mins}m left`;
    };

    const remainingWindowStr = formatRemainingWindow();

    const getUserDisplayName = (u?: InboxUser | null) => {
        if (!u) return "Unassigned";
        if (u.firstName || u.lastName) return `${u.firstName || ""} ${u.lastName || ""}`.trim();
        return u.email;
    };

    // Active conversation color & assignee
    const activeOutlookColor = getCategoryOutlookColor(activeConversation?.category || activeConversation?.categoryId);
    const activeAssigneeName = getUserDisplayName(activeConversation?.assignedUser);

    // ── Filtered Categories for Outlook Category Menu ───────────────────────
    const filteredCategories = categories.filter((c) => {
        const q = categorySearchText.toLowerCase().trim();
        if (!q) return true;
        return c.name.toLowerCase().includes(q);
    });

    const outlookCategoryMenu = (
        <Menu className="p-1 rounded-xl shadow-lg border border-gray-100 min-w-[240px]">
            <div className="p-2 border-b border-gray-100" onClick={(e) => e.stopPropagation()}>
                <Input
                    size="small"
                    placeholder="Search categories..."
                    prefix={<SearchOutlined className="text-gray-400 text-xs" />}
                    value={categorySearchText}
                    onChange={(e) => setCategorySearchText(e.target.value)}
                    allowClear
                    className="rounded-lg text-xs"
                />
            </div>
            <div className="px-3 py-1.5 text-[11px] font-semibold text-gray-400 uppercase tracking-wider flex items-center justify-between">
                <span>Outlook Categories</span>
                <span className="text-[10px] text-gray-400 font-normal">({filteredCategories.length})</span>
            </div>
            <div className="max-h-56 overflow-y-auto">
                {filteredCategories.length === 0 ? (
                    <div className="px-3 py-2 text-xs text-gray-400 text-center">No categories found</div>
                ) : (
                    filteredCategories.map((cat) => {
                        const color = getCategoryOutlookColor(cat);
                        const isSelected = activeConversation?.categoryId === cat.id;
                        return (
                            <Menu.Item
                                key={cat.id}
                                onClick={() => handleAssignCategory(cat.id)}
                                className="rounded-lg my-0.5"
                            >
                                <div className="flex items-center justify-between py-0.5">
                                    <div className="flex items-center gap-2.5">
                                        <span
                                            className="w-3.5 h-3.5 rounded-sm flex-shrink-0 shadow-xs"
                                            style={{ backgroundColor: color.swatch }}
                                        />
                                        <span className={`text-xs ${isSelected ? "font-bold text-gray-900" : "text-gray-700"}`}>
                                            {cat.name}
                                        </span>
                                    </div>
                                    {isSelected && <CheckOutlined className="text-xs text-green-600" />}
                                </div>
                            </Menu.Item>
                        );
                    })
                )}
            </div>
            <Menu.Divider />
            <Menu.Item
                key="manage-categories"
                onClick={() => setCategoryModalOpen(true)}
                className="text-[#00a884] font-semibold rounded-lg text-xs"
            >
                <SettingOutlined className="mr-1.5" /> Manage Categories (Settings)
            </Menu.Item>
            {activeConversation?.categoryId && (
                <Menu.Item
                    key="clear"
                    onClick={() => handleAssignCategory(null)}
                    className="text-red-500 rounded-lg text-xs"
                >
                    <CloseCircleOutlined className="mr-1.5" /> Clear Category
                </Menu.Item>
            )}
        </Menu>
    );

    // ── Filtered Assignees for Assignee Dropdown Menu ────────────────────────
    const filteredUsers = teamUsers.filter((u) => {
        const q = assigneeSearchText.toLowerCase().trim();
        if (!q) return true;
        const name = getUserDisplayName(u).toLowerCase();
        return name.includes(q) || u.email.toLowerCase().includes(q);
    });

    const assigneeMenu = (
        <Menu className="p-1 rounded-xl shadow-lg border border-gray-100 min-w-[240px]">
            <div className="p-2 border-b border-gray-100" onClick={(e) => e.stopPropagation()}>
                <Input
                    size="small"
                    placeholder="Search user..."
                    prefix={<SearchOutlined className="text-gray-400 text-xs" />}
                    value={assigneeSearchText}
                    onChange={(e) => setAssigneeSearchText(e.target.value)}
                    allowClear
                    className="rounded-lg text-xs"
                />
            </div>
            <div className="px-3 py-1.5 text-[11px] font-semibold text-gray-400 uppercase tracking-wider flex items-center justify-between">
                <span>Assign with @</span>
                <span className="text-[10px] text-gray-400 font-normal">({filteredUsers.length})</span>
            </div>
            <div className="max-h-56 overflow-y-auto">
                {filteredUsers.length === 0 ? (
                    <div className="px-3 py-2 text-xs text-gray-400 text-center">No users found</div>
                ) : (
                    filteredUsers.map((u) => {
                        const name = getUserDisplayName(u);
                        const isSelected = activeConversation?.assignedUserId === u.id;
                        return (
                            <Menu.Item
                                key={u.id}
                                onClick={() => handleAssignUser(u.id)}
                                className="rounded-lg my-0.5"
                            >
                                <div className="flex items-center justify-between py-0.5">
                                    <div className="flex items-center gap-2">
                                        <Avatar size={22} style={{ backgroundColor: "#2563EB" }} icon={<UserOutlined />} />
                                        <span className={`text-xs ${isSelected ? "font-bold text-gray-900" : "text-gray-700"}`}>
                                            @{name}
                                        </span>
                                    </div>
                                    {isSelected && <CheckOutlined className="text-xs text-blue-600" />}
                                </div>
                            </Menu.Item>
                        );
                    })
                )}
            </div>
            {activeConversation?.assignedUserId && (
                <>
                    <Menu.Divider />
                    <Menu.Item
                        key="unassign"
                        onClick={() => handleAssignUser(null)}
                        className="text-gray-500 rounded-lg text-xs"
                    >
                        <CloseCircleOutlined className="mr-1.5" /> Unassign (Set to Open)
                    </Menu.Item>
                </>
            )}
        </Menu>
    );

    // ── Emoji Picker Popover Content ─────────────────────────────────────────
    const filteredEmojis = useMemo(() => {
        if (!emojiSearch.trim()) {
            return EMOJI_CATEGORIES[activeEmojiCategory]?.emojis || [];
        }
        const term = emojiSearch.trim().toLowerCase();
        const matches: string[] = [];
        for (const [kw, list] of Object.entries(EMOJI_KEYWORD_MAP)) {
            if (kw.includes(term) || term.includes(kw)) {
                matches.push(...list);
            }
        }
        if (matches.length > 0) {
            return Array.from(new Set(matches));
        }
        return EMOJI_CATEGORIES.flatMap((c) => c.emojis);
    }, [emojiSearch, activeEmojiCategory]);

    const emojiPickerContent = (
        <div className="w-72 sm:w-80 p-2.5 bg-white rounded-2xl shadow-xl border border-gray-100 select-none">
            {/* Search Input */}
            <div className="mb-2">
                <Input
                    size="small"
                    prefix={<SearchOutlined className="text-gray-400 text-xs" />}
                    placeholder="Search emojis (smile, heart, ok...)"
                    value={emojiSearch}
                    onChange={(e) => setEmojiSearch(e.target.value)}
                    allowClear
                    className="rounded-lg text-xs bg-gray-50 border-gray-200"
                />
            </div>

            {/* Category Navigation Tabs */}
            {!emojiSearch.trim() && (
                <div className="flex items-center justify-between border-b border-gray-100 pb-1.5 mb-2 px-1">
                    {EMOJI_CATEGORIES.map((cat, idx) => (
                        <button
                            key={cat.name}
                            type="button"
                            onClick={() => setActiveEmojiCategory(idx)}
                            className={`p-1.5 rounded-lg text-base transition-all flex items-center justify-center ${
                                activeEmojiCategory === idx
                                    ? "bg-green-50 text-[#00a884] shadow-xs scale-110"
                                    : "hover:bg-gray-100 text-gray-500 opacity-60 hover:opacity-100"
                            }`}
                            title={cat.name}
                        >
                            <span>{cat.icon}</span>
                        </button>
                    ))}
                </div>
            )}

            {/* Emoji Grid */}
            <div className="h-52 overflow-y-auto pr-1 grid grid-cols-8 gap-1 scrollbar-thin">
                {filteredEmojis.map((emoji, i) => (
                    <button
                        key={`${emoji}-${i}`}
                        type="button"
                        onClick={() => {
                            setReplyText((prev) => prev + emoji);
                        }}
                        className="w-8 h-8 rounded-lg hover:bg-gray-100 active:bg-gray-200 flex items-center justify-center text-lg transition-transform hover:scale-125 cursor-pointer border-0 bg-transparent p-0"
                    >
                        {emoji}
                    </button>
                ))}
            </div>

            {/* Footer */}
            <div className="pt-2 mt-1 border-t border-gray-100 flex items-center justify-between text-[11px] text-gray-400 px-1">
                <span>{emojiSearch.trim() ? "Search results" : EMOJI_CATEGORIES[activeEmojiCategory]?.name}</span>
                <button
                    type="button"
                    onClick={() => setEmojiPickerOpen(false)}
                    className="text-[#00a884] hover:underline font-semibold"
                >
                    Done
                </button>
            </div>
        </div>
    );

    // ── Initial Connection Check Loading State ─────────────────────────────
    if (loadingConnection && !metaConnected) {
        return (
            <div className="bg-white rounded-2xl border border-gray-200/80 p-12 text-center shadow-sm">
                <div className="w-16 h-16 rounded-3xl bg-green-50 text-[#00a884] mx-auto flex items-center justify-center text-3xl mb-4">
                    <MdWhatsapp />
                </div>
                <div className="mb-3">
                    <Spin size="large" />
                </div>
                <h3 className="text-lg font-semibold text-gray-800 mb-1">Connecting to WhatsApp Business...</h3>
                <p className="text-gray-500 text-sm max-w-md mx-auto m-0">
                    Checking your active WhatsApp connection and loading your team inbox.
                </p>
            </div>
        );
    }

    // ── Not Connected Warning ───────────────────────────────────────────────
    if (!metaConnected) {
        return (
            <div className="bg-white rounded-2xl border border-gray-200/80 p-12 text-center shadow-sm">
                <div className="w-16 h-16 rounded-3xl bg-green-50 text-[#00a884] mx-auto flex items-center justify-center text-3xl mb-4">
                    <MdWhatsapp />
                </div>
                <h3 className="text-xl font-bold text-gray-800 mb-2">WhatsApp Business Not Connected</h3>
                <p className="text-gray-500 max-w-md mx-auto mb-6">
                    Connect your official WhatsApp Business Account using the button in the header above to start receiving customer messages and organizing your team inbox.
                </p>
            </div>
        );
    }

    return (
        <div className="bg-[#ffffff] rounded-xl border border-gray-200 shadow-sm overflow-hidden grid grid-cols-1 md:grid-cols-[410px_minmax(0,1fr)] lg:grid-cols-[440px_minmax(0,1fr)] xl:grid-cols-[470px_minmax(0,1fr)] h-[calc(100vh-140px)] min-h-[560px] max-h-[880px] w-full max-w-full min-w-0 font-sans">
            {/* ══════════════════════════════════════════════════════════════════
                LEFT PANEL: WHATSAPP DESKTOP CHAT LIST & OUTLOOK CATEGORIES
            ══════════════════════════════════════════════════════════════════ */}
            <div className="w-full min-w-0 h-full min-h-0 border-r border-[#e9edef] flex flex-col bg-[#ffffff] overflow-hidden">
                {/* 1. Header Toolbar (WhatsApp Desktop Style) */}
                <div className="h-16 px-4 bg-[#ffffff] border-b border-[#e9edef] flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                        <Avatar
                            size={40}
                            style={{ backgroundColor: "#00a884" }}
                            icon={<MdWhatsapp className="text-2xl text-white" />}
                        />
                        <div>
                            <div className="text-sm font-bold text-[#111b21] leading-tight">Shared Team Inbox</div>
                            <div className="text-[11px] text-[#667781] leading-none mt-0.5">Multi-User WhatsApp</div>
                        </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                        {/* Manage Categories Setting Button */}
                        <Tooltip title="Manage WhatsApp Categories (Company Settings)">
                            <Button
                                type="text"
                                shape="circle"
                                icon={<SettingOutlined className="text-[#54656f]" />}
                                onClick={() => setCategoryModalOpen(true)}
                            />
                        </Tooltip>

                        {/* New Chat Button */}
                        <Tooltip title="Start a new chat with a contact">
                            <Button
                                type="primary"
                                size="small"
                                icon={<PlusOutlined />}
                                style={{ backgroundColor: "#00a884", borderColor: "#00a884" }}
                                onClick={() => setNewChatModalOpen(true)}
                                className="rounded-lg text-xs font-semibold shadow-xs"
                            >
                                New Chat
                            </Button>
                        </Tooltip>

                        {/* Refresh Button */}
                        <Tooltip title="Refresh chats">
                            <Button
                                type="text"
                                shape="circle"
                                icon={<SyncOutlined className="text-[#54656f]" />}
                                onClick={() => loadConversations(false)}
                                loading={loadingConversations}
                            />
                        </Tooltip>
                    </div>
                </div>

                {/* 2. Search Bar (WhatsApp Web Style) */}
                <div className="p-2.5 bg-white border-b border-[#f0f2f5]">
                    <div className="relative flex items-center bg-[#f0f2f5] rounded-lg px-3 py-1.5">
                        <SearchOutlined className="text-[#54656f] mr-2.5 text-sm" />
                        <input
                            type="text"
                            placeholder="Search or start new chat"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full bg-transparent border-none outline-none text-xs text-[#111b21] placeholder-[#667781]"
                        />
                    </div>
                </div>

                {/* 2.5 & 3. WhatsApp Web Style Filter Pills (Status + Assignment) */}
                <div className="px-3 pt-2 pb-2 bg-white border-b border-[#f0f2f5] space-y-2">
                    {/* Row 1: Open, Resolved, All (WhatsApp Web Pill Style) */}
                    <div className="flex items-center gap-2 flex-wrap">
                        <button
                            type="button"
                            onClick={() => setStatusFilter("open")}
                            className={`px-3.5 py-1 rounded-full text-[13px] border transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
                                statusFilter === "open"
                                    ? "bg-[#d9fdd3] text-[#008069] border-[#b7e4c7] font-semibold"
                                    : "bg-white text-[#54656f] border-[#d1d7db] hover:bg-[#f5f6f6] font-medium"
                            }`}
                        >
                            <span>Open</span>
                            <span className={`text-[12px] ${statusFilter === "open" ? "text-[#008069] font-semibold" : "text-[#667781]"}`}>
                                {counts.open}
                            </span>
                        </button>

                        <button
                            type="button"
                            onClick={() => setStatusFilter("resolved")}
                            className={`px-3.5 py-1 rounded-full text-[13px] border transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
                                statusFilter === "resolved"
                                    ? "bg-[#d9fdd3] text-[#008069] border-[#b7e4c7] font-semibold"
                                    : "bg-white text-[#54656f] border-[#d1d7db] hover:bg-[#f5f6f6] font-medium"
                            }`}
                        >
                            <span>Resolved</span>
                            <span className={`text-[12px] ${statusFilter === "resolved" ? "text-[#008069] font-semibold" : "text-[#667781]"}`}>
                                {counts.resolved}
                            </span>
                        </button>

                        <button
                            type="button"
                            onClick={() => setStatusFilter(undefined)}
                            className={`px-3.5 py-1 rounded-full text-[13px] border transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
                                statusFilter === undefined
                                    ? "bg-[#d9fdd3] text-[#008069] border-[#b7e4c7] font-semibold"
                                    : "bg-white text-[#54656f] border-[#d1d7db] hover:bg-[#f5f6f6] font-medium"
                            }`}
                        >
                            <span>All</span>
                            <span className={`text-[12px] ${statusFilter === undefined ? "text-[#008069] font-semibold" : "text-[#667781]"}`}>
                                {counts.all}
                            </span>
                        </button>
                    </div>

                    {/* Row 2: All, Assigned to me, Unassigned (WhatsApp Web Pill Style) */}
                    <div className="flex items-center gap-2 flex-wrap">
                        <button
                            type="button"
                            onClick={() => setScope("all")}
                            className={`px-3.5 py-1 rounded-full text-[13px] border transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
                                scope === "all"
                                    ? "bg-[#d9fdd3] text-[#008069] border-[#b7e4c7] font-semibold"
                                    : "bg-white text-[#54656f] border-[#d1d7db] hover:bg-[#f5f6f6] font-medium"
                            }`}
                        >
                            <span>All</span>
                            <span className={`text-[12px] ${scope === "all" ? "text-[#008069] font-semibold" : "text-[#667781]"}`}>
                                {counts.all}
                            </span>
                        </button>

                        <button
                            type="button"
                            onClick={() => setScope("mine")}
                            className={`px-3.5 py-1 rounded-full text-[13px] border transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
                                scope === "mine"
                                    ? "bg-[#d9fdd3] text-[#008069] border-[#b7e4c7] font-semibold"
                                    : "bg-white text-[#54656f] border-[#d1d7db] hover:bg-[#f5f6f6] font-medium"
                            }`}
                        >
                            <span>Assigned to me</span>
                            <span className={`text-[12px] ${scope === "mine" ? "text-[#008069] font-semibold" : "text-[#667781]"}`}>
                                {counts.mine}
                            </span>
                        </button>

                        <button
                            type="button"
                            onClick={() => setScope("unassigned")}
                            className={`px-3.5 py-1 rounded-full text-[13px] border transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
                                scope === "unassigned"
                                    ? "bg-[#d9fdd3] text-[#008069] border-[#b7e4c7] font-semibold"
                                    : "bg-white text-[#54656f] border-[#d1d7db] hover:bg-[#f5f6f6] font-medium"
                            }`}
                        >
                            <span>Unassigned</span>
                            <span className={`text-[12px] ${scope === "unassigned" ? "text-[#008069] font-semibold" : "text-[#667781]"}`}>
                                {counts.unassigned}
                            </span>
                        </button>
                    </div>

                    {/* 4. Dedicated Outlook Color-Coded Categories Quick Filter Chips */}
                    <div className="flex items-center gap-1.5 overflow-x-auto py-1 scrollbar-none">
                        <span className="text-[11px] font-semibold text-[#8696a0] flex-shrink-0 flex items-center gap-1 mr-0.5">
                            <TagOutlined className="text-xs" /> Categories:
                        </span>

                        {/* Clear category filter pill */}
                        {selectedCategoryId !== null && (
                            <button
                                onClick={() => setSelectedCategoryId(null)}
                                className="px-2 py-0.5 text-[11px] rounded-md bg-gray-200 text-gray-700 font-semibold hover:bg-gray-300 flex-shrink-0"
                            >
                                ✕ Clear
                            </button>
                        )}

                        {categories.length === 0 ? (
                            <span className="text-[11px] text-gray-400 italic">None created yet</span>
                        ) : (
                            categories.map((cat) => {
                                const color = getCategoryOutlookColor(cat);
                                const isSelected = selectedCategoryId === cat.id;
                                return (
                                    <button
                                        key={cat.id}
                                        onClick={() => setSelectedCategoryId(isSelected ? null : cat.id)}
                                        style={{
                                            backgroundColor: isSelected ? color.bar : color.bg,
                                            color: isSelected ? "#ffffff" : color.text,
                                            borderColor: color.border,
                                        }}
                                        className={`px-2.5 py-0.5 text-[11px] rounded-md font-medium border flex items-center gap-1.5 flex-shrink-0 transition-all ${
                                            isSelected ? "shadow-xs ring-1 ring-offset-1 ring-gray-400" : "hover:opacity-90"
                                        }`}
                                    >
                                        <span
                                            className="w-2 h-2 rounded-full flex-shrink-0"
                                            style={{ backgroundColor: isSelected ? "#ffffff" : color.swatch }}
                                        />
                                        <span>{cat.name}</span>
                                    </button>
                                );
                            })
                        )}

                        {/* Add/Manage Categories pill */}
                        <button
                            onClick={() => setCategoryModalOpen(true)}
                            className="px-2 py-0.5 text-[11px] rounded-md border border-dashed border-gray-300 text-gray-500 hover:border-[#00a884] hover:text-[#00a884] flex items-center gap-1 flex-shrink-0 transition-colors"
                        >
                            <PlusOutlined className="text-[10px]" /> Manage
                        </button>
                    </div>
                </div>

                {/* 5. Chat List (WhatsApp Desktop Layout + Outlook Color Bar) */}
                <div className="flex-1 overflow-y-auto divide-y divide-[#f0f2f5]">
                    {loadingConversations ? (
                        <div className="p-8 text-center">
                            <Spin />
                            <div className="text-xs text-[#667781] mt-2">Loading WhatsApp chats...</div>
                        </div>
                    ) : conversations.length === 0 ? (
                        <div className="p-6 text-center text-[#667781] space-y-3">
                            <div className="w-12 h-12 rounded-full bg-green-50 text-[#00a884] mx-auto flex items-center justify-center text-2xl shadow-xs">
                                {statusFilter === "resolved" ? <CheckCircleOutlined className="text-gray-500" /> : <MessageOutlined />}
                            </div>
                            <div>
                                <div className="text-sm font-bold text-[#111b21]">
                                    {statusFilter === "resolved" ? "No resolved chats" : "No chats yet"}
                                </div>
                                <p className="text-xs text-[#8696a0] max-w-xs mx-auto m-0 mt-1 leading-relaxed">
                                    {statusFilter === "resolved"
                                        ? "Conversations marked as resolved will appear here for reference. You can reopen any resolved chat at any time."
                                        : "Inbound messages will automatically appear when guests text your WhatsApp number. You can also start a chat or sync existing contacts."}
                                </p>
                            </div>

                            {statusFilter === "resolved" ? (
                                <div className="pt-2">
                                    <Button
                                        onClick={() => setStatusFilter("open")}
                                        className="rounded-xl text-xs font-medium h-9"
                                    >
                                        View Open Inbox ({counts.open})
                                    </Button>
                                </div>
                            ) : (
                                <div className="flex flex-col gap-2 pt-2 max-w-[260px] mx-auto">
                                    <Button
                                        type="primary"
                                        icon={<PlusOutlined />}
                                        style={{ backgroundColor: "#00a884", borderColor: "#00a884" }}
                                        onClick={() => setNewChatModalOpen(true)}
                                        className="rounded-xl shadow-xs text-xs font-semibold h-9"
                                    >
                                        Start New Chat
                                    </Button>

                                    <Button
                                        icon={<SyncOutlined spin={syncingContacts} />}
                                        onClick={handleSyncContacts}
                                        loading={syncingContacts}
                                        className="rounded-xl text-xs font-medium h-9"
                                    >
                                        Sync Existing Contacts
                                    </Button>

                                    <Button
                                        type="dashed"
                                        icon={<ThunderboltOutlined />}
                                        onClick={handleSimulateInbound}
                                        loading={simulatingInbound}
                                        className="rounded-xl text-xs text-blue-600 border-blue-200 h-9"
                                    >
                                        Test Inbound Message
                                    </Button>
                                </div>
                            )}
                        </div>
                    ) : (
                        conversations.map((c) => {
                            const isSelected = c.id === activeConversationId;
                            const color = getCategoryOutlookColor(c.category || c.categoryId);
                            const hasCategory = Boolean(c.category);

                            return (
                                <div
                                    key={c.id}
                                    onClick={() => setActiveConversationId(c.id)}
                                    style={{
                                        borderLeftColor: hasCategory ? color.bar : "transparent",
                                        borderLeftWidth: "4px",
                                    }}
                                    className={`px-3.5 py-3 cursor-pointer transition-all flex items-start gap-3 relative hover:bg-[#f5f6f6] ${
                                        isSelected ? "bg-[#f0f2f5]" : "bg-white"
                                    }`}
                                >
                                    {/* Contact Avatar */}
                                    <Avatar
                                        size={46}
                                        style={{ backgroundColor: isSelected ? "#00a884" : "#dfe5e7", color: isSelected ? "#fff" : "#54656f" }}
                                        icon={<UserOutlined />}
                                        className="flex-shrink-0 mt-0.5"
                                    />

                                    {/* Chat Details */}
                                    <div className="flex-1 min-w-0">
                                        {/* Top Row: Name + Time */}
                                        <div className="flex items-center justify-between mb-0.5">
                                            <span className="font-semibold text-sm text-[#111b21] truncate">
                                                {c.contactName || c.contactPhone}
                                            </span>
                                            <span className={`text-[11px] flex-shrink-0 ml-1 ${c.unreadCount > 0 ? "text-[#00a884] font-bold" : "text-[#667781]"}`}>
                                                {dayjs(c.lastMessageAt).fromNow(true)}
                                            </span>
                                        </div>

                                        {/* Middle Row: Message snippet + Unread Badge */}
                                        <div className="flex items-center justify-between gap-1 mb-2">
                                            <p className="text-xs text-[#667781] truncate m-0">
                                                {c.lastMessageText || "No messages yet"}
                                            </p>
                                            {c.unreadCount > 0 && (
                                                <Badge
                                                    count={c.unreadCount}
                                                    size="small"
                                                    style={{
                                                        backgroundColor: "#00a884",
                                                        fontSize: "11px",
                                                        height: "16px",
                                                        minWidth: "16px",
                                                        lineHeight: "16px",
                                                        padding: "0 4px",
                                                        verticalAlign: "middle",
                                                    }}
                                                    className="flex-shrink-0"
                                                />
                                            )}
                                        </div>

                                        {/* Bottom Row: Outlook Color Tag + @ Assignee Tag */}
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                            {/* Outlook Color-Coded Category Tag */}
                                            {c.category ? (
                                                <span
                                                    style={{
                                                        backgroundColor: color.bg,
                                                        color: color.text,
                                                        borderColor: color.border,
                                                    }}
                                                    className="text-[10px] px-2 py-0.5 rounded font-semibold border flex items-center gap-1 shadow-xs"
                                                >
                                                    <span className="w-1.5 h-1.5 rounded-xs" style={{ backgroundColor: color.swatch }} />
                                                    {c.category.name}
                                                </span>
                                            ) : null}

                                            {/* @ Assignee Tag */}
                                            {c.assignedUser ? (
                                                <span className="text-[10px] text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200/70 font-semibold flex items-center gap-0.5">
                                                    <FaAt className="text-[9px] opacity-75" />
                                                    <span>{c.assignedUser.firstName || c.assignedUser.email}</span>
                                                </span>
                                            ) : (
                                                <span className="text-[10px] text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200/70 font-medium">
                                                    Unassigned
                                                </span>
                                            )}

                                            {/* Status Badge */}
                                            {c.status === "resolved" ? (
                                                <span className="text-[10px] text-gray-600 bg-gray-100 px-1.5 py-0.5 rounded border border-gray-200 font-medium flex items-center gap-1">
                                                    <CheckCircleOutlined className="text-gray-500 text-[10px]" />
                                                    <span>Resolved</span>
                                                </span>
                                            ) : statusFilter === undefined ? (
                                                <span className="text-[10px] text-green-700 bg-green-50 px-1.5 py-0.5 rounded border border-green-200 font-medium flex items-center gap-1">
                                                    <span className="w-1.5 h-1.5 rounded-full bg-green-500" />
                                                    <span>Open</span>
                                                </span>
                                            ) : null}
                                        </div>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>
            </div>

            {/* ══════════════════════════════════════════════════════════════════
                RIGHT PANEL: AUTHENTIC WHATSAPP DESKTOP CHAT STREAM & REPLY
            ══════════════════════════════════════════════════════════════════ */}
            {activeConversation ? (
                <div className="w-full h-full min-h-0 min-w-0 flex flex-col bg-[#efeae2] relative overflow-hidden">
                    {/* 1. Active Chat Header (WhatsApp Web Style + Organization Buttons) */}
                    <div className="min-h-[64px] px-4 py-2 bg-[#ffffff] border-b border-[#e9edef] flex items-center justify-between gap-3 z-10 min-w-0">
                        {/* Contact Info */}
                        <div className="flex items-center gap-3 min-w-0">
                            <Avatar
                                size={42}
                                style={{ backgroundColor: "#00a884" }}
                                icon={<UserOutlined />}
                                className="flex-shrink-0"
                            />
                            <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                    <h3 className="font-bold text-[#111b21] text-sm m-0 truncate">
                                        {activeConversation.contactName || activeConversation.contactPhone}
                                    </h3>
                                    {activeConversation.status === "resolved" ? (
                                        <Tag color="default" className="text-[10px] m-0 px-1.5 py-0 border-gray-300 font-medium">
                                            ✓ Resolved
                                        </Tag>
                                    ) : (
                                        <Tag color="green" className="text-[10px] m-0 px-1.5 py-0 font-medium">
                                            ● Open
                                        </Tag>
                                    )}
                                </div>
                                <div className="text-[11px] text-[#667781] font-mono mt-0.5">
                                    {activeConversation.contactPhone}
                                </div>
                            </div>
                        </div>

                        {/* Top Action Controls: Outlook Categorize + @ Assign + Status */}
                        <div className="flex items-center gap-2 flex-wrap justify-end">
                            {/* Meta 24h Window Badge */}
                            {remainingWindowStr && (
                                <Tooltip title="Meta 24-hour customer service window for free-form replies">
                                    <Tag
                                        icon={<ClockCircleOutlined />}
                                        color={isWindowOpen ? "processing" : "error"}
                                        className="m-0 text-[11px] px-2 py-0.5 rounded-full"
                                    >
                                        24h: {remainingWindowStr}
                                    </Tag>
                                </Tooltip>
                            )}

                            {/* 1. Outlook-Style Categorize Dropdown (Searchable) */}
                            <Dropdown overlay={outlookCategoryMenu} trigger={["click"]} placement="bottomRight">
                                <Button
                                    size="small"
                                    style={{
                                        backgroundColor: activeConversation.category ? activeOutlookColor.bg : "#ffffff",
                                        color: activeConversation.category ? activeOutlookColor.text : "#374151",
                                        borderColor: activeConversation.category ? activeOutlookColor.border : "#d1d5db",
                                    }}
                                    className="rounded-lg text-xs font-medium flex items-center gap-1.5 shadow-xs"
                                >
                                    <span
                                        className="w-2.5 h-2.5 rounded-xs inline-block"
                                        style={{ backgroundColor: activeConversation.category ? activeOutlookColor.swatch : "#9ca3af" }}
                                    />
                                    <span>{activeConversation.category?.name || "Categorize"}</span>
                                    <DownOutlined className="text-[10px] ml-0.5 opacity-60" />
                                </Button>
                            </Dropdown>

                            {/* 2. @ Assign to User Dropdown (Searchable) */}
                            <Dropdown overlay={assigneeMenu} trigger={["click"]} placement="bottomRight">
                                <Button
                                    size="small"
                                    style={{
                                        backgroundColor: activeConversation.assignedUser ? "#eff6ff" : "#ffffff",
                                        color: activeConversation.assignedUser ? "#1d4ed8" : "#374151",
                                        borderColor: activeConversation.assignedUser ? "#bfdbfe" : "#d1d5db",
                                    }}
                                    className="rounded-lg text-xs font-semibold flex items-center gap-1 shadow-xs"
                                >
                                    <FaAt className="text-xs text-blue-600" />
                                    <span>{activeConversation.assignedUser ? activeAssigneeName : "Assign (@)"}</span>
                                    <DownOutlined className="text-[10px] ml-0.5 opacity-60" />
                                </Button>
                            </Dropdown>

                            {/* 3. Resolve / Unresolve (Re-open) Button */}
                            {activeConversation.status === "open" ? (
                                <Tooltip title="Mark this conversation as resolved">
                                    <Button
                                        size="small"
                                        icon={<CheckCircleOutlined className="text-green-600" />}
                                        onClick={() => handleToggleStatus("resolved")}
                                        className="rounded-lg text-xs font-medium hover:border-green-600 hover:text-green-600 shadow-xs"
                                    >
                                        Resolve
                                    </Button>
                                </Tooltip>
                            ) : (
                                <Tooltip title="Unresolve this conversation and return it to the active Open inbox">
                                    <Button
                                        size="small"
                                        type="primary"
                                        icon={<UndoOutlined />}
                                        style={{ backgroundColor: "#00a884", borderColor: "#00a884" }}
                                        onClick={() => handleToggleStatus("open")}
                                        className="rounded-lg text-xs font-semibold shadow-xs"
                                    >
                                        Unresolve
                                    </Button>
                                </Tooltip>
                            )}
                        </div>
                    </div>

                    {/* Resolved Status Notification Banner */}
                    {activeConversation.status === "resolved" && (
                        <div className="bg-amber-50/95 border-b border-amber-200 px-4 py-2 flex items-center justify-between text-xs text-amber-900 shadow-xs z-10">
                            <div className="flex items-center gap-2">
                                <CheckCircleOutlined className="text-amber-600 text-sm flex-shrink-0" />
                                <span>
                                    <strong>This conversation is resolved.</strong> It is archived from the active Open inbox.
                                </span>
                            </div>
                            <Button
                                size="small"
                                icon={<UndoOutlined />}
                                onClick={() => handleToggleStatus("open")}
                                className="rounded-md text-xs font-semibold text-[#00a884] border-[#00a884] hover:bg-green-50 shadow-xs"
                            >
                                Unresolve & Reopen
                            </Button>
                        </div>
                    )}

                    {/* 2. Chat Bubble Stream (WhatsApp Desktop Chat Wallpaper & Bubbles) */}
                    <div
                        className="flex-1 min-w-0 min-h-0 p-5 overflow-y-auto overflow-x-hidden space-y-3"
                        style={{
                            backgroundColor: "#efeae2",
                            backgroundImage: `url('${WHATSAPP_CHAT_BG_URL}')`,
                            backgroundSize: "cover",
                            backgroundPosition: "center",
                            backgroundRepeat: "no-repeat",
                        }}
                    >
                        {/* Centered Date Separator Pill */}
                        <div className="flex justify-center my-2">
                            <span className="bg-white/90 backdrop-blur-xs text-[#54656f] text-[11px] font-medium px-3 py-1 rounded-lg shadow-xs uppercase tracking-wide">
                                WhatsApp Conversation
                            </span>
                        </div>

                        {loadingMessages ? (
                            <div className="h-full flex items-center justify-center">
                                <Spin tip="Loading chat history..." />
                            </div>
                        ) : messagesError && messages.length === 0 ? (
                            <div className="h-full flex items-center justify-center text-center text-[#667781]">
                                <div className="bg-white/95 p-6 rounded-2xl shadow-xs border border-red-100 max-w-sm">
                                    <ExclamationCircleOutlined className="text-3xl mb-2 text-red-500" />
                                    <div className="text-sm font-semibold text-gray-800">Could not load previous messages</div>
                                    <div className="text-xs text-[#667781] mt-1 mb-4">{messagesError}</div>
                                    <Button
                                        type="primary"
                                        size="small"
                                        icon={<SyncOutlined />}
                                        style={{ backgroundColor: "#00a884", borderColor: "#00a884" }}
                                        onClick={() => activeConversationId && loadMessages(activeConversationId)}
                                    >
                                        Retry
                                    </Button>
                                </div>
                            </div>
                        ) : messages.length === 0 ? (
                            <div className="h-full flex items-center justify-center text-center text-[#667781]">
                                <div className="bg-white/80 p-6 rounded-2xl shadow-xs">
                                    <SmileOutlined className="text-3xl mb-2 text-[#00a884]" />
                                    <div className="text-sm font-semibold">No messages in this chat yet</div>
                                    <div className="text-xs text-[#8696a0] mt-1">Send a message below to start the conversation.</div>
                                </div>
                            </div>
                        ) : (
                            messages.map((m) => {
                                const isOutbound = m.direction === "outbound";
                                const isHighlighted = highlightedMessageId === m.id;
                                const effectiveMediaType =
                                    m.messageType === "image" || m.messageType === "video" || m.messageType === "audio"
                                        ? m.messageType
                                        : detectMediaKindFromUrl(m.mediaUrl);
                                const quotedMediaKind = m.replyTo?.mediaUrl
                                    ? (m.replyTo.messageType === "image" || m.replyTo.messageType === "video" || m.replyTo.messageType === "audio"
                                        ? m.replyTo.messageType
                                        : detectMediaKindFromUrl(m.replyTo.mediaUrl))
                                    : null;
                                const canReply = m.status !== "failed";
                                return (
                                    <div
                                        key={m.id}
                                        ref={(el) => {
                                            messageRowRefs.current[m.id] = el;
                                        }}
                                        className={`group flex w-full min-w-0 items-center gap-1.5 transition-colors duration-500 rounded-xl px-1 py-0.5 ${
                                            isOutbound ? "justify-end" : "justify-start"
                                        } ${isHighlighted ? "bg-[#00a884]/15" : ""}`}
                                    >
                                        {/* Hover/Touch Reply Button (left side for outbound messages) */}
                                        {isOutbound && canReply && (
                                            <Tooltip title="Reply with quote">
                                                <button
                                                    type="button"
                                                    onClick={() => handleStartQuoteReply(m)}
                                                    aria-label="Reply to message"
                                                    className="opacity-70 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 focus:opacity-100 hover:opacity-100 transition-opacity w-7 h-7 rounded-full bg-white/90 hover:bg-white text-[#54656f] hover:text-[#00a884] shadow-xs border border-black/5 flex items-center justify-center flex-shrink-0 cursor-pointer"
                                                >
                                                    <BsReply className="text-[15px]" />
                                                </button>
                                            </Tooltip>
                                        )}

                                        <div
                                            style={{
                                                backgroundColor: isOutbound ? "#d9fdd3" : "#ffffff",
                                                borderRadius: isOutbound ? "12px 12px 2px 12px" : "12px 12px 12px 2px",
                                                boxShadow: isHighlighted
                                                    ? "0 0 0 2px #00a884, 0 2px 6px rgba(0,168,132,0.22)"
                                                    : "0 1px 0.5px rgba(11,20,26,0.13)",
                                            }}
                                            className="max-w-[min(75%,620px)] w-fit min-w-0 overflow-hidden px-3.5 py-2 text-sm relative transition-shadow"
                                        >
                                            {/* Contextual Quoted Message Card */}
                                            {m.replyTo && (
                                                <div
                                                    role={m.replyTo.id ? "button" : undefined}
                                                    tabIndex={m.replyTo.id ? 0 : undefined}
                                                    onClick={() => handleJumpToMessage(m.replyTo?.id)}
                                                    onKeyDown={(e) => {
                                                        if (e.key === "Enter" || e.key === " ") {
                                                            e.preventDefault();
                                                            handleJumpToMessage(m.replyTo?.id);
                                                        }
                                                    }}
                                                    style={{
                                                        backgroundColor: isOutbound ? "rgba(11, 20, 26, 0.05)" : "#f0f2f5",
                                                        borderLeft: `3.5px solid ${
                                                            m.replyTo.direction === "outbound" ? "#00a884" : "#53bdeb"
                                                        }`,
                                                    }}
                                                    className={`mb-2 rounded-md px-2.5 py-1.5 flex items-center justify-between gap-2.5 min-w-0 max-w-full ${
                                                        m.replyTo.id ? "cursor-pointer hover:brightness-95 transition-all" : ""
                                                    }`}
                                                >
                                                    <div className="min-w-0 flex-1 overflow-hidden">
                                                        <div className="flex items-center gap-2 text-[11px] leading-tight mb-0.5 min-w-0">
                                                            <span
                                                                className="font-semibold truncate"
                                                                style={{
                                                                    color: m.replyTo.direction === "outbound" ? "#008069" : "#0284c7",
                                                                }}
                                                            >
                                                                {getQuoteSenderLabel(m.replyTo)}
                                                            </span>
                                                            {m.replyTo.createdAt && (
                                                                <span className="text-[10px] text-[#667781] flex-shrink-0">
                                                                    {dayjs(m.replyTo.createdAt).format("DD-MM-YYYY HH:mm")}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="text-xs text-[#3b4a54] line-clamp-2 break-words [overflow-wrap:anywhere] leading-snug">
                                                            {getQuoteSnippetText(m.replyTo)}
                                                        </div>
                                                    </div>
                                                    {quotedMediaKind === "image" && m.replyTo.mediaUrl && (
                                                        <WhatsAppThumbnailImage
                                                            src={m.replyTo.mediaUrl}
                                                            alt="Quoted attachment"
                                                        />
                                                    )}
                                                </div>
                                            )}

                                            {/* Media Attachment Rendering */}
                                            {m.mediaUrl && (
                                                <div className="mb-1.5 rounded-lg overflow-hidden max-w-full min-w-0">
                                                    {effectiveMediaType === "image" ? (
                                                        <WhatsAppChatImage
                                                            src={m.mediaUrl}
                                                            alt="WhatsApp Attachment"
                                                            onRetry={
                                                                activeConversationId
                                                                    ? () => loadMessages(activeConversationId, true)
                                                                    : undefined
                                                            }
                                                        />
                                                    ) : effectiveMediaType === "video" ? (
                                                        <video
                                                            src={m.mediaUrl}
                                                            controls
                                                            className="max-h-64 max-w-full rounded-lg w-full bg-black"
                                                        />
                                                    ) : effectiveMediaType === "audio" ? (
                                                        <audio src={m.mediaUrl} controls className="w-full max-w-full my-1" />
                                                    ) : (
                                                        <a
                                                            href={m.mediaUrl}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="flex items-center gap-2.5 p-2.5 bg-black/5 hover:bg-black/10 rounded-lg text-[#111b21] transition-colors no-underline w-full max-w-full min-w-0 overflow-hidden"
                                                        >
                                                            <FaFileDownload className="text-xl text-[#00a884] flex-shrink-0" />
                                                            <div className="min-w-0 flex-1 overflow-hidden">
                                                                <div className="text-xs font-semibold truncate max-w-full text-[#111b21]">
                                                                    {getAttachmentDisplayLabel(m.content, m.messageType)}
                                                                </div>
                                                                <div className="text-[10px] text-[#667781] uppercase font-mono">
                                                                    Click to view / download
                                                                </div>
                                                            </div>
                                                        </a>
                                                    )}
                                                </div>
                                            )}

                                            {/* Text Content (if not redundant attachment placeholder) */}
                                            {m.content && (!m.mediaUrl || (m.content !== m.mediaUrl && !m.content.startsWith("Attachment ("))) && (
                                                <p className="m-0 whitespace-pre-wrap break-words [overflow-wrap:anywhere] leading-relaxed text-[#111b21]">
                                                    {m.content}
                                                </p>
                                            )}

                                            {/* Timestamp + WhatsApp Blue Checks */}
                                            <div className="flex items-center justify-end gap-1 text-[10px] text-[#667781] mt-1">
                                                <span>{dayjs(m.createdAt).format("h:mm A")}</span>
                                                {isOutbound && (
                                                    <Tooltip
                                                        title={
                                                            m.status === "read"
                                                                ? "Read • Double Blue Tick (Click to cycle)"
                                                                : m.status === "delivered"
                                                                ? "Delivered • Double Gray Tick (Click to mark Read)"
                                                                : m.status === "sent"
                                                                ? "Sent • Single Gray Tick (Click to mark Delivered)"
                                                                : m.status === "failed"
                                                                ? "Failed to deliver"
                                                                : "Sending..."
                                                        }
                                                    >
                                                        <span
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                handleCycleMessageStatus(m.id, m.status);
                                                            }}
                                                            className="inline-flex items-center ml-0.5 cursor-pointer hover:scale-110 active:scale-95 transition-transform"
                                                        >
                                                            {m.status === "read" ? (
                                                                <BsCheck2All className="text-[15px] text-[#53bdeb] stroke-[0.3]" />
                                                            ) : m.status === "delivered" ? (
                                                                <BsCheck2All className="text-[15px] text-[#8696a0] stroke-[0.3]" />
                                                            ) : m.status === "sent" ? (
                                                                <BsCheck2 className="text-[14px] text-[#8696a0] stroke-[0.5]" />
                                                            ) : m.status === "failed" ? (
                                                                <ExclamationCircleOutlined className="text-red-500 text-[11px]" />
                                                            ) : (
                                                                <ClockCircleOutlined className="text-[#8696a0] text-[10px]" />
                                                            )}
                                                        </span>
                                                    </Tooltip>
                                                )}
                                            </div>
                                        </div>

                                        {/* Hover/Touch Reply Button (right side for inbound messages) */}
                                        {!isOutbound && canReply && (
                                            <Tooltip title="Reply with quote">
                                                <button
                                                    type="button"
                                                    onClick={() => handleStartQuoteReply(m)}
                                                    aria-label="Reply to message"
                                                    className="opacity-70 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 focus:opacity-100 hover:opacity-100 transition-opacity w-7 h-7 rounded-full bg-white/90 hover:bg-white text-[#54656f] hover:text-[#00a884] shadow-xs border border-black/5 flex items-center justify-center flex-shrink-0 cursor-pointer"
                                                >
                                                    <BsReply className="text-[15px]" />
                                                </button>
                                            </Tooltip>
                                        )}
                                    </div>
                                );
                            })
                        )}
                        <div ref={messagesEndRef} />
                    </div>

                    {/* 3. 24-Hour Window Expiry Notice */}
                    {!isWindowOpen && messages.length > 0 && (
                        <div className="bg-[#f0f9ff] border-t border-b border-[#bae6fd] px-4 py-2 flex items-center justify-between text-xs text-[#0369a1] z-10 flex-wrap gap-2">
                            <span>
                                💡 <strong>Outside Meta 24-hour window.</strong> WhatsApp requires an approved template if this customer hasn't replied recently.
                            </span>
                            <div className="flex items-center gap-2 flex-shrink-0">
                                <Button
                                    type="primary"
                                    size="small"
                                    style={{ backgroundColor: "#00a884", borderColor: "#00a884" }}
                                    icon={<FileTextOutlined />}
                                    onClick={handleOpenTemplateModal}
                                    className="text-xs font-semibold rounded-lg"
                                >
                                    Send Approved Template
                                </Button>
                            </div>
                        </div>
                    )}

                    {/* 4. WhatsApp Desktop Bottom Input Bar & Media Attachment */}
                    <div className="p-3 bg-[#ffffff] border-t border-[#e9edef] flex flex-col gap-2 z-10">
                        {/* Hidden File Input */}
                        <input
                            type="file"
                            ref={replyFileInputRef}
                            style={{ display: "none" }}
                            accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.txt"
                            onChange={handleSelectReplyFile}
                        />

                        {/* Selected Quote-Reply Preview Bar */}
                        {replyingToMessage && (
                            <div
                                style={{
                                    borderLeft: `4px solid ${
                                        replyingToMessage.direction === "outbound" ? "#00a884" : "#53bdeb"
                                    }`,
                                }}
                                className="px-3 py-2 bg-[#f0f2f5] rounded-lg flex items-center justify-between gap-3 min-w-0"
                            >
                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                    <div className="min-w-0 flex-1 overflow-hidden">
                                        <div className="flex items-center gap-2 text-xs leading-tight mb-0.5 min-w-0">
                                            <span
                                                className="font-semibold truncate"
                                                style={{
                                                    color: replyingToMessage.direction === "outbound" ? "#008069" : "#0284c7",
                                                }}
                                            >
                                                {getQuoteSenderLabel(replyingToMessage)}
                                            </span>
                                            <span className="text-[11px] text-[#667781] flex-shrink-0">
                                                {dayjs(replyingToMessage.createdAt).format("DD-MM-YYYY HH:mm")}
                                            </span>
                                        </div>
                                        <div className="text-xs text-[#54656f] truncate">
                                            {getQuoteSnippetText(replyingToMessage)}
                                        </div>
                                    </div>
                                    {replyingToMessage.mediaUrl &&
                                        (replyingToMessage.messageType === "image" ||
                                            detectMediaKindFromUrl(replyingToMessage.mediaUrl) === "image") && (
                                            <WhatsAppThumbnailImage
                                                src={replyingToMessage.mediaUrl}
                                                alt="Reply target"
                                            />
                                        )}
                                </div>
                                <Button
                                    type="text"
                                    size="small"
                                    shape="circle"
                                    aria-label="Cancel quote reply"
                                    icon={<CloseCircleOutlined className="text-[#667781] hover:text-red-500" />}
                                    onClick={() => setReplyingToMessage(null)}
                                />
                            </div>
                        )}

                        {/* Selected Media Attachment Preview Pill */}
                        {replyAttachment && (
                            <div className="px-3 py-2 bg-white rounded-xl border border-gray-200 flex items-center justify-between gap-3 shadow-xs">
                                <div className="flex items-center gap-2.5 min-w-0">
                                    {replyAttachment.mediaType === "image" && replyAttachment.previewUrl ? (
                                        <img
                                            src={replyAttachment.previewUrl}
                                            alt="Preview"
                                            className="w-10 h-10 object-cover rounded-lg flex-shrink-0"
                                        />
                                    ) : replyAttachment.mediaType === "video" ? (
                                        <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center text-lg flex-shrink-0">
                                            <VideoCameraOutlined />
                                        </div>
                                    ) : (
                                        <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center text-lg flex-shrink-0">
                                            <FileOutlined />
                                        </div>
                                    )}
                                    <div className="min-w-0">
                                        <div className="text-xs font-semibold text-gray-800 truncate">
                                            {replyAttachment.file.name}
                                        </div>
                                        <div className="text-[11px] text-gray-400">
                                            {(replyAttachment.file.size / 1024 / 1024).toFixed(2)} MB • {replyAttachment.mediaType.toUpperCase()}
                                        </div>
                                    </div>
                                </div>
                                <Button
                                    type="text"
                                    size="small"
                                    shape="circle"
                                    icon={<CloseCircleOutlined className="text-gray-400 hover:text-red-500" />}
                                    onClick={() => {
                                        setReplyAttachment(null);
                                        if (replyFileInputRef.current) replyFileInputRef.current.value = "";
                                    }}
                                />
                            </div>
                        )}

                        <div className="flex items-center gap-2.5">
                            {/* Emoji Tools */}
                            <Popover
                                content={emojiPickerContent}
                                trigger="click"
                                open={emojiPickerOpen}
                                onOpenChange={setEmojiPickerOpen}
                                placement="topLeft"
                                arrow={false}
                            >
                                <Tooltip title="Emoji">
                                    <Button
                                        type="text"
                                        shape="circle"
                                        icon={<SmileOutlined className={`text-xl ${emojiPickerOpen ? "text-[#00a884]" : "text-[#54656f]"}`} />}
                                        className="flex-shrink-0"
                                    />
                                </Tooltip>
                            </Popover>

                            {/* Attach Media Tool (📎) */}
                            <Tooltip title="Attach image, video or document">
                                <Button
                                    type="text"
                                    shape="circle"
                                    icon={<PaperClipOutlined className="text-xl text-[#54656f]" />}
                                    onClick={() => replyFileInputRef.current?.click()}
                                    className="flex-shrink-0"
                                />
                            </Tooltip>

                            {/* Input Box */}
                            <div className="flex-1 rounded-lg px-3 py-1.5 shadow-xs flex items-center bg-white border border-gray-200">
                                <input
                                    ref={replyTextInputRef}
                                    type="text"
                                    placeholder={
                                        replyAttachment
                                            ? `Add caption for ${replyAttachment.file.name}...`
                                            : replyingToMessage
                                            ? `Reply to ${getQuoteSenderLabel(replyingToMessage)} (Press Enter to send, Esc to cancel)`
                                            : "Type a message (Press Enter to send)"
                                    }
                                    value={replyText}
                                    onChange={(e) => setReplyText(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === "Escape" && replyingToMessage) {
                                            e.preventDefault();
                                            setReplyingToMessage(null);
                                            return;
                                        }
                                        if (e.key === "Enter" && !e.shiftKey) {
                                            e.preventDefault();
                                            handleSendReply();
                                        }
                                    }}
                                    disabled={sendingReply}
                                    className="w-full bg-transparent border-none outline-none text-sm text-[#111b21] placeholder-[#667781]"
                                />
                            </div>

                            {/* Template Picker Shortcut Button */}
                            <Tooltip title="Send Approved Template">
                                <Button
                                    type="text"
                                    shape="circle"
                                    icon={<FileTextOutlined className="text-xl text-[#00a884] hover:text-[#008f6f]" />}
                                    onClick={handleOpenTemplateModal}
                                    className="flex-shrink-0"
                                />
                            </Tooltip>

                            {/* Send Button */}
                            <button
                                type="button"
                                onClick={handleSendReply}
                                disabled={(!replyText.trim() && !replyAttachment) || sendingReply || uploadingReplyAttachment}
                                style={{
                                    width: 40,
                                    height: 40,
                                    minWidth: 40,
                                    minHeight: 40,
                                    maxWidth: 40,
                                    maxHeight: 40,
                                    borderRadius: "50%",
                                    backgroundColor: (!replyText.trim() && !replyAttachment) ? "#a0dfd2" : "#00a884",
                                }}
                                className="aspect-square rounded-full text-white flex items-center justify-center flex-shrink-0 shadow-xs transition-transform active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer p-0 border-0 outline-none"
                                title="Send message"
                            >
                                {sendingReply || uploadingReplyAttachment ? (
                                    <LoadingOutlined className="text-white text-base" />
                                ) : (
                                    <SendOutlined className="text-white text-base ml-0.5" />
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            ) : (
                /* Empty Selection Placeholder */
                <div className="w-full h-full min-h-0 min-w-0 flex items-center justify-center bg-[#ffffff] p-12 text-center text-[#667781] overflow-hidden">
                    <div className="max-w-sm">
                        <div className="w-20 h-20 rounded-full bg-[#dfe5e7] mx-auto flex items-center justify-center text-4xl text-[#00a884] mb-4 shadow-xs">
                            <MdWhatsapp />
                        </div>
                        <h3 className="text-lg font-bold text-[#111b21] mb-1">WhatsApp Desktop Inbox</h3>
                        <p className="text-xs text-[#667781] leading-relaxed mb-4">
                            Organize customer conversations on the left. Assign to team members with <strong>@</strong> or categorize using <strong>Outlook color-coded tags</strong>.
                        </p>
                        <Button
                            type="primary"
                            icon={<PlusOutlined />}
                            style={{ backgroundColor: "#00a884", borderColor: "#00a884" }}
                            onClick={() => setNewChatModalOpen(true)}
                            className="rounded-xl shadow-xs text-xs font-semibold"
                        >
                            Start New Chat
                        </Button>
                    </div>
                </div>
            )}

            {/* ══════════════════════════════════════════════════════════════════
                MODAL: START NEW WHATSAPP CHAT (SEARCHABLE CATEGORIES + USERS + MEDIA)
            ══════════════════════════════════════════════════════════════════ */}
            <Modal
                title={<span className="font-bold text-gray-800 flex items-center gap-2"><MdWhatsapp className="text-green-500 text-xl" /> Start New WhatsApp Chat</span>}
                open={newChatModalOpen}
                onCancel={() => setNewChatModalOpen(false)}
                footer={null}
                className="rounded-2xl"
                centered
                width={540}
            >
                <div className="space-y-4 pt-2">
                    <div>
                        <label className="text-xs font-semibold text-gray-600 mb-1 block">Phone Number (with country code) *</label>
                        <Input
                            placeholder="e.g. +122233344455"
                            value={newChatPhone}
                            onChange={(e) => setNewChatPhone(e.target.value)}
                            className="rounded-xl"
                        />
                        {conversations.length > 0 && (
                            <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
                                <span className="text-[11px] text-gray-400">Recent contacts:</span>
                                {conversations.slice(0, 4).map((c) => (
                                    <button
                                        key={c.id}
                                        type="button"
                                        onClick={() => {
                                            const phoneVal = c.contactPhone.startsWith("+") ? c.contactPhone : `+${c.contactPhone}`;
                                            const nameVal = c.contactName && c.contactName !== c.contactPhone ? c.contactName : "";
                                            setNewChatPhone(phoneVal);
                                            setNewChatName(nameVal);
                                            if (newChatTemplate) {
                                                handleSelectNewChatTemplate(newChatTemplate, nameVal);
                                            }
                                        }}
                                        className="text-[11px] px-2 py-0.5 rounded-full bg-gray-100 hover:bg-[#eefeeb] hover:text-[#00a884] text-gray-600 transition-colors cursor-pointer border border-gray-200/70"
                                    >
                                        {c.contactName && c.contactName !== c.contactPhone
                                            ? `${c.contactName} (+${c.contactPhone.replace(/^\+/, "")})`
                                            : `+${c.contactPhone.replace(/^\+/, "")}`}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    <div>
                        <label className="text-xs font-semibold text-gray-600 mb-1 block">Contact / Guest Name (Optional)</label>
                        <Input
                            placeholder="e.g. Alex Johnson"
                            value={newChatName}
                            onChange={(e) => {
                                const val = e.target.value;
                                setNewChatName(val);
                                if (newChatTemplate) {
                                    handleSelectNewChatTemplate(newChatTemplate, val);
                                }
                            }}
                            className="rounded-xl"
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        {/* Searchable WhatsApp Category */}
                        <div>
                            <div className="flex items-center justify-between mb-1">
                                <label className="text-xs font-semibold text-gray-600">Category (Optional)</label>
                                <button
                                    type="button"
                                    onClick={() => setCategoryModalOpen(true)}
                                    className="text-[11px] text-[#00a884] hover:underline flex items-center gap-0.5"
                                >
                                    + Add New
                                </button>
                            </div>
                            <Select
                                showSearch
                                placeholder="Select or create category..."
                                optionFilterProp="label"
                                filterOption={(input, option) =>
                                    String(option?.label || "")
                                        .toLowerCase()
                                        .includes(input.toLowerCase())
                                }
                                value={newChatCategoryId || undefined}
                                onChange={(val) => setNewChatCategoryId(val || null)}
                                allowClear
                                className="w-full"
                                options={categories.map((c) => {
                                    const col = getCategoryOutlookColor(c);
                                    return {
                                        value: c.id,
                                        label: c.name,
                                        renderLabel: (
                                            <div className="flex items-center gap-1.5">
                                                <span className="w-2.5 h-2.5 rounded-xs" style={{ backgroundColor: col.swatch }} />
                                                <span>{c.name}</span>
                                            </div>
                                        ),
                                    };
                                })}
                                optionRender={(opt) => (opt.data as any).renderLabel}
                            />
                        </div>

                        {/* Searchable Assignee (@) */}
                        <div>
                            <label className="text-xs font-semibold text-gray-600 mb-1 block">Assign to (@)</label>
                            <Select
                                showSearch
                                placeholder="Search team member..."
                                optionFilterProp="label"
                                filterOption={(input, option) =>
                                    String(option?.label || "")
                                        .toLowerCase()
                                        .includes(input.toLowerCase())
                                }
                                value={newChatUserId || undefined}
                                onChange={(val) => setNewChatUserId(val || null)}
                                allowClear
                                className="w-full"
                                options={teamUsers.map((u) => ({
                                    value: u.id,
                                    label: `@${getUserDisplayName(u)}`,
                                }))}
                            />
                        </div>
                    </div>

                    {/* Initial Message Type Selector */}
                    <div>
                        <label className="text-xs font-semibold text-gray-600 mb-1.5 block">First Message Type</label>
                        <div className="grid grid-cols-3 gap-1.5 bg-gray-100 p-1 rounded-xl">
                            <button
                                type="button"
                                onClick={() => setNewChatMode("template")}
                                className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                                    newChatMode === "template"
                                        ? "bg-white text-[#00a884] shadow-2xs"
                                        : "text-gray-600 hover:text-gray-800"
                                }`}
                            >
                                Approved Template
                            </button>
                            <button
                                type="button"
                                onClick={() => setNewChatMode("custom")}
                                className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                                    newChatMode === "custom"
                                        ? "bg-white text-[#00a884] shadow-2xs"
                                        : "text-gray-600 hover:text-gray-800"
                                }`}
                            >
                                Direct Message (24h)
                            </button>
                            <button
                                type="button"
                                onClick={() => setNewChatMode("none")}
                                className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                                    newChatMode === "none"
                                        ? "bg-white text-[#00a884] shadow-2xs"
                                        : "text-gray-600 hover:text-gray-800"
                                }`}
                            >
                                Chat Thread Only
                            </button>
                        </div>
                    </div>

                    {newChatMode === "template" && (
                        <div className="space-y-3 bg-gray-50/80 p-3.5 rounded-xl border border-gray-200/80">
                            <div className="text-[11px] text-gray-500 leading-relaxed">
                                Meta requires an <strong>Approved WhatsApp Template</strong> to initiate a chat with any guest who has not messaged your number in the past 24 hours.
                            </div>

                            {loadingTemplates ? (
                                <div className="py-4 text-center">
                                    <Spin size="small" />
                                    <span className="text-xs text-gray-500 ml-2">Loading approved templates...</span>
                                </div>
                            ) : availableTemplates.length === 0 ? (
                                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800 flex items-center justify-between gap-2">
                                    <span>No approved templates found. Create an approved template or switch to &ldquo;Chat Thread Only&rdquo;.</span>
                                    {onNavigateToTemplates && (
                                        <Button
                                            size="small"
                                            type="primary"
                                            onClick={() => {
                                                setNewChatModalOpen(false);
                                                onNavigateToTemplates();
                                            }}
                                            style={{ backgroundColor: "#00a884", borderColor: "#00a884" }}
                                        >
                                            Templates
                                        </Button>
                                    )}
                                </div>
                            ) : (
                                <>
                                    <div>
                                        <label className="block text-xs font-semibold text-gray-700 mb-1">
                                            Select Approved Template *
                                        </label>
                                        <Select
                                            value={newChatTemplate?.name}
                                            onChange={(name) => {
                                                const tmpl = availableTemplates.find((t) => t.name === name);
                                                if (tmpl) handleSelectNewChatTemplate(tmpl);
                                            }}
                                            className="w-full"
                                            placeholder="Choose an approved template"
                                        >
                                            {availableTemplates.map((tmpl) => (
                                                <Select.Option key={tmpl.id || tmpl.name} value={tmpl.name}>
                                                    <div className="flex items-center justify-between">
                                                        <span className="font-medium text-xs">{tmpl.name}</span>
                                                        <Tag color="green" className="text-[10px] m-0">
                                                            {tmpl.language || "en_US"}
                                                        </Tag>
                                                    </div>
                                                </Select.Option>
                                            ))}
                                        </Select>
                                    </div>

                                    {newChatTemplate && (
                                        <div className="p-2.5 bg-[#eefeeb] border border-[#d4f8ce] rounded-lg space-y-1">
                                            <div className="text-[11px] font-semibold text-[#0f5132]">
                                                Preview ({newChatTemplate.name})
                                            </div>
                                            <div className="text-xs text-gray-800 whitespace-pre-wrap bg-white p-2.5 rounded border border-[#e1f5de] font-sans">
                                                {newChatTemplate.content ||
                                                    newChatTemplate.bodyText ||
                                                    newChatTemplate.components?.find((c: any) => c.type === "BODY")?.text ||
                                                    newChatTemplate.name}
                                            </div>
                                        </div>
                                    )}

                                    {newChatTemplate && Object.keys(newChatTemplateVars).length > 0 && (
                                        <div className="space-y-1.5">
                                            <div className="text-xs font-semibold text-gray-700">Template Variables</div>
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                                {Object.keys(newChatTemplateVars).map((varKey) => (
                                                    <div key={varKey}>
                                                        <label className="block text-[11px] text-gray-500 mb-0.5">
                                                            Variable {`{{${varKey}}}`}
                                                        </label>
                                                        <Input
                                                            size="small"
                                                            value={newChatTemplateVars[varKey]}
                                                            onChange={(e) =>
                                                                setNewChatTemplateVars((prev) => ({
                                                                    ...prev,
                                                                    [varKey]: e.target.value,
                                                                }))
                                                            }
                                                            placeholder={`Value for {{${varKey}}}`}
                                                        />
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </>
                            )}
                        </div>
                    )}

                    {newChatMode === "custom" && (
                        <>
                            <div className="p-2.5 bg-blue-50/70 border border-blue-200/70 rounded-xl text-[11px] text-blue-800">
                                <strong>Note:</strong> Direct text and media messages are only delivered by Meta if the contact has messaged your WhatsApp number within the last 24 hours. For new contacts, use <strong>Approved Template</strong>.
                            </div>

                            {/* First Message */}
                            <div>
                                <label className="text-xs font-semibold text-gray-600 mb-1 block">First Message (Optional)</label>
                                <Input.TextArea
                                    rows={3}
                                    placeholder="Type an initial message to send to the contact..."
                                    value={newChatInitialMessage}
                                    onChange={(e) => setNewChatInitialMessage(e.target.value)}
                                    className="rounded-xl resize-none text-sm"
                                />
                            </div>

                            {/* Media Attachment in New Chat */}
                            <div>
                                <label className="text-xs font-semibold text-gray-600 mb-1 block">Attach Media (Image, Video, Document)</label>
                                <input
                                    type="file"
                                    ref={newChatFileInputRef}
                                    style={{ display: "none" }}
                                    accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.txt"
                                    onChange={handleSelectNewChatFile}
                                />

                                {newChatAttachment ? (
                                    <div className="p-2.5 bg-gray-50 rounded-xl border border-gray-200 flex items-center justify-between gap-3">
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            {newChatAttachment.mediaType === "image" && newChatAttachment.previewUrl ? (
                                                <img
                                                    src={newChatAttachment.previewUrl}
                                                    alt="Preview"
                                                    className="w-10 h-10 object-cover rounded-lg flex-shrink-0"
                                                />
                                            ) : newChatAttachment.mediaType === "video" ? (
                                                <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center text-lg flex-shrink-0">
                                                    <VideoCameraOutlined />
                                                </div>
                                            ) : (
                                                <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center text-lg flex-shrink-0">
                                                    <FileOutlined />
                                                </div>
                                            )}
                                            <div className="min-w-0">
                                                <div className="text-xs font-semibold text-gray-800 truncate">
                                                    {newChatAttachment.file.name}
                                                </div>
                                                <div className="text-[11px] text-gray-400">
                                                    {(newChatAttachment.file.size / 1024 / 1024).toFixed(2)} MB • {newChatAttachment.mediaType.toUpperCase()}
                                                </div>
                                            </div>
                                        </div>
                                        <Button
                                            type="text"
                                            size="small"
                                            shape="circle"
                                            icon={<CloseCircleOutlined className="text-gray-400 hover:text-red-500" />}
                                            onClick={() => {
                                                setNewChatAttachment(null);
                                                if (newChatFileInputRef.current) newChatFileInputRef.current.value = "";
                                            }}
                                        />
                                    </div>
                                ) : (
                                    <Button
                                        icon={<PaperClipOutlined />}
                                        onClick={() => newChatFileInputRef.current?.click()}
                                        className="rounded-xl text-xs w-full text-gray-600"
                                    >
                                        Choose File (Image, Video, Document)
                                    </Button>
                                )}
                            </div>
                        </>
                    )}

                    <div className="flex items-center justify-end gap-2 pt-2 border-t">
                        <Button onClick={() => setNewChatModalOpen(false)} className="rounded-xl">
                            Cancel
                        </Button>
                        <Button
                            type="primary"
                            onClick={handleStartNewChat}
                            loading={creatingChat}
                            style={{ backgroundColor: "#00a884", borderColor: "#00a884" }}
                            className="rounded-xl shadow-xs font-semibold"
                        >
                            {newChatMode === "template" ? "Start Chat & Send Template" : "Start Chat"}
                        </Button>
                    </div>
                </div>
            </Modal>

            {/* ══════════════════════════════════════════════════════════════════
                MODAL: MANAGE WHATSAPP CATEGORIES (COMPANY SETTINGS)
            ══════════════════════════════════════════════════════════════════ */}
            <Modal
                title={
                    <span className="font-bold text-gray-800 flex items-center gap-2">
                        <SettingOutlined className="text-[#00a884] text-lg" />
                        Manage WhatsApp Inbox Categories
                    </span>
                }
                open={categoryModalOpen}
                onCancel={() => setCategoryModalOpen(false)}
                footer={null}
                className="rounded-2xl"
                centered
                width={520}
            >
                <div className="space-y-5 pt-2">
                    <p className="text-xs text-gray-500 m-0 leading-relaxed">
                        Create custom color-coded categories tailored to your company&apos;s workflow. No default categories are pre-assigned — each company defines its own WhatsApp inbox categories.
                    </p>

                    {/* Add Category Section */}
                    <div className="bg-gray-50 p-3.5 rounded-xl border border-gray-200/80 space-y-3">
                        <div className="text-xs font-bold text-gray-700">Add New Category</div>
                        <div>
                            <label className="text-[11px] font-semibold text-gray-500 mb-1 block">Category Name</label>
                            <Input
                                placeholder="e.g. Concierge, Valet, VIP Guests"
                                value={newCategoryName}
                                onChange={(e) => setNewCategoryName(e.target.value)}
                                className="rounded-lg text-xs"
                                onPressEnter={handleCreateCategory}
                            />
                        </div>

                        <div>
                            <label className="text-[11px] font-semibold text-gray-500 mb-1.5 block">Outlook Color Theme</label>
                            <div className="flex items-center gap-2 flex-wrap">
                                {OUTLOOK_COLORS.map((col) => {
                                    const isChosen = newCategoryColor.toLowerCase() === col.bar.toLowerCase();
                                    return (
                                        <button
                                            key={col.name}
                                            type="button"
                                            onClick={() => setNewCategoryColor(col.bar)}
                                            style={{ backgroundColor: col.bar }}
                                            title={col.name}
                                            className={`w-6 h-6 rounded-md flex items-center justify-center transition-all ${
                                                isChosen ? "ring-2 ring-offset-2 ring-gray-900 scale-110 shadow-xs" : "hover:opacity-85"
                                            }`}
                                        >
                                            {isChosen && <CheckOutlined className="text-white text-[11px]" />}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <Button
                            type="primary"
                            icon={<PlusOutlined />}
                            onClick={handleCreateCategory}
                            loading={creatingCategory}
                            style={{ backgroundColor: "#00a884", borderColor: "#00a884" }}
                            className="rounded-lg text-xs font-semibold shadow-xs"
                        >
                            Add Category
                        </Button>
                    </div>

                    {/* Existing Categories List */}
                    <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs font-bold text-gray-700">
                            <span>Active Categories</span>
                            <span className="text-gray-400 font-normal">({categories.length})</span>
                        </div>

                        <div className="max-h-60 overflow-y-auto divide-y divide-gray-100 border border-gray-200 rounded-xl bg-white">
                            {categories.length === 0 ? (
                                <div className="p-4 text-center text-xs text-gray-400">
                                    No categories yet. Add your first category above.
                                </div>
                            ) : (
                                categories.map((cat) => {
                                    const col = getCategoryOutlookColor(cat);
                                    return (
                                        <div
                                            key={cat.id}
                                            className="px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-gray-50 transition-colors"
                                        >
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <span
                                                    className="w-3.5 h-3.5 rounded-sm flex-shrink-0 shadow-xs"
                                                    style={{ backgroundColor: col.swatch }}
                                                />
                                                <span className="text-xs font-semibold text-gray-800 truncate">
                                                    {cat.name}
                                                </span>
                                            </div>

                                            <Popconfirm
                                                title="Delete this category?"
                                                description="Existing conversations with this category will have it cleared."
                                                onConfirm={() => handleDeleteCategory(cat.id)}
                                                okText="Delete"
                                                cancelText="Cancel"
                                                okButtonProps={{ danger: true }}
                                            >
                                                <Button
                                                    type="text"
                                                    size="small"
                                                    danger
                                                    icon={<DeleteOutlined />}
                                                    loading={deletingCategoryId === cat.id}
                                                    className="rounded-lg text-xs"
                                                />
                                            </Popconfirm>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>

                    <div className="flex justify-end pt-2 border-t">
                        <Button
                            type="primary"
                            onClick={() => setCategoryModalOpen(false)}
                            style={{ backgroundColor: "#00a884", borderColor: "#00a884" }}
                            className="rounded-xl shadow-xs"
                        >
                            Done
                        </Button>
                    </div>
                </div>
            </Modal>

            {/* ── Choose & Send Approved Template Modal ──────────────────────── */}
            <Modal
                title={
                    <div className="flex items-center gap-2">
                        <FileTextOutlined className="text-[#00a884] text-lg" />
                        <span className="font-bold text-gray-800">Send Approved WhatsApp Template</span>
                    </div>
                }
                open={templateModalOpen}
                onCancel={() => setTemplateModalOpen(false)}
                footer={null}
                width={560}
                destroyOnClose
            >
                <div className="py-2 space-y-4">
                    <p className="text-xs text-gray-500 m-0">
                        Outside the Meta 24-hour service window, WhatsApp requires pre-approved templates to initiate or continue conversations.
                    </p>

                    {replyingToMessage && (
                        <div
                            style={{
                                borderLeft: `3.5px solid ${
                                    replyingToMessage.direction === "outbound" ? "#00a884" : "#53bdeb"
                                }`,
                            }}
                            className="px-3 py-2 bg-[#f0f2f5] rounded-lg flex items-center justify-between gap-2 min-w-0"
                        >
                            <div className="min-w-0 flex-1 overflow-hidden">
                                <div className="text-[11px] font-semibold text-[#008069] truncate">
                                    Replying to {getQuoteSenderLabel(replyingToMessage)}
                                </div>
                                <div className="text-xs text-[#54656f] truncate">
                                    {getQuoteSnippetText(replyingToMessage)}
                                </div>
                            </div>
                            <Button
                                type="text"
                                size="small"
                                shape="circle"
                                aria-label="Remove quoted message"
                                icon={<CloseCircleOutlined className="text-[#667781] hover:text-red-500" />}
                                onClick={() => setReplyingToMessage(null)}
                            />
                        </div>
                    )}

                    {loadingTemplates ? (
                        <div className="p-8 text-center">
                            <Spin />
                            <div className="text-xs text-gray-500 mt-2">Loading approved templates...</div>
                        </div>
                    ) : availableTemplates.length === 0 ? (
                        <div className="p-6 text-center bg-gray-50 rounded-xl border border-gray-100">
                            <div className="text-sm font-semibold text-gray-700">No approved templates available</div>
                            <p className="text-xs text-gray-500 mt-1 mb-3">
                                You need at least one approved template in your WhatsApp Business Account.
                            </p>
                            {onNavigateToTemplates && (
                                <Button
                                    type="primary"
                                    size="small"
                                    onClick={() => {
                                        setTemplateModalOpen(false);
                                        onNavigateToTemplates();
                                    }}
                                    style={{ backgroundColor: "#3b5998", borderColor: "#3b5998" }}
                                >
                                    Go to Templates
                                </Button>
                            )}
                        </div>
                    ) : (
                        <div className="space-y-4">
                            <div>
                                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                                    Select Template
                                </label>
                                <Select
                                    value={selectedTemplate?.name}
                                    onChange={(name) => {
                                        const tmpl = availableTemplates.find((t) => t.name === name);
                                        if (tmpl) handleSelectTemplate(tmpl);
                                    }}
                                    className="w-full"
                                    placeholder="Choose an approved template"
                                >
                                    {availableTemplates.map((tmpl) => (
                                        <Select.Option key={tmpl.id || tmpl.name} value={tmpl.name}>
                                            <div className="flex items-center justify-between">
                                                <span className="font-medium text-xs">{tmpl.name}</span>
                                                <Tag color="green" className="text-[10px] m-0">
                                                    {tmpl.language || "en_US"}
                                                </Tag>
                                            </div>
                                        </Select.Option>
                                    ))}
                                </Select>
                            </div>

                            {selectedTemplate && (
                                <div className="p-3 bg-[#eefeeb] border border-[#d4f8ce] rounded-xl space-y-2">
                                    <div className="text-xs font-semibold text-[#0f5132] flex items-center gap-1.5">
                                        <MessageOutlined /> Template Preview ({selectedTemplate.name})
                                    </div>
                                    <div className="text-xs text-gray-800 whitespace-pre-wrap bg-white p-3 rounded-lg border border-[#e1f5de] shadow-2xs font-sans">
                                        {selectedTemplate.content || selectedTemplate.bodyText || selectedTemplate.components?.find((c: any) => c.type === "BODY")?.text || selectedTemplate.name}
                                    </div>
                                </div>
                            )}

                            {selectedTemplate && Object.keys(templateVariables).length > 0 && (
                                <div className="space-y-2">
                                    <div className="text-xs font-semibold text-gray-700">
                                        Template Variables
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        {Object.keys(templateVariables).map((varKey) => (
                                            <div key={varKey}>
                                                <label className="block text-[11px] text-gray-500 mb-1">
                                                    Variable {`{{${varKey}}}`}
                                                </label>
                                                <Input
                                                    size="small"
                                                    value={templateVariables[varKey]}
                                                    onChange={(e) =>
                                                        setTemplateVariables((prev) => ({
                                                            ...prev,
                                                            [varKey]: e.target.value,
                                                        }))
                                                    }
                                                    placeholder={`Value for {{${varKey}}}`}
                                                />
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div className="pt-2 flex items-center justify-end gap-2 border-t border-gray-100">
                                <Button size="middle" onClick={() => setTemplateModalOpen(false)}>
                                    Cancel
                                </Button>
                                <Button
                                    type="primary"
                                    size="middle"
                                    icon={<SendOutlined />}
                                    style={{ backgroundColor: "#00a884", borderColor: "#00a884" }}
                                    loading={sendingTemplate}
                                    disabled={!selectedTemplate}
                                    onClick={handleSendTemplate}
                                    className="font-medium shadow-xs"
                                >
                                    Send Template Message
                                </Button>
                            </div>
                        </div>
                    )}
                </div>
            </Modal>
        </div>
    );
};

export default WhatsappInbox;
