import React, { useState } from 'react';
import { Student, AttendanceStatus } from '../types';
import { StudentAvatar } from './StudentAvatar';
import { 
  Check, 
  X, 
  Clock, 
  UserCheck, 
  Calendar, 
  Search, 
  ChevronRight, 
  ChevronLeft,
  AlertCircle,
  Sparkles,
  RefreshCw,
  Filter,
  QrCode,
  Copy,
  ExternalLink,
  CheckCircle,
  FileSpreadsheet,
  Printer,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Play,
  Pause,
  RotateCcw,
  SkipForward,
  ArrowLeft,
  HelpCircle,
  Lock,
  Unlock
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { Language, translations } from '../lib/translations';
import {
  DailyQrRound,
  loadDailyQrRound,
  saveDailyQrRound,
  syncTeacherQrRound,
  generateDailyQrCode,
  buildStudentPortalUrl
} from '../lib/appSettings';
import { useResolvedQrOrigin } from '../lib/useResolvedQrOrigin';
import QrShareStatusBanner from './QrShareStatusBanner';
import QrScanPreviewCard from './QrScanPreviewCard';

interface AttendanceViewProps {
  students: Student[];
  updateAttendance: (studentId: string, date: string, status: AttendanceStatus) => void;
  markRoomAllPresent?: (date: string, studentIds: string[]) => void;
  selectedDate: string;
  setSelectedDate: (date: string) => void;
  onNavigate: (tab: string, itemDetailId?: string) => void;
  language?: Language;
  globalSearchTerm?: string;
  setGlobalSearchTerm?: (val: string) => void;
  saveAllChanges?: (silent?: boolean) => void;
  onOpenStudentPortal?: (params: {
    tab?: 'tasks' | 'checkin';
    date?: string;
    className?: string;
    qrCode?: string;
  }) => void;
}

function getWeekDatesForDate(dateStr: string) {
  const parts = dateStr.split('-');
  let dateObj = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
  if (isNaN(dateObj.getTime())) {
    dateObj = new Date();
  }
  const day = dateObj.getDay(); // 0 is Sun, 1 is Mon, etc.
  
  // Calculate difference to get Monday (day = 1)
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(dateObj);
  monday.setDate(dateObj.getDate() + diffToMonday);
  
  const dates = [];
  const daysTh = ['จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.'];
  const labels = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
  const shortLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
  const monthNamesEn = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthNamesTh = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  
  for (let i = 0; i < 5; i++) {
    const current = new Date(monday);
    current.setDate(monday.getDate() + i);
    const yyyy = current.getFullYear();
    const mm = String(current.getMonth() + 1).padStart(2, '0');
    const dd = String(current.getDate()).padStart(2, '0');
    const dateFormatted = `${yyyy}-${mm}-${dd}`;
    
    dates.push({
      date: dateFormatted,
      label: labels[i],
      short: `${shortLabels[i]} (${monthNamesEn[current.getMonth()]} ${current.getDate()})`,
      thShort: `${daysTh[i]} (${current.getDate()} ${monthNamesTh[current.getMonth()]})`
    });
  }
  return dates;
}


export default function AttendanceView({
  students,
  updateAttendance,
  markRoomAllPresent,
  selectedDate,
  setSelectedDate,
  onNavigate,
  language = 'th',
  globalSearchTerm,
  setGlobalSearchTerm,
  saveAllChanges,
  onOpenStudentPortal
}: AttendanceViewProps) {
  const t = translations[language];

  const WEEK_DATES = React.useMemo(() => {
    return getWeekDatesForDate(selectedDate);
  }, [selectedDate]);

  const realTodayStr = React.useMemo(() => {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }, []);
  
  const [showQRModal, setShowQRModal] = useState(false);
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [bulkPresentDone, setBulkPresentDone] = useState(false);
  const [qrSalt, setQrSalt] = useState(0);
  const [dailyQrRound, setDailyQrRound] = useState<DailyQrRound>(() => loadDailyQrRound(selectedDate));
  const {
    resolvedBaseOrigin,
    urlStatus,
    checkingStatus,
    recheckStatus,
    customPublicUrl,
    savePublicUrl,
    isExternallyScannable
  } = useResolvedQrOrigin();

  React.useEffect(() => {
    let active = true;
    const localRound = loadDailyQrRound(selectedDate);
    setDailyQrRound(localRound);

    syncTeacherQrRound(selectedDate).then((syncedRound) => {
      if (active && syncedRound?.code) {
        setDailyQrRound(syncedRound);
      }
    });

    const handleUpdated = (e: Event) => {
      const detail = (e as CustomEvent<DailyQrRound>).detail;
      if (detail && detail.date === selectedDate) {
        setDailyQrRound(detail);
      }
    };
    window.addEventListener('scoreup-qr-round-updated', handleUpdated);
    return () => {
      active = false;
      window.removeEventListener('scoreup-qr-round-updated', handleUpdated);
    };
  }, [selectedDate]);
  
  const [searchQuery, setSearchQuery] = React.useState('');
  const [selectedClassroom, setSelectedClassroom] = useState<string>('all');
  const [activeCheckingStudentId, setActiveCheckingStudentId] = useState<string | null>(null);

  // Semester filter for per-student attendance summary (Term 1: May–Oct, Term 2: Nov–Apr)
  const getSemesterForDate = (dateStr: string): 'term1' | 'term2' => {
    const parts = dateStr.split('-');
    const month = parseInt(parts[1] || '6', 10);
    return month >= 5 && month <= 10 ? 'term1' : 'term2';
  };
  const [selectedSemester, setSelectedSemester] = useState<'term1' | 'term2' | 'all'>(() =>
    getSemesterForDate(selectedDate)
  );
  
  React.useEffect(() => {
    if (globalSearchTerm !== undefined) {
      setSearchQuery(globalSearchTerm);
    }
  }, [globalSearchTerm]);

  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    if (setGlobalSearchTerm) {
      setGlobalSearchTerm(val);
    }
  };

  const [statusFilter, setStatusFilter] = useState<'all' | AttendanceStatus | 'at-risk'>('all');
  const [attendanceThreshold, setAttendanceThreshold] = useState<number>(80);

  const getCumulativeAttendanceRate = (student: Student) => {
    const dates = Object.keys(student.attendance);
    if (dates.length === 0) return 100;
    const presentKeys = dates.filter(d => ['present', 'late', 'excused'].includes(student.attendance[d]));
    return Math.round((presentKeys.length / dates.length) * 100);
  };

  // Calculate stats for the currently selected active date and sort by rollNo
  const filteredStudents = React.useMemo(() => {
    return students.filter(s => {
      // 1. Classroom filter
      if (selectedClassroom !== 'all' && s.className !== selectedClassroom) return false;

      // 2. Search query filter
      const matchesSearch = s.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                            (s.studentId && s.studentId.toLowerCase().includes(searchQuery.toLowerCase()));
      if (!matchesSearch) return false;
      
      // 3. Status filter
      if (statusFilter === 'all') return true;
      if (statusFilter === 'at-risk') {
        const rate = getCumulativeAttendanceRate(s);
        return rate <= attendanceThreshold + 5;
      }
      const sStatus = s.attendance[selectedDate] === undefined ? 'present' : s.attendance[selectedDate];
      return sStatus === statusFilter;
    }).sort((a, b) => {
      const valA = a.rollNo !== undefined && a.rollNo !== null ? (typeof a.rollNo === 'number' ? a.rollNo : parseInt(a.rollNo.toString()) || 999) : 999;
      const valB = b.rollNo !== undefined && b.rollNo !== null ? (typeof b.rollNo === 'number' ? b.rollNo : parseInt(b.rollNo.toString()) || 999) : 999;
      return valA - valB;
    });
  }, [students, selectedClassroom, searchQuery, statusFilter, selectedDate, attendanceThreshold]);

  // Voice Roll-call (เช็คชื่อด้วยเสียง) States
  const [voiceMode, setVoiceMode] = useState<'sequential' | 'continuous'>('sequential');
  const [seqIndex, setSeqIndex] = useState(0);
  const [isListening, setIsListening] = useState(false);
  const [isTtsEnabled, setIsTtsEnabled] = useState(true);
  const [voiceLogs, setVoiceLogs] = useState<{ id: string; text: string; success: boolean; time: string }[]>([]);
  const [lastSpeechInput, setLastSpeechInput] = useState('');

  const recognitionRef = React.useRef<any>(null);
  const isListeningRef = React.useRef(false);

  React.useEffect(() => {
    isListeningRef.current = isListening;
  }, [isListening]);

  const stateRef = React.useRef({
    seqIndex,
    filteredStudents,
    selectedDate,
    voiceMode,
    attendanceThreshold
  });

  React.useEffect(() => {
    stateRef.current = {
      seqIndex,
      filteredStudents,
      selectedDate,
      voiceMode,
      attendanceThreshold
    };
  }, [seqIndex, filteredStudents, selectedDate, voiceMode, attendanceThreshold]);

  // Group Scan Attendance (สแกนเช็คชื่อแบบกลุ่ม) States
  const [isGroupScanModalOpen, setIsGroupScanModalOpen] = useState(false);
  const [scannedSessionList, setScannedSessionList] = useState<{ id: string; student: Student; status: AttendanceStatus; scannedAt: string }[]>([]);
  const [scanStatus, setScanStatus] = useState<AttendanceStatus>('present');
  const [scanInput, setScanInput] = useState('');
  const [scanSuccessAlert, setScanSuccessAlert] = useState<{ name: string; status: AttendanceStatus; rollNo: number | string } | null>(null);
  const [scanErrorAlert, setScanErrorAlert] = useState<string | null>(null);

  const handleScan = (inputVal: string) => {
    let cleanInput = inputVal.trim();
    if (!cleanInput) return;

    // If a ScoreUp URL or query string was scanned/pasted, try extracting studentId or code param
    if (/^https?:\/\//i.test(cleanInput) || cleanInput.includes('studentId=') || cleanInput.includes('id=')) {
      try {
        const parsed = new URL(cleanInput.startsWith('http') ? cleanInput : `https://local.test/?${cleanInput}`);
        const extractedId = parsed.searchParams.get('studentId') || parsed.searchParams.get('id');
        if (extractedId) cleanInput = extractedId.trim();
      } catch {}
    }

    // Find student in roster (prefer current classroom filter, otherwise any student)
    let matchedStudent = students.find(s => {
      const matchId = s.studentId && s.studentId.toLowerCase() === cleanInput.toLowerCase();
      return matchId;
    });

    if (!matchedStudent) {
      // Try to match roll number within current selected classroom
      const rollNum = parseInt(cleanInput, 10);
      if (!isNaN(rollNum)) {
        matchedStudent = students.find(s => {
          const isSameClass = selectedClassroom === 'all' || s.className === selectedClassroom;
          return isSameClass && Number(s.rollNo) === rollNum;
        });
      }
    }

    if (!matchedStudent) {
      // Try partial match on name
      matchedStudent = students.find(s => {
        const isSameClass = selectedClassroom === 'all' || s.className === selectedClassroom;
        return isSameClass && s.name.toLowerCase().includes(cleanInput.toLowerCase());
      });
    }

    if (matchedStudent) {
      // Update attendance in the global state
      updateAttendance(matchedStudent.id, selectedDate, scanStatus);
      playSound('success');

      // Add to session list (avoid duplicates, but move to top/end)
      const existingIdx = scannedSessionList.findIndex(item => item.student.id === matchedStudent!.id);
      const now = new Date();
      const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
      
      const newRecord = {
        id: Math.random().toString(),
        student: matchedStudent,
        status: scanStatus,
        scannedAt: timeStr
      };

      if (existingIdx !== -1) {
        // Update existing record's status and move to top
        const updatedList = [...scannedSessionList];
        updatedList.splice(existingIdx, 1);
        setScannedSessionList([newRecord, ...updatedList]);
      } else {
        setScannedSessionList(prev => [newRecord, ...prev]);
      }

      setScanSuccessAlert({
        name: matchedStudent.name,
        status: scanStatus,
        rollNo: matchedStudent.rollNo || '-'
      });
      setScanErrorAlert(null);
      setScanInput('');

      // Auto-save changes immediately
      if (saveAllChanges) {
        saveAllChanges(true);
      }

      // Auto clear success alert after 2 seconds
      setTimeout(() => {
        setScanSuccessAlert(null);
      }, 2000);
    } else {
      playSound('error');
      setScanErrorAlert(language === 'th' ? `ไม่พบรหัสนักเรียน/เลขที่ "${cleanInput}"` : `Student ID/Roll No "${cleanInput}" not found`);
      setScanSuccessAlert(null);
      
      // Auto clear error after 2.5 seconds
      setTimeout(() => {
        setScanErrorAlert(null);
      }, 2500);
    }
  };

  const handleSimulatedCameraScan = () => {
    // Pick a student from roster that hasn't been scanned in this session or any random student
    const activeRoster = students.filter(s => selectedClassroom === 'all' || s.className === selectedClassroom);
    if (activeRoster.length === 0) return;

    const unscanned = activeRoster.filter(s => !scannedSessionList.some(item => item.student.id === s.id));
    const pool = unscanned.length > 0 ? unscanned : activeRoster;
    const randomStudent = pool[Math.floor(Math.random() * pool.length)];

    if (randomStudent) {
      handleScan(randomStudent.studentId || randomStudent.rollNo?.toString() || randomStudent.name);
    }
  };

  React.useEffect(() => {
    // Cleanup synthesis and recognition on unmount
    return () => {
      try {
        if (window.speechSynthesis) {
          window.speechSynthesis.cancel();
        }
        if (recognitionRef.current) {
          recognitionRef.current.stop();
        }
      } catch (e) {
        console.error(e);
      }
    };
  }, []);

  const playSound = (type: 'success' | 'warn' | 'error' | 'complete') => {
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      if (type === 'success') {
        osc.frequency.setValueAtTime(800, ctx.currentTime);
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.12);
        osc.start();
        osc.stop(ctx.currentTime + 0.12);
      } else if (type === 'warn') {
        osc.frequency.setValueAtTime(520, ctx.currentTime);
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.15);
        osc.start();
        osc.stop(ctx.currentTime + 0.15);
      } else if (type === 'error') {
        osc.frequency.setValueAtTime(280, ctx.currentTime);
        gain.gain.setValueAtTime(0.12, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.22);
        osc.start();
        osc.stop(ctx.currentTime + 0.22);
      } else if (type === 'complete') {
        osc.frequency.setValueAtTime(523.25, ctx.currentTime); // C5
        osc.start();
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        gain.gain.setValueAtTime(0.08, ctx.currentTime + 0.10);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);
        
        const osc2 = ctx.createOscillator();
        const gain2 = ctx.createGain();
        osc2.connect(gain2);
        gain2.connect(ctx.destination);
        osc2.frequency.setValueAtTime(659.25, ctx.currentTime + 0.08); // E5
        gain2.gain.setValueAtTime(0, ctx.currentTime);
        gain2.gain.setValueAtTime(0.08, ctx.currentTime + 0.08);
        gain2.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);
        osc2.start();
        osc2.stop(ctx.currentTime + 0.25);

        osc.stop(ctx.currentTime + 0.25);
      }
    } catch (e) {
      console.error("Audio error", e);
    }
  };

  const speakStudentName = (student: Student) => {
    if (!isTtsEnabled) return;
    try {
      const synth = window.speechSynthesis;
      if (!synth) return;
      synth.cancel();
      const text = language === 'th' 
        ? `เลขที่ ${student.rollNo || ''} ${student.name}` 
        : `Number ${student.rollNo || ''}, ${student.name}`;
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = language === 'th' ? 'th-TH' : 'en-US';
      utterance.rate = 1.05;
      synth.speak(utterance);
    } catch (e) {
      console.error(e);
    }
  };

  const moveToIndex = (newIndex: number) => {
    const list = stateRef.current.filteredStudents;
    if (newIndex >= 0 && newIndex < list.length) {
      setSeqIndex(newIndex);
      setTimeout(() => {
        const student = list[newIndex];
        if (student) {
          speakStudentName(student);
        }
      }, 350);
    } else if (newIndex >= list.length && list.length > 0) {
      playSound('complete');
      addVoiceLog(language === 'th' ? '🎉 เช็คชื่อด้วยเสียงเสร็จสิ้นครบทุกคนแล้ว!' : '🎉 Voice Roll-Call completed for all students!', true);
      stopListening();
    }
  };

  const addVoiceLog = (text: string, success: boolean) => {
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    setVoiceLogs(prev => [{ id: Math.random().toString(), text, success, time: timeStr }, ...prev.slice(0, 49)]);
  };

  const thaiNumbersMap: { [key: string]: number } = {
    'หนึ่ง': 1, 'สอง': 2, 'สาม': 3, 'สี่': 4, 'ห้า': 5, 'หก': 6, 'เจ็ด': 7, 'แปด': 8, 'เก้า': 9, 'สิบ': 10,
    'สิบเอ็ด': 11, 'สิบสอง': 12, 'สิบสาม': 13, 'สิบสี่': 14, 'สิบห้า': 15, 'สิบหก': 16, 'สิบเจ็ด': 17, 'สิบแปด': 18, 'สิบเก้า': 19,
    'ยี่สิบ': 20, 'ยี่สิบเอ็ด': 21, 'ยี่สิบสอง': 22, 'ยี่สิบสาม': 23, 'ยี่สิบสี่': 24, 'ยี่สิบห้า': 25, 'ยี่สิบหก': 26, 'ยี่สิบเจ็ด': 27, 'ยี่สิบแปด': 28, 'ยี่สิบเก้า': 29,
    'สามสิบ': 30, 'สามสิบเอ็ด': 31, 'สามสิบสอง': 32, 'สามสิบสาม': 33, 'สามสิบสี่': 34, 'สามสิบห้า': 35, 'สามสิบหก': 36, 'สามสิบเจ็ด': 37, 'สามสิบแปด': 38, 'สามสิบเก้า': 39,
    'สี่สิบ': 40
  };

  const extractRollNo = (text: string): number | null => {
    const cleanText = text.replace(/\s+/g, '');
    const match = cleanText.match(/(?:เลขที่|ที่|เลข|number|no|roll)\s*(\d+)/i) || text.match(/(\d+)/);
    if (match) return parseInt(match[1]);
    
    for (const [word, val] of Object.entries(thaiNumbersMap)) {
      if (cleanText.includes(`เลขที่${word}`) || cleanText.includes(`ที่${word}`) || cleanText.includes(word)) {
        return val;
      }
    }
    return null;
  };

  const stopListening = () => {
    setIsListening(false);
    isListeningRef.current = false;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (e) {
        console.error(e);
      }
    }
  };

  const startListening = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert(language === 'th' ? 'เบราว์เซอร์ของคุณไม่สนับสนุนระบบเช็คชื่อด้วยเสียง กรุณาใช้ Google Chrome, Microsoft Edge หรือ Safari' : 'Your browser does not support Speech Recognition. Please use Chrome, Edge, or Safari.');
      return;
    }

    try {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }

      const rec = new SpeechRecognition();
      rec.lang = language === 'th' ? 'th-TH' : 'en-US';
      rec.continuous = true;
      rec.interimResults = false;
      rec.maxAlternatives = 1;

      rec.onstart = () => {
        setIsListening(true);
        addVoiceLog(language === 'th' ? '🎙️ เริ่มฟังเสียงพูดแล้ว...' : '🎙️ Started listening...', true);
        if (stateRef.current.voiceMode === 'sequential') {
          const firstStud = stateRef.current.filteredStudents[stateRef.current.seqIndex];
          if (firstStud) {
            speakStudentName(firstStud);
          }
        }
      };

      rec.onerror = (e: any) => {
        console.error("Speech Recognition error:", e);
        if (e.error === 'not-allowed') {
          alert(language === 'th' ? 'กรุณาเปิดสิทธิ์เข้าถึงไมโครโฟนบนเบราว์เซอร์ของท่าน' : 'Please allow microphone access.');
          setIsListening(false);
        }
      };

      rec.onend = () => {
        if (isListeningRef.current) {
          try {
            recognitionRef.current.start();
          } catch (err) {
            console.error("Restart error", err);
          }
        }
      };

      rec.onresult = (event: any) => {
        const lastResultIndex = event.results.length - 1;
        const transcript = event.results[lastResultIndex][0].transcript.trim().toLowerCase();
        setLastSpeechInput(transcript);

        const currentStudentsList = stateRef.current.filteredStudents;
        const currentMode = stateRef.current.voiceMode;

        if (currentMode === 'sequential') {
          const currentIdx = stateRef.current.seqIndex;
          const student = currentStudentsList[currentIdx];
          if (!student) return;

          const isPresent = ['มา', 'มาครับ', 'มาค่ะ', 'ครับ', 'ค่ะ', 'มาเรียน', 'อยู่ครับ', 'อยู่ค่ะ', 'อยู่', 'มาแล้ว', 'present', 'here', 'yes'].some(w => transcript.includes(w));
          const isLate = ['สาย', 'มาสาย', 'สายครับ', 'สายค่ะ', 'late', 'tardy'].some(w => transcript.includes(w));
          const isAbsent = ['ขาด', 'ไม่มา', 'ขาดเรียน', 'ขาดครับ', 'ขาดค่ะ', 'ไม่มาครับ', 'ไม่มาค่ะ', 'absent', 'missing', 'not here', 'no'].some(w => transcript.includes(w));
          const isExcused = ['ลา', 'ลาครับ', 'ลาค่ะ', 'ป่วย', 'ลากิจ', 'ลาป่วย', 'excused', 'sick', 'leave'].some(w => transcript.includes(w));
          const isSkip = ['ข้าม', 'ข้ามไป', 'ข้ามก่อน', 'skip', 'next'].some(w => transcript.includes(w));
          const isBack = ['ย้อน', 'ย้อนกลับ', 'ย้อนไป', 'ก่อนหน้า', 'back', 'previous', 'prev'].some(w => transcript.includes(w));
          const isStop = ['หยุด', 'ยกเลิก', 'พอแล้ว', 'ปิด', 'stop', 'cancel', 'close'].some(w => transcript.includes(w));

          if (isStop) {
            stopListening();
            playSound('warn');
            addVoiceLog(language === 'th' ? '🔴 สั่งหยุดระบบเช็คชื่อด้วยเสียง' : '🔴 Stopped voice roll-call', true);
            return;
          }

          if (isBack) {
            if (currentIdx > 0) {
              playSound('warn');
              addVoiceLog(language === 'th' ? '⬅️ ย้อนกลับไปคนก่อนหน้า' : '⬅️ Moved back to previous student', true);
              moveToIndex(currentIdx - 1);
            }
            return;
          }

          if (isSkip) {
            playSound('warn');
            addVoiceLog(language === 'th' ? `⏭️ ข้ามเลขที่ ${student.rollNo} ${student.name}` : `⏭️ Skipped No. ${student.rollNo} ${student.name}`, true);
            moveToIndex(currentIdx + 1);
            return;
          }

          if (isPresent) {
            updateAttendance(student.id, selectedDate, 'present');
            playSound('success');
            addVoiceLog(language === 'th' ? `🟢 เลขที่ ${student.rollNo} ${student.name} -> มาเรียน` : `🟢 No. ${student.rollNo} ${student.name} -> Present`, true);
            moveToIndex(currentIdx + 1);
          } else if (isLate) {
            updateAttendance(student.id, selectedDate, 'late');
            playSound('warn');
            addVoiceLog(language === 'th' ? `🟡 เลขที่ ${student.rollNo} ${student.name} -> สาย` : `🟡 No. ${student.rollNo} ${student.name} -> Late`, true);
            moveToIndex(currentIdx + 1);
          } else if (isAbsent) {
            updateAttendance(student.id, selectedDate, 'absent');
            playSound('error');
            addVoiceLog(language === 'th' ? `🔴 เลขที่ ${student.rollNo} ${student.name} -> ขาดเรียน` : `🔴 No. ${student.rollNo} ${student.name} -> Absent`, true);
            moveToIndex(currentIdx + 1);
          } else if (isExcused) {
            updateAttendance(student.id, selectedDate, 'excused');
            playSound('warn');
            addVoiceLog(language === 'th' ? `🔵 เลขที่ ${student.rollNo} ${student.name} -> ลา` : `🔵 No. ${student.rollNo} ${student.name} -> Excused`, true);
            moveToIndex(currentIdx + 1);
          } else {
            addVoiceLog(language === 'th' ? `❓ ไม่เข้าใจคำสั่ง: "${transcript}" (ลองพูด: มาเรียน/ขาด/สาย/ลา)` : `❓ Unknown command: "${transcript}"`, false);
          }

        } else {
          // Continuous Speech Mode
          let student = null;
          const extractedRoll = extractRollNo(transcript);
          if (extractedRoll !== null) {
            student = currentStudentsList.find(s => s.rollNo === extractedRoll);
          }

          if (!student) {
            student = currentStudentsList.find(s => {
              const cleanName = s.name.replace(/\s+/g, '').toLowerCase();
              const cleanText = transcript.replace(/\s+/g, '').toLowerCase();
              return cleanText.includes(cleanName) || cleanName.includes(cleanText);
            });
          }

          if (student) {
            const isPresent = ['มา', 'มาครับ', 'มาค่ะ', 'ครับ', 'ค่ะ', 'มาเรียน', 'อยู่ครับ', 'อยู่ค่ะ', 'อยู่', 'มาแล้ว', 'present', 'here', 'yes'].some(w => transcript.includes(w));
            const isLate = ['สาย', 'มาสาย', 'สายครับ', 'สายค่ะ', 'late', 'tardy'].some(w => transcript.includes(w));
            const isAbsent = ['ขาด', 'ไม่มา', 'ขาดเรียน', 'ขาดครับ', 'ขาดค่ะ', 'ไม่มาครับ', 'ไม่มาค่ะ', 'absent', 'missing', 'not here', 'no'].some(w => transcript.includes(w));
            const isExcused = ['ลา', 'ลาครับ', 'ลาค่ะ', 'ป่วย', 'ลากิจ', 'ลาป่วย', 'excused', 'sick', 'leave'].some(w => transcript.includes(w));

            if (isPresent) {
              updateAttendance(student.id, selectedDate, 'present');
              playSound('success');
              addVoiceLog(language === 'th' ? `🟢 เลขที่ ${student.rollNo} ${student.name} -> มาเรียน` : `🟢 No. ${student.rollNo} ${student.name} -> Present`, true);
            } else if (isLate) {
              updateAttendance(student.id, selectedDate, 'late');
              playSound('warn');
              addVoiceLog(language === 'th' ? `🟡 เลขที่ ${student.rollNo} ${student.name} -> สาย` : `🟡 No. ${student.rollNo} ${student.name} -> Late`, true);
            } else if (isAbsent) {
              updateAttendance(student.id, selectedDate, 'absent');
              playSound('error');
              addVoiceLog(language === 'th' ? `🔴 เลขที่ ${student.rollNo} ${student.name} -> ขาดเรียน` : `🔴 No. ${student.rollNo} ${student.name} -> Absent`, true);
            } else if (isExcused) {
              updateAttendance(student.id, selectedDate, 'excused');
              playSound('warn');
              addVoiceLog(language === 'th' ? `🔵 เลขที่ ${student.rollNo} ${student.name} -> ลา` : `🔵 No. ${student.rollNo} ${student.name} -> Excused`, true);
            } else {
              addVoiceLog(language === 'th' ? `❓ พบ "${student.name}" แต่ไม่ระบุสถานะ (เช่นพูด: "เลขที่ ${student.rollNo} ขาดเรียน")` : `❓ Found "${student.name}" but unknown status`, false);
            }
          } else {
            addVoiceLog(language === 'th' ? `🎙️ ได้ยินเสียง: "${transcript}" (ไม่พบเลขที่หรือชื่อนักเรียน)` : `🎙️ Heard: "${transcript}" (no match)`, false);
          }
        }
      };

      recognitionRef.current = rec;
      rec.start();
    } catch (e) {
      console.error(e);
    }
  };

  const getStatusText = (status: AttendanceStatus) => {
    if (language === 'th') {
      if (status === 'present') return 'มาเรียน';
      if (status === 'late') return 'สาย';
      if (status === 'absent') return 'ขาดเรียน';
      if (status === 'excused') return 'ลา';
    } else {
      if (status === 'present') return 'Present';
      if (status === 'late') return 'Late';
      if (status === 'absent') return 'Absent';
      if (status === 'excused') return 'Excused';
    }
    return '';
  };

  const handleDownloadSpreadsheet = () => {
    // UTF-8 BOM
    let csvContent = "\uFEFF";
    
    // Header labels
    const headers = language === 'th' ? [
      'เลขที่',
      'รหัสประจำตัว',
      'ชื่อ-นามสกุล',
      'ห้องเรียน',
      'วันจันทร์ (01 มิ.ย.)',
      'วันอังคาร (02 มิ.ย.)',
      'วันพุธ (03 มิ.ย.)',
      'วันพฤหัสบดี (04 มิ.ย.)',
      'วันศุกร์ (05 มิ.ย.)',
      'มาเรียน (วัน)',
      'สาย (วัน)',
      'ขาดเรียน (วัน)',
      'ลา (วัน)',
      'เปอร์เซ็นต์สะสม (%)'
    ] : [
      'Roll No',
      'Student ID',
      'Name',
      'Class',
      'Mon (Jun 1)',
      'Tue (Jun 2)',
      'Wed (Jun 3)',
      'Thu (Jun 4)',
      'Fri (Jun 5)',
      'Present (Days)',
      'Late (Days)',
      'Absent (Days)',
      'Excused (Days)',
      'Attendance Rate (%)'
    ];
    
    csvContent += headers.join(",") + "\n";
    
    filteredStudents.forEach(student => {
      const records = WEEK_DATES.map(wd => student.attendance[wd.date] === undefined ? 'present' : student.attendance[wd.date]);
      const presentCount = records.filter(r => r === 'present').length;
      const lateCount = records.filter(r => r === 'late').length;
      const absentCount = records.filter(r => r === 'absent').length;
      const excusedCount = records.filter(r => r === 'excused').length;
      const totalAttended = presentCount + lateCount;
      const checkedDaysCount = records.length;
      const rate = checkedDaysCount > 0 ? Math.round((totalAttended / checkedDaysCount) * 100) : 100;
      
      const monStatus = getStatusText(student.attendance['2026-06-01'] === undefined ? 'present' : student.attendance['2026-06-01']);
      const tueStatus = getStatusText(student.attendance['2026-06-02'] === undefined ? 'present' : student.attendance['2026-06-02']);
      const wedStatus = getStatusText(student.attendance['2026-06-03'] === undefined ? 'present' : student.attendance['2026-06-03']);
      const thuStatus = getStatusText(student.attendance['2026-06-04'] === undefined ? 'present' : student.attendance['2026-06-04']);
      const friStatus = getStatusText(student.attendance['2026-06-05'] === undefined ? 'present' : student.attendance['2026-06-05']);
      
      const row = [
        student.rollNo ?? '',
        `"${student.studentId || ''}"`,
        `"${student.name}"`,
        `"${student.className || ''}"`,
        `"${monStatus}"`,
        `"${tueStatus}"`,
        `"${wedStatus}"`,
        `"${thuStatus}"`,
        `"${friStatus}"`,
        presentCount,
        lateCount,
        absentCount,
        excusedCount,
        `${rate}%`
      ];
      
      csvContent += row.join(",") + "\n";
    });
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const formattedDate = selectedDate || "weekly";
    const classNameSuffix = selectedClassroom === 'all' ? 'AllClasses' : selectedClassroom;
    link.setAttribute("href", url);
    link.setAttribute("download", `attendance_report_${classNameSuffix}_${formattedDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Load classrooms dynamically
  const availableClasses = Array.from(new Set(students.map(s => s.className).filter(Boolean))) as string[];

  // Toggle dynamic status for selected active date. Default unmarked is undefined.
  const toggleStatus = (studentId: string, statusType: 'absent' | 'late' | 'excused') => {
    const currentStatus = (students.find(s => s.id === studentId)?.attendance[selectedDate] === undefined)
      ? 'present'
      : students.find(s => s.id === studentId)?.attendance[selectedDate];
    if (currentStatus === statusType) {
      updateAttendance(studentId, selectedDate, 'present');
    } else {
      updateAttendance(studentId, selectedDate, statusType);
    }
  };
  


  // Calculate statistics only for students matching the classroom filter, sorted by rollNo
  const classroomRoster = React.useMemo(() => {
    return (selectedClassroom === 'all' 
      ? students 
      : students.filter(s => s.className === selectedClassroom)
    ).sort((a, b) => {
      const valA = a.rollNo !== undefined && a.rollNo !== null ? (typeof a.rollNo === 'number' ? a.rollNo : parseInt(a.rollNo.toString()) || 999) : 999;
      const valB = b.rollNo !== undefined && b.rollNo !== null ? (typeof b.rollNo === 'number' ? b.rollNo : parseInt(b.rollNo.toString()) || 999) : 999;
      return valA - valB;
    });
  }, [students, selectedClassroom]);

  const atRiskCount = React.useMemo(() => {
    return classroomRoster.filter(s => {
      const rate = getCumulativeAttendanceRate(s);
      return rate <= attendanceThreshold + 5;
    }).length;
  }, [classroomRoster, attendanceThreshold]);

  // Calculate Class Weekly Attendance Summary Statistics (สรุปสถิติรายสัปดาห์)
  const weeklyClassStats = React.useMemo(() => {
    let countPresentSessions = 0;
    let countLateSessions = 0;
    let countExcusedSessions = 0;
    let countAbsentSessions = 0;
    let totalSessions = 0;
    let totalPresentSessions = 0;

    // Get the list of dates in WEEK_DATES that have at least one explicit checked record in the database
    const checkedDatesOfThisWeek = WEEK_DATES.filter(wd => {
      return students.some(s => s.attendance[wd.date] !== undefined);
    });

    // If no dates have been checked at all yet, fall back to we count the currently selectedDate (since it is auto-visited/loaded)
    const activeDates = checkedDatesOfThisWeek.length > 0 
      ? checkedDatesOfThisWeek 
      : WEEK_DATES.filter(wd => wd.date === selectedDate);

    classroomRoster.forEach(s => {
      activeDates.forEach(wd => {
        const status = s.attendance[wd.date] === undefined ? 'present' : s.attendance[wd.date];
        totalSessions++;
        if (status === 'present') {
          totalPresentSessions++;
          countPresentSessions++;
        } else if (status === 'late') {
          totalPresentSessions++;
          countLateSessions++;
        } else if (status === 'excused') {
          totalPresentSessions++;
          countExcusedSessions++;
        } else if (status === 'absent') {
          countAbsentSessions++;
        }
      });
    });

    const rate = totalSessions > 0 
      ? Math.round((totalPresentSessions / totalSessions) * 100)
      : 100;

    return {
      present: countPresentSessions,
      late: countLateSessions,
      excused: countExcusedSessions,
      absent: countAbsentSessions,
      rate,
      totalSessions
    };
  }, [classroomRoster, WEEK_DATES, students, selectedDate]);

  const dailyRecords = classroomRoster.map(s => s.attendance[selectedDate] === undefined ? 'present' : s.attendance[selectedDate]);
  const countPresent = dailyRecords.filter(r => r === 'present').length;
  const countLate = dailyRecords.filter(r => r === 'late').length;
  const countExcused = dailyRecords.filter(r => r === 'excused').length;
  const countAbsent = dailyRecords.filter(r => r === 'absent').length;
  const countUnchecked = dailyRecords.filter(r => r === undefined).length;

  // Cycle through statuses for non-active dates clicking
  const handleCellClick = (studentId: string, date: string, currentStatus: AttendanceStatus) => {
    const sequence: AttendanceStatus[] = ['present', 'late', 'absent', 'excused'];
    const nextIdx = (sequence.indexOf(currentStatus) + 1) % sequence.length;
    updateAttendance(studentId, date, sequence[nextIdx]);
  };

  // Bulk set attendance for selectedDate (filtered scope)
  const handleBulkSet = (status: AttendanceStatus) => {
    if (status === 'present' && markRoomAllPresent) {
      markRoomAllPresent(selectedDate, classroomRoster.map((s) => s.id));
    } else {
      classroomRoster.forEach(s => {
        updateAttendance(s.id, selectedDate, status);
      });
    }
    if (status === 'present') {
      setBulkPresentDone(true);
      setTimeout(() => setBulkPresentDone(false), 2200);
    }
  };

  // Toggle Daily Rotating QR Check-in Round (closing immediately expires the code)
  const handleToggleQrRound = () => {
    const nextRound: DailyQrRound = dailyQrRound.isOpen
      ? { ...dailyQrRound, isOpen: false, closedAt: new Date().toISOString() }
      : { ...dailyQrRound, isOpen: true, openedAt: new Date().toISOString(), closedAt: undefined };
    setDailyQrRound(nextRound);
    saveDailyQrRound(nextRound, true);
  };

  // Regenerate a fresh daily check-in code for selectedDate
  const handleRegenerateQrCode = () => {
    const nextSalt = qrSalt + 1;
    setQrSalt(nextSalt);
    const nextRound: DailyQrRound = {
      date: selectedDate,
      code: generateDailyQrCode(selectedDate, nextSalt),
      isOpen: true,
      openedAt: new Date().toISOString()
    };
    setDailyQrRound(nextRound);
    saveDailyQrRound(nextRound, true);
  };

  // URL to render in QR Code for student self-check-in
  const qrUrl = typeof window !== 'undefined'
    ? buildStudentPortalUrl({
        tab: 'checkin',
        date: selectedDate,
        className: selectedClassroom,
        qrCode: dailyQrRound.code,
        baseUrlOverride: resolvedBaseOrigin
      })
    : '';

  const localTestQrUrl = typeof window !== 'undefined'
    ? buildStudentPortalUrl({
        tab: 'checkin',
        date: selectedDate,
        className: selectedClassroom,
        qrCode: dailyQrRound.code,
        baseUrlOverride: window.location.origin
      })
    : '';

  const handleSimulateScan = () => {
    saveDailyQrRound(dailyQrRound, true);
    setShowQRModal(false);
    if (onOpenStudentPortal) {
      onOpenStudentPortal({
        tab: 'checkin',
        date: selectedDate,
        className: selectedClassroom,
        qrCode: dailyQrRound.code
      });
      return;
    }
    if (localTestQrUrl) {
      window.history.pushState({}, '', localTestQrUrl);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  return (
    <div className="space-y-5" id="attendance-view-root">
      
      {/* Balanced 2-Column Top Bento Row: Daily Roll-Call Actions + Daily Rotating QR Check-In Round */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch" id="attendance-main-header">
        {/* Left Bento Card: Daily Attendance Controls & One-Tap Set Room Present */}
        <div className="lg:col-span-7 h-full bg-white rounded-[28px] p-5 sm:p-6 border border-[#E5DDF7] flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="text-lg sm:text-xl font-semibold text-[#3B2F63] tracking-tight flex items-center gap-2">
                <span className="w-10 h-10 rounded-full bg-[#F1EDFC] text-[#3B2F63] flex items-center justify-center shrink-0">
                  <UserCheck size={18} />
                </span>
                <span>{t.attendanceSession}</span>
              </h1>
              <div className="flex items-center gap-2">
                {countUnchecked > 0 && (
                  <span className="text-[11px] font-medium text-[#7D5314] bg-[#FFF0D4] px-3 py-1 rounded-full">
                    {language === 'th' ? `ยังไม่เช็ค ${countUnchecked}` : `${countUnchecked} unchecked`}
                  </span>
                )}
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => {
                    if (e.target.value) setSelectedDate(e.target.value);
                  }}
                  className="min-h-[44px] px-3.5 py-1.5 bg-[#F6F3FD] text-xs font-medium rounded-full border border-[#E5DDF7] text-[#3B2F63] focus:outline-none cursor-pointer"
                  id="attendance-custom-datepicker"
                  title={language === 'th' ? 'เลือกวันที่เช็คชื่อ' : 'Select date'}
                />
              </div>
            </div>
            <p className="text-xs text-[#7A6FA0] leading-relaxed">
              {language === 'th'
                ? 'เช็กชื่อรายคนได้ทั้ง มา / ขาด / สาย / ลา หรือตั้งทั้งห้องเป็นมาเรียนในปุ่มเดียว'
                : 'Mark Present, Absent, Late, or Excused per student, or mark the entire room present at once.'}
            </p>
          </div>

          {/* Selected Date 4-Tile Status Strip */}
          <div className="grid grid-cols-4 gap-2.5 items-stretch">
            <div className="h-full bg-[#C9F0DE] rounded-[18px] p-3 text-center flex flex-col justify-center">
              <span className="text-lg sm:text-xl font-semibold text-[#2E6B50] tabular-nums">{countPresent}</span>
              <span className="text-[11px] text-[#2E6B50]/85">{t.present}</span>
            </div>
            <div className="h-full bg-[#FFE6DF] rounded-[18px] p-3 text-center flex flex-col justify-center">
              <span className="text-lg sm:text-xl font-semibold text-[#C44827] tabular-nums">{countAbsent}</span>
              <span className="text-[11px] text-[#C44827]/85">{t.absent}</span>
            </div>
            <div className="h-full bg-[#FFF0D4] rounded-[18px] p-3 text-center flex flex-col justify-center">
              <span className="text-lg sm:text-xl font-semibold text-[#7D5314] tabular-nums">{countLate}</span>
              <span className="text-[11px] text-[#7D5314]/85">{t.late}</span>
            </div>
            <div className="h-full bg-[#F1EDFC] rounded-[18px] p-3 text-center flex flex-col justify-center">
              <span className="text-lg sm:text-xl font-semibold text-[#3B2F63] tabular-nums">{countExcused}</span>
              <span className="text-[11px] text-[#7A6FA0]">{t.excused}</span>
            </div>
          </div>

          {/* Primary Capsule Action Buttons */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => handleBulkSet('present')}
              className="min-h-[44px] px-4 py-2.5 bg-[#A793F5] hover:bg-[#957FEF] text-white font-medium rounded-full transition-colors flex items-center gap-1.5 cursor-pointer text-xs"
              id="attendance-mark-room-present-btn"
            >
              <CheckCircle size={15} />
              <span>
                {bulkPresentDone
                  ? (language === 'th' ? 'ตั้งทั้งห้องเป็นมาแล้ว ✓' : 'Marked All Present ✓')
                  : (language === 'th'
                      ? `ตั้งทั้งห้องเป็นมา (${classroomRoster.length} คน)`
                      : `Set Room All Present (${classroomRoster.length})`)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => saveAllChanges?.(false)}
              className="min-h-[44px] px-4 py-2.5 bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] font-medium rounded-full transition-colors flex items-center gap-1.5 cursor-pointer text-xs"
              id="attendance-manual-save-btn"
            >
              <Check size={14} />
              <span>{language === 'th' ? 'บันทึกข้อมูล' : 'Save Changes'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowQRModal(true)}
              className="min-h-[44px] px-4 py-2.5 bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] font-medium rounded-full transition-colors flex items-center gap-1.5 cursor-pointer text-xs"
              id="open-attendance-qr-btn"
            >
              <QrCode size={14} />
              <span>{language === 'th' ? 'ขยาย QR ขึ้นจอ' : 'Project QR'}</span>
            </button>

            <a
              href="https://jvservice.jv.ac.th/login"
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-4 py-2.5 bg-[#F6F3FD] hover:bg-[#F1EDFC] text-[#3B2F63] border border-[#E5DDF7] font-medium rounded-full transition-colors flex items-center gap-1.5 cursor-pointer text-xs"
              id="attendance-jv-school-login-btn"
            >
              <ExternalLink size={13} />
              <span>{language === 'th' ? 'ระบบเช็คชื่อ ↗' : 'JV Check-In ↗'}</span>
            </a>
          </div>
        </div>

        {/* Right Bento Card: Daily Rotating QR Check-In Round (Present-Only & Expire on Close) */}
        <div className="lg:col-span-5 h-full bg-[#F1EDFC] rounded-[28px] p-5 sm:p-6 border border-[#E5DDF7] flex flex-col justify-between gap-4" id="daily-qr-round-bento-card">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium ${
                dailyQrRound.isOpen
                  ? 'bg-[#C9F0DE] text-[#2E6B50]'
                  : 'bg-[#FFE6DF] text-[#C44827]'
              }`}>
                {dailyQrRound.isOpen ? <Unlock size={12} /> : <Lock size={12} />}
                <span>
                  {dailyQrRound.isOpen
                    ? (language === 'th' ? 'กำลังเปิดรอบ · บันทึก "มาเรียน" เท่านั้น' : 'Round Open · Present Only')
                    : (language === 'th' ? 'ปิดรอบแล้ว · รหัสหมดอายุ' : 'Round Closed · Expired')}
                </span>
              </span>
              <h2 className="text-base font-semibold text-[#3B2F63] mt-2">
                {language === 'th' ? 'QR เช็กชื่อรายวัน (เปลี่ยนรหัสทุกวัน)' : 'Daily Rotating Check-in QR'}
              </h2>
              <p className="text-[11px] text-[#7A6FA0] mt-0.5">
                {language === 'th'
                  ? 'สร้างในเบราว์เซอร์ 100% ปิดรอบเมื่อไหร่รหัสหมดอายุทันที'
                  : 'Generated locally in browser. Expires immediately when closed.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 bg-white rounded-[22px] p-3.5 border border-[#E5DDF7]">
            <div className="relative p-2 bg-white rounded-[16px] border border-[#E5DDF7] shrink-0">
              <div className={dailyQrRound.isOpen ? '' : 'opacity-25 blur-[1px]'}>
                <QRCodeSVG value={qrUrl} size={96} level="M" includeMargin={false} fgColor="#3B2F63" />
              </div>
              {!dailyQrRound.isOpen && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="px-2 py-1 rounded-full bg-[#FF7A59] text-white text-[10px] font-semibold">
                    {language === 'th' ? 'หมดอายุ' : 'Expired'}
                  </span>
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-1.5">
              <span className="text-[11px] text-[#7A6FA0] block">
                {language === 'th' ? `รหัสประจำวันที่ ${selectedDate}` : `Code for ${selectedDate}`}
              </span>
              <p className="text-base sm:text-lg font-mono font-semibold text-[#3B2F63] tracking-wide truncate">
                {dailyQrRound.code}
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-block text-[10px] bg-[#FFF0D4] text-[#7D5314] px-2.5 py-0.5 rounded-full font-medium">
                  {language === 'th' ? 'นักเรียนสแกนได้เฉพาะ "มาเรียน"' : 'Student scan logs Present only'}
                </span>
                {!isExternallyScannable && urlStatus.isDevHost && (
                  <button
                    type="button"
                    onClick={() => setShowQRModal(true)}
                    className="text-[10px] bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] px-2.5 py-0.5 rounded-full font-medium cursor-pointer"
                  >
                    {language === 'th' ? 'โหมดทดสอบ · ตั้งค่าสแกนมือถือ' : 'Dev Mode · Setup Mobile'}
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleQrRound}
              className={`flex-1 min-w-[130px] min-h-[44px] px-4 py-2 rounded-full text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                dailyQrRound.isOpen
                  ? 'bg-[#FF7A59] hover:bg-[#EE6847] text-white'
                  : 'bg-[#A793F5] hover:bg-[#957FEF] text-white'
              }`}
              id="toggle-daily-qr-round-btn"
            >
              {dailyQrRound.isOpen ? <Lock size={13} /> : <Unlock size={13} />}
              <span>
                {dailyQrRound.isOpen
                  ? (language === 'th' ? 'ปิดรอบ (หมดอายุ)' : 'Close Round')
                  : (language === 'th' ? 'เปิดรอบเช็กชื่อ' : 'Re-open Round')}
              </span>
            </button>

            <button
              type="button"
              onClick={handleRegenerateQrCode}
              className="min-h-[44px] px-3.5 py-2 rounded-full bg-white hover:bg-[#F6F3FD] text-[#3B2F63] text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors border border-[#E5DDF7]"
              title={language === 'th' ? 'เปลี่ยนรหัส QR ใหม่สำหรับวันนี้' : 'Generate new code'}
            >
              <RefreshCw size={13} />
              <span>{language === 'th' ? 'รหัสใหม่' : 'New Code'}</span>
            </button>

            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(qrUrl);
                } catch {
                  const el = document.createElement('textarea');
                  el.value = qrUrl;
                  document.body.appendChild(el);
                  el.select();
                  document.execCommand('copy');
                  document.body.removeChild(el);
                }
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
              className="min-h-[44px] px-3.5 py-2 rounded-full bg-white hover:bg-[#F6F3FD] text-[#3B2F63] border border-[#E5DDF7] text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              {copied ? <CheckCircle size={13} /> : <Copy size={13} />}
              <span>{copied ? (language === 'th' ? 'คัดลอกแล้ว' : 'Copied') : (language === 'th' ? 'คัดลอกลิงก์' : 'Copy')}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowQRModal(true)}
              className="min-h-[44px] px-3.5 py-2 rounded-full bg-white hover:bg-[#F6F3FD] text-[#3B2F63] border border-[#E5DDF7] text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Sparkles size={13} className="text-[#A793F5]" />
              <span>{language === 'th' ? 'ตัวอย่างตอนสแกน' : 'Scan Preview'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* 📊 สรุปสถิติรายสัปดาห์ (Weekly Summary Statistics) */}
      <div className="bg-white rounded-[28px] p-5 sm:p-6 border border-[#E5DDF7]">
        <h3 className="text-sm font-semibold text-[#3B2F63] tracking-tight flex items-center gap-2 mb-3.5">
          <Calendar size={16} className="text-[#A793F5]" />
          <span>
            {language === 'th' 
              ? `สรุปสถิติรายสัปดาห์ (${WEEK_DATES[0]?.date.split('-')[2] || ''} - ${(WEEK_DATES[4]?.thShort || '').split(' ')[1]?.replace('(', '') || ''} ${(WEEK_DATES[4]?.thShort || '').split(' ')[2]?.replace(')', '') || ''})` 
              : `Weekly Summary Statistics`}
          </span>
          <span className="text-[11px] text-[#3B2F63] bg-[#F1EDFC] px-3 py-0.5 rounded-full font-medium ml-auto">
            {language === 'th' ? 'อัปเดตเรียลไทม์' : 'Live Updated'}
          </span>
        </h3>
        
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 items-stretch">
          <div className="h-full bg-[#F1EDFC] p-3.5 rounded-[18px] flex flex-col justify-between">
            <span className="text-[11px] text-[#7A6FA0] font-medium">{language === 'th' ? 'อัตราเข้าเรียน' : 'Attendance Rate'}</span>
            <span className="text-xl font-semibold text-[#3B2F63] mt-1 tabular-nums">{weeklyClassStats.rate}%</span>
          </div>
          
          <div className="h-full bg-[#C9F0DE] p-3.5 rounded-[18px] flex flex-col justify-between">
            <span className="text-[11px] text-[#2E6B50] font-medium">{language === 'th' ? 'นักเรียนทั้งหมด' : 'Total Students'}</span>
            <span className="text-xl font-semibold text-[#2E6B50] mt-1 tabular-nums">{classroomRoster.length} {language === 'th' ? 'คน' : ''}</span>
          </div>

          <div className="h-full bg-[#FFF0D4] p-3.5 rounded-[18px] flex flex-col justify-between">
            <span className="text-[11px] text-[#7D5314] font-medium">{language === 'th' ? 'สายทั้งหมด' : 'Total Late'}</span>
            <span className="text-xl font-semibold text-[#7D5314] mt-1 tabular-nums">{weeklyClassStats.late}</span>
          </div>

          <div className="h-full bg-[#F6F3FD] border border-[#E5DDF7] p-3.5 rounded-[18px] flex flex-col justify-between">
            <span className="text-[11px] text-[#7A6FA0] font-medium">{language === 'th' ? 'ลาทั้งหมด' : 'Total Excused'}</span>
            <span className="text-xl font-semibold text-[#3B2F63] mt-1 tabular-nums">{weeklyClassStats.excused}</span>
          </div>

          <div className="h-full bg-[#FFE6DF] p-3.5 rounded-[18px] flex flex-col justify-between">
            <span className="text-[11px] text-[#C44827] font-medium">{language === 'th' ? 'ขาดทั้งหมด' : 'Total Absent'}</span>
            <span className="text-xl font-semibold text-[#C44827] mt-1 tabular-nums">{weeklyClassStats.absent}</span>
          </div>

          <div className={`h-full p-3.5 rounded-[18px] flex flex-col justify-between ${atRiskCount > 0 ? 'bg-[#FFE6DF] border border-[#FFCEBF]' : 'bg-[#F6F3FD] border border-[#E5DDF7]'}`}>
            <span className="text-[11px] text-[#C44827] font-medium">
              {language === 'th' ? 'สะสมกลุ่มเสี่ยง' : 'At-Risk'}
            </span>
            <span className={`text-xl font-semibold mt-1 tabular-nums ${atRiskCount > 0 ? 'text-[#C44827]' : 'text-[#7A6FA0]'}`}>
              {atRiskCount} {language === 'th' ? 'คน' : ''}
            </span>
          </div>
        </div>
      </div>

      {/* Main Container consisting of Filter & Multi-View Attendance */}
      <div className="bg-white rounded-[28px] border border-[#E5DDF7] overflow-hidden" id="attendance-ledger-card-body">
        
        {/* Sorting and Filtering Bar with Classroom selector */}
        <div className="p-3 sm:p-4 border-b border-[#F0EEFF] bg-[#F8F7FF] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          
          {/* Left search & filters */}
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 sm:gap-3 w-full lg:w-auto">
            
            {/* 1. Classroom dynamic filter */}
            <div className="flex items-center gap-1 bg-white border border-[#F0EEFF] px-2 py-1 rounded-xl shadow-xs shrink-0">
              <Filter size={11} className="text-[#7C6CC7]" />
              <select
                value={selectedClassroom}
                onChange={e => setSelectedClassroom(e.target.value)}
                className="bg-transparent text-[10px] sm:text-xs font-extrabold text-gray-700 outline-none cursor-pointer"
              >
                <option value="all">{language === 'th' ? 'เลือกห้องเรียน: ทั้งหมด' : 'Room: All'}</option>
                {availableClasses.map(room => (
                  <option key={room} value={room}>{room}</option>
                ))}
              </select>
            </div>

            {/* 2. Text Search */}
            <div className="relative flex-1 sm:flex-initial shrink-0">
              <Search className="absolute left-2.5 top-2 text-gray-400" size={12} />
              <input
                type="text"
                placeholder={language === 'th' ? 'ค้นหาชื่อ/รหัส...' : 'Search Name/ID...'}
                value={searchQuery}
                onChange={e => handleSearchChange(e.target.value)}
                className="pl-7.5 pr-3 py-1 bg-white text-[10px] sm:text-xs rounded-xl border border-[#F0EEFF] focus:outline-none focus:ring-1 focus:ring-[#7C6CC7] text-gray-700 w-full sm:w-44 font-medium"
              />
            </div>

            {/* 3. Filter status */}
            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value as any)}
              className="px-2 py-1 bg-white text-[10px] sm:text-xs rounded-xl border border-[#F0EEFF] text-gray-600 focus:outline-none font-bold shrink-0"
            >
              <option value="all">⚡ {language === 'th' ? 'ทุกสถานะ' : 'All Statuses'}</option>
              <option value="present">🟩 {t.present}</option>
              <option value="late">🟨 {t.late}</option>
              <option value="absent">🟥 {t.absent}</option>
              <option value="excused">🟦 {t.excused}</option>
              <option value="at-risk">⚠️ {language === 'th' ? 'กลุ่มเสี่ยง (At-Risk)' : 'At-Risk'}</option>
            </select>

            {/* 4. Threshold Configurator */}
            <div className="flex items-center gap-1 bg-white border border-[#FFE3E3] px-2 py-1 rounded-xl shadow-xs shrink-0" title={language === 'th' ? 'กำหนดเกณฑ์ขั้นต่ำเวลาเรียนสะสม' : 'Configure minimum attendance rate threshold'}>
              <span className="text-[9.5px] sm:text-[11px] font-bold text-rose-600 flex items-center gap-0.5">
                ⚠️ {language === 'th' ? 'เกณฑ์ขั้นต่ำ:' : 'Min:'}
              </span>
              <select
                value={attendanceThreshold}
                onChange={e => setAttendanceThreshold(Number(e.target.value))}
                className="bg-transparent text-[9.5px] sm:text-[11px] font-black text-rose-700 outline-none cursor-pointer p-0"
              >
                <option value="60">60%</option>
                <option value="70">70%</option>
                <option value="75">75%</option>
                <option value="80">80%</option>
                <option value="85">85%</option>
                <option value="90">90%</option>
              </select>
            </div>
          </div>

          {/* Combined Action and Bulk Buttons on a Single Row to fit all screens */}
          <div className="flex items-center gap-1.5 no-print select-none w-full lg:w-auto justify-between lg:justify-end overflow-x-auto no-scrollbar py-0.5">
            <button
              type="button"
              onClick={handleDownloadSpreadsheet}
              className="compact-attendance-btn min-h-[44px] px-3.5 bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] transition-colors cursor-pointer font-medium rounded-full flex items-center justify-center gap-1.5 whitespace-nowrap"
              title={language === 'th' ? 'ดาวน์โหลดใบเช็คชื่อแบบ Spreadsheet (.csv)' : 'Download Spreadsheet (.csv)'}
            >
              <FileSpreadsheet size={14} className="text-[#A793F5]" />
              <span>{language === 'th' ? 'โหลดสเปรดชีต' : 'Excel/CSV'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="compact-attendance-btn min-h-[44px] px-3.5 bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] transition-colors cursor-pointer font-medium rounded-full flex items-center justify-center gap-1.5 whitespace-nowrap"
              title={language === 'th' ? 'สั่งพิมพ์ใบเช็คชื่อหน้านี้' : 'Print attendance'}
            >
              <Printer size={14} className="text-[#A793F5]" />
              <span>{language === 'th' ? 'พิมพ์ใบเช็คชื่อ' : 'Print list'}</span>
            </button>
            <button
              type="button"
              onClick={() => setIsVoiceModalOpen(true)}
              className="compact-attendance-btn min-h-[44px] px-3.5 bg-[#A793F5] hover:bg-[#957FEF] text-white transition-colors cursor-pointer font-medium rounded-full flex items-center justify-center gap-1.5 whitespace-nowrap"
              title={language === 'th' ? 'เช็คชื่อนักเรียนด้วยเสียงพูดแบบอัจฉริยะ' : 'Smart voice attendance check'}
            >
              <Mic size={14} className="text-white" />
              <span>{language === 'th' ? 'เช็คชื่อด้วยเสียง' : 'Voice Check'}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsGroupScanModalOpen(true)}
              className="compact-attendance-btn min-h-[44px] px-3.5 bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] transition-colors cursor-pointer font-medium rounded-full flex items-center justify-center gap-1.5 whitespace-nowrap"
              title={language === 'th' ? 'สแกนเช็คชื่อแบบกลุ่มด้วยกล้องจำลอง/รหัสประจำตัว' : 'Group scan attendance (Webcam/ID card)'}
            >
              <QrCode size={14} className="text-[#A793F5]" />
              <span>{language === 'th' ? 'สแกนเช็คชื่อแบบกลุ่ม' : 'Group Scan'}</span>
            </button>

            <span className="text-[10px] text-[#7A6FA0] font-medium hidden lg:inline px-1">
              •
            </span>

            <span className="text-[10px] text-[#7A6FA0] font-medium hidden sm:inline md:hidden lg:inline">
              Bulk ({selectedDate}):
            </span>
            <button
              type="button"
              onClick={() => handleBulkSet('present')}
              className="compact-attendance-btn min-h-[44px] px-3.5 bg-[#A793F5] hover:bg-[#957FEF] text-white transition-colors cursor-pointer font-medium rounded-full flex items-center justify-center gap-1 whitespace-nowrap"
            >
              {language === 'th' ? 'มาเรียนทั้งหมด' : 'All Present'}
            </button>
            <button
              type="button"
              onClick={() => handleBulkSet('absent')}
              className="compact-attendance-btn min-h-[44px] px-3.5 bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] transition-colors cursor-pointer font-medium rounded-full flex items-center justify-center gap-1 whitespace-nowrap"
            >
              {language === 'th' ? 'ขาดทั้งหมด' : 'All Absent'}
            </button>
          </div>

        </div>

        {/* The Attendance Weekly Grid - highly compressed, fits mobile perfectly */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse table-auto min-w-[320px] sm:min-w-[650px]" id="attendance-table-core">
            <thead>
              <tr className="border-b border-[#F0EEFF] text-[8px] sm:text-[10px] text-gray-400 uppercase tracking-wider font-extrabold bg-[#F8F7FF]">
                <th className="py-2 pl-1.5 sm:pl-5 w-[80px] sm:w-52 text-left">{language === 'th' ? 'รายชื่อนักเรียน' : 'Student Name'}</th>
                {WEEK_DATES.map((wd) => {
                  const isSelectedDate = wd.date === selectedDate;
                  return (
                    <th
                      key={wd.date}
                      className={`py-2 text-center text-[7.5px] sm:text-[9.5px] font-black transition-colors ${
                        isSelectedDate ? 'bg-[#7C6CC7]/10 text-[#7C6CC7] border-x border-[#EBE8FF]' : ''
                      }`}
                    >
                      <div className="flex flex-col items-center justify-center leading-tight">
                        <span>{language === 'th' ? wd.thShort : wd.enShort}</span>
                        <span className="text-[6.5px] sm:text-[8px] opacity-75 font-mono">{wd.label}</span>
                      </div>
                    </th>
                  );
                })}
                <th className="py-2 pr-1.5 sm:pr-4 text-center w-12 sm:w-20">{language === 'th' ? 'สรุปสัปดาห์' : 'Weekly Stats'}</th>
              </tr>
            </thead>
            <tbody>
              {filteredStudents.map((student) => {
                return (
                  <tr 
                    key={student.id} 
                    className="border-b border-[#F5F3FF] hover:bg-[#FDFDFF] transition-all"
                  >
                    {/* Student Name */}
                    <td 
                      className="py-1.5 pl-1.5 sm:pl-5 cursor-pointer group max-w-[120px] sm:max-w-none"
                      onClick={() => onNavigate('students', student.id)}
                    >
                      <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
                        <div className="hidden sm:block">
                          <StudentAvatar student={student} size="sm" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[9.5px] sm:text-xs font-bold text-[#2D2D3A] group-hover:text-[#7C6CC7] truncate">{student.name}</p>
                          {(() => {
                            const rate = getCumulativeAttendanceRate(student);
                            return (
                              <div className="flex items-center gap-1.5 flex-wrap leading-none">
                                <span className="text-[7.5px] sm:text-[9px] text-[#7C6CC7] font-bold">{student.className}</span>
                                <span className="text-[7.5px] sm:text-[9px] text-gray-300">•</span>
                                <span className={`text-[7.5px] sm:text-[9px] font-mono font-black ${
                                  rate < attendanceThreshold ? 'text-rose-500' :
                                  rate <= attendanceThreshold + 5 ? 'text-amber-500' :
                                  'text-emerald-600'
                                }`}>
                                  {language === 'th' ? `สะสม: ${rate}%` : `Cum: ${rate}%`}
                                </span>
                                {rate <= attendanceThreshold + 5 && (
                                  <span className={`px-1 py-0.2 rounded text-[6.5px] sm:text-[8px] font-black uppercase tracking-wider ${
                                    rate < attendanceThreshold 
                                      ? 'bg-rose-50 text-rose-600 border border-rose-100' 
                                      : 'bg-amber-50 text-amber-600 border border-amber-100'
                                  }`}>
                                    {rate < attendanceThreshold 
                                      ? (language === 'th' ? 'กลุ่มเสี่ยง' : 'At-Risk')
                                      : (language === 'th' ? 'เฝ้าระวัง' : 'Warning')
                                    }
                                  </span>
                                )}
                              </div>
                            );
                          })()}
                        </div>
                      </div>
                    </td>

                    {/* 5 Date Cells */}
                    {WEEK_DATES.map((wd) => {
                      const status = student.attendance[wd.date] === undefined ? 'present' : student.attendance[wd.date];
                      const isSelectedDate = wd.date === selectedDate;
                      
                      return (
                        <td 
                          key={wd.date}
                          className={`py-1 px-0.5 sm:px-1 text-center transition-colors ${
                            isSelectedDate ? 'bg-[#F2EEFF]/20 border-x border-[#F2EEFF]' : ''
                          }`}
                        >
                          {isSelectedDate ? (
                            activeCheckingStudentId === student.id ? (
                              <div className="inline-flex items-center gap-1 bg-white p-1 rounded-xl border border-[#D6CDFF] shadow-[0_4px_12px_rgba(124,108,199,0.12)] animate-scale-up z-15 relative">
                                <button
                                  key="btn-present"
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    updateAttendance(student.id, selectedDate, 'present');
                                    setActiveCheckingStudentId(null);
                                  }}
                                  className={`keep-bg px-1.5 py-0.5 sm:px-2 sm:py-1 rounded-lg text-[9px] sm:text-[10px] font-black transition-all cursor-pointer ${
                                    status === 'present'
                                      ? 'bg-emerald-500 text-white shadow-xs'
                                      : 'bg-[#E6F9F0] text-[#27AE60] hover:bg-emerald-100/50'
                                  }`}
                                >
                                  {language === 'th' ? (
                                    <>
                                      <span className="sm:hidden">ม</span>
                                      <span className="hidden sm:inline">มา</span>
                                    </>
                                  ) : (
                                    'Pres'
                                  )}
                                </button>
                                
                                <button
                                  key="btn-absent"
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    updateAttendance(student.id, selectedDate, 'absent');
                                    setActiveCheckingStudentId(null);
                                  }}
                                  className={`keep-bg px-1.5 py-0.5 sm:px-2 sm:py-1 rounded-lg text-[9px] sm:text-[10px] font-black transition-all cursor-pointer ${
                                    status === 'absent'
                                      ? 'bg-rose-500 text-white shadow-xs'
                                      : 'bg-[#FFF0F6] text-[#D6336C] hover:bg-rose-100/50'
                                  }`}
                                >
                                  {language === 'th' ? (
                                    <>
                                      <span className="sm:hidden">ข</span>
                                      <span className="hidden sm:inline">ขาด</span>
                                    </>
                                  ) : (
                                    'Abs'
                                  )}
                                </button>
                                
                                <button
                                  key="btn-late"
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    updateAttendance(student.id, selectedDate, 'late');
                                    setActiveCheckingStudentId(null);
                                  }}
                                  className={`keep-bg px-1.5 py-0.5 sm:px-2 sm:py-1 rounded-lg text-[9px] sm:text-[10px] font-black transition-all cursor-pointer ${
                                    status === 'late'
                                      ? 'bg-amber-500 text-white shadow-xs'
                                      : 'bg-[#FFFBEB] text-[#D97706] hover:bg-amber-100/50'
                                  }`}
                                >
                                  {language === 'th' ? (
                                    <>
                                      <span className="sm:hidden">ส</span>
                                      <span className="hidden sm:inline">สาย</span>
                                    </>
                                  ) : (
                                    'Late'
                                  )}
                                </button>
 
                                <button
                                  key="btn-excused"
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    updateAttendance(student.id, selectedDate, 'excused');
                                    setActiveCheckingStudentId(null);
                                  }}
                                  className={`keep-bg px-1.5 py-0.5 sm:px-2 sm:py-1 rounded-lg text-[9px] sm:text-[10px] font-black transition-all cursor-pointer ${
                                    status === 'excused'
                                      ? 'bg-blue-500 text-white shadow-xs'
                                      : 'bg-[#EFF6FF] text-[#1D4ED8] hover:bg-blue-100/50'
                                  }`}
                                >
                                  {language === 'th' ? (
                                    <>
                                      <span className="sm:hidden">ล</span>
                                      <span className="hidden sm:inline">ลา</span>
                                    </>
                                  ) : (
                                    'Exc'
                                  )}
                                </button>
 
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setActiveCheckingStudentId(null);
                                  }}
                                  className="px-1 text-gray-400 hover:text-gray-700 font-bold ml-0.5 text-xs transition-colors cursor-pointer"
                                  title={language === 'th' ? 'ปิด' : 'Close'}
                                >
                                  ✕
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActiveCheckingStudentId(student.id);
                                }}
                                className={`keep-bg inline-flex items-center gap-0.5 px-1.5 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[8px] sm:text-[10px] font-black transition-all border shadow-xs hover:scale-105 active:scale-95 cursor-pointer max-w-[55px] sm:max-w-[130px] ${
                                  status === 'present' ? 'bg-[#EBFDF5] text-[#27AE60] border-[#D1FAE5] hover:bg-emerald-100/30' :
                                  status === 'absent' ? 'bg-[#FFF5F5] text-[#E53E3E] border-[#FED7D7] hover:bg-rose-100/30' :
                                  status === 'late' ? 'bg-[#FFFBEB] text-[#D97706] border-[#FEF3C7] hover:bg-amber-100/30' :
                                  status === 'excused' ? 'bg-[#EFF6FF] text-[#1D4ED8] border-[#DBEAFE] hover:bg-blue-100/30' :
                                  'bg-[#EBFDF5] text-[#27AE60] border-[#D1FAE5]'
                                }`}
                                title={language === 'th' ? 'คลิกเพื่อเลือกสถานะเช็คชื่อ' : 'Click to select attendance status'}
                              >
                                <span className="h-1 w-1 rounded-full bg-current"></span>
                                <span className="truncate">
                                  {status === 'present' ? (
                                    language === 'th' ? (
                                      <>
                                        <span className="sm:hidden">ม</span>
                                        <span className="hidden sm:inline">มา</span>
                                      </>
                                    ) : 'Pres'
                                  ) : status === 'absent' ? (
                                    language === 'th' ? (
                                      <>
                                        <span className="sm:hidden">ข</span>
                                        <span className="hidden sm:inline">ขาด</span>
                                      </>
                                    ) : 'Abs'
                                  ) : status === 'late' ? (
                                    language === 'th' ? (
                                      <>
                                        <span className="sm:hidden">ส</span>
                                        <span className="hidden sm:inline">สาย</span>
                                      </>
                                    ) : 'Late'
                                  ) : status === 'excused' ? (
                                    language === 'th' ? (
                                      <>
                                        <span className="sm:hidden">ล</span>
                                        <span className="hidden sm:inline">ลา</span>
                                      </>
                                    ) : 'Exc'
                                  ) : (
                                    language === 'th' ? (
                                      <>
                                        <span className="sm:hidden">ม</span>
                                        <span className="hidden sm:inline">มา</span>
                                      </>
                                    ) : 'Pres'
                                  )}
                                </span>
                              </button>
                            )
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleCellClick(student.id, wd.date, status)}
                              className={`keep-bg inline-flex items-center justify-center h-4.5 w-4.5 sm:h-6 sm:w-6 rounded-full text-[8.5px] sm:text-xs font-bold transition-all border ${
                                status === 'present' ? 'bg-[#EBFDF5] text-[#27AE60] border-[#D1FAE5]' :
                                status === 'absent' ? 'bg-[#FFF5F5] text-[#E53E3E] border-[#FED7D7]' :
                                status === 'late' ? 'bg-[#FFFBEB] text-[#D97706] border-[#FEF3C7]' :
                                status === 'excused' ? 'bg-[#EFF6FF] text-[#1D4ED8] border-[#DBEAFE]' :
                                'bg-[#EBFDF5] text-[#27AE60] border-[#D1FAE5]'
                              }`}
                            >
                              {status === 'present' ? '✓' : status === 'absent' ? (language === 'th' ? 'ข' : 'A') : status === 'late' ? (language === 'th' ? 'ส' : 'L') : status === 'excused' ? (language === 'th' ? 'ล' : 'E') : '✓'}
                            </button>
                          )}
                        </td>
                      );
                    })}

                    {/* Quick Stats / Info Notes */}
                    <td className="py-1.5 pr-1.5 sm:pr-4 text-center text-[8px] sm:text-[10px] font-mono text-gray-400">
                      {(() => {
                        const states = WEEK_DATES.map(wd => student.attendance[wd.date] === undefined ? 'present' : student.attendance[wd.date]);
                        const absCount = states.filter(s => s === 'absent').length;
                        const ltCount = states.filter(s => s === 'late').length;
                        const excCount = states.filter(s => s === 'excused').length;

                        return (
                          <div className="flex flex-col items-center justify-center gap-0.5">
                            <div className="flex items-center justify-center gap-0.5 font-sans font-bold flex-wrap">
                              {absCount > 0 && <span className="bg-[#FFF0F6] text-[#D6336C] px-1 py-0.2 rounded text-[7.5px] sm:text-[9px]">ข:{absCount}</span>}
                              {ltCount > 0 && <span className="bg-[#FFF9DB] text-[#D97706] px-1 py-0.2 rounded text-[7.5px] sm:text-[9px]">ส:{ltCount}</span>}
                              {excCount > 0 && <span className="bg-[#EFF6FF] text-[#1D4ED8] px-1 py-0.2 rounded text-[7.5px] sm:text-[9px]">ล:{excCount}</span>}
                              {absCount === 0 && ltCount === 0 && excCount === 0 && (
                                <span className="text-[#27AE60] text-[7.5px] sm:text-[9px] font-bold">✓ {language === 'th' ? 'มาครบ' : 'Full'}</span>
                              )}
                            </div>
                          </div>
                        );
                      })()}
                    </td>

                  </tr>
                );
              })}
{filteredStudents.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-gray-400 text-xs">
                    <AlertCircle size={24} className="mx-auto text-gray-300 mb-2" />
                    {language === 'th' ? 'ไม่พบข้อมูลนักเรียน' : 'No students found matching current filters.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Table Footer Instructions */}
        <div className="bg-[#F8F7FF] p-3.5 border-t border-[#F0EEFF] flex flex-col sm:flex-row items-center justify-between text-[9px] sm:text-[10px] text-[#A0A0B8] gap-2">
          <div className="flex gap-3 flex-wrap">
            <span className="flex items-center gap-1"><kbd className="px-1.5 py-0.5 bg-white border border-[#F0EEFF] rounded font-mono font-bold text-[#27AE60]">✓</kbd> {language === 'th' ? 'มาเรียน' : 'Present'}</span>
            <span className="flex items-center gap-1"><kbd className="px-1.5 py-0.5 bg-white border border-[#F0EEFF] rounded font-mono font-bold text-[#F08C00]">ส / L</kbd> {language === 'th' ? 'สาย' : 'Late'}</span>
            <span className="flex items-center gap-1"><kbd className="px-1.5 py-0.5 bg-white border border-[#F0EEFF] rounded font-mono font-bold text-[#D6336C]">ข / A</kbd> {language === 'th' ? 'ขาดเรียน' : 'Absent'}</span>
            <span className="flex items-center gap-1"><kbd className="px-1.5 py-0.5 bg-white border border-[#F0EEFF] rounded font-mono font-bold text-[#0369A1]">ล / E</kbd> {language === 'th' ? 'ลา' : 'Excused'}</span>
          </div>
          <div>
            <span className="font-extrabold text-[#7C6CC7]">
              {language === 'th' ? '💡 ระบบจะยืนยันการมาเรียนอัตโนมัติ' : '💡 Unmarked students are automatically confirmed as present.'}
            </span>
          </div>
        </div>

      </div>

      {/* Per-Student Semester Attendance Summary (มา / ขาด / สาย / ลา) */}
      {(() => {
        const matchesSemester = (dateStr: string) => {
          if (selectedSemester === 'all') return true;
          return getSemesterForDate(dateStr) === selectedSemester;
        };

        const rows = filteredStudents.map((student) => {
          let present = 0;
          let absent = 0;
          let late = 0;
          let excused = 0;
          Object.entries(student.attendance || {}).forEach(([dateKey, st]) => {
            if (!matchesSemester(dateKey)) return;
            if (st === 'present') present++;
            else if (st === 'absent') absent++;
            else if (st === 'late') late++;
            else if (st === 'excused') excused++;
          });
          const total = present + absent + late + excused;
          const rate = total > 0 ? Math.round(((present + late + excused) / total) * 100) : 100;
          return { student, present, absent, late, excused, total, rate };
        });

        const sumPresent = rows.reduce((acc, r) => acc + r.present, 0);
        const sumAbsent = rows.reduce((acc, r) => acc + r.absent, 0);
        const sumLate = rows.reduce((acc, r) => acc + r.late, 0);
        const sumExcused = rows.reduce((acc, r) => acc + r.excused, 0);
        const avgRate = rows.length > 0 ? Math.round(rows.reduce((acc, r) => acc + r.rate, 0) / rows.length) : 100;

        return (
          <div className="bg-white rounded-[28px] border border-[#E5DDF7] p-5 sm:p-6 space-y-5" id="semester-attendance-summary-card">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-semibold text-[#3B2F63] flex items-center gap-2">
                  <Calendar size={18} className="text-[#A793F5]" />
                  <span>{language === 'th' ? 'สรุปการเข้าเรียนรายนักเรียนตามภาคเรียน' : 'Per-Student Semester Attendance Summary'}</span>
                </h2>
                <p className="text-xs text-[#7A6FA0] mt-0.5">
                  {language === 'th'
                    ? `แสดงสถิติ มา / ขาด / สาย / ลา (${rows.length} คน) กรองตามภาคเรียนและห้องเรียนที่เลือก`
                    : `Present / Absent / Late / Excused breakdown (${rows.length} students)`}
                </p>
              </div>

              {/* Semester Filter Capsule Buttons */}
              <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F1EDFC] rounded-full border border-[#E5DDF7] self-start md:self-auto">
                {(
                  [
                    { id: 'term1', labelTh: 'ภาคเรียนที่ 1 (พ.ค.–ต.ค.)', labelEn: 'Term 1 (May–Oct)' },
                    { id: 'term2', labelTh: 'ภาคเรียนที่ 2 (พ.ย.–เม.ย.)', labelEn: 'Term 2 (Nov–Apr)' },
                    { id: 'all', labelTh: 'ทุกภาคเรียน', labelEn: 'All Terms' }
                  ] as const
                ).map((sem) => (
                  <button
                    key={sem.id}
                    type="button"
                    onClick={() => setSelectedSemester(sem.id)}
                    className={`min-h-[44px] px-4 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      selectedSemester === sem.id
                        ? 'bg-[#A793F5] text-white'
                        : 'text-[#3B2F63] hover:bg-white'
                    }`}
                  >
                    {language === 'th' ? sem.labelTh : sem.labelEn}
                  </button>
                ))}
              </div>
            </div>

            {/* Balanced 5-tile KPI strip */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 items-stretch">
              <div className="h-full bg-[#C9F0DE] rounded-[18px] p-3.5 text-center flex flex-col justify-center">
                <span className="text-xl font-semibold text-[#2E6B50] tabular-nums">{sumPresent}</span>
                <span className="text-xs text-[#2E6B50]/85 mt-0.5">{language === 'th' ? 'มาเรียน (ครั้ง)' : 'Present'}</span>
              </div>
              <div className="h-full bg-[#FFE6DF] rounded-[18px] p-3.5 text-center flex flex-col justify-center">
                <span className="text-xl font-semibold text-[#C44827] tabular-nums">{sumAbsent}</span>
                <span className="text-xs text-[#C44827]/85 mt-0.5">{language === 'th' ? 'ขาดเรียน (ครั้ง)' : 'Absent'}</span>
              </div>
              <div className="h-full bg-[#FFF0D4] rounded-[18px] p-3.5 text-center flex flex-col justify-center">
                <span className="text-xl font-semibold text-[#7D5314] tabular-nums">{sumLate}</span>
                <span className="text-xs text-[#7D5314]/85 mt-0.5">{language === 'th' ? 'มาสาย (ครั้ง)' : 'Late'}</span>
              </div>
              <div className="h-full bg-[#F1EDFC] rounded-[18px] p-3.5 text-center flex flex-col justify-center">
                <span className="text-xl font-semibold text-[#3B2F63] tabular-nums">{sumExcused}</span>
                <span className="text-xs text-[#7A6FA0] mt-0.5">{language === 'th' ? 'ลา (ครั้ง)' : 'Excused'}</span>
              </div>
              <div className="h-full bg-[#F6F3FD] border border-[#E5DDF7] rounded-[18px] p-3.5 text-center flex flex-col justify-center col-span-2 sm:col-span-1">
                <span className="text-xl font-semibold text-[#3B2F63] tabular-nums">{avgRate}%</span>
                <span className="text-xs text-[#7A6FA0] mt-0.5">{language === 'th' ? 'อัตราเข้าเรียนเฉลี่ย' : 'Avg Rate'}</span>
              </div>
            </div>

            {/* Per-student semester breakdown table */}
            <div className="overflow-x-auto max-h-[340px] overflow-y-auto border border-[#E5DDF7] rounded-2xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-[#F6F3FD] text-[#7A6FA0] border-b border-[#E5DDF7] z-10">
                  <tr>
                    <th className="py-2.5 px-3 font-normal">{language === 'th' ? 'เลขที่ / ชื่อ-นามสกุล' : 'Student'}</th>
                    <th className="py-2.5 px-2 text-center font-normal">{language === 'th' ? 'ห้อง' : 'Class'}</th>
                    <th className="py-2.5 px-2 text-center font-normal text-[#1E6B4E]">{language === 'th' ? 'มา' : 'Pres'}</th>
                    <th className="py-2.5 px-2 text-center font-normal text-[#9F3664]">{language === 'th' ? 'ขาด' : 'Abs'}</th>
                    <th className="py-2.5 px-2 text-center font-normal text-[#9A5B13]">{language === 'th' ? 'สาย' : 'Late'}</th>
                    <th className="py-2.5 px-2 text-center font-normal text-[#3B2F63]">{language === 'th' ? 'ลา' : 'Exc'}</th>
                    <th className="py-2.5 px-2 text-center font-normal">{language === 'th' ? 'รวม' : 'Total'}</th>
                    <th className="py-2.5 px-3 text-right font-normal">{language === 'th' ? 'อัตรา (%)' : 'Rate'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1EDFC] bg-white">
                  {rows.map(({ student, present, absent, late, excused, total, rate }) => (
                    <tr key={student.id} className="hover:bg-[#F6F3FD]/70 transition-colors">
                      <td className="py-2 px-3">
                        <button
                          type="button"
                          onClick={() => onNavigate('students', student.id)}
                          className="min-h-[44px] text-left hover:text-[#A793F5] transition-colors cursor-pointer"
                        >
                          <span className="text-[#7A6FA0] font-mono mr-1.5 tabular-nums">{student.rollNo ?? '-'}.</span>
                          <span className="font-normal text-[#3B2F63]">{student.name}</span>
                        </button>
                      </td>
                      <td className="py-2 px-2 text-center text-[#7A6FA0]">{student.className || '-'}</td>
                      <td className="py-2 px-2 text-center font-medium text-[#1E6B4E] tabular-nums">{present}</td>
                      <td className="py-2 px-2 text-center font-medium text-[#9F3664] tabular-nums">{absent}</td>
                      <td className="py-2 px-2 text-center font-medium text-[#9A5B13] tabular-nums">{late}</td>
                      <td className="py-2 px-2 text-center font-medium text-[#3B2F63] tabular-nums">{excused}</td>
                      <td className="py-2 px-2 text-center text-[#7A6FA0] tabular-nums">{total}</td>
                      <td className="py-2 px-3 text-right tabular-nums">
                        <span
                          className={`px-2 py-0.5 rounded-lg text-[11px] font-normal ${
                            rate < 80
                              ? 'bg-[#FCE4F1] text-[#9F3664]'
                              : rate < 90
                                ? 'bg-[#FFF2DC] text-[#9A5B13]'
                                : 'bg-[#D8F5E8] text-[#1E6B4E]'
                          }`}
                        >
                          {rate}%
                        </span>
                      </td>
                    </tr>
                  ))}
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-[#7A6FA0] font-light">
                        {language === 'th' ? 'ไม่พบข้อมูลการเข้าเรียนในเงื่อนไขที่เลือก' : 'No matching attendance data.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      {/* Self Check-in Daily Rotating QR Modal */}
      {showQRModal && (
        <div className="fixed inset-0 bg-[#3B2F63]/45 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto" id="qr-modal-overlay">
          <div className="bg-[#F6F3FD] border border-[#E5DDF7] rounded-[32px] max-w-3xl w-full outline-none p-6 sm:p-7 relative overflow-hidden my-auto">
            
            <button
              type="button"
              onClick={() => setShowQRModal(false)}
              className="absolute top-4 right-4 w-11 h-11 min-h-[44px] rounded-full bg-white text-[#7A6FA0] hover:text-[#3B2F63] flex items-center justify-center transition-colors cursor-pointer border border-[#E5DDF7] z-10"
              title={language === 'th' ? 'ปิดหน้าต่าง' : 'Close'}
            >
              <X size={16} />
            </button>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
              {/* Left: QR Code + Controls */}
              <div className="md:col-span-6 flex flex-col justify-between">
                <div className="text-center pb-2">
                  <span className={`px-3 py-1 font-medium text-[11px] rounded-full inline-flex items-center gap-1.5 ${
                    dailyQrRound.isOpen ? 'bg-[#C9F0DE] text-[#2E6B50]' : 'bg-[#FFE6DF] text-[#C44827]'
                  }`}>
                    {dailyQrRound.isOpen ? <Unlock size={12} /> : <Lock size={12} />}
                    <span>
                      {dailyQrRound.isOpen
                        ? (language === 'th' ? 'เปิดรอบ · บันทึก "มาเรียน" เท่านั้น' : 'Open · Present Only')
                        : (language === 'th' ? 'ปิดรอบแล้ว · รหัสหมดอายุ' : 'Closed · Expired')}
                    </span>
                  </span>
                  <h3 className="text-[#3B2F63] text-lg font-semibold tracking-tight mt-2.5 flex items-center justify-center gap-1.5">
                    <QrCode size={18} className="text-[#A793F5]" />
                    <span>{language === 'th' ? 'QR เช็กชื่อเข้าเรียนประจำวัน' : 'Daily Attendance QR Code'}</span>
                  </h3>
                  <p className="text-xs text-[#7A6FA0] mt-1 max-w-xs mx-auto">
                    {language === 'th'
                      ? `ห้อง: ${selectedClassroom === 'all' ? 'ทั้งหมด' : selectedClassroom} · วันที่ ${selectedDate}`
                      : `Room: ${selectedClassroom === 'all' ? 'All' : selectedClassroom} · ${selectedDate}`}
                  </p>
                </div>

                <div className="mt-2">
                  <QrShareStatusBanner
                    urlStatus={urlStatus}
                    checkingStatus={checkingStatus}
                    onRecheck={recheckStatus}
                    customPublicUrl={customPublicUrl}
                    onSavePublicUrl={savePublicUrl}
                    isExternallyScannable={isExternallyScannable}
                    language={language}
                    compact
                  />
                </div>

                <div className="my-4 flex flex-col items-center justify-center p-5 bg-white rounded-[24px] border border-[#E5DDF7] relative">
                  <div className="relative p-2 bg-white rounded-[16px]">
                    <div className={dailyQrRound.isOpen ? '' : 'opacity-20 blur-[1px]'}>
                      <QRCodeSVG
                        value={qrUrl}
                        size={172}
                        level="M"
                        includeMargin={false}
                        fgColor="#3B2F63"
                      />
                    </div>
                    {!dailyQrRound.isOpen && (
                      <div className="absolute inset-0 flex items-center justify-center">
                        <span className="px-3.5 py-1.5 rounded-full bg-[#FF7A59] text-white text-xs font-semibold">
                          {language === 'th' ? 'ปิดรอบแล้ว · หมดอายุ' : 'Closed · Expired'}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="mt-3 px-4 py-1.5 rounded-full bg-[#F1EDFC] text-[#3B2F63] font-mono text-sm font-semibold">
                    {dailyQrRound.code}
                  </div>

                  <div className="mt-2.5 w-full bg-[#F6F3FD] select-all py-1.5 px-3 border border-[#E5DDF7] text-[10px] font-mono text-[#7A6FA0] rounded-full truncate text-center">
                    {qrUrl}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleToggleQrRound}
                      className={`min-h-[44px] py-2.5 px-3 rounded-full text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        dailyQrRound.isOpen
                          ? 'bg-[#FF7A59] hover:bg-[#EE6847] text-white'
                          : 'bg-[#A793F5] hover:bg-[#957FEF] text-white'
                      }`}
                    >
                      {dailyQrRound.isOpen ? <Lock size={13} /> : <Unlock size={13} />}
                      <span>{dailyQrRound.isOpen ? (language === 'th' ? 'ปิดรอบ (หมดอายุ)' : 'Close Round') : (language === 'th' ? 'เปิดรอบใหม่' : 'Re-open')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleRegenerateQrCode}
                      className="min-h-[44px] py-2.5 px-3 rounded-full bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <RefreshCw size={13} />
                      <span>{language === 'th' ? 'สร้างรหัสใหม่' : 'New Code'}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(qrUrl);
                        } catch {
                          const el = document.createElement('textarea');
                          el.value = qrUrl;
                          document.body.appendChild(el);
                          el.select();
                          document.execCommand('copy');
                          document.body.removeChild(el);
                        }
                        setCopied(true);
                        setTimeout(() => setCopied(false), 2000);
                      }}
                      className={`min-h-[44px] py-2.5 px-3 rounded-full text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        copied
                          ? 'bg-[#C9F0DE] text-[#2E6B50]'
                          : 'bg-white hover:bg-[#F1EDFC] text-[#3B2F63] border border-[#E5DDF7]'
                      }`}
                    >
                      {copied ? <CheckCircle size={13} /> : <Copy size={13} />}
                      <span>{copied ? (language === 'th' ? 'คัดลอกแล้ว' : 'Copied') : (language === 'th' ? 'คัดลอกลิงก์' : 'Copy Link')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleSimulateScan}
                      className="min-h-[44px] py-2.5 px-3 bg-[#A793F5] hover:bg-[#957FEF] text-white font-medium text-xs rounded-full flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Sparkles size={13} />
                      <span>{language === 'th' ? 'ลองสแกนจริง' : 'Test Scan'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Right: Live Mobile Scan Preview */}
              <div className="md:col-span-6 pt-2 md:pt-8">
                <QrScanPreviewCard
                  mode="checkin"
                  students={students}
                  dailyQrRound={dailyQrRound}
                  selectedDate={selectedDate}
                  selectedClass={selectedClassroom}
                  language={language}
                  onTryRealScan={handleSimulateScan}
                  compact
                />
              </div>
            </div>

            <p className="text-[11px] text-[#7A6FA0] text-center mt-4 border-t border-[#E5DDF7] pt-3 leading-relaxed">
              {language === 'th'
                ? 'รหัส QR เปลี่ยนใหม่ทุกวัน และหมดอายุทันทีเมื่อครูกดปิดรอบ เพื่อป้องกันการเช็กชื่อย้อนหลัง'
                : 'QR code rotates daily and expires immediately once closed by the teacher.'}
            </p>

          </div>
        </div>
      )}

      {/* Voice Attendance Modal */}
      {isVoiceModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-fade-in no-print">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col border border-[#E2E8F0]">
            
            {/* Modal Header */}
            <div className="p-5 bg-[#A793F5] text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className={`p-2 rounded-xl bg-white/10 ${isListening ? 'animate-pulse' : ''}`}>
                  <Mic size={20} className="text-white" />
                </div>
                <div>
                  <h3 className="text-lg font-black tracking-tight">
                    {language === 'th' ? 'ระบบเช็คชื่อด้วยเสียงอัจฉริยะ' : 'Smart Voice Roll-Call System'}
                  </h3>
                  <p className="text-xs text-violet-100 font-medium">
                    {language === 'th' ? `คาบเรียนวันที่: ${selectedDate}` : `Class Date: ${selectedDate}`}
                  </p>
                </div>
              </div>
              
              <button
                type="button"
                onClick={() => {
                  stopListening();
                  setIsVoiceModalOpen(false);
                  if (saveAllChanges) saveAllChanges(true);
                }}
                className="p-1.5 rounded-full hover:bg-white/10 text-white/80 hover:text-white transition-all cursor-pointer"
                title={language === 'th' ? 'ปิดหน้าต่าง' : 'Close'}
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-5 gap-6 bg-slate-50/50">
              
              {/* Left Column: Controls & Mode Selection */}
              <div className="lg:col-span-2 flex flex-col gap-4">
                
                {/* Mode Selector */}
                <div className="bg-white p-4.5 rounded-2xl border border-slate-100 shadow-xs">
                  <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block mb-2">
                    {language === 'th' ? 'โหมดการเช็คชื่อ' : 'ROLL-CALL MODE'}
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        stopListening();
                        setVoiceMode('sequential');
                        setSeqIndex(0);
                      }}
                      className={`py-2.5 px-3 rounded-xl text-xs font-black transition-all flex flex-col items-center gap-1.5 border cursor-pointer ${
                        voiceMode === 'sequential'
                          ? 'bg-violet-50 text-violet-700 border-violet-200 shadow-xs'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <UserCheck size={16} />
                      <span>{language === 'th' ? 'ทีละคน (เรียงเลขที่)' : 'Sequential'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        stopListening();
                        setVoiceMode('continuous');
                      }}
                      className={`py-2.5 px-3 rounded-xl text-xs font-black transition-all flex flex-col items-center gap-1.5 border cursor-pointer ${
                        voiceMode === 'continuous'
                          ? 'bg-violet-50 text-violet-700 border-violet-200 shadow-xs'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <Sparkles size={16} />
                      <span>{language === 'th' ? 'พูดอิสระ (รวดเดียว)' : 'Continuous'}</span>
                    </button>
                  </div>
                </div>

                {/* Microphone Controls */}
                <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs flex flex-col items-center text-center gap-4">
                  
                  {/* Status Indicator / Pulse */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={isListening ? stopListening : startListening}
                      className={`w-16 h-16 rounded-full flex items-center justify-center transition-all cursor-pointer shadow-lg hover:scale-105 active:scale-95 ${
                        isListening
                          ? 'bg-red-500 hover:bg-red-600 text-white ring-8 ring-red-100 animate-pulse'
                          : 'bg-violet-600 hover:bg-violet-700 text-white ring-8 ring-violet-100'
                      }`}
                    >
                      {isListening ? <Mic size={28} /> : <MicOff size={28} />}
                    </button>
                    {isListening && (
                      <span className="absolute -top-1 -right-1 flex h-4 w-4">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-4 w-4 bg-emerald-500"></span>
                      </span>
                    )}
                  </div>

                  <div>
                    <h4 className="text-sm font-black text-slate-700">
                      {isListening 
                        ? (language === 'th' ? 'ไมโครโฟนกำลังทำงาน...' : 'Microphone is listening...')
                        : (language === 'th' ? 'ปิดไมโครโฟนอยู่' : 'Microphone is off')}
                    </h4>
                    <p className="text-xs text-slate-400 mt-1">
                      {isListening 
                        ? (language === 'th' ? 'กำลังฟังเสียงของคุณ...' : 'Speak your command now...')
                        : (language === 'th' ? 'คลิกปุ่มเพื่อเริ่มบันทึกเสียง' : 'Click the button to start')}
                    </p>
                  </div>

                  {/* Settings / TTS Toggle */}
                  <div className="w-full pt-3 border-t border-slate-100 flex items-center justify-between text-left">
                    <span className="text-xs font-bold text-slate-500 flex items-center gap-1">
                      {isTtsEnabled ? <Volume2 size={15} className="text-violet-600" /> : <VolumeX size={15} className="text-slate-400" />}
                      <span>{language === 'th' ? 'อ่านชื่อนักเรียนออกเสียง (TTS)' : 'Voice Reader (TTS)'}</span>
                    </span>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isTtsEnabled}
                        onChange={(e) => setIsTtsEnabled(e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-violet-600"></div>
                    </label>
                  </div>

                </div>

                {/* Voice Guides */}
                <div className="bg-slate-100/80 p-4.5 rounded-2xl border border-slate-200/50 flex flex-col gap-2.5">
                  <div className="flex items-center gap-1 text-slate-700 font-bold text-xs">
                    <HelpCircle size={14} className="text-slate-500" />
                    <span>{language === 'th' ? 'คำสั่งเสียงที่รองรับ' : 'Supported Commands'}</span>
                  </div>
                  
                  {voiceMode === 'sequential' ? (
                    <div className="text-[11px] text-slate-600 space-y-1.5">
                      <div className="flex justify-between border-b border-slate-200/40 pb-1">
                        <span className="font-medium">{language === 'th' ? 'เช็คว่ามาเรียน:' : 'Mark Present:'}</span>
                        <span className="font-bold text-emerald-600">"มา" / "มาครับ" / "มาค่ะ"</span>
                      </div>
                      <div className="flex justify-between border-b border-slate-200/40 pb-1">
                        <span className="font-medium">{language === 'th' ? 'เช็คว่าสาย:' : 'Mark Late:'}</span>
                        <span className="font-bold text-amber-600">"สาย" / "มาสาย"</span>
                      </div>
                      <div className="flex justify-between border-b border-slate-200/40 pb-1">
                        <span className="font-medium">{language === 'th' ? 'เช็คว่าขาดเรียน:' : 'Mark Absent:'}</span>
                        <span className="font-bold text-red-600">"ขาด" / "ขาดเรียน"</span>
                      </div>
                      <div className="flex justify-between border-b border-slate-200/40 pb-1">
                        <span className="font-medium">{language === 'th' ? 'เช็คว่าลา:' : 'Mark Excused:'}</span>
                        <span className="font-bold text-blue-600">"ลา" / "ป่วย" / "ลากิจ"</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="font-medium">{language === 'th' ? 'คำสั่งควบคุม:' : 'Control:'}</span>
                        <span className="font-bold text-slate-600">"ข้าม" / "ย้อนกลับ"</span>
                      </div>
                    </div>
                  ) : (
                    <div className="text-[11px] text-slate-600 space-y-1.5">
                      <div className="bg-white p-2 rounded-lg border border-slate-200/30 text-center italic text-slate-500 leading-normal">
                        {language === 'th' 
                          ? 'พูดคำสั่งต่อเนื่องรวดเดียวตามเลขที่หรือชื่อได้ทันที ระบบจะตรวจสอบโดยอัตโนมัติ' 
                          : 'Speak continuously including student roll numbers or names.'}
                      </div>
                      <div className="space-y-1">
                        <p className="font-medium text-slate-500 text-[10px]">{language === 'th' ? 'ตัวอย่างที่พูดได้:' : 'Examples:'}</p>
                        <p className="font-bold text-slate-700">"เลขที่ 5 มาครับ"</p>
                        <p className="font-bold text-slate-700">"สมบัติ ขาดเรียนค่ะ"</p>
                        <p className="font-bold text-slate-700">"เลขที่สิบสาม มาสายครับ"</p>
                      </div>
                    </div>
                  )}
                </div>

              </div>

              {/* Right Column: Interaction Arena & Logs */}
              <div className="lg:col-span-3 flex flex-col gap-4">
                
                {/* Active Interaction Area */}
                <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-xs flex-1 flex flex-col justify-between min-h-[300px]">
                  
                  {voiceMode === 'sequential' ? (
                    filteredStudents[seqIndex] ? (
                      <div className="flex-1 flex flex-col justify-between">
                        
                        {/* Student Info Dashboard Card */}
                        <div className="flex flex-col items-center text-center mt-2">
                          <div className="relative">
                            <StudentAvatar student={filteredStudents[seqIndex]} size="lg" />
                            <div className="absolute -bottom-1.5 -right-1.5 bg-violet-600 text-white text-[11px] font-black w-7 h-7 rounded-full flex items-center justify-center border-2 border-white shadow-xs">
                              {filteredStudents[seqIndex].rollNo}
                            </div>
                          </div>
                          <h4 className="text-lg font-black text-slate-800 mt-4">
                            {filteredStudents[seqIndex].name}
                          </h4>
                          <p className="text-xs text-slate-400 font-semibold mt-0.5">
                            {language === 'th' 
                              ? `รหัส: ${filteredStudents[seqIndex].studentId} — ห้องเรียน ${filteredStudents[seqIndex].classroom}`
                              : `ID: ${filteredStudents[seqIndex].studentId} — Room ${filteredStudents[seqIndex].classroom}`}
                          </p>

                          {/* Attendance Status preview badge */}
                          <div className="mt-4">
                            {(() => {
                              const currentStatus = filteredStudents[seqIndex].attendance[selectedDate];
                              if (!currentStatus) {
                                return (
                                  <span className="px-3 py-1 bg-slate-100 text-slate-500 rounded-full text-xs font-extrabold border border-slate-200">
                                    {language === 'th' ? 'ยังไม่ได้เช็ค' : 'Not Checked'}
                                  </span>
                                );
                              }
                              
                              if (currentStatus === 'present') {
                                return (
                                  <span className="px-3 py-1 bg-emerald-50 text-emerald-600 rounded-full text-xs font-extrabold border border-emerald-200">
                                    {language === 'th' ? '🟢 มาเรียน' : '🟢 Present'}
                                  </span>
                                );
                              }
                              if (currentStatus === 'late') {
                                return (
                                  <span className="px-3 py-1 bg-amber-50 text-amber-600 rounded-full text-xs font-extrabold border border-amber-200">
                                    {language === 'th' ? '🟡 มาสาย' : '🟡 Late'}
                                  </span>
                                );
                              }
                              if (currentStatus === 'absent') {
                                return (
                                  <span className="px-3 py-1 bg-rose-50 text-rose-600 rounded-full text-xs font-extrabold border border-rose-200">
                                    {language === 'th' ? '🔴 ขาดเรียน' : '🔴 Absent'}
                                  </span>
                                );
                              }
                              if (currentStatus === 'excused') {
                                return (
                                  <span className="px-3 py-1 bg-blue-50 text-blue-600 rounded-full text-xs font-extrabold border border-blue-200">
                                    {language === 'th' ? '🔵 ลา' : '🔵 Excused'}
                                  </span>
                                );
                              }
                              return null;
                            })()}
                          </div>
                        </div>

                        {/* Interactive Buttons for manual adjustment click support */}
                        <div className="mt-6">
                          <div className="grid grid-cols-4 gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                updateAttendance(filteredStudents[seqIndex].id, selectedDate, 'present');
                                playSound('success');
                                addVoiceLog(language === 'th' ? `🟢 คลิกเช็ค: ${filteredStudents[seqIndex].name} -> มาเรียน` : `🟢 Click checked: ${filteredStudents[seqIndex].name} -> Present`, true);
                                moveToIndex(seqIndex + 1);
                              }}
                              className="py-2 px-1 bg-emerald-50 hover:bg-emerald-100/80 text-emerald-700 border border-emerald-200 rounded-xl text-[10px] font-black text-center transition-all cursor-pointer"
                            >
                              {language === 'th' ? 'มาเรียน' : 'Present'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                updateAttendance(filteredStudents[seqIndex].id, selectedDate, 'late');
                                playSound('warn');
                                addVoiceLog(language === 'th' ? `🟡 คลิกเช็ค: ${filteredStudents[seqIndex].name} -> สาย` : `🟡 Click checked: ${filteredStudents[seqIndex].name} -> Late`, true);
                                moveToIndex(seqIndex + 1);
                              }}
                              className="py-2 px-1 bg-amber-50 hover:bg-amber-100/80 text-amber-700 border border-amber-200 rounded-xl text-[10px] font-black text-center transition-all cursor-pointer"
                            >
                              {language === 'th' ? 'สาย' : 'Late'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                updateAttendance(filteredStudents[seqIndex].id, selectedDate, 'absent');
                                playSound('error');
                                addVoiceLog(language === 'th' ? `🔴 คลิกเช็ค: ${filteredStudents[seqIndex].name} -> ขาดเรียน` : `🔴 Click checked: ${filteredStudents[seqIndex].name} -> Absent`, true);
                                moveToIndex(seqIndex + 1);
                              }}
                              className="py-2 px-1 bg-rose-50 hover:bg-rose-100/80 text-rose-700 border border-rose-200 rounded-xl text-[10px] font-black text-center transition-all cursor-pointer"
                            >
                              {language === 'th' ? 'ขาดเรียน' : 'Absent'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                updateAttendance(filteredStudents[seqIndex].id, selectedDate, 'excused');
                                playSound('warn');
                                addVoiceLog(language === 'th' ? `🔵 คลิกเช็ค: ${filteredStudents[seqIndex].name} -> ลา` : `🔵 Click checked: ${filteredStudents[seqIndex].name} -> Excused`, true);
                                moveToIndex(seqIndex + 1);
                              }}
                              className="py-2 px-1 bg-blue-50 hover:bg-blue-100/80 text-blue-700 border border-blue-200 rounded-xl text-[10px] font-black text-center transition-all cursor-pointer"
                            >
                              {language === 'th' ? 'ลา' : 'Excused'}
                            </button>
                          </div>
                        </div>

                        {/* Pagination & Navigation controls */}
                        <div className="flex items-center justify-between border-t border-slate-100 pt-4 mt-4">
                          <button
                            type="button"
                            disabled={seqIndex === 0}
                            onClick={() => moveToIndex(seqIndex - 1)}
                            className="p-2 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer flex items-center gap-1 text-xs font-bold transition-all"
                          >
                            <ArrowLeft size={13} />
                            <span>{language === 'th' ? 'ย้อนกลับ' : 'Previous'}</span>
                          </button>
                          
                          <span className="text-xs font-extrabold text-slate-500">
                            {seqIndex + 1} / {filteredStudents.length}
                          </span>

                          <button
                            type="button"
                            disabled={seqIndex === filteredStudents.length - 1}
                            onClick={() => moveToIndex(seqIndex + 1)}
                            className="p-2 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer flex items-center gap-1 text-xs font-bold transition-all"
                          >
                            <span>{language === 'th' ? 'ข้ามไป' : 'Skip'}</span>
                            <ChevronRight size={13} />
                          </button>
                        </div>

                      </div>
                    ) : (
                      <div className="flex-1 flex flex-col items-center justify-center text-slate-400 text-center p-8">
                        <AlertCircle size={36} className="text-slate-300 mb-2" />
                        <p className="text-xs font-bold">{language === 'th' ? 'ไม่มีนักเรียนในรายชื่อคัดกรองขณะนี้' : 'No students matching the criteria'}</p>
                      </div>
                    )
                  ) : (
                    // Continuous Free Speech visualizer
                    <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
                      <div className="relative w-24 h-24 flex items-center justify-center mb-5">
                        <div className={`absolute inset-0 rounded-full bg-violet-100/50 ${isListening ? 'animate-ping scale-150 duration-1000' : ''}`}></div>
                        <div className={`absolute inset-2 rounded-full bg-violet-200/50 ${isListening ? 'animate-ping scale-110 duration-1000 delay-150' : ''}`}></div>
                        <div className="relative w-14 h-14 bg-[#A793F5] text-white rounded-full flex items-center justify-center">
                          <Mic size={24} className={isListening ? 'animate-bounce' : ''} />
                        </div>
                      </div>
                      
                      <h4 className="text-base font-black text-slate-800">
                        {language === 'th' ? 'โหมดเช็คชื่อแบบพูดรวดเดียวอย่างต่อเนื่อง' : 'Continuous Speech Roll-Call'}
                      </h4>
                      <p className="text-xs text-slate-500 leading-normal max-w-sm mt-2">
                        {language === 'th' 
                          ? 'คุณครูสามารถพูดประโยคติดต่อกันไปได้เรื่อยๆ โดยระบบจะค้นหาเลขที่หรือชื่อนักเรียนพร้อมสถานะ และบันทึกข้อมูลให้อัตโนมัติทันที!' 
                          : 'Speak naturally! The AI parses the name/roll and marks attendance in real-time.'}
                      </p>
                    </div>
                  )}

                </div>

                {/* Live Transcript / Speech logs */}
                <div className="bg-slate-900 text-slate-200 p-4.5 rounded-2xl flex flex-col h-[180px] shadow-sm font-mono text-[11px]">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2 mb-2">
                    <span className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider">
                      {language === 'th' ? '🎙️ เสียงที่ได้ยินล่าสุด' : '🎙️ LIVE SPEECH STREAM'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setVoiceLogs([])}
                      className="text-[9px] text-violet-400 hover:text-violet-300 font-bold uppercase tracking-wider cursor-pointer transition-all"
                    >
                      {language === 'th' ? 'ล้างประวัติ' : 'CLEAR'}
                    </button>
                  </div>

                  <div className="text-emerald-400 font-bold h-7 truncate text-xs pb-1 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                    <span>{lastSpeechInput ? `"${lastSpeechInput}"` : (language === 'th' ? '...เริ่มพูดเพื่อทดสอบ...' : '...waiting for voice input...')}</span>
                  </div>

                  <div className="flex-1 overflow-y-auto space-y-1.5 scrollbar-thin scrollbar-thumb-slate-800 pr-1 select-all">
                    {voiceLogs.length === 0 ? (
                      <div className="text-slate-500 italic text-center pt-6">
                        {language === 'th' ? 'ประวัติการดำเนินการเช็คชื่อด้วยเสียงจะแสดงที่นี่' : 'History of recognized updates will stream here'}
                      </div>
                    ) : (
                      voiceLogs.map(log => (
                        <div key={log.id} className="flex items-start gap-1.5 leading-normal">
                          <span className="text-slate-500 font-normal shrink-0">[{log.time}]</span>
                          <span className={log.success ? 'text-slate-200 font-medium' : 'text-slate-400 italic'}>
                            {log.text}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

              </div>

            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-100 flex justify-between items-center px-6">
              <p className="text-[10px] text-slate-400 font-bold">
                {language === 'th'
                  ? '💡 เคล็ดลับ: พูด "ข้าม" เพื่อผ่านคนนี้ หรือพูด "ย้อนกลับ" เพื่อแก้ไขคนก่อนหน้า'
                  : '💡 Tip: Say "skip" to pass a student, or "back" to edit the previous student.'}
              </p>
              
              <button
                type="button"
                onClick={() => {
                  stopListening();
                  setIsVoiceModalOpen(false);
                  if (saveAllChanges) saveAllChanges(true);
                }}
                className="py-2 px-5 bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-black rounded-xl transition-all cursor-pointer shadow-xs"
              >
                {language === 'th' ? 'เสร็จสิ้นและบันทึก' : 'Finished & Save'}
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Group Scan Attendance Modal */}
      {isGroupScanModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-fade-in no-print">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col border border-[#E2E8F0]">
            
            {/* Modal Header */}
            <div className="p-5 bg-[#A793F5] text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-white/10">
                  <QrCode size={20} className="text-white animate-pulse" />
                </div>
                <div>
                  <h3 className="text-lg font-black tracking-tight">
                    {language === 'th' ? 'ระบบสแกนเช็คชื่อแบบกลุ่มอัจฉริยะ' : 'Smart Group Attendance Scanner'}
                  </h3>
                  <p className="text-xs text-indigo-100 font-medium">
                    {language === 'th' 
                      ? `ห้องเรียน: ${selectedClassroom === 'all' ? 'ทุกห้องเรียน' : selectedClassroom} — วันที่: ${selectedDate}` 
                      : `Classroom: ${selectedClassroom === 'all' ? 'All Classes' : selectedClassroom} — Date: ${selectedDate}`}
                  </p>
                </div>
              </div>
              
              <button
                type="button"
                onClick={() => {
                  setIsGroupScanModalOpen(false);
                  if (saveAllChanges) saveAllChanges(true);
                }}
                className="p-1.5 rounded-full hover:bg-white/10 text-white/80 hover:text-white transition-all cursor-pointer"
                title={language === 'th' ? 'ปิดหน้าต่าง' : 'Close'}
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-5 gap-6 bg-slate-50/50">
              
              {/* Left Column: Controls & Scanner Simulation */}
              <div className="lg:col-span-2 flex flex-col gap-4">
                
                {/* Status selector to assign on scan */}
                <div className="bg-white p-4.5 rounded-2xl border border-slate-100 shadow-xs">
                  <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block mb-2">
                    {language === 'th' ? 'สถานะที่จะบันทึกเมื่อสแกน' : 'MARK STATUS ON SCAN'}
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setScanStatus('present')}
                      className={`py-2 px-3 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 border cursor-pointer ${
                        scanStatus === 'present'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 shadow-xs'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                      <span>{language === 'th' ? 'มาเรียน' : 'Present'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setScanStatus('late')}
                      className={`py-2 px-3 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 border cursor-pointer ${
                        scanStatus === 'late'
                          ? 'bg-amber-50 text-amber-700 border-amber-200 shadow-xs'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                      <span>{language === 'th' ? 'มาสาย' : 'Late'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setScanStatus('absent')}
                      className={`py-2 px-3 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 border cursor-pointer ${
                        scanStatus === 'absent'
                          ? 'bg-rose-50 text-rose-700 border-rose-200 shadow-xs'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <span className="w-2 h-2 rounded-full bg-rose-500"></span>
                      <span>{language === 'th' ? 'ขาดเรียน' : 'Absent'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setScanStatus('excused')}
                      className={`py-2 px-3 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 border cursor-pointer ${
                        scanStatus === 'excused'
                          ? 'bg-blue-50 text-blue-700 border-blue-200 shadow-xs'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                      <span>{language === 'th' ? 'ลา' : 'Excused'}</span>
                    </button>
                  </div>
                </div>

                {/* Simulated Camera Viewfinder */}
                <div className="bg-slate-900 p-4 rounded-2xl border border-slate-800 shadow-lg flex flex-col items-center relative overflow-hidden group min-h-[200px]">
                  {/* Grid background / viewfinder markings */}
                  <div className="absolute inset-0 border-8 border-slate-900/40 pointer-events-none flex items-center justify-center">
                    <div className="w-11/12 h-5/6 border border-dashed border-indigo-500/30 rounded-xl relative">
                      {/* Laser Line */}
                      <div className="absolute left-0 right-0 h-0.5 bg-indigo-500/80 shadow-[0_0_8px_#6366F1] animate-bounce" style={{ top: '35%' }} />
                    </div>
                  </div>

                  {/* QR scanning info / simulation state */}
                  <div className="relative z-10 flex flex-col items-center text-center justify-center h-full py-6">
                    <div className="w-14 h-14 bg-[#A793F5] text-white rounded-full flex items-center justify-center mb-3">
                      <QrCode size={24} className="animate-pulse" />
                    </div>
                    <h4 className="text-xs font-black text-slate-100">
                      {language === 'th' ? 'กล้องสแกนคิวอาร์โค้ดพร้อมทำงาน' : 'QR Scan Viewfinder Active'}
                    </h4>
                    <p className="text-[10px] text-slate-400 mt-1 max-w-xs">
                      {language === 'th' 
                        ? 'ถือบัตรนักเรียนเพื่อสแกนรหัสผ่านหน้ากล้องได้ทันที' 
                        : 'Hold ID card in front of camera to register instantly.'}
                    </p>

                    <button
                      type="button"
                      onClick={handleSimulatedCameraScan}
                      className="mt-4 px-4 py-2 bg-indigo-500 hover:bg-indigo-600 active:scale-95 text-white text-[10px] font-black rounded-xl cursor-pointer transition-all uppercase tracking-wider flex items-center gap-1 shadow-md border border-indigo-400"
                    >
                      <Sparkles size={11} />
                      <span>{language === 'th' ? '📸 สแกนบัตรนักเรียน' : '📸 Simulate Scanner Beep'}</span>
                    </button>
                  </div>
                </div>

                {/* Keyboard / Manual Input */}
                <div className="bg-white p-4.5 rounded-2xl border border-slate-100 shadow-xs">
                  <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block mb-1.5">
                    {language === 'th' ? 'หรือคีย์ข้อมูลผ่านแป้นพิมพ์' : 'OR MANUAL ENTRY'}
                  </span>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (scanInput) {
                        handleScan(scanInput);
                      }
                    }}
                    className="flex gap-1.5"
                  >
                    <input
                      type="text"
                      value={scanInput}
                      onChange={(e) => setScanInput(e.target.value)}
                      placeholder={language === 'th' ? 'รหัสนักเรียน เลขที่ หรือชื่อ...' : 'ID, roll no or name...'}
                      className="flex-1 bg-slate-50 text-xs font-bold text-slate-700 p-2.5 rounded-xl border border-slate-100 focus:ring-1 focus:ring-indigo-500 outline-none"
                    />
                    <button
                      type="submit"
                      className="py-2.5 px-4 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-black transition-all cursor-pointer"
                    >
                      {language === 'th' ? 'สแกน' : 'Scan'}
                    </button>
                  </form>

                  {/* Feedback Flash Alert */}
                  {scanSuccessAlert && (
                    <div className="mt-3 bg-emerald-50 border border-emerald-100 text-emerald-800 p-2.5 rounded-xl text-[10px] font-bold leading-normal flex items-center gap-1.5 animate-fade-in">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping"></span>
                      <span>
                        {language === 'th' 
                          ? `✓ สแกนสำเร็จ: เลขที่ ${scanSuccessAlert.rollNo} • ${scanSuccessAlert.name} (${scanSuccessAlert.status === 'present' ? 'มาเรียน' : scanSuccessAlert.status === 'late' ? 'มาสาย' : scanSuccessAlert.status === 'absent' ? 'ขาดเรียน' : 'ลา'})`
                          : `✓ Checked No.${scanSuccessAlert.rollNo} ${scanSuccessAlert.name} as ${scanSuccessAlert.status}`}
                      </span>
                    </div>
                  )}

                  {scanErrorAlert && (
                    <div className="mt-3 bg-rose-50 border border-rose-100 text-rose-800 p-2.5 rounded-xl text-[10px] font-bold leading-normal flex items-center gap-1.5 animate-fade-in">
                      <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse"></span>
                      <span>{scanErrorAlert}</span>
                    </div>
                  )}
                </div>

              </div>

              {/* Right Column: Live Session Scanned list */}
              <div className="lg:col-span-3 flex flex-col gap-4">
                
                <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs flex-1 flex flex-col min-h-[300px]">
                  
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-3">
                    <div>
                      <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider">
                        {language === 'th' ? 'รายชื่อที่เช็คชื่อสำเร็จแล้วรอบนี้' : 'SCANNED IN THIS SESSION'}
                      </h4>
                      <p className="text-[10px] text-slate-400 font-bold mt-0.5">
                        {language === 'th' 
                          ? `ทั้งหมด ${scannedSessionList.length} คน` 
                          : `${scannedSessionList.length} students total`}
                      </p>
                    </div>

                    {scannedSessionList.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setScannedSessionList([]);
                        }}
                        className="text-[10px] font-black text-rose-600 hover:text-rose-700 cursor-pointer"
                      >
                        {language === 'th' ? 'ล้างรายการ' : 'Clear List'}
                      </button>
                    )}
                  </div>

                  {/* Scanned Items list */}
                  <div className="flex-1 overflow-y-auto max-h-[320px] space-y-2 pr-1 scrollbar-thin">
                    {scannedSessionList.length === 0 ? (
                      <div className="flex flex-col items-center justify-center text-center py-16 text-slate-400">
                        <QrCode size={36} className="text-slate-200 mb-2" />
                        <p className="text-xs font-bold">
                          {language === 'th' ? 'ยังไม่มีรายชื่อสแกนเช็คชื่อรอบนี้' : 'No scans registered in this session yet'}
                        </p>
                        <p className="text-[10px] text-slate-400 max-w-xs mt-1 leading-normal">
                          {language === 'th' 
                            ? 'กดสแกนบัตรหรือคีย์ข้อมูลด้านซ้ายเพื่อทดสอบ' 
                            : 'Click simulate scanning or search student ID above to check in.'}
                        </p>
                      </div>
                    ) : (
                      scannedSessionList.map((item, idx) => (
                        <div 
                          key={item.id} 
                          className="flex items-center justify-between p-2.5 rounded-xl border border-slate-100 bg-slate-50/50 hover:bg-white hover:shadow-xs transition-all animate-fade-in"
                        >
                          <div className="flex items-center gap-2.5">
                            <StudentAvatar student={item.student} size="sm" />
                            <div>
                              <div className="text-xs font-extrabold text-slate-700">
                                {item.student.name}
                              </div>
                              <div className="text-[9.5px] text-slate-400 font-bold">
                                {language === 'th' 
                                  ? `เลขที่ ${item.student.rollNo} • ID: ${item.student.studentId || '-'}`
                                  : `No. ${item.student.rollNo} • ID: ${item.student.studentId || '-'}`}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <span className="text-[9px] font-mono text-slate-400 font-medium">
                              {item.scannedAt}
                            </span>
                            
                            {/* Status label / change helper */}
                            <select
                              value={item.student.attendance[selectedDate] || 'present'}
                              onChange={(e) => {
                                const newStat = e.target.value as AttendanceStatus;
                                updateAttendance(item.student.id, selectedDate, newStat);
                                // update locally too
                                const updatedList = scannedSessionList.map(s => 
                                  s.student.id === item.student.id ? { ...s, status: newStat } : s
                                );
                                setScannedSessionList(updatedList);
                                if (saveAllChanges) saveAllChanges(true);
                                playSound('success');
                              }}
                              className={`text-[10px] font-black rounded-lg border px-1.5 py-0.5 outline-none cursor-pointer ${
                                item.status === 'present' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                                item.status === 'late' ? 'bg-amber-50 text-amber-700 border-amber-200' :
                                item.status === 'absent' ? 'bg-rose-50 text-rose-700 border-rose-200' :
                                'bg-blue-50 text-blue-700 border-blue-200'
                              }`}
                            >
                              <option value="present">{language === 'th' ? '🟢 มา' : '🟢 Present'}</option>
                              <option value="late">{language === 'th' ? '🟡 สาย' : '🟡 Late'}</option>
                              <option value="absent">{language === 'th' ? '🔴 ขาด' : '🔴 Absent'}</option>
                              <option value="excused">{language === 'th' ? '🔵 ลา' : '🔵 Excused'}</option>
                            </select>

                            {/* Quick undo/delete check icon */}
                            <button
                              type="button"
                              onClick={() => {
                                // delete from session list and revert to present / not checked
                                const updatedList = scannedSessionList.filter(s => s.student.id !== item.student.id);
                                setScannedSessionList(updatedList);
                                playSound('warn');
                              }}
                              className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all cursor-pointer"
                              title={language === 'th' ? 'ลบรายชื่ออกจากคิวเช็คชื่อรอบนี้' : 'Remove from scan history'}
                            >
                              <X size={14} />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Manual search addition helper */}
                  <div className="mt-4 pt-3 border-t border-slate-100">
                    <span className="text-[10px] text-slate-400 font-bold block mb-2 uppercase tracking-wider">
                      {language === 'th' ? 'รายชื่อด่วนในห้องเรียนนี้ (คลิกเพื่อเช็คชื่อทันที)' : 'ROSTER QUICK SCAN (CLICK TO MARK)'}
                    </span>
                    <div className="flex flex-wrap gap-1.5 max-h-[100px] overflow-y-auto pr-1">
                      {students
                        .filter(s => selectedClassroom === 'all' || s.className === selectedClassroom)
                        .slice(0, 15)
                        .map(s => {
                          const isAlreadyScanned = scannedSessionList.some(item => item.student.id === s.id);
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => handleScan(s.studentId || s.rollNo?.toString() || s.name)}
                              className={`text-[10px] px-2 py-1 rounded-lg border font-medium transition-all cursor-pointer ${
                                isAlreadyScanned 
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 font-bold'
                                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                              }`}
                            >
                              {s.rollNo}. {s.name}
                            </button>
                          );
                        })}
                    </div>
                  </div>

                </div>

              </div>

            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-100 flex justify-between items-center px-6">
              <p className="text-[10px] text-slate-400 font-bold">
                {language === 'th'
                  ? '💡 ประโยชน์: สามารถนำเครื่องสแกนบาร์โค้ดทั่วไปมาต่อพ่วง คีย์ข้อมูลเข้าช่องป้อนรหัสแบบอัตโนมัติได้ทันที'
                  : '💡 Info: Works seamlessly with external physical barcode/QR scanners connected via USB/Bluetooth.'}
              </p>
              
              <button
                type="button"
                onClick={() => {
                  setIsGroupScanModalOpen(false);
                  if (saveAllChanges) saveAllChanges(true);
                }}
                className="py-2.5 px-6 bg-slate-800 hover:bg-slate-950 text-white text-xs font-black rounded-xl transition-all cursor-pointer shadow-md"
              >
                {language === 'th' ? 'เสร็จสิ้นและปิดกล้อง' : 'Finished & Close'}
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
