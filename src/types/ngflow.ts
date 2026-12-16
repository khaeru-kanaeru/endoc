export type Role = 'produksi' | 'engineering' | 'pic_eng';

export type ThreadParticipantRole = 'produksi' | 'engineering';

export type ActiveView = 'mail' | 'grid' | 'monitoring' | 'dashboard';

export type MailFolder = 'inbox' | 'outbox' | 'drafts' | 'trash';

export type TicketStatus = 'pending' | 'need_info' | 'solved';

export type TicketPriority = 'critical' | 'high' | 'normal';

export type DateRangeFilter = 'all' | 'today' | '7d' | '30d';

export type QueueStatusFilter = 'all' | 'pending' | 'need_info';

export type ThreadMessageKind = 'report' | 'reply' | 'need_info' | 'solution';

export const ENG_SECTION_IDS = [
  'Part List',
  'WOS',
  'PPCS',
  'JointDrawing',
  'HousingDrawing',
  'JigDrawing',
  'DrawingVisual',
  'JobStationACC',
  'JobStationFin',
] as const;

export type EngSectionId = (typeof ENG_SECTION_IDS)[number];

export type SectionTaskStatus = 'open' | 'pending' | 'close';

export type AdminMonitoringStatus = 'open' | 'on_progress' | 'close' | 'pending';

export interface SectionTaskState {
  status: SectionTaskStatus;
  picName: string;
  note: string;
  pendingReason: string;
  hasEvidence: boolean;
  evidencePhotoId: string;
  updatedAtMs: number;
  closedAtMs: number | null;
}

export interface Workspace {
  id: string;
  name: string;
  prodCode: string;
  engCode: string;
  picEngCode: string;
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
  senderRole: ThreadParticipantRole;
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
  lastSenderRole: ThreadParticipantRole;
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
  affectedSections: EngSectionId[];
  sectionStates: Partial<Record<EngSectionId, SectionTaskState>>;
  affectedSectionsUpdatedAtMs: number | null;
  affectedSectionsBy: string;
  adminSectionMonitoringPending: boolean;
  adminSectionPendingNote: string;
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
  affectedSections?: EngSectionId[];
  sectionStates?: Partial<Record<EngSectionId, SectionTaskState>>;
  adminSectionMonitoringPending?: boolean;
  adminSectionPendingNote?: string;
}

export interface BackupPayload {
  app: string;
  exportedAt: string;
  workspaceName?: string;
  tickets: BackupTicketRecord[];
}
