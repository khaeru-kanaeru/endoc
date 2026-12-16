import {
  collection,
  deleteDoc,
  doc,
  DocumentData,
  FieldPath,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  Query,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  BackupTicketRecord,
  CredentialSession,
  EngSectionId,
  Role,
  SectionTaskState,
  SectionTaskStatus,
  ThreadMessage,
  ThreadMessageKind,
  ThreadParticipantRole,
  Ticket,
  TicketPriority,
  TicketStatus,
  Workspace,
  WorkspaceMember,
} from '../types/ngflow';
import {
  createEmptySectionState,
  DEFAULT_ENG_CODE,
  DEFAULT_PIC_ENG_CODE,
  DEFAULT_PROD_CODE,
  DEFAULT_WORKSPACE_ID,
  extractTagsFromText,
  FALLBACK_TAG,
  generateEntityId,
  generateSixDigitPin,
  generateWorkspaceId,
  groupMessagesIntoRounds,
  isValidEngSectionId,
  matchesSmartQuery,
  parseRevisionBody,
  REVISION_BODY_PREFIX,
  sanitizeId,
} from '../utils/ngflow';

function timestampToMs(val: unknown): number | null {
  if (!val) return null;
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  if (typeof val === 'object' && val !== null && 'toMillis' in val) {
    const fn = (val as { toMillis?: () => number }).toMillis;
    if (typeof fn === 'function') return fn();
  }
  return null;
}

function makePreview(text: string): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, 260);
}

function mapTicketDoc(data: DocumentData): Ticket {
  const priority: TicketPriority =
    data.priority === 'critical' || data.priority === 'high' ? data.priority : 'normal';
  const status: TicketStatus =
    data.status === 'solved' || data.status === 'need_info' ? data.status : 'pending';

  const reportedAtMs =
    typeof data.reportedAtMs === 'number' && data.reportedAtMs > 0
      ? data.reportedAtMs
      : timestampToMs(data.createdAt) || Date.now();
  const validatedAtMs =
    typeof data.validatedAtMs === 'number' && data.validatedAtMs > 0
      ? data.validatedAtMs
      : timestampToMs(data.validatedAt);
  const revisionRequestedAtMs = timestampToMs(data.revisionRequestedAt);

  const rawText = String(data.rawText || '');
  const revisionNote = String(data.revisionNote || '');
  const revisionReply = String(data.revisionReply || '');
  const engSolution = String(data.engSolution || '');
  const prodPic = String(data.prodPic || '');
  const engPic = String(data.engPic || '');
  const revisionRequestedBy = String(data.revisionRequestedBy || '');

  const inferredSenderRole: ThreadParticipantRole =
    data.lastSenderRole === 'engineering' || data.lastSenderRole === 'produksi'
      ? data.lastSenderRole
      : status === 'solved' || status === 'need_info'
        ? 'engineering'
        : 'produksi';

  const inferredSenderName =
    typeof data.lastSenderName === 'string' && data.lastSenderName.trim()
      ? data.lastSenderName
      : inferredSenderRole === 'engineering'
        ? engPic || revisionRequestedBy || 'Engineering'
        : prodPic || 'Produksi';

  const inferredPreview =
    typeof data.lastMessagePreview === 'string' && data.lastMessagePreview.trim()
      ? data.lastMessagePreview
      : makePreview(
          status === 'solved' && engSolution
            ? engSolution
            : status === 'need_info' && revisionNote
              ? revisionNote
              : revisionReply || rawText
        );

  const inferredLastAtMs =
    typeof data.lastMessageAtMs === 'number' && data.lastMessageAtMs > 0
      ? data.lastMessageAtMs
      : Math.max(reportedAtMs, revisionRequestedAtMs || 0, validatedAtMs || 0);

  const inferredMessageCount =
    typeof data.messageCount === 'number' && data.messageCount >= 1
      ? data.messageCount
      : 1 + (revisionNote ? 1 : 0) + (revisionReply ? 1 : 0) + (engSolution ? 1 : 0);

  const engViewedAtMs =
    typeof data.engViewedAtMs === 'number' && data.engViewedAtMs > 0
      ? data.engViewedAtMs
      : status === 'need_info' || status === 'solved'
        ? revisionRequestedAtMs || validatedAtMs || reportedAtMs
        : null;

  const prodReceivedAtMs =
    typeof data.prodReceivedAtMs === 'number' && data.prodReceivedAtMs > 0
      ? data.prodReceivedAtMs
      : null;

  const affectedSections: EngSectionId[] = Array.isArray(data.affectedSections)
    ? Array.from(new Set(data.affectedSections.filter(isValidEngSectionId))).slice(0, 9)
    : [];

  const affectedSectionsUpdatedAtMs =
    typeof data.affectedSectionsUpdatedAtMs === 'number' && data.affectedSectionsUpdatedAtMs > 0
      ? data.affectedSectionsUpdatedAtMs
      : null;

  const sectionStates: Partial<Record<EngSectionId, SectionTaskState>> = {};
  const rawStates =
    data.sectionStates && typeof data.sectionStates === 'object' ? data.sectionStates : {};
  for (const sec of affectedSections) {
    const raw = (rawStates as Record<string, Record<string, unknown> | undefined>)[sec];
    if (raw && typeof raw === 'object') {
      const secStatus: SectionTaskStatus =
        raw.status === 'close' || raw.status === 'pending' ? raw.status : 'open';
      const evidencePhotoId = String(raw.evidencePhotoId || '');
      sectionStates[sec] = {
        status: secStatus,
        picName: String(raw.picName || ''),
        note: String(raw.note || ''),
        pendingReason: String(raw.pendingReason || ''),
        hasEvidence: Boolean(raw.hasEvidence && evidencePhotoId),
        evidencePhotoId,
        updatedAtMs:
          typeof raw.updatedAtMs === 'number' && raw.updatedAtMs > 0
            ? raw.updatedAtMs
            : affectedSectionsUpdatedAtMs || reportedAtMs,
        closedAtMs:
          typeof raw.closedAtMs === 'number' && raw.closedAtMs > 0 ? raw.closedAtMs : null,
      };
    } else {
      sectionStates[sec] = createEmptySectionState(affectedSectionsUpdatedAtMs || reportedAtMs);
    }
  }

  return {
    id: String(data.id || ''),
    workspaceId: String(data.workspaceId || ''),
    assyNo: String(data.assyNo || ''),
    cctNo: String(data.cctNo || ''),
    wpNo: String(data.wpNo || ''),
    priority,
    prodPic,
    rawText,
    hasProdPhoto: Boolean(data.hasProdPhoto),
    prodPhotoId: String(data.prodPhotoId || ''),
    status,
    tags: Array.isArray(data.tags) && data.tags.length > 0 ? data.tags.map(String) : [FALLBACK_TAG],
    revisionNote,
    revisionReply,
    revisionRequestedBy,
    revisionRequestedAtMs,
    engPic,
    engSolution,
    hasEngPhoto: Boolean(data.hasEngPhoto),
    engPhotoId: String(data.engPhotoId || ''),
    reportedAtMs,
    engViewedAtMs,
    validatedAtMs,
    prodReceivedAtMs,
    lastSenderRole: inferredSenderRole,
    lastSenderName: inferredSenderName,
    lastMessagePreview: inferredPreview,
    lastMessageAtMs: inferredLastAtMs,
    messageCount: inferredMessageCount,
    solveCount:
      typeof data.solveCount === 'number' && data.solveCount >= 0
        ? data.solveCount
        : status === 'solved'
          ? 1
          : 0,
    attachmentCount:
      typeof data.attachmentCount === 'number' && data.attachmentCount >= 0
        ? data.attachmentCount
        : (Boolean(data.hasProdPhoto) ? 1 : 0) + (Boolean(data.hasEngPhoto) ? 1 : 0),
    unreadForProd:
      typeof data.unreadForProd === 'boolean'
        ? data.unreadForProd
        : status === 'need_info',
    unreadForEng:
      typeof data.unreadForEng === 'boolean'
        ? data.unreadForEng
        : status === 'pending',
    isDeleted: Boolean(data.isDeleted),
    deletedAtMs:
      typeof data.deletedAtMs === 'number' && data.deletedAtMs > 0 ? data.deletedAtMs : null,
    createdByUid: String(data.createdByUid || ''),
    affectedSections,
    sectionStates,
    affectedSectionsUpdatedAtMs,
    affectedSectionsBy: String(data.affectedSectionsBy || ''),
    adminSectionMonitoringPending: Boolean(data.adminSectionMonitoringPending),
    adminSectionPendingNote: String(data.adminSectionPendingNote || ''),
  };
}

function mapThreadMessageDoc(data: DocumentData): ThreadMessage {
  const kind: ThreadMessageKind =
    data.kind === 'report' ||
    data.kind === 'reply' ||
    data.kind === 'need_info' ||
    data.kind === 'solution'
      ? data.kind
      : 'reply';

  const parsed = parseRevisionBody(String(data.body || ''));

  return {
    id: String(data.id || ''),
    workspaceId: String(data.workspaceId || ''),
    ticketId: String(data.ticketId || ''),
    senderRole: data.senderRole === 'engineering' ? 'engineering' : 'produksi',
    senderName: String(data.senderName || ''),
    body: parsed.body,
    kind,
    hasPhoto: Boolean(data.hasPhoto),
    photoId: String(data.photoId || ''),
    sentAtMs:
      typeof data.sentAtMs === 'number' && data.sentAtMs > 0
        ? data.sentAtMs
        : timestampToMs(data.createdAt) || Date.now(),
    isRevision: parsed.isRevision,
  };
}

function mapWorkspaceDoc(data: DocumentData): Workspace {
  return {
    id: String(data.id || ''),
    name: String(data.name || 'Tim Pabrik NG-Flow'),
    prodCode: String(data.prodCode || ''),
    engCode: String(data.engCode || ''),
    picEngCode: String(data.picEngCode || ''),
    createdAtMs: timestampToMs(data.createdAt) || Date.now(),
  };
}

