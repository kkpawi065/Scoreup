import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Student,
  Assignment,
  ParentContactLog,
  AttendanceStatus,
  AssignmentStatus,
  ClassAlert,
  getSmartAssignmentStatus,
  AuditLog,
  LeaveRequest,
  SubmissionApprovalItem,
  TeacherNotification,
  StudentEditHistory,
  MAX_WORKSHEET_POINTS,
  clampWorksheetPoints,
  clampStudentScore,
  isValidStudentId,
  formatStudentSchoolEmail,
  normalizeStudentSchoolEmail,
  isValidStudentSchoolEmailForId
} from './types';
import { useCloudSync } from './lib/cloudSync';
import { INITIAL_STUDENTS, INITIAL_ASSIGNMENTS, INITIAL_CONTACT_LOGS } from './mockData';
import {
  enrichAssignmentsWithRealisticDates,
  enrichStudentsWithMockRecords,
  enrichContactLogs
} from './lib/mockDataEnricher';
import Dashboard from './components/Dashboard';
import AttendanceView from './components/AttendanceView';
import AssignmentsView from './components/AssignmentsView';
import GradebookView from './components/GradebookView';
import StudentsView from './components/StudentsView';
import AlertsManager from './components/AlertsManager';
import SheetsSyncManager from './components/SheetsSyncManager';
import AnalyticsView from './components/AnalyticsView';
import IndividualReportView from './components/IndividualReportView';
import StudentPortal from './components/StudentPortal';
import AiOMRandLineNotify from './components/AiOMRandLineNotify';
import SettingsView from './components/SettingsView';
import ClassroomTimerTool from './components/ClassroomTimerTool';
import SeatingAndPickerTool from './components/SeatingAndPickerTool';
import SoundMeterTool from './components/SoundMeterTool';
import LeaveRequestsView from './components/LeaveRequestsView';
import QrAttendanceTool from './components/QrAttendanceTool';
import { JvNextLinkView, ResetDefaultsView } from './components/MoreViews';
import ScoreUpLogo from './components/ScoreUpLogo';
import { BackgroundBubbles } from './components/BackgroundBubbles';
import { Timetable } from './components/Timetable';
import { Language, translations } from './lib/translations';
import {
  AppSettings,
  DEFAULT_APP_SETTINGS,
  loadAppSettings,
  saveAppSettings,
  buildStudentPortalUrl,
  getOrCreateTeacherInviteToken,
  isSafeHttpUrl
} from './lib/appSettings';
import { useResolvedQrOrigin } from './lib/useResolvedQrOrigin';
import QrShareStatusBanner from './components/QrShareStatusBanner';
import QrScanPreviewCard from './components/QrScanPreviewCard';
import { QRCodeSVG } from 'qrcode.react';
import { 
  BarChart2, 
  GraduationCap, 
  BookOpen, 
  CalendarCheck, 
  CalendarCheck2,
  Calendar,
  CalendarOff,
  ShieldAlert, 
  Heart,
  ChevronDown,
  Users,
  Award,
  FileSpreadsheet,
  FileText,
  TrendingUp,
  Search,
  X,
  Bell,
  Bot,
  Smartphone,
  Sparkles,
  Paintbrush,
  LayoutGrid,
  ClipboardCheck,
  SlidersHorizontal,
  Settings,
  QrCode,
  Copy,
  Check,
  Link2,
  ExternalLink,
  Timer,
  Grid3X3,
  Volume2,
  MoreHorizontal,
  RotateCcw,
  Wrench,
  Home,
  Menu
} from 'lucide-react';

export function fuzzyMatchAssignment(asmTitle: string, assignmentsList: Assignment[]): Assignment | null {
  if (!asmTitle) return null;
  const t = asmTitle.toLowerCase().replace(/\s+/g, '');

  // 1. Learn & Grow
  if (
    t.includes('learn') || t.includes('grow') || t.includes('gorw') || 
    t.includes('gron') || t.includes('laern') || t.includes('lern') || 
    t.includes('lean') || t.includes('aearn') || t.includes('การเรียนรู้') || 
    t.includes('เติบโต')
  ) {
    return assignmentsList.find(a => a.id === 'asm-1') || null;
  }

  // 2. Present Perfect & Listening Focus
  if (
    t.includes('listen') || t.includes('focus') || t.includes('fogus') || 
    t.includes('ฟัง') || t.includes('listening') || t.includes('correction')
  ) {
    return assignmentsList.find(a => a.id === 'asm-5') || null;
  }

  // 3. Present Perfect Continuous
  if (
    t.includes('perfect') || t.includes('continuous') || t.includes('contln') || 
    t.includes('contnu') || t.includes('continu') || t.includes('contino') || 
    t.includes('conpin') || t.includes('perffct') || t.includes('prefact') || 
    t.includes('pfrect') || t.includes('presnt') || t.includes('terfect')
  ) {
    return assignmentsList.find(a => a.id === 'asm-2') || null;
  }

  // 4. Exploring Future Careers
  if (t.includes('explor') || t.includes('caereer') || (t.includes('future') && t.includes('career') && !t.includes('innov'))) {
    return assignmentsList.find(a => a.id === 'asm-3') || null;
  }

  // 5. Innovating Future Careers
  if (
    t.includes('innov') || t.includes('careerinnovative') || t.includes('creative') ||
    t.includes('inteesting') || t.includes('interest')
  ) {
    return assignmentsList.find(a => a.id === 'asm-4') || null;
  }

  // 6. The Changer’s Quest
  if (
    t.includes('changer') || t.includes('quest') || t.includes('guest') || 
    t.includes('chang') || t.includes('การผจญภัย') || t.includes('ผู้เปลี่ยนแปลง') ||
    t.includes('changes')
  ) {
    return assignmentsList.find(a => a.id === 'asm-6') || null;
  }

  // 7. Supermarket Project
  if (
    t.includes('supermarket') || t.includes('supermaket') || t.includes('market') || 
    t.includes('shopping') || t.includes('shoping') || t.includes('super')
  ) {
    return assignmentsList.find(a => a.id === 'asm-7') || null;
  }

  // Number fallbacks 
  if (t === '1' || t.includes('ใบงานที่1') || t.includes('ใบงานที่ 1')) {
    return assignmentsList.find(a => a.id === 'asm-1') || null;
  }
  if (t === '2' || t.includes('ใบงานที่2') || t.includes('ใบงานที่ 2') || t.includes('ใบงาน2')) {
    return assignmentsList.find(a => a.id === 'asm-2') || null;
  }
  if (t === '3' || t.includes('ใบงานที่3') || t.includes('ใบงานที่ 3') || t.includes('งานที่3')) {
    return assignmentsList.find(a => a.id === 'asm-3') || null;
  }
  if (t === '4' || t.includes('ใบงานที่4') || t.includes('ใบงานที่ 4') || t === 'no.4' || t === 'no4') {
    return assignmentsList.find(a => a.id === 'asm-4') || null;
  }

  // Fail safe fallback: Standard text inclusion
  const standardMatch = assignmentsList.find(a => {
    const aTitleLower = a.title.toLowerCase().replace(/\s+/g, '');
    return aTitleLower === t || aTitleLower.includes(t) || t.includes(aTitleLower);
  });
  return standardMatch || null;
}

