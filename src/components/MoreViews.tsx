import React, { useState } from 'react';
import {
  ExternalLink,
  Save,
  Check,
  RotateCcw,
  Calendar,
  Settings,
  FileSpreadsheet,
  QrCode,
  ShieldAlert
} from 'lucide-react';
import { AppSettings, DEFAULT_APP_SETTINGS, isSafeHttpUrl } from '../lib/appSettings';
import { Language } from '../lib/translations';

interface JvNextLinkViewProps {
  settings: AppSettings;
  onSaveSettings: (next: AppSettings) => void;
  onOpenStudentQrModal: () => void;
  onNavigate: (tab: string) => void;
  language?: Language;
}

export function JvNextLinkView({
  settings,
  onSaveSettings,
  onOpenStudentQrModal,
  onNavigate,
  language = 'th'
}: JvNextLinkViewProps) {
  const [urlDraft, setUrlDraft] = useState(settings.jvNextUrl || '');
  const [saved, setSaved] = useState(false);

  const safeUrl = isSafeHttpUrl(urlDraft.trim());

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings({ ...settings, jvNextUrl: urlDraft.trim() });
    setSaved(true);
    setTimeout(() => setSaved(false), 2400);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch" id="more-jvnext-view">
      {/* Main JVNext Teacher Link Card */}
      <form
        onSubmit={handleSave}
        className="lg:col-span-7 bg-white rounded-[24px] p-6 border border-[#E6E0F8] flex flex-col justify-between gap-5"
      >
        <div className="space-y-4">
          <div>
            <h2 className="text-base sm:text-lg font-semibold text-[#3B2F63]">
              {language === 'th' ? 'JVNext (ลิงก์ระบบเช็คชื่อครู)' : 'JVNext (Teacher Link)'}
            </h2>
            <p className="text-xs text-[#7A6FA0] mt-1">
              {language === 'th'
                ? 'ทางลัดไปยังระบบเช็คชื่อเดิมของโรงเรียน แสดงเฉพาะฝั่งครูเท่านั้น (นักเรียนจะไม่เห็นลิงก์นี้)'
                : 'Quick teacher-only link to the legacy school attendance portal.'}
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#3B2F63]">
              {language === 'th' ? 'URL ระบบ JVNext' : 'JVNext URL'}
            </label>
            <input
              type="url"
              value={urlDraft}
              onChange={(e) => setUrlDraft(e.target.value)}
              placeholder="https://jvnext.school.ac.th/attendance"
              className="w-full min-h-[44px] px-3.5 py-2 text-xs font-mono rounded-[14px] bg-[#F6F3FD] border border-[#E6E0F8] text-[#3B2F63] focus:outline-none focus:border-[#A793F5]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {safeUrl ? (
            <a
              href={urlDraft.trim()}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#A793F5] hover:bg-[#957FEF] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <ExternalLink size={14} strokeWidth={1.6} />
              <span>{language === 'th' ? 'เปิดระบบ JVNext' : 'Open JVNext'}</span>
            </a>
          ) : (
            <span className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#F1EDFC] text-[#7A6FA0] text-xs font-medium inline-flex items-center">
              {language === 'th' ? 'กรุณาระบุ URL ที่ขึ้นต้นด้วย https://' : 'Enter a valid https:// URL'}
            </span>
          )}

          <button
            type="submit"
            className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            {saved ? <Check size={14} strokeWidth={1.6} /> : <Save size={14} strokeWidth={1.6} />}
            <span>
              {saved
                ? language === 'th'
                  ? 'บันทึกลิงก์แล้ว'
                  : 'Link Saved'
                : language === 'th'
                  ? 'บันทึกลิงก์'
                  : 'Save Link'}
            </span>
          </button>
        </div>
      </form>

      {/* Quick Teacher Shortcuts Card */}
      <div className="lg:col-span-5 bg-white rounded-[24px] p-6 border border-[#E6E0F8] flex flex-col justify-between gap-4">
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-[#3B2F63]">
            {language === 'th' ? 'ทางลัดจัดการข้อมูลครู' : 'Teacher Data Shortcuts'}
          </h3>
          <p className="text-xs text-[#7A6FA0]">
            {language === 'th'
              ? 'ซิงค์รายชื่อและคะแนนจาก Google Sheets หรือแชร์ลิงก์หน้านักเรียน'
              : 'Sync rosters from Google Sheets or share the student portal QR.'}
          </p>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => onNavigate('sync')}
            className="w-full min-h-[44px] px-4 py-3 rounded-full bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] text-xs font-medium flex items-center justify-between cursor-pointer transition-colors"
          >
            <span className="flex items-center gap-2">
              <FileSpreadsheet size={15} strokeWidth={1.6} className="text-[#A793F5]" />
              <span>{language === 'th' ? 'ซิงค์ Google Sheets' : 'Google Sheets Sync'}</span>
            </span>
            <span>→</span>
          </button>

          <button
            type="button"
            onClick={onOpenStudentQrModal}
            className="w-full min-h-[44px] px-4 py-3 rounded-full bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] text-xs font-medium flex items-center justify-between cursor-pointer transition-colors"
          >
            <span className="flex items-center gap-2">
              <QrCode size={15} strokeWidth={1.6} className="text-[#A793F5]" />
              <span>{language === 'th' ? 'ลิงก์และ QR หน้านักเรียน' : 'Student Portal Link & QR'}</span>
            </span>
            <span>→</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="w-full min-h-[44px] px-4 py-3 rounded-full bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] text-xs font-medium flex items-center justify-between cursor-pointer transition-colors"
          >
            <span className="flex items-center gap-2">
              <Settings size={15} strokeWidth={1.6} className="text-[#A793F5]" />
              <span>{language === 'th' ? 'ตั้งค่าโรงเรียนและเกณฑ์เกรด' : 'School & Grade Settings'}</span>
            </span>
            <span>→</span>
          </button>
        </div>
      </div>
    </div>
  );
}

