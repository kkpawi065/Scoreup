import React, { useState, useEffect, useMemo } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  QrCode,
  Lock,
  Unlock,
  RefreshCw,
  Copy,
  Check,
  Calendar,
  ExternalLink,
  Users
} from 'lucide-react';
import { Student } from '../types';
import { Language } from '../lib/translations';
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

interface QrAttendanceToolProps {
  students: Student[];
  selectedDate: string;
  setSelectedDate: (date: string) => void;
  language?: Language;
  onNavigate?: (tab: string) => void;
  onOpenStudentPortal?: (params: {
    tab?: 'tasks' | 'checkin';
    date?: string;
    className?: string;
    qrCode?: string;
  }) => void;
}

export default function QrAttendanceTool({
  students,
  selectedDate,
  setSelectedDate,
  language = 'th',
  onNavigate,
  onOpenStudentPortal
}: QrAttendanceToolProps) {
  const [selectedClass, setSelectedClass] = useState<string>('all');
  const [qrSalt, setQrSalt] = useState<number>(0);
  const [dailyQrRound, setDailyQrRound] = useState<DailyQrRound>(() => loadDailyQrRound(selectedDate));
  const [copied, setCopied] = useState(false);

  const {
    resolvedBaseOrigin,
    urlStatus,
    checkingStatus,
    recheckStatus,
    customPublicUrl,
    savePublicUrl,
    isExternallyScannable
  } = useResolvedQrOrigin();

  useEffect(() => {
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

  const availableClasses = useMemo(
    () => Array.from(new Set(students.map((s) => s.className).filter(Boolean))).sort() as string[],
    [students]
  );

  const roomStats = useMemo(() => {
    const scope = selectedClass === 'all' ? students : students.filter((s) => s.className === selectedClass);
    const present = scope.filter((s) => (s.attendance?.[selectedDate] ?? 'present') === 'present').length;
    const late = scope.filter((s) => s.attendance?.[selectedDate] === 'late').length;
    const absent = scope.filter((s) => s.attendance?.[selectedDate] === 'absent').length;
    const excused = scope.filter((s) => s.attendance?.[selectedDate] === 'excused').length;
    return { total: scope.length, present, late, absent, excused };
  }, [students, selectedClass, selectedDate]);

  const qrUrl = typeof window !== 'undefined'
    ? buildStudentPortalUrl({
        tab: 'checkin',
        date: selectedDate,
        className: selectedClass,
        qrCode: dailyQrRound.code,
        baseUrlOverride: resolvedBaseOrigin
      })
    : '';

  const localTestUrl = typeof window !== 'undefined'
    ? buildStudentPortalUrl({
        tab: 'checkin',
        date: selectedDate,
        className: selectedClass,
        qrCode: dailyQrRound.code,
        baseUrlOverride: window.location.origin
      })
    : '';

  const handleToggleRound = () => {
    const nextRound: DailyQrRound = dailyQrRound.isOpen
      ? { ...dailyQrRound, isOpen: false, closedAt: new Date().toISOString() }
      : { ...dailyQrRound, isOpen: true, openedAt: new Date().toISOString(), closedAt: undefined };
    setDailyQrRound(nextRound);
    saveDailyQrRound(nextRound, true);
  };

  const handleRegenerateCode = () => {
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

  const handleCopyLink = async () => {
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
    setTimeout(() => setCopied(false), 2200);
  };

  const handleTestCheckIn = () => {
    saveDailyQrRound(dailyQrRound, true);
    if (onOpenStudentPortal) {
      onOpenStudentPortal({
        tab: 'checkin',
        date: selectedDate,
        className: selectedClass,
        qrCode: dailyQrRound.code
      });
      return;
    }
    if (!localTestUrl) return;
    window.history.pushState({}, '', localTestUrl);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  return (
    <div className="space-y-5" id="qr-attendance-tool-view">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: QR Display Card */}
        <div className="lg:col-span-7 bg-white rounded-[24px] p-6 border border-[#E6E0F8] flex flex-col items-center justify-between gap-5 text-center">
          <div className="w-full flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-left">
              <QrCode size={20} strokeWidth={1.6} className="text-[#A793F5]" />
              <div>
                <h2 className="text-base font-semibold text-[#3B2F63]">
                  {language === 'th' ? 'QR เช็คชื่อประจำคาบ' : 'Session QR Check-In'}
                </h2>
                <p className="text-xs text-[#7A6FA0]">
                  {language === 'th'
                    ? 'ซิงค์รหัสผ่านเซิร์ฟเวอร์แบบเรียลไทม์ เปลี่ยนรหัสและปิดรอบได้ทันที'
                    : 'Server-synced daily QR round with instant close'}
                </p>
              </div>
            </div>

            <span
              className={`px-3 py-1 rounded-full text-xs font-medium inline-flex items-center gap-1.5 ${
                dailyQrRound.isOpen
                  ? 'bg-[#EAF8F1] text-[#246347]'
                  : 'bg-[#FCEAEA] text-[#A23B3B]'
              }`}
            >
              {dailyQrRound.isOpen ? <Unlock size={13} strokeWidth={1.6} /> : <Lock size={13} strokeWidth={1.6} />}
              <span>
                {dailyQrRound.isOpen
                  ? language === 'th'
                    ? 'เปิดรับเช็คชื่อ'
                    : 'Round Open'
                  : language === 'th'
                    ? 'ปิดรอบแล้ว'
                    : 'Round Closed'}
              </span>
            </span>
          </div>

          <QrShareStatusBanner
            urlStatus={urlStatus}
            checkingStatus={checkingStatus}
            onRecheck={recheckStatus}
            customPublicUrl={customPublicUrl}
            onSavePublicUrl={savePublicUrl}
            isExternallyScannable={isExternallyScannable}
            language={language}
          />

          <div className="relative p-5 rounded-[20px] bg-[#F6F3FD] border border-[#E6E0F8] flex flex-col items-center gap-3 w-full max-w-sm">
            <div className={dailyQrRound.isOpen ? '' : 'opacity-25 blur-[2px] transition-all'}>
              <QRCodeSVG value={qrUrl || 'scoreup'} size={212} level="M" bgColor="#F6F3FD" fgColor="#3B2F63" />
            </div>
            {!dailyQrRound.isOpen && (
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="px-4 py-2 rounded-full bg-white border border-[#E6E0F8] text-xs font-medium text-[#A23B3B]">
                  {language === 'th' ? 'ปิดรอบเช็คชื่อแล้ว' : 'Check-in Closed'}
                </span>
              </div>
            )}
            <div className="text-xs text-[#7A6FA0]">
              {language === 'th' ? 'รหัสประจำรอบ' : 'Round Code'}:{' '}
              <span className="font-mono font-semibold text-[#3B2F63] tracking-wider">
                {dailyQrRound.code}
              </span>
            </div>
            <div className="w-full px-3 py-1.5 rounded-[12px] bg-white border border-[#E6E0F8] text-[10px] font-mono text-[#7A6FA0] truncate select-all">
              {qrUrl}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 w-full">
            <button
              type="button"
              onClick={handleToggleRound}
              className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#A793F5] hover:bg-[#957FEF] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5]"
            >
              {dailyQrRound.isOpen ? <Lock size={14} strokeWidth={1.6} /> : <Unlock size={14} strokeWidth={1.6} />}
              <span>
                {dailyQrRound.isOpen
                  ? language === 'th'
                    ? 'ปิดรอบเช็คชื่อ'
                    : 'Close Round'
                  : language === 'th'
                    ? 'เปิดรอบเช็คชื่อ'
                    : 'Open Round'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleRegenerateCode}
              className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5]"
            >
              <RefreshCw size={14} strokeWidth={1.6} />
              <span>{language === 'th' ? 'สุ่มรหัสใหม่' : 'New Code'}</span>
            </button>

            <button
              type="button"
              onClick={handleCopyLink}
              className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5]"
            >
              {copied ? <Check size={14} strokeWidth={1.6} /> : <Copy size={14} strokeWidth={1.6} />}
              <span>
                {copied
                  ? language === 'th'
                    ? 'คัดลอกลิงก์แล้ว'
                    : 'Copied'
                  : language === 'th'
                    ? 'คัดลอกลิงก์'
                    : 'Copy Link'}
              </span>
            </button>
          </div>
        </div>

        {/* Right: Session Options & Live Stats */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          <div className="bg-white rounded-[24px] p-6 border border-[#E6E0F8] space-y-4">
            <h3 className="text-sm font-semibold text-[#3B2F63] flex items-center gap-2">
              <Calendar size={16} strokeWidth={1.6} className="text-[#A793F5]" />
              <span>{language === 'th' ? 'ตั้งค่ารอบเช็คชื่อ' : 'Session Settings'}</span>
            </h3>

            <div className="space-y-3">
              <div>
                <label className="block text-xs text-[#7A6FA0] mb-1">
                  {language === 'th' ? 'วันที่เช็คชื่อ' : 'Date'}
                </label>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 text-xs font-mono rounded-[14px] bg-[#F6F3FD] border border-[#E6E0F8] text-[#3B2F63] focus:outline-none focus:border-[#A793F5]"
                />
              </div>

              <div>
                <label className="block text-xs text-[#7A6FA0] mb-1">
                  {language === 'th' ? 'ห้องเรียน' : 'Classroom'}
                </label>
                <select
                  value={selectedClass}
                  onChange={(e) => setSelectedClass(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 text-xs rounded-[14px] bg-[#F6F3FD] border border-[#E6E0F8] text-[#3B2F63] focus:outline-none focus:border-[#A793F5] cursor-pointer"
                >
                  <option value="all">{language === 'th' ? 'ทุกห้องเรียน' : 'All Rooms'}</option>
                  {availableClasses.map((rm) => (
                    <option key={rm} value={rm}>
                      {language === 'th' ? `ห้อง ${rm}` : `Room ${rm}`}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={handleTestCheckIn}
                className="min-h-[44px] px-4 py-2 rounded-full bg-[#A793F5] hover:bg-[#957FEF] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5]"
              >
                <ExternalLink size={13} strokeWidth={1.6} />
                <span>{language === 'th' ? 'ทดสอบสแกนเช็คชื่อจริง' : 'Test Student Check-in'}</span>
              </button>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('attendance')}
                  className="min-h-[44px] px-4 py-2 rounded-full bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] text-xs font-medium cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5]"
                >
                  {language === 'th' ? 'ไปหน้าตารางเช็คชื่อ →' : 'Open Attendance Sheet →'}
                </button>
              )}
            </div>
          </div>

          <div className="bg-white rounded-[24px] p-6 border border-[#E6E0F8] space-y-3 flex-1">
            <h3 className="text-sm font-semibold text-[#3B2F63] flex items-center gap-2">
              <Users size={16} strokeWidth={1.6} className="text-[#A793F5]" />
              <span>
                {language === 'th' ? `สรุปการเข้าเรียน (${selectedDate})` : `Attendance Summary (${selectedDate})`}
              </span>
            </h3>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3.5 rounded-[18px] bg-[#EAF8F1] text-center">
                <span className="text-[11px] text-[#246347] block">{language === 'th' ? 'มาเรียน' : 'Present'}</span>
                <span className="text-xl font-semibold text-[#246347] tabular-nums">{roomStats.present}</span>
              </div>
              <div className="p-3.5 rounded-[18px] bg-[#FFF5E8] text-center">
                <span className="text-[11px] text-[#8B5314] block">{language === 'th' ? 'สาย' : 'Late'}</span>
                <span className="text-xl font-semibold text-[#8B5314] tabular-nums">{roomStats.late}</span>
              </div>
              <div className="p-3.5 rounded-[18px] bg-[#F1EDFC] text-center">
                <span className="text-[11px] text-[#3B2F63] block">{language === 'th' ? 'ลา' : 'Excused'}</span>
                <span className="text-xl font-semibold text-[#3B2F63] tabular-nums">{roomStats.excused}</span>
              </div>
              <div className="p-3.5 rounded-[18px] bg-[#FCEAEA] text-center">
                <span className="text-[11px] text-[#A23B3B] block">{language === 'th' ? 'ขาดเรียน' : 'Absent'}</span>
                <span className="text-xl font-semibold text-[#A23B3B] tabular-nums">{roomStats.absent}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Live Scan Preview */}
      <div className="bg-white rounded-[24px] p-5 sm:p-6 border border-[#E6E0F8]">
        <QrScanPreviewCard
          mode="checkin"
          students={students}
          dailyQrRound={dailyQrRound}
          selectedDate={selectedDate}
          selectedClass={selectedClass}
          language={language}
          onTryRealScan={handleTestCheckIn}
        />
      </div>
    </div>
  );
}
