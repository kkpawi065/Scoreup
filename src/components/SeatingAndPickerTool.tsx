import React, { useState, useEffect, useMemo } from 'react';
import { Student } from '../types';
import {
  Grid3X3,
  Shuffle,
  Lock,
  Unlock,
  Printer,
  Sparkles,
  RotateCcw,
  ArrowLeftRight,
  Users,
  CheckCircle2,
  X
} from 'lucide-react';

interface SeatingAndPickerToolProps {
  students: Student[];
}

interface RoomSeatingState {
  rows: number;
  cols: number;
  seats: Array<string | null>; // index -> Student.id or null
  lockedSeats: number[]; // locked seat indices
  calledStudentIds: string[]; // called in current round (in order)
  lastPickedId: string | null;
  roundNumber: number;
}

interface StoredSeatingData {
  selectedClassroom: string;
  rooms: Record<string, RoomSeatingState>;
}

const STORAGE_KEY = 'scoreup_teacher_seating_v1';
const DEFAULT_ROWS = 6;
const DEFAULT_COLS = 6;

function loadStoredSeating(): StoredSeatingData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { selectedClassroom: '', rooms: {} };
    const parsed = JSON.parse(raw);
    return {
      selectedClassroom: typeof parsed.selectedClassroom === 'string' ? parsed.selectedClassroom : '',
      rooms: parsed.rooms && typeof parsed.rooms === 'object' ? parsed.rooms : {}
    };
  } catch {
    return { selectedClassroom: '', rooms: {} };
  }
}

function saveStoredSeating(data: StoredSeatingData) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota/private mode errors
  }
}

function sortStudentsByRoll(list: Student[]): Student[] {
  return [...list].sort((a, b) => {
    const numA = Number(a.rollNo) || 9999;
    const numB = Number(b.rollNo) || 9999;
    if (numA !== numB) return numA - numB;
    return a.name.localeCompare(b.name, 'th');
  });
}

function shortenDisplayName(fullName: string): string {
  return fullName
    .replace(/^(นางสาว|น\.ส\.|เด็กหญิง|ด\.ญ\.|เด็กชาย|ด\.ช\.|นาย)\s*/g, '')
    .trim();
}

/**
 * Reconciles a room's seating array against the current list of active students and grid size.
 * Removes inactive/missing students, preserves existing seat positions where possible,
 * and places any newly active students into open seats.
 */
function reconcileRoomState(
  existing: RoomSeatingState | undefined,
  activeRoomStudents: Student[]
): RoomSeatingState {
  const rows = existing && existing.rows >= 2 && existing.rows <= 10 ? existing.rows : DEFAULT_ROWS;
  const cols = existing && existing.cols >= 2 && existing.cols <= 10 ? existing.cols : DEFAULT_COLS;
  const totalSeats = rows * cols;
  const activeIdSet = new Set(activeRoomStudents.map((s) => s.id));

  const nextSeats: Array<string | null> = Array(totalSeats).fill(null);
  const placedIds = new Set<string>();

  if (existing && Array.isArray(existing.seats)) {
    for (let i = 0; i < Math.min(totalSeats, existing.seats.length); i++) {
      const sid = existing.seats[i];
      if (sid && activeIdSet.has(sid) && !placedIds.has(sid)) {
        nextSeats[i] = sid;
        placedIds.add(sid);
      }
    }
  }

  // Place unplaced active students into remaining empty slots
  const unplaced = sortStudentsByRoll(activeRoomStudents).filter((s) => !placedIds.has(s.id));
  let unplacedIdx = 0;
  for (let i = 0; i < totalSeats && unplacedIdx < unplaced.length; i++) {
    if (nextSeats[i] === null) {
      nextSeats[i] = unplaced[unplacedIdx].id;
      placedIds.add(unplaced[unplacedIdx].id);
      unplacedIdx++;
    }
  }

  const lockedSeats = (existing?.lockedSeats || []).filter(
    (idx) => idx >= 0 && idx < totalSeats && nextSeats[idx] !== null
  );

  const calledStudentIds = (existing?.calledStudentIds || []).filter((id) => activeIdSet.has(id));
  const lastPickedId =
    existing?.lastPickedId && activeIdSet.has(existing.lastPickedId) ? existing.lastPickedId : null;
  const roundNumber = existing?.roundNumber && existing.roundNumber >= 1 ? existing.roundNumber : 1;

  return {
    rows,
    cols,
    seats: nextSeats,
    lockedSeats,
    calledStudentIds,
    lastPickedId,
    roundNumber
  };
}

