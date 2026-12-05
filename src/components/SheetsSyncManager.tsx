import React, { useState, useEffect } from 'react';
import { Student, Assignment, AttendanceStatus, AssignmentStatus, formatStudentSchoolEmail, isValidStudentId, normalizeStudentSchoolEmail } from '../types';
import { 
  googleSignIn, 
  initAuth, 
  logout, 
  getAccessToken 
} from '../lib/googleAuth';
import { 
  extractSpreadsheetId, 
  fetchSpreadsheetMetadata, 
  fetchSheetValues, 
  SpreadsheetMetadata 
} from '../lib/googleSheets';
import { 
  Database, 
  RefreshCw, 
  FileSpreadsheet, 
  LogOut, 
  LogIn, 
  AlertCircle, 
  CheckCircle2,
  ShieldCheck,
  HelpCircle, 
  Map, 
  Download, 
  Sparkles, 
  UserPlus, 
  BookOpen, 
  Award, 
  Calendar,
  ChevronRight,
  Info,
  Grid,
  Activity,
  Clock,
  Wifi,
  Eye,
  EyeOff,
  Copy,
  Check,
  ExternalLink,
  QrCode,
  Link2,
  Users,
  Layers,
  GraduationCap,
  Shield
} from 'lucide-react';

import { Language, translations } from '../lib/translations';
import {
  buildStudentPortalUrl,
  isSafeHttpUrl,
  DEFAULT_APP_SETTINGS
} from '../lib/appSettings';
import { useResolvedQrOrigin } from '../lib/useResolvedQrOrigin';
import { getSchoolDateString } from '../lib/dateUtils';

const ASSIGNMENT_LINKS_STORAGE_KEY = 'scoreup_assignment_submit_links_v1';
const LAST_SYNCED_STORAGE_KEY = 'scoreup_last_synced_time';

