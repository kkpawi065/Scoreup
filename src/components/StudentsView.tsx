import React, { useState, useMemo } from 'react';
import {
  Student,
  Assignment,
  getSmartAssignmentStatus,
  isValidStudentId,
  formatStudentSchoolEmail,
  normalizeStudentSchoolEmail,
  isValidStudentSchoolEmailForId
} from '../types';
import StudentProgressChart from './StudentProgressChart';
import { Language, translations } from '../lib/translations';
import { StudentAvatar } from './StudentAvatar';
import {
  User,
  Mail,
  Search,
  AlertCircle,
  Award,
  Users,
  UserPlus,
  Edit3,
  ArrowRightLeft,
  EyeOff,
  RotateCcw,
  History,
  CheckCircle2,
  X,
  ShieldCheck
} from 'lucide-react';

interface StudentsViewProps {
  students: Student[];
  assignments: Assignment[];
  selectedStudentId: string;
  setSelectedStudentId: (id: string) => void;
  onNavigate: (tab: string, itemDetailId?: string) => void;
  language?: Language;
  globalSearchTerm?: string;
  setGlobalSearchTerm?: (val: string) => void;
  onAddStudent: (payload: {
    studentId: string;
    name: string;
    email: string;
    className: string;
    rollNo: string;
    gender: 'Male' | 'Female';
  }) => { ok: boolean; error?: string };
  onEditStudent: (
    studentIdKey: string,
    updates: { studentId?: string; name: string; rollNo: string; className: string }
  ) => { ok: boolean; error?: string };
  onTransferStudent: (studentIdKey: string, newClassName: string, newRollNo: string) => void;
  onHideStudent: (studentIdKey: string) => void;
  onRestoreStudent: (studentIdKey: string) => void;
  onApproveNameChange?: (studentIdKey: string) => void;
  onRejectNameChange?: (studentIdKey: string) => void;
  onSyncFromGoogleSheet?: (customUrl?: string) => Promise<void>;
  isSyncing?: boolean;
  syncStatusMsg?: { type: 'success' | 'error'; text: string } | null;
}

