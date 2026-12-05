import React, { useState } from 'react';
import { Student, Assignment, MAX_WORKSHEET_POINTS, clampStudentScore, getSmartAssignmentStatus } from '../types';
import { StudentAvatar } from './StudentAvatar';
import { 
  Sparkles,   Search, 
  Coins, 
  ArrowUpDown, 
  Percent, 
  GraduationCap, 
  Sliders,
  CheckCircle,
  HelpCircle,
  FileSpreadsheet,
  Printer
} from 'lucide-react';

import { Language, translations } from '../lib/translations';

interface GradebookViewProps {
  students: Student[];
  assignments: Assignment[];
  updateStudentScore: (studentId: string, assignmentId: string, score: number) => void;
  onNavigate: (tab: string, itemDetailId?: string) => void;
  language?: Language;
  globalSearchTerm?: string;
  setGlobalSearchTerm?: (val: string) => void;
  updateAssignmentMaxPoints?: (assignmentId: string, maxPoints: number) => void;
  saveAllChanges?: (silent?: boolean) => void;
}

export default function GradebookView({
  students,
  assignments,
  updateStudentScore,
  onNavigate,
  language = 'th',
  globalSearchTerm,
  setGlobalSearchTerm,
  updateAssignmentMaxPoints,
  saveAllChanges
}: GradebookViewProps) {
  const t = translations[language];
  
  const [searchTerm, setSearchTerm] = React.useState('');
  
  React.useEffect(() => {
    if (globalSearchTerm !== undefined) {
      setSearchTerm(globalSearchTerm);
    }
  }, [globalSearchTerm]);

  const handleSearchChange = (val: string) => {
    setSearchTerm(val);
    if (setGlobalSearchTerm) {
      setGlobalSearchTerm(val);
    }
  };

  const [sortBy, setSortBy] = useState<'name' | 'avg-high' | 'avg-low'>('name');
  const [exportLogged, setExportLogged] = useState(false);
  const visibleStudents = React.useMemo(() => students.filter(s => !s.isHidden), [students]);
  const [selectedClassroom, setSelectedClassroom] = useState<string>('all');
  const availableClasses = Array.from(new Set(visibleStudents.map(s => s.className).filter(Boolean))) as string[];

  // Subject filtering
  const [selectedSubject, setSelectedSubject] = useState<string>('all');
  const availableSubjects = Array.from(new Set(assignments.map(asm => asm.subject).filter(Boolean))) as string[];

  // Assignment Title filtering
  const [selectedAssignmentTitle, setSelectedAssignmentTitle] = useState<string>('all');
  const availableAssignmentTitles = React.useMemo(() => {
    return Array.from(new Set(
      assignments
        .filter(asm => selectedSubject === 'all' || asm.subject === selectedSubject)
        .map(asm => asm.title)
        .filter(Boolean)
    )) as string[];
  }, [assignments, selectedSubject]);

  // If the selected title is not in the list of available titles when subject changes, reset it to 'all'
  React.useEffect(() => {
    if (selectedAssignmentTitle !== 'all' && !availableAssignmentTitles.includes(selectedAssignmentTitle)) {
      setSelectedAssignmentTitle('all');
    }
  }, [selectedSubject, availableAssignmentTitles, selectedAssignmentTitle]);

  const filteredAssignments = assignments.filter(asm => {
    if (selectedSubject !== 'all' && asm.subject !== selectedSubject) return false;
    if (selectedAssignmentTitle !== 'all' && asm.title !== selectedAssignmentTitle) return false;
    return true;
  });

  // Helper to calculate student averages
  const getStudentAverage = (student: Student) => {
    let sum = 0;
    let count = 0;
    
    filteredAssignments.forEach(asm => {
      // average is calculated on submitted or graded assignments
      const status = getSmartAssignmentStatus(student, asm.id);
      if (status === 'submitted' || status === 'late') {
        const score = student.scores[asm.id];
        if (score !== undefined) {
          sum += (score / asm.maxPoints) * 100;
          count++;
        }
      } else if (status === 'missing') {
        count++; // missing is 0 points but counts towards average
      }
    });

    return count > 0 ? Math.round(sum / count) : 0;
  };

  const getStudentTotalScore = (student: Student) => {
    let total = 0;
    filteredAssignments.forEach(asm => {
      const score = student.scores[asm.id];
      if (score !== undefined) {
        total += score;
      }
    });
    return total;
  };

  const getStudentTotalMaxPoints = (student: Student) => {
    let total = 0;
    filteredAssignments.forEach(asm => {
      total += asm.maxPoints;
    });
    return total;
  };

  const getLGGrade = (avg: number) => {
    if (avg >= 90) return { letter: 'A', color: 'bg-[#E6F9F0] text-[#27AE60] border-[#C2F9E6]' };
    if (avg >= 80) return { letter: 'B', color: 'bg-[#F5F0FF] text-[#7C6CC7] border-[#F0EEFF]' };
    if (avg >= 70) return { letter: 'C', color: 'bg-[#FFF9DB] text-amber-800 border-[#FFF3BF]' };
    if (avg >= 60) return { letter: 'D', color: 'bg-orange-50 text-orange-700 border-orange-200' };
    return { letter: 'F', color: 'bg-[#FFF0F6] text-[#D6336C] border-[#FFDEEB] font-bold' };
  };

  // Sort and filter students (exclude hidden students)
  const filteredStudents = [...visibleStudents]
    .filter(s => {
      if (selectedClassroom !== 'all' && s.className !== selectedClassroom) return false;
      return s.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
             s.studentId.toLowerCase().includes(searchTerm.toLowerCase());
    })
    .sort((a, b) => {
      if (selectedClassroom !== 'all') {
        const valA = a.rollNo !== undefined && a.rollNo !== null ? (typeof a.rollNo === 'number' ? a.rollNo : parseInt(a.rollNo.toString()) || 999) : 999;
        const valB = b.rollNo !== undefined && b.rollNo !== null ? (typeof b.rollNo === 'number' ? b.rollNo : parseInt(b.rollNo.toString()) || 999) : 999;
        return valA - valB;
      }
      if (sortBy === 'name') {
        return a.name.localeCompare(b.name);
      }
      const valA = a.rollNo !== undefined && a.rollNo !== null ? (typeof a.rollNo === 'number' ? a.rollNo : parseInt(a.rollNo.toString()) || 999) : 999;
      const valB = b.rollNo !== undefined && b.rollNo !== null ? (typeof b.rollNo === 'number' ? b.rollNo : parseInt(b.rollNo.toString()) || 999) : 999;
      if (sortBy === 'avg-high') {
        return valB - valA;
      } else {
        return valA - valB;
      }
    });

  // Calculate assignment-wise averages
  const getAssignmentAvg = (asmId: string) => {
    let sum = 0;
    let count = 0;
    visibleStudents.forEach(s => {
      const status = getSmartAssignmentStatus(s, asmId);
      if (status === 'submitted' || status === 'late') {
        const score = s.scores[asmId];
        if (score !== undefined) {
          sum += score;
          count++;
        }
      } else if (status === 'missing') {
        count++;
      }
    });
    return count > 0 ? Math.round(sum / count) : 0;
  };

  const handleExportCSV = () => {
    // BOM for Excel UTF-8
    let csvContent = "\uFEFF";
    
    // Headers: Student ID, Name, Class, [Assignment Titles...], Accumulated Score, Max Possible Score
    const assignmentHeaders = filteredAssignments.map(asm => `"${asm.title} (${asm.maxPoints})"`);
    const headers = language === 'th' ? [
      'รหัสประจำตัว',
      'ชื่อ-นามสกุล',
      'ห้องเรียน',
      ...assignmentHeaders,
      'คะแนนสะสม',
      'คะแนนสะสมเต็ม'
    ] : [
      'Student ID',
      'Student Name',
      'Classroom',
      ...assignmentHeaders,
      'Accumulated Score',
      'Max Possible Score'
    ];
    
    csvContent += headers.join(",") + "\n";
    
    filteredStudents.forEach(student => {
      const name = student.name;
      const studentId = student.studentId ?? '-';
      const className = student.className || '-';
      const totalScore = getStudentTotalScore(student);
      const totalMax = getStudentTotalMaxPoints(student);
      
      const assignmentScores = filteredAssignments.map(asm => {
        const score = student.scores[asm.id];
        const status = getSmartAssignmentStatus(student, asm.id);
        if (status === 'missing') return language === 'th' ? 'ขาดส่ง (0)' : 'Missing (0)';
        if (status === 'pending') return '—';
        return score !== undefined ? score : 0;
      });
      
      const row = [
        `"${studentId}"`,
        `"${name}"`,
        `"${className}"`,
        ...assignmentScores,
        `${totalScore}`,
        `${totalMax}`
      ];
      
      csvContent += row.join(",") + "\n";
    });
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const classSuffix = selectedClassroom === 'all' ? 'All' : selectedClassroom;
    link.setAttribute("href", url);
    link.setAttribute("download", `gradebook_report_${classSuffix}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    setExportLogged(true);
    setTimeout(() => setExportLogged(false), 3000);
  };

  const classStats = React.useMemo(() => {
    if (filteredStudents.length === 0) {
      return { avg: 0, max: 0, min: 0, stdDev: 0, totalStudentsCount: 0 };
    }

    const averages = filteredStudents.map(s => getStudentAverage(s));
    const sum = averages.reduce((acc, val) => acc + val, 0);
    const mean = sum / averages.length;

    const max = Math.max(...averages);
    const min = Math.min(...averages);

    // Calculate standard deviation x
    const variance = averages.reduce((acc, val) => acc + Math.pow(val - mean, 2), 0) / averages.length;
    const stdDev = Math.sqrt(variance);

    return {
      avg: Math.round(mean),
      max: Math.round(max),
      min: Math.round(min),
      stdDev: parseFloat(stdDev.toFixed(1)),
      totalStudentsCount: filteredStudents.length
    };
  }, [filteredStudents, filteredAssignments]);

  return (
    <div className="space-y-6" id="gradebook-view-root">
      
      {/* Title & Filters Compact Dashboard Block */}
      <div className="flex flex-col gap-4 bg-white/45 backdrop-blur-md p-4 sm:p-5 rounded-2xl border border-white/50 shadow-md transition-all duration-300 hover:scale-[1.012] hover:-translate-y-0.5 hover:shadow-lg" id="gradebook-main-header">
        
        {/* ROW 1: Title placed at the very top */}
        <div className="w-full">
          <h1 className="text-base sm:text-xl font-bold text-[#4A4A68] tracking-tight flex items-center gap-2 flex-wrap">
            <GraduationCap size={20} className="text-[#7C6CC7]" />
            <span>{language === 'th' ? 'สมุดบันทึกเกรดสะสม' : 'Interactive Gradebook'}</span>
          </h1>
        </div>

        {/* ROW 2: Subtitle placed on the second line */}
        <div className="w-full">
          <p className="text-xs sm:text-sm text-gray-500 font-medium leading-relaxed">
            {language === 'th' 
              ? 'บันทึกคะแนนเก็บแยกตามภาระงาน' 
              : 'Student × Assignment grade sheet.'}
          </p>
        </div>

        {/* ROW 3: Styled compact search, filters and controls */}
        <div className="flex flex-wrap items-center gap-1 sm:gap-1.5 pt-1 border-t border-[#F0EEFF]/60">
          
          {/* Compact Search */}
          <div className="relative shrink-0">
            <Search className="absolute left-2 top-2.5 text-gray-400" size={11} />
            <input
              type="text"
              placeholder={language === 'th' ? 'ค้นชื่อ/รหัส...' : 'Search...'}
              value={searchTerm}
              onChange={e => handleSearchChange(e.target.value)}
              className="pl-6 pr-2 py-1 bg-white/50 backdrop-blur-md text-[10px] rounded-xl border border-white/60 focus:outline-none focus:ring-1 focus:ring-[#7C6CC7] text-gray-700 w-24 sm:w-28 md:w-32 font-semibold h-8"
            />
          </div>

          {/* Compact Class Filter */}
          <select
            value={selectedClassroom}
            onChange={e => setSelectedClassroom(e.target.value)}
            className="text-[10px] font-bold text-gray-700 bg-white/50 backdrop-blur-md border border-white/60 px-1.5 sm:px-2 py-1 rounded-xl cursor-pointer outline-none focus:border-[#7C6CC7] transition-all h-8 shrink-0"
          >
            <option value="all">{language === 'th' ? 'ทุกห้อง' : 'All Classes'}</option>
            {availableClasses.map(room => (
              <option key={room} value={room}>{room}</option>
            ))}
          </select>

          {/* Compact Subject Filter */}
          <select
            value={selectedSubject}
            onChange={e => setSelectedSubject(e.target.value)}
            className="text-[10px] font-bold text-gray-700 bg-white/50 backdrop-blur-md border border-white/60 px-1.5 sm:px-2 py-1 rounded-xl cursor-pointer outline-none focus:border-[#7C6CC7] transition-all h-8 shrink-0"
          >
            <option value="all">{language === 'th' ? 'ทุกวิชา' : 'All Subjects'}</option>
            {availableSubjects.map(sub => (
              <option key={sub} value={sub}>{sub}</option>
            ))}
          </select>

          {/* Compact Assignment Title Filter */}
          <select
            value={selectedAssignmentTitle}
            onChange={e => setSelectedAssignmentTitle(e.target.value)}
            className="text-[10px] font-bold text-gray-700 bg-white/50 backdrop-blur-md border border-white/60 px-1.5 sm:px-2 py-1 rounded-xl cursor-pointer outline-none focus:border-[#7C6CC7] transition-all h-8 max-w-[100px] sm:max-w-[130px] truncate shrink-0"
            title={language === 'th' ? 'ตัวกรองชื่องาน' : 'Assignment title filter'}
          >
            <option value="all">{language === 'th' ? 'ทุกงาน' : 'All Assignments'}</option>
            {availableAssignmentTitles.map(title => (
              <option key={title} value={title}>{title}</option>
            ))}
          </select>

          {/* Sorted Options & Print aligned in ultra compact layout */}
          <div className="flex items-center gap-1.5 flex-nowrap overflow-x-auto no-scrollbar max-w-full shrink-0">
            <button
              onClick={() => setSortBy('name')}
              className={`px-3 py-1.5 text-xs rounded-[14px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                sortBy === 'name'
                  ? 'bg-[#A793F5] text-white'
                  : 'bg-[#F1EEFB] text-[#5B3FD1] hover:bg-[#E7E1F8]'
              }`}
            >
              {language === 'th' ? 'ก-ฮ' : 'A-Z'}
            </button>
            <button
              onClick={() => setSortBy('avg-high')}
              className={`px-3 py-1.5 text-xs rounded-[14px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                sortBy === 'avg-high'
                  ? 'bg-[#A793F5] text-white'
                  : 'bg-[#F1EEFB] text-[#5B3FD1] hover:bg-[#E7E1F8]'
              }`}
              title={language === 'th' ? 'เรียงตามเลขที่จากหลังไปหน้า (มากไปน้อย)' : 'Sort by Roll No High to Low'}
            >
              <span>{language === 'th' ? 'เลขที่ ↑' : 'Roll ↑'}</span>
            </button>
            <button
              onClick={() => setSortBy('avg-low')}
              className={`px-3 py-1.5 text-xs rounded-[14px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                sortBy === 'avg-low'
                  ? 'bg-[#A793F5] text-white'
                  : 'bg-[#F1EEFB] text-[#5B3FD1] hover:bg-[#E7E1F8]'
              }`}
              title={language === 'th' ? 'เรียงตามเลขที่จากหน้าไปหลัง (น้อยไปมาก)' : 'Sort by Roll No Low to High'}
            >
              <span>{language === 'th' ? 'เลขที่ ↓' : 'Roll ↓'}</span>
            </button>

            <button
              onClick={() => window.print()}
              className="flex items-center justify-center gap-1.5 px-3 py-1.5 bg-[#F1EEFB] hover:bg-[#E7E1F8] text-[#5B3FD1] rounded-[14px] transition-colors cursor-pointer no-print whitespace-nowrap shrink-0 text-xs font-medium"
              title={language === 'th' ? 'สั่งพิมพ์สมุดเกรดสะสม' : 'Print Gradebook'}
            >
              <Printer size={13} strokeWidth={1.6} className="shrink-0" />
              <span>{language === 'th' ? 'พิมพ์เกรด' : 'Print'}</span>
            </button>
          </div>

          {/* Explicit Save Gradebook scores changes button requested by user */}
          <button
            type="button"
            onClick={() => saveAllChanges?.(false)}
            className="px-4 py-1.5 bg-[#A793F5] hover:bg-[#957FEF] text-white font-medium rounded-[14px] transition-colors flex items-center justify-center gap-1 cursor-pointer text-xs shrink-0"
            id="gradebook-manual-save-btn"
            title={language === 'th' ? 'คลิกบันทึกข้อมูลเข้าสู่ระบบหลัก' : 'Save Grades Changes'}
          >
            <span>{language === 'th' ? 'บันทึกข้อมูล' : 'Save Data'}</span>
          </button>
        </div>
      </div>

      {/* Dynamic Statistical Summary Bento Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3" id="gradebook-stats-bento">
        {/* Class Average card */}
        <div className="bg-white/45 backdrop-blur-md p-4 rounded-2xl border border-white/50 shadow-xs flex flex-col justify-between hover:bg-white/70 transition-all">
          <div>
            <span className="text-[10px] sm:text-xs font-extrabold text-indigo-700 block uppercase tracking-wider">
              {language === 'th' ? 'ค่าเฉลี่ยคะแนนสอบ (Mean)' : 'Class Mean Score'}
            </span>
            <span className="text-xl sm:text-2xl font-mono font-black text-gray-800 mt-1 block">
              {classStats.avg}%
            </span>
          </div>
          <p className="text-[9px] text-[#7C6CC7] font-semibold mt-1">
            {language === 'th' ? `คิดจากนักเรียนทั้งหมด ${classStats.totalStudentsCount} คน` : `Based on ${classStats.totalStudentsCount} students`}
          </p>
        </div>

        {/* Highest Score card */}
        <div className="bg-white/45 backdrop-blur-md p-4 rounded-2xl border border-white/50 shadow-xs flex flex-col justify-between hover:bg-white/70 transition-all">
          <div>
            <span className="text-[10px] sm:text-xs font-extrabold text-[#27AE60] block uppercase tracking-wider">
              {language === 'th' ? 'คะแนนเฉลี่ยสูงสุด (Max)' : 'Highest Avg Score'}
            </span>
            <span className="text-xl sm:text-3xl font-mono font-black text-emerald-600 mt-1 block">
              {classStats.max}%
            </span>
          </div>
          <p className="text-[9px] text-emerald-600 font-semibold mt-1">
            {language === 'th' ? 'สถิติอันดับคะแนนสูงสุด' : 'Peak class performance score'}
          </p>
        </div>

        {/* Lowest Score card */}
        <div className="bg-white/45 backdrop-blur-md p-4 rounded-2xl border border-white/50 shadow-xs flex flex-col justify-between hover:bg-white/70 transition-all">
          <div>
            <span className="text-[10px] sm:text-xs font-extrabold text-[#D6336C] block uppercase tracking-wider">
              {language === 'th' ? 'คะแนนเฉลี่ยต่ำสุด (Min)' : 'Lowest Avg Score'}
            </span>
            <span className="text-xl sm:text-3xl font-mono font-black text-rose-600 mt-1 block">
              {classStats.min}%
            </span>
          </div>
          <p className="text-[9px] text-rose-600 font-semibold mt-1">
            {language === 'th' ? 'อันดับคะแนนต่ำสุด' : 'Minimum registered mean score'}
          </p>
        </div>

        {/* Standard Deviation card */}
        <div className="bg-white/45 backdrop-blur-md p-4 rounded-2xl border border-white/50 shadow-xs flex flex-col justify-between hover:bg-white/70 transition-all">
          <div>
            <span className="text-[10px] sm:text-xs font-extrabold text-amber-800 block uppercase tracking-wider">
              {language === 'th' ? 'ส่วนเบี่ยงเบนมาตรฐาน (SD)' : 'Std Deviation (S.D.)'}
            </span>
            <span className="text-xl sm:text-3xl font-mono font-black text-amber-600 mt-1 block">
              ±{classStats.stdDev}%
            </span>
          </div>
          <p className="text-[9px] text-amber-600 font-semibold mt-1">
            {language === 'th' 
              ? (classStats.stdDev < 10 ? '✓ เรียนดีเกาะกลุ่มกันได้ดีเยี่ยม' : '⚡ คะแนนค่อนข้างกระจายตัว') 
              : (classStats.stdDev < 10 ? '✓ Good class learning parity' : '⚡ Score variance detected')}
          </p>
        </div>
      </div>
      {/* Grid Board container */}
      <div className="bg-white/45 backdrop-blur-md rounded-3xl sm:rounded-[2.5rem] border border-white/50 shadow-md overflow-hidden transition-all duration-300 hover:scale-[1.008] hover:-translate-y-0.5 hover:shadow-lg" id="gradebook-card-body">
        
        {/* Core Spreadsheet table with sideways overflows */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse table-auto min-w-[900px]">
            <thead>
              <tr className="border-b border-[#F0EEFF] text-[11px] text-gray-400 uppercase tracking-wider font-bold bg-[#F8F7FF]">
                <th className="py-3 pl-6 w-48 sticky left-0 bg-[#F8F7FF] z-10 font-bold text-gray-500">{language === 'th' ? 'รายชื่อนักเรียน' : 'Student Name'}</th>
                
                {/* Dynamic Assignments Header columns */}
                {filteredAssignments.map(asm => (
                  <th key={asm.id} className="py-3 px-4 text-center">
                    <div className="inline-flex flex-col items-center">
                      <span className="text-[10px] font-bold text-[#2D2D3A] truncate whitespace-nowrap block max-w-[124px]" title={asm.title}>
                        {asm.title.slice(0, 3)}
                      </span>
                      <span className="text-[9px] font-mono text-[#A0A0B8] mt-1 normal-case bg-white border border-[#F0EEFF] px-1 py-0.5 rounded-md">
                        {asm.subject}
                      </span>
                    </div>
                  </th>
                ))}
                
                {/* Overall Rating Rating Grade */}
                <th className="py-3 text-center pr-6 w-32 bg-[#F5F0FF] font-bold text-[#7C6CC7]">
                  {language === 'th' ? 'คะแนนสะสม' : 'Accumulated Score'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F8F7FF]">
              {filteredStudents.map((student) => {
                const sAverage = getStudentAverage(student);
                const letterGradeObj = getLGGrade(sAverage);
                
                return (
                  <tr key={student.id} className="hover:bg-[#F5F0FF]/15 transition-colors">

                    {/* Student Profile Nav Name */}
                    <td 
                      className="py-3 pl-6 font-bold text-[#2D2D3A] sticky left-0 bg-white z-10 hover:text-[#7C6CC7] cursor-pointer group"
                      onClick={() => onNavigate('students', student.id)}
                    >
                      <div className="flex items-center gap-2">
                        <StudentAvatar student={student} size="sm" />
                        <span className="group-hover:underline text-xs tracking-tight line-clamp-1">{student.name}</span>
                      </div>
                    </td>

                    {/* Interactive Input Cells */}
                    {filteredAssignments.map(asm => {
                      const currentScore = student.scores[asm.id] || 0;
                      const status = getSmartAssignmentStatus(student, asm.id);
                      
                      const isMissing = status === 'missing';
                      const isPending = status === 'pending';
                      
                      // Consistent border, background and shadow for all text boxes (capsules)
                      const capsuleColor = 'bg-white border-slate-200 hover:border-[#7C6CC7]/50 shadow-xs text-slate-700';
                      const textOpacityClass = isMissing ? 'opacity-40 text-slate-400 line-through' : isPending ? 'opacity-50 text-slate-400' : 'text-slate-800 font-black';
                      const slashColorClass = isMissing || isPending ? 'text-slate-300' : 'text-slate-600';

                      return (
                        <td key={asm.id} className="py-1 px-2 text-center">
                          <div className={`flex items-center justify-center gap-1 px-3 py-1 rounded-full border transition-all h-8 max-w-[88px] mx-auto ${capsuleColor}`}>
                            
                            <input
                              type="number"
                              min={0}
                              max={Math.min(MAX_WORKSHEET_POINTS, asm.maxPoints)}
                              value={isMissing ? 0 : isPending ? '' : currentScore}
                              disabled={isPending || isMissing}
                              placeholder="—"
                              onChange={(e) => {
                                const cappedMax = Math.min(MAX_WORKSHEET_POINTS, asm.maxPoints || MAX_WORKSHEET_POINTS);
                                const val = clampStudentScore(Number(e.target.value), cappedMax);
                                updateStudentScore(student.id, asm.id, val);
                              }}
                              className={`w-10 text-center font-mono text-xs bg-transparent border-none outline-none focus:ring-0 focus:outline-none p-0 ${textOpacityClass}`}
                            />
                            
                            <span className={`text-[9px] font-extrabold select-none shrink-0 ${slashColorClass}`}>/ {Math.min(MAX_WORKSHEET_POINTS, asm.maxPoints)}</span>
                          </div>
                        </td>
                      );
                    })}

                    {/* GPA / Average Column */}
                    <td className="py-3 text-center pr-6 bg-[#FBFBFF]">
                      <div className="flex items-center justify-center gap-1 font-mono text-xs font-bold text-gray-800">
                        <span>{getStudentTotalScore(student)}</span>
                        <span className="text-[10px] text-gray-400 font-medium">/ {getStudentTotalMaxPoints(student)}</span>
                      </div>
                    </td>

                  </tr>
                );
              })}

              {/* Summary Average Row at very bottom */}
              <tr className="bg-[#F8F7FF] font-bold">
                <td className="py-4 pl-6 text-xs text-[#7C6CC7] sticky left-0 bg-[#F8F7FF] z-10">
                  {language === 'th' ? 'ค่าเฉลี่ยห้องเรียน' : 'Class Assignment Average'}
                </td>
                
                {filteredAssignments.map(asm => {
                   const asmAverage = getAssignmentAvg(asm.id);
                   const isExcellent = asmAverage >= 80;

                  return (
                    <td key={asm.id} className="py-4 px-4 text-center">
                      <div className="inline-flex flex-col items-center">
                        <span className={`text-sm font-mono ${isExcellent ? 'text-[#7C6CC7]' : 'text-gray-700'}`}>
                          {asmAverage}%
                        </span>
                        <span className="text-[8px] font-normal uppercase text-gray-400 tracking-wider">
                          {language === 'th' 
                            ? (asmAverage >= 80 ? '🎯 ได้ตามเป้าหมาย' : '⚠️ ต่ำกว่าเกณฑ์') 
                            : (asmAverage >= 80 ? '🎯 Target Met' : '⚠️ Needs Attention')}
                        </span>
                      </div>
                    </td>
                  );
                })}

                <td className="py-4 pr-6 text-center text-xs font-bold text-[#7C6CC7] bg-[#F5F0FF]">
                  {(() => {
                    const avgScore = filteredStudents.length > 0 
                      ? Math.round(filteredStudents.reduce((acc, s) => acc + getStudentTotalScore(s), 0) / filteredStudents.length) 
                      : 0;
                    const maxScore = filteredAssignments.reduce((acc, asm) => acc + asm.maxPoints, 0);
                    return language === 'th' 
                      ? `เฉลี่ยคะแนนสะสม: ${avgScore} / ${maxScore}` 
                      : `Avg Acc Score: ${avgScore} / ${maxScore}`;
                  })()}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Legend Panel and simulated Excel actions */}
        <div className="p-4 bg-[#F8F7FF] border-t border-[#F0EEFF] flex flex-col md:flex-row items-center justify-between text-[11px] text-[#A0A0B8] gap-2">
          <div className="flex flex-wrap items-center gap-4">
            <span className="text-gray-400 font-bold uppercase">{language === 'th' ? 'คำอธิบายสี' : 'Color Reference'}</span>
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[#27AE60]"></span> 
              {language === 'th' ? 'ดีเยี่ยม (≥85%)' : 'Excellent (≥85%)'}
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-yellow-500"></span> 
              {language === 'th' ? 'ปานกลาง (56% - 84%)' : 'Average (56% - 84%)'}
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[#D6336C]"></span> 
              {language === 'th' ? 'ต่ำกว่าเกณฑ์ (≤55%)' : 'Low (≤55%)'}
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[#A0A0B8]"></span> 
              {language === 'th' ? 'รอข้อมูล / ขาดส่ง' : 'Missing / Pending'}
            </span>
          </div>
          <div className="flex items-center gap-3 no-print">
            {exportLogged && (
              <span className="text-[#27AE60] font-bold text-[10px] animate-pulse">
                {language === 'th' ? '✓ ดาวน์โหลดใบเกรดเรียบร้อย!' : '✓ Grade sheet downloaded successfully!'}
              </span>
            )}
            <button 
              onClick={handleExportCSV}
              className="px-4 py-1.5 bg-white hover:bg-[#F5F0FF] text-[#7C6CC7] border border-[#F0EEFF] rounded-xl text-[10px] font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
            >
              <FileSpreadsheet size={12} className="text-[#7C6CC7]" />
              <span>{language === 'th' ? 'ดาวน์โหลดสมุดเกรด (.csv)' : 'Download Grade Sheet (.csv)'}</span>
            </button>
          </div>
        </div>

      </div>

    </div>
  );
}