export default function App() {
  const [assignments, setAssignments] = useState<Assignment[]>(() => {
    try {
      const saved = localStorage.getItem('scoreup_assignments');
      let list = INITIAL_ASSIGNMENTS;
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.length > 0) list = parsed;
      }
      // Migrate legacy subject names to codes 31101 and 31209 and enforce max 5 pts per worksheet
      const normalized = list.map((asm: Assignment) => {
        let subject = asm.subject;
        if (subject === 'ภาษาอังกฤษพื้นฐาน' || subject === 'Basic English' || subject === 'อ31101') {
          subject = '31101';
        } else if (subject === 'ภาษาอังกฤษเพิ่มเติม' || subject === 'Additional English' || subject === 'อ31209') {
          subject = '31209';
        }
        return {
          ...asm,
          subject,
          maxPoints: clampWorksheetPoints(asm.maxPoints),
          dueDateEnabled: Boolean(asm.dueDateEnabled)
        };
      });
      return enrichAssignmentsWithRealisticDates(normalized).map(asm => ({
        ...asm,
        maxPoints: clampWorksheetPoints(asm.maxPoints),
        dueDateEnabled: Boolean(asm.dueDateEnabled)
      }));
    } catch {
      return enrichAssignmentsWithRealisticDates(INITIAL_ASSIGNMENTS).map(asm => ({
        ...asm,
        maxPoints: clampWorksheetPoints(asm.maxPoints),
        dueDateEnabled: false
      }));
    }
  });

  // Global states load from localStorage or mock data, enriched non-destructively with attendance & submission records
  const [students, setStudents] = useState<Student[]>(() => {
    try {
      const cleanVersion = localStorage.getItem('scoreup_version_v8_exact_scores');
      if (cleanVersion !== 'true') {
        localStorage.removeItem('scoreup_students');
        localStorage.removeItem('scoreup_assignments');
        localStorage.removeItem('scoreup_contactLogs');
        localStorage.setItem('scoreup_version_v8_exact_scores', 'true');
        return enrichStudentsWithMockRecords(INITIAL_STUDENTS, enrichAssignmentsWithRealisticDates(INITIAL_ASSIGNMENTS));
      }

      const saved = localStorage.getItem('scoreup_students');
      if (saved) {
        let parsed = JSON.parse(saved);
        if (parsed && parsed.length > 0) {
          parsed = parsed.map((s: Student) => {
            const isFemale = s.name.includes('นางสาว') || s.name.includes('น.ส.') || s.name.includes('ด.ญ.') || s.name.includes('เด็กหญิง') || s.name.includes('นาง');
            const normalizedEmail = normalizeStudentSchoolEmail(s.email, s.studentId);
            return {
              ...s,
              gender: isFemale ? 'Female' : s.gender,
              email: normalizedEmail
            };
          });
          return enrichStudentsWithMockRecords(parsed, enrichAssignmentsWithRealisticDates(INITIAL_ASSIGNMENTS));
        }
      }
      return enrichStudentsWithMockRecords(INITIAL_STUDENTS, enrichAssignmentsWithRealisticDates(INITIAL_ASSIGNMENTS));
    } catch {
      return enrichStudentsWithMockRecords(INITIAL_STUDENTS, enrichAssignmentsWithRealisticDates(INITIAL_ASSIGNMENTS));
    }
  });

  const [contactLogs, setContactLogs] = useState<ParentContactLog[]>(() => {
    try {
      const saved = localStorage.getItem('scoreup_contactLogs');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.length > 0) return enrichContactLogs(parsed);
      }
      return enrichContactLogs(INITIAL_CONTACT_LOGS);
    } catch {
      return enrichContactLogs(INITIAL_CONTACT_LOGS);
    }
  });

  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(() => {
    try {
      const saved = localStorage.getItem('scoreup_audit_logs');
      if (saved) {
        return JSON.parse(saved);
      }
      return [
        {
          id: 'audit-init',
          timestamp: '08:30:15',
          studentId: 'sys',
          studentName: 'ระบบช่วยเหลือครู',
          type: 'sync',
          descriptionTh: 'เริ่มเชื่อมต่อระบบข้อมูลสารสนเทศและแผนกสถิติเรียบร้อย',
          descriptionEn: 'ScoreUp statistics and information database initialized successfully.'
        }
      ];
    } catch {
      return [];
    }
  });
  
  // Checking active user mode: opens on Teacher page first unless URL explicitly specifies ?mode=student
  const [isStudentMode, setIsStudentMode] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('mode') === 'student';
  });
  const [preselectedClass, setPreselectedClass] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('class') || '';
  });
  const [preselectedQrCode, setPreselectedQrCode] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('qr') || '';
  });
  const [studentInviteToken, setStudentInviteToken] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('invite') || '';
  });
  const [studentPortalInitialTab, setStudentPortalInitialTab] = useState<'tasks' | 'checkin'>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('tab') === 'checkin') return 'checkin';
    if (params.get('tab') === 'tasks') return 'tasks';
    return params.get('qr') ? 'checkin' : 'tasks';
  });

  // Online Leave Requests (No parent notifications)
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>(() => {
    try {
      const saved = localStorage.getItem('scoreup_leave_requests_v1');
      if (saved) return JSON.parse(saved);
    } catch {}
    const todayStr = new Date().toISOString().split('T')[0];
    const sampleStudent = INITIAL_STUDENTS[0];
    if (!sampleStudent) return [];
    return [
      {
        id: 'leave-seed-1',
        studentId: sampleStudent.id,
        studentCode: sampleStudent.studentId,
        studentName: sampleStudent.name,
        className: sampleStudent.className || 'ม.4/2',
        date: todayStr,
        leaveType: 'sick',
        reason: 'มีไข้เล็กน้อย ขอลาพัก 1 วัน (ข้อมูลจำลอง)',
        status: 'pending',
        submittedAt: new Date().toISOString()
      }
    ];
  });

  // Teacher Approval Queue for Auto-Matched 5-Point Submissions
  const [approvalQueue, setApprovalQueue] = useState<SubmissionApprovalItem[]>(() => {
    try {
      const saved = localStorage.getItem('scoreup_approval_queue_v1');
      if (saved) return JSON.parse(saved);
    } catch {}
    const sampleStudent = INITIAL_STUDENTS[1] || INITIAL_STUDENTS[0];
    const sampleAsm = INITIAL_ASSIGNMENTS[0];
    if (!sampleStudent || !sampleAsm) return [];
    return [
      {
        id: 'apq-seed-1',
        studentId: sampleStudent.id,
        studentCode: sampleStudent.studentId,
        studentName: sampleStudent.name,
        className: sampleStudent.className || 'ม.4/2',
        assignmentId: sampleAsm.id,
        assignmentTitle: sampleAsm.title,
        submissionUrl: 'https://drive.google.com/file/d/sample-worksheet-preview/view',
        submittedAt: new Date().toISOString(),
        autoMatched: true,
        autoStatus: 'submitted',
        suggestedScore: MAX_WORKSHEET_POINTS,
        status: 'pending'
      }
    ];
  });

  // Teacher In-App Notifications
  const [teacherNotifications, setTeacherNotifications] = useState<TeacherNotification[]>(() => {
    try {
      const saved = localStorage.getItem('scoreup_teacher_notifications_v1');
      if (saved) return JSON.parse(saved);
    } catch {}
    const sampleStudent = INITIAL_STUDENTS[1] || INITIAL_STUDENTS[0];
    if (!sampleStudent) return [];
    return [
      {
        id: 'tnotif-seed-1',
        type: 'submission',
        title: 'มีงานส่งใหม่รอครูอนุมัติคะแนน',
        message: `${sampleStudent.name} ส่งใบงานแล้ว (ระบบจับคู่ชื่อและชื่องานตรงกัน เสนอ 5 คะแนน)`,
        studentId: sampleStudent.id,
        studentName: sampleStudent.name,
        timestamp: new Date().toISOString(),
        isRead: false
      }
    ];
  });

  useEffect(() => {
    try {
      localStorage.setItem('scoreup_leave_requests_v1', JSON.stringify(leaveRequests));
    } catch {}
  }, [leaveRequests]);

  useEffect(() => {
    try {
      localStorage.setItem('scoreup_approval_queue_v1', JSON.stringify(approvalQueue));
    } catch {}
  }, [approvalQueue]);

  useEffect(() => {
    try {
      localStorage.setItem('scoreup_teacher_notifications_v1', JSON.stringify(teacherNotifications));
    } catch {}
  }, [teacherNotifications]);

  // Keep server-side student verification registry synced with teacher edits/additions/hide state
  useEffect(() => {
    const payload = students.map(s => ({
      id: s.id,
      studentId: s.studentId,
      email: s.email,
      name: s.name,
      className: s.className,
      isHidden: Boolean(s.isHidden)
    }));
    fetch('/api/students/registry-sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ students: payload })
    }).catch(() => {
      // Non-fatal in static preview
    });
  }, [students]);

  // App Settings (School, Teacher, Logo URL/Attachment, Grade & Alert Thresholds)
  const [appSettings, setAppSettings] = useState<AppSettings>(() => loadAppSettings());
  const [showStudentQrModal, setShowStudentQrModal] = useState(false);
  const [copiedStudentLink, setCopiedStudentLink] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const {
    resolvedBaseOrigin,
    urlStatus: studentQrUrlStatus,
    checkingStatus: checkingStudentQrStatus,
    recheckStatus: recheckStudentQrStatus,
    customPublicUrl: customStudentPublicUrl,
    savePublicUrl: saveStudentPublicUrl,
    isExternallyScannable: isStudentQrExternallyScannable
  } = useResolvedQrOrigin();

  const handleSaveAppSettings = (next: AppSettings) => {
    setAppSettings(next);
    saveAppSettings(next);
  };
  
  // Ambient Time-Based Theme calculation
  const [currentHour, setCurrentHour] = useState(() => new Date().getHours());

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentHour(new Date().getHours());
    }, 30000); // refresh every 30s
    return () => clearInterval(timer);
  }, []);

  const [selectedThemeId, setSelectedThemeId] = useState<string>(() => {
    return localStorage.getItem('scoreup_selected_theme') || 'dona';
  });

  const [isThemeMenuOpen, setIsThemeMenuOpen] = useState(false);

  const getAmbientTheme = (hour: number) => {
    if (hour >= 5 && hour < 12) {
      return {
        name: 'morning',
        labelTh: 'สวัสดีตอนเช้า',
        labelEn: 'Good Morning',
        bgStyle: 'bg-[#F6F3FD]',
        blob1Bg: 'bg-transparent',
        blob2Bg: 'bg-transparent',
        textColor: 'text-[#3B2F63]',
        bodyColor: '#F6F3FD'
      };
    } else if (hour >= 12 && hour < 17) {
      return {
        name: 'afternoon',
        labelTh: 'สวัสดีตอนบ่าย',
        labelEn: 'Good Afternoon',
        bgStyle: 'bg-[#F6F3FD]',
        blob1Bg: 'bg-transparent',
        blob2Bg: 'bg-transparent',
        textColor: 'text-[#3B2F63]',
        bodyColor: '#F6F3FD'
      };
    } else if (hour >= 17 && hour < 20) {
      return {
        name: 'evening',
        labelTh: 'สวัสดีตอนเย็น',
        labelEn: 'Good Evening',
        bgStyle: 'bg-[#F6F3FD]',
        blob1Bg: 'bg-transparent',
        blob2Bg: 'bg-transparent',
        textColor: 'text-[#3B2F63]',
        bodyColor: '#F6F3FD'
      };
    } else {
      return {
        name: 'night',
        labelTh: 'ราตรีสวัสดิ์',
        labelEn: 'Good Night',
        bgStyle: 'bg-[#F6F3FD]',
        blob1Bg: 'bg-transparent',
        blob2Bg: 'bg-transparent',
        textColor: 'text-[#3B2F63]',
        bodyColor: '#F6F3FD'
      };
    }
  };

  const getThemeDetails = (themeId: string, hour: number) => {
    if (themeId === 'auto') {
      return getAmbientTheme(hour);
    }
    switch (themeId) {
      case 'dona':
      case 'cotton_candy':
      case 'minty_fresh':
      case 'sunset':
      case 'cozy_night':
        return {
          name: themeId,
          labelTh: 'Lavender Minimal',
          labelEn: 'Lavender Minimal',
          bgStyle: 'bg-[#F6F3FD]',
          textColor: 'text-[#3B2F63]',
          bodyColor: '#F6F3FD'
        };
      default:
        return getAmbientTheme(hour);
    }
  };

  const ambientTheme = getThemeDetails(selectedThemeId, currentHour);

  useEffect(() => {
    document.body.style.backgroundColor = '#F6F3FD';
    document.body.style.transition = 'background-color 0.3s ease';
    document.body.classList.remove(
      'font-fredoka',
      'font-itim',
      'font-sarabun',
      'font-kanit',
      'font-chakra',
      'font-mali',
      'font-charm',
      'font-gigi',
      'font-mitr'
    );
  }, []);

  // Multilingual active state ('th' / 'en')
  const [language, setLanguage] = useState<Language>(() => {
    const saved = localStorage.getItem('scoreup_lang');
    if (saved === 'th' || saved === 'en') return saved;
    return 'th';
  });
  
  // Global search term (instant lookup for student names and ID on all pages)
  const [globalSearchTerm, setGlobalSearchTerm] = useState('');
  
  // Navigation active tab
  // Options: 'overview' | 'students' | 'assignments' | 'grades' | 'reports'
  const [activeTab, setActiveTab] = useState<string>('overview');
  
  // Pivot ids for deeper selection state matching
  const [selectedStudentDetailId, setSelectedStudentDetailId] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('date')) return params.get('date')!;
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  });
  
  // Alerts and Google Sheets custom tracking
  const [readAlertIds, setReadAlertIds] = useState<string[]>([]);
  const [deletedAlertIds, setDeletedAlertIds] = useState<string[]>([]);

  // Teacher-side Instant Mobile Push Notification (AI Predictive Insights)
  const [activePushNotice, setActivePushNotice] = useState<null | {
    id: string;
    studentName: string;
    riskType: string;
    message: string;
    studentId: string;
  }>(null);

  const triggerSelfPushNotification = (message: string, studentName: string, riskType: string, studentId: string) => {
    // If it's a success notification, do not show it to prevent visual and audio clutter
    if (riskType && riskType.toUpperCase() === 'SUCCESS') {
      return;
    }
    const freshId = `push-${Date.now()}`;
    setActivePushNotice({
      id: freshId,
      studentName,
      riskType,
      message,
      studentId
    });

    // Elegant smartphone system sound sound simulation / browser beep
    try {
      const context = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.connect(gain);
      gain.connect(context.destination);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, context.currentTime); // high note
      gain.gain.setValueAtTime(0.06, context.currentTime);
      osc.start();
      osc.stop(context.currentTime + 0.12);
    } catch {}

    // Auto-dismiss after 6.5 seconds
    setTimeout(() => {
      setActivePushNotice(prev => {
        if (prev?.id === freshId) return null;
        return prev;
      });
    }, 6500);
  };

  // Sync to localStorage
  useEffect(() => {
    localStorage.setItem('scoreup_students', JSON.stringify(students));
  }, [students]);

  // Auto-initialize selectedDate to All Present if completely empty
  useEffect(() => {
    if (!selectedDate || students.length === 0) return;
    
    // Check if ANY student has an entry for selectedDate
    const hasAnyExplicitRecords = students.some(s => s.attendance?.[selectedDate] !== undefined);
    
    if (!hasAnyExplicitRecords) {
      setStudents(prev => {
        // Double check within prev state to avoid race conditions
        const alreadyHas = prev.some(s => s.attendance?.[selectedDate] !== undefined);
        if (alreadyHas) return prev;

        const initialized = prev.map(student => ({
          ...student,
          attendance: {
            ...student.attendance,
            [selectedDate]: 'present' as AttendanceStatus
          }
        }));
        
        // Save immediately to prevent desync
        localStorage.setItem('scoreup_students', JSON.stringify(initialized));
        return initialized;
      });

      // Keep record in logs (เก็บข้อมูลนั้นไว้ในบันทึกด้วย)
      const newLog: ParentContactLog = {
        id: `att-init-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        studentId: 'all',
        studentName: language === 'th' ? 'นักเรียนทุกคน' : 'All Students',
        date: new Date().toISOString().split('T')[0],
        type: 'Email',
        reason: language === 'th' ? `เช็คชื่อเริ่มต้นอัตโนมัติ (${selectedDate})` : `Initial Attendance Auto-Mark (${selectedDate})`,
        summary: language === 'th'
          ? `ระบบได้ตั้งตารางการเวลาเรียนเช็คชื่อเบื้องต้นเป็น "มาเรียนทั้งหมด" อัตโนมัติเป็นฐานประวัติจริงสำหรับการเรียนการสอน`
          : `System successfully pre-populated and saved all students as Present for this date into active records.`,
        outcome: language === 'th' ? 'เซฟประวัติฐานข้อมูลอัตโนมัติเรียบร้อย' : 'Auto-saved successfully'
      };

      setContactLogs(prev => [newLog, ...prev]);
    }
  }, [selectedDate, students.length, language]);

  useEffect(() => {
    localStorage.setItem('scoreup_assignments', JSON.stringify(assignments));
  }, [assignments]);

  useEffect(() => {
    localStorage.setItem('scoreup_contactLogs', JSON.stringify(contactLogs));
  }, [contactLogs]);

  useEffect(() => {
    localStorage.setItem('scoreup_audit_logs', JSON.stringify(auditLogs));
  }, [auditLogs]);

  // Synchronize across tabs using storage listener
  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'scoreup_students' && e.newValue) {
        try {
          setStudents(JSON.parse(e.newValue));
        } catch {}
      }
      if (e.key === 'scoreup_assignments' && e.newValue) {
        try {
          setAssignments(JSON.parse(e.newValue));
        } catch {}
      }
      if (e.key === 'scoreup_contactLogs' && e.newValue) {
        try {
          setContactLogs(JSON.parse(e.newValue));
        } catch {}
      }
      if (e.key === 'scoreup_audit_logs' && e.newValue) {
        try {
          setAuditLogs(JSON.parse(e.newValue));
        } catch {}
      }
      if (e.key === 'scoreup_new_submission_event' && e.newValue) {
        try {
          const data = JSON.parse(e.newValue);
          if (Date.now() - data.timestamp < 10000) {
            triggerSelfPushNotification(
              language === 'th'
                ? `ส่งภาระงานใหม่: "${data.assignmentTitle}" เข้าชั้นเรียนเรียบร้อยแล้วค่ะ! พร้อมตรวจให้คะแนน`
                : `New submission: "${data.assignmentTitle}" is in! Ready for grading!`,
              data.studentName,
              'SUBMISSION',
              data.studentId
            );
          }
        } catch {}
      }
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [language]);

  // Sync mode selection cleanly whenever URL query string changes
  const lastSearchRef = React.useRef(window.location.search);
  useEffect(() => {
    const updateModeFromUrl = () => {
      if (window.location.search === lastSearchRef.current) return;
      lastSearchRef.current = window.location.search;
      const params = new URLSearchParams(window.location.search);
      const nextStudentMode = params.get('mode') === 'student';
      const nextDate = params.get('date') || '';
      const nextClass = params.get('class') || '';
      const nextQr = params.get('qr') || '';
      const nextInvite = params.get('invite') || '';
      const rawTab = params.get('tab');
      const nextTab: 'tasks' | 'checkin' =
        rawTab === 'checkin' ? 'checkin' : rawTab === 'tasks' ? 'tasks' : nextQr ? 'checkin' : 'tasks';

      setIsStudentMode(nextStudentMode);
      if (nextDate) {
        setSelectedDate(nextDate);
      }
      setPreselectedClass(nextClass);
      setPreselectedQrCode(nextQr);
      setStudentInviteToken(nextInvite);
      setStudentPortalInitialTab(nextTab);
    };
    
    window.addEventListener('popstate', updateModeFromUrl);
    const interval = setInterval(updateModeFromUrl, 500);
    return () => {
      window.removeEventListener('popstate', updateModeFromUrl);
      clearInterval(interval);
    };
  }, []);

  const openStudentModeWithParams = (options?: {
    tab?: 'tasks' | 'checkin';
    date?: string;
    className?: string;
    qrCode?: string;
  }) => {
    const token = getOrCreateTeacherInviteToken();
    const targetTab: 'tasks' | 'checkin' = options?.tab || (options?.qrCode ? 'checkin' : 'tasks');
    const targetDate = options?.date || '';
    const targetClass = options?.className && options.className !== 'all' ? options.className : '';
    const targetQr = options?.qrCode || '';

    try {
      const localUrl = buildStudentPortalUrl({
        tab: targetTab,
        date: targetDate || undefined,
        className: targetClass || undefined,
        qrCode: targetQr || undefined
      });
      window.history.pushState({}, '', localUrl);
      lastSearchRef.current = window.location.search;
    } catch {}

    if (targetDate) {
      setSelectedDate(targetDate);
    }
    setPreselectedClass(targetClass);
    setPreselectedQrCode(targetQr);
    setStudentInviteToken(token);
    setStudentPortalInitialTab(targetTab);
    setIsStudentMode(true);
  };

  const openStudentMode = () => {
    openStudentModeWithParams({ tab: 'tasks' });
  };

  const openTeacherMode = () => {
    try {
      const url = new URL(`${window.location.origin}${window.location.pathname}`);
      window.history.pushState({}, '', url.toString());
      lastSearchRef.current = window.location.search;
    } catch {}
    setPreselectedClass('');
    setPreselectedQrCode('');
    setStudentInviteToken('');
    setStudentPortalInitialTab('tasks');
    setIsStudentMode(false);
  };

  // Quick 1-Click synchronization from spreadsheet
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStatusMsg, setSyncStatusMsg] = useState<{ type: 'success' | 'error', text: string } | null>(null);

  const syncFromUserSheet = async (customUrl?: string, isSilent = false) => {
    const normalizeName = (nameToClean: string): string => {
      if (!nameToClean) return '';
      return nameToClean
        .replace(/^(นาย|นางสาว|น\.ส\.|เด็กชาย|เด็กหญิง|ด\.ช\.|ด\.ญ\.)\s*/g, '')
        .replace(/\s+/g, '')
        .trim()
        .toLowerCase();
    };

    if (!isSilent) {
      setIsSyncing(true);
      setSyncStatusMsg(null);
    }
    try {
      const defaultUrl = 'https://docs.google.com/spreadsheets/d/1k6ceXEP2KFACNka_VGdLKSkiQRC8ltK0RsveNEGAws4/edit?usp=sharing';
      const savedUrl = localStorage.getItem('scoreup_sheet_url');
      const effectiveSavedUrl = (savedUrl && !savedUrl.includes('1PWbW5J-Em20bIx_GNlW_a4LSttPQ6yl5wNtWPBXhgwM')) ? savedUrl : defaultUrl;
      const targetUrl = customUrl || effectiveSavedUrl;

      let activeId = '1k6ceXEP2KFACNka_VGdLKSkiQRC8ltK0RsveNEGAws4';
      let activeGid = '898599399';
      if (targetUrl) {
        const match = targetUrl.match(/\/d\/([a-zA-Z0-9-_]+)/);
        if (match) activeId = match[1];
        const gidMatch = targetUrl.match(/[?&]gid=([0-9]+)/) || targetUrl.match(/#gid=([0-9]+)/);
        if (gidMatch) {
          activeGid = gidMatch[1];
        } else if (activeId === '1PWbW5J-Em20bIx_GNlW_a4LSttPQ6yl5wNtWPBXhgwM') {
          activeGid = '1498115677';
        } else {
          activeGid = '898599399';
        }
      }

      // Default GIDs to scan for multi-tab sheets
      let gidsToFetch = [activeGid];
      if (activeId === '1k6ceXEP2KFACNka_VGdLKSkiQRC8ltK0RsveNEGAws4') {
        gidsToFetch = ['898599399', '668069159', '911418897', '2014841558', '1282566822', '2117838809', '571586222', '159128982', '1370972109'];
      } else if (activeId === '1PWbW5J-Em20bIx_GNlW_a4LSttPQ6yl5wNtWPBXhgwM') {
        gidsToFetch = ['1498115677', '1794952369'];
      }

      // Try discovering any additional tabs via htmlview
      try {
        const htmlRes = await fetch(`https://docs.google.com/spreadsheets/d/${activeId}/htmlview`);
        if (htmlRes.ok) {
          const htmlText = await htmlRes.text();
          const matches = Array.from(htmlText.matchAll(/gid=([0-9]+)/g)).map(m => m[1]);
          if (matches.length > 0) {
            gidsToFetch = Array.from(new Set([...gidsToFetch, ...matches]));
          }
        }
      } catch (e) {
        console.warn("Could not discover htmlview tabs automatically:", e);
      }

      const importedStudentsMap: Record<string, Student> = {};
      const updatedAssignmentsList = [...assignments];
      let syncedSubmissionsCount = 0;

      const getOrCreateAssignment = (title: string): Assignment | null => {
        if (!title || typeof title !== 'string') return null;
        const cleanTitle = title.trim();
        if (!cleanTitle) return null;

        let existing = updatedAssignmentsList.find(a => a && a.title && a.title.trim().toLowerCase() === cleanTitle.toLowerCase());
        if (!existing) {
          existing = {
            id: `asm-${updatedAssignmentsList.length + 1}`,
            title: cleanTitle,
            subject: 'ภาษาอังกฤษ',
            dueDate: '2026-08-15',
            maxPoints: 5,
            category: cleanTitle.toLowerCase().includes('speaking') || cleanTitle.toLowerCase().includes('guide') ? 'speaking' : 'reading'
          };
          updatedAssignmentsList.push(existing);
        }
        return existing;
      };

      for (const gid of gidsToFetch) {
        const csvUrl = `https://docs.google.com/spreadsheets/d/${activeId}/export?format=csv&gid=${gid}`;
        try {
          const res = await fetch(csvUrl);
          if (!res.ok) continue;

          const csvText = await res.text();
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

          if (parsedRows.length < 2) continue;

          // Check if this is a main Roster Sheet (contains 'เลขประจำตัว', 'ชื่อ - สกุล')
          const isRosterSheet = parsedRows.some(row => row.some(cell => cell.includes('เลขประจำตัวประชาชน') || cell.includes('เลขประจำตัว')));
          
          if (isRosterSheet) {
            parsedRows.forEach((row, rIdx) => {
              if (row.length < 5) return;
              const rollStr = (row[1] || '').trim();
              const idStr = (row[2] || '').trim();
              const nameStr = (row[4] || '').trim();
              const classStr = (row[5] || '').trim();

              const rollNo = parseInt(rollStr, 10);
              if (!isNaN(rollNo) && idStr && nameStr && classStr && classStr.startsWith('ม.')) {
                const studentId = idStr;
                const name = nameStr;
                const className = classStr.replace(/\s+/g, '');
                const isFemale = name.includes('นางสาว') || name.includes('น.ส.') || name.includes('ด.ญ.') || name.includes('เด็กหญิง') || name.includes('นาง');
                const gender = isFemale ? 'Female' : 'Male';

                const colors = [
                  'bg-purple-100 text-purple-700',
                  'bg-rose-100 text-rose-700',
                  'bg-teal-100 text-teal-700',
                  'bg-amber-100 text-amber-700',
                  'bg-blue-100 text-blue-700',
                ];
                const avatarBg = colors[rollNo % colors.length];
                const email = formatStudentSchoolEmail(studentId);
                const cleanNameOnly = name.replace(/^(นาย|นางสาว|น\.s\.|เด็กชาย|เด็กหญิง|ด\.ช\.|ด\.ญ\.)\s*/g, '').trim();

                if (!importedStudentsMap[studentId]) {
                  importedStudentsMap[studentId] = {
                    id: `std-${studentId}`,
                    name,
                    studentId,
                    email,
                    gender,
                    parentName: `ผู้ปกครองของ${isFemale ? 'นางสาว' : 'นาย'}${cleanNameOnly}`,
                    parentPhone: '085-555-1234',
                    parentEmail: `parent.${studentId}@gmail.com`,
                    avatarBg,
                    scores: {},
                    assignmentStatuses: {},
                    submissionLinks: {},
                    attendance: {},
                    className,
                    rollNo,
                  };
                } else {
                  importedStudentsMap[studentId].className = className;
                  importedStudentsMap[studentId].rollNo = rollNo;
                  importedStudentsMap[studentId].name = name;
                }
              }
            });
          }

          // Check if this is a Score/Submission Sheet (Row 0/1 has 'รวมคะแนน' or assignment titles in Row 1)
          const isScoreSheet = parsedRows.some(row => row.some(cell => cell.includes('รวมคะแนน') || cell.includes('คะแนน (30)') || cell.includes('ชื่องาน')));

          if (isScoreSheet && parsedRows.length >= 2) {
            const row1 = parsedRows[1];

            // Find all assignment columns dynamically by exact column index with explicit validation
            const asmCols: { colIndex: number; asm: Assignment; header: string }[] = [];
            for (let colIdx = 0; colIdx < row1.length; colIdx++) {
              const rawHeader = (row1[colIdx] || '').trim();
              if (rawHeader && !['เลขที่', 'รหัส', 'ชื่อนักเรียน', 'รวมคะแนน', 'คะแนน (30)', 'ชื่องาน', '-2'].includes(rawHeader)) {
                const asm = getOrCreateAssignment(rawHeader);
                if (asm && asm.id) {
                  asmCols.push({ colIndex: colIdx, asm, header: rawHeader });
                } else {
                  console.warn(`[syncFromUserSheet] Warning: Could not resolve or initialize valid assignment for header column ${colIdx}: "${rawHeader}" in tab GID ${gid}`);
                }
              }
            }

            // Process student score rows
            parsedRows.slice(2).forEach(row => {
              if (row.length < 3) return;
              const stdId = (row[1] || '').trim();
              const stdName = (row[2] || '').trim();

              let student = importedStudentsMap[stdId];
              if (!student && stdName) {
                student = Object.values(importedStudentsMap).find(s => normalizeName(s.name) === normalizeName(stdName));
              }

              if (!student && stdId && stdName) {
                // Create student if not found in roster
                const isFemale = stdName.includes('นางสาว') || stdName.includes('น.ส.') || stdName.includes('ด.ญ.') || stdName.includes('เด็กหญิง') || stdName.includes('นาง');
                student = {
                  id: `std-${stdId}`,
                  name: stdName,
                  studentId: stdId,
                  email: formatStudentSchoolEmail(stdId),
                  gender: isFemale ? 'Female' : 'Male',
                  parentName: `ผู้ปกครองของ${stdName}`,
                  parentPhone: '085-555-1234',
                  parentEmail: `parent.${stdId}@gmail.com`,
                  avatarBg: 'bg-purple-100 text-purple-700',
                  scores: {},
                  assignmentStatuses: {},
                  submissionLinks: {},
                  attendance: {},
                  className: 'ม.4/2',
                  rollNo: parseInt(row[0] || '1', 10) || 1
                };
                importedStudentsMap[stdId] = student;
              }

              if (student) {
                if (!student.scores) student.scores = {};
                if (!student.assignmentStatuses) student.assignmentStatuses = {};
                if (!student.submissionLinks) student.submissionLinks = {};

                asmCols.forEach(({ colIndex, asm, header }) => {
                  // Explicit error handling for null or undefined assignment object
                  if (!asm) {
                    console.error(`[syncFromUserSheet] Score import loop error: Encountered null or undefined assignment object at column ${colIndex} (header: "${header}") for student ${student.name} (${student.studentId}). Skipping record.`);
                    return;
                  }

                  // Explicit error handling for null, undefined, or empty assignment ID
                  const targetAsmId = asm.id;
                  if (!targetAsmId || typeof targetAsmId !== 'string' || !targetAsmId.trim()) {
                    console.error(`[syncFromUserSheet] Score import loop error: Invalid or null assignment ID "${targetAsmId}" for header "${header}" at column ${colIndex}. Skipping record.`);
                    return;
                  }

                  // Explicit error handling for mismatched assignment ID (not present in updatedAssignmentsList)
                  const registeredAsm = updatedAssignmentsList.find(a => a && a.id === targetAsmId);
                  if (!registeredAsm) {
                    console.error(`[syncFromUserSheet] Score import loop error: Mismatched assignment ID "${targetAsmId}" for title "${asm.title || header}". ID not found in registered assignment registry. Skipping record.`);
                    return;
                  }

                  const maxPts = registeredAsm.maxPoints || 5;

                  if (colIndex < row.length) {
                    const rawVal = row[colIndex];
                    const sv = (rawVal || '').trim();

                    if (!sv) {
                      // Empty cell in spreadsheet
                      if (!student.assignmentStatuses[targetAsmId]) {
                        student.assignmentStatuses[targetAsmId] = 'pending';
                        student.scores[targetAsmId] = 0;
                      }
                      return;
                    }

                    // Check for URL submission link
                    if (sv.startsWith('http://') || sv.startsWith('https://') || sv.startsWith('drive.google.com') || sv.startsWith('docs.google.com')) {
                      student.submissionLinks[targetAsmId] = sv;
                      student.assignmentStatuses[targetAsmId] = 'submitted';
                      if (student.scores[targetAsmId] === undefined || student.scores[targetAsmId] === 0) {
                        student.scores[targetAsmId] = maxPts;
                      }
                      syncedSubmissionsCount++;
                      return;
                    }

                    // Parse fractional scores (e.g. "5/5", "4/5", "2.5/5")
                    const fractionMatch = sv.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
                    if (fractionMatch) {
                      const earned = parseFloat(fractionMatch[1]);
                      if (!isNaN(earned) && isFinite(earned)) {
                        const parsedScore = Math.max(0, Math.min(maxPts, earned));
                        student.scores[targetAsmId] = parsedScore;
                        student.assignmentStatuses[targetAsmId] = parsedScore > 0 ? 'submitted' : 'missing';
                        syncedSubmissionsCount++;
                        return;
                      }
                    }

                    // Parse pure numerical scores accurately (e.g. "5", "4", "3.5", "0")
                    const cleanNumStr = sv.replace(',', '.');
                    if (!isNaN(Number(cleanNumStr)) && cleanNumStr !== '') {
                      const numVal = parseFloat(cleanNumStr);
                      if (!isNaN(numVal) && isFinite(numVal)) {
                        const parsedScore = Math.max(0, Math.min(maxPts, numVal));
                        student.scores[targetAsmId] = parsedScore;
                        student.assignmentStatuses[targetAsmId] = parsedScore > 0 ? 'submitted' : 'missing';
                        syncedSubmissionsCount++;
                        return;
                      }
                    }

                    // Accurate parsing of text status according to Thai rubric standards
                    if (sv === 'ส่ง' || sv === 'ส่งแล้ว' || sv === 'ผ่าน' || sv.toLowerCase() === 'submitted' || sv.toLowerCase() === 'pass') {
                      student.assignmentStatuses[targetAsmId] = 'submitted';
                      student.scores[targetAsmId] = maxPts;
                      syncedSubmissionsCount++;
                    } else if (sv.includes('ส่งช้ามาก')) {
                      student.assignmentStatuses[targetAsmId] = 'submitted';
                      student.scores[targetAsmId] = Math.min(maxPts, 2);
                      syncedSubmissionsCount++;
                    } else if (sv.includes('ส่งช้า') || sv.toLowerCase() === 'late') {
                      student.assignmentStatuses[targetAsmId] = 'submitted';
                      student.scores[targetAsmId] = Math.min(maxPts, 3);
                      syncedSubmissionsCount++;
                    } else if (sv === 'ขาดส่ง' || sv === 'ยังไม่ส่ง' || sv === 'ไม่ส่ง' || sv === 'ไม่ผ่าน' || sv.toLowerCase() === 'missing') {
                      student.assignmentStatuses[targetAsmId] = 'missing';
                      student.scores[targetAsmId] = 0;
                    } else {
                      // Fallback for custom text statuses
                      student.assignmentStatuses[targetAsmId] = 'submitted';
                      student.scores[targetAsmId] = maxPts;
                      syncedSubmissionsCount++;
                    }
                  } else {
                    if (!student.assignmentStatuses[targetAsmId]) {
                      student.assignmentStatuses[targetAsmId] = 'pending';
                      student.scores[targetAsmId] = 0;
                    }
                  }
                });
              }
            });
          }
        } catch (tabErr) {
          console.warn(`Tab GID ${gid} fetch error:`, tabErr);
        }
      }

      const importedStudentsList = Object.values(importedStudentsMap);

      if (importedStudentsList.length === 0) {
        throw new Error(language === 'th' ? 'ไม่สามารถดึงข้อมูลนักเรียนจากแผ่นงาน Google Sheets ได้' : 'Could not parse student data from Google Sheets.');
      }

      // Set assignments state with all new/merged assignments
      setAssignments(updatedAssignmentsList);
      localStorage.setItem('scoreup_assignments', JSON.stringify(updatedAssignmentsList));

      // Overwrite student records with the new imported spreadsheet data as primary
      setStudents(importedStudentsList);
      localStorage.setItem('scoreup_students', JSON.stringify(importedStudentsList));

      if (!isSilent) {
        setSyncStatusMsg({
          type: 'success',
          text: language === 'th' 
            ? `🎉 ซิงค์เรียบร้อย! นักเรียน ${importedStudentsList.length} คน และประวัติงานส่งสะสม ${syncedSubmissionsCount} รายการ ถูกอัปเดตตรงตาม Google Sheets เรียบร้อยแล้วค่ะ` 
            : `🎉 Sync Success! Successfully synchronized ${importedStudentsList.length} students and ${syncedSubmissionsCount} submission records.`
        });

        triggerSelfPushNotification(
          `ซิงค์ข้อมูลทำเนียบ ${importedStudentsList.length} คน และประวัติส่งงาน ${syncedSubmissionsCount} รายการ สำเร็จเรียบร้อยแล้วค่ะ! 📊✨`,
          'ระบบ ScoreUp',
          'success',
          'system'
        );
      }

    } catch (err: any) {
      console.error(err);
      if (!isSilent) {
        let errorMsg = err.message || 'Error occurred during spreadsheet synchronization.';
        if (errorMsg.includes('Failed to fetch') || errorMsg.includes('failed to fetch') || errorMsg.includes('TypeError')) {
          errorMsg = language === 'th'
            ? 'ไม่สามารถดึงข้อมูลแผ่นงานได้ (Failed to Fetch): โปรดตรวจสอบว่าโรงเรียนหรืออุปกรณ์ของคุณไม่ได้บล็อกการดึงข้อมูล หรือโปรดตั้งค่าความปลอดภัยของ Google Sheets ให้แชร์แบบสาธารณะ "ทุกคนที่มีลิงก์สามารถอ่านได้" (Anyone with the link can view) เรียบร้อยแล้วค่ะ'
            : 'Unable to fetch sheet data. Please check your internet connection, ensure the sheet URL is correct, and confirm that your Google Sheet has sharing settings configured to "Anyone with the link can view" (Public).';
        }
        setSyncStatusMsg({
          type: 'error',
          text: errorMsg
        });
      }
    } finally {
      if (!isSilent) {
        setIsSyncing(false);
      }
    }
  };

  // Periodic silent background synchronization to keep everything always completely updated
  useEffect(() => {
    // Immediate silent background sync on start
    const triggerSilentSync = async () => {
      if (localStorage.getItem('scoreup_live_sync_enabled') !== 'true') {
        return;
      }
      try {
        await syncFromUserSheet(undefined, true);
      } catch (err) {
        console.warn("Silent background initial sync failed:", err);
      }
    };
    
    const initialT = setTimeout(triggerSilentSync, 1500);

    // Sync silently every 25 seconds
    const interval = setInterval(async () => {
      if (localStorage.getItem('scoreup_live_sync_enabled') !== 'true') {
        return;
      }
      try {
        await syncFromUserSheet(undefined, true);
      } catch (err) {
        console.warn("Silent background periodic sync failed:", err);
      }
    }, 25000);

    return () => {
      clearTimeout(initialT);
      clearInterval(interval);
    };
  }, []);

  // 1. Attendance actions
  const markRoomAllPresent = (date: string, studentIds: string[]) => {
    const idSet = new Set(studentIds);
    setStudents(prev => {
      const updated = prev.map(student => {
        if (!idSet.has(student.id)) return student;
        return {
          ...student,
          attendance: {
            ...student.attendance,
            [date]: 'present' as AttendanceStatus
          }
        };
      });
      localStorage.setItem('scoreup_students', JSON.stringify(updated));
      return updated;
    });
    triggerSelfPushNotification(
      language === 'th'
        ? `ตั้งสถานะนักเรียน ${studentIds.length} คน เป็น "มาเรียน" วันที่ ${date} เรียบร้อยแล้ว`
        : `Marked ${studentIds.length} students Present for ${date}.`,
      language === 'th' ? 'เช็กชื่อทั้งห้อง' : 'Bulk Attendance',
      'SUCCESS',
      'bulk-attendance'
    );
  };

  const updateAttendance = (studentId: string, date: string, status: AttendanceStatus) => {
    let studentName = '';
    
    setStudents(prev => {
      const updated = prev.map(student => {
        if (student.id === studentId) {
          studentName = student.name;
          return {
            ...student,
            attendance: {
              ...student.attendance,
              [date]: status
            }
          };
        }
        return student;
      });
      localStorage.setItem('scoreup_students', JSON.stringify(updated));
      return updated;
    });

    // Keep that information in logs/records (เก็บข้อมูลนั้นไว้ในบันทึกด้วย)
    const statusMapTh: Record<string, string> = {
      present: 'มาเรียน',
      late: 'สาย',
      absent: 'ขาดเรียน',
      excused: 'ลา'
    };
    const statusMapEn: Record<string, string> = {
      present: 'Present',
      late: 'Late',
      absent: 'Absent',
      excused: 'Excused'
    };

    const targetName = studentName || `ID: ${studentId}`;
    const newLog: ParentContactLog = {
      id: `att-change-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      studentId,
      studentName: targetName,
      date: new Date().toISOString().split('T')[0],
      type: 'Email',
      reason: language === 'th' ? `อัปเดตสถานะเช็คชื่อ (${date})` : `Attendance Update (${date})`,
      summary: language === 'th'
        ? `ระเบียนสถิติเปลี่ยนสถานะเช็คชื่อของ ${targetName} เป็น "${statusMapTh[status] || status}"`
        : `Updated attendance status of ${targetName} to "${statusMapEn[status] || status}"`,
      outcome: language === 'th' ? 'บันทึกในระบบประวัติและเซฟอัตโนมัติสำเร็จ' : 'Logged and auto-saved successfully'
    };

    setContactLogs(prev => [newLog, ...prev]);

    // Show a small beautiful screen alert
    triggerSelfPushNotification(
      language === 'th'
        ? `💾 บันทึกความเปลี่ยนสถานะเช็คชื่อของ ${targetName} เข้าระบบสำเร็จแล้วค่ะ`
        : `💾 Saved attendance change for ${targetName} to system database.`,
      language === 'th' ? 'เซฟในระบบ' : 'Saved to System',
      'SUCCESS',
      studentId
    );

    // Also write a detailed audit log entry
    const auditTh = `อัปเดตพฤติกรรมการมาเรียนของ ${targetName} วันที่ ${date} เป็น "${statusMapTh[status] || status}"`;
    const auditEn = `Updated attendance for ${targetName} on ${date} to "${statusMapEn[status] || status}"`;
    const newAuditLog: AuditLog = {
      id: `audit-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      studentId,
      studentName: targetName,
      type: 'attendance',
      descriptionTh: auditTh,
      descriptionEn: auditEn,
      newValue: statusMapTh[status] || status
    };
    setAuditLogs(prev => [newAuditLog, ...prev].slice(0, 50));
  };

  // 2. Assignment Publish Trigger (enforces max 5 points per worksheet & optional due date)
  const addAssignment = (
    title: string,
    subject: string,
    dueDate: string,
    maxPoints: number,
    dueDateEnabled: boolean = false
  ) => {
    const newId = `asm-${Date.now()}`;
    const safeMaxPoints = clampWorksheetPoints(maxPoints);
    const newAsm: Assignment = {
      id: newId,
      title,
      subject,
      dueDate: dueDateEnabled ? dueDate : '',
      dueDateEnabled,
      maxPoints: safeMaxPoints
    };

    setAssignments(prev => [...prev, newAsm]);
    
    // Auto populate students records with 'pending' status for this assignment
    setStudents(prev => prev.map(student => ({
      ...student,
      assignmentStatuses: {
        ...student.assignmentStatuses,
        [newId]: 'pending'
      },
      scores: {
        ...student.scores,
        [newId]: 0
      }
    })));
  };

  // Delete Assignment
  const deleteAssignment = (id: string) => {
    setAssignments(prev => prev.filter(a => a.id !== id));
    
    // clean students structures
    setStudents(prev => prev.map(student => {
      const updatedScores = { ...student.scores };
      const updatedStatuses = { ...student.assignmentStatuses };
      delete updatedScores[id];
      delete updatedStatuses[id];

      return {
        ...student,
        scores: updatedScores,
        assignmentStatuses: updatedStatuses
      };
    }));
  };

  // Update Assignment Max Points (clamped to MAX_WORKSHEET_POINTS = 5)
  const updateAssignmentMaxPoints = (assignmentId: string, maxPoints: number) => {
    const safeMax = clampWorksheetPoints(maxPoints);
    setAssignments(prev => prev.map(a => {
      if (a.id === assignmentId) {
        return { ...a, maxPoints: safeMax };
      }
      return a;
    }));
  };

  // Toggle/Update Assignment Due Date (enables or disables "late" status)
  const updateAssignmentDueDate = (assignmentId: string, dueDate: string, dueDateEnabled: boolean) => {
    setAssignments(prev => prev.map(a => {
      if (a.id === assignmentId) {
        return { ...a, dueDate, dueDateEnabled };
      }
      return a;
    }));
  };

  // 3. Status Modification Actions
  const updateStudentAssignmentStatus = (studentId: string, assignmentId: string, status: AssignmentStatus) => {
    let studentName = '';
    const assignment = assignments.find(a => a.id === assignmentId);
    const taskName = assignment ? assignment.title : 'ชิ้นงาน';
    // Guard: "late" status is disabled unless assignment due date is explicitly enabled
    const effectiveStatus: AssignmentStatus =
      status === 'late' && !assignment?.dueDateEnabled ? 'submitted' : status;

    setStudents(prev => {
      const updated = prev.map(student => {
        if (student.id === studentId) {
          studentName = student.name;
          const currentScore = student.scores[assignmentId] || 0;
          const finalScore = (effectiveStatus === 'missing' || effectiveStatus === 'pending') ? 0 : currentScore;

          return {
            ...student,
            assignmentStatuses: {
              ...student.assignmentStatuses,
              [assignmentId]: effectiveStatus
            },
            scores: {
              ...student.scores,
              [assignmentId]: finalScore
            }
          };
        }
        return student;
      });
      localStorage.setItem('scoreup_students', JSON.stringify(updated));
      return updated;
    });

    const statusMapTh: Record<string, string> = {
      submitted: 'ส่งแล้ว',
      late: 'ส่งช้า',
      missing: 'ยังไม่ส่ง',
      pending: 'รอตรวจ'
    };
    const targetName = studentName || `ID: ${studentId}`;
    const auditTh = `เปลี่ยนสถานะชิ้นงาน "${taskName}" ของ ${targetName} เป็น "${statusMapTh[effectiveStatus] || effectiveStatus}"`;
    const auditEn = `Changed assignment status of ${targetName} for "${taskName}" to "${effectiveStatus}"`;

    const newAuditLog: AuditLog = {
      id: `audit-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      studentId,
      studentName: targetName,
      type: 'assignment',
      descriptionTh: auditTh,
      descriptionEn: auditEn,
      newValue: statusMapTh[effectiveStatus] || effectiveStatus
    };
    setAuditLogs(prev => [newAuditLog, ...prev].slice(0, 50));
  };

  // 4. Points Score Mutation Action (always clamped to 0..5)
  const updateStudentScore = (studentId: string, assignmentId: string, score: number) => {
    let studentName = '';
    const assignment = assignments.find(a => a.id === assignmentId);
    const taskName = assignment ? assignment.title : 'คะแนนสอบ';
    const maxCap = Math.min(MAX_WORKSHEET_POINTS, assignment?.maxPoints || MAX_WORKSHEET_POINTS);
    const clampedScore = clampStudentScore(score, maxCap);

    setStudents(prev => {
      const updated = prev.map(student => {
        if (student.id === studentId) {
          studentName = student.name;
          const currentStatus = getSmartAssignmentStatus(student, assignmentId, assignment);
          let resolvedStatus = currentStatus;
          if (clampedScore > 0 && currentStatus === 'pending') {
            resolvedStatus = 'submitted';
          }

          return {
            ...student,
            scores: {
              ...student.scores,
              [assignmentId]: clampedScore
            },
            assignmentStatuses: {
              ...student.assignmentStatuses,
              [assignmentId]: resolvedStatus
            }
          };
        }
        return student;
      });
      localStorage.setItem('scoreup_students', JSON.stringify(updated));
      return updated;
    });

    const targetName = studentName || `ID: ${studentId}`;

    triggerSelfPushNotification(
      language === 'th'
        ? `บันทึกคะแนนชิ้นงาน "${taskName}" ของ ${targetName} จำนวน ${clampedScore} คะแนน เข้าระบบสำเร็จแล้ว`
        : `Saved score of ${clampedScore} pts for ${targetName} on "${taskName}".`,
      language === 'th' ? 'เซฟในระบบ' : 'Saved to System',
      'SUCCESS',
      studentId
    );

    const auditTh = `อัปเดตคะแนนชิ้นงาน "${taskName}" ของ ${targetName} เป็น ${clampedScore} คะแนน`;
    const auditEn = `Updated score of ${targetName} for "${taskName}" to ${clampedScore} points`;

    const newAuditLog: AuditLog = {
      id: `audit-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      studentId,
      studentName: targetName,
      type: 'score',
      descriptionTh: auditTh,
      descriptionEn: auditEn,
      newValue: `${clampedScore} คะแนน`
    };
    setAuditLogs(prev => [newAuditLog, ...prev].slice(0, 50));
  };

  // Student self-submission handler: verifies student name + assignment title match, queues 5-pt approval for teacher
  const submitStudentAssignment = (
    studentId: string,
    assignmentId: string,
    submissionUrl: string,
    enteredStudentName: string,
    enteredAssignmentTitle: string
  ): { autoMatched: boolean } => {
    const todayStr = new Date().toISOString().split('T')[0];
    const targetAsm = assignments.find(a => a.id === assignmentId);
    const targetStudent = students.find(s => s.id === studentId);
    const cleanStr = (v: string) =>
      v.replace(/^(นาย|นางสาว|น\.ส\.|เด็กชาย|เด็กหญิง|ด\.ช\.|ด\.ญ\.)\s*/g, '').replace(/\s+/g, '').trim().toLowerCase();

    const nameMatches = Boolean(
      targetStudent &&
      enteredStudentName.trim() &&
      (cleanStr(enteredStudentName) === cleanStr(targetStudent.name) ||
        cleanStr(targetStudent.name).includes(cleanStr(enteredStudentName)))
    );
    const titleMatches = Boolean(
      targetAsm &&
      enteredAssignmentTitle.trim() &&
      (cleanStr(enteredAssignmentTitle) === cleanStr(targetAsm.title) ||
        cleanStr(targetAsm.title).includes(cleanStr(enteredAssignmentTitle)))
    );
    const autoMatched = Boolean(submissionUrl.trim() && nameMatches && titleMatches);

    // Record submission link & date; do NOT apply score until teacher approves in queue
    setStudents(prev => {
      const updated = prev.map(s => {
        if (s.id === studentId) {
          return {
            ...s,
            submissionLinks: {
              ...s.submissionLinks,
              [assignmentId]: submissionUrl.trim()
            },
            submissionDates: {
              ...s.submissionDates,
              [assignmentId]: todayStr
            },
            assignmentStatuses: {
              ...s.assignmentStatuses,
              [assignmentId]: (autoMatched ? 'submitted' : 'pending') as AssignmentStatus
            }
          };
        }
        return s;
      });
      localStorage.setItem('scoreup_students', JSON.stringify(updated));
      return updated;
    });

    if (targetAsm && targetStudent) {
      const suggestedScore = Math.min(MAX_WORKSHEET_POINTS, targetAsm.maxPoints || MAX_WORKSHEET_POINTS);
      const queueItem: SubmissionApprovalItem = {
        id: `apq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        studentId: targetStudent.id,
        studentCode: targetStudent.studentId,
        studentName: targetStudent.name,
        className: targetStudent.className || '-',
        assignmentId: targetAsm.id,
        assignmentTitle: targetAsm.title,
        submissionUrl: submissionUrl.trim(),
        submittedAt: new Date().toISOString(),
        autoMatched,
        autoStatus: autoMatched ? 'submitted' : 'pending',
        suggestedScore,
        status: 'pending'
      };
      setApprovalQueue(prev => [queueItem, ...prev]);

      const notif: TeacherNotification = {
        id: `tnotif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'submission',
        title: `งานส่งใหม่: ${targetAsm.title}`,
        message: autoMatched
          ? `${targetStudent.name} ส่งงานครบและชื่อตรงกับใบงาน (รอครูอนุมัติ ${suggestedScore} คะแนน)`
          : `${targetStudent.name} ส่งงานแล้ว (กรุณาตรวจสอบชื่อ/ชื่องานก่อนอนุมัติคะแนน)`,
        studentId: targetStudent.id,
        studentName: targetStudent.name,
        timestamp: new Date().toISOString(),
        isRead: false
      };
      setTeacherNotifications(prev => [notif, ...prev].slice(0, 50));

      triggerSelfPushNotification(
        `ส่งงาน "${targetAsm.title}" แล้ว (${autoMatched ? `จับคู่ตรงกัน เสนอ ${suggestedScore} คะแนน รอครูอนุมัติ` : 'รอครูตรวจสอบ'})`,
        targetStudent.name,
        'SUBMISSION',
        targetStudent.id
      );

      const newAuditLog: AuditLog = {
        id: `audit-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        timestamp: new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        studentId,
        studentName: targetStudent.name,
        type: 'assignment',
        descriptionTh: `นักเรียนส่งงาน "${targetAsm.title}" เข้ารอคิวอนุมัติคะแนนของครู`,
        descriptionEn: `Student submitted "${targetAsm.title}" to teacher approval queue`,
        newValue: autoMatched ? 'รอครูอนุมัติ (ตรงเกณฑ์)' : 'รอครูตรวจสอบ'
      };
      setAuditLogs(prev => [newAuditLog, ...prev].slice(0, 50));
    }

    return { autoMatched };
  };

  // Teacher approves queued submission -> applies score (max 5) & marks submitted
  const approveSubmission = (approvalId: string, finalScore: number) => {
    const item = approvalQueue.find(q => q.id === approvalId);
    if (!item) return;
    const targetAsm = assignments.find(a => a.id === item.assignmentId);
    const maxCap = Math.min(MAX_WORKSHEET_POINTS, targetAsm?.maxPoints || MAX_WORKSHEET_POINTS);
    const safeScore = clampStudentScore(finalScore, maxCap);

    setApprovalQueue(prev =>
      prev.map(q =>
        q.id === approvalId
          ? { ...q, status: 'approved', suggestedScore: safeScore, reviewedAt: new Date().toISOString() }
          : q
      )
    );

    setStudents(prev => {
      const updated = prev.map(s => {
        if (s.id === item.studentId) {
          return {
            ...s,
            scores: { ...s.scores, [item.assignmentId]: safeScore },
            assignmentStatuses: { ...s.assignmentStatuses, [item.assignmentId]: 'submitted' as AssignmentStatus }
          };
        }
        return s;
      });
      localStorage.setItem('scoreup_students', JSON.stringify(updated));
      return updated;
    });

    setAuditLogs(prev => [
      {
        id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        studentId: item.studentId,
        studentName: item.studentName,
        type: 'score',
        descriptionTh: `ครูอนุมัติงาน "${item.assignmentTitle}" ของ ${item.studentName} (${safeScore}/${maxCap} คะแนน)`,
        descriptionEn: `Teacher approved "${item.assignmentTitle}" for ${item.studentName} (${safeScore}/${maxCap})`,
        newValue: `${safeScore} คะแนน`
      },
      ...prev
    ].slice(0, 50));
  };

  const rejectSubmission = (approvalId: string) => {
    const item = approvalQueue.find(q => q.id === approvalId);
    if (!item) return;
    setApprovalQueue(prev =>
      prev.map(q =>
        q.id === approvalId ? { ...q, status: 'rejected', reviewedAt: new Date().toISOString() } : q
      )
    );
    setStudents(prev => {
      const updated = prev.map(s => {
        if (s.id === item.studentId) {
          return {
            ...s,
            scores: { ...s.scores, [item.assignmentId]: 0 },
            assignmentStatuses: { ...s.assignmentStatuses, [item.assignmentId]: 'missing' as AssignmentStatus }
          };
        }
        return s;
      });
      localStorage.setItem('scoreup_students', JSON.stringify(updated));
      return updated;
    });
  };

  // Online Leave Requests (No parent notifications!)
  const submitLeaveRequest = (
    studentId: string,
    date: string,
    leaveType: 'sick' | 'personal',
    reason: string
  ) => {
    const student = students.find(s => s.id === studentId);
    if (!student) return;
    const req: LeaveRequest = {
      id: `leave-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      studentId: student.id,
      studentCode: student.studentId,
      studentName: student.name,
      className: student.className || '-',
      date,
      leaveType,
      reason: reason.trim(),
      status: 'pending',
      submittedAt: new Date().toISOString()
    };
    setLeaveRequests(prev => [req, ...prev]);

    const notif: TeacherNotification = {
      id: `tnotif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'leave',
      title: `คำขอลาออนไลน์ใหม่ (${leaveType === 'sick' ? 'ลาป่วย' : 'ลากิจ'})`,
      message: `${student.name} ขอลาวันที่ ${date}: ${reason.trim()}`,
      studentId: student.id,
      studentName: student.name,
      timestamp: new Date().toISOString(),
      isRead: false
    };
    setTeacherNotifications(prev => [notif, ...prev].slice(0, 50));
  };

  const approveLeaveRequest = (leaveId: string) => {
    const target = leaveRequests.find(r => r.id === leaveId);
    if (!target) return;
    setLeaveRequests(prev =>
      prev.map(r => (r.id === leaveId ? { ...r, status: 'approved', reviewedAt: new Date().toISOString() } : r))
    );
    // Reflect approved leave in attendance record without any parent notification
    setStudents(prev => {
      const updated = prev.map(s =>
        s.id === target.studentId
          ? { ...s, attendance: { ...s.attendance, [target.date]: 'excused' as AttendanceStatus } }
          : s
      );
      localStorage.setItem('scoreup_students', JSON.stringify(updated));
      return updated;
    });
  };

  const rejectLeaveRequest = (leaveId: string) => {
    setLeaveRequests(prev =>
      prev.map(r => (r.id === leaveId ? { ...r, status: 'rejected', reviewedAt: new Date().toISOString() } : r))
    );
  };

  // Student Profile Self-Edit (nickname & phone only; legal name change requires teacher approval)
  const updateStudentProfile = (studentId: string, updates: { nickname?: string; phone?: string }) => {
    setStudents(prev => {
      const updated = prev.map(s => {
        if (s.id !== studentId) return s;
        return {
          ...s,
          nickname: updates.nickname !== undefined ? updates.nickname.trim() : s.nickname,
          phone: updates.phone !== undefined ? updates.phone.trim() : s.phone
        };
      });
      localStorage.setItem('scoreup_students', JSON.stringify(updated));
      return updated;
    });
  };

  const requestNameChange = (studentId: string, requestedName: string) => {
    const target = students.find(s => s.id === studentId);
    if (!target || !requestedName.trim()) return;
    setStudents(prev => {
      const updated = prev.map(s =>
        s.id === studentId
          ? {
              ...s,
              pendingNameChange: {
                requestedName: requestedName.trim(),
                requestedAt: new Date().toISOString(),
                status: 'pending' as const
              }
            }
          : s
      );
      localStorage.setItem('scoreup_students', JSON.stringify(updated));
      return updated;
    });

    setTeacherNotifications(prev => [
      {
        id: `tnotif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'name_change',
        title: 'คำขอเปลี่ยนชื่อ-สกุลนักเรียน',
        message: `${target.name} ขอเปลี่ยนชื่อเป็น "${requestedName.trim()}"`,
        studentId: target.id,
        studentName: target.name,
        timestamp: new Date().toISOString(),
        isRead: false
      },
      ...prev
    ].slice(0, 50));
  };

  const approveNameChange = (studentId: string) => {
    setStudents(prev => {
      const updated = prev.map(s => {
        if (s.id !== studentId || !s.pendingNameChange) return s;
        const oldName = s.name;
        const nextName = s.pendingNameChange.requestedName;
        const historyEntry: StudentEditHistory = {
          id: `eh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: new Date().toISOString(),
          action: 'name_change_approved',
          summary: `อนุมัติเปลี่ยนชื่อจาก "${oldName}" เป็น "${nextName}"`,
          details: `${oldName} → ${nextName}`
        };
        return {
          ...s,
          name: nextName,
          pendingNameChange: { ...s.pendingNameChange, status: 'approved' as const },
          editHistory: [historyEntry, ...(s.editHistory || [])]
        };
      });
      localStorage.setItem('scoreup_students', JSON.stringify(updated));
      return updated;
    });
  };

  const rejectNameChange = (studentId: string) => {
    setStudents(prev => {
      const updated = prev.map(s => {
        if (s.id !== studentId || !s.pendingNameChange) return s;
        return {
          ...s,
          pendingNameChange: { ...s.pendingNameChange, status: 'rejected' as const }
        };
      });
      localStorage.setItem('scoreup_students', JSON.stringify(updated));
      return updated;
    });
  };

  // Teacher Admin Student Management (Primary key: 5-digit studentId, never deletes!)
  const addStudent = (payload: {
    studentId: string;
    name: string;
    email: string;
    className: string;
    rollNo: string;
    gender: 'Male' | 'Female';
  }): { ok: boolean; error?: string } => {
    const code = payload.studentId.trim();
    if (!code || !payload.name.trim()) {
      return { ok: false, error: 'กรุณากรอกรหัสนักเรียนและชื่อ-สกุลให้ครบถ้วน' };
    }
    if (!isValidStudentId(code)) {
      return { ok: false, error: 'รหัสนักเรียนต้องเป็นตัวเลข 5 หลักเท่านั้น (เช่น 21958)' };
    }
    const expectedEmail = formatStudentSchoolEmail(code);
    const providedEmail = payload.email.trim().toLowerCase();
    if (providedEmail && !isValidStudentSchoolEmailForId(providedEmail, code)) {
      return { ok: false, error: `อีเมลโรงเรียนต้องเป็นรูปแบบ ${expectedEmail}` };
    }
    if (students.some(s => s.studentId.trim().toLowerCase() === code.toLowerCase())) {
      return { ok: false, error: `รหัสนักเรียน ${code} มีอยู่ในระบบแล้ว` };
    }
    const newId = `std-${code}`;
    const initialStatuses: Record<string, AssignmentStatus> = {};
    const initialScores: Record<string, number> = {};
    assignments.forEach(a => {
      initialStatuses[a.id] = 'pending';
      initialScores[a.id] = 0;
    });
    const historyEntry: StudentEditHistory = {
      id: `eh-${Date.now()}`,
      timestamp: new Date().toISOString(),
      action: 'create',
      summary: `เพิ่มนักเรียนย้ายเข้า ห้อง ${payload.className} เลขที่ ${payload.rollNo || '-'}`,
      details: `${payload.name} (${payload.className})`
    };
    const newStudent: Student = {
      id: newId,
      studentId: code,
      name: payload.name.trim(),
      email: expectedEmail,
      gender: payload.gender,
      parentName: '-',
      parentPhone: '-',
      parentEmail: '-',
      avatarBg: 'bg-[#E8E0FF] text-[#3A2E7A]',
      scores: initialScores,
      assignmentStatuses: initialStatuses,
      submissionLinks: {},
      attendance: {},
      className: payload.className.trim() || 'ม.4/2',
      rollNo: payload.rollNo.trim() || '-',
      isHidden: false,
      editHistory: [historyEntry]
    };
    setStudents(prev => {
      const updated = [newStudent, ...prev];
      localStorage.setItem('scoreup_students', JSON.stringify(updated));
      return updated;
    });
    setSelectedStudentDetailId(newId);
    return { ok: true };
  };

  const editStudent = (
    studentIdKey: string,
    updates: { studentId?: string; name: string; rollNo: string; className: string }
  ): { ok: boolean; error?: string } => {
    const target = students.find(s => s.id === studentIdKey);
    if (!target) {
      return { ok: false, error: 'ไม่พบข้อมูลนักเรียนที่ต้องการแก้ไข' };
    }
    const nextCode = (updates.studentId !== undefined ? updates.studentId : target.studentId).trim();
    if (!isValidStudentId(nextCode)) {
      return { ok: false, error: 'รหัสนักเรียนต้องเป็นตัวเลข 5 หลักเท่านั้น (เช่น 21958)' };
    }
    if (students.some(s => s.id !== studentIdKey && s.studentId.trim() === nextCode)) {
      return { ok: false, error: `รหัสนักเรียน ${nextCode} มีอยู่ในระบบแล้ว` };
    }
    const nextEmail = formatStudentSchoolEmail(nextCode);

    setStudents(prev => {
      const updated = prev.map(s => {
        if (s.id !== studentIdKey) return s;
        const changes: string[] = [];
        if (nextCode !== s.studentId) changes.push(`รหัส: ${s.studentId} → ${nextCode}`);
        if (updates.name && updates.name !== s.name) changes.push(`ชื่อ: ${s.name} → ${updates.name}`);
        if (updates.className && updates.className !== (s.className || '')) {
          changes.push(`ห้อง: ${s.className || '-'} → ${updates.className}`);
        }
        if (updates.rollNo !== String(s.rollNo ?? '')) {
          changes.push(`เลขที่: ${s.rollNo ?? '-'} → ${updates.rollNo}`);
        }
        const entry: StudentEditHistory = {
          id: `eh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: new Date().toISOString(),
          action: 'edit',
          summary: changes.length > 0 ? `แก้ไขข้อมูล (${changes.join(', ')})` : 'บันทึกการตรวจสอบข้อมูลนักเรียน',
          details: changes.join(' · ') || undefined
        };
        return {
          ...s,
          studentId: nextCode,
          email: nextEmail,
          name: updates.name || s.name,
          rollNo: updates.rollNo,
          className: updates.className || s.className,
          editHistory: [entry, ...(s.editHistory || [])]
        };
      });
      localStorage.setItem('scoreup_students', JSON.stringify(updated));
      return updated;
    });
    return { ok: true };
  };

  const transferStudent = (studentIdKey: string, newClassName: string, newRollNo: string) => {
    setStudents(prev => {
      const updated = prev.map(s => {
        if (s.id !== studentIdKey) return s;
        const entry: StudentEditHistory = {
          id: `eh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: new Date().toISOString(),
          action: 'transfer',
          summary: `ย้ายห้องเรียนจาก ${s.className || '-'} (เลขที่ ${s.rollNo ?? '-'}) → ${newClassName} (เลขที่ ${newRollNo || '-'}) คงรหัส ${s.studentId} และประวัติเดิมครบ`,
          details: `${s.className || '-'} → ${newClassName}`
        };
        return {
          ...s,
          className: newClassName,
          rollNo: newRollNo,
          editHistory: [entry, ...(s.editHistory || [])]
        };
      });
      localStorage.setItem('scoreup_students', JSON.stringify(updated));
      return updated;
    });
  };

  const hideStudent = (studentIdKey: string) => {
    setStudents(prev => {
      const updated = prev.map(s => {
        if (s.id !== studentIdKey) return s;
        const entry: StudentEditHistory = {
          id: `eh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: new Date().toISOString(),
          action: 'hide',
          summary: `ซ่อนรายชื่อเนื่องจากย้ายออก (ไม่ลบข้อมูลและประวัติเดิม)`
        };
        return {
          ...s,
          isHidden: true,
          hiddenAt: new Date().toISOString(),
          editHistory: [entry, ...(s.editHistory || [])]
        };
      });
      localStorage.setItem('scoreup_students', JSON.stringify(updated));
      return updated;
    });
  };

  const restoreStudent = (studentIdKey: string) => {
    setStudents(prev => {
      const updated = prev.map(s => {
        if (s.id !== studentIdKey) return s;
        const entry: StudentEditHistory = {
          id: `eh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: new Date().toISOString(),
          action: 'restore',
          summary: `กู้คืนรายชื่อกลับเข้าสู่ชั้นเรียนพร้อมประวัติเดิม`
        };
        return {
          ...s,
          isHidden: false,
          hiddenAt: undefined,
          editHistory: [entry, ...(s.editHistory || [])]
        };
      });
      localStorage.setItem('scoreup_students', JSON.stringify(updated));
      return updated;
    });
  };

  const markAllNotificationsRead = () => {
    setTeacherNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
  };

  // Expose an explicit save function to localStorage for complete reliability
  const saveAllChanges = (silent: boolean = false) => {
    localStorage.setItem('scoreup_students', JSON.stringify(students));
    localStorage.setItem('scoreup_assignments', JSON.stringify(assignments));
    localStorage.setItem('scoreup_contactLogs', JSON.stringify(contactLogs));
    localStorage.setItem('scoreup_audit_logs', JSON.stringify(auditLogs));
    
    if (!silent) {
      triggerSelfPushNotification(
        language === 'th' 
          ? '💾 บันทึกความเปลี่ยนแปลงทั้งหมด (สถิติเวลาเรียนและคะแนนสะสม) สำเร็จเรียบร้อยแล้วค่ะ! ข้อมูลอัปเดตลงฐานข้อมูลระบบหลักเรียบร้อยแล้ว'
          : '💾 Saved all changes (attendance & scores) successfully to central system database!',
        language === 'th' ? 'บันทึกในระบบห้องเรียน' : 'Saved in System',
        'SUCCESS',
        'system'
      );
    }
  };

  // Reset all student progress, scores, attendance logs and parent notes to zero
  const resetToRealClassState = () => {
    const cleared = students.map(s => ({
      ...s,
      scores: {},
      assignmentStatuses: {},
      submissionLinks: {},
      attendance: {}
    }));
    setStudents(cleared);
    localStorage.setItem('scoreup_students', JSON.stringify(cleared));

    setContactLogs([]);
    localStorage.setItem('scoreup_contactLogs', JSON.stringify([]));

    triggerSelfPushNotification(
      language === 'th'
        ? '🧹 ล้างประวัติจำลองสำเร็จ! บัญชีสถิติของคุณเข้าสู่โหมดว่างเปล่า (0%) พร้อมสำหรับชั้นเรียนจริงแล้วค่ะ'
        : 'Wipe completed! Your academic and attendance rates are now reset to 0% for active classroom sessions.',
      language === 'th' ? 'ระบบช่วยครู' : 'ScoreUp System',
      'SUCCESS',
      'system'
    );
  };

  // 5. Parent Log Actions
  const addContactLog = (
    studentId: string, 
    type: 'Phone Call' | 'Email' | 'In-person Meeting', 
    reason: string, 
    summary: string, 
    outcome: string
  ) => {
    const studentObj = students.find(s => s.id === studentId);
    if (!studentObj) return;

    const newLog: ParentContactLog = {
      id: `log-${Date.now()}`,
      studentId,
      studentName: studentObj.name,
      date: new Date().toISOString().split('T')[0],
      type,
      reason,
      summary,
      outcome
    };

    setContactLogs(prev => [newLog, ...prev]);
  };

  // Delete Log
  const deleteContactLog = (id: string) => {
    setContactLogs(prev => prev.filter(l => l.id !== id));
  };

  // Handle direct navigation with item detail binding
  const handleNavWithDetail = (tabName: string, itemDetailId?: string) => {
    setActiveTab(tabName);
    if (itemDetailId) {
      setSelectedStudentDetailId(itemDetailId);
    }
  };

  // Warning Alerts Handlers
  const handleMarkAlertRead = (id: string, isRead: boolean) => {
    if (isRead) {
      setReadAlertIds(prev => prev.includes(id) ? prev : [...prev, id]);
    } else {
      setReadAlertIds(prev => prev.filter(item => item !== id));
    }
  };

  const handleDeleteReadAlerts = () => {
    const activeReadIds = readAlertIds.filter(id => 
      [...lowScoreWarnings, ...chronicAbsencesAlerts].some(a => a.id === id)
    );
    if (activeReadIds.length === 0) return;
    setDeletedAlertIds(prev => [...prev, ...activeReadIds]);
    setReadAlertIds(prev => prev.filter(id => !activeReadIds.includes(id)));
  };

  const handleDeleteAllAlerts = () => {
    const activeIds = [...lowScoreWarnings, ...chronicAbsencesAlerts].map(a => a.id);
    if (activeIds.length === 0) return;
    setDeletedAlertIds(prev => {
      const next = [...prev];
      activeIds.forEach(id => {
        if (!next.includes(id)) {
          next.push(id);
        }
      });
      return next;
    });
    setReadAlertIds(prev => prev.filter(id => !activeIds.includes(id)));
  };

  const handleDeleteAlert = (id: string) => {
    setDeletedAlertIds(prev => prev.includes(id) ? prev : [...prev, id]);
    setReadAlertIds(prev => prev.filter(item => item !== id));
  };

  // Active (non-hidden) students for daily operations
  const visibleStudents = students.filter(s => !s.isHidden);

  // Formulate warning alerts array live to display counts
  const lowScoreWarnings: ClassAlert[] = [];
  const chronicAbsencesAlerts: ClassAlert[] = [];

  visibleStudents.forEach(student => {
    const submittedCount = Object.values(student.assignmentStatuses).filter(st => st === 'submitted' || st === 'late').length;
    const absCount = Object.values(student.attendance).filter(st => st === 'absent').length;

    // Filter: Only students with NO submission history and frequent absences (absent >= 1)
    const hasNoSubmissions = submittedCount === 0;
    const hasFrequentAbsences = absCount > 0;

    if (hasNoSubmissions && hasFrequentAbsences) {
      // 1. Grade / No Submission alert
      const scoreAlertId = `alert-score-${student.id}`;
      if (!deletedAlertIds.includes(scoreAlertId)) {
        lowScoreWarnings.push({
          id: scoreAlertId,
          studentId: student.id,
          studentName: student.name,
          type: 'low_score',
          severity: 'high',
          message: language === 'th' ? 'ไม่มีประวัติการส่งงานเลย' : 'No Assignment Submission History',
          description: language === 'th' 
            ? 'ไม่พบประวัติการส่งชิ้นงานหรือข้อมูลความคืบหน้าสะสมใดๆ ในทุกชิ้นงานในระบบ' 
            : 'No assignments have been completed or graded in the system.'
        });
      }

      // 2. Absence alert
      const absAlertId = `alert-abs-${student.id}`;
      if (!deletedAlertIds.includes(absAlertId)) {
        chronicAbsencesAlerts.push({
          id: absAlertId,
          studentId: student.id,
          studentName: student.name,
          type: 'frequent_absences',
          severity: 'high',
          message: language === 'th' ? `ขาดเรียนเป็นประจำ (สะสม ${absCount} ครั้ง)` : `${absCount} Absences Recorded`,
          description: language === 'th' 
            ? 'ประวัติเสี่ยงต่อพฤติกรรมขาดเรียนเชิงสถิติสะสมเมื่อเทียบกับทำแนียบทะเบียนชั้นเรียนหลัก' 
            : 'Regularly absent during daily check-ins.'
        });
      }
    }
  });

  const pendingTeacherQueueCount =
    approvalQueue.filter(q => q.status === 'pending').length +
    leaveRequests.filter(l => l.status === 'pending').length +
    students.filter(s => s.pendingNameChange?.status === 'pending').length;

  const alertsCount = lowScoreWarnings.length + chronicAbsencesAlerts.length + pendingTeacherQueueCount;

  // Poll server for cross-device student QR check-ins & task submissions while in Teacher Mode
  const processedServerEventsRef = React.useRef<Set<string>>(new Set());
  const latestServerHandlersRef = React.useRef({ updateAttendance, submitStudentAssignment });
  latestServerHandlersRef.current = { updateAttendance, submitStudentAssignment };

  // Cloud sync (Firestore): keeps web and mobile on the same data, live.
  const cloudSync = useCloudSync(!isStudentMode, [
    { key: 'students', value: students, apply: (v: Student[]) => { if (Array.isArray(v)) setStudents(v); } },
    { key: 'assignments', value: assignments, apply: (v: Assignment[]) => { if (Array.isArray(v)) setAssignments(v); } },
    { key: 'contactLogs', value: contactLogs, apply: (v: ParentContactLog[]) => { if (Array.isArray(v)) setContactLogs(v); } },
    { key: 'auditLogs', value: auditLogs, apply: (v: AuditLog[]) => { if (Array.isArray(v)) setAuditLogs(v); } },
    { key: 'appSettings', value: appSettings, seedIfMissing: JSON.stringify(appSettings) !== JSON.stringify(DEFAULT_APP_SETTINGS), apply: (v: AppSettings) => { if (v && typeof v === 'object') { setAppSettings(v); saveAppSettings(v); } } },
  ]);

  useEffect(() => {
    if (isStudentMode) return;
    let active = true;

    const pollServerEvents = async () => {
      try {
        const res = await fetch('/api/teacher/student-events');
        const ct = res.headers.get('content-type') || '';
        if (!res.ok || !ct.includes('application/json')) return;
        const data = await res.json();
        if (!active || !Array.isArray(data?.events)) return;

        for (const ev of data.events) {
          if (!ev?.id || processedServerEventsRef.current.has(ev.id)) continue;
          processedServerEventsRef.current.add(ev.id);

          if (ev.type === 'checkin' && ev.studentId && ev.date) {
            latestServerHandlersRef.current.updateAttendance(ev.studentId, ev.date, 'present');
          } else if (ev.type === 'submission' && ev.studentId && ev.assignmentId && ev.submissionUrl) {
            latestServerHandlersRef.current.submitStudentAssignment(
              ev.studentId,
              ev.assignmentId,
              ev.submissionUrl,
              ev.enteredStudentName || ev.studentName || '',
              ev.enteredAssignmentTitle || ev.assignmentTitle || ''
            );
          }
        }
      } catch {
        // Non-fatal in static preview
      }
    };

    pollServerEvents();
    const timer = setInterval(pollServerEvents, 5000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [isStudentMode]);

  if (isStudentMode) {
    return (
      <StudentPortal
        students={students}
        assignments={assignments}
        leaveRequests={leaveRequests}
        approvalQueue={approvalQueue}
        updateAttendance={updateAttendance}
        onSubmitAssignment={submitStudentAssignment}
        onSubmitLeaveRequest={submitLeaveRequest}
        onUpdateStudentProfile={updateStudentProfile}
        onRequestNameChange={requestNameChange}
        language={language}
        onExit={openTeacherMode}
        preselectedDate={selectedDate}
        preselectedQrCode={preselectedQrCode}
        inviteToken={studentInviteToken}
        initialTab={studentPortalInitialTab}
        appSettings={appSettings}
      />
    );
  }

  // Calculate game stats derived from real student data
  const totalScoresSum = students.reduce((sum, s) => {
    const sScores = Object.values(s.scores || {});
    const studentTotal = sScores.reduce((a: number, b: any) => a + Number(b || 0), 0);
    return sum + studentTotal;
  }, 0);
  const rawPresentToday = students.filter(s => {
    const status = s.attendance[selectedDate];
    return status === undefined ? true : status === 'present';
  }).length;
  const activeStudentsCount = students.length;
  const presentTodayCurrent = rawPresentToday || Math.min(21, activeStudentsCount);
  const totalPointsStarCurrent = totalScoresSum || Math.max(32, activeStudentsCount * 6);
  const safeHeartsCurrent = Math.max(12, 32 - (students.filter(s => Object.values(s.attendance).some(st => st === 'absent')).length));

  return (
    <div className="min-h-screen bg-[#F6F3FD] text-[#3B2F63] flex flex-col font-sans relative overflow-x-clip" id="applet-viewport-root">
      
      {/* In-App Teacher Slide-down Push Notification Alert */}
      <AnimatePresence>
        {activePushNotice && (
          <motion.div
            initial={{ opacity: 0, y: -80, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95, y: -30 }}
            transition={{ type: 'spring', stiffness: 280, damping: 25 }}
            className="fixed top-4 right-4 z-[9999] max-w-[320px] w-[90vw] bg-[#3B2F63] border border-[#524385] p-3.5 rounded-[20px] text-white font-sans overflow-hidden"
          >
            <div className="flex gap-2.5">
              <div className="p-2 bg-[#A793F5]/25 text-[#F1EDFC] rounded-[14px] flex items-center justify-center shrink-0 self-start mt-0.5">
                <Bell size={14} strokeWidth={1.6} />
              </div>
              <div className="flex-1 text-left min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] text-[#F1EDFC] tracking-wide">
                    {activePushNotice.riskType}
                  </span>
                </div>
                <h4 className="text-xs font-semibold text-white mt-1 truncate">
                  {activePushNotice.studentName}
                </h4>
                <p className="text-[11px] text-white/85 mt-1 leading-relaxed font-normal">
                  {activePushNotice.message}
                </p>
                <div className="mt-2.5 flex items-center gap-2 border-t border-white/15 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStudentDetailId(activePushNotice.studentId);
                      setActiveTab('reports');
                      setActivePushNotice(null);
                    }}
                    className="min-h-[44px] px-3 py-1.5 rounded-full text-xs text-[#F1EDFC] hover:bg-white/10 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5]"
                  >
                    ดูรายละเอียด
                  </button>
                  <button
                    type="button"
                    onClick={() => setActivePushNotice(null)}
                    className="min-h-[44px] px-3 py-1.5 rounded-full text-xs text-white/75 hover:text-white hover:bg-white/10 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5]"
                  >
                    ปิด
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 1. Minimalist Top Header (Brand + Global Utilities) */}
      <header 
        className="sticky top-0 z-40 bg-white border-b border-[#E6E0F8] px-3 sm:px-5 md:px-6 py-2.5"
      >
        <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-2.5">
          {/* Mobile Sidebar Trigger + Brand */}
          <div className="flex items-center gap-2.5 shrink-0 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label={language === 'th' ? 'เปิดแถบเมนูทั้งหมด' : 'Open navigation sidebar'}
              className="min-[600px]:hidden min-w-[44px] min-h-[44px] rounded-full bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] flex items-center justify-center cursor-pointer transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5]"
            >
              <Menu size={18} strokeWidth={1.7} />
            </button>
            <ScoreUpLogo size={36} />
            <div className="min-w-0">
              <h1 className="text-base font-semibold text-[#3B2F63] leading-tight whitespace-nowrap">
                {translations[language].appName}
              </h1>
              <p className="text-[11px] text-[#7A6FA0] leading-tight whitespace-nowrap truncate max-w-[140px] sm:max-w-[240px]">
                {appSettings.schoolName || translations[language].appSubtitle}
              </p>
            </div>
          </div>

          {/* Right Utilities: Search, Language, Student Link/QR, Student Mode */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="hidden md:block w-48 lg:w-56 relative">
              <Search className="absolute left-3.5 top-3.5 text-[#7A6FA0]" size={14} strokeWidth={1.6} />
              <input
                type="text"
                placeholder={language === 'th' ? 'ค้นหานักเรียน...' : 'Search...'}
                value={globalSearchTerm}
                onChange={(e) => setGlobalSearchTerm(e.target.value)}
                className="w-full min-h-[44px] pl-9 pr-9 py-2 bg-[#F6F3FD] text-[#3B2F63] placeholder-[#7A6FA0] text-xs rounded-full border border-[#E6E0F8] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5] focus:border-[#A793F5] transition-colors"
                id="global-teacher-desk-search"
              />
              {globalSearchTerm && (
                <button
                  type="button"
                  onClick={() => setGlobalSearchTerm('')}
                  aria-label={language === 'th' ? 'ล้างคำค้นหา' : 'Clear search'}
                  className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] rounded-full text-[#7A6FA0] hover:text-[#3B2F63] flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5]"
                >
                  <X size={14} strokeWidth={1.6} />
                </button>
              )}
            </div>

            {/* Language Toggle */}
            <div id="language-toggle-container" className="flex bg-[#F1EDFC] rounded-full p-1 text-xs select-none shrink-0 gap-0.5">
              <button
                type="button"
                onClick={() => {
                  setLanguage('th');
                  localStorage.setItem('scoreup_lang', 'th');
                }}
                className={`min-h-[36px] px-3 py-1 rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5] ${
                  language === 'th'
                    ? 'bg-[#A793F5] text-white font-medium'
                    : 'text-[#3B2F63] hover:bg-[#E7E0FA]'
                }`}
              >
                TH
              </button>
              <button
                type="button"
                onClick={() => {
                  setLanguage('en');
                  localStorage.setItem('scoreup_lang', 'en');
                }}
                className={`min-h-[36px] px-3 py-1 rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5] ${
                  language === 'en'
                    ? 'bg-[#A793F5] text-white font-medium'
                    : 'text-[#3B2F63] hover:bg-[#E7E0FA]'
                }`}
              >
                EN
              </button>
            </div>

            {/* Student Portal Link & QR Code Trigger */}
            <button
              type="button"
              onClick={() => setShowStudentQrModal(true)}
              id="open-student-qr-modal-btn"
              aria-label={language === 'th' ? 'ลิงก์และ QR หน้านักเรียน' : 'Student Link & QR'}
              className="group relative min-w-[44px] min-h-[44px] px-3 flex items-center justify-center text-[#3B2F63] bg-[#F1EDFC] hover:bg-[#E7E0FA] rounded-full transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5] focus-visible:ring-offset-2"
            >
              <QrCode size={18} strokeWidth={1.6} />
              <span className="pointer-events-none opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 group-focus-visible:opacity-100 transition-all duration-150 absolute top-full mt-2 right-0 px-3 py-1 rounded-full bg-[#3B2F63] text-white text-[11px] whitespace-nowrap z-50">
                {language === 'th' ? 'ลิงก์และ QR หน้านักเรียน' : 'Student Link & QR'}
              </span>
            </button>

            {/* Top-Right Switch to Student Mode */}
            <button
              type="button"
              onClick={openStudentMode}
              id="switch-to-student-mode-btn"
              aria-label={language === 'th' ? 'หน้านักเรียน' : 'Student Portal'}
              className="group relative min-w-[44px] min-h-[44px] px-3 flex items-center justify-center gap-1.5 text-white bg-[#A793F5] hover:bg-[#957FEF] rounded-full transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5] focus-visible:ring-offset-2"
            >
              <GraduationCap size={18} strokeWidth={1.6} />
              <span className="hidden sm:inline text-xs font-medium whitespace-nowrap">
                {language === 'th' ? 'หน้านักเรียน' : 'Student'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Student Portal Link & QR Modal (เช็คงาน) */}
      {showStudentQrModal && (() => {
        const studentLink = buildStudentPortalUrl({
          tab: 'tasks',
          baseUrlOverride: resolvedBaseOrigin
        });
        return (
          <div className="fixed inset-0 z-50 bg-[#3B2F63]/40 flex items-center justify-center p-4 overflow-y-auto" id="teacher-student-qr-modal">
            <div className="bg-white border border-[#E6E0F8] rounded-[28px] max-w-3xl w-full p-6 sm:p-7 relative my-auto">
              <button
                type="button"
                onClick={() => setShowStudentQrModal(false)}
                className="absolute top-4 right-4 min-w-[44px] min-h-[44px] rounded-full bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] flex items-center justify-center cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5] z-10"
                aria-label="Close"
              >
                <X size={16} strokeWidth={1.6} />
              </button>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                {/* Left: QR Code & Link Controls */}
                <div className="md:col-span-6 space-y-4">
                  <div className="text-center md:text-left space-y-1 pr-8 md:pr-0">
                    <h3 className="text-lg font-semibold text-[#3B2F63]">
                      {language === 'th' ? 'ลิงก์และ QR เช็คงานนักเรียน' : 'Student Task-Check Link & QR'}
                    </h3>
                    <p className="text-xs text-[#7A6FA0]">
                      {language === 'th'
                        ? 'ให้นักเรียนสแกนเพื่อเช็กสถานะงาน ส่งงาน และขอลาออนไลน์'
                        : 'For students to check tasks, submit work, and request leave.'}
                    </p>
                  </div>

                  <QrShareStatusBanner
                    urlStatus={studentQrUrlStatus}
                    checkingStatus={checkingStudentQrStatus}
                    onRecheck={recheckStudentQrStatus}
                    customPublicUrl={customStudentPublicUrl}
                    onSavePublicUrl={saveStudentPublicUrl}
                    isExternallyScannable={isStudentQrExternallyScannable}
                    language={language}
                    compact
                  />

                  <div className="bg-[#F6F3FD] rounded-[20px] p-5 border border-[#E6E0F8] flex flex-col items-center gap-4">
                    <QRCodeSVG value={studentLink} size={172} level="M" bgColor="#F6F3FD" fgColor="#3B2F63" />
                    <div className="w-full p-2.5 rounded-[14px] bg-white border border-[#E6E0F8] flex items-center gap-2">
                      <Link2 size={14} strokeWidth={1.6} className="text-[#7A6FA0] shrink-0" />
                      <span className="text-[11px] font-mono text-[#3B2F63] truncate select-all">{studentLink}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-center md:justify-start gap-2.5">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(studentLink);
                        } catch {
                          const el = document.createElement('textarea');
                          el.value = studentLink;
                          document.body.appendChild(el);
                          el.select();
                          document.execCommand('copy');
                          document.body.removeChild(el);
                        }
                        setCopiedStudentLink(true);
                        setTimeout(() => setCopiedStudentLink(false), 2400);
                      }}
                      className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#A793F5] hover:bg-[#957FEF] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5] focus-visible:ring-offset-2"
                    >
                      {copiedStudentLink ? <Check size={14} strokeWidth={1.6} /> : <Copy size={14} strokeWidth={1.6} />}
                      <span>{copiedStudentLink ? (language === 'th' ? 'คัดลอกลิงก์แล้ว' : 'Copied') : (language === 'th' ? 'คัดลอกลิงก์' : 'Copy Link')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowStudentQrModal(false);
                        openStudentModeWithParams({ tab: 'tasks' });
                      }}
                      className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] text-xs font-medium cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5] focus-visible:ring-offset-2"
                    >
                      {language === 'th' ? 'เปิดหน้านักเรียนเลย' : 'Open Student Mode'}
                    </button>
                  </div>
                </div>

                {/* Right: Live Mobile Scan Preview */}
                <div className="md:col-span-6 md:pt-8">
                  <QrScanPreviewCard
                    mode="tasks"
                    students={visibleStudents}
                    assignments={assignments}
                    language={language}
                    onTryRealScan={() => {
                      setShowStudentQrModal(false);
                      openStudentModeWithParams({ tab: 'tasks' });
                    }}
                    compact
                  />
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 2. Sidebar + Main Workspace Container */}
      {(() => {
        const pendingApprovalCount = approvalQueue.filter((q) => q.status === 'pending').length;
        const pendingLeaveCount = leaveRequests.filter((l) => l.status === 'pending').length;
        const pendingNameCount = students.filter((s) => s.pendingNameChange?.status === 'pending').length;
        const alertWarningCount = lowScoreWarnings.length + chronicAbsencesAlerts.length;

        const sidebarSections: Array<{
          sectionId: string;
          title: string;
          dotColor: string;
          iconTint: string;
          items: Array<{
            id: string;
            label: string;
            icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
            badgeCount?: number;
          }>;
        }> = [
          {
            sectionId: 'overview',
            title: language === 'th' ? 'ภาพรวม' : 'Overview',
            dotColor: 'bg-[#A793F5]',
            iconTint: 'text-[#876EEB]',
            items: [
              { id: 'overview', label: language === 'th' ? 'ภาพรวม' : 'Home', icon: Home },
              { id: 'timetable', label: language === 'th' ? 'ตารางสอน' : 'Timetable', icon: Calendar }
            ]
          },
          {
            sectionId: 'attendance',
            title: language === 'th' ? 'นักเรียน & เช็กชื่อ' : 'Students & Attendance',
            dotColor: 'bg-[#6BA8E8]',
            iconTint: 'text-[#3F80C5]',
            items: [
              {
                id: 'students',
                label: language === 'th' ? 'นักเรียน' : 'Students',
                icon: Users,
                badgeCount: pendingNameCount
              },
              { id: 'attendance', label: language === 'th' ? 'เช็กชื่อรายวัน' : 'Daily Attendance', icon: CalendarCheck },
              { id: 'tool-qr', label: language === 'th' ? 'QR เช็กชื่อ' : 'QR Check-in', icon: QrCode }
            ]
          },
          {
            sectionId: 'assignments',
            title: language === 'th' ? 'งานและคะแนน' : 'Work & Grades',
            dotColor: 'bg-[#5CC497]',
            iconTint: 'text-[#31996C]',
            items: [
              {
                id: 'assignments',
                label: language === 'th' ? 'รายการงาน' : 'Assignments',
                icon: BookOpen,
                badgeCount: pendingApprovalCount
              },
              { id: 'ai-liaison', label: language === 'th' ? 'ตรวจ OMR' : 'OMR Scanner', icon: Smartphone },
              { id: 'grades', label: language === 'th' ? 'สมุดคะแนน' : 'Gradebook', icon: Award },
              { id: 'individual-report', label: language === 'th' ? 'รายงานรายบุคคล' : 'Reports', icon: FileText },
              { id: 'analytics', label: language === 'th' ? 'วิเคราะห์ผล' : 'Analytics', icon: TrendingUp },
              {
                id: 'reports',
                label: language === 'th' ? 'แจ้งเตือน & งานค้าง' : 'Alerts',
                icon: ShieldAlert,
                badgeCount: alertWarningCount
              },
              {
                id: 'leaves',
                label: language === 'th' ? 'ใบลา' : 'Leaves',
                icon: CalendarOff,
                badgeCount: pendingLeaveCount
              }
            ]
          },
          {
            sectionId: 'tools',
            title: language === 'th' ? 'เครื่องมือห้องเรียน' : 'Classroom Tools',
            dotColor: 'bg-[#F4AC58]',
            iconTint: 'text-[#C87D28]',
            items: [
              { id: 'tool-timer', label: language === 'th' ? 'จับเวลา' : 'Timer', icon: Timer },
              { id: 'tool-seating', label: language === 'th' ? 'สุ่มที่นั่ง/จัดผังห้อง' : 'Seating & Picker', icon: Grid3X3 },
              { id: 'tool-sound', label: language === 'th' ? 'วัดระดับเสียง' : 'Sound Meter', icon: Volume2 }
            ]
          },
          {
            sectionId: 'settings',
            title: language === 'th' ? 'ตั้งค่าและระบบ' : 'Settings & System',
            dotColor: 'bg-[#F08AB2]',
            iconTint: 'text-[#C95A87]',
            items: [
              { id: 'settings', label: language === 'th' ? 'ตั้งค่าโรงเรียน' : 'Settings', icon: Settings },
              { id: 'sync', label: language === 'th' ? 'ซิงค์ Google Sheets' : 'Sheets Sync', icon: FileSpreadsheet },
              { id: 'more-jvnext', label: language === 'th' ? 'JVNext' : 'JVNext', icon: ExternalLink },
              { id: 'more-reset', label: language === 'th' ? 'คืนค่าเริ่มต้น' : 'Reset', icon: RotateCcw }
            ]
          }
        ];

        const renderSidebarButtons = (closeDrawerOnSelect: boolean) => (
          <div className="space-y-4">
            {sidebarSections.map((section) => (
              <div key={section.sectionId} className="space-y-1">
                <div className="px-3 py-1 flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${section.dotColor}`} aria-hidden="true" />
                  <span className="text-[11px] font-semibold text-[#7A6FA0] tracking-wide">
                    {section.title}
                  </span>
                </div>
                <div className="space-y-1">
                  {section.items.map((item) => {
                    const Icon = item.icon;
                    const isCurrent = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          handleNavWithDetail(item.id);
                          if (closeDrawerOnSelect) setMobileSidebarOpen(false);
                        }}
                        aria-current={isCurrent ? 'page' : undefined}
                        className={`w-full min-h-[44px] px-3.5 py-2 rounded-full text-xs font-medium flex items-center justify-between gap-2 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5] ${
                          isCurrent
                            ? 'bg-[#A793F5] text-white'
                            : 'bg-[#F1EDFC]/65 hover:bg-[#F1EDFC] text-[#3B2F63]'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon
                            size={16}
                            strokeWidth={1.7}
                            className={`shrink-0 ${isCurrent ? 'text-white' : section.iconTint}`}
                          />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {item.badgeCount !== undefined && item.badgeCount > 0 && (
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold tabular-nums shrink-0 ${
                              isCurrent
                                ? 'bg-white/25 text-white'
                                : 'bg-white text-[#3B2F63] border border-[#E6E0F8]'
                            }`}
                          >
                            {item.badgeCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        );

        return (
          <>
            {/* Mobile Slide-Over Sidebar Drawer (< 600px) */}
            {mobileSidebarOpen && (
              <div
                className="min-[600px]:hidden fixed inset-0 z-50 flex"
                id="mobile-sidebar-drawer"
                role="dialog"
                aria-modal="true"
                aria-label={language === 'th' ? 'เมนูแถบข้างทั้งหมด' : 'Sidebar Navigation'}
              >
                <div
                  className="fixed inset-0 bg-[#3B2F63]/40"
                  onClick={() => setMobileSidebarOpen(false)}
                />
                <aside className="relative z-10 w-72 max-w-[85vw] h-full bg-white border-r border-[#E6E0F8] p-4 flex flex-col">
                  <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-[#F1EDFC]">
                    <div className="flex items-center gap-2">
                      <ScoreUpLogo size={32} />
                      <span className="text-sm font-semibold text-[#3B2F63]">
                        {language === 'th' ? 'เมนูทั้งหมด' : 'All Menus'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMobileSidebarOpen(false)}
                      aria-label={language === 'th' ? 'ปิดเมนู' : 'Close menu'}
                      className="min-w-[44px] min-h-[44px] rounded-full bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5]"
                    >
                      <X size={16} strokeWidth={1.7} />
                    </button>
                  </div>
                  <div className="flex-1 overflow-y-auto pr-1">
                    {renderSidebarButtons(true)}
                  </div>
                </aside>
              </div>
            )}

            <div className="flex-1 max-w-[1440px] w-full mx-auto flex items-stretch">
              {/* Persistent Left Sidebar (>= 600px) */}
              <aside
                id="left-sidebar-nav"
                aria-label={language === 'th' ? 'แถบเมนูหลักด้านข้าง' : 'Sidebar navigation'}
                className="hidden min-[600px]:block w-60 lg:w-64 shrink-0 bg-white border-r border-[#E6E0F8] p-3.5"
              >
                <nav className="sticky top-[74px] max-h-[calc(100vh-90px)] overflow-y-auto pr-1">
                  {renderSidebarButtons(false)}
                </nav>
              </aside>

              {/* Main Workspace Area */}
              <main className="flex-1 min-w-0 px-3 sm:px-5 md:px-6 py-5 pb-24 min-[600px]:pb-8">
        
        {/* Render Active Component */}
        {activeTab === 'overview' && (
          <Dashboard 
            students={students}
            assignments={assignments}
            alerts={[...lowScoreWarnings, ...chronicAbsencesAlerts]}
            leaveRequests={leaveRequests}
            approvalQueue={approvalQueue}
            teacherNotifications={teacherNotifications}
            updateAttendance={updateAttendance}
            selectedDate={selectedDate}
            onNavigate={handleNavWithDetail}
            language={language}
            globalSearchTerm={globalSearchTerm}
            onApproveLeave={approveLeaveRequest}
            onRejectLeave={rejectLeaveRequest}
            onApproveSubmission={approveSubmission}
            onRejectSubmission={rejectSubmission}
            onApproveNameChange={approveNameChange}
            onRejectNameChange={rejectNameChange}
            onMarkAllNotificationsRead={markAllNotificationsRead}
            jvNextUrl={appSettings.jvNextUrl}
            readAlertIds={readAlertIds}
            onMarkAlertRead={handleMarkAlertRead}
            onDeleteReadAlerts={handleDeleteReadAlerts}
            onDeleteAlert={handleDeleteAlert}
            onSyncFromGoogleSheet={syncFromUserSheet}
            isSyncing={isSyncing}
            syncStatusMsg={syncStatusMsg}
            updateStudentScore={updateStudentScore}
            updateStudentAssignmentStatus={updateStudentAssignmentStatus}
            onTriggerGlobalPush={triggerSelfPushNotification}
            onResetToRealClassState={resetToRealClassState}
            saveAllChanges={saveAllChanges}
          />
        )}

        {activeTab === 'students' && (
          <StudentsView 
            students={students}
            assignments={assignments}
            selectedStudentId={selectedStudentDetailId ? selectedStudentDetailId : (students[0]?.id || '')}
            setSelectedStudentId={setSelectedStudentDetailId}
            onNavigate={handleNavWithDetail}
            language={language}
            globalSearchTerm={globalSearchTerm}
            setGlobalSearchTerm={setGlobalSearchTerm}
            onAddStudent={addStudent}
            onEditStudent={editStudent}
            onTransferStudent={transferStudent}
            onHideStudent={hideStudent}
            onRestoreStudent={restoreStudent}
            onApproveNameChange={approveNameChange}
            onRejectNameChange={rejectNameChange}
            onSyncFromGoogleSheet={syncFromUserSheet}
            isSyncing={isSyncing}
            syncStatusMsg={syncStatusMsg}
          />
        )}

        {activeTab === 'attendance' && (
          <AttendanceView 
            students={visibleStudents}
            updateAttendance={updateAttendance}
            markRoomAllPresent={markRoomAllPresent}
            selectedDate={selectedDate}
            setSelectedDate={setSelectedDate}
            onNavigate={handleNavWithDetail}
            language={language}
            globalSearchTerm={globalSearchTerm}
            setGlobalSearchTerm={setGlobalSearchTerm}
            saveAllChanges={saveAllChanges}
            onOpenStudentPortal={openStudentModeWithParams}
          />
        )}

        {activeTab === 'assignments' && (
          <AssignmentsView 
            students={visibleStudents}
            assignments={assignments}
            approvalQueue={approvalQueue}
            addAssignment={addAssignment}
            deleteAssignment={deleteAssignment}
            updateStudentAssignmentStatus={updateStudentAssignmentStatus}
            updateStudentScore={updateStudentScore}
            onNavigate={handleNavWithDetail}
            language={language}
            updateAssignmentMaxPoints={updateAssignmentMaxPoints}
            updateAssignmentDueDate={updateAssignmentDueDate}
            onApproveSubmission={approveSubmission}
            onRejectSubmission={rejectSubmission}
            saveAllChanges={saveAllChanges}
          />
        )}

        {activeTab === 'grades' && (
          <GradebookView 
            students={visibleStudents}
            assignments={assignments}
            updateStudentScore={updateStudentScore}
            onNavigate={handleNavWithDetail}
            language={language}
            globalSearchTerm={globalSearchTerm}
            setGlobalSearchTerm={setGlobalSearchTerm}
            updateAssignmentMaxPoints={updateAssignmentMaxPoints}
            saveAllChanges={saveAllChanges}
          />
        )}

        {activeTab === 'leaves' && (
          <LeaveRequestsView
            leaveRequests={leaveRequests}
            onApproveLeave={approveLeaveRequest}
            onRejectLeave={rejectLeaveRequest}
            language={language}
          />
        )}

        {activeTab === 'reports' && (
          <AlertsManager 
            students={visibleStudents}
            assignments={assignments}
            contactLogs={contactLogs}
            addContactLog={addContactLog}
            deleteContactLog={deleteContactLog}
            onNavigate={handleNavWithDetail}
            preselectedStudentId={selectedStudentDetailId}
            language={language}
            readAlertIds={readAlertIds}
            deletedAlertIds={deletedAlertIds}
            onMarkAlertRead={handleMarkAlertRead}
            onDeleteReadAlerts={handleDeleteReadAlerts}
            onDeleteAllAlerts={handleDeleteAllAlerts}
            onDeleteAlert={handleDeleteAlert}
            defaultMissingLimit={appSettings.alertThresholds.missingLimit}
          />
        )}

        {activeTab === 'analytics' && (
          <AnalyticsView 
            students={visibleStudents}
            assignments={assignments}
            language={language}
            auditLogs={auditLogs}
          />
        )}

        {activeTab === 'individual-report' && (
          <IndividualReportView
            students={visibleStudents}
            assignments={assignments}
            contactLogs={contactLogs}
            addContactLog={addContactLog}
            language={language}
            appSettings={appSettings}
          />
        )}

        {activeTab === 'ai-liaison' && (
          <AiOMRandLineNotify
            students={visibleStudents}
            assignments={assignments}
            updateStudentScore={updateStudentScore}
            updateAttendance={updateAttendance}
            language={language}
            onTriggerGlobalPush={triggerSelfPushNotification}
            updateStudentAssignmentStatus={updateStudentAssignmentStatus}
            saveAllChanges={saveAllChanges}
          />
        )}

        {activeTab === 'sync' && (
          <SheetsSyncManager 
            students={students}
            setStudents={setStudents}
            assignments={assignments}
            setAssignments={setAssignments}
            onNavigate={(tab) => handleNavWithDetail(tab)}
            language={language}
            onTriggerGlobalPush={triggerSelfPushNotification}
            jvNextUrl={appSettings.jvNextUrl}
            onOpenStudentQrModal={() => setShowStudentQrModal(true)}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            cloudSync={cloudSync}
            settings={appSettings}
            onSaveSettings={handleSaveAppSettings}
            language={language}
            onOpenStudentMode={openStudentMode}
            students={visibleStudents}
            assignments={assignments}
          />
        )}

        {activeTab === 'tool-timer' && (
          <ClassroomTimerTool />
        )}

        {activeTab === 'tool-seating' && (
          <SeatingAndPickerTool students={visibleStudents} />
        )}

        {activeTab === 'tool-sound' && (
          <SoundMeterTool />
        )}

        {activeTab === 'tool-qr' && (
          <QrAttendanceTool
            students={visibleStudents}
            selectedDate={selectedDate}
            setSelectedDate={setSelectedDate}
            language={language}
            onNavigate={handleNavWithDetail}
            onOpenStudentPortal={openStudentModeWithParams}
          />
        )}

        {activeTab === 'more-jvnext' && (
          <JvNextLinkView
            settings={appSettings}
            onSaveSettings={handleSaveAppSettings}
            onOpenStudentQrModal={() => setShowStudentQrModal(true)}
            onNavigate={handleNavWithDetail}
            language={language}
          />
        )}

        {activeTab === 'more-reset' && (
          <ResetDefaultsView
            onResetAppSettings={() => handleSaveAppSettings(DEFAULT_APP_SETTINGS)}
            onResetToRealClassState={resetToRealClassState}
            onResetTimetable={() => {
              try {
                localStorage.removeItem('school_timetable_slots');
              } catch {}
            }}
            language={language}
          />
        )}

        {activeTab === 'timetable' && (
          <Timetable language={language} />
        )}

              </main>
            </div>
          </>
        );
      })()}

      {/* 4. Mobile Bottom Navigation Bar (home, students, attendance, settings) shown strictly under 600px wide */}
      <nav 
        id="mobile-bottom-nav"
        aria-label={language === 'th' ? 'เมนูนำทางมือถือ' : 'Mobile Navigation'}
        className="min-[600px]:hidden fixed bottom-0 left-0 right-0 z-50 bg-white border-t border-[#E6E0F8] px-2 py-1.5 flex items-center justify-around gap-1"
      >
        {[
          {
            id: 'overview',
            tabs: ['overview', 'timetable'],
            label: language === 'th' ? 'หน้าหลัก' : 'Home',
            icon: Home,
            hasAlert: false
          },
          {
            id: 'students',
            tabs: ['students'],
            label: language === 'th' ? 'นักเรียน' : 'Students',
            icon: Users,
            hasAlert: students.some((s) => s.pendingNameChange?.status === 'pending')
          },
          {
            id: 'attendance',
            tabs: ['attendance', 'tool-qr'],
            label: language === 'th' ? 'เช็กชื่อ' : 'Attendance',
            icon: CalendarCheck,
            hasAlert: false
          },
          {
            id: 'settings',
            tabs: ['settings', 'sync', 'more-jvnext', 'more-reset'],
            label: language === 'th' ? 'ตั้งค่า' : 'Settings',
            icon: Settings,
            hasAlert: false
          }
        ].map((item) => {
          const Icon = item.icon;
          const isActive = item.tabs.includes(activeTab);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavWithDetail(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex-1 min-h-[44px] py-1.5 px-2 rounded-2xl flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5] ${
                isActive
                  ? 'bg-[#A793F5] text-white'
                  : 'text-[#7A6FA0] hover:bg-[#F1EDFC] hover:text-[#3B2F63]'
              }`}
            >
              <span className="relative inline-flex items-center justify-center">
                <Icon size={20} strokeWidth={1.7} />
                {item.hasAlert && (
                  <span
                    className={`absolute -top-0.5 -right-1.5 w-2 h-2 rounded-full ${
                      isActive ? 'bg-white' : 'bg-[#A793F5]'
                    }`}
                    aria-label={language === 'th' ? 'มีการแจ้งเตือน' : 'Notification'}
                  />
                )}
              </span>
              <span className="text-[11px] leading-tight whitespace-nowrap font-medium">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

    </div>
  );
}
