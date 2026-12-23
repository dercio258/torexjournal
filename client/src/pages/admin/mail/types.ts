export type MailAccountCategory =
    | 'TEAM'
    | 'SHARED_INBOX'
    | 'AUTH_SECURITY'
    | 'TRANSACTIONAL_SYSTEM'
    | 'MARKETING';

export type MailThreadFolder = 'INBOX' | 'SENT' | 'ARCHIVE' | 'TRASH' | 'SPAM';
export type MailThreadFolderFilter = MailThreadFolder | 'ALL';
export type MailThreadStatus = 'OPEN' | 'PENDING' | 'RESOLVED';

export type MailViewSection =
    | 'MY_BOXES'
    | 'SHARED_INBOX'
    | 'LOGS_AUTH'
    | 'LOGS_SYSTEM'
    | 'MARKETING_CAMPAIGNS'
    | 'SUPPRESSION'
    | 'SETTINGS';

export interface MailAccountPermissionInfo {
    canRead: boolean;
    canSend: boolean;
    canAssign: boolean;
    canManage: boolean;
    role: string;
}

export interface MailAccount {
    id: string;
    address: string;
    displayName: string;
    category: MailAccountCategory;
    ownerAdminEmail: string | null;
    departmentRole: string | null;
    canReceiveImap: boolean;
    canSendSmtp: boolean;
    isSendOnly: boolean;
    maskSensitiveBody: boolean;
    imapHost: string;
    imapPort: number;
    imapSecure: boolean;
    imapUser: string | null;
    hasImapCredentials: boolean;
    smtpHost: string;
    smtpPort: number;
    smtpSecure: boolean;
    smtpUser: string | null;
    hasSmtpCredentials: boolean;
    returnPath: string | null;
    dkimDomain: string | null;
    rateLimitPerMinute: number;
    lastSyncedUid: number;
    lastSyncedAt: string | null;
    lastSyncError: string | null;
    isActive: boolean;
    permissions?: MailAccountPermissionInfo;
}

export interface MailAccountPermissionRow {
    id: string;
    accountId: string;
    adminEmail: string;
    role: 'OWNER' | 'AGENT' | 'SUPPORT' | 'FINANCE' | 'SALES' | 'PRIVACY' | 'VIEWER' | 'ADMIN';
    canRead: boolean;
    canSend: boolean;
    canAssign: boolean;
    canManage: boolean;
}

export interface MailAttachment {
    id: string;
    messageId: string | null;
    accountId: string;
    filename: string;
    mimeType: string;
    size: number;
    contentId: string | null;
    isInline: boolean;
    downloadUrl: string;
    createdAt: string;
}

export interface MailThreadItem {
    id: string;
    accountId: string;
    accountAddress: string;
    accountCategory: string;
    accountDisplayName: string;
    maskSensitiveBody?: boolean;
    subject: string;
    snippet: string;
    participants: string[];
    folder: MailThreadFolder;
    status: MailThreadStatus;
    assignedToEmail: string | null;
    isStarred: boolean;
    unreadCount: number;
    messageCount: number;
    hasAttachments: boolean;
    source: string;
    tags: string[];
    lastMessageAt: string;
    lastMessageDirection?: 'INBOUND' | 'OUTBOUND';
    lastFromName?: string;
    lastFromEmail?: string;
    lastToEmails?: string[];
    createdAt?: string;
    permissions?: MailAccountPermissionInfo;
}

export interface MailMessage {
    id: string;
    threadId: string;
    accountId: string;
    direction: 'INBOUND' | 'OUTBOUND';
    messageIdHeader: string | null;
    inReplyToHeader: string | null;
    fromName: string;
    fromEmail: string;
    replyTo: string | null;
    to: string[];
    cc: string[];
    bcc: string[];
    subject: string;
    bodyText: string | null;
    bodyHtml: string | null;
    isBodyMasked: boolean;
    isRead: boolean;
    sentByAdminEmail: string | null;
    deliveryStatus: string;
    sentAt: string;
    attachments: MailAttachment[];
}

export interface MailQueueCounts {
    waiting: number;
    active: number;
    completed: number;
    failed: number;
    delayed: number;
}

export interface MailQueueStatsMap {
    'mail-critical-auth': MailQueueCounts;
    'mail-transactional': MailQueueCounts;
    'mail-reports': MailQueueCounts;
    'mail-marketing': MailQueueCounts;
}

export interface MailOverview {
    accessibleAccountCount?: number;
    myBoxesUnread?: number;
    sharedInboxUnread?: number;
    openTickets?: number;
    pendingTickets?: number;
    suppressionsActive?: number;
    accountUnreadMap?: Record<string, number>;
    queues?: MailQueueStatsMap | null;
    inboxUnread?: number;
    openRatePct?: number;
    clickRatePct?: number;
    campaignsTotal?: number;
}

export interface MailLogItem {
    id: string;
    senderAddress: string;
    recipientEmail: string;
    category: string;
    queueName: string;
    templateName: string | null;
    subject: string | null;
    messageIdHeader: string | null;
    status: 'QUEUED' | 'SENT' | 'DELIVERED' | 'SUPPRESSED' | 'BOUNCED' | 'FAILED';
    smtpCode: number | null;
    errorMessage: string | null;
    isSensitiveMasked: boolean;
    correlationId: string | null;
    metadata: Record<string, any> | null;
    createdAt: string;
}

export interface EmailSuppressionItem {
    id: string;
    email: string;
    reason: 'HARD_BOUNCE' | 'OPT_OUT_MARKETING' | 'OPT_OUT_DIGEST' | 'OPT_OUT_ALL' | 'COMPLAINT' | 'MANUAL_BLOCK';
    scope: 'ALL' | 'MARKETING' | 'DIGEST';
    source: string;
    smtpCode: number | null;
    diagnosticMessage: string | null;
    isActive: boolean;
    createdBy: string | null;
    updatedAt: string;
}

export interface MailQuickReply {
    id: string;
    title: string;
    shortcut: string | null;
    category: string;
    body: string;
    accountId: string | null;
}

export interface CampaignItem {
    id: string;
    title: string;
    message: string;
    category: 'all' | 'free' | 'basic' | 'premium';
    channels: string[];
    status: 'draft' | 'scheduled' | 'sent' | 'cancelled';
    scheduledAt: string | null;
    sentAt: string | null;
    createdAt: string;
    sentCount: number;
    openedCount: number;
    clickedCount: number;
    openRatePct: number;
    clickRatePct: number;
}

export interface ComposerLaunchState {
    mode: 'NEW' | 'REPLY' | 'REPLY_ALL' | 'FORWARD';
    accountId: string;
    threadId?: string;
    replyToMessage?: MailMessage | null;
}

export const TEAM_AGENTS = [
    { email: 'dercio@torexjournal.com', label: 'Dércio' },
    { email: 'helidio@torexjournal.com', label: 'Helidio' },
    { email: 'bernado@torexjournal.com', label: 'Bernado' },
];

export const MAX_ATTACHMENTS_BYTES = 25 * 1024 * 1024;

export function formatBytes(bytes: number): string {
    if (!bytes || bytes <= 0) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
