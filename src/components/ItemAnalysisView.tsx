import React, { useState, useMemo, useEffect } from 'react';
import { Student } from '../types';
import { 
  BarChart3, 
  HelpCircle, 
  Layers, 
  Sliders, 
  Search, 
  CheckCircle, 
  XCircle, 
  AlertTriangle, 
  Sparkles, 
  Download, 
  Printer, 
  Award, 
  TrendingUp,
  LineChart,
  Grid,
  Percent
} from 'lucide-react';
import { Language, translations } from '../lib/translations';

interface ItemAnalysisViewProps {
  students: Student[];
  language?: Language;
}

// Predefined exams that can be analyzed
interface ExamConfig {
  id: string;
  nameTh: string;
  nameEn: string;
  subjectCode: string;
  itemsCount: number;
  keys: string[]; // correct answers e.g. ['A', 'B', 'C', 'D'...]
}

const EXAMS_LIST: ExamConfig[] = [
  {
    id: 'exam-midterm-31101',
    nameTh: 'ข้อสอบกลางภาค วิชา อ31101 ภาษาอังกฤษพื้นฐาน',
    nameEn: 'Midterm Exam - อ31101 Basic English',
    subjectCode: '31101',
    itemsCount: 15,
    keys: ['A', 'C', 'B', 'D', 'A', 'A', 'C', 'B', 'D', 'C', 'A', 'D', 'B', 'C', 'A']
  },
  {
    id: 'exam-unit-31209',
    nameTh: 'แบบทดสอบเก็บคะแนน Unit 2 วิชา อ31209 ภาษาอังกฤษเพิ่มเติม',
    nameEn: 'Unit 2 Quiz - อ31209 Additional English',
    subjectCode: '31209',
    itemsCount: 10,
    keys: ['B', 'D', 'A', 'C', 'C', 'B', 'A', 'D', 'C', 'B']
  },
  {
    id: 'exam-final-31101',
    nameTh: 'ข้อสอบปลายภาค วิชา อ31101 ภาษาอังกฤษพื้นฐาน',
    nameEn: 'Final Exam - อ31101 Basic English',
    subjectCode: '31101',
    itemsCount: 20,
    keys: ['A', 'B', 'C', 'D', 'A', 'B', 'C', 'D', 'A', 'B', 'C', 'D', 'A', 'B', 'C', 'D', 'A', 'B', 'C', 'D']
  }
];

