import React, { useState } from 'react';
import { Student, Assignment, ParentContactLog, ClassAlert, getSmartAssignmentStatus } from '../types';
import { 
  AlertTriangle, 
  AlertCircle, 
  BookOpen, 
  PhoneCall, 
  Mail, 
  Calendar, 
  History, 
  PlusCircle, 
  CheckCircle,
  HelpCircle,
  TrendingDown, 
  UserX,
  MessageSquare,
  ShieldCheck,
  Eye,
  EyeOff,
  Trash2,
  Copy,
  ClipboardCheck,
  Minus,
  Plus,
  FileText
} from 'lucide-react';

import { Language, translations } from '../lib/translations';
import { getSchoolDateString } from '../lib/dateUtils';

interface AlertsManagerProps {
  students: Student[];
  assignments: Assignment[];
  contactLogs: ParentContactLog[];
  addContactLog: (studentId: string, type: 'Phone Call' | 'Email' | 'In-person Meeting', reason: string, summary: string, outcome: string) => void;
  deleteContactLog: (id: string) => void;
  onNavigate: (tab: string, itemDetailId?: string) => void;
  preselectedStudentId?: string; // Optional student pre-loaded in contact form
  language?: Language;
  readAlertIds?: string[];
  deletedAlertIds?: string[];
  onMarkAlertRead?: (id: string, isRead: boolean) => void;
  onDeleteReadAlerts?: () => void;
  onDeleteAllAlerts?: () => void;
  onDeleteAlert?: (id: string) => void;
  defaultMissingLimit?: number;
}

