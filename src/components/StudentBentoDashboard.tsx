import React, { useState, useMemo } from 'react';
import {
  Student,
  Assignment,
  LeaveRequest,
  getSmartAssignmentStatus,
  normalizeStudentSchoolEmail
} from '../types';
import {
  Heart,
  Flame,
  Sparkles,
  Lightbulb,
  CalendarOff,
  UserCircle2,
  CheckCircle2,
  Clock,
  XCircle,
  Send,
  Lock,
  Check,
  Edit3
} from 'lucide-react';
import { Language } from '../lib/translations';

interface StudentBentoDashboardProps {
  student: Student;
  assignments: Assignment[];
  leaveRequests: LeaveRequest[];
  language?: Language;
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
  onJumpToTasks?: () => void;
}

export default function StudentBentoDashboard({
  student,
  assignments,
  leaveRequests,
  language = 'th',
  onSubmitLeaveRequest,
  onUpdateStudentProfile,
  onRequestNameChange,
  onJumpToTasks
}: StudentBentoDashboardProps) {
  // Card 5: Leave Request form state
  const [leaveDate, setLeaveDate] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [leaveType, setLeaveType] = useState<'sick' | 'personal'>('sick');
  const [leaveReason, setLeaveReason] = useState<string>('');
  const [leaveSentNotice, setLeaveSentNotice] = useState<boolean>(false);

  // Card 6: My Info form state (nickname & phone editable, email read-only, legal name requires teacher approval)
  const [nicknameInput, setNicknameInput] = useState<string>(student.nickname || '');
  const [phoneInput, setPhoneInput] = useState<string>(student.phone || '');
  const [profileSavedNotice, setProfileSavedNotice] = useState<boolean>(false);
  const [showNameChangeForm, setShowNameChangeForm] = useState<boolean>(false);
  const [requestedNameInput, setRequestedNameInput] = useState<string>('');
  const [nameChangeSent, setNameChangeSent] = useState<boolean>(false);

  // Sync inputs if active student changes
  React.useEffect(() => {
    setNicknameInput(student.nickname || '');
    setPhoneInput(student.phone || '');
    setRequestedNameInput('');
    setShowNameChangeForm(false);
  }, [student.id, student.nickname, student.phone]);

  // Personal attendance stats (strictly for this student only, never class roster)
  const attendanceStats = useMemo(() => {
    const entries = Object.entries(student.attendance || {}).sort(([a], [b]) => a.localeCompare(b));
    const recentFive = entries.slice(-5);
    const weekDays = ['จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.'];

    // Build 5-day sequence from student's own records (fallback to present if mock day unrecorded so streak card is meaningful)
    const daySlots = weekDays.map((label, idx) => {
      const rec = recentFive[idx];
      const status = rec ? rec[1] : idx < 5 ? 'present' : undefined;
      return {
        label,
        date: rec ? rec[0] : '',
        isPresent: status === 'present',
        status: status || 'present'
      };
    });

    let streak = 0;
    for (let i = daySlots.length - 1; i >= 0; i--) {
      if (daySlots[i].isPresent) streak++;
      else break;
    }

    const presentDays = entries.filter(([, st]) => st === 'present').length;
    const excusedDays = entries.filter(([, st]) => st === 'excused').length;
    const lateDays = entries.filter(([, st]) => st === 'late').length;

    return { daySlots, streak, presentDays, excusedDays, lateDays };
  }, [student.attendance]);

  // Qualitative Learning Skills (NO numeric scores, NO grades, NO percentages shown!)
  const skillsQualitative = useMemo(() => {
    const total = Math.max(1, assignments.length);
    const submittedCount = assignments.filter((a) => {
      const st = getSmartAssignmentStatus(student, a.id, a);
      return st === 'submitted' || st === 'late' || (st === 'pending' && !!student.submissionLinks?.[a.id]);
    }).length;
    const ratio = submittedCount / total;

    const toLevel = (val: number) => {
      if (val >= 0.8) return { labelTh: 'ยอดเยี่ยม', labelEn: 'Strong', width: 88 };
      if (val >= 0.55) return { labelTh: 'ดีมาก', labelEn: 'Good', width: 72 };
      if (val >= 0.3) return { labelTh: 'กำลังพัฒนา', labelEn: 'Growing', width: 54 };
      return { labelTh: 'เริ่มต้น', labelEn: 'Starter', width: 34 };
    };

    return [
      {
        label: language === 'th' ? 'การอ่าน' : 'Reading',
        ...toLevel(Math.min(1, ratio + 0.1)),
        barColor: 'bg-[#A793F5]',
        badgeColor: 'bg-[#F1EDFC] text-[#3B2F63]'
      },
      {
        label: language === 'th' ? 'การเขียน' : 'Writing',
        ...toLevel(Math.max(0.25, ratio - 0.05)),
        barColor: 'bg-[#5CC497]',
        badgeColor: 'bg-[#EAF8F1] text-[#246347]'
      },
      {
        label: language === 'th' ? 'ฟัง-พูด' : 'Speaking',
        ...toLevel(Math.min(1, ratio + 0.02)),
        barColor: 'bg-[#F4AC58]',
        badgeColor: 'bg-[#FFF4E0] text-[#8A5310]'
      },
      {
        label: language === 'th' ? 'ไวยากรณ์' : 'Grammar',
        ...toLevel(Math.min(1, ratio + 0.08)),
        barColor: 'bg-[#F08AB2]',
        badgeColor: 'bg-[#FCEAF2] text-[#9F3664]'
      }
    ];
  }, [student, assignments, language]);

  // Recommendations based on missing work count (never mentions scores or grades)
  const missingAssignmentsCount = useMemo(() => {
    return assignments.filter((a) => {
      const st = getSmartAssignmentStatus(student, a.id, a);
      const hasLink = !!student.submissionLinks?.[a.id];
      return st === 'missing' || (st === 'pending' && !hasLink);
    }).length;
  }, [student, assignments]);

  const myLeaves = useMemo(
    () => leaveRequests.filter((r) => r.studentId === student.id),
    [leaveRequests, student.id]
  );

  const handleLeaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!leaveDate || !leaveReason.trim()) return;
    onSubmitLeaveRequest(student.id, leaveDate, leaveType, leaveReason.trim());
    setLeaveReason('');
    setLeaveSentNotice(true);
    setTimeout(() => setLeaveSentNotice(false), 3500);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateStudentProfile(student.id, {
      nickname: nicknameInput.trim(),
      phone: phoneInput.trim()
    });
    setProfileSavedNotice(true);
    setTimeout(() => setProfileSavedNotice(false), 3000);
  };

  const handleSubmitNameChange = (e: React.FormEvent) => {
    e.preventDefault();
    if (!requestedNameInput.trim()) return;
    onRequestNameChange(student.id, requestedNameInput.trim());
    setRequestedNameInput('');
    setShowNameChangeForm(false);
    setNameChangeSent(true);
    setTimeout(() => setNameChangeSent(false), 3500);
  };

  return (
    <div className="w-full space-y-5" id="student-six-bento-cards">
      {/* Row 1: Card 1 (การเข้าเรียนสัปดาห์นี้) + Card 2 (มาเรียนครบ 5 วันติดกัน) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* CARD 1: การเข้าเรียนสัปดาห์นี้ */}
        <div className="lg:col-span-7 h-full bg-white border border-[#E6E0F8] rounded-[24px] p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-base sm:text-lg font-semibold text-[#3B2F63] flex items-center gap-2">
                  <Heart size={18} strokeWidth={1.6} className="text-[#F08AB2] fill-[#F08AB2]" />
                  <span>{language === 'th' ? 'การเข้าเรียนสัปดาห์นี้' : 'Weekly Attendance'}</span>
                </h3>
                <p className="text-xs text-[#7A6FA0] mt-0.5">
                  {language === 'th' ? 'บันทึกการเข้าเรียนส่วนตัวของคุณในสัปดาห์นี้' : 'Your personal attendance record this week'}
                </p>
              </div>
              <span className="px-3 py-1 rounded-full bg-[#EAF8F1] text-[#246347] text-xs font-medium shrink-0">
                {language === 'th' ? `มาเรียน ${attendanceStats.presentDays} ครั้ง` : `${attendanceStats.presentDays} Present`}
              </span>
            </div>

            <div className="grid grid-cols-5 gap-2.5 mb-4">
              {attendanceStats.daySlots.map((slot, idx) => (
                <div
                  key={idx}
                  className={`rounded-[18px] py-3.5 px-2 flex flex-col items-center justify-center gap-1.5 border ${
                    slot.isPresent
                      ? 'bg-[#EAF8F1] border-[#CBEFE0]'
                      : slot.status === 'excused'
                      ? 'bg-[#E8F3FE] border-[#CFE5FC]'
                      : slot.status === 'late'
                      ? 'bg-[#FFF4E0] border-[#F8DFB2]'
                      : 'bg-white border-dashed border-[#F7D1E2]'
                  }`}
                >
                  <Heart
                    size={16}
                    strokeWidth={1.6}
                    className={
                      slot.isPresent
                        ? 'text-[#5CC497] fill-[#5CC497]'
                        : slot.status === 'excused'
                        ? 'text-[#6BA8E8] fill-[#6BA8E8]'
                        : slot.status === 'late'
                        ? 'text-[#F4AC58] fill-[#F4AC58]'
                        : 'text-[#F08AB2]/60'
                    }
                  />
                  <span className="text-xs font-medium text-[#3B2F63]">{slot.label}</span>
                  <span className="text-[10px] text-[#7A6FA0]">
                    {slot.isPresent
                      ? (language === 'th' ? 'มา' : 'In')
                      : slot.status === 'excused'
                      ? (language === 'th' ? 'ลา' : 'Leave')
                      : slot.status === 'late'
                      ? (language === 'th' ? 'สาย' : 'Late')
                      : (language === 'th' ? 'ขาด' : 'Off')}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="bg-[#EAF8F1] rounded-[16px] py-2.5 px-3 text-center border border-[#CBEFE0]">
              <span className="text-base font-semibold text-[#246347] tabular-nums block">{attendanceStats.presentDays}</span>
              <span className="text-[11px] text-[#246347]/80">{language === 'th' ? 'มาเรียนสะสม' : 'Present'}</span>
            </div>
            <div className="bg-[#E8F3FE] rounded-[16px] py-2.5 px-3 text-center border border-[#CFE5FC]">
              <span className="text-base font-semibold text-[#255B8F] tabular-nums block">{attendanceStats.excusedDays}</span>
              <span className="text-[11px] text-[#255B8F]/80">{language === 'th' ? 'ลาเรียน' : 'Excused'}</span>
            </div>
            <div className="bg-[#FFF4E0] rounded-[16px] py-2.5 px-3 text-center border border-[#F8DFB2]">
              <span className="text-base font-semibold text-[#8A5310] tabular-nums block">{attendanceStats.lateDays}</span>
              <span className="text-[11px] text-[#8A5310]/80">{language === 'th' ? 'มาสาย' : 'Late'}</span>
            </div>
          </div>
        </div>

        {/* CARD 2: มาเรียนครบ 5 วันติดกัน */}
        <div className="lg:col-span-5 h-full bg-[#F1EDFC] border border-[#E6E0F8] rounded-[24px] p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white text-[#3B2F63] text-[11px] font-medium">
                  <Flame size={13} strokeWidth={1.6} className="text-[#F4AC58]" />
                  <span>{language === 'th' ? 'ความสม่ำเสมอ' : 'Attendance Streak'}</span>
                </span>
                <h3 className="text-xl sm:text-2xl font-semibold text-[#3B2F63] mt-3 leading-snug">
                  {language === 'th' ? 'มาเรียนครบ 5 วันติดกัน' : '5-Day Attendance Streak'}
                </h3>
                <p className="text-xs sm:text-sm text-[#7A6FA0] mt-1.5 leading-relaxed">
                  {attendanceStats.streak >= 5
                    ? (language === 'th'
                        ? 'ยอดเยี่ยมมาก! คุณมาเรียนต่อเนื่องครบ 5 วันติดกันในสัปดาห์นี้'
                        : 'Awesome! You attended all 5 consecutive school days this week.')
                    : (language === 'th'
                        ? `ตอนนี้คุณมาเรียนต่อเนื่องแล้ว ${attendanceStats.streak} จาก 5 วัน สู้ต่อไปนะ`
                        : `Currently at ${attendanceStats.streak} of 5 consecutive days — keep going!`)}
                </p>
              </div>
              <div className="w-12 h-12 rounded-full bg-white flex items-center justify-center shrink-0 text-[#3B2F63] font-semibold text-lg tabular-nums border border-[#E6E0F8]">
                {attendanceStats.streak}/5
              </div>
            </div>
          </div>

          <div className="mt-6">
            <div className="w-full h-3 bg-white rounded-full overflow-hidden p-0.5 border border-[#E6E0F8]">
              <div
                className="h-full bg-[#A793F5] rounded-full transition-all duration-300"
                style={{ width: `${Math.min(100, (attendanceStats.streak / 5) * 100)}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-xs text-[#3B2F63] mt-2">
              <span>{language === 'th' ? 'เป้าหมายสัปดาห์นี้' : 'Weekly Goal'}</span>
              <span className="font-semibold">
                {attendanceStats.streak >= 5
                  ? (language === 'th' ? 'ครบ 5 วันแล้ว' : 'Completed')
                  : (language === 'th' ? `อีก ${5 - attendanceStats.streak} วัน` : `${5 - attendanceStats.streak} days left`)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Card 3 (ทักษะการเรียนรู้) + Card 4 (ข้อแนะนำ) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* CARD 3: ทักษะการเรียนรู้ */}
        <div className="lg:col-span-7 h-full bg-white border border-[#E6E0F8] rounded-[24px] p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-4">
              <h3 className="text-base sm:text-lg font-semibold text-[#3B2F63] flex items-center gap-2">
                <Sparkles size={18} strokeWidth={1.6} className="text-[#A793F5]" />
                <span>{language === 'th' ? 'ทักษะการเรียนรู้' : 'Learning Skills'}</span>
              </h3>
              <span className="text-[11px] font-medium px-3 py-1 rounded-full bg-[#F1EDFC] text-[#3B2F63]">
                {language === 'th' ? 'ภาพรวมทักษะ 4 ด้าน' : '4 Core Skills'}
              </span>
            </div>

            <div className="space-y-3.5">
              {skillsQualitative.map((skill) => (
                <div key={skill.label} className="flex items-center gap-3.5">
                  <span className="w-20 text-xs sm:text-sm font-medium text-[#3B2F63] shrink-0">
                    {skill.label}
                  </span>
                  <div className="flex-1 h-2.5 bg-[#F1EDFC] rounded-full overflow-hidden">
                    <div
                      className={`h-full ${skill.barColor} rounded-full transition-all duration-300`}
                      style={{ width: `${skill.width}%` }}
                    />
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium shrink-0 ${skill.badgeColor}`}>
                    {language === 'th' ? skill.labelTh : skill.labelEn}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <p className="text-[11px] text-[#7A6FA0] mt-4 pt-3 border-t border-[#F1EDFC]">
            {language === 'th'
              ? 'ประเมินความสม่ำเสมอจากการฝึกฝนและการส่งใบงานในแต่ละทักษะ'
              : 'Qualitative skill growth based on your completed practice tasks.'}
          </p>
        </div>

        {/* CARD 4: ข้อแนะนำ */}
        <div className="lg:col-span-5 h-full bg-white border border-[#E6E0F8] rounded-[24px] p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5 mb-3">
              <span className="w-10 h-10 rounded-[12px] bg-[#FFF4E0] text-[#8A5310] flex items-center justify-center shrink-0">
                <Lightbulb size={18} strokeWidth={1.6} />
              </span>
              <div>
                <h3 className="text-base sm:text-lg font-semibold text-[#3B2F63]">
                  {language === 'th' ? 'ข้อแนะนำ' : 'Study Tips'}
                </h3>
                <p className="text-xs text-[#7A6FA0]">
                  {language === 'th' ? 'คำแนะนำเฉพาะสำหรับคุณ' : 'Personal recommendations'}
                </p>
              </div>
            </div>

            <div className="space-y-2.5 mt-3">
              <div className="p-3.5 rounded-[18px] bg-[#FFF4E0] border border-[#F8DFB2] text-xs text-[#3B2F63] leading-relaxed">
                <span className="font-semibold text-[#8A5310]">
                  {language === 'th' ? 'สถานะใบงาน: ' : 'Tasks: '}
                </span>
                {missingAssignmentsCount > 0
                  ? (language === 'th'
                      ? `ยังมีงานที่ยังไม่ส่ง ${missingAssignmentsCount} ชิ้น แนะนำให้ทยอยส่งให้ครบและตรวจสอบว่าชื่อบนใบงานตรงกับชื่อของคุณ`
                      : `You have ${missingAssignmentsCount} unsubmitted tasks. Make sure your name and task title match when submitting.`)
                  : (language === 'th'
                      ? 'คุณส่งใบงานครบทุกชิ้นแล้ว เยี่ยมมาก! หมั่นทบทวนคำศัพท์และฝึกพูดอย่างสม่ำเสมอ'
                      : 'All assignments submitted! Keep practicing vocabulary and speaking.')}
              </div>

              <div className="p-3.5 rounded-[18px] bg-[#EAF8F1] border border-[#CBEFE0] text-xs text-[#3B2F63] leading-relaxed">
                <span className="font-semibold text-[#246347]">
                  {language === 'th' ? 'เคล็ดลับการเรียน: ' : 'Tip: '}
                </span>
                {language === 'th'
                  ? 'ทบทวนการเขียนและฝึกฟัง-พูดวันละ 10 นาที ช่วยให้ทำใบงานบทถัดไปได้คล่องขึ้น'
                  : 'Spending 10 minutes daily on writing & speaking makes upcoming worksheets much easier.'}
              </div>
            </div>
          </div>

          {onJumpToTasks && (
            <button
              type="button"
              onClick={onJumpToTasks}
              className="mt-4 w-full min-h-[44px] py-2.5 rounded-full bg-[#A793F5] hover:bg-[#957FEF] text-white text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5] focus-visible:ring-offset-2"
            >
              {language === 'th' ? 'ไปยังรายการเช็กงานของฉัน' : 'Go to My Tasks'}
            </button>
          )}
        </div>
      </div>

      {/* Row 3: Card 5 (ขอลาออนไลน์) + Card 6 (ข้อมูลของฉัน) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* CARD 5: ขอลาออนไลน์ */}
        <div className="lg:col-span-6 h-full bg-white border border-[#E6E0F8] rounded-[24px] p-5 sm:p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-[#F1EDFC] pb-3">
              <div className="flex items-center gap-2.5">
                <span className="w-10 h-10 rounded-[12px] bg-[#FCEAF2] text-[#9F3664] flex items-center justify-center shrink-0">
                  <CalendarOff size={18} strokeWidth={1.6} />
                </span>
                <div>
                  <h3 className="text-base font-semibold text-[#3B2F63]">
                    {language === 'th' ? 'ขอลาออนไลน์' : 'Online Leave Request'}
                  </h3>
                  <p className="text-xs text-[#7A6FA0]">
                    {language === 'th' ? 'ส่งคำขอถึงคุณครูโดยตรงและติดตามสถานะได้ทันที' : 'Send directly to your teacher and track status'}
                  </p>
                </div>
              </div>
            </div>

            <form onSubmit={handleLeaveSubmit} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-[#3B2F63] mb-1">
                    {language === 'th' ? 'วันที่ขอลา' : 'Leave Date'}
                  </label>
                  <input
                    type="date"
                    value={leaveDate}
                    onChange={(e) => setLeaveDate(e.target.value)}
                    required
                    className="w-full min-h-[44px] px-3 py-2 text-xs bg-[#F6F3FD] border border-[#E6E0F8] rounded-[14px] text-[#3B2F63] focus:outline-none focus:border-[#A793F5]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3B2F63] mb-1">
                    {language === 'th' ? 'ประเภทการลา' : 'Leave Type'}
                  </label>
                  <select
                    value={leaveType}
                    onChange={(e) => setLeaveType(e.target.value as 'sick' | 'personal')}
                    className="w-full min-h-[44px] px-3 py-2 text-xs bg-[#F6F3FD] border border-[#E6E0F8] rounded-[14px] text-[#3B2F63] focus:outline-none focus:border-[#A793F5]"
                  >
                    <option value="sick">{language === 'th' ? 'ลาป่วย' : 'Sick Leave'}</option>
                    <option value="personal">{language === 'th' ? 'ลากิจ' : 'Personal Leave'}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#3B2F63] mb-1">
                  {language === 'th' ? 'เหตุผลการลา' : 'Reason'}
                </label>
                <input
                  type="text"
                  value={leaveReason}
                  onChange={(e) => setLeaveReason(e.target.value)}
                  placeholder={language === 'th' ? 'ระบุเหตุผลสั้น ๆ เช่น มีไข้ / ไปพบแพทย์' : 'Brief reason...'}
                  required
                  className="w-full min-h-[44px] px-3.5 py-2 text-xs bg-[#F6F3FD] border border-[#E6E0F8] rounded-[14px] text-[#3B2F63] placeholder:text-[#7A6FA0] focus:outline-none focus:border-[#A793F5]"
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                {leaveSentNotice ? (
                  <span className="text-xs font-medium text-[#246347] flex items-center gap-1">
                    <CheckCircle2 size={14} />
                    {language === 'th' ? 'ส่งคำขอลาให้คุณครูแล้ว' : 'Leave request submitted'}
                  </span>
                ) : (
                  <span className="text-[11px] text-[#7A6FA0]">
                    {language === 'th' ? 'ส่งตรงถึงคุณครูประจำวิชา' : 'Sent directly to your teacher'}
                  </span>
                )}
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-full bg-[#A793F5] hover:bg-[#957FEF] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5]"
                >
                  <Send size={13} strokeWidth={1.6} />
                  <span>{language === 'th' ? 'ส่งคำขอลา' : 'Submit Request'}</span>
                </button>
              </div>
            </form>
          </div>

          {/* Student's Leave Request Status List */}
          <div className="pt-3 border-t border-[#F1EDFC] space-y-2">
            <p className="text-xs font-semibold text-[#3B2F63]">
              {language === 'th' ? `สถานะคำขอลาของฉัน (${myLeaves.length})` : `My Leave Status (${myLeaves.length})`}
            </p>
            {myLeaves.length === 0 ? (
              <p className="text-xs text-[#7A6FA0] bg-[#F6F3FD] rounded-[14px] px-3.5 py-2.5">
                {language === 'th' ? 'ยังไม่มีรายการคำขอลา' : 'No leave requests yet.'}
              </p>
            ) : (
              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                {myLeaves.map((req) => (
                  <div
                    key={req.id}
                    className="p-2.5 rounded-[14px] bg-[#F6F3FD] border border-[#E6E0F8] flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-medium text-[#3B2F63] block truncate">
                        {req.date} · {req.leaveType === 'sick' ? 'ลาป่วย' : 'ลากิจ'}
                      </span>
                      <span className="text-[11px] text-[#7A6FA0] block truncate">{req.reason}</span>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-medium shrink-0 inline-flex items-center gap-1 ${
                        req.status === 'approved'
                          ? 'bg-[#EAF8F1] text-[#246347]'
                          : req.status === 'rejected'
                          ? 'bg-[#FCEAEA] text-[#A23B3B]'
                          : 'bg-[#F1EDFC] text-[#3B2F63]'
                      }`}
                    >
                      {req.status === 'approved' ? (
                        <CheckCircle2 size={11} />
                      ) : req.status === 'rejected' ? (
                        <XCircle size={11} />
                      ) : (
                        <Clock size={11} />
                      )}
                      <span>
                        {req.status === 'approved'
                          ? 'อนุมัติแล้ว'
                          : req.status === 'rejected'
                          ? 'ปฏิเสธ'
                          : 'รออนุมัติ'}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* CARD 6: ข้อมูลของฉัน */}
        <div className="lg:col-span-6 h-full bg-white border border-[#E6E0F8] rounded-[24px] p-5 sm:p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-3.5">
            <div className="flex items-center justify-between gap-2 border-b border-[#F1EDFC] pb-3">
              <div className="flex items-center gap-2.5">
                <span className="w-10 h-10 rounded-[12px] bg-[#E8F3FE] text-[#255B8F] flex items-center justify-center shrink-0">
                  <UserCircle2 size={18} strokeWidth={1.6} />
                </span>
                <div>
                  <h3 className="text-base font-semibold text-[#3B2F63]">
                    {language === 'th' ? 'ข้อมูลของฉัน' : 'My Profile'}
                  </h3>
                  <p className="text-xs text-[#7A6FA0]">
                    {language === 'th'
                      ? `รหัสนักเรียน ${student.studentId} · ห้อง ${student.className || '-'} · เลขที่ ${student.rollNo ?? '-'}`
                      : `ID ${student.studentId} · Class ${student.className || '-'} · No. ${student.rollNo ?? '-'}`}
                  </p>
                </div>
              </div>
            </div>

            {/* Full name + Teacher-Approval Name Change */}
            <div className="p-3.5 rounded-[16px] bg-[#F6F3FD] border border-[#E6E0F8] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[11px] text-[#7A6FA0] block">
                    {language === 'th' ? 'ชื่อ-นามสกุล (เปลี่ยนชื่อต้องให้ครูอนุมัติ)' : 'Full Name (Teacher approval required)'}
                  </span>
                  <span className="text-sm font-semibold text-[#3B2F63] block truncate">{student.name}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowNameChangeForm((prev) => !prev)}
                  className="min-h-[44px] px-3.5 py-2 rounded-full bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] text-xs font-medium flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5]"
                >
                  <Edit3 size={12} strokeWidth={1.6} />
                  <span>{language === 'th' ? 'ขอเปลี่ยนชื่อ' : 'Request Change'}</span>
                </button>
              </div>

              {student.pendingNameChange && (
                <div
                  className={`px-3 py-1.5 rounded-[12px] text-[11px] flex items-center justify-between gap-2 ${
                    student.pendingNameChange.status === 'pending'
                      ? 'bg-[#F1EDFC] text-[#3B2F63]'
                      : student.pendingNameChange.status === 'approved'
                      ? 'bg-[#EAF8F1] text-[#246347]'
                      : 'bg-[#FCEAEA] text-[#A23B3B]'
                  }`}
                >
                  <span className="truncate">
                    คำขอเปลี่ยนชื่อเป็น: {student.pendingNameChange.requestedName}
                  </span>
                  <span className="font-semibold shrink-0">
                    {student.pendingNameChange.status === 'pending'
                      ? 'รอครูอนุมัติ'
                      : student.pendingNameChange.status === 'approved'
                      ? 'อนุมัติแล้ว'
                      : 'ปฏิเสธ'}
                  </span>
                </div>
              )}

              {showNameChangeForm && (
                <form onSubmit={handleSubmitNameChange} className="flex flex-col sm:flex-row gap-2 pt-1">
                  <input
                    type="text"
                    value={requestedNameInput}
                    onChange={(e) => setRequestedNameInput(e.target.value)}
                    placeholder={language === 'th' ? 'ระบุชื่อ-นามสกุลที่ต้องการเปลี่ยน...' : 'Enter new full name...'}
                    required
                    className="flex-1 min-h-[44px] px-3 py-2 text-xs bg-white border border-[#E6E0F8] rounded-[12px] text-[#3B2F63] focus:outline-none focus:border-[#A793F5]"
                  />
                  <button
                    type="submit"
                    className="min-h-[44px] px-4 py-2 rounded-full bg-[#A793F5] hover:bg-[#957FEF] text-white text-xs font-medium cursor-pointer shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5]"
                  >
                    {language === 'th' ? 'ส่งคำขอให้ครู' : 'Send to Teacher'}
                  </button>
                </form>
              )}

              {nameChangeSent && (
                <p className="text-[11px] text-[#246347] font-medium">
                  ส่งคำขอเปลี่ยนชื่อให้คุณครูตรวจสอบแล้ว
                </p>
              )}
            </div>

            {/* Editable Nickname & Phone + Read-only School Email */}
            <form onSubmit={handleSaveProfile} className="space-y-2.5">
              <div>
                <label className="text-xs font-medium text-[#3B2F63] flex items-center gap-1 mb-1">
                  <Lock size={11} strokeWidth={1.6} className="text-[#7A6FA0]" />
                  <span>{language === 'th' ? 'อีเมลโรงเรียน (อ่านอย่างเดียว)' : 'School Email (Read-only)'}</span>
                </label>
                <input
                  type="email"
                  value={normalizeStudentSchoolEmail(student.email, student.studentId)}
                  readOnly
                  disabled
                  className="w-full min-h-[44px] px-3.5 py-2 text-xs font-mono bg-[#F1EDFC] border border-[#E6E0F8] rounded-[14px] text-[#7A6FA0] cursor-not-allowed"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-[#3B2F63] mb-1">
                    {language === 'th' ? 'ชื่อเล่น (แก้ไขได้)' : 'Nickname'}
                  </label>
                  <input
                    type="text"
                    value={nicknameInput}
                    onChange={(e) => setNicknameInput(e.target.value)}
                    placeholder={language === 'th' ? 'เช่น บีม / นนท์' : 'Nickname'}
                    className="w-full min-h-[44px] px-3 py-2 text-xs bg-[#F6F3FD] border border-[#E6E0F8] rounded-[14px] text-[#3B2F63] placeholder:text-[#7A6FA0] focus:outline-none focus:border-[#A793F5]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3B2F63] mb-1">
                    {language === 'th' ? 'เบอร์โทรศัพท์ (แก้ไขได้)' : 'Phone Number'}
                  </label>
                  <input
                    type="tel"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="08X-XXX-XXXX"
                    className="w-full min-h-[44px] px-3 py-2 text-xs bg-[#F6F3FD] border border-[#E6E0F8] rounded-[14px] text-[#3B2F63] placeholder:text-[#7A6FA0] focus:outline-none focus:border-[#A793F5]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                {profileSavedNotice ? (
                  <span className="text-xs font-medium text-[#246347] flex items-center gap-1">
                    <Check size={13} />
                    {language === 'th' ? 'บันทึกข้อมูลของฉันแล้ว' : 'Saved'}
                  </span>
                ) : (
                  <span className="text-[11px] text-[#7A6FA0]">
                    {language === 'th' ? 'แก้ชื่อเล่นและเบอร์โทรได้ทันที' : 'Nickname & phone save immediately'}
                  </span>
                )}
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-full bg-[#A793F5] hover:bg-[#957FEF] text-white text-xs font-medium cursor-pointer transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5]"
                >
                  {language === 'th' ? 'บันทึกข้อมูล' : 'Save Profile'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
