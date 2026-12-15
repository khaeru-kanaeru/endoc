export type Role = 'produksi' | 'engineering';

export type ActiveView = 'mail' | 'grid' | 'dashboard';

export type MailFolder = 'inbox' | 'outbox' | 'drafts' | 'trash';

export type TicketStatus = 'pending' | 'need_info' | 'solved';

export type TicketPriority = 'critical' | 'high' | 'normal';

export type DateRangeFilter = 'all' | 'today' | '7d' | '30d';

export type QueueStatusFilter = 'all' | 'pending' | 'need_info';

export type ThreadMessageKind = 'report' | 'reply' | 'need_info' | 'solution';

export interface Workspace {
  id: string;
  name: string;
  prodCode: string;
  engCode: string;
  createdAtMs: number;
}

export interface CredentialSession {
  code: string;
  role: Role;
  workspaceId: string;
  displayName: string;
  savedPic: string;
  sessionId: string;
}

export interface WorkspaceMember {
  uid: string;
  workspaceId: string;
  displayName: string;
  activeRole: Role;
}

export interface ThreadMessage {
  id: string;
  workspaceId: string;
  ticketId: string;
  senderRole: Role;
  senderName: string;
  body: string;
  kind: ThreadMessageKind;
  hasPhoto: boolean;
  photoId: string;
  sentAtMs: number;
  isRevision?: boolean;
}

export interface ThreadRound {
  roundNumber: number;
  prodMessages: ThreadMessage[];
  engMessages: ThreadMessage[];
  solutionMessage: ThreadMessage | null;
  isSolved: boolean;
}

export interface DraftItem {
  id: string;
  workspaceId: string;
  assyNo: string;
  cctNo: string;
  wpNo: string;
  priority: TicketPriority;
  prodPic: string;
  rawText: string;
  tags: string[];
  prodPhotoDataUrl: string | null;
  updatedAtMs: number;
}

export interface Ticket {
  id: string;
  workspaceId: string;
  assyNo: string;
  cctNo: string;
  wpNo: string;
  priority: TicketPriority;
  prodPic: string;
  rawText: string;
  hasProdPhoto: boolean;
  prodPhotoId: string;
  status: TicketStatus;
  tags: string[];
  revisionNote: string;
  revisionReply: string;
  revisionRequestedBy: string;
  revisionRequestedAtMs: number | null;
  engPic: string;
  engSolution: string;
  hasEngPhoto: boolean;
  engPhotoId: string;
  reportedAtMs: number;
  engViewedAtMs: number | null;
  validatedAtMs: number | null;
  prodReceivedAtMs: number | null;
  lastSenderRole: Role;
  lastSenderName: string;
  lastMessagePreview: string;
  lastMessageAtMs: number;
  messageCount: number;
  solveCount: number;
  attachmentCount: number;
  unreadForProd: boolean;
  unreadForEng: boolean;
  isDeleted: boolean;
  deletedAtMs: number | null;
  createdByUid: string;
}

export type ToastType = 'success' | 'warning' | 'error';

export interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
  actionLabel?: string;
  onAction?: () => void;
}

export interface LightboxState {
  src: string;
  caption: string;
}

export interface BackupTicketRecord {
  id?: string;
  assyNo: string;
  cctNo: string;
  wpNo?: string;
  priority?: TicketPriority;
  prodPic: string;
  rawText: string;
  prodPhoto?: string | null;
  createdAt?: string;
  reportedAtMs?: number;
  status: TicketStatus;
  tags?: string[];
  revisionNote?: string;
  revisionReply?: string;
  revisionRequestedBy?: string;
  engPic?: string;
  engSolution?: string;
  engPhoto?: string | null;
  validatedAt?: string | null;
  validatedAtMs?: number | null;
}

export interface BackupPayload {
  app: string;
  exportedAt: string;
  workspaceName?: string;
  tickets: BackupTicketRecord[];
}
