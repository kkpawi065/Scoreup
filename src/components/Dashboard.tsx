import React, { useState, useMemo } from 'react';
import {
  Student,
  Assignment,
  ClassAlert,
  AttendanceStatus,
  AssignmentStatus,
  LeaveRequest,
  SubmissionApprovalItem,
  TeacherNotification,
  MAX_WORKSHEET_POINTS,
  clampStudentScore,
  getSmartAssignmentStatus
} from '../types';
import {
  Users,
  BookOpen,
  Check,
  CheckCircle2,
  XCircle,
  Bell,
  CalendarOff,
  ClipboardCheck,
  ExternalLink,
  UserCheck,
  CalendarCheck,
  QrCode,
  Award,
  LayoutGrid
} from 'lucide-react';
import { Language } from '../lib/translations';
import { isSafeHttpUrl } from '../lib/appSettings';

interface DashboardProps {
  students: Student[];
  assignments: Assignment[];
  alerts: ClassAlert[];
  leaveRequests: LeaveRequest[];
  approvalQueue: SubmissionApprovalItem[];
  teacherNotifications: TeacherNotification[];
  updateAttendance: (studentId: string, date: string, status: AttendanceStatus) => void;
  selectedDate: string;
  onNavigate: (tab: string, itemDetailId?: string) => void;
  language?: Language;
  globalSearchTerm?: string;
  onApproveLeave: (leaveId: string) => void;
  onRejectLeave: (leaveId: string) => void;
  onApproveSubmission: (approvalId: string, finalScore: number) => void;
  onRejectSubmission: (approvalId: string) => void;
  onApproveNameChange: (studentId: string) => void;
  onRejectNameChange: (studentId: string) => void;
  onMarkAllNotificationsRead?: () => void;
  saveAllChanges?: (silent?: boolean) => void;
  jvNextUrl?: string;
  // Kept for backward compatibility with existing callers
  readAlertIds?: string[];
  onMarkAlertRead?: (id: string, isRead: boolean) => void;
  onDeleteReadAlerts?: () => void;
  onDeleteAlert?: (id: string) => void;
  onSyncFromGoogleSheet?: (customUrl?: string) => Promise<void>;
  isSyncing?: boolean;
  syncStatusMsg?: { type: 'success' | 'error'; text: string } | null;
  updateStudentScore?: (studentId: string, assignmentId: string, score: number) => void;
  updateStudentAssignmentStatus?: (studentId: string, assignmentId: string, status: AssignmentStatus) => void;
  onTriggerGlobalPush?: (message: string, name: string, type: string, id: string) => void;
  onResetToRealClassState?: () => void;
}

