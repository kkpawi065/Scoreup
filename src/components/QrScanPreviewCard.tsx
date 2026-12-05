import React, { useState, useMemo } from 'react';
import {
  Smartphone,
  CheckCircle2,
  QrCode,
  ClipboardCheck,
  ShieldCheck,
  Clock,
  Lock,
  Send,
  ExternalLink,
  UserCheck
} from 'lucide-react';
import { Assignment, Student, getSmartAssignmentStatus } from '../types';
import { DailyQrRound, getSharedPreviewOriginIfDev } from '../lib/appSettings';
import { Language } from '../lib/translations';

interface QrScanPreviewCardProps {
  mode: 'checkin' | 'tasks';
  students: Student[];
  assignments?: Assignment[];
  dailyQrRound?: DailyQrRound;
  selectedDate?: string;
  selectedClass?: string;
  language?: Language;
  onTryRealScan?: () => void;
  compact?: boolean;
}

export default function QrScanPreviewCard({
  mode,
  students,
  assignments = [],
  dailyQrRound,
  selectedDate,
  selectedClass,
  language = 'th',
  onTryRealScan,
  compact = false
}: QrScanPreviewCardProps) {
  const [previewStep, setPreviewStep] = useState<'verify' | 'result'>('result');
  const [simulatedSubmittedId, setSimulatedSubmittedId] = useState<string>('');

  const sampleStudent = useMemo(() => {
    const active = students.filter((s) => !s.isHidden);
    if (selectedClass && selectedClass !== 'all') {
      const inClass = active.find((s) => s.className === selectedClass);
      if (inClass) return inClass;
    }
    return active[0];
  }, [students, selectedClass]);

  const sampleTasks = useMemo(() => {
    const list = assignments.slice(0, 3).map((asm) => {
      if (!sampleStudent) {
        return { asm, isSubmitted: false };
      }
      const st = getSmartAssignmentStatus(sampleStudent, asm.id, asm);
      const isSubmitted =
        st === 'submitted' ||
        st === 'late' ||
        Boolean(sampleStudent.submissionLinks?.[asm.id]) ||
        simulatedSubmittedId === asm.id;
      return { asm, isSubmitted };
    });

    const total = assignments.length || list.length;
    const done = sampleStudent
      ? assignments.filter((a) => {
          const st = getSmartAssignmentStatus(sampleStudent, a.id, a);
          return (
            st === 'submitted' ||
            st === 'late' ||
            Boolean(sampleStudent.submissionLinks?.[a.id]) ||
            simulatedSubmittedId === a.id
          );
        }).length
      : 0;
    return { list, total, done, remaining: Math.max(0, total - done) };
  }, [assignments, sampleStudent, simulatedSubmittedId]);

  const isDevHost = Boolean(getSharedPreviewOriginIfDev());

  return (
    <div
      className={`bg-[#F6F3FD] border border-[#E6E0F8] rounded-[22px] ${
        compact ? 'p-4 space-y-3' : 'p-5 space-y-4'
      } text-left`}
      id={`qr-scan-preview-${mode}`}
    >
      {/* Header + Step Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-9 h-9 rounded-[12px] bg-[#EAF8F1] text-[#246347] flex items-center justify-center shrink-0">
            <Smartphone size={17} strokeWidth={1.6} />
          </span>
          <div>
            <h3 className="text-xs sm:text-sm font-semibold text-[#3B2F63]">
              {language === 'th'
                ? mode === 'checkin'
                  ? 'ตัวอย่างหน้าจอมือถือตอนสแกนเช็คชื่อได้'
                  : 'ตัวอย่างหน้าจอมือถือตอนสแกนเช็คงานได้'
                : mode === 'checkin'
                  ? 'Live Mobile Scan Preview (Check-in)'
                  : 'Live Mobile Scan Preview (Tasks)'}
            </h3>
            <p className="text-[11px] text-[#7A6FA0]">
              {language === 'th'
                ? 'นักเรียนจะเห็นหน้าจอด้านล่างทันทีหลังสแกน QR'
                : 'What students see immediately after scanning the QR code'}
            </p>
          </div>
        </div>

        <div className="inline-flex bg-white rounded-full p-1 border border-[#E6E0F8] gap-0.5">
          <button
            type="button"
            onClick={() => setPreviewStep('verify')}
            className={`min-h-[36px] px-3 py-1 rounded-full text-[11px] font-medium cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5] ${
              previewStep === 'verify'
                ? 'bg-[#A793F5] text-white'
                : 'text-[#3B2F63] hover:bg-[#F1EDFC]'
            }`}
          >
            {language === 'th' ? '1. ยืนยันตัวตน' : '1. Verify'}
          </button>
          <button
            type="button"
            onClick={() => setPreviewStep('result')}
            className={`min-h-[36px] px-3 py-1 rounded-full text-[11px] font-medium cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5] ${
              previewStep === 'result'
                ? 'bg-[#A793F5] text-white'
                : 'text-[#3B2F63] hover:bg-[#F1EDFC]'
            }`}
          >
            {language === 'th'
              ? mode === 'checkin'
                ? '2. เช็คชื่อสำเร็จ'
                : '2. รายการเช็คงาน'
              : '2. Result'}
          </button>
        </div>
      </div>

      {/* Simulated Phone Viewport */}
      <div className="bg-white rounded-[20px] border border-[#E6E0F8] p-4 space-y-3">
        {/* Top Simulated Mini Header */}
        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#F1EDFC]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded-[10px] bg-[#F1EDFC] text-[#A793F5] flex items-center justify-center shrink-0">
              {mode === 'checkin' ? <QrCode size={14} /> : <ClipboardCheck size={14} />}
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#3B2F63] truncate">
                ScoreUp · นักเรียน
              </p>
              <p className="text-[10px] text-[#7A6FA0] truncate">
                {sampleStudent
                  ? `${sampleStudent.name} · รหัส ${sampleStudent.studentId}`
                  : 'รหัส 21958 · ห้อง ม.4/2'}
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-[#EAF8F1] text-[#246347] text-[10px] font-medium shrink-0">
            {mode === 'checkin' ? 'เช็กชื่อ QR' : 'เช็กงานของฉัน'}
          </span>
        </div>

        {previewStep === 'verify' ? (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 bg-[#F6F3FD] rounded-[14px] px-3 py-2 border border-[#E6E0F8]">
              <span className="text-[11px] font-medium text-[#3B2F63] flex items-center gap-1.5">
                <ShieldCheck size={14} className="text-[#A793F5]" />
                <span>ยืนยันอีเมลโรงเรียนและรหัสนักเรียน</span>
              </span>
              {mode === 'checkin' && dailyQrRound?.code && (
                <span className="text-[10px] font-mono bg-white px-2 py-0.5 rounded-full border border-[#E6E0F8] text-[#3B2F63]">
                  {dailyQrRound.code}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="rounded-[12px] bg-[#F6F3FD] border border-[#E6E0F8] px-3 py-2">
                <span className="text-[10px] text-[#7A6FA0] block">อีเมลโรงเรียน</span>
                <span className="text-xs font-mono text-[#3B2F63]">
                  {sampleStudent?.email || 's21958@cp.ac.th'}
                </span>
              </div>
              <div className="rounded-[12px] bg-[#F6F3FD] border border-[#E6E0F8] px-3 py-2">
                <span className="text-[10px] text-[#7A6FA0] block">รหัสนักเรียน</span>
                <span className="text-xs font-mono text-[#3B2F63]">
                  {sampleStudent?.studentId || '21958'}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setPreviewStep('result')}
              className="w-full min-h-[44px] py-2 rounded-full bg-[#A793F5] hover:bg-[#957FEF] text-white text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <UserCheck size={14} strokeWidth={1.6} />
              <span>จำลองกดยืนยันตัวตน → ดูผลลัพธ์</span>
            </button>
          </div>
        ) : mode === 'checkin' ? (
          dailyQrRound && !dailyQrRound.isOpen ? (
            <div className="p-4 rounded-[16px] bg-[#FCEAEA] border border-[#F5CACA] text-center space-y-2">
              <div className="w-11 h-11 mx-auto rounded-full bg-white text-[#A23B3B] flex items-center justify-center">
                <Lock size={20} strokeWidth={1.6} />
              </div>
              <p className="text-sm font-semibold text-[#A23B3B]">
                ปิดรอบเช็คชื่อแล้ว · รหัสหมดอายุ
              </p>
              <p className="text-[11px] text-[#A23B3B]/85">
                เมื่อครูเปิดรอบอีกครั้ง นักเรียนจะสแกนบันทึกสถานะ "มาเรียน" ได้ทันที
              </p>
            </div>
          ) : (
            <div className="p-4 rounded-[16px] bg-[#EAF8F1] border border-[#CBEBD9] text-center space-y-2">
              <div className="w-11 h-11 mx-auto rounded-full bg-white text-[#246347] flex items-center justify-center">
                <CheckCircle2 size={22} strokeWidth={1.7} />
              </div>
              <p className="text-sm font-semibold text-[#246347]">
                เช็กชื่อเข้าเรียนสำเร็จ (มาเรียน)
              </p>
              <p className="text-[11px] text-[#246347]/90 leading-relaxed">
                บันทึกให้ {sampleStudent?.name || 'นายรชต ชาญสูงเนิน'} (รหัส{' '}
                {sampleStudent?.studentId || '21958'}) วันที่{' '}
                <span className="font-mono font-semibold">
                  {selectedDate || dailyQrRound?.date || '-'}
                </span>{' '}
                ด้วยรหัส <span className="font-mono font-semibold">{dailyQrRound?.code || 'SU-XXXX'}</span>
              </p>
            </div>
          )
        ) : (
          <div className="space-y-3">
            {/* Task summary strip */}
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-[14px] bg-[#E8F3FE] py-2 px-2">
                <span className="text-sm font-semibold text-[#3B2F63] tabular-nums block">
                  {sampleTasks.total}
                </span>
                <span className="text-[10px] text-[#255B8F]">งานทั้งหมด</span>
              </div>
              <div className="rounded-[14px] bg-[#EAF8F1] py-2 px-2">
                <span className="text-sm font-semibold text-[#246347] tabular-nums block">
                  {sampleTasks.done}
                </span>
                <span className="text-[10px] text-[#246347]">ส่งแล้ว</span>
              </div>
              <div className="rounded-[14px] bg-[#FFF4E0] py-2 px-2">
                <span className="text-sm font-semibold text-[#8A5310] tabular-nums block">
                  {sampleTasks.remaining}
                </span>
                <span className="text-[10px] text-[#8A5310]">ยังไม่ส่ง</span>
              </div>
            </div>

            {simulatedSubmittedId && (
              <div className="px-3 py-2 rounded-[12px] bg-[#EAF8F1] text-[#246347] text-[11px] font-medium flex items-center gap-1.5">
                <CheckCircle2 size={13} strokeWidth={1.6} />
                <span>ตัวอย่าง: ส่งใบงานเข้าคิวรอครูตรวจสำเร็จ</span>
              </div>
            )}

            {/* Sample worksheet items */}
            <div className="space-y-2">
              {sampleTasks.list.map(({ asm, isSubmitted }) => (
                <div
                  key={asm.id}
                  className={`px-3 py-2.5 rounded-[14px] border flex items-center justify-between gap-2 ${
                    isSubmitted
                      ? 'bg-[#EAF8F1]/65 border-[#CBEFE0]'
                      : 'bg-[#FAFAFD] border-[#E6E0F8]'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#3B2F63] truncate">{asm.title}</p>
                    <p className="text-[10px] text-[#7A6FA0] truncate">วิชา {asm.subject}</p>
                  </div>
                  {isSubmitted ? (
                    <span className="px-2.5 py-1 rounded-full bg-[#EAF8F1] text-[#246347] text-[10px] font-medium inline-flex items-center gap-1 shrink-0">
                      <CheckCircle2 size={11} />
                      <span>ส่งแล้ว</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSimulatedSubmittedId(asm.id)}
                      className="min-h-[36px] px-3 py-1 rounded-full bg-[#A793F5] hover:bg-[#957FEF] text-white text-[10px] font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
                    >
                      <Send size={10} />
                      <span>ลองกดส่งงาน</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Action Footer + Mobile Scan Tip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {isDevHost ? (
          <p className="text-[11px] text-[#7A6FA0] leading-snug flex-1 min-w-[200px]">
            {language === 'th'
              ? 'ทดสอบจริงในหน้านี้ได้ทันทีด้วยปุ่มด้านขวา (หากจะสแกนข้ามเครื่องด้วยมือถือ กรุณากด Share / Deploy แอปก่อน)'
              : 'Test right away using the button on the right (enable Share / Deploy before scanning on another phone).'}
          </p>
        ) : (
          <p className="text-[11px] text-[#7A6FA0] flex-1 min-w-[200px]">
            {language === 'th'
              ? 'นักเรียนใช้รหัส 5 หลักและอีเมลโรงเรียนเพื่อเข้าหน้าจอจริงได้ทันที'
              : 'Students log in with their 5-digit ID and school email.'}
          </p>
        )}

        {onTryRealScan && (
          <button
            type="button"
            onClick={onTryRealScan}
            className="min-h-[44px] px-4 py-2 rounded-full bg-[#3B2F63] hover:bg-[#4C3D7D] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5]"
          >
            <ExternalLink size={13} strokeWidth={1.6} />
            <span>
              {language === 'th' ? 'เปิดลองสแกนจริงตอนนี้' : 'Try Live Student View'}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
