import {
  AdminMonitoringStatus,
  DateRangeFilter,
  DocType,
  DraftItem,
  ENG_SECTION_IDS,
  EngSectionId,
  PicEngUser,
  PROD_DEPTS,
  ProdDept,
  Role,
  SectionTaskState,
  ThreadMessage,
  ThreadRound,
  Ticket,
  TicketPriority,
} from '../types/ngflow';

export const FALLBACK_TAG = 'Lainnya / Perlu Review';

export const PROD_DEPT_META: Record<
  ProdDept,
  {
    id: ProdDept;
    code: string;
    fullName: string;
    description: string;
    accentClass: string;
    dotClass: string;
  }
> = {
  PP: {
    id: 'PP',
    code: 'PP',
    fullName: 'Pre-Processing (PP)',
    description: 'Cutting, crimping, stripping, wire prep & dokumen pra-proses.',
    accentClass: 'text-[#0284C7]',
    dotClass: 'bg-[#0284C7]',
  },
  HA: {
    id: 'HA',
    code: 'HA',
    fullName: 'Housing & Assembling (HA)',
    description: 'Insert terminal housing, konektor, assembling jig & routing branch.',
    accentClass: 'text-[#EA580C]',
    dotClass: 'bg-[#EA580C]',
  },
  VCFP: {
    id: 'VCFP',
    code: 'VCFP',
    fullName: 'Visual Check & Final Process (VCFP)',
    description: 'Drawing visual, Job Station ACC (JSAcc) & Job Station Final (JSFin).',
    accentClass: 'text-[#4338CA]',
    dotClass: 'bg-[#4338CA]',
  },
  Proto: {
    id: 'Proto',
    code: 'Proto',
    fullName: 'Prototype (Proto)',
    description: 'Trial prototype & validasi dokumen lintas Preparation, Housing, Assembling & Visual.',
    accentClass: 'text-[#0D9488]',
    dotClass: 'bg-[#0D9488]',
  },
  'HE-DOM': {
    id: 'HE-DOM',
    code: 'HE-DOM',
    fullName: 'HE-DOM',
    description: 'Heavy Equipment / Domestic lintas kategori Preparation, Housing, Assembling & Visual.',
    accentClass: 'text-[#9333EA]',
    dotClass: 'bg-[#9333EA]',
  },
  QA: {
    id: 'QA',
    code: 'QA',
    fullName: 'Quality Assurance (QA)',
    description: 'Inspeksi kualitas & validasi dokumen lintas Preparation, Housing, Assembling & Visual.',
    accentClass: 'text-[#BE123C]',
    dotClass: 'bg-[#BE123C]',
  },
  WHS: {
    id: 'WHS',
    code: 'WHS',
    fullName: 'Warehouse (WHS)',
    description: 'Warehouse & logistik material lintas Preparation, Housing, Assembling & Visual.',
    accentClass: 'text-[#B45309]',
    dotClass: 'bg-[#B45309]',
  },
};

export function isValidProdDept(value: unknown): value is ProdDept {
  return typeof value === 'string' && (PROD_DEPTS as readonly string[]).includes(value);
}

export interface DeptNgCategoryItem {
  value: string;
  label: string;
  keywords: string[];
}

export interface DeptNgCategoryGroup {
  group: string;
  items: DeptNgCategoryItem[];
}

const PP_NG_CATEGORIES: DeptNgCategoryGroup[] = [
    {
      group: 'PREPARATION',
      items: [
        {
          value: 'PREPARATION: Salah cutting length',
          label: 'Salah cutting length',
          keywords: ['cutting length', 'cutting', 'panjang potong', 'potong', 'kependekan', 'kepanjangan', 'pjg'],
        },
        {
          value: 'PREPARATION: Salah color',
          label: 'Salah color',
          keywords: ['color', 'warna'],
        },
        {
          value: 'PREPARATION: Salah kind',
          label: 'Salah kind',
          keywords: ['kind', 'jenis wire', 'jenis kabel', 'jenis material'],
        },
        {
          value: 'PREPARATION: Salah size',
          label: 'Salah size',
          keywords: ['size', 'ukuran wire', 'ukuran kabel'],
        },
        {
          value: 'PREPARATION: Salah initial joint',
          label: 'Salah initial joint',
          keywords: ['initial joint', 'joint', 'splice', 'sambungan'],
        },
        {
          value: 'PREPARATION: Salah terminal',
          label: 'Salah terminal',
          keywords: ['terminal', 'pin'],
        },
        {
          value: 'PREPARATION: Salah seal',
          label: 'Salah seal',
          keywords: ['seal', 'karet seal'],
        },
        {
          value: 'PREPARATION: Salah std CHC/CHI',
          label: 'Salah std CHC/CHI',
          keywords: ['chc/chi', 'chc', 'chi', 'std chc', 'std chi', 'crimp', 'crimping'],
        },
        {
          value: 'PREPARATION: Salah/kurang accecories',
          label: 'Salah/kurang accecories',
          keywords: ['accecories', 'accessories', 'aksesoris'],
        },
        {
          value: 'PREPARATION: Salah/kurang tube',
          label: 'Salah/kurang tube',
          keywords: ['tube', 'selongsong', 'vo tube'],
        },
        {
          value: 'PREPARATION: Salah/kurang twist',
          label: 'Salah/kurang twist',
          keywords: ['twist', 'pilinan'],
        },
        {
          value: 'PREPARATION: Tidak ada keterangan S-D',
          label: 'Tidak ada keterangan S-D',
          keywords: ['s-d', 'keterangan s-d', 'sd'],
        },
        {
          value: 'PREPARATION: Tidak ada keterangan J-D',
          label: 'Tidak ada keterangan J-D',
          keywords: ['j-d', 'keterangan j-d', 'jd'],
        },
      ],
    },
];

const HA_NG_CATEGORIES: DeptNgCategoryGroup[] = [
    {
      group: 'Housing',
      items: [
        { value: 'Housing: Salah arah terminal', label: 'Salah arah terminal', keywords: ['arah terminal', 'terminal terbalik', 'arah pin'] },
        { value: 'Housing: Salah color', label: 'Salah color', keywords: ['salah color', 'salah warna kabel', 'color'] },
        { value: 'Housing: Salah size', label: 'Salah size', keywords: ['salah size', 'size', 'ukuran kabel'] },
        { value: 'Housing: Salah cct', label: 'Salah cct', keywords: ['salah cct', 'cct'] },
        { value: 'Housing: Salah from/to', label: 'Salah from/to', keywords: ['from/to', 'from to', 'dari ke'] },
        { value: 'Housing: Salah part connector', label: 'Salah part connector', keywords: ['part connector', 'part konektor', 'salah connector'] },
        { value: 'Housing: Salah foto connector', label: 'Salah foto connector', keywords: ['foto connector', 'foto konektor', 'gambar konektor'] },
        { value: 'Housing: Salah tamplate connector', label: 'Salah tamplate connector', keywords: ['tamplate connector', 'template connector', 'tamplate', 'template'] },
        { value: 'Housing: Salah initial terminal', label: 'Salah initial terminal', keywords: ['initial terminal', 'inisial terminal', 'initial'] },
        { value: 'Housing: Salah warna connector', label: 'Salah warna connector', keywords: ['warna connector', 'warna konektor', 'warna housing'] },
        { value: 'Housing: Salah dummy plug', label: 'Salah dummy plug', keywords: ['dummy plug', 'dummy'] },
        { value: 'Housing: Perbedaan dengan drawing jig', label: 'Perbedaan dengan drawing jig', keywords: ['drawing jig', 'beda jig', 'dwg jig'] },
      ],
    },
    {
      group: 'ASSEMBLING',
      items: [
        { value: 'ASSEMBLING: Salah dimensi', label: 'Salah dimensi', keywords: ['dimensi', 'ukuran panjang', 'jarak'] },
        { value: 'ASSEMBLING: Salah diameter cot', label: 'Salah diameter cot', keywords: ['diameter cot', 'cot'] },
        { value: 'ASSEMBLING: Salah tape', label: 'Salah tape', keywords: ['salah tape', 'tape', 'taping'] },
        { value: 'ASSEMBLING: Salah pengukuran', label: 'Salah pengukuran', keywords: ['pengukuran', 'ukur'] },
        { value: 'ASSEMBLING: Salah spot color', label: 'Salah spot color', keywords: ['spot color', 'spot'] },
        { value: 'ASSEMBLING: Salah jenis corugate', label: 'Salah jenis corugate', keywords: ['corugate', 'corrugate', 'corrugated', 'vo'] },
        { value: 'ASSEMBLING: Salah perlakuan tape', label: 'Salah perlakuan tape', keywords: ['perlakuan tape', 'lilitan tape', 'cara tape'] },
        { value: 'ASSEMBLING: Salah marker', label: 'Salah marker', keywords: ['marker', 'marking'] },
        { value: 'ASSEMBLING: Salah arah branch/trunk', label: 'Salah arah branch/trunk', keywords: ['branch/trunk', 'branch', 'trunk', 'cabang'] },
        { value: 'ASSEMBLING: Salah titik joint', label: 'Salah titik joint', keywords: ['titik joint', 'joint', 'splice'] },
        { value: 'ASSEMBLING: Salah 3D', label: 'Salah 3D', keywords: ['3d', 'gambar 3d'] },
        { value: 'ASSEMBLING: Perbedaan dengan drawing visual', label: 'Perbedaan dengan drawing visual', keywords: ['drawing visual', 'dwg visual', 'beda visual'] },
        { value: 'ASSEMBLING: Perbedaan dengan drawing housing', label: 'Perbedaan dengan drawing housing', keywords: ['drawing housing', 'dwg housing', 'beda housing'] },
      ],
    },
];

