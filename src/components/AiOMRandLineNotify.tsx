import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Student, Assignment } from '../types';
import { 
  QrCode, 
  Sparkles, 
  Send, 
  Upload, 
  CheckCircle, 
  AlertTriangle, 
  Settings, 
  FileSpreadsheet, 
  ExternalLink,
  Smartphone, 
  MessageSquare, 
  Database, 
  Bot, 
  Eye, 
  Bell, 
  Check, 
  FileText,
  BadgeAlert,
  HelpCircle,
  Clock,
  ShieldCheck,
  UserCheck,
  Camera,
  Printer,
  BarChart3,
  Sliders,
  Percent,
  Award,
  ShieldAlert
} from 'lucide-react';
import { Language } from '../lib/translations';
import OmrCameraModal from './OmrCameraModal';
import ItemAnalysisView from './ItemAnalysisView';

interface AiOMRandLineNotifyProps {
  students: Student[];
  assignments: Assignment[];
  updateStudentScore: (studentId: string, assignmentId: string, score: number) => void;
  updateAttendance: (studentId: string, date: string, status: 'present' | 'absent' | 'late' | 'excused') => void;
  language: Language;
  onTriggerGlobalPush: (message: string, studentName: string, riskType: string, studentId: string) => void;
  updateStudentAssignmentStatus: (studentId: string, assignmentId: string, status: any) => void;
  saveAllChanges?: (silent?: boolean) => void;
}

