import React, { useState, useEffect } from 'react';
import {
  Search,
  RefreshCw,
  Trash2,
  X,
  Save,
  RotateCcw,
} from 'lucide-react';

interface TimetableSlot {
  id: string;
  day: 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday';
  period: number; // 1 to 10
  subjectCode: string; // e.g. อ31209
  teacherName: string; // e.g. ปวีณา
  classroom: string; // e.g. 4/6
  roomNumber: string; // e.g. 223
}

interface TimetableProps {
  language: 'th' | 'en';
}

const PERIOD_TIMES: Record<number, string> = {
  1: '08:30-09:20',
  2: '09:20-10:10',
  3: '10:10-11:00',
  4: '11:00-11:50',
  5: '11:50-12:40',
  6: '12:40-13:30',
  7: '13:30-14:20',
  8: '14:20-15:10',
  9: '15:10-16:00',
  10: '16:00-16:50',
};

const DEFAULT_SLOTS: TimetableSlot[] = [
  // Monday
  { id: 'mon-2', day: 'Monday', period: 2, subjectCode: 'อ31209', teacherName: 'ปวีณา', classroom: '4/6', roomNumber: '223' },
  { id: 'mon-3', day: 'Monday', period: 3, subjectCode: 'อ31101*', teacherName: 'ปวีณา', classroom: '4/3', roomNumber: '223' },
  { id: 'mon-8', day: 'Monday', period: 8, subjectCode: 'อ31101', teacherName: 'ปวีณา', classroom: '4/2', roomNumber: '223' },
  { id: 'mon-9', day: 'Monday', period: 9, subjectCode: 'โฮมรูม สวดมนต์', teacherName: 'ปวีณา', classroom: '-', roomNumber: '-' },

  // Tuesday
  { id: 'tue-2', day: 'Tuesday', period: 2, subjectCode: 'อ31101', teacherName: 'ปวีณา', classroom: '4/10', roomNumber: '223' },
  { id: 'tue-3', day: 'Tuesday', period: 3, subjectCode: 'อ31209', teacherName: 'ปวีณา', classroom: '4/6', roomNumber: '223' },
  { id: 'tue-4', day: 'Tuesday', period: 4, subjectCode: 'อ31101', teacherName: 'ปวีณา', classroom: '4/5', roomNumber: '223' },
  { id: 'tue-6', day: 'Tuesday', period: 6, subjectCode: 'อ31101*', teacherName: 'ปวีณา', classroom: '4/8', roomNumber: '223' },
  { id: 'tue-8', day: 'Tuesday', period: 8, subjectCode: 'อ31101', teacherName: 'ปวีณา', classroom: '4/3', roomNumber: '223' },
  { id: 'tue-9', day: 'Tuesday', period: 9, subjectCode: 'พัฒนาพินท์', teacherName: 'ปวีณา', classroom: '-', roomNumber: '-' },
  { id: 'tue-10', day: 'Tuesday', period: 10, subjectCode: 'PLC', teacherName: 'ปวีณา', classroom: 'PLC', roomNumber: '-' },

  // Wednesday
  { id: 'wed-1', day: 'Wednesday', period: 1, subjectCode: 'อ31101*', teacherName: 'ปวีณา', classroom: '4/10', roomNumber: '223' },
  { id: 'wed-3', day: 'Wednesday', period: 3, subjectCode: 'อ31101', teacherName: 'ปวีณา', classroom: '4/8', roomNumber: '223' },
  { id: 'wed-6', day: 'Wednesday', period: 6, subjectCode: 'อ31101*', teacherName: 'ปวีณา', classroom: '4/4', roomNumber: '223' },
  { id: 'wed-8', day: 'Wednesday', period: 8, subjectCode: 'อ31209', teacherName: 'ปวีณา', classroom: '4/7', roomNumber: '224' },
  { id: 'wed-9', day: 'Wednesday', period: 9, subjectCode: 'อ31101', teacherName: 'ปวีณา', classroom: '4/5', roomNumber: '223' },

  // Thursday
  { id: 'thu-2', day: 'Thursday', period: 2, subjectCode: 'อ31101*', teacherName: 'ปวีณา', classroom: '4/5', roomNumber: '223' },
  { id: 'thu-4', day: 'Thursday', period: 4, subjectCode: 'อ31209', teacherName: 'ปวีณา', classroom: '4/7', roomNumber: '224' },
  { id: 'thu-6', day: 'Thursday', period: 6, subjectCode: 'อ31101', teacherName: 'ปวีณา', classroom: '4/4', roomNumber: '223' },
  { id: 'thu-7', day: 'Thursday', period: 7, subjectCode: 'อ31101', teacherName: 'ปวีณา', classroom: '4/8', roomNumber: '223' },
  { id: 'thu-8', day: 'Thursday', period: 8, subjectCode: 'กิจกรรม ชุมนุม', teacherName: 'ปวีณา', classroom: '-', roomNumber: '-' },
  { id: 'thu-9', day: 'Thursday', period: 9, subjectCode: 'อ31101*', teacherName: 'ปวีณา', classroom: '4/2', roomNumber: '223' },

  // Friday
  { id: 'fri-1', day: 'Friday', period: 1, subjectCode: 'อ31101', teacherName: 'ปวีณา', classroom: '4/4', roomNumber: '223' },
  { id: 'fri-4', day: 'Friday', period: 4, subjectCode: 'อ31101', teacherName: 'ปวีณา', classroom: '4/10', roomNumber: '223' },
  { id: 'fri-7', day: 'Friday', period: 7, subjectCode: 'อ31101', teacherName: 'ปวีณา', classroom: '4/3', roomNumber: '223' },
  { id: 'fri-8', day: 'Friday', period: 8, subjectCode: 'อ31101', teacherName: 'ปวีณา', classroom: '4/2', roomNumber: '223' },
  { id: 'fri-9', day: 'Friday', period: 9, subjectCode: 'ซ่อมเสริม คุณธรรม', teacherName: 'ปวีณา', classroom: 'PLC', roomNumber: '-' },
];

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] as const;