const VCFP_NG_CATEGORIES: DeptNgCategoryGroup[] = [
    {
      group: 'DRAWING VISUAL',
      items: [
        { value: 'DRAWING VISUAL: Salah dimensi', label: 'Salah dimensi', keywords: ['dimensi', 'jarak'] },
        { value: 'DRAWING VISUAL: Salah diameter cot', label: 'Salah diameter cot', keywords: ['diameter cot', 'cot'] },
        { value: 'DRAWING VISUAL: Salah tape', label: 'Salah tape', keywords: ['salah tape', 'tape', 'taping'] },
        { value: 'DRAWING VISUAL: Salah pengukuran', label: 'Salah pengukuran', keywords: ['pengukuran', 'ukur'] },
        { value: 'DRAWING VISUAL: Salah spot color', label: 'Salah spot color', keywords: ['spot color', 'spot'] },
        { value: 'DRAWING VISUAL: Salah jenis corugate', label: 'Salah jenis corugate', keywords: ['corugate', 'corrugate', 'corrugated'] },
        { value: 'DRAWING VISUAL: Salah perlakuan tape', label: 'Salah perlakuan tape', keywords: ['perlakuan tape', 'lilitan'] },
        { value: 'DRAWING VISUAL: Salah marker', label: 'Salah marker', keywords: ['marker', 'marking'] },
        { value: 'DRAWING VISUAL: Salah arah branch/trunk', label: 'Salah arah branch/trunk', keywords: ['branch/trunk', 'branch', 'trunk', 'cabang'] },
        { value: 'DRAWING VISUAL: Salah titik joint', label: 'Salah titik joint', keywords: ['titik joint', 'joint', 'splice'] },
        { value: 'DRAWING VISUAL: Perbedaan dengan drawing jig', label: 'Perbedaan dengan drawing jig', keywords: ['drawing jig', 'dwg jig'] },
        { value: 'DRAWING VISUAL: Salah 3D', label: 'Salah 3D', keywords: ['3d'] },
        { value: 'DRAWING VISUAL: Salah perlakuan solder', label: 'Salah perlakuan solder', keywords: ['solder', 'perlakuan solder'] },
        { value: 'DRAWING VISUAL: Salah pasang cover', label: 'Salah pasang cover', keywords: ['pasang cover', 'cover'] },
        { value: 'DRAWING VISUAL: Perbedaan posisi NP/BARCODE', label: 'Perbedaan posisi NP/BARCODE', keywords: ['np/barcode', 'barcode', 'posisi np', 'label'] },
      ],
    },
    {
      group: 'JSAcc',
      items: [
        { value: 'JSAcc: Salah retainer', label: 'Salah retainer', keywords: ['retainer'] },
        { value: 'JSAcc: Salah dummy plug', label: 'Salah dummy plug', keywords: ['dummy plug', 'dummy'] },
        { value: 'JSAcc: Salah joint connector', label: 'Salah joint connector', keywords: ['joint connector', 'joint konektor'] },
        { value: 'JSAcc: Salah foto', label: 'Salah foto', keywords: ['salah foto', 'foto'] },
        { value: 'JSAcc: Salah drawing', label: 'Salah drawing', keywords: ['salah drawing', 'drawing', 'dwg'] },
        { value: 'JSAcc: Salah part', label: 'Salah part', keywords: ['salah part', 'part'] },
        { value: 'JSAcc: Kurang point', label: 'Kurang point', keywords: ['kurang point', 'point'] },
        { value: 'JSAcc: Lebih/kurang Retainer & Dummy Plug', label: 'Lebih/kurang Retainer & Dummy Plug', keywords: ['lebih/kurang retainer', 'retainer & dummy', 'lebih retainer', 'kurang retainer'] },
      ],
    },
    {
      group: 'JSFin',
      items: [
        { value: 'JSFin: Salah foto', label: 'Salah foto', keywords: ['jsfin foto', 'foto final'] },
        { value: 'JSFin: Salah drawing', label: 'Salah drawing', keywords: ['jsfin drawing', 'drawing final'] },
        { value: 'JSFin: Kurang point', label: 'Kurang point', keywords: ['jsfin point', 'kurang point final'] },
        { value: 'JSFin: Salah Pemakaian Tape', label: 'Salah Pemakaian Tape', keywords: ['pemakaian tape', 'pakai tape'] },
        { value: 'JSFin: Kurang penambahan Detail', label: 'Kurang penambahan Detail', keywords: ['penambahan detail', 'kurang detail', 'detail'] },
      ],
    },
];

const COMBINED_ALL_NG_CATEGORIES: DeptNgCategoryGroup[] = [
  ...PP_NG_CATEGORIES,
  ...HA_NG_CATEGORIES,
  ...VCFP_NG_CATEGORIES,
];

export const PROD_DEPT_NG_CATEGORIES: Record<ProdDept, DeptNgCategoryGroup[]> = {
  PP: PP_NG_CATEGORIES,
  HA: HA_NG_CATEGORIES,
  VCFP: VCFP_NG_CATEGORIES,
  Proto: COMBINED_ALL_NG_CATEGORIES,
  'HE-DOM': COMBINED_ALL_NG_CATEGORIES,
  QA: COMBINED_ALL_NG_CATEGORIES,
  WHS: COMBINED_ALL_NG_CATEGORIES,
};

export const FULFILLMENT_SECTION_ITEMS: DeptNgCategoryItem[] = [
  {
    value: 'Part List Belum Tersedia',
    label: 'Part List Belum Tersedia',
    keywords: ['part list', 'partlist', 'bom'],
  },
  {
    value: 'WOS Belum Tersedia',
    label: 'WOS Belum Tersedia',
    keywords: ['wos', 'work sheet', 'worksheet', 'work operation'],
  },
  {
    value: 'Joint Drawing Belum Tersedia',
    label: 'Joint Drawing Belum Tersedia',
    keywords: ['joint drawing', 'jointdrawing', 'joint dwg', 'joint', 'splice'],
  },
  {
    value: 'Housing Drawing Belum Tersedia',
    label: 'Housing Drawing Belum Tersedia',
    keywords: ['housing drawing', 'housingdrawing', 'housing dwg', 'housing', 'konektor', 'connector'],
  },
  {
    value: 'Jig Drawing Belum Tersedia',
    label: 'Jig Drawing Belum Tersedia',
    keywords: ['jig drawing', 'jigdrawing', 'jig dwg', 'dwg jig'],
  },
  {
    value: 'Drawing Visual Belum Tersedia',
    label: 'Drawing Visual Belum Tersedia',
    keywords: ['drawing visual', 'drawingvisual', 'visual dwg', 'visual'],
  },
  {
    value: 'Job Station ACC Belum Tersedia',
    label: 'Job Station ACC Belum Tersedia',
    keywords: ['job station acc', 'jobstationacc', 'js acc', 'jsacc'],
  },
  {
    value: 'Job Station Fin Belum Tersedia',
    label: 'Job Station Fin Belum Tersedia',
    keywords: ['job station fin', 'jobstationfin', 'js fin', 'jsfin', 'job station final'],
  },
  {
    value: 'JIG Board Belum Tersedia',
    label: 'JIG Board Belum Tersedia',
    keywords: ['jig board', 'jigboard', 'papan jig'],
  },
  {
    value: 'Checker Board Belum Tersedia',
    label: 'Checker Board Belum Tersedia',
    keywords: ['checker board', 'checkerboard', 'checker'],
  },
];

export const FULFILLMENT_CATEGORY_GROUPS: DeptNgCategoryGroup[] = [
  {
    group: 'Section PIC ENG Belum Tersedia',
    items: FULFILLMENT_SECTION_ITEMS,
  },
];

export function getCategoryGroupsForDocType(
  prodDept: ProdDept,
  docType: DocType = 'ng'
): DeptNgCategoryGroup[] {
  if (docType === 'fulfillment') {
    return FULFILLMENT_CATEGORY_GROUPS;
  }
  return PROD_DEPT_NG_CATEGORIES[prodDept];
}

export function getDeptCategoryFlatList(
  prodDept: ProdDept,
  docType: DocType = 'ng'
): DeptNgCategoryItem[] {
  return getCategoryGroupsForDocType(prodDept, docType).flatMap((g) => g.items);
}

export interface TagRule {
  tag: string;
  keywords: string[];
}