export default function StudentsView({
  students,
  assignments,
  selectedStudentId,
  setSelectedStudentId,
  language = 'th',
  globalSearchTerm,
  setGlobalSearchTerm,
  onAddStudent,
  onEditStudent,
  onTransferStudent,
  onHideStudent,
  onRestoreStudent,
  onApproveNameChange,
  onRejectNameChange
}: StudentsViewProps) {
  const t = translations[language];

  const [searchTerm, setSearchTerm] = useState('');
  React.useEffect(() => {
    if (globalSearchTerm !== undefined) {
      setSearchTerm(globalSearchTerm);
    }
  }, [globalSearchTerm]);

  const handleSearchChange = (val: string) => {
    setSearchTerm(val);
    if (setGlobalSearchTerm) setGlobalSearchTerm(val);
  };

  const [rosterFilterMode, setRosterFilterMode] = useState<'active' | 'hidden'>('active');
  const [classFilter, setClassFilter] = useState<string>('All');
  const [rollFilter, setRollFilter] = useState<string>('');
  const [viewMode, setViewMode] = useState<'list' | 'detail'>('list');

  // Admin Modals State
  const [showAddModal, setShowAddModal] = useState(false);
  const [newStdCode, setNewStdCode] = useState('');
  const [newStdName, setNewStdName] = useState('');
  const [newStdEmail, setNewStdEmail] = useState('');
  const [newStdClass, setNewStdClass] = useState('ม.4/2');
  const [newStdRoll, setNewStdRoll] = useState('');
  const [newStdGender, setNewStdGender] = useState<'Male' | 'Female'>('Female');
  const [addError, setAddError] = useState('');

  // Edit modal
  const [showEditModal, setShowEditModal] = useState(false);
  const [editStudentId, setEditStudentId] = useState('');
  const [editName, setEditName] = useState('');
  const [editRoll, setEditRoll] = useState('');
  const [editClass, setEditClass] = useState('');
  const [editError, setEditError] = useState('');

  // Transfer confirmation modal
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [transferClass, setTransferClass] = useState('');
  const [transferRoll, setTransferRoll] = useState('');
  const [transferConfirmed, setTransferConfirmed] = useState(false);

  // Hide confirmation modal (never deletes!)
  const [showHideConfirmModal, setShowHideConfirmModal] = useState(false);

  const [adminToast, setAdminToast] = useState<string>('');

  const showToast = (msg: string) => {
    setAdminToast(msg);
    setTimeout(() => setAdminToast(''), 3200);
  };

  const uniqueClasses = useMemo(
    () => Array.from(new Set(students.map((s) => s.className || '').filter(Boolean))).sort(),
    [students]
  );

  const activeCount = useMemo(() => students.filter((s) => !s.isHidden).length, [students]);
  const hiddenCount = useMemo(() => students.filter((s) => !!s.isHidden).length, [students]);

  const filteredStudents = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return students
      .filter((s) => {
        if (rosterFilterMode === 'active' && s.isHidden) return false;
        if (rosterFilterMode === 'hidden' && !s.isHidden) return false;
        const matchesSearch =
          !q ||
          (s.name || '').toLowerCase().includes(q) ||
          (s.studentId || '').toLowerCase().includes(q) ||
          (s.email || '').toLowerCase().includes(q);
        const matchesClass = classFilter === 'All' || s.className === classFilter;
        const matchesRoll = !rollFilter.trim() || String(s.rollNo ?? '').trim() === rollFilter.trim();
        return matchesSearch && matchesClass && matchesRoll;
      })
      .sort((a, b) => {
        const valA = Number(a.rollNo) || 999;
        const valB = Number(b.rollNo) || 999;
        if (classFilter !== 'All') return valA - valB;
        return a.studentId.localeCompare(b.studentId);
      });
  }, [students, rosterFilterMode, searchTerm, classFilter, rollFilter]);

  const activeStudent =
    filteredStudents.find((s) => s.id === selectedStudentId) ||
    students.find((s) => s.id === selectedStudentId) ||
    filteredStudents[0];

  const getIndividualAvg = (student: Student) => {
    let sum = 0;
    let count = 0;
    assignments.forEach((asm) => {
      const status = getSmartAssignmentStatus(student, asm.id, asm);
      if (status === 'submitted' || status === 'late') {
        const score = student.scores[asm.id];
        if (score !== undefined) {
          sum += (score / (asm.maxPoints || 5)) * 100;
          count++;
        }
      } else if (status === 'missing') {
        count++;
      }
    });
    return count > 0 ? Math.round(sum / count) : 0;
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAddError('');
    const code = newStdCode.trim();
    if (!isValidStudentId(code)) {
      setAddError('รหัสนักเรียนต้องเป็นตัวเลข 5 หลักเท่านั้น (เช่น 21958)');
      return;
    }
    const email = (newStdEmail.trim() || formatStudentSchoolEmail(code)).toLowerCase();
    if (!isValidStudentSchoolEmailForId(email, code)) {
      setAddError(`อีเมลโรงเรียนต้องเป็นรูปแบบ ${formatStudentSchoolEmail(code)}`);
      return;
    }
    const res = onAddStudent({
      studentId: code,
      name: newStdName.trim(),
      email,
      className: newStdClass.trim() || 'ม.4/2',
      rollNo: newStdRoll.trim() || '-',
      gender: newStdGender
    });
    if (!res.ok) {
      setAddError(res.error || 'ไม่สามารถเพิ่มนักเรียนได้');
      return;
    }
    setShowAddModal(false);
    setNewStdCode('');
    setNewStdName('');
    setNewStdEmail('');
    setNewStdRoll('');
    showToast(`เพิ่มนักเรียนย้ายเข้า (รหัส ${code}) เรียบร้อยแล้ว`);
  };

  const openEditForActive = () => {
    if (!activeStudent) return;
    setEditStudentId(activeStudent.studentId);
    setEditName(activeStudent.name);
    setEditRoll(String(activeStudent.rollNo ?? ''));
    setEditClass(activeStudent.className || '');
    setEditError('');
    setShowEditModal(true);
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStudent) return;
    setEditError('');
    const cleanCode = editStudentId.trim();
    if (!isValidStudentId(cleanCode)) {
      setEditError('รหัสนักเรียนต้องเป็นตัวเลข 5 หลักเท่านั้น (เช่น 21958)');
      return;
    }
    const res = onEditStudent(activeStudent.id, {
      studentId: cleanCode,
      name: editName.trim(),
      rollNo: editRoll.trim(),
      className: editClass.trim()
    });
    if (!res.ok) {
      setEditError(res.error || 'ไม่สามารถบันทึกการแก้ไขได้');
      return;
    }
    setShowEditModal(false);
    showToast('บันทึกการแก้ไขและประวัติการเปลี่ยนแปลงเรียบร้อย');
  };

  const openTransferForActive = () => {
    if (!activeStudent) return;
    setTransferClass(activeStudent.className || 'ม.4/2');
    setTransferRoll(String(activeStudent.rollNo ?? ''));
    setTransferConfirmed(false);
    setShowTransferModal(true);
  };

  const handleTransferConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStudent) return;
    if (!transferConfirmed) {
      setTransferConfirmed(true);
      return;
    }
    onTransferStudent(activeStudent.id, transferClass.trim(), transferRoll.trim());
    setShowTransferModal(false);
    setTransferConfirmed(false);
    showToast(`ย้ายห้องนักเรียนรหัส ${activeStudent.studentId} ไปยัง ${transferClass} (คงประวัติเดิมครบถ้วน)`);
  };

  const handleConfirmHide = () => {
    if (!activeStudent) return;
    onHideStudent(activeStudent.id);
    setShowHideConfirmModal(false);
    showToast(`ซ่อนนักเรียน ${activeStudent.name} (ย้ายออก) แล้ว สามารถกู้คืนได้ตลอดเวลา`);
  };

  return (
    <div className="space-y-5" id="students-view-wrapper">
      {/* Top Teacher-Admin Control Bar */}
      <div className="bg-white rounded-[24px] p-4 sm:p-5 border border-[#E6E0F8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-semibold text-[#3B2F63] flex items-center gap-2">
            <ShieldCheck size={18} strokeWidth={1.6} className="text-[#A793F5]" />
            <span>{language === 'th' ? 'จัดการรายชื่อนักเรียน (เฉพาะครูแอดมิน)' : 'Student Directory (Teacher Admin)'}</span>
          </h2>
          <p className="text-xs text-[#7A6FA0] mt-0.5">
            {language === 'th'
              ? 'ใช้รหัสนักเรียนเป็นหลัก · เพิ่มย้ายเข้า ย้ายห้อง ซ่อน/กู้คืนเมื่อย้ายออก (ไม่ลบประวัติ) และบันทึกประวัติการแก้ไข'
              : 'Primary key by Student ID · Add transfers, move rooms, hide/restore without deleting, and audit edit history'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setRosterFilterMode('active')}
              className={`min-h-[44px] px-4 py-2 rounded-full text-xs font-medium cursor-pointer transition-colors ${
                rosterFilterMode === 'active'
                  ? 'bg-[#A793F5] text-white'
                  : 'bg-[#F1EDFC] text-[#3B2F63] hover:bg-[#E7E0FA]'
              }`}
            >
              ใช้งานอยู่ ({activeCount})
            </button>
            <button
              type="button"
              onClick={() => setRosterFilterMode('hidden')}
              className={`min-h-[44px] px-4 py-2 rounded-full text-xs font-medium cursor-pointer transition-colors ${
                rosterFilterMode === 'hidden'
                  ? 'bg-[#A793F5] text-white'
                  : 'bg-[#F1EDFC] text-[#3B2F63] hover:bg-[#E7E0FA]'
              }`}
            >
              ซ่อน/ย้ายออก ({hiddenCount})
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setAddError('');
              setShowAddModal(true);
            }}
            id="admin-add-student-btn"
            className="min-h-[44px] px-5 py-2 rounded-full bg-[#A793F5] hover:bg-[#957FEF] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <UserPlus size={14} strokeWidth={1.6} />
            <span>เพิ่มนักเรียนย้ายเข้า</span>
          </button>
        </div>
      </div>

      {adminToast && (
        <div className="bg-[#EAF8F1] border border-[#CBEBD9] text-[#246347] rounded-[20px] px-4 py-3 text-xs font-medium flex items-center gap-2">
          <CheckCircle2 size={15} strokeWidth={1.6} />
          <span>{adminToast}</span>
        </div>
      )}

      {/* Main Master-Detail Bento Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start" id="students-master-detail-root">
        {/* LEFT COLUMN: ROSTER LIST */}
        <div
          className={`lg:col-span-1 bg-white rounded-[24px] border border-[#E6E0F8] flex flex-col h-[520px] lg:h-[720px] ${
            viewMode === 'detail' ? 'hidden lg:flex' : 'flex'
          }`}
          id="student-roster-pane"
        >
          <div className="p-4 sm:p-5 border-b border-[#F1EDFC] space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#3B2F63] flex items-center gap-1.5">
                <Users size={15} strokeWidth={1.6} className="text-[#A793F5]" />
                <span>{rosterFilterMode === 'active' ? 'รายชื่อนักเรียน' : 'นักเรียนที่ซ่อนไว้ (กู้คืนได้)'}</span>
              </h3>
              <span className="text-xs font-mono text-[#7A6FA0]">{filteredStudents.length} คน</span>
            </div>

            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#7A6FA0]" size={14} strokeWidth={1.6} />
              <input
                type="text"
                placeholder="ค้นชื่อ, รหัสนักเรียน, อีเมล..."
                value={searchTerm}
                onChange={(e) => handleSearchChange(e.target.value)}
                className="w-full min-h-[44px] pl-9 pr-3.5 py-2 bg-[#F6F3FD] text-xs rounded-full border border-[#E6E0F8] focus:bg-white focus:outline-none focus:border-[#A793F5] text-[#3B2F63] placeholder:text-[#7A6FA0]"
                id="student-instant-search-input"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 bg-[#F6F3FD] text-xs rounded-full border border-[#E6E0F8] text-[#3B2F63] cursor-pointer"
              >
                <option value="All">{t.allClasses}</option>
                {uniqueClasses.map((c) => (
                  <option key={c} value={c}>
                    ห้อง {c}
                  </option>
                ))}
              </select>

              <input
                type="number"
                placeholder="เลขที่..."
                value={rollFilter}
                onChange={(e) => setRollFilter(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 bg-[#F6F3FD] text-xs rounded-full border border-[#E6E0F8] text-[#3B2F63] placeholder:text-[#7A6FA0]"
                min="1"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#F1EDFC] px-2 py-1">
            {filteredStudents.map((student) => {
              const isSelected = student.id === activeStudent?.id;
              return (
                <button
                  key={student.id}
                  type="button"
                  onClick={() => {
                    setSelectedStudentId(student.id);
                    setViewMode('detail');
                  }}
                  className={`w-full min-h-[44px] p-3 my-1 rounded-[16px] text-left transition-colors cursor-pointer flex items-center justify-between gap-2.5 ${
                    isSelected
                      ? 'bg-[#F1EDFC] text-[#3B2F63]'
                      : 'hover:bg-[#F6F3FD] text-[#3B2F63]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <StudentAvatar student={student} size="sm" />
                    <div className="min-w-0">
                      <span className="text-xs font-semibold truncate flex items-center gap-1">
                        <span>{student.name}</span>
                        {student.isHidden && (
                          <span className="px-1.5 py-0.5 rounded-full bg-[#FCEAEA] text-[#A23B3B] text-[9px]">
                            ซ่อน
                          </span>
                        )}
                      </span>
                      <span className="text-[10px] font-mono text-[#7A6FA0] mt-0.5 truncate block">
                        รหัส {student.studentId} · ห้อง {student.className || '-'} · เลขที่ {student.rollNo ?? '-'}
                      </span>
                    </div>
                  </div>
                  <span
                    className={`text-xs font-mono font-semibold px-2.5 py-0.5 rounded-full shrink-0 ${
                      getIndividualAvg(student) >= 75
                        ? 'bg-[#EAF8F1] text-[#246347]'
                        : getIndividualAvg(student) >= 50
                        ? 'bg-[#FFF4E0] text-[#8A5310]'
                        : 'bg-[#FCEAF2] text-[#9F3664]'
                    }`}
                  >
                    {getIndividualAvg(student)}%
                  </span>
                </button>
              );
            })}

            {filteredStudents.length === 0 && (
              <div className="py-12 text-center text-[#7A6FA0] text-xs">
                <AlertCircle size={22} className="mx-auto mb-2 opacity-60" />
                ไม่พบรายชื่อนักเรียนในเงื่อนไขนี้
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: STUDENT PROFILE & ADMIN CONTROLS */}
        <div className={`lg:col-span-2 space-y-5 ${viewMode === 'list' ? 'hidden lg:block' : 'block'}`}>
          {activeStudent ? (
            <>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className="lg:hidden w-full min-h-[44px] py-2.5 bg-[#F1EDFC] text-[#3B2F63] text-xs font-medium rounded-full cursor-pointer"
              >
                ← กลับไปหน้ารายชื่อนักเรียน
              </button>

              {/* Profile Header + Admin Actions Bento Card */}
              <div className="bg-white p-5 sm:p-6 rounded-[24px] border border-[#E6E0F8] space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <StudentAvatar student={activeStudent} size="lg" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-lg font-semibold text-[#3B2F63] truncate">
                          {activeStudent.name}
                        </h2>
                        <span className="px-2.5 py-0.5 rounded-full bg-[#F1EDFC] text-[#3B2F63] text-[11px] font-mono font-medium">
                          รหัส {activeStudent.studentId}
                        </span>
                        {activeStudent.isHidden && (
                          <span className="px-2.5 py-0.5 rounded-full bg-[#FCEAEA] text-[#A23B3B] text-[11px] font-medium">
                            ซ่อนอยู่ (ย้ายออก)
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#7A6FA0] mt-0.5 flex items-center gap-1.5 flex-wrap">
                        <Mail size={12} strokeWidth={1.6} />
                        <span className="font-mono">{normalizeStudentSchoolEmail(activeStudent.email, activeStudent.studentId)}</span>
                        <span>·</span>
                        <span>ห้อง {activeStudent.className || '-'}</span>
                        <span>·</span>
                        <span>เลขที่ {activeStudent.rollNo ?? '-'} (แสดงผล)</span>
                      </p>
                      {(activeStudent.nickname || activeStudent.phone) && (
                        <p className="text-[11px] text-[#7A6FA0] mt-0.5">
                          {activeStudent.nickname ? `ชื่อเล่น: ${activeStudent.nickname}` : ''}
                          {activeStudent.nickname && activeStudent.phone ? ' · ' : ''}
                          {activeStudent.phone ? `โทร: ${activeStudent.phone}` : ''}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Admin Buttons: Edit / Move Class / Hide or Restore */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={openEditForActive}
                      className="min-h-[44px] px-4 py-2 rounded-full bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Edit3 size={13} strokeWidth={1.6} />
                      <span>แก้ชื่อ/เลขที่/ห้อง</span>
                    </button>

                    {!activeStudent.isHidden && (
                      <button
                        type="button"
                        onClick={openTransferForActive}
                        className="min-h-[44px] px-4 py-2 rounded-full bg-[#E8F3FE] hover:bg-[#DCEBFC] text-[#255B8F] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <ArrowRightLeft size={13} strokeWidth={1.6} />
                        <span>ย้ายห้อง</span>
                      </button>
                    )}

                    {activeStudent.isHidden ? (
                      <button
                        type="button"
                        onClick={() => {
                          onRestoreStudent(activeStudent.id);
                          showToast(`กู้คืนนักเรียน ${activeStudent.name} กลับเข้าชั้นเรียนแล้ว`);
                        }}
                        className="min-h-[44px] px-4 py-2 rounded-full bg-[#A793F5] hover:bg-[#957FEF] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <RotateCcw size={13} strokeWidth={1.6} />
                        <span>กู้คืนนักเรียน</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowHideConfirmModal(true)}
                        className="min-h-[44px] px-4 py-2 rounded-full bg-[#FCEAF2] hover:bg-[#F9DCE9] text-[#9F3664] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <EyeOff size={13} strokeWidth={1.6} />
                        <span>ซ่อน (ย้ายออก)</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Pending Student Name Change Approval Banner */}
                {activeStudent.pendingNameChange?.status === 'pending' && onApproveNameChange && onRejectNameChange && (
                  <div className="p-3.5 rounded-[18px] bg-[#F1EDFC] border border-[#DCD3F8] flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-[#3B2F63] font-medium">
                      นักเรียนส่งคำขอเปลี่ยนชื่อเป็น: <strong>{activeStudent.pendingNameChange.requestedName}</strong>
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onApproveNameChange(activeStudent.id);
                          showToast('อนุมัติเปลี่ยนชื่อนักเรียนและบันทึกประวัติเรียบร้อย');
                        }}
                        className="min-h-[44px] px-4 py-2 rounded-full bg-[#A793F5] hover:bg-[#957FEF] text-white text-xs font-medium cursor-pointer transition-colors"
                      >
                        อนุมัติเปลี่ยนชื่อ
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onRejectNameChange(activeStudent.id);
                          showToast('ปฏิเสธคำขอเปลี่ยนชื่อแล้ว');
                        }}
                        className="min-h-[44px] px-4 py-2 rounded-full bg-white text-[#3B2F63] text-xs font-medium cursor-pointer"
                      >
                        ปฏิเสธ
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Edit History Bento Card */}
              <div className="bg-white p-5 rounded-[24px] border border-[#E6E0F8] space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#3B2F63] flex items-center gap-2">
                    <span className="w-7 h-7 rounded-[9px] bg-[#E8F3FE] text-[#255B8F] flex items-center justify-center shrink-0">
                      <History size={14} strokeWidth={1.7} />
                    </span>
                    <span>ประวัติการแก้ไขข้อมูลนักเรียน (คงรหัส {activeStudent.studentId})</span>
                  </h3>
                  <span className="text-[11px] text-[#7A6FA0]">
                    {(activeStudent.editHistory || []).length} รายการ
                  </span>
                </div>

                {(!activeStudent.editHistory || activeStudent.editHistory.length === 0) ? (
                  <p className="text-xs text-[#7A6FA0] bg-[#FAFAFD] rounded-[16px] px-4 py-3">
                    ยังไม่มีประวัติการแก้ไขหรือย้ายห้องสำหรับนักเรียนคนนี้
                  </p>
                ) : (
                  <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                    {activeStudent.editHistory.map((h) => (
                      <div
                        key={h.id}
                        className="px-3.5 py-2.5 rounded-[14px] bg-[#FAFAFD] border border-[#E6E0F8] flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-medium text-[#3B2F63] block">{h.summary}</span>
                          {h.details && <span className="text-[11px] text-[#7A6FA0] block">{h.details}</span>}
                        </div>
                        <span className="text-[10px] font-mono text-[#7A6FA0] shrink-0">{h.timestamp}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Progress Chart */}
              <StudentProgressChart
                student={activeStudent}
                assignments={assignments}
                students={students.filter((s) => !s.isHidden)}
              />

              {/* Grading Sheet for Teacher */}
              <div className="bg-white rounded-[24px] border border-[#E6E0F8] overflow-hidden">
                <div className="p-4 sm:p-5 bg-[#FAFAFD] border-b border-[#E6E0F8] flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#3B2F63] flex items-center gap-2">
                    <span className="w-7 h-7 rounded-[9px] bg-[#FFF4E0] text-[#8A5310] flex items-center justify-center shrink-0">
                      <Award size={14} strokeWidth={1.7} />
                    </span>
                    <span>ใบงานและคะแนน (เต็มใบงานละ 5 คะแนน)</span>
                  </h3>
                  <span className="text-xs text-[#7A6FA0]">{assignments.length} รายการ</span>
                </div>
                <div className="divide-y divide-[#F1EDFC]">
                  {assignments.map((asm) => {
                    const status = getSmartAssignmentStatus(activeStudent, asm.id, asm);
                    const score = activeStudent.scores[asm.id] || 0;
                    const isSubmitted = status === 'submitted' || status === 'late';
                    return (
                      <div key={asm.id} className="p-3.5 sm:px-5 flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-0">
                          <span className="font-medium text-[#3B2F63] block truncate">{asm.title}</span>
                          <span className="text-[11px] text-[#7A6FA0]">วิชา {asm.subject}</span>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                              isSubmitted
                                ? 'bg-[#EAF8F1] text-[#246347]'
                                : status === 'pending'
                                ? 'bg-[#F1EDFC] text-[#3B2F63]'
                                : 'bg-[#FCEAEA] text-[#A23B3B]'
                            }`}
                          >
                            {isSubmitted ? 'ส่งแล้ว' : status === 'pending' ? 'รอตรวจ' : 'ยังไม่ส่ง'}
                          </span>
                          <span className="font-mono font-semibold text-[#3B2F63] w-12 text-right">
                            {isSubmitted ? score : '—'} / {asm.maxPoints}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <div className="py-20 text-center bg-white rounded-[24px] border border-[#E6E0F8]">
              <User size={32} className="mx-auto text-[#7A6FA0]/50 mb-2" />
              <p className="text-xs text-[#7A6FA0]">เลือกนักเรียนจากรายชื่อเพื่อดูและจัดการข้อมูล</p>
            </div>
          )}
        </div>
      </div>

      {/* MODAL 1: Add Transfer-In Student */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-[#3B2F63]/40 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E6E0F8] rounded-[24px] max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#3B2F63]">เพิ่มนักเรียนใหม่ (ย้ายเข้า)</h3>
              <button type="button" onClick={() => setShowAddModal(false)} className="min-w-[44px] min-h-[44px] rounded-full bg-[#F1EDFC] text-[#3B2F63] flex items-center justify-center cursor-pointer">
                <X size={16} />
              </button>
            </div>
            {addError && <div className="p-3 rounded-[14px] bg-[#FCEAEA] text-[#A23B3B] text-xs">{addError}</div>}
            <form onSubmit={handleAddSubmit} className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-[#3B2F63] mb-1">รหัสนักเรียน (ตัวเลข 5 หลัก)*</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={5}
                    pattern="\d{5}"
                    required
                    value={newStdCode}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '').slice(0, 5);
                      setNewStdCode(val);
                      setNewStdEmail(val ? formatStudentSchoolEmail(val) : '');
                      setAddError('');
                    }}
                    placeholder="เช่น 29901"
                    className="w-full min-h-[44px] px-3 py-2 text-xs font-mono bg-[#F6F3FD] border border-[#E6E0F8] rounded-[14px] text-[#3B2F63]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3B2F63] mb-1">เลขที่ (แสดงผล)</label>
                  <input
                    type="number"
                    value={newStdRoll}
                    onChange={(e) => setNewStdRoll(e.target.value)}
                    placeholder="เช่น 41"
                    className="w-full min-h-[44px] px-3 py-2 text-xs bg-[#F6F3FD] border border-[#E6E0F8] rounded-[14px] text-[#3B2F63]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#3B2F63] mb-1">ชื่อ-นามสกุล*</label>
                <input
                  type="text"
                  required
                  value={newStdName}
                  onChange={(e) => setNewStdName(e.target.value)}
                  placeholder="เช่น นางสาวกานต์พิชชา ใจดี"
                  className="w-full min-h-[44px] px-3 py-2 text-xs bg-[#F6F3FD] border border-[#E6E0F8] rounded-[14px] text-[#3B2F63]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#3B2F63] mb-1">อีเมลโรงเรียน*</label>
                <input
                  type="email"
                  required
                  value={newStdEmail}
                  onChange={(e) => {
                    setNewStdEmail(e.target.value);
                    setAddError('');
                  }}
                  placeholder="s29901@cp.ac.th"
                  className="w-full min-h-[44px] px-3 py-2 text-xs font-mono bg-[#F6F3FD] border border-[#E6E0F8] rounded-[14px] text-[#3B2F63]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-[#3B2F63] mb-1">ห้องเรียน*</label>
                  <input
                    type="text"
                    required
                    value={newStdClass}
                    onChange={(e) => setNewStdClass(e.target.value)}
                    placeholder="ม.4/2"
                    className="w-full min-h-[44px] px-3 py-2 text-xs bg-[#F6F3FD] border border-[#E6E0F8] rounded-[14px] text-[#3B2F63]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3B2F63] mb-1">เพศ</label>
                  <select
                    value={newStdGender}
                    onChange={(e) => setNewStdGender(e.target.value as 'Male' | 'Female')}
                    className="w-full min-h-[44px] px-3 py-2 text-xs bg-[#F6F3FD] border border-[#E6E0F8] rounded-[14px] text-[#3B2F63]"
                  >
                    <option value="Female">หญิง</option>
                    <option value="Male">ชาย</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAddModal(false)} className="min-h-[44px] px-5 py-2 rounded-full bg-[#F1EDFC] text-[#3B2F63] text-xs font-medium cursor-pointer">
                  ยกเลิก
                </button>
                <button type="submit" className="min-h-[44px] px-5 py-2 rounded-full bg-[#A793F5] hover:bg-[#957FEF] text-white text-xs font-medium cursor-pointer transition-colors">
                  เพิ่มนักเรียน
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Edit Student ID (5-digit) / Name / Roll No / Class */}
      {showEditModal && activeStudent && (
        <div className="fixed inset-0 z-50 bg-[#3B2F63]/40 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E6E0F8] rounded-[24px] max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#3B2F63]">แก้ไขข้อมูลนักเรียน (รหัส {activeStudent.studentId})</h3>
              <button type="button" onClick={() => setShowEditModal(false)} className="min-w-[44px] min-h-[44px] rounded-full bg-[#F1EDFC] text-[#3B2F63] flex items-center justify-center cursor-pointer">
                <X size={16} />
              </button>
            </div>
            {editError && <div className="p-3 rounded-[14px] bg-[#FCEAEA] text-[#A23B3B] text-xs">{editError}</div>}
            <form onSubmit={handleEditSubmit} className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-[#3B2F63] mb-1">รหัสนักเรียน (ตัวเลข 5 หลัก)*</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={5}
                    pattern="\d{5}"
                    required
                    value={editStudentId}
                    onChange={(e) => {
                      setEditStudentId(e.target.value.replace(/\D/g, '').slice(0, 5));
                      setEditError('');
                    }}
                    placeholder="เช่น 21958"
                    className="w-full min-h-[44px] px-3 py-2 text-xs font-mono bg-[#F6F3FD] border border-[#E6E0F8] rounded-[14px] text-[#3B2F63]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3B2F63] mb-1">อีเมลโรงเรียน (อัตโนมัติ)</label>
                  <input
                    type="email"
                    readOnly
                    disabled
                    value={editStudentId ? formatStudentSchoolEmail(editStudentId) : ''}
                    className="w-full min-h-[44px] px-3 py-2 text-xs font-mono bg-[#F1EDFC] text-[#7A6FA0] border border-[#E6E0F8] rounded-[14px] cursor-not-allowed"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#3B2F63] mb-1">ชื่อ-นามสกุล</label>
                <input type="text" required value={editName} onChange={(e) => setEditName(e.target.value)} className="w-full min-h-[44px] px-3 py-2 text-xs bg-[#F6F3FD] border border-[#E6E0F8] rounded-[14px] text-[#3B2F63]" />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-[#3B2F63] mb-1">ห้องเรียน</label>
                  <input type="text" required value={editClass} onChange={(e) => setEditClass(e.target.value)} className="w-full min-h-[44px] px-3 py-2 text-xs bg-[#F6F3FD] border border-[#E6E0F8] rounded-[14px] text-[#3B2F63]" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3B2F63] mb-1">เลขที่ (แสดงผล)</label>
                  <input type="text" value={editRoll} onChange={(e) => setEditRoll(e.target.value)} className="w-full min-h-[44px] px-3 py-2 text-xs bg-[#F6F3FD] border border-[#E6E0F8] rounded-[14px] text-[#3B2F63]" />
                </div>
              </div>
              <p className="text-[11px] text-[#7A6FA0]">รหัสนักเรียนต้องเป็นตัวเลข 5 หลัก และอีเมลโรงเรียนจะปรับให้ตรงรูปแบบ sXXXXX@cp.ac.th อัตโนมัติ</p>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowEditModal(false)} className="min-h-[44px] px-5 py-2 rounded-full bg-[#F1EDFC] text-[#3B2F63] text-xs font-medium cursor-pointer">
                  ยกเลิก
                </button>
                <button type="submit" className="min-h-[44px] px-5 py-2 rounded-full bg-[#A793F5] hover:bg-[#957FEF] text-white text-xs font-medium cursor-pointer transition-colors">
                  บันทึกการแก้ไข
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: Transfer Room with Confirmation Step */}
      {showTransferModal && activeStudent && (
        <div className="fixed inset-0 z-50 bg-[#3B2F63]/40 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E6E0F8] rounded-[24px] max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-semibold text-[#3B2F63]">ย้ายห้องเรียน (คงรหัสนักเรียนและประวัติเดิม)</h3>
            <p className="text-xs text-[#7A6FA0]">
              นักเรียน: <strong className="text-[#3B2F63]">{activeStudent.name}</strong> (รหัส {activeStudent.studentId}) จากห้อง {activeStudent.className || '-'}
            </p>
            <form onSubmit={handleTransferConfirm} className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-[#3B2F63] mb-1">ห้องเรียนปลายทาง*</label>
                  <input type="text" required value={transferClass} onChange={(e) => { setTransferClass(e.target.value); setTransferConfirmed(false); }} className="w-full min-h-[44px] px-3 py-2 text-xs bg-[#F6F3FD] border border-[#E6E0F8] rounded-[14px] text-[#3B2F63]" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3B2F63] mb-1">เลขที่ใหม่ (ถ้ามี)</label>
                  <input type="text" value={transferRoll} onChange={(e) => { setTransferRoll(e.target.value); setTransferConfirmed(false); }} className="w-full min-h-[44px] px-3 py-2 text-xs bg-[#F6F3FD] border border-[#E6E0F8] rounded-[14px] text-[#3B2F63]" />
                </div>
              </div>
              {transferConfirmed && (
                <div className="p-3 rounded-[16px] bg-[#F1EDFC] text-[#3B2F63] text-xs font-medium">
                  ยืนยันการย้ายห้องจาก {activeStudent.className || '-'} ไปยัง {transferClass} ใช่หรือไม่? กดปุ่มยืนยันอีกครั้งเพื่อดำเนินการ
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowTransferModal(false)} className="min-h-[44px] px-5 py-2 rounded-full bg-[#F1EDFC] text-[#3B2F63] text-xs font-medium cursor-pointer">
                  ยกเลิก
                </button>
                <button type="submit" className="min-h-[44px] px-5 py-2 rounded-full bg-[#A793F5] hover:bg-[#957FEF] text-white text-xs font-medium cursor-pointer transition-colors">
                  {transferConfirmed ? 'ยืนยันย้ายห้องเลย' : 'ตรวจสอบและย้ายห้อง'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: Hide Student (Transfer Out) Confirmation — Never Deletes! */}
      {showHideConfirmModal && activeStudent && (
        <div className="fixed inset-0 z-50 bg-[#3B2F63]/40 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E6E0F8] rounded-[24px] max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-semibold text-[#A23B3B]">ยืนยันการซ่อนนักเรียน (ย้ายออก)</h3>
            <p className="text-xs text-[#3B2F63] leading-relaxed">
              ต้องการซ่อน <strong>{activeStudent.name}</strong> (รหัส {activeStudent.studentId}) ออกจากรายชื่อที่ใช้งานหรือไม่? ระบบจะ<strong>ไม่ลบข้อมูลหรือประวัติเดิม</strong> และคุณครูสามารถกู้คืนได้ทุกเมื่อจากแท็บ "ซ่อน/ย้ายออก"
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowHideConfirmModal(false)} className="min-h-[44px] px-5 py-2 rounded-full bg-[#F1EDFC] text-[#3B2F63] text-xs font-medium cursor-pointer">
                ยกเลิก
              </button>
              <button type="button" onClick={handleConfirmHide} className="min-h-[44px] px-5 py-2 rounded-full bg-[#A23B3B] hover:bg-[#8B2F2F] text-white text-xs font-medium cursor-pointer transition-colors">
                ยืนยันซ่อนนักเรียน
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