const DAY_TRANSLATIONS: Record<(typeof DAYS)[number], { th: string; en: string }> = {
  Monday: { th: 'วันจันทร์', en: 'Monday' },
  Tuesday: { th: 'วันอังคาร', en: 'Tuesday' },
  Wednesday: { th: 'วันพุธ', en: 'Wednesday' },
  Thursday: { th: 'วันพฤหัสบดี', en: 'Thursday' },
  Friday: { th: 'วันศุกร์', en: 'Friday' },
};

const ACTIVITY_PATTERN = /โฮมรูม|homeroom|plc|พัฒนา|กิจกรรม|ชุมนุม|ซ่อมเสริม|คุณธรรม|แนะแนว|ลูกเสือ|ประชุม/i;

function isActivitySlot(slot: TimetableSlot): boolean {
  const cls = slot.classroom.trim();
  return (
    cls === '' ||
    cls === '-' ||
    cls.toUpperCase() === 'PLC' ||
    ACTIVITY_PATTERN.test(slot.subjectCode)
  );
}

function getSlotVisualStyle(slot: TimetableSlot): {
  bg: string;
  text: string;
  isActivity: boolean;
} {
  if (isActivitySlot(slot)) {
    return {
      bg: 'bg-[#DFF7EE] hover:bg-[#D1F2E6]',
      text: 'text-[#1F7A5C]',
      isActivity: true,
    };
  }

  if (slot.subjectCode.includes('31209')) {
    return {
      bg: 'bg-[#FFE6F0] hover:bg-[#FDD8E7]',
      text: 'text-[#C2307A]',
      isActivity: false,
    };
  }

  return {
    bg: 'bg-[#EFE9FF] hover:bg-[#E5DCFF]',
    text: 'text-[#5B3FD1]',
    isActivity: false,
  };
}