/**
 * Derangement-aware shuffle: keeps locked seats pinned and tries to move every unlocked student
 * to a seat index different from their previous seat index as much as mathematically possible.
 */
function shuffleUnlockedSeatsDeranged(
  currentSeats: Array<string | null>,
  lockedSeatIndices: number[],
  activeRoomStudents: Student[]
): { nextSeats: Array<string | null>; stayedCount: number; movedCount: number } {
  const total = currentSeats.length;
  const lockedSet = new Set(lockedSeatIndices);
  const lockedStudentIds = new Set<string>();

  const prevIndexByStudent = new Map<string, number>();
  currentSeats.forEach((sid, idx) => {
    if (sid) {
      prevIndexByStudent.set(sid, idx);
      if (lockedSet.has(idx)) {
        lockedStudentIds.add(sid);
      }
    }
  });

  const unlockedSlotIndices: number[] = [];
  for (let i = 0; i < total; i++) {
    if (!lockedSet.has(i)) unlockedSlotIndices.push(i);
  }

  // All unlocked active students that can fit into unlocked slots
  const unlockedStudents = activeRoomStudents
    .map((s) => s.id)
    .filter((id) => !lockedStudentIds.has(id))
    .slice(0, unlockedSlotIndices.length);

  if (unlockedStudents.length === 0) {
    return { nextSeats: [...currentSeats], stayedCount: 0, movedCount: 0 };
  }

  // Build candidate assignments of length unlockedSlotIndices.length (student IDs + null padding)
  const padNullsCount = Math.max(0, unlockedSlotIndices.length - unlockedStudents.length);
  const basePool: Array<string | null> = [
    ...unlockedStudents,
    ...Array(padNullsCount).fill(null)
  ];

  const countFixedPoints = (candidate: Array<string | null>): number => {
    let fixed = 0;
    for (let i = 0; i < unlockedSlotIndices.length; i++) {
      const sid = candidate[i];
      if (sid && prevIndexByStudent.get(sid) === unlockedSlotIndices[i]) {
        fixed++;
      }
    }
    return fixed;
  };

  let bestCandidate: Array<string | null> = [...basePool];
  let bestFixed = Number.MAX_SAFE_INTEGER;

  // Try up to 80 randomized shuffles + greedy conflict resolution to reach 0 fixed points
  for (let attempt = 0; attempt < 80; attempt++) {
    const arr = [...basePool];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }

    // Greedy swap pass to eliminate remaining fixed points
    for (let i = 0; i < arr.length; i++) {
      const sid = arr[i];
      const slotIdx = unlockedSlotIndices[i];
      if (sid && prevIndexByStudent.get(sid) === slotIdx) {
        for (let k = 0; k < arr.length; k++) {
          if (k === i) continue;
          const otherSid = arr[k];
          const otherSlotIdx = unlockedSlotIndices[k];
          const sidCanGoK = prevIndexByStudent.get(sid) !== otherSlotIdx;
          const otherCanGoI = !otherSid || prevIndexByStudent.get(otherSid) !== slotIdx;
          if (sidCanGoK && otherCanGoI) {
            [arr[i], arr[k]] = [arr[k], arr[i]];
            break;
          }
        }
      }
    }

    const fixed = countFixedPoints(arr);
    if (fixed < bestFixed) {
      bestFixed = fixed;
      bestCandidate = arr;
      if (bestFixed === 0) break;
    }
  }

  const nextSeats: Array<string | null> = [...currentSeats];
  for (let i = 0; i < unlockedSlotIndices.length; i++) {
    nextSeats[unlockedSlotIndices[i]] = bestCandidate[i];
  }

  return {
    nextSeats,
    stayedCount: bestFixed,
    movedCount: Math.max(0, unlockedStudents.length - bestFixed)
  };
}

