import {
  collection,
  deleteDoc,
  doc,
  DocumentData,
  getDoc,
  limit,
  onSnapshot,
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
  Role,
  ThreadMessage,
  ThreadMessageKind,
  Ticket,
  TicketPriority,
  TicketStatus,
  Workspace,
  WorkspaceMember,
} from '../types/ngflow';
import {
  DEFAULT_ENG_CODE,
  DEFAULT_PROD_CODE,
  DEFAULT_WORKSPACE_ID,
  extractTagsFromText,
  FALLBACK_TAG,
  generateEntityId,
  generateSixDigitPin,
  generateWorkspaceId,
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

  const inferredSenderRole: Role =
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
    createdAtMs: timestampToMs(data.createdAt) || Date.now(),
  };
}

function normalizeDisplayName(raw: string, role: Role): string {
  const cleaned = raw.trim().slice(0, 80);
  if (cleaned) return cleaned;
  return role === 'engineering' ? 'Engineer' : 'Operator Produksi';
}

async function ensureDefaultWorkspaceExists(): Promise<void> {
  const wsRef = doc(db, 'workspaces', DEFAULT_WORKSPACE_ID);
  const wsSnap = await getDoc(wsRef);
  if (wsSnap.exists()) return;

  const batch = writeBatch(db);
  const defaultName = 'Line 01 — Produksi & Engineering';

  batch.set(wsRef, {
    id: DEFAULT_WORKSPACE_ID,
    name: defaultName,
    prodCode: DEFAULT_PROD_CODE,
    engCode: DEFAULT_ENG_CODE,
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

  await batch.commit();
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
    if (code === DEFAULT_PROD_CODE || code === DEFAULT_ENG_CODE) {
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
    const role: Role = credData.role === 'engineering' ? 'engineering' : 'produksi';

    const wsSnap = await getDoc(doc(db, 'workspaces', workspaceId));
    if (!wsSnap.exists()) {
      return null;
    }

    const workspace = mapWorkspaceDoc(wsSnap.data());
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

async function allocateUniquePin(excludePin?: string): Promise<string> {
  for (let attempt = 0; attempt < 20; attempt++) {
    const candidate = generateSixDigitPin();
    if (candidate === excludePin) continue;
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
    const engCode = await allocateUniquePin(prodCode);

    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', wsId), {
      id: wsId,
      name: cleanName,
      prodCode,
      engCode,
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
    await batch.commit();

    const activeCode = initialRole === 'engineering' ? engCode : prodCode;
    const displayName = normalizeDisplayName(displayNameInput, initialRole);
    await upsertWorkspaceMember(wsId, sessionId, displayName, initialRole, activeCode);

    return {
      workspace: {
        id: wsId,
        name: cleanName,
        prodCode,
        engCode,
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
          activeRole: data.activeRole === 'engineering' ? 'engineering' : 'produksi',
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
  kind: 'prod' | 'eng',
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
  if (ticket.isDeleted) return null;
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
    Boolean(payload.isRevision) || hasPersistedEngNeedInfo || shouldBackfillLegacyNeedInfo;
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

  const hasPersistedReport = (payload.existingMessages || []).some((m) => m.kind === 'report');
  const shouldBackfillLegacyReport = !hasPersistedReport && Boolean(ticket.rawText.trim());
  const addedMessageCount = shouldBackfillLegacyReport ? 2 : 1;
  const markAsRevision = Boolean(payload.isRevision);
  const storedBody = (markAsRevision ? `${REVISION_BODY_PREFIX}${cleanReply}` : cleanReply).slice(
    0,
    3000
  );
  const msgPhotoId = newProdPhotoId || (markAsRevision && hasProdPhoto ? prodPhotoId : '');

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
        rawText: payload.rawText.trim().slice(0, 2000),
        revisionReply: cleanReply,
        priority: payload.priority,
        tags: cleanTags.length > 0 ? cleanTags : [FALLBACK_TAG],
        hasProdPhoto,
        prodPhotoId,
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
    Boolean(payload.isRevision) ||
    ticket.status === 'solved' ||
    hasPersistedEngSolution ||
    shouldBackfillLegacySolution;
  const storedBody = (
    markAsRevision ? `${REVISION_BODY_PREFIX}${cleanSolution}` : cleanSolution
  ).slice(0, 3000);
  const addedMessageCount = shouldBackfillLegacySolution ? 2 : 1;

  const nextSolveCount =
    ticket.status === 'solved'
      ? Math.max(1, ticket.solveCount || 1)
      : Math.min(100, (ticket.solveCount || 0) + 1);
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
    if (ticket.status === 'solved') {
      batch.update(doc(db, 'workspaces', workspaceId, 'tickets', ticket.id), baseFields);
    } else {
      batch.update(doc(db, 'workspaces', workspaceId, 'tickets', ticket.id), {
        status: 'solved',
        engViewedAtMs: ticket.engViewedAtMs || now,
        ...baseFields,
      });
    }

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
): Promise<void> {
  if (ticketIds.length === 0) return;
  const path = `workspaces/${workspaceId}/tickets`;
  try {
    const batch = writeBatch(db);
    for (const id of ticketIds.slice(0, 100)) {
      batch.delete(doc(db, 'workspaces', workspaceId, 'tickets', id));
    }
    await batch.commit();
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
  actorCode: string
): Promise<void> {
  const now = Date.now();
  const sample1Id = generateEntityId('NG');
  const sample2Id = generateEntityId('NG');
  const raw1 =
    'Posisi taping cabang bergeser 15mm dari titik standar dan panjang kabel sub-assy kependekan sekitar 10mm.';
  const sol2 =
    'Sesuai ECN #402 revisi terbaru, terminal 90980-11245 diganti ke 90980-11249 (gold plated). Instruksi kerja di jig Line B sudah diperbarui.';

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', workspaceId, 'tickets', sample1Id), {
      id: sample1Id,
      workspaceId,
      assyNo: '82111-0K240',
      cctNo: 'CCT-102B',
      wpNo: 'WP-04',
      priority: 'critical',
      prodPic: 'Rina (Line A)',
      rawText: raw1,
      hasProdPhoto: false,
      prodPhotoId: '',
      status: 'pending',
      tags: extractTagsFromText(raw1),
      revisionNote: '',
      revisionReply: '',
      revisionRequestedBy: '',
      revisionRequestedAt: null,
      engPic: '',
      engSolution: '',
      hasEngPhoto: false,
      engPhotoId: '',
      reportedAtMs: now - 85 * 60 * 1000,
      engViewedAtMs: null,
      validatedAtMs: null,
      validatedAt: null,
      prodReceivedAtMs: null,
      lastSenderRole: 'produksi',
      lastSenderName: 'Rina (Line A)',
      lastMessagePreview: makePreview(raw1),
      lastMessageAtMs: now - 85 * 60 * 1000,
      messageCount: 1,
      solveCount: 0,
      attachmentCount: 0,
      unreadForProd: false,
      unreadForEng: true,
      actorCode,
      createdByUid: sessionId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'workspaces', workspaceId, 'tickets', sample2Id), {
      id: sample2Id,
      workspaceId,
      assyNo: '82151-0D880',
      cctNo: 'CCT-049A',
      wpNo: 'WP-12',
      priority: 'high',
      prodPic: 'Budi Santoso',
      rawText:
        'Material terminal nomor 3 beda part dengan drawing std, warna housing juga agak buram.',
      hasProdPhoto: false,
      prodPhotoId: '',
      status: 'solved',
      tags: ['Salah Standar / Spec', 'Salah Material / Part'],
      revisionNote: '',
      revisionReply: '',
      revisionRequestedBy: '',
      revisionRequestedAt: null,
      engPic: 'Ir. Hendra (PE)',
      engSolution: sol2,
      hasEngPhoto: false,
      engPhotoId: '',
      reportedAtMs: now - 3 * 3600 * 1000,
      engViewedAtMs: now - 2 * 3600 * 1000,
      validatedAtMs: now - 90 * 60 * 1000,
      validatedAt: serverTimestamp(),
      prodReceivedAtMs: null,
      lastSenderRole: 'engineering',
      lastSenderName: 'Ir. Hendra (PE)',
      lastMessagePreview: makePreview(sol2),
      lastMessageAtMs: now - 90 * 60 * 1000,
      messageCount: 2,
      solveCount: 1,
      attachmentCount: 0,
      unreadForProd: true,
      unreadForEng: false,
      actorCode,
      createdByUid: sessionId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `workspaces/${workspaceId}/tickets`);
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

    const lastSenderRole: Role = status === 'solved' || status === 'need_info' ? 'engineering' : 'produksi';
    const lastSenderName =
      lastSenderRole === 'engineering'
        ? engPic || String(item.revisionRequestedBy || 'Engineering')
        : prodPic;
    const lastPreview = makePreview(
      status === 'solved' ? engSolution : status === 'need_info' ? revisionNote : revisionReply || rawText
    );
    const lastMessageAtMs = validatedAtMs || reportedAtMs;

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
