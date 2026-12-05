import React, { useState } from 'react';
import {
  Student,
  Assignment,
  AssignmentStatus,
  SubmissionApprovalItem,
  MAX_WORKSHEET_POINTS,
  clampWorksheetPoints,
  clampStudentScore,
  getSmartAssignmentStatus
} from '../types';
import {
  FileText,
  Calendar,
  PlusCircle,
  AlertCircle,
  BookOpen,
  Check,
  Trash2,
  Clock
} from 'lucide-react';
import { Language } from '../lib/translations';
import OmrCameraModal from './OmrCameraModal';
import { isSafeHttpUrl } from '../lib/appSettings';
import { getSchoolDateString } from '../lib/dateUtils';

interface AssignmentsViewProps {
  students: Student[];
  assignments: Assignment[];
  approvalQueue?: SubmissionApprovalItem[];
  addAssignment: (
    title: string,
    subject: string,
    dueDate: string,
    maxPoints: number,
    dueDateEnabled?: boolean
  ) => void;
  deleteAssignment: (id: string) => void;
  updateStudentAssignmentStatus: (studentId: string, assignmentId: string, status: AssignmentStatus) => void;
  updateStudentScore: (studentId: string, assignmentId: string, score: number) => void;
  onNavigate: (tab: string, itemDetailId?: string) => void;
  language?: Language;
  updateAssignmentMaxPoints?: (assignmentId: string, maxPoints: number) => void;
  updateAssignmentDueDate?: (assignmentId: string, dueDate: string, dueDateEnabled: boolean) => void;
  onApproveSubmission?: (approvalId: string, finalScore: number) => void;
  onRejectSubmission?: (approvalId: string) => void;
  saveAllChanges?: (silent?: boolean) => void;
}

