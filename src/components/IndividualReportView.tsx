import React, { useState, useMemo } from 'react';
import { Student, Assignment, ParentContactLog, AttendanceStatus, getSmartAssignmentStatus } from '../types';
import { 
  User, 
  GraduationCap, 
  BookOpen, 
  CalendarCheck, 
  Award, 
  Printer, 
  FileText, 
  Sliders, 
  TrendingUp, 
  TrendingDown, 
  AlertCircle, 
  Mail, 
  Phone, 
  MapPin, 
  Search, 
  CheckCircle, 
  XCircle, 
  Clock, 
  AlertTriangle,
  ChevronRight,
  MessageSquare,
  Sparkles,
  Download,
  Building2
} from 'lucide-react';
import { Language, translations } from '../lib/translations';
import { AppSettings, computeGradeWithSettings } from '../lib/appSettings';
import { StudentAvatar } from './StudentAvatar';

interface IndividualReportViewProps {
  students: Student[];
  assignments: Assignment[];
  contactLogs: ParentContactLog[];
  addContactLog: (
    studentId: string, 
    type: 'Phone Call' | 'Email' | 'In-person Meeting', 
    reason: string, 
    summary: string, 
    outcome: string
  ) => void;
  language?: Language;
  appSettings?: AppSettings;
}