function normalizeDisplayName(raw: string, role: Role): string {
  const cleaned = raw.trim().slice(0, 80);
  if (cleaned) return cleaned;
  if (role === 'engineering') return 'Admin ENG';
  if (role === 'pic_eng') return 'PIC Engineering';
  return 'Operator Produksi';
}

export async function ensureDefaultWorkspaceExists(): Promise<void> {
  const wsRef = doc(db, 'workspaces', DEFAULT_WORKSPACE_ID);
  const wsSnap = await getDoc(wsRef);
  const defaultName = 'Line 01 — Produksi & Engineering';

  if (!wsSnap.exists()) {
    const batch = writeBatch(db);
    batch.set(wsRef, {
      id: DEFAULT_WORKSPACE_ID,
      name: defaultName,
      prodCode: DEFAULT_PROD_CODE,
      engCode: DEFAULT_ENG_CODE,
      picEngCode: DEFAULT_PIC_ENG_CODE,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'credentials', DEFAULT_PROD_CODE), {
      code: DEFAULT_PROD_CODE,
      workspaceId: DEFAULT_WORKSPACE_ID,
      role: 'produksi',
      workspaceName: defaultName,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'credentials', DEFAULT_ENG_CODE), {
      code: DEFAULT_ENG_CODE,
      workspaceId: DEFAULT_WORKSPACE_ID,
      role: 'engineering',
      workspaceName: defaultName,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'credentials', DEFAULT_PIC_ENG_CODE), {
      code: DEFAULT_PIC_ENG_CODE,
      workspaceId: DEFAULT_WORKSPACE_ID,
      role: 'pic_eng',
      workspaceName: defaultName,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return;
  }

  // Legacy upgrade: backfill picEngCode on existing default workspace if missing
  const existingData = wsSnap.data();
  const currentPicCode = String(existingData.picEngCode || '');
  if (!currentPicCode) {
    const picCredSnap = await getDoc(doc(db, 'credentials', DEFAULT_PIC_ENG_CODE));
    const batch = writeBatch(db);
    batch.update(wsRef, { picEngCode: DEFAULT_PIC_ENG_CODE });
    if (!picCredSnap.exists()) {
      batch.set(doc(db, 'credentials', DEFAULT_PIC_ENG_CODE), {
        code: DEFAULT_PIC_ENG_CODE,
        workspaceId: DEFAULT_WORKSPACE_ID,
        role: 'pic_eng',
        workspaceName: String(existingData.name || defaultName),
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
  }
}

async function upsertWorkspaceMember(
  workspaceId: string,
  sessionId: string,
  displayName: string,
  activeRole: Role,
  actorCode: string
): Promise<void> {
  const memberRef = doc(db, 'workspaces', workspaceId, 'members', sessionId);
  const memberSnap = await getDoc(memberRef);

  if (memberSnap.exists()) {
    await updateDoc(memberRef, {
      displayName,
      activeRole,
      actorCode,
      updatedAt: serverTimestamp(),
    });
  } else {
    await setDoc(memberRef, {
      uid: sessionId,
      workspaceId,
      displayName,
      activeRole,
      actorCode,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
}

export async function authenticateWithCredentialCode(
  rawCode: string,
  displayNameInput: string,
  sessionId: string
): Promise<{ workspace: Workspace; session: CredentialSession } | null> {
  const code = rawCode.replace(/\D/g, '').slice(0, 6);
  if (!/^[0-9]{6}$/.test(code)) {
    return null;
  }

  const credPath = `credentials/${code}`;
  try {
    if (
      code === DEFAULT_PROD_CODE ||
      code === DEFAULT_ENG_CODE ||
      code === DEFAULT_PIC_ENG_CODE
    ) {
      const checkSnap = await getDoc(doc(db, 'credentials', code));
      if (!checkSnap.exists()) {
        await ensureDefaultWorkspaceExists();
      }
    }

    const credSnap = await getDoc(doc(db, 'credentials', code));
    if (!credSnap.exists()) {
      return null;
    }

    const credData = credSnap.data();
    const workspaceId = String(credData.workspaceId || '');
    const role: Role =
      credData.role === 'engineering'
        ? 'engineering'
        : credData.role === 'pic_eng'
          ? 'pic_eng'
          : 'produksi';

    const wsSnap = await getDoc(doc(db, 'workspaces', workspaceId));
    if (!wsSnap.exists()) {
      return null;
    }

    let workspace = mapWorkspaceDoc(wsSnap.data());
    if (!workspace.picEngCode && workspace.id === DEFAULT_WORKSPACE_ID) {
      await ensureDefaultWorkspaceExists();
      const refreshedWs = await getDoc(doc(db, 'workspaces', workspaceId));
      if (refreshedWs.exists()) {
        workspace = mapWorkspaceDoc(refreshedWs.data());
      }
    }
    const displayName = normalizeDisplayName(displayNameInput, role);

    await upsertWorkspaceMember(workspace.id, sessionId, displayName, role, code);

    return {
      workspace,
      session: {
        code,
        role,
        workspaceId: workspace.id,
        displayName,
        savedPic: '',
        sessionId,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, credPath);
  }
}

async function allocateUniquePin(excludePins: string[] = []): Promise<string> {
  const excluded = new Set(excludePins.filter(Boolean));
  for (let attempt = 0; attempt < 25; attempt++) {
    const candidate = generateSixDigitPin();
    if (excluded.has(candidate)) continue;
    const existingSnap = await getDoc(doc(db, 'credentials', candidate));
    if (!existingSnap.exists()) {
      return candidate;
    }
  }
  throw new Error('Gagal menghasilkan kode kredensial 6 digit unik. Coba lagi.');
}

export async function createWorkspaceWithCredentials(
  name: string,
  initialRole: Role,
  displayNameInput: string,
  sessionId: string
): Promise<{ workspace: Workspace; session: CredentialSession }> {
  const wsId = generateWorkspaceId();
  const cleanName = name.trim().slice(0, 80) || 'Tim Pabrik NG-Flow';
  const wsPath = `workspaces/${wsId}`;

  try {
    const prodCode = await allocateUniquePin();
    const engCode = await allocateUniquePin([prodCode]);
    const picEngCode = await allocateUniquePin([prodCode, engCode]);

    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', wsId), {
      id: wsId,
      name: cleanName,
      prodCode,
      engCode,
      picEngCode,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'credentials', prodCode), {
      code: prodCode,
      workspaceId: wsId,
      role: 'produksi',
      workspaceName: cleanName,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'credentials', engCode), {
      code: engCode,
      workspaceId: wsId,
      role: 'engineering',
      workspaceName: cleanName,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'credentials', picEngCode), {
      code: picEngCode,
      workspaceId: wsId,
      role: 'pic_eng',
      workspaceName: cleanName,
      createdAt: serverTimestamp(),
    });
    await batch.commit();

    const activeCode =
      initialRole === 'engineering'
        ? engCode
        : initialRole === 'pic_eng'
          ? picEngCode
          : prodCode;
    const displayName = normalizeDisplayName(displayNameInput, initialRole);
    await upsertWorkspaceMember(wsId, sessionId, displayName, initialRole, activeCode);

    return {
      workspace: {
        id: wsId,
        name: cleanName,
        prodCode,
        engCode,
        picEngCode,
        createdAtMs: Date.now(),
      },
      session: {
        code: activeCode,
        role: initialRole,
        workspaceId: wsId,
        displayName,
        savedPic: '',
        sessionId,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, wsPath);
  }
}

export function subscribeWorkspaceTickets(
  workspaceId: string,
  onTickets: (tickets: Ticket[]) => void,
  onError: (error: Error) => void
): () => void {
  const path = `workspaces/${workspaceId}/tickets`;
  const q = query(
    collection(db, 'workspaces', workspaceId, 'tickets'),
    where('workspaceId', '==', workspaceId),
    limit(200)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => mapTicketDoc(d.data()));
      onTickets(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeTicketMessages(
  workspaceId: string,
  ticketId: string,
  onMessages: (messages: ThreadMessage[]) => void
): () => void {
  const path = `workspaces/${workspaceId}/tickets/${ticketId}/messages`;
  const q = query(
    collection(db, 'workspaces', workspaceId, 'tickets', ticketId, 'messages'),
    where('workspaceId', '==', workspaceId),
    where('ticketId', '==', ticketId),
    limit(100)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => mapThreadMessageDoc(d.data()))
        .sort((a, b) => a.sentAtMs - b.sentAtMs);
      onMessages(list);
    },
    (error) => {
      console.error('Messages listener error at', path, error);
    }
  );
}

export function subscribeWorkspaceMembers(
  workspaceId: string,
  onMembers: (members: WorkspaceMember[]) => void
): () => void {
  const path = `workspaces/${workspaceId}/members`;
  const q = query(
    collection(db, 'workspaces', workspaceId, 'members'),
    where('workspaceId', '==', workspaceId),
    limit(50)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list: WorkspaceMember[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          uid: String(data.uid || d.id),
          workspaceId: String(data.workspaceId || workspaceId),
          displayName: String(data.displayName || 'Anggota'),
          activeRole:
            data.activeRole === 'pic_eng'
              ? 'pic_eng'
              : data.activeRole === 'engineering'
                ? 'engineering'
                : 'produksi',
        };
      });
      onMembers(list);
    },
    (error) => {
      console.error('Members listener error at', path, error);
    }
  );
}

export async function fetchTicketPhoto(
  workspaceId: string,
  photoId: string
): Promise<string | null> {
  const path = `workspaces/${workspaceId}/ticketPhotos/${photoId}`;
  try {
    const snap = await getDoc(doc(db, 'workspaces', workspaceId, 'ticketPhotos', photoId));
    if (!snap.exists()) return null;
    const data = snap.data();
    return typeof data.dataUrl === 'string' ? data.dataUrl : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

async function uploadPhotoDoc(
  workspaceId: string,
  sessionId: string,
  actorCode: string,
  ticketId: string,
  kind: 'prod' | 'eng' | 'evidence',
  dataUrl: string
): Promise<string> {
  const photoId = generateEntityId(`PH-${kind.toUpperCase()}`);
  const path = `workspaces/${workspaceId}/ticketPhotos/${photoId}`;
  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'ticketPhotos', photoId), {
      id: photoId,
      workspaceId,
      ticketId,
      kind,
      dataUrl,
      actorCode,
      uploadedByUid: sessionId,
      createdAt: serverTimestamp(),
    });
    return photoId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markTicketReadInFirestore(
  workspaceId: string,
  ticket: Ticket,
  role: Role,
  actorCode: string
): Promise<{ engViewedAtMs?: number; prodReceivedAtMs?: number } | null> {
  if (ticket.isDeleted || role === 'pic_eng') return null;
  const path = `workspaces/${workspaceId}/tickets/${ticket.id}`;
  try {
    if (role === 'produksi') {
      const needsReceivedStamp = ticket.status === 'solved' && !ticket.prodReceivedAtMs;
      if (!ticket.unreadForProd && !needsReceivedStamp) return null;

      const stampMs = Date.now();
      const updatePayload: Record<string, unknown> = {
        unreadForProd: false,
        actorCode,
        updatedAt: serverTimestamp(),
      };
      if (needsReceivedStamp) {
        updatePayload.prodReceivedAtMs = stampMs;
      }
      await updateDoc(doc(db, 'workspaces', workspaceId, 'tickets', ticket.id), updatePayload);
      return needsReceivedStamp ? { prodReceivedAtMs: stampMs } : {};
    } else {
      const needsEngViewedStamp = !ticket.engViewedAtMs;
      if (!ticket.unreadForEng && !needsEngViewedStamp) return null;

      const stampMs = Date.now();
      const updatePayload: Record<string, unknown> = {
        unreadForEng: false,
        actorCode,
        updatedAt: serverTimestamp(),
      };
      if (needsEngViewedStamp) {
        updatePayload.engViewedAtMs = stampMs;
      }
      await updateDoc(doc(db, 'workspaces', workspaceId, 'tickets', ticket.id), updatePayload);
      return needsEngViewedStamp ? { engViewedAtMs: stampMs } : {};
    }
  } catch (error) {
    console.warn('Mark read failed at', path, error);
    return null;
  }
}

export async function createTicketInFirestore(
  workspaceId: string,
  sessionId: string,
  actorCode: string,
  payload: {
    assyNo: string;
    cctNo: string;
    wpNo: string;
    priority: TicketPriority;
    prodPic: string;
    rawText: string;
    tags: string[];
    prodPhotoDataUrl: string | null;
  }
): Promise<{ ticketId: string; prodPhotoId: string }> {
  const ticketId = generateEntityId('NG');
  const messageId = generateEntityId('MSG');
  const ticketPath = `workspaces/${workspaceId}/tickets/${ticketId}`;
  const now = Date.now();

  let prodPhotoId = '';
  if (payload.prodPhotoDataUrl) {
    prodPhotoId = await uploadPhotoDoc(
      workspaceId,
      sessionId,
      actorCode,
      ticketId,
      'prod',
      payload.prodPhotoDataUrl
    );
  }

  const cleanTags =
    payload.tags.length > 0
      ? payload.tags.slice(0, 10).map((t) => t.trim().slice(0, 60)).filter(Boolean)
      : [FALLBACK_TAG];
  const cleanRaw = payload.rawText.trim().slice(0, 2000);
  const cleanProdPic = payload.prodPic.trim().slice(0, 80);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', workspaceId, 'tickets', ticketId), {
      id: ticketId,
      workspaceId,
      assyNo: payload.assyNo.trim().slice(0, 60),
      cctNo: payload.cctNo.trim().slice(0, 60),
      wpNo: payload.wpNo.trim().slice(0, 40),
      priority: payload.priority,
      prodPic: cleanProdPic,
      rawText: cleanRaw,
      hasProdPhoto: Boolean(prodPhotoId),
      prodPhotoId,
      status: 'pending',
      tags: cleanTags.length > 0 ? cleanTags : [FALLBACK_TAG],
      revisionNote: '',
      revisionReply: '',
      revisionRequestedBy: '',
      revisionRequestedAt: null,
      engPic: '',
      engSolution: '',
      hasEngPhoto: false,
      engPhotoId: '',
      reportedAtMs: now,
      engViewedAtMs: null,
      validatedAtMs: null,
      validatedAt: null,
      prodReceivedAtMs: null,
      lastSenderRole: 'produksi',
      lastSenderName: cleanProdPic,
      lastMessagePreview: makePreview(cleanRaw),
      lastMessageAtMs: now,
      messageCount: 1,
      solveCount: 0,
      attachmentCount: prodPhotoId ? 1 : 0,
      unreadForProd: false,
      unreadForEng: true,
      isDeleted: false,
      deletedAtMs: null,
      affectedSections: [],
      sectionStates: {},
      affectedSectionsUpdatedAtMs: null,
      affectedSectionsBy: '',
      adminSectionMonitoringPending: false,
      adminSectionPendingNote: '',
      actorCode,
      createdByUid: sessionId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'workspaces', workspaceId, 'tickets', ticketId, 'messages', messageId), {
      id: messageId,
      workspaceId,
      ticketId,
      senderRole: 'produksi',
      senderName: cleanProdPic,
      body: cleanRaw,
      kind: 'report',
      hasPhoto: Boolean(prodPhotoId),
      photoId: prodPhotoId,
      sentAtMs: now,
      actorCode,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return { ticketId, prodPhotoId };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, ticketPath);
  }
}

export async function requestTicketRevision(
  workspaceId: string,
  sessionId: string,
  ticket: Ticket,
  actorCode: string,
  payload: {
    revisionRequestedBy: string;
    revisionNote: string;
    photoDataUrl?: string | null;
    keepPhotoId?: string;
    isRevision?: boolean;
    existingMessages?: ThreadMessage[];
  }
): Promise<{ newPhotoId: string | null }> {
  if (ticket.status === 'solved') {
    throw new Error('Masalah yang sudah berstatus Solved tidak dapat direvisi lagi.');
  }
  const path = `workspaces/${workspaceId}/tickets/${ticket.id}`;
  const messageId = generateEntityId('MSG');
  const now = Date.now();
  const cleanNote = payload.revisionNote.trim().slice(0, 1000);
  const cleanSender = payload.revisionRequestedBy.trim().slice(0, 80) || 'Engineering';

  let newPhotoId: string | null = null;
  if (payload.photoDataUrl) {
    newPhotoId = await uploadPhotoDoc(
      workspaceId,
      sessionId,
      actorCode,
      ticket.id,
      'eng',
      payload.photoDataUrl
    );
  }

  const effectivePhotoId = newPhotoId || payload.keepPhotoId || '';
  const hasPersistedEngNeedInfo = (payload.existingMessages || []).some(
    (m) => m.senderRole === 'engineering' && m.kind === 'need_info'
  );
  const shouldBackfillLegacyNeedInfo =
    Boolean(ticket.revisionNote.trim()) && !hasPersistedEngNeedInfo;
  const markAsRevision =
    payload.isRevision !== undefined
      ? Boolean(payload.isRevision)
      : hasPersistedEngNeedInfo || shouldBackfillLegacyNeedInfo;
  const storedBody = (markAsRevision ? `${REVISION_BODY_PREFIX}${cleanNote}` : cleanNote).slice(
    0,
    3000
  );
  const addedMessageCount = shouldBackfillLegacyNeedInfo ? 2 : 1;

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'workspaces', workspaceId, 'tickets', ticket.id), {
      status: 'need_info',
      revisionNote: cleanNote,
      revisionRequestedBy: cleanSender,
      revisionRequestedAt: serverTimestamp(),
      engViewedAtMs: ticket.engViewedAtMs || now,
      lastSenderRole: 'engineering',
      lastSenderName: cleanSender,
      lastMessagePreview: makePreview(cleanNote),
      lastMessageAtMs: now,
      messageCount: Math.min(500, (ticket.messageCount || 1) + addedMessageCount),
      attachmentCount: Math.min(200, (ticket.attachmentCount || 0) + (newPhotoId ? 1 : 0)),
      unreadForProd: true,
      unreadForEng: false,
      actorCode,
      updatedAt: serverTimestamp(),
    });

    if (shouldBackfillLegacyNeedInfo) {
      const legacyId = generateEntityId('MSG');
      batch.set(doc(db, 'workspaces', workspaceId, 'tickets', ticket.id, 'messages', legacyId), {
        id: legacyId,
        workspaceId,
        ticketId: ticket.id,
        senderRole: 'engineering',
        senderName: (ticket.revisionRequestedBy || ticket.engPic || 'Engineering').slice(0, 80),
        body: ticket.revisionNote.trim().slice(0, 3000),
        kind: 'need_info',
        hasPhoto: false,
        photoId: '',
        sentAtMs: ticket.revisionRequestedAtMs || Math.max(1, now - 2000),
        actorCode,
        createdAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'workspaces', workspaceId, 'tickets', ticket.id, 'messages', messageId), {
      id: messageId,
      workspaceId,
      ticketId: ticket.id,
      senderRole: 'engineering',
      senderName: cleanSender,
      body: storedBody,
      kind: 'need_info',
      hasPhoto: Boolean(effectivePhotoId),
      photoId: effectivePhotoId,
      sentAtMs: now,
      actorCode,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return { newPhotoId };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function submitProductionClarification(
  workspaceId: string,
  sessionId: string,
  actorCode: string,
  ticket: Ticket,
  payload: {
    senderName?: string;
    rawText: string;
    revisionReply: string;
    priority: TicketPriority;
    tags: string[];
    newProdPhotoDataUrl: string | null;
    removeProdPhoto: boolean;
    keepPhotoId?: string;
    isRevision?: boolean;
    existingMessages?: ThreadMessage[];
  }
): Promise<{ newProdPhotoId: string | null }> {
  if (ticket.status === 'solved' && payload.isRevision) {
    throw new Error('Masalah yang sudah berstatus Solved tidak dapat diedit revisi.');
  }
  const path = `workspaces/${workspaceId}/tickets/${ticket.id}`;
  const messageId = generateEntityId('MSG');
  const now = Date.now();
  let prodPhotoId = payload.keepPhotoId !== undefined ? payload.keepPhotoId : ticket.prodPhotoId;
  let hasProdPhoto = Boolean(prodPhotoId);
  let newProdPhotoId: string | null = null;

  if (payload.newProdPhotoDataUrl) {
    prodPhotoId = await uploadPhotoDoc(
      workspaceId,
      sessionId,
      actorCode,
      ticket.id,
      'prod',
      payload.newProdPhotoDataUrl
    );
    hasProdPhoto = true;
    newProdPhotoId = prodPhotoId;
  } else if (payload.removeProdPhoto) {
    prodPhotoId = '';
    hasProdPhoto = false;
  }

  const cleanTags =
    payload.tags.length > 0
      ? payload.tags.slice(0, 10).map((t) => t.trim().slice(0, 60)).filter(Boolean)
      : [FALLBACK_TAG];
  const cleanReply = payload.revisionReply.trim().slice(0, 1500);
  const cleanSender = (payload.senderName || ticket.prodPic || 'Produksi').trim().slice(0, 80);
  const nextAttachmentCount = Math.min(
    200,
    (ticket.attachmentCount || 0) + (newProdPhotoId ? 1 : 0)
  );
  const isReopenFromSolved = ticket.status === 'solved';
  const roundsForLock = groupMessagesIntoRounds(ticket, payload.existingMessages || []);
  const latestRoundForLock = roundsForLock[roundsForLock.length - 1] || null;
  const isLockedAfterEngResponse =
    isReopenFromSolved ||
    ticket.status === 'need_info' ||
    Boolean(latestRoundForLock && latestRoundForLock.engMessages.length > 0);

  const hasPersistedReport = (payload.existingMessages || []).some((m) => m.kind === 'report');
  const shouldBackfillLegacyReport = !hasPersistedReport && Boolean(ticket.rawText.trim());
  const addedMessageCount = shouldBackfillLegacyReport ? 2 : 1;
  const markAsRevision = !isLockedAfterEngResponse && Boolean(payload.isRevision);
  const storedBody = (markAsRevision ? `${REVISION_BODY_PREFIX}${cleanReply}` : cleanReply).slice(
    0,
    3000
  );
  const effectiveHasProdPhoto = isLockedAfterEngResponse
    ? ticket.hasProdPhoto || Boolean(newProdPhotoId)
    : hasProdPhoto;
  const effectiveProdPhotoId = isLockedAfterEngResponse
    ? newProdPhotoId || ticket.prodPhotoId
    : prodPhotoId;
  const msgPhotoId = newProdPhotoId || (markAsRevision && effectiveHasProdPhoto ? effectiveProdPhotoId : '');

  try {
    const batch = writeBatch(db);
    if (isReopenFromSolved) {
      batch.update(doc(db, 'workspaces', workspaceId, 'tickets', ticket.id), {
        status: 'pending',
        revisionReply: cleanReply,
        priority: payload.priority,
        tags: cleanTags.length > 0 ? cleanTags : [FALLBACK_TAG],
        hasProdPhoto,
        prodPhotoId,
        engViewedAtMs: null,
        prodReceivedAtMs: null,
        lastSenderRole: 'produksi',
        lastSenderName: cleanSender,
        lastMessagePreview: makePreview(cleanReply),
        lastMessageAtMs: now,
        messageCount: Math.min(500, (ticket.messageCount || 1) + addedMessageCount),
        attachmentCount: nextAttachmentCount,
        unreadForProd: false,
        unreadForEng: true,
        actorCode,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(doc(db, 'workspaces', workspaceId, 'tickets', ticket.id), {
        status: 'pending',
        rawText: isLockedAfterEngResponse
          ? ticket.rawText
          : payload.rawText.trim().slice(0, 2000),
        revisionReply: cleanReply,
        priority: isLockedAfterEngResponse ? ticket.priority : payload.priority,
        tags: cleanTags.length > 0 ? cleanTags : [FALLBACK_TAG],
        hasProdPhoto: effectiveHasProdPhoto,
        prodPhotoId: effectiveProdPhotoId,
        lastSenderRole: 'produksi',
        lastSenderName: cleanSender,
        lastMessagePreview: makePreview(cleanReply || payload.rawText),
        lastMessageAtMs: now,
        messageCount: Math.min(500, (ticket.messageCount || 1) + addedMessageCount),
        attachmentCount: nextAttachmentCount,
        unreadForProd: false,
        unreadForEng: true,
        actorCode,
        updatedAt: serverTimestamp(),
      });
    }

    if (shouldBackfillLegacyReport) {
      const legacyReportId = generateEntityId('MSG');
      batch.set(
        doc(db, 'workspaces', workspaceId, 'tickets', ticket.id, 'messages', legacyReportId),
        {
          id: legacyReportId,
          workspaceId,
          ticketId: ticket.id,
          senderRole: 'produksi',
          senderName: (ticket.prodPic || 'Produksi').slice(0, 80),
          body: ticket.rawText.trim().slice(0, 3000),
          kind: 'report',
          hasPhoto: Boolean(ticket.hasProdPhoto && ticket.prodPhotoId),
          photoId: ticket.hasProdPhoto ? ticket.prodPhotoId : '',
          sentAtMs: ticket.reportedAtMs || Math.max(1, now - 5000),
          actorCode,
          createdAt: serverTimestamp(),
        }
      );
    }

    batch.set(doc(db, 'workspaces', workspaceId, 'tickets', ticket.id, 'messages', messageId), {
      id: messageId,
      workspaceId,
      ticketId: ticket.id,
      senderRole: 'produksi',
      senderName: cleanSender,
      body: storedBody,
      kind: 'reply',
      hasPhoto: Boolean(msgPhotoId),
      photoId: msgPhotoId,
      sentAtMs: now,
      actorCode,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return { newProdPhotoId };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function validateAndSolveTicket(
  workspaceId: string,
  sessionId: string,
  actorCode: string,
  ticket: Ticket,
  payload: {
    engPic: string;
    engSolution: string;
    tags: string[];
    engPhotoDataUrl: string | null;
    keepExistingEngPhoto: boolean;
    keepPhotoId?: string;
    isRevision?: boolean;
    existingMessages?: ThreadMessage[];
  }
): Promise<{ newEngPhotoId: string | null }> {
  if (ticket.status === 'solved') {
    throw new Error('Masalah yang sudah berstatus Solved tidak dapat direvisi lagi.');
  }
  const path = `workspaces/${workspaceId}/tickets/${ticket.id}`;
  const messageId = generateEntityId('MSG');
  const now = Date.now();
  const basePhotoId = payload.keepPhotoId || ticket.engPhotoId;
  let engPhotoId = payload.keepExistingEngPhoto ? basePhotoId : '';
  let hasEngPhoto = payload.keepExistingEngPhoto && Boolean(basePhotoId);
  let newEngPhotoId: string | null = null;

  if (payload.engPhotoDataUrl) {
    engPhotoId = await uploadPhotoDoc(
      workspaceId,
      sessionId,
      actorCode,
      ticket.id,
      'eng',
      payload.engPhotoDataUrl
    );
    hasEngPhoto = true;
    newEngPhotoId = engPhotoId;
  }

  const cleanTags =
    payload.tags.length > 0
      ? payload.tags.slice(0, 10).map((t) => t.trim().slice(0, 60)).filter(Boolean)
      : [FALLBACK_TAG];
  const cleanEngPic = payload.engPic.trim().slice(0, 80);
  const cleanSolution = payload.engSolution.trim().slice(0, 2900);

  const hasPersistedEngSolution = (payload.existingMessages || []).some(
    (m) => m.senderRole === 'engineering' && m.kind === 'solution'
  );
  const shouldBackfillLegacySolution =
    Boolean(ticket.engSolution.trim()) && !hasPersistedEngSolution;
  const markAsRevision =
    payload.isRevision !== undefined
      ? Boolean(payload.isRevision)
      : hasPersistedEngSolution || shouldBackfillLegacySolution;
  const storedBody = (
    markAsRevision ? `${REVISION_BODY_PREFIX}${cleanSolution}` : cleanSolution
  ).slice(0, 3000);
  const addedMessageCount = shouldBackfillLegacySolution ? 2 : 1;

  const nextSolveCount = Math.min(100, (ticket.solveCount || 0) + 1);
  const nextAttachmentCount = Math.min(
    200,
    (ticket.attachmentCount || 0) + (newEngPhotoId ? 1 : 0)
  );

  const baseFields = {
    engPic: cleanEngPic,
    engSolution: cleanSolution,
    tags: cleanTags.length > 0 ? cleanTags : [FALLBACK_TAG],
    hasEngPhoto,
    engPhotoId,
    validatedAt: serverTimestamp(),
    validatedAtMs: now,
    prodReceivedAtMs: null,
    lastSenderRole: 'engineering',
    lastSenderName: cleanEngPic,
    lastMessagePreview: makePreview(cleanSolution),
    lastMessageAtMs: now,
    messageCount: Math.min(500, (ticket.messageCount || 1) + addedMessageCount),
    solveCount: nextSolveCount,
    attachmentCount: nextAttachmentCount,
    unreadForProd: true,
    unreadForEng: false,
    actorCode,
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'workspaces', workspaceId, 'tickets', ticket.id), {
      status: 'solved',
      engViewedAtMs: ticket.engViewedAtMs || now,
      ...baseFields,
    });

    if (shouldBackfillLegacySolution) {
      const legacySolId = generateEntityId('MSG');
      batch.set(doc(db, 'workspaces', workspaceId, 'tickets', ticket.id, 'messages', legacySolId), {
        id: legacySolId,
        workspaceId,
        ticketId: ticket.id,
        senderRole: 'engineering',
        senderName: (ticket.engPic || 'Engineering').slice(0, 80),
        body: ticket.engSolution.trim().slice(0, 3000),
        kind: 'solution',
        hasPhoto: Boolean(ticket.hasEngPhoto && ticket.engPhotoId),
        photoId: ticket.hasEngPhoto ? ticket.engPhotoId : '',
        sentAtMs: ticket.validatedAtMs || Math.max(1, now - 3000),
        actorCode,
        createdAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'workspaces', workspaceId, 'tickets', ticket.id, 'messages', messageId), {
      id: messageId,
      workspaceId,
      ticketId: ticket.id,
      senderRole: 'engineering',
      senderName: cleanEngPic,
      body: storedBody,
      kind: 'solution',
      hasPhoto: Boolean(newEngPhotoId || (hasEngPhoto && engPhotoId)),
      photoId: newEngPhotoId || (hasEngPhoto ? engPhotoId : ''),
      sentAtMs: now,
      actorCode,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return { newEngPhotoId };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function assignTicketAffectedSectionsInFirestore(
  workspaceId: string,
  ticket: Ticket,
  actorCode: string,
  adminPicName: string,
  selectedSections: EngSectionId[]
): Promise<void> {
  const path = `workspaces/${workspaceId}/tickets/${ticket.id}`;
  const now = Date.now();
  const dedupedSections: EngSectionId[] = Array.from(
    new Set(selectedSections.filter(isValidEngSectionId))
  ).slice(0, 9);

  const nextSectionStates: Partial<Record<EngSectionId, SectionTaskState>> = {};
  for (const sec of dedupedSections) {
    const existing = ticket.sectionStates?.[sec];
    nextSectionStates[sec] = existing
      ? { ...existing }
      : createEmptySectionState(now);
  }

  const cleanAdminPic = adminPicName.trim().slice(0, 80) || ticket.engPic || 'Admin ENG';

  try {
    await updateDoc(doc(db, 'workspaces', workspaceId, 'tickets', ticket.id), {
      affectedSections: dedupedSections,
      sectionStates: nextSectionStates,
      affectedSectionsUpdatedAtMs: now,
      affectedSectionsBy: cleanAdminPic,
      engViewedAtMs: ticket.engViewedAtMs || now,
      unreadForEng: false,
      actorCode,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleAdminMonitoringPendingInFirestore(
  workspaceId: string,
  ticketId: string,
  actorCode: string,
  pending: boolean,
  pendingNote: string
): Promise<void> {
  const path = `workspaces/${workspaceId}/tickets/${ticketId}`;
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId, 'tickets', ticketId), {
      adminSectionMonitoringPending: pending,
      adminSectionPendingNote: pending ? pendingNote.trim().slice(0, 500) : '',
      actorCode,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updatePicSectionTaskInFirestore(
  workspaceId: string,
  sessionId: string,
  actorCode: string,
  ticket: Ticket,
  sectionId: EngSectionId,
  payload: {
    status: SectionTaskStatus;
    picName: string;
    note: string;
    pendingReason: string;
    evidencePhotoDataUrl: string | null;
    keepExistingEvidence: boolean;
  }
): Promise<{ newEvidencePhotoId: string | null; nextState: SectionTaskState }> {
  const path = `workspaces/${workspaceId}/tickets/${ticket.id}`;
  const prevState = ticket.sectionStates?.[sectionId] || createEmptySectionState(ticket.reportedAtMs);
  const now = Date.now();

  let evidencePhotoId = payload.keepExistingEvidence ? prevState.evidencePhotoId : '';
  let hasEvidence = payload.keepExistingEvidence && Boolean(prevState.evidencePhotoId);
  let newEvidencePhotoId: string | null = null;

  if (payload.evidencePhotoDataUrl) {
    evidencePhotoId = await uploadPhotoDoc(
      workspaceId,
      sessionId,
      actorCode,
      ticket.id,
      'evidence',
      payload.evidencePhotoDataUrl
    );
    hasEvidence = true;
    newEvidencePhotoId = evidencePhotoId;
  }

  const nextState: SectionTaskState = {
    status: payload.status,
    picName: payload.picName.trim().slice(0, 80),
    note: payload.note.trim().slice(0, 1500),
    pendingReason: payload.status === 'pending' ? payload.pendingReason.trim().slice(0, 500) : '',
    hasEvidence,
    evidencePhotoId,
    updatedAtMs: now,
    closedAtMs: payload.status === 'close' ? prevState.closedAtMs || now : null,
  };

  const nextAttachmentCount = Math.min(
    200,
    (ticket.attachmentCount || 0) + (newEvidencePhotoId ? 1 : 0)
  );

  try {
    await updateDoc(
      doc(db, 'workspaces', workspaceId, 'tickets', ticket.id),
      new FieldPath('sectionStates', sectionId),
      nextState,
      'attachmentCount',
      nextAttachmentCount,
      'actorCode',
      actorCode,
      'updatedAt',
      serverTimestamp()
    );
    return { newEvidencePhotoId, nextState };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function moveTicketToTrashInFirestore(
  workspaceId: string,
  ticketId: string,
  actorCode: string
): Promise<void> {
  const path = `workspaces/${workspaceId}/tickets/${ticketId}`;
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId, 'tickets', ticketId), {
      isDeleted: true,
      deletedAtMs: Date.now(),
      actorCode,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function restoreTicketFromTrashInFirestore(
  workspaceId: string,
  ticketId: string,
  actorCode: string
): Promise<void> {
  const path = `workspaces/${workspaceId}/tickets/${ticketId}`;
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId, 'tickets', ticketId), {
      isDeleted: false,
      deletedAtMs: null,
      actorCode,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTicketInFirestore(
  workspaceId: string,
  ticketId: string
): Promise<void> {
  const path = `workspaces/${workspaceId}/tickets/${ticketId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'tickets', ticketId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function emptyTrashInFirestore(
  workspaceId: string,
  ticketIds: string[]
): Promise<number> {
  const targets = ticketIds.slice(0, 100);
  if (targets.length === 0) return 0;
  const path = `workspaces/${workspaceId}/tickets`;
  try {
    const batch = writeBatch(db);
    for (const id of targets) {
      batch.delete(doc(db, 'workspaces', workspaceId, 'tickets', id));
    }
    await batch.commit();
    return targets.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function restoreDeletedTicketInFirestore(
  workspaceId: string,
  sessionId: string,
  actorCode: string,
  ticket: Ticket
): Promise<void> {
  const path = `workspaces/${workspaceId}/tickets/${ticket.id}`;
  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'tickets', ticket.id), {
      id: ticket.id,
      workspaceId,
      assyNo: ticket.assyNo.slice(0, 60),
      cctNo: ticket.cctNo.slice(0, 60),
      wpNo: ticket.wpNo.slice(0, 40),
      priority: ticket.priority,
      prodPic: ticket.prodPic.slice(0, 80),
      rawText: ticket.rawText.slice(0, 2000),
      hasProdPhoto: ticket.hasProdPhoto,
      prodPhotoId: ticket.prodPhotoId,
      status: ticket.status,
      tags: ticket.tags.length > 0 ? ticket.tags.slice(0, 10) : [FALLBACK_TAG],
      revisionNote: ticket.revisionNote.slice(0, 1000),
      revisionReply: ticket.revisionReply.slice(0, 1500),
      revisionRequestedBy: ticket.revisionRequestedBy.slice(0, 80),
      revisionRequestedAt: null,
      engPic: ticket.engPic.slice(0, 80),
      engSolution: ticket.engSolution.slice(0, 3000),
      hasEngPhoto: ticket.hasEngPhoto,
      engPhotoId: ticket.engPhotoId,
      reportedAtMs: ticket.reportedAtMs || Date.now(),
      engViewedAtMs: ticket.engViewedAtMs,
      validatedAtMs: ticket.validatedAtMs,
      validatedAt: null,
      prodReceivedAtMs: ticket.prodReceivedAtMs,
      lastSenderRole: ticket.lastSenderRole,
      lastSenderName: ticket.lastSenderName.slice(0, 80),
      lastMessagePreview: ticket.lastMessagePreview.slice(0, 260),
      lastMessageAtMs: ticket.lastMessageAtMs || Date.now(),
      messageCount: Math.max(1, Math.min(500, ticket.messageCount || 1)),
      solveCount: Math.max(0, Math.min(100, ticket.solveCount || 0)),
      attachmentCount: Math.max(0, Math.min(200, ticket.attachmentCount || 0)),
      unreadForProd: ticket.unreadForProd,
      unreadForEng: ticket.unreadForEng,
      isDeleted: false,
      deletedAtMs: null,
      affectedSections: ticket.affectedSections || [],
      sectionStates: ticket.sectionStates || {},
      affectedSectionsUpdatedAtMs: ticket.affectedSectionsUpdatedAtMs || null,
      affectedSectionsBy: (ticket.affectedSectionsBy || '').slice(0, 80),
      adminSectionMonitoringPending: Boolean(ticket.adminSectionMonitoringPending),
      adminSectionPendingNote: (ticket.adminSectionPendingNote || '').slice(0, 500),
      actorCode,
      createdByUid: sessionId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadSampleTicketsInFirestore(
  workspaceId: string,
  sessionId: string,
  actorCode: string,
  workspaceProdCode?: string,
  workspaceEngCode?: string
): Promise<number> {
  const now = Date.now();
  let prodCode = workspaceProdCode || '';
  let engCode = workspaceEngCode || '';

  if (!prodCode || !engCode) {
    try {
      const wsSnap = await getDoc(doc(db, 'workspaces', workspaceId));
      if (wsSnap.exists()) {
        const wsData = wsSnap.data();
        prodCode = String(wsData.prodCode || prodCode || actorCode);
        engCode = String(wsData.engCode || engCode || actorCode);
      }
    } catch {
      // fallback to actorCode
    }
  }
  prodCode = prodCode || actorCode;
  engCode = engCode || actorCode;

  interface SampleSeed {
    assyNo: string;
    cctNo: string;
    wpNo: string;
    priority: TicketPriority;
    prodPic: string;
    rawText: string;
    tags: string[];
    status: TicketStatus;
    reportedAgoMin: number;
    revisionNote?: string;
    revisionRequestedBy?: string;
    revisionAgoMin?: number;
    engPic?: string;
    engSolution?: string;
    validatedAgoMin?: number;
    unreadForProd: boolean;
    unreadForEng: boolean;
    prodReceived?: boolean;
    affectedSections?: EngSectionId[];
    affectedSectionsBy?: string;
    adminSectionMonitoringPending?: boolean;
    adminSectionPendingNote?: string;
    sectionOverrides?: Partial<
      Record<
        EngSectionId,
        {
          status: SectionTaskStatus;
          picName: string;
          note: string;
          pendingReason?: string;
        }
      >
    >;
  }

  const seeds: SampleSeed[] = [
    {
      assyNo: '82111-0K240',
      cctNo: 'CCT-102B',
      wpNo: 'WP-04',
      priority: 'critical',
      prodPic: 'Rina (Line A)',
      rawText:
        'Posisi taping cabang bergeser 15mm dari titik standar dan panjang kabel sub-assy kependekan sekitar 10mm.',
      tags: ['Dimensi / Panjang Kabel', 'Posisi Taping / Clamp'],
      status: 'pending',
      reportedAgoMin: 25,
      unreadForProd: false,
      unreadForEng: true,
      affectedSections: [],
    },
    {
      assyNo: '82121-0K510',
      cctNo: 'CCT-208D',
      wpNo: 'WP-07',
      priority: 'high',
      prodPic: 'Dedi Kurniawan',
      rawText:
        'Terminal pin nomor 6 tidak mengunci sempurna di housing konektor 12-pin, klip pengunci patah saat insert.',
      tags: ['Konektor / Housing', 'Kerusakan Fisik / Cacat'],
      status: 'pending',
      reportedAgoMin: 55,
      unreadForProd: false,
      unreadForEng: true,
      affectedSections: ['HousingDrawing', 'Part List', 'JobStationACC'],
      affectedSectionsBy: 'Ir. Hendra (PE)',
    },
    {
      assyNo: '82132-0D410',
      cctNo: 'CCT-019C',
      wpNo: 'WP-02',
      priority: 'normal',
      prodPic: 'Sari Wulandari',
      rawText:
        'Label marker barcode pada cabang C3 hasil cetak buram dan posisi tempel miring 5mm dari titik jig.',
      tags: ['Label / Marking', 'Posisi Taping / Clamp'],
      status: 'pending',
      reportedAgoMin: 110,
      unreadForProd: false,
      unreadForEng: true,
      affectedSections: ['DrawingVisual', 'JigDrawing', 'WOS'],
      affectedSectionsBy: 'Fajar (PE)',
      sectionOverrides: {
        DrawingVisual: {
          status: 'close',
          picName: 'Dimas (PIC Visual)',
          note: 'Revisi toleransi posisi label pada DrawingVisual Rev. B telah diterbitkan.',
        },
      },
    },
    {
      assyNo: '82141-0K910',
      cctNo: 'CCT-311A',
      wpNo: 'WP-09',
      priority: 'critical',
      prodPic: 'Agus Pratama',
      rawText:
        'Ketegangan grommet karet di titik splice utama terlalu longgar dan mudah bergeser saat uji tarik ringan.',
      tags: ['Splice / Joint', 'Kekuatan Tarik / Crimp'],
      status: 'need_info',
      reportedAgoMin: 150,
      revisionRequestedBy: 'Ir. Hendra (PE)',
      revisionNote:
        'Mohon lampirkan foto pengukuran diameter luar kabel + kode lot grommet karet yang terpasang pada batch ini.',
      revisionAgoMin: 40,
      unreadForProd: true,
      unreadForEng: false,
      affectedSections: ['JointDrawing', 'PPCS', 'JobStationACC'],
      affectedSectionsBy: 'Ir. Hendra (PE)',
      sectionOverrides: {
        JointDrawing: {
          status: 'pending',
          picName: 'Raka (PIC Joint)',
          note: 'Menunggu konfirmasi diameter kabel aktual dari sample lot baru.',
          pendingReason: 'Menunggu foto pengukuran diameter luar kabel dari Produksi.',
        },
        PPCS: {
          status: 'close',
          picName: 'Tania (PIC PPCS)',
          note: 'Checksheet torsi & tarik splice di PPCS telah ditambahkan langkah verifikasi ganda.',
        },
      },
    },
    {
      assyNo: '82165-0L120',
      cctNo: 'CCT-074B',
      wpNo: 'WP-05',
      priority: 'high',
      prodPic: 'Rina (Line A)',
      rawText:
        'Warna isolasi kabel ground berubah kusam dan permukaan agak lengket pada gulungan baru.',
      tags: ['Salah Material / Part'],
      status: 'need_info',
      reportedAgoMin: 210,
      revisionRequestedBy: 'Nadia (QE)',
      revisionNote:
        'Tolong foto label roll material dari supplier serta konfirmasi apakah masalah terjadi pada 1 roll saja atau semua palet.',
      revisionAgoMin: 75,
      unreadForProd: true,
      unreadForEng: false,
      affectedSections: ['Part List', 'PPCS'],
      affectedSectionsBy: 'Nadia (QE)',
      adminSectionMonitoringPending: true,
      adminSectionPendingNote: 'Ditahan Admin ENG sambil menunggu hasil lab incoming material dari supplier.',
    },
    {
      assyNo: '82151-0D880',
      cctNo: 'CCT-049A',
      wpNo: 'WP-12',
      priority: 'high',
      prodPic: 'Budi Santoso',
      rawText:
        'Material terminal nomor 3 beda part dengan drawing std, warna housing juga agak buram.',
      tags: ['Salah Standar / Spec', 'Salah Material / Part'],
      status: 'solved',
      reportedAgoMin: 240,
      engPic: 'Ir. Hendra (PE)',
      engSolution:
        'Sesuai ECN #402 revisi terbaru, terminal 90980-11245 diganti ke 90980-11249 (gold plated). Instruksi kerja di jig Line B sudah diperbarui.',
      validatedAgoMin: 90,
      unreadForProd: true,
      unreadForEng: false,
      affectedSections: ['Part List', 'WOS', 'HousingDrawing', 'JobStationFin'],
      affectedSectionsBy: 'Ir. Hendra (PE)',
      sectionOverrides: {
        'Part List': {
          status: 'close',
          picName: 'Bayu (PIC Part List)',
          note: 'BOM part terminal updated ke 90980-11249 sesuai ECN #402.',
        },
        WOS: {
          status: 'close',
          picName: 'Sinta (PIC WOS)',
          note: 'WOS station 2 sudah disesuaikan part number terbaru.',
        },
        HousingDrawing: {
          status: 'close',
          picName: 'Arif (PIC Housing)',
          note: 'HousingDrawing cavity 3 dikonfirmasi kompatibel dengan pin gold plated.',
        },
        JobStationFin: {
          status: 'open',
          picName: '',
          note: '',
        },
      },
    },
    {
      assyNo: '82177-0K305',
      cctNo: 'CCT-155E',
      wpNo: 'WP-03',
      priority: 'normal',
      prodPic: 'Dedi Kurniawan',
      rawText:
        'Posisi clamp clip mounting terbalik 180 derajat dibanding titik acuan di papan assembly.',
      tags: ['Posisi Taping / Clamp', 'Salah Standar / Spec'],
      status: 'solved',
      reportedAgoMin: 360,
      engPic: 'Fajar (PE)',
      engSolution:
        'Holder clip pada jig station 4 sudah diputar ulang dan dikunci pin stopper. Operator dapat langsung lanjut running sesuai drawing rev. C.',
      validatedAgoMin: 200,
      unreadForProd: false,
      unreadForEng: false,
      prodReceived: true,
      affectedSections: ['JigDrawing', 'DrawingVisual', 'WOS'],
      affectedSectionsBy: 'Fajar (PE)',
      sectionOverrides: {
        JigDrawing: {
          status: 'close',
          picName: 'Galih (PIC Jig)',
          note: 'Pin stopper baru ditambahkan di JigDrawing rev. C.',
        },
        DrawingVisual: {
          status: 'close',
          picName: 'Dimas (PIC Visual)',
          note: 'Foto orientasi clip terbaru ditempel pada DrawingVisual.',
        },
        WOS: {
          status: 'close',
          picName: 'Sinta (PIC WOS)',
          note: 'Urutan pemasangan clamp di WOS station 4 sudah diperbarui.',
        },
      },
    },
    {
      assyNo: '82190-0K770',
      cctNo: 'CCT-402F',
      wpNo: 'WP-14',
      priority: 'critical',
      prodPic: 'Agus Pratama',
      rawText:
        'Terjadi hubung singkat intermittent saat uji hi-pot pada sirkuit heater setelah proses ultrasonic splice.',
      tags: ['Splice / Joint', 'Uji Kontinuitas / Elektrik'],
      status: 'solved',
      reportedAgoMin: 480,
      engPic: 'Ir. Hendra (PE)',
      engSolution:
        'Panjang stripping kabel disesuaikan menjadi 7.5mm dan crimp height diatur ke 1.42mm ±0.03mm. Ulangi hi-pot test 100% sebelum packing.',
      validatedAgoMin: 300,
      unreadForProd: true,
      unreadForEng: false,
      affectedSections: ['JointDrawing', 'PPCS', 'JobStationFin'],
      affectedSectionsBy: 'Ir. Hendra (PE)',
      sectionOverrides: {
        JointDrawing: {
          status: 'close',
          picName: 'Raka (PIC Joint)',
          note: 'Panjang stripping 7.5mm diperjelas pada detail JointDrawing.',
        },
        PPCS: {
          status: 'close',
          picName: 'Tania (PIC PPCS)',
          note: 'Spesifikasi crimp height 1.42mm ±0.03mm dikunci di PPCS.',
        },
        JobStationFin: {
          status: 'close',
          picName: 'Yusuf (PIC JS Fin)',
          note: 'Instruksi hi-pot test 100% aktif pada JobStationFin.',
        },
      },
    },
  ];

  try {
    const batch = writeBatch(db);

    for (const seed of seeds) {
      const ticketId = generateEntityId('NG');
      const reportedAtMs = now - seed.reportedAgoMin * 60 * 1000;
      const revisionRequestedAtMs =
        seed.status === 'need_info' && seed.revisionAgoMin
          ? now - seed.revisionAgoMin * 60 * 1000
          : null;
      const validatedAtMs =
        seed.status === 'solved' && seed.validatedAgoMin
          ? now - seed.validatedAgoMin * 60 * 1000
          : null;

      const lastSenderRole: ThreadParticipantRole =
        seed.status === 'solved' || seed.status === 'need_info' ? 'engineering' : 'produksi';
      const lastSenderName =
        lastSenderRole === 'engineering'
          ? seed.engPic || seed.revisionRequestedBy || 'Engineering'
          : seed.prodPic;
      const lastText =
        seed.status === 'solved'
          ? seed.engSolution || seed.rawText
          : seed.status === 'need_info'
            ? seed.revisionNote || seed.rawText
            : seed.rawText;
      const lastMessageAtMs = validatedAtMs || revisionRequestedAtMs || reportedAtMs;
      const engViewedAtMs =
        seed.status === 'pending' && (!seed.affectedSections || seed.affectedSections.length === 0)
          ? null
          : Math.max(
              reportedAtMs + 5 * 60 * 1000,
              (revisionRequestedAtMs || validatedAtMs || reportedAtMs + 10 * 60 * 1000) - 5 * 60 * 1000
            );
      const prodReceivedAtMs =
        seed.status === 'solved' && seed.prodReceived && validatedAtMs
          ? validatedAtMs + 10 * 60 * 1000
          : null;
      const messageCount = seed.status === 'pending' ? 1 : 2;
      const assignedSections = seed.affectedSections || [];
      const affectedSectionsUpdatedAtMs =
        assignedSections.length > 0 ? reportedAtMs + 8 * 60 * 1000 : null;
      const sectionStates: Partial<Record<EngSectionId, SectionTaskState>> = {};
      for (const sec of assignedSections) {
        const override = seed.sectionOverrides?.[sec];
        if (override) {
          sectionStates[sec] = {
            status: override.status,
            picName: override.picName,
            note: override.note,
            pendingReason: override.status === 'pending' ? override.pendingReason || override.note : '',
            hasEvidence: false,
            evidencePhotoId: '',
            updatedAtMs: (affectedSectionsUpdatedAtMs || reportedAtMs) + 5 * 60 * 1000,
            closedAtMs:
              override.status === 'close'
                ? (affectedSectionsUpdatedAtMs || reportedAtMs) + 12 * 60 * 1000
                : null,
          };
        } else {
          sectionStates[sec] = createEmptySectionState(affectedSectionsUpdatedAtMs || reportedAtMs);
        }
      }

      batch.set(doc(db, 'workspaces', workspaceId, 'tickets', ticketId), {
        id: ticketId,
        workspaceId,
        assyNo: seed.assyNo,
        cctNo: seed.cctNo,
        wpNo: seed.wpNo,
        priority: seed.priority,
        prodPic: seed.prodPic,
        rawText: seed.rawText,
        hasProdPhoto: false,
        prodPhotoId: '',
        status: seed.status,
        tags: seed.tags,
        revisionNote: seed.revisionNote || '',
        revisionReply: '',
        revisionRequestedBy: seed.revisionRequestedBy || '',
        revisionRequestedAt: seed.status === 'need_info' ? serverTimestamp() : null,
        engPic: seed.engPic || '',
        engSolution: seed.engSolution || '',
        hasEngPhoto: false,
        engPhotoId: '',
        reportedAtMs,
        engViewedAtMs,
        validatedAtMs,
        validatedAt: seed.status === 'solved' ? serverTimestamp() : null,
        prodReceivedAtMs,
        lastSenderRole,
        lastSenderName,
        lastMessagePreview: makePreview(lastText),
        lastMessageAtMs,
        messageCount,
        solveCount: seed.status === 'solved' ? 1 : 0,
        attachmentCount: 0,
        unreadForProd: seed.unreadForProd,
        unreadForEng: seed.unreadForEng,
        isDeleted: false,
        deletedAtMs: null,
        affectedSections: assignedSections,
        sectionStates,
        affectedSectionsUpdatedAtMs,
        affectedSectionsBy: seed.affectedSectionsBy || '',
        adminSectionMonitoringPending: Boolean(seed.adminSectionMonitoringPending),
        adminSectionPendingNote: seed.adminSectionPendingNote || '',
        actorCode,
        createdByUid: sessionId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const reportMsgId = generateEntityId('MSG');
      batch.set(doc(db, 'workspaces', workspaceId, 'tickets', ticketId, 'messages', reportMsgId), {
        id: reportMsgId,
        workspaceId,
        ticketId,
        senderRole: 'produksi',
        senderName: seed.prodPic,
        body: seed.rawText,
        kind: 'report',
        hasPhoto: false,
        photoId: '',
        sentAtMs: reportedAtMs,
        actorCode: prodCode,
        createdAt: serverTimestamp(),
      });

      if (seed.status === 'need_info' && seed.revisionNote) {
        const revMsgId = generateEntityId('MSG');
        batch.set(doc(db, 'workspaces', workspaceId, 'tickets', ticketId, 'messages', revMsgId), {
          id: revMsgId,
          workspaceId,
          ticketId,
          senderRole: 'engineering',
          senderName: seed.revisionRequestedBy || 'Engineering',
          body: seed.revisionNote,
          kind: 'need_info',
          hasPhoto: false,
          photoId: '',
          sentAtMs: revisionRequestedAtMs || reportedAtMs + 1000,
          actorCode: engCode,
          createdAt: serverTimestamp(),
        });
      } else if (seed.status === 'solved' && seed.engSolution) {
        const solMsgId = generateEntityId('MSG');
        batch.set(doc(db, 'workspaces', workspaceId, 'tickets', ticketId, 'messages', solMsgId), {
          id: solMsgId,
          workspaceId,
          ticketId,
          senderRole: 'engineering',
          senderName: seed.engPic || 'Engineering',
          body: seed.engSolution,
          kind: 'solution',
          hasPhoto: false,
          photoId: '',
          sentAtMs: validatedAtMs || reportedAtMs + 1000,
          actorCode: engCode,
          createdAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
    return seeds.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `workspaces/${workspaceId}/tickets`);
  }
}

const SAMPLE_TICKET_KEYS = new Set([
  '82111-0K240|CCT-102B',
  '82121-0K510|CCT-208D',
  '82132-0D410|CCT-019C',
  '82141-0K910|CCT-311A',
  '82165-0L120|CCT-074B',
  '82151-0D880|CCT-049A',
  '82177-0K305|CCT-155E',
  '82190-0K770|CCT-402F',
]);

export function isSampleTicket(ticket: Pick<Ticket, 'assyNo' | 'cctNo'>): boolean {
  const key = `${ticket.assyNo.trim().toUpperCase()}|${ticket.cctNo.trim().toUpperCase()}`;
  return SAMPLE_TICKET_KEYS.has(key);
}

export async function deleteSampleTicketsInFirestore(
  workspaceId: string,
  actorCode: string,
  sampleTickets: Ticket[]
): Promise<number> {
  if (sampleTickets.length === 0) return 0;
  const path = `workspaces/${workspaceId}/tickets`;
  try {
    const now = Date.now();
    // Satisfy firestore.rules delete guard: solved tickets must first be marked isDeleted=true
    const solvedActive = sampleTickets.filter((t) => !t.isDeleted && t.status === 'solved');
    for (let i = 0; i < solvedActive.length; i += 20) {
      const chunk = solvedActive.slice(i, i + 20);
      const trashBatch = writeBatch(db);
      for (const t of chunk) {
        trashBatch.update(doc(db, 'workspaces', workspaceId, 'tickets', t.id), {
          isDeleted: true,
          deletedAtMs: now,
          actorCode,
          updatedAt: serverTimestamp(),
        });
      }
      await trashBatch.commit();
    }

    for (let i = 0; i < sampleTickets.length; i += 20) {
      const chunk = sampleTickets.slice(i, i + 20);
      const deleteBatch = writeBatch(db);
      for (const t of chunk) {
        deleteBatch.delete(doc(db, 'workspaces', workspaceId, 'tickets', t.id));
      }
      await deleteBatch.commit();
    }

    return sampleTickets.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function importBackupTicketsToFirestore(
  workspaceId: string,
  sessionId: string,
  actorCode: string,
  records: BackupTicketRecord[]
): Promise<number> {
  let importedCount = 0;

  for (const item of records.slice(0, 100)) {
    const assyNo = String(item.assyNo || '').trim().slice(0, 60);
    const cctNo = String(item.cctNo || '').trim().slice(0, 60);
    const prodPic = String(item.prodPic || '').trim().slice(0, 80);
    const rawText = String(item.rawText || '').trim().slice(0, 2000);
    if (!assyNo || !cctNo || !prodPic || !rawText) continue;

    const ticketId = sanitizeId(item.id, 'NG');
    let prodPhotoId = '';
    let engPhotoId = '';

    if (item.prodPhoto && typeof item.prodPhoto === 'string' && item.prodPhoto.length <= 255000) {
      prodPhotoId = await uploadPhotoDoc(
        workspaceId,
        sessionId,
        actorCode,
        ticketId,
        'prod',
        item.prodPhoto
      );
    }
    if (item.engPhoto && typeof item.engPhoto === 'string' && item.engPhoto.length <= 255000) {
      engPhotoId = await uploadPhotoDoc(
        workspaceId,
        sessionId,
        actorCode,
        ticketId,
        'eng',
        item.engPhoto
      );
    }

    const engPic = String(item.engPic || '').trim().slice(0, 80);
    const engSolution = String(item.engSolution || '').trim().slice(0, 3000);
    const revisionNote = String(item.revisionNote || '').trim().slice(0, 1000);
    const revisionReply = String(item.revisionReply || '').trim().slice(0, 1500);
    const status: TicketStatus =
      item.status === 'solved' && engPic && engSolution
        ? 'solved'
        : item.status === 'need_info' && revisionNote
          ? 'need_info'
          : 'pending';

    const priority: TicketPriority =
      item.priority === 'critical' || item.priority === 'high' ? item.priority : 'normal';

    const reportedAtMs =
      typeof item.reportedAtMs === 'number' && item.reportedAtMs > 0
        ? item.reportedAtMs
        : item.createdAt
          ? new Date(item.createdAt).getTime() || Date.now()
          : Date.now();

    const validatedAtMs =
      status === 'solved'
        ? typeof item.validatedAtMs === 'number' && item.validatedAtMs > 0
          ? item.validatedAtMs
          : item.validatedAt
            ? new Date(item.validatedAt).getTime() || Date.now()
            : Date.now()
        : null;

    const tags =
      Array.isArray(item.tags) && item.tags.length > 0
        ? item.tags.slice(0, 10).map((t) => String(t).trim().slice(0, 60)).filter(Boolean)
        : extractTagsFromText(rawText);

    const lastSenderRole: ThreadParticipantRole =
      status === 'solved' || status === 'need_info' ? 'engineering' : 'produksi';
    const lastSenderName =
      lastSenderRole === 'engineering'
        ? engPic || String(item.revisionRequestedBy || 'Engineering')
        : prodPic;
    const lastPreview = makePreview(
      status === 'solved' ? engSolution : status === 'need_info' ? revisionNote : revisionReply || rawText
    );
    const lastMessageAtMs = validatedAtMs || reportedAtMs;
    const importedSections: EngSectionId[] = Array.isArray(item.affectedSections)
      ? Array.from(new Set(item.affectedSections.filter(isValidEngSectionId))).slice(0, 9)
      : [];
    const importedSectionStates: Partial<Record<EngSectionId, SectionTaskState>> = {};
    for (const sec of importedSections) {
      const rawSec = item.sectionStates?.[sec];
      importedSectionStates[sec] = rawSec
        ? {
            status:
              rawSec.status === 'close' || rawSec.status === 'pending' ? rawSec.status : 'open',
            picName: String(rawSec.picName || '').slice(0, 80),
            note: String(rawSec.note || '').slice(0, 1500),
            pendingReason: String(rawSec.pendingReason || '').slice(0, 500),
            hasEvidence: false,
            evidencePhotoId: '',
            updatedAtMs: rawSec.updatedAtMs || reportedAtMs,
            closedAtMs: rawSec.closedAtMs || null,
          }
        : createEmptySectionState(reportedAtMs);
    }

    try {
      await setDoc(doc(db, 'workspaces', workspaceId, 'tickets', ticketId), {
        id: ticketId,
        workspaceId,
        assyNo,
        cctNo,
        wpNo: String(item.wpNo || '').trim().slice(0, 40),
        priority,
        prodPic,
        rawText,
        hasProdPhoto: Boolean(prodPhotoId),
        prodPhotoId,
        status,
        tags: tags.length > 0 ? tags : [FALLBACK_TAG],
        revisionNote,
        revisionReply,
        revisionRequestedBy: String(item.revisionRequestedBy || '').trim().slice(0, 80),
        revisionRequestedAt: null,
        engPic,
        engSolution,
        hasEngPhoto: Boolean(engPhotoId),
        engPhotoId,
        reportedAtMs,
        engViewedAtMs: status === 'pending' ? null : validatedAtMs || reportedAtMs,
        validatedAtMs,
        validatedAt: status === 'solved' ? serverTimestamp() : null,
        prodReceivedAtMs: null,
        lastSenderRole,
        lastSenderName: lastSenderName.slice(0, 80),
        lastMessagePreview: lastPreview,
        lastMessageAtMs,
        messageCount: status === 'solved' ? 2 : 1,
        solveCount: status === 'solved' ? 1 : 0,
        attachmentCount: (prodPhotoId ? 1 : 0) + (engPhotoId ? 1 : 0),
        unreadForProd: status === 'need_info' || status === 'solved',
        unreadForEng: status === 'pending',
        isDeleted: false,
        deletedAtMs: null,
        affectedSections: importedSections,
        sectionStates: importedSectionStates,
        affectedSectionsUpdatedAtMs: importedSections.length > 0 ? reportedAtMs : null,
        affectedSectionsBy: '',
        adminSectionMonitoringPending: Boolean(item.adminSectionMonitoringPending),
        adminSectionPendingNote: String(item.adminSectionPendingNote || '').slice(0, 500),
        actorCode,
        createdByUid: sessionId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      importedCount += 1;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `workspaces/${workspaceId}/tickets/${ticketId}`);
    }
  }

  return importedCount;
}

export interface HistorySearchParams {
  searchQuery: string;
  priority?: 'all' | TicketPriority;
  tag?: string;
  scope?: 'archive' | 'all_solved';
  liveBoardIds?: string[];
}

export interface HistorySearchResult {
  items: Ticket[];
  fetchedFromServer: number;
  skippedInLiveBoard: number;
  queryMode: 'targeted' | 'scoped';
}

function isMissingIndexError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes('failed-precondition') || msg.toLowerCase().includes('requires an index');
}

export async function searchHistoryTicketsInFirestore(
  workspaceId: string,
  role: Role,
  params: HistorySearchParams
): Promise<HistorySearchResult> {
  const path = `workspaces/${workspaceId}/tickets`;
  const ticketsRef = collection(db, 'workspaces', workspaceId, 'tickets');
  const trimmed = params.searchQuery.trim();
  const priority = params.priority || 'all';
  const tag = params.tag || 'ALL';
  const scope = params.scope || 'archive';
  const liveSet = new Set(params.liveBoardIds || []);

  if (!trimmed && priority === 'all' && tag === 'ALL') {
    return {
      items: [],
      fetchedFromServer: 0,
      skippedInLiveBoard: 0,
      queryMode: 'targeted',
    };
  }

  const runSafeQuery = async (qRef: Query<DocumentData>): Promise<Ticket[] | null> => {
    try {
      const snap = await getDocs(qRef);
      return snap.docs.map((d) => mapTicketDoc(d.data()));
    } catch (err) {
      if (isMissingIndexError(err)) {
        return null;
      }
      handleFirestoreError(err, OperationType.LIST, path);
    }
  };

  let fetchedPool: Ticket[] = [];
  let queryMode: 'targeted' | 'scoped' = 'scoped';

  // 1. Try selective server-side equality queries first when search is an Assy/CCT code, tag, or priority
  const isSingleCodeToken = Boolean(trimmed) && !/\s/.test(trimmed) && trimmed.length >= 3;
  if (isSingleCodeToken) {
    const upperToken = trimmed.toUpperCase();
    const [assyMatches, cctMatches] = await Promise.all([
      runSafeQuery(
        query(
          ticketsRef,
          where('workspaceId', '==', workspaceId),
          where('assyNo', '==', upperToken),
          limit(50)
        )
      ),
      runSafeQuery(
        query(
          ticketsRef,
          where('workspaceId', '==', workspaceId),
          where('cctNo', '==', upperToken),
          limit(50)
        )
      ),
    ]);

    const mergedExact = new Map<string, Ticket>();
    (assyMatches || []).forEach((t) => mergedExact.set(t.id, t));
    (cctMatches || []).forEach((t) => mergedExact.set(t.id, t));
    if (mergedExact.size > 0) {
      fetchedPool = Array.from(mergedExact.values());
      queryMode = 'targeted';
    }
  }

  // 2. If not found via exact Assy/CCT, run targeted tag / priority / solved server query
  if (fetchedPool.length === 0) {
    let targetedAttempt: Ticket[] | null = null;
    if (tag !== 'ALL') {
      targetedAttempt = await runSafeQuery(
        query(
          ticketsRef,
          where('workspaceId', '==', workspaceId),
          where('tags', 'array-contains', tag),
          limit(80)
        )
      );
      if (targetedAttempt !== null) queryMode = 'targeted';
    } else if (priority !== 'all') {
      targetedAttempt = await runSafeQuery(
        query(
          ticketsRef,
          where('workspaceId', '==', workspaceId),
          where('priority', '==', priority),
          limit(80)
        )
      );
      if (targetedAttempt !== null) queryMode = 'targeted';
    } else {
      targetedAttempt = await runSafeQuery(
        query(
          ticketsRef,
          where('workspaceId', '==', workspaceId),
          where('status', '==', 'solved'),
          limit(150)
        )
      );
      if (targetedAttempt !== null) queryMode = 'scoped';
    }

    if (targetedAttempt !== null) {
      fetchedPool = targetedAttempt;
    } else {
      // Fallback guaranteed to use the single-field workspaceId index
      const fallbackDocs = await runSafeQuery(
        query(ticketsRef, where('workspaceId', '==', workspaceId), limit(250))
      );
      fetchedPool = fallbackDocs || [];
      queryMode = 'scoped';
    }
  }

  // 3. Determine solved / history eligibility and apply smart client-side filter
  const eligible = fetchedPool
    .filter((t) => {
      if (t.isDeleted) return false;
      if (t.status !== 'solved') return false;
      if (role === 'engineering' && !t.prodReceivedAtMs) return false;
      return true;
    })
    .sort((a, b) => {
      const bTime =
        role === 'engineering'
          ? b.prodReceivedAtMs || b.validatedAtMs || b.lastMessageAtMs
          : b.validatedAtMs || b.lastMessageAtMs;
      const aTime =
        role === 'engineering'
          ? a.prodReceivedAtMs || a.validatedAtMs || a.lastMessageAtMs
          : a.validatedAtMs || a.lastMessageAtMs;
      return bTime - aTime;
    });

  const matchingAll = eligible.filter((t) => {
    if (priority !== 'all' && t.priority !== priority) return false;
    if (tag !== 'ALL') {
      const list = t.tags.length > 0 ? t.tags : [FALLBACK_TAG];
      if (!list.includes(tag)) return false;
    }
    return matchesSmartQuery(t, trimmed);
  });

  if (scope === 'all_solved') {
    return {
      items: matchingAll,
      fetchedFromServer: fetchedPool.length,
      skippedInLiveBoard: 0,
      queryMode,
    };
  }

  // Archive scope: exclude the 33 newest items already shown in the live column
  const archiveItems = matchingAll.filter((t) => !liveSet.has(t.id));
  const skippedInLiveBoard = matchingAll.length - archiveItems.length;

  return {
    items: archiveItems,
    fetchedFromServer: fetchedPool.length,
    skippedInLiveBoard,
    queryMode,
  };
}

