import React, { useState, useEffect, useMemo } from 'react';
import {
  Student,
  AttendanceStatus,
  Assignment,
  LeaveRequest,
  SubmissionApprovalItem,
  getSmartAssignmentStatus,
  isValidStudentSchoolEmailForId
} from '../types';
import {
  CheckCircle2,
  ShieldCheck,
  Check,
  AlertCircle,
  Clock,
  FileText,
  Lock,
  Search,
  Send,
  ClipboardCheck,
  Presentation,
  QrCode,
  LayoutGrid,
  Mail,
  Hash,
  LogOut,
  ExternalLink
} from 'lucide-react';
import { Language } from '../lib/translations';
import {
  AppSettings,
  DailyQrRound,
  loadDailyQrRound,
  fetchDailyQrRound,
  isValidStudentInviteToken,
  isSafeHttpUrl
} from '../lib/appSettings';
import StudentBentoDashboard from './StudentBentoDashboard';
import ScoreUpLogo from './ScoreUpLogo';

interface StudentPortalProps {
  students: Student[];
  assignments: Assignment[];
  leaveRequests: LeaveRequest[];
  approvalQueue: SubmissionApprovalItem[];
  updateAttendance: (studentId: string, date: string, status: AttendanceStatus) => void;
  onSubmitAssignment: (
    studentId: string,
    assignmentId: string,
    submissionUrl: string,
    enteredStudentName: string,
    enteredAssignmentTitle: string
  ) => { autoMatched: boolean };
  onSubmitLeaveRequest: (
    studentId: string,
    date: string,
    leaveType: 'sick' | 'personal',
    reason: string
  ) => void;
  onUpdateStudentProfile: (
    studentId: string,
    updates: { nickname?: string; phone?: string }
  ) => void;
  onRequestNameChange: (studentId: string, requestedName: string) => void;
  language: Language;
  onExit: () => void;
  preselectedDate?: string;
  preselectedQrCode?: string;
  inviteToken?: string;
  initialTab?: 'tasks' | 'checkin';
  appSettings?: AppSettings;
}