export const TAG_RULES: TagRule[] = [
  {
    tag: 'Salah Standar / Spec',
    keywords: [
      'std',
      'standar',
      'standart',
      'stndar',
      'standard',
      'spec',
      'spesifikasi',
      'drawing',
      'dwg',
      'tidak sesuai',
    ],
  },
  {
    tag: 'Posisi / Dimensi Geser',
    keywords: [
      'pos',
      'posisi',
      'geser',
      'miring',
      'terbalik',
      'kebalik',
      'lokasi',
      'titik',
      'jarak',
      'offset',
      'melenceng',
    ],
  },
  {
    tag: 'Panjang Tidak Sesuai',
    keywords: [
      'pjg',
      'panjang',
      'kependekan',
      'pendek',
      'kelebihan',
      'kepanjangan',
      'molor',
      'kurang panjang',
    ],
  },
  {
    tag: 'Salah Material / Part',
    keywords: [
      'mat',
      'material',
      'part',
      'komponen',
      'terminal',
      'housing',
      'konektor',
      'connector',
      'seal',
      'wire',
      'kabel',
      'beda part',
      'salah part',
      'warna',
    ],
  },
  {
    tag: 'Crimping / Kupasan NG',
    keywords: [
      'crimp',
      'crimping',
      'kupas',
      'kupasan',
      'strip',
      'stripping',
      'serabut',
      'terjepit',
      'bellmouth',
      'core',
      'insulation',
      'kelupas',
    ],
  },
  {
    tag: 'Taping / Tube / Clamping',
    keywords: [
      'tape',
      'taping',
      'isolasi',
      'tube',
      'vo',
      'cot',
      'corrugated',
      'clamp',
      'klem',
      'band',
      'ikat',
      'lilitan',
    ],
  },
  {
    tag: 'Kerusakan Fisik / Visual',
    keywords: [
      'lecet',
      'gores',
      'patah',
      'pecah',
      'rusak',
      'penyok',
      'putus',
      'kotor',
      'sobek',
      'bengkok',
    ],
  },
];

export const DOMAIN_SYNONYMS: Record<string, string[]> = {
  std: ['salah standar', 'standar', 'standart', 'stndar', 'spec', 'spesifikasi'],
  standar: ['std', 'standart', 'stndar', 'spec', 'salah standar'],
  standart: ['std', 'standar', 'stndar', 'spec'],
  stndar: ['std', 'standar', 'standart'],
  pos: ['posisi', 'geser', 'miring', 'terbalik', 'dimensi'],
  posisi: ['pos', 'geser', 'miring', 'terbalik', 'lokasi'],
  geser: ['pos', 'posisi', 'melenceng', 'miring'],
  pjg: ['panjang', 'kependekan', 'kepanjangan', 'kelebihan'],
  panjang: ['pjg', 'kependekan', 'kepanjangan', 'kelebihan', 'pendek'],
  kependekan: ['pjg', 'panjang', 'pendek'],
  kelebihan: ['pjg', 'panjang', 'kepanjangan'],
  mat: ['material', 'part', 'komponen', 'salah material', 'beda part'],
  material: ['mat', 'part', 'komponen', 'salah part', 'beda part'],
  part: ['mat', 'material', 'komponen', 'salah part'],
  crimp: ['crimping', 'terminal', 'terjepit'],
  kupas: ['kupasan', 'strip', 'stripping', 'kelupas'],
  dwg: ['drawing', 'standar', 'std', 'spec'],
  kritis: ['critical', 'stop line', 'urgent'],
  tinggi: ['high'],
  normal: ['biasa'],
  revisi: ['need_info', 'perlu info', 'klarifikasi'],
};

export const PRIORITY_ORDER: Record<TicketPriority, number> = {
  critical: 0,
  high: 1,
  normal: 2,
};

export const PRIORITY_META: Record<
  TicketPriority,
  {
    shortLabel: string;
    fullLabel: string;
    textClass: string;
    dotColor: string;
    surfaceTint: string;
  }
> = {
  critical: {
    shortLabel: 'KRITIS',
    fullLabel: 'Kritis / Stop Line',
    textClass: 'text-red-700',
    dotColor: 'bg-red-600',
    surfaceTint: 'bg-red-50/70',
  },
  high: {
    shortLabel: 'TINGGI',
    fullLabel: 'Prioritas Tinggi',
    textClass: 'text-amber-700',
    dotColor: 'bg-amber-600',
    surfaceTint: 'bg-amber-50/60',
  },
  normal: {
    shortLabel: 'NORMAL',
    fullLabel: 'Normal',
    textClass: 'text-slate-600',
    dotColor: 'bg-slate-400',
    surfaceTint: 'bg-white',
  },
};