export default function AlertsManager({
  students,
  assignments,
  contactLogs,
  addContactLog,
  deleteContactLog,
  onNavigate,
  preselectedStudentId = '',
  language = 'th',
  readAlertIds = [],
  deletedAlertIds = [],
  onMarkAlertRead,
  onDeleteReadAlerts,
  onDeleteAllAlerts,
  onDeleteAlert,
  defaultMissingLimit = 2
}: AlertsManagerProps) {
  const t = translations[language];
  
  // Log contact form state
  const [formStudentId, setFormStudentId] = useState(preselectedStudentId || (students[0]?.id || ''));
  const [contactType, setContactType] = useState<'Phone Call' | 'Email' | 'In-person Meeting'>('Phone Call');
  const [contactReason, setContactReason] = useState('');
  const [contactSummary, setContactSummary] = useState('');
  const [contactOutcome, setContactOutcome] = useState('');
  const [formSuccess, setFormSuccess] = useState(false);
  const [showLogForm, setShowLogForm] = useState(!!preselectedStudentId);
  const [showOutreachHistory, setShowOutreachHistory] = useState(false);
  const [missingLimit, setMissingLimit] = useState<number>(defaultMissingLimit);
  const [copiedWeeklySummary, setCopiedWeeklySummary] = useState<boolean>(false);
  const [formError, setFormError] = useState<string>('');
  const [confirmClearAll, setConfirmClearAll] = useState<boolean>(false);

  React.useEffect(() => {
    setMissingLimit(defaultMissingLimit);
  }, [defaultMissingLimit]);

  // Sync form state if props change (like when clicking "Quick Log Contact" from student profile)
  React.useEffect(() => {
    if (preselectedStudentId) {
      setFormStudentId(preselectedStudentId);
      setShowLogForm(true);
    }
  }, [preselectedStudentId]);

  // Live Auto-Generated Alerts logic:
  // 1. Low scores alert: Only shown for students with NO progress history AND frequent absences
  const lowScoreAlerts: ClassAlert[] = [];
  // 2. Chronic absences: Only shown for students with NO progress history AND frequent absences
  const attendanceAlerts: ClassAlert[] = [];

  students.forEach(student => {
    const submittedCount = Object.values(student.assignmentStatuses).filter(st => st === 'submitted' || st === 'late').length;
    const absCount = Object.values(student.attendance).filter(st => st === 'absent').length;

    // Filter: Only students with NO submission history and frequent absences (absent >= 1)
    const hasNoSubmissions = submittedCount === 0;
    const hasFrequentAbsences = absCount > 0;

    if (hasNoSubmissions && hasFrequentAbsences) {
      const scoreAlertId = `alert-score-${student.id}`;
      if (!deletedAlertIds.includes(scoreAlertId)) {
        lowScoreAlerts.push({
          id: scoreAlertId,
          studentId: student.id,
          studentName: student.name,
          type: 'low_score',
          severity: 'high',
          message: language === 'th' ? 'ไม่มีประวัติการส่งงานเลย' : 'No Assignment Submission History',
          description: language === 'th' 
            ? 'ไม่พบประวัติการส่งชิ้นงานหรือข้อมูลความคืบหน้าสะสมใดๆ ในทุกชิ้นงานในระบบ สมควรประสานงานติดต่อทันที' 
            : 'No assignments have been completed or graded in the system. Recommend reaching out immediately.'
        });
      }

      const absAlertId = `alert-abs-${student.id}`;
      if (!deletedAlertIds.includes(absAlertId)) {
        attendanceAlerts.push({
          id: absAlertId,
          studentId: student.id,
          studentName: student.name,
          type: 'frequent_absences',
          severity: 'high',
          message: language === 'th' ? `ขาดเรียนเป็นประจำ (สะสม ${absCount} ครั้ง)` : `${absCount} Absences Recorded`,
          description: language === 'th' 
            ? 'ประวัติเสี่ยงต่อพฤติกรรมขาดเรียนเชิงสถิติสะสมเมื่อเทียบกับทำแนียบทะเบียนชั้นเรียนหลัก' 
            : 'Risk of chronic absenteeism. Check in directly with student/parent.'
        });
      }
    }
  });

  const totalAlerts = lowScoreAlerts.length + attendanceAlerts.length;

  // Students exceeding missingLimit, sorted descending by missing count
  const studentsOverMissingLimit = React.useMemo(() => {
    return students
      .map((student) => {
        const missingAsms = assignments.filter(
          (asm) => getSmartAssignmentStatus(student, asm.id) === 'missing'
        );
        return {
          student,
          missingCount: missingAsms.length,
          missingTitles: missingAsms.map((a) => a.title)
        };
      })
      .filter((entry) => entry.missingCount > missingLimit)
      .sort((a, b) => b.missingCount - a.missingCount || a.student.name.localeCompare(b.student.name));
  }, [students, assignments, missingLimit]);

  // In-app Weekly Alerts Summary text (strictly local, copyable, never emailed/transmitted externally)
  const weeklySummaryData = React.useMemo(() => {
    const today = new Date();
    const weekAgo = new Date(today);
    weekAgo.setDate(today.getDate() - 7);
    const fmt = (d: Date) => getSchoolDateString(d);

    const recentLogs = contactLogs.filter((log) => {
      if (!log.date) return false;
      return log.date >= fmt(weekAgo);
    });

    const totalMissingAcrossClass = students.reduce((acc, s) => {
      return acc + assignments.filter((a) => getSmartAssignmentStatus(s, a.id) === 'missing').length;
    }, 0);

    const topStudentsLines = studentsOverMissingLimit
      .slice(0, 8)
      .map(
        (item, idx) =>
          `${idx + 1}. ${item.student.name} (${item.student.className || '-'} เลขที่ ${item.student.rollNo ?? '-'}) — ค้างส่ง ${item.missingCount} ชิ้น`
      );

    const textTh = [
      `สรุปแจ้งเตือนประจำสัปดาห์ (${fmt(weekAgo)} ถึง ${fmt(today)})`,
      `----------------------------------------`,
      `• นักเรียนงานค้างเกินเกณฑ์ (> ${missingLimit} ชิ้น): ${studentsOverMissingLimit.length} คน`,
      `• งานค้างส่งรวมทุกห้องเรียน: ${totalMissingAcrossClass} รายการ`,
      `• แจ้งเตือนเร่งด่วน (ไม่ส่งงาน/ขาดเรียน): ${totalAlerts} รายการ`,
      `• บันทึกการติดตามในรอบ 7 วันล่าสุด: ${recentLogs.length} รายการ`,
      ``,
      topStudentsLines.length > 0
        ? `รายชื่อนักเรียนที่ควรติดตามเร่งด่วน (เรียงจากงานค้างมากไปน้อย):\n${topStudentsLines.join('\n')}`
        : `ไม่มีนักเรียนที่งานค้างเกินเกณฑ์ ${missingLimit} ชิ้นในสัปดาห์นี้`,
      ``,
      `(ข้อความนี้สร้างภายในแอป ScoreUp เท่านั้น ไม่มีการส่งข้อมูลนักเรียนออกภายนอก)`
    ].join('\n');

    const textEn = [
      `Weekly Classroom Alerts Summary (${fmt(weekAgo)} to ${fmt(today)})`,
      `----------------------------------------`,
      `- Students exceeding missingLimit (> ${missingLimit}): ${studentsOverMissingLimit.length}`,
      `- Total missing submissions: ${totalMissingAcrossClass}`,
      `- Active priority flags: ${totalAlerts}`,
      `- Outreach logs in past 7 days: ${recentLogs.length}`,
      ``,
      studentsOverMissingLimit.length > 0
        ? `Top Students Requiring Follow-up:\n${studentsOverMissingLimit
            .slice(0, 8)
            .map((item, idx) => `${idx + 1}. ${item.student.name} (${item.student.className || '-'}) — ${item.missingCount} missing`)
            .join('\n')}`
        : `No students exceed missingLimit (${missingLimit}) this week.`
    ].join('\n');

    return {
      recentLogsCount: recentLogs.length,
      totalMissingAcrossClass,
      summaryText: language === 'th' ? textTh : textEn
    };
  }, [students, assignments, contactLogs, studentsOverMissingLimit, missingLimit, totalAlerts, language]);

  const handleCopyWeeklySummary = async () => {
    try {
      await navigator.clipboard.writeText(weeklySummaryData.summaryText);
      setCopiedWeeklySummary(true);
      setTimeout(() => setCopiedWeeklySummary(false), 2500);
    } catch {
      // Fallback for restricted clipboard contexts
      const textarea = document.createElement('textarea');
      textarea.value = weeklySummaryData.summaryText;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedWeeklySummary(true);
      setTimeout(() => setCopiedWeeklySummary(false), 2500);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!contactReason.trim() || !contactSummary.trim() || !contactOutcome.trim()) {
      setFormError(language === 'th' ? 'กรุณากรอกข้อมูลการติดตามให้ครบทุกช่อง' : 'Please fill out all contact fields.');
      return;
    }

    addContactLog(formStudentId, contactType, contactReason, contactSummary, contactOutcome);
    
    // reset
    setContactReason('');
    setContactSummary('');
    setContactOutcome('');
    setFormSuccess(true);
    setTimeout(() => setFormSuccess(false), 3000);
  };

  return (
    <div className={`grid grid-cols-1 ${showOutreachHistory ? 'lg:grid-cols-3' : 'lg:grid-cols-1'} gap-6`} id="alerts-and-reports-view-root">
      
      {/* LEFT & CENTER COLUMN: LIVE ALERTS AND THE LOGGING ACTION */}
      <div className={`${showOutreachHistory ? 'lg:col-span-2' : ''} space-y-6`}>
        
        {/* Title overview info */}
        <div className="bg-white p-5 sm:p-6 rounded-[28px] border border-[#E7E0D8] shadow-[0_12px_32px_rgba(58,51,64,0.08)] flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-lg sm:text-xl font-semibold text-[#3A3340] flex items-center gap-2">
              <ShieldCheck className="text-[#3A2E7A]" size={20} />
              {language === 'th' ? 'ระบบติดตามความคืบหน้าและแจ้งเตือนนักเรียน' : 'Classroom Alerts & Follow-up Portal'}
            </h1>
            <p className="text-xs text-[#948C99] mt-0.5">
              {language === 'th'
                ? 'ติดตามนักเรียนที่งานค้างเกินเกณฑ์ พร้อมสรุปรายสัปดาห์แบบคัดลอกข้อความในแอป'
                : 'Track students above missingLimit and copy weekly alerts locally'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowLogForm(!showLogForm)}
              className="px-4 py-2.5 bg-[#3A2E7A] hover:bg-[#2D2363] text-white text-xs font-medium rounded-full flex items-center gap-2 transition-all cursor-pointer"
            >
              <PlusCircle size={15} />
              <span>{showLogForm ? (language === 'th' ? 'ปิดฟอร์มติดตาม' : 'Close Form') : (language === 'th' ? 'บันทึกการติดตามนักเรียน' : 'Log Communication')}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowOutreachHistory(!showOutreachHistory)}
              className={`px-4 py-2.5 text-xs font-medium rounded-full flex items-center gap-2 transition-all cursor-pointer border ${
                showOutreachHistory
                  ? 'bg-[#FFC978] text-[#3A3340] border-[#F0B865]'
                  : 'bg-[#E8E0FF] hover:bg-[#DDD2FF] text-[#3A2E7A] border-[#DCD2FA]'
              }`}
            >
              <History size={15} />
              <span>
                {showOutreachHistory
                  ? (language === 'th' ? 'ซ่อนประวัติการติดต่อ' : 'Hide History')
                  : (language === 'th' ? 'ประวัติการติดต่อ' : 'Outreach Feed')}
              </span>
              {contactLogs.length > 0 && (
                <span className="bg-[#3A2E7A] text-white text-[10px] font-semibold px-2 py-0.5 rounded-full inline-block tabular-nums">
                  {contactLogs.length}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Balanced 2-Column Bento Row: Missing-Limit Ranking & Weekly In-App Copyable Summary */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
          {/* Card A: Students exceeding missingLimit (sorted descending) */}
          <div className="xl:col-span-7 h-full bg-white rounded-[28px] p-5 sm:p-6 border border-[#E7E0D8] shadow-[0_12px_32px_rgba(58,51,64,0.08)] flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F4EFEA] pb-3.5">
                <div>
                  <h2 className="text-base font-semibold text-[#3A3340] flex items-center gap-2">
                    <AlertTriangle size={17} className="text-[#FF7A59]" />
                    <span>{language === 'th' ? 'นักเรียนงานค้างเกินเกณฑ์ (เรียงมากไปน้อย)' : 'Missing Work Above Limit (Descending)'}</span>
                  </h2>
                  <p className="text-xs text-[#948C99] mt-0.5">
                    {language === 'th'
                      ? `แสดงผู้ที่มีงานค้างส่งมากกว่า ${missingLimit} ชิ้น (${studentsOverMissingLimit.length} คน)`
                      : `Students with more than ${missingLimit} missing assignments (${studentsOverMissingLimit.length})`}
                  </p>
                </div>

                {/* missingLimit numeric stepper */}
                <div className="flex items-center gap-1.5 bg-[#FFF8F1] border border-[#E7E0D8] rounded-full px-3 py-1">
                  <span className="text-[11px] text-[#948C99] mr-1">
                    {language === 'th' ? 'เกณฑ์ missingLimit:' : 'missingLimit:'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setMissingLimit((v) => Math.max(0, v - 1))}
                    className="w-6 h-6 rounded-full bg-white hover:bg-[#E8E0FF] text-[#3A2E7A] flex items-center justify-center border border-[#E7E0D8] cursor-pointer"
                    title="ลดเกณฑ์"
                  >
                    <Minus size={12} />
                  </button>
                  <input
                    type="number"
                    min={0}
                    max={assignments.length}
                    value={missingLimit}
                    onChange={(e) => setMissingLimit(Math.max(0, Number(e.target.value) || 0))}
                    className="w-10 text-center text-xs font-semibold text-[#3A3340] bg-white rounded-full border border-[#E7E0D8] py-0.5 tabular-nums outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setMissingLimit((v) => Math.min(assignments.length, v + 1))}
                    className="w-6 h-6 rounded-full bg-white hover:bg-[#E8E0FF] text-[#3A2E7A] flex items-center justify-center border border-[#E7E0D8] cursor-pointer"
                    title="เพิ่มเกณฑ์"
                  >
                    <Plus size={12} />
                  </button>
                </div>
              </div>

              <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                {studentsOverMissingLimit.length === 0 ? (
                  <div className="py-10 text-center bg-[#C9F0DE]/45 rounded-[20px] text-xs font-medium text-[#2E6B50]">
                    {language === 'th'
                      ? `ไม่มีนักเรียนที่มีงานค้างส่งเกิน ${missingLimit} ชิ้น`
                      : `No students exceed ${missingLimit} missing assignments.`}
                  </div>
                ) : (
                  studentsOverMissingLimit.map((entry, idx) => (
                    <div
                      key={entry.student.id}
                      className="p-3 bg-[#FFF8F1] hover:bg-[#F4EFEA] border border-[#E7E0D8] rounded-[18px] flex items-center justify-between gap-3 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-7 h-7 rounded-full bg-[#FFE6DF] text-[#FF7A59] text-xs font-semibold flex items-center justify-center shrink-0 tabular-nums">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => onNavigate('students', entry.student.id)}
                            className="text-xs sm:text-sm font-medium text-[#3A3340] hover:text-[#3A2E7A] truncate block text-left cursor-pointer"
                          >
                            {entry.student.name}
                          </button>
                          <p className="text-[11px] text-[#948C99] truncate">
                            {entry.student.className || '-'} · {language === 'th' ? `เลขที่ ${entry.student.rollNo ?? '-'}` : `No. ${entry.student.rollNo ?? '-'}`} · {entry.missingTitles.slice(0, 2).join(', ')}{entry.missingTitles.length > 2 ? ` +${entry.missingTitles.length - 2}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="px-3 py-1 rounded-full bg-[#FFE6DF] text-[#C44827] text-xs font-medium tabular-nums whitespace-nowrap">
                          {language === 'th' ? `ค้าง ${entry.missingCount} ชิ้น` : `${entry.missingCount} missing`}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setFormStudentId(entry.student.id);
                            setContactReason(
                              language === 'th'
                                ? `ติดตามงานค้างส่ง ${entry.missingCount} ชิ้นของ ${entry.student.name}`
                                : `Follow-up on ${entry.missingCount} missing assignments for ${entry.student.name}`
                            );
                            setShowLogForm(true);
                          }}
                          className="px-3 py-1 rounded-full bg-[#E8E0FF] hover:bg-[#DDD2FF] text-[#3A2E7A] text-[11px] font-medium cursor-pointer transition-colors"
                        >
                          {language === 'th' ? 'บันทึกติดตาม' : 'Log'}
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Card B: In-App Weekly Alerts Summary (Copyable text, NO external email sending) */}
          <div className="xl:col-span-5 h-full bg-[#E8E0FF] rounded-[28px] p-5 sm:p-6 border border-[#DCD2FA] shadow-[0_12px_32px_rgba(58,51,64,0.08)] flex flex-col justify-between space-y-4">
            <div className="space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-[#3A2E7A] flex items-center gap-2">
                    <FileText size={17} className="text-[#3A2E7A]" />
                    <span>{language === 'th' ? 'สรุปแจ้งเตือนรายสัปดาห์' : 'Weekly Alerts Summary'}</span>
                  </h2>
                  <p className="text-[11px] text-[#3A2E7A]/75 mt-0.5">
                    {language === 'th' ? 'แสดงผลในแอปเท่านั้น (ไม่ส่งอีเมลออกภายนอก)' : 'In-app summary only (no external email sent)'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleCopyWeeklySummary}
                  className={`px-4 py-2 rounded-full text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-all shrink-0 ${
                    copiedWeeklySummary
                      ? 'bg-[#2E6B50] text-white'
                      : 'bg-[#3A2E7A] hover:bg-[#2D2363] text-white'
                  }`}
                >
                  {copiedWeeklySummary ? <ClipboardCheck size={14} /> : <Copy size={14} />}
                  <span>
                    {copiedWeeklySummary
                      ? (language === 'th' ? 'คัดลอกแล้ว' : 'Copied')
                      : (language === 'th' ? 'คัดลอกข้อความ' : 'Copy Text')}
                  </span>
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="bg-white rounded-[16px] p-2.5 text-center">
                  <span className="text-base font-semibold text-[#FF7A59] tabular-nums block">{studentsOverMissingLimit.length}</span>
                  <span className="text-[10px] text-[#948C99]">{language === 'th' ? 'เกินเกณฑ์' : 'Over Limit'}</span>
                </div>
                <div className="bg-white rounded-[16px] p-2.5 text-center">
                  <span className="text-base font-semibold text-[#3A2E7A] tabular-nums block">{weeklySummaryData.totalMissingAcrossClass}</span>
                  <span className="text-[10px] text-[#948C99]">{language === 'th' ? 'งานค้างรวม' : 'Missing Total'}</span>
                </div>
                <div className="bg-white rounded-[16px] p-2.5 text-center">
                  <span className="text-base font-semibold text-[#2E6B50] tabular-nums block">{weeklySummaryData.recentLogsCount}</span>
                  <span className="text-[10px] text-[#948C99]">{language === 'th' ? 'ติดตาม 7 วัน' : '7d Logs'}</span>
                </div>
              </div>

              <pre className="w-full bg-white rounded-[18px] p-3.5 text-[11px] text-[#3A3340] whitespace-pre-wrap leading-relaxed max-h-[195px] overflow-y-auto select-all border border-[#DCD2FA]">
                {weeklySummaryData.summaryText}
              </pre>
            </div>

            <p className="text-[11px] text-[#3A2E7A] bg-white/75 px-3.5 py-2 rounded-[14px]">
              {language === 'th'
                ? 'ปลอดภัย: ข้อมูลนักเรียนประมวลผลภายในเบราว์เซอร์เท่านั้น ไม่มีการส่งอีเมลหรือส่งข้อมูลออกภายนอก'
                : 'Private: Generated locally in-app. No student data is transmitted externally.'}
            </p>
          </div>
        </div>

        {/* Dynamic Alerts List Block */}
        <div className="bg-white p-5 sm:p-6 rounded-[28px] border border-[#E7E0D8] shadow-[0_12px_32px_rgba(58,51,64,0.08)]">
          <div className="flex items-center justify-between border-b border-[#F0EEFF] pb-3 mb-4 flex-wrap gap-2">
            <div>
              <h2 className="text-md font-bold text-[#4A4A68] flex items-center gap-1.5">
                <AlertTriangle size={18} className="text-[#D6336C]" />
                <span>Triggered Classroom Flag Alerts</span>
              </h2>
              <p className="text-[11px] text-gray-400 mt-0.5">Calculated in real-time from grades and attendance ledgers</p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {/* Delete Read Alerts Button */}
              {onDeleteReadAlerts && (
                <button
                  type="button"
                  onClick={onDeleteReadAlerts}
                  disabled={readAlertIds.filter(id => [...lowScoreAlerts, ...attendanceAlerts].some(a => a.id === id)).length === 0}
                  className={`px-3 py-1 text-[10px] font-bold rounded-xl border transition-all flex items-center gap-1.5 cursor-pointer shadow-xs ${
                    readAlertIds.filter(id => [...lowScoreAlerts, ...attendanceAlerts].some(a => a.id === id)).length > 0
                      ? 'bg-[#FFF0F6] hover:bg-[#FFE5F0] text-[#D6336C] hover:text-[#B81D53] border-rose-200'
                      : 'bg-gray-50 text-gray-400 border-gray-200 cursor-not-allowed opacity-50'
                  }`}
                  id="delete-read-alerts-alertsmanager"
                  title={language === 'th' ? 'ลบเฉพาะแจ้งเตือนที่กดอ่านแล้ว' : 'Delete only read alerts'}
                >
                  <Trash2 size={11} />
                  <span>{language === 'th' ? 'ลบที่อ่านแล้ว' : 'Clear Read'}</span>
                </button>
              )}

              {/* Delete All Alerts Button (inline confirmation, no window.confirm) */}
              {onDeleteAllAlerts && (
                <button
                  type="button"
                  onClick={() => {
                    if (!confirmClearAll) {
                      setConfirmClearAll(true);
                      setTimeout(() => setConfirmClearAll(false), 3500);
                      return;
                    }
                    onDeleteAllAlerts();
                    setConfirmClearAll(false);
                  }}
                  disabled={totalAlerts === 0}
                  className={`px-3.5 py-1.5 text-[11px] font-medium rounded-full border transition-all flex items-center gap-1.5 cursor-pointer ${
                    totalAlerts > 0
                      ? confirmClearAll
                        ? 'bg-[#C44827] text-white border-[#C44827]'
                        : 'bg-[#FF7A59] hover:bg-[#EE6847] text-white border-[#FF7A59]'
                      : 'bg-[#F4EFEA] text-[#948C99] border-[#E7E0D8] cursor-not-allowed opacity-60'
                  }`}
                  id="delete-all-alerts-alertsmanager"
                  title={language === 'th' ? 'ลบแจ้งเตือนทั้งหมดทันที' : 'Delete all active alerts'}
                >
                  <Trash2 size={11} />
                  <span>
                    {confirmClearAll
                      ? (language === 'th' ? 'คลิกอีกครั้งเพื่อยืนยัน' : 'Click again to confirm')
                      : (language === 'th' ? 'ลบแจ้งเตือนทั้งหมด' : 'Clear All')}
                  </span>
                </button>
              )}

              <span className="font-mono text-xs bg-[#FFF0F6] text-[#D6336C] border border-[#FFDEEB] font-bold px-2.5 py-0.5 rounded-lg shrink-0">
                {totalAlerts} Active Flags
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            
            {/* Low scores subcolumn */}
            <div className="space-y-3">
              <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wide flex items-center gap-1">
                <TrendingDown size={14} className="text-[#D6336C]" />
                Performance Alerts ({lowScoreAlerts.length})
              </h3>

              {lowScoreAlerts.map(alt => {
                const isRead = readAlertIds.includes(alt.id);
                return (
                  <div 
                    key={alt.id}
                    className={`p-4 rounded-3xl border flex flex-col justify-between transition-all ${
                      isRead
                        ? 'bg-gray-50/50 border-gray-200/60 opacity-75 shadow-none'
                        : 'bg-white border-[#FFDEEB] shadow-xs'
                    }`}
                  >
                    <div>
                      <div className="flex justify-between items-start gap-1">
                        <span 
                          onClick={() => onNavigate('students', alt.studentId)}
                          className={`text-xs font-bold text-[#2D2D3A] hover:underline cursor-pointer ${isRead ? 'line-through text-gray-400 font-medium' : ''}`}
                        >
                          {alt.studentName}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onMarkAlertRead && onMarkAlertRead(alt.id, !isRead)}
                            className="p-1 rounded-lg transition-all bg-white hover:bg-rose-100 border border-[#FFDEEB] text-gray-400 hover:text-gray-600 cursor-pointer"
                            title={isRead ? (language === 'th' ? 'ทำเครื่องหมายว่ายังไม่ได้อ่าน' : 'Mark as unread') : (language === 'th' ? 'ทำเครื่องหมายว่าอ่านแล้ว' : 'Mark as read')}
                          >
                            {isRead ? <Eye size={12} /> : <EyeOff size={12} />}
                          </button>
                          <span className="text-[8px] bg-white/60 text-[#D6336C] font-extrabold px-1.5 py-0.5 rounded border border-[#FFDEEB]">
                            GRADE WARNING
                          </span>
                        </div>
                      </div>
                      <p className={`text-xs font-bold mt-1.5 font-mono ${isRead ? 'text-gray-400 line-through' : 'text-[#D6336C]'}`}>{alt.message}</p>
                      <p className="text-[11px] text-gray-500 mt-1">{alt.description}</p>
                    </div>
                    <button
                      onClick={() => {
                        setFormStudentId(alt.studentId);
                        setContactReason(language === 'th' ? `อีเมลติดตามผลการเรียนกับ ${alt.studentName}` : `Direct email outreach to ${alt.studentName} regarding academic standing`);
                        setContactType('Email');
                        setShowLogForm(true);
                        window.scrollTo({ top: 120, behavior: 'smooth' });
                      }}
                      className="text-left text-[10px] text-[#7C6CC7] font-bold mt-3 hover:underline"
                    >
                      {language === 'th' ? '📧 ส่งอีเมลติดตามตัวนักเรียนโดยตรง' : '📧 Send Student Direct Email'} &rarr;
                    </button>
                  </div>
                );
              })}

              {lowScoreAlerts.length === 0 && (
                <div className="py-8 text-center text-gray-400 text-xs border border-dashed border-[#F0EEFF] rounded-[2rem]">
                  🟩 No critical grade warnings!
                </div>
              )}
            </div>

            {/* Attendance threats subcolumn */}
            <div className="space-y-3">
              <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wide flex items-center gap-1">
                <UserX size={14} className="text-amber-600" />
                Attendance Warnings ({attendanceAlerts.length})
              </h3>

              {attendanceAlerts.map(alt => {
                const isRead = readAlertIds.includes(alt.id);
                return (
                  <div 
                    key={alt.id}
                    className={`p-4 rounded-3xl border flex flex-col justify-between transition-all ${
                      isRead
                        ? 'bg-gray-50/50 border-gray-200/60 opacity-75 shadow-none'
                        : 'bg-white border-[#FFF3BF] shadow-xs'
                    }`}
                  >
                    <div>
                      <div className="flex justify-between items-start gap-1">
                        <span 
                          onClick={() => onNavigate('students', alt.studentId)}
                          className={`text-xs font-bold text-[#2D2D3A] hover:underline cursor-pointer ${isRead ? 'line-through text-gray-400 font-medium' : ''}`}
                        >
                          {alt.studentName}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onMarkAlertRead && onMarkAlertRead(alt.id, !isRead)}
                            className="p-1 rounded-lg transition-all bg-white hover:bg-amber-100 border border-[#FFF3BF] text-gray-400 hover:text-gray-600 cursor-pointer"
                            title={isRead ? (language === 'th' ? 'ทำเครื่องหมายว่ายังไม่ได้อ่าน' : 'Mark as unread') : (language === 'th' ? 'ทำเครื่องหมายว่าอ่านแล้ว' : 'Mark as read')}
                          >
                            {isRead ? <Eye size={12} /> : <EyeOff size={12} />}
                          </button>
                          <span className="text-[8px] bg-white/60 text-amber-800 font-extrabold px-1.5 py-0.5 rounded border border-[#FFF3BF]">
                            ABSENTEEISM
                          </span>
                        </div>
                      </div>
                      <p className={`text-xs font-bold mt-1.5 font-mono ${isRead ? 'text-gray-400 line-through' : 'text-amber-800'}`}>{alt.message}</p>
                      <p className="text-[11px] text-gray-500 mt-1">{alt.description}</p>
                    </div>
                    <button
                      onClick={() => {
                        setFormStudentId(alt.studentId);
                        setContactReason(language === 'th' ? `อีเมลสอบถามสาเหตุการขาดเรียนของ ${alt.studentName}` : `Direct email outreach to ${alt.studentName} regarding absenteeism`);
                        setContactType('Email');
                        setShowLogForm(true);
                        window.scrollTo({ top: 120, behavior: 'smooth' });
                      }}
                      className="text-left text-[10px] text-[#7C6CC7] font-bold mt-3 hover:underline"
                    >
                      {language === 'th' ? '📧 ส่งอีเมลติดตามตัวนักเรียนโดยตรง' : '📧 Send Student Direct Email'} &rarr;
                    </button>
                  </div>
                );
              })}

              {attendanceAlerts.length === 0 && (
                <div className="py-8 text-center text-gray-400 text-xs border border-dashed border-[#F0EEFF] rounded-[2rem]">
                  🟩 No chronic absence warnings!
                </div>
              )}
            </div>

          </div>
        </div>

        {/* Dynamic Log Parent Outreach Form Drawer */}
        {showLogForm && (
          <div className="bg-white/45 backdrop-blur-md p-4 sm:p-6 rounded-3xl sm:rounded-[2.5rem] border border-white/50 shadow-md transition-all duration-300" id="contact-log-drawer-form">
            <h2 className="text-sm font-bold text-[#2D2D3A] flex items-center gap-2 mb-4">
              <MessageSquare size={16} className="text-[#7C6CC7]" />
              {language === 'th' ? 'บันทึกการส่งอีเมล / ประสานงานติดตามนักเรียนโดยตรง' : 'Direct Student Communication Form'}
            </h2>

            <form onSubmit={handleFormSubmit} className="space-y-4">
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Select Student */}
                <div>
                  <label className="block text-[10px] font-bold text-gray-400 uppercase">
                    {language === 'th' ? 'นักเรียนเป้าหมาย' : 'Target Student'}
                  </label>
                  <select
                    value={formStudentId}
                    onChange={e => setFormStudentId(e.target.value)}
                    className="w-full text-xs p-2.5 mt-1 bg-[#F8F7FF] border border-[#F0EEFF] rounded-xl focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#7C6CC7] font-semibold text-[#4A4A68]"
                  >
                    {students.map(s => {
                      const submittedCount = Object.values(s.assignmentStatuses).filter(st => st === 'submitted' || st === 'late').length;
                      return (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.studentId}) {language === 'th' ? `— ส่งงานแล้ว ${submittedCount} คราว` : `— Sent ${submittedCount} assignments`}
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* Outreach Modality */}
                <div>
                  <label className="block text-[10px] font-bold text-gray-400 uppercase">
                    {language === 'th' ? 'ช่องทางการติดต่อ (เน้นอีเมลนักเรียน)' : 'Outreach Modality'}
                  </label>
                  <div className="flex gap-2 mt-1">
                    {(['Email', 'Phone Call', 'In-person Meeting'] as const).map(type => {
                      const isActive = contactType === type;
                      return (
                        <button
                          key={type}
                          type="button"
                          onClick={() => setContactType(type)}
                          className={`flex-1 text-[10px] font-bold py-2 rounded-xl border text-center whitespace-nowrap transition-all ${
                            isActive 
                              ? 'bg-[#7C6CC7] text-white border-[#7C6CC7] shadow-xs' 
                              : 'bg-[#F8F7FF] text-gray-500 border-[#F0EEFF] hover:bg-white'
                          }`}
                        >
                          {type === 'Email' ? '📧 Email (หลัก)' : type === 'Phone Call' ? '📞 Call (สำรอง)' : '🤝 Intersect'}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Outreach Reason */}
              <div>
                <label className="block text-[10px] font-bold text-gray-400 uppercase">
                  {language === 'th' ? 'สาเหตุการติดตาม' : 'Brief Reason'}
                </label>
                <input
                  type="text"
                  value={contactReason}
                  onChange={e => setContactReason(e.target.value)}
                  placeholder={language === 'th' ? 'เช่น ส่งอีเมลทวงถามงานค้างและการบ้านวิชา 31101' : 'e.g. Sent email follow-up regarding missing work for course 31101'}
                  className="w-full text-xs p-2.5 mt-1 bg-[#F8F7FF] border border-[#F0EEFF] focus:bg-white rounded-xl focus:outline-none focus:ring-1 focus:ring-[#7C6CC7] text-[#2D2D3A] font-medium"
                  required
                />
              </div>

              {/* Discussion Summary */}
              <div>
                <label className="block text-[10px] font-bold text-gray-400 uppercase">
                  {language === 'th' ? 'ผลลัพธ์การติดต่อหานักเรียนโดยตรง' : 'Discussion/Email Summary'}
                </label>
                <textarea
                  rows={3}
                  value={contactSummary}
                  onChange={e => setContactSummary(e.target.value)}
                  placeholder={language === 'th' ? 'สรุปเนื้อหาจากการติดต่อพูดคุยหรือข้อมูลใบตอบรับที่ส่งผ่านทางอีเมลของนักเรียน...' : 'Summarize response or correspondence via active student email address...'}
                  className="w-full text-xs p-2.5 mt-1 bg-[#F8F7FF] border border-[#F0EEFF] focus:bg-white rounded-xl focus:outline-none focus:ring-1 focus:ring-[#7C6CC7] text-[#2D2D3A] font-medium animate-none"
                  required
                />
              </div>

              {/* Conversation Outcome */}
              <div>
                <label className="block text-[10px] font-bold text-gray-400 uppercase">
                  {language === 'th' ? 'แผนการติดตามผลงานและกำหนดส่งงานใหม่' : 'Actionable Outcome & Follow-up'}
                </label>
                <input
                  type="text"
                  value={contactOutcome}
                  onChange={e => setContactOutcome(e.target.value)}
                  placeholder={language === 'th' ? 'เช่น นักเรียนได้รับอีเมลแล้ว แจ้งว่าจะรีบเคลียร์ใบงานส่งภายในวันศุกร์นี้' : 'e.g. Student acknowledged via email, promised to submit all missing work by this Friday'}
                  className="w-full text-xs p-2.5 mt-1 bg-[#F8F7FF] border border-[#F0EEFF] focus:bg-white rounded-xl focus:outline-none focus:ring-1 focus:ring-[#7C6CC7] text-[#2D2D3A] font-medium"
                  required
                />
              </div>

              {formError && (
                <p className="text-[#9F3664] text-xs font-normal flex items-center gap-1 justify-center">
                  <AlertCircle size={14} /> {formError}
                </p>
              )}

              {formSuccess && (
                <p className="text-[#27AE60] text-xs font-bold flex items-center gap-1 justify-center animate-pulse">
                  <CheckCircle size={14} /> {language === 'th' ? 'บันทึกการส่งอีเมล/ประสานงานนักเรียนเรียบร้อยแล้ว!' : 'Direct student communication log registered successfully!'}
                </p>
              )}

              <div className="flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setShowLogForm(false)}
                  className="px-4.5 py-2 hover:bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-400 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4.5 py-2 bg-[#7C6CC7] hover:bg-[#6c5bb5] text-white text-xs font-bold rounded-xl shadow-xs transition-colors"
                >
                  Publish Log Entry
                </button>
              </div>

            </form>
          </div>
        )}

      </div>

      {/* RIGHT COLUMN: HISTORIC COMMUNICATION FEED TIMELINE */}
      {showOutreachHistory && (
        <div className="lg:col-span-1 space-y-4">
          <div className="bg-white/45 backdrop-blur-md p-4 sm:p-5 rounded-3xl sm:rounded-[2.5rem] border border-white/50 shadow-md h-[650px] flex flex-col transition-all duration-300 hover:scale-[1.012] hover:-translate-y-0.5 hover:shadow-lg" id="communication-timeline-pane">
            
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <History size={16} className="text-[#7C6CC7]" />
                <h2 className="text-sm font-extrabold text-[#2D2D3A]">Outreach History Feed</h2>
              </div>
              <button
                onClick={() => setShowOutreachHistory(false)}
                className="text-[10px] text-gray-400 hover:text-gray-600 font-extrabold cursor-pointer border border-gray-200 hover:border-gray-300 px-2 py-0.5 rounded-lg transition-all"
              >
                {language === 'th' ? 'ซ่อน ✕' : 'Close ✕'}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-4 pr-1">
              {contactLogs.map((log, index) => {
                const isCall = log.type === 'Phone Call';
                const isEmail = log.type === 'Email';

                return (
                  <div 
                    key={log.id} 
                    className="relative pl-6 pb-2 border-l border-indigo-100 last:border-none group"
                  >
                    {/* Circle Timeline bullet node */}
                    <div className={`absolute -left-1.5 top-1 h-3 w-3 rounded-full border border-white flex items-center justify-center ${
                      isCall ? 'bg-indigo-500' : isEmail ? 'bg-sky-500' : 'bg-amber-500'
                    }`} />

                    {/* Body Content */}
                    <div className="bg-[#F8F7FF] rounded-3xl border border-[#F0EEFF] p-4 hover:shadow-xs transition-shadow">
                      <div className="flex justify-between items-start gap-1">
                        <span className="text-[10px] text-gray-400 font-mono flex items-center gap-1">
                          <Calendar size={10} /> {log.date}
                        </span>
                        <button
                          title="Delete entry"
                          onClick={() => {
                            if (confirm("Delete this communication entry?")) {
                              deleteContactLog(log.id);
                            }
                          }}
                          className="opacity-0 group-hover:opacity-100 text-[#A0A0B8] hover:text-[#D6336C] text-[10px] font-bold transition-opacity cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>

                      <h4 className="text-xs font-bold text-[#2D2D3A] mt-1">{log.studentName}</h4>
                      <p className="text-[10px] text-[#7C6CC7] font-bold mt-1 flex items-center gap-1">
                        <span>{log.type === 'Phone Call' ? '📞' : log.type === 'Email' ? '📧' : '🤝'}</span>
                        <span>{log.type} // {log.reason}</span>
                      </p>

                      <p className="text-[11px] text-zinc-500 mt-2 italic">"{log.summary}"</p>

                      <div className="mt-3 pt-2.5 border-t border-dashed border-[#F0EEFF]">
                        <span className="text-[9px] text-[#27AE60] font-extrabold uppercase tracking-wider block">Outcome Achieved:</span>
                        <p className="text-[11px] text-[#27AE60] font-semibold mt-0.5">{log.outcome}</p>
                      </div>
                    </div>
                  </div>
                );
              })}

              {contactLogs.length === 0 && (
                <div className="py-24 text-center text-gray-400 text-xs">
                  💬 Parent communication feeds are currently empty. Use the outreach form above to initiate contact logs!
                </div>
              )}
            </div>

            <div className="pt-2 border-t text-[10px] text-right text-gray-400">
              System timestamp: Active
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
