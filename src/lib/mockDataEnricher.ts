import { Student, Assignment, ParentContactLog, AttendanceStatus, AssignmentStatus } from '../types';

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

function formatDateOffset(baseDate: Date, offsetDays: number): string {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + offsetDays);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getRecentWeekdays(baseDate: Date, count: number): string[] {
  const dates: string[] = [];
  let offset = 0;
  while (dates.length < count) {
    const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() - offset);
    const day = d.getDay();
    if (day !== 0 && day !== 6) {
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      dates.push(`${yyyy}-${mm}-${dd}`);
    }
    offset++;
  }
  return dates.reverse();
}

/**
 * Generates staggered, realistic due dates for assignments when all initial
 * mock assignments share the same static placeholder date.
 * Never deletes or renames any existing assignment.
 */
export function enrichAssignmentsWithRealisticDates(assignments: Assignment[]): Assignment[] {
  if (!assignments || assignments.length === 0) return assignments;

  const uniqueDueDates = new Set(assignments.map(a => a.dueDate));
  // Only re-stagger if all assignments share the exact same single placeholder dueDate
  if (uniqueDueDates.size > 2) {
    return assignments;
  }

  const today = new Date();
  // Stagger offsets:
  // idx 0..9 -> past dates (-28 to -3 days)
  // idx 10..13 -> near upcoming deadlines (+1, +2, +4, +6 days) for deadline reminders
  // idx 14..17 -> later upcoming deadlines (+10, +14, +18, +22 days)
  const offsets = [
    -28, -24, -20, -17, -14, -12, -9, -7, -5, -2,
    1, 2, 4, 6, 10, 14, 18, 22
  ];

  return assignments.map((asm, idx) => {
    const offset = offsets[idx] !== undefined ? offsets[idx] : (idx - 9) * 3;
    return {
      ...asm,
      dueDate: formatDateOffset(today, offset),
    };
  });
}

/**
 * Deterministically augments existing students with realistic attendance across
 * Term 1 & Term 2, realistic submission links/timestamps, and varied missing/late/pending
 * statuses without deleting any existing student or overwriting custom scores.
 */
export function enrichStudentsWithMockRecords(
  students: Student[],
  assignments: Assignment[]
): Student[] {
  if (!students || students.length === 0) return students;

  const today = new Date();
  const currentMonth = today.getMonth() + 1;
  const currentYear = today.getFullYear();

  // Recent 10 school days (belongs to whichever semester "today" is in)
  const recentSchoolDays = getRecentWeekdays(today, 10);

  // Complementary semester school days so both Term 1 (May-Oct) & Term 2 (Nov-Mar) have rich records
  const otherSemesterDates =
    currentMonth >= 5 && currentMonth <= 10
      ? [
          `${currentYear}-11-02`, `${currentYear}-11-03`, `${currentYear}-11-04`, `${currentYear}-11-05`, `${currentYear}-11-06`,
          `${currentYear}-11-09`, `${currentYear}-11-10`, `${currentYear}-11-11`, `${currentYear}-11-12`, `${currentYear}-11-13`,
        ]
      : [
          `${currentYear}-06-01`, `${currentYear}-06-02`, `${currentYear}-06-03`, `${currentYear}-06-04`, `${currentYear}-06-05`,
          `${currentYear}-06-08`, `${currentYear}-06-09`, `${currentYear}-06-10`, `${currentYear}-06-11`, `${currentYear}-06-12`,
        ];

  const allMockDates = Array.from(new Set([...otherSemesterDates, ...recentSchoolDays])).sort();

  return students.map((student, sIdx) => {
    const seed = hashString(student.studentId || student.id || String(sIdx));
    const existingAttendance = student.attendance || {};
    const needsAttendance = Object.keys(existingAttendance).length < 5;

    const mergedAttendance: Record<string, AttendanceStatus> = { ...existingAttendance };
    if (needsAttendance) {
      // Risk tier based on deterministic seed
      const tier = seed % 10; // 0: frequent absence, 1-2: occasional late/excused, 3-9: high attendance
      allMockDates.forEach((dateStr, dIdx) => {
        if (mergedAttendance[dateStr] !== undefined) return;
        const roll = (seed + dIdx * 31) % 100;
        if (tier === 0) {
          if (roll < 24) mergedAttendance[dateStr] = 'absent';
          else if (roll < 42) mergedAttendance[dateStr] = 'late';
          else if (roll < 52) mergedAttendance[dateStr] = 'excused';
          else mergedAttendance[dateStr] = 'present';
        } else if (tier <= 2) {
          if (roll < 8) mergedAttendance[dateStr] = 'absent';
          else if (roll < 22) mergedAttendance[dateStr] = 'late';
          else if (roll < 30) mergedAttendance[dateStr] = 'excused';
          else mergedAttendance[dateStr] = 'present';
        } else {
          if (roll < 3) mergedAttendance[dateStr] = 'absent';
          else if (roll < 10) mergedAttendance[dateStr] = 'late';
          else if (roll < 15) mergedAttendance[dateStr] = 'excused';
          else mergedAttendance[dateStr] = 'present';
        }
      });
    }

    const existingLinks = student.submissionLinks || {};
    const existingDates = student.submissionDates || {};
    const needsLinks = Object.keys(existingLinks).length === 0;

    const mergedScores: Record<string, number> = { ...(student.scores || {}) };
    const mergedStatuses: Record<string, AssignmentStatus> = { ...(student.assignmentStatuses || {}) };
    const mergedLinks: Record<string, string> = { ...existingLinks };
    const mergedSubDates: Record<string, string> = { ...existingDates };

    if (needsLinks) {
      // Enrich first few students & deterministic cohorts so every feature has clear examples
      assignments.forEach((asm, aIdx) => {
        const currentStatus = mergedStatuses[asm.id];
        const currentScore = mergedScores[asm.id];

        // Make student 0 (default demo student) showcase all states clearly
        if (sIdx === 0) {
          if (aIdx === 8) {
            mergedStatuses[asm.id] = 'late';
            mergedScores[asm.id] = Math.max(3, Math.round(asm.maxPoints * 0.8));
          } else if (aIdx === 9) {
            mergedStatuses[asm.id] = 'missing';
            mergedScores[asm.id] = 0;
          } else if (aIdx === 10) {
            // Submitted link awaiting teacher grade
            mergedStatuses[asm.id] = 'pending';
            mergedScores[asm.id] = 0;
            mergedLinks[asm.id] = `https://drive.google.com/file/d/scoreup-${student.studentId}-${asm.id}/view`;
            mergedSubDates[asm.id] = formatDateOffset(today, -1);
            return;
          } else if (aIdx === 11 || aIdx === 12) {
            // Upcoming near due date, not yet submitted -> shows in missing/upcoming alert
            mergedStatuses[asm.id] = 'missing';
            mergedScores[asm.id] = 0;
            return;
          }
        } else if (sIdx % 7 === 3 && aIdx >= 5 && aIdx <= 9) {
          // Students with 4-5 missing assignments for AlertsManager missingLimit ranking
          mergedStatuses[asm.id] = 'missing';
          mergedScores[asm.id] = 0;
          return;
        } else if (sIdx % 11 === 4 && aIdx >= 4 && aIdx <= 9) {
          // Students with 5-6 missing assignments for top of AlertsManager missingLimit ranking
          mergedStatuses[asm.id] = 'missing';
          mergedScores[asm.id] = 0;
          return;
        } else if (sIdx % 5 === 2 && aIdx === 9) {
          mergedStatuses[asm.id] = 'late';
          mergedScores[asm.id] = Math.max(3, Math.round(asm.maxPoints * 0.6));
        }

        const effectiveStatus = mergedStatuses[asm.id] || currentStatus;
        const effectiveScore = mergedScores[asm.id] ?? currentScore;

        if (
          effectiveStatus === 'submitted' ||
          effectiveStatus === 'late' ||
          (effectiveScore !== undefined && effectiveScore > 0)
        ) {
          mergedLinks[asm.id] =
            mergedLinks[asm.id] ||
            `https://drive.google.com/file/d/scoreup-${student.studentId}-${asm.id}/view`;
          const submitOffset = effectiveStatus === 'late' ? 1 : -1;
          const dueBase = new Date(asm.dueDate || formatDateOffset(today, -5));
          const subDateStr = isNaN(dueBase.getTime())
            ? formatDateOffset(today, -3)
            : formatDateOffset(dueBase, submitOffset);
          mergedSubDates[asm.id] = mergedSubDates[asm.id] || subDateStr;
        }
      });
    }

    return {
      ...student,
      scores: mergedScores,
      assignmentStatuses: mergedStatuses,
      submissionLinks: mergedLinks,
      submissionDates: mergedSubDates,
      attendance: mergedAttendance,
    };
  });
}