export default function IndividualReportView({
  students,
  assignments,
  contactLogs,
  addContactLog,
  language = 'th',
  appSettings
}: IndividualReportViewProps) {
  const t = translations[language];

  // Filters state
  const [selectedClass, setSelectedClass] = useState<string>('All');
  const [searchTerm, setSearchTerm] = useState<string>('');
  
  // Extract unique classes
  const classesList = useMemo(() => {
    const list = new Set(students.map(s => s.className).filter(Boolean));
    return ['All', ...Array.from(list).sort()];
  }, [students]);

  // Filtered student list for selection panel
  const filteredStudents = useMemo(() => {
    return students.filter(s => {
      const matchClass = selectedClass === 'All' || s.className === selectedClass;
      const matchSearch = s.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          s.studentId.includes(searchTerm);
      return matchClass && matchSearch;
    });
  }, [students, selectedClass, searchTerm]);

  // Selected student state - default to first student in filtered list
  const [selectedStudentId, setSelectedStudentId] = useState<string>(() => {
    return students[0]?.id || '';
  });

  // Ensure current selected student exists, else fallback
  const activeStudent = useMemo(() => {
    const found = students.find(s => s.id === selectedStudentId);
    if (found) return found;
    return filteredStudents[0] || students[0] || null;
  }, [students, selectedStudentId, filteredStudents]);

  // Reset selection if active student gets filtered out
  React.useEffect(() => {
    if (activeStudent && !students.find(s => s.id === activeStudent.id)) {
      const first = filteredStudents[0] || students[0];
      if (first) setSelectedStudentId(first.id);
    }
  }, [filteredStudents, students, activeStudent]);

  // New Contact Log state
  const [isAddingLog, setIsAddingLog] = useState(false);
  const [newLogType, setNewLogType] = useState<'Phone Call' | 'Email' | 'In-person Meeting'>('Phone Call');
  const [newLogReason, setNewLogReason] = useState('');
  const [newLogSummary, setNewLogSummary] = useState('');
  const [newLogOutcome, setNewLogOutcome] = useState('');
  const [csvExportedNotice, setCsvExportedNotice] = useState(false);

  // Save parent contact log
  const handleSaveContactLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStudent) return;
    
    addContactLog(
      activeStudent.id,
      newLogType,
      newLogReason,
      newLogSummary,
      newLogOutcome
    );

    // Reset Form
    setNewLogReason('');
    setNewLogSummary('');
    setNewLogOutcome('');
    setIsAddingLog(false);
  };

  // Detailed calculations for active student
  const stats = useMemo(() => {
    if (!activeStudent) return null;

    // 1. Grade/Score calculation
    let scoredTotal = 0;
    let maxTotal = 0;
    let submittedCount = 0;
    let missingCount = 0;
    let lateCount = 0;
    let pendingCount = 0;

    const gradesBySubject: Record<string, { earned: number; max: number; count: number }> = {};

    assignments.forEach(asm => {
      const score = activeStudent.scores[asm.id];
      const status = getSmartAssignmentStatus(activeStudent, asm.id);

      // Subject classification
      const subj = asm.subject === '31101' ? 'อ31101' : asm.subject === '31209' ? 'อ31209' : asm.subject;
      if (!gradesBySubject[subj]) {
        gradesBySubject[subj] = { earned: 0, max: 0, count: 0 };
      }

      if (status === 'submitted' || status === 'late') {
        const actualScore = score || 0;
        scoredTotal += actualScore;
        maxTotal += asm.maxPoints;
        submittedCount++;
        if (status === 'late') lateCount++;

        gradesBySubject[subj].earned += actualScore;
        gradesBySubject[subj].max += asm.maxPoints;
        gradesBySubject[subj].count++;
      } else if (status === 'missing') {
        maxTotal += asm.maxPoints; // missing counts as 0
        missingCount++;
        
        gradesBySubject[subj].max += asm.maxPoints;
        gradesBySubject[subj].count++;
      } else if (status === 'pending') {
        pendingCount++;
      }
    });

    const averagePercent = maxTotal > 0 ? Math.round((scoredTotal / maxTotal) * 100) : 0;

    // Grade computed using configurable thresholds from Settings
    const computedGrade = computeGradeWithSettings(averagePercent, appSettings?.gradeThresholds);
    const letterGrade = computedGrade.letter;
    const gradeNum = computedGrade.num;
    const gradeColor = computedGrade.text;

    // 2. Attendance calculation
    const attendanceRecord = activeStudent.attendance || {};
    const totalDays = Object.keys(attendanceRecord).length;
    let presentDays = 0;
    let absentDays = 0;
    let lateDays = 0;
    let excusedDays = 0;

    Object.values(attendanceRecord).forEach(status => {
      if (status === 'present') presentDays++;
      else if (status === 'absent') absentDays++;
      else if (status === 'late') lateDays++;
      else if (status === 'excused') excusedDays++;
    });

    const attendanceRate = totalDays > 0 
      ? Math.round(((presentDays + excusedDays + (lateDays * 0.5)) / totalDays) * 100) 
      : 100;

    // 3. Contact logs for this student
    const studentLogs = contactLogs.filter(log => log.studentId === activeStudent.id);

    return {
      averagePercent,
      letterGrade,
      gradeNum,
      gradeColor,
      totalAssignments: assignments.length,
      submittedCount,
      missingCount,
      lateCount,
      pendingCount,
      totalDays,
      presentDays,
      absentDays,
      lateDays,
      excusedDays,
      attendanceRate,
      studentLogs,
      gradesBySubject
    };
  }, [activeStudent, assignments, contactLogs, appSettings]);

  // Export individual student report as UTF-8 BOM CSV
  const handleExportCsv = () => {
    if (!activeStudent || !stats) return;
    const escapeCell = (val: string | number | undefined | null) => {
      const str = String(val ?? '');
      if (/[",\n\r]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const statusLabelTh: Record<string, string> = {
      submitted: 'ส่งแล้ว',
      late: 'ส่งช้า',
      pending: 'รอตรวจ',
      missing: 'ค้างส่ง'
    };

    const lines: string[][] = [
      ['รายงานสรุปผลรายบุคคล (ScoreUp Individual Student Report)'],
      ['ชื่อ-นามสกุล', activeStudent.name, 'รหัสประจำตัว', activeStudent.studentId],
      ['ห้องเรียน', activeStudent.className || '-', 'เลขที่', activeStudent.rollNo ?? '-'],
      ['เกรดเฉลี่ย', stats.letterGrade, 'ร้อยละคะแนนรวม', `${stats.averagePercent}%`],
      ['ส่งงานแล้ว', `${stats.submittedCount + stats.lateCount}/${stats.totalAssignments}`, 'งานค้างส่ง', stats.missingCount],
      ['สรุปเข้าเรียน (มา/ขาด/สาย/ลา)', `${stats.presentDays}/${stats.absentDays}/${stats.lateDays}/${stats.excusedDays}`, 'อัตราเข้าเรียน', `${stats.attendanceRate}%`],
      [],
      ['ลำดับ', 'ชื่องาน', 'รายวิชา', 'กำหนดส่ง', 'สถานะ', 'คะแนนที่ได้', 'คะแนนเต็ม', 'ร้อยละ', 'วันที่ส่ง']
    ];

    assignments.forEach((asm, idx) => {
      const st = getSmartAssignmentStatus(activeStudent, asm.id);
      const sc = activeStudent.scores?.[asm.id];
      const pct = sc !== undefined && asm.maxPoints > 0 ? `${Math.round((sc / asm.maxPoints) * 100)}%` : '-';
      const subDate = activeStudent.submissionDates?.[asm.id] || '-';
      lines.push([
        String(idx + 1),
        asm.title,
        asm.subject,
        asm.dueDate,
        language === 'th' ? (statusLabelTh[st] || st) : st,
        sc !== undefined ? String(sc) : '-',
        String(asm.maxPoints),
        pct,
        subDate
      ]);
    });

    const csvContent = '\uFEFF' + lines.map((row) => row.map(escapeCell).join(',')).join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `student_report_${activeStudent.studentId || activeStudent.id}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setCsvExportedNotice(true);
    setTimeout(() => setCsvExportedNotice(false), 3000);
  };

  // AI-Powered Advisor Advice based on stats
  const aiAdvice = useMemo(() => {
    if (!stats || !activeStudent) return null;

    const advices: string[] = [];
    let priority: 'high' | 'medium' | 'low' = 'low';

    // Attendance Advice
    if (stats.attendanceRate < 80) {
      priority = 'high';
      advices.push(
        language === 'th' 
          ? `อัตราการเข้าเรียนต่ำกว่าเกณฑ์ (${stats.attendanceRate}%) ขาดเรียน ${stats.absentDays} ครั้ง ควรประสานผู้ปกครองเพื่อร่วมติดตามสาเหตุและเฝ้าระวังอย่างใกล้ชิด`
          : `Attendance rate is below the threshold (${stats.attendanceRate}% with ${stats.absentDays} absences). Recommend counselor or parent coordination to address root causes.`
      );
    } else if (stats.attendanceRate < 90) {
      priority = 'medium';
      advices.push(
        language === 'th'
          ? `การเข้าเรียนอยู่ในเกณฑ์ปานกลาง พบประวัติเข้าเรียนสาย ${stats.lateDays} ครั้ง ควรเน้นย้ำระเบียบวินัยการตรงต่อเวลา`
          : `Attendance is moderate, but notice ${stats.lateDays} late entries. Encourage timely arrival to avoid missing core instructions.`
      );
    }

    // Assignment/Performance Advice
    if (stats.missingCount > 0) {
      priority = 'high';
      advices.push(
        language === 'th'
          ? `มีงานค้างสะสม ${stats.missingCount} ชิ้น ส่งผลกระทบต่อคะแนนสะสมปัจจุบัน (${stats.averagePercent}%) ควรนัดหมายเพื่อส่งงานอย่างเร่งด่วน`
          : `Outstanding homework items: ${stats.missingCount}. This impacts current class grade. Recommend scheduling a review session to clear pending work.`
      );
    }

    if (stats.averagePercent < 60) {
      priority = 'high';
      advices.push(
        language === 'th'
          ? `คะแนนเฉลี่ยรวมอยู่ในเกณฑ์ที่ต้องเฝ้าระวังและดูแลเป็นพิเศษ (${stats.averagePercent}%) นักเรียนต้องการความช่วยเหลือในทักษะพื้นฐาน แนะนำระบบเพื่อนช่วยเรียน (Peer-tutoring) หรือปรับปรุงชิ้นงานให้เหมาะสม`
          : `Average score is in the critical range (${stats.averagePercent}%). Student requires assistance with fundamental objectives. Recommend peer-tutoring or learning adaptations.`
      );
    } else if (stats.averagePercent >= 85) {
      advices.push(
        language === 'th'
          ? `ผลการเรียนดีเยี่ยมเป็นเลิศ (${stats.averagePercent}%) มีความเข้าใจเนื้อหาในระดับสูง ควรส่งเสริมบทบาทผู้นำกลุ่ม หรือมอบหมายโจทย์ท้าทายเพิ่มเติมเพื่อพัฒนาศักยภาพอย่างต่อเนื่อง`
          : `Outstanding academic performance (${stats.averagePercent}%)! Demonstrates mastery of subjects. Recommend group leader roles or advanced extension tasks.`
      );
    }

    // General praise/summary if everything is fine
    if (advices.length === 0) {
      advices.push(
        language === 'th'
          ? `นักเรียนมีผลการเรียนและการปฏิบัติตนดีเยี่ยมรอบด้าน มีความรับผิดชอบในการเข้าเรียนและส่งงานตรงเวลาอย่างสม่ำเสมอ`
          : `Excellent academic and behavioral record. Demonstrates consistency in attendance and assignment submission.`
      );
    }

    return {
      advices,
      priority
    };
  }, [stats, activeStudent, language]);

  // Dynamic SVG Line chart rendering for assignments timeline
  const renderSvgTimeline = () => {
    if (!activeStudent || assignments.length === 0) return null;

    const width = 450;
    const height = 150;
    const paddingX = 35;
    const paddingY = 20;
    const innerWidth = width - paddingX * 2;
    const innerHeight = height - paddingY * 2;

    const points = assignments.map((asm, idx) => {
      const score = activeStudent.scores[asm.id];
      const status = getSmartAssignmentStatus(activeStudent, asm.id);
      const isGraded = status === 'submitted' || status === 'late';
      const pct = isGraded && score !== undefined ? (score / asm.maxPoints) * 100 : 0;

      const x = paddingX + (idx / Math.max(1, assignments.length - 1)) * innerWidth;
      const y = height - paddingY - (pct / 100) * innerHeight;

      return { x, y, title: asm.title, pct, id: asm.id, status };
    });

    const pathD = points.reduce((acc, pt, idx) => {
      return idx === 0 ? `M ${pt.x} ${pt.y}` : `${acc} L ${pt.x} ${pt.y}`;
    }, '');

    return (
      <div className="w-full bg-white rounded-2xl p-4 border border-slate-100 shadow-xs">
        <h4 className="text-xs font-black text-slate-800 mb-2 flex items-center gap-1">
          <TrendingUp size={13} className="text-indigo-500" />
          {language === 'th' ? 'แนวโน้มผลการเรียนรายสัปดาห์' : 'Academic Trend Timeline'}
        </h4>
        <div className="relative h-[155px]">
          <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full overflow-visible">
            {/* Grid lines */}
            {[0, 25, 50, 75, 100].map(val => {
              const y = height - paddingY - (val / 100) * innerHeight;
              return (
                <g key={val}>
                  <line 
                    x1={paddingX} 
                    y1={y} 
                    x2={width - paddingX} 
                    y2={y} 
                    stroke="#F1F5F9" 
                    strokeWidth="1" 
                    strokeDasharray="4 4"
                  />
                  <text 
                    x={paddingX - 10} 
                    y={y + 3} 
                    textAnchor="end" 
                    className="text-[8px] fill-slate-400 font-mono"
                  >
                    {val}%
                  </text>
                </g>
              );
            })}

            {/* Line Path */}
            <path 
              d={pathD} 
              fill="none" 
              stroke="url(#gradient-line-report)" 
              strokeWidth="2.5" 
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Area Fill */}
            <path
              d={`${pathD} L ${points[points.length-1].x} ${height - paddingY} L ${points[0].x} ${height - paddingY} Z`}
              fill="url(#gradient-area-report)"
              opacity="0.1"
            />

            {/* Data Dots */}
            {points.map((pt, idx) => {
              let dotColor = '#3B82F6'; // Submitted
              if (pt.status === 'missing') dotColor = '#EF4444';
              else if (pt.status === 'late') dotColor = '#F59E0B';
              else if (pt.status === 'pending') dotColor = '#94A3B8';

              return (
                <g key={pt.id} className="group cursor-pointer">
                  <circle 
                    cx={pt.x} 
                    cy={pt.y} 
                    r="4" 
                    fill={dotColor} 
                    stroke="#FFFFFF" 
                    strokeWidth="1.5"
                    className="transition-all duration-150 hover:r-5"
                  />
                  {/* Tooltip on hover */}
                  <title>{`${pt.title}: ${Math.round(pt.pct)}%`}</title>
                  <text
                    x={pt.x}
                    y={pt.y - 8}
                    textAnchor="middle"
                    className="text-[7.5px] font-black fill-slate-700 opacity-0 group-hover:opacity-100 transition-opacity bg-white"
                  >
                    {Math.round(pt.pct)}%
                  </text>
                </g>
              );
            })}

            {/* Gradients */}
            <defs>
              <linearGradient id="gradient-line-report" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#6366F1" />
                <stop offset="100%" stopColor="#4F46E5" />
              </linearGradient>
              <linearGradient id="gradient-area-report" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#6366F1" />
                <stop offset="100%" stopColor="#FFFFFF" />
              </linearGradient>
            </defs>
          </svg>
        </div>
      </div>
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start" id="bento-block-individual-report">
      
      {/* LEFT SIDEBAR: Student selector & Filter */}
      <div className="lg:col-span-4 bg-white rounded-[28px] p-5 border border-[#E7E0D8] shadow-[0_12px_32px_rgba(58,51,64,0.08)] space-y-4 no-print">
        <div>
          <h3 className="text-sm font-semibold text-[#3A3340] flex items-center gap-2">
            <GraduationCap className="text-[#3A2E7A] shrink-0" size={18} />
            {language === 'th' ? 'เลือกนักเรียนเพื่อสรุปรายงาน' : 'Select Student'}
          </h3>
          <p className="text-xs text-[#948C99] mt-1">
            {language === 'th' ? 'ค้นหารายห้องหรือรายชื่อเพื่อดูผลสัมฤทธิ์อย่างละเอียด' : 'Filter by class and view thorough profiles'}
          </p>
        </div>

        {/* Dropdowns / Search */}
        <div className="space-y-2.5">
          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-medium text-[#948C99]">
              {language === 'th' ? 'ระดับชั้นเรียน' : 'Classroom'}
            </label>
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="text-xs bg-[#FFF8F1] border border-[#E7E0D8] rounded-[14px] p-2.5 text-[#3A3340] focus:outline-none focus:border-[#3A2E7A] font-medium"
            >
              {classesList.map(cls => (
                <option key={cls} value={cls}>
                  {cls === 'All' ? (language === 'th' ? 'แสดงทั้งหมด ทุกห้อง' : 'All Classes') : `${language === 'th' ? 'ห้อง' : 'Class'} ${cls}`}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-medium text-[#948C99]">
              {language === 'th' ? 'ค้นหาชื่อ หรือ เลขประจำตัว' : 'Search Name / ID'}
            </label>
            <div className="relative">
              <input
                type="text"
                placeholder={language === 'th' ? 'พิมพ์ชื่อ หรือเลขประจำตัว...' : 'Search...'}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full text-xs bg-[#FFF8F1] border border-[#E7E0D8] rounded-[14px] pl-8 pr-3.5 py-2.5 text-[#3A3340] placeholder:text-[#948C99] focus:outline-none focus:bg-white focus:border-[#3A2E7A]"
              />
              <Search className="absolute left-2.5 top-3 text-[#948C99]" size={14} />
            </div>
          </div>
        </div>

        {/* List of students */}
        <div className="border border-[#E7E0D8] rounded-[20px] bg-white max-h-[420px] overflow-y-auto divide-y divide-[#F4EFEA]">
          {filteredStudents.length > 0 ? (
            filteredStudents.map(student => {
              const isActive = activeStudent?.id === student.id;
              const hasWarnings = Object.values(student.assignmentStatuses || {}).some(s => s === 'missing');
              
              return (
                <button
                  key={student.id}
                  type="button"
                  onClick={() => setSelectedStudentId(student.id)}
                  className={`w-full text-left p-3 flex items-center justify-between transition-colors cursor-pointer ${
                    isActive ? 'bg-[#E8E0FF]/60 border-l-4 border-[#3A2E7A]' : 'hover:bg-[#FFF8F1]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <StudentAvatar student={student} size="sm" />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#3A3340] truncate">
                        {student.name}
                      </p>
                      <p className="text-[11px] text-[#948C99] font-mono mt-0.5">
                        ID: {student.studentId} • {language === 'th' ? 'ห้อง' : 'Class'} {student.className || '-'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {hasWarnings && (
                      <span className="w-2 h-2 rounded-full bg-[#FF7A59]" title="มีงานค้างส่ง" />
                    )}
                    <ChevronRight size={13} className={isActive ? 'text-[#3A2E7A]' : 'text-[#948C99]'} />
                  </div>
                </button>
              );
            })
          ) : (
            <div className="p-8 text-center text-[#948C99] text-xs">
              {language === 'th' ? 'ไม่พบข้อมูลนักเรียน' : 'No students found'}
            </div>
          )}
        </div>
      </div>

      {/* RIGHT WORKSPACE: Detailed individual report */}
      <div className="lg:col-span-8 space-y-5">
        {activeStudent && stats ? (
          <>
            {/* Header toolbar for individual report - Printing / Exporting */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white p-4 sm:p-5 rounded-[28px] border border-[#E7E0D8] shadow-[0_12px_32px_rgba(58,51,64,0.08)] no-print">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-3 py-1 text-[11px] font-medium bg-[#C9F0DE] text-[#2E6B50] rounded-full">
                  {language === 'th' ? 'พร้อมพิมพ์และส่งออก' : 'Ready to Export'}
                </span>
                <span className="text-xs text-[#948C99] font-mono">
                  SR-{activeStudent.studentId}
                </span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {csvExportedNotice && (
                  <span className="text-xs font-medium text-[#2E6B50] bg-[#C9F0DE] px-3 py-1.5 rounded-full">
                    {language === 'th' ? 'ดาวน์โหลด CSV แล้ว' : 'CSV Downloaded'}
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="px-4 py-2 rounded-full text-xs font-medium bg-[#C9F0DE] hover:bg-[#B4E7D0] text-[#2E6B50] transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Download size={14} />
                  {language === 'th' ? 'ส่งออก CSV' : 'Export CSV'}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2 rounded-full text-xs font-medium bg-[#3A2E7A] hover:bg-[#2D2363] text-white transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer size={14} />
                  {language === 'th' ? 'พิมพ์รายงาน' : 'Print Report'}
                </button>
              </div>
            </div>

            {/* MAIN REPORT PAPER - Print Target Area */}
            <div className="bg-white rounded-[28px] p-5 sm:p-7 border border-[#E7E0D8] shadow-[0_12px_32px_rgba(58,51,64,0.08)] space-y-6 relative print-ready-sheet">
              
              {/* Printable Official School Header (Logo Slot Empty Unless Configured in Settings) */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#E7E0D8]" id="printable-report-school-header">
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 rounded-full border border-[#EEEAF8] bg-[#FFFFFF] flex items-center justify-center overflow-hidden shrink-0">
                    {appSettings?.schoolLogoUrl ? (
                      <img
                        src={appSettings.schoolLogoUrl}
                        alt={appSettings.schoolName || 'School Logo'}
                        className="w-full h-full object-cover object-center bg-[#FFFFFF]"
                      />
                    ) : (
                      <div className="text-center px-1">
                        <Building2 size={18} className="mx-auto text-[#948C99]" />
                        <span className="text-[9px] text-[#948C99] block mt-0.5 leading-tight">
                          {language === 'th' ? 'ช่องตราโรงเรียน' : 'Logo Slot'}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base sm:text-lg font-semibold text-[#3A3340] leading-snug">
                      {appSettings?.schoolName || (language === 'th' ? 'โรงเรียนสาธิต ScoreUp' : 'ScoreUp School')}
                    </h2>
                    <p className="text-xs text-[#948C99] mt-0.5">
                      {language === 'th' ? 'แบบรายงานสรุปผลการเรียนรายบุคคล' : 'Individual Student Academic Report'}
                    </p>
                    <p className="text-xs font-medium text-[#3A2E7A] mt-0.5">
                      {language === 'th' ? 'ครูผู้สอน: ' : 'Teacher: '}
                      {appSettings?.teacherName || (language === 'th' ? 'คุณครูประจำวิชา' : 'Classroom Teacher')}
                    </p>
                  </div>
                </div>

                <div className="text-left sm:text-right text-xs text-[#948C99] shrink-0">
                  <p className="font-mono text-[#3A3340] font-medium">
                    {new Date().toLocaleDateString(language === 'th' ? 'th-TH' : 'en-US', {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric'
                    })}
                  </p>
                  <p className="text-[11px] mt-0.5">
                    {language === 'th' ? 'เอกสารรายงานผลสัมฤทธิ์' : 'Official Progress Summary'}
                  </p>
                </div>
              </div>

              {/* Student Identity & Grade Spotlight Header */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pb-5 border-b border-[#F4EFEA] gap-4">
                <div className="flex items-center gap-4">
                  <StudentAvatar student={activeStudent} size="lg" />
                  <div>
                    <h3 className="text-base sm:text-lg font-semibold text-[#3A3340] leading-tight">
                      {activeStudent.name}
                    </h3>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#948C99] mt-1.5">
                      <span className="text-[#3A2E7A] bg-[#E8E0FF] px-2.5 py-0.5 rounded-full text-[11px] font-medium">
                        {language === 'th' ? 'เลขประจำตัว:' : 'ID:'} {activeStudent.studentId}
                      </span>
                      <span>•</span>
                      <span>{language === 'th' ? `ห้อง ${activeStudent.className || '-'}` : `Class ${activeStudent.className || '-'}`}</span>
                      <span>•</span>
                      <span>{language === 'th' ? `เลขที่ ${activeStudent.rollNo || '-'}` : `Roll No. ${activeStudent.rollNo || '-'}`}</span>
                    </div>
                  </div>
                </div>

                {/* Main Grade Spotlight */}
                <div className="bg-[#FFF8F1] border border-[#E7E0D8] rounded-[20px] p-3 px-5 text-center shrink-0 w-full sm:w-auto">
                  <p className="text-[10px] font-medium text-[#948C99]">
                    {language === 'th' ? 'ผลสัมฤทธิ์ปัจจุบัน' : 'Overall Grade'}
                  </p>
                  <div className="flex items-baseline justify-center gap-1.5 mt-0.5 tabular-nums">
                    <span className={`text-2xl font-semibold ${stats.gradeColor}`}>
                      {language === 'th' ? `เกรด ${stats.gradeNum}` : stats.letterGrade}
                    </span>
                    <span className="text-xs font-medium text-[#948C99]">
                      ({stats.letterGrade} · {stats.averagePercent}%)
                    </span>
                  </div>
                </div>
              </div>

              {/* CORE PERFORMANCE METRICS ROW */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {/* 1. Academic Score Percentage */}
                <div className="bg-slate-50/60 p-3.5 rounded-2xl border border-slate-100">
                  <span className="text-slate-400 text-[10px] font-bold block uppercase tracking-wider">
                    {language === 'th' ? 'คะแนนเก็บสะสม' : 'Total Score Pct'}
                  </span>
                  <div className="flex items-baseline gap-1 mt-1">
                    <span className="text-lg font-black text-slate-800">{stats.averagePercent}%</span>
                    <span className="text-[10px] font-bold text-slate-400">/ 100%</span>
                  </div>
                  {/* Miniature Indicator Bar */}
                  <div className="w-full h-1.5 bg-slate-200 rounded-full mt-2.5 overflow-hidden">
                    <div 
                      className="h-full bg-indigo-500 rounded-full transition-all duration-500" 
                      style={{ width: `${stats.averagePercent}%` }}
                    />
                  </div>
                </div>

                {/* 2. Attendance Rate */}
                <div className="bg-slate-50/60 p-3.5 rounded-2xl border border-slate-100">
                  <span className="text-slate-400 text-[10px] font-bold block uppercase tracking-wider">
                    {language === 'th' ? 'เวลาเข้าเรียนเฉลี่ย' : 'Attendance Rate'}
                  </span>
                  <div className="flex items-baseline gap-1 mt-1">
                    <span className="text-lg font-black text-slate-800">{stats.attendanceRate}%</span>
                    <span className="text-[10px] font-bold text-slate-400">({stats.presentDays}/{stats.totalDays} {language === 'th' ? 'วัน' : 'days'})</span>
                  </div>
                  {/* Miniature Indicator Bar */}
                  <div className="w-full h-1.5 bg-slate-200 rounded-full mt-2.5 overflow-hidden">
                    <div 
                      className={`h-full rounded-full transition-all duration-500 ${stats.attendanceRate >= 80 ? 'bg-emerald-500' : 'bg-rose-500'}`} 
                      style={{ width: `${stats.attendanceRate}%` }}
                    />
                  </div>
                </div>

                {/* 3. Submissions Progress */}
                <div className="bg-slate-50/60 p-3.5 rounded-2xl border border-slate-100">
                  <span className="text-slate-400 text-[10px] font-bold block uppercase tracking-wider">
                    {language === 'th' ? 'ส่งชิ้นงานแล้ว' : 'Assignment Ratio'}
                  </span>
                  <div className="flex items-baseline gap-1 mt-1">
                    <span className="text-lg font-black text-slate-800">
                      {stats.submittedCount + stats.lateCount}
                    </span>
                    <span className="text-[10px] font-bold text-slate-400">/ {stats.totalAssignments} {language === 'th' ? 'ชิ้นงาน' : 'tasks'}</span>
                  </div>
                  {/* Status fractions */}
                  <p className="text-[8.5px] text-slate-400 font-bold mt-2 truncate">
                    {language === 'th' ? `ตรงเวลา ${stats.submittedCount} • ช้า ${stats.lateCount}` : `On-time ${stats.submittedCount} • Late ${stats.lateCount}`}
                  </p>
                </div>

                {/* 4. Missing/Alert trigger indicator */}
                <div className="bg-slate-50/60 p-3.5 rounded-2xl border border-slate-100">
                  <span className="text-slate-400 text-[10px] font-bold block uppercase tracking-wider">
                    {language === 'th' ? 'งานค้างส่ง (วิกฤต)' : 'Outstanding Missing'}
                  </span>
                  <div className="flex items-baseline gap-1 mt-1">
                    <span className={`text-lg font-black ${stats.missingCount > 0 ? 'text-rose-600' : 'text-slate-700'}`}>
                      {stats.missingCount}
                    </span>
                    <span className="text-[10px] font-bold text-slate-400">{language === 'th' ? 'ชิ้นงานค้าง' : 'missing items'}</span>
                  </div>
                  {/* Status fraction */}
                  <p className={`text-[8.5px] font-black mt-2 flex items-center gap-0.5 ${stats.missingCount > 0 ? 'text-rose-500' : 'text-emerald-600'}`}>
                    {stats.missingCount > 0 ? (
                      <>
                        <AlertTriangle size={10} />
                        {language === 'th' ? 'ควรติดตามเร่งด่วน' : 'Requires support'}
                      </>
                    ) : (
                      <>
                        <CheckCircle size={10} />
                        {language === 'th' ? 'ไม่มีงานค้างเลย 👍' : 'Clean sheet! 👍'}
                      </>
                    )}
                  </p>
                </div>
              </div>

              {/* TWO COLUMN ROW: Timeline SVG & Subject breakdowns */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* SVG TIMELINE PLOT */}
                {renderSvgTimeline()}

                {/* COHORT BREAKDOWN TABLE */}
                <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs flex flex-col justify-between">
                  <div>
                    <h4 className="text-xs font-black text-slate-800 mb-3.5 flex items-center gap-1.5">
                      <BookOpen size={13} className="text-indigo-500" />
                      {language === 'th' ? 'ผลการเรียนจำแนกตามรหัสวิชา' : 'Subject breakdown analytics'}
                    </h4>
                    <div className="space-y-3">
                      {Object.keys(stats.gradesBySubject).length > 0 ? (
                        Object.keys(stats.gradesBySubject).map(subj => {
                          const data = stats.gradesBySubject[subj];
                          const percent = data.max > 0 ? Math.round((data.earned / data.max) * 100) : 0;
                          
                          let displaySubjName = subj;
                          if (subj === 'อ31101') displaySubjName = language === 'th' ? 'อ31101 ภาษาอังกฤษพื้นฐาน' : 'อ31101 Basic English';
                          if (subj === 'อ31209') displaySubjName = language === 'th' ? 'อ31209 ภาษาอังกฤษเพิ่มเติม' : 'อ31209 Additional English';

                          return (
                            <div key={subj} className="space-y-1">
                              <div className="flex justify-between items-center text-[10.5px] font-bold">
                                <span className="text-slate-700 truncate max-w-[180px]">{displaySubjName}</span>
                                <span className="text-indigo-600 font-mono">{percent}% ({data.earned}/{data.max})</span>
                              </div>
                              <div className="w-full h-2 bg-[#F1EDFC] rounded-full overflow-hidden">
                                <div 
                                  className="h-full bg-[#A793F5] rounded-full"
                                  style={{ width: `${percent}%` }}
                                />
                              </div>
                            </div>
                          );
                        })
                      ) : (
                        <p className="text-xs text-slate-400 font-bold text-center py-6">
                          {language === 'th' ? 'ไม่มีข้อมูลวิชาเรียนหลัก' : 'No subject data'}
                        </p>
                      )}
                    </div>
                  </div>
                  
                  <div className="pt-3.5 mt-3.5 border-t border-slate-50 text-[10px] text-slate-400 leading-relaxed font-bold">
                    ℹ️ {language === 'th' ? '*คำนวณจากคะแนนสอบและใบงานที่มีสถานะส่งแล้วหรือเลยกำหนดส่ง' : '*Calculated from homework, tests graded or marked missing'}
                  </div>
                </div>
              </div>

              {/* AI DIAGNOSTIC ADVISOR PANEL */}
              {aiAdvice && (
                <div className={`p-4 rounded-2xl border ${
                  aiAdvice.priority === 'high' 
                    ? 'bg-rose-50/50 border-rose-100/80 text-rose-950' 
                    : aiAdvice.priority === 'medium'
                    ? 'bg-amber-50/50 border-amber-100/80 text-amber-950'
                    : 'bg-indigo-50/50 border-indigo-100/80 text-indigo-950'
                }`}>
                  <div className="flex items-center gap-1.5 mb-2">
                    <Sparkles size={15} className={
                      aiAdvice.priority === 'high' ? 'text-rose-600' : 'text-indigo-600'
                    } />
                    <h4 className="text-xs font-black uppercase tracking-wider flex items-center gap-1">
                      {language === 'th' ? 'AI ประเมินผลสัมฤทธิ์และการเรียน' : 'AI Academic Diagnostic Advisor'}
                    </h4>
                  </div>
                  <ul className="space-y-2 text-[11px] font-bold leading-relaxed">
                    {aiAdvice.advices.map((advice, index) => (
                      <li key={index} className="flex items-start gap-1.5">
                        <span className="mt-1 shrink-0 w-1.5 h-1.5 rounded-full bg-current" />
                        <span>{advice}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* DETAILED GRADEBOOK TABLE */}
              <div className="space-y-3">
                <h4 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                  <FileText size={14} className="text-indigo-500" />
                  {language === 'th' ? 'ประวัติผลสัมฤทธิ์และการส่งงานแยกชิ้น' : 'Individual Itemized Assignment ledger'}
                </h4>
                <div className="border border-slate-100 rounded-2xl overflow-hidden shadow-xs">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 text-[10px] font-bold text-slate-500 uppercase border-b border-slate-100">
                        <th className="p-3 pl-4">{language === 'th' ? 'ชิ้นงาน / ใบงาน' : 'Assignment'}</th>
                        <th className="p-3">{language === 'th' ? 'รายวิชา' : 'Subject'}</th>
                        <th className="p-3 text-center">{language === 'th' ? 'วันกำหนดส่ง' : 'Due Date'}</th>
                        <th className="p-3 text-center">{language === 'th' ? 'คะแนนที่ได้' : 'Score'}</th>
                        <th className="p-3 text-right pr-4">{language === 'th' ? 'สถานะส่งงาน' : 'Status'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50 font-bold">
                      {assignments.map(asm => {
                        const rawScore = activeStudent.scores[asm.id];
                        const status = getSmartAssignmentStatus(activeStudent, asm.id);
                        
                        let badgeStyle = 'bg-slate-100 text-slate-600';
                        let statusText: string = status;
                        if (status === 'submitted') {
                          badgeStyle = 'bg-emerald-50 text-emerald-600 border border-emerald-100';
                          statusText = language === 'th' ? 'ส่งตรงเวลา' : 'On-time';
                        } else if (status === 'late') {
                          badgeStyle = 'bg-amber-50 text-amber-600 border border-amber-100';
                          statusText = language === 'th' ? 'ส่งล่าช้า' : 'Late';
                        } else if (status === 'missing') {
                          badgeStyle = 'bg-rose-50 text-rose-600 border border-rose-100';
                          statusText = language === 'th' ? 'ค้างส่ง' : 'Missing';
                        } else if (status === 'pending') {
                          badgeStyle = 'bg-indigo-50 text-indigo-600 border border-indigo-100';
                          statusText = language === 'th' ? 'รอตรวจ' : 'Pending Review';
                        }

                        const scoreVal = (status === 'submitted' || status === 'late') ? (rawScore ?? 0) : 0;
                        const scoreDisplay = (status === 'submitted' || status === 'late') ? `${scoreVal} / ${asm.maxPoints}` : `- / ${asm.maxPoints}`;

                        return (
                          <tr key={asm.id} className="hover:bg-slate-50/50">
                            <td className="p-3 pl-4 text-slate-800">{asm.title}</td>
                            <td className="p-3 text-slate-500 text-[10.5px]">
                              {asm.subject === '31101' ? 'อ31101' : asm.subject === '31209' ? 'อ31209' : asm.subject}
                            </td>
                            <td className="p-3 text-slate-400 text-center font-mono text-[10px]">{asm.dueDate}</td>
                            <td className="p-3 text-center font-mono">{scoreDisplay}</td>
                            <td className="p-3 text-right pr-4">
                              <span className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold ${badgeStyle}`}>
                                {statusText}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* BEHAVIOR AND CONTACT LOG */}
              <div className="space-y-4 pt-4 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                    <MessageSquare size={14} className="text-indigo-500" />
                    {language === 'th' ? 'บันทึกการติดตามพฤติกรรมเพื่อการประสานงานผู้ปกครอง' : 'Behavior & Parental Contact Ledger'}
                  </h4>
                  <button
                    onClick={() => setIsAddingLog(!isAddingLog)}
                    className="text-xs text-indigo-600 hover:text-indigo-800 font-black flex items-center gap-1 cursor-pointer"
                  >
                    {isAddingLog ? (language === 'th' ? 'ปิด' : 'Close') : `+ ${language === 'th' ? 'เพิ่มบันทึกประสานงาน' : 'Add Log'}`}
                  </button>
                </div>

                {/* Form to Add New Contact Log */}
                {isAddingLog && (
                  <form onSubmit={handleSaveContactLog} className="bg-slate-50 border border-slate-200/60 rounded-2xl p-4 space-y-3 animate-fadeIn">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                          {language === 'th' ? 'รูปแบบการประสานงาน' : 'Contact Type'}
                        </label>
                        <select
                          value={newLogType}
                          onChange={(e: any) => setNewLogType(e.target.value)}
                          className="w-full text-xs bg-white border border-slate-200 rounded-xl p-2 font-bold focus:outline-none"
                        >
                          <option value="Phone Call">{language === 'th' ? '📞 โทรศัพท์สายตรง' : '📞 Phone Call'}</option>
                          <option value="Email">{language === 'th' ? '✉️ อีเมลทางวิชาการ' : '✉️ Email'}</option>
                          <option value="In-person Meeting">{language === 'th' ? '🤝 สัมมนาพบนอกรอบ' : '🤝 In-person Meeting'}</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                          {language === 'th' ? 'สาเหตุ / ประเด็นหลัก' : 'Reason'}
                        </label>
                        <input
                          type="text"
                          required
                          value={newLogReason}
                          onChange={(e) => setNewLogReason(e.target.value)}
                          placeholder={language === 'th' ? 'เช่น ติดตามงานค้างชิ้นที่ 5 / ขาดเรียนสะสม' : 'e.g. follow-up on missing tasks'}
                          className="w-full text-xs bg-white border border-slate-200 rounded-xl p-2 font-bold focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                        {language === 'th' ? 'เนื้อหาสรุปการสนทนา' : 'Summary of discussion'}
                      </label>
                      <textarea
                        required
                        value={newLogSummary}
                        onChange={(e) => setNewLogSummary(e.target.value)}
                        placeholder={language === 'th' ? 'เขียนอธิบายข้อตกลง เช่น ผู้ปกครองรับทราบเรื่องเกรดตกต่ำ จะดูแลติดตามงานส่งภายในวันศุกร์นี้' : 'Write summary...'}
                        className="w-full text-xs bg-white border border-slate-200 rounded-xl p-2 font-bold h-16 focus:outline-none resize-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                          {language === 'th' ? 'ข้อตกลงและผลลัพธ์' : 'Outcome'}
                        </label>
                        <input
                          type="text"
                          required
                          value={newLogOutcome}
                          onChange={(e) => setNewLogOutcome(e.target.value)}
                          placeholder={language === 'th' ? 'เช่น นักเรียนจะส่งงานภายในวันจันทร์ถัดไป' : 'e.g. Promised to submit on Monday'}
                          className="w-full text-xs bg-white border border-slate-200 rounded-xl p-2 font-bold focus:outline-none"
                        />
                      </div>
                      <div className="flex items-end justify-end">
                        <button
                          type="submit"
                          className="px-5 py-2 rounded-xl text-xs font-black bg-indigo-600 text-white hover:bg-indigo-700 transition-colors w-full sm:w-auto"
                        >
                          {language === 'th' ? 'บันทึกข้อมูล' : 'Save Log'}
                        </button>
                      </div>
                    </div>
                  </form>
                )}

                {/* Contact logs list */}
                <div className="space-y-2">
                  {stats.studentLogs.length > 0 ? (
                    stats.studentLogs.map(log => (
                      <div key={log.id} className="p-3 rounded-2xl bg-slate-50 border border-slate-100 flex flex-col sm:flex-row justify-between sm:items-start gap-2.5">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="p-0.5 px-1.5 text-[8.5px] font-black uppercase rounded bg-indigo-100 text-indigo-700">
                              {log.type === 'Phone Call' ? '📞 CALL' : log.type === 'Email' ? '✉️ EMAIL' : '🤝 MEET'}
                            </span>
                            <span className="text-[11px] font-black text-slate-700">
                              {log.reason}
                            </span>
                          </div>
                          <p className="text-[10.5px] text-slate-500 leading-relaxed font-bold">
                            {log.summary}
                          </p>
                          <p className="text-[10px] text-emerald-600 font-extrabold">
                            {language === 'th' ? `ผลลัพธ์: ${log.outcome}` : `Outcome: ${log.outcome}`}
                          </p>
                        </div>
                        <div className="text-[9px] font-mono text-slate-400 font-bold shrink-0">
                          📅 {log.date}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="p-6 text-center text-slate-400 text-xs font-bold border border-dashed border-slate-200 rounded-2xl">
                      {language === 'th' ? 'ไม่มีประวัติบันทึกการประสานงานผู้ปกครองสำหรับนักเรียนคนนี้' : 'No counseling/parent contact history available for this student.'}
                    </div>
                  )}
                </div>
              </div>

              {/* Printable Footer template */}
              <div className="hidden print-only-block pt-16 grid grid-cols-2 text-center text-xs font-bold text-slate-600 gap-10">
                <div className="space-y-12">
                  <p>{language === 'th' ? 'ลงชื่อ...................................................... นักเรียน' : 'Signed...................................................... Student'}</p>
                  <p>( {activeStudent.name} )</p>
                </div>
                <div className="space-y-12">
                  <p>{language === 'th' ? 'ลงชื่อ...................................................... ครูผู้สอน' : 'Signed...................................................... Instructor'}</p>
                  <p>( {translations[language].teacherName} )</p>
                </div>
              </div>

            </div>
          </>
        ) : (
          <div className="bg-white rounded-3xl p-12 text-center text-slate-400 text-xs font-bold border border-slate-100 shadow-sm">
            {language === 'th' ? 'กรุณาเลือกนักเรียนทางซ้ายมือเพื่อสรุปรายงาน' : 'Select a student from the panel to generate their profile'}
          </div>
        )}
      </div>

    </div>
  );
}
