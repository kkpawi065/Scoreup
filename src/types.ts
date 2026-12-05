export type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused';

export type AssignmentStatus = 'submitted' | 'late' | 'missing' | 'pending';

export interface StudentEditHistory {
  id: string;
  timestamp: string;
  action: 'create' | 'edit' | 'transfer' | 'hide' | 'restore' | 'name_change_approved';
  summary: string;
  details?: string;
}

export interface PendingNameChange {
  requestedName: string;
  requestedAt: string;
  status: 'pending' | 'approved' | 'rejected';
}

export interface Student {
  id: string;
  name: string;
  nickname?: string;
  phone?: string;
  studentId: string;
  email: string;
  gender: 'Male' | 'Female';
  parentName: string;
  parentPhone: string;
  parentEmail: string;
  avatarBg: string; // Tailwind bg color class, e.g., 'bg-purple-100 text-purple-700'
  scores: Record<string, number>; // assignmentId -> score (max 5 per worksheet)
  assignmentStatuses: Record<string, AssignmentStatus>; // assignmentId -> status
  submissionLinks?: Record<string, string>; // assignmentId -> submission URL drive link
  submissionDates?: Record<string, string>; // assignmentId -> ISO/display submission date
  attendance: Record<string, AttendanceStatus>; // date string format "YYYY-MM-DD" -> status
  attendanceNotes?: Record<string, string>; // date -> optional comment
  className?: string;
  rollNo?: string | number;
  isHidden?: boolean;
  hiddenAt?: string;
  pendingNameChange?: PendingNameChange;
  editHistory?: StudentEditHistory[];
}

export interface Assignment {
  id: string;
  title: string;
  subject: string;
  dueDate: string;
  dueDateEnabled?: boolean; // Late status stays disabled until teacher explicitly enables a due date
  maxPoints: number; // Strictly capped at 5 per worksheet
  category?: 'reading' | 'writing' | 'speaking' | 'grammar';
}

export interface LeaveRequest {
  id: string;
  studentId: string; // Student.id
  studentCode: string; // Student.studentId (primary identifier)
  studentName: string;
  className?: string;
  date: string;
  leaveType: 'sick' | 'personal';
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  submittedAt: string;
  reviewedAt?: string;
}

export interface SubmissionApprovalItem {
  id: string;
  studentId: string; // Student.id
  studentCode: string; // Student.studentId
  studentName: string;
  className?: string;
  assignmentId: string;
  assignmentTitle: string;
  submissionUrl: string;
  submittedAt: string;
  autoMatched: boolean;
  autoStatus: 'submitted' | 'pending';
  suggestedScore: number; // Capped at 5
  status: 'pending' | 'approved' | 'rejected';
  reviewedAt?: string;
}

export interface TeacherNotification {
  id: string;
  type: 'submission' | 'leave' | 'name_change';
  title: string;
  message: string;
  studentId: string;
  studentName: string;
  timestamp: string;
  isRead: boolean;
}

export interface ParentContactLog {
  id: string;
  studentId: string;
  studentName: string;
  date: string;
  type: 'Phone Call' | 'Email' | 'In-person Meeting';
  reason: string;
  summary: string;
  outcome: string;
}

export interface ClassAlert {
  id: string;
  studentId: string;
  studentName: string;
  type: 'low_score' | 'frequent_absences' | 'outstanding';
  severity: 'high' | 'medium' | 'info';
  message: string;
  description: string;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  studentId: string;
  studentName: string;
  type: 'attendance' | 'score' | 'assignment' | 'sync' | 'student_admin' | 'leave';
  descriptionTh: string;
  descriptionEn: string;
  oldValue?: string;
  newValue?: string;
}

export const MAX_WORKSHEET_POINTS = 5;

export const STUDENT_ID_REGEX = /^\d{5}$/;
export const STUDENT_EMAIL_REGEX = /^s(\d{5})@cp\.ac\.th$/i;

export function isValidStudentId(studentId: string): boolean {
  return STUDENT_ID_REGEX.test((studentId || '').trim());
}

export function formatStudentSchoolEmail(studentId: string): string {
  return `s${(studentId || '').trim()}@cp.ac.th`.toLowerCase();
}

export function normalizeStudentSchoolEmail(email: string, studentId?: string): string {
  const cleanId = (studentId || '').trim();
  const cleanEmail = (email || '').trim().toLowerCase();
  if (isValidStudentId(cleanId)) {
    if (!cleanEmail || /^std\d{5}@cp\.ac\.th$/i.test(cleanEmail) || !STUDENT_EMAIL_REGEX.test(cleanEmail)) {
      return formatStudentSchoolEmail(cleanId);
    }
    const match = cleanEmail.match(STUDENT_EMAIL_REGEX);
    if (match && match[1] !== cleanId) {
      return formatStudentSchoolEmail(cleanId);
    }
    return cleanEmail;
  }
  const legacyMatch = cleanEmail.match(/^std(\d{5})@cp\.ac\.th$/i);
  if (legacyMatch) {
    return `s${legacyMatch[1]}@cp.ac.th`;
  }
  return cleanEmail;
}

export function isValidStudentSchoolEmailForId(email: string, studentId: string): boolean {
  const cleanId = (studentId || '').trim();
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!STUDENT_ID_REGEX.test(cleanId)) return false;
  const match = cleanEmail.match(STUDENT_EMAIL_REGEX);
  return Boolean(match && match[1] === cleanId);
}

export function clampWorksheetPoints(points: number): number {
  if (!Number.isFinite(points) || isNaN(points)) return MAX_WORKSHEET_POINTS;
  if (points > MAX_WORKSHEET_POINTS) return MAX_WORKSHEET_POINTS;
  if (points < 1) return 1;
  return Math.round(points);
}

export function clampStudentScore(score: number, maxPoints: number = MAX_WORKSHEET_POINTS): number {
  const effectiveMax = Math.min(MAX_WORKSHEET_POINTS, Math.max(1, maxPoints || MAX_WORKSHEET_POINTS));
  if (!Number.isFinite(score) || isNaN(score)) return 0;
  return Math.max(0, Math.min(effectiveMax, Math.round(score)));
}

export function getSmartAssignmentStatus(
  student: Student,
  assignmentId: string,
  assignment?: Assignment
): AssignmentStatus {
  const explicitStatus = student.assignmentStatuses?.[assignmentId];
  const hasLink = !!student.submissionLinks?.[assignmentId]?.trim();
  const score = student.scores?.[assignmentId];
  const hasScore = score !== undefined && score !== null && score > 0;
  const lateAllowed = assignment ? !!assignment.dueDateEnabled && !!assignment.dueDate : false;

  // 1. Only return 'late' when the assignment has explicitly enabled a due date
  if (explicitStatus === 'late') {
    return lateAllowed ? 'late' : 'submitted';
  }

  // 2. If explicit status is 'submitted', return submitted or pending depending on score
  if (explicitStatus === 'submitted') {
    return hasScore ? 'submitted' : 'pending';
  }

  // 3. If student has a submission link, but score is not entered or is 0:
  // It is "รอตรวจ" (pending review) - NOT "ค้างส่ง" (missing).
  if (hasLink) {
    if (hasScore) {
      return 'submitted';
    }
    return 'pending';
  }

  // 4. If student has a score, they have submitted
  if (hasScore) {
    return 'submitted';
  }

  // 5. Default: If no link and no score:
  if (explicitStatus === 'pending') {
    return 'pending';
  }
  return 'missing';
}