export default function SeatingAndPickerTool({ students }: SeatingAndPickerToolProps) {
  // Strictly active students only
  const activeStudents = useMemo(() => students.filter((s) => !s.isHidden), [students]);

  const classrooms = useMemo(() => {
    const unique = Array.from(
      new Set<string>(activeStudents.map((s) => s.className || 'ไม่ระบุห้อง'))
    ).sort((a, b) => a.localeCompare(b, 'th'));
    return unique;
  }, [activeStudents]);

  const [stored, setStored] = useState<StoredSeatingData>(() => loadStoredSeating());
  const [selectedSeatIdx, setSelectedSeatIdx] = useState<number | null>(null);
  const [noticeText, setNoticeText] = useState<string>('');
  const [pickerBanner, setPickerBanner] = useState<string>('');

  const selectedClassroom = useMemo(() => {
    if (stored.selectedClassroom && classrooms.includes(stored.selectedClassroom)) {
      return stored.selectedClassroom;
    }
    return classrooms[0] || '';
  }, [stored.selectedClassroom, classrooms]);

  const roomStudents = useMemo(
    () =>
      sortStudentsByRoll(
        activeStudents.filter((s) => (s.className || 'ไม่ระบุห้อง') === selectedClassroom)
      ),
    [activeStudents, selectedClassroom]
  );

  const studentById = useMemo(() => {
    const map = new Map<string, Student>();
    roomStudents.forEach((s) => map.set(s.id, s));
    return map;
  }, [roomStudents]);

  const currentRoomState = useMemo(
    () => reconcileRoomState(stored.rooms[selectedClassroom], roomStudents),
    [stored.rooms, selectedClassroom, roomStudents]
  );

  // Persist to localStorage whenever stored state updates
  useEffect(() => {
    saveStoredSeating(stored);
  }, [stored]);

  const showNotice = (msg: string) => {
    setNoticeText(msg);
    window.setTimeout(() => {
      setNoticeText((prev) => (prev === msg ? '' : prev));
    }, 3200);
  };

  const updateCurrentRoom = (updater: (room: RoomSeatingState) => RoomSeatingState) => {
    if (!selectedClassroom) return;
    setStored((prev) => {
      const base = reconcileRoomState(prev.rooms[selectedClassroom], roomStudents);
      const nextRoom = updater(base);
      return {
        selectedClassroom,
        rooms: {
          ...prev.rooms,
          [selectedClassroom]: nextRoom
        }
      };
    });
  };

  const handleSelectClassroom = (roomName: string) => {
    setSelectedSeatIdx(null);
    setPickerBanner('');
    setStored((prev) => ({ ...prev, selectedClassroom: roomName }));
  };

  const handleDimensionChange = (nextRows: number, nextCols: number) => {
    const safeRows = Math.max(2, Math.min(10, nextRows));
    const safeCols = Math.max(2, Math.min(10, nextCols));
    setSelectedSeatIdx(null);
    updateCurrentRoom((room) =>
      reconcileRoomState(
        {
          ...room,
          rows: safeRows,
          cols: safeCols
        },
        roomStudents
      )
    );
  };

  const handleShuffleSeats = () => {
    setSelectedSeatIdx(null);
    let summary = '';
    updateCurrentRoom((room) => {
      const { nextSeats, stayedCount, movedCount } = shuffleUnlockedSeatsDeranged(
        room.seats,
        room.lockedSeats,
        roomStudents
      );
      summary =
        stayedCount === 0
          ? `สุ่มที่นั่งใหม่เรียบร้อย! ย้ายที่นั่ง ${movedCount} คน (ไม่มีใครซ้ำที่เดิม)`
          : `สุ่มที่นั่งใหม่แล้ว ย้าย ${movedCount} คน (คงที่เดิมเท่าที่จำเป็น ${stayedCount} คน)`;
      return {
        ...room,
        seats: nextSeats
      };
    });
    if (summary) showNotice(summary);
  };

  const handleToggleLock = (seatIdx: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!currentRoomState.seats[seatIdx]) return;
    if (selectedSeatIdx === seatIdx) {
      setSelectedSeatIdx(null);
    }
    updateCurrentRoom((room) => {
      const exists = room.lockedSeats.includes(seatIdx);
      const nextLocked = exists
        ? room.lockedSeats.filter((i) => i !== seatIdx)
        : [...room.lockedSeats, seatIdx];
      return { ...room, lockedSeats: nextLocked };
    });
  };

  const handleSeatClick = (seatIdx: number) => {
    const isLocked = currentRoomState.lockedSeats.includes(seatIdx);
    if (isLocked) {
      showNotice('ที่นั่งนี้ถูกล็อกอยู่ กรุณากดปลดล็อกก่อนสลับที่นั่ง');
      return;
    }

    if (selectedSeatIdx === null) {
      setSelectedSeatIdx(seatIdx);
      return;
    }

    if (selectedSeatIdx === seatIdx) {
      setSelectedSeatIdx(null);
      return;
    }

    const sourceIdx = selectedSeatIdx;
    updateCurrentRoom((room) => {
      if (room.lockedSeats.includes(sourceIdx) || room.lockedSeats.includes(seatIdx)) {
        return room;
      }
      const nextSeats = [...room.seats];
      const temp = nextSeats[sourceIdx];
      nextSeats[sourceIdx] = nextSeats[seatIdx];
      nextSeats[seatIdx] = temp;
      return { ...room, seats: nextSeats };
    });
    setSelectedSeatIdx(null);
    showNotice('สลับที่นั่งเรียบร้อยแล้ว');
  };

  const handlePickRandomStudent = () => {
    if (roomStudents.length === 0) return;

    let banner = '';
    updateCurrentRoom((room) => {
      const alreadySet = new Set(room.calledStudentIds);
      let pool = roomStudents.filter((s) => !alreadySet.has(s.id));
      let nextRound = room.roundNumber;
      let nextCalled = [...room.calledStudentIds];

      if (pool.length === 0) {
        // Completed whole room -> start fresh round automatically
        nextRound = room.roundNumber + 1;
        nextCalled = [];
        pool = [...roomStudents];
        banner = `สุ่มครบทั้งห้องแล้ว! เริ่มรอบที่ ${nextRound}`;
      }

      const chosen = pool[Math.floor(Math.random() * pool.length)];
      nextCalled.push(chosen.id);

      return {
        ...room,
        roundNumber: nextRound,
        calledStudentIds: nextCalled,
        lastPickedId: chosen.id
      };
    });

    setPickerBanner(banner);
  };

  const handleResetPickerRound = () => {
    setPickerBanner('รีเซ็ตเริ่มรอบการสุ่มเรียกชื่อใหม่แล้ว');
    updateCurrentRoom((room) => ({
      ...room,
      calledStudentIds: [],
      lastPickedId: null,
      roundNumber: 1
    }));
  };

  const lockedSet = new Set(currentRoomState.lockedSeats);
  const totalSeats = currentRoomState.rows * currentRoomState.cols;
  const placedCount = currentRoomState.seats.filter(Boolean).length;
  const unseatedCount = Math.max(0, roomStudents.length - placedCount);
  const lastPickedStudent = currentRoomState.lastPickedId
    ? studentById.get(currentRoomState.lastPickedId) || null
    : null;

  const calledStudentsList = currentRoomState.calledStudentIds
    .map((id) => studentById.get(id))
    .filter((s): s is Student => Boolean(s));

  return (
    <div className="space-y-5" id="teacher-seating-tool-root">
      {/* Controls Bento Card (hidden on A4 print) */}
      <div className="no-print bg-white rounded-[28px] p-4 sm:p-5 border border-[#E5DDF7] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[16px] bg-[#F1EDFC] text-[#3B2F63] flex items-center justify-center shrink-0">
              <Grid3X3 size={20} strokeWidth={1.6} />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-semibold text-[#3B2F63]">
                ผังที่นั่งและสุ่มเรียกชื่อ
              </h2>
              <p className="text-xs text-[#7A6FA0]">
                ใช้เฉพาะนักเรียนที่กำลังเรียนอยู่ (Active) · แตะ 2 ที่นั่งเพื่อสลับ · ล็อกที่นั่งได้ · พิมพ์ A4 ได้
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleShuffleSeats}
              id="seating-shuffle-btn"
              className="min-h-[44px] px-4 py-2 rounded-full bg-[#A793F5] hover:bg-[#957FEF] text-white text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Shuffle size={14} strokeWidth={1.6} />
              <span>สุ่มที่นั่ง</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              id="seating-print-a4-btn"
              className="min-h-[44px] px-4 py-2 rounded-full bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Printer size={14} strokeWidth={1.6} />
              <span>พิมพ์ผัง A4</span>
            </button>
          </div>
        </div>

        {/* Classroom & Rows x Cols Config Row */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#F1EDFC]">
          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-[#3B2F63]">ห้องเรียน:</label>
            <select
              value={selectedClassroom}
              onChange={(e) => handleSelectClassroom(e.target.value)}
              className="min-h-[44px] px-3.5 py-2 text-xs font-medium bg-[#F6F3FD] border border-[#E5DDF7] rounded-full text-[#3B2F63] focus:outline-none focus:border-[#A793F5] cursor-pointer"
            >
              {classrooms.map((room) => (
                <option key={room} value={room}>
                  {room}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-[#3B2F63]">แถว:</label>
            <input
              type="number"
              min={2}
              max={10}
              value={currentRoomState.rows}
              onChange={(e) =>
                handleDimensionChange(parseInt(e.target.value, 10) || DEFAULT_ROWS, currentRoomState.cols)
              }
              className="w-16 min-h-[44px] px-3 py-1.5 text-xs font-mono text-center bg-[#F6F3FD] border border-[#E5DDF7] rounded-full text-[#3B2F63]"
            />
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-[#3B2F63]">คอลัมน์:</label>
            <input
              type="number"
              min={2}
              max={10}
              value={currentRoomState.cols}
              onChange={(e) =>
                handleDimensionChange(currentRoomState.rows, parseInt(e.target.value, 10) || DEFAULT_COLS)
              }
              className="w-16 min-h-[44px] px-3 py-1.5 text-xs font-mono text-center bg-[#F6F3FD] border border-[#E5DDF7] rounded-full text-[#3B2F63]"
            />
          </div>

          <span className="text-xs text-[#7A6FA0] ml-auto flex items-center gap-1.5">
            <Users size={14} strokeWidth={1.6} />
            นักเรียน active {roomStudents.length} คน · ที่นั่ง {totalSeats} ที่ ({currentRoomState.rows}×{currentRoomState.cols}) · ล็อก {currentRoomState.lockedSeats.length} ที่
          </span>
        </div>

        {/* Interactive Swap / Status Notice */}
        {(selectedSeatIdx !== null || noticeText || unseatedCount > 0) && (
          <div className="flex flex-wrap items-center gap-2">
            {selectedSeatIdx !== null && (
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#F1EDFC] text-[#3B2F63] text-xs font-medium">
                <ArrowLeftRight size={13} strokeWidth={1.6} />
                <span>เลือกที่นั่งช่องที่ {selectedSeatIdx + 1} แล้ว — แตะอีกที่นั่งเพื่อสลับกัน</span>
                <button
                  type="button"
                  onClick={() => setSelectedSeatIdx(null)}
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full hover:bg-white cursor-pointer"
                  aria-label="ยกเลิกการเลือก"
                >
                  <X size={14} />
                </button>
              </div>
            )}
            {noticeText && (
              <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#C9F0DE] text-[#2E6B50] text-xs font-medium">
                <CheckCircle2 size={13} strokeWidth={1.6} />
                <span>{noticeText}</span>
              </div>
            )}
            {unseatedCount > 0 && (
              <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#FFE6DF] text-[#C44827] text-xs font-medium">
                <span>จำนวนที่นั่งน้อยกว่านักเรียน {unseatedCount} คน กรุณาเพิ่มจำนวนแถวหรือคอลัมน์</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Main Layout: Printable Seating Chart Bento Card + Random Name Picker Bento Card */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT / MAIN: Printable A4 Seating Chart */}
        <div className="xl:col-span-8 bg-white rounded-[28px] p-4 sm:p-6 border border-[#E5DDF7] seating-print-page space-y-4">
          {/* Print & Screen Classroom Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#F1EDFC]">
            <div>
              <h3 className="text-base font-semibold text-[#3B2F63]">
                ผังที่นั่งห้อง {selectedClassroom || '-'}
              </h3>
              <p className="text-[11px] text-[#7A6FA0]">
                จัดที่นั่ง {currentRoomState.rows} แถว × {currentRoomState.cols} คอลัมน์ · นักเรียนทั้งหมด {roomStudents.length} คน
              </p>
            </div>
            <span className="text-[11px] text-[#7A6FA0] font-mono">
              วันที่ {new Date().toLocaleDateString('th-TH')}
            </span>
          </div>

          {/* Front of Class / Whiteboard Banner */}
          <div className="w-full py-2.5 px-4 rounded-[16px] bg-[#F1EDFC] text-[#3B2F63] text-center text-xs font-semibold tracking-wide border border-[#E5DDF7]">
            หน้าชั้นเรียน / กระดานไวท์บอร์ด
          </div>

          {/* Responsive Scrollable Grid for Mobile, Crisp Full Grid on Desktop & A4 */}
          <div className="overflow-x-auto pb-1">
            <div
              className="grid gap-2 sm:gap-2.5"
              style={{
                gridTemplateColumns: `repeat(${currentRoomState.cols}, minmax(96px, 1fr))`
              }}
            >
              {currentRoomState.seats.map((sid, idx) => {
                const student = sid ? studentById.get(sid) : null;
                const isLocked = lockedSet.has(idx);
                const isSelected = selectedSeatIdx === idx;
                const isJustPicked = Boolean(sid && sid === currentRoomState.lastPickedId);

                return (
                  <div
                    key={idx}
                    className={`relative rounded-[16px] p-2.5 min-h-[82px] border transition-colors flex flex-col justify-between text-left select-none ${
                      isSelected
                        ? 'bg-[#F1EDFC] border-[#A793F5] ring-2 ring-[#A793F5]/40'
                        : isJustPicked
                        ? 'bg-[#FFF0D4] border-[#FFC978]'
                        : isLocked
                        ? 'bg-[#C9F0DE]/65 border-[#2E6B50]/50'
                        : student
                        ? 'bg-[#F6F3FD] hover:bg-[#F1EDFC] border-[#E5DDF7]'
                        : 'bg-[#F6F3FD]/45 hover:bg-[#F1EDFC]/60 border-dashed border-[#E5DDF7]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      {student ? (
                        <span className="px-1.5 py-0.5 rounded-md bg-white text-[#3B2F63] text-[10px] font-mono font-semibold border border-[#E5DDF7]">
                          เลขที่ {student.rollNo ?? '-'}
                        </span>
                      ) : (
                        <span className="text-[10px] font-mono text-[#7A6FA0]">
                          ที่นั่ง {idx + 1}
                        </span>
                      )}

                      {student && (
                        <button
                          type="button"
                          onClick={(e) => handleToggleLock(idx, e)}
                          title={isLocked ? 'ปลดล็อกที่นั่ง' : 'ล็อกที่นั่งนี้'}
                          aria-label={isLocked ? 'ปลดล็อกที่นั่ง' : 'ล็อกที่นั่งนี้'}
                          className={`no-print min-h-[44px] min-w-[44px] -m-2 inline-flex items-center justify-center rounded-full transition-colors cursor-pointer ${
                            isLocked
                              ? 'text-[#2E6B50]'
                              : 'text-[#7A6FA0] hover:text-[#3B2F63]'
                          }`}
                        >
                          {isLocked ? (
                            <Lock size={13} strokeWidth={1.8} />
                          ) : (
                            <Unlock size={13} strokeWidth={1.6} />
                          )}
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSeatClick(idx)}
                      className="w-full min-h-[44px] text-left cursor-pointer mt-1 rounded-[10px]"
                    >
                      {student ? (
                        <p className="text-[11px] font-medium text-[#3B2F63] leading-snug line-clamp-2">
                          {shortenDisplayName(student.name)}
                        </p>
                      ) : (
                        <p className="text-[10px] text-[#7A6FA0] text-center">ว่าง</p>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <p className="no-print text-[11px] text-[#7A6FA0] text-center">
            เคล็ดลับ: แตะที่นั่งสองช่องติดกันเพื่อสลับตำแหน่ง หรือกดไอคอนแม่กุญแจเพื่อล็อกตำแหน่งก่อนกด "สุ่มที่นั่ง"
          </p>
        </div>

        {/* RIGHT: Separate Random Name Picker (No Repeats Until Full Room) */}
        <div className="no-print xl:col-span-4 space-y-4">
          <div className="bg-white rounded-[28px] p-5 border border-[#E5DDF7] space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-10 h-10 rounded-[14px] bg-[#F1EDFC] text-[#3B2F63] flex items-center justify-center shrink-0">
                  <Sparkles size={18} strokeWidth={1.6} />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#3B2F63]">สุ่มเรียกชื่อ</h3>
                  <p className="text-[11px] text-[#7A6FA0]">
                    ไม่ซ้ำจนครบทั้งห้อง (รอบที่ {currentRoomState.roundNumber})
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[#F1EDFC] text-[#3B2F63] text-[11px] font-mono font-medium">
                {calledStudentsList.length} / {roomStudents.length}
              </span>
            </div>

            {pickerBanner && (
              <div className="p-2.5 rounded-[14px] bg-[#C9F0DE] text-[#2E6B50] text-xs font-medium text-center">
                {pickerBanner}
              </div>
            )}

            {/* Spotlight Selected Student */}
            <div className="rounded-[22px] p-5 bg-[#F6F3FD] border border-[#E5DDF7] text-center space-y-1.5 min-h-[126px] flex flex-col items-center justify-center">
              {lastPickedStudent ? (
                <>
                  <span className="px-3 py-0.5 rounded-full bg-[#A793F5] text-white text-xs font-mono font-semibold">
                    เลขที่ {lastPickedStudent.rollNo ?? '-'}
                  </span>
                  <p
                    id="random-picked-student-name"
                    className="text-lg sm:text-xl font-semibold text-[#3B2F63] pt-1 leading-snug"
                  >
                    {lastPickedStudent.name}
                  </p>
                  <p className="text-[11px] font-mono text-[#7A6FA0]">
                    รหัส {lastPickedStudent.studentId} · ห้อง {lastPickedStudent.className || selectedClassroom}
                  </p>
                </>
              ) : (
                <p className="text-xs text-[#7A6FA0]">
                  กดปุ่ม "สุ่มเรียกชื่อ" ด้านล่างเพื่อสุ่มนักเรียนในห้อง {selectedClassroom}
                </p>
              )}
            </div>

            {/* Separate Pick & Reset Buttons */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePickRandomStudent}
                disabled={roomStudents.length === 0}
                id="random-pick-student-btn"
                className="flex-1 min-h-[44px] py-2.5 px-4 rounded-full bg-[#A793F5] hover:bg-[#957FEF] disabled:opacity-50 text-white text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Sparkles size={15} strokeWidth={1.6} />
                <span>สุ่มเรียกชื่อ</span>
              </button>
              <button
                type="button"
                onClick={handleResetPickerRound}
                title="เริ่มรอบใหม่"
                className="min-h-[44px] px-4 py-2.5 rounded-full bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] text-xs font-medium flex items-center gap-1 transition-colors cursor-pointer"
              >
                <RotateCcw size={14} strokeWidth={1.6} />
                <span>เริ่มใหม่</span>
              </button>
            </div>

            {/* Called List in Current Round */}
            <div className="pt-2 border-t border-[#F1EDFC] space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#3B2F63]">
                  รายชื่อที่ถูกเรียกแล้วในรอบนี้
                </span>
                <span className="text-[11px] text-[#7A6FA0]">
                  เหลืออีก {Math.max(0, roomStudents.length - calledStudentsList.length)} คน
                </span>
              </div>

              {calledStudentsList.length > 0 ? (
                <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1">
                  {[...calledStudentsList].reverse().map((st, revIdx) => {
                    const orderNo = calledStudentsList.length - revIdx;
                    return (
                      <div
                        key={st.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-[14px] bg-[#F6F3FD] border border-[#E5DDF7] text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-6 h-6 rounded-full bg-[#F1EDFC] text-[#3B2F63] text-[10px] font-mono flex items-center justify-center shrink-0">
                            {orderNo}
                          </span>
                          <span className="text-[#3B2F63] truncate">{st.name}</span>
                        </div>
                        <span className="text-[11px] font-mono text-[#7A6FA0] shrink-0">
                          เลขที่ {st.rollNo ?? '-'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-[11px] text-[#7A6FA0] py-4 text-center bg-[#F6F3FD] rounded-[16px]">
                  ยังไม่มีรายชื่อที่ถูกเรียกในรอบนี้
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