const maskSpreadsheetUrl = (raw: string): string => {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const sheetMatch = trimmed.match(/^(https?:\/\/docs\.google\.com\/spreadsheets\/d\/)([^/?#]+)(.*)$/i);
  if (sheetMatch) {
    const [, prefix, id, suffix] = sheetMatch;
    const maskedId = id.length > 10 ? `${id.slice(0, 4)}...${id.slice(-4)}` : `${id.slice(0, 2)}...`;
    return `${prefix}${maskedId}${suffix}`;
  }
  if (trimmed.length <= 28) return trimmed;
  return `${trimmed.slice(0, 16)}...${trimmed.slice(-10)}`;
};

interface SheetsSyncManagerProps {
  students: Student[];
  setStudents: React.Dispatch<React.SetStateAction<Student[]>>;
  assignments: Assignment[];
  setAssignments: React.Dispatch<React.SetStateAction<Assignment[]>>;
  onNavigate: (tab: string) => void;
  language?: Language;
  onTriggerGlobalPush?: (message: string, studentName: string, riskType: string, studentId: string) => void;
  jvNextUrl?: string;
  onOpenStudentQrModal?: () => void;
}

export default function SheetsSyncManager({
  students,
  setStudents,
  assignments,
  setAssignments,
  onNavigate,
  language = 'th',
  onTriggerGlobalPush,
  jvNextUrl,
  onOpenStudentQrModal
}: SheetsSyncManagerProps) {
  const t = translations[language];
  // Authentication states
  const [user, setUser] = useState<any>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Sheets configuration
  const [sheetUrl, setSheetUrl] = useState<string>(() => {
    const saved = localStorage.getItem('scoreup_sheet_url');
    if (saved && !saved.includes('1PWbW5J-Em20bIx_GNlW_a4LSttPQ6yl5wNtWPBXhgwM')) {
      return saved;
    }
    return 'https://docs.google.com/spreadsheets/d/1k6ceXEP2KFACNka_VGdLKSkiQRC8ltK0RsveNEGAws4/edit?usp=sharing';
  });
  const [isFetchingInfo, setIsFetchingInfo] = useState<boolean>(false);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [metadata, setMetadata] = useState<SpreadsheetMetadata | null>(null);

  // Tab & Range selection
  const [selectedSheetTab, setSelectedSheetTab] = useState<string>('');
  const [isFetchingRows, setIsFetchingRows] = useState<boolean>(false);
  const [rows, setRows] = useState<string[][]>([]);

  // Sync Mode decision
  // 'students' | 'assignments' | 'grades' | 'attendance'
  const [syncMode, setSyncMode] = useState<'students' | 'assignments' | 'grades' | 'attendance'>('students');

  // Multi-choice state config
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string>(assignments[0]?.id || '');
  const [selectedDate, setSelectedDate] = useState<string>('2026-06-03');

  // Auto-column detection mappings state
  const [columns, setColumns] = useState<string[]>([]);
  const [mappings, setMappings] = useState<Record<string, number>>({});
  
  // Save sync outcomes
  const [syncMessage, setSyncMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);

  // Live Sync States
  const [isLiveSyncEnabled, setIsLiveSyncEnabled] = useState<boolean>(() => {
    return localStorage.getItem('scoreup_live_sync_enabled') === 'true';
  });
  const [countdown, setCountdown] = useState<number>(10);
  const [lastSyncedTime, setLastSyncedTime] = useState<string | null>(() => {
    try {
      return localStorage.getItem(LAST_SYNCED_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [changeLogs, setChangeLogs] = useState<any[]>([]);
  const [isBackgroundSyncing, setIsBackgroundSyncing] = useState<boolean>(false);

  // Sheet link masking toggle (hidden by default)
  const [isSheetUrlVisible, setIsSheetUrlVisible] = useState<boolean>(false);

  // Assignment submission links (stored strictly in localStorage)
  const [assignmentSubmitLinks, setAssignmentSubmitLinks] = useState<Record<string, string>>(() => {
    try {
      const raw = localStorage.getItem(ASSIGNMENT_LINKS_STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  });
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const recordSyncTimestamp = () => {
    const formatted = new Date().toLocaleString(language === 'th' ? 'th-TH' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      day: '2-digit',
      month: 'short'
    });
    setLastSyncedTime(formatted);
    try {
      localStorage.setItem(LAST_SYNCED_STORAGE_KEY, formatted);
    } catch {}
  };

  const handleUpdateAssignmentLink = (assignmentId: string, urlValue: string) => {
    setAssignmentSubmitLinks(prev => {
      const next = { ...prev, [assignmentId]: urlValue };
      try {
        localStorage.setItem(ASSIGNMENT_LINKS_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const handleCopyText = async (key: string, text: string) => {
    const clean = text.trim();
    if (!clean) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(clean);
      } else {
        const temp = document.createElement('textarea');
        temp.value = clean;
        temp.style.position = 'fixed';
        temp.style.opacity = '0';
        document.body.appendChild(temp);
        temp.select();
        document.execCommand('copy');
        document.body.removeChild(temp);
      }
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey(prev => (prev === key ? null : prev));
      }, 2000);
    } catch {}
  };

  // Initialize auth listener
  useEffect(() => {
    const unsubscribe = initAuth(
      (currentUser, currentToken) => {
        setUser(currentUser);
        setToken(currentToken);
        setAuthError(null);
      },
      () => {
        setUser(null);
        setToken(null);
      }
    );
    return () => unsubscribe();
  }, []);

  // Auto detect assignments change
  useEffect(() => {
    if (assignments.length > 0 && !selectedAssignmentId) {
      setSelectedAssignmentId(assignments[0].id);
    }
  }, [assignments, selectedAssignmentId]);

  // Dynamically switch pre-loaded sheetUrl based on sync objective to prevent any confusion
  useEffect(() => {
    const rosterUrl = 'https://docs.google.com/spreadsheets/d/1PWbW5J-Em20bIx_GNlW_a4LSttPQ6yl5wNtWPBXhgwM/edit?gid=1498115677#gid=1498115677';
    const submissionsUrl = 'https://docs.google.com/spreadsheets/d/1PWbW5J-Em20bIx_GNlW_a4LSttPQ6yl5wNtWPBXhgwM/edit?gid=1794952369#gid=1794952369';
    
    if (sheetUrl === rosterUrl && (syncMode === 'grades' || syncMode === 'assignments')) {
      setSheetUrl(submissionsUrl);
      setMetadata(null);
      setRows([]);
    } else if (sheetUrl === submissionsUrl && syncMode === 'students') {
      setSheetUrl(rosterUrl);
      setMetadata(null);
      setRows([]);
    }
  }, [syncMode]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthError(null);
    try {
      const res = await googleSignIn();
      if (res) {
        setUser(res.user);
        setToken(res.accessToken);
      }
    } catch (err: any) {
      setAuthError(err.message || 'Failed to authenticate with Google Account.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
      setUser(null);
      setToken(null);
      setMetadata(null);
      setRows([]);
    } catch (err: any) {
      console.error('Logout failed:', err);
    }
  };

  // 1. Fetch Google Sheet structural details
  const handleFetchSpreadsheet = async () => {
    if (sheetUrl && sheetUrl.includes('/forms/')) {
      setSheetError(
        language === 'th'
          ? 'คุณครูวางลิงก์ Google Form (หน้าแก้ไขคำตอบ) อยู่ค่ะ! โปรดคลิกปุ่มสีเขียว "Link to Sheets" หรือ "ดูในชีต" ในหน้าฟอร์มนั้น เพื่อคัดลอกลิงก์ Google Sheets มาใส่ในช่องนี้แทนค่ะ'
          : 'You entered a Google Form link! Please click the green "Link to Sheets" button inside that form to obtain the live-syncing Google Sheet URL and paste it here.'
      );
      return;
    }

    const spreadsheetId = extractSpreadsheetId(sheetUrl);
    if (!spreadsheetId) {
      setSheetError(
        language === 'th'
          ? 'โปรดป้อนลิงก์ Google Sheets หรือ ID แผ่นงานที่ถูกต้อง'
          : 'Please enter a valid Google Sheets URL or Spreadsheet ID.'
      );
      return;
    }

    setIsFetchingInfo(true);
    setSheetError(null);
    setSyncMessage(null);

    // No-login Public CSV sync fallback block
    if (!token) {
      try {
        const gidMatch = sheetUrl.match(/[?&]gid=([0-9]+)/) || sheetUrl.match(/#gid=([0-9]+)/);
        const gid = gidMatch ? gidMatch[1] : '0';
        const csvUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?format=csv&gid=${gid}`;
        
        const res = await fetch(csvUrl);
        if (!res.ok) {
          throw new Error('หน้าเว็บถูกปฏิเสธ หรือแผ่นงานไม่ได้ตั้งค่าแชร์ "ทุกคนที่มีลิงก์สามารถดูได้"');
        }
        const csvText = await res.text();
        
        // Simple CSV parse implementation
        const lines = csvText.split(/\r?\n/);
        const parsedRows = lines.map(line => {
          const result = [];
          let current = '';
          let inQuotes = false;
          for (let i = 0; i < line.length; i++) {
            const char = line[i];
            if (char === '"') {
              inQuotes = !inQuotes;
            } else if (char === ',' && !inQuotes) {
              result.push(current);
              current = '';
            } else {
              current += char;
            }
          }
          result.push(current);
          return result;
        }).filter(row => row.some(cell => cell.trim() !== ''));

        if (parsedRows.length === 0) {
          throw new Error('ไม่พบข้อมูลภายในแผ่นงาน/ไฟล์เป็นค่าว่าง');
        }

        const mockMeta: SpreadsheetMetadata = {
          spreadsheetId,
          properties: { title: 'แผ่นงานนำเข้าแบบซิงค์ด่วน' },
          sheets: [
            { properties: { title: 'ชีตคำตอบจากฟอร์ม (ส่งชิ้นงาน)', sheetId: parseInt(gid) || 0 } }
          ]
        };

        setMetadata(mockMeta);
        setSelectedSheetTab(mockMeta.sheets[0].properties.title);
        setRows(parsedRows);
        setColumns(parsedRows[0]);
        autoDetectMappings(parsedRows[0]);
        recordSyncTimestamp();

        setSyncMessage({
          type: 'success',
          text: language === 'th'
            ? '🚀 ซิงค์ข้อมูลจริงสำเร็จ! ดึงข้อมูลนักเรียนและประเมินงานจาก Google Sheet แบบไม่ต้องลงชื่อเข้าใช้เรียบร้อยแล้วค่ะ'
            : '🚀 Sync succeeded! Loaded student entries and submissions under Direct Public no-login mode.'
        });
      } catch (err: any) {
        let errorMsg = err.message || '';
        if (errorMsg.includes('Failed to fetch') || errorMsg.includes('failed to fetch') || errorMsg.includes('TypeError')) {
          errorMsg = language === 'th'
            ? 'ไม่สามารถดึงข้อมูลได้ (Failed to Fetch) เนื่องจากการตั้งค่าแชร์ชีต หรือปัญหาเครือข่าย โปรดตรวจเช็คประวัติแชร์ Google Sheets ให้แชร์แบบสาธารณะ "ทุกคนที่มีลิงก์สามารถอ่านได้" (Anyone with the link can view) เรียบร้อยแล้วค่ะ'
            : 'Could not fetch sheet data. Please verify your internet connection, ensure the URL is correct, and confirm your Google Sheet is shared with "Anyone with the link can view" option (publicly accessible).';
        }
        setSheetError(
          language === 'th'
            ? `ไม่สามารถโหลดแผ่นงานสาธารณะนี้ได้โดยตรง: ${errorMsg}`
            : `Failed to load spreadsheet via public URL: ${errorMsg}`
        );
      } finally {
        setIsFetchingInfo(false);
      }
      return;
    }

    try {
      const meta = await fetchSpreadsheetMetadata(spreadsheetId);
      setMetadata(meta);
      if (meta.sheets.length > 0) {
        // Pre-select first tab
        const firstTabName = meta.sheets[0].properties.title;
        setSelectedSheetTab(firstTabName);
        // Load data automatically for first tab
        await handleLoadTabValues(spreadsheetId, firstTabName);
      }
      recordSyncTimestamp();
    } catch (err: any) {
      setSheetError(
        language === 'th'
          ? `ไม่สามารถโหลดไฟล์ได้: ${err.message || 'โปรดลงชื่อเข้าใช้ Google และตรวจสอบสิทธิ์แชร์ชีตของคุณ'}`
          : err.message || 'Error occurred while loading Google Sheet. Make sure you are signed in and have access.'
      );
    } finally {
      setIsFetchingInfo(false);
    }
  };

  // 2. Fetch actually rows/values inside the sheet
  const handleLoadTabValues = async (id: string, tabName: string) => {
    setIsFetchingRows(true);
    setSheetError(null);
    try {
      // Query large range to pull all cells
      const cellsResponse = await fetchSheetValues(id, `'${tabName}'!A1:Z1000`);
      const dataRows = cellsResponse.values || [];
      setRows(dataRows);
      
      if (dataRows.length > 0) {
        const headers = dataRows[0];
        setColumns(headers);
        autoDetectMappings(headers);
      } else {
        setColumns([]);
        setMappings({});
      }
    } catch (err: any) {
      setSheetError(err.message || 'Could not fetch columns from Google Sheets.');
    } finally {
      setIsFetchingRows(false);
    }
  };

  // 3. Cognitive column mapping (Supports English + Thai)
  const autoDetectMappings = (headers: string[]) => {
    const currentMappings: Record<string, number> = {};

    headers.forEach((header, index) => {
      const h = header.toLowerCase().trim();

      // Student name detection (exclude title prefix columns like 'คำนำหน้าชื่อ')
      if (h === 'name' || h === 'student name' || ((h.includes('ชื่อ') && !h.includes('คำนำหน้า') && !h.includes('คำนำหน้าชื่อ')) || h.includes('ผู้เรียน') || h.includes('นักเรียน'))) {
        currentMappings['studentName'] = index;
      }
      // Student ID codes detection
      if (h === 'id' || h === 'student id' || h === 'code' || h.includes('รหัส') || h.includes('เลขประจำตัว')) {
        currentMappings['studentId'] = index;
      }
      // Class mapping - user requested Column E (index 4) as the classroom/class column filter
      if (h === 'class' || h === 'classroom' || h === 'grade' || h.includes('ชั้นเรียน') || h === 'ชั้น' || h === 'ห้อง' || index === 4) {
        currentMappings['className'] = index;
      }
      // Roll Number mapping
      if (h === 'roll' || h === 'rollno' || h === 'seat' || h === 'no' || h.includes('เลขที่') || h.includes('ลำดับ')) {
        currentMappings['rollNo'] = index;
      }
      // Email mapping
      if (h === 'email' || h === 'mail' || h.includes('อีเมล') || h.includes('เมล')) {
        currentMappings['email'] = index;
      }
      // Gender mapping
      if (h === 'gender' || h === 'sex' || h.includes('เพศ')) {
        currentMappings['gender'] = index;
      }
      // Parent context details
      if (h.includes('parent') || h.includes('ผู้ปกครอง')) {
        if (h.includes('phone') || h.includes('tel') || h.includes('เบอร์') || h.includes('โทร')) {
          currentMappings['parentPhone'] = index;
        } else if (h.includes('email') || h.includes('เมล')) {
          currentMappings['parentEmail'] = index;
        } else {
          currentMappings['parentName'] = index;
        }
      }
      // Default assignments columns map
      if (h === 'title' || h === 'assignment' || h.includes('งาน') || h.includes('หัวข้อ') || h.includes('ชื่อบทเรียน')) {
        currentMappings['assignmentTitle'] = index;
      }
      if (h === 'subject' || h.includes('วิชา') || h.includes('กลุ่มสาระ')) {
        currentMappings['assignmentSubject'] = index;
      }
      if (h.includes('due') || h.includes('วันส่ง') || h.includes('กำหนด')) {
        currentMappings['assignmentDueDate'] = index;
      }
      if (h.includes('max') || h.includes('เต็ม') || h.includes('คะแนนเต็ม')) {
        currentMappings['assignmentMaxPoints'] = index;
      }
      // Score specific detection
      if (h.includes('score') || h.includes('point') || h.includes('grade') || h.includes('คะแนน') || h.includes('คะแนนที่ได้')) {
        currentMappings['scoreValue'] = index;
      }
      // Submission Link detection
      if (h.includes('upload') || h.includes('อัปโหลด') || h.includes('หลักฐาน') || h.includes('ลิงก์') || h.includes('ส่งงาน') || h.includes('file')) {
        currentMappings['submissionLinkCol'] = index;
      }
      // Attendance Status
      if (h.includes('attendance') || h.includes('presence') || h.includes('status') || h.includes('เข้าเรียน') || h.includes('สถานะ') || h.includes('เช็คชื่อ')) {
        currentMappings['attendanceStatus'] = index;
      }
    });

    setMappings(currentMappings);
  };

  const updateMapping = (key: string, columnIndex: number) => {
    setMappings(prev => ({
      ...prev,
      [key]: columnIndex
    }));
  };

  // Convert Excel / Thai value to exact AttendanceStatus type
  const normalizeAttendance = (val: string): AttendanceStatus => {
    if (!val) return 'present';
    const v = val.trim().toLowerCase();
    
    // Check Thai check-in semantics
    if (v.includes('ขาด') || v === 'absent' || v === 'a' || v === '0') return 'absent';
    if (v.includes('สาย') || v === 'late' || v === 'l') return 'late';
    if (v.includes('ลา') || v === 'excused' || v === 'e' || v === 'medical') return 'excused';
    return 'present'; // defaulted to 'มาเรียน' (present)
  };

  // Convert score value safely to index or status rules
  const normalizeAssignmentStatus = (val: string, scoreText: string, hasLink: boolean): AssignmentStatus => {
    const isScoreEmpty = scoreText === undefined || scoreText === null || scoreText.trim() === '';
    
    if (val) {
      const v = val.trim().toLowerCase();
      if (v.includes('late') || v.includes('สาย') || v.includes('ช้า')) return 'late';
      if (v.includes('missing') || v.includes('ขาด') || v.includes('ไม่ส่ง')) return 'missing';
      if (v.includes('pending') || v.includes('รอ')) return 'pending';
      if (v.includes('submitted') || v.includes('ส่งแล้ว')) return 'submitted';
    }

    if (hasLink) {
      return isScoreEmpty ? 'pending' : 'submitted';
    }

    if (!isScoreEmpty) {
      const parsed = parseFloat(scoreText);
      return (parsed > 0) ? 'submitted' : 'missing';
    }

    return 'missing';
  };

  // Live Sync Timer Effect
  useEffect(() => {
    if (!isLiveSyncEnabled) {
      setCountdown(10);
      return;
    }

    const timer = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) {
          triggerLiveSyncBackground();
          return 10; // reset
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isLiveSyncEnabled, sheetUrl, selectedSheetTab, syncMode, mappings, selectedAssignmentId, selectedDate, token, metadata]);

  const triggerLiveSyncBackground = async () => {
    if (!sheetUrl) return;
    const spreadsheetId = extractSpreadsheetId(sheetUrl);
    if (!spreadsheetId) return;

    setIsBackgroundSyncing(true);
    try {
      let fetchedRows: string[][] = [];

      if (!token) {
        // Public CSV fetch mode
        const gidMatch = sheetUrl.match(/[?&]gid=([0-9]+)/) || sheetUrl.match(/#gid=([0-9]+)/);
        const gid = gidMatch ? gidMatch[1] : '0';
        const csvUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?format=csv&gid=${gid}`;
        
        const res = await fetch(csvUrl);
        if (res.ok) {
          const csvText = await res.text();
          const lines = csvText.split(/\r?\n/);
          fetchedRows = lines.map(line => {
            const result = [];
            let current = '';
            let inQuotes = false;
            for (let i = 0; i < line.length; i++) {
              const char = line[i];
              if (char === '"') {
                inQuotes = !inQuotes;
              } else if (char === ',' && !inQuotes) {
                result.push(current);
                current = '';
              } else {
                current += char;
              }
            }
            result.push(current);
            return result;
          }).filter(row => row.some(cell => cell.trim() !== ''));
        }
      } else {
        // Authenticated fetch mode
        const tabName = selectedSheetTab || (metadata?.sheets[0]?.properties?.title) || 'Sheet1';
        const cellsResponse = await fetchSheetValues(spreadsheetId, `'${tabName}'!A1:Z1000`);
        fetchedRows = cellsResponse.values || [];
      }

      if (fetchedRows.length > 1) {
        setRows(fetchedRows);
        processSyncWithDetection(fetchedRows, true);
      }
    } catch (err) {
      console.error('Background live sync error:', err);
    } finally {
      setIsBackgroundSyncing(false);
      recordSyncTimestamp();
    }
  };

  const processSyncWithDetection = (dataRows: string[][], isBackground: boolean = false) => {
    if (dataRows.length < 2) return;
    const cleanRows = dataRows.slice(1);
    const logs: any[] = [];

    const cleanName = (n: string): string => {
      if (!n) return '';
      return n
        .replace(/^(นาย|นางสาว|น\.ส\.|เด็กชาย|เด็กหญิง|ด\.ช\.|ด\.ญ\.)\s*/g, '')
        .replace(/\s+/g, '')
        .trim()
        .toLowerCase();
    };

    const normalizeClass = (c: string): string => {
      if (!c) return '';
      return c.replace(/\s+/g, '').replace('ม.', 'ม.').trim();
    };

    const translateEnglishName = (n: string): string => {
      const clean = cleanName(n);
      const ENGLISH_NAME_MAP: Record<string, string> = {
        "thanidasrimongkol": "ธนิดาศรีมงคล",
        "chanyaphanbunma": "ชัญญาพันบุญมา",
        "nitiyaniphonram": "ณิติยานิพรรัมย์",
        "sirinnaphaniraket": "ศิริณภานิระเกศ",
        "sirinaphaniraket": "ศิริณภานิระเกศ",
        "sukolwatcharoensuk": "ศุกลวัฒน์เจริญสุข",
        "suthidasriwang": "สุธิดาศรีวัง",
        "phetchaeatpawano": "เพชรรัตน์ปะวะโน",
        "phetgaeatpawano": "เพชรรัตน์ปะวะโน",
        "attimasaksripong": "อัจติมาศักดิ์ศรีผ่อง",
        "siriyakonrupkhom": "สิริยากรรูปคม"
      };
      return ENGLISH_NAME_MAP[clean] || clean;
    };

    if (syncMode === 'students') {
      const mappedNameIdx = mappings['studentName'];
      if (mappedNameIdx === undefined) return;

      setStudents(prev => {
        const updated = [...prev];
        cleanRows.forEach((row) => {
          const rawName = row[mappedNameIdx];
          if (!rawName) return;

          const name = rawName.trim();
          const rawId = mappings['studentId'] !== undefined ? row[mappings['studentId']] : '';
          const studentId = rawId ? rawId.trim() : `ST-${Math.floor(100 + Math.random() * 900)}`;
          
          const rawEmail = mappings['email'] !== undefined ? row[mappings['email']] : '';
          const email = rawEmail
            ? normalizeStudentSchoolEmail(rawEmail, studentId)
            : isValidStudentId(studentId)
            ? formatStudentSchoolEmail(studentId)
            : `${name.toLowerCase().replace(/\s+/g, '')}@cp.ac.th`;

          const rawGender = mappings['gender'] !== undefined ? row[mappings['gender']] : 'Male';
          const gender = (rawGender && rawGender.trim().toLowerCase().startsWith('f')) || rawGender.includes('ญ') ? 'Female' : 'Male';

          const rawPName = mappings['parentName'] !== undefined ? row[mappings['parentName']] : `Parent of ${name.split(' ')[0]}`;
          const parentName = rawPName ? rawPName.trim() : `Parent of ${name.split(' ')[0]}`;

          const rawPPhone = mappings['parentPhone'] !== undefined ? row[mappings['parentPhone']] : '0812345678';
          const parentPhone = rawPPhone ? rawPPhone.trim() : '0812345678';

          const rawPEmail = mappings['parentEmail'] !== undefined ? row[mappings['parentEmail']] : `parent.${name.toLowerCase().split(' ')[0]}@gmail.com`;
          const parentEmail = rawPEmail ? rawPEmail.trim() : `parent.${name.toLowerCase().split(' ')[0]}@gmail.com`;

          const rawClass = mappings['className'] !== undefined ? row[mappings['className']] : '';
          const className = rawClass ? String(rawClass).trim() : 'ม.4/1';

          const rawRollNo = mappings['rollNo'] !== undefined ? row[mappings['rollNo']] : '';
          const rollNo = rawRollNo ? String(rawRollNo).trim() : '';

          const existingIdx = updated.findIndex(s => cleanName(s.name) === cleanName(name) || (s.studentId && s.studentId === studentId));
          
          if (existingIdx >= 0) {
            const old = updated[existingIdx];
            let isChanged = false;
            let changeDescTh = '';
            let changeDescEn = '';

            if (old.className !== className) {
              isChanged = true;
              changeDescTh += `เปลี่ยนห้องเรียนเป็น ${className} `;
              changeDescEn += `classroom updated to ${className} `;
            }
            if (old.rollNo !== rollNo) {
              isChanged = true;
              changeDescTh += `เปลี่ยนเลขที่จาก ${old.rollNo} เป็น ${rollNo} `;
              changeDescEn += `roll no updated from ${old.rollNo} to ${rollNo} `;
            }

            if (isChanged) {
              logs.push({
                id: `log-${Date.now()}-${Math.random()}`,
                timestamp: new Date().toLocaleTimeString(),
                studentName: name,
                type: 'info',
                messageTh: `อัปเดตข้อมูลของ ${name}: ${changeDescTh}`,
                messageEn: `Updated details for ${name}: ${changeDescEn}`,
                badgeTh: 'อัปเดตข้อมูล',
                badgeEn: 'Updated',
                color: 'text-amber-600 bg-amber-50 border border-amber-100'
              });
            }

            updated[existingIdx] = {
              ...old,
              studentId,
              email,
              gender,
              parentName,
              parentPhone,
              parentEmail,
              className,
              rollNo,
            };
          } else {
            const colors = [
              'bg-purple-100 text-purple-700',
              'bg-rose-100 text-rose-700',
              'bg-teal-100 text-teal-700',
              'bg-amber-100 text-amber-700',
              'bg-blue-100 text-blue-700',
            ];
            const avatarBg = colors[Math.floor(Math.random() * colors.length)];

            updated.push({
              id: `std-${updated.length + 1000 + Math.floor(Math.random() * 100)}`,
              name,
              studentId,
              email,
              gender,
              parentName,
              parentPhone,
              parentEmail,
              avatarBg,
              scores: {},
              assignmentStatuses: {},
              className,
              rollNo,
              attendance: {}
            });

            logs.push({
              id: `log-${Date.now()}-${Math.random()}`,
              timestamp: new Date().toLocaleTimeString(),
              studentName: name,
              type: 'new_student',
              messageTh: `เพิ่มนักเรียนใหม่: ${name} (เลขที่ ${rollNo}, ห้อง ${className})`,
              messageEn: `Added new student: ${name} (Roll ${rollNo}, Class ${className})`,
              badgeTh: 'นักเรียนใหม่',
              badgeEn: 'New Student',
              color: 'text-emerald-600 bg-emerald-50 border border-emerald-100'
            });
          }
        });
        return updated;
      });

    } else if (syncMode === 'assignments') {
      const mappedTitleIdx = mappings['assignmentTitle'];
      if (mappedTitleIdx === undefined) return;

      setAssignments(prev => {
        const updated = [...prev];
        cleanRows.forEach(row => {
          const rawTitle = row[mappedTitleIdx];
          if (!rawTitle) return;

          const title = rawTitle.trim();
          const rawSub = mappings['assignmentSubject'] !== undefined ? row[mappings['assignmentSubject']] : 'General';
          const subject = rawSub ? rawSub.trim() : 'General';
          
          const rawDueDate = mappings['assignmentDueDate'] !== undefined ? row[mappings['assignmentDueDate']] : '2026-06-15';
          const dueDate = rawDueDate ? rawDueDate.trim() : '2026-06-15';

          const rawMax = mappings['assignmentMaxPoints'] !== undefined ? row[mappings['assignmentMaxPoints']] : '100';
          const maxPoints = parseInt(rawMax) || 100;

          const existingIdx = updated.findIndex(a => a.title.toLowerCase() === title.toLowerCase());

          if (existingIdx >= 0) {
            const old = updated[existingIdx];
            let isChanged = false;
            if (old.maxPoints !== maxPoints || old.dueDate !== dueDate || old.subject !== subject) {
              isChanged = true;
            }

            if (isChanged) {
              logs.push({
                id: `log-${Date.now()}-${Math.random()}`,
                timestamp: new Date().toLocaleTimeString(),
                studentName: 'Syllabus',
                type: 'info',
                messageTh: `อัปเดตชิ้นงาน: "${title}" (เต็ม ${maxPoints} คะแนน, กำหนดส่ง ${dueDate})`,
                messageEn: `Updated Assignment: "${title}" (Max ${maxPoints} pts, Due ${dueDate})`,
                badgeTh: 'อัปเดตชิ้นงาน',
                badgeEn: 'Updated Task',
                color: 'text-blue-600 bg-blue-50 border border-blue-100'
              });
            }

            updated[existingIdx] = {
              ...old,
              subject,
              dueDate,
              maxPoints
            };
          } else {
            updated.push({
              id: `asm-${Date.now() + Math.floor(Math.random() * 1000)}`,
              title,
              subject,
              dueDate,
              maxPoints
            });

            logs.push({
              id: `log-${Date.now()}-${Math.random()}`,
              timestamp: new Date().toLocaleTimeString(),
              studentName: 'Syllabus',
              type: 'info',
              messageTh: `เพิ่มชิ้นงานใหม่: "${title}" (วิชา ${subject}, เต็ม ${maxPoints} คะแนน)`,
              messageEn: `Added New Assignment: "${title}" (${subject}, Max ${maxPoints} pts)`,
              badgeTh: 'ชิ้นงานใหม่',
              badgeEn: 'New Task',
              color: 'text-[#7C6CC7] bg-[#F2EFFF] border border-[#D6CFFF]'
            });
          }
        });
        return updated;
      });

    } else if (syncMode === 'grades') {
      const studentMapIdx = mappings['studentName'];
      const scoreMapIdx = mappings['scoreValue'];
      const assignmentTitleIdx = mappings['assignmentTitle'];
      const submissionLinkIdx = mappings['submissionLinkCol'];

      if (studentMapIdx === undefined) return;

      setStudents(prevStudents => {
        const updated = prevStudents.map(student => ({
          ...student,
          scores: { ...student.scores },
          assignmentStatuses: { ...student.assignmentStatuses },
          submissionLinks: student.submissionLinks ? { ...student.submissionLinks } : {}
        }));

        let currentAssignmentsCopy = [...assignments];
        let newAssignmentsAdded = false;

        cleanRows.forEach(row => {
          const matchedStudent = updated.find(student => {
            const rowStudentField = row[studentMapIdx]?.trim() || '';
            const rowIdField = mappings['studentId'] !== undefined ? row[mappings['studentId']]?.trim() : '';
            const rowClassField = mappings['className'] !== undefined ? row[mappings['className']]?.trim() : '';
            const rowRollNoField = mappings['rollNo'] !== undefined ? row[mappings['rollNo']]?.trim() : '';

            if (rowIdField && student.studentId && rowIdField === student.studentId) {
              return true;
            }

            const cleanedRowName = translateEnglishName(rowStudentField);
            const cleanedStudentName = cleanName(student.name);

            if (cleanedRowName && cleanedRowName === cleanedStudentName) {
              return true;
            }

            if (rowRollNoField && rowClassField) {
              const rowRollNo = parseInt(rowRollNoField, 10);
              const rowClassNormalized = normalizeClass(rowClassField);
              const studentClassNormalized = normalizeClass(student.className || '');
              const studentRollNo = typeof student.rollNo === 'number' ? student.rollNo : parseInt(student.rollNo || '', 10);

              if (rowClassNormalized === studentClassNormalized && rowRollNo === studentRollNo) {
                const isPrefMatch = cleanedStudentName.slice(0, 3) === cleanedRowName.slice(0, 3);
                const isSubstrMatch = cleanedStudentName.includes(cleanedRowName) || cleanedRowName.includes(cleanedStudentName);
                const isSuffixMatch = cleanedStudentName.length > 5 && cleanedRowName.length > 5 && cleanedStudentName.slice(-3) === cleanedRowName.slice(-3);
                return isPrefMatch || isSubstrMatch || isSuffixMatch;
              }
            }
            return false;
          });

          if (!matchedStudent) return;

          let targetAsmId = selectedAssignmentId;

          if (assignmentTitleIdx !== undefined && assignmentTitleIdx < row.length) {
            const rowAsmTitle = row[assignmentTitleIdx]?.trim();
            if (rowAsmTitle) {
              const matchedAsm = currentAssignmentsCopy.find(asm => {
                const aTitleClean = asm.title.toLowerCase().replace(/\s+/g, '');
                const rTitleClean = rowAsmTitle.toLowerCase().replace(/\s+/g, '');
                return aTitleClean.includes(rTitleClean) || rTitleClean.includes(aTitleClean);
              });

              if (matchedAsm) {
                targetAsmId = matchedAsm.id;
              } else {
                let subject = 'English';
                const subjectIdx = mappings['assignmentSubject'];
                if (subjectIdx !== undefined && subjectIdx < row.length) {
                  const s = row[subjectIdx]?.trim().toLowerCase();
                  if (s) {
                    if (s.includes('อ31101') || s.includes('พื้นฐาน')) {
                      subject = 'ภาษาอังกฤษพื้นฐาน (อ31101)';
                    } else if (s.includes('อ31209') || s.includes('เพิ่มเติม')) {
                      subject = 'ภาษาอังกฤษเพิ่มเติม (อ31209)';
                    } else {
                      subject = row[subjectIdx]?.trim();
                    }
                  }
                }

                const newId = `asm-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
                const newAsm = {
                  id: newId,
                  title: rowAsmTitle,
                  subject: subject,
                  dueDate: getSchoolDateString(),
                  maxPoints: 5
                };
                currentAssignmentsCopy.push(newAsm);
                newAssignmentsAdded = true;
                targetAsmId = newId;
              }
            }
          }

          if (!targetAsmId) return;

          const activeAsm = currentAssignmentsCopy.find(a => a.id === targetAsmId);
          const maxPts = activeAsm ? activeAsm.maxPoints : 5;
          const asmTitle = activeAsm ? activeAsm.title : 'ชิ้นงาน';

          const fileLink = (submissionLinkIdx !== undefined && submissionLinkIdx < row.length) 
            ? row[submissionLinkIdx]?.trim() 
            : '';

          let score = maxPts;
          let status: AssignmentStatus = 'submitted';

          if (scoreMapIdx !== undefined && scoreMapIdx < row.length) {
            const rawScore = row[scoreMapIdx];
            const isScoreEmpty = rawScore === undefined || rawScore === null || rawScore.trim() === '';
            score = isScoreEmpty ? maxPts : Math.max(0, Math.min(maxPts, parseFloat(rawScore) || 0));

            const rawStatusColIdx = mappings['attendanceStatus'] || scoreMapIdx + 1;
            const rawStatusText = rawStatusColIdx < row.length ? row[rawStatusColIdx] : '';
            status = normalizeAssignmentStatus(rawStatusText, rawScore, !!fileLink);
          } else {
            status = 'submitted';
            score = maxPts;
          }

          const oldScore = matchedStudent.scores[targetAsmId];
          const oldStatus = matchedStudent.assignmentStatuses[targetAsmId];

          let hasDiff = false;
          let changeTextTh = '';
          let changeTextEn = '';

          if (oldScore !== score) {
            hasDiff = true;
            changeTextTh += `คะแนนเปลี่ยนจาก ${oldScore !== undefined ? oldScore : 'ไม่มี'} เป็น ${score} คะแนน `;
            changeTextEn += `score changed from ${oldScore !== undefined ? oldScore : 'none'} to ${score} pts `;
          }
          if (oldStatus !== status) {
            hasDiff = true;
            const statusMapTh: Record<string, string> = { submitted: 'ส่งแล้ว', late: 'สาย', missing: 'ค้างส่ง', pending: 'รอตรวจ' };
            const statusMapEn: Record<string, string> = { submitted: 'Submitted', late: 'Late', missing: 'Missing', pending: 'Pending' };
            changeTextTh += `สถานะเปลี่ยนเป็น "${statusMapTh[status] || status}" `;
            changeTextEn += `status became "${statusMapEn[status] || status}" `;
          }

          if (hasDiff) {
            logs.push({
              id: `log-${Date.now()}-${Math.random()}`,
              timestamp: new Date().toLocaleTimeString(),
              studentName: matchedStudent.name,
              type: 'score',
              messageTh: `อัปเดตผลงาน ${matchedStudent.name} ในงาน "${asmTitle}": ${changeTextTh}`,
              messageEn: `Updated performance for ${matchedStudent.name} in "${asmTitle}": ${changeTextEn}`,
              badgeTh: 'คะแนน/สถานะ',
              badgeEn: 'Grade Update',
              color: 'text-emerald-600 bg-emerald-50 border border-emerald-100'
            });
          }

          matchedStudent.scores[targetAsmId] = score;
          matchedStudent.assignmentStatuses[targetAsmId] = status;
          if (fileLink) {
            if (!matchedStudent.submissionLinks) matchedStudent.submissionLinks = {};
            matchedStudent.submissionLinks[targetAsmId] = fileLink;
          }
        });

        if (newAssignmentsAdded) {
          setAssignments(currentAssignmentsCopy);
        }

        return updated;
      });

    } else if (syncMode === 'attendance') {
      const studentMapIdx = mappings['studentName'];
      const attendanceStatusIdx = mappings['attendanceStatus'];

      if (studentMapIdx === undefined || attendanceStatusIdx === undefined) return;

      setStudents(prev => {
        const updated = prev.map(student => ({
          ...student,
          attendance: { ...student.attendance }
        }));

        updated.forEach(student => {
          const matchingRow = [...cleanRows].reverse().find(row => {
            const rowStudentField = row[studentMapIdx]?.trim() || '';
            const rowIdField = mappings['studentId'] !== undefined ? row[mappings['studentId']]?.trim() : '';
            const rowClassField = mappings['className'] !== undefined ? row[mappings['className']]?.trim() : '';
            const rowRollNoField = mappings['rollNo'] !== undefined ? row[mappings['rollNo']]?.trim() : '';

            if (rowIdField && student.studentId && rowIdField === student.studentId) {
              return true;
            }

            const cleanedRowName = translateEnglishName(rowStudentField);
            const cleanedStudentName = cleanName(student.name);

            if (cleanedRowName && cleanedRowName === cleanedStudentName) {
              return true;
            }

            if (rowRollNoField && rowClassField) {
              const rowRollNo = parseInt(rowRollNoField, 10);
              const rowClassNormalized = normalizeClass(rowClassField);
              const studentClassNormalized = normalizeClass(student.className || '');
              const studentRollNo = typeof student.rollNo === 'number' ? student.rollNo : parseInt(student.rollNo || '', 10);

              if (rowClassNormalized === studentClassNormalized && rowRollNo === studentRollNo) {
                const isPrefMatch = cleanedStudentName.slice(0, 3) === cleanedRowName.slice(0, 3);
                const isSubstrMatch = cleanedStudentName.includes(cleanedRowName) || cleanedRowName.includes(cleanedStudentName);
                const isSuffixMatch = cleanedStudentName.length > 5 && cleanedRowName.length > 5 && cleanedStudentName.slice(-3) === cleanedRowName.slice(-3);
                return isPrefMatch || isSubstrMatch || isSuffixMatch;
              }
            }
            return false;
          });

          if (matchingRow) {
            const rawStatus = matchingRow[attendanceStatusIdx];
            const status = normalizeAttendance(rawStatus);

            const oldStatus = student.attendance[selectedDate];

            if (oldStatus !== status) {
              const statusMapTh: Record<string, string> = { present: 'มาเรียน', absent: 'ขาดเรียน', late: 'สาย', excused: 'ลา' };
              const statusMapEn: Record<string, string> = { present: 'Present', absent: 'Absent', late: 'Late', excused: 'Excused' };
              
              logs.push({
                id: `log-${Date.now()}-${Math.random()}`,
                timestamp: new Date().toLocaleTimeString(),
                studentName: student.name,
                type: 'attendance',
                messageTh: `เช็คชื่อของ ${student.name} วันที่ ${selectedDate}: "${statusMapTh[status] || status}" (เดิม: ${statusMapTh[oldStatus] || 'ไม่มี'})`,
                messageEn: `Attendance for ${student.name} on ${selectedDate}: "${statusMapEn[status] || status}" (previously: ${statusMapEn[oldStatus] || 'none'})`,
                badgeTh: 'เวลาเรียน',
                badgeEn: 'Attendance',
                color: 'text-amber-600 bg-amber-50 border border-amber-100'
              });
            }

            student.attendance[selectedDate] = status;
          }
        });
        return updated;
      });
    }

    if (logs.length > 0) {
      setChangeLogs(prev => [...logs, ...prev].slice(0, 40));

      logs.forEach((log, index) => {
        if (isBackground && index >= 3) return;
        if (onTriggerGlobalPush) {
          onTriggerGlobalPush(
            language === 'th' ? log.messageTh : log.messageEn,
            log.studentName,
            'info',
            'live-sync'
          );
        }
      });
    }
  };

  const handleExecuteSync = () => {
    if (rows.length < 2) {
      setSyncMessage({ type: 'error', text: 'Google Sheet does not contain enough data rows to sync.' });
      return;
    }

    processSyncWithDetection(rows, false);
    recordSyncTimestamp();
    setSyncMessage({ 
      type: 'success', 
      text: language === 'th'
        ? `🚀 ซิงค์ข้อมูลสำเร็จ! ปรับปรุงตารางโครงสร้างนักเรียนและคะแนนสะสมเรียบร้อยแล้วค่ะ`
        : `🚀 Synchronization executed! System entries compiled and integrated with spreadsheet.` 
    });
  };

  const activeStudents = students.filter(s => !s.isHidden);
  const classroomCount = new Set(
    activeStudents.map(s => (s.className || '').trim()).filter(Boolean)
  ).size;
  const linkedAssignmentCount = assignments.filter(
    asm => (assignmentSubmitLinks[asm.id] || '').trim().length > 0
  ).length;
  const { resolvedBaseOrigin } = useResolvedQrOrigin();
  const studentPortalUrl = buildStudentPortalUrl({
    tab: 'tasks',
    baseUrlOverride: resolvedBaseOrigin
  });
  const resolvedJvNextUrl = (jvNextUrl || DEFAULT_APP_SETTINGS.jvNextUrl || '').trim();
  const isJvNextSafe = isSafeHttpUrl(resolvedJvNextUrl);

  return (
    <div className="space-y-5">
    <div className="bg-white/45 backdrop-blur-md rounded-3xl sm:rounded-[2.5rem] border border-white/50 p-4 sm:p-6 md:p-8 space-y-6 shadow-md transition-all duration-300 hover:scale-[1.008] hover:-translate-y-0.5 hover:shadow-lg" id="google-sheets-sync-manager-v2">
      
      {/* Banner introduction with Google Sheets colors branding */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#F0EEFF] pb-5">
        <div className="flex items-start gap-3">
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-2xl border border-emerald-100 flex items-center justify-center shadow-xs">
            <FileSpreadsheet size={24} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="p-1 px-2.5 text-[10px] uppercase font-bold bg-emerald-50 text-emerald-600 rounded-md border border-emerald-100">
                Workspace Live Sync
              </span>
              <span className="text-[10px] text-gray-400 font-mono flex items-center gap-1">
                <Sparkles size={10} className="text-amber-500" /> Auto-Mapper
              </span>
            </div>
            <h2 className="text-lg font-bold text-[#2D2D3A] mt-1">{t.googleSheetSyncHeader}</h2>
            <p className="text-xs text-gray-400">
              {language === 'th' 
                ? 'ซิงค์รายชื่อนักเรียน ชั้นเรียนหลัก (ม.4/1, ม.4/2) คัดกรองเลขที่ หรือประเมินคะแนนส่งงานจริงได้ทันที' 
                : 'Synchronize student profiles, classroom groupings, precise roll numbers, work submissions, and real-time grades.'}
            </p>
          </div>
        </div>        {/* Toggle live sync in-app setting control */}
        <div className="flex items-center gap-3 bg-gray-50 px-4 py-2 rounded-2xl border border-gray-150">
          <div className="flex flex-col text-left">
            <span className="text-xs font-bold text-gray-700">
              {language === 'th' ? 'การซิงค์อัตโนมัติ (Auto-Sync)' : 'Live Auto-Sync'}
            </span>
            <span className="text-[10px] text-gray-400">
              {isLiveSyncEnabled 
                ? (language === 'th' ? `ซิงค์เบื้องหลังทุกๆ ${countdown} วินาที` : `Syncing in background: ${countdown}s`)
                : (language === 'th' ? 'ปิดอยู่ (ปลอดภัยเฉพาะในเบราว์เซอร์)' : 'Disabled (Data saved locally)')
              }
            </span>
          </div>
          <button
            onClick={() => {
              const newVal = !isLiveSyncEnabled;
              setIsLiveSyncEnabled(newVal);
              localStorage.setItem('scoreup_live_sync_enabled', String(newVal));
            }}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
              isLiveSyncEnabled ? 'bg-emerald-500' : 'bg-gray-200'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                isLiveSyncEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

      </div>
      {authError && (
        <div className="p-3.5 bg-rose-50 border border-rose-100 text-rose-700 rounded-2xl text-xs flex items-center gap-2">
          <AlertCircle size={16} />
          <span>{authError}</span>
        </div>
      )}

      {/* Sheets fetching configuration panel */}
      <div className="space-y-4">
        <label className="block text-xs font-bold text-gray-400 uppercase tracking-tight">
          Spreadsheet Link or ID
        </label>
        
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1 flex items-center gap-2">
            <div className="relative flex-1">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-gray-400">
                <Database size={14} strokeWidth={1.6} />
              </span>
              {isSheetUrlVisible ? (
                <input
                  type="text"
                  value={sheetUrl}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSheetUrl(val);
                    localStorage.setItem('scoreup_sheet_url', val);
                  }}
                  placeholder="Paste Google Sheets URL here..."
                  className="w-full text-xs pl-9 pr-4 py-3 bg-[#F8F7FF] hover:bg-[#F3F0FF] focus:bg-white rounded-2xl border border-[#F0EEFF] outline-hidden focus:border-[#7C6CC7] transition-all duration-250 disabled:bg-gray-50 disabled:text-gray-400"
                  id="google-sheet-url-input-field"
                />
              ) : (
                <input
                  type="text"
                  readOnly
                  value={maskSpreadsheetUrl(sheetUrl)}
                  onClick={() => setIsSheetUrlVisible(true)}
                  placeholder="Paste Google Sheets URL here..."
                  title={language === 'th' ? 'กด "แสดง" เพื่อดูหรือแก้ไขลิงก์เต็ม' : 'Click Show to view or edit full link'}
                  className="w-full text-xs pl-9 pr-4 py-3 bg-[#F8F7FF] hover:bg-[#F3F0FF] rounded-2xl border border-[#F0EEFF] outline-hidden text-[#6E6788] font-mono cursor-pointer transition-all duration-250"
                  id="google-sheet-url-input-field"
                />
              )}
            </div>

            <button
              type="button"
              onClick={() => setIsSheetUrlVisible(prev => !prev)}
              aria-label={isSheetUrlVisible ? 'ซ่อนลิงก์สเปรดชีต' : 'แสดงลิงก์สเปรดชีต'}
              className="px-3.5 py-3 rounded-[14px] text-xs bg-[#F1EEFB] hover:bg-[#E7E1F8] text-[#5B3FD1] font-medium transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0 shadow-none"
            >
              {isSheetUrlVisible ? (
                <>
                  <EyeOff size={15} strokeWidth={1.6} />
                  <span>{language === 'th' ? 'ซ่อน' : 'Hide'}</span>
                </>
              ) : (
                <>
                  <Eye size={15} strokeWidth={1.6} />
                  <span>{language === 'th' ? 'แสดง' : 'Show'}</span>
                </>
              )}
            </button>
          </div>
          
          <button
            onClick={handleFetchSpreadsheet}
            disabled={isFetchingInfo}
            className="px-5 py-3 rounded-2xl text-xs bg-[#7C6CC7] hover:bg-[#6858B3] disabled:bg-gray-100 disabled:text-gray-400 text-white font-bold tracking-wide transition-all shadow-sm shadow-[#7C6CC7]/15 flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
            id="google-sheets-fetch-raw-sheet-button"
          >
            {isFetchingInfo ? (
              <RefreshCw size={14} className="animate-spin" />
            ) : (
              <Download size={14} />
            )}
            <span>Connect & Load</span>
          </button>
        </div>

        {!user && (
          <p className="text-[10px] text-emerald-600 flex items-center gap-1 font-bold">
            <Sparkles size={11} className="text-amber-500 animate-pulse shrink-0" />
            {language === 'th'
              ? '✨ ตรวจพบลิงก์ชีตสาธารณะเด่นชัด! สามารถกดเชื่อมต่อและโหลดข้อมูล (Connect & Load) ได้ทันทีเลยค่ะโดยไม่ต้องเข้าสู่ระบบด้วยบัญชี Google'
              : '✨ Shared public Sheet detected! You can click "Connect & Load" to sync instantly without Google account login constraint.'}
          </p>
        )}
      </div>

      {/* Live Feed Panel */}
      <div className="p-5 bg-[#F1EDFC]/60 border border-[#E6E0F8] rounded-3xl space-y-3">
        <h3 className="text-xs font-bold text-gray-500 uppercase tracking-tight flex items-center gap-1.5">
          <Activity size={14} className="text-emerald-500 animate-pulse" />
          <span>{language === 'th' ? 'ข้อมูลที่มีการอัปเดตใหม่ทันที (Live Feed)' : 'Newly Updated Data Feed (Live)'}</span>
        </h3>
        
        {changeLogs.length === 0 ? (
          <div className="py-8 text-center text-gray-400 text-xs border border-dashed border-[#F0EEFF] rounded-2xl bg-white/50">
            {language === 'th'
              ? 'ยังไม่มีความเคลื่อนไหวตรวจพบใหม่ (เริ่มแก้ไขข้อมูลใน Google Sheets เพื่อทดสอบ)'
              : 'No dynamic spreadsheet changes detected yet. Try editing your Google Sheet details.'}
          </div>
        ) : (
          <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
            {changeLogs.map((log) => (
              <div
                key={log.id}
                className="p-3 bg-white/90 border border-[#F0EEFF] hover:border-emerald-200 rounded-2xl flex items-start justify-between gap-3 shadow-xs transition-all duration-200 animate-slide-in"
              >
                <div className="flex gap-2.5 items-start">
                  <span className={`px-2 py-0.5 rounded-lg text-[9px] font-extrabold tracking-wide uppercase shrink-0 ${log.color}`}>
                    {language === 'th' ? log.badgeTh : log.badgeEn}
                  </span>
                  <div>
                    <p className="text-xs font-bold text-gray-700 leading-tight">
                      {language === 'th' ? log.messageTh : log.messageEn}
                    </p>
                    <span className="text-[10px] text-gray-400 font-mono mt-1 block">
                      Student: {log.studentName}
                    </span>
                  </div>
                </div>
                <span className="text-[10px] text-gray-400 font-mono whitespace-nowrap bg-gray-50 px-2 py-1 rounded-lg border border-gray-100 shrink-0">
                  {log.timestamp}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {sheetError && (
        <div className="p-4 bg-rose-50 border border-rose-100 text-rose-700 rounded-3xl text-xs flex items-start gap-3">
          <AlertCircle size={16} className="mt-0.5 shrink-0" />
          <div className="space-y-1">
            <p className="font-bold">Google Sheets Loading Failed</p>
            <p className="text-rose-500 font-mono leading-relaxed">{sheetError}</p>
          </div>
        </div>
      )}

      {/* Sheet Tabs & Mappings section (Only displayed when spreadsheet metadata loaded) */}
      {metadata && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pt-2 select-none animate-fade-in border-t border-dashed border-gray-100">
          
          {/* Target Sheet selection side column */}
          <div className="lg:col-span-1 space-y-4">
            <div>
              <h3 className="text-xs font-bold text-gray-400 uppercase tracking-tight mb-2 flex items-center gap-1.5">
                <Grid size={12} className="text-[#7C6CC7]" />
                <span>1. Select Worksheet Tab</span>
              </h3>
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {metadata.sheets.map((sheet) => {
                  const title = sheet.properties.title;
                  return (
                    <button
                      key={title}
                      onClick={() => {
                        setSelectedSheetTab(title);
                        handleLoadTabValues(metadata.spreadsheetId, title);
                      }}
                      className={`w-full text-left p-3 rounded-2xl text-xs font-bold transition-all border flex items-center justify-between ${
                        selectedSheetTab === title 
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700' 
                          : 'bg-white hover:bg-gray-50 border-[#F0EEFF] text-gray-500'
                      }`}
                    >
                      <span className="truncate">{title}</span>
                      <ChevronRight size={13} className={selectedSheetTab === title ? 'text-emerald-500' : 'text-gray-300'} />
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-bold text-gray-400 uppercase tracking-tight mb-3 flex items-center gap-1.5">
                <Sparkles size={12} className="text-[#27AE60]" />
                <span>2. Choose Sync Objective</span>
              </h3>
              
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setSyncMode('students')}
                  className={`p-3 rounded-2xl border text-left transition-all ${
                    syncMode === 'students'
                      ? 'bg-[#F2EFFF] border-[#D6CFFF] text-[#7C6CC7] shadow-xs'
                      : 'bg-white hover:bg-gray-50 border-[#F0EEFF] text-gray-400'
                  }`}
                >
                  <UserPlus size={16} className="mb-1" />
                  <span className="text-[11px] font-bold block">Sync Students</span>
                  <span className="text-[9px] opacity-75 block mt-0.5">Import / update students and parent directories</span>
                </button>

                <button
                  onClick={() => setSyncMode('assignments')}
                  className={`p-3 rounded-2xl border text-left transition-all ${
                    syncMode === 'assignments'
                      ? 'bg-[#F2EFFF] border-[#D6CFFF] text-[#7C6CC7] shadow-xs'
                      : 'bg-white hover:bg-gray-50 border-[#F0EEFF] text-gray-400'
                  }`}
                >
                  <BookOpen size={16} className="mb-1" />
                  <span className="text-[11px] font-bold block">Sync Assignments</span>
                  <span className="text-[9px] opacity-75 block mt-0.5">Publish syllabus assignments into index</span>
                </button>

                <button
                  onClick={() => setSyncMode('grades')}
                  className={`p-3 rounded-2xl border text-left transition-all ${
                    syncMode === 'grades'
                      ? 'bg-[#F2EFFF] border-[#D6CFFF] text-[#7C6CC7] shadow-xs'
                      : 'bg-white hover:bg-gray-50 border-[#F0EEFF] text-gray-400'
                  }`}
                >
                  <Award size={16} className="mb-1" />
                  <span className="text-[11px] font-bold block">Sync Grades</span>
                  <span className="text-[9px] opacity-75 block mt-0.5">Populate test points for selected tasks</span>
                </button>

                <button
                  onClick={() => setSyncMode('attendance')}
                  className={`p-3 rounded-2xl border text-left transition-all ${
                    syncMode === 'attendance'
                      ? 'bg-[#F2EFFF] border-[#D6CFFF] text-[#7C6CC7] shadow-xs'
                      : 'bg-white hover:bg-gray-50 border-[#F0EEFF] text-gray-400'
                  }`}
                >
                  <Calendar size={16} className="mb-1" />
                  <span className="text-[11px] font-bold block">Sync Attendance</span>
                  <span className="text-[9px] opacity-75 block mt-0.5">Upload daily absent vs late ledger</span>
                </button>
              </div>
            </div>

            {/* Sync goal parameters depending on choice */}
            {syncMode === 'grades' && (
              <div className="bg-[#FBFBFF] p-3 rounded-2xl border border-[#F0EEFF] text-xs">
                <label className="block text-gray-400 font-bold mb-1.5 uppercase tracking-wider text-[9px]">Select Assignment</label>
                <select
                  value={selectedAssignmentId}
                  onChange={(e) => setSelectedAssignmentId(e.target.value)}
                  className="w-full p-2 bg-white rounded-xl border border-[#F0EEFF] outline-hidden text-[#2D2D3A] font-bold"
                >
                  <option value="">✨ Auto-Detect (Dynamic Assignment Title Mapped)</option>
                  {assignments.map(asm => (
                    <option key={asm.id} value={asm.id}>{asm.title} ({asm.subject})</option>
                  ))}
                </select>
              </div>
            )}

            {syncMode === 'attendance' && (
              <div className="bg-[#FBFBFF] p-3 rounded-2xl border border-[#F0EEFF] text-xs"/>
            )}

            {syncMode === 'attendance' && (
              <div className="bg-[#FBFBFF] p-3 rounded-2xl border border-[#F0EEFF] text-sm">
                <label className="block text-gray-400 font-bold mb-1.5 uppercase tracking-wider text-[9px]">Select Attendance Date</label>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="w-full p-2 bg-white rounded-xl border border-[#F0EEFF] outline-hidden text-[#2D2D3A] font-bold font-mono"
                />
              </div>
            )}

          </div>

          {/* ETL Column mapping options */}
          <div className="lg:col-span-2 space-y-4">
            <div className="bg-white/45 backdrop-blur-md p-5 rounded-3xl border border-white/50 space-y-4 transition-all duration-300 hover:scale-[1.01] hover:-translate-y-0.5 hover:shadow-lg">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[#2D2D3A] flex items-center gap-1.5">
                    <Map size={15} className="text-[#7C6CC7]" /> Map Spreadsheet Columns
                  </h3>
                  <p className="text-[11px] text-gray-400 mt-0.5">
                    Match the spreadsheet headers to Classroom Management variables.
                  </p>
                </div>
                {isFetchingRows && (
                  <span className="text-[10px] text-[#7C6CC7] font-semibold animate-pulse flex items-center gap-1">
                    <RefreshCw size={10} className="animate-spin" /> Loading spreadsheet data...
                  </span>
                )}
              </div>

              {rows.length === 0 ? (
                <div className="p-8 text-center text-gray-400 text-xs border border-dashed border-[#F0EEFF] rounded-2xl">
                  Select a sheet tab to inspect columns mapping.
                </div>
              ) : (
                <div className="space-y-3.5">
                  
                  {/* Schema inputs list */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-72 overflow-y-auto pr-1">
                    
                    {/* Columns dependent mappings renderer */}
                    {syncMode === 'students' && (
                      <>
                        <div className="p-3 bg-gray-50/50 rounded-2xl flex flex-col justify-between gap-1 border border-gray-100">
                          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Student Name <span className="text-rose-500">*</span></span>
                          <select
                            value={mappings['studentName'] !== undefined ? mappings['studentName'] : ''}
                            onChange={(e) => updateMapping('studentName', parseInt(e.target.value))}
                            className="w-full text-xs bg-white rounded-lg p-1.5 border border-[#F0EEFF] focus:border-[#7C6CC7] text-gray-650"
                          >
                            <option value="">-- Ignore / Select Column --</option>
                            {columns.map((col, idx) => (
                              <option key={idx} value={idx}>{col} (Col {idx+1})</option>
                            ))}
                          </select>
                        </div>

                        <div className="p-3 bg-gray-50/50 rounded-2xl flex flex-col justify-between gap-1 border border-gray-100">
                          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Student ID Code</span>
                          <select
                            value={mappings['studentId'] !== undefined ? mappings['studentId'] : ''}
                            onChange={(e) => updateMapping('studentId', parseInt(e.target.value))}
                            className="w-full text-xs bg-white rounded-lg p-1.5 border border-[#F0EEFF] focus:border-[#7C6CC7] text-gray-650"
                          >
                            <option value="">-- Ignore / Auto Generate --</option>
                            {columns.map((col, idx) => (
                              <option key={idx} value={idx}>{col} (Col {idx+1})</option>
                            ))}
                          </select>
                        </div>

                        <div className="p-3 bg-gray-50/50 rounded-2xl flex flex-col justify-between gap-1 border border-gray-100">
                          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Gender</span>
                          <select
                            value={mappings['gender'] !== undefined ? mappings['gender'] : ''}
                            onChange={(e) => updateMapping('gender', parseInt(e.target.value))}
                            className="w-full text-xs bg-white rounded-lg p-1.5 border border-[#F0EEFF] focus:border-[#7C6CC7] text-gray-650"
                          >
                            <option value="">-- Ignore / Default Male --</option>
                            {columns.map((col, idx) => (
                              <option key={idx} value={idx}>{col} (Col {idx+1})</option>
                            ))}
                          </select>
                        </div>

                        <div className="p-3 bg-gray-50/50 rounded-2xl flex flex-col justify-between gap-1 border border-gray-100">
                          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Email</span>
                          <select
                            value={mappings['email'] !== undefined ? mappings['email'] : ''}
                            onChange={(e) => updateMapping('email', parseInt(e.target.value))}
                            className="w-full text-xs bg-white rounded-lg p-1.5 border border-[#F0EEFF] focus:border-[#7C6CC7] text-gray-650"
                          >
                            <option value="">-- Ignore / Auto Generate --</option>
                            {columns.map((col, idx) => (
                              <option key={idx} value={idx}>{col} (Col {idx+1})</option>
                            ))}
                          </select>
                        </div>

                        <div className="p-3 bg-gray-50/50 rounded-2xl flex flex-col justify-between gap-1 border border-gray-100">
                          <span className="text-[10px] font-bold text-[#7C6CC7] uppercase tracking-wide">Classroom / ชั้นเรียน</span>
                          <select
                            value={mappings['className'] !== undefined ? mappings['className'] : ''}
                            onChange={(e) => updateMapping('className', parseInt(e.target.value))}
                            className="w-full text-xs bg-white rounded-lg p-1.5 border border-[#F0EEFF] focus:border-[#7C6CC7] text-gray-650 font-semibold"
                          >
                            <option value="">-- Ignore / Default "ม.4/1" --</option>
                            {columns.map((col, idx) => (
                              <option key={idx} value={idx}>{col} (Col {idx+1})</option>
                            ))}
                          </select>
                        </div>

                        <div className="p-3 bg-[#FDFCFF] rounded-2xl flex flex-col justify-between gap-1 border border-[#E8DFFF]">
                          <span className="text-[10px] font-bold text-[#7C6CC7] uppercase tracking-wide">Roll Number / เลขที่</span>
                          <select
                            value={mappings['rollNo'] !== undefined ? mappings['rollNo'] : ''}
                            onChange={(e) => updateMapping('rollNo', parseInt(e.target.value))}
                            className="w-full text-xs bg-white rounded-lg p-1.5 border border-[#DCD3FF] focus:border-[#7C6CC7] text-gray-650 font-bold"
                          >
                            <option value="">-- Ignore / Auto-detect --</option>
                            {columns.map((col, idx) => (
                              <option key={idx} value={idx}>{col} (Col {idx+1})</option>
                            ))}
                          </select>
                        </div>

                        <div className="p-3 bg-gray-50/50 rounded-2xl flex flex-col justify-between gap-1 border border-gray-100">
                          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Parent Name</span>
                          <select
                            value={mappings['parentName'] !== undefined ? mappings['parentName'] : ''}
                            onChange={(e) => updateMapping('parentName', parseInt(e.target.value))}
                            className="w-full text-xs bg-white rounded-lg p-1.5 border border-[#F0EEFF] focus:border-[#7C6CC7] text-gray-650"
                          >
                            <option value="">-- Ignore / Auto Generate --</option>
                            {columns.map((col, idx) => (
                              <option key={idx} value={idx}>{col} (Col {idx+1})</option>
                            ))}
                          </select>
                        </div>

                        <div className="p-3 bg-gray-50/50 rounded-2xl flex flex-col justify-between gap-1 border border-gray-100">
                          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Parent Phone</span>
                          <select
                            value={mappings['parentPhone'] !== undefined ? mappings['parentPhone'] : ''}
                            onChange={(e) => updateMapping('parentPhone', parseInt(e.target.value))}
                            className="w-full text-xs bg-white rounded-lg p-1.5 border border-[#F0EEFF] focus:border-[#7C6CC7] text-gray-650"
                          >
                            <option value="">-- Ignore / Blank --</option>
                            {columns.map((col, idx) => (
                              <option key={idx} value={idx}>{col} (Col {idx+1})</option>
                            ))}
                          </select>
                        </div>
                      </>
                    )}

                    {syncMode === 'assignments' && (
                      <>
                        <div className="p-3 bg-gray-50/50 rounded-2xl flex flex-col justify-between gap-1 border border-gray-100">
                          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Assignment Title <span className="text-rose-500">*</span></span>
                          <select
                            value={mappings['assignmentTitle'] !== undefined ? mappings['assignmentTitle'] : ''}
                            onChange={(e) => updateMapping('assignmentTitle', parseInt(e.target.value))}
                            className="w-full text-xs bg-white rounded-lg p-1.5 border border-[#F0EEFF] focus:border-[#7C6CC7] text-gray-650"
                          >
                            <option value="">-- Ignore / Select Column --</option>
                            {columns.map((col, idx) => (
                              <option key={idx} value={idx}>{col} (Col {idx+1})</option>
                            ))}
                          </select>
                        </div>

                        <div className="p-3 bg-gray-50/50 rounded-2xl flex flex-col justify-between gap-1 border border-gray-100">
                          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Subject (Mathematics / Science / Eng)</span>
                          <select
                            value={mappings['assignmentSubject'] !== undefined ? mappings['assignmentSubject'] : ''}
                            onChange={(e) => updateMapping('assignmentSubject', parseInt(e.target.value))}
                            className="w-full text-xs bg-white rounded-lg p-1.5 border border-[#F0EEFF] focus:border-[#7C6CC7] text-gray-650"
                          >
                            <option value="">-- Ignore / Default "Math" --</option>
                            {columns.map((col, idx) => (
                              <option key={idx} value={idx}>{col} (Col {idx+1})</option>
                            ))}
                          </select>
                        </div>

                        <div className="p-3 bg-gray-50/50 rounded-2xl flex flex-col justify-between gap-1 border border-gray-100">
                          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Due Date</span>
                          <select
                            value={mappings['assignmentDueDate'] !== undefined ? mappings['assignmentDueDate'] : ''}
                            onChange={(e) => updateMapping('assignmentDueDate', parseInt(e.target.value))}
                            className="w-full text-xs bg-white rounded-lg p-1.5 border border-[#F0EEFF] focus:border-[#7C6CC7] text-gray-650"
                          >
                            <option value="">-- Ignore / Current Date --</option>
                            {columns.map((col, idx) => (
                              <option key={idx} value={idx}>{col} (Col {idx+1})</option>
                            ))}
                          </select>
                        </div>

                        <div className="p-3 bg-gray-50/50 rounded-2xl flex flex-col justify-between gap-1 border border-gray-100">
                          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Max Points</span>
                          <select
                            value={mappings['assignmentMaxPoints'] !== undefined ? mappings['assignmentMaxPoints'] : ''}
                            onChange={(e) => updateMapping('assignmentMaxPoints', parseInt(e.target.value))}
                            className="w-full text-xs bg-white rounded-lg p-1.5 border border-[#F0EEFF] focus:border-[#7C6CC7] text-gray-650"
                          >
                            <option value="">-- Ignore / Default 100 --</option>
                            {columns.map((col, idx) => (
                              <option key={idx} value={idx}>{col} (Col {idx+1})</option>
                            ))}
                          </select>
                        </div>
                      </>
                    )}

                    {syncMode === 'grades' && (
                      <>
                        <div className="p-3 bg-gray-50/50 rounded-2xl flex flex-col justify-between gap-1 border border-gray-100">
                          <span className="text-[10px] font-bold text-[#7C6CC7] uppercase tracking-wide">Match Student By (Name or ID Code) <span className="text-rose-500">*</span></span>
                          <select
                            value={mappings['studentName'] !== undefined ? mappings['studentName'] : ''}
                            onChange={(e) => updateMapping('studentName', parseInt(e.target.value))}
                            className="w-full text-xs bg-white rounded-lg p-1.5 border border-[#F0EEFF] focus:border-[#7C6CC7] text-gray-650 font-semibold"
                          >
                            <option value="">-- Ignore / Select Column --</option>
                            {columns.map((col, idx) => (
                              <option key={idx} value={idx}>{col} (Col {idx+1})</option>
                            ))}
                          </select>
                        </div>

                        <div className="p-3 bg-gray-50/50 rounded-2xl flex flex-col justify-between gap-1 border border-[#7C6CC7]/20 bg-[#FBFBFF] hover:border-[#7C6CC7]/50 transition-colors">
                          <span className="text-[10px] font-bold text-[#7C6CC7] uppercase tracking-wide flex items-center gap-1">
                            <span>Assignment Title Column (Optional)</span>
                            <span className="text-[8px] bg-[#EBE3FF] text-[#7C6CC7] px-1 py-0.5 rounded-md font-extrabold font-mono">Dynamic Multi-Sync</span>
                          </span>
                          <select
                            value={mappings['assignmentTitle'] !== undefined ? mappings['assignmentTitle'] : ''}
                            onChange={(e) => {
                              const val = e.target.value === '' ? -1 : parseInt(e.target.value);
                              if (val === -1) {
                                setMappings(prev => {
                                  const updated = { ...prev };
                                  delete updated['assignmentTitle'];
                                  return updated;
                                });
                              } else {
                                updateMapping('assignmentTitle', val);
                              }
                            }}
                            className="w-full text-xs bg-white rounded-lg p-1.5 border border-[#F0EEFF] focus:border-[#7C6CC7] text-gray-650 font-bold"
                          >
                            <option value="">-- Use single dropdown selected assignment --</option>
                            {columns.map((col, idx) => (
                              <option key={idx} value={idx}>{col} (Col {idx+1})</option>
                            ))}
                          </select>
                        </div>

                        <div className="p-3 bg-gray-50/50 rounded-2xl flex flex-col justify-between gap-1 border border-gray-100">
                          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Scores Column (e.g. Points, Grade) <span className="text-gray-350">(Optional)</span></span>
                          <select
                            value={mappings['scoreValue'] !== undefined ? mappings['scoreValue'] : ''}
                            onChange={(e) => {
                              const val = e.target.value === '' ? -1 : parseInt(e.target.value);
                              if (val === -1) {
                                setMappings(prev => {
                                  const updated = { ...prev };
                                  delete updated['scoreValue'];
                                  return updated;
                                });
                              } else {
                                updateMapping('scoreValue', val);
                              }
                            }}
                            className="w-full text-xs bg-white rounded-lg p-1.5 border border-[#F0EEFF] focus:border-[#7C6CC7] text-gray-650"
                          >
                            <option value="">-- No Scores (Mark Submitted Status Only) --</option>
                            {columns.map((col, idx) => (
                              <option key={idx} value={idx}>{col} (Col {idx+1})</option>
                            ))}
                          </select>
                        </div>

                        <div className="p-3 bg-gray-50/50 rounded-2xl flex flex-col justify-between gap-1 border border-gray-100">
                          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Submission Link Column (Optional)</span>
                          <select
                            value={mappings['submissionLinkCol'] !== undefined ? mappings['submissionLinkCol'] : ''}
                            onChange={(e) => {
                              const val = e.target.value === '' ? -1 : parseInt(e.target.value);
                              if (val === -1) {
                                setMappings(prev => {
                                  const updated = { ...prev };
                                  delete updated['submissionLinkCol'];
                                  return updated;
                                });
                              } else {
                                updateMapping('submissionLinkCol', val);
                              }
                            }}
                            className="w-full text-xs bg-white rounded-lg p-1.5 border border-[#F0EEFF] focus:border-[#7C6CC7] text-gray-650"
                          >
                            <option value="">-- Ignore / Select Column --</option>
                            {columns.map((col, idx) => (
                              <option key={idx} value={idx}>{col} (Col {idx+1})</option>
                            ))}
                          </select>
                        </div>
                      </>
                    )}

                    {syncMode === 'attendance' && (
                      <>
                        <div className="p-3 bg-gray-50/50 rounded-2xl flex flex-col justify-between gap-1 border border-gray-100">
                          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Match Student By (Name or ID Code) <span className="text-rose-500">*</span></span>
                          <select
                            value={mappings['studentName'] !== undefined ? mappings['studentName'] : ''}
                            onChange={(e) => updateMapping('studentName', parseInt(e.target.value))}
                            className="w-full text-xs bg-white rounded-lg p-1.5 border border-[#F0EEFF] focus:border-[#7C6CC7] text-gray-650"
                          >
                            <option value="">-- Ignore / Select Column --</option>
                            {columns.map((col, idx) => (
                              <option key={idx} value={idx}>{col} (Col {idx+1})</option>
                            ))}
                          </select>
                        </div>

                        <div className="p-3 bg-gray-50/50 rounded-2xl flex flex-col justify-between gap-1 border border-gray-100">
                          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Attendance Status Column <span className="text-rose-500">*</span></span>
                          <select
                            value={mappings['attendanceStatus'] !== undefined ? mappings['attendanceStatus'] : ''}
                            onChange={(e) => updateMapping('attendanceStatus', parseInt(e.target.value))}
                            className="w-full text-xs bg-white rounded-lg p-1.5 border border-[#F0EEFF] focus:border-[#7C6CC7] text-gray-650"
                          >
                            <option value="">-- Ignore / Select Column --</option>
                            {columns.map((col, idx) => (
                              <option key={idx} value={idx}>{col} (Col {idx+1})</option>
                            ))}
                          </select>
                        </div>
                      </>
                    )}

                  </div>

                  {/* Summary preview list of some spreadsheet sample lines */}
                  <div className="border border-dashed border-[#F0EEFF] p-3 rounded-2xl bg-gray-50/20">
                    <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wide block mb-1.5">Row Preview Sample</span>
                    <div className="overflow-x-auto">
                      <table className="w-full text-[10px] text-left border-collapse">
                        <thead>
                          <tr className="border-b border-gray-200">
                            {columns.slice(0, 6).map((col, i) => (
                              <th key={i} className="py-1 px-2 font-bold text-gray-500">{col}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {rows.slice(1, 4).map((row, rIdx) => (
                            <tr key={rIdx} className="border-b border-gray-100 last:border-0 hover:bg-[#F9FAFB]">
                              {row.slice(0, 6).map((cell, cIdx) => (
                                <td key={cIdx} className="py-1.5 px-2 text-gray-500 truncate max-w-[120px] font-medium">{cell}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Operational Sync Trigger Button */}
                  <div className="pt-2 flex justify-end">
                    <button
                      onClick={handleExecuteSync}
                      className="px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-2xl text-xs flex items-center gap-2 transition-all shadow-sm shadow-emerald-600/10"
                      id="google-sheet-merge-sync-action-button"
                    >
                      <RefreshCw size={14} />
                      <span>Sync Mode data into System</span>
                    </button>
                  </div>

                </div>
              )}

            </div>
          </div>

        </div>
      )}

      {/* Sync State Alert message */}
      {syncMessage && (
        <div className={`p-4 rounded-3xl text-xs flex items-start gap-3 animate-fade-in border ${
          syncMessage.type === 'success' 
            ? 'bg-[#E6F9F0] border-emerald-200 text-[#27AE60]' 
            : 'bg-rose-50 border-rose-100 text-rose-700'
        }`}>
          {syncMessage.type === 'success' ? (
            <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-500" />
          ) : (
            <AlertCircle size={16} className="mt-0.5 shrink-0 text-rose-500" />
          )}
          <div className="space-y-1">
            <p className="font-bold">{syncMessage.type === 'success' ? 'Sync Completed Successfully' : 'Sync Process Warning'}</p>
            <p className="opacity-90 leading-relaxed">{syncMessage.text}</p>
          </div>
        </div>
      )}

      {/* Semester Archive Notice (Skipped until Google Sheets write integration is enabled) */}
      <div className="p-4 sm:p-5 rounded-3xl bg-[#F8F6FF] border border-[#E5DDFB] text-xs flex items-start gap-3">
        <ShieldCheck size={17} className="mt-0.5 shrink-0 text-[#7C6CC7]" />
        <div className="space-y-1">
          <p className="font-medium text-[#2D2A3E]">
            {language === 'th'
              ? 'การคัดลอกข้อมูลภาคเรียนไปยังชีตเก็บถาวร (ข้ามไว้ชั่วคราว)'
              : 'Archive Semester Data to Google Sheets (Paused)'}
          </p>
          <p className="font-light text-[#6A6480] leading-relaxed">
            {language === 'th'
              ? 'ฟังก์ชันคัดลอกข้อมูลภาคเรียนไปยังชีตเก็บถาวร (คัดลอกเท่านั้น ไม่ลบข้อมูลต้นฉบับ) จะเปิดใช้งานเมื่ออนุญาตเชื่อมต่อ Google Sheets เพิ่มเติมเท่านั้น ขณะนี้ยังไม่ส่งข้อมูลออกภายนอก'
              : 'Copying semester data to an archive sheet (copy-only, original data preserved) is paused until Google Sheets write integration is explicitly enabled.'}
          </p>
        </div>
      </div>

    </div>

    {/* 1) Assignment Submission Links Card */}
    <section className="bg-white rounded-[20px] border border-[#EEEAF8] shadow-none p-5 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-[14px] bg-[#F1EEFB] text-[#5B3FD1] flex items-center justify-center shrink-0">
            <Link2 size={20} strokeWidth={1.6} />
          </div>
          <div>
            <h3 className="text-[16px] font-semibold text-[#2F2A3E]">
              {language === 'th' ? 'ลิงก์ส่งงาน' : 'Assignment Submission Links'}
            </h3>
            <p className="text-xs text-[#6E6788] mt-0.5">
              {language === 'th'
                ? 'ลิงก์ส่งงานของแต่ละชิ้น เช่น Google Form หรือ Google Classroom (บันทึกไว้เฉพาะในเบราว์เซอร์นี้)'
                : 'Submission URLs for each assignment such as Google Form or Classroom (saved locally in this browser).'}
            </p>
          </div>
        </div>
        <div className="inline-flex items-center gap-1.5 self-start sm:self-center px-3 py-1.5 rounded-[12px] bg-[#F1EEFB] text-[#5B3FD1] text-xs font-medium tabular-nums shrink-0">
          <span>
            {language === 'th'
              ? `มีลิงก์แล้ว ${linkedAssignmentCount} / ${assignments.length} งาน`
              : `${linkedAssignmentCount} / ${assignments.length} linked`}
          </span>
        </div>
      </div>

      {assignments.length === 0 ? (
        <div className="py-8 text-center text-xs text-[#6E6788] rounded-[16px] border border-[#EEEAF8] bg-[#FAF9FE]">
          {language === 'th' ? 'ยังไม่มีรายการงานในระบบ' : 'No assignments available yet.'}
        </div>
      ) : (
        <div className="space-y-2.5">
          {assignments.map((asm) => {
            const rawLink = assignmentSubmitLinks[asm.id] || '';
            const trimmedLink = rawLink.trim();
            const hasLink = trimmedLink.length > 0;
            const isValidUrl = isSafeHttpUrl(trimmedLink);
            const copyId = `asm-${asm.id}`;
            const isCopied = copiedKey === copyId;

            return (
              <div
                key={asm.id}
                className="p-3.5 rounded-[16px] border border-[#EEEAF8] bg-[#FCFBFF] flex flex-col lg:flex-row lg:items-center gap-3"
              >
                <div className="lg:w-[28%] min-w-0 flex items-center justify-between lg:justify-start gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#2F2A3E] truncate">{asm.title}</p>
                    <p className="text-[11px] text-[#6E6788] truncate">
                      {asm.subject}{asm.dueDate ? ` · กำหนดส่ง ${asm.dueDate}` : ''}
                    </p>
                  </div>
                  <span
                    className={`lg:hidden px-2.5 py-1 rounded-[10px] text-[11px] font-medium whitespace-nowrap shrink-0 ${
                      hasLink
                        ? 'bg-[#DFF7EE] text-[#1F7A5C]'
                        : 'bg-[#F4F2FA] text-[#6E6788]'
                    }`}
                  >
                    {hasLink
                      ? (language === 'th' ? 'มีลิงก์' : 'Linked')
                      : (language === 'th' ? 'ยังไม่ใส่ลิงก์' : 'No link')}
                  </span>
                </div>

                <div className="flex-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <input
                    type="url"
                    value={rawLink}
                    onChange={(e) => handleUpdateAssignmentLink(asm.id, e.target.value)}
                    placeholder={
                      language === 'th'
                        ? 'วางลิงก์ส่งงาน (Google Form / Classroom)...'
                        : 'Paste submission link (Google Form / Classroom)...'
                    }
                    className="flex-1 text-xs px-3.5 py-2.5 bg-white rounded-[14px] border border-[#EEEAF8] focus:border-[#A793F5] outline-hidden text-[#2F2A3E] placeholder:text-[#A29BB3] transition-colors"
                  />

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`hidden lg:inline-flex items-center px-2.5 py-1.5 rounded-[10px] text-[11px] font-medium whitespace-nowrap ${
                        hasLink
                          ? 'bg-[#DFF7EE] text-[#1F7A5C]'
                          : 'bg-[#F4F2FA] text-[#6E6788]'
                      }`}
                    >
                      {hasLink
                        ? (language === 'th' ? 'มีลิงก์' : 'Linked')
                        : (language === 'th' ? 'ยังไม่ใส่ลิงก์' : 'No link')}
                    </span>

                    <button
                      type="button"
                      disabled={!hasLink}
                      onClick={() => handleCopyText(copyId, trimmedLink)}
                      className={`px-3 py-2 rounded-[14px] text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors shadow-none ${
                        hasLink
                          ? 'bg-[#F1EEFB] hover:bg-[#E7E1F8] text-[#5B3FD1] cursor-pointer'
                          : 'bg-[#F4F2FA] text-[#A29BB3] cursor-not-allowed'
                      }`}
                    >
                      {isCopied ? (
                        <>
                          <Check size={14} strokeWidth={1.6} />
                          <span>{language === 'th' ? 'คัดลอกแล้ว' : 'Copied'}</span>
                        </>
                      ) : (
                        <>
                          <Copy size={14} strokeWidth={1.6} />
                          <span>{language === 'th' ? 'คัดลอก' : 'Copy'}</span>
                        </>
                      )}
                    </button>

                    {isValidUrl ? (
                      <a
                        href={trimmedLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-2 rounded-[14px] text-xs font-medium bg-[#A793F5] hover:bg-[#957FEF] text-white inline-flex items-center justify-center gap-1.5 transition-colors shadow-none whitespace-nowrap"
                      >
                        <ExternalLink size={14} strokeWidth={1.6} />
                        <span>{language === 'th' ? 'เปิดลิงก์' : 'Open'}</span>
                      </a>
                    ) : (
                      <button
                        type="button"
                        disabled
                        className="px-3 py-2 rounded-[14px] text-xs font-medium bg-[#F4F2FA] text-[#A29BB3] inline-flex items-center justify-center gap-1.5 cursor-not-allowed shadow-none whitespace-nowrap"
                      >
                        <ExternalLink size={14} strokeWidth={1.6} />
                        <span>{language === 'th' ? 'เปิดลิงก์' : 'Open'}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>

    {/* 2) Student Portal Link & 3) Teacher Link (JVNext) — Balanced 2-Column Bento Row */}
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* 2) Student Portal Link Card */}
      <section className="bg-white rounded-[20px] border border-[#EEEAF8] shadow-none p-5 sm:p-6 flex flex-col justify-between gap-4">
        <div className="space-y-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-[14px] bg-[#DFF7EE] text-[#1F7A5C] flex items-center justify-center shrink-0">
              <GraduationCap size={20} strokeWidth={1.6} />
            </div>
            <div>
              <h3 className="text-[16px] font-semibold text-[#2F2A3E]">
                {language === 'th' ? 'ลิงก์สำหรับนักเรียน' : 'Student Portal Link'}
              </h3>
              <p className="text-xs text-[#6E6788] mt-0.5">
                {language === 'th'
                  ? 'ลิงก์หน้าเช็กสถานะงานสำหรับส่งให้นักเรียนเข้าตรวจสอบงานของตนเอง'
                  : 'Portal link for students to check their own assignment submission status.'}
              </p>
            </div>
          </div>

          <div className="px-3.5 py-2.5 rounded-[14px] bg-[#FAF9FE] border border-[#EEEAF8] text-xs text-[#2F2A3E] font-mono truncate" title={studentPortalUrl}>
            {studentPortalUrl}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleCopyText('student-portal', studentPortalUrl)}
            className="flex-1 sm:flex-none px-4 py-2.5 rounded-[14px] text-xs font-medium bg-[#A793F5] hover:bg-[#957FEF] text-white inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-none"
          >
            {copiedKey === 'student-portal' ? (
              <>
                <Check size={15} strokeWidth={1.6} />
                <span>{language === 'th' ? 'คัดลอกลิงก์แล้ว' : 'Link Copied'}</span>
              </>
            ) : (
              <>
                <Copy size={15} strokeWidth={1.6} />
                <span>{language === 'th' ? 'คัดลอกลิงก์' : 'Copy Link'}</span>
              </>
            )}
          </button>

          {onOpenStudentQrModal && (
            <button
              type="button"
              onClick={onOpenStudentQrModal}
              className="flex-1 sm:flex-none px-4 py-2.5 rounded-[14px] text-xs font-medium bg-[#F1EEFB] hover:bg-[#E7E1F8] text-[#5B3FD1] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-none"
            >
              <QrCode size={15} strokeWidth={1.6} />
              <span>{language === 'th' ? 'เปิด QR Code' : 'Open QR'}</span>
            </button>
          )}
        </div>
      </section>

      {/* 3) Teacher Link Card (JVNext) */}
      <section className="bg-white rounded-[20px] border border-[#EEEAF8] shadow-none p-5 sm:p-6 flex flex-col justify-between gap-4">
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-[14px] bg-[#FFE6F0] text-[#C2307A] flex items-center justify-center shrink-0">
                <Shield size={20} strokeWidth={1.6} />
              </div>
              <div>
                <h3 className="text-[16px] font-semibold text-[#2F2A3E]">
                  {language === 'th' ? 'ลิงก์ครู' : 'Teacher Link'}
                </h3>
                <p className="text-xs text-[#6E6788] mt-0.5">
                  {language === 'th'
                    ? 'ระบบ JVNext สำหรับครูผู้สอน (เฉพาะครู นักเรียนไม่เห็น)'
                    : 'JVNext system shortcut for teachers only.'}
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-[10px] bg-[#F1EEFB] text-[#5B3FD1] text-[11px] font-medium shrink-0">
              JVNext
            </span>
          </div>

          <div className="px-3.5 py-2.5 rounded-[14px] bg-[#FAF9FE] border border-[#EEEAF8] text-xs text-[#2F2A3E] font-mono truncate" title={resolvedJvNextUrl}>
            {resolvedJvNextUrl || (language === 'th' ? 'ยังไม่ได้ตั้งค่าลิงก์ JVNext' : 'JVNext URL not configured')}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isJvNextSafe ? (
            <a
              href={resolvedJvNextUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 sm:flex-none px-4 py-2.5 rounded-[14px] text-xs font-medium bg-[#A793F5] hover:bg-[#957FEF] text-white inline-flex items-center justify-center gap-1.5 transition-colors shadow-none"
            >
              <ExternalLink size={15} strokeWidth={1.6} />
              <span>{language === 'th' ? 'เปิด JVNext' : 'Open JVNext'}</span>
            </a>
          ) : (
            <button
              type="button"
              disabled
              className="flex-1 sm:flex-none px-4 py-2.5 rounded-[14px] text-xs font-medium bg-[#F4F2FA] text-[#A29BB3] inline-flex items-center justify-center gap-1.5 cursor-not-allowed shadow-none"
            >
              <ExternalLink size={15} strokeWidth={1.6} />
              <span>{language === 'th' ? 'เปิด JVNext' : 'Open JVNext'}</span>
            </button>
          )}

          <button
            type="button"
            disabled={!resolvedJvNextUrl}
            onClick={() => handleCopyText('teacher-jvnext', resolvedJvNextUrl)}
            className={`flex-1 sm:flex-none px-4 py-2.5 rounded-[14px] text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors shadow-none ${
              resolvedJvNextUrl
                ? 'bg-[#F1EEFB] hover:bg-[#E7E1F8] text-[#5B3FD1] cursor-pointer'
                : 'bg-[#F4F2FA] text-[#A29BB3] cursor-not-allowed'
            }`}
          >
            {copiedKey === 'teacher-jvnext' ? (
              <>
                <Check size={15} strokeWidth={1.6} />
                <span>{language === 'th' ? 'คัดลอกแล้ว' : 'Copied'}</span>
              </>
            ) : (
              <>
                <Copy size={15} strokeWidth={1.6} />
                <span>{language === 'th' ? 'คัดลอกลิงก์' : 'Copy Link'}</span>
              </>
            )}
          </button>
        </div>
      </section>
    </div>

    {/* 4) Data Status Card */}
    <section className="bg-white rounded-[20px] border border-[#EEEAF8] shadow-none p-5 sm:p-6 space-y-4">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-[14px] bg-[#F1EEFB] text-[#5B3FD1] flex items-center justify-center shrink-0">
          <Database size={20} strokeWidth={1.6} />
        </div>
        <div>
          <h3 className="text-[16px] font-semibold text-[#2F2A3E]">
            {language === 'th' ? 'สถานะข้อมูล' : 'Data Status'}
          </h3>
          <p className="text-xs text-[#6E6788] mt-0.5">
            {language === 'th'
              ? 'สรุปข้อมูลนักเรียนและห้องเรียนที่โหลดอยู่ในระบบขณะนี้'
              : 'Summary of currently loaded students, classrooms, and latest sync time.'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-4 rounded-[16px] bg-[#FAF8FF] border border-[#EEEAF8] flex items-center gap-3">
          <div className="w-9 h-9 rounded-[12px] bg-[#EFE9FF] text-[#5B3FD1] flex items-center justify-center shrink-0">
            <Clock size={18} strokeWidth={1.6} />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] text-[#6E6788]">
              {language === 'th' ? 'เวลาซิงค์ล่าสุด' : 'Last Synced'}
            </p>
            <p className="text-sm font-semibold text-[#2F2A3E] truncate tabular-nums mt-0.5">
              {lastSyncedTime || (language === 'th' ? 'ยังไม่เคยซิงค์' : 'Not synced yet')}
            </p>
          </div>
        </div>

        <div className="p-4 rounded-[16px] bg-[#F4FCF8] border border-[#E0F3EB] flex items-center gap-3">
          <div className="w-9 h-9 rounded-[12px] bg-[#DFF7EE] text-[#1F7A5C] flex items-center justify-center shrink-0">
            <Users size={18} strokeWidth={1.6} />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] text-[#6E6788]">
              {language === 'th' ? 'จำนวนนักเรียนที่โหลดมา' : 'Loaded Students'}
            </p>
            <p className="text-lg font-semibold text-[#2F2A3E] tabular-nums leading-tight mt-0.5">
              {activeStudents.length}{' '}
              <span className="text-xs font-normal text-[#6E6788]">
                {language === 'th' ? 'คน' : 'students'}
              </span>
            </p>
          </div>
        </div>

        <div className="p-4 rounded-[16px] bg-[#FFF7FA] border border-[#F8E4EE] flex items-center gap-3">
          <div className="w-9 h-9 rounded-[12px] bg-[#FFE6F0] text-[#C2307A] flex items-center justify-center shrink-0">
            <Layers size={18} strokeWidth={1.6} />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] text-[#6E6788]">
              {language === 'th' ? 'จำนวนห้องเรียน' : 'Classrooms'}
            </p>
            <p className="text-lg font-semibold text-[#2F2A3E] tabular-nums leading-tight mt-0.5">
              {classroomCount}{' '}
              <span className="text-xs font-normal text-[#6E6788]">
                {language === 'th' ? 'ห้อง' : 'rooms'}
              </span>
            </p>
          </div>
        </div>
      </div>
    </section>
    </div>
  );
}