export default function AssignmentsView({
  students,
  assignments,
  approvalQueue = [],
  addAssignment,
  deleteAssignment,
  updateStudentAssignmentStatus,
  updateStudentScore,
  onNavigate,
  language = 'th',
  updateAssignmentMaxPoints,
  updateAssignmentDueDate,
  onApproveSubmission,
  onRejectSubmission,
  saveAllChanges
}: AssignmentsViewProps) {
  const visibleStudents = students.filter((s) => !s.isHidden);

  const [selectedAsmId, setSelectedAsmId] = useState<string>(assignments[0]?.id || '');
  const [viewMode, setViewMode] = useState<'list' | 'detail'>('list');
  const [isOmrModalOpen, setIsOmrModalOpen] = useState(false);

  // Add assignment form state (defaults to 5 pts max; dueDateEnabled defaults to false so 'late' stays disabled)
  const [newTitle, setNewTitle] = useState('');
  const [newSubject, setNewSubject] = useState('31101');
  const [newDueDateEnabled, setNewDueDateEnabled] = useState(false);
  const [newDueDate, setNewDueDate] = useState('');
  const [newMaxPoints, setNewMaxPoints] = useState<number>(MAX_WORKSHEET_POINTS);
  const [maxPointsNotice, setMaxPointsNotice] = useState<string>('');
  const [formError, setFormError] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string>('');

  // Filters
  const [statusFilter, setStatusFilter] = useState<'all' | 'submitted' | 'not_submitted' | 'pending' | 'late'>('all');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [studentSearch, setStudentSearch] = useState('');

  const activeAssignment = assignments.find((a) => a.id === selectedAsmId) || assignments[0];
  const classNames = Array.from(new Set(visibleStudents.map((s) => s.className).filter(Boolean))).sort() as string[];
  const studentsInClass = classFilter === 'all' ? visibleStudents : visibleStudents.filter((s) => s.className === classFilter);

  const notifyClampedToFive = () => {
    setMaxPointsNotice('ระบบจำกัดสูงสุด 5 คะแนนต่อใบงาน (ปรับกลับเป็น 5 อัตโนมัติ)');
    setTimeout(() => setMaxPointsNotice(''), 3500);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) {
      setFormError('กรุณาระบุชื่อใบงาน');
      return;
    }
    setFormError('');
    const safeMax = clampWorksheetPoints(newMaxPoints);
    if (newMaxPoints > MAX_WORKSHEET_POINTS) {
      notifyClampedToFive();
    }
    addAssignment(
      newTitle.trim(),
      newSubject,
      newDueDateEnabled ? newDueDate : '',
      safeMax,
      newDueDateEnabled && Boolean(newDueDate)
    );
    setNewTitle('');
    setNewMaxPoints(MAX_WORKSHEET_POINTS);
    setNewDueDateEnabled(false);
    setNewDueDate('');
    setShowAddForm(false);
  };

  if (!activeAssignment) {
    return (
      <div className="p-8 text-center bg-white rounded-[28px] border border-[#E5DDF7]" id="assignments-empty-state">
        <FileText size={40} className="mx-auto text-[#7A6FA0] mb-3" />
        <h2 className="text-base font-semibold text-[#3B2F63]">ยังไม่มีรายการใบงาน</h2>
      </div>
    );
  }

  const isLateEnabled = Boolean(activeAssignment.dueDateEnabled && activeAssignment.dueDate);

  const assignmentStates = studentsInClass.map((s) => getSmartAssignmentStatus(s, activeAssignment.id, activeAssignment));
  const submittedCount = assignmentStates.filter((st) => st === 'submitted' || st === 'late').length;
  const pendingReviewCount = assignmentStates.filter((st) => st === 'pending').length;
  const notSubmittedCount = assignmentStates.filter((st) => st === 'missing').length;
  const completionRate = studentsInClass.length > 0 ? Math.round((submittedCount / studentsInClass.length) * 100) : 0;

  const pendingApprovalsForAsm = approvalQueue.filter(
    (item) => item.assignmentId === activeAssignment.id && item.status === 'pending'
  );

  const filteredStudents = studentsInClass.filter((s) => {
    const q = studentSearch.toLowerCase().trim();
    const matchesSearch =
      !q ||
      s.name.toLowerCase().includes(q) ||
      s.studentId.toLowerCase().includes(q);
    const status = getSmartAssignmentStatus(s, activeAssignment.id, activeAssignment);
    if (statusFilter === 'submitted') return matchesSearch && (status === 'submitted' || status === 'late');
    if (statusFilter === 'not_submitted') return matchesSearch && status === 'missing';
    if (statusFilter === 'pending') return matchesSearch && status === 'pending';
    if (statusFilter === 'late') return matchesSearch && status === 'late';
    return matchesSearch;
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5" id="assignments-view-root">
      {/* LEFT COLUMN: ASSIGNMENT DIRECTORY */}
      <div className={`lg:col-span-1 space-y-4 ${viewMode === 'detail' ? 'hidden lg:block' : 'block'}`}>
        <div className="bg-white p-5 rounded-[28px] border border-[#E5DDF7]">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#3B2F63] flex items-center gap-1.5">
                <BookOpen size={16} strokeWidth={1.6} className="text-[#A793F5]" />
                <span>รายการใบงานทั้งหมด</span>
              </h2>
              <p className="text-xs text-[#7A6FA0] mt-0.5">{assignments.length} ใบงาน · สูงสุด 5 คะแนน/ใบ</p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddForm(!showAddForm)}
              className="min-h-[44px] px-4 py-2 bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] rounded-full flex items-center gap-1.5 text-xs font-medium cursor-pointer transition-colors"
            >
              <PlusCircle size={15} strokeWidth={1.6} />
              <span>{showAddForm ? 'ปิด' : 'เพิ่มใบงาน'}</span>
            </button>
          </div>

          {showAddForm && (
            <form onSubmit={handleSubmit} className="mt-4 pt-4 border-t border-[#F1EDFC] space-y-3 text-left">
              <div>
                <label className="block text-xs font-medium text-[#3B2F63] mb-1">ชื่อใบงาน</label>
                <input
                  type="text"
                  placeholder="เช่น Unit 1: Reading Comprehension"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full min-h-[44px] text-xs px-3.5 py-2 bg-[#F6F3FD] border border-[#E5DDF7] rounded-[16px] text-[#3B2F63]"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-[#3B2F63] mb-1">รหัสวิชา</label>
                  <select
                    value={newSubject}
                    onChange={(e) => setNewSubject(e.target.value)}
                    className="w-full min-h-[44px] text-xs px-3.5 py-2 bg-[#F6F3FD] border border-[#E5DDF7] rounded-[16px] text-[#3B2F63]"
                  >
                    <option value="31101">31101</option>
                    <option value="31209">31209</option>
                    <option value="ภาษาอังกฤษ">ภาษาอังกฤษ</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3B2F63] mb-1">คะแนนเต็ม (สูงสุด 5)</label>
                  <input
                    type="number"
                    value={newMaxPoints}
                    min={1}
                    max={MAX_WORKSHEET_POINTS}
                    onChange={(e) => {
                      const raw = Number(e.target.value);
                      if (raw > MAX_WORKSHEET_POINTS) {
                        setNewMaxPoints(MAX_WORKSHEET_POINTS);
                        notifyClampedToFive();
                      } else {
                        setNewMaxPoints(Math.max(1, raw || 1));
                      }
                    }}
                    className="w-full min-h-[44px] text-xs px-3.5 py-2 bg-[#F6F3FD] border border-[#E5DDF7] rounded-[16px] font-mono text-[#3B2F63]"
                  />
                </div>
              </div>

              <div className="p-3 rounded-[16px] bg-[#F6F3FD] border border-[#E5DDF7] space-y-2">
                <label className="flex items-center gap-2 text-xs font-medium text-[#3B2F63] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newDueDateEnabled}
                    onChange={(e) => setNewDueDateEnabled(e.target.checked)}
                    className="rounded accent-[#A793F5]"
                  />
                  <span>ตั้งวันกำหนดส่ง (เพื่อเปิดสถานะ "ส่งช้า")</span>
                </label>
                {newDueDateEnabled && (
                  <input
                    type="date"
                    value={newDueDate}
                    onChange={(e) => setNewDueDate(e.target.value)}
                    required
                    className="w-full min-h-[44px] text-xs px-3 py-1.5 bg-white border border-[#E5DDF7] rounded-[12px] text-[#3B2F63]"
                  />
                )}
              </div>

              {formError && <p className="text-xs text-[#C44827]">{formError}</p>}

              <button
                type="submit"
                className="w-full min-h-[44px] bg-[#A793F5] hover:bg-[#957FEF] text-white py-2.5 text-xs font-medium rounded-full cursor-pointer transition-colors"
              >
                สร้างใบงานใหม่
              </button>
            </form>
          )}
        </div>

        {/* Assignments Bento Cards */}
        <div className="space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
          {assignments.map((asm) => {
            const isSelected = asm.id === activeAssignment.id;
            const states = studentsInClass.map((s) => getSmartAssignmentStatus(s, asm.id, asm));
            const done = states.filter((st) => st === 'submitted' || st === 'late').length;
            const pct = studentsInClass.length > 0 ? Math.round((done / studentsInClass.length) * 100) : 0;

            return (
              <div
                key={asm.id}
                className={`p-4 rounded-[22px] border transition-colors ${
                  isSelected
                    ? 'bg-[#F1EDFC] border-[#A793F5] text-[#3B2F63]'
                    : 'bg-white border-[#E5DDF7] hover:bg-[#F6F3FD] text-[#3B2F63]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-white text-[#3B2F63] border border-[#E5DDF7] font-medium">
                    {asm.subject}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-mono font-semibold text-[#7A6FA0]">เต็ม {asm.maxPoints}</span>
                    {!isSelected && (
                      confirmDeleteId === asm.id ? (
                        <button
                          type="button"
                          onClick={() => {
                            deleteAssignment(asm.id);
                            setConfirmDeleteId('');
                          }}
                          className="min-h-[44px] px-3 py-1 rounded-full bg-[#FF7A59] text-white text-[11px] font-medium cursor-pointer"
                        >
                          ยืนยันลบ
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(asm.id)}
                          className="min-h-[44px] min-w-[44px] rounded-full hover:bg-[#FFE6DF] text-[#7A6FA0] hover:text-[#C44827] inline-flex items-center justify-center cursor-pointer"
                          title="ลบใบงาน"
                        >
                          <Trash2 size={14} strokeWidth={1.6} />
                        </button>
                      )
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedAsmId(asm.id);
                    setViewMode('detail');
                  }}
                  className="w-full min-h-[44px] text-left mt-1.5 rounded-[14px] cursor-pointer"
                >
                  <h3 className="text-sm font-semibold truncate text-[#3B2F63]">{asm.title}</h3>
                  <div className="flex items-center justify-between text-[11px] mt-1.5 text-[#7A6FA0]">
                    <span className="flex items-center gap-1">
                      <Calendar size={11} strokeWidth={1.6} />
                      {asm.dueDateEnabled && asm.dueDate ? `กำหนดส่ง ${asm.dueDate}` : 'ยังไม่ตั้งกำหนดส่ง'}
                    </span>
                    <span className="font-mono">
                      {done}/{studentsInClass.length} ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#E5DDF7] overflow-hidden mt-2">
                    <div className="h-full bg-[#A793F5] rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* RIGHT COLUMN: ACTIVE ASSIGNMENT STATUS & 5-POINT / DUE-DATE CONTROLS */}
      <div className={`lg:col-span-2 space-y-4 ${viewMode === 'list' ? 'hidden lg:block' : 'block'}`}>
        <button
          type="button"
          onClick={() => setViewMode('list')}
          className="lg:hidden w-full min-h-[44px] py-2.5 bg-[#F1EDFC] text-[#3B2F63] text-xs font-medium rounded-full cursor-pointer"
        >
          ← กลับไปรายการใบงาน
        </button>

        {maxPointsNotice && (
          <div className="p-3.5 rounded-[18px] bg-[#FFF0D4] text-[#7D5314] text-xs font-medium flex items-center gap-2">
            <AlertCircle size={15} strokeWidth={1.6} />
            <span>{maxPointsNotice}</span>
          </div>
        )}

        {/* Active Assignment Header Bento Card */}
        <div className="bg-white p-5 sm:p-6 rounded-[28px] border border-[#E5DDF7] space-y-4">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 border-b border-[#F1EDFC] pb-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-3 py-0.5 rounded-full bg-[#F1EDFC] text-[#3B2F63] text-xs font-medium">
                  {activeAssignment.subject}
                </span>
                <span
                  className={`px-3 py-0.5 rounded-full text-[11px] font-medium ${
                    isLateEnabled ? 'bg-[#FFF0D4] text-[#7D5314]' : 'bg-[#F6F3FD] text-[#7A6FA0]'
                  }`}
                >
                  {isLateEnabled
                    ? `กำหนดส่ง ${activeAssignment.dueDate} · เปิดสถานะส่งช้า`
                    : 'สถานะ "ส่งช้า" ปิดอยู่จนกว่าจะตั้งวันกำหนดส่ง'}
                </span>
              </div>
              <h1 className="text-lg sm:text-xl font-semibold text-[#3B2F63]">{activeAssignment.title}</h1>
            </div>

            {/* Max Points (strictly capped at 5) + Due Date Toggle */}
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <div className="flex items-center gap-1.5 bg-[#F6F3FD] px-3.5 min-h-[44px] rounded-full border border-[#E5DDF7]">
                <span className="text-xs text-[#7A6FA0]">คะแนนเต็ม:</span>
                <input
                  type="number"
                  min={1}
                  max={MAX_WORKSHEET_POINTS}
                  value={activeAssignment.maxPoints}
                  onChange={(e) => {
                    const raw = parseInt(e.target.value, 10) || 1;
                    if (raw > MAX_WORKSHEET_POINTS) {
                      notifyClampedToFive();
                    }
                    updateAssignmentMaxPoints?.(activeAssignment.id, clampWorksheetPoints(raw));
                  }}
                  className="w-10 text-center font-mono text-xs font-semibold text-[#3B2F63] bg-transparent outline-none"
                />
                <span className="text-xs text-[#7A6FA0]">/ 5</span>
              </div>

              {updateAssignmentDueDate && (
                <div className="flex items-center gap-1.5 bg-[#F6F3FD] px-3.5 min-h-[44px] rounded-full border border-[#E5DDF7]">
                  <label className="flex items-center gap-1.5 text-xs text-[#3B2F63] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(activeAssignment.dueDateEnabled)}
                      onChange={(e) => {
                        const enabled = e.target.checked;
                        const defaultD =
                          activeAssignment.dueDate || getSchoolDateString();
                        updateAssignmentDueDate(activeAssignment.id, defaultD, enabled);
                      }}
                      className="accent-[#A793F5]"
                    />
                    <span>กำหนดส่ง</span>
                  </label>
                  {activeAssignment.dueDateEnabled && (
                    <input
                      type="date"
                      value={activeAssignment.dueDate || ''}
                      onChange={(e) =>
                        updateAssignmentDueDate(activeAssignment.id, e.target.value, true)
                      }
                      className="text-xs bg-white px-2.5 py-1 rounded-full border border-[#E5DDF7] text-[#3B2F63]"
                    />
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="bg-[#C9F0DE]/60 p-3 rounded-[18px]">
              <span className="text-[11px] font-medium text-[#2E6B50] block">ส่งแล้ว</span>
              <span className="text-xl font-semibold text-[#2E6B50] tabular-nums">{submittedCount}</span>
              <span className="text-[10px] text-[#2E6B50]/80 block">{completionRate}% ของห้อง</span>
            </div>
            <div className="bg-[#FFF0D4] p-3 rounded-[18px]">
              <span className="text-[11px] font-medium text-[#7D5314] block">รออนุมัติ / ตรวจ</span>
              <span className="text-xl font-semibold text-[#7D5314] tabular-nums">
                {Math.max(pendingReviewCount, pendingApprovalsForAsm.length)}
              </span>
              <span className="text-[10px] text-[#7D5314]/80 block">รอครูอนุมัติคะแนน</span>
            </div>
            <div className="bg-[#FFE6DF] p-3 rounded-[18px]">
              <span className="text-[11px] font-medium text-[#C44827] block">ยังไม่ส่ง</span>
              <span className="text-xl font-semibold text-[#C44827] tabular-nums">{notSubmittedCount}</span>
              <span className="text-[10px] text-[#C44827]/80 block">ยังไม่มีการส่ง</span>
            </div>
          </div>

          {/* Pending Auto-Score Approval Queue for this Assignment */}
          {pendingApprovalsForAsm.length > 0 && onApproveSubmission && onRejectSubmission && (
            <div className="p-4 rounded-[20px] bg-[#F1EDFC] border border-[#E5DDF7] space-y-2.5">
              <p className="text-xs font-semibold text-[#3B2F63] flex items-center gap-1.5">
                <Clock size={14} strokeWidth={1.6} />
                <span>คิวรออนุมัติคะแนนสำหรับใบงานนี้ ({pendingApprovalsForAsm.length} รายการ)</span>
              </p>
              <div className="space-y-2">
                {pendingApprovalsForAsm.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-[16px] bg-white flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-[#3B2F63]">{item.studentName}</span>
                      <span className="text-[#7A6FA0] ml-1.5">
                        ({item.autoMatched ? 'ชื่อและงานตรงกัน · เสนอ 5/5' : 'รอตรวจชื่อ/งาน'})
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onApproveSubmission(item.id, Math.min(MAX_WORKSHEET_POINTS, item.suggestedScore))}
                        className="min-h-[44px] px-3.5 py-1.5 rounded-full bg-[#A793F5] hover:bg-[#957FEF] text-white text-[11px] font-medium cursor-pointer"
                      >
                        อนุมัติ ({Math.min(MAX_WORKSHEET_POINTS, item.suggestedScore)} คะแนน)
                      </button>
                      <button
                        type="button"
                        onClick={() => onRejectSubmission(item.id)}
                        className="min-h-[44px] px-3.5 py-1.5 rounded-full bg-[#FFE6DF] text-[#C44827] text-[11px] font-medium cursor-pointer"
                      >
                        ส่งกลับ
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Student Submissions Table Bento Card */}
        <div className="bg-white rounded-[28px] border border-[#E5DDF7] overflow-hidden">
          <div className="p-4 sm:p-5 bg-[#F6F3FD] border-b border-[#E5DDF7] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[#3B2F63]">สถานะการส่งงานรายบุคคล</h3>
              <p className="text-[11px] text-[#7A6FA0]">
                ครูเห็นสถานะส่งแล้ว / ยังไม่ส่ง · คะแนนเต็มใบงานละไม่เกิน 5 คะแนน
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                placeholder="ค้นชื่อ/รหัส..."
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                className="min-h-[44px] text-xs px-3.5 py-1.5 bg-white border border-[#E5DDF7] rounded-full text-[#3B2F63] w-36"
              />
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="min-h-[44px] text-xs px-3.5 py-1.5 bg-white border border-[#E5DDF7] rounded-full text-[#3B2F63] font-medium"
              >
                <option value="all">ทุกห้อง</option>
                {classNames.map((cls) => (
                  <option key={cls} value={cls}>
                    ห้อง {cls}
                  </option>
                ))}
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="min-h-[44px] text-xs px-3.5 py-1.5 bg-white border border-[#E5DDF7] rounded-full text-[#3B2F63]"
              >
                <option value="all">ทุกสถานะ</option>
                <option value="submitted">ส่งแล้ว</option>
                <option value="not_submitted">ยังไม่ส่ง</option>
                <option value="pending">รอตรวจ</option>
                {isLateEnabled && <option value="late">ส่งช้า</option>}
              </select>
            </div>
          </div>

          <div className="overflow-y-auto max-h-[460px] divide-y divide-[#F1EDFC]">
            {filteredStudents.map((student) => {
              const currentStatus = getSmartAssignmentStatus(student, activeAssignment.id, activeAssignment);
              const currentScore = clampStudentScore(student.scores[activeAssignment.id] || 0, activeAssignment.maxPoints);
              const subLink = student.submissionLinks?.[activeAssignment.id];

              return (
                <div
                  key={student.id}
                  className="p-3.5 sm:px-5 hover:bg-[#F6F3FD]/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => onNavigate('students', student.id)}
                      className="w-11 h-11 min-h-[44px] rounded-full bg-[#F1EDFC] text-[#3B2F63] font-semibold text-xs flex items-center justify-center shrink-0 cursor-pointer tabular-nums"
                    >
                      {student.rollNo ?? '-'}
                    </button>
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onNavigate('students', student.id)}
                        className="min-h-[44px] text-left text-xs font-semibold text-[#3B2F63] hover:text-[#A793F5] cursor-pointer block truncate"
                      >
                        {student.name}
                      </button>
                      <div className="flex items-center gap-2 text-[11px] text-[#7A6FA0]">
                        <span className="font-mono">รหัส {student.studentId}</span>
                        <span>· {student.className || '-'}</span>
                        {subLink && isSafeHttpUrl(subLink) && (
                          <a
                            href={subLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#3B2F63] font-medium hover:underline"
                          >
                            เปิดงาน ↗
                          </a>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (currentStatus === 'submitted' && currentScore === activeAssignment.maxPoints) {
                          updateStudentAssignmentStatus(student.id, activeAssignment.id, 'missing');
                          updateStudentScore(student.id, activeAssignment.id, 0);
                        } else {
                          updateStudentAssignmentStatus(student.id, activeAssignment.id, 'submitted');
                          updateStudentScore(student.id, activeAssignment.id, activeAssignment.maxPoints);
                        }
                      }}
                      className={`min-h-[44px] px-4 py-1.5 rounded-full text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors ${
                        currentStatus === 'submitted' && currentScore === activeAssignment.maxPoints
                          ? 'bg-[#A793F5] text-white'
                          : 'bg-[#F1EDFC] text-[#3B2F63] hover:bg-[#E7E0FA]'
                      }`}
                    >
                      <Check size={13} strokeWidth={1.7} />
                      <span>
                        {currentStatus === 'submitted' && currentScore === activeAssignment.maxPoints
                          ? 'ส่งแล้ว (เต็ม 5)'
                          : 'ให้เต็ม 5'}
                      </span>
                    </button>

                    <select
                      value={currentStatus}
                      onChange={(e) =>
                        updateStudentAssignmentStatus(
                          student.id,
                          activeAssignment.id,
                          e.target.value as AssignmentStatus
                        )
                      }
                      className={`min-h-[44px] px-3.5 py-1.5 rounded-full text-xs font-medium border cursor-pointer ${
                        currentStatus === 'submitted'
                          ? 'bg-[#C9F0DE] text-[#2E6B50] border-[#B2E6CE]'
                          : currentStatus === 'late'
                          ? 'bg-[#FFF0D4] text-[#7D5314] border-[#F5D08A]'
                          : currentStatus === 'pending'
                          ? 'bg-[#F1EDFC] text-[#3B2F63] border-[#E5DDF7]'
                          : 'bg-[#FFE6DF] text-[#C44827] border-[#FFCEBF]'
                      }`}
                    >
                      <option value="submitted">ส่งแล้ว</option>
                      <option value="missing">ยังไม่ส่ง</option>
                      <option value="pending">รอตรวจ</option>
                      <option value="late" disabled={!isLateEnabled}>
                        {isLateEnabled ? 'ส่งช้า' : 'ส่งช้า (ปิดอยู่จนกว่าจะตั้งกำหนดส่ง)'}
                      </option>
                    </select>

                    <div className="flex items-center gap-1 bg-[#F6F3FD] border border-[#E5DDF7] rounded-full px-3.5 min-h-[44px]">
                      <input
                        type="number"
                        min={0}
                        max={activeAssignment.maxPoints}
                        value={currentStatus === 'missing' ? 0 : currentStatus === 'pending' ? '' : currentScore}
                        placeholder="—"
                        onChange={(e) => {
                          const raw = e.target.value;
                          if (raw === '') {
                            updateStudentScore(student.id, activeAssignment.id, 0);
                            return;
                          }
                          const parsed = parseInt(raw, 10) || 0;
                          if (parsed > MAX_WORKSHEET_POINTS) {
                            notifyClampedToFive();
                          }
                          const clamped = clampStudentScore(parsed, activeAssignment.maxPoints);
                          updateStudentScore(student.id, activeAssignment.id, clamped);
                          if (currentStatus === 'pending' || currentStatus === 'missing') {
                            updateStudentAssignmentStatus(student.id, activeAssignment.id, 'submitted');
                          }
                        }}
                        className="w-9 text-center font-mono text-xs font-semibold bg-transparent text-[#3B2F63] outline-none"
                      />
                      <span className="text-[11px] text-[#7A6FA0]">/ {activeAssignment.maxPoints}</span>
                    </div>
                  </div>
                </div>
              );
            })}

            {filteredStudents.length === 0 && (
              <div className="py-10 text-center text-xs text-[#7A6FA0]">
                ไม่พบนักเรียนตามเงื่อนไขที่เลือก
              </div>
            )}
          </div>
        </div>
      </div>

      <OmrCameraModal
        isOpen={isOmrModalOpen}
        onClose={() => setIsOmrModalOpen(false)}
        activeAssignment={activeAssignment}
        students={visibleStudents}
        updateStudentScore={updateStudentScore}
        updateStudentAssignmentStatus={updateStudentAssignmentStatus}
        language={language}
        saveAllChanges={saveAllChanges}
      />
    </div>
  );
}
