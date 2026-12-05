import React, { useState, useMemo } from 'react';
import { Student, Assignment, getSmartAssignmentStatus } from '../types';
import { 
  LineChart, 
  BarChart3, 
  Activity, 
  Award, 
  AlertCircle, 
  TrendingUp, 
  Sparkles, 
  Calendar, 
  BookOpen, 
  TrendingDown, 
  Info 
} from 'lucide-react';

interface StudentProgressChartProps {
  student: Student;
  assignments: Assignment[];
  students: Student[];
}

export default function StudentProgressChart({
  student,
  assignments,
  students
}: StudentProgressChartProps) {
  // Chart types: 'curve' (Smoothed Area), 'bars' (Side-by-side comparative), 'trend' (Step progress list)
  const [chartMode, setChartMode] = useState<'curve' | 'bars' | 'trend'>('curve');
  const [selectedSubject, setSelectedSubject] = useState<string>('All');
  
  // Track hovered or selected node for detailed interactive spotlight
  const [activeNodeIndex, setActiveNodeIndex] = useState<number | null>(null);
  const [showClassAvg, setShowClassAvg] = useState<boolean>(true);

  // Extract unique subjects from assignments list
  const subjectsList = useMemo(() => {
    const list = new Set(assignments.map(a => a.subject));
    return ['All', ...Array.from(list)];
  }, [assignments]);

  // Formulate filtered chart datasets
  const chartData = useMemo(() => {
    const filtered = assignments.filter(asm => 
      selectedSubject === 'All' || asm.subject === selectedSubject
    );

    return filtered.map(asm => {
      const rawScore = student.scores[asm.id];
      const status = getSmartAssignmentStatus(student, asm.id);
      const hasScore = status === 'submitted' || status === 'late';
      const score = hasScore && rawScore !== undefined ? rawScore : 0;
      
      const percentage = asm.maxPoints > 0 ? Math.round((score / asm.maxPoints) * 100) : 0;

      // Calculate class average for this assignment
      let totalClassScore = 0;
      let countClassParticipants = 0;
      students.forEach(s => {
        const sStatus = getSmartAssignmentStatus(s, asm.id);
        if (sStatus === 'submitted' || sStatus === 'late') {
          const sScore = s.scores[asm.id];
          if (sScore !== undefined) {
            totalClassScore += sScore;
            countClassParticipants++;
          }
        } else if (sStatus === 'missing') {
          countClassParticipants++; // count as 0/max
        }
      });

      const classAvgScore = countClassParticipants > 0 
        ? Math.round(totalClassScore / countClassParticipants) 
        : 0;
      const classAvgPercentage = asm.maxPoints > 0 
        ? Math.round((classAvgScore / asm.maxPoints) * 100) 
        : 0;

      return {
        assignmentId: asm.id,
        title: asm.title,
        subject: asm.subject,
        dueDate: asm.dueDate,
        maxPoints: asm.maxPoints,
        studentScore: score,
        studentPercentage: percentage,
        classPercentage: classAvgPercentage,
        status
      };
    });
  }, [assignments, student, students, selectedSubject]);

  // Handle defaulting active node index on base update
  const resolvedActiveIndex = activeNodeIndex !== null && activeNodeIndex < chartData.length 
    ? activeNodeIndex 
    : chartData.length > 0 ? chartData.length - 1 : null;

  const spotlightData = resolvedActiveIndex !== null ? chartData[resolvedActiveIndex] : null;

  // Grade descriptor helper
  const getProgressLabel = (pct: number) => {
    if (pct >= 90) return { label: 'Elite Achievement (A)', color: 'text-[#27AE60]', bg: 'bg-[#E6F9F0] border-[#C2F9E6]' };
    if (pct >= 80) return { label: 'Above Average (B)', color: 'text-[#7C6CC7]', bg: 'bg-[#F5F0FF] border-[#F0EEFF]' };
    if (pct >= 70) return { label: 'Satisfactory (C)', color: 'text-[#F08C00]', bg: 'bg-[#FFF9DB] border-[#FFF3BF]' };
    if (pct >= 60) return { label: 'Approaching Pass (D)', color: 'text-amber-800', bg: 'bg-[#FFF9DB]' };
    return { label: 'Urgent Support Required (F)', color: 'text-[#D6336C]', bg: 'bg-[#FFF0F6] border-[#FFDEEB]' };
  };

  // SVG Geometry Constants for Line and Bar graph math
  const width = 500;
  const height = 180;
  const paddingLeft = 35;
  const paddingRight = 15;
  const paddingTop = 20;
  const paddingBottom = 30;

  const chartInnerWidth = width - paddingLeft - paddingRight;
  const chartInnerHeight = height - paddingTop - paddingBottom;

  // Grid ticks
  const ticks = [100, 75, 50, 25, 0];

  // Helper score converter to Y Coordinate
  const getY = (percentage: number) => {
    const ratio = Math.max(0, Math.min(100, percentage)) / 100;
    return height - paddingBottom - (ratio * chartInnerHeight);
  };

  // Helper index converter to X Coordinate
  const getX = (index: number, total: number) => {
    if (total <= 1) return paddingLeft + chartInnerWidth / 2;
    const spacing = chartInnerWidth / (total - 1);
    return paddingLeft + index * spacing;
  };

  // Smooth Bezier Spline SVG path calculations
  const calculateSplinePath = (points: {x: number, y: number}[]) => {
    if (points.length === 0) return '';
    if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
    
    let path = `M ${points[0].x} ${points[0].y}`;
    for (let i = 0; i < points.length - 1; i++) {
      const current = points[i];
      const next = points[i + 1];
      const cpX1 = current.x + (next.x - current.x) / 3;
      const cpY1 = current.y;
      const cpX2 = current.x + 2 * (next.x - current.x) / 3;
      const cpY2 = next.y;
      path += ` C ${cpX1} ${cpY1}, ${cpX2} ${cpY2}, ${next.x} ${next.y}`;
    }
    return path;
  };

  // Student trend calculations for general summary card
  const calculatedTrend = useMemo(() => {
    if (chartData.length < 2) return { status: 'stable', text: 'Steady pace' };
    const validScores = chartData.filter(d => d.status !== 'pending' && d.status !== 'missing');
    if (validScores.length < 2) return { status: 'stable', text: 'Insufficent graded data' };
    
    // Compare first half to second half
    const half = Math.ceil(validScores.length / 2);
    const firstHalfAvg = validScores.slice(0, half).reduce((sum, d) => sum + d.studentPercentage, 0) / half;
    const secondHalfAvg = validScores.slice(half).reduce((sum, d) => sum + d.studentPercentage, 0) / (validScores.length - half);
    
    const diff = Math.round(secondHalfAvg - firstHalfAvg);
    if (diff > 4) {
      return { status: 'growing', text: `Improving upward trend (+${diff}% growth on recent tasks)` };
    } else if (diff < -4) {
      return { status: 'warning', text: `Performance slippage detected (${diff}% decrease on recent tasks)` };
    }
    return { status: 'stable', text: 'Consistent grades maintained across subjects' };
  }, [chartData]);

  return (
    <div className="bg-white/45 backdrop-blur-md p-4 sm:p-6 rounded-3xl sm:rounded-[2.5rem] border border-white/50 shadow-md space-y-6" id="student-progress-chart-block">
      
      {/* Header and Filter Toolbox Panel */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-1.5">
            <span className="p-1 px-2.5 text-[10px] uppercase tracking-wide font-extrabold bg-[#F5F0FF] text-[#7C6CC7] rounded-lg">
              Class analytics
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] text-gray-400">
              <Activity size={12} className="text-[#7C6CC7]" /> Interactive Map
            </span>
          </div>
          <h3 className="text-md font-bold text-[#2D2D3A] mt-1 flex items-center gap-2">
            Academic Progress Ledger
          </h3>
          <p className="text-xs text-gray-400 mt-0.5">
            <span className="hidden lg:inline">Dynamic grades timeline: switch curves, subjects, and click points for reports.</span>
            <span className="inline lg:hidden">Dynamic grades timeline</span>
          </p>
        </div>

        {/* Filters Bento block */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Subject Switch Roller */}
          <div className="flex items-center gap-1 bg-[#F8F7FF] p-1 rounded-xl border border-[#F0EEFF]">
            {subjectsList.slice(0, 4).map(sub => (
              <button
                key={sub}
                onClick={() => {
                  setSelectedSubject(sub);
                  setActiveNodeIndex(null);
                }}
                className={`px-2.5 py-1 text-[10px] rounded-lg font-bold transition-all ${
                  selectedSubject === sub 
                    ? 'bg-white text-[#7C6CC7] shadow-xs' 
                    : 'text-gray-400 hover:text-gray-650'
                }`}
              >
                {sub}
              </button>
            ))}
          </div>

          {/* Graphical Mode Controller */}
          <div className="flex bg-[#F8F7FF] p-1 rounded-xl border border-[#F0EEFF]">
            <button
              onClick={() => setChartMode('curve')}
              title="Spline Area curve"
              className={`p-1.5 rounded-lg transition-all ${
                chartMode === 'curve' ? 'bg-[#7C6CC7] text-white shadow-xs' : 'text-gray-400 hover:text-gray-600'
              }`}
            >
              <Activity size={14} />
            </button>
            <button
              onClick={() => setChartMode('bars')}
              title="Comparative Rounded Bar Chart"
              className={`p-1.5 rounded-lg transition-all ${
                chartMode === 'bars' ? 'bg-[#7C6CC7] text-white shadow-xs' : 'text-gray-400 hover:text-gray-600'
              }`}
            >
              <BarChart3 size={14} />
            </button>
            <button
              onClick={() => setChartMode('trend')}
              title="Grading Step Trend Matrix"
              className={`p-1.5 rounded-lg transition-all ${
                chartMode === 'trend' ? 'bg-[#7C6CC7] text-white shadow-xs' : 'text-gray-400 hover:text-gray-600'
              }`}
            >
              <LineChart size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Main Plot Drawing Canvas block */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 items-stretch">
        
        {/* Canvas column */}
        <div className="md:col-span-3 bg-white/30 backdrop-blur-sm rounded-3xl border border-white/40 p-4 flex flex-col justify-between relative min-h-[220px]">
          
          {/* Quick Toggle Controls */}
          <div className="absolute top-3 right-3 flex items-center gap-3 bg-white/80 backdrop-blur-xs px-2.5 py-1 rounded-xl border border-[#F0EEFF] text-[9px] font-bold text-gray-500 z-10">
            <label className="flex items-center gap-1 cursor-pointer">
              <input 
                type="checkbox" 
                checked={showClassAvg} 
                onChange={(e) => setShowClassAvg(e.target.checked)}
                className="rounded text-[#7C6CC7] border-gray-300 focus:ring-0"
              />
              <span>Class Reference Avg</span>
            </label>
          </div>

          {chartData.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-6 text-gray-400">
              <AlertCircle size={24} className="text-gray-300 mb-2" />
              <p className="text-xs">No assignments logged under subject "{selectedSubject}" for this profile.</p>
            </div>
          ) : (
            <div className="w-full flex-1">
              <svg 
                viewBox={`0 0 ${width} ${height}`} 
                className="w-full h-full overflow-visible select-none"
              >
                {/* Gradients declarations */}
                <defs>
                  <linearGradient id="curveGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#7C6CC7" stopOpacity="0.18" />
                    <stop offset="100%" stopColor="#7C6CC7" stopOpacity="0.00" />
                  </linearGradient>
                  <linearGradient id="blueGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0369A1" stopOpacity="0.15" />
                    <stop offset="100%" stopColor="#0369A1" stopOpacity="0.00" />
                  </linearGradient>
                </defs>

                {/* Y-Axis Horizontal Grid Lines */}
                {ticks.map((tick) => {
                  const y = getY(tick);
                  const isPassing = tick === 60;
                  return (
                    <g key={tick} className="opacity-80">
                      <line 
                        x1={paddingLeft} 
                        y1={y} 
                        x2={width - paddingRight} 
                        y2={y} 
                        stroke={isPassing ? '#FFF0F6' : '#F0EEFF'} 
                        strokeWidth={isPassing ? 1.5 : 1}
                        strokeDasharray={isPassing ? '1 0' : '3 3'}
                      />
                      <text 
                        x={paddingLeft - 8} 
                        y={y + 3} 
                        textAnchor="end" 
                        className={`text-[9px] font-mono font-bold ${
                          isPassing ? 'fill-[#D6336C]' : 'fill-[#A2A2B2]'
                        }`}
                      >
                        {tick}%
                      </text>
                    </g>
                  );
                })}

                {/* Render Selected Chart Theme mode */}
                {chartMode === 'curve' && (() => {
                  const sPoints = chartData.map((d, index) => ({
                    x: getX(index, chartData.length),
                    y: getY(d.studentPercentage)
                  }));

                  const cPoints = chartData.map((d, index) => ({
                    x: getX(index, chartData.length),
                    y: getY(d.classPercentage)
                  }));

                  const sLinePath = calculateSplinePath(sPoints);
                  const cLinePath = calculateSplinePath(cPoints);

                  const sAreaPath = sPoints.length > 0 
                    ? `${sLinePath} L ${sPoints[sPoints.length - 1].x} ${getY(0)} L ${sPoints[0].x} ${getY(0)} Z`
                    : '';

                  return (
                    <g>
                      {/* Gradient Fill under spline path */}
                      {sAreaPath && (
                        <path d={sAreaPath} fill="url(#curveGradient)" />
                      )}

                      {/* Class Average dashed reference trail */}
                      {showClassAvg && cLinePath && (
                        <path 
                          d={cLinePath} 
                          fill="none" 
                          stroke="#cbd5e1" 
                          strokeWidth="1.5" 
                          strokeDasharray="4 4" 
                        />
                      )}

                      {/* Student primary glowing path stroke */}
                      {sLinePath && (
                        <path 
                          d={sLinePath} 
                          fill="none" 
                          stroke="#7C6CC7" 
                          strokeWidth="2.5" 
                          strokeLinecap="round"
                        />
                      )}

                      {/* Nodes interaction spots */}
                      {sPoints.map((pt, index) => {
                        const d = chartData[index];
                        const isSpotlight = index === resolvedActiveIndex;
                        const isMissing = d.status === 'missing';
                        
                        return (
                          <g 
                            key={index} 
                            className="cursor-pointer group"
                            onClick={() => setActiveNodeIndex(index)}
                          >
                            {/* Spotlight pulsing glow halo */}
                            {isSpotlight && (
                              <circle 
                                cx={pt.x} 
                                cy={pt.y} 
                                r="9" 
                                fill="#7C6CC7" 
                                fillOpacity="0.2"
                                className="animate-ping"
                              />
                            )}

                            {/* Node Anchor */}
                            <circle 
                              cx={pt.x} 
                              cy={pt.y} 
                              r={isSpotlight ? '6.5' : '4'} 
                              fill={isMissing ? '#D6336C' : '#FFFFFF'} 
                              stroke={isMissing ? '#FFDEEB' : '#7C6CC7'} 
                              strokeWidth={isSpotlight ? '2.5' : '1.8'} 
                              className="transition-all hover:scale-125"
                            />

                            {/* Value label */}
                            {isSpotlight && (
                              <g>
                                <rect 
                                  x={pt.x - 18} 
                                  y={pt.y - 20} 
                                  width="36" 
                                  height="14" 
                                  rx="4" 
                                  fill="#4A4A68" 
                                />
                                <text 
                                  x={pt.x} 
                                  y={pt.y - 10} 
                                  textAnchor="middle" 
                                  className="text-[8px] font-mono font-bold fill-white"
                                >
                                  {d.studentPercentage}%
                                </text>
                              </g>
                            )}
                          </g>
                        );
                      })}
                    </g>
                  );
                })()}

                {chartMode === 'bars' && (() => {
                  const padding = 15;
                  const totalBars = chartData.length;
                  const availableWidth = chartInnerWidth - (padding * 2);
                  const barGroupWidth = availableWidth / totalBars;
                  const singleBarWidth = Math.max(4, Math.min(14, barGroupWidth / 3));

                  return (
                    <g>
                      {chartData.map((d, index) => {
                        const startX = paddingLeft + padding + (index * barGroupWidth) + (barGroupWidth / 4);
                        
                        const sY = getY(d.studentPercentage);
                        const sHeight = getY(0) - sY;

                        const cY = getY(d.classPercentage);
                        const cHeight = getY(0) - cY;

                        const isSpotlight = index === resolvedActiveIndex;

                        return (
                          <g 
                            key={index} 
                            className="cursor-pointer group"
                            onClick={() => setActiveNodeIndex(index)}
                          >
                            {/* Spotlight background tile */}
                            {isSpotlight && (
                              <rect 
                                x={startX - 10} 
                                y={paddingTop} 
                                width={barGroupWidth} 
                                height={chartInnerHeight} 
                                fill="#F5F0FF" 
                                fillOpacity="0.4"
                                rx="8"
                              />
                            )}

                            {/* Class Reference Average Column Bar (Pastel slate tone) */}
                            {showClassAvg && (
                              <rect 
                                x={startX} 
                                y={cY} 
                                width={singleBarWidth} 
                                height={Math.max(2, cHeight)} 
                                fill="#E2E8F0" 
                                rx={singleBarWidth / 2}
                              />
                            )}

                            {/* Student primary Column Bar (Pastel Purple) */}
                            <rect 
                              x={startX + (showClassAvg ? singleBarWidth + 2 : 0)} 
                              y={sY} 
                              width={singleBarWidth} 
                              height={Math.max(2, sHeight)} 
                              fill={d.status === 'missing' ? '#FFF0F6' : (isSpotlight ? '#7C6CC7' : '#9B8EF1')} 
                              stroke={d.status === 'missing' ? '#D6336C' : 'transparent'}
                              strokeWidth={0.5}
                              className="transition-all hover:opacity-90"
                              rx={singleBarWidth / 2}
                            />

                            {/* Quick percentage text badge */}
                            {isSpotlight && (
                              <text 
                                x={startX + (showClassAvg ? singleBarWidth : 0)} 
                                y={Math.min(sY, cY) - 5}
                                textAnchor="middle"
                                className="text-[8px] font-mono font-extrabold fill-[#7C6CC7]"
                              >
                                {d.studentPercentage}%
                              </text>
                            )}
                          </g>
                        );
                      })}
                    </g>
                  );
                })()}

                {chartMode === 'trend' && (() => {
                  const sPoints = chartData.map((d, index) => ({
                    x: getX(index, chartData.length),
                    y: getY(d.studentPercentage)
                  }));

                  return (
                    <g>
                      {/* Dotted progression trace line */}
                      {sPoints.length > 1 && (
                        <path 
                          d={sPoints.map((p, i) => `${i===0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')}
                          fill="none"
                          stroke="#7C6CC7"
                          strokeWidth="1.5"
                          strokeDasharray="2 2"
                        />
                      )}

                      {/* Render step indicators and badges */}
                      {chartData.map((d, index) => {
                        const pt = sPoints[index];
                        const isSpotlight = index === resolvedActiveIndex;
                        const ratingInfo = getProgressLabel(d.studentPercentage);

                        // Calculate difference from class average
                        const diff = d.studentPercentage - d.classPercentage;

                        return (
                          <g 
                            key={index} 
                            className="cursor-pointer group"
                            onClick={() => setActiveNodeIndex(index)}
                          >
                            {/* Vertical connector helper to base */}
                            <line 
                              x1={pt.x} 
                              y1={pt.y} 
                              x2={pt.x} 
                              y2={getY(0)} 
                              stroke={isSpotlight ? '#7C6CC7' : '#F0EEFF'} 
                              strokeWidth="1"
                              strokeDasharray="2 2"
                            />

                            {/* Round Badge representing status */}
                            <g transform={`translate(${pt.x - 10}, ${pt.y - 10})`}>
                              <rect 
                                width="20" 
                                height="20" 
                                rx="6" 
                                fill={isSpotlight ? '#7C6CC7' : '#FFFFFF'} 
                                stroke={d.status === 'missing' ? '#D6336C' : '#E2D9FF'} 
                                strokeWidth="1.5"
                              />
                              <text 
                                x="10" 
                                y="14" 
                                textAnchor="middle" 
                                className={`text-[9px] font-mono font-bold ${
                                  isSpotlight ? 'fill-white' : 'fill-[#4A4A68]'
                                }`}
                              >
                                {d.status === 'missing' ? 'M' : d.studentPercentage >= 90 ? 'A' : d.studentPercentage >= 80 ? 'B' : d.studentPercentage >= 70 ? 'C' : 'D'}
                              </text>
                            </g>
                          </g>
                        );
                      })}
                    </g>
                  );
                })()}

                {/* X-Axis labels mapping */}
                {chartData.map((d, index) => {
                  const x = getX(index, chartData.length);
                  const isSpotlight = index === resolvedActiveIndex;
                  return (
                    <g key={index}>
                      <text 
                        x={x} 
                        y={height - 12} 
                        textAnchor="middle" 
                        className={`text-[9px] font-bold tracking-tight transition-all ${
                          isSpotlight ? 'fill-[#7C6CC7] text-xs font-semibold' : 'fill-[#A2A2B2] opacity-75'
                        }`}
                      >
                        Asm {index + 1}
                      </text>
                    </g>
                  );
                })}

                {/* Horizontal Baseline */}
                <line 
                  x1={paddingLeft} 
                  y1={height - paddingBottom} 
                  x2={width - paddingRight} 
                  y2={height - paddingBottom} 
                  stroke="#cbd5e1" 
                  strokeWidth="1.2" 
                />
              </svg>
            </div>
          )}

          {/* Sparkline trend status notification row */}
          <div className="pt-2.5 border-t border-[#F0EEFF] flex items-center justify-between text-[10px] text-gray-400">
            <span className="flex items-center gap-1">
              <Sparkles size={11} className="text-[#F08C00]" /> 
              <span>Curve mode: <strong className="text-gray-500 capitalize">{chartMode} chart</strong></span>
            </span>
            <span className={`font-bold uppercase ${
              calculatedTrend.status === 'growing' ? 'text-[#27AE60]' :
              calculatedTrend.status === 'warning' ? 'text-[#D6336C]' : 'text-gray-400'
            }`}>
              {calculatedTrend.text}
            </span>
          </div>
        </div>

        {/* Spotlight Details Panel Column (Bento Tile design) */}
        <div className="md:col-span-1 bg-white/40 backdrop-blur-md rounded-3xl border border-white/55 p-4 flex flex-col justify-between transition-all">
          
          <div>
            <div className="flex items-center gap-1.5 mb-2.5">
              <Award size={13} className="text-[#7C6CC7]" />
              <span className="text-[10px] font-bold text-[#4A4A68] uppercase tracking-wider">Spotlight Task</span>
            </div>

            {spotlightData ? (
              <div className="space-y-3">
                {/* Title and Subject */}
                <div>
                  <h4 className="text-xs font-bold text-[#2D2D3A] line-clamp-2" title={spotlightData.title}>
                    {spotlightData.title}
                  </h4>
                  <span className="inline-block text-[9px] bg-[#F5F0FF] text-[#7C6CC7] font-bold px-1.5 py-0.2 rounded-md border border-[#EBE3FF] mt-1">
                    {spotlightData.subject}
                  </span>
                </div>

                {/* Interactive Status Indicator */}
                <div className="grid grid-cols-2 gap-2 text-center text-[10px]">
                  <div className="bg-white px-2 py-1.5 rounded-xl border border-[#F0EEFF]">
                    <span className="text-gray-400 text-[8px] uppercase block">Grade Status</span>
                    <span className={`font-bold mt-0.5 inline-block px-1.5 py-0.2 rounded-md ${
                      spotlightData.status === 'submitted' ? 'bg-[#E6F9F0] text-[#27AE60]' :
                      spotlightData.status === 'late' ? 'bg-[#FFF9DB] text-[#F08C00]' :
                      spotlightData.status === 'missing' ? 'bg-[#FFF0F6] text-[#D6336C]' :
                      'bg-gray-100 text-gray-500'
                    }`}>
                      {spotlightData.status}
                    </span>
                  </div>

                  <div className="bg-white px-2 py-1.5 rounded-xl border border-[#F0EEFF]">
                    <span className="text-gray-400 text-[8px] uppercase block">Points Ratio</span>
                    <span className="font-mono font-bold text-[#2D2D3A] mt-0.5 block">
                      {spotlightData.status === 'missing' ? 0 : spotlightData.studentScore}
                      <span className="text-[8px] text-gray-400 font-normal">/{spotlightData.maxPoints}p</span>
                    </span>
                  </div>
                </div>

                {/* Comparison Score Metrics */}
                <div className="space-y-1.5 text-[11px] bg-white p-3 rounded-2xl border border-[#F0EEFF]">
                  <div className="flex justify-between">
                    <span className="text-gray-400 font-medium">Student Performance:</span>
                    <span className="font-mono font-bold text-[#7C6CC7]">{spotlightData.studentPercentage}%</span>
                  </div>
                  
                  <div className="flex justify-between">
                    <span className="text-gray-400 font-medium">Class Reference Avg:</span>
                    <span className="font-mono font-semibold text-gray-500">{spotlightData.classPercentage}%</span>
                  </div>

                  <div className="pt-2 border-t border-[#F0EEFF] flex items-center justify-between text-[10px]">
                    <span className="text-[#4A4A68] font-bold">Relative Delta:</span>
                    {spotlightData.studentPercentage >= spotlightData.classPercentage ? (
                      <span className="text-[#27AE60] font-bold flex items-center gap-0.5">
                        <TrendingUp size={10} /> +{spotlightData.studentPercentage - spotlightData.classPercentage}%
                      </span>
                    ) : (
                      <span className="text-[#D6336C] font-bold flex items-center gap-0.5">
                        <TrendingDown size={10} /> {spotlightData.studentPercentage - spotlightData.classPercentage}%
                      </span>
                    )}
                  </div>
                </div>

                {/* Performance Evaluation label badge */}
                {(() => {
                  const rating = getProgressLabel(spotlightData.studentPercentage);
                  return (
                    <div className={`p-2.5 rounded-xl border text-[10px] text-center font-bold font-sans ${rating.bg} ${rating.color}`}>
                      {rating.label}
                    </div>
                  );
                })()}

              </div>
            ) : (
              <div className="py-8 text-center text-gray-400 text-[10px] border border-dashed border-[#F0EEFF] rounded-2xl">
                <Info size={16} className="mx-auto text-[#7C6CC7] opacity-60 mb-1" />
                No selection yet. Click any point on the chart to spotlight metrics.
              </div>
            )}
          </div>

          <div className="bg-white/50 p-2 border border-[#F0EEFF] rounded-2xl mt-4 text-[9px] text-[#A0A0B8] font-mono leading-relaxed">
            🎓 Select different subjects and nodes to evaluate overall historical trend and compile precise reports.
          </div>

        </div>

      </div>

    </div>
  );
}