export function normalizeText(str: string | null | undefined): string {
  if (!str) return '';
  return str
    .toLowerCase()
    .replace(/[^a-z0-9\s\-/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeCode(str: string | null | undefined): string {
  if (!str) return '';
  return str.trim().toUpperCase().replace(/\s+/g, '');
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function extractTagsFromText(
  rawText: string,
  prodDept?: ProdDept,
  docType: DocType = 'ng'
): string[] {
  const norm = ' ' + normalizeText(rawText) + ' ';
  const matchedTags: string[] = [];

  if (docType === 'fulfillment') {
    FULFILLMENT_SECTION_ITEMS.forEach((item) => {
      const isMatch = item.keywords.some((kw) => {
        const kwNorm = normalizeText(kw);
        if (!kwNorm) return false;
        if (kwNorm.length <= 3) {
          const regex = new RegExp(`(?:^|\\s|\\-|\\/)${escapeRegex(kwNorm)}(?:$|\\s|\\-|\\/)`, 'i');
          return regex.test(norm);
        }
        return norm.includes(kwNorm);
      });
      if (isMatch && !matchedTags.includes(item.value)) {
        matchedTags.push(item.value);
      }
    });
    return matchedTags.length > 0 ? matchedTags.slice(0, 6) : [FALLBACK_TAG];
  }

  if (prodDept && PROD_DEPT_NG_CATEGORIES[prodDept]) {
    const deptItems = getDeptCategoryFlatList(prodDept, 'ng');
    deptItems.forEach((item) => {
      const isMatch = item.keywords.some((kw) => {
        const kwNorm = normalizeText(kw);
        if (!kwNorm) return false;
        if (kwNorm.length <= 3) {
          const regex = new RegExp(`(?:^|\\s|\\-|\\/)${escapeRegex(kwNorm)}(?:$|\\s|\\-|\\/)`, 'i');
          return regex.test(norm);
        }
        return norm.includes(kwNorm);
      });
      if (isMatch && !matchedTags.includes(item.value)) {
        matchedTags.push(item.value);
      }
    });
    if (matchedTags.length > 0) {
      return matchedTags.slice(0, 6);
    }
  }

  TAG_RULES.forEach((rule) => {
    const isMatch = rule.keywords.some((kw) => {
      const kwNorm = normalizeText(kw);
      if (!kwNorm) return false;
      if (kwNorm.length <= 3) {
        const regex = new RegExp(`(?:^|\\s|\\-|\\/)${escapeRegex(kwNorm)}(?:$|\\s|\\-|\\/)`, 'i');
        return regex.test(norm);
      }
      return norm.includes(kwNorm);
    });

    if (isMatch && !matchedTags.includes(rule.tag)) {
      matchedTags.push(rule.tag);
    }
  });

  return matchedTags.length > 0 ? matchedTags.slice(0, 10) : [FALLBACK_TAG];
}

export function summarizeComplaintTitle(rawText: string | null | undefined, fallbackTag?: string): string {
  const cleaned = (rawText || '')
    .replace(/\r?\n+/g, ' ')
    .replace(
      /^(keluhan|masalah|info|laporan|permisi|halo|mohon\s+bantuannya|mohon\s+dicek|tolong\s+cek|tolong|ditemukan|terdapat|ada)\s*[:,-]?\s*/i,
      ''
    )
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) {
    return fallbackTag || 'Keluhan NG Customer';
  }

  // Take primary sentence or clause before period/semicolon/comma
  const firstClause = cleaned.split(/[.;!?,]/)[0].trim() || cleaned;

  // Split before secondary conjunctions or trailing comparison/context clauses ("dari titik standar", "dari standar", "pada saat", "sehingga", "karena", "dan", "serta")
  const coreClause =
    firstClause
      .split(
        /\s+(?:dari\s+titik\s+standar|dari\s+standar|sesuai\s+standar|terhadap\s+standar|pada\s+saat|pada\s+proses|di\s+line|sehingga|karena|mohon|tolong|dan|serta)\b/i
      )[0]
      ?.trim() || firstClause;

  // Remove minor filler words while preserving technical part names, numbers, and problem verbs
  const fillerWords = new Set(['yang', 'sekitar', 'kurang', 'lebih', 'kira-kira', 'agak', 'cukup']);
  const tokens = coreClause
    .split(' ')
    .filter((w) => w && !fillerWords.has(w.toLowerCase()));

  // Keep up to 6 key words so it forms a short, complete "part + problem" essence sentence
  const conciseWords = tokens.slice(0, 6);
  const summary = (conciseWords.join(' ') || coreClause).trim();

  return summary.charAt(0).toUpperCase() + summary.slice(1);
}

export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  const alen = a.length;
  const blen = b.length;
  if (alen === 0) return blen;
  if (blen === 0) return alen;
  if (Math.abs(alen - blen) > 2) return 99;

  const matrix = Array.from({ length: alen + 1 }, () => new Array<number>(blen + 1).fill(0));
  for (let i = 0; i <= alen; i++) matrix[i][0] = i;
  for (let j = 0; j <= blen; j++) matrix[0][j] = j;

  for (let i = 1; i <= alen; i++) {
    for (let j = 1; j <= blen; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }
  return matrix[alen][blen];
}

export function matchesSmartQuery(ticket: Ticket, query: string): boolean {
  const cleanQuery = normalizeText(query);
  if (!cleanQuery) return true;

  const queryTokens = cleanQuery.split(' ').filter(Boolean);

  const displayRegNo = getTicketDisplayRegNo(ticket);
  const rawRegSeq = displayRegNo.split('/')[0]?.trim() || '';
  const regSeqInt = /^\d+$/.test(rawRegSeq) ? String(Number.parseInt(rawRegSeq, 10)) : '';

  const combinedField = normalizeText(
    [
      displayRegNo,
      displayRegNo.replace(/\//g, ' '),
      ticket.regNo || '',
      ticket.docType === 'fulfillment' ? 'document fullfillment fulfillment doc' : 'document ng',
      ticket.prodDept || '',
      ticket.assyNo,
      ticket.cctNo,
      ticket.wpNo || '',
      ticket.priority,
      PRIORITY_META[ticket.priority].fullLabel,
      ticket.status === 'need_info' ? 'perlu info revisi' : ticket.status,
      ticket.prodPic,
      ticket.engPic,
      ticket.rawText,
      ticket.revisionNote,
      ticket.revisionReply,
      ticket.engSolution,
      ...(ticket.tags || []),
    ].join(' ')
  );

  const fieldWords = combinedField.split(' ').filter(Boolean);
  const exactRegNo = normalizeText(displayRegNo);
  const exactStoredRegNo = normalizeText(ticket.regNo || '');
  const exactAssy = normalizeText(ticket.assyNo);
  const exactCct = normalizeText(ticket.cctNo);
  const exactWp = normalizeText(ticket.wpNo || '');

  return queryTokens.every((qToken) => {
    const isNumericToken = /^\d+$/.test(qToken);
    if (isNumericToken && regSeqInt) {
      const qInt = String(Number.parseInt(qToken, 10));
      if (rawRegSeq === qToken || regSeqInt === qInt) {
        return true;
      }
    }

    if (
      (exactRegNo && (qToken.includes('/') || qToken.length >= 2) && exactRegNo.includes(qToken)) ||
      (exactStoredRegNo && (qToken.includes('/') || qToken.length >= 2) && exactStoredRegNo.includes(qToken)) ||
      exactAssy.includes(qToken) ||
      (exactCct && exactCct.includes(qToken)) ||
      (exactWp && exactWp.includes(qToken))
    ) {
      return true;
    }

    const synonyms = DOMAIN_SYNONYMS[qToken] || [];
    const candidateTerms = [qToken, ...synonyms.map((s) => normalizeText(s))];

    for (const term of candidateTerms) {
      if (term.length <= 3) {
        if (fieldWords.includes(term)) return true;
      } else {
        if (combinedField.includes(term)) return true;
      }
    }

    if (qToken.length >= 4) {
      const maxDist = qToken.length >= 7 ? 2 : 1;
      for (const fWord of fieldWords) {
        if (fWord.length < 4) continue;
        if (levenshteinDistance(qToken, fWord) <= maxDist) {
          return true;
        }
      }
    }

    return false;
  });
}

export function matchesDateRange(epochMs: number, range: DateRangeFilter, nowMs: number): boolean {
  if (range === 'all') return true;
  if (range === 'today') {
    const startOfToday = new Date(nowMs);
    startOfToday.setHours(0, 0, 0, 0);
    return epochMs >= startOfToday.getTime();
  }
  const days = range === '7d' ? 7 : 30;
  return nowMs - epochMs <= days * 24 * 60 * 60 * 1000;
}

export function formatAgingDuration(reportedAtMs: number, nowMs: number = Date.now()): {
  label: string;
  severity: 'normal' | 'warning' | 'overdue';
} {
  const diffMs = Math.max(0, nowMs - reportedAtMs);
  const totalMinutes = Math.floor(diffMs / 60000);
  const totalHours = Math.floor(totalMinutes / 60);
  const days = Math.floor(totalHours / 24);

  let label: string;
  if (totalMinutes < 1) {
    label = '<1m';
  } else if (totalMinutes < 60) {
    label = `${totalMinutes}m`;
  } else if (totalHours < 24) {
    const remMin = totalMinutes % 60;
    label = remMin > 0 ? `${totalHours}j ${remMin}m` : `${totalHours}j`;
  } else {
    const remHours = totalHours % 24;
    label = remHours > 0 ? `${days}h ${remHours}j` : `${days}h`;
  }

  let severity: 'normal' | 'warning' | 'overdue' = 'normal';
  if (totalHours >= 4) {
    severity = 'overdue';
  } else if (totalHours >= 1) {
    severity = 'warning';
  }

  return { label, severity };
}

export function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const isLikelyImage =
      Boolean(file) &&
      (file.type.startsWith('image/') ||
        (file.type === '' && /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(file.name || '')));
    if (!isLikelyImage) {
      reject(new Error('File bukan gambar valid.'));
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const MAX_DIM = 960;
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;

        if (width > MAX_DIM || height > MAX_DIM) {
          const ratio = Math.min(MAX_DIM / width, MAX_DIM / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }

        const encodeAtSize = (w: number, h: number): string => {
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            throw new Error('Canvas context tidak tersedia.');
          }
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);

          let quality = 0.72;
          let result = canvas.toDataURL('image/jpeg', quality);
          while (result.length > 235000 && quality > 0.34) {
            quality -= 0.09;
            result = canvas.toDataURL('image/jpeg', quality);
          }
          return result;
        };

        let dataUrl = encodeAtSize(width, height);
        let attempts = 0;
        while (dataUrl.length > 250000 && attempts < 3) {
          width = Math.max(320, Math.round(width * 0.78));
          height = Math.max(320, Math.round(height * 0.78));
          dataUrl = encodeAtSize(width, height);
          attempts += 1;
        }

        URL.revokeObjectURL(objectUrl);

        if (dataUrl.length > 255000) {
          reject(
            new Error('Ukuran gambar terlalu besar setelah dikompres. Coba ambil foto dengan jarak sedikit lebih jauh.')
          );
          return;
        }

        resolve(dataUrl);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err instanceof Error ? err : new Error('Gagal memproses gambar.'));
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Gagal membaca gambar dari kamera atau galeri.'));
    };
    img.src = objectUrl;
  });
}

