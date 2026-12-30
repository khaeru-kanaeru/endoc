import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowLeft, LogOut } from 'lucide-react';
import { ConfirmDeleteModal, DeleteConfirmRequest } from './components/ConfirmDeleteModal';
import { EngineeringValidationModal } from './components/EngineeringValidationModal';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { IdleBulletinCard, IdleBulletinItem } from './components/IdleBulletinCard';
import { InlineComposePanelHandle } from './components/InlineComposePanel';
import { Lightbox } from './components/Lightbox';
import { PortalGate } from './components/PortalGate';
import { ShortcutsModal } from './components/ShortcutsModal';
import { ToastContainer } from './components/ToastContainer';
import { EngineeringPortal } from './pages/EngineeringPortal';
import { ManagerPortal } from './pages/ManagerPortal';
import { PicEngPortal } from './pages/PicEngPortal';
import { ProductionPortal } from './pages/ProductionPortal';
import {
  assignTicketAffectedSectionsInFirestore,
  authenticateWithCredentialCode,
  clearCachedWorkspace,
  createPicEngUserInFirestore,
  createTicketInFirestore,
  deletePicEngUserInFirestore,
  deleteSampleTicketsInFirestore,
  deleteTicketInFirestore,
  emptyTrashInFirestore,
  ensureDefaultWorkspaceExists,
  fetchTicketMessagesVersioned,
  fetchTicketPhoto,
  fetchWorkspaceMembersCached,
  fetchWorkspacePicUsersCached,
  importBackupTicketsToFirestore,
  invalidateHistorySearchCache,
  isSampleTicket,
  loadCachedPicUsers,
  loadCachedWorkspace,
  loadSampleTicketsInFirestore,
  markTicketReadInFirestore,
  moveTicketToTrashInFirestore,
  requestTicketRevision,
  restoreDeletedTicketInFirestore,
  restoreTicketFromTrashInFirestore,
  saveCachedPicUsers,
  submitProductionClarification,
  subscribeWorkspaceTickets,
  toggleAdminMonitoringPendingInFirestore,
  updatePicEngUserInFirestore,
  updatePicSectionTaskInFirestore,
  validateAndSolveTicket,
} from './services/firestoreService';
import {
  ActiveView,
  BackupPayload,
  CredentialSession,
  DateRangeFilter,
  DocType,
  DraftItem,
  EngSectionId,
  LightboxState,
  MailFolder,
  PicEngUser,
  ProdDept,
  QueueStatusFilter,
  Role,
  SectionPicAssignmentMap,
  SectionTaskStatus,
  ThreadMessage,
  Ticket,
  TicketPriority,
  ToastItem,
  ToastType,
  Workspace,
  WorkspaceMember,
} from './types/ngflow';
import {
  areAllAffectedSectionsClosed,
  computeNextTicketSeqNo,
  DEFAULT_ENG_CODE,
  DEFAULT_MANAGER_CODE,
  DEFAULT_PIC_ENG_CODE,
  DEFAULT_PROD_CODE,
  DEFAULT_PROD_HA_CODE,
  DEFAULT_PROD_HEDOM_CODE,
  DEFAULT_PROD_PP_CODE,
  DEFAULT_PROD_PROTO_CODE,
  DEFAULT_PROD_VCFP_CODE,
  DEFAULT_WORKSPACE_ID,
  ENG_SECTION_META,
  ensureJigBoardAutoSelected,
  evaluateSectionPicAssignment,
  FALLBACK_TAG,
  formatCanonicalMpName,
  formatTicketRegNo,
  generateEntityId,
  getJigBoardLockInfo,
  getPicUserSections,
  getRoleDisplayLabel,
  getSectionAssignedPicKey,
  getTicketDocType,
  getTicketSectionState,
  isValidEngSectionId,
  isValidProdDept,
  loadWorkspaceDrafts,
  matchesDateRange,
  matchesSmartQuery,
  PRIORITY_ORDER,
  saveWorkspaceDrafts,
  summarizeComplaintTitle,
} from './utils/ngflow';
import {
  DesktopNotificationPermission,
  getDesktopNotificationPermission,
  loadDesktopNotificationEnabled,
  playInboxChime,
  registerNotificationServiceWorker,
  requestDesktopNotificationPermission,
  saveDesktopNotificationEnabled,
  sendDesktopNotification,
  unlockInboxAudio,
  watchDesktopNotificationPermission,
} from './utils/desktopNotifications';
import { AppTheme, applyAppTheme, loadStoredTheme, saveStoredTheme } from './utils/theme';

const SESSION_STORAGE_KEY = 'ngflow_manual_code_session_v2';
const CLIENT_ID_STORAGE_KEY = 'ngflow_client_id_v1';
const ENG_READ_MAP_PREFIX = 'ngflow_eng_read_v1_';
const LAST_PIC_STORAGE_KEY = 'ngflow_last_pic_map_v1';
const IDLE_THRESHOLD_MS = 30_000;
const RETURN_CATCHUP_WINDOW_MS = 1_500;

function loadLastPicMap(): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(LAST_PIC_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const cleaned: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'string' && v.trim()) {
        cleaned[k] = v.trim().slice(0, 80);
      }
    }
    return cleaned;
  } catch {
    return {};
  }
}

