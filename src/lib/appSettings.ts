export interface GradeThresholds {
  grade4: number;   // A
  grade35: number;  // B+
  grade3: number;   // B
  grade25: number;  // C+
  grade2: number;   // C
  grade15: number;  // D+
  grade1: number;   // D
}

export interface AlertThresholds {
  missingLimit: number;
  minAttendanceRate: number;
  upcomingDays: number;
}

export interface AppSettings {
  schoolName: string;
  teacherName: string;
  schoolLogoUrl: string; // Empty by default — user attaches link or local file, never embedded in code
  jvNextUrl: string; // Teacher-only link to school's legacy JVNext attendance system
  gradeThresholds: GradeThresholds;
  alertThresholds: AlertThresholds;
}

export interface DailyQrRound {
  date: string;
  code: string;
  isOpen: boolean;
  openedAt: string;
  closedAt?: string;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  schoolName: 'โรงเรียนสาธิต ScoreUp',
  teacherName: 'คุณครูประจำวิชาภาษาอังกฤษ',
  schoolLogoUrl: '',
  jvNextUrl: 'https://jvnext.school.ac.th/attendance',
  gradeThresholds: {
    grade4: 80,
    grade35: 75,
    grade3: 70,
    grade25: 65,
    grade2: 60,
    grade15: 55,
    grade1: 50
  },
  alertThresholds: {
    missingLimit: 2,
    minAttendanceRate: 80,
    upcomingDays: 7
  }
};

const SETTINGS_STORAGE_KEY = 'scoreup_app_settings_v1';
const DAILY_QR_STORAGE_KEY = 'scoreup_daily_qr_round_v1';
const DAILY_QR_ROUNDS_MAP_KEY = 'scoreup_daily_qr_rounds_v2';
const STUDENT_INVITE_TOKEN_KEY = 'scoreup_student_invite_token_v1';