export function formatDateTime(epochMs: number | null | undefined): string {
  if (!epochMs) return '-';
  const d = new Date(epochMs);
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateTimeShort(epochMs: number | null | undefined): string {
  return formatDateTime(epochMs);
}

const MONTH_SHORT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

export function formatPhaseDateTime(epochMs: number | null | undefined): string {
  if (!epochMs || !Number.isFinite(epochMs)) return '-';
  const d = new Date(epochMs);
  if (Number.isNaN(d.getTime())) return '-';
  const day = String(d.getDate()).padStart(2, '0');
  const month = MONTH_SHORT_ID[d.getMonth()] || '';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${day} ${month}, ${hh}:${mm}`;
}

export function formatPhaseDelta(
  fromMs: number | null | undefined,
  toMs: number | null | undefined
): string | null {
  if (!fromMs || !toMs) return null;
  const diffMs = Math.max(0, toMs - fromMs);
  const totalMinutes = Math.floor(diffMs / 60000);
  if (totalMinutes < 1) return '<1m';
  if (totalMinutes < 60) return `+${totalMinutes}m`;
  const totalHours = Math.floor(totalMinutes / 60);
  const remMin = totalMinutes % 60;
  if (totalHours < 24) {
    return remMin > 0 ? `+${totalHours}j ${remMin}m` : `+${totalHours}j`;
  }
  const days = Math.floor(totalHours / 24);
  const remHours = totalHours % 24;
  return remHours > 0 ? `+${days}h ${remHours}j` : `+${days}h`;
}

export const DEFAULT_WORKSPACE_ID = 'WS-NGFLOW-LINE01';
export const DEFAULT_PROD_CODE = '102030';
export const DEFAULT_PROD_PP_CODE = '102031';
export const DEFAULT_PROD_HA_CODE = '102032';
export const DEFAULT_PROD_VCFP_CODE = '102033';
export const DEFAULT_PROD_PROTO_CODE = '102034';
export const DEFAULT_PROD_HEDOM_CODE = '102035';
export const DEFAULT_PROD_QA_CODE = '102036';
export const DEFAULT_PROD_WHS_CODE = '102037';
export const DEFAULT_ENG_CODE = '405060';
export const DEFAULT_PIC_ENG_CODE = '708090';
export const DEFAULT_MANAGER_CODE = '111111';

export const ENG_SECTION_META: Record<
  EngSectionId,
  {
    id: EngSectionId;
    label: string;
    shortTag: string;
    description: string;
  }
> = {
  'Part List': {
    id: 'Part List',
    label: 'Part List',
    shortTag: 'BOM / Part',
    description: 'Daftar komponen, part number & struktur BOM',
  },
  WOS: {
    id: 'WOS',
    label: 'WOS',
    shortTag: 'Work Sheet',
    description: 'Work Operation Sheet & standar urutan proses',
  },
  JointDrawing: {
    id: 'JointDrawing',
    label: 'JointDrawing',
    shortTag: 'Joint DWG',
    description: 'Gambar sambungan, splice & ultrasonic joint',
  },
  HousingDrawing: {
    id: 'HousingDrawing',
    label: 'HousingDrawing',
    shortTag: 'Housing DWG',
    description: 'Gambar konektor, lock pin & housing cavity',
  },
  JigDrawing: {
    id: 'JigDrawing',
    label: 'JigDrawing',
    shortTag: 'Jig DWG',
    description: 'Gambar jig board, holder & titik clamp',
  },
  DrawingVisual: {
    id: 'DrawingVisual',
    label: 'DrawingVisual',
    shortTag: 'Visual DWG',
    description: 'Standar visual, warna, marking & posisi taping',
  },
  JobStationACC: {
    id: 'JobStationACC',
    label: 'JobStationACC',
    shortTag: 'JS ACC',
    description: 'Instruksi job station aksesoris & grommet',
  },
  JobStationFin: {
    id: 'JobStationFin',
    label: 'JobStationFin',
    shortTag: 'JS Fin',
    description: 'Instruksi job station final & uji kontinuitas',
  },
  JigBoard: {
    id: 'JigBoard',
    label: 'JIG Board',
    shortTag: 'JIG Board',
    description: 'Pembuatan, modifikasi & verifikasi fisik papan JIG Board',
  },
  CheckerBoard: {
    id: 'CheckerBoard',
    label: 'Checker Board',
    shortTag: 'Checker Bd',
    description: 'Pemeriksaan, setting & verifikasi fisik papan Checker Board',
  },
};

export const APP_SHORT_NAME = 'RESOLVE';

export const DOC_TYPE_META: Record<
  DocType,
  {
    id: DocType;
    label: string;
    shortLabel: string;
    description: string;
  }
> = {
  ng: {
    id: 'ng',
    label: 'Document NG',
    shortLabel: 'Doc NG',
    description: 'Laporan ketidaksesuaian / NG (Assy, No.CCT/No Ujung/Posisi, dan WP wajib diisi).',
  },
  fulfillment: {
    id: 'fulfillment',
    label: 'Document Fullfillment',
    shortLabel: 'Fullfillment',
    description: 'Permintaan pemenuhan dokumen (No.CCT/No Ujung/Posisi dan WP bersifat opsional).',
  },
};

export function getTicketDocType(ticket?: Pick<Ticket, 'docType'> | null): DocType {
  return ticket?.docType === 'fulfillment' ? 'fulfillment' : 'ng';
}

export function getDocTypeLabel(docType?: DocType | null): string {
  return docType === 'fulfillment' ? 'Document Fullfillment' : 'Document NG';
}

export const JIG_BOARD_TRIGGER_SECTIONS: readonly EngSectionId[] = [
  'DrawingVisual',
  'JigDrawing',
];

export function hasJigBoardTriggerSection(sections: readonly EngSectionId[] | undefined): boolean {
  if (!sections || sections.length === 0) return false;
  return JIG_BOARD_TRIGGER_SECTIONS.some((sec) => sections.includes(sec));
}

export function ensureJigBoardAutoSelected(sections: readonly EngSectionId[]): EngSectionId[] {
  const unique = new Set<EngSectionId>();
  for (const s of sections) {
    if (isValidEngSectionId(s)) {
      unique.add(s);
    }
  }
  if (JIG_BOARD_TRIGGER_SECTIONS.some((trigger) => unique.has(trigger))) {
    unique.add('JigBoard');
  }
  return ENG_SECTION_IDS.filter((id) => unique.has(id));
}

export interface JigBoardLockInfo {
  locked: boolean;
  triggerSections: EngSectionId[];
  closedTriggerSections: EngSectionId[];
  pendingTriggerSections: EngSectionId[];
  reason: string;
}

export function getJigBoardLockInfo(
  ticket: Pick<Ticket, 'affectedSections' | 'sectionStates'> | null | undefined
): JigBoardLockInfo {
  if (!ticket) {
    return {
      locked: false,
      triggerSections: [],
      closedTriggerSections: [],
      pendingTriggerSections: [],
      reason: '',
    };
  }
  const affected = ticket.affectedSections || [];
  const triggerSections = JIG_BOARD_TRIGGER_SECTIONS.filter((sec) => affected.includes(sec));
  if (triggerSections.length === 0) {
    return {
      locked: false,
      triggerSections: [],
      closedTriggerSections: [],
      pendingTriggerSections: [],
      reason: '',
    };
  }
  const closedTriggerSections = triggerSections.filter(
    (sec) => ticket.sectionStates?.[sec]?.status === 'close'
  );
  const pendingTriggerSections = triggerSections.filter(
    (sec) => ticket.sectionStates?.[sec]?.status !== 'close'
  );
  const locked = closedTriggerSections.length === 0;
  const labels = triggerSections.map((sec) => ENG_SECTION_META[sec].label).join(' / ');
  const reason = locked
    ? `Menunggu ${labels} berstatus CLOSE terlebih dahulu sebelum Jig Board dapat dikerjakan.`
    : '';
  return {
    locked,
    triggerSections,
    closedTriggerSections,
    pendingTriggerSections,
    reason,
  };
}

export function extractProblemCategorySegment(
  tags: string[] | undefined,
  prodDept: ProdDept,
  docType: DocType = 'ng'
): string {
  const firstTag = (tags?.[0] || '').trim();
  if (firstTag && firstTag !== FALLBACK_TAG) {
    const strippedFulfillment =
      docType === 'fulfillment'
        ? firstTag.replace(/\s+belum\s+tersedia$/i, '').trim()
        : firstTag;
    const colonIdx = strippedFulfillment.indexOf(':');
    const rawGroup = (
      colonIdx >= 0 ? strippedFulfillment.slice(0, colonIdx) : strippedFulfillment
    ).trim();
    const upper = rawGroup.toUpperCase();
    if (upper === 'HOUSING') return 'Housing';
    if (upper === 'ASSEMBLING') return 'Assembling';
    if (upper === 'PREPARATION' || upper === 'PP') return 'PP';
    if (upper === 'DRAWING VISUAL' || upper === 'DRAWINGVISUAL') return 'DrawingVisual';
    if (upper === 'JSACC' || upper === 'JOB STATION ACC' || upper === 'JOBSTATIONACC') return 'JobStationACC';
    if (upper === 'JSFIN' || upper === 'JOB STATION FIN' || upper === 'JOBSTATIONFIN') return 'JobStationFin';
    if (upper === 'CHECKER BOARD' || upper === 'CHECKERBOARD') return 'CheckerBoard';
    if (upper === 'JIG BOARD' || upper === 'JIGBOARD') return 'JigBoard';
    if (upper === 'JOINT DRAWING' || upper === 'JOINTDRAWING') return 'JointDrawing';
    if (upper === 'HOUSING DRAWING' || upper === 'HOUSINGDRAWING') return 'HousingDrawing';
    if (upper === 'JIG DRAWING' || upper === 'JIGDRAWING') return 'JigDrawing';
    if (upper === 'PART LIST' || upper === 'PARTLIST') return 'PartList';
    if (upper === 'WOS') return 'WOS';
    const sanitized = rawGroup
      .replace(/[^a-zA-Z0-9-]+/g, '')
      .slice(0, 18);
    if (sanitized) return sanitized;
  }
  if (docType === 'fulfillment') return 'Fullfillment';
  return prodDept;
}

export function computeNextTicketSeqNo(
  existingTickets: Array<Pick<Ticket, 'regNo' | 'reportedAtMs'>>,
  nowMs: number = Date.now()
): number {
  const ref = new Date(nowMs);
  const targetMonth = ref.getMonth();
  const targetYear = ref.getFullYear();
  let maxSeq = 0;
  let sameMonthCount = 0;

  for (const t of existingTickets) {
    if (!t.reportedAtMs) continue;
    const d = new Date(t.reportedAtMs);
    if (d.getMonth() !== targetMonth || d.getFullYear() !== targetYear) continue;
    sameMonthCount += 1;
    if (t.regNo) {
      const m = /^(\d+)\//.exec(t.regNo.trim());
      if (m) {
        const num = Number.parseInt(m[1], 10);
        if (Number.isFinite(num) && num > maxSeq) {
          maxSeq = num;
        }
      }
    }
  }
  return Math.max(maxSeq, sameMonthCount) + 1;
}

export function formatTicketRegNo(params: {
  seqNo: number;
  prodDept: ProdDept;
  tags?: string[];
  docType?: DocType;
  reportedAtMs?: number;
}): string {
  const d = new Date(params.reportedAtMs || Date.now());
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = String(d.getFullYear());
  const seq = String(Math.max(1, Math.floor(params.seqNo))).padStart(3, '0');
  const category = extractProblemCategorySegment(
    params.tags,
    params.prodDept,
    params.docType || 'ng'
  );
  return `${seq}/${params.prodDept}/${APP_SHORT_NAME}/${category}/${mm}/${yyyy}`.slice(0, 100);
}

function buildNumericFallbackSeq(id: string | undefined, reportedAtMs?: number): string {
  const digitsOnly = (id || '').replace(/\D+/g, '');
  let num = digitsOnly ? Number.parseInt(digitsOnly.slice(-6), 10) : 0;
  if (!Number.isFinite(num) || num <= 0) {
    let hash = 0;
    const src = id || String(reportedAtMs || 1);
    for (let i = 0; i < src.length; i++) {
      hash = (hash * 31 + src.charCodeAt(i)) % 9999;
    }
    num = hash + 1;
  }
  return String(num).padStart(3, '0');
}

export function getTicketDisplayRegNo(
  ticket: Pick<Ticket, 'regNo' | 'id' | 'prodDept' | 'tags' | 'docType' | 'reportedAtMs'>
): string {
  const numericSeqFallback = buildNumericFallbackSeq(ticket.id, ticket.reportedAtMs);
  if (ticket.regNo && ticket.regNo.trim()) {
    const trimmed = ticket.regNo.trim();
    if (/^\d+\//.test(trimmed)) {
      return trimmed;
    }
    const slashIdx = trimmed.indexOf('/');
    if (slashIdx > 0) {
      return `${numericSeqFallback}${trimmed.slice(slashIdx)}`;
    }
  }
  const d = new Date(ticket.reportedAtMs || Date.now());
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = String(d.getFullYear());
  const category = extractProblemCategorySegment(
    ticket.tags,
    ticket.prodDept,
    ticket.docType || 'ng'
  );
  return `${numericSeqFallback}/${ticket.prodDept}/${APP_SHORT_NAME}/${category}/${mm}/${yyyy}`;
}

export const MAX_PHOTOS_PER_ENTRY = 6;

export function parseCctItems(cctNo: string | null | undefined): string[] {
  if (!cctNo) return [];
  return cctNo
    .split(',')
    .map((item) => item.trim())
    .filter((item) => Boolean(item) && item !== '-');
}

export function formatCctCompactSummary(cctNo: string | null | undefined): string {
  const items = parseCctItems(cctNo);
  if (items.length === 0) return (cctNo || '').trim();
  if (items.length === 1) return items[0];
  return `${items[0]} (+${items.length - 1} CCT)`;
}

export function dedupePhotoIds(
  ids: Array<string | null | undefined>,
  max = MAX_PHOTOS_PER_ENTRY
): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of ids) {
    if (typeof raw !== 'string') continue;
    const parts = raw.includes(',') ? raw.split(',') : [raw];
    for (const part of parts) {
      const clean = part.trim().slice(0, 128);
      if (!clean || seen.has(clean)) continue;
      seen.add(clean);
      out.push(clean);
      if (out.length >= max) return out;
    }
  }
  return out;
}

export function packPhotoIds(
  ids: Array<string | null | undefined>,
  maxLen = 128
): string {
  const unique = dedupePhotoIds(ids, MAX_PHOTOS_PER_ENTRY);
  if (unique.length === 0) return '';
  let packed = '';
  for (const id of unique) {
    const candidate = packed ? `${packed},${id}` : id;
    if (candidate.length > maxLen) break;
    packed = candidate;
  }
  return packed || unique[0].slice(0, maxLen);
}

export function getMessagePhotoIds(
  msg: Pick<ThreadMessage, 'hasPhoto' | 'photoId' | 'photoIds'> | null | undefined
): string[] {
  if (!msg) return [];
  const list = dedupePhotoIds([...(msg.photoIds || []), msg.photoId]);
  if (list.length > 0) return list;
  return msg.hasPhoto && msg.photoId ? [msg.photoId] : [];
}

export function getTicketProdPhotoIds(
  ticket: Pick<Ticket, 'hasProdPhoto' | 'prodPhotoId' | 'prodPhotoIds'> | null | undefined
): string[] {
  if (!ticket) return [];
  const list = dedupePhotoIds([...(ticket.prodPhotoIds || []), ticket.prodPhotoId]);
  if (list.length > 0) return list;
  return ticket.hasProdPhoto && ticket.prodPhotoId ? [ticket.prodPhotoId] : [];
}

export function getTicketEngPhotoIds(
  ticket: Pick<Ticket, 'hasEngPhoto' | 'engPhotoId' | 'engPhotoIds'> | null | undefined
): string[] {
  if (!ticket) return [];
  const list = dedupePhotoIds([...(ticket.engPhotoIds || []), ticket.engPhotoId]);
  if (list.length > 0) return list;
  return ticket.hasEngPhoto && ticket.engPhotoId ? [ticket.engPhotoId] : [];
}

export function getSectionEvidencePhotoIds(
  state: Pick<SectionTaskState, 'hasEvidence' | 'evidencePhotoId' | 'evidencePhotoIds'> | null | undefined
): string[] {
  if (!state) return [];
  const list = dedupePhotoIds([...(state.evidencePhotoIds || []), state.evidencePhotoId]);
  if (list.length > 0) return list;
  return state.hasEvidence && state.evidencePhotoId ? [state.evidencePhotoId] : [];
}

export function formatAssyCctWpSummary(
  ticket: Pick<Ticket, 'assyNo' | 'cctNo' | 'wpNo'>,
  separator = ' · '
): string {
  const parts: string[] = [];
  if (ticket.assyNo) parts.push(ticket.assyNo);
  const compactCct = formatCctCompactSummary(ticket.cctNo);
  if (compactCct) parts.push(compactCct);
  if (ticket.wpNo) {
    parts.push(ticket.wpNo.toUpperCase().startsWith('WP') ? ticket.wpNo : `WP ${ticket.wpNo}`);
  }
  return parts.join(separator);
}

export function isValidEngSectionId(value: unknown): value is EngSectionId {
  return typeof value === 'string' && (ENG_SECTION_IDS as readonly string[]).includes(value);
}

export function normalizePicUserSections(
  sections?: unknown,
  fallbackSingle?: unknown
): EngSectionId[] {
  const result: EngSectionId[] = [];
  const seen = new Set<EngSectionId>();
  const add = (val: unknown) => {
    if (isValidEngSectionId(val) && !seen.has(val)) {
      seen.add(val);
      result.push(val);
    }
  };
  if (Array.isArray(sections)) {
    for (const item of sections) {
      add(item);
    }
  }
  if (result.length === 0 && fallbackSingle) {
    add(fallbackSingle);
  }
  return result.slice(0, 11);
}

export function getPicUserSections(
  user: Pick<PicEngUser, 'defaultSection' | 'defaultSections'> | null | undefined
): EngSectionId[] {
  if (!user) return [];
  return normalizePicUserSections(user.defaultSections, user.defaultSection);
}

export function formatPicUserSectionsLabel(
  user: Pick<PicEngUser, 'defaultSection' | 'defaultSections'> | null | undefined,
  emptyLabel = 'Lintas Section'
): string {
  const sections = getPicUserSections(user);
  if (sections.length === 0) return emptyLabel;
  return sections.map((sec) => ENG_SECTION_META[sec].label).join(', ');
}

export function createEmptySectionState(reportedAtMs?: number): SectionTaskState {
  return {
    status: 'open',
    picName: '',
    note: '',
    pendingReason: '',
    hasEvidence: false,
    evidencePhotoId: '',
    updatedAtMs: reportedAtMs || Date.now(),
    closedAtMs: null,
  };
}

export function getTicketSectionState(
  ticket: Pick<Ticket, 'sectionStates' | 'affectedSectionsUpdatedAtMs' | 'reportedAtMs'>,
  sectionId: EngSectionId
): SectionTaskState {
  const existing = ticket.sectionStates?.[sectionId];
  if (existing) return existing;
  return createEmptySectionState(ticket.affectedSectionsUpdatedAtMs || ticket.reportedAtMs);
}

export interface SectionPicAssignmentEvaluation {
  hasSpecificPic: boolean;
  assignedPicName: string;
  assignedPicUserId: string;
  isAssignedToMe: boolean;
  isIgnoredForCurrentPic: boolean;
}

export function getSectionAssignedPicKey(
  state?: Pick<SectionTaskState, 'assignedPicName' | 'assignedPicUserId'> | null
): string {
  if (!state) return '';
  const uid = (state.assignedPicUserId || '').trim();
  const nameKey = normalizeMpNameKey(state.assignedPicName || '');
  if (!uid && !nameKey) return '';
  return `${uid}|${nameKey}`;
}

export function evaluateSectionPicAssignment(
  state?: Pick<SectionTaskState, 'assignedPicName' | 'assignedPicUserId'> | null,
  loggedInPicUser?: PicEngUser | null
): SectionPicAssignmentEvaluation {
  const assignedPicName = (state?.assignedPicName || '').trim();
  const assignedPicUserId = (state?.assignedPicUserId || '').trim();
  const hasSpecificPic = Boolean(assignedPicUserId || assignedPicName);

  if (!hasSpecificPic) {
    return {
      hasSpecificPic: false,
      assignedPicName: '',
      assignedPicUserId: '',
      isAssignedToMe: false,
      isIgnoredForCurrentPic: false,
    };
  }

  const assignedNameKey = normalizeMpNameKey(assignedPicName);
  const loggedInNameKey = loggedInPicUser
    ? loggedInPicUser.nameKey || normalizeMpNameKey(loggedInPicUser.name)
    : '';

  const isAssignedToMe = Boolean(
    loggedInPicUser &&
      ((assignedPicUserId && assignedPicUserId === loggedInPicUser.id) ||
        (assignedNameKey && loggedInNameKey && assignedNameKey === loggedInNameKey))
  );

  return {
    hasSpecificPic: true,
    assignedPicName,
    assignedPicUserId,
    isAssignedToMe,
    isIgnoredForCurrentPic: !isAssignedToMe,
  };
}

export function computeAdminMonitoringStatus(
  ticket: Pick<Ticket, 'affectedSections' | 'sectionStates' | 'adminSectionMonitoringPending'>
): AdminMonitoringStatus | null {
  const sections = ticket.affectedSections || [];
  if (sections.length === 0) return null;
  if (ticket.adminSectionMonitoringPending) return 'pending';

  let closedCount = 0;
  for (const sec of sections) {
    if (ticket.sectionStates?.[sec]?.status === 'close') {
      closedCount += 1;
    }
  }

  if (closedCount === sections.length) return 'close';
  if (closedCount > 0) return 'on_progress';
  return 'open';
}

export function areAllAffectedSectionsClosed(
  affectedSections: EngSectionId[],
  sectionStates: Partial<Record<EngSectionId, SectionTaskState>> | undefined
): boolean {
  if (!affectedSections || affectedSections.length === 0) return false;
  return affectedSections.every((sec) => sectionStates?.[sec]?.status === 'close');
}

export function buildAutoValidationFromSectionRemarks(
  affectedSections: EngSectionId[],
  sectionStates: Partial<Record<EngSectionId, SectionTaskState>> | undefined,
  fallbackPicName = 'PIC ENG'
): {
  engSolution: string;
  engPic: string;
  evidencePhotoId: string;
  evidencePhotoIds: string[];
} {
  const blocks: string[] = [];
  const picSet = new Set<string>();
  const collectedEvidenceIds: string[] = [];

  for (const sec of affectedSections) {
    const st = sectionStates?.[sec];
    const secLabel = ENG_SECTION_META[sec]?.label || sec;
    const picName = (st?.picName || '').trim();
    if (picName) picSet.add(picName);
    const secPhotoIds = getSectionEvidencePhotoIds(st);
    for (const pid of secPhotoIds) {
      if (!collectedEvidenceIds.includes(pid) && collectedEvidenceIds.length < MAX_PHOTOS_PER_ENTRY) {
        collectedEvidenceIds.push(pid);
      }
    }
    const remark = (st?.note || '').trim();
    if (remark) {
      blocks.push(
        picName
          ? `[${secLabel} — ${picName}]\n${remark}`
          : `[${secLabel}]\n${remark}`
      );
    } else {
      blocks.push(
        picName
          ? `[${secLabel} — ${picName}]\nStatus section telah diselesaikan (Close).`
          : `[${secLabel}]\nStatus section telah diselesaikan (Close).`
      );
    }
  }

  const compiledSolution = (
    blocks.length > 0
      ? blocks.join('\n\n')
      : 'Seluruh section terdampak telah diselesaikan (Close) oleh PIC ENG.'
  ).slice(0, 2900);

  const uniquePics = Array.from(picSet);
  const compiledPic = (
    uniquePics.length > 0 ? uniquePics.join(', ') : fallbackPicName || 'PIC ENG'
  ).slice(0, 80);

  return {
    engSolution: compiledSolution,
    engPic: compiledPic,
    evidencePhotoId: collectedEvidenceIds[0] || '',
    evidencePhotoIds: collectedEvidenceIds,
  };
}

export function normalizeAssyKey(assyNo: string): string {
  return assyNo.trim().toUpperCase();
}

export function computeAssyGroupMonitoringStatus(
  groupTickets: Array<
    Pick<Ticket, 'affectedSections' | 'sectionStates' | 'adminSectionMonitoringPending'>
  >
): AdminMonitoringStatus | null {
  let totalSlots = 0;
  let closedSlots = 0;
  let hasAdminPending = false;

  for (const t of groupTickets) {
    const sections = t.affectedSections || [];
    if (sections.length === 0) continue;
    if (t.adminSectionMonitoringPending) {
      hasAdminPending = true;
    }
    totalSlots += sections.length;
    for (const sec of sections) {
      if (t.sectionStates?.[sec]?.status === 'close') {
        closedSlots += 1;
      }
    }
  }

  if (totalSlots === 0) return null;
  if (hasAdminPending) return 'pending';
  if (closedSlots === totalSlots) return 'close';
  if (closedSlots > 0) return 'on_progress';
  return 'open';
}

export function getRoleDisplayLabel(role: Role): string {
  if (role === 'engineering') return 'Admin ENG';
  if (role === 'pic_eng') return 'PIC ENG';
  if (role === 'manager') return 'Manager';
  return 'Customer';
}

const SECTION_PARENTHETICAL_RE =
  /\s*\((?:pic\b|mp\b|section\b|sec\b|eng\b|wos\b|ppcs\b|part\s*list\b|joint\s*drawing\b|housing\s*drawing\b|jig\s*drawing\b|jig\s*board\b|checker\s*board\b|drawing\s*visual\b|job\s*station)[^)]*\)/gi;

const LEADING_ROLE_PREFIX_RE = /^(?:pic|mp)\s*[:.-]?\s+(?=[a-z0-9])/i;

function stripMpNameNoise(raw: string | null | undefined): string {
  if (!raw) return '';
  let text = raw
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(SECTION_PARENTHETICAL_RE, ' ')
    .replace(/[\r\n\t]+/g, ' ')
    .trim();

  text = text.replace(LEADING_ROLE_PREFIX_RE, '');
  // Normalize glued initials like "M.Rizki" -> "M. Rizki"
  text = text.replace(/([a-zA-Z])\.([a-zA-Z])/g, '$1. $2');
  // Replace underscores & stray separators with spaces
  text = text.replace(/[_/|,;:]+/g, ' ');
  // Strip stray leading/trailing dashes or dots (keeping single-letter initial dots like "M.")
  text = text.replace(/^[-.\s]+/, '').replace(/[-\s]+$/, '');
  text = text.replace(/\s{2,}/g, ' ').trim();
  return text;
}

/**
 * Produces a canonical comparison key for an MP / PIC ENG name so that
 * casing ("BUDI", "budi", "Budi"), extra spaces, dots/punctuation, or
 * role/section suffixes ("Budi (PIC WOS)") all resolve to the same person.
 */
export function normalizeMpNameKey(raw: string | null | undefined): string {
  const cleaned = stripMpNameNoise(raw);
  if (!cleaned) return '';
  return cleaned
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function titleCaseToken(token: string): string {
  if (!token) return '';
  // Remove trailing dot for regular words (length > 2) like "Budi." -> "Budi"
  let cleanToken = token;
  if (cleanToken.length > 2 && cleanToken.endsWith('.')) {
    cleanToken = cleanToken.replace(/\.+$/, '');
  }
  return cleanToken
    .split('-')
    .map((part) =>
      part
        .split("'")
        .map((seg) => (seg ? seg.charAt(0).toUpperCase() + seg.slice(1).toLowerCase() : ''))
        .join("'")
    )
    .join('-');
}

/**
 * Formats an MP / PIC ENG name into consistent Title Case without redundant
 * spaces or role suffixes (e.g. "BUDI  SANTOSO" -> "Budi Santoso").
 */
export function formatCanonicalMpName(raw: string | null | undefined): string {
  const cleaned = stripMpNameNoise(raw);
  if (!cleaned) return '';
  return cleaned
    .split(' ')
    .map(titleCaseToken)
    .filter(Boolean)
    .join(' ');
}

/**
 * Extracts a sorted, deduplicated list of canonical PIC ENG / MP names
 * observed across workspace tickets (used for autocomplete and filters).
 */
export function extractCanonicalPicEngNames(tickets: Ticket[]): string[] {
  const map = new Map<string, string>();
  for (const t of tickets) {
    if (!t.sectionStates) continue;
    for (const sec of ENG_SECTION_IDS) {
      const st = t.sectionStates[sec];
      if (!st?.picName) continue;
      const key = normalizeMpNameKey(st.picName);
      if (!key) continue;
      if (!map.has(key)) {
        map.set(key, formatCanonicalMpName(st.picName));
      }
    }
  }
  return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'id'));
}

export function generateSixDigitPin(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export function generateFourDigitUserCode(existingCodes?: Iterable<string>): string {
  const taken = new Set<string>(existingCodes ? Array.from(existingCodes) : []);
  for (let attempt = 0; attempt < 200; attempt++) {
    const candidate = String(Math.floor(1000 + Math.random() * 9000));
    if (!taken.has(candidate)) return candidate;
  }
  // Fallback sequential scan across 4-digit range 0000-9999 if almost saturated
  for (let n = 1000; n <= 9999; n++) {
    const candidate = String(n);
    if (!taken.has(candidate)) return candidate;
  }
  return String(Math.floor(Math.random() * 10000)).padStart(4, '0');
}

export function generateWorkspaceId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 10; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `WS-${suffix}`;
}

export function generateEntityId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `${prefix}-${Date.now()}-${rand}`;
}

export function sanitizeId(raw: string | undefined, prefix: string): string {
  if (raw && /^[a-zA-Z0-9_-]{1,120}$/.test(raw)) {
    return raw;
  }
  return generateEntityId(prefix);
}

export function getPriorityWeight(priority: TicketPriority): number {
  if (priority === 'critical') return 3;
  if (priority === 'high') return 2;
  return 1;
}

export function getPriorityMeta(priority: TicketPriority) {
  return PRIORITY_META[priority] || PRIORITY_META.normal;
}

export function getEngSectionLabel(secId: EngSectionId): string {
  return ENG_SECTION_META[secId]?.label || secId;
}

export function getSectionTaskStatusLabel(
  status: SectionTaskState['status'] | null | undefined
): string {
  if (status === 'close') return 'Close';
  if (status === 'pending') return 'Pending';
  return 'Open';
}

export function getAdminMonitoringStatusLabel(status: AdminMonitoringStatus | null): string {
  if (status === 'close') return 'Close';
  if (status === 'on_progress') return 'On Progress';
  if (status === 'pending') return 'Pending';
  if (status === 'open') return 'Open';
  return 'Belum Difilter';
}

export function getTicketSectionProgress(
  ticket: Pick<Ticket, 'affectedSections' | 'sectionStates'>
): { total: number; closed: number; pending: number; open: number } {
  const sections = ticket.affectedSections || [];
  let closed = 0;
  let pending = 0;
  let open = 0;
  for (const sec of sections) {
    const st = ticket.sectionStates?.[sec]?.status || 'open';
    if (st === 'close') closed += 1;
    else if (st === 'pending') pending += 1;
    else open += 1;
  }
  return { total: sections.length, closed, pending, open };
}

export function findDuplicateTickets(
  tickets: Ticket[],
  assyNo: string,
  cctNo: string,
  excludeId?: string
): Ticket[] {
  const normAssy = normalizeCode(assyNo);
  const inputCctTokens = parseCctItems(cctNo).map(normalizeCode).filter(Boolean);
  const normCct = normalizeCode(cctNo);
  if (!normAssy || (!normCct && inputCctTokens.length === 0)) return [];

  const matches = tickets.filter((t) => {
    if (t.isDeleted) return false;
    if (excludeId && t.id === excludeId) return false;
    if (normalizeCode(t.assyNo) !== normAssy) return false;
    if (normCct && normalizeCode(t.cctNo) === normCct) return true;
    if (inputCctTokens.length > 0) {
      const existingTokens = new Set(parseCctItems(t.cctNo).map(normalizeCode).filter(Boolean));
      return inputCctTokens.some((tok) => existingTokens.has(tok));
    }
    return false;
  });

  return matches.sort((a, b) => {
    const aOpen = a.status !== 'solved' ? 1 : 0;
    const bOpen = b.status !== 'solved' ? 1 : 0;
    if (aOpen !== bOpen) return bOpen - aOpen;
    const pDiff = getPriorityWeight(b.priority) - getPriorityWeight(a.priority);
    if (pDiff !== 0) return pDiff;
    return b.lastMessageAtMs - a.lastMessageAtMs;
  });
}

export function partitionDuplicateTickets(matches: Ticket[]): {
  openMatches: Ticket[];
  solvedMatches: Ticket[];
} {
  const openMatches: Ticket[] = [];
  const solvedMatches: Ticket[] = [];
  for (const ticket of matches) {
    if (ticket.status !== 'solved') {
      openMatches.push(ticket);
    } else {
      solvedMatches.push(ticket);
    }
  }
  return { openMatches, solvedMatches };
}

export function synthesizeLegacyMessages(ticket: Ticket): ThreadMessage[] {
  const prodIds = getTicketProdPhotoIds(ticket);
  const engIds = getTicketEngPhotoIds(ticket);
  const synthesized: ThreadMessage[] = [
    {
      id: `${ticket.id}-init`,
      workspaceId: ticket.workspaceId,
      ticketId: ticket.id,
      senderRole: 'produksi',
      senderName: ticket.prodPic,
      body: ticket.rawText,
      kind: 'report',
      hasPhoto: prodIds.length > 0,
      photoId: prodIds[0] || '',
      ...(prodIds.length > 0 ? { photoIds: prodIds } : {}),
      sentAtMs: ticket.reportedAtMs,
    },
  ];

  if (ticket.revisionNote) {
    synthesized.push({
      id: `${ticket.id}-rev`,
      workspaceId: ticket.workspaceId,
      ticketId: ticket.id,
      senderRole: 'engineering',
      senderName: ticket.revisionRequestedBy || 'Engineering',
      body: ticket.revisionNote,
      kind: 'need_info',
      hasPhoto: false,
      photoId: '',
      sentAtMs: ticket.revisionRequestedAtMs || ticket.reportedAtMs + 1000,
    });
  }

  if (ticket.revisionReply && ticket.status !== 'solved') {
    synthesized.push({
      id: `${ticket.id}-reply`,
      workspaceId: ticket.workspaceId,
      ticketId: ticket.id,
      senderRole: 'produksi',
      senderName: ticket.prodPic,
      body: ticket.revisionReply,
      kind: 'reply',
      hasPhoto: false,
      photoId: '',
      sentAtMs: (ticket.revisionRequestedAtMs || ticket.reportedAtMs) + 2000,
    });
  }

  if (ticket.engSolution) {
    synthesized.push({
      id: `${ticket.id}-sol`,
      workspaceId: ticket.workspaceId,
      ticketId: ticket.id,
      senderRole: 'engineering',
      senderName: ticket.engPic || 'Engineering',
      body: ticket.engSolution,
      kind: 'solution',
      hasPhoto: engIds.length > 0,
      photoId: engIds[0] || '',
      ...(engIds.length > 0 ? { photoIds: engIds } : {}),
      sentAtMs: ticket.validatedAtMs || ticket.reportedAtMs + 3000,
    });
  }

  return synthesized;
}

export const REVISION_BODY_PREFIX = '[[REVISI]]\n';

export function parseRevisionBody(rawBody: string): { body: string; isRevision: boolean } {
  if (rawBody.startsWith(REVISION_BODY_PREFIX)) {
    return {
      body: rawBody.slice(REVISION_BODY_PREFIX.length),
      isRevision: true,
    };
  }
  return {
    body: rawBody,
    isRevision: false,
  };
}

export function groupMessagesIntoRounds(
  ticket: Ticket,
  messages: ThreadMessage[]
): ThreadRound[] {
  let chronological: ThreadMessage[];

  if (messages.length === 0) {
    chronological = synthesizeLegacyMessages(ticket);
  } else {
    const hasInitialReport = messages.some((m) => m.kind === 'report');
    if (!hasInitialReport) {
      const prodIds = getTicketProdPhotoIds(ticket);
      const engIds = getTicketEngPhotoIds(ticket);
      // Legacy ticket that received a new follow-up message after migration
      const legacyPrefix: ThreadMessage[] = [
        {
          id: `${ticket.id}-legacy-init`,
          workspaceId: ticket.workspaceId,
          ticketId: ticket.id,
          senderRole: 'produksi',
          senderName: ticket.prodPic,
          body: ticket.rawText,
          kind: 'report',
          hasPhoto: prodIds.length > 0,
          photoId: prodIds[0] || '',
          ...(prodIds.length > 0 ? { photoIds: prodIds } : {}),
          sentAtMs: ticket.reportedAtMs,
        },
      ];
      if (ticket.engSolution && !messages.some((m) => m.kind === 'solution')) {
        legacyPrefix.push({
          id: `${ticket.id}-legacy-sol`,
          workspaceId: ticket.workspaceId,
          ticketId: ticket.id,
          senderRole: 'engineering',
          senderName: ticket.engPic || 'Engineering',
          body: ticket.engSolution,
          kind: 'solution',
          hasPhoto: engIds.length > 0,
          photoId: engIds[0] || '',
          ...(engIds.length > 0 ? { photoIds: engIds } : {}),
          sentAtMs: ticket.validatedAtMs || ticket.reportedAtMs + 1000,
        });
      }
      chronological = [...legacyPrefix, ...messages];
    } else {
      chronological = messages;
    }
  }

  const rounds: ThreadRound[] = [];

  for (const msg of chronological) {
    if (msg.senderRole === 'produksi') {
      if (rounds.length === 0 || (rounds[rounds.length - 1].isSolved && !msg.isRevision)) {
        rounds.push({
          roundNumber: rounds.length + 1,
          prodMessages: [msg],
          engMessages: [],
          solutionMessage: null,
          isSolved: false,
        });
      } else {
        rounds[rounds.length - 1].prodMessages.push(msg);
      }
    } else {
      if (rounds.length === 0) {
        rounds.push({
          roundNumber: 1,
          prodMessages: [],
          engMessages: [],
          solutionMessage: null,
          isSolved: false,
        });
      }
      const current = rounds[rounds.length - 1];
      current.engMessages.push(msg);
      if (msg.kind === 'solution') {
        current.solutionMessage = msg;
        current.isSolved = true;
      }
    }
  }

  return rounds;
}

const DRAFTS_STORAGE_PREFIX = 'ngflow_drafts_v1_';

export function loadWorkspaceDrafts(workspaceId: string): DraftItem[] {
  if (!workspaceId) return [];
  try {
    const raw = window.localStorage.getItem(`${DRAFTS_STORAGE_PREFIX}${workspaceId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is DraftItem => Boolean(item && typeof item.id === 'string'))
      .sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));
  } catch {
    return [];
  }
}

export function saveWorkspaceDrafts(workspaceId: string, drafts: DraftItem[]): void {
  if (!workspaceId) return;
  try {
    window.localStorage.setItem(`${DRAFTS_STORAGE_PREFIX}${workspaceId}`, JSON.stringify(drafts));
  } catch {
    // storage quota or unavailable
  }
}