function saveLastPicMap(map: Record<string, string>) {
  try {
    window.localStorage.setItem(LAST_PIC_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // storage unavailable
  }
}

function getPicMemoryKeys(workspaceId: string, role: Role, prodDept?: ProdDept): string[] {
  if (!workspaceId) return [];
  if (role === 'produksi') {
    const keys: string[] = [];
    if (prodDept && isValidProdDept(prodDept)) {
      keys.push(`${workspaceId}:produksi:${prodDept}`);
    }
    keys.push(`${workspaceId}:produksi`);
    return keys;
  }
  if (role === 'engineering') {
    return [`${workspaceId}:engineering`];
  }
  return [`${workspaceId}:pic_eng`];
}

function getPicUserIdKey(workspaceId: string): string {
  return `${workspaceId}:pic_eng_user_id`;
}

function resolveRememberedPic(
  map: Record<string, string>,
  workspaceId: string,
  role: Role,
  prodDept?: ProdDept
): string {
  const keys = getPicMemoryKeys(workspaceId, role, prodDept);
  for (const key of keys) {
    const value = map[key];
    if (value && value.trim()) return value.trim();
  }
  return '';
}

function loadEngReadMap(workspaceId: string): Record<string, number> {
  if (!workspaceId) return {};
  try {
    const raw = window.localStorage.getItem(`${ENG_READ_MAP_PREFIX}${workspaceId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const cleaned: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        cleaned[k] = v;
      }
    }
    return cleaned;
  } catch {
    return {};
  }
}

function saveEngReadMap(workspaceId: string, map: Record<string, number>) {
  if (!workspaceId) return;
  try {
    window.localStorage.setItem(`${ENG_READ_MAP_PREFIX}${workspaceId}`, JSON.stringify(map));
  } catch {
    // storage unavailable
  }
}

function mergeBulletinItems(
  existing: IdleBulletinItem[],
  incoming: IdleBulletinItem[]
): IdleBulletinItem[] {
  const byId = new Map<string, IdleBulletinItem>();
  existing.forEach((item) => byId.set(item.ticketId, item));
  incoming.forEach((item) => {
    const prev = byId.get(item.ticketId);
    if (!prev || item.arrivedAtMs >= prev.arrivedAtMs) {
      byId.set(item.ticketId, item);
    }
  });
  return Array.from(byId.values())
    .sort((a, b) => b.arrivedAtMs - a.arrivedAtMs)
    .slice(0, 20);
}

function getBasePath(): string {
  const envBase = (import.meta.env.BASE_URL || '/').trim();
  if (envBase && envBase !== '/' && envBase !== './' && envBase !== '.') {
    const normalized = `/${envBase.replace(/^\/+|\/+$/g, '')}/`;
    return normalized === '//' ? '/' : normalized;
  }
  if (typeof window !== 'undefined') {
    const pathname = window.location.pathname || '/';
    const portalMatch = pathname.match(/^(.*)\/(produksi|engineering|pic-eng|manager)(?:\/.*)?$/);
    if (portalMatch) {
      const prefix = portalMatch[1] || '';
      return prefix ? `${prefix}/` : '/';
    }
    if (pathname !== '/' && pathname !== '') {
      return pathname.endsWith('/') ? pathname : `${pathname.replace(/\/[^/]*$/, '')}/`;
    }
  }
  return '/';
}

function readPortalFromPath(pathOrHash: string): Role | null {
  const normalized = (pathOrHash || '').toLowerCase();
  if (normalized.includes('pic-eng')) return 'pic_eng';
  if (normalized.includes('manager')) return 'manager';
  if (normalized.includes('produksi')) return 'produksi';
  if (normalized.includes('engineering')) return 'engineering';
  return null;
}

function readPortalFromLocation(): Role | null {
  if (typeof window === 'undefined') return null;
  const fromHash = readPortalFromPath(window.location.hash);
  if (fromHash) return fromHash;
  const pathname = window.location.pathname || '/';
  const basePath = getBasePath();
  let relativePathname = pathname;
  if (basePath !== '/') {
    const baseNoTrail = basePath.slice(0, -1);
    if (pathname.toLowerCase().startsWith(basePath.toLowerCase())) {
      relativePathname = pathname.slice(basePath.length);
    } else if (pathname.toLowerCase() === baseNoTrail.toLowerCase()) {
      relativePathname = '';
    }
  }
  return readPortalFromPath(relativePathname);
}

function getPortalPath(role: Role): string {
  if (role === 'engineering') return '#/engineering';
  if (role === 'pic_eng') return '#/pic-eng';
  if (role === 'manager') return '#/manager';
  return '#/produksi';
}

function getOrCreateClientId(): string {
  try {
    const existing = window.localStorage.getItem(CLIENT_ID_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{6,64}$/.test(existing)) {
      return existing;
    }
    const created = generateEntityId('DEV');
    window.localStorage.setItem(CLIENT_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return generateEntityId('DEV');
  }
}

function loadStoredSession(): CredentialSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CredentialSession>;
    if (
      parsed &&
      typeof parsed.code === 'string' &&
      /^[0-9]{6}$/.test(parsed.code) &&
      (parsed.role === 'produksi' ||
        parsed.role === 'engineering' ||
        parsed.role === 'pic_eng' ||
        parsed.role === 'manager') &&
      typeof parsed.workspaceId === 'string' &&
      typeof parsed.sessionId === 'string'
    ) {
      const savedPic = typeof parsed.savedPic === 'string' ? parsed.savedPic.trim().slice(0, 80) : '';
      const loginCode =
        typeof parsed.loginCode === 'string' && /^[0-9]{6}$/.test(parsed.loginCode)
          ? parsed.loginCode
          : undefined;
      const prodDept =
        parsed.role === 'produksi' && isValidProdDept(parsed.prodDept) ? parsed.prodDept : undefined;
      const picUserId =
        parsed.role === 'pic_eng' && typeof parsed.picUserId === 'string' && parsed.picUserId.trim()
          ? parsed.picUserId.trim()
          : undefined;
      const picUserCode =
        parsed.role === 'pic_eng' &&
        typeof parsed.picUserCode === 'string' &&
        /^[0-9]{4}$/.test(parsed.picUserCode)
          ? parsed.picUserCode
          : undefined;
      return {
        code: parsed.code,
        loginCode,
        role: parsed.role,
        workspaceId: parsed.workspaceId,
        displayName:
          savedPic ||
          (typeof parsed.displayName === 'string' && parsed.displayName.trim()
            ? parsed.displayName.trim()
            : getRoleDisplayLabel(parsed.role)),
        savedPic,
        sessionId: parsed.sessionId,
        prodDept,
        picUserId,
        picUserCode,
      };
    }
  } catch {
    // invalid localStorage
  }
  return null;
}

function saveStoredSession(session: CredentialSession | null) {
  try {
    if (session) {
      window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    } else {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // storage unavailable
  }
}

export default function App() {
  const [routePortal, setRoutePortal] = useState<Role | null>(() =>
    readPortalFromLocation()
  );

  // 6-Digit Credential Session & Workspace State
  const [sessionReady, setSessionReady] = useState(false);
  const [session, setSession] = useState<CredentialSession | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [picUsers, setPicUsers] = useState<PicEngUser[]>([]);
  const [syncError, setSyncError] = useState<string | null>(null);

  // Operational Email Split-Pane State
  const [activeView, setActiveView] = useState<ActiveView>('mail');
  const [activeFolder, setActiveFolder] = useState<MailFolder>('inbox');
  const [rawTickets, setRawTickets] = useState<Ticket[]>([]);
  const [engReadMap, setEngReadMap] = useState<Record<string, number>>({});
  const [lastPicMap, setLastPicMap] = useState<Record<string, string>>(() => loadLastPicMap());
  const [ticketsLoaded, setTicketsLoaded] = useState(false);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [openedUnreadAnchorId, setOpenedUnreadAnchorId] = useState<string | null>(null);
  const [activeThreadMessages, setActiveThreadMessages] = useState<ThreadMessage[]>([]);
  const [photoCache, setPhotoCache] = useState<Record<string, string>>({});
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Inline Composer & Drafts State (Produksi)
  const [composeOpen, setComposeOpen] = useState(false);
  const [composeDocType, setComposeDocType] = useState<DocType>('ng');
  const [activeDraft, setActiveDraft] = useState<DraftItem | null>(null);
  const [drafts, setDrafts] = useState<DraftItem[]>([]);

  // Engineering Side-by-Side Validation Modal
  const [engValidationModalOpen, setEngValidationModalOpen] = useState(false);

  // Search & Filter State
  const [globalWorkspaceQuery, setGlobalWorkspaceQuery] = useState('');
  const [prodDeptFilter, setProdDeptFilter] = useState<'all' | ProdDept>('all');
  const [docTypeFilter, setDocTypeFilter] = useState<'all' | DocType>('all');
  const [selectedTagFilter, setSelectedTagFilter] = useState<string>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<'all' | TicketPriority>('all');
  const [queueStatusFilter, setQueueStatusFilter] = useState<QueueStatusFilter>('all');
  const [dateRangeFilter, setDateRangeFilter] = useState<DateRangeFilter>('all');

  // Global Search Modal (searches all messages & historical solutions across folders)
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [globalSearchInitialQuery, setGlobalSearchInitialQuery] = useState('');

  // Modals & Busy State
  const [deleteConfirmRequest, setDeleteConfirmRequest] = useState<DeleteConfirmRequest | null>(
    null
  );
  const [workspaceModalOpen, setWorkspaceModalOpen] = useState(false);
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState(false);
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);
  const [mutating, setMutating] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [notificationPermission, setNotificationPermission] =
    useState<DesktopNotificationPermission>(() => getDesktopNotificationPermission());
  const [desktopNotifEnabled, setDesktopNotifEnabled] = useState<boolean>(() =>
    loadDesktopNotificationEnabled()
  );
  const [bulletinItems, setBulletinItems] = useState<IdleBulletinItem[]>([]);
  const [theme, setTheme] = useState<AppTheme>(() => loadStoredTheme());
  const [selectedPicSection, setSelectedPicSection] = useState<EngSectionId | null>(null);
  const [activePicTaskTicketId, setActivePicTaskTicketId] = useState<string | null>(null);

  // Refs
  const importFileRef = useRef<HTMLInputElement>(null);
  const globalSearchRef = useRef<HTMLInputElement>(null);
  const composePanelRef = useRef<InlineComposePanelHandle | null>(null);
  const photoRequestsInFlight = useRef<Set<string>>(new Set());
  const photoCacheRef = useRef<Record<string, string>>(photoCache);
  photoCacheRef.current = photoCache;
  const readReceiptInFlight = useRef<Set<string>>(new Set());
  const inboxBaselineSeededRef = useRef(false);
  const prevInboxStateRef = useRef<
    Map<
      string,
      {
        lastMessageAtMs: number;
        messageCount: number;
        solveCount: number;
        unreadForEng: boolean;
        unreadForProd: boolean;
        status: Ticket['status'];
        lastSenderRole: Ticket['lastSenderRole'];
        validatedAtMs: number | null;
        affectedSections: EngSectionId[];
        sectionStatuses: Partial<Record<EngSectionId, SectionTaskStatus>>;
        sectionAssignedPics: Partial<Record<EngSectionId, string>>;
      }
    >
  >(new Map());
  const localSelfSolvedTicketsRef = useRef<Map<string, number>>(new Map());
  const localSelfPicUpdatesRef = useRef<Map<string, number>>(new Map());
  const notifiedMessageKeysRef = useRef<Set<string>>(new Set());
  const pendingBulletinRef = useRef<IdleBulletinItem[]>([]);
  const isAwayRef = useRef(false);
  const isIdleRef = useRef(false);
  const lastReturnedAtMsRef = useRef(0);
  const lastActivityScheduledAtRef = useRef(0);
  const idleTimerRef = useRef<number | null>(null);

  const role: Role = session?.role || 'produksi';
  const roleRef = useRef<Role>(role);
  roleRef.current = role;
  const sessionCode = session?.code || '';
  const sessionId = session?.sessionId || '';
  const workspaceId = workspace?.id || '';
  const activeProdDept: ProdDept =
    role === 'produksi' && session?.prodDept && isValidProdDept(session.prodDept)
      ? session.prodDept
      : 'HA';

  const loggedInPicUser = useMemo(() => {
    if (role !== 'pic_eng' || !session?.picUserId) return null;
    return picUsers.find((u) => u.id === session.picUserId && u.active) || null;
  }, [role, session?.picUserId, picUsers]);

  const watchedPicSections = useMemo<EngSectionId[]>(() => {
    if (role !== 'pic_eng') return [];
    if (selectedPicSection) return [selectedPicSection];
    return getPicUserSections(loggedInPicUser);
  }, [role, selectedPicSection, loggedInPicUser]);
  const watchedPicSectionsKey = watchedPicSections.join('|');
  const watchedPicSection: EngSectionId | null = watchedPicSections[0] || null;
  const watchedPicSectionRef = useRef<EngSectionId | null>(watchedPicSection);
  watchedPicSectionRef.current = watchedPicSection;
  const loggedInPicUserRef = useRef<PicEngUser | null>(loggedInPicUser);
  loggedInPicUserRef.current = loggedInPicUser;

  useEffect(() => {
    if (role !== 'pic_eng' || !loggedInPicUser) return;
    const assigned = getPicUserSections(loggedInPicUser);
    if (assigned.length === 1) {
      if (selectedPicSection !== assigned[0]) {
        setSelectedPicSection(assigned[0]);
      }
      return;
    }
    if (assigned.length >= 2 && selectedPicSection && !assigned.includes(selectedPicSection)) {
      setSelectedPicSection(null);
    }
  }, [role, loggedInPicUser, selectedPicSection]);

  useEffect(() => {
    applyAppTheme(theme);
  }, [theme]);

  const handleChangeTheme = useCallback((nextTheme: AppTheme) => {
    setTheme(nextTheme);
    saveStoredTheme(nextTheme);
    applyAppTheme(nextTheme);
  }, []);

  // Reset notification baseline whenever watched PIC section(s) change so existing backlog doesn't spam
  const prevWatchedPicSectionsKeyRef = useRef<string>(watchedPicSectionsKey);
  useEffect(() => {
    if (prevWatchedPicSectionsKeyRef.current !== watchedPicSectionsKey) {
      prevWatchedPicSectionsKeyRef.current = watchedPicSectionsKey;
      inboxBaselineSeededRef.current = false;
      prevInboxStateRef.current.clear();
      pendingBulletinRef.current = [];
      setBulletinItems([]);
    }
  }, [watchedPicSectionsKey]);

  const rememberSessionPic = useCallback(
    (rawPic: string, extra?: { picUserId?: string }) => {
      const cleaned = rawPic.trim().slice(0, 80);
      if (!cleaned) return;
      const isGenericAdmin = cleaned.toLowerCase() === 'admin eng';

      if (workspaceId) {
        setLastPicMap((prev) => {
          const keys = getPicMemoryKeys(
            workspaceId,
            role,
            role === 'produksi' ? activeProdDept : undefined
          );
          const next = { ...prev };
          let changed = false;

          if (!(role === 'engineering' && isGenericAdmin && resolveRememberedPic(prev, workspaceId, 'engineering'))) {
            for (const key of keys) {
              if (next[key] !== cleaned) {
                next[key] = cleaned;
                changed = true;
              }
            }
          }

          if (role === 'pic_eng' && extra?.picUserId && extra.picUserId.trim()) {
            const uidKey = getPicUserIdKey(workspaceId);
            const cleanUid = extra.picUserId.trim();
            if (next[uidKey] !== cleanUid) {
              next[uidKey] = cleanUid;
              changed = true;
            }
          }

          if (changed) {
            saveLastPicMap(next);
            return next;
          }
          return prev;
        });
      }

      setSession((prev) => {
        if (!prev) return prev;
        if (prev.role === 'engineering' && isGenericAdmin && prev.savedPic) {
          return prev;
        }
        if (prev.savedPic === cleaned) return prev;
        const updated: CredentialSession = {
          ...prev,
          savedPic: cleaned,
          displayName: cleaned,
        };
        saveStoredSession(updated);
        return updated;
      });
    },
    [workspaceId, role, activeProdDept]
  );

  const navigateTo = useCallback((nextPath: string, replace = false) => {
    const base = getBasePath();
    const portalFromTarget = readPortalFromPath(nextPath);
    const targetHash = portalFromTarget ? getPortalPath(portalFromTarget) : '';
    const nextUrl = targetHash ? `${base}${targetHash}` : base;
    const currentUrl = `${window.location.pathname}${window.location.hash}`;
    if (currentUrl !== nextUrl) {
      if (replace) {
        window.history.replaceState(null, '', nextUrl);
      } else {
        window.history.pushState(null, '', nextUrl);
      }
    }
    setRoutePortal(portalFromTarget);
  }, []);

  useEffect(() => {
    const syncPortalFromLocation = () => {
      setRoutePortal(readPortalFromLocation());
    };
    window.addEventListener('popstate', syncPortalFromLocation);
    window.addEventListener('hashchange', syncPortalFromLocation);
    return () => {
      window.removeEventListener('popstate', syncPortalFromLocation);
      window.removeEventListener('hashchange', syncPortalFromLocation);
    };
  }, []);

  const showToast = useCallback(
    (
      message: string,
      type: ToastType = 'success',
      options?: { actionLabel?: string; onAction?: () => void; durationMs?: number }
    ) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [
        ...prev,
        {
          id,
          message,
          type,
          actionLabel: options?.actionLabel,
          onAction: options?.onAction,
        },
      ]);
      const duration = options?.durationMs ?? (options?.actionLabel ? 5500 : 3400);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, duration);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // 30-second aging timer tick
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  // Load local drafts whenever workspace changes
  useEffect(() => {
    if (!workspaceId) {
      setDrafts([]);
      return;
    }
    setDrafts(loadWorkspaceDrafts(workspaceId));
  }, [workspaceId]);

  // Restore stored 6-digit credential session on boot.
  // Refresh-resistant: if verified workspace cache is fresh (<30 min), hydrate immediately with 0 Firestore reads.
  useEffect(() => {
    let cancelled = false;
    const stored = loadStoredSession();
    if (!stored) {
      setSessionReady(true);
      return;
    }

    const cachedWs = loadCachedWorkspace(stored.workspaceId);
    if (cachedWs) {
      const resolvedProdDept =
        stored.role === 'produksi' ? stored.prodDept || 'HA' : undefined;
      const rememberedPic = resolveRememberedPic(
        loadLastPicMap(),
        cachedWs.id,
        stored.role,
        resolvedProdDept
      );
      const resolvedSavedPic = stored.picUserId
        ? stored.savedPic || rememberedPic
        : stored.savedPic || rememberedPic;
      const hydratedSession: CredentialSession = {
        ...stored,
        savedPic: resolvedSavedPic,
        displayName: resolvedSavedPic || stored.displayName,
        prodDept: resolvedProdDept,
      };
      setSession(hydratedSession);
      setWorkspace(cachedWs);
      if (hydratedSession.role === 'manager') {
        setActiveView('monitoring');
      }
      if (!readPortalFromLocation()) {
        navigateTo(getPortalPath(hydratedSession.role), true);
      }
      setSessionReady(true);
      return;
    }

    authenticateWithCredentialCode(
      stored.loginCode || stored.code,
      stored.savedPic || '',
      stored.sessionId
    )
      .then((result) => {
        if (cancelled) return;
        if (!result) {
          saveStoredSession(null);
          setSession(null);
          setWorkspace(null);
          return;
        }
        const resolvedProdDept =
          result.session.role === 'produksi'
            ? result.session.prodDept || stored.prodDept || 'HA'
            : undefined;
        const rememberedPic = resolveRememberedPic(
          loadLastPicMap(),
          result.workspace.id,
          result.session.role,
          resolvedProdDept
        );
        const resolvedSavedPic = result.session.picUserId
          ? result.session.savedPic || stored.savedPic || rememberedPic
          : stored.savedPic || rememberedPic;
        const hydratedSession: CredentialSession = {
          ...result.session,
          savedPic: resolvedSavedPic,
          displayName: resolvedSavedPic || result.session.displayName,
          prodDept: resolvedProdDept,
        };
        setSession(hydratedSession);
        setWorkspace(result.workspace);
        saveStoredSession(hydratedSession);
        if (hydratedSession.role === 'manager') {
          setActiveView('monitoring');
        }
        if (!readPortalFromLocation()) {
          navigateTo(getPortalPath(hydratedSession.role), true);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : String(err || '');
        const lower = msg.toLowerCase();
        if (lower.includes('client is offline') || lower.includes('unavailable')) {
          setSyncError(
            'Koneksi ke server Firestore terputus sementara. Periksa jaringan lalu muat ulang halaman.'
          );
        } else {
          setSyncError(msg || 'Gagal memverifikasi sesi.');
        }
      })
      .finally(() => {
        if (!cancelled) setSessionReady(true);
      });

    return () => {
      cancelled = true;
    };
  }, [navigateTo]);

  // Real-time Firestore ticket listener (shared across tabs via persistentMultipleTabManager &
  // resumed via IndexedDB resume token on F5 so unchanged tickets cost 0 server reads).
  useEffect(() => {
    if (!sessionReady || !sessionId || !workspaceId) {
      setEngReadMap({});
      return;
    }
    setEngReadMap(loadEngReadMap(workspaceId));
    setTicketsLoaded(false);
    setActiveThreadId(null);
    setOpenedUnreadAnchorId(null);
    setActiveThreadMessages([]);
    setComposeOpen(false);
    setActiveDraft(null);
    setEngValidationModalOpen(false);
    setPhotoCache({});
    photoRequestsInFlight.current.clear();
    readReceiptInFlight.current.clear();
    inboxBaselineSeededRef.current = false;
    prevInboxStateRef.current.clear();
    notifiedMessageKeysRef.current.clear();
    pendingBulletinRef.current = [];
    setBulletinItems([]);

    const unsubTickets = subscribeWorkspaceTickets(
      workspaceId,
      (nextTickets) => {
        setRawTickets(nextTickets);
        setTicketsLoaded(true);
        setSyncError(null);
        invalidateHistorySearchCache(workspaceId);
      },
      (err) => {
        setSyncError(err.message);
        setTicketsLoaded(true);
      }
    );

    return () => {
      unsubTickets();
    };
  }, [sessionReady, sessionId, workspaceId]);

  // Role-aware cached PIC ENG master directory:
  // - Customer (produksi) never reads picUsers (0 reads).
  // - Admin ENG / PIC ENG / Manager hydrate instantly from 15-min localStorage cache on F5 (0 reads)
  //   and only refresh from Firestore when stale or when Admin opens the User PIC tab (60s cooldown).
  useEffect(() => {
    if (!sessionReady || !workspaceId || role === 'produksi') {
      setPicUsers([]);
      return;
    }
    let cancelled = false;
    const cached = loadCachedPicUsers(workspaceId);
    if (cached) {
      setPicUsers(cached.users);
    }
    const missingCurrentPic =
      role === 'pic_eng' &&
      Boolean(session?.picUserId) &&
      (!cached || !cached.users.some((u) => u.id === session?.picUserId));
    const maxAgeMs =
      role === 'engineering' && activeView === 'pic_users' ? 60 * 1000 : 15 * 60 * 1000;
    if (
      missingCurrentPic ||
      !cached ||
      !cached.isFresh ||
      (role === 'engineering' && activeView === 'pic_users')
    ) {
      fetchWorkspacePicUsersCached(workspaceId, { maxAgeMs, force: missingCurrentPic })
        .then((users) => {
          if (!cancelled) {
            setPicUsers(users);
          }
        })
        .catch(() => {
          // keep cached picUsers on transient error
        });
    }
    return () => {
      cancelled = true;
    };
  }, [sessionReady, workspaceId, role, activeView, session?.picUserId]);

  // Lazy cached workspace members loader: fetched ONLY when the user opens WorkspaceModal (5-min cache)
  useEffect(() => {
    if (!workspaceModalOpen || !workspaceId) return;
    let cancelled = false;
    fetchWorkspaceMembersCached(workspaceId)
      .then((nextMembers) => {
        if (!cancelled) {
          setMembers(nextMembers);
        }
      })
      .catch(() => {
        // non-blocking
      });
    return () => {
      cancelled = true;
    };
  }, [workspaceModalOpen, workspaceId]);

  // Version-keyed cache-first thread messages:
  // Replaces per-click onSnapshot listeners. Reads from IndexedDB/memory cache (0 server reads)
  // on repeat ticket switches & F5 refreshes, and auto-fetches immediately whenever the live
  // ticket listener increments messageCount or lastMessageAtMs.
  const activeThreadVersionKey = useMemo(() => {
    if (!activeThreadId) return '';
    const found = rawTickets.find((t) => t.id === activeThreadId);
    if (!found) return '';
    return `${found.messageCount}:${found.lastMessageAtMs}`;
  }, [rawTickets, activeThreadId]);

  useEffect(() => {
    if (!workspaceId || !activeThreadId || !activeThreadVersionKey) {
      setActiveThreadMessages([]);
      return;
    }
    let cancelled = false;
    fetchTicketMessagesVersioned(workspaceId, activeThreadId, activeThreadVersionKey)
      .then((msgs) => {
        if (!cancelled) {
          setActiveThreadMessages(msgs);
        }
      })
      .catch(() => {
        // non-blocking
      });
    return () => {
      cancelled = true;
    };
  }, [workspaceId, activeThreadId, activeThreadVersionKey]);

  const markEngTicketReadLocally = useCallback(
    (ticketId: string, seenAtMs: number) => {
      if (!workspaceId || !ticketId) return;
      const safeMs = seenAtMs > 0 ? seenAtMs : Date.now();
      setEngReadMap((prev) => {
        if ((prev[ticketId] || 0) >= safeMs) return prev;
        const next = { ...prev, [ticketId]: safeMs };
        saveEngReadMap(workspaceId, next);
        return next;
      });
    },
    [workspaceId]
  );

  const tickets = useMemo(() => {
    if (role !== 'engineering') return rawTickets;
    return rawTickets.map((t) => {
      const localReadMs = engReadMap[t.id] || 0;
      const isReadLocally =
        localReadMs > 0 && (t.lastSenderRole === 'engineering' || t.lastMessageAtMs <= localReadMs);
      if (!isReadLocally) return t;
      const nextViewedMs = t.engViewedAtMs || localReadMs;
      if (!t.unreadForEng && t.engViewedAtMs === nextViewedMs) return t;
      return {
        ...t,
        unreadForEng: false,
        engViewedAtMs: nextViewedMs,
      };
    });
  }, [rawTickets, role, engReadMap]);

  const activeThreadTicket = useMemo(() => {
    const found = tickets.find((t) => t.id === activeThreadId) || null;
    if (!found) return null;
    if (role === 'produksi' && (!activeProdDept || found.prodDept !== activeProdDept)) {
      return null;
    }
    return found;
  }, [tickets, activeThreadId, role, activeProdDept]);

  const isThreadVisible =
    (activeView === 'mail' || activeView === 'grid') &&
    !composeOpen &&
    role !== 'pic_eng' &&
    role !== 'manager';

  // Auto-close Engineering Validation Modal if ticket becomes solved or unavailable
  useEffect(() => {
    if (engValidationModalOpen && (!activeThreadTicket || activeThreadTicket.status === 'solved')) {
      setEngValidationModalOpen(false);
    }
  }, [engValidationModalOpen, activeThreadTicket]);

  // Keep opened unread ticket anchored in its list slot until closed/switched, avoiding sort jump flicker
  const ticketsRef = useRef<Ticket[]>(tickets);
  ticketsRef.current = tickets;

  useEffect(() => {
    if (!activeThreadId) {
      setOpenedUnreadAnchorId(null);
      return;
    }
    const opened = ticketsRef.current.find((t) => t.id === activeThreadId);
    if (!opened) return;
    const isUnreadForCurrentRole =
      role === 'engineering' ? opened.unreadForEng : role === 'produksi' ? opened.unreadForProd : false;
    setOpenedUnreadAnchorId(isUnreadForCurrentRole ? activeThreadId : null);
  }, [activeThreadId, role]);

  // Automatic Phase 2 (Eng Viewed) & Phase 4 (Prod Received) read-receipt stamping (deduplicated per message version)
  useEffect(() => {
    if (!workspaceId || !sessionCode || !activeThreadTicket || !isThreadVisible) return;
    if (activeThreadTicket.isDeleted) return;

    const needsEngStamp =
      role === 'engineering' &&
      (activeThreadTicket.unreadForEng || !activeThreadTicket.engViewedAtMs);
    const needsProdStamp =
      role === 'produksi' &&
      (activeThreadTicket.unreadForProd ||
        (activeThreadTicket.status === 'solved' && !activeThreadTicket.prodReceivedAtMs));

    if (!needsEngStamp && !needsProdStamp) return;

    if (role === 'engineering') {
      markEngTicketReadLocally(
        activeThreadTicket.id,
        activeThreadTicket.lastMessageAtMs || Date.now()
      );
    }

    const receiptKey = `${workspaceId}:${activeThreadTicket.id}:${role}:${activeThreadTicket.status}:${activeThreadTicket.lastMessageAtMs}`;
    if (readReceiptInFlight.current.has(receiptKey)) return;
    readReceiptInFlight.current.add(receiptKey);

    markTicketReadInFirestore(workspaceId, activeThreadTicket, role, sessionCode)
      .then((stamped) => {
        if (!stamped) return;
        setRawTickets((prev) =>
          prev.map((t) => {
            if (t.id !== activeThreadTicket.id) return t;
            if (role === 'engineering') {
              return {
                ...t,
                unreadForEng: false,
                engViewedAtMs: stamped.engViewedAtMs ?? t.engViewedAtMs,
              };
            }
            return {
              ...t,
              unreadForProd: false,
              prodReceivedAtMs: stamped.prodReceivedAtMs ?? t.prodReceivedAtMs,
            };
          })
        );
      })
      .catch(() => {
        // non-blocking read receipt
      });
  }, [workspaceId, sessionCode, role, activeThreadTicket, isThreadVisible, markEngTicketReadLocally]);

  // Track idle & tab/window leave state so new incoming mail is surfaced on a floating Mading card upon return
  useEffect(() => {
    if (!session || !workspace) {
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
      isAwayRef.current = false;
      isIdleRef.current = false;
      pendingBulletinRef.current = [];
      setBulletinItems([]);
      return;
    }

    const flushPendingBulletin = () => {
      if (pendingBulletinRef.current.length === 0) return;
      const queued = pendingBulletinRef.current;
      pendingBulletinRef.current = [];
      setBulletinItems((prev) => mergeBulletinItems(prev, queued));
    };

    const scheduleIdleTimer = () => {
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
      }
      idleTimerRef.current = window.setTimeout(() => {
        isIdleRef.current = true;
      }, IDLE_THRESHOLD_MS);
    };

    const markUserReturned = () => {
      const wasAwayOrIdle = isAwayRef.current || isIdleRef.current;
      isAwayRef.current = false;
      isIdleRef.current = false;
      if (wasAwayOrIdle) {
        lastReturnedAtMsRef.current = Date.now();
        flushPendingBulletin();
      }
      scheduleIdleTimer();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        markUserReturned();
      } else {
        isAwayRef.current = true;
        if (idleTimerRef.current !== null) {
          window.clearTimeout(idleTimerRef.current);
          idleTimerRef.current = null;
        }
      }
    };

    const handleWindowBlur = () => {
      isAwayRef.current = true;
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
    };

    const handleWindowFocus = () => {
      if (document.visibilityState === 'visible') {
        markUserReturned();
      }
    };

    const handleActivity = () => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (
        !isAwayRef.current &&
        !isIdleRef.current &&
        now - lastActivityScheduledAtRef.current < 5000
      ) {
        return;
      }
      lastActivityScheduledAtRef.current = now;
      markUserReturned();
    };

    isAwayRef.current = document.visibilityState !== 'visible' || !document.hasFocus();
    isIdleRef.current = false;
    if (!isAwayRef.current) {
      scheduleIdleTimer();
    }

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);
    window.addEventListener('mousemove', handleActivity, { passive: true });
    window.addEventListener('mousedown', handleActivity, { passive: true });
    window.addEventListener('keydown', handleActivity, { passive: true });
    window.addEventListener('touchstart', handleActivity, { passive: true });
    window.addEventListener('scroll', handleActivity, { passive: true });
    window.addEventListener('wheel', handleActivity, { passive: true });

    return () => {
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
      window.removeEventListener('mousemove', handleActivity);
      window.removeEventListener('mousedown', handleActivity);
      window.removeEventListener('keydown', handleActivity);
      window.removeEventListener('touchstart', handleActivity);
      window.removeEventListener('scroll', handleActivity);
      window.removeEventListener('wheel', handleActivity);
    };
  }, [session, workspace]);

  // Register notification Service Worker, keep browser permission synced, and open clicked OS notifications
  useEffect(() => {
    void registerNotificationServiceWorker();
    const unwatch = watchDesktopNotificationPermission((perm) => {
      setNotificationPermission(perm);
    });

    const handleSwMessage = (event: MessageEvent) => {
      const payload = event.data as {
        type?: string;
        ticketId?: string;
        sectionId?: string;
      } | null;
      if (payload?.type !== 'NGFLOW_OPEN_TICKET' || !payload.ticketId) return;

      if (roleRef.current === 'manager') return;

      if (roleRef.current === 'pic_eng') {
        const assigned = getPicUserSections(loggedInPicUserRef.current);
        const rawTargetSec =
          payload.sectionId && isValidEngSectionId(payload.sectionId)
            ? payload.sectionId
            : watchedPicSectionRef.current;
        if (assigned.length === 1) {
          setSelectedPicSection(assigned[0]);
        } else if (rawTargetSec && (assigned.length === 0 || assigned.includes(rawTargetSec))) {
          setSelectedPicSection(rawTargetSec);
        }
        setActivePicTaskTicketId(payload.ticketId);
        return;
      }

      setActiveView((prev) => (prev === 'grid' ? 'grid' : 'mail'));
      setActiveFolder('inbox');
      setComposeOpen(false);
      setActiveDraft(null);
      setActiveThreadId(payload.ticketId);
    };

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleSwMessage);
    }

    return () => {
      unwatch();
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', handleSwMessage);
      }
    };
  }, []);

  // Unlock Web Audio + proactively request OS notification permission on first user interaction
  useEffect(() => {
    if (!session || !workspace || role === 'manager') return;

    let triggered = false;
    const handleFirstGesture = () => {
      if (triggered) return;
      triggered = true;
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
      unlockInboxAudio();
      if (!desktopNotifEnabled) return;
      if (getDesktopNotificationPermission() !== 'default') return;
      void requestDesktopNotificationPermission().then((nextPerm) => {
        setNotificationPermission(nextPerm);
        if (nextPerm === 'granted') {
          saveDesktopNotificationEnabled(true);
        }
      });
    };

    window.addEventListener('pointerdown', handleFirstGesture, { once: true, passive: true });
    window.addEventListener('keydown', handleFirstGesture, { once: true, passive: true });

    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
    };
  }, [session, workspace, desktopNotifEnabled]);

  // Guaranteed Real-Time Notifications (In-App Toast + Chime + OS Desktop + Idle Mading)
  // Covers:
  // 1) Customer (produksi): new Engineering message / solution / need_info for their dept
  // 2) Admin ENG (engineering): new Customer message/reply AND problem auto-closed by PIC ENG
  // 3) PIC ENG (pic_eng): new jobdesk entering ONLY their watched section (zero notif if not affected)
  useEffect(() => {
    if (!workspaceId || !sessionCode || !ticketsLoaded) return;
    if (role === 'manager' || (role === 'produksi' && !activeProdDept)) {
      pendingBulletinRef.current = [];
      setBulletinItems((prev) => (prev.length === 0 ? prev : []));
      return;
    }

    const activeList = tickets.filter(
      (t) => !t.isDeleted && (role !== 'produksi' || t.prodDept === activeProdDept)
    );
    const activeTicketMap = new Map(activeList.map((t) => [t.id, t]));
    const nextSnapshotMap = new Map<
      string,
      {
        lastMessageAtMs: number;
        messageCount: number;
        solveCount: number;
        unreadForEng: boolean;
        unreadForProd: boolean;
        status: Ticket['status'];
        lastSenderRole: Ticket['lastSenderRole'];
        validatedAtMs: number | null;
        affectedSections: EngSectionId[];
        sectionStatuses: Partial<Record<EngSectionId, SectionTaskStatus>>;
        sectionAssignedPics: Partial<Record<EngSectionId, string>>;
      }
    >();

    activeList.forEach((t) => {
      const sectionStatuses: Partial<Record<EngSectionId, SectionTaskStatus>> = {};
      const sectionAssignedPics: Partial<Record<EngSectionId, string>> = {};
      for (const sec of t.affectedSections || []) {
        const secState = t.sectionStates?.[sec];
        sectionStatuses[sec] = secState?.status || 'open';
        sectionAssignedPics[sec] = getSectionAssignedPicKey(secState);
      }
      nextSnapshotMap.set(t.id, {
        lastMessageAtMs: t.lastMessageAtMs,
        messageCount: t.messageCount,
        solveCount: t.solveCount,
        unreadForEng: t.unreadForEng,
        unreadForProd: t.unreadForProd,
        status: t.status,
        lastSenderRole: t.lastSenderRole,
        validatedAtMs: t.validatedAtMs,
        affectedSections: [...(t.affectedSections || [])],
        sectionStatuses,
        sectionAssignedPics,
      });
    });

    // Keep pending & visible bulletin items synced
    const isBulletinItemStillRelevant = (item: IdleBulletinItem) => {
      const t = activeTicketMap.get(item.ticketId);
      if (!t) return false;
      if (role === 'pic_eng') {
        const affected = t.affectedSections || [];
        return affected.some((sec) => {
          const secState = getTicketSectionState(t, sec);
          if (secState.status === 'close') return false;
          const assign = evaluateSectionPicAssignment(secState, loggedInPicUser);
          if (assign.isIgnoredForCurrentPic) return false;
          return assign.isAssignedToMe || watchedPicSections.includes(sec);
        });
      }
      if (role === 'engineering') {
        if (item.eventTag === 'Auto-Close PIC') {
          return t.status === 'solved';
        }
        return t.unreadForEng && t.lastSenderRole === 'produksi';
      }
      return t.unreadForProd && t.lastSenderRole === 'engineering';
    };

    if (pendingBulletinRef.current.length > 0) {
      pendingBulletinRef.current = pendingBulletinRef.current.filter(isBulletinItemStillRelevant);
    }
    setBulletinItems((prev) => {
      if (prev.length === 0) return prev;
      const filtered = prev.filter(isBulletinItemStillRelevant);
      return filtered.length === prev.length ? prev : filtered;
    });

    if (!inboxBaselineSeededRef.current) {
      prevInboxStateRef.current = nextSnapshotMap;
      inboxBaselineSeededRef.current = true;
      return;
    }

    const prevMap = prevInboxStateRef.current;
    const nowTs = Date.now();

    type AlertEvent = {
      key: string;
      ticket: Ticket;
      title: string;
      body: string;
      toastType: ToastType;
      sectionId?: EngSectionId;
      bulletin: IdleBulletinItem;
      urgent: boolean;
    };

    const detectedEvents: AlertEvent[] = [];

    for (const t of activeList) {
      const prev = prevMap.get(t.id);

      if (role === 'produksi') {
        const isFromEng =
          t.lastSenderRole === 'engineering' &&
          (t.unreadForProd || t.status === 'solved' || t.status === 'need_info');
        if (!isFromEng) continue;

        const changed =
          !prev ||
          t.messageCount > prev.messageCount ||
          t.solveCount > prev.solveCount ||
          t.lastMessageAtMs !== prev.lastMessageAtMs ||
          t.status !== prev.status ||
          (!prev.unreadForProd && t.unreadForProd);

        if (!changed) continue;

        const kindLabel =
          t.status === 'solved'
            ? 'Solusi Engineering'
            : t.status === 'need_info'
              ? 'Perlu Info Engineering'
              : 'Pesan Baru Engineering';
        const sender = t.lastSenderName || t.engPic || 'Engineering';
        const preview = (
          t.lastMessagePreview ||
          t.engSolution ||
          t.revisionNote ||
          'Ada pembaruan dari Engineering.'
        ).trim();

        detectedEvents.push({
          key: `prod:${t.id}:${t.messageCount}:${t.solveCount}:${t.lastMessageAtMs}:${t.status}`,
          ticket: t,
          title: `[${kindLabel}] ${t.assyNo} · ${t.cctNo}`,
          body: `${sender}: ${preview}`,
          toastType: t.status === 'need_info' ? 'warning' : 'success',
          urgent: t.priority === 'critical' || t.status === 'need_info',
          bulletin: {
            ticketId: t.id,
            senderName: sender,
            senderRole: 'engineering',
            snippet: preview,
            summaryTitle: summarizeComplaintTitle(t.rawText, t.tags[0]),
            priority: t.priority,
            status: t.status,
            assyNo: t.assyNo,
            cctNo: t.cctNo,
            arrivedAtMs: t.lastMessageAtMs || nowTs,
          },
        });
        continue;
      }

      if (role === 'engineering') {
        // Event A: New message / report / clarification from Customer
        const isCustMsg = t.lastSenderRole === 'produksi' && t.unreadForEng;
        const custChanged =
          !prev ||
          t.messageCount > prev.messageCount ||
          t.lastMessageAtMs !== prev.lastMessageAtMs ||
          t.status !== prev.status ||
          (!prev.unreadForEng && t.unreadForEng);

        if (isCustMsg && custChanged) {
          const primaryTag = t.tags[0] || FALLBACK_TAG;
          const criticalPrefix = t.priority === 'critical' ? 'KRITIS · ' : '';
          const sender = t.lastSenderName || t.prodPic || 'Customer';
          const preview = (t.lastMessagePreview || t.rawText || 'Laporan NG baru masuk.').trim();

          detectedEvents.push({
            key: `eng-cust:${t.id}:${t.messageCount}:${t.lastMessageAtMs}:${t.status}`,
            ticket: t,
            title: `[${criticalPrefix}Pesan Customer · ${primaryTag}] ${t.assyNo} · ${t.cctNo}`,
            body: `${sender} (${t.prodDept}): ${preview}`,
            toastType: t.priority === 'critical' ? 'warning' : 'success',
            urgent: t.priority === 'critical',
            bulletin: {
              ticketId: t.id,
              senderName: `${sender} (${t.prodDept})`,
              senderRole: 'produksi',
              snippet: preview,
              summaryTitle: summarizeComplaintTitle(t.rawText, t.tags[0]),
              priority: t.priority,
              status: t.status,
              assyNo: t.assyNo,
              cctNo: t.cctNo,
              arrivedAtMs: t.lastMessageAtMs || nowTs,
            },
          });
        }

        // Event B: Problem auto-closed by PIC ENG (all affected sections became Close -> status solved)
        const becameSolvedNow =
          Boolean(prev) &&
          t.status === 'solved' &&
          (prev!.status !== 'solved' || t.solveCount > prev!.solveCount);
        const allSectionsClosed =
          (t.affectedSections || []).length > 0 &&
          areAllAffectedSectionsClosed(t.affectedSections, t.sectionStates);
        const selfSolvedAt = localSelfSolvedTicketsRef.current.get(t.id) || 0;
        const wasLocalAdminAction = selfSolvedAt > 0 && nowTs - selfSolvedAt < 15_000;

        if (becameSolvedNow && allSectionsClosed && !wasLocalAdminAction) {
          const picLabel = t.engPic || t.lastSenderName || 'PIC ENG';
          const secCount = t.affectedSections.length;
          const summaryMsg = `Seluruh ${secCount} section telah Close oleh ${picLabel} — validasi otomatis terkirim ke Customer (${t.prodDept}).`;

          detectedEvents.push({
            key: `eng-autoclose:${t.id}:${t.solveCount}:${t.validatedAtMs || t.lastMessageAtMs}`,
            ticket: t,
            title: `[Auto-Close PIC ENG] ${t.assyNo} · ${t.cctNo}`,
            body: summaryMsg,
            toastType: 'success',
            urgent: true,
            bulletin: {
              ticketId: t.id,
              senderName: picLabel,
              senderRole: 'pic_eng',
              eventTag: 'Auto-Close PIC',
              snippet: summaryMsg,
              summaryTitle: summarizeComplaintTitle(t.rawText, t.tags[0]),
              priority: t.priority,
              status: 'solved',
              assyNo: t.assyNo,
              cctNo: t.cctNo,
              arrivedAtMs: t.validatedAtMs || t.lastMessageAtMs || nowTs,
            },
          });
        }
        continue;
      }

      if (role === 'pic_eng') {
        const affectedList = t.affectedSections || [];
        if (affectedList.length === 0) continue;

        for (const sec of affectedList) {
          const currSecState = getTicketSectionState(t, sec);
          const currSecStatus: SectionTaskStatus = currSecState.status;
          if (currSecStatus === 'close') continue;

          const assign = evaluateSectionPicAssignment(currSecState, loggedInPicUser);

          // Strict Rule: When a specific PIC is assigned, ONLY that PIC license receives notifications.
          // All other PIC licenses (and generic PIN logins) see the task as Ignored with ZERO alerts.
          if (assign.isIgnoredForCurrentPic) continue;

          // If no specific PIC is assigned, notify for any active/watched section of this user.
          if (!assign.hasSpecificPic && !watchedPicSections.includes(sec)) continue;

          const wasInSection = prev ? prev.affectedSections.includes(sec) : false;
          const prevSecStatus = prev?.sectionStatuses?.[sec];
          const prevAssignedKey = prev?.sectionAssignedPics?.[sec] || '';
          const currAssignedKey = getSectionAssignedPicKey(currSecState);

          const newlyAssignedToSection = !wasInSection;
          const reopenedInSection = wasInSection && prevSecStatus === 'close';
          const newlyTargetedToMe =
            assign.isAssignedToMe && prevAssignedKey !== currAssignedKey;

          if (!newlyAssignedToSection && !reopenedInSection && !newlyTargetedToMe) continue;

          const selfPicAt = localSelfPicUpdatesRef.current.get(`${t.id}:${sec}`) || 0;
          if (selfPicAt > 0 && nowTs - selfPicAt < 10_000) continue;

          const secLabel = ENG_SECTION_META[sec]?.label || sec;
          const prefix = assign.isAssignedToMe
            ? `Tugas Khusus Anda · ${secLabel}`
            : reopenedInSection
              ? `Job Dibuka Kembali · ${secLabel}`
              : `Job Baru · ${secLabel}`;
          const problemTitle = summarizeComplaintTitle(t.rawText, t.tags[0]);
          const targetInfo = assign.assignedPicName
            ? ` [Khusus: ${assign.assignedPicName}]`
            : '';
          const bodyText = `${t.prodDept} · ${problemTitle}${targetInfo} (dari ${
            t.affectedSectionsBy || 'Admin ENG'
          })`;

          detectedEvents.push({
            key: `pic:${sec}:${t.id}:${
              t.affectedSectionsUpdatedAtMs || t.lastMessageAtMs
            }:${currSecStatus}:${currAssignedKey}:${reopenedInSection ? 'reopen' : 'new'}`,
            ticket: t,
            title: `[${prefix}] ${t.assyNo} · ${t.cctNo}`,
            body: bodyText,
            toastType: t.priority === 'critical' ? 'warning' : 'success',
            sectionId: sec,
            urgent: t.priority === 'critical' || assign.isAssignedToMe,
            bulletin: {
              ticketId: t.id,
              senderName: t.affectedSectionsBy || 'Admin ENG',
              senderRole: 'engineering',
              eventTag: assign.isAssignedToMe ? 'Tugas Anda' : 'Job Baru',
              snippet: bodyText,
              summaryTitle: `${secLabel} · ${problemTitle}`,
              priority: t.priority,
              status: t.status,
              assyNo: t.assyNo,
              cctNo: t.cctNo,
              arrivedAtMs: t.affectedSectionsUpdatedAtMs || nowTs,
            },
          });
        }
      }
    }

    prevInboxStateRef.current = nextSnapshotMap;

    if (detectedEvents.length === 0) return;

    const unsentEvents = detectedEvents.filter((evt) => {
      if (notifiedMessageKeysRef.current.has(evt.key)) return false;
      notifiedMessageKeysRef.current.add(evt.key);
      return true;
    });

    if (unsentEvents.length === 0) return;

    // Surface incoming alerts on Idle Mading card when screen was hidden / unfocused / idle
    const currentlyHiddenOrIdle =
      isAwayRef.current ||
      isIdleRef.current ||
      (typeof document !== 'undefined' &&
        (document.visibilityState !== 'visible' || !document.hasFocus()));
    const withinReturnCatchup =
      Date.now() - lastReturnedAtMsRef.current < RETURN_CATCHUP_WINDOW_MS;

    if (currentlyHiddenOrIdle || withinReturnCatchup) {
      const incomingBulletins = unsentEvents.map((e) => e.bulletin);
      if (currentlyHiddenOrIdle) {
        pendingBulletinRef.current = mergeBulletinItems(
          pendingBulletinRef.current,
          incomingBulletins
        );
      } else {
        setBulletinItems((prev) => mergeBulletinItems(prev, incomingBulletins));
      }
    }

    const openTarget = (evt: AlertEvent) => {
      if (role === 'pic_eng') {
        const assigned = getPicUserSections(loggedInPicUser);
        if (assigned.length === 1) {
          setSelectedPicSection(assigned[0]);
        } else if (evt.sectionId && (assigned.length === 0 || assigned.includes(evt.sectionId))) {
          setSelectedPicSection(evt.sectionId);
        }
        setActivePicTaskTicketId(evt.ticket.id);
        return;
      }
      setActiveView((prev) => (prev === 'grid' || prev === 'monitoring' ? prev : 'mail'));
      setActiveFolder(evt.bulletin.eventTag === 'Auto-Close PIC' ? 'outbox' : 'inbox');
      setComposeOpen(false);
      setActiveDraft(null);
      setActiveThreadId(evt.ticket.id);
    };

    // Play chime whenever notifications are enabled
    if (desktopNotifEnabled) {
      playInboxChime();
    }

    const livePermission = getDesktopNotificationPermission();
    if (livePermission !== notificationPermission) {
      setNotificationPermission(livePermission);
    }

    const individualItems = unsentEvents.slice(0, 5);
    const overflowCount = unsentEvents.length - individualItems.length;

    individualItems.forEach((evt) => {
      // ALWAYS show high-visibility in-app toast so notification is 100% guaranteed visible
      showToast(`${evt.title} — ${evt.body.slice(0, 110)}`, evt.toastType, {
        actionLabel: 'Buka',
        durationMs: 8500,
        onAction: () => openTarget(evt),
      });

      // Also dispatch OS Desktop Notification whenever permitted & enabled
      if (desktopNotifEnabled && livePermission === 'granted') {
        void sendDesktopNotification({
          title: evt.title,
          body: evt.body,
          tag: `endoc-${evt.key}`,
          ticketId: evt.ticket.id,
          sectionId: evt.sectionId,
          requireInteraction: currentlyHiddenOrIdle || evt.urgent,
          onClick: () => openTarget(evt),
        });
      }
    });

    if (overflowCount > 0 && desktopNotifEnabled && livePermission === 'granted') {
      void sendDesktopNotification({
        title: `RESOLVE · +${overflowCount} Notifikasi Baru Lainnya`,
        body:
          role === 'pic_eng' && watchedPicSections.length > 0
            ? `Ada ${unsentEvents.length} job baru masuk ke section ${watchedPicSections
                .map((s) => ENG_SECTION_META[s].label)
                .join(', ')}.`
            : `Ada ${unsentEvents.length} pembaruan baru di portal ${getRoleDisplayLabel(role)}.`,
        tag: `resolve-${role}-overflow-${Date.now()}`,
        requireInteraction: true,
      });
    }
  }, [
    tickets,
    ticketsLoaded,
    workspaceId,
    sessionCode,
    role,
    activeProdDept,
    watchedPicSections,
    loggedInPicUser,
    desktopNotifEnabled,
    notificationPermission,
    showToast,
  ]);

  // Lazy photo loader with deduplication and missing-photo sentinel caching
  const ensurePhotoLoaded = useCallback(
    (photoId: string) => {
      if (!workspaceId || !photoId) return;
      if (photoId in photoCacheRef.current || photoRequestsInFlight.current.has(photoId)) return;

      photoRequestsInFlight.current.add(photoId);
      fetchTicketPhoto(workspaceId, photoId)
        .then((dataUrl) => {
          setPhotoCache((prev) => {
            if (photoId in prev && prev[photoId] === (dataUrl || '')) return prev;
            return { ...prev, [photoId]: dataUrl || '' };
          });
        })
        .catch(() => {
          setPhotoCache((prev) => (photoId in prev ? prev : { ...prev, [photoId]: '' }));
        })
        .finally(() => {
          photoRequestsInFlight.current.delete(photoId);
        });
    },
    [workspaceId]
  );

  // Quick Demo Role Switcher (Alt + X): cycles Customer PP -> HA -> VCFP -> Admin ENG -> PIC ENG
  const handleQuickSwitchRoleDemo = useCallback(() => {
    if (!session || !workspace) {
      const targetCode =
        role === 'produksi'
          ? DEFAULT_ENG_CODE
          : role === 'engineering'
            ? DEFAULT_PIC_ENG_CODE
            : role === 'pic_eng'
              ? DEFAULT_MANAGER_CODE
              : DEFAULT_PROD_PP_CODE;
      const clientId = getOrCreateClientId();
      authenticateWithCredentialCode(targetCode, '', clientId)
        .then((result) => {
          if (!result) return;
          const rememberedPic = resolveRememberedPic(
            loadLastPicMap(),
            result.workspace.id,
            result.session.role,
            result.session.prodDept
          );
          const hydratedSession: CredentialSession = {
            ...result.session,
            savedPic: result.session.savedPic || rememberedPic,
            displayName: result.session.savedPic || rememberedPic || result.session.displayName,
          };
          setSession(hydratedSession);
          setWorkspace(result.workspace);
          saveStoredSession(hydratedSession);
          setActiveView(result.session.role === 'manager' ? 'monitoring' : 'mail');
          setActiveFolder('inbox');
          setActiveThreadId(null);
          setComposeOpen(false);
          setEngValidationModalOpen(false);
          navigateTo(getPortalPath(result.session.role), true);
          const demoLabel =
            result.session.role === 'produksi' && result.session.prodDept
              ? `Customer Dept ${result.session.prodDept}`
              : getRoleDisplayLabel(result.session.role);
          showToast(`Mode Demo (Alt+X): Beralih ke Portal ${demoLabel}.`, 'success');
        })
        .catch(() => {
          // ignore
        });
      return;
    }

    const isDefaultWs = workspace.id === DEFAULT_WORKSPACE_ID;
    const demoSequence: Array<{ role: Role; prodDept?: ProdDept; code: string; label: string }> = [
      {
        role: 'produksi',
        prodDept: 'PP',
        code: workspace.prodCodePP || (isDefaultWs ? DEFAULT_PROD_PP_CODE : workspace.prodCode),
        label: 'Customer Dept PP',
      },
      {
        role: 'produksi',
        prodDept: 'HA',
        code: workspace.prodCodeHA || (isDefaultWs ? DEFAULT_PROD_HA_CODE : workspace.prodCode),
        label: 'Customer Dept HA',
      },
      {
        role: 'produksi',
        prodDept: 'VCFP',
        code: workspace.prodCodeVCFP || (isDefaultWs ? DEFAULT_PROD_VCFP_CODE : workspace.prodCode),
        label: 'Customer Dept VCFP',
      },
      {
        role: 'produksi',
        prodDept: 'Proto',
        code: workspace.prodCodeProto || (isDefaultWs ? DEFAULT_PROD_PROTO_CODE : workspace.prodCode),
        label: 'Customer Dept Proto',
      },
      {
        role: 'produksi',
        prodDept: 'HE-DOM',
        code: workspace.prodCodeHEDOM || (isDefaultWs ? DEFAULT_PROD_HEDOM_CODE : workspace.prodCode),
        label: 'Customer Dept HE-DOM',
      },
      {
        role: 'engineering',
        code: workspace.engCode || DEFAULT_ENG_CODE,
        label: 'Admin ENG',
      },
      {
        role: 'pic_eng',
        code: workspace.picEngCode || DEFAULT_PIC_ENG_CODE,
        label: 'PIC ENG',
      },
      {
        role: 'manager',
        code: workspace.managerCode || DEFAULT_MANAGER_CODE,
        label: 'Manager (Read-Only)',
      },
    ];

    const currentIdx = demoSequence.findIndex(
      (step) =>
        step.role === session.role &&
        (step.role !== 'produksi' || step.prodDept === (session.prodDept || 'HA'))
    );
    const nextStep = demoSequence[(currentIdx + 1) % demoSequence.length];

    if (
      isDefaultWs &&
      (!workspace.picEngCode ||
        !workspace.managerCode ||
        !workspace.prodCodePP ||
        !workspace.prodCodeHA ||
        !workspace.prodCodeVCFP ||
        !workspace.prodCodeProto ||
        !workspace.prodCodeHEDOM)
    ) {
      void ensureDefaultWorkspaceExists()
        .then(() => {
          setWorkspace((prev) =>
            prev && prev.id === DEFAULT_WORKSPACE_ID
              ? {
                  ...prev,
                  picEngCode: prev.picEngCode || DEFAULT_PIC_ENG_CODE,
                  managerCode: prev.managerCode || DEFAULT_MANAGER_CODE,
                  prodCodePP: prev.prodCodePP || DEFAULT_PROD_PP_CODE,
                  prodCodeHA: prev.prodCodeHA || DEFAULT_PROD_HA_CODE,
                  prodCodeVCFP: prev.prodCodeVCFP || DEFAULT_PROD_VCFP_CODE,
                  prodCodeProto: prev.prodCodeProto || DEFAULT_PROD_PROTO_CODE,
                  prodCodeHEDOM: prev.prodCodeHEDOM || DEFAULT_PROD_HEDOM_CODE,
                }
              : prev
          );
        })
        .catch(() => {
          // retry on next interaction
        });
    }

    const rememberedNextPic = resolveRememberedPic(
      lastPicMap,
      workspace.id,
      nextStep.role,
      nextStep.prodDept
    );
    const switchedSession: CredentialSession = {
      ...session,
      role: nextStep.role,
      code: nextStep.code,
      loginCode: nextStep.code,
      displayName:
        rememberedNextPic ||
        (nextStep.prodDept
          ? `Customer ${nextStep.prodDept}`
          : getRoleDisplayLabel(nextStep.role)),
      savedPic: rememberedNextPic,
      prodDept: nextStep.prodDept,
      picUserId: undefined,
      picUserCode: undefined,
    };

    readReceiptInFlight.current.clear();
    inboxBaselineSeededRef.current = false;
    pendingBulletinRef.current = [];
    setBulletinItems([]);
    setProdDeptFilter('all');
    setDocTypeFilter('all');
    setSession(switchedSession);
    saveStoredSession(switchedSession);
    setActiveView(nextStep.role === 'manager' ? 'monitoring' : 'mail');
    setActiveFolder('inbox');
    setActiveThreadId(null);
    setOpenedUnreadAnchorId(null);
    setComposeOpen(false);
    setActiveDraft(null);
    setEngValidationModalOpen(false);
    navigateTo(getPortalPath(nextStep.role), true);
    showToast(`Mode Demo (Alt+X): Beralih ke Portal ${nextStep.label}.`, 'success');
  }, [session, workspace, role, lastPicMap, navigateTo, showToast]);

  const handleRequestClearSampleData = useCallback(() => {
    if (!session || !workspace || role === 'manager') return;
    const sampleTargets = tickets.filter((t) => isSampleTicket(t));
    if (sampleTargets.length === 0) {
      showToast('Tidak ada data contoh di ruang kerja ini.', 'warning');
      return;
    }
    setDeleteConfirmRequest({
      kind: 'clear_sample',
      count: sampleTargets.length,
      ticketIds: sampleTargets.map((t) => t.id),
    });
  }, [session, workspace, tickets, showToast]);

  // Global keyboard shortcuts: Alt+X (Demo Role Switch), Alt+Q (Report NG), Alt+Delete (Hapus Data Contoh), Ctrl+K (Global Search), /, N, Esc, ?
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.altKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        (e.key.toLowerCase() === 'x' || e.code === 'KeyX')
      ) {
        e.preventDefault();
        handleQuickSwitchRoleDemo();
        return;
      }

      if (
        e.altKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        (e.key.toLowerCase() === 'q' || e.code === 'KeyQ')
      ) {
        if (session && workspace && role === 'produksi' && activeProdDept) {
          e.preventDefault();
          setGlobalSearchOpen(false);
          setShortcutsModalOpen(false);
          setWorkspaceModalOpen(false);
          setDeleteConfirmRequest(null);
          setActiveView('mail');
          setActiveDraft(null);
          setComposeDocType('ng');
          setComposeOpen(true);
        }
        return;
      }

      if (!session || !workspace) return;

      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (
        e.altKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        (e.key === 'Delete' || e.code === 'Delete' || (e.key === 'Backspace' && !isEditable))
      ) {
        e.preventDefault();
        handleRequestClearSampleData();
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (role === 'pic_eng' || role === 'manager') return;
        e.preventDefault();
        setGlobalSearchInitialQuery('');
        setGlobalSearchOpen((prev) => !prev);
        return;
      }

      if (e.key === 'Escape') {
        if (document.querySelector('[data-lightbox-open="true"], [data-ender-open="true"], [data-pic-pdf-open="true"]')) {
          return;
        }
        if (lightbox) {
          setLightbox(null);
          return;
        }
        if (globalSearchOpen) {
          setGlobalSearchOpen(false);
          return;
        }
        if (engValidationModalOpen) {
          setEngValidationModalOpen(false);
          return;
        }
        if (deleteConfirmRequest) {
          setDeleteConfirmRequest(null);
          return;
        }
        if (shortcutsModalOpen) {
          setShortcutsModalOpen(false);
          return;
        }
        if (workspaceModalOpen) {
          setWorkspaceModalOpen(false);
          return;
        }
        if (composeOpen) {
          if (composePanelRef.current) {
            composePanelRef.current.requestClose(() => {
              setComposeOpen(false);
              setActiveDraft(null);
            });
          } else {
            setComposeOpen(false);
            setActiveDraft(null);
          }
          return;
        }
        if (isThreadVisible && activeThreadId) {
          setActiveThreadId(null);
          return;
        }
        return;
      }

      if (isEditable || e.metaKey || e.ctrlKey || e.altKey) return;

      const anyOverlayOpen = Boolean(
        lightbox ||
          globalSearchOpen ||
          engValidationModalOpen ||
          deleteConfirmRequest ||
          shortcutsModalOpen ||
          workspaceModalOpen
      );

      if (e.key === '/' && !anyOverlayOpen && role !== 'pic_eng' && role !== 'manager') {
        e.preventDefault();
        if (
          activeView === 'dashboard' ||
          activeView === 'grid' ||
          activeView === 'monitoring' ||
          activeView === 'pic_users'
        ) {
          setGlobalSearchInitialQuery('');
          setGlobalSearchOpen(true);
        } else {
          globalSearchRef.current?.focus();
        }
        return;
      }

      if (
        (e.key === 'n' || e.key === 'N') &&
        role === 'produksi' &&
        activeProdDept &&
        !anyOverlayOpen
      ) {
        e.preventDefault();
        setActiveDraft(null);
        setComposeDocType('ng');
        setComposeOpen(true);
        return;
      }

      if (e.key === '?') {
        e.preventDefault();
        setShortcutsModalOpen((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    handleQuickSwitchRoleDemo,
    handleRequestClearSampleData,
    session,
    workspace,
    role,
    activeProdDept,
    activeView,
    lightbox,
    globalSearchOpen,
    engValidationModalOpen,
    deleteConfirmRequest,
    shortcutsModalOpen,
    workspaceModalOpen,
    composeOpen,
    activeThreadId,
  ]);

  const allNonDeletedTickets = useMemo(() => tickets.filter((t) => !t.isDeleted), [tickets]);

  const deptCounts = useMemo<Record<ProdDept, number>>(() => {
    const counts: Record<ProdDept, number> = {
      PP: 0,
      HA: 0,
      VCFP: 0,
      Proto: 0,
      'HE-DOM': 0,
    };
    const isScopedByDocType =
      (role === 'engineering' || role === 'manager') && docTypeFilter !== 'all';
    allNonDeletedTickets.forEach((t) => {
      if (isScopedByDocType && getTicketDocType(t) !== docTypeFilter) return;
      if (isValidProdDept(t.prodDept)) {
        counts[t.prodDept] += 1;
      }
    });
    return counts;
  }, [allNonDeletedTickets, role, docTypeFilter]);

  const deptScopedTickets = useMemo(() => {
    if (role === 'produksi') {
      return allNonDeletedTickets.filter((t) => t.prodDept === activeProdDept);
    }
    if (role === 'engineering' || role === 'manager') {
      if (prodDeptFilter === 'all') return allNonDeletedTickets;
      return allNonDeletedTickets.filter((t) => t.prodDept === prodDeptFilter);
    }
    return allNonDeletedTickets;
  }, [allNonDeletedTickets, role, activeProdDept, prodDeptFilter]);

  const docTypeCounts = useMemo(() => {
    let ng = 0;
    let fulfillment = 0;
    deptScopedTickets.forEach((t) => {
      if (getTicketDocType(t) === 'fulfillment') fulfillment += 1;
      else ng += 1;
    });
    return {
      all: deptScopedTickets.length,
      ng,
      fulfillment,
    };
  }, [deptScopedTickets]);

  const activeTickets = useMemo(() => {
    if ((role === 'engineering' || role === 'manager') && docTypeFilter !== 'all') {
      return deptScopedTickets.filter((t) => getTicketDocType(t) === docTypeFilter);
    }
    return deptScopedTickets;
  }, [deptScopedTickets, role, docTypeFilter]);

  const trashTickets = useMemo(
    () =>
      tickets
        .filter((t) => {
          if (!t.isDeleted) return false;
          if (role === 'produksi') {
            return Boolean(activeProdDept && t.prodDept === activeProdDept);
          }
          if (role === 'engineering' || role === 'manager') {
            if (prodDeptFilter !== 'all' && t.prodDept !== prodDeptFilter) return false;
            if (docTypeFilter !== 'all' && getTicketDocType(t) !== docTypeFilter) return false;
          }
          return true;
        })
        .sort(
          (a, b) =>
            (b.deletedAtMs || b.lastMessageAtMs || b.reportedAtMs) -
            (a.deletedAtMs || a.lastMessageAtMs || a.reportedAtMs)
        ),
    [tickets, role, activeProdDept, prodDeptFilter, docTypeFilter]
  );

  const scopedDrafts = useMemo(() => {
    if (role !== 'produksi') return drafts;
    if (!activeProdDept) return [];
    return drafts.filter((d) => (d.prodDept || 'HA') === activeProdDept);
  }, [drafts, role, activeProdDept]);

  // Derived autocomplete histories (strictly isolated per Dept in Produksi)
  const { assyHistory, cctHistory, wpHistory, prodPicHistory, engPicHistory } = useMemo(() => {
    const assySet = new Set<string>();
    const cctSet = new Set<string>();
    const wpSet = new Set<string>();
    const prodSet = new Set<string>();
    const engSet = new Set<string>();

    const sourceList = role === 'produksi' ? activeTickets : tickets;
    const sortedByRecent = [...sourceList].sort((a, b) => b.reportedAtMs - a.reportedAtMs);
    for (const t of sortedByRecent) {
      if (t.assyNo) assySet.add(t.assyNo);
      if (t.cctNo) cctSet.add(t.cctNo);
      if (t.wpNo) wpSet.add(t.wpNo);
      if (t.prodPic) prodSet.add(t.prodPic);
      if (t.engPic) engSet.add(t.engPic);
    }

    return {
      assyHistory: Array.from(assySet),
      cctHistory: Array.from(cctSet),
      wpHistory: Array.from(wpSet),
      prodPicHistory: Array.from(prodSet),
      engPicHistory: Array.from(engSet),
    };
  }, [role, activeTickets, tickets]);

  // Email-style Inbox & Outbox folder lists per role (unsolved messages ALWAYS pinned to top)
  const inboxTickets = useMemo(() => {
    if (role === 'produksi') {
      return activeTickets
        .filter(
          (t) =>
            t.lastSenderRole === 'engineering' || t.status === 'need_info' || t.status === 'solved'
        )
        .sort((a, b) => {
          const aSolved = a.status === 'solved' ? 1 : 0;
          const bSolved = b.status === 'solved' ? 1 : 0;
          if (aSolved !== bSolved) return aSolved - bSolved;
          const aUnreadSlot = a.unreadForProd || a.id === openedUnreadAnchorId;
          const bUnreadSlot = b.unreadForProd || b.id === openedUnreadAnchorId;
          if (aUnreadSlot !== bUnreadSlot) return aUnreadSlot ? -1 : 1;
          if (aSolved === 0 && bSolved === 0) {
            const pDiff = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
            if (pDiff !== 0) return pDiff;
          }
          return b.lastMessageAtMs - a.lastMessageAtMs;
        });
    }

    return activeTickets
      .filter((t) => t.status === 'pending' || t.lastSenderRole === 'produksi')
      .sort((a, b) => {
        const aSolved = a.status === 'solved' ? 1 : 0;
        const bSolved = b.status === 'solved' ? 1 : 0;
        if (aSolved !== bSolved) return aSolved - bSolved;
        const aUnreadSlot = a.unreadForEng || a.id === openedUnreadAnchorId;
        const bUnreadSlot = b.unreadForEng || b.id === openedUnreadAnchorId;
        if (aUnreadSlot !== bUnreadSlot) return aUnreadSlot ? -1 : 1;
        if (aSolved === 0 && bSolved === 0) {
          const pDiff = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
          if (pDiff !== 0) return pDiff;
        }
        return b.lastMessageAtMs - a.lastMessageAtMs;
      });
  }, [activeTickets, role, openedUnreadAnchorId]);

  const outboxTickets = useMemo(() => {
    if (role === 'produksi') {
      return [...activeTickets].sort((a, b) => {
        const aSolved = a.status === 'solved' ? 1 : 0;
        const bSolved = b.status === 'solved' ? 1 : 0;
        if (aSolved !== bSolved) return aSolved - bSolved;
        if (aSolved === 0 && bSolved === 0) {
          const pDiff = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
          if (pDiff !== 0) return pDiff;
        }
        return b.lastMessageAtMs - a.lastMessageAtMs;
      });
    }

    return activeTickets
      .filter(
        (t) =>
          t.status === 'need_info' || t.status === 'solved' || t.lastSenderRole === 'engineering'
      )
      .sort((a, b) => {
        const aSolved = a.status === 'solved' ? 1 : 0;
        const bSolved = b.status === 'solved' ? 1 : 0;
        if (aSolved !== bSolved) return aSolved - bSolved;
        if (aSolved === 0 && bSolved === 0) {
          const pDiff = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
          if (pDiff !== 0) return pDiff;
        }
        return b.lastMessageAtMs - a.lastMessageAtMs;
      });
  }, [activeTickets, role]);

  const inboxUnreadCount = useMemo(() => {
    return inboxTickets.filter((t) => (role === 'produksi' ? t.unreadForProd : t.unreadForEng))
      .length;
  }, [inboxTickets, role]);

  // Dynamic browser tab title with live unread inbox count
  useEffect(() => {
    if (!session || !workspace) {
      document.title = 'RESOLVE — Report & Engineering Solution Verification';
      return;
    }
    if (role === 'pic_eng') {
      if (watchedPicSections.length > 0) {
        const openSecCount = activeTickets.filter((t) =>
          (t.affectedSections || []).some((sec) => {
            if (!watchedPicSections.includes(sec)) return false;
            const secState = getTicketSectionState(t, sec);
            if (secState.status === 'close') return false;
            return !evaluateSectionPicAssignment(secState, loggedInPicUser).isIgnoredForCurrentPic;
          })
        ).length;
        const secLabel =
          watchedPicSections.length === 1
            ? ENG_SECTION_META[watchedPicSections[0]]?.label || watchedPicSections[0]
            : watchedPicSections
                .map((s) => ENG_SECTION_META[s]?.shortTag || s)
                .join(' + ');
        document.title =
          openSecCount > 0
            ? `(${openSecCount}) ${secLabel} · RESOLVE · PIC ENG`
            : `${secLabel} · RESOLVE · PIC ENG`;
        return;
      }
      document.title = loggedInPicUser
        ? `RESOLVE · PIC ENG · ${loggedInPicUser.name}`
        : 'RESOLVE — Report & Engineering Solution Verification · Portal PIC ENG';
      return;
    }
    if (role === 'manager') {
      document.title = 'RESOLVE · Manager (Read-Only)';
      return;
    }
    const roleLabel =
      role === 'produksi'
        ? `Customer ${activeProdDept}`
        : getRoleDisplayLabel(role);
    document.title =
      inboxUnreadCount > 0
        ? `(${inboxUnreadCount}) Kotak Masuk · RESOLVE · ${roleLabel}`
        : `RESOLVE — Report & Engineering Solution Verification · Portal ${roleLabel}`;
  }, [session, workspace, role, activeProdDept, loggedInPicUser, inboxUnreadCount, watchedPicSections, activeTickets]);

  const handleToggleDesktopNotification = useCallback(async () => {
    unlockInboxAudio();
    const currentPerm = getDesktopNotificationPermission();
    setNotificationPermission(currentPerm);

    if (currentPerm === 'unsupported') {
      showToast('Browser ini tidak mendukung notifikasi desktop.', 'warning');
      return;
    }

    if (currentPerm === 'denied') {
      showToast(
        'Izin notifikasi desktop diblokir browser. Aktifkan izin Notifikasi pada pengaturan situs browser Anda.',
        'warning'
      );
      return;
    }

    if (currentPerm === 'default') {
      const nextPerm = await requestDesktopNotificationPermission();
      setNotificationPermission(nextPerm);
      if (nextPerm === 'granted') {
        setDesktopNotifEnabled(true);
        saveDesktopNotificationEnabled(true);
        playInboxChime();
        const picBody =
          watchedPicSections.length > 0
            ? `Anda akan menerima notifikasi setiap ada job baru masuk ke section ${watchedPicSections
                .map((s) => ENG_SECTION_META[s].label)
                .join(', ')}.`
            : 'Pilih section Anda untuk menerima notifikasi setiap ada job baru masuk ke section tersebut.';
        sendDesktopNotification({
          title: `Notifikasi Desktop RESOLVE (${getRoleDisplayLabel(role)}) Aktif`,
          body:
            role === 'engineering'
              ? 'Anda akan menerima notifikasi setiap ada pesan baru dari Customer atau problem yang auto-close oleh PIC ENG.'
              : role === 'pic_eng'
                ? picBody
                : 'Anda akan menerima notifikasi setiap ada solusi atau balasan baru dari Engineering.',
          tag: `ngflow-enabled-${role}`,
        });
        showToast('Notifikasi desktop berhasil diaktifkan.', 'success');
      } else if (nextPerm === 'denied') {
        showToast(
          'Izin notifikasi desktop ditolak. Anda bisa mengaktifkannya nanti lewat pengaturan browser.',
          'warning'
        );
      }
      return;
    }

    const nextEnabled = !desktopNotifEnabled;
    setDesktopNotifEnabled(nextEnabled);
    saveDesktopNotificationEnabled(nextEnabled);
    showToast(
      nextEnabled ? 'Notifikasi desktop diaktifkan.' : 'Notifikasi desktop dinonaktifkan.',
      nextEnabled ? 'success' : 'warning'
    );
  }, [desktopNotifEnabled, role, watchedPicSections, showToast]);

  const criticalInboxCount = useMemo(
    () => inboxTickets.filter((t) => t.status !== 'solved' && t.priority === 'critical').length,
    [inboxTickets]
  );

  // Dynamic tag filter list based strictly on tags present in current active folder
  const availableFolderTags = useMemo(() => {
    const sourceList =
      activeFolder === 'outbox'
        ? outboxTickets
        : activeFolder === 'trash'
          ? trashTickets
          : inboxTickets;
    const countMap = new Map<string, number>();
    sourceList.forEach((t) => {
      const list = t.tags.length > 0 ? t.tags : [FALLBACK_TAG];
      list.forEach((tag) => {
        countMap.set(tag, (countMap.get(tag) || 0) + 1);
      });
    });

    return Array.from(countMap.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  }, [activeFolder, inboxTickets, outboxTickets, trashTickets]);

  const effectiveTagFilter = useMemo(() => {
    if (selectedTagFilter === 'ALL') return 'ALL';
    return availableFolderTags.some((item) => item.tag === selectedTagFilter)
      ? selectedTagFilter
      : 'ALL';
  }, [selectedTagFilter, availableFolderTags]);

  const filterMailList = useCallback(
    (list: Ticket[]) =>
      list.filter((t) => {
        if (effectiveTagFilter !== 'ALL') {
          const ticketTags = t.tags.length > 0 ? t.tags : [FALLBACK_TAG];
          if (!ticketTags.includes(effectiveTagFilter)) return false;
        }
        if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
        if (queueStatusFilter !== 'all' && t.status !== queueStatusFilter) return false;
        if (!matchesDateRange(t.lastMessageAtMs || t.reportedAtMs, dateRangeFilter, nowMs)) {
          return false;
        }
        return matchesSmartQuery(t, globalWorkspaceQuery);
      }),
    [
      effectiveTagFilter,
      priorityFilter,
      queueStatusFilter,
      dateRangeFilter,
      nowMs,
      globalWorkspaceQuery,
    ]
  );

  const filteredInboxTickets = useMemo(
    () => filterMailList(inboxTickets),
    [inboxTickets, filterMailList]
  );

  const filteredOutboxTickets = useMemo(
    () => filterMailList(outboxTickets),
    [outboxTickets, filterMailList]
  );

  const filteredTrashTickets = useMemo(
    () => filterMailList(trashTickets),
    [trashTickets, filterMailList]
  );

  // View & Folder Navigation Handlers
  const handleChangeView = useCallback(
    (view: ActiveView) => {
      if (role === 'manager') {
        setActiveView(view === 'dashboard' ? 'dashboard' : 'monitoring');
        setComposeOpen(false);
        return;
      }
      if (role === 'produksi' && (view === 'dashboard' || view === 'pic_users')) {
        setActiveView('mail');
        return;
      }
      setActiveView(view);
      if (view === 'dashboard' || view === 'monitoring' || view === 'pic_users') {
        setComposeOpen(false);
      }
    },
    [role]
  );

  const handleChangeFolder = useCallback((folder: MailFolder) => {
    setActiveFolder(folder);
    setSelectedTagFilter('ALL');
    setOpenedUnreadAnchorId(null);
    if (folder !== 'drafts') {
      setComposeOpen(false);
      setActiveDraft(null);
    }
  }, []);

  const handleOpenGlobalSearch = useCallback((initialQuery = '') => {
    setGlobalSearchInitialQuery(initialQuery);
    setGlobalSearchOpen(true);
  }, []);

  const handleOpenTicket = useCallback(
    (ticketId: string) => {
      const target = tickets.find((t) => t.id === ticketId);
      if (target) {
        if (role === 'produksi' && activeProdDept && target.prodDept !== activeProdDept) {
          return;
        }
        if (role === 'engineering' && prodDeptFilter !== 'all' && target.prodDept !== prodDeptFilter) {
          setProdDeptFilter('all');
        }
        if (
          role === 'engineering' &&
          docTypeFilter !== 'all' &&
          getTicketDocType(target) !== docTypeFilter
        ) {
          setDocTypeFilter('all');
        }
        const isUnread = role === 'engineering' ? target.unreadForEng : target.unreadForProd;
        setOpenedUnreadAnchorId(isUnread ? ticketId : null);
        if (target.isDeleted) {
          setActiveFolder('trash');
        } else if (role === 'produksi') {
          const isInProdInbox =
            target.lastSenderRole === 'engineering' ||
            target.status === 'need_info' ||
            target.status === 'solved';
          setActiveFolder(isInProdInbox ? 'inbox' : 'outbox');
        } else {
          const isInEngInbox =
            target.status === 'pending' || target.lastSenderRole === 'produksi';
          setActiveFolder(isInEngInbox ? 'inbox' : 'outbox');
        }
      } else {
        setOpenedUnreadAnchorId(null);
      }
      setActiveView((prev) => (prev === 'grid' ? 'grid' : 'mail'));
      setComposeOpen(false);
      setActiveDraft(null);
      setActiveThreadId(ticketId);
    },
    [tickets, role, activeProdDept, prodDeptFilter, docTypeFilter]
  );

  const handleStartCompose = useCallback(
    (draft: DraftItem | null = null, docType: DocType = 'ng') => {
      if (draft) {
        setActiveView('mail');
      }
      setActiveDraft(draft);
      setComposeDocType(draft?.docType === 'fulfillment' ? 'fulfillment' : docType);
      setComposeOpen(true);
    },
    []
  );

  const handleCancelCompose = useCallback(() => {
    setComposeOpen(false);
    setComposeDocType('ng');
    setActiveDraft(null);
  }, []);

  // Draft Persistence Handlers (Produksi)
  const handleSaveDraft = useCallback(
    (
      payload: {
        id?: string;
        docType?: DocType;
        assyNo: string;
        cctNo: string;
        wpNo: string;
        priority: TicketPriority;
        prodPic: string;
        rawText: string;
        tags: string[];
        prodPhotoDataUrl: string | null;
        prodPhotoDataUrls?: string[];
      },
      options?: { openDraftsFolder?: boolean }
    ) => {
      if (!workspaceId) return;
      const openDraftsFolder = options?.openDraftsFolder ?? true;
      const now = Date.now();
      const draftId = payload.id || generateEntityId('DRF');
      const photoList =
        payload.prodPhotoDataUrls && payload.prodPhotoDataUrls.length > 0
          ? payload.prodPhotoDataUrls.slice(0, 6)
          : payload.prodPhotoDataUrl
            ? [payload.prodPhotoDataUrl]
            : [];
      const nextDraft: DraftItem = {
        id: draftId,
        workspaceId,
        docType: payload.docType === 'fulfillment' ? 'fulfillment' : 'ng',
        prodDept: activeProdDept || 'HA',
        assyNo: payload.assyNo,
        cctNo: payload.cctNo,
        wpNo: payload.wpNo,
        priority: payload.priority,
        prodPic: payload.prodPic,
        rawText: payload.rawText,
        tags: payload.tags,
        prodPhotoDataUrl: photoList[0] || null,
        prodPhotoDataUrls: photoList,
        updatedAtMs: now,
      };

      if (payload.prodPic.trim()) {
        rememberSessionPic(payload.prodPic);
      }
      setDrafts((prev) => {
        const filtered = prev.filter((d) => d.id !== draftId);
        const updated = [nextDraft, ...filtered];
        saveWorkspaceDrafts(workspaceId, updated);
        return updated;
      });
      if (openDraftsFolder) {
        setActiveDraft(nextDraft);
        setActiveFolder('drafts');
      }
      showToast('Pesan disimpan ke menu Draf.', 'success');
    },
    [workspaceId, activeProdDept, rememberSessionPic, showToast]
  );

  const handleRequestDeleteDraft = useCallback(
    (draftId: string) => {
      const target = drafts.find((d) => d.id === draftId);
      if (!target) return;
      setDeleteConfirmRequest({ kind: 'draft', draft: target });
    },
    [drafts]
  );

  const executeDeleteDraft = useCallback(
    (draftId: string) => {
      if (!workspaceId) return;
      setDrafts((prev) => {
        const updated = prev.filter((d) => d.id !== draftId);
        saveWorkspaceDrafts(workspaceId, updated);
        return updated;
      });
      if (activeDraft?.id === draftId) {
        setActiveDraft(null);
        setComposeOpen(false);
      }
      showToast('Draf dihapus.', 'warning');
    },
    [workspaceId, activeDraft, showToast]
  );

  // Auth & Workspace Handlers
  const handleLoginWithCode = async (code: string) => {
    setAuthBusy(true);
    setAuthError(null);
    setSyncError(null);
    try {
      const clientId = getOrCreateClientId();
      const result = await authenticateWithCredentialCode(code, '', clientId);
      if (!result) {
        setAuthError('Kode akses 6 digit tidak ditemukan.');
        return;
      }
      const rememberedPic = resolveRememberedPic(
        lastPicMap,
        result.workspace.id,
        result.session.role,
        result.session.prodDept
      );
      const resolvedSavedPic = result.session.picUserId
        ? result.session.savedPic || rememberedPic
        : rememberedPic || result.session.savedPic;
      const hydratedSession: CredentialSession = {
        ...result.session,
        savedPic: resolvedSavedPic,
        displayName: resolvedSavedPic || result.session.displayName,
      };
      setSession(hydratedSession);
      setWorkspace(result.workspace);
      saveStoredSession(hydratedSession);
      setProdDeptFilter('all');
      setDocTypeFilter('all');
      setActiveView(result.session.role === 'manager' ? 'monitoring' : 'mail');
      setActiveFolder('inbox');
      setActiveThreadId(null);
      setComposeOpen(false);
      navigateTo(getPortalPath(result.session.role), true);
      if (desktopNotifEnabled && getDesktopNotificationPermission() === 'default') {
        void requestDesktopNotificationPermission().then((nextPerm) => {
          setNotificationPermission(nextPerm);
          if (nextPerm === 'granted') {
            saveDesktopNotificationEnabled(true);
          }
        });
      }
      showToast(
        result.session.picUserId && result.session.picUserCode
          ? `Masuk sebagai PIC ENG ${result.session.displayName} (00${result.session.picUserCode}).`
          : result.session.role === 'produksi' && result.session.prodDept
            ? `Masuk ke Portal Customer Dept ${result.session.prodDept}.`
            : `Masuk ke Portal ${getRoleDisplayLabel(result.session.role)}.`,
        'success'
      );
    } catch {
      setAuthError('Gagal terhubung ke Firebase. Periksa koneksi Anda.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = (targetPath?: string) => {
    setWorkspaceModalOpen(false);
    setGlobalSearchOpen(false);
    setEngValidationModalOpen(false);
    setActiveThreadId(null);
    setActiveThreadMessages([]);
    setComposeOpen(false);
    setComposeDocType('ng');
    setActiveDraft(null);
    setDeleteConfirmRequest(null);
    setProdDeptFilter('all');
    setDocTypeFilter('all');
    setSelectedPicSection(null);
    setActivePicTaskTicketId(null);
    setSession(null);
    setWorkspace(null);
    setMembers([]);
    setPicUsers([]);
    setRawTickets([]);
    setEngReadMap({});
    setTicketsLoaded(false);
    pendingBulletinRef.current = [];
    setBulletinItems([]);
    setAuthError(null);
    setSyncError(null);
    clearCachedWorkspace();
    saveStoredSession(null);
    navigateTo(targetPath ?? getBasePath(), true);
    showToast('Sesi ditutup. Silakan masukkan kode akses 6 digit.', 'success');
  };

  const handleLoadSampleData = async () => {
    if (!session || !workspace || role === 'manager') return;
    setMutating(true);
    try {
      if (workspace.id === DEFAULT_WORKSPACE_ID) {
        await ensureDefaultWorkspaceExists();
      }
      const actorCodeForSeed =
        role === 'pic_eng' ? workspace.engCode || workspace.prodCode : session.code;
      const count = await loadSampleTicketsInFirestore(
        workspace.id,
        session.sessionId,
        actorCodeForSeed,
        workspace.prodCode,
        workspace.engCode
      );
      setWorkspaceModalOpen(false);
      showToast(`${count} pesan contoh berhasil ditambahkan & disinkronkan ke Firebase.`, 'success');
    } catch {
      showToast('Gagal menambahkan data contoh.', 'error');
    } finally {
      setMutating(false);
    }
  };

  // Ticket & Thread Mutations
  const handleCreateTicket = async (
    payload: {
      docType?: DocType;
      assyNo: string;
      cctNo: string;
      wpNo: string;
      priority: TicketPriority;
      prodPic: string;
      rawText: string;
      tags: string[];
      prodPhotoDataUrl: string | null;
      prodPhotoDataUrls?: string[];
    },
    sourceDraftId?: string
  ) => {
    if (!session || !workspace || role !== 'produksi' || !activeProdDept) return;
    setMutating(true);
    try {
      const now = Date.now();
      const cleanDocType: DocType = payload.docType === 'fulfillment' ? 'fulfillment' : 'ng';
      const nextSeqNo = computeNextTicketSeqNo(rawTickets, now);
      const regNo = formatTicketRegNo({
        seqNo: nextSeqNo,
        prodDept: activeProdDept,
        tags: payload.tags,
        docType: cleanDocType,
        reportedAtMs: now,
      });
      const { ticketId, uploadedPhotos, regNo: savedRegNo } = await createTicketInFirestore(
        workspace.id,
        session.sessionId,
        session.code,
        {
          ...payload,
          docType: cleanDocType,
          regNo,
          reportedAtMs: now,
          prodDept: activeProdDept,
        }
      );
      rememberSessionPic(payload.prodPic);
      if (uploadedPhotos.length > 0) {
        setPhotoCache((prev) => {
          const next = { ...prev };
          for (const item of uploadedPhotos) {
            next[item.id] = item.dataUrl;
          }
          return next;
        });
      }
      if (sourceDraftId) {
        setDrafts((prev) => {
          const updated = prev.filter((d) => d.id !== sourceDraftId);
          saveWorkspaceDrafts(workspace.id, updated);
          return updated;
        });
      }
      setComposeOpen(false);
      setComposeDocType('ng');
      setActiveDraft(null);
      setActiveView((prev) => (prev === 'grid' ? 'grid' : 'mail'));
      setActiveFolder('outbox');
      setSelectedTagFilter('ALL');
      setActiveThreadId(ticketId);
      const docLabel = cleanDocType === 'fulfillment' ? 'Document Fullfillment' : 'Document NG';
      showToast(
        `${docLabel} ${payload.assyNo} (${savedRegNo}) terkirim ke Kotak Masuk Engineering.`,
        'success'
      );
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (/insufficient permissions|permission[-_ ]denied/i.test(msg)) {
        showToast(
          'Izin Firestore ditolak. Push/deploy ulang firestore.rules terbaru ke project Firebase endoc-106db (database default), lalu coba lagi.',
          'error'
        );
      } else {
        showToast('Gagal mengirim dokumen. Periksa koneksi Anda.', 'error');
      }
    } finally {
      setMutating(false);
    }
  };

  const handleRequestRevision = async (payload: {
    ticketId: string;
    revisionRequestedBy: string;
    revisionNote: string;
    photoDataUrl: string | null;
    photoDataUrls?: string[];
    keepPhotoId?: string;
    keepPhotoIds?: string[];
    isRevision?: boolean;
  }) => {
    if (!session || !workspace || !activeThreadTicket || role !== 'engineering') return;
    if (activeThreadTicket.status === 'solved') {
      showToast('Masalah sudah berstatus Solved dan tidak dapat direvisi lagi.', 'warning');
      return;
    }
    setMutating(true);
    try {
      const { uploadedPhotos } = await requestTicketRevision(
        workspace.id,
        session.sessionId,
        activeThreadTicket,
        session.code,
        {
          revisionRequestedBy: payload.revisionRequestedBy,
          revisionNote: payload.revisionNote,
          photoDataUrl: payload.photoDataUrl,
          photoDataUrls: payload.photoDataUrls,
          keepPhotoId: payload.keepPhotoId,
          keepPhotoIds: payload.keepPhotoIds,
          isRevision: payload.isRevision,
          existingMessages: activeThreadMessages,
        }
      );
      rememberSessionPic(payload.revisionRequestedBy);
      if (uploadedPhotos.length > 0) {
        setPhotoCache((prev) => {
          const next = { ...prev };
          for (const item of uploadedPhotos) {
            next[item.id] = item.dataUrl;
          }
          return next;
        });
      }
      showToast(
        payload.isRevision
          ? 'Revisi permintaan info terkirim ke Kotak Masuk Customer.'
          : 'Balasan / permintaan info terkirim ke Kotak Masuk Customer.',
        'warning'
      );
    } catch {
      showToast('Gagal mengirim permintaan info.', 'error');
    } finally {
      setMutating(false);
    }
  };

  const handleSubmitClarification = async (payload: {
    ticketId: string;
    senderName: string;
    rawText: string;
    revisionReply: string;
    priority: TicketPriority;
    tags: string[];
    newProdPhotoDataUrl: string | null;
    newProdPhotoDataUrls?: string[];
    removeProdPhoto: boolean;
    keepPhotoId?: string;
    keepPhotoIds?: string[];
    isRevision?: boolean;
  }) => {
    if (!session || !workspace || !activeThreadTicket || role !== 'produksi') return;
    const wasSolved = activeThreadTicket.status === 'solved';
    const wasNeedInfo = activeThreadTicket.status === 'need_info';
    if ((wasSolved || wasNeedInfo) && payload.isRevision) {
      showToast(
        wasSolved
          ? 'Masalah sudah berstatus Solved. Gunakan Balas Masalah lanjutan untuk mengirim kendala baru.'
          : 'Keluhan awal tidak dapat diedit setelah Engineering meminta info. Kirim pesan lanjutan / klarifikasi.',
        'warning'
      );
      return;
    }
    setMutating(true);
    try {
      const { uploadedPhotos } = await submitProductionClarification(
        workspace.id,
        session.sessionId,
        session.code,
        activeThreadTicket,
        {
          ...payload,
          existingMessages: activeThreadMessages,
        }
      );
      rememberSessionPic(payload.senderName);
      if (uploadedPhotos.length > 0) {
        setPhotoCache((prev) => {
          const next = { ...prev };
          for (const item of uploadedPhotos) {
            next[item.id] = item.dataUrl;
          }
          return next;
        });
      }
      showToast(
        payload.isRevision
          ? 'Revisi input Customer tersimpan (Sebelum & Setelah Revisi tercatat).'
          : wasSolved
            ? 'Masalah lanjutan terkirim ke Kotak Masuk Engineering sebagai pasangan baru.'
            : 'Balasan klarifikasi terkirim ke Kotak Masuk Engineering.',
        'success'
      );
    } catch {
      showToast('Gagal mengirim balasan Customer.', 'error');
    } finally {
      setMutating(false);
    }
  };

  const handleSaveValidation = async (payload: {
    ticketId: string;
    engPic: string;
    engSolution: string;
    tags: string[];
    engPhotoDataUrl: string | null;
    engPhotoDataUrls?: string[];
    keepExistingEngPhoto: boolean;
    keepPhotoId?: string;
    keepPhotoIds?: string[];
    isRevision?: boolean;
  }) => {
    if (!session || !workspace || !activeThreadTicket || role !== 'engineering') return;
    if (activeThreadTicket.status === 'solved') {
      showToast('Masalah sudah berstatus Solved dan tidak dapat diedit atau direvisi lagi.', 'warning');
      return;
    }
    setMutating(true);
    localSelfSolvedTicketsRef.current.set(activeThreadTicket.id, Date.now());
    try {
      const { uploadedPhotos } = await validateAndSolveTicket(
        workspace.id,
        session.sessionId,
        session.code,
        activeThreadTicket,
        {
          ...payload,
          existingMessages: activeThreadMessages,
        }
      );
      rememberSessionPic(payload.engPic);
      if (uploadedPhotos.length > 0) {
        setPhotoCache((prev) => {
          const next = { ...prev };
          for (const item of uploadedPhotos) {
            next[item.id] = item.dataUrl;
          }
          return next;
        });
      }
      showToast(
        payload.isRevision
          ? `Revisi jawaban Engineering terkirim untuk ${activeThreadTicket.assyNo}.`
          : `Validasi & solusi terkirim untuk ${activeThreadTicket.assyNo}.`,
        'success'
      );
    } catch {
      localSelfSolvedTicketsRef.current.delete(activeThreadTicket.id);
      showToast('Gagal mengirim solusi Engineering.', 'error');
    } finally {
      setMutating(false);
    }
  };

  const handleSaveAffectedSections = async (
    ticket: Ticket,
    selectedSections: EngSectionId[],
    adminPicName: string,
    sectionPicAssignments?: SectionPicAssignmentMap
  ) => {
    if (!session || !workspace || role !== 'engineering') return;
    const effectiveSections = ensureJigBoardAutoSelected(selectedSections);
    setMutating(true);
    if (areAllAffectedSectionsClosed(effectiveSections, ticket.sectionStates)) {
      localSelfSolvedTicketsRef.current.set(ticket.id, Date.now());
    }
    try {
      const { autoValidated } = await assignTicketAffectedSectionsInFirestore(
        workspace.id,
        ticket,
        session.code,
        adminPicName,
        effectiveSections,
        sectionPicAssignments
      );
      markEngTicketReadLocally(ticket.id, ticket.lastMessageAtMs || Date.now());
      if (adminPicName.trim()) {
        rememberSessionPic(adminPicName);
      }
      const jigBoardAddedAutomatically =
        effectiveSections.includes('JigBoard') && !selectedSections.includes('JigBoard');
      showToast(
        autoValidated
          ? `Filter section tersimpan — seluruh section sudah Close sehingga validasi otomatis terkirim ke Customer (${ticket.assyNo}).`
          : effectiveSections.length > 0
            ? `${effectiveSections.length} section terdampak tersimpan & dikirim ke antrean PIC ENG${jigBoardAddedAutomatically ? ' (Jig Board otomatis ditambahkan).' : '.'}`
            : 'Filter section terdampak dikosongkan.',
        'success'
      );
    } catch {
      showToast('Gagal menyimpan filter section terdampak.', 'error');
    } finally {
      setMutating(false);
    }
  };

  const handleToggleAdminSectionPending = async (
    ticket: Ticket,
    pending: boolean,
    pendingNote: string
  ) => {
    if (!session || !workspace || role !== 'engineering') return;
    setMutating(true);
    try {
      await toggleAdminMonitoringPendingInFirestore(
        workspace.id,
        ticket.id,
        session.code,
        pending,
        pendingNote
      );
      showToast(
        pending
          ? `Report ${ticket.assyNo} ditandai Pending oleh Admin ENG.`
          : `Status Pending Admin pada ${ticket.assyNo} dicabut.`,
        pending ? 'warning' : 'success'
      );
    } catch {
      showToast('Gagal memperbarui status Pending monitoring.', 'error');
    } finally {
      setMutating(false);
    }
  };

  const handleOpenEngValidationForTicket = (ticketId: string) => {
    setActiveThreadId(ticketId);
    setEngValidationModalOpen(true);
  };

  const handleSavePicSectionTask = async (
    ticket: Ticket,
    sectionId: EngSectionId,
    payload: {
      status: SectionTaskStatus;
      picName: string;
      picUserId?: string;
      note: string;
      pendingReason: string;
      evidencePhotoDataUrl: string | null;
      evidencePhotoDataUrls?: string[];
      keepExistingEvidence: boolean;
      keepEvidencePhotoIds?: string[];
    }
  ) => {
    if (!session || !workspace || role !== 'pic_eng') return;
    if (sectionId === 'JigBoard') {
      const lockInfo = getJigBoardLockInfo(ticket);
      if (lockInfo.locked) {
        showToast(lockInfo.reason, 'warning');
        return;
      }
    }
    const currentSecState = getTicketSectionState(ticket, sectionId);
    const assignEval = evaluateSectionPicAssignment(currentSecState, loggedInPicUser);
    if (assignEval.isIgnoredForCurrentPic) {
      showToast(
        `Tugas ini ditugaskan khusus ke ${assignEval.assignedPicName || 'PIC terpilih'} dan hanya dapat dikerjakan oleh akun tersebut.`,
        'error'
      );
      return;
    }
    localSelfPicUpdatesRef.current.set(`${ticket.id}:${sectionId}`, Date.now());
    setMutating(true);
    try {
      const normalizedPicName = formatCanonicalMpName(payload.picName) || payload.picName.trim();
      const { uploadedPhotos, autoValidated } = await updatePicSectionTaskInFirestore(
        workspace.id,
        session.sessionId,
        session.code,
        ticket,
        sectionId,
        {
          ...payload,
          picName: normalizedPicName,
        }
      );
      if (normalizedPicName) {
        rememberSessionPic(normalizedPicName, { picUserId: payload.picUserId });
      }
      if (uploadedPhotos.length > 0) {
        setPhotoCache((prev) => {
          const next = { ...prev };
          for (const item of uploadedPhotos) {
            next[item.id] = item.dataUrl;
          }
          return next;
        });
      }
      const statusLabel =
        payload.status === 'close' ? 'CLOSE' : payload.status === 'pending' ? 'PENDING' : 'OPEN';
      showToast(
        autoValidated
          ? `Semua section terdampak pada ${ticket.assyNo} sudah CLOSE — validasi otomatis (remarks PIC ENG) terkirim ke Customer.`
          : `Status ${ENG_SECTION_META[sectionId].label} (${statusLabel}) untuk ${ticket.assyNo} tercatat atas nama ${normalizedPicName}.`,
        'success'
      );
    } catch {
      showToast('Gagal menyimpan status section PIC ENG.', 'error');
    } finally {
      setMutating(false);
    }
  };

  const handleCreatePicUser = async (payload: {
    name: string;
    defaultSection: EngSectionId | '';
    defaultSections?: EngSectionId[];
  }): Promise<PicEngUser | null> => {
    if (!session || !workspace || role !== 'engineering') return null;
    setMutating(true);
    try {
      const created = await createPicEngUserInFirestore(workspace.id, session.code, {
        name: payload.name,
        defaultSection: payload.defaultSection,
        defaultSections: payload.defaultSections,
        existingCodes: picUsers.map((u) => u.userCode),
        workspaceName: workspace.name,
      });
      setPicUsers((prev) =>
        saveCachedPicUsers(workspace.id, [...prev.filter((u) => u.id !== created.id), created])
      );
      showToast(
        `User PIC "${created.name}" terdaftar · Validasi: ${created.userCode} · Login Portal: 00${created.userCode}.`,
        'success'
      );
      return created;
    } catch {
      showToast('Gagal mendaftarkan User PIC ENG.', 'error');
      return null;
    } finally {
      setMutating(false);
    }
  };

  const handleUpdatePicUser = async (
    userId: string,
    updates: {
      name?: string;
      defaultSection?: EngSectionId | '';
      defaultSections?: EngSectionId[];
      active?: boolean;
    }
  ) => {
    if (!session || !workspace || role !== 'engineering') return;
    setMutating(true);
    try {
      await updatePicEngUserInFirestore(workspace.id, session.code, userId, updates);
      setPicUsers((prev) => {
        const nextList = prev.map((u) => {
          if (u.id !== userId) return u;
          const nextName =
            typeof updates.name === 'string'
              ? (formatCanonicalMpName(updates.name) || updates.name.trim()).slice(0, 80)
              : u.name;
          let nextSections = u.defaultSections;
          let nextDefaultSection = u.defaultSection;
          if (Array.isArray(updates.defaultSections)) {
            nextSections = Array.from(
              new Set(updates.defaultSections.filter(isValidEngSectionId))
            );
            nextDefaultSection = nextSections[0] || '';
          } else if (typeof updates.defaultSection === 'string') {
            nextDefaultSection = isValidEngSectionId(updates.defaultSection)
              ? updates.defaultSection
              : '';
            nextSections = nextDefaultSection ? [nextDefaultSection] : [];
          }
          return {
            ...u,
            name: nextName,
            nameKey: nextName.toLowerCase().replace(/\s+/g, ' ').trim(),
            defaultSection: nextDefaultSection,
            defaultSections: nextSections,
            active: typeof updates.active === 'boolean' ? updates.active : u.active,
            updatedAtMs: Date.now(),
          };
        });
        return saveCachedPicUsers(workspace.id, nextList);
      });
      if (typeof updates.active === 'boolean') {
        showToast(
          updates.active ? 'User PIC diaktifkan kembali.' : 'User PIC dinonaktifkan.',
          'success'
        );
      } else {
        showToast('Data User PIC berhasil diperbarui.', 'success');
      }
    } catch {
      showToast('Gagal memperbarui data User PIC.', 'error');
    } finally {
      setMutating(false);
    }
  };

  const handleDeletePicUser = async (user: PicEngUser) => {
    if (!session || !workspace || role !== 'engineering') return;
    setMutating(true);
    try {
      await deletePicEngUserInFirestore(workspace.id, session.code, user);
      setPicUsers((prev) =>
        saveCachedPicUsers(
          workspace.id,
          prev.filter((u) => u.id !== user.id)
        )
      );
      showToast(`User PIC "${user.name}" dihapus.`, 'success');
    } catch {
      showToast('Gagal menghapus User PIC.', 'error');
    } finally {
      setMutating(false);
    }
  };

  const executeMoveToTrash = async (ticket: Ticket) => {
    if (!session || !workspace) return;
    const actorMeta = {
      actorRole: (role === 'produksi' ? 'produksi' : 'engineering') as 'produksi' | 'engineering',
      actorName: (sessionPic || session.displayName || (role === 'produksi' ? 'Customer' : 'Admin ENG')).trim(),
    };
    setMutating(true);
    try {
      await moveTicketToTrashInFirestore(workspace.id, ticket.id, session.code, actorMeta);
      if (activeThreadId === ticket.id) {
        setActiveThreadId(null);
      }
      setDeleteConfirmRequest(null);
      showToast(`Pesan ${ticket.assyNo} dipindahkan ke Kotak Sampah.`, 'warning', {
        actionLabel: 'Pulihkan',
        durationMs: 5500,
        onAction: async () => {
          try {
            await restoreTicketFromTrashInFirestore(workspace.id, ticket.id, session.code, actorMeta);
            showToast(`Pesan ${ticket.assyNo} dipulihkan dari Kotak Sampah.`, 'success');
          } catch {
            showToast('Gagal memulihkan pesan.', 'error');
          }
        },
      });
    } catch {
      showToast('Gagal memindahkan pesan ke Kotak Sampah.', 'error');
    } finally {
      setMutating(false);
    }
  };

  const handleRestoreFromTrash = async (ticket: Ticket) => {
    if (!session || !workspace) return;
    const actorMeta = {
      actorRole: (role === 'produksi' ? 'produksi' : 'engineering') as 'produksi' | 'engineering',
      actorName: (sessionPic || session.displayName || (role === 'produksi' ? 'Customer' : 'Admin ENG')).trim(),
    };
    setMutating(true);
    try {
      await restoreTicketFromTrashInFirestore(workspace.id, ticket.id, session.code, actorMeta);
      showToast(`Pesan ${ticket.assyNo} dipulihkan ke daftar pesan aktif.`, 'success');
    } catch {
      showToast('Gagal memulihkan pesan dari Kotak Sampah.', 'error');
    } finally {
      setMutating(false);
    }
  };

  const executeEmptyTrash = async () => {
    if (!session || !workspace || trashTickets.length === 0) return;
    const ids = trashTickets.map((t) => t.id);
    setMutating(true);
    try {
      const deletedCount = await emptyTrashInFirestore(workspace.id, ids);
      if (activeThreadId && ids.includes(activeThreadId)) {
        setActiveThreadId(null);
      }
      setDeleteConfirmRequest(null);
      showToast(`Kotak Sampah dikosongkan (${deletedCount} pesan dihapus permanen).`, 'warning');
    } catch {
      showToast('Gagal mengosongkan Kotak Sampah.', 'error');
    } finally {
      setMutating(false);
    }
  };

  const executePermanentDelete = async (ticket: Ticket) => {
    if (!session || !workspace) return;
    const deletedSnapshot = { ...ticket };
    setMutating(true);
    try {
      await deleteTicketInFirestore(workspace.id, deletedSnapshot.id);
      if (activeThreadId === deletedSnapshot.id) {
        setActiveThreadId(null);
      }
      setDeleteConfirmRequest(null);
      showToast(`Pesan ${deletedSnapshot.assyNo} dihapus permanen.`, 'warning', {
        actionLabel: 'Undo',
        durationMs: 5500,
        onAction: async () => {
          try {
            await restoreDeletedTicketInFirestore(
              workspace.id,
              session.sessionId,
              session.code,
              deletedSnapshot
            );
            showToast(`Pesan ${deletedSnapshot.assyNo} berhasil dipulihkan.`, 'success');
          } catch {
            showToast('Gagal memulihkan pesan.', 'error');
          }
        },
      });
    } catch {
      showToast('Gagal menghapus pesan secara permanen.', 'error');
    } finally {
      setMutating(false);
    }
  };

  const executeClearSampleData = async (ticketIds: string[]) => {
    if (!session || !workspace || ticketIds.length === 0) return;
    const idSet = new Set(ticketIds);
    const targets = tickets.filter((t) => idSet.has(t.id));
    if (targets.length === 0) {
      setDeleteConfirmRequest(null);
      showToast('Tidak ada data contoh untuk dihapus.', 'warning');
      return;
    }
    setMutating(true);
    try {
      const actorCodeForClear =
        role === 'pic_eng' ? workspace.engCode || workspace.prodCode : session.code;
      const deletedCount = await deleteSampleTicketsInFirestore(
        workspace.id,
        actorCodeForClear,
        targets
      );
      if (activeThreadId && idSet.has(activeThreadId)) {
        setActiveThreadId(null);
      }
      setDeleteConfirmRequest(null);
      setWorkspaceModalOpen(false);
      showToast(`${deletedCount} pesan data contoh berhasil dihapus permanen.`, 'success');
    } catch {
      showToast('Gagal menghapus data contoh.', 'error');
    } finally {
      setMutating(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirmRequest) return;
    if (deleteConfirmRequest.kind === 'trash') {
      await executeMoveToTrash(deleteConfirmRequest.ticket);
      return;
    }
    if (deleteConfirmRequest.kind === 'permanent') {
      await executePermanentDelete(deleteConfirmRequest.ticket);
      return;
    }
    if (deleteConfirmRequest.kind === 'empty_trash') {
      await executeEmptyTrash();
      return;
    }
    if (deleteConfirmRequest.kind === 'clear_sample') {
      await executeClearSampleData(deleteConfirmRequest.ticketIds);
      return;
    }
    executeDeleteDraft(deleteConfirmRequest.draft.id);
    setDeleteConfirmRequest(null);
  };

  const handleExportJson = async () => {
    if (!workspace) return;
    try {
      const exportRecords = await Promise.all(
        activeTickets.map(async (t) => {
          let prodPhoto: string | null = null;
          let engPhoto: string | null = null;
          if (t.hasProdPhoto && t.prodPhotoId) {
            prodPhoto =
              photoCache[t.prodPhotoId] || (await fetchTicketPhoto(workspace.id, t.prodPhotoId));
          }
          if (t.hasEngPhoto && t.engPhotoId) {
            engPhoto =
              photoCache[t.engPhotoId] || (await fetchTicketPhoto(workspace.id, t.engPhotoId));
          }
          return {
            id: t.id,
            prodDept: t.prodDept,
            assyNo: t.assyNo,
            cctNo: t.cctNo,
            wpNo: t.wpNo,
            priority: t.priority,
            prodPic: t.prodPic,
            rawText: t.rawText,
            prodPhoto,
            reportedAtMs: t.reportedAtMs,
            createdAt: new Date(t.reportedAtMs).toISOString(),
            status: t.status,
            tags: t.tags,
            revisionNote: t.revisionNote,
            revisionReply: t.revisionReply,
            revisionRequestedBy: t.revisionRequestedBy,
            engPic: t.engPic,
            engSolution: t.engSolution,
            engPhoto,
            validatedAtMs: t.validatedAtMs,
            validatedAt: t.validatedAtMs ? new Date(t.validatedAtMs).toISOString() : null,
          };
        })
      );

      const payload: BackupPayload = {
        app: 'RESOLVE — Report & Engineering Solution Verification',
        exportedAt: new Date().toISOString(),
        workspaceName: workspace.name,
        tickets: exportRecords,
      };

      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const dateTag = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `backup-dokumen-ng-${dateTag}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('File backup JSON berhasil diunduh.', 'success');
    } catch (err) {
      showToast(
        'Gagal mengunduh backup JSON: ' + (err instanceof Error ? err.message : 'Terjadi kesalahan'),
        'error'
      );
    }
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !session || !workspace) return;
    if (file.size > 15 * 1024 * 1024) {
      showToast('Ukuran file backup terlalu besar (maksimal 15 MB).', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => {
      showToast('Gagal membaca file backup JSON.', 'error');
    };
    reader.onload = async (ev) => {
      setMutating(true);
      try {
        const parsed = JSON.parse(String(ev.target?.result || '')) as BackupPayload;
        if (!parsed || !Array.isArray(parsed.tickets)) {
          throw new Error('Format file backup JSON tidak valid.');
        }
        const count = await importBackupTicketsToFirestore(
          workspace.id,
          session.sessionId,
          session.code,
          parsed.tickets
        );
        showToast(`Berhasil memulihkan ${count} pesan ke ruang kerja cloud.`, 'success');
      } catch (err) {
        showToast(
          'Gagal restore JSON: ' + (err instanceof Error ? err.message : 'Format tidak dikenali'),
          'error'
        );
      } finally {
        setMutating(false);
      }
    };
    reader.readAsText(file);
  };

  const hasActiveFilters = Boolean(
    globalWorkspaceQuery.trim() ||
      ((role === 'engineering' || role === 'manager') && prodDeptFilter !== 'all') ||
      ((role === 'engineering' || role === 'manager') && docTypeFilter !== 'all') ||
      effectiveTagFilter !== 'ALL' ||
      priorityFilter !== 'all' ||
      queueStatusFilter !== 'all' ||
      dateRangeFilter !== 'all'
  );

  const resetAllFilters = () => {
    setGlobalWorkspaceQuery('');
    setProdDeptFilter('all');
    setDocTypeFilter('all');
    setSelectedTagFilter('ALL');
    setPriorityFilter('all');
    setQueueStatusFilter('all');
    setDateRangeFilter('all');
  };

  const sessionPic = session?.savedPic || '';
  const defaultProdPic =
    sessionPic || resolveRememberedPic(lastPicMap, workspaceId, 'produksi', activeProdDept);
  const defaultEngPic =
    sessionPic || resolveRememberedPic(lastPicMap, workspaceId, 'engineering');
  const defaultPicEngName =
    loggedInPicUser?.name ||
    sessionPic ||
    resolveRememberedPic(lastPicMap, workspaceId, 'pic_eng');
  const defaultPicEngUserId =
    loggedInPicUser?.id || (workspaceId ? lastPicMap[getPicUserIdKey(workspaceId)] || '' : '');
  const isInitialLoading = !ticketsLoaded;

  // Boot loading state
  if (!sessionReady) {
    return (
      <div className="min-h-screen app-canvas flex items-center justify-center p-6">
        <div className="w-full max-w-[440px] glass-panel rounded-2xl p-8 space-y-5">
          <div className="h-4 w-28 bg-slate-200/80 rounded-lg animate-pulse" />
          <div className="h-7 w-52 bg-slate-200/80 rounded-lg animate-pulse" />
          <div className="grid grid-cols-6 gap-2">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="h-14 bg-white/75 border border-slate-200/80 rounded-xl animate-pulse" />
            ))}
          </div>
          <div className="h-12 w-full bg-slate-200/80 rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  // Signed-out 6-Digit Credential Gate
  if (!session || !workspace) {
    return (
      <>
        <PortalGate
          busy={authBusy}
          errorMessage={authError}
          theme={theme}
          onChangeTheme={handleChangeTheme}
          onLoginWithCode={handleLoginWithCode}
          onClearError={() => setAuthError(null)}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  // Portal mismatch guard
  if (routePortal && routePortal !== role) {
    const targetName = getRoleDisplayLabel(routePortal);
    const currentName = getRoleDisplayLabel(role);

    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl shadow-xs p-6 space-y-4">
          <div className="flex items-center gap-2.5 text-amber-800 font-bold text-base">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
            <span>Halaman Khusus Kode {targetName}</span>
          </div>
          <p className="text-sm text-slate-700 leading-relaxed">
            Kode kredensial aktif (<span className="font-mono-tabular font-bold">{session.code}</span>)
            terdaftar untuk <strong>Portal {currentName}</strong>.
          </p>
          <div className="flex items-center flex-wrap gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => navigateTo(getPortalPath(role), true)}
              className="px-4 py-2 text-sm font-bold text-white bg-slate-900 rounded-lg cursor-pointer inline-flex items-center gap-1.5 hover:bg-slate-800"
            >
              <ArrowLeft className="w-4 h-4" />
              Ke Portal {currentName}
            </button>
            <button
              type="button"
              onClick={() => handleSignOut(getPortalPath(routePortal))}
              className="px-4 py-2 text-sm font-semibold text-slate-800 bg-white border border-slate-200 rounded-lg cursor-pointer inline-flex items-center gap-1.5 hover:bg-slate-100"
            >
              <LogOut className="w-4 h-4" />
              Ganti Kode {targetName}
            </button>
          </div>
        </div>
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </div>
    );
  }

  return (
    <>
      {role === 'pic_eng' ? (
        <PicEngPortal
          defaultPicName={defaultPicEngName}
          defaultPicUserId={defaultPicEngUserId}
          loggedInPicUser={loggedInPicUser}
          picUsers={picUsers}
          selectedSection={selectedPicSection}
          onSelectSection={setSelectedPicSection}
          activeTaskTicketId={activePicTaskTicketId}
          onSelectTaskTicketId={setActivePicTaskTicketId}
          loading={isInitialLoading}
          syncError={syncError}
          allActiveTickets={activeTickets}
          photoCache={photoCache}
          submitting={mutating}
          notificationPermission={notificationPermission}
          desktopNotifEnabled={desktopNotifEnabled}
          onToggleDesktopNotification={handleToggleDesktopNotification}
          theme={theme}
          onChangeTheme={handleChangeTheme}
          onEnsurePhoto={ensurePhotoLoaded}
          onZoomImage={(src, caption) => setLightbox({ src, caption })}
          onSaveSectionTask={handleSavePicSectionTask}
          onOpenShortcutsModal={() => setShortcutsModalOpen(true)}
          onLoadSampleData={handleLoadSampleData}
          onClearSampleData={handleRequestClearSampleData}
          onSignOut={() => handleSignOut()}
          onShowToast={showToast}
        />
      ) : role === 'manager' ? (
        <ManagerPortal
          workspace={workspace}
          activeView={activeView}
          nowMs={nowMs}
          loading={isInitialLoading}
          syncError={syncError}
          allActiveTickets={activeTickets}
          allDeptTickets={allNonDeletedTickets}
          picUsers={picUsers}
          prodDeptFilter={prodDeptFilter}
          deptCounts={deptCounts}
          dateRangeFilter={dateRangeFilter}
          photoCache={photoCache}
          theme={theme}
          onChangeTheme={handleChangeTheme}
          onChangeView={handleChangeView}
          onProdDeptFilterChange={setProdDeptFilter}
          onDateRangeFilterChange={setDateRangeFilter}
          onEnsurePhoto={ensurePhotoLoaded}
          onZoomImage={(src, caption) => setLightbox({ src, caption })}
          onOpenShortcutsModal={() => setShortcutsModalOpen(true)}
          onSignOut={() => handleSignOut()}
          onShowToast={showToast}
        />
      ) : role === 'engineering' ? (
        <EngineeringPortal
          userDisplayName={sessionPic || session.displayName}
          activeCode={session.code}
          workspace={workspace}
          members={members}
          activeView={activeView}
          activeFolder={activeFolder}
          prodDeptFilter={prodDeptFilter}
          deptCounts={deptCounts}
          docTypeFilter={docTypeFilter}
          docTypeCounts={docTypeCounts}
          nowMs={nowMs}
          loading={isInitialLoading}
          syncError={syncError}
          allActiveTickets={activeTickets}
          allDeptTickets={allNonDeletedTickets}
          inboxTotalCount={inboxTickets.length}
          inboxUnreadCount={inboxUnreadCount}
          outboxTotalCount={outboxTickets.length}
          trashTotalCount={trashTickets.length}
          criticalCount={criticalInboxCount}
          filteredInboxTickets={filteredInboxTickets}
          filteredOutboxTickets={filteredOutboxTickets}
          filteredTrashTickets={filteredTrashTickets}
          availableFolderTags={availableFolderTags}
          selectedTagFilter={effectiveTagFilter}
          activeThreadTicket={activeThreadTicket}
          activeThreadMessages={activeThreadMessages}
          defaultEngPic={defaultEngPic}
          submitting={mutating}
          globalWorkspaceQuery={globalWorkspaceQuery}
          priorityFilter={priorityFilter}
          queueStatusFilter={queueStatusFilter}
          dateRangeFilter={dateRangeFilter}
          hasActiveFilters={hasActiveFilters}
          photoCache={photoCache}
          globalSearchRef={globalSearchRef}
          importFileRef={importFileRef}
          onChangeView={handleChangeView}
          onChangeFolder={handleChangeFolder}
          onProdDeptFilterChange={setProdDeptFilter}
          onDocTypeFilterChange={setDocTypeFilter}
          onSelectTagFilter={setSelectedTagFilter}
          onOpenTicket={handleOpenTicket}
          onCloseThread={() => setActiveThreadId(null)}
          onOpenEngValidationModal={() => setEngValidationModalOpen(true)}
          onOpenEngValidationForTicket={handleOpenEngValidationForTicket}
          onSaveAffectedSections={handleSaveAffectedSections}
          onToggleAdminSectionPending={handleToggleAdminSectionPending}
          onMoveToTrash={(ticket) => setDeleteConfirmRequest({ kind: 'trash', ticket })}
          onRestoreFromTrash={handleRestoreFromTrash}
          onRequestDeleteTicket={(ticket) => setDeleteConfirmRequest({ kind: 'permanent', ticket })}
          onEmptyTrash={() => {
            if (trashTickets.length > 0) {
              setDeleteConfirmRequest({ kind: 'empty_trash', count: trashTickets.length });
            }
          }}
          onOpenGlobalSearch={handleOpenGlobalSearch}
          onOpenShortcutsModal={() => setShortcutsModalOpen(true)}
          onLoadSampleData={handleLoadSampleData}
          onClearSampleData={handleRequestClearSampleData}
          onExportJson={handleExportJson}
          onImportJson={handleImportJson}
          onSignOut={() => handleSignOut()}
          onGlobalQueryChange={setGlobalWorkspaceQuery}
          onPriorityFilterChange={setPriorityFilter}
          onQueueStatusFilterChange={setQueueStatusFilter}
          onDateRangeFilterChange={setDateRangeFilter}
          onResetFilters={resetAllFilters}
          notificationPermission={notificationPermission}
          desktopNotifEnabled={desktopNotifEnabled}
          onToggleDesktopNotification={handleToggleDesktopNotification}
          theme={theme}
          onChangeTheme={handleChangeTheme}
          onEnsurePhoto={ensurePhotoLoaded}
          onZoomImage={(src, caption) => setLightbox({ src, caption })}
          onShowToast={showToast}
          picUsers={picUsers}
          onCreatePicUser={handleCreatePicUser}
          onUpdatePicUser={handleUpdatePicUser}
          onDeletePicUser={handleDeletePicUser}
        />
      ) : (
        <ProductionPortal
          userDisplayName={sessionPic || session.displayName}
          activeCode={session.code}
          activeProdDept={activeProdDept}
          workspace={workspace}
          members={members}
          activeView={
            activeView === 'dashboard' || activeView === 'pic_users' ? 'mail' : activeView
          }
          activeFolder={activeFolder}
          nowMs={nowMs}
          loading={isInitialLoading}
          syncError={syncError}
          inboxTotalCount={inboxTickets.length}
          inboxUnreadCount={inboxUnreadCount}
          outboxTotalCount={outboxTickets.length}
          trashTotalCount={trashTickets.length}
          drafts={scopedDrafts}
          existingTickets={activeTickets}
          filteredInboxTickets={filteredInboxTickets}
          filteredOutboxTickets={filteredOutboxTickets}
          filteredTrashTickets={filteredTrashTickets}
          availableFolderTags={availableFolderTags}
          selectedTagFilter={effectiveTagFilter}
          activeThreadTicket={activeThreadTicket}
          activeThreadMessages={activeThreadMessages}
          composeOpen={composeOpen}
          composeDocType={composeDocType}
          activeDraft={activeDraft}
          assyHistory={assyHistory}
          cctHistory={cctHistory}
          wpHistory={wpHistory}
          prodPicHistory={prodPicHistory}
          defaultProdPic={defaultProdPic}
          submitting={mutating}
          globalWorkspaceQuery={globalWorkspaceQuery}
          priorityFilter={priorityFilter}
          queueStatusFilter={queueStatusFilter}
          dateRangeFilter={dateRangeFilter}
          hasActiveFilters={hasActiveFilters}
          photoCache={photoCache}
          globalSearchRef={globalSearchRef}
          importFileRef={importFileRef}
          composePanelRef={composePanelRef}
          onChangeView={handleChangeView}
          onChangeFolder={handleChangeFolder}
          onSelectTagFilter={setSelectedTagFilter}
          onStartCompose={handleStartCompose}
          onCancelCompose={handleCancelCompose}
          onSaveDraft={handleSaveDraft}
          onDeleteDraft={handleRequestDeleteDraft}
          onCreateTicket={handleCreateTicket}
          onOpenTicket={handleOpenTicket}
          onCloseThread={() => setActiveThreadId(null)}
          onSendProdReply={handleSubmitClarification}
          onMoveToTrash={(ticket) => setDeleteConfirmRequest({ kind: 'trash', ticket })}
          onRestoreFromTrash={handleRestoreFromTrash}
          onRequestDeleteTicket={(ticket) => setDeleteConfirmRequest({ kind: 'permanent', ticket })}
          onEmptyTrash={() => {
            if (trashTickets.length > 0) {
              setDeleteConfirmRequest({ kind: 'empty_trash', count: trashTickets.length });
            }
          }}
          onOpenGlobalSearch={handleOpenGlobalSearch}
          onOpenShortcutsModal={() => setShortcutsModalOpen(true)}
          onLoadSampleData={handleLoadSampleData}
          onClearSampleData={handleRequestClearSampleData}
          onExportJson={handleExportJson}
          onImportJson={handleImportJson}
          onSignOut={() => handleSignOut()}
          onGlobalQueryChange={setGlobalWorkspaceQuery}
          onPriorityFilterChange={setPriorityFilter}
          onQueueStatusFilterChange={setQueueStatusFilter}
          onDateRangeFilterChange={setDateRangeFilter}
          onResetFilters={resetAllFilters}
          notificationPermission={notificationPermission}
          desktopNotifEnabled={desktopNotifEnabled}
          onToggleDesktopNotification={handleToggleDesktopNotification}
          theme={theme}
          onChangeTheme={handleChangeTheme}
          onEnsurePhoto={ensurePhotoLoaded}
          onZoomImage={(src, caption) => setLightbox({ src, caption })}
          onShowToast={showToast}
        />
      )}

      {/* GLOBAL SEARCH MODAL (Across all messages & past solutions — Produksi & Admin ENG only) */}
      {role !== 'pic_eng' && role !== 'manager' && (
        <GlobalSearchModal
          open={globalSearchOpen}
          role={role}
          tickets={activeTickets}
          initialQuery={globalSearchInitialQuery}
          onClose={() => setGlobalSearchOpen(false)}
          onSelectTicket={(ticket) => handleOpenTicket(ticket.id)}
        />
      )}

      {/* ENGINEERING SIDE-BY-SIDE VALIDATION MODAL */}
      {role === 'engineering' && (
        <EngineeringValidationModal
          open={engValidationModalOpen}
          ticket={activeThreadTicket}
          messages={activeThreadMessages}
          defaultEngPic={defaultEngPic}
          engPicHistory={engPicHistory}
          photoCache={photoCache}
          submitting={mutating}
          onClose={() => setEngValidationModalOpen(false)}
          onEnsurePhoto={ensurePhotoLoaded}
          onZoomImage={(src, caption) => setLightbox({ src, caption })}
          onSendEngSolution={handleSaveValidation}
          onSendEngReplyNeedInfo={handleRequestRevision}
          onShowToast={showToast}
        />
      )}

      <ConfirmDeleteModal
        request={deleteConfirmRequest}
        deleting={mutating}
        onCancel={() => setDeleteConfirmRequest(null)}
        onConfirm={handleConfirmDelete}
      />

      <ShortcutsModal
        open={shortcutsModalOpen}
        role={role}
        onClose={() => setShortcutsModalOpen(false)}
      />

      <Lightbox lightbox={lightbox} onClose={() => setLightbox(null)} />

      <IdleBulletinCard
        items={role === 'manager' ? [] : bulletinItems}
        role={role}
        onOpenTicket={(ticketId) => {
          pendingBulletinRef.current = [];
          setBulletinItems([]);
          if (role === 'pic_eng') {
            const assigned = getPicUserSections(loggedInPicUser);
            const isAllowedSec = (sec: EngSectionId | null | undefined): sec is EngSectionId =>
              Boolean(sec && (assigned.length === 0 || assigned.includes(sec)));
            const matchedTicket = activeTickets.find((t) => t.id === ticketId);
            if (assigned.length === 1) {
              setSelectedPicSection(assigned[0]);
            } else {
              const assignedSec =
                matchedTicket?.affectedSections.find(
                  (sec) =>
                    isAllowedSec(sec) &&
                    evaluateSectionPicAssignment(
                      getTicketSectionState(matchedTicket, sec),
                      loggedInPicUser
                    ).isAssignedToMe
                ) ||
                matchedTicket?.affectedSections.find(
                  (sec) => isAllowedSec(sec) && watchedPicSections.includes(sec)
                ) ||
                (isAllowedSec(watchedPicSection) ? watchedPicSection : null);
              if (assignedSec) {
                setSelectedPicSection(assignedSec);
              }
            }
            setActivePicTaskTicketId(ticketId);
            return;
          }
          handleOpenTicket(ticketId);
        }}
        onDismiss={() => {
          pendingBulletinRef.current = [];
          setBulletinItems([]);
        }}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