interface ResetDefaultsViewProps {
  onResetAppSettings: () => void;
  onResetToRealClassState: () => void;
  onResetTimetable: () => void;
  language?: Language;
}

export function ResetDefaultsView({
  onResetAppSettings,
  onResetToRealClassState,
  onResetTimetable,
  language = 'th'
}: ResetDefaultsViewProps) {
  const [confirmTarget, setConfirmTarget] = useState<'settings' | 'class' | 'timetable' | null>(null);
  const [doneMessage, setDoneMessage] = useState<string>('');

  const executeReset = (target: 'settings' | 'class' | 'timetable') => {
    if (target === 'settings') {
      onResetAppSettings();
      setDoneMessage(
        language === 'th' ? 'คืนค่าการตั้งค่าระบบเริ่มต้นเรียบร้อยแล้ว' : 'Default app settings restored.'
      );
    } else if (target === 'class') {
      onResetToRealClassState();
      setDoneMessage(
        language === 'th' ? 'ล้างคะแนนและบันทึกเช็คชื่อจำลองเป็น 0% เรียบร้อยแล้ว' : 'Class records reset to 0%.'
      );
    } else if (target === 'timetable') {
      onResetTimetable();
      setDoneMessage(
        language === 'th' ? 'คืนค่าตารางสอนเริ่มต้นเรียบร้อยแล้ว' : 'Default timetable restored.'
      );
    }
    setConfirmTarget(null);
    setTimeout(() => setDoneMessage(''), 3500);
  };

  const items = [
    {
      id: 'settings' as const,
      icon: Settings,
      title: language === 'th' ? 'คืนค่าการตั้งค่าระบบเริ่มต้น' : 'Restore Default Settings',
      desc:
        language === 'th'
          ? `รีเซ็ตชื่อโรงเรียน เกณฑ์เกรดมาตรฐาน (80/75/70/65/60/55/50) และเกณฑ์แจ้งเตือน (${DEFAULT_APP_SETTINGS.alertThresholds.missingLimit} ชิ้น)`
          : 'Reset school info, standard grade scale, and default alert thresholds.'
    },
    {
      id: 'timetable' as const,
      icon: Calendar,
      title: language === 'th' ? 'คืนค่าตารางสอนเริ่มต้น' : 'Restore Default Timetable',
      desc:
        language === 'th'
          ? 'นำตารางสอนวิชา อ31101 / อ31209 และคาบกิจกรรมเริ่มต้นกลับมาแสดง'
          : 'Restore default weekly subjects and activity slots.'
    },
    {
      id: 'class' as const,
      icon: ShieldAlert,
      title: language === 'th' ? 'ล้างข้อมูลจำลองเป็นชั้นเรียนจริง (0%)' : 'Clear Mock Progress (Start Fresh 0%)',
      desc:
        language === 'th'
          ? 'คงรายชื่อนักเรียนเดิมไว้ทั้งหมด แต่ล้างคะแนน การส่งงาน และบันทึกเช็คชื่อเพื่อเริ่มใช้งานจริง'
          : 'Keep student roster while clearing mock scores, submissions, and attendance.'
    }
  ];

  return (
    <div className="space-y-4" id="more-reset-view">
      {doneMessage && (
        <div className="px-4 py-3 rounded-[16px] bg-[#EAF8F1] text-[#246347] text-xs font-medium flex items-center gap-2">
          <Check size={15} strokeWidth={1.6} />
          <span>{doneMessage}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {items.map((item) => {
          const Icon = item.icon;
          const isConfirming = confirmTarget === item.id;
          return (
            <div
              key={item.id}
              className="bg-white rounded-[24px] p-5 border border-[#E6E0F8] flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="w-10 h-10 rounded-[12px] bg-[#F1EDFC] text-[#A793F5] flex items-center justify-center">
                  <Icon size={19} strokeWidth={1.6} />
                </div>
                <h3 className="text-sm font-semibold text-[#3B2F63]">{item.title}</h3>
                <p className="text-xs text-[#7A6FA0] leading-relaxed">{item.desc}</p>
              </div>

              {isConfirming ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => executeReset(item.id)}
                    className="flex-1 min-h-[44px] px-4 py-2 rounded-full bg-[#A793F5] hover:bg-[#957FEF] text-white text-xs font-medium cursor-pointer transition-colors"
                  >
                    {language === 'th' ? 'ยืนยันคืนค่า' : 'Confirm'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmTarget(null)}
                    className="min-h-[44px] px-4 py-2 rounded-full bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] text-xs font-medium cursor-pointer transition-colors"
                  >
                    {language === 'th' ? 'ยกเลิก' : 'Cancel'}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmTarget(item.id)}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-full bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <RotateCcw size={14} strokeWidth={1.6} />
                  <span>{language === 'th' ? 'คืนค่าเริ่มต้น' : 'Reset'}</span>
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