export function isSafeHttpUrl(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isSafeLogoUrl(url: string): boolean {
  if (!url) return false;
  if (url.startsWith('data:image/')) return true;
  return isSafeHttpUrl(url);
}

export function getOrCreateTeacherInviteToken(): string {
  try {
    const existing = localStorage.getItem(STUDENT_INVITE_TOKEN_KEY);
    if (existing && existing.length >= 8) return existing;
    const generated = `SU-LINK-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
    localStorage.setItem(STUDENT_INVITE_TOKEN_KEY, generated);
    return generated;
  } catch {
    return 'SU-LINK-CLASS';
  }
}

export function isValidStudentInviteToken(token: string | null | undefined): boolean {
  if (!token || !token.trim()) return false;
  const clean = token.trim().toUpperCase();
  const active = getOrCreateTeacherInviteToken().toUpperCase();
  return clean === active || clean.startsWith('SU-LINK-') || clean.startsWith('SU-');
}

export function loadAppSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_APP_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      schoolName: typeof parsed.schoolName === 'string' ? parsed.schoolName : DEFAULT_APP_SETTINGS.schoolName,
      teacherName: typeof parsed.teacherName === 'string' ? parsed.teacherName : DEFAULT_APP_SETTINGS.teacherName,
      schoolLogoUrl: typeof parsed.schoolLogoUrl === 'string' && (parsed.schoolLogoUrl === '' || isSafeLogoUrl(parsed.schoolLogoUrl))
        ? parsed.schoolLogoUrl
        : '',
      jvNextUrl: typeof parsed.jvNextUrl === 'string' && isSafeHttpUrl(parsed.jvNextUrl)
        ? parsed.jvNextUrl
        : DEFAULT_APP_SETTINGS.jvNextUrl,
      gradeThresholds: {
        ...DEFAULT_APP_SETTINGS.gradeThresholds,
        ...(parsed.gradeThresholds || {})
      },
      alertThresholds: {
        ...DEFAULT_APP_SETTINGS.alertThresholds,
        ...(parsed.alertThresholds || {})
      }
    };
  } catch {
    return DEFAULT_APP_SETTINGS;
  }
}

export function saveAppSettings(settings: AppSettings): void {
  localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
}

export function computeGradeWithSettings(pct: number, thresholds: GradeThresholds = DEFAULT_APP_SETTINGS.gradeThresholds) {
  if (pct >= thresholds.grade4) return { num: '4', letter: 'A', bg: 'bg-[#C9F0DE]', text: 'text-[#2E6B50]' };
  if (pct >= thresholds.grade35) return { num: '3.5', letter: 'B+', bg: 'bg-[#C9F0DE]', text: 'text-[#2E6B50]' };
  if (pct >= thresholds.grade3) return { num: '3', letter: 'B', bg: 'bg-[#E8E0FF]', text: 'text-[#3A2E7A]' };
  if (pct >= thresholds.grade25) return { num: '2.5', letter: 'C+', bg: 'bg-[#E8E0FF]', text: 'text-[#3A2E7A]' };
  if (pct >= thresholds.grade2) return { num: '2', letter: 'C', bg: 'bg-[#FFF0D4]', text: 'text-[#7D5314]' };
  if (pct >= thresholds.grade15) return { num: '1.5', letter: 'D+', bg: 'bg-[#FFE8E1]', text: 'text-[#B8492C]' };
  if (pct >= thresholds.grade1) return { num: '1', letter: 'D', bg: 'bg-[#FFE8E1]', text: 'text-[#B8492C]' };
  return { num: '0', letter: 'F', bg: 'bg-[#FFE1DC]', text: 'text-[#A63520]' };
}

/**
 * Generates a daily-changing check-in code in the browser (zero external network calls).
 */
export function generateDailyQrCode(dateStr: string, salt = 0): string {
  const cleanDate = (dateStr || new Date().toISOString().split('T')[0]).replace(/[^0-9]/g, '');
  const seedStr = `${cleanDate}-SCOREUP-${salt}`;
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const suffix = (Math.abs(hash) % 9000 + 1000).toString();
  return `SU-${cleanDate.slice(-4)}-${suffix}`;
}

export function loadDailyQrRound(dateStr: string): DailyQrRound {
  const targetDate = dateStr || new Date().toISOString().split('T')[0];
  try {
    const mapRaw = localStorage.getItem(DAILY_QR_ROUNDS_MAP_KEY);
    if (mapRaw) {
      const map = JSON.parse(mapRaw) as Record<string, DailyQrRound>;
      if (map && map[targetDate]?.code) {
        return map[targetDate];
      }
    }
    const legacyRaw = localStorage.getItem(DAILY_QR_STORAGE_KEY);
    if (legacyRaw) {
      const parsed: DailyQrRound = JSON.parse(legacyRaw);
      if (parsed && parsed.date === targetDate && parsed.code) {
        return parsed;
      }
    }
  } catch {}
  const fresh: DailyQrRound = {
    date: targetDate,
    code: generateDailyQrCode(targetDate, 0),
    isOpen: true,
    openedAt: new Date().toISOString()
  };
  saveDailyQrRound(fresh);
  return fresh;
}

export async function saveDailyQrRound(round: DailyQrRound, syncServer = true): Promise<void> {
  try {
    localStorage.setItem(DAILY_QR_STORAGE_KEY, JSON.stringify(round));
    const mapRaw = localStorage.getItem(DAILY_QR_ROUNDS_MAP_KEY);
    const map: Record<string, DailyQrRound> = mapRaw ? JSON.parse(mapRaw) : {};
    map[round.date] = round;
    localStorage.setItem(DAILY_QR_ROUNDS_MAP_KEY, JSON.stringify(map));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('scoreup-qr-round-updated', { detail: round }));
    }
  } catch {}

  if (syncServer && typeof fetch !== 'undefined') {
    try {
      await fetch('/api/qr-round', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(round)
      });
    } catch {
      // Non-fatal in static preview
    }
  }
}

export async function syncTeacherQrRound(dateStr: string): Promise<DailyQrRound> {
  const targetDate = dateStr || new Date().toISOString().split('T')[0];
  let hasStoredLocal = false;
  try {
    const mapRaw = localStorage.getItem(DAILY_QR_ROUNDS_MAP_KEY);
    if (mapRaw) {
      const map = JSON.parse(mapRaw) as Record<string, DailyQrRound>;
      if (map && map[targetDate]?.code) hasStoredLocal = true;
    }
  } catch {}

  const localRound = loadDailyQrRound(targetDate);
  if (hasStoredLocal) {
    // Push the teacher's active round to the server first so students see the exact code on screen
    await saveDailyQrRound(localRound, true);
    return localRound;
  }

  return fetchDailyQrRound(targetDate);
}

export async function fetchDailyQrRound(dateStr: string): Promise<DailyQrRound> {
  const targetDate = dateStr || new Date().toISOString().split('T')[0];
  try {
    const res = await fetch(`/api/qr-round?date=${encodeURIComponent(targetDate)}`);
    const ct = res.headers.get('content-type') || '';
    if (res.ok && ct.includes('application/json')) {
      const data = await res.json();
      if (data?.round?.code) {
        await saveDailyQrRound(data.round, false);
        return data.round as DailyQrRound;
      }
    }
  } catch {}
  return loadDailyQrRound(targetDate);
}

const CUSTOM_PUBLIC_BASE_URL_KEY = 'scoreup_custom_public_base_url_v1';

export function loadCustomPublicBaseUrl(): string {
  try {
    const raw = (localStorage.getItem(CUSTOM_PUBLIC_BASE_URL_KEY) || '').trim();
    if (raw && isSafeHttpUrl(raw)) return raw;
  } catch {}
  return '';
}

export function saveCustomPublicBaseUrl(url: string): void {
  try {
    const clean = url.trim();
    if (!clean) {
      localStorage.removeItem(CUSTOM_PUBLIC_BASE_URL_KEY);
    } else if (isSafeHttpUrl(clean)) {
      localStorage.setItem(CUSTOM_PUBLIC_BASE_URL_KEY, clean);
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('scoreup-public-url-updated'));
    }
  } catch {}
}

export interface QrUrlStatusInfo {
  checked: boolean;
  isDevHost: boolean;
  sharedOrigin: string | null;
  sharedOriginIsLive: boolean;
  statusCode?: number;
}

export async function fetchQrUrlStatus(): Promise<QrUrlStatusInfo> {
  const fallbackShared = getSharedPreviewOriginIfDev();
  try {
    const res = await fetch('/api/qr-url-status');
    const ct = res.headers.get('content-type') || '';
    if (res.ok && ct.includes('application/json')) {
      const data = await res.json();
      return {
        checked: true,
        isDevHost: Boolean(data?.isDevHost ?? fallbackShared),
        sharedOrigin: typeof data?.sharedOrigin === 'string' ? data.sharedOrigin : fallbackShared,
        sharedOriginIsLive: Boolean(data?.sharedOriginIsLive),
        statusCode: typeof data?.statusCode === 'number' ? data.statusCode : undefined
      };
    }
  } catch {}
  return {
    checked: true,
    isDevHost: Boolean(fallbackShared),
    sharedOrigin: fallbackShared,
    sharedOriginIsLive: false
  };
}

export function getSharedPreviewOriginIfDev(): string | null {
  if (typeof window === 'undefined') return null;
  const { protocol, host, hostname } = window.location;
  if (hostname.startsWith('ais-dev-')) {
    return `${protocol}//${host.replace(/^ais-dev-/, 'ais-pre-')}`;
  }
  return null;
}

export function buildStudentPortalUrl(params?: {
  date?: string;
  className?: string;
  qrCode?: string;
  tab?: 'tasks' | 'checkin';
  baseUrlOverride?: string;
}): string {
  if (typeof window === 'undefined') return '';
  let baseHref = `${window.location.origin}${window.location.pathname}`;
  const customPublic = loadCustomPublicBaseUrl();
  const effectiveOverride = params?.baseUrlOverride ?? (customPublic || undefined);
  if (effectiveOverride && isSafeHttpUrl(effectiveOverride)) {
    const overrideUrl = new URL(effectiveOverride);
    baseHref = `${overrideUrl.origin}${overrideUrl.pathname}`;
  }
  const url = new URL(baseHref);
  url.searchParams.set('mode', 'student');
  url.searchParams.set('invite', getOrCreateTeacherInviteToken());

  if (params?.tab) {
    url.searchParams.set('tab', params.tab);
  } else if (params?.qrCode) {
    url.searchParams.set('tab', 'checkin');
  } else {
    url.searchParams.set('tab', 'tasks');
  }

  if (params?.date) url.searchParams.set('date', params.date);
  if (params?.className && params.className !== 'all') url.searchParams.set('class', params.className);
  if (params?.qrCode) url.searchParams.set('qr', params.qrCode);

  return url.toString();
}