/**
 * Adds sample recent contact logs if only the initial single log exists,
 * keeping all existing logs untouched.
 */
export function enrichContactLogs(logs: ParentContactLog[]): ParentContactLog[] {
  if (!logs || logs.length >= 3) return logs;
  const today = new Date();

  const extraLogs: ParentContactLog[] = [
    {
      id: 'log-mock-weekly-1',
      studentId: 'std-21980',
      studentName: 'นายณัฐสิทธิ์ ปะภาวะกา',
      date: formatDateOffset(today, -2),
      type: 'Email',
      reason: 'ติดตามงานค้างส่งเกินเกณฑ์ 4 ชิ้น',
      summary: 'แจ้งรายการใบงานที่ค้างส่งและกำหนดวันส่งแก้ไขผ่านช่องทางในระบบเรียบร้อย',
      outcome: 'นักเรียนรับทราบและวางแผนส่งงานค้างภายในสัปดาห์นี้',
    },
    {
      id: 'log-mock-weekly-2',
      studentId: 'std-22003',
      studentName: 'นางสาวปรีชยารัช สัมพุทธ',
      date: formatDateOffset(today, -1),
      type: 'Phone Call',
      reason: 'ติดตามการเข้าเรียนและงานกลุ่มวิชาภาษาอังกฤษ',
      summary: 'ประสานงานผู้ปกครองเรื่องการเข้าเรียนสายและแนะนำกำหนดส่งใบงานใหม่',
      outcome: 'ผู้ปกครองรับทราบและจะช่วยดูแลเรื่องเวลาเข้าเรียน',
    },
    {
      id: 'log-mock-weekly-3',
      studentId: 'std-22014',
      studentName: 'นางสาวศุภิสรา ส่งเสริม',
      date: formatDateOffset(today, 0),
      type: 'In-person Meeting',
      reason: 'ให้คำปรึกษาเรื่องงานค้าง 2 ชิ้น',
      summary: 'พูดคุยหลังคาบเรียนเรื่องหัวข้อ The Great Cave Rescue และ Ultimate Chill',
      outcome: 'นักเรียนเข้าใจโจทย์และเตรียมอัปโหลดลิงก์งานในพอร์ทัลวันนี้',
    },
  ];

  const existingIds = new Set(logs.map(l => l.id));
  return [...logs, ...extraLogs.filter(l => !existingIds.has(l.id))];
}
