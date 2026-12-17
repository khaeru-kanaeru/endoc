import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  Pencil,
  Power,
  RefreshCw,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  ENG_SECTION_IDS,
  EngSectionId,
  PicEngUser,
  Ticket,
  ToastType,
} from '../types/ngflow';
import {
  ENG_SECTION_META,
  formatCanonicalMpName,
  formatPhaseDateTime,
  generateFourDigitUserCode,
  getTicketSectionState,
  normalizeMpNameKey,
} from '../utils/ngflow';
import { GeneralSearchBar } from './GeneralSearchBar';
import { StatusFilterBar } from './StatusFilterBar';

interface AdminPicUsersViewProps {
  workspaceName: string;
  picUsers: PicEngUser[];
  tickets: Ticket[];
  submitting: boolean;
  onCreatePicUser: (payload: {
    name: string;
    defaultSection: EngSectionId | '';
  }) => Promise<PicEngUser | null>;
  onUpdatePicUser: (
    userId: string,
    updates: {
      name?: string;
      defaultSection?: EngSectionId | '';
      active?: boolean;
      userCode?: string;
    }
  ) => Promise<void>;
  onDeletePicUser: (user: PicEngUser) => Promise<void>;
  onShowToast: (message: string, type: ToastType) => void;
}

export function AdminPicUsersView({
  workspaceName,
  picUsers,
  tickets,
  submitting,
  onCreatePicUser,
  onUpdatePicUser,
  onDeletePicUser,
  onShowToast,
}: AdminPicUsersViewProps) {
  const [newName, setNewName] = useState('');
  const [newSection, setNewSection] = useState<EngSectionId | ''>('');
  const [justCreatedUser, setJustCreatedUser] = useState<PicEngUser | null>(null);

  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editSection, setEditSection] = useState<EngSectionId | ''>('');

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmRegenId, setConfirmRegenId] = useState<string | null>(null);

  const canonicalNewName = formatCanonicalMpName(newName);
  const newNameKey = normalizeMpNameKey(newName);

  const duplicateExistingUser = useMemo(() => {
    if (!newNameKey) return null;
    return picUsers.find((u) => (u.nameKey || normalizeMpNameKey(u.name)) === newNameKey) || null;
  }, [picUsers, newNameKey]);

  const taskStatsByUserId = useMemo(() => {
    const byId = new Map<string, { total: number; closed: number }>();
    const idByNameKey = new Map<string, string>();
    for (const u of picUsers) {
      byId.set(u.id, { total: 0, closed: 0 });
      idByNameKey.set(u.nameKey || normalizeMpNameKey(u.name), u.id);
    }

    for (const ticket of tickets) {
      const affected = ticket.affectedSections || [];
      for (const sec of affected) {
        const st = getTicketSectionState(ticket, sec);
        const matchedId =
          (st.picUserId && byId.has(st.picUserId) ? st.picUserId : null) ||
          idByNameKey.get(normalizeMpNameKey(st.picName)) ||
          null;
        if (!matchedId) continue;
        const stat = byId.get(matchedId)!;
        stat.total += 1;
        if (st.status === 'close') stat.closed += 1;
      }
    }
    return byId;
  }, [picUsers, tickets]);

  const counts = useMemo(() => {
    let active = 0;
    let inactive = 0;
    for (const u of picUsers) {
      if (u.active) active += 1;
      else inactive += 1;
    }
    return { total: picUsers.length, active, inactive };
  }, [picUsers]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const qKey = normalizeMpNameKey(searchQuery);
    return picUsers.filter((u) => {
      if (statusFilter === 'active' && !u.active) return false;
      if (statusFilter === 'inactive' && u.active) return false;
      if (!q) return true;
      if (u.name.toLowerCase().includes(q)) return true;
      if (qKey && (u.nameKey || '').includes(qKey)) return true;
      if (u.userCode.includes(q) || `00${u.userCode}`.includes(q)) return true;
      if (
        u.defaultSection &&
        ENG_SECTION_META[u.defaultSection].label.toLowerCase().includes(q)
      ) {
        return true;
      }
      return false;
    });
  }, [picUsers, statusFilter, searchQuery]);

  const handleCopyCode = async (id: string, name: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      onShowToast(`Kode ${code} (${name}) disalin.`, 'success');
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1800);
    } catch {
      onShowToast(`Kode user ${name}: ${code}`, 'success');
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNameKey || !canonicalNewName) {
      onShowToast('Nama User PIC ENG wajib diisi.', 'error');
      return;
    }
    if (duplicateExistingUser) {
      onShowToast(
        `User PIC "${duplicateExistingUser.name}" sudah terdaftar (kode ${duplicateExistingUser.userCode}).`,
        'error'
      );
      return;
    }

    const created = await onCreatePicUser({
      name: canonicalNewName,
      defaultSection: newSection,
    });
    if (created) {
      setJustCreatedUser(created);
      setNewName('');
      setNewSection('');
    }
  };

  const startEdit = (user: PicEngUser) => {
    setEditingId(user.id);
    setEditName(user.name);
    setEditSection(user.defaultSection);
    setConfirmDeleteId(null);
    setConfirmRegenId(null);
  };

  const handleSaveEdit = async (user: PicEngUser) => {
    const cleanName = formatCanonicalMpName(editName) || editName.trim();
    const key = normalizeMpNameKey(cleanName);
    if (!key || !cleanName) {
      onShowToast('Nama User PIC tidak boleh kosong.', 'error');
      return;
    }
    const conflict = picUsers.find(
      (u) => u.id !== user.id && (u.nameKey || normalizeMpNameKey(u.name)) === key
    );
    if (conflict) {
      onShowToast(`Nama "${conflict.name}" sudah digunakan user PIC lain.`, 'error');
      return;
    }
    await onUpdatePicUser(user.id, {
      name: cleanName,
      defaultSection: editSection,
    });
    setEditingId(null);
  };

  const handleRegenerateCode = async (user: PicEngUser) => {
    const otherCodes = picUsers.filter((u) => u.id !== user.id).map((u) => u.userCode);
    const nextCode = generateFourDigitUserCode([...otherCodes, user.userCode]);
    await onUpdatePicUser(user.id, { userCode: nextCode });
    setConfirmRegenId(null);
  };

  return (
    <div className="space-y-6 pb-8 max-w-[1440px] w-full mx-auto">
      {/* HEADER */}
      <div className="flex items-end justify-between gap-4 flex-wrap pb-4 border-b border-[#D8E2F0]">
        <div>
          <p className="font-mono-tabular text-[0.7rem] font-semibold tracking-widest text-[#1D6BFF]">
            MANAJEMEN USER PIC ENG · {workspaceName.toUpperCase()}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0B162C] leading-tight mt-0.5">
            Daftar <span className="endoc-gradient-text">User PIC</span>
          </h1>
        </div>

        <div className="flex items-center gap-4 text-xs font-mono-tabular text-[#64748B]">
          <span>
            <strong className="text-[#059669]">{counts.active}</strong> Aktif
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="text-[#0B162C]">{counts.inactive}</strong> Nonaktif
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="text-[#0B162C]">{counts.total}</strong> Total User
          </span>
        </div>
      </div>

      {/* FULL-WIDTH GOOGLE-STYLE GENERAL SEARCH BAR */}
      <GeneralSearchBar
        value={searchQuery}
        onChange={setSearchQuery}
        placeholder="Cari User PIC ENG berdasarkan nama MP, section, kode 4 angka, atau kode login 00XXXX..."
        ariaLabel="Pencarian umum User PIC ENG"
        accent="blue"
        resultHint={searchQuery.trim() ? `${filteredUsers.length} user` : undefined}
      />

      {/* MAIN GRID: REGISTER FORM + DIRECTORY TABLE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT: ADD USER PIC FORM */}
        <section className="lg:col-span-4 glass-panel rounded-xl overflow-hidden">
          <div className="h-[3px] w-full endoc-gradient-bar" aria-hidden="true" />
          <div className="px-5 py-3.5 bg-[#F8FAFD] border-b border-[#D8E2F0]">
            <h2 className="font-display text-base font-bold text-[#0B162C] inline-flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[#1D6BFF]" />
              <span>Tambah User PIC ENG</span>
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Otomatis membuat kode 4 angka unik untuk validasi pekerjaan.
            </p>
          </div>

          <form onSubmit={handleCreateSubmit} className="p-5 bg-white space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="newPicUserName"
                className="block text-xs font-bold text-[#0B162C]"
              >
                Nama MP / User PIC <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="newPicUserName"
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                maxLength={80}
                required
                placeholder="Contoh: Budi Santoso"
                className="w-full px-3 py-2 text-xs sm:text-sm font-semibold border border-[#D8E2F0] rounded-lg bg-white text-[#0B162C] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1D6BFF] focus:ring-2 focus:ring-[#1D6BFF]/15"
              />
              {duplicateExistingUser ? (
                <p className="text-[0.7rem] font-semibold text-[#DC2626]">
                  Nama ini sudah terdaftar sebagai &ldquo;{duplicateExistingUser.name}&rdquo; (Kode{' '}
                  <span className="font-mono-tabular">{duplicateExistingUser.userCode}</span>).
                </p>
              ) : newName.trim() && canonicalNewName && newName.trim() !== canonicalNewName ? (
                <p className="text-[0.7rem] text-[#1D6BFF] font-medium">
                  Otomatis diseragamkan menjadi:{' '}
                  <strong className="font-bold">{canonicalNewName}</strong>
                </p>
              ) : (
                <p className="text-[0.7rem] text-[#64748B]">
                  Huruf kapital &amp; spasi otomatis diseragamkan agar tidak ada nama ganda.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="newPicUserSection"
                className="block text-xs font-bold text-[#0B162C]"
              >
                Section Utama <span className="text-[#64748B] font-normal">(opsional)</span>
              </label>
              <select
                id="newPicUserSection"
                value={newSection}
                onChange={(e) => setNewSection(e.target.value as EngSectionId | '')}
                className="w-full px-3 py-2 text-xs sm:text-sm font-semibold border border-[#D8E2F0] rounded-lg bg-white text-[#0B162C] focus:outline-none focus:border-[#1D6BFF] cursor-pointer"
              >
                <option value="">Lintas Section (Semua Modul)</option>
                {ENG_SECTION_IDS.map((secId) => (
                  <option key={secId} value={secId}>
                    {ENG_SECTION_META[secId].label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={submitting || !newNameKey || Boolean(duplicateExistingUser)}
              className="w-full py-2.5 px-4 text-xs font-bold text-white endoc-gradient hover:brightness-105 rounded-lg cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-xs"
            >
              <KeyRound className="w-4 h-4" />
              <span>
                {submitting ? 'Mendaftarkan...' : 'Daftarkan & Generate Kode 4 Angka'}
              </span>
            </button>

            {justCreatedUser && (
              <div className="p-3.5 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] space-y-2 animate-modal-enter">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[0.68rem] font-mono-tabular font-bold uppercase tracking-wider text-[#1D6BFF]">
                      User PIC Terdaftar
                    </div>
                    <div className="text-sm font-bold text-[#0B162C]">{justCreatedUser.name}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setJustCreatedUser(null)}
                    aria-label="Tutup notifikasi kode baru"
                    className="text-[#64748B] hover:text-[#0B162C] p-0.5 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <div className="space-y-1">
                    <div>
                      <div className="text-[0.65rem] text-[#64748B] font-semibold">
                        Kode Login Portal (awalan 00):
                      </div>
                      <div className="font-mono-tabular text-2xl font-black tracking-[0.22em] text-[#1D6BFF]">
                        00{justCreatedUser.userCode}
                      </div>
                    </div>
                    <div className="text-[0.68rem] text-[#3B4B68] font-mono-tabular">
                      Kode Validasi: <strong className="text-[#0B162C]">{justCreatedUser.userCode}</strong>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyCode(
                        `created-${justCreatedUser.id}`,
                        justCreatedUser.name,
                        `00${justCreatedUser.userCode}`
                      )
                    }
                    className="px-3 py-1.5 text-xs font-bold text-[#1D6BFF] bg-white border border-[#BFDBFE] hover:bg-[#1D6BFF] hover:text-white rounded-lg cursor-pointer inline-flex items-center gap-1.5 transition-colors shrink-0"
                  >
                    {copiedId === `created-${justCreatedUser.id}` ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Salin 00{justCreatedUser.userCode}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-[#E6EDF7] text-[0.72rem] text-[#64748B] leading-relaxed">
              PIC ENG dapat langsung masuk portal dengan kode login{' '}
              <strong className="font-mono-tabular text-[#0B162C]">00 + 4 angka</strong> atau
              menggunakan 4 angka tersebut saat validasi agar pekerjaan otomatis tercatat di
              Dashboard Performa PIC ENG.
            </div>
          </form>
        </section>

        {/* RIGHT: REGISTERED USER PIC DIRECTORY */}
        <section className="lg:col-span-8 glass-panel rounded-xl overflow-hidden">
          <div className="px-4 py-3 bg-[#F8FAFD] border-b border-[#D8E2F0] flex items-center justify-between gap-3 flex-wrap">
            <StatusFilterBar
              ariaLabel="Filter Status User PIC ENG"
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: 'all', label: 'Semua', count: counts.total, tone: 'all' },
                { value: 'active', label: 'Aktif', count: counts.active, tone: 'close' },
                { value: 'inactive', label: 'Nonaktif', count: counts.inactive, tone: 'neutral' },
              ]}
            />

            <span className="font-mono-tabular text-xs font-semibold text-[#64748B]">
              {filteredUsers.length} dari {picUsers.length} User PIC
            </span>
          </div>

          {filteredUsers.length === 0 ? (
            <div className="p-12 text-center space-y-2 bg-white">
              <div className="w-10 h-10 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D6BFF] flex items-center justify-center mx-auto">
                <Users className="w-5 h-5" />
              </div>
              <p className="font-display text-lg font-bold text-[#0B162C]">
                {picUsers.length === 0
                  ? 'Belum ada User PIC ENG terdaftar'
                  : 'User PIC tidak ditemukan'}
              </p>
              <p className="text-xs text-[#64748B] max-w-sm mx-auto">
                {picUsers.length === 0
                  ? 'Tambahkan nama MP PIC ENG di form sebelah kiri untuk membuat daftar dropdown dan kode 4 angka.'
                  : 'Coba ubah kata kunci pencarian atau filter status.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto bg-white">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#0B162C] text-white text-[0.68rem] font-semibold tracking-wider">
                    <th className="py-3 px-4 whitespace-nowrap">NAMA MP / USER PIC</th>
                    <th className="py-3 px-3 whitespace-nowrap">SECTION UTAMA</th>
                    <th className="py-3 px-3 whitespace-nowrap">KODE LOGIN &amp; VALIDASI</th>
                    <th className="py-3 px-3 whitespace-nowrap text-right">TUGAS</th>
                    <th className="py-3 px-3 whitespace-nowrap">STATUS</th>
                    <th className="py-3 px-4 whitespace-nowrap text-right">AKSI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6EDF7] text-xs">
                  {filteredUsers.map((user) => {
                    const isEditing = editingId === user.id;
                    const stat = taskStatsByUserId.get(user.id) || { total: 0, closed: 0 };

                    return (
                      <tr
                        key={user.id}
                        className={`transition-colors align-middle ${
                          user.active ? 'bg-white hover:bg-[#F4F8FF]' : 'bg-[#F8FAFD] opacity-80'
                        }`}
                      >
                        <td className="py-3.5 px-4">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              maxLength={80}
                              className="w-full min-w-[150px] px-2.5 py-1 text-xs font-semibold border border-[#1D6BFF] rounded-md bg-white text-[#0B162C] focus:outline-none"
                            />
                          ) : (
                            <div>
                              <div className="font-bold text-[#0B162C] text-[0.82rem]">
                                {user.name}
                              </div>
                              <div className="font-mono-tabular text-[0.68rem] text-[#64748B] mt-0.5">
                                Terdaftar {formatPhaseDateTime(user.createdAtMs)}
                              </div>
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-3 whitespace-nowrap text-[#3B4B68]">
                          {isEditing ? (
                            <select
                              value={editSection}
                              onChange={(e) =>
                                setEditSection(e.target.value as EngSectionId | '')
                              }
                              className="px-2 py-1 text-xs font-semibold border border-[#1D6BFF] rounded-md bg-white text-[#0B162C] focus:outline-none cursor-pointer"
                            >
                              <option value="">Lintas Section</option>
                              {ENG_SECTION_IDS.map((secId) => (
                                <option key={secId} value={secId}>
                                  {ENG_SECTION_META[secId].label}
                                </option>
                              ))}
                            </select>
                          ) : user.defaultSection ? (
                            <span className="font-semibold text-[#0B162C]">
                              {ENG_SECTION_META[user.defaultSection].label}
                            </span>
                          ) : (
                            <span className="text-[#64748B]">Lintas Section</span>
                          )}
                        </td>

                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <div className="space-y-1">
                            <div className="inline-flex items-center gap-1.5">
                              <span
                                title="Kode Login Portal PIC ENG (awalan 00)"
                                className="font-mono-tabular text-xs font-extrabold tracking-[0.14em] text-[#1D6BFF] bg-[#EFF6FF] border border-[#BFDBFE] px-2 py-0.5 rounded-md"
                              >
                                00{user.userCode}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyCode(`login-${user.id}`, user.name, `00${user.userCode}`)
                                }
                                title="Salin kode login 00XXXX"
                                className="p-1 text-[#64748B] hover:text-[#1D6BFF] rounded hover:bg-[#EFF6FF] cursor-pointer transition-colors"
                              >
                                {copiedId === `login-${user.id}` ? (
                                  <Check className="w-3.5 h-3.5 text-[#059669]" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                              {confirmRegenId === user.id ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={submitting}
                                    onClick={() => handleRegenerateCode(user)}
                                    className="px-2 py-0.5 text-[0.68rem] font-bold text-white bg-[#1D6BFF] rounded cursor-pointer"
                                  >
                                    Acak Baru
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmRegenId(null)}
                                    className="px-1.5 py-0.5 text-[0.68rem] font-semibold text-[#64748B] hover:text-[#0B162C] cursor-pointer"
                                  >
                                    Batal
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  disabled={submitting}
                                  onClick={() => {
                                    setConfirmRegenId(user.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  title="Acak ulang kode 4 angka baru"
                                  className="p-1 text-[#64748B] hover:text-[#1D6BFF] rounded hover:bg-[#EFF6FF] cursor-pointer transition-colors"
                                >
                                  <RefreshCw className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                            <div className="font-mono-tabular text-[0.66rem] text-[#64748B]">
                              Validasi:{' '}
                              <button
                                type="button"
                                onClick={() => handleCopyCode(user.id, user.name, user.userCode)}
                                title="Salin kode validasi 4 angka"
                                className="font-bold text-[#0B162C] hover:text-[#1D6BFF] cursor-pointer"
                              >
                                {user.userCode}
                              </button>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-3 text-right font-mono-tabular whitespace-nowrap">
                          <span className="font-bold text-[#059669]">{stat.closed}</span>
                          <span className="text-[#94A3B8]"> / </span>
                          <span className="font-semibold text-[#0B162C]">{stat.total}</span>
                        </td>

                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <span
                            className={`font-bold ${
                              user.active ? 'text-[#059669]' : 'text-[#64748B]'
                            }`}
                          >
                            {user.active ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={submitting}
                                onClick={() => handleSaveEdit(user)}
                                className="px-2.5 py-1 text-xs font-bold text-white bg-[#059669] hover:bg-[#047857] rounded-md cursor-pointer transition-colors"
                              >
                                Simpan
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                className="px-2 py-1 text-xs font-semibold text-[#64748B] hover:text-[#0B162C] cursor-pointer"
                              >
                                Batal
                              </button>
                            </div>
                          ) : confirmDeleteId === user.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={submitting}
                                onClick={async () => {
                                  await onDeletePicUser(user);
                                  setConfirmDeleteId(null);
                                }}
                                className="px-2.5 py-1 text-xs font-bold text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-md cursor-pointer transition-colors"
                              >
                                Hapus
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 text-xs font-semibold text-[#64748B] hover:text-[#0B162C] cursor-pointer"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={submitting}
                                onClick={() => startEdit(user)}
                                title="Ubah nama atau section"
                                className="p-1.5 text-[#3B4B68] hover:text-[#1D6BFF] hover:bg-[#EFF6FF] rounded-md cursor-pointer transition-colors"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={submitting}
                                onClick={() =>
                                  onUpdatePicUser(user.id, { active: !user.active })
                                }
                                title={user.active ? 'Nonaktifkan User PIC' : 'Aktifkan User PIC'}
                                className={`p-1.5 rounded-md cursor-pointer transition-colors ${
                                  user.active
                                    ? 'text-[#3B4B68] hover:text-[#D97706] hover:bg-amber-50'
                                    : 'text-[#059669] hover:bg-emerald-50'
                                }`}
                              >
                                <Power className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={submitting}
                                onClick={() => {
                                  setConfirmDeleteId(user.id);
                                  setConfirmRegenId(null);
                                }}
                                title="Hapus User PIC"
                                className="p-1.5 text-[#3B4B68] hover:text-[#DC2626] hover:bg-red-50 rounded-md cursor-pointer transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