export default function AiOMRandLineNotify({
  students,
  assignments,
  updateStudentScore,
  updateAttendance,
  language,
  onTriggerGlobalPush,
  updateStudentAssignmentStatus,
  saveAllChanges
}: AiOMRandLineNotifyProps) {
  const [activeSubTab, setActiveSubTab] = useState<'grading' | 'analysis'>('grading');
  
  // Tab 1: LINE Integration states
  const [lineToken, setLineToken] = useState('ln_notify_sec_4a3bc99d...df8831');
  const [lineOaId, setLineOaId] = useState('@scoreup_class_oa');
  const [isLineConnected, setIsLineConnected] = useState(true);
  const [isLineLoading, setIsLineLoading] = useState(false);
  const [lineStatusMsg, setLineStatusMsg] = useState('');
  
  // Chat simulator queue
  const [lineLogs, setLineLogs] = useState<Array<{ id: string; time: string; text: string; success: boolean }>>([
    { id: '1', time: '09:00 AM', text: 'LINE Official Account online. Webhook ready.', success: true },
    { id: '2', time: '09:12 AM', text: '[LINE Notify] ซิงค์กับกลุ่ม "ครูปวีณา ห้อง ม.4/1" เรียบร้อยแล้ว', success: true }
  ]);
  const [customMsgText, setCustomMsgText] = useState('');

  // Tab 2: AI OMR Scanner states
  const [selectedAsmId, setSelectedAsmId] = useState(assignments[0]?.id || '');
  const [selectedClassroom, setSelectedClassroom] = useState('ม.4/2');
  const [isScanning, setIsScanning] = useState(false);
  const [scanStep, setScanStep] = useState<null | 'idle' | 'uploading' | 'processing' | 'completed'>('idle');
  const [scanProgress, setScanProgress] = useState(0);
  const [scannedFilesCount, setScannedFilesCount] = useState(0);
  const [omrResults, setOmrResults] = useState<Array<{
    studentId: string;
    studentName: string;
    rollNo: number;
    sheetCode: string;
    scanConfidence: number;
    answersList: string[]; // e.g. "A","B","C","A"...
    scoreEvaluated: number;
    maxPoints: number;
    parsedDate: string;
    status: 'success' | 'warning' | 'error';
  }>>([]);
  const [isOMRSaved, setIsOMRSaved] = useState(false);
  const [isRealCameraOpen, setIsRealCameraOpen] = useState(false);
  const [omrCreatorTab, setOmrCreatorTab] = useState<'designer' | 'generator'>('designer');
  const [showAnswersOnSheet, setShowAnswersOnSheet] = useState<boolean>(false);
  const [omrSheetLanguage, setOmrSheetLanguage] = useState<'th' | 'en'>('th');

  // Dynamic scaling states for pixel-perfect responsive OMR sheet preview without empty gaps or clipping
  const [omrScale, setOmrScale] = useState(1);
  const [omrHeight, setOmrHeight] = useState<number | string>('auto');
  const omrContainerRef = useRef<HTMLDivElement>(null);
  const omrInnerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = omrContainerRef.current;
    const inner = omrInnerRef.current;
    if (!container || !inner) return;

    const handleResize = () => {
      const containerWidth = container.getBoundingClientRect().width;
      const targetWidth = 650; // High fidelity OMR template base width
      const s = containerWidth < targetWidth ? containerWidth / targetWidth : 1;
      setOmrScale(s);
      
      if (s < 1) {
        const innerHeight = inner.getBoundingClientRect().height;
        setOmrHeight(innerHeight * s);
      } else {
        setOmrHeight('auto');
      }
    };

    handleResize();

    const observer = new ResizeObserver(handleResize);
    observer.observe(container);
    observer.observe(inner);

    return () => {
      observer.disconnect();
    };
  }, []);

  // Tab 3: SSO Integration states
  const [ssoProvider, setSsoProvider] = useState<'none' | 'google' | 'microsoft' | 'line'>('none');
  const [ssoLoading, setSsoLoading] = useState(false);
  const [ssoUser, setSsoUser] = useState<null | { name: string; email: string; avatar: string; school: string }>(null);

  // Dynamic classrooms list matching active roster children
  const classesList = useMemo(() => {
    return Array.from(new Set(students.map(s => s.className))).filter(Boolean).sort();
  }, [students]);

  const activeAssignment = useMemo(() => {
    return assignments.find(a => a.id === selectedAsmId) || assignments[0];
  }, [assignments, selectedAsmId]);

  // Master Answer Key States (per assignment)
  const [numQuestions, setNumQuestions] = useState<number>(60);
  const [answerKey, setAnswerKey] = useState<Record<string, string>>({});

  // Pass/Fail Threshold (percent) & Score Adjustments
  const [passingThreshold, setPassingThreshold] = useState<number>(50);
  const [scoreAdjustment, setScoreAdjustment] = useState<'none' | 'plus1' | 'plus2' | 'curving'>('none');

  // Helper to compute adjusted score for an item
  const getAdjustedScore = (score: number, max: number) => {
    let finalScore = score;
    if (scoreAdjustment === 'plus1') {
      finalScore = score + 1;
    } else if (scoreAdjustment === 'plus2') {
      finalScore = score + 2;
    } else if (scoreAdjustment === 'curving') {
      // Find the maximum score achieved in the current scan set
      const topScore = omrResults.length > 0 
        ? Math.max(...omrResults.map(r => r.scoreEvaluated)) 
        : max;
      if (topScore > 0) {
        // Curve proportionally: scale so topScore becomes max possible points
        finalScore = Math.round(score * (max / topScore));
      }
    }
    // Clamp between 0 and max points
    return Math.max(0, Math.min(max, finalScore));
  };

  useEffect(() => {
    if (!selectedAsmId) return;
    const key = `omr_key_${selectedAsmId}`;
    const stored = localStorage.getItem(key);
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        if (parsed.answerKey) setAnswerKey(parsed.answerKey);
        if (parsed.numQuestions) setNumQuestions(parsed.numQuestions);
      } catch (err) {
        console.error("Failed to parse stored OMR settings:", err);
      }
    } else {
      // Build default answer key for this assignment
      const asmObj = assignments.find(a => a.id === selectedAsmId);
      const defaultLen = asmObj ? Math.min(asmObj.maxPoints, 60) : 60;
      const initialKey: Record<string, string> = {};
      for (let i = 1; i <= defaultLen; i++) {
        initialKey[String(i)] = ['A', 'B', 'C', 'D'][(i - 1) % 4];
      }
      setAnswerKey(initialKey);
      setNumQuestions(defaultLen);
    }
  }, [selectedAsmId, assignments]);

  const saveOmrConfigToStorage = (updatedKey: Record<string, string>, updatedNum: number) => {
    if (!selectedAsmId) return;
    const key = `omr_key_${selectedAsmId}`;
    localStorage.setItem(key, JSON.stringify({
      answerKey: updatedKey,
      numQuestions: updatedNum
    }));
  };

  // Filter children for OMR simulation matching
  const targetClassStudents = students.filter(s => s.className === selectedClassroom);

  // 1. LINE Notify Connector Simulate Action
  const handleConnectLine = (e: React.FormEvent) => {
    e.preventDefault();
    setIsLineLoading(true);
    setLineStatusMsg('');
    setTimeout(() => {
      setIsLineLoading(false);
      setIsLineConnected(true);
      setLineStatusMsg(language === 'th' ? '✓ เชื่อมต่อ LINE API สำเร็จ!' : '✓ Connected LINE API successfully!');
      setLineLogs(prev => [
        { 
          id: String(Date.now()), 
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), 
          text: `[LINE Notify] บัญชีครูเชื่อมต่อโทเค็นใหม่สำเร็จ (Token ID: ${lineToken.substring(0, 10)}...)`, 
          success: true 
        },
        ...prev
      ]);
    }, 1200);
  };

  const handleSendTestLineMessage = () => {
    if (!customMsgText.trim()) return;
    
    // Dispatch log entry
    setLineLogs(prev => [
      {
        id: String(Date.now()),
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        text: `[Broadcast] ${customMsgText}`,
        success: true
      },
      ...prev
    ]);
    
    setCustomMsgText('');
  };

  // Preset Alert Generators to LINE Group Chat
  const triggerLineAbsentBroadcast = (studentName: string, date: string) => {
    const text = language === 'th' 
      ? `🔔 แจ้งสัญญานเตือน (เช็คชื่อ): นักเรียน "ด.ช. ${studentName}" มีสถานะ [ขาดเรียน/Absence] ประจำวันที่ ${date} กรุณาตอบพฤติกรรมดูแลรักษา`
      : `🔔 Attendance Alert: Student "${studentName}" was marked [ABSENT] on ${date}. Guardian notification logged.`;
    
    setLineLogs(prev => [
      {
        id: String(Date.now()),
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        text,
        success: true
      },
      ...prev
    ]);
  };

  // 2. AI OMR Scanning simulation
  const handleOMREvalScan = () => {
    if (!selectedAsmId) return;
    setIsScanning(true);
    setScanStep('processing');
    setScanProgress(10);
    setIsOMRSaved(false);

    // Simulate stepping of scanner
    let current = 10;
    const interval = setInterval(() => {
      current += 22;
      setScanProgress(Math.min(100, current));
      if (current >= 100) {
        clearInterval(interval);
        
        const mappedResults = targetClassStudents.slice(0, 4).map((s, index) => {
          let scoreEvaluated = 0;
          const mockAnswers: string[] = [];
          for (let i = 1; i <= numQuestions; i++) {
            const correctAns = answerKey[String(i)] || 'A';
            // 75% chance of correct student choice
            const isCorrect = Math.random() < 0.78;
            const chosen = isCorrect ? correctAns : ['A', 'B', 'C', 'D'].find(c => c !== correctAns) || 'A';
            mockAnswers.push(chosen);
            if (chosen === correctAns) {
              scoreEvaluated++;
            }
          }
          const confidence = Math.round(92 + Math.random() * 7);

          return {
            studentId: s.id,
            studentName: s.name,
            rollNo: Number(s.rollNo || (index + 1)),
            sheetCode: `OMR-2026-${s.studentId}`,
            scanConfidence: confidence,
            answersList: mockAnswers,
            scoreEvaluated: scoreEvaluated,
            maxPoints: numQuestions,
            parsedDate: '2026-06-21',
            status: confidence > 95 ? ('success' as const) : ('warning' as const)
          };
        });

        setOmrResults(mappedResults);
        setIsScanning(false);
        setScanStep('completed');
        setScannedFilesCount(scannedFilesCount + 1);
      }
    }, 450);
  };

  // Save parsed OMR Marks to DB
  const handleSaveOMRGradesToDatabase = () => {
    if (omrResults.length === 0) return;
    
    omrResults.forEach(res => {
      const finalScore = getAdjustedScore(res.scoreEvaluated, res.maxPoints);
      updateStudentScore(res.studentId, selectedAsmId, finalScore);
    });

    setIsOMRSaved(true);
    
    // Simulated LINE broadcast of graded averages
    const totalAdjustedScore = omrResults.reduce((acc, curr) => acc + getAdjustedScore(curr.scoreEvaluated, curr.maxPoints), 0);
    const avgPercent = Math.round(
      (totalAdjustedScore / 
      omrResults.reduce((acc, curr) => acc + curr.maxPoints, 0)) * 100
    );

    let adjustmentMsg = '';
    if (scoreAdjustment === 'plus1') adjustmentMsg = ' (ปรับคะแนนพิเศษ +1 ทุกคน)';
    else if (scoreAdjustment === 'plus2') adjustmentMsg = ' (ปรับคะแนนพิเศษ +2 ทุกคน)';
    else if (scoreAdjustment === 'curving') adjustmentMsg = ' (ปรับคะแนนอิงกลุ่ม Curving ยืดคะแนนเต็ม)';

    setLineLogs(prev => [
      {
        id: String(Date.now()),
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        text: `🤖 [AI Auto-Grade] สแกนกระดาษคำตอบ OMR สำเร็จ ${omrResults.length} แผ่น${adjustmentMsg} คะแนนเฉลี่ยกลุ่มเรียนเท่ากับ ${avgPercent}% นำข้อมูลเข้าระบบสมุดคะแนนแล้ว`,
        success: true
      },
      ...prev
    ]);
  };

  // 3. SSO login selector function
  const handleSSOLoginTrigger = (provider: 'google' | 'microsoft' | 'line') => {
    setSsoLoading(true);
    setSsoProvider(provider);
    
    setTimeout(() => {
      setSsoLoading(false);
      setSsoUser({
        name: language === 'th' ? 'ครูปวีณา เกียรติสมบูรณ์' : 'Kru Paweena K.',
        email: 'paweena.k@cp.ac.th',
        avatar: 'KP',
        school: language === 'th' ? 'โรงเรียนชลราษฎรอำรุง' : 'Chonratsadoranruk High School'
      });
    }, 1500);
  };

  const handleSSOLogout = () => {
    setSsoUser(null);
    setSsoProvider('none');
  };

  // 4. AI Predictive insights simulator evaluation
  const runAIPredictionAnalysis = (student: Student) => {
    // Determine risk dynamic metrics
    const absentCount = Object.values(student.attendance).filter(a => a === 'absent').length;
    const scoresArray = Object.values(student.scores);
    const avgScore = scoresArray.length > 0 
      ? Math.round(scoresArray.reduce((acc, x) => acc + x, 0) / scoresArray.length) 
      : 70;

    let riskType = language === 'th' ? 'เสี่ยงพฤติกรรมการมีส่วนร่วม' : 'Engagement Risk Factor';
    let riskDesc = language === 'th' 
      ? `สัญญานเตือนเรื้อรัง: ด.ช. ${student.name} ขาดเรียนค้างสะสม ${absentCount} คาบ มีการหลีกเลี่ยงกิจกรรม`
      : `Struggling trends: Student has unexcused absences and declining lesson tallies.`;

    if (avgScore < 7) {
      riskType = language === 'th' ? 'เสี่ยงล้มเหลวทางการเรียนสะสม (Regression)' : 'Academic Regression Risk';
      riskDesc = language === 'th'
        ? `วิเคราะห์คะแนน: เกรดวิชาหลักตกลงมาอยู่ที่ ${avgScore} คะแนน ส่งใบงานล่าช้ากว่ากลุ่ม 3 รายการ`
        : `Performance dips: Average grade dipped significantly. Critical focus review scheduled.`;
    }

    // Trigger instant mobile smartphone push notification
    onTriggerGlobalPush(riskDesc, student.name, riskType, student.id);
  };

  return (
    <div className="space-y-6" id="ai-liaison-notify-portal">
      
      {/* Upper Module Banner */}
      <div className="relative bg-white/40 backdrop-blur-md p-4 sm:p-6 rounded-[2.5rem] border border-white/60 shadow-sm">
        <div className="pr-20 sm:pr-24 xl:pr-0">
          <h2 className="text-xl font-black text-[#4A4A68] mt-1 flex items-center gap-2">
            <Sparkles className="text-emerald-500" size={21} />
            <span>{language === 'th' ? 'ระบบตรวจข้อสอบ' : 'Exam Grading System'}</span>
          </h2>
          <p className="text-xs text-gray-400 mt-0.5 max-w-2xl">
            {language === 'th' 
              ? 'สแกนกระดาษคำตอบด้วย AI ทันที, เชื่อมต่อไลน์กลุ่มครูเพื่อวิเคราะห์พฤติกรรม, และทำ Single Sign-On เข้าสู่ระบบ' 
              : 'Scan bubble bubble sheets via smart camera, push attendance alerts to parents group, and toggle secure academic SSID logins.'}
          </p>
        </div>

        {/* SSO Status Container - absolutely positioned in the corner of the banner box */}
        <div className="absolute top-3 right-4 sm:top-5 sm:right-6 bg-white/50 backdrop-blur-md px-2 py-0.5 sm:px-2.5 sm:py-1 border border-white/80 rounded-full flex items-center gap-1.5 shadow-sm">
          {ssoUser ? (
            <div className="flex items-center gap-1.5 align-middle">
              <div className="w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-[#7C6CC7] text-[8px] sm:text-[9px] text-white font-extrabold flex items-center justify-center">
                {ssoUser.avatar}
              </div>
              <p className="text-[9px] sm:text-[10px] font-bold text-[#2D2D3A] max-w-[45px] sm:max-w-[100px] truncate">{ssoUser.name}</p>
              <button 
                onClick={handleSSOLogout}
                className="text-[8px] sm:text-[8.5px] text-gray-400 hover:text-red-500 font-extrabold px-1.5 py-0.5 border border-white/60 rounded-full cursor-pointer hover:bg-white/80 transition-colors"
               >
                {language === 'th' ? 'ออก' : 'End'}
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1 select-none">
              <button 
                onClick={() => handleSSOLoginTrigger('google')}
                className="px-1.5 sm:px-2 py-0.5 bg-[#FF8A65]/20 hover:bg-[#FF8A65]/30 border border-[#FF8A65]/30 rounded-full text-[8.5px] sm:text-[9.5px] font-black text-[#FF5722] cursor-pointer transition-colors"
              >
                <span className="hidden sm:inline">Google</span>
                <span className="sm:hidden">G</span>
              </button>
              <button 
                onClick={() => handleSSOLoginTrigger('microsoft')}
                className="px-1.5 sm:px-2 py-0.5 bg-[#64B5F6]/20 hover:bg-[#64B5F6]/30 border border-[#64B5F6]/30 text-[8.5px] sm:text-[9.5px] font-black text-[#0D47A1] rounded-full cursor-pointer transition-colors"
              >
                <span className="hidden sm:inline">Microsoft</span>
                <span className="sm:hidden">MS</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Sub-tab Selection Bar */}
      <div className="flex items-center gap-1.5 p-1 bg-slate-100/70 border border-slate-200/50 rounded-2xl max-w-md mb-2" id="grading-sub-tabs">
        <button
          onClick={() => setActiveSubTab('grading')}
          className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all duration-200 flex items-center justify-center gap-1.5 cursor-pointer border-0`}
          style={{ transform: 'none', background: activeSubTab === 'grading' ? '#2563EB' : 'transparent', color: activeSubTab === 'grading' ? '#FFFFFF' : '#475569' }}
        >
          <Camera size={14} />
          <span>{language === 'th' ? 'ตรวจข้อสอบ' : 'Grading & Notifications'}</span>
        </button>
        <button
          onClick={() => setActiveSubTab('analysis')}
          className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all duration-200 flex items-center justify-center gap-1.5 cursor-pointer border-0`}
          style={{ transform: 'none', background: activeSubTab === 'analysis' ? '#2563EB' : 'transparent', color: activeSubTab === 'analysis' ? '#FFFFFF' : '#475569' }}
        >
          <BarChart3 size={14} />
          <span>{language === 'th' ? 'วิเคราะห์ข้อสอบรายข้อ' : 'Item Analysis'}</span>
        </button>
      </div>

      {activeSubTab === 'grading' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Module A: AI OMR Answer Bubble sheet scanner */}
        <div className="lg:col-span-7 bg-white p-4 sm:p-6 rounded-3xl border border-[#F0EEFF] shadow-xs space-y-5" id="ai-omr-bubble-scanner">
          
          <div className="flex items-center justify-between border-b pb-3 border-gray-100">
            <h3 className="text-base font-black text-[#4A4A68] flex items-center gap-2">
              <Database className="text-[#7C6CC7]" size={18} />
              <span>{language === 'th' ? 'สแกนตรวจข้อสอบใบงาน' : 'Worksheet Scanner'}</span>
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            
            {/* Subject Selector */}
            <div className="space-y-1.5 font-sans">
              <label className="text-[11px] font-bold text-gray-500 block">
                {language === 'th' ? 'อ้างอิงชิ้นงานใบงานที่ต้องการบันทึก' : 'Target Graded Homework Assignment'}
              </label>
              <select
                value={selectedAsmId}
                onChange={e => {
                  setSelectedAsmId(e.target.value);
                  setIsOMRSaved(false);
                  setOmrResults([]);
                  setScanStep('idle');
                }}
                className="w-full bg-[#F8F7FF] text-xs font-bold text-gray-700 p-3 rounded-xl border border-[#F0EEFF] outline-none cursor-pointer focus:ring-1 focus:ring-[#7C6CC7]"
              >
                {assignments.map(asm => (
                  <option key={asm.id} value={asm.id}>
                    {asm.title} ({asm.subject}) - {asm.maxPoints} pts
                  </option>
                ))}
              </select>
            </div>

            {/* Target Class Selection */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-gray-500 block">
                {language === 'th' ? 'ชั้นเรียน' : 'Target Student Classroom'}
              </label>
              <select
                value={selectedClassroom}
                onChange={e => {
                  setSelectedClassroom(e.target.value);
                  setIsOMRSaved(false);
                  setOmrResults([]);
                  setScanStep('idle');
                }}
                className="w-full bg-[#F8F7FF] text-xs font-bold text-[#2D2D3A] p-3 rounded-xl border border-[#F0EEFF] outline-none cursor-pointer focus:ring-1 focus:ring-[#7C6CC7]"
              >
                {classesList.map(cls => (
                  <option key={cls} value={cls}>
                    {language === 'th' ? `ชั้นมัธยมศึกษาปีที่ ${cls}` : `Class ${cls}`}
                  </option>
                ))}
              </select>
            </div>

          </div>

          {/* Pass/Fail Threshold & Score Curving System */}
          <div className="bg-[#FAF9FF] p-4.5 rounded-2.5xl border border-[#F0EEFF] space-y-3.5 font-sans">
            <div className="flex items-center gap-2 border-b pb-2 border-[#EBF5FF]">
              <div className="w-7 h-7 rounded-lg bg-indigo-100 text-[#7C6CC7] flex items-center justify-center font-bold text-xs select-none">
                <Sliders size={14} />
              </div>
              <div>
                <h4 className="text-xs font-black text-slate-700 uppercase tracking-wide">
                  {language === 'th' ? 'เกณฑ์คะแนนผ่าน & ปรับฐานคะแนน' : 'Passing Cutoff & Normalization'}
                </h4>
                <p className="text-[9px] text-gray-400 font-bold leading-tight">
                  {language === 'th' ? 'กำหนดเกณฑ์ประเมินคะแนนผ่านขั้นต่ำ และตั้งค่าการปรับบวกแต้มพิเศษหรือการปัดคะแนนอิงกลุ่ม' : 'Set minimum pass rates and normalize student score results'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Threshold Selection */}
              <div className="space-y-1.5">
                <label className="text-[10.5px] font-bold text-slate-600 flex items-center gap-1.5">
                  <Percent size={12} className="text-blue-500" />
                  <span>{language === 'th' ? 'เกณฑ์คะแนนผ่านขั้นต่ำ (%):' : 'Passing Cutoff (%):'}</span>
                </label>
                <div className="flex items-center gap-2">
                  <select
                    value={passingThreshold}
                    onChange={(e) => setPassingThreshold(Number(e.target.value))}
                    className="flex-grow bg-white text-xs font-bold text-slate-700 p-2.5 rounded-xl border border-[#E0DCFF] outline-none cursor-pointer focus:ring-1 focus:ring-[#7C6CC7]"
                  >
                    <option value={40}>40% {language === 'th' ? 'ของคะแนนเต็ม' : 'of Max Points'}</option>
                    <option value={50}>50% {language === 'th' ? 'ของคะแนนเต็ม (เกณฑ์แนะนำ)' : 'of Max Points (Recommended)'}</option>
                    <option value={60}>60% {language === 'th' ? 'ของคะแนนเต็ม' : 'of Max Points'}</option>
                    <option value={70}>70% {language === 'th' ? 'ของคะแนนเต็ม' : 'of Max Points'}</option>
                    <option value={80}>80% {language === 'th' ? 'ของคะแนนเต็ม' : 'of Max Points'}</option>
                  </select>
                  <span className="text-xs font-black text-[#7C6CC7] bg-[#7C6CC7]/5 px-2.5 py-2.5 rounded-xl border border-[#7C6CC7]/10 min-w-[50px] text-center">
                    {Math.round((passingThreshold / 100) * activeAssignment.maxPoints)} / {activeAssignment.maxPoints} p
                  </span>
                </div>
              </div>

              {/* Normalization Choice */}
              <div className="space-y-1.5">
                <label className="text-[10.5px] font-bold text-slate-600 flex items-center gap-1.5">
                  <Award size={12} className="text-amber-500" />
                  <span>{language === 'th' ? 'ระบบปรับฐานคะแนน (Score Adjustment):' : 'Score Adjustment:'}</span>
                </label>
                <select
                  value={scoreAdjustment}
                  onChange={(e) => setScoreAdjustment(e.target.value as any)}
                  className="w-full bg-white text-xs font-bold text-slate-700 p-2.5 rounded-xl border border-[#E0DCFF] outline-none cursor-pointer focus:ring-1 focus:ring-[#7C6CC7]"
                >
                  <option value="none">❌ {language === 'th' ? 'ไม่ปรับคะแนน (Raw Scores)' : 'No Adjustment (Raw Scores)'}</option>
                  <option value="plus1">➕ {language === 'th' ? 'บวกแต้มพิเศษให้ทุกคน (+1 คะแนน)' : 'Plus One (+1 Extra Point)'}</option>
                  <option value="plus2">➕ {language === 'th' ? 'บวกแต้มพิเศษให้ทุกคน (+2 คะแนน)' : 'Plus Two (+2 Extra Points)'}</option>
                  <option value="curving">📈 {language === 'th' ? 'ปัดเกรดอิงกลุ่ม (Curving - ยืดคะแนนตามสูงสุด)' : 'Proportional Curving (Scale top achieved to max)'}</option>
                </select>
              </div>
            </div>
            {scoreAdjustment === 'curving' && (
              <p className="text-[9.5px] text-indigo-600 bg-indigo-50 border border-indigo-100 rounded-lg p-2 leading-relaxed font-semibold">
                ℹ️ {language === 'th' 
                  ? 'ระบบอิงกลุ่ม (Curving): ปรับสัดส่วนตามคะแนนสูงสุดของผู้เรียนที่สแกนได้ ให้มีคะแนนเท่ากับคะแนนเต็ม เพื่อเพิ่มฐานระดับคะแนนเฉลี่ยอิงตามสัมพัทธ์ของกลุ่มเรียน' 
                  : 'Proportional Curving: Scales all student scores relative to the top scored paper in this cohort, so the highest actual student score scales up to max possible.'}
              </p>
            )}
          </div>

          {/* Interactive Answer Key Designer / Master Sheet configurer */}
          <div className="bg-[#FAF9FF] p-4 rounded-2.5xl border border-[#F0EEFF] space-y-3 font-sans">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-2.5 border-[#EBF5FF]">
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center font-extrabold text-sm select-none">
                  🔑
                </div>
                <div>
                  <h4 className="text-xs font-black text-[#5C4EB4] uppercase tracking-wider flex items-center gap-1">
                    <span>{language === 'th' ? 'ฟังก์ชั่นสร้างเฉลยข้อสอบ (EXAM KEYS)' : 'Master OMR Answer Key Blueprint'}</span>
                    <span className="bg-orange-500 text-white text-[8px] font-extrabold px-1.5 py-0.5 rounded-full">ACTIVE</span>
                  </h4>
                  <p className="text-[9.5px] text-gray-400 font-bold leading-tight">
                    {language === 'th' ? 'กำหนดรูปแบบเฉลยข้อสอบเพื่อให้กล้องและ AI สแกนตรวจบันทึกโดยอัตโนมัติ' : 'Map correct answers for rapid smart camera assessment.'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-slate-500 font-black whitespace-nowrap">{language === 'th' ? 'จำนวนข้อสอบ:' : 'Questions:'}</span>
                <select
                  value={numQuestions}
                  onChange={(e) => {
                    const newNum = Number(e.target.value);
                    setNumQuestions(newNum);
                    
                    // Populate missing indexes
                    const updatedKey = { ...answerKey };
                    for (let i = 1; i <= newNum; i++) {
                      if (!updatedKey[String(i)]) {
                        updatedKey[String(i)] = ['A', 'B', 'C', 'D'][(i - 1) % 4];
                      }
                    }
                    setAnswerKey(updatedKey);
                    saveOmrConfigToStorage(updatedKey, newNum);
                  }}
                  className="bg-white text-[10.5px] font-black text-[#4A4A68] px-2.5 py-1.5 rounded-xl border border-[#F0EEFF] outline-none cursor-pointer hover:border-slate-300 transition-colors"
                >
                  <option value={10}>10 {language === 'th' ? 'ข้อ' : 'Q'}</option>
                  <option value={20}>20 {language === 'th' ? 'ข้อ' : 'Q'}</option>
                  <option value={30}>30 {language === 'th' ? 'ข้อ' : 'Q'}</option>
                  <option value={40}>40 {language === 'th' ? 'ข้อ' : 'Q'}</option>
                  <option value={50}>50 {language === 'th' ? 'ข้อ' : 'Q'}</option>
                  <option value={60}>60 {language === 'th' ? 'ข้อ' : 'Q'}</option>
                </select>
              </div>
            </div>

            {/* Presets Manager Grid */}
            <div className="flex flex-wrap gap-1.5 items-center bg-white/60 p-2 rounded-xl border border-dashed border-[#E0DCFF]">
              <span className="text-[9px] font-black text-gray-500 uppercase px-1">{language === 'th' ? 'ตัวช่วยเลือกด่วน:' : 'Quick Presets:'}</span>
              <button
                type="button"
                onClick={() => {
                  const updatedKey: Record<string, string> = {};
                  for (let i = 1; i <= numQuestions; i++) {
                    updatedKey[String(i)] = 'A';
                  }
                  setAnswerKey(updatedKey);
                  saveOmrConfigToStorage(updatedKey, numQuestions);
                }}
                className="px-2 py-1 bg-slate-50 hover:bg-[#FAF9FF] text-[8.5px] font-bold text-[#5C4EB4] rounded-lg transition-all border border-slate-200 cursor-pointer"
              >
                {language === 'th' ? 'ตอบ ก (A) ทั้งหมด' : 'Set All A'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const updatedKey: Record<string, string> = {};
                  for (let i = 1; i <= numQuestions; i++) {
                    updatedKey[String(i)] = 'B';
                  }
                  setAnswerKey(updatedKey);
                  saveOmrConfigToStorage(updatedKey, numQuestions);
                }}
                className="px-2 py-1 bg-slate-50 hover:bg-[#FAF9FF] text-[8.5px] font-bold text-[#5C4EB4] rounded-lg transition-all border border-slate-200 cursor-pointer"
              >
                {language === 'th' ? 'ตอบ ข (B) ทั้งหมด' : 'Set All B'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const updatedKey: Record<string, string> = {};
                  for (let i = 1; i <= numQuestions; i++) {
                    updatedKey[String(i)] = ['A', 'B', 'C', 'D'][(i - 1) % 4];
                  }
                  setAnswerKey(updatedKey);
                  saveOmrConfigToStorage(updatedKey, numQuestions);
                }}
                className="px-2 py-1 bg-[#FFF0F6] hover:bg-[#FFE3EE] text-[8.5px] font-bold text-rose-600 rounded-lg transition-all border border-rose-100 cursor-pointer"
              >
                {language === 'th' ? 'ชุดรูปแบบ ก,ข,ค,ง (Z-pattern)' : 'Pattern A-B-C-D'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const updatedKey: Record<string, string> = {};
                  const choices = ['A', 'B', 'C', 'D'];
                  for (let i = 1; i <= numQuestions; i++) {
                    updatedKey[String(i)] = choices[Math.floor(Math.random() * 4)];
                  }
                  setAnswerKey(updatedKey);
                  saveOmrConfigToStorage(updatedKey, numQuestions);
                }}
                className="px-2.5 py-1 bg-[#EEF5FF] hover:bg-[#E2EDFF] text-[8.5px] font-bold text-blue-600 rounded-lg transition-all border border-blue-100 cursor-pointer"
              >
                🎲 {language === 'th' ? 'สุ่มเฉลยระบบอัตโนมัติ' : 'Generate Random'}
              </button>
            </div>

            {/* Answer Grid Scrollpane */}
            <div className="bg-white p-2.5 rounded-2xl border border-slate-100/80 max-h-[175px] overflow-y-auto no-scrollbar grid grid-cols-2 sm:grid-cols-3 gap-2">
              {Array.from({ length: numQuestions }).map((_, idx) => {
                const qNum = idx + 1;
                const selected = answerKey[String(qNum)] || 'A';
                return (
                  <div key={qNum} className="flex items-center justify-start gap-x-2.5 sm:gap-x-4.5 p-1.5 px-2 rounded-xl bg-slate-50 border border-slate-200/40 transition-all hover:bg-slate-100/50">
                    <span className="text-[10px] font-mono font-black text-slate-400 min-w-[34px] border-r border-[#E0DCFF] pr-1.5">Q.{String(qNum).padStart(2, '0')}</span>
                    <div className="flex gap-1">
                      {['A', 'B', 'C', 'D'].map(choice => {
                        const thChar = choice === 'A' ? 'ก' : choice === 'B' ? 'ข' : choice === 'C' ? 'ค' : 'ง';
                        const isSelected = selected === choice;
                        return (
                          <button
                            type="button"
                            key={choice}
                            onClick={() => {
                              const updatedKey = { ...answerKey, [String(qNum)]: choice };
                              setAnswerKey(updatedKey);
                              saveOmrConfigToStorage(updatedKey, numQuestions);
                            }}
                            className={`w-5.5 h-4.5 rounded-full text-[8.5px] font-black flex items-center justify-center transition-all cursor-pointer ${
                              isSelected
                                ? choice === 'A' ? 'bg-teal-500 text-white shadow-xs scale-105 font-bold'
                                  : choice === 'B' ? 'bg-orange-400 text-white shadow-xs scale-105 font-bold'
                                  : choice === 'C' ? 'bg-rose-400 text-white shadow-xs scale-105 font-bold'
                                  : 'bg-indigo-400 text-white shadow-xs scale-105 font-bold'
                                : 'bg-white text-gray-400 border border-gray-250 hover:bg-zinc-50'
                            }`}
                            title={`${choice} / ${thChar}`}
                          >
                            {thChar}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Graphical simulated scanning upload window */}
          <div className="border border-dashed border-slate-300 bg-white/10 hover:bg-white/25 backdrop-blur-md rounded-3xl p-8 text-center relative overflow-hidden flex flex-col items-center justify-center min-h-[220px] transition-all duration-200 hover:border-slate-400">
            
            {/* Laser Beam Visual scanning line */}
            {isScanning && (
              <div className="absolute left-0 right-0 h-0.5 bg-indigo-500 shadow-[0_0_8px_#6366f1] animate-[scanLaser_2.2s_infinite_linear] z-10" />
            )}

            {scanStep === 'idle' && (
              <div className="space-y-4 flex flex-col items-center justify-center">
                <div className="p-3 bg-slate-100 text-slate-500 rounded-full border border-slate-200/40">
                  <Upload size={24} className="stroke-[1.5]" />
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-700">
                    {language === 'th' 
                      ? 'ลากและวางภาพตรวจกระดาษคำตอบ OMR หรือแตะเพื่อเลือกไฟล์' 
                      : 'Drag or Upload Student Answer Sheets'}
                  </p>
                  {language !== 'th' && (
                    <p className="text-[10px] text-gray-400 font-medium mt-1 max-w-sm leading-normal">
                      Supports multi-format images. AI coordinates automatically map dots and cross-verify with student IDs.
                    </p>
                  )}
                </div>
                
                <div className="flex flex-col sm:flex-row gap-3 mt-1">
                  <button
                    type="button"
                    onClick={handleOMREvalScan}
                    className="px-5 py-2 bg-[#2E2520] hover:bg-[#1E1815] text-white text-xs font-medium rounded-xl cursor-pointer transition-all flex items-center justify-center gap-1.5"
                  >
                    <Eye size={13} className="stroke-[1.5]" />
                    <span>{language === 'th' ? 'สแกนไฟล์' : 'Upload & Process file'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsRealCameraOpen(true)}
                    className="px-5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-medium rounded-xl cursor-pointer transition-all flex items-center justify-center gap-1.5"
                  >
                    <Camera size={13} className="stroke-[1.5]" />
                    <span>{language === 'th' ? 'สแกนข้อสอบ' : 'Live OMR AI Camera'}</span>
                  </button>
                </div>
              </div>
            )}

            {scanStep === 'processing' && (
              <div className="space-y-4 w-full max-w-xs">
                <SpinnerWithProgress progress={scanProgress} />
                <div>
                  <h4 className="text-xs font-black text-slate-700">{language === 'th' ? 'กำลังประมวลจุดฟ่าไขลาน (OMR Bubble Dots)' : 'Parsing OMR Bubble Marks...'}</h4>
                  <p className="text-[10px] text-gray-400 mt-1">{language === 'th' ? `วิเคราะห์แนวเส้นและเทียบรหัสประจำตัวเด็ก (คืบหน้า ${scanProgress}%)` : `Analyzing grid lines & auto-matching student index... (${scanProgress}%)`}</p>
                </div>
              </div>
            )}

            {scanStep === 'completed' && (
              <div className="w-full space-y-4 py-2">
                
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-left text-xs text-slate-650">
                    <CheckCircle className="text-emerald-500" size={16} />
                    <span className="font-extrabold text-[#27AE60]">
                      {language === 'th' ? `สแกนสำเร็จ ${omrResults.length} แผ่น!` : `Successfully Scanned ${omrResults.length} sheet files!`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setScanStep('idle')}
                    className="text-[10px] font-bold text-[#7C6CC7] hover:bg-[#7C6CC7]/5 px-2 py-1 rounded"
                  >
                    {language === 'th' ? 'เคลียร์และสแกนข้อสอบใหม่' : 'Scan New Files'}
                  </button>
                </div>

                {/* Scanned rows matching table */}
                <div className="bg-white border rounded-2xl p-2.5 space-y-2 max-h-[220px] overflow-y-auto no-scrollbar">
                  {omrResults.map((item, id) => {
                    const finalScore = getAdjustedScore(item.scoreEvaluated, item.maxPoints);
                    const scorePercent = (finalScore / item.maxPoints) * 100;
                    const isPassed = scorePercent >= passingThreshold;
                    const hasAdjustment = finalScore !== item.scoreEvaluated;
                    
                    return (
                      <div 
                        key={id} 
                        className={`flex items-center justify-between border-b pb-2 last:border-0 last:pb-0 font-sans p-1.5 rounded-lg transition-all ${
                          !isPassed 
                            ? 'bg-rose-50/60 border-l-4 border-rose-500 pl-2' 
                            : 'hover:bg-slate-50/50'
                        }`}
                      >
                        <div className="text-left">
                          <span className="text-[10.5px] font-bold text-gray-700 block flex flex-wrap items-center gap-1.5">
                            <span>No. {item.rollNo} • {item.studentName}</span>
                            {!isPassed && (
                              <span className="inline-flex items-center gap-0.5 text-[8.5px] bg-rose-100 text-red-600 px-1.5 py-0.5 rounded-md font-black uppercase tracking-wide border border-rose-200 animate-pulse">
                                <ShieldAlert size={10} className="text-red-500" />
                                <span>{language === 'th' ? 'ไม่ผ่านเกณฑ์' : 'Below Cutoff'}</span>
                              </span>
                            )}
                          </span>
                          <div className="flex items-center gap-2 mt-0.5">
                            <code className="text-[9px] bg-slate-50 border px-1 rounded font-mono font-semibold text-gray-400">{item.sheetCode}</code>
                            <span className="text-[9px] text-[#27AE60] font-bold">Accuracy: {item.scanConfidence}%</span>
                          </div>
                        </div>

                        <div className="text-right flex flex-col items-end">
                          <div className="flex items-center gap-1.5">
                            {hasAdjustment ? (
                              <div className="flex items-center gap-1">
                                <span className="text-[10px] line-through text-slate-400 font-mono">
                                  {item.scoreEvaluated}
                                </span>
                                <span className="text-xs font-black font-mono text-indigo-600">
                                  {finalScore}
                                </span>
                                <span className="text-[9px] bg-indigo-50 text-indigo-600 border border-indigo-100 px-1.5 py-0.5 rounded font-black font-mono">
                                  {scoreAdjustment === 'curving' ? 'Curved' : `+${finalScore - item.scoreEvaluated}`}
                                </span>
                              </div>
                            ) : (
                              <span className="text-xs font-extrabold font-mono text-[#7C6CC7]">
                                {item.scoreEvaluated}
                              </span>
                            )}
                            <span className="text-[10.5px] text-slate-400 font-bold">/ {item.maxPoints} {language === 'th' ? 'คะแนน' : 'pts'}</span>
                          </div>
                          
                          <span className={`text-[8.5px] px-1.5 py-0.5 rounded font-black block mt-0.5 uppercase tracking-wide ${
                            isPassed 
                              ? 'bg-emerald-50 text-emerald-600' 
                              : 'bg-rose-100 text-rose-700 font-black'
                          }`}>
                            {isPassed ? (language === 'th' ? 'ผ่านเกณฑ์ ✅' : 'PASSED CUTOFF ✅') : (language === 'th' ? 'ต่ำกว่าเกณฑ์ ⚠️' : 'FAILED CUTOFF ⚠️')}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleSaveOMRGradesToDatabase}
                    disabled={isOMRSaved}
                    className={`flex-1 py-2.5 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 shadow-md ${
                      isOMRSaved
                        ? 'bg-emerald-50 text-emerald-600 border border-emerald-100 cursor-not-allowed'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                    }`}
                  >
                    <Check size={14} />
                    <span>{isOMRSaved ? (language === 'th' ? '✓ บันทึกเกรด OMR เข้าสมุดฐานข้อมูลเรียบร้อย' : '✓ AI Grades Saved & Synced') : (language === 'th' ? 'ยืนยันและนำคะแนนเข้าสมุดบันทึก' : 'Sync Grades to Database Gradebook')}</span>
                  </button>
                </div>

              </div>
            )}

          </div>



          {/* Interactive Bubble Sheet Blueprint Guide */}
          <div className="bg-white p-4 sm:p-6 rounded-2.5xl border border-gray-200 shadow-xs space-y-4 font-sans mt-3">
            
            {/* Control bar / Language tabs */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F6F3FD] p-2 rounded-2xl border border-[#E6E0F8]">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setOmrSheetLanguage('th')}
                  className={`min-h-[44px] px-4 py-2 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                    omrSheetLanguage === 'th'
                      ? 'bg-[#A793F5] text-white'
                      : 'bg-[#F1EDFC] text-[#3B2F63] hover:bg-[#E7E0FA]'
                  }`}
                >
                  🇹🇭 ภาษาไทย (Thai Version)
                </button>
                <button
                  type="button"
                  onClick={() => setOmrSheetLanguage('en')}
                  className={`min-h-[44px] px-4 py-2 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                    omrSheetLanguage === 'en'
                      ? 'bg-[#A793F5] text-white'
                      : 'bg-[#F1EDFC] text-[#3B2F63] hover:bg-[#E7E0FA]'
                  }`}
                >
                  🇺🇸 English (English Version)
                </button>
              </div>

              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[44px] text-xs font-medium bg-[#A793F5] hover:bg-[#957FEF] text-white flex items-center gap-1.5 cursor-pointer px-5 py-2 rounded-full transition-colors"
              >
                <Printer size={13} />
                <span>{language === 'th' ? 'สั่งพิมพ์กระดาษฝน (A4)' : 'Print OMR Sheet (A4)'}</span>
              </button>
            </div>

            {/* High-Fidelity OMR Container with Auto-Scaling Observer */}
            <div 
              ref={omrContainerRef} 
              className="w-full overflow-hidden flex flex-col items-center"
              style={{ height: omrHeight }}
            >
              <div 
                ref={omrInnerRef}
                style={{ 
                  transform: `scale(${omrScale})`, 
                  transformOrigin: 'top center',
                  width: '650px',
                  flexShrink: 0
                }}
                className="print:transform-none print:w-full"
              >
                {/* HIGH-FIDELITY ZIPGRADE TEMPLATE */}
                <div className="bg-white text-black p-5 sm:p-8 rounded-2xl border-2 border-black/80 w-full relative font-sans print:border-none print:shadow-none print:p-0">
                  
                  {/* Corner Black Position Alignment Markers (ZipGrade style) */}
                  <div className="absolute top-2 left-2 w-4.5 h-4.5 bg-black rounded-none print:top-0 print:left-0" />
                  <div className="absolute top-2 right-2 w-4.5 h-4.5 bg-black rounded-none print:top-0 print:right-0" />
                  <div className="absolute bottom-2 left-2 w-4.5 h-4.5 bg-black rounded-none print:bottom-0 print:left-0" />
                  <div className="absolute bottom-2 right-2 w-4.5 h-4.5 bg-black rounded-none print:bottom-0 print:right-0" />

                  {/* Pad inner content to clear corner alignment squares */}
                  <div className="px-5 py-3 space-y-4">
                    
                    {/* 1. Header Section */}
                    <div className="flex items-start justify-between gap-4 border-b border-black pb-3">
                      <div className="flex-1 space-y-2">
                        {omrSheetLanguage === 'th' ? (
                          <div className="text-sm font-black text-black">
                            <div className="flex items-center gap-1 text-[13px] leading-tight">
                              <span>กระดาษคำตอบ วิชา</span>
                              <span className="flex-1 border-b border-black border-dotted h-4" />
                              <span>โรงเรียน</span>
                              <span className="flex-1 border-b border-black border-dotted h-4" />
                            </div>
                            <p className="text-[9.5px] mt-2 font-bold text-gray-700 leading-tight">
                              คำสั่ง: ให้ผู้เรียนระบายคำตอบด้วยดินสอหรือปากกา ลงในช่องวงกลม <span className="inline-block w-3.5 h-3.5 rounded-full border border-black align-middle text-center text-[7px] leading-3">◯</span> ให้เต็มวงและเข้มถูกต้อง
                            </p>
                          </div>
                        ) : (
                          <div className="text-sm font-black text-black">
                            <div className="flex items-center gap-1 text-[12px] leading-tight font-mono">
                              <span>ANSWER SHEET Subject</span>
                              <span className="flex-1 border-b border-black border-dotted h-4" />
                              <span>School</span>
                              <span className="flex-1 border-b border-black border-dotted h-4" />
                            </div>
                            <p className="text-[9px] mt-2 font-bold text-gray-700 leading-tight">
                              Instructions: Use a pen or pencil to completely fill in the target circles <span className="inline-block w-3.5 h-3.5 rounded-full border border-black align-middle text-center text-[7px] leading-3">◯</span> dark and clear.
                            </p>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* 2. Double border block for name/class/details */}
                    <div className="border border-black rounded-lg overflow-hidden text-[10px] sm:text-[11px] font-black">
                      <div className="grid grid-cols-12 border-b border-black">
                        <div className="col-span-2 bg-gray-50 uppercase font-black border-r border-black p-1.5 flex items-center justify-center text-center px-1">
                          {omrSheetLanguage === 'th' ? 'ชื่อ' : 'NAME'}
                        </div>
                        <div className="col-span-4 border-r border-black px-2 py-1 flex items-center">
                          <div className="w-full h-5.5 border border-black bg-white rounded" />
                        </div>
                        <div className="col-span-1 bg-gray-50 uppercase font-black border-r border-black p-1.5 flex items-center justify-center text-center px-0.5">
                          {omrSheetLanguage === 'th' ? 'ชั้น' : 'CLASS'}
                        </div>
                        <div className="col-span-1 border-r border-black px-1.5 py-1 flex items-center">
                          <div className="w-full h-5.5 border border-black bg-white rounded" />
                        </div>
                        <div className="col-span-2 bg-gray-50 uppercase font-black border-r border-black p-1.5 flex items-center justify-center text-center px-1">
                          {omrSheetLanguage === 'th' ? 'เลขที่' : 'NO.'}
                        </div>
                        <div className="col-span-2 px-2 py-1 flex items-center">
                          <div className="w-full h-5.5 border border-black bg-white rounded" />
                        </div>
                      </div>
                      <div className="grid grid-cols-12">
                        <div className="col-span-2 bg-gray-50 uppercase font-black border-r border-black p-1.5 flex items-center justify-center text-center px-1">
                          {omrSheetLanguage === 'th' ? 'วันที่สอบ' : 'DATE'}
                        </div>
                        <div className="col-span-4 border-r border-black px-2 py-1 flex items-center">
                          <div className="w-full h-5.5 border border-black bg-white rounded" />
                        </div>
                        <div className="col-span-2 bg-gray-50 uppercase font-black border-r border-black p-1.5 flex items-center justify-center text-center px-1">
                          {omrSheetLanguage === 'th' ? 'วิชาที่สอบ' : 'SUBJECT'}
                        </div>
                        <div className="col-span-4 px-2 py-1 flex items-center">
                          <div className="w-full h-5.5 border border-black bg-white rounded" />
                        </div>
                      </div>
                    </div>

                    {/* 4. MAIN BUBBLES GRID - Beautifully balanced 4-column sequential grid for 60 questions */}
                    <div className="border border-black rounded-lg p-3">
                      <div className="grid grid-cols-4 gap-x-2 sm:gap-x-4">
                        {[
                          { start: 1, end: 15 },
                          { start: 16, end: 30 },
                          { start: 31, end: 45 },
                          { start: 46, end: 60 }
                        ].map((col, colIdx) => {
                          const choices = omrSheetLanguage === 'th' ? ['ก', 'ข', 'ค', 'ง'] : ['A', 'B', 'C', 'D'];
                          return (
                            <div key={colIdx} className="space-y-1 flex flex-col items-center">
                              <div className="w-fit">
                                {/* Column Header: ก ข ค ง / A B C D */}
                                <div className="flex items-center justify-start gap-x-1.5 text-[10px] font-black border-b border-black pb-1 mb-1.5 select-none">
                                  <span className="text-black w-6 text-right pr-1 font-black">
                                    {omrSheetLanguage === 'th' ? 'ข้อ' : 'No.'}
                                  </span>
                                  <div className="flex gap-1.5">
                                    {choices.map((ch) => (
                                      <span key={ch} className="w-4 text-center font-black text-black">
                                        {ch}
                                      </span>
                                    ))}
                                  </div>
                                </div>

                                {/* 15 Questions in this Column */}
                                <div className="space-y-1.5">
                                  {Array.from({ length: 15 }).map((_, i) => {
                                    const qNum = col.start + i;
                                    return (
                                      <div key={qNum} className="flex items-center justify-start gap-x-1.5 font-mono text-[9px]">
                                        <span className="font-bold text-black w-6 text-right pr-1 border-r border-black/10 select-none">
                                          {qNum}
                                        </span>
                                        <div className="flex gap-1.5">
                                          {choices.map((letter, idx) => (
                                            <span
                                              key={idx}
                                              className="w-4 h-4 rounded-full border border-black flex items-center justify-center text-[7.5px] font-black text-black hover:bg-slate-100 cursor-pointer select-none"
                                            >
                                              {letter}
                                            </span>
                                          ))}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                  </div>
                </div>
              </div>
            </div>



          </div>

        </div>

        {/* Module B: LINE Official Account (OA) & LINE Notify settings channel */}
        <div className="lg:col-span-5 bg-white p-4 sm:p-6 rounded-3xl border border-[#F0EEFF] shadow-xs flex flex-col justify-between space-y-5" id="line-notify-manager">
          
          <div className="space-y-4">
            
            <div className="flex items-center justify-between border-b pb-3 border-gray-100">
              <h3 className="text-base font-black text-[#4A4A68] flex items-center gap-2">
                <Smartphone className="text-[#06C755]" size={18} />
                <span>{language === 'th' ? 'LINE Liaison & Notify Setup' : 'LINE Official Account Hub'}</span>
              </h3>
            </div>

            {/* Line Binding credentials form mock */}
            <form onSubmit={handleConnectLine} className="space-y-3 font-sans">
              
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 block uppercase">LINE Notify Group Token</label>
                <input
                  type="text"
                  value={lineToken}
                  onChange={e => {
                    setLineToken(e.target.value);
                    setIsLineConnected(false);
                  }}
                  placeholder="e.g. ln_notify_sec..."
                  className="w-full text-xs font-mono font-bold text-slate-700 bg-slate-50 border p-2.5 rounded-xl outline-none focus:bg-white focus:ring-1 focus:ring-[#06C755]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 block uppercase">LINE Official Account ID</label>
                <input
                  type="text"
                  value={lineOaId}
                  onChange={e => {
                    setLineOaId(e.target.value);
                    setIsLineConnected(false);
                  }}
                  placeholder="e.g. @scoreup_class..."
                  className="w-full text-xs font-mono font-bold text-slate-700 bg-slate-50 border p-2.5 rounded-xl outline-none focus:bg-white focus:ring-1 focus:ring-[#06C755]"
                />
              </div>

              <button
                type="submit"
                disabled={isLineLoading || isLineConnected}
                className={`w-full py-2.5 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs ${
                  isLineConnected
                    ? 'bg-[#EBFDF3] text-[#06C755] border border-[#C6F9D9] font-bold select-none cursor-default'
                    : 'bg-[#06C755] hover:bg-[#05b04b] text-white'
                }`}
              >
                {isLineLoading ? (
                  <span>Connecting...</span>
                ) : (
                  <>
                    <Check size={13} />
                    <span>{isLineConnected ? (language === 'th' ? '✓ LINE API เชื่อมต่อแล้ว' : '✓ LINE Liaison Active') : (language === 'th' ? 'บันทึกและเชื่อมต่อ API' : 'Bind LINE Notify & Channel')}</span>
                  </>
                )}
              </button>
              
              {lineStatusMsg && (
                <p className="text-[10.5px] font-bold text-emerald-600 text-center">{lineStatusMsg}</p>
              )}

            </form>



          </div>

          <div className="border-t pt-3 border-gray-150 space-y-2 leading-relaxed">
            <span className="text-[10px] font-black text-[#4A4A68] block uppercase">💡 {language === 'th' ? 'ส่งรายงานจำลองพฤติกรรมด่วนไปที่ LINE:' : 'Quick Triggers Absent Logs:'}</span>
            <div className="flex flex-wrap gap-1.5">
              {targetClassStudents.slice(0, 3).map((std) => (
                <button
                  key={std.id}
                  type="button"
                  onClick={() => triggerLineAbsentBroadcast(std.name, '2026-06-03')}
                  className="px-2 py-1 bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-100 rounded text-[9.5px] font-bold transition-all cursor-pointer"
                >
                  ขาด: {std.name}
                </button>
              ))}
            </div>
          </div>

        </div>

      </div>
      ) : (
        <div className="bg-white/45 backdrop-blur-md p-4 sm:p-6 rounded-[2.5rem] border border-white/50 shadow-md">
          <ItemAnalysisView students={students} language={language} />
        </div>
      )}

      <OmrCameraModal
        isOpen={isRealCameraOpen}
        onClose={() => setIsRealCameraOpen(false)}
        activeAssignment={activeAssignment}
        students={students}
        updateStudentScore={updateStudentScore}
        updateStudentAssignmentStatus={updateStudentAssignmentStatus}
        language={language === 'th' ? 'th' : 'en'}
        saveAllChanges={saveAllChanges}
        initialAnswerKey={answerKey}
        initialNumQuestions={numQuestions}
      />
    </div>
  );
}

// Sub Component: progress bar ring with spinning animation
function SpinnerWithProgress({ progress }: { progress: number }) {
  return (
    <div className="flex flex-col items-center justify-center space-y-2">
      <div className="relative w-16 h-16 flex items-center justify-center">
        {/* spinning outer circle */}
        <div className="absolute inset-0 border-4 border-[#7C6CC7]/10 border-t-[#7C6CC7] rounded-full animate-spin" />
        {/* inner percentage text */}
        <span className="text-xs font-mono font-black text-[#7C6CC7]">{progress}%</span>
      </div>
    </div>
  );
}