export function Timetable({ language }: TimetableProps) {
  const [slots, setSlots] = useState<TimetableSlot[]>(() => {
    try {
      const saved = localStorage.getItem('school_timetable_slots');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Fall back to default slots if localStorage is unavailable
    }
    return DEFAULT_SLOTS;
  });

  const [selectedSlot, setSelectedSlot] = useState<{
    day: 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday';
    period: number;
  } | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editSubjectCode, setEditSubjectCode] = useState('');
  const [editTeacherName, setEditTeacherName] = useState('ปวีณา');
  const [editClassroom, setEditClassroom] = useState('');
  const [editRoomNumber, setEditRoomNumber] = useState('');

  // Search, filter, and inline confirmation states
  const [filterClass, setFilterClass] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmAction, setConfirmAction] = useState<'reset' | 'clear' | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem('school_timetable_slots', JSON.stringify(slots));
    } catch {
      // Ignore storage write errors
    }
  }, [slots]);

  const handleCellClick = (
    day: 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday',
    period: number
  ) => {
    const existing = slots.find((s) => s.day === day && s.period === period);
    setSelectedSlot({ day, period });
    if (existing) {
      setEditSubjectCode(existing.subjectCode);
      setEditTeacherName(existing.teacherName);
      setEditClassroom(existing.classroom);
      setEditRoomNumber(existing.roomNumber);
    } else {
      setEditSubjectCode('');
      setEditTeacherName('ปวีณา');
      setEditClassroom('');
      setEditRoomNumber('223');
    }
    setIsEditing(true);
  };

  const handleSave = () => {
    if (!selectedSlot) return;
    const { day, period } = selectedSlot;

    const existingIndex = slots.findIndex((s) => s.day === day && s.period === period);

    if (editSubjectCode.trim() === '') {
      const newSlots = slots.filter((_, idx) => idx !== existingIndex);
      setSlots(newSlots);
    } else {
      const newSlot: TimetableSlot = {
        id: existingIndex >= 0 ? slots[existingIndex].id : `slot-${Date.now()}`,
        day,
        period,
        subjectCode: editSubjectCode.trim(),
        teacherName: editTeacherName.trim() || 'ปวีณา',
        classroom: editClassroom.trim() || '-',
        roomNumber: editRoomNumber.trim() || '-',
      };

      const revisedSlots = [...slots];
      if (existingIndex >= 0) {
        revisedSlots[existingIndex] = newSlot;
      } else {
        revisedSlots.push(newSlot);
      }
      setSlots(revisedSlots);
    }

    setIsEditing(false);
    setSelectedSlot(null);
  };

  const handleDelete = () => {
    if (!selectedSlot) return;
    const { day, period } = selectedSlot;
    setSlots(slots.filter((s) => !(s.day === day && s.period === period)));
    setIsEditing(false);
    setSelectedSlot(null);
  };

  const handleConfirmAction = () => {
    if (confirmAction === 'reset') {
      setSlots(DEFAULT_SLOTS);
    } else if (confirmAction === 'clear') {
      setSlots([]);
    }
    setConfirmAction(null);
  };

  // Get list of rooms for filter
  const allClassrooms = Array.from(
    new Set(slots.map((s) => s.classroom).filter((c) => c && c !== '-'))
  ).sort();

  // Filter slots
  const filteredSlots = slots.filter((s) => {
    const matchesClass = filterClass === 'all' || s.classroom === filterClass;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      q === '' ||
      s.subjectCode.toLowerCase().includes(q) ||
      s.classroom.toLowerCase().includes(q) ||
      s.roomNumber.toLowerCase().includes(q) ||
      s.teacherName.toLowerCase().includes(q);
    return matchesClass && matchesSearch;
  });

  const getSlot = (day: string, period: number) => {
    return filteredSlots.find((s) => s.day === day && s.period === period);
  };

  const hasActiveFilter = filterClass !== 'all' || searchQuery.trim() !== '';

  return (
    <div
      id="timetable-manager"
      className="bg-[#FBFAFF] rounded-[28px] p-4 sm:p-6 lg:p-7 space-y-5 text-[#3A3340]"
    >
      {/* Minimalist Top Bar */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#3A3340]">
            {language === 'th' ? 'ตารางสอน' : 'Timetable'}
          </h1>
          <p className="text-xs sm:text-[13px] text-[#8E8799] mt-0.5">
            {language === 'th'
              ? 'คลิกที่ช่องใดก็ได้เพื่อเพิ่มหรือแก้ไขคาบเรียน'
              : 'Click any slot to add or edit a class'}
          </p>
        </div>

        {/* Action controls with inline confirm */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {confirmAction ? (
            <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-[14px] border border-[#E7E2F5]">
              <span className="text-xs font-medium text-[#3A3340]">
                {confirmAction === 'reset'
                  ? language === 'th'
                    ? 'คืนค่าตารางเริ่มต้น?'
                    : 'Restore defaults?'
                  : language === 'th'
                    ? 'ล้างตารางทั้งหมด?'
                    : 'Clear all slots?'}
              </span>
              <button
                onClick={handleConfirmAction}
                className="px-3 py-1.5 rounded-[14px] bg-[#A793F5] hover:bg-[#957FEF] text-white text-xs font-medium transition-colors cursor-pointer"
              >
                {language === 'th' ? 'ยืนยัน' : 'Confirm'}
              </button>
              <button
                onClick={() => setConfirmAction(null)}
                className="px-3 py-1.5 rounded-[14px] bg-[#F1EEFB] hover:bg-[#E7E1F8] text-[#5B3FD1] text-xs font-medium transition-colors cursor-pointer"
              >
                {language === 'th' ? 'ยกเลิก' : 'Cancel'}
              </button>
            </div>
          ) : (
            <>
              <button
                onClick={() => setConfirmAction('reset')}
                className="px-3.5 py-2 rounded-[14px] bg-[#F1EEFB] hover:bg-[#E7E1F8] text-[#5B3FD1] text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw size={13} strokeWidth={1.6} />
                <span>{language === 'th' ? 'คืนค่าเริ่มต้น' : 'Reset Defaults'}</span>
              </button>
              <button
                onClick={() => setConfirmAction('clear')}
                className="px-3.5 py-2 rounded-[14px] bg-[#F1EEFB] hover:bg-[#E7E1F8] text-[#5B3FD1] text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 size={13} strokeWidth={1.6} />
                <span>{language === 'th' ? 'ล้างตาราง' : 'Clear All'}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Filter & Legend Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Room filter */}
          <select
            value={filterClass}
            onChange={(e) => setFilterClass(e.target.value)}
            aria-label={language === 'th' ? 'เลือกห้องเรียน' : 'Select classroom'}
            className="px-3 py-2 text-xs font-medium rounded-[14px] bg-white border border-[#ECE8F6] outline-none focus:border-[#5B3FD1]/50 text-[#3A3340] cursor-pointer transition-colors"
          >
            <option value="all">{language === 'th' ? 'ทุกห้องเรียน' : 'All Rooms'}</option>
            {allClassrooms.map((rm) => (
              <option key={rm} value={rm}>
                {language === 'th' ? `ห้อง ${rm}` : `Class ${rm}`}
              </option>
            ))}
          </select>

          {/* Search input */}
          <div className="relative min-w-[200px] sm:min-w-[240px]">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9A93A6]"
              size={14}
              strokeWidth={1.75}
            />
            <input
              type="text"
              placeholder={
                language === 'th'
                  ? 'ค้นหาห้อง, รหัสวิชา, เลขห้อง...'
                  : 'Search class, subject, room...'
              }
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-8 py-2 text-xs font-medium rounded-[14px] bg-white border border-[#ECE8F6] outline-none focus:border-[#5B3FD1]/50 text-[#3A3340] placeholder-[#A49DB0] transition-colors"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                aria-label={language === 'th' ? 'ล้างคำค้นหา' : 'Clear search'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9A93A6] hover:text-[#3A3340] cursor-pointer"
              >
                <X size={13} strokeWidth={1.75} />
              </button>
            )}
          </div>

          {hasActiveFilter && (
            <button
              onClick={() => {
                setFilterClass('all');
                setSearchQuery('');
              }}
              className="px-2.5 py-2 rounded-[14px] text-xs font-medium text-[#5B3FD1] hover:bg-[#EFE9FF] transition-colors flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw size={12} strokeWidth={1.75} />
              <span>{language === 'th' ? 'ล้างตัวกรอง' : 'Clear'}</span>
            </button>
          )}
        </div>

        {/* Minimalist Pastel Color Legend */}
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-[#7D7688]">
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-[5px] bg-[#EFE9FF] inline-block" />
            <span>อ31101</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-[5px] bg-[#FFE6F0] inline-block" />
            <span>อ31209</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-[5px] bg-[#DFF7EE] inline-block" />
            <span>{language === 'th' ? 'กิจกรรม' : 'Activities'}</span>
          </span>
        </div>
      </div>

      {/* Minimalist Timetable Grid (Horizontally Scrollable on Mobile) */}
      <div className="overflow-x-auto pb-2 -mx-1 px-1">
        <div className="min-w-[1060px] select-none">
          {/* Column Headers: Period Number + Start Time */}
          <div className="grid grid-cols-[92px_repeat(10,_minmax(88px,1fr))] gap-[10px] mb-[12px]">
            <div />
            {Array.from({ length: 10 }).map((_, i) => {
              const periodNum = i + 1;
              const startTime = PERIOD_TIMES[periodNum].split('-')[0];
              return (
                <div
                  key={periodNum}
                  className="flex flex-col items-center justify-center text-center py-1"
                >
                  <span className="text-[13px] font-bold text-[#5B3FD1] leading-tight">
                    {periodNum}
                  </span>
                  <span className="text-[11px] font-medium text-[#8E8799] leading-tight mt-0.5 tabular-nums">
                    {startTime}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Day Rows */}
          <div className="flex flex-col gap-[10px]">
            {DAYS.map((day) => {
              const dayLabel = DAY_TRANSLATIONS[day][language];

              return (
                <div
                  key={day}
                  className="grid grid-cols-[92px_repeat(10,_minmax(88px,1fr))] gap-[10px] items-center"
                >
                  {/* Plain Day Name on Left (No colored bar/pill) */}
                  <div className="flex items-center justify-start pr-2">
                    <span className="text-[13px] font-medium text-[#3A3340] whitespace-nowrap">
                      {dayLabel}
                    </span>
                  </div>

                  {/* Period Cells */}
                  {Array.from({ length: 10 }).map((_, i) => {
                    const periodNum = i + 1;
                    const slot = getSlot(day, periodNum);

                    if (!slot) {
                      return (
                        <button
                          key={periodNum}
                          type="button"
                          onClick={() => handleCellClick(day, periodNum)}
                          aria-label={`${dayLabel} ${language === 'th' ? 'คาบ' : 'Period'} ${periodNum}`}
                          className="h-[88px] w-full rounded-[18px] bg-[#F4F2FA] hover:bg-[#ECE8F8] border-0 cursor-pointer transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-[#5B3FD1]/25"
                        />
                      );
                    }

                    const style = getSlotVisualStyle(slot);
                    const hasRoom = Boolean(slot.roomNumber && slot.roomNumber !== '-');

                    return (
                      <button
                        key={periodNum}
                        type="button"
                        onClick={() => handleCellClick(day, periodNum)}
                        className={`h-[88px] w-full rounded-[18px] border-0 px-2 py-2 flex flex-col items-center justify-center text-center cursor-pointer transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-[#5B3FD1]/30 ${style.bg} ${style.text}`}
                      >
                        {style.isActivity ? (
                          <span className="text-[13px] font-semibold leading-snug line-clamp-2 break-words">
                            {slot.subjectCode}
                          </span>
                        ) : (
                          <>
                            <span className="text-[18px] font-bold leading-tight tracking-tight">
                              {slot.classroom}
                            </span>
                            <span className="text-[12px] font-medium leading-tight mt-0.5 truncate max-w-full">
                              {slot.subjectCode}
                            </span>
                            {hasRoom && (
                              <span className="text-[11px] font-normal text-[#7D7688] leading-tight mt-0.5 truncate max-w-full">
                                {language === 'th'
                                  ? `ห้อง ${slot.roomNumber}`
                                  : `Room ${slot.roomNumber}`}
                              </span>
                            )}
                          </>
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Editor Modal Sheet */}
      {isEditing && selectedSlot && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#251E35]/35 backdrop-blur-xs"
          onClick={() => {
            setIsEditing(false);
            setSelectedSlot(null);
          }}
        >
          <div
            className="bg-white rounded-[24px] w-full max-w-md shadow-xl overflow-hidden border border-[#ECE8F6] max-h-full flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="bg-[#FBFAFF] border-b border-[#EFEBF8] px-5 py-4 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base text-[#3A3340]">
                  {language === 'th' ? 'จัดการคาบสอน' : 'Edit Schedule Slot'}
                </h3>
                <p className="text-xs text-[#8E8799] mt-0.5">
                  {DAY_TRANSLATIONS[selectedSlot.day][language]} ·{' '}
                  {language === 'th' ? 'คาบที่' : 'Period'} {selectedSlot.period} (
                  {PERIOD_TIMES[selectedSlot.period]})
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsEditing(false);
                  setSelectedSlot(null);
                }}
                aria-label={language === 'th' ? 'ปิดหน้าต่าง' : 'Close'}
                className="w-8 h-8 rounded-[12px] bg-[#F4F2FA] hover:bg-[#EAE6F6] transition-colors flex items-center justify-center cursor-pointer text-[#6E677A]"
              >
                <X size={16} strokeWidth={1.75} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 space-y-4 overflow-y-auto">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#564F63] block">
                  {language === 'th'
                    ? 'รหัสวิชา / กิจกรรม (เช่น อ31209, โฮมรูม)'
                    : 'Subject Code / Activity'}
                </label>
                <input
                  type="text"
                  value={editSubjectCode}
                  onChange={(e) => setEditSubjectCode(e.target.value)}
                  placeholder={language === 'th' ? 'ป้อนรหัสวิชาหรือชื่อกิจกรรม' : 'e.g. อ31209'}
                  className="w-full px-3.5 py-2.5 text-sm rounded-[14px] bg-[#FBFAFF] border border-[#E7E2F5] outline-none focus:border-[#5B3FD1] text-[#3A3340] transition-colors"
                  autoFocus
                />
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#564F63] block">
                    {language === 'th' ? 'ห้องเรียน (เช่น 4/6)' : 'Classroom'}
                  </label>
                  <input
                    type="text"
                    value={editClassroom}
                    onChange={(e) => setEditClassroom(e.target.value)}
                    placeholder={language === 'th' ? 'เช่น 4/6 หรือ -' : 'e.g. 4/6'}
                    className="w-full px-3.5 py-2.5 text-sm rounded-[14px] bg-[#FBFAFF] border border-[#E7E2F5] outline-none focus:border-[#5B3FD1] text-[#3A3340] transition-colors"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#564F63] block">
                    {language === 'th' ? 'เลขห้อง (เช่น 223)' : 'Room Number'}
                  </label>
                  <input
                    type="text"
                    value={editRoomNumber}
                    onChange={(e) => setEditRoomNumber(e.target.value)}
                    placeholder={language === 'th' ? 'เช่น 223' : 'e.g. 223'}
                    className="w-full px-3.5 py-2.5 text-sm rounded-[14px] bg-[#FBFAFF] border border-[#E7E2F5] outline-none focus:border-[#5B3FD1] text-[#3A3340] transition-colors"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#564F63] block">
                  {language === 'th' ? 'ชื่อผู้สอน / ครูดูแล' : 'Teacher Name'}
                </label>
                <input
                  type="text"
                  value={editTeacherName}
                  onChange={(e) => setEditTeacherName(e.target.value)}
                  placeholder={language === 'th' ? 'ระบุชื่อครู' : 'e.g. ปวีณา'}
                  className="w-full px-3.5 py-2.5 text-sm rounded-[14px] bg-[#FBFAFF] border border-[#E7E2F5] outline-none focus:border-[#5B3FD1] text-[#3A3340] transition-colors"
                />
              </div>
            </div>

            {/* Modal Footer */}
            <div className="bg-[#FBFAFF] border-t border-[#EFEBF8] px-5 py-3.5 flex items-center justify-between gap-3">
              {slots.some(
                (s) => s.day === selectedSlot.day && s.period === selectedSlot.period
              ) ? (
                <button
                  type="button"
                  onClick={handleDelete}
                  className="px-3.5 py-2 rounded-[14px] bg-[#FFE6F0] hover:bg-[#FDD8E7] text-[#C2307A] text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 size={13} strokeWidth={1.75} />
                  <span>{language === 'th' ? 'ลบคาบนี้' : 'Delete'}</span>
                </button>
              ) : (
                <div />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsEditing(false);
                    setSelectedSlot(null);
                  }}
                  className="px-3.5 py-2 rounded-[14px] bg-[#F1EEFB] hover:bg-[#E7E1F8] text-[#5B3FD1] text-xs font-medium transition-colors cursor-pointer"
                >
                  {language === 'th' ? 'ยกเลิก' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  className="px-4 py-2 rounded-[14px] bg-[#A793F5] hover:bg-[#957FEF] text-white text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Save size={13} strokeWidth={1.6} />
                  <span>{language === 'th' ? 'บันทึก' : 'Save'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