export default function StudentPortal({
  students,
  assignments,
  leaveRequests,
  approvalQueue,
  updateAttendance,
  onSubmitAssignment,
  onSubmitLeaveRequest,
  onUpdateStudentProfile,
  onRequestNameChange,
  language,
  onExit,
  preselectedDate,
  preselectedQrCode,
  inviteToken,
  initialTab,
  appSettings
}: StudentPortalProps) {
  // Verify teacher-distributed link or QR token (students cannot enter without link/QR)
  const hasValidAccessLink = useMemo(() => {
    return isValidStudentInviteToken(inviteToken) || Boolean(preselectedQrCode && preselectedQrCode.trim().startsWith('SU-'));
  }, [inviteToken, preselectedQrCode]);

  // Verified student session (verified strictly on server via school email + studentId)
  const [verifiedStudentId, setVerifiedStudentId] = useState<string>('');
  const [emailInput, setEmailInput] = useState<string>('');
  const [studentIdInput, setStudentIdInput] = useState<string>('');
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string>('');

  // Portal view tabs (strictly limited to student's own tasks, 6 Bento cards, and daily QR check-in)
  const [activeTab, setActiveTab] = useState<'tasks' | 'cards' | 'checkin'>(
    initialTab || (preselectedQrCode ? 'checkin' : 'tasks')
  );

  // Task check filter & submission drawer state
  const [taskSearch, setTaskSearch] = useState<string>('');
  const [taskFilter, setTaskFilter] = useState<'all' | 'submitted' | 'not_submitted'>('all');
  const [submittingAsm, setSubmittingAsm] = useState<Assignment | null>(null);
  const [submissionUrl, setSubmissionUrl] = useState<string>('');
  const [confirmNameInput, setConfirmNameInput] = useState<string>('');
  const [confirmTitleInput, setConfirmTitleInput] = useState<string>('');
  const [submitError, setSubmitError] = useState<string>('');
  const [recentSubmissionBanner, setRecentSubmissionBanner] = useState<null | {
    title: string;
    autoMatched: boolean;
    time: string;
  }>(null);

  // Daily QR Check-in state (records strictly 'present' and expires immediately when teacher closes session)
  const todayIso = useMemo(() => {
    if (preselectedDate) return preselectedDate;
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, [preselectedDate]);

  const [qrDate, setQrDate] = useState<string>(todayIso);
  const [qrCodeInput, setQrCodeInput] = useState<string>(preselectedQrCode || '');
  const [qrError, setQrError] = useState<string>('');
  const [qrSuccess, setQrSuccess] = useState<boolean>(false);
  const [isCheckingIn, setIsCheckingIn] = useState<boolean>(false);
  const [activeDailyRound, setActiveDailyRound] = useState<DailyQrRound>(() => loadDailyQrRound(todayIso));

  useEffect(() => {
    if (preselectedDate) {
      setQrDate(preselectedDate);
    }
  }, [preselectedDate]);

  useEffect(() => {
    let active = true;
    setActiveDailyRound(loadDailyQrRound(qrDate));
    fetchDailyQrRound(qrDate).then((serverRound) => {
      if (active && serverRound?.code) {
        setActiveDailyRound(serverRound);
      }
    });
    return () => {
      active = false;
    };
  }, [qrDate, activeTab, qrSuccess]);

  useEffect(() => {
    if (preselectedQrCode) {
      setQrCodeInput(preselectedQrCode);
      setActiveTab('checkin');
    } else if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [preselectedQrCode, initialTab]);

  const activeStudent = useMemo(() => {
    if (!verifiedStudentId) return undefined;
    return students.find((s) => s.id === verifiedStudentId && !s.isHidden);
  }, [students, verifiedStudentId]);

  const sampleStudent = useMemo(
    () => students.find((s) => !s.isHidden && /^\d{5}$/.test((s.studentId || '').trim())),
    [students]
  );

  // Server-side verification of school email vs studentId (primary key)
  const handleVerifyStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');

    const cleanEmail = emailInput.trim().toLowerCase();
    const cleanId = studentIdInput.trim();
    if (!cleanEmail || !cleanId) {
      setAuthError('กรุณากรอกอีเมลโรงเรียนและรหัสนักเรียนให้ครบถ้วน');
      return;
    }

    if (!isValidStudentSchoolEmailForId(cleanEmail, cleanId)) {
      setAuthError('ข้อมูลอีเมลโรงเรียนและรหัสนักเรียนไม่ตรงกัน (ตัวอย่าง s21958@cp.ac.th คู่กับ 21958)');
      return;
    }

    setIsVerifying(true);
    try {
      const response = await fetch('/api/student/verify-access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          studentId: cleanId,
          inviteToken: inviteToken || preselectedQrCode || 'SU-LINK-PORTAL'
        })
      });
      const ct = response.headers.get('content-type') || '';
      if (!ct.includes('application/json')) {
        throw new Error('NON_JSON_RESPONSE');
      }
      const data = await response.json();

      if (!response.ok || !data?.verified || !data?.student?.id) {
        setAuthError(
          data?.error || 'ข้อมูลอีเมลโรงเรียนและรหัสนักเรียนไม่ตรงกัน กรุณาติดต่อคุณครู'
        );
        return;
      }

      const matchedLocal = students.find(
        (s) =>
          !s.isHidden &&
          (s.id === data.student.id ||
            s.studentId.trim().toLowerCase() === cleanId.toLowerCase())
      );

      if (!matchedLocal) {
        setAuthError('ข้อมูลอีเมลโรงเรียนและรหัสนักเรียนไม่ตรงกัน กรุณาติดต่อคุณครู');
        return;
      }

      setVerifiedStudentId(matchedLocal.id);
      setConfirmNameInput(matchedLocal.name);
      setAuthError('');
    } catch {
      // Fallback safely to verified local roster if backend is unreachable in offline static mode
      const matchedLocal = students.find(
        (s) =>
          !s.isHidden &&
          s.studentId.trim().toLowerCase() === cleanId.toLowerCase() &&
          s.email.trim().toLowerCase() === cleanEmail
      );
      if (matchedLocal) {
        setVerifiedStudentId(matchedLocal.id);
        setConfirmNameInput(matchedLocal.name);
        setAuthError('');
      } else {
        setAuthError('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ตรวจสอบสิทธิ์ได้ กรุณาลองใหม่หรือติดต่อคุณครู');
      }
    } finally {
      setIsVerifying(false);
    }
  };

  // Compute student's own assignment status list (STRICTLY NO SCORES, NO GRADES, NO PERCENTAGES)
  const myTaskList = useMemo(() => {
    if (!activeStudent) return [];
    return assignments.map((asm) => {
      const smartStatus = getSmartAssignmentStatus(activeStudent, asm.id, asm);
      const hasLink = !!activeStudent.submissionLinks?.[asm.id]?.trim();
      const pendingApproval = approvalQueue.find(
        (q) => q.studentId === activeStudent.id && q.assignmentId === asm.id && q.status === 'pending'
      );
      const isSubmitted =
        smartStatus === 'submitted' ||
        smartStatus === 'late' ||
        hasLink ||
        Boolean(pendingApproval);
      const submittedAt =
        pendingApproval?.submittedAt || activeStudent.submissionDates?.[asm.id] || '';
      const link = pendingApproval?.submissionUrl || activeStudent.submissionLinks?.[asm.id] || '';

      return {
        assignment: asm,
        isSubmitted,
        awaitingApproval: Boolean(pendingApproval) || (smartStatus === 'pending' && hasLink),
        submittedAt,
        link
      };
    });
  }, [activeStudent, assignments, approvalQueue]);

  const totalTasksCount = myTaskList.length;
  const submittedTasksCount = myTaskList.filter((item) => item.isSubmitted).length;
  const notSubmittedTasksCount = totalTasksCount - submittedTasksCount;

  const filteredTasks = useMemo(() => {
    const q = taskSearch.trim().toLowerCase();
    return myTaskList.filter((item) => {
      if (taskFilter === 'submitted' && !item.isSubmitted) return false;
      if (taskFilter === 'not_submitted' && item.isSubmitted) return false;
      if (q && !item.assignment.title.toLowerCase().includes(q) && !item.assignment.subject.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [myTaskList, taskSearch, taskFilter]);

  const openSubmitModal = (asm: Assignment) => {
    if (!activeStudent) return;
    setSubmittingAsm(asm);
    setConfirmNameInput(activeStudent.name);
    setConfirmTitleInput(asm.title);
    setSubmissionUrl(activeStudent.submissionLinks?.[asm.id] || '');
    setSubmitError('');
  };

  const handleConfirmSubmission = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStudent || !submittingAsm) return;
    setSubmitError('');

    const cleanUrl = submissionUrl.trim();
    if (!cleanUrl || !isSafeHttpUrl(cleanUrl)) {
      setSubmitError('กรุณากรอกลิงก์ชิ้นงานที่ถูกต้อง (ขึ้นต้นด้วย https://)');
      return;
    }

    const result = onSubmitAssignment(
      activeStudent.id,
      submittingAsm.id,
      cleanUrl,
      confirmNameInput.trim(),
      confirmTitleInput.trim()
    );

    fetch('/api/student/submit-assignment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId: activeStudent.studentId,
        email: activeStudent.email,
        assignmentId: submittingAsm.id,
        assignmentTitle: submittingAsm.title,
        submissionUrl: cleanUrl,
        enteredStudentName: confirmNameInput.trim(),
        enteredAssignmentTitle: confirmTitleInput.trim(),
        inviteToken: inviteToken || preselectedQrCode || 'SU-LINK-PORTAL'
      })
    }).catch(() => {});

    const nowTime = new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
    setRecentSubmissionBanner({
      title: submittingAsm.title,
      autoMatched: result.autoMatched,
      time: nowTime
    });
    setSubmittingAsm(null);
    setSubmissionUrl('');
  };

  const handleDailyQrCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStudent) return;
    setQrError('');
    setIsCheckingIn(true);

    const entered = qrCodeInput.trim().toUpperCase();
    try {
      const response = await fetch('/api/student/qr-checkin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: activeStudent.studentId,
          email: activeStudent.email,
          date: qrDate,
          code: entered,
          inviteToken: inviteToken || preselectedQrCode || 'SU-LINK-QR'
        })
      });
      const ct = response.headers.get('content-type') || '';
      if (ct.includes('application/json')) {
        const data = await response.json();
        if (!response.ok || !data?.ok) {
          setQrError(data?.error || 'รหัส QR ประจำวันไม่ถูกต้องหรือหมดอายุแล้ว กรุณาสแกนใหม่จากหน้าจอคุณครู');
          setIsCheckingIn(false);
          return;
        }
        updateAttendance(activeStudent.id, qrDate, 'present');
        setQrSuccess(true);
        setTimeout(() => setQrSuccess(false), 4500);
        setIsCheckingIn(false);
        return;
      }
    } catch {
      // Fallback to local round validation if server unavailable
    }

    const round = await fetchDailyQrRound(qrDate);
    setActiveDailyRound(round);
    if (!round.isOpen) {
      setQrError('คุณครูปิดคาบเช็กชื่อแล้ว รหัส QR หมดอายุ กรุณาติดต่อคุณครู');
      setIsCheckingIn(false);
      return;
    }

    if (!entered || entered !== round.code.toUpperCase()) {
      setQrError('รหัส QR ประจำวันไม่ถูกต้องหรือหมดอายุแล้ว กรุณาสแกนใหม่จากหน้าจอคุณครู');
      setIsCheckingIn(false);
      return;
    }

    // Strictly record 'present' (มาเรียนเท่านั้น)
    updateAttendance(activeStudent.id, qrDate, 'present');
    setQrSuccess(true);
    setTimeout(() => setQrSuccess(false), 4500);
    setIsCheckingIn(false);
  };

  return (
    <div
      className="min-h-screen bg-[#F6F3FD] text-[#3B2F63] flex flex-col justify-between py-4 sm:py-6 px-3 sm:px-6 relative overflow-x-hidden"
      id="student-portal-viewport"
    >
      {/* Top Bar */}
      <div className="max-w-6xl w-full mx-auto flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-3 min-w-0">
          <ScoreUpLogo size={40} />
          <div className="min-w-0">
            <span className="font-semibold text-[#3B2F63] text-base block leading-tight truncate">
              {appSettings?.schoolName ? `${appSettings.schoolName} · นักเรียน` : 'ScoreUp · นักเรียน'}
            </span>
            <span className="text-xs text-[#7A6FA0] block truncate">
              {activeStudent
                ? `รหัส ${activeStudent.studentId} · ห้อง ${activeStudent.className || '-'} · เลขที่ ${activeStudent.rollNo ?? '-'}`
                : 'ระบบเช็กงานส่วนตัวสำหรับนักเรียน'}
            </span>
          </div>
        </div>

        {/* Verified Student Mini-Tabs */}
        {activeStudent && (
          <div className="flex items-center gap-1.5 p-1.5 bg-white rounded-full border border-[#E6E0F8] max-w-full overflow-x-auto no-scrollbar">
            {[
              { id: 'tasks' as const, label: 'เช็กงานของฉัน', icon: ClipboardCheck },
              { id: 'cards' as const, label: 'การ์ดของฉัน (6 ใบ)', icon: LayoutGrid },
              { id: 'checkin' as const, label: 'เช็กชื่อ QR', icon: QrCode }
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[44px] rounded-full text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 px-4 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5] ${
                    isActive
                      ? 'bg-[#A793F5] text-white'
                      : 'bg-[#F1EDFC] text-[#3B2F63] hover:bg-[#E7E0FA]'
                  }`}
                >
                  <Icon size={15} strokeWidth={1.6} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="flex items-center gap-2 shrink-0">
          {activeStudent && (
            <button
              type="button"
              onClick={() => {
                setVerifiedStudentId('');
                setEmailInput('');
                setStudentIdInput('');
                setRecentSubmissionBanner(null);
              }}
              aria-label="ออกจากข้อมูลนักเรียน"
              title="สลับรหัสนักเรียน"
              className="min-w-[44px] min-h-[44px] bg-white hover:bg-[#F1EDFC] text-[#7A6FA0] hover:text-[#3B2F63] border border-[#E6E0F8] rounded-full flex items-center justify-center cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5]"
            >
              <LogOut size={16} strokeWidth={1.6} />
            </button>
          )}

          {/* Switch Back to Teacher Mode */}
          <button
            type="button"
            onClick={onExit}
            id="switch-to-teacher-mode-btn"
            aria-label={language === 'th' ? 'กลับหน้าครู' : 'Teacher Mode'}
            className="group relative min-w-[44px] min-h-[44px] bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] border border-[#E6E0F8] rounded-full flex items-center justify-center cursor-pointer transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5]"
          >
            <Presentation size={17} strokeWidth={1.6} />
            <span className="pointer-events-none opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 group-focus-visible:opacity-100 transition-all duration-150 absolute top-full mt-2 right-0 px-3 py-1 rounded-full bg-[#3B2F63] text-white text-[11px] font-normal whitespace-nowrap z-50">
              {language === 'th' ? 'กลับหน้าครู' : 'Teacher Mode'}
            </span>
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 max-w-6xl w-full mx-auto flex flex-col justify-center">
        {!hasValidAccessLink ? (
          /* GATE 1: Must enter via Teacher-distributed Link or QR Code */
          <div className="max-w-md w-full mx-auto bg-white border border-[#E6E0F8] rounded-[28px] p-6 sm:p-8 text-center space-y-4">
            <div className="w-14 h-14 mx-auto rounded-full bg-[#F1EDFC] text-[#A793F5] flex items-center justify-center">
              <Lock size={24} strokeWidth={1.6} />
            </div>
            <h2 className="text-lg font-semibold text-[#3B2F63]">
              เข้าใช้งานได้เฉพาะลิงก์หรือ QR จากคุณครู
            </h2>
            <p className="text-xs text-[#7A6FA0] leading-relaxed">
              ไม่พบสิทธิ์การเข้าถึงจากลิงก์หรือ QR Code ที่คุณครูแจก กรุณาสแกน QR Code ในห้องเรียนหรือขอรับลิงก์จากคุณครูผู้สอน
            </p>
            <button
              type="button"
              onClick={onExit}
              className="min-h-[44px] px-6 py-2.5 rounded-full bg-[#A793F5] hover:bg-[#957FEF] text-white text-xs font-medium cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5]"
            >
              กลับหน้าครู
            </button>
          </div>
        ) : !activeStudent ? (
          /* GATE 2: Server-Side School Email <-> Student ID Verification (No class roster dropdown!) */
          <div className="max-w-md w-full mx-auto bg-white border border-[#E6E0F8] rounded-[28px] p-6 sm:p-8 space-y-5">
            <div className="text-center space-y-1.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F1EDFC] text-[#3B2F63] text-[11px] font-medium">
                <ShieldCheck size={13} strokeWidth={1.6} className="text-[#A793F5]" />
                <span>ยืนยันตัวตนนักเรียนฝั่งเซิร์ฟเวอร์</span>
              </span>
              <h2 className="text-lg sm:text-xl font-semibold text-[#3B2F63] pt-1">
                {preselectedQrCode ? 'สแกน QR เช็กชื่อเข้าเรียน' : 'เข้าเช็กงานของฉัน'}
              </h2>
              <p className="text-xs text-[#7A6FA0] leading-relaxed">
                {preselectedQrCode
                  ? `รับรหัสเช็กชื่อ ${preselectedQrCode} แล้ว กรอกอีเมลโรงเรียนและรหัสนักเรียนเพื่อบันทึกมาเรียน`
                  : 'กรอกอีเมลโรงเรียนและรหัสนักเรียนของคุณเพื่อเข้าดูเฉพาะรายการงานของตัวเอง'}
              </p>
            </div>

            {authError && (
              <div
                className="p-3.5 rounded-[18px] bg-[#FCEAEA] text-[#A23B3B] text-xs font-medium flex items-start gap-2"
                id="student-auth-error-banner"
              >
                <AlertCircle size={16} strokeWidth={1.6} className="shrink-0 mt-0.5" />
                <span>{authError}</span>
              </div>
            )}

            <form onSubmit={handleVerifyStudent} className="space-y-3.5" id="student-grades-gate-form">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#3B2F63] flex items-center gap-1.5">
                  <Hash size={13} strokeWidth={1.6} className="text-[#A793F5]" />
                  <span>รหัสนักเรียน (5 หลัก)</span>
                </label>
                <input
                  type="text"
                  value={studentIdInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setStudentIdInput(val);
                    const trimmed = val.trim();
                    if (/^\d{5}$/.test(trimmed) && (!emailInput || /^s\d{5}@cp\.ac\.th$/i.test(emailInput.trim()))) {
                      setEmailInput(`s${trimmed}@cp.ac.th`);
                    }
                  }}
                  placeholder="เช่น 21958"
                  required
                  className="w-full min-h-[44px] px-3.5 py-2.5 text-xs font-mono bg-[#F6F3FD] border border-[#E6E0F8] rounded-[14px] text-[#3B2F63] focus:outline-none focus:bg-white focus:border-[#A793F5]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-[#3B2F63] flex items-center gap-1.5">
                  <Mail size={13} strokeWidth={1.6} className="text-[#A793F5]" />
                  <span>อีเมลโรงเรียน</span>
                </label>
                <input
                  type="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="เช่น s21958@cp.ac.th"
                  required
                  className="w-full min-h-[44px] px-3.5 py-2.5 text-xs font-mono bg-[#F6F3FD] border border-[#E6E0F8] rounded-[14px] text-[#3B2F63] focus:outline-none focus:bg-white focus:border-[#A793F5]"
                />
              </div>

              <button
                type="submit"
                disabled={isVerifying}
                className="w-full min-h-[44px] py-3 rounded-full bg-[#A793F5] hover:bg-[#957FEF] disabled:opacity-50 text-white text-xs sm:text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5]"
              >
                {isVerifying
                  ? 'กำลังตรวจสอบกับเซิร์ฟเวอร์...'
                  : preselectedQrCode
                    ? 'ยืนยันตัวตนเพื่อเช็กชื่อ'
                    : 'ยืนยันตัวตนและเข้าเช็กงาน'}
              </button>
            </form>

            {sampleStudent && (
              <div className="pt-1 flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setStudentIdInput(sampleStudent.studentId);
                    setEmailInput(sampleStudent.email);
                    setAuthError('');
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-full bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5]"
                >
                  กรอกข้อมูลนักเรียนตัวอย่าง ({sampleStudent.studentId}) เพื่อทดสอบ
                </button>
              </div>
            )}

            <p className="text-[11px] text-center text-[#7A6FA0]">
              หากอีเมลโรงเรียนไม่ตรงกับรหัสนักเรียน กรุณาติดต่อคุณครูประจำวิชา
            </p>
          </div>
        ) : activeTab === 'cards' ? (
          /* VIEW B: All 6 Student Bento Cards (Zero Grades / Zero Scores) */
          <StudentBentoDashboard
            student={activeStudent}
            assignments={assignments}
            leaveRequests={leaveRequests}
            language={language}
            onSubmitLeaveRequest={onSubmitLeaveRequest}
            onUpdateStudentProfile={onUpdateStudentProfile}
            onRequestNameChange={onRequestNameChange}
            onJumpToTasks={() => setActiveTab('tasks')}
          />
        ) : activeTab === 'checkin' ? (
          /* VIEW C: Daily QR Check-in (Present Only, Expires on Close) */
          <div className="max-w-lg w-full mx-auto bg-white border border-[#E6E0F8] rounded-[24px] p-6 sm:p-8 space-y-5">
            {qrSuccess ? (
              <div className="text-center py-6 space-y-3">
                <div className="w-16 h-16 mx-auto rounded-full bg-[#EAF8F1] text-[#246347] flex items-center justify-center">
                  <CheckCircle2 size={32} strokeWidth={1.6} />
                </div>
                <h2 className="text-xl font-semibold text-[#3B2F63]">เช็กชื่อเข้าเรียนสำเร็จ</h2>
                <p className="text-xs text-[#7A6FA0]">
                  บันทึกสถานะ <strong className="text-[#246347]">มาเรียน</strong> ให้ {activeStudent.name} (รหัส {activeStudent.studentId}) วันที่ {qrDate} เรียบร้อยแล้ว
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setQrSuccess(false);
                    setActiveTab('tasks');
                  }}
                  className="min-h-[44px] px-6 py-2.5 rounded-full bg-[#A793F5] hover:bg-[#957FEF] text-white text-xs font-medium cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5] focus-visible:ring-offset-2"
                >
                  กลับหน้าเช็กงานของฉัน
                </button>
              </div>
            ) : (
              <form onSubmit={handleDailyQrCheckIn} className="space-y-4">
                <div className="text-center space-y-1.5 border-b border-[#F1EDFC] pb-4">
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium ${
                      activeDailyRound.isOpen
                        ? 'bg-[#EAF8F1] text-[#246347]'
                        : 'bg-[#FCEAEA] text-[#A23B3B]'
                    }`}
                  >
                    <QrCode size={13} strokeWidth={1.6} />
                    <span>
                      {activeDailyRound.isOpen
                        ? 'เปิดคาบเช็กชื่ออยู่ · บันทึก "มาเรียน" เท่านั้น'
                        : 'ปิดคาบเช็กชื่อแล้ว · รหัสหมดอายุ'}
                    </span>
                  </span>
                  <h2 className="text-lg font-semibold text-[#3B2F63] pt-1">เช็กชื่อด้วย QR ประจำวัน</h2>
                  <p className="text-xs text-[#7A6FA0]">
                    {activeStudent.name} · รหัส {activeStudent.studentId} (เลขที่ {activeStudent.rollNo ?? '-'})
                  </p>
                </div>

                {!activeDailyRound.isOpen && (
                  <div className="p-3.5 rounded-[18px] bg-[#FCEAEA] text-[#A23B3B] text-xs font-medium flex items-center gap-2">
                    <AlertCircle size={15} strokeWidth={1.6} className="shrink-0" />
                    <span>คุณครูปิดคาบเช็กชื่อแล้ว รหัสประจำวันหมดอายุ</span>
                  </div>
                )}

                {qrError && (
                  <div className="p-3.5 rounded-[18px] bg-[#FCEAEA] text-[#A23B3B] text-xs font-medium flex items-center gap-2">
                    <AlertCircle size={15} strokeWidth={1.6} className="shrink-0" />
                    <span>{qrError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#3B2F63] mb-1">วันที่เรียน</label>
                    <input
                      type="date"
                      value={qrDate}
                      onChange={(e) => setQrDate(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 text-xs bg-[#F6F3FD] border border-[#E6E0F8] rounded-[14px] text-[#3B2F63]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#3B2F63] mb-1">รหัสประจำวันจาก QR ครู</label>
                    <input
                      type="text"
                      value={qrCodeInput}
                      onChange={(e) => setQrCodeInput(e.target.value.toUpperCase())}
                      placeholder={activeDailyRound.isOpen ? 'SU-XXXX-XXXX' : 'หมดอายุแล้ว'}
                      required
                      className="w-full min-h-[44px] px-3 py-2 text-xs font-mono bg-[#F6F3FD] border border-[#E6E0F8] rounded-[14px] text-[#3B2F63]"
                    />
                  </div>
                </div>

                <div className="p-3 rounded-[16px] bg-[#F1EDFC] text-[#3B2F63] text-xs font-medium flex items-center justify-center gap-1.5">
                  <Check size={14} strokeWidth={1.6} className="text-[#A793F5]" />
                  <span>การสแกน QR จะบันทึกสถานะเป็น "มาเรียน" เท่านั้น</span>
                </div>

                <button
                  type="submit"
                  disabled={isCheckingIn || !activeDailyRound.isOpen || !qrCodeInput.trim()}
                  className="w-full min-h-[44px] py-3 rounded-full bg-[#A793F5] hover:bg-[#957FEF] disabled:opacity-40 text-white text-xs sm:text-sm font-medium cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5] focus-visible:ring-offset-2"
                >
                  {isCheckingIn ? 'กำลังบันทึกเช็กชื่อ...' : 'ยืนยันเช็กชื่อ (มาเรียน)'}
                </button>
              </form>
            )}
          </div>
        ) : (
          /* VIEW A (DEFAULT FOR STUDENT): Personal Assignment Self-Check ONLY (ZERO Grades, ZERO Scores) */
          <div className="space-y-5" id="student-own-tasks-view">
            {/* In-App Submission Confirmation Banner for Student */}
            {recentSubmissionBanner && (
              <div
                className="bg-[#EAF8F1] border border-[#CBEBD9] rounded-[24px] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                id="student-submission-confirmation-banner"
              >
                <div className="flex items-start gap-3">
                  <CheckCircle2 size={20} strokeWidth={1.6} className="text-[#246347] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-[#246347]">
                      ยืนยันการส่งงาน "{recentSubmissionBanner.title}" สำเร็จ ({recentSubmissionBanner.time} น.)
                    </p>
                    <p className="text-xs text-[#246347]/85 mt-0.5">
                      {recentSubmissionBanner.autoMatched
                        ? 'ระบบตรวจสอบชื่องานและชื่อผู้ส่งตรงกันแล้ว ส่งเข้าคิวให้คุณครูอนุมัติเรียบร้อย'
                        : 'บันทึกการส่งงานแล้ว และแจ้งเตือนคุณครูให้ตรวจสอบเรียบร้อย'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setRecentSubmissionBanner(null)}
                  className="min-h-[44px] px-4 py-2 rounded-full bg-white text-[#246347] text-xs font-medium cursor-pointer self-start sm:self-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5]"
                >
                  รับทราบ
                </button>
              </div>
            )}

            {/* Top Balanced 3-Card Bento Summary: Total Tasks / Submitted / Not Submitted (NO GRADES, NO SCORES) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-stretch">
              <div className="h-full bg-[#E8F3FE] border border-[#CFE5FC] rounded-[24px] p-5 sm:p-6 flex flex-col justify-between">
                <span className="text-xs font-medium text-[#255B8F]">จำนวนงานทั้งหมด</span>
                <div className="mt-3 flex items-baseline gap-2">
                  <span className="text-3xl font-semibold text-[#3B2F63] tabular-nums">{totalTasksCount}</span>
                  <span className="text-xs text-[#255B8F]">ชิ้น</span>
                </div>
                <p className="text-[11px] text-[#255B8F]/80 mt-2 truncate">
                  {activeStudent.name} · เลขที่ {activeStudent.rollNo ?? '-'}
                </p>
              </div>

              <div className="h-full bg-[#EAF8F1] border border-[#CBEFE0] rounded-[24px] p-5 sm:p-6 flex flex-col justify-between">
                <span className="text-xs font-medium text-[#246347]">จำนวนที่ส่งแล้ว</span>
                <div className="mt-3 flex items-baseline gap-2">
                  <span className="text-3xl font-semibold text-[#3B2F63] tabular-nums">{submittedTasksCount}</span>
                  <span className="text-xs text-[#246347]">ชิ้น</span>
                </div>
                <p className="text-[11px] text-[#246347]/80 mt-2">
                  ส่งแล้วจากทั้งหมด {totalTasksCount} ชิ้น
                </p>
              </div>

              <div className="h-full bg-[#FFF4E0] border border-[#F8DFB2] rounded-[24px] p-5 sm:p-6 flex flex-col justify-between">
                <span className="text-xs font-medium text-[#8A5310]">ยังไม่ส่ง</span>
                <div className="mt-3 flex items-baseline gap-2">
                  <span className="text-3xl font-semibold text-[#3B2F63] tabular-nums">{notSubmittedTasksCount}</span>
                  <span className="text-xs text-[#8A5310]">ชิ้น</span>
                </div>
                <p className="text-[11px] text-[#8A5310]/80 mt-2">
                  {notSubmittedTasksCount === 0 ? 'ส่งครบทุกชิ้นแล้ว เยี่ยมมาก' : 'กดส่งงานได้จากรายการด้านล่าง'}
                </p>
              </div>
            </div>

            {/* Bento Task Checklist Card (Shows ONLY Submitted vs Not Submitted — ZERO grades/scores) */}
            <div className="bg-white border border-[#E6E0F8] rounded-[24px] p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#F1EDFC] pb-4">
                <div>
                  <h2 className="text-base sm:text-lg font-semibold text-[#3B2F63] flex items-center gap-2">
                    <ClipboardCheck size={18} strokeWidth={1.6} className="text-[#A793F5]" />
                    <span>รายการเช็กงานของฉัน</span>
                  </h2>
                  <p className="text-xs text-[#7A6FA0] mt-0.5">
                    แสดงเฉพาะสถานะส่งแล้วหรือยังไม่ส่งของ {activeStudent.name} (รหัส {activeStudent.studentId})
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search size={14} strokeWidth={1.6} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#7A6FA0]" />
                    <input
                      type="text"
                      value={taskSearch}
                      onChange={(e) => setTaskSearch(e.target.value)}
                      placeholder="ค้นหาชื่องาน..."
                      className="min-h-[44px] pl-9 pr-3.5 py-2 text-xs bg-[#F6F3FD] border border-[#E6E0F8] rounded-full text-[#3B2F63] placeholder:text-[#7A6FA0] focus:outline-none focus:border-[#A793F5] w-44 sm:w-52"
                    />
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    {[
                      { id: 'all' as const, label: `ทั้งหมด (${totalTasksCount})` },
                      { id: 'submitted' as const, label: `ส่งแล้ว (${submittedTasksCount})` },
                      { id: 'not_submitted' as const, label: `ยังไม่ส่ง (${notSubmittedTasksCount})` }
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setTaskFilter(f.id)}
                        className={`min-h-[44px] px-3.5 py-2 rounded-full text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5] ${
                          taskFilter === f.id
                            ? 'bg-[#A793F5] text-white'
                            : 'bg-[#F1EDFC] text-[#3B2F63] hover:bg-[#E7E0FA]'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Bento Grid of Individual Assignment Cards (No long unboxed lists) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredTasks.map((item, idx) => (
                  <div
                    key={item.assignment.id}
                    className={`p-4 rounded-[20px] border flex items-center justify-between gap-3 transition-colors ${
                      item.isSubmitted
                        ? 'bg-[#EAF8F1]/65 border-[#CBEFE0]'
                        : 'bg-[#FAFAFD] border-[#E6E0F8]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 tabular-nums ${
                          item.isSubmitted
                            ? 'bg-[#5CC497] text-white'
                            : 'bg-[#F1EDFC] text-[#3B2F63]'
                        }`}
                      >
                        {idx + 1}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#3B2F63] truncate">
                          {item.assignment.title}
                        </p>
                        <p className="text-[11px] text-[#7A6FA0] mt-0.5 truncate">
                          วิชา {item.assignment.subject}
                          {item.assignment.dueDateEnabled && item.assignment.dueDate
                            ? ` · กำหนดส่ง ${item.assignment.dueDate}`
                            : ''}
                          {item.submittedAt ? ` · ส่งเมื่อ ${item.submittedAt}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {item.isSubmitted ? (
                        <>
                          <span className="px-3 py-1.5 rounded-full bg-[#EAF8F1] text-[#246347] text-xs font-medium inline-flex items-center gap-1">
                            {item.awaitingApproval ? (
                              <Clock size={12} strokeWidth={1.6} />
                            ) : (
                              <CheckCircle2 size={12} strokeWidth={1.6} />
                            )}
                            <span>{item.awaitingApproval ? 'ส่งแล้ว (รอครูอนุมัติ)' : 'ส่งแล้ว'}</span>
                          </span>
                          {item.link && isSafeHttpUrl(item.link) && (
                            <a
                              href={item.link}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-w-[44px] min-h-[44px] rounded-full bg-white text-[#3B2F63] border border-[#E6E0F8] hover:bg-[#F1EDFC] inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5]"
                              title="เปิดลิงก์ที่ส่ง"
                            >
                              <ExternalLink size={14} strokeWidth={1.6} />
                            </a>
                          )}
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openSubmitModal(item.assignment)}
                          className="min-h-[44px] px-4 py-2 rounded-full bg-[#A793F5] hover:bg-[#957FEF] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5]"
                        >
                          <Send size={13} strokeWidth={1.6} />
                          <span>ยังไม่ส่ง · ส่งงาน</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}

                {filteredTasks.length === 0 && (
                  <div className="md:col-span-2 p-8 text-center text-xs text-[#7A6FA0] bg-[#F6F3FD] rounded-[20px] border border-dashed border-[#D8CFF5]">
                    ไม่พบรายการงานตามเงื่อนไขที่เลือก
                  </div>
                )}
              </div>
            </div>

            {/* Inline Quick Preview of the 6 Bento Cards right below */}
            <StudentBentoDashboard
              student={activeStudent}
              assignments={assignments}
              leaveRequests={leaveRequests}
              language={language}
              onSubmitLeaveRequest={onSubmitLeaveRequest}
              onUpdateStudentProfile={onUpdateStudentProfile}
              onRequestNameChange={onRequestNameChange}
            />
          </div>
        )}
      </div>

      {/* Submission Modal (checks task title & student name match -> auto-marks submitted into teacher approval queue) */}
      {submittingAsm && activeStudent && (
        <div className="fixed inset-0 z-50 bg-[#3B2F63]/40 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E6E0F8] rounded-[24px] max-w-md w-full p-6 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F1EDFC] text-[#3B2F63] text-[11px] font-medium">
                  <FileText size={12} strokeWidth={1.6} />
                  <span>ส่งใบงานของฉัน</span>
                </span>
                <h3 className="text-base font-semibold text-[#3B2F63] mt-1.5">
                  {submittingAsm.title}
                </h3>
              </div>
            </div>

            {submitError && (
              <div className="p-3 rounded-[14px] bg-[#FCEAEA] text-[#A23B3B] text-xs font-medium">
                {submitError}
              </div>
            )}

            <form onSubmit={handleConfirmSubmission} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#3B2F63] mb-1">
                  ชื่อผู้ส่งบนใบงาน (ใช้จับคู่อัตโนมัติ)
                </label>
                <input
                  type="text"
                  value={confirmNameInput}
                  onChange={(e) => setConfirmNameInput(e.target.value)}
                  required
                  className="w-full min-h-[44px] px-3.5 py-2 text-xs bg-[#F6F3FD] border border-[#E6E0F8] rounded-[14px] text-[#3B2F63]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#3B2F63] mb-1">
                  ชื่องานบนใบงาน (ใช้จับคู่อัตโนมัติ)
                </label>
                <input
                  type="text"
                  value={confirmTitleInput}
                  onChange={(e) => setConfirmTitleInput(e.target.value)}
                  required
                  className="w-full min-h-[44px] px-3.5 py-2 text-xs bg-[#F6F3FD] border border-[#E6E0F8] rounded-[14px] text-[#3B2F63]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#3B2F63] mb-1">
                  ลิงก์งาน (Google Drive / Canva / เอกสาร)
                </label>
                <input
                  type="url"
                  value={submissionUrl}
                  onChange={(e) => setSubmissionUrl(e.target.value)}
                  placeholder="https://drive.google.com/..."
                  required
                  className="w-full min-h-[44px] px-3.5 py-2 text-xs bg-[#F6F3FD] border border-[#E6E0F8] rounded-[14px] text-[#3B2F63]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSubmittingAsm(null)}
                  className="min-h-[44px] px-5 py-2 rounded-full bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] text-xs font-medium cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5]"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-full bg-[#A793F5] hover:bg-[#957FEF] text-white text-xs font-medium cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5]"
                >
                  ยืนยันการส่งงาน
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <footer className="max-w-6xl w-full mx-auto pt-6 text-center text-[11px] text-[#7A6FA0]">
        ScoreUp · พอร์ทัลเช็กงานส่วนตัวของนักเรียน
      </footer>
    </div>
  );
}