export default function Dashboard({
  students,
  assignments,
  leaveRequests,
  approvalQueue,
  teacherNotifications,
  selectedDate,
  onNavigate,
  language = 'th',
  globalSearchTerm = '',
  onApproveLeave,
  onRejectLeave,
  onApproveSubmission,
  onRejectSubmission,
  onApproveNameChange,
  onRejectNameChange,
  onMarkAllNotificationsRead,
  saveAllChanges,
  jvNextUrl
}: DashboardProps) {
  const [selectedRoom, setSelectedRoom] = useState<string>('all');
  const [approvalScores, setApprovalScores] = useState<Record<string, number>>({});

  // Only count active (non-hidden) students
  const visibleStudents = useMemo(
    () => students.filter((s) => !s.isHidden),
    [students]
  );

  const availableClasses = useMemo(
    () => Array.from(new Set(visibleStudents.map((s) => s.className).filter(Boolean))).sort() as string[],
    [visibleStudents]
  );

  const filteredStudents = useMemo(() => {
    const q = globalSearchTerm.trim().toLowerCase();
    return visibleStudents.filter((s) => {
      if (selectedRoom !== 'all' && s.className !== selectedRoom) return false;
      if (q && !s.name.toLowerCase().includes(q) && !s.studentId.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [visibleStudents, selectedRoom, globalSearchTerm]);

  // 1. สรุปวันนี้: นักเรียนทั้งหมด, งานที่ส่งทั้งหมด, รอการตรวจ
  const pendingQueueItems = useMemo(
    () => approvalQueue.filter((item) => item.status === 'pending'),
    [approvalQueue]
  );

  const todaySummary = useMemo(() => {
    let submittedSlots = 0;
    let notSubmittedSlots = 0;
    let awaitingReviewSlots = 0;

    filteredStudents.forEach((s) => {
      assignments.forEach((a) => {
        const st = getSmartAssignmentStatus(s, a.id, a);
        const hasLink = !!s.submissionLinks?.[a.id]?.trim();
        if (st === 'submitted' || st === 'late') {
          submittedSlots++;
        } else if (st === 'pending' && hasLink) {
          submittedSlots++;
          awaitingReviewSlots++;
        } else {
          notSubmittedSlots++;
        }
      });
    });

    const totalSlots = submittedSlots + notSubmittedSlots;
    const waitingReview = Math.max(pendingQueueItems.length, awaitingReviewSlots);
    const completionPct = totalSlots > 0 ? Math.round((submittedSlots / totalSlots) * 100) : 0;

    // Daily attendance breakdown for quick context
    let presentToday = 0;
    filteredStudents.forEach((s) => {
      const st = s.attendance?.[selectedDate] ?? 'present';
      if (st === 'present') presentToday++;
    });

    return {
      totalStudents: filteredStudents.length,
      submittedSlots,
      notSubmittedSlots,
      waitingReview,
      totalSlots,
      completionPct,
      presentToday
    };
  }, [filteredStudents, assignments, pendingQueueItems.length, selectedDate]);

  // 2. ความคืบหน้าแต่ละใบงาน (Individual Worksheet Progress)
  const worksheetProgress = useMemo(() => {
    const totalStudentsCount = filteredStudents.length;
    const denominator = Math.max(1, totalStudentsCount);
    const palette = [
      {
        barColor: 'bg-[#A793F5]',
        tileClass: 'bg-[#F1EDFC] hover:bg-[#E7E0FA] border-[#DCD3F8]',
        accentText: 'text-[#3B2F63]'
      },
      {
        barColor: 'bg-[#5CC497]',
        tileClass: 'bg-[#EAF8F1] hover:bg-[#DCF3E7] border-[#CBEFE0]',
        accentText: 'text-[#246347]'
      },
      {
        barColor: 'bg-[#F4AC58]',
        tileClass: 'bg-[#FFF4E0] hover:bg-[#FCEBD0] border-[#F8DFB2]',
        accentText: 'text-[#8A5310]'
      },
      {
        barColor: 'bg-[#6BA8E8]',
        tileClass: 'bg-[#E8F3FE] hover:bg-[#DCEBFC] border-[#CFE5FC]',
        accentText: 'text-[#255B8F]'
      },
      {
        barColor: 'bg-[#F08AB2]',
        tileClass: 'bg-[#FCEAF2] hover:bg-[#F9DCE9] border-[#F7D1E2]',
        accentText: 'text-[#9F3664]'
      }
    ];

    return assignments.map((asm, idx) => {
      const done = filteredStudents.filter((s) => {
        const st = getSmartAssignmentStatus(s, asm.id, asm);
        return st === 'submitted' || st === 'late' || (st === 'pending' && !!s.submissionLinks?.[asm.id]);
      }).length;
      const pct = totalStudentsCount > 0 ? Math.round((done / denominator) * 100) : 0;
      const style = palette[idx % palette.length];
      return {
        id: asm.id,
        index: idx + 1,
        title: asm.title,
        subject: asm.subject,
        done,
        total: totalStudentsCount,
        pct,
        ...style
      };
    });
  }, [filteredStudents, assignments]);

  const worksheetSummary = useMemo(() => {
    const totalDone = worksheetProgress.reduce((sum, item) => sum + item.done, 0);
    const totalTarget = worksheetProgress.reduce((sum, item) => sum + item.total, 0);
    const avgPct = totalTarget > 0 ? Math.round((totalDone / totalTarget) * 100) : 0;
    return { totalDone, totalTarget, avgPct };
  }, [worksheetProgress]);

  // 3. Pending Leave Requests & Pending Name Change Requests
  const pendingLeaves = useMemo(
    () => leaveRequests.filter((l) => l.status === 'pending'),
    [leaveRequests]
  );

  const pendingNameChanges = useMemo(
    () => visibleStudents.filter((s) => s.pendingNameChange?.status === 'pending'),
    [visibleStudents]
  );

  const unreadNotificationsCount = useMemo(
    () => teacherNotifications.filter((n) => !n.isRead).length,
    [teacherNotifications]
  );

  const quickActions = [
    {
      id: 'qr-attendance',
      tab: 'attendance',
      label: language === 'th' ? 'เช็กชื่อ QR' : 'QR Attendance',
      sublabel: language === 'th' ? `${todaySummary.presentToday}/${todaySummary.totalStudents} มาเรียน` : `${todaySummary.presentToday}/${todaySummary.totalStudents} present`,
      icon: QrCode,
      badgeClass: 'bg-[#A793F5] text-white',
      cardClass: 'bg-[#F1EDFC] hover:bg-[#E7E0FA] border-[#DCD3F8]'
    },
    {
      id: 'assignments',
      tab: 'assignments',
      label: language === 'th' ? 'จัดการใบงาน' : 'Assignments',
      sublabel: language === 'th' ? `${assignments.length} ชิ้นงาน` : `${assignments.length} tasks`,
      icon: BookOpen,
      badgeClass: 'bg-[#5CC497] text-white',
      cardClass: 'bg-[#EAF8F1] hover:bg-[#DCF3E7] border-[#CBEFE0]'
    },
    {
      id: 'students',
      tab: 'students',
      label: language === 'th' ? 'รายชื่อนักเรียน' : 'Students',
      sublabel: language === 'th' ? `${todaySummary.totalStudents} คน` : `${todaySummary.totalStudents} active`,
      icon: Users,
      badgeClass: 'bg-[#F4AC58] text-white',
      cardClass: 'bg-[#FFF4E0] hover:bg-[#FCEBD0] border-[#F8DFB2]'
    },
    {
      id: 'grades',
      tab: 'grades',
      label: language === 'th' ? 'สมุดคะแนน' : 'Gradebook',
      sublabel: language === 'th' ? `${todaySummary.completionPct}% ส่งแล้ว` : `${todaySummary.completionPct}% done`,
      icon: Award,
      badgeClass: 'bg-[#F08AB2] text-white',
      cardClass: 'bg-[#FCEAF2] hover:bg-[#F9DCE9] border-[#F7D1E2]'
    }
  ];

  const focusRingClass =
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5] focus-visible:ring-offset-2 focus-visible:ring-offset-white';

  return (
    <div className="space-y-5" id="dashboard-view-root">
      {/* Compact Top Control Bar */}
      <div className="bg-white rounded-[24px] p-4 sm:p-5 border border-[#E6E0F8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-semibold text-[#3B2F63] flex items-center gap-2">
            <LayoutGrid size={18} strokeWidth={1.6} className="text-[#A793F5]" />
            <span>{language === 'th' ? 'ภาพรวมห้องเรียน' : 'Classroom Overview'}</span>
          </h2>
          <p className="text-xs text-[#7A6FA0] mt-0.5 tabular-nums">
            {language === 'th'
              ? `วันที่ ${selectedDate} · ติดตามงาน บทที่ 1 คิวอนุมัติคะแนน และคำขอลาออนไลน์`
              : `Date ${selectedDate} · Track submissions, Chapter 1 progress, approval queue, and leaves`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedRoom}
            onChange={(e) => setSelectedRoom(e.target.value)}
            aria-label={language === 'th' ? 'เลือกห้องเรียน' : 'Select room'}
            className="min-h-[44px] px-4 py-2 rounded-full bg-[#F1EDFC] border border-[#E6E0F8] text-xs font-medium text-[#3B2F63] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5] cursor-pointer"
          >
            <option value="all">{language === 'th' ? 'ทุกห้องเรียน' : 'All Rooms'}</option>
            {availableClasses.map((room) => (
              <option key={room} value={room}>
                {language === 'th' ? `ห้อง ${room}` : `Room ${room}`}
              </option>
            ))}
          </select>

          {jvNextUrl && isSafeHttpUrl(jvNextUrl) && (
            <a
              href={jvNextUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-4 py-2 rounded-full bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] text-xs font-medium inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5]"
              title="ลิงก์ระบบเช็กชื่อเดิมของโรงเรียน (เฉพาะครู)"
            >
              <ExternalLink size={14} strokeWidth={1.6} />
              <span>JVNext</span>
            </a>
          )}
        </div>
      </div>

      {/* BENTO GRID: One Large Hero Card (left, spans 2 rows) + Smaller Cards around it */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* LARGE CARD (Primary Bento Anchor): สรุปวันนี้ + คิวอนุมัติคะแนนอัตโนมัติ */}
        <section
          className="lg:col-span-7 lg:row-span-2 bg-white border border-[#E6E0F8] rounded-[28px] p-5 sm:p-6 flex flex-col justify-between space-y-5"
          id="teacher-card-today-summary"
          aria-label={language === 'th' ? 'สรุปวันนี้และคิวตรวจงาน' : "Today's Summary and Approval Queue"}
        >
          <div className="space-y-5">
            {/* Large Card Header */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg sm:text-xl font-semibold text-[#3B2F63] flex items-center gap-2">
                  <ClipboardCheck size={20} strokeWidth={1.6} className="text-[#A793F5]" />
                  <span>{language === 'th' ? 'สรุปวันนี้และคิวตรวจงาน' : "Today's Summary & Review Queue"}</span>
                </h3>
                <p className="text-xs text-[#7A6FA0] mt-0.5 tabular-nums">
                  {language === 'th'
                    ? `มาเรียนวันนี้ ${todaySummary.presentToday}/${todaySummary.totalStudents} คน · ใบงานละ ${MAX_WORKSHEET_POINTS} คะแนน`
                    : `Present today ${todaySummary.presentToday}/${todaySummary.totalStudents} · Max ${MAX_WORKSHEET_POINTS} pts per task`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('students')}
                className={`min-h-[44px] px-4 py-2 rounded-full bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] text-xs font-medium cursor-pointer transition-colors shrink-0 ${focusRingClass}`}
              >
                {language === 'th' ? 'จัดการนักเรียน' : 'Students'}
              </button>
            </div>

            {/* 3 Summary Stat Tiles inside Large Card */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => onNavigate('students')}
                className={`min-h-[44px] bg-[#E8F3FE] hover:bg-[#DCEBFC] border border-[#CFE5FC] rounded-[20px] p-4 text-left transition-colors cursor-pointer ${focusRingClass}`}
              >
                <span className="text-xs font-medium text-[#255B8F] block">
                  {language === 'th' ? 'นักเรียนทั้งหมด' : 'Total Students'}
                </span>
                <span className="text-2xl sm:text-3xl font-semibold text-[#3B2F63] tabular-nums block mt-1">
                  {todaySummary.totalStudents}
                </span>
                <span className="text-[11px] text-[#255B8F]/80 mt-1 block">
                  {language === 'th' ? 'คน (ที่ใช้งาน)' : 'active students'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('assignments')}
                className={`min-h-[44px] bg-[#EAF8F1] hover:bg-[#DCF3E7] border border-[#CBEFE0] rounded-[20px] p-4 text-left transition-colors cursor-pointer ${focusRingClass}`}
              >
                <span className="text-xs font-medium text-[#246347] block">
                  {language === 'th' ? 'งานที่ส่งทั้งหมด' : 'Submitted Work'}
                </span>
                <span className="text-2xl sm:text-3xl font-semibold text-[#3B2F63] tabular-nums block mt-1">
                  {todaySummary.submittedSlots}
                </span>
                <span className="text-[11px] text-[#246347]/80 mt-1 block tabular-nums">
                  {todaySummary.completionPct}% {language === 'th' ? 'ของทั้งหมด' : 'of total'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('assignments')}
                className={`min-h-[44px] bg-[#FFF4E0] hover:bg-[#FCEBD0] border border-[#F8DFB2] rounded-[20px] p-4 text-left transition-colors cursor-pointer ${focusRingClass}`}
              >
                <span className="text-xs font-medium text-[#8A5310] block">
                  {language === 'th' ? 'รอการตรวจ' : 'Pending Review'}
                </span>
                <span className="text-2xl sm:text-3xl font-semibold text-[#3B2F63] tabular-nums block mt-1">
                  {todaySummary.waitingReview}
                </span>
                <span className="text-[11px] text-[#8A5310]/80 mt-1 block">
                  {language === 'th' ? 'คิวอนุมัติคะแนน' : 'in approval queue'}
                </span>
              </button>
            </div>

            {/* Work Breakdown Strip */}
            <div className="grid grid-cols-3 gap-2.5 pt-1">
              <div className="p-3 rounded-[16px] bg-[#EAF8F1] border border-[#CBEFE0] text-center">
                <span className="text-[11px] font-medium text-[#246347] block">
                  {language === 'th' ? 'ส่งแล้ว' : 'Submitted'}
                </span>
                <span className="text-lg font-semibold text-[#246347] tabular-nums">{todaySummary.submittedSlots}</span>
              </div>
              <div className="p-3 rounded-[16px] bg-[#FCEAF2] border border-[#F7D1E2] text-center">
                <span className="text-[11px] font-medium text-[#9F3664] block">
                  {language === 'th' ? 'ยังไม่ส่ง' : 'Missing'}
                </span>
                <span className="text-lg font-semibold text-[#9F3664] tabular-nums">{todaySummary.notSubmittedSlots}</span>
              </div>
              <div className="p-3 rounded-[16px] bg-[#F1EDFC] border border-[#DCD3F8] text-center">
                <span className="text-[11px] font-medium text-[#3B2F63] block">
                  {language === 'th' ? 'รออนุมัติ' : 'Pending'}
                </span>
                <span className="text-lg font-semibold text-[#3B2F63] tabular-nums">{pendingQueueItems.length}</span>
              </div>
            </div>

            {/* Teacher Approval Queue */}
            <div className="space-y-2.5" id="teacher-card-work-summary">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#3B2F63]">
                  {language === 'th'
                    ? `คิวอนุมัติคะแนนอัตโนมัติ (${pendingQueueItems.length})`
                    : `Auto-Matched Approval Queue (${pendingQueueItems.length})`}
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('grades')}
                  className={`min-h-[44px] px-3 py-2 rounded-full text-xs font-medium text-[#3B2F63] hover:bg-[#F1EDFC] transition-colors cursor-pointer ${focusRingClass}`}
                >
                  {language === 'th' ? 'ไปที่สมุดคะแนน →' : 'Gradebook →'}
                </button>
              </div>

              {pendingQueueItems.length === 0 ? (
                <div className="p-6 rounded-[18px] bg-[#F6F3FD] border border-dashed border-[#D8CFF5] text-center text-xs text-[#7A6FA0]">
                  {language === 'th'
                    ? 'ยังไม่มีงานส่งใหม่ที่รอการอนุมัติในคิว'
                    : 'No pending submissions in queue'}
                </div>
              ) : (
                <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                  {pendingQueueItems.map((item) => {
                    const currentScore =
                      approvalScores[item.id] !== undefined
                        ? approvalScores[item.id]
                        : Math.min(MAX_WORKSHEET_POINTS, item.suggestedScore);
                    return (
                      <div
                        key={item.id}
                        className="p-4 rounded-[18px] bg-[#FAFAFD] border border-[#E6E0F8] space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-semibold text-[#3B2F63] truncate">
                              {item.studentName} ({item.studentCode})
                            </p>
                            <p className="text-[11px] text-[#7A6FA0] truncate mt-0.5">
                              {item.assignmentTitle} · ส่งเมื่อ {item.submittedAt}
                            </p>
                          </div>
                          <span
                            className={`text-[11px] font-medium px-2.5 py-1 rounded-full shrink-0 ${
                              item.autoMatched
                                ? 'bg-[#EAF8F1] text-[#246347]'
                                : 'bg-[#FFF4E0] text-[#8A5310]'
                            }`}
                          >
                            {item.autoMatched ? 'ชื่อและงานตรงกัน' : 'รอตรวจชื่อ/งาน'}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            {isSafeHttpUrl(item.submissionUrl) && (
                              <a
                                href={item.submissionUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="min-h-[44px] px-3 py-2 rounded-full bg-white border border-[#E6E0F8] text-xs font-medium text-[#3B2F63] hover:bg-[#F1EDFC] inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5]"
                              >
                                <span>เปิดชิ้นงาน</span>
                                <ExternalLink size={12} strokeWidth={1.6} />
                              </a>
                            )}
                            <div className="min-h-[44px] flex items-center gap-1.5 bg-white px-3 py-1.5 rounded-full border border-[#E6E0F8]">
                              <span className="text-[11px] text-[#7A6FA0]">คะแนน:</span>
                              <input
                                type="number"
                                min={0}
                                max={MAX_WORKSHEET_POINTS}
                                aria-label="Score"
                                value={currentScore}
                                onChange={(e) => {
                                  const clamped = clampStudentScore(Number(e.target.value), MAX_WORKSHEET_POINTS);
                                  setApprovalScores((prev) => ({ ...prev, [item.id]: clamped }));
                                }}
                                className="w-8 text-center text-xs font-mono font-semibold text-[#3B2F63] bg-transparent outline-none"
                              />
                              <span className="text-[11px] text-[#7A6FA0]">/5</span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onApproveSubmission(item.id, currentScore)}
                              className={`min-h-[44px] px-4 py-2 rounded-full bg-[#A793F5] hover:bg-[#957FEF] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${focusRingClass}`}
                            >
                              <Check size={14} strokeWidth={1.6} />
                              <span>อนุมัติใช้คะแนน</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onRejectSubmission(item.id)}
                              className={`min-h-[44px] px-4 py-2 rounded-full bg-[#FCEAF2] hover:bg-[#F9DCE9] text-[#9F3664] text-xs font-medium cursor-pointer transition-colors ${focusRingClass}`}
                            >
                              ส่งกลับ
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E6E0F8]">
            <button
              type="button"
              onClick={() => onNavigate('assignments')}
              className={`min-h-[44px] px-4 py-2 rounded-full text-xs font-medium text-[#3B2F63] hover:bg-[#F1EDFC] cursor-pointer transition-colors ${focusRingClass}`}
            >
              {language === 'th' ? 'จัดการสถานะใบงานทั้งหมด →' : 'Manage All Assignments →'}
            </button>
            {saveAllChanges && (
              <button
                type="button"
                onClick={() => saveAllChanges(false)}
                className={`min-h-[44px] px-5 py-2 rounded-full bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] text-xs font-medium cursor-pointer transition-colors ${focusRingClass}`}
              >
                {language === 'th' ? 'บันทึกข้อมูล' : 'Save Changes'}
              </button>
            )}
          </div>
        </section>

        {/* SMALLER CARD 1 (Top-Right): Quick Actions 2x2 Grid of Tiles with 40px Colored Icon Badge + Label */}
        <section
          className="lg:col-span-5 bg-white border border-[#E6E0F8] rounded-[28px] p-5 sm:p-6 flex flex-col justify-between space-y-4"
          id="teacher-card-quick-actions"
          aria-label={language === 'th' ? 'การดำเนินการด่วน' : 'Quick Actions'}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-[#3B2F63]">
                {language === 'th' ? 'การดำเนินการด่วน' : 'Quick Actions'}
              </h3>
              <p className="text-xs text-[#7A6FA0] mt-0.5">
                {language === 'th' ? 'เข้าสู่เครื่องมือที่ใช้บ่อยได้ทันที' : 'Jump directly to daily classroom tools'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {quickActions.map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.id}
                  type="button"
                  onClick={() => onNavigate(action.tab)}
                  className={`min-h-[44px] p-3.5 rounded-[20px] border flex flex-col items-start gap-2.5 text-left transition-colors cursor-pointer ${action.cardClass} ${focusRingClass}`}
                >
                  <span
                    className={`w-10 h-10 rounded-[12px] flex items-center justify-center shrink-0 ${action.badgeClass}`}
                    aria-hidden="true"
                  >
                    <Icon size={20} strokeWidth={1.7} />
                  </span>
                  <div className="min-w-0 w-full">
                    <span className="text-xs sm:text-sm font-medium text-[#3B2F63] block truncate">
                      {action.label}
                    </span>
                    <span className="text-[11px] text-[#7A6FA0] block truncate mt-0.5 tabular-nums">
                      {action.sublabel}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* SMALLER CARD 2 (Bottom-Right): ความคืบหน้าแต่ละใบงาน */}
        <section
          className="lg:col-span-5 bg-white border border-[#E6E0F8] rounded-[28px] p-5 sm:p-6 flex flex-col justify-between space-y-4"
          id="teacher-card-chapter1-progress"
          aria-label={language === 'th' ? 'ความคืบหน้าแต่ละใบงาน' : 'Worksheet Progress'}
        >
          <div className="flex items-center justify-between gap-2 border-b border-[#F1EDFC] pb-3">
            <div>
              <h3 className="text-base font-semibold text-[#3B2F63] flex items-center gap-2">
                <span className="w-8 h-8 rounded-[10px] bg-[#EAF8F1] text-[#246347] flex items-center justify-center shrink-0">
                  <BookOpen size={16} strokeWidth={1.7} />
                </span>
                <span>{language === 'th' ? 'ความคืบหน้าแต่ละใบงาน' : 'Worksheet Progress'}</span>
              </h3>
              <p className="text-xs text-[#7A6FA0] mt-0.5 tabular-nums">
                {language === 'th'
                  ? `ทั้งหมด ${assignments.length} ใบงาน · กดเพื่อดูรายละเอียด`
                  : `${assignments.length} worksheets · Click to view`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('assignments')}
              className={`min-h-[44px] px-4 py-2 rounded-full bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] text-xs font-medium cursor-pointer transition-colors shrink-0 ${focusRingClass}`}
            >
              {language === 'th' ? 'ดูใบงาน' : 'Tasks'}
            </button>
          </div>

          {/* Summary Banner + Per-Worksheet Pastel Tiles */}
          <div className="space-y-3">
            <div className="p-4 rounded-[20px] bg-[#F6F3FD] border border-[#E6E0F8] space-y-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <span className="text-xs font-medium text-[#7A6FA0] block">
                    {language === 'th' ? 'ความคืบหน้าเฉลี่ยทุกใบงาน' : 'Overall Worksheet Average'}
                  </span>
                  <span className="text-[11px] text-[#7A6FA0] tabular-nums">
                    {language === 'th'
                      ? `ส่งแล้วรวม ${worksheetSummary.totalDone}/${worksheetSummary.totalTarget} รายการ`
                      : `${worksheetSummary.totalDone}/${worksheetSummary.totalTarget} completed`}
                  </span>
                </div>
                <span className="text-3xl font-semibold text-[#3B2F63] tabular-nums">
                  {worksheetSummary.avgPct}%
                </span>
              </div>
              <div className="w-full h-2.5 bg-white border border-[#E6E0F8] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#A793F5] rounded-full transition-all duration-300"
                  style={{ width: `${worksheetSummary.avgPct}%` }}
                />
              </div>
            </div>

            {worksheetProgress.length === 0 ? (
              <div className="p-5 rounded-[18px] bg-[#FAFAFD] border border-dashed border-[#D8CFF5] text-xs text-[#7A6FA0] text-center">
                {language === 'th' ? 'ยังไม่มีรายการใบงาน' : 'No worksheets yet'}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[268px] overflow-y-auto pr-1">
                {worksheetProgress.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate('assignments')}
                    className={`min-h-[44px] p-3 rounded-[16px] border text-left flex flex-col justify-between gap-2 transition-colors cursor-pointer ${item.tileClass} ${focusRingClass}`}
                    title={item.title}
                  >
                    <div className="flex items-start justify-between gap-1.5 w-full">
                      <span className={`text-xs font-semibold line-clamp-1 ${item.accentText}`}>
                        {item.index}. {item.title}
                      </span>
                      <span className={`w-2 h-2 rounded-full shrink-0 mt-1 ${item.barColor}`} aria-hidden="true" />
                    </div>

                    <div>
                      <div className="flex items-baseline justify-between gap-1">
                        <span className="text-lg font-semibold text-[#3B2F63] tabular-nums">
                          {item.pct}%
                        </span>
                        <span className={`text-[11px] font-medium tabular-nums ${item.accentText}`}>
                          {item.done}/{item.total}
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-white/80 rounded-full overflow-hidden mt-1">
                        <div
                          className={`h-full ${item.barColor} rounded-full transition-all duration-300`}
                          style={{ width: `${item.pct}%` }}
                        />
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* SECOND ROW OF SMALLER BENTO CARDS: Leave Requests + Notifications & Name Requests */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* SMALLER CARD 3: คำขอลาออนไลน์ */}
        <section
          className="lg:col-span-6 bg-white border border-[#E6E0F8] rounded-[28px] p-5 sm:p-6 flex flex-col justify-between space-y-4"
          id="teacher-card-leaves"
          aria-label={language === 'th' ? 'คำขอลาออนไลน์' : 'Online Leave Requests'}
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-[#F1EDFC] pb-3">
              <div>
                <h3 className="text-base font-semibold text-[#3B2F63] flex items-center gap-2">
                  <span className="w-8 h-8 rounded-[10px] bg-[#FCEAF2] text-[#9F3664] flex items-center justify-center shrink-0">
                    <CalendarOff size={16} strokeWidth={1.7} />
                  </span>
                  <span>{language === 'th' ? 'คำขอลาออนไลน์' : 'Online Leave Requests'}</span>
                </h3>
                <p className="text-xs text-[#7A6FA0] mt-0.5">
                  {language === 'th'
                    ? `ทั้งหมด ${leaveRequests.length} รายการ · รออนุมัติ ${pendingLeaves.length} รายการ`
                    : `${leaveRequests.length} total · ${pendingLeaves.length} pending`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('leaves')}
                className={`min-h-[44px] px-4 py-2 rounded-full bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] text-xs font-medium cursor-pointer transition-colors shrink-0 ${focusRingClass}`}
              >
                {language === 'th' ? 'ดูใบลาทั้งหมด' : 'All Leaves'}
              </button>
            </div>

            {leaveRequests.length === 0 ? (
              <div className="p-4 rounded-[18px] bg-[#FAFAFD] border border-dashed border-[#D8CFF5] text-xs text-[#7A6FA0] text-center">
                {language === 'th' ? 'ยังไม่มีคำขอลาออนไลน์จากนักเรียน' : 'No online leave requests'}
              </div>
            ) : (
              <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                {leaveRequests.slice(0, 6).map((req) => (
                  <div
                    key={req.id}
                    className="p-3.5 rounded-[18px] bg-[#FAFAFD] border border-[#E6E0F8] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-semibold text-[#3B2F63] truncate">{req.studentName}</span>
                        <span className="text-[11px] font-mono text-[#7A6FA0]">({req.studentCode})</span>
                        <span className="text-[11px] font-medium text-[#7A6FA0]">
                          · {req.leaveType === 'sick' ? 'ลาป่วย' : 'ลากิจ'} · {req.date}
                        </span>
                      </div>
                      <p className="text-xs text-[#7A6FA0] mt-0.5 truncate">{req.reason}</p>
                    </div>

                    {req.status === 'pending' ? (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onApproveLeave(req.id)}
                          className={`min-h-[44px] px-3.5 py-2 rounded-full bg-[#A793F5] hover:bg-[#957FEF] text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors ${focusRingClass}`}
                        >
                          <CheckCircle2 size={14} strokeWidth={1.6} />
                          <span>อนุมัติ</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onRejectLeave(req.id)}
                          className={`min-h-[44px] px-3.5 py-2 rounded-full bg-[#FCEAF2] hover:bg-[#F9DCE9] text-[#9F3664] text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors ${focusRingClass}`}
                        >
                          <XCircle size={14} strokeWidth={1.6} />
                          <span>ปฏิเสธ</span>
                        </button>
                      </div>
                    ) : (
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-medium shrink-0 ${
                          req.status === 'approved'
                            ? 'bg-[#EAF8F1] text-[#246347]'
                            : 'bg-[#FCEAF2] text-[#9F3664]'
                        }`}
                      >
                        {req.status === 'approved' ? 'อนุมัติแล้ว' : 'ปฏิเสธแล้ว'}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* SMALLER CARD 4: การแจ้งเตือนและคำขอเปลี่ยนชื่อ */}
        <section
          className="lg:col-span-6 bg-white border border-[#E6E0F8] rounded-[28px] p-5 sm:p-6 flex flex-col justify-between space-y-4"
          id="teacher-card-notifications-leaves"
          aria-label={language === 'th' ? 'การแจ้งเตือนล่าสุด' : 'Recent Notifications'}
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-[#F1EDFC] pb-3">
              <div>
                <h3 className="text-base font-semibold text-[#3B2F63] flex items-center gap-2">
                  <span className="w-8 h-8 rounded-[10px] bg-[#FFF4E0] text-[#8A5310] flex items-center justify-center shrink-0">
                    <Bell size={16} strokeWidth={1.7} />
                  </span>
                  <span>{language === 'th' ? 'การแจ้งเตือนล่าสุด' : 'Recent Notifications'}</span>
                </h3>
                <p className="text-xs text-[#7A6FA0] mt-0.5 tabular-nums">
                  {language === 'th'
                    ? `รออ่าน ${unreadNotificationsCount} รายการ · คำขอเปลี่ยนชื่อ ${pendingNameChanges.length} รายการ`
                    : `${unreadNotificationsCount} unread · ${pendingNameChanges.length} name requests`}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {unreadNotificationsCount > 0 && onMarkAllNotificationsRead && (
                  <button
                    type="button"
                    onClick={onMarkAllNotificationsRead}
                    className={`min-h-[44px] px-4 py-2 rounded-full bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] text-xs font-medium cursor-pointer transition-colors ${focusRingClass}`}
                  >
                    {language === 'th' ? 'อ่านทั้งหมด' : 'Mark Read'}
                  </button>
                )}
              </div>
            </div>

            {/* Pending Student Name Change Requests */}
            {pendingNameChanges.length > 0 && (
              <div className="space-y-2">
                <span className="text-xs font-semibold text-[#255B8F] flex items-center gap-1.5">
                  <UserCheck size={14} strokeWidth={1.6} className="text-[#6BA8E8]" />
                  <span>คำขอเปลี่ยนชื่อนักเรียน ({pendingNameChanges.length})</span>
                </span>
                {pendingNameChanges.map((st) => (
                  <div
                    key={st.id}
                    className="p-3.5 rounded-[18px] bg-[#E8F3FE] border border-[#CFE5FC] flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-medium text-[#3B2F63] block truncate">
                        {st.name} → <strong>{st.pendingNameChange?.requestedName}</strong>
                      </span>
                      <span className="text-[11px] text-[#255B8F]">รหัส {st.studentId}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onApproveNameChange(st.id)}
                        className={`min-h-[44px] px-4 py-2 rounded-full bg-[#A793F5] hover:bg-[#957FEF] text-white text-xs font-medium cursor-pointer transition-colors ${focusRingClass}`}
                      >
                        อนุมัติ
                      </button>
                      <button
                        type="button"
                        onClick={() => onRejectNameChange(st.id)}
                        className={`min-h-[44px] px-4 py-2 rounded-full bg-white hover:bg-[#F6F3FD] border border-[#CFE5FC] text-[#255B8F] text-xs font-medium cursor-pointer transition-colors ${focusRingClass}`}
                      >
                        ปฏิเสธ
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Recent In-App Submission Notifications */}
            {teacherNotifications.length === 0 ? (
              <div className="p-4 rounded-[18px] bg-[#FAFAFD] border border-dashed border-[#D8CFF5] text-xs text-[#7A6FA0] text-center">
                {language === 'th' ? 'ยังไม่มีการแจ้งเตือนใหม่' : 'No recent notifications'}
              </div>
            ) : (
              <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                {teacherNotifications.slice(0, 5).map((notice) => (
                  <div
                    key={notice.id}
                    className={`px-3.5 py-2.5 rounded-[16px] text-xs flex items-center justify-between gap-2 border ${
                      notice.isRead
                        ? 'bg-[#FAFAFD] border-[#E6E0F8] text-[#7A6FA0]'
                        : 'bg-[#FFF4E0] border-[#F8DFB2] text-[#3B2F63]'
                    }`}
                  >
                    <span className="truncate">{notice.message}</span>
                    <span className="text-[10px] font-mono shrink-0 text-[#7A6FA0]">{notice.timestamp}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#F1EDFC]">
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className={`min-h-[44px] px-4 py-2 rounded-full text-xs font-medium text-[#3B2F63] hover:bg-[#F1EDFC] cursor-pointer transition-colors ${focusRingClass}`}
            >
              {language === 'th' ? 'ดูศูนย์แจ้งเตือนและงานค้าง →' : 'View Alerts & Missing →'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className={`min-h-[44px] px-4 py-2 rounded-full bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] text-xs font-medium cursor-pointer inline-flex items-center gap-1.5 transition-colors ${focusRingClass}`}
            >
              <CalendarCheck size={14} strokeWidth={1.6} />
              <span>{language === 'th' ? 'เช็กชื่อรายวัน' : 'Daily Attendance'}</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