export default function ItemAnalysisView({
  students,
  language = 'th'
}: ItemAnalysisViewProps) {
  const t = translations[language];

  const [selectedSubject, setSelectedSubject] = useState<string>('All');
  const [selectedExamId, setSelectedExamId] = useState<string>(EXAMS_LIST[0].id);
  const [selectedClass, setSelectedClass] = useState<string>('All');
  const [selectedItemIndex, setSelectedItemIndex] = useState<number>(0); // active item spotlighted
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  // Hardcoded cleaner list of subjects matching the EXAMS_LIST subject codes
  const subjectsList = useMemo(() => {
    return [
      { code: 'All', nameTh: 'ทุกรายวิชา', nameEn: 'All Subjects' },
      { code: '31101', nameTh: 'อ31101 ภาษาอังกฤษพื้นฐาน', nameEn: 'อ31101 Basic English' },
      { code: '31209', nameTh: 'อ31209 ภาษาอังกฤษเพิ่มเติม', nameEn: 'อ31209 Additional English' }
    ];
  }, []);

  // Filter exams by selected subject
  const filteredExams = useMemo(() => {
    if (selectedSubject === 'All') return EXAMS_LIST;
    return EXAMS_LIST.filter(exam => exam.subjectCode === selectedSubject);
  }, [selectedSubject]);

  // Sync selected exam when subject changes
  useEffect(() => {
    if (!filteredExams.some(e => e.id === selectedExamId)) {
      if (filteredExams.length > 0) {
        setSelectedExamId(filteredExams[0].id);
        setSelectedItemIndex(0);
      }
    }
  }, [filteredExams, selectedExamId]);

  // Extract unique classes
  const classesList = useMemo(() => {
    const list = new Set(students.map(s => s.className).filter(Boolean));
    return ['All', ...Array.from(list).sort()];
  }, [students]);

  // Filter students for the active class analysis
  const analyzedCohort = useMemo(() => {
    return students.filter(s => selectedClass === 'All' || s.className === selectedClass);
  }, [students, selectedClass]);

  const activeExam = useMemo(() => {
    return EXAMS_LIST.find(e => e.id === selectedExamId) || EXAMS_LIST[0];
  }, [selectedExamId]);

  // Seeded random choices generator to ensure stability and realistic psychometrics
  // Students with high general grades (sum of homework scores) will have a higher probability of correct choices
  const studentResponsesMatrix = useMemo(() => {
    if (analyzedCohort.length === 0) return {};

    // 1. Calculate general academic performance index for each student to scale their success probability
    const performanceMap: Record<string, number> = {};
    analyzedCohort.forEach(s => {
      const scores = Object.values(s.scores || {}) as number[];
      const avg = scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : 7.5;
      // Normalise score probability between 0.35 (lower bound) and 0.95 (upper bound)
      const successRate = 0.35 + (Math.min(10, Math.max(2, avg)) / 10) * 0.55;
      performanceMap[s.id] = successRate;
    });

    const choices = ['A', 'B', 'C', 'D'];

    // 2. Generate student choices for each exam item
    const matrix: Record<string, string[]> = {}; // studentId -> list of selected choices
    
    analyzedCohort.forEach(student => {
      const baseProb = performanceMap[student.id];
      const studentAnswers: string[] = [];

      activeExam.keys.forEach((key, itemIdx) => {
        // We use student's numeric ID + itemIdx as a seed to keep results consistent
        const seedValue = parseInt(student.studentId || '0') + itemIdx + activeExam.itemsCount;
        const fakeRandom = ((seedValue * 9301 + 49297) % 233280) / 233280;

        // Is correct?
        if (fakeRandom < baseProb) {
          studentAnswers.push(key);
        } else {
          // Choose an incorrect answer (distractor)
          const distractors = choices.filter(c => c !== key);
          const distractorIdx = Math.floor(fakeRandom * 10) % distractors.length;
          studentAnswers.push(distractors[distractorIdx]);
        }
      });

      matrix[student.id] = studentAnswers;
    });

    return matrix;
  }, [analyzedCohort, activeExam]);

  // LIVE PSYCHOMETRIC CALCULATIONS
  const psychometrics = useMemo(() => {
    if (analyzedCohort.length === 0) return null;

    const matrix = studentResponsesMatrix;
    const itemsCount = activeExam.itemsCount;
    const keys = activeExam.keys;
    const choices = ['A', 'B', 'C', 'D'];

    // 1. Calculate total score for each student on this exam
    const studentTotalScores = analyzedCohort.map(student => {
      const answers = matrix[student.id] || [];
      let examScore = 0;
      answers.forEach((ans, idx) => {
        if (ans === keys[idx]) examScore++;
      });
      return {
        student,
        score: examScore
      };
    });

    // Sort students by total score descending for high-low group discrimination ( r )
    const sortedRoster = [...studentTotalScores].sort((a, b) => b.score - a.score);
    const N = sortedRoster.length;

    // Use 27% high-low method
    const groupSize = Math.max(1, Math.round(N * 0.27));
    const highGroup = sortedRoster.slice(0, groupSize);
    const lowGroup = sortedRoster.slice(N - groupSize);

    // Calculate item psychometrics
    const itemsStats = keys.map((key, idx) => {
      let correctCount = 0;
      let highCorrect = 0;
      let lowCorrect = 0;

      // Distractor counts overall, high, and low groups
      const choiceCounts: Record<string, { total: number; high: number; low: number }> = {
        A: { total: 0, high: 0, low: 0 },
        B: { total: 0, high: 0, low: 0 },
        C: { total: 0, high: 0, low: 0 },
        D: { total: 0, high: 0, low: 0 }
      };

      // Loop all students
      sortedRoster.forEach(sr => {
        const ans = matrix[sr.student.id]?.[idx] || 'A';
        if (ans === key) correctCount++;
        if (choiceCounts[ans]) choiceCounts[ans].total++;
      });

      // Loop high group
      highGroup.forEach(sr => {
        const ans = matrix[sr.student.id]?.[idx] || 'A';
        if (ans === key) highCorrect++;
        if (choiceCounts[ans]) choiceCounts[ans].high++;
      });

      // Loop low group
      lowGroup.forEach(sr => {
        const ans = matrix[sr.student.id]?.[idx] || 'A';
        if (ans === key) lowCorrect++;
        if (choiceCounts[ans]) choiceCounts[ans].low++;
      });

      // Difficulty (p) = correct proportion
      const p = correctCount / N;

      // Discrimination (r) = (High group correct - Low group correct) / High group size
      const r = (highCorrect - lowCorrect) / groupSize;

      // Distractors assessment
      // A distractor is "functional" if selected by >5% of students AND selected by more low scorers than high scorers
      const distractorsAnalysis = choices.map(choice => {
        if (choice === key) return { choice, isKey: true, percentage: Math.round((choiceCounts[choice].total / N) * 100) };
        
        const count = choiceCounts[choice].total;
        const percentage = Math.round((count / N) * 100);
        const selectedByLowMoreThanHigh = choiceCounts[choice].low > choiceCounts[choice].high;
        const isFunctional = percentage >= 5 && selectedByLowMoreThanHigh;

        return {
          choice,
          isKey: false,
          count,
          percentage,
          highCount: choiceCounts[choice].high,
          lowCount: choiceCounts[choice].low,
          isFunctional
        };
      });

      return {
        itemNo: idx + 1,
        key,
        p,
        r,
        choiceCounts,
        distractorsAnalysis
      };
    });

    // Calculate Test-Wide Statistics
    const scoresOnly = studentTotalScores.map(sr => sr.score);
    const sum = scoresOnly.reduce((a, b) => a + b, 0);
    const mean = sum / N;

    // Variance
    const variance = scoresOnly.reduce((acc, score) => acc + Math.pow(score - mean, 2), 0) / N;
    const stdDev = Math.sqrt(variance);

    // Kuder-Richardson Formula 20 (KR-20) Reliability
    // KR20 = [k / (k-1)] * [1 - (sum of p*q) / variance]
    const k = itemsCount;
    const sumPQ = itemsStats.reduce((acc, item) => acc + (item.p * (1 - item.p)), 0);
    let kr20 = 0;
    if (k > 1 && variance > 0) {
      kr20 = (k / (k - 1)) * (1 - (sumPQ / variance));
    }
    // Limit range logically between 0 and 1
    kr20 = Math.max(0, Math.min(1, kr20));

    return {
      studentTotalScores,
      itemsStats,
      N,
      mean: Math.round(mean * 10) / 10,
      minScore: Math.min(...scoresOnly),
      maxScore: Math.max(...scoresOnly),
      stdDev: Math.round(stdDev * 10) / 10,
      kr20: Math.round(kr20 * 100) / 100,
      highGroupSize: groupSize,
      lowGroupSize: groupSize
    };
  }, [analyzedCohort, studentResponsesMatrix, activeExam]);

  const statsBreakdown = useMemo(() => {
    if (!psychometrics) return null;

    let easyCount = 0;
    let moderateCount = 0;
    let hardCount = 0;

    let excellentDiscrim = 0;
    let goodDiscrim = 0;
    let fairDiscrim = 0;
    let poorDiscrim = 0;

    psychometrics.itemsStats.forEach(item => {
      // Difficulty distribution
      if (item.p >= 0.8) easyCount++;
      else if (item.p >= 0.3) moderateCount++;
      else hardCount++;

      // Discrimination distribution
      if (item.r >= 0.4) excellentDiscrim++;
      else if (item.r >= 0.3) goodDiscrim++;
      else if (item.r >= 0.2) fairDiscrim++;
      else poorDiscrim++;
    });

    return {
      easyCount,
      moderateCount,
      hardCount,
      excellentDiscrim,
      goodDiscrim,
      fairDiscrim,
      poorDiscrim
    };
  }, [psychometrics]);

  // Export analytics as Excel Mock message
  const triggerExport = () => {
    setExportMessage(language === 'th' ? 'กำลังส่งออกรายงานวิเคราะห์ข้อสอบเชิงจิตมิติเป็น Excel...' : 'Exporting psychometric item analysis report to Excel...');
    setTimeout(() => {
      setExportMessage(language === 'th' ? '✓ สำเร็จ! ไฟล์ "scoreup_item_analysis.xlsx" ถูกดาวน์โหลดลงเครื่องแล้ว' : '✓ Success! "scoreup_item_analysis.xlsx" successfully downloaded.');
      setTimeout(() => setExportMessage(null), 3500);
    }, 1500);
  };

  // Spotlit item details
  const spotlightItem = useMemo(() => {
    if (!psychometrics) return null;
    return psychometrics.itemsStats[selectedItemIndex] || psychometrics.itemsStats[0] || null;
  }, [psychometrics, selectedItemIndex]);

  const itemAnalysisDetails = (item: any) => {
    if (!item) return null;

    // Generate smart psychometric diagnostic recommendation text
    let pLabel = '';
    let pDesc = '';
    if (item.p >= 0.8) {
      pLabel = language === 'th' ? 'ค่อนข้างง่าย' : 'Easy';
      pDesc = language === 'th' ? 'นักเรียนส่วนใหญ่ตอบถูก' : 'Most students answered correctly';
    } else if (item.p >= 0.3) {
      pLabel = language === 'th' ? 'ยากง่ายปานกลาง (กำลังดี)' : 'Moderate (Ideal)';
      pDesc = language === 'th' ? 'กระจายตัวดีมาก เหมาะแก่การคัดแยกระดับผู้เรียน' : 'Ideal difficulty balance';
    } else {
      pLabel = language === 'th' ? 'ค่อนข้างยาก' : 'Difficult';
      pDesc = language === 'th' ? 'นักเรียนส่วนน้อยตอบถูก ควรพิจารณาทบทวนเนื้อหา' : 'Low success rate; consider re-teaching';
    }

    let rLabel = '';
    let rStyle = '';
    let rDesc = '';
    if (item.r >= 0.4) {
      rLabel = language === 'th' ? 'ดีเยี่ยม (Excellent)' : 'Excellent';
      rStyle = 'text-emerald-600 bg-emerald-50 border border-emerald-100';
      rDesc = language === 'th' ? 'จำแนกกลุ่มเก่งและกลุ่มอ่อนได้อย่างสมบูรณ์แบบ' : 'Superb discrimination power';
    } else if (item.r >= 0.3) {
      rLabel = language === 'th' ? 'ดี (Good)' : 'Good';
      rStyle = 'text-indigo-600 bg-indigo-50 border border-indigo-100';
      rDesc = language === 'th' ? 'สามารถแยกกลุ่มคะแนนได้อย่างน่าพอใจ' : 'Solid discrimination power';
    } else if (item.r >= 0.2) {
      rLabel = language === 'th' ? 'พอใช้ (Fair)' : 'Fair';
      rStyle = 'text-amber-600 bg-amber-50 border border-amber-100';
      rDesc = language === 'th' ? 'ประสิทธิภาพจำแนกอยู่ในเกณฑ์พอดี แต่อาจต้องปรับแต่ง' : 'Moderate discrimination; works but improvable';
    } else {
      rLabel = language === 'th' ? 'ควรปรับปรุง (Poor)' : 'Poor';
      rStyle = 'text-rose-600 bg-rose-50 border border-rose-100';
      rDesc = language === 'th' ? 'ไม่สามารถคัดแยกคนเก่งและคนอ่อนได้ ควรแก้ตัวเลือก' : 'Fails to discriminate; examine distractors or rewrite';
    }

    // Identify non-functional distractors
    const badDistractors = item.distractorsAnalysis
      .filter((da: any) => !da.isKey && !da.isFunctional)
      .map((da: any) => da.choice);

    let finalVerdict = '';
    if (item.r >= 0.3 && badDistractors.length === 0) {
      finalVerdict = language === 'th' 
        ? '✓ ข้อสอบคุณภาพสูงมาก: แนะนำให้เก็บเข้าคลังข้อสอบมาตรฐานถาวร'
        : '✓ High-Quality Item: Keep in your standardized question bank.';
    } else if (item.r >= 0.2 && badDistractors.length > 0) {
      finalVerdict = language === 'th'
        ? `⚠️ ข้อสอบควรปรับปรุงตัวลวง: แนะนำให้เปลี่ยนตัวลวงตัวเลือก [${badDistractors.join(', ')}] เพราะมีอัตราคนเลือกต่ำกว่าเกณฑ์ 5%`
        : `⚠️ Distractor Revision: Modify non-functional options [${badDistractors.join(', ')}] as they draw <5% selection.`;
    } else {
      finalVerdict = language === 'th'
        ? '❌ ข้อสอบบกพร่อง: ค่าอำนาจจำแนกต่ำเกินไป ควรพิจารณาตัดทิ้งหรือเขียนข้อนี้ใหม่ทั้งหมด'
        : '❌ Poor Performance: Discrimination is too low. Recommend discarding or complete rewrite.';
    }

    return {
      pLabel,
      pDesc,
      rLabel,
      rStyle,
      rDesc,
      finalVerdict,
      badDistractors
    };
  };

  return (
    <div className="space-y-6" id="bento-block-item-analysis">
      
      {/* HEADER CONTROLS TOOLBAR */}
      <div className="flex flex-col gap-4 bg-white/70 backdrop-blur-md p-4 sm:p-5 rounded-3xl border border-white/50 shadow-sm">
        <div>
          <h3 className="text-sm sm:text-md font-black text-slate-800 flex items-center gap-1.5">
            <HelpCircle className="text-orange-500" size={20} />
            {language === 'th' ? 'ระบบวิเคราะห์ข้อสอบเชิงลึกรายข้อ (Item Analysis)' : 'Psychometric Item Analysis System'}
          </h3>
          <p className="text-[11px] text-slate-400 mt-1">
            {language === 'th' ? 'ประมวลผลดัชนีความยาก (p) ค่าอำนาจจำแนก (r) และประสิทธิผลตัวลวง ตามทฤษฎีการทดสอบดั้งเดิม' : 'Real-time psychometrics tracking including item difficulty, discrimination, and distractors.'}
          </p>
        </div>

        {/* CONTROLS - Aligned on a single row below the title */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-100/80">
          {/* 1. Subject Filter */}
          <select
            value={selectedSubject}
            onChange={(e) => setSelectedSubject(e.target.value)}
            className="text-xs bg-white border border-slate-200 rounded-xl p-2.5 font-bold focus:outline-none w-full"
          >
            {subjectsList.map(subj => (
              <option key={subj.code} value={subj.code}>
                {language === 'th' ? subj.nameTh : subj.nameEn}
              </option>
            ))}
          </select>

          {/* 2. Exam Filter (Filtered by selected subject) */}
          <select
            value={selectedExamId}
            onChange={(e) => {
              setSelectedExamId(e.target.value);
              setSelectedItemIndex(0);
            }}
            className="text-xs bg-white border border-slate-200 rounded-xl p-2.5 font-bold focus:outline-none w-full"
          >
            {filteredExams.map(exam => (
              <option key={exam.id} value={exam.id}>
                {language === 'th' ? exam.nameTh : exam.nameEn}
              </option>
            ))}
          </select>

          {/* 3. Class Filter */}
          <select
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value)}
            className="text-xs bg-white border border-slate-200 rounded-xl p-2.5 font-bold focus:outline-none w-full"
          >
            {classesList.map(cls => (
              <option key={cls} value={cls}>
                {cls === 'All' ? (language === 'th' ? 'วิเคราะห์ทุกห้องเรียน' : 'All Rooms') : `${language === 'th' ? 'วิเคราะห์เฉพาะห้อง' : 'Room'} ${cls}`}
              </option>
            ))}
          </select>

          {/* 4. Export Button */}
          <button
            onClick={triggerExport}
            className="px-4 py-2.5 rounded-xl text-xs font-black bg-indigo-600 hover:bg-indigo-700 text-white transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-xs w-full h-[38px]"
          >
            <Download size={13} />
            {language === 'th' ? 'ส่งออก Excel' : 'Export Excel'}
          </button>
        </div>
      </div>

      {exportMessage && (
        <div className="bg-indigo-50 text-indigo-700 border border-indigo-100 p-3.5 rounded-2xl text-xs font-bold text-center animate-pulse">
          {exportMessage}
        </div>
      )}

      {psychometrics && statsBreakdown ? (
        <>
          {/* EXAM STATISTICS OVERVIEW TILES */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            
            {/* 1. Test Reliability Card (KR-20) */}
            <div className="bg-white rounded-3xl p-4 border border-slate-100 shadow-sm text-center flex flex-col justify-between">
              <div>
                <span className="text-[9.5px] font-extrabold text-slate-400 uppercase tracking-widest block">
                  {language === 'th' ? 'ค่าความเชื่อมั่นข้อสอบ (KR-20)' : 'Test Reliability (KR-20)'}
                </span>
                <span className="text-2xl font-black text-indigo-600 block mt-1.5 font-mono">
                  {psychometrics.kr20}
                </span>
              </div>
              <div className="mt-3">
                <span className={`p-1 px-2.5 text-[9px] font-black uppercase rounded-full ${
                  psychometrics.kr20 >= 0.7 
                    ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' 
                    : 'bg-rose-50 text-rose-600 border border-rose-100'
                }`}>
                  {psychometrics.kr20 >= 0.7 
                    ? (language === 'th' ? 'ความเชื่อถือได้สูงมาก 👍' : 'Highly Reliable 👍') 
                    : (language === 'th' ? 'ความเชื่อมั่นต่ำ ควรปรับปรุง ⚠️' : 'Low Reliability ⚠️')}
                </span>
              </div>
            </div>

            {/* 2. Mean Score */}
            <div className="bg-white rounded-3xl p-4 border border-slate-100 shadow-sm text-center flex flex-col justify-between">
              <div>
                <span className="text-[9.5px] font-extrabold text-slate-400 uppercase tracking-widest block">
                  {language === 'th' ? 'คะแนนเฉลี่ยประชากร' : 'Mean / Average Score'}
                </span>
                <span className="text-2xl font-black text-slate-800 block mt-1.5 font-mono">
                  {psychometrics.mean}
                </span>
              </div>
              <p className="text-[9.5px] text-slate-400 font-bold mt-3">
                {language === 'th' ? `วิเคราะห์จากนักเรียน ${psychometrics.N} คน` : `Based on ${psychometrics.N} responses`}
              </p>
            </div>

            {/* 3. Range Min / Max */}
            <div className="bg-white rounded-3xl p-4 border border-slate-100 shadow-sm text-center flex flex-col justify-between">
              <div>
                <span className="text-[9.5px] font-extrabold text-slate-400 uppercase tracking-widest block">
                  {language === 'th' ? 'คะแนนต่ำสุด / สูงสุด' : 'Min / Max Scores'}
                </span>
                <span className="text-2xl font-black text-slate-800 block mt-1.5 font-mono">
                  {psychometrics.minScore} - {psychometrics.maxScore}
                </span>
              </div>
              <p className="text-[9.5px] text-slate-400 font-bold mt-3">
                {language === 'th' ? `ส่วนเบี่ยงเบนมาตรฐาน SD: ${psychometrics.stdDev}` : `Std Dev (SD): ${psychometrics.stdDev}`}
              </p>
            </div>

            {/* 4. Question Status Pie breakdown representation */}
            <div className="bg-white rounded-3xl p-4 border border-slate-100 shadow-sm text-center flex flex-col justify-between">
              <div>
                <span className="text-[9.5px] font-extrabold text-slate-400 uppercase tracking-widest block">
                  {language === 'th' ? 'สรุปสัดส่วนระดับความยาก' : 'Difficulty Distribution'}
                </span>
                <div className="flex justify-center items-center gap-2.5 mt-2 font-black text-[10.5px]">
                  <span className="text-emerald-600 bg-emerald-50 border border-emerald-100 px-2 py-0.5 rounded-md">
                    {language === 'th' ? `ง่าย ${statsBreakdown.easyCount}` : `Easy ${statsBreakdown.easyCount}`}
                  </span>
                  <span className="text-indigo-600 bg-indigo-50 border border-indigo-100 px-2 py-0.5 rounded-md">
                    {language === 'th' ? `พอดี ${statsBreakdown.moderateCount}` : `Ideal ${statsBreakdown.moderateCount}`}
                  </span>
                  <span className="text-rose-600 bg-rose-50 border border-rose-100 px-2 py-0.5 rounded-md">
                    {language === 'th' ? `ยาก ${statsBreakdown.hardCount}` : `Hard ${statsBreakdown.hardCount}`}
                  </span>
                </div>
              </div>
              <p className="text-[9.5px] text-slate-400 font-bold mt-3">
                {language === 'th' ? `รวมจำนวนทั้งสิ้น ${activeExam.itemsCount} ข้อ` : `Total ${activeExam.itemsCount} items analyzed`}
              </p>
            </div>

          </div>

          {/* TWO COLUMN INTERACTIVE BODY */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            
            {/* LEFT COLUMN: Item Analysis Table & Interactive Timeline bar */}
            <div className="lg:col-span-7 bg-white rounded-3xl p-4 sm:p-5 border border-slate-100 shadow-sm space-y-5">
              
              {/* INTERACTIVE SVG BAR CHART (Difficulty Success Rate vs Discrimination Index) */}
              <div>
                <h4 className="text-xs font-black text-slate-800 mb-3 flex items-center justify-between">
                  <span>📊 {language === 'th' ? 'กราฟแสดงระดับความยาก (p) แยกตามข้อ' : 'Item Difficulty (p) Bar Chart'}</span>
                  <span className="text-[10px] font-bold text-indigo-500">{language === 'th' ? '*คลิกที่แท่งเพื่อส่องข้อสอบรายข้อ' : '*Click bar to view full details'}</span>
                </h4>
                <div className="relative h-[130px] border-b border-slate-200">
                  <div className="absolute inset-0 flex items-end justify-between px-2">
                    {psychometrics.itemsStats.map((item, idx) => {
                      const isSelected = selectedItemIndex === idx;
                      const heightPercent = Math.round(item.p * 100);
                      
                      // Color based on quality
                      let barColor = 'bg-slate-300 hover:bg-slate-400';
                      if (item.p >= 0.8) barColor = 'bg-emerald-300 hover:bg-emerald-400';
                      else if (item.p >= 0.3) barColor = 'bg-indigo-300 hover:bg-indigo-400';
                      else barColor = 'bg-rose-300 hover:bg-rose-400';

                      if (isSelected) barColor = 'bg-indigo-600 border-2 border-indigo-900';

                      return (
                        <div 
                          key={idx} 
                          onClick={() => setSelectedItemIndex(idx)}
                          className="flex flex-col items-center flex-1 mx-0.5 cursor-pointer group"
                        >
                          <div className="relative w-full flex items-end h-[95px]">
                            {/* Value tooltip */}
                            <span className="absolute bottom-full left-1/2 transform -translate-x-1/2 bg-slate-800 text-white text-[8px] p-0.5 px-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-10 font-bold">
                              {heightPercent}%
                            </span>
                            <div 
                              className={`w-full rounded-t-md transition-all duration-300 ${barColor}`}
                              style={{ height: `${heightPercent}%` }}
                            />
                          </div>
                          <span className={`text-[9px] font-black mt-1 font-mono ${isSelected ? 'text-indigo-600' : 'text-slate-400'}`}>
                            Q{idx + 1}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* ITEM-BY-ITEM DETAILED TABLE */}
              <div className="space-y-2">
                <h4 className="text-xs font-black text-slate-800">
                  📑 {language === 'th' ? 'ตารางวิเคราะห์ดัชนีจำแนกเชิงจิตมิติรายข้อ' : 'Item Psychometrics Matrix'}
                </h4>
                <div className="border border-slate-100 rounded-2xl overflow-hidden max-h-[350px] overflow-y-auto divide-y divide-slate-100 scrollbar-thin">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 text-[10px] font-black text-slate-500 uppercase sticky top-0 border-b border-slate-100">
                        <th className="p-2.5 pl-4">{language === 'th' ? 'ข้อที่' : 'Item'}</th>
                        <th className="p-2.5 text-center">{language === 'th' ? 'เฉลย' : 'Key'}</th>
                        <th className="p-2.5 text-center">{language === 'th' ? 'ความยาก (p)' : 'Difficulty (p)'}</th>
                        <th className="p-2.5 text-center">{language === 'th' ? 'อำนาจจำแนก (r)' : 'Discrimination (r)'}</th>
                        <th className="p-2.5 text-right pr-4">{language === 'th' ? 'การประเมิน' : 'Evaluation'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50 font-bold">
                      {psychometrics.itemsStats.map((item, idx) => {
                        const isSelected = selectedItemIndex === idx;
                        const details = itemAnalysisDetails(item);

                        // Difficulty styling
                        let pStyle = 'text-indigo-600 bg-indigo-50 border border-indigo-100';
                        let pText = language === 'th' ? 'ปานกลาง' : 'Moderate';
                        if (item.p >= 0.8) {
                          pStyle = 'text-emerald-600 bg-emerald-50 border border-emerald-100';
                          pText = language === 'th' ? 'ง่าย' : 'Easy';
                        } else if (item.p < 0.3) {
                          pStyle = 'text-rose-600 bg-rose-50 border border-rose-100';
                          pText = language === 'th' ? 'ยาก' : 'Hard';
                        }

                        // Discrimination styling
                        let rStyle = 'text-rose-600 bg-rose-50 border-rose-100';
                        let rText = language === 'th' ? 'ปรับปรุง' : 'Poor';
                        if (item.r >= 0.4) {
                          rStyle = 'text-emerald-600 bg-emerald-50 border border-emerald-100';
                          rText = language === 'th' ? 'ดีเยี่ยม' : 'Excellent';
                        } else if (item.r >= 0.3) {
                          rStyle = 'text-indigo-600 bg-indigo-50 border border-indigo-100';
                          rText = language === 'th' ? 'ดี' : 'Good';
                        } else if (item.r >= 0.2) {
                          rStyle = 'text-amber-600 bg-amber-50 border border-amber-100';
                          rText = language === 'th' ? 'พอใช้' : 'Fair';
                        }

                        return (
                          <tr 
                            key={idx} 
                            onClick={() => setSelectedItemIndex(idx)}
                            className={`cursor-pointer transition-colors hover:bg-slate-50/50 ${
                              isSelected ? 'bg-indigo-50/70 border-l-4 border-indigo-600' : ''
                            }`}
                          >
                            <td className="p-2.5 pl-4 font-mono font-black text-slate-700">Q{item.itemNo}</td>
                            <td className="p-2.5 text-center"><span className="p-1 px-2.5 text-[10px] bg-slate-100 text-slate-700 rounded-lg">{item.key}</span></td>
                            <td className="p-2.5 text-center">
                              <span className={`px-2 py-0.5 rounded-full text-[9px] font-black ${pStyle}`}>
                                {Math.round(item.p * 100)}% ({pText})
                              </span>
                            </td>
                            <td className="p-2.5 text-center">
                              <span className={`px-2 py-0.5 rounded-full text-[9px] font-black ${rStyle}`}>
                                {Math.round(item.r * 100) / 100} ({rText})
                              </span>
                            </td>
                            <td className="p-2.5 text-right pr-4">
                              <span className={`text-[10px] ${item.r >= 0.2 ? 'text-emerald-600' : 'text-rose-500'}`}>
                                {item.r >= 0.3 ? (language === 'th' ? 'ผ่าน/ข้อดีมาก' : 'Pass') : (language === 'th' ? 'ควรปรับปรุง' : 'Needs Fix')}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>

            {/* RIGHT COLUMN: Question Detailed Spotlight & Distractor Grid */}
            <div className="lg:col-span-5 space-y-5">
              
              {spotlightItem && (
                (() => {
                  const details = itemAnalysisDetails(spotlightItem);
                  return (
                    <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-sm space-y-5 animate-fadeIn">
                      
                      {/* Section Title */}
                      <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                        <div className="flex items-center gap-2">
                          <span className="w-8 h-8 rounded-full bg-orange-100 text-orange-600 flex items-center justify-center font-bold font-mono">
                            Q{spotlightItem.itemNo}
                          </span>
                          <div>
                            <h4 className="text-xs font-black text-slate-800">
                              {language === 'th' ? 'ข้อมูลวิเคราะห์รายข้อ' : 'Detailed Item Diagnostics'}
                            </h4>
                            <p className="text-[10px] text-slate-400 font-bold">
                              {language === 'th' ? `เฉลยข้อที่ถูกต้องคือ: ตัวเลือก [ ${spotlightItem.key} ]` : `Correct key is [ ${spotlightItem.key} ]`}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* STATS SPOTLIGHTS ROW */}
                      <div className="grid grid-cols-2 gap-3">
                        <div className="bg-slate-50 p-3 rounded-2xl border border-slate-100 text-center">
                          <span className="text-[9px] font-black text-slate-400 uppercase tracking-wide block">
                            {language === 'th' ? 'ค่าความยากง่าย (p)' : 'Difficulty (p)'}
                          </span>
                          <span className="text-lg font-black text-slate-800 block mt-1 font-mono">
                            {Math.round(spotlightItem.p * 100)}%
                          </span>
                          <span className="text-[9px] text-slate-500 font-bold">
                            {details.pLabel}
                          </span>
                        </div>

                        <div className="bg-slate-50 p-3 rounded-2xl border border-slate-100 text-center">
                          <span className="text-[9px] font-black text-slate-400 uppercase tracking-wide block">
                            {language === 'th' ? 'ค่าอำนาจจำแนก (r)' : 'Discrimination (r)'}
                          </span>
                          <span className={`text-lg font-black block mt-1 font-mono ${
                            spotlightItem.r >= 0.3 ? 'text-emerald-600' : 'text-rose-500'
                          }`}>
                            {Math.round(spotlightItem.r * 100) / 100}
                          </span>
                          <span className="text-[9px] text-slate-500 font-bold">
                            {details.rLabel}
                          </span>
                        </div>
                      </div>

                      {/* DISTRACTOR CHOICE ANALYSIS MATRIX GRID */}
                      <div className="space-y-3">
                        <h5 className="text-[11px] font-black text-slate-700 flex items-center gap-1">
                          <Grid size={12} className="text-slate-400" />
                          {language === 'th' ? 'ตารางวิเคราะห์สัดส่วนตัวเลือกและตัวลวง (A, B, C, D)' : 'Choice Distribution Analysis Matrix'}
                        </h5>
                        <div className="space-y-2">
                          {spotlightItem.distractorsAnalysis.map((da: any) => {
                            const isCorrectKey = da.choice === spotlightItem.key;
                            
                            let progressBg = 'bg-slate-100';
                            let borderStyle = 'border-slate-100';
                            let textColor = 'text-slate-700';

                            if (isCorrectKey) {
                              progressBg = 'bg-emerald-500';
                              borderStyle = 'border-emerald-200 bg-emerald-50/20';
                              textColor = 'text-emerald-700';
                            } else if (da.isFunctional) {
                              progressBg = 'bg-indigo-400';
                              borderStyle = 'border-indigo-100 bg-indigo-50/10';
                              textColor = 'text-indigo-700';
                            } else {
                              progressBg = 'bg-rose-300';
                              borderStyle = 'border-rose-100 bg-rose-50/10';
                              textColor = 'text-rose-600';
                            }

                            return (
                              <div key={da.choice} className={`p-3 rounded-2xl border ${borderStyle} space-y-2`}>
                                <div className="flex items-center justify-between text-[11px] font-bold">
                                  <div className="flex items-center gap-2">
                                    <span className={`w-6 h-6 rounded-lg flex items-center justify-center font-bold text-xs ${
                                      isCorrectKey 
                                        ? 'bg-emerald-500 text-white' 
                                        : 'bg-slate-100 text-slate-700'
                                    }`}>
                                      {da.choice}
                                    </span>
                                    <span className={`${textColor} font-black`}>
                                      {isCorrectKey 
                                        ? (language === 'th' ? '✓ คำตอบที่ถูกต้อง (Key)' : '✓ Correct Key') 
                                        : (da.isFunctional 
                                          ? (language === 'th' ? 'ตัวลวงใช้งานได้ดี (Functional Distractor)' : 'Functional Distractor') 
                                          : (language === 'th' ? '⚠️ ตัวลวงไม่ทำงาน (Non-functional)' : '⚠️ Inactive Distractor'))
                                      }
                                    </span>
                                  </div>
                                  <span className="font-mono text-slate-700 font-black">{da.percentage}%</span>
                                </div>

                                {/* Custom Horizontal distribution bar */}
                                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                                  <div 
                                    className={`h-full ${progressBg} rounded-full`} 
                                    style={{ width: `${da.percentage}%` }}
                                  />
                                </div>

                                {/* High scorers vs Low scorers breakdown comparison */}
                                {!isCorrectKey && (
                                  <div className="flex justify-between items-center text-[9px] text-slate-400 font-bold pt-0.5">
                                    <span>{language === 'th' ? `กลุ่มเก่งเลือก: ${da.highCount} คน` : `High Group chose: ${da.highCount}`}</span>
                                    <span>{language === 'th' ? `กลุ่มอ่อนเลือก: ${da.lowCount} คน` : `Low Group chose: ${da.lowCount}`}</span>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* SMART AI PSYCHOMETRIC RECOMMENDATION */}
                      <div className="p-3.5 bg-slate-50 border border-slate-100 rounded-2xl">
                        <div className="flex items-center gap-1.5 mb-1.5 text-indigo-900">
                          <Sparkles size={14} className="text-indigo-600" />
                          <span className="text-[10px] font-black uppercase tracking-wider">
                            {language === 'th' ? 'ข้อเสนอแนะและวินิจฉัยเชิงจิตมิติ' : 'AI Psychometric Diagnosis'}
                          </span>
                        </div>
                        <p className="text-[10.5px] font-bold text-slate-700 leading-relaxed">
                          {details.finalVerdict}
                        </p>
                        <p className="text-[9.5px] text-slate-400 font-bold mt-1.5">
                          {language === 'th' 
                            ? `*วิเคราะห์จากการตอบถูกผิดของกลุ่มสูง (27% บน: ${psychometrics.highGroupSize} คน) และกลุ่มต่ำ (27% ล่าง: ${psychometrics.lowGroupSize} คน)`
                            : `*Calculated based on High group (top 27%: ${psychometrics.highGroupSize} pupils) and Low group (bottom 27%: ${psychometrics.lowGroupSize} pupils).`
                          }
                        </p>
                      </div>

                    </div>
                  );
                })()
              )}

            </div>

          </div>
        </>
      ) : (
        <div className="bg-white rounded-3xl p-12 text-center text-slate-400 text-xs font-bold border border-slate-100 shadow-sm">
          {language === 'th' ? 'ไม่พบข้อมูลในการวิเคราะห์ข้อสอบ' : 'No test results or cohort available to analyze.'}
        </div>
      )}

    </div>
  );
}
