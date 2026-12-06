import React, { useState, useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Building2,
  UserCheck,
  Award,
  Bell,
  QrCode,
  Copy,
  Check,
  RotateCcw,
  Save,
  Upload,
  Trash2,
  ShieldCheck,
  Link2
} from 'lucide-react';
import {
  AppSettings,
  DEFAULT_APP_SETTINGS,
  buildStudentPortalUrl
} from '../lib/appSettings';
import { useResolvedQrOrigin } from '../lib/useResolvedQrOrigin';
import QrShareStatusBanner from './QrShareStatusBanner';
import { Language } from '../lib/translations';
import { Assignment, Student } from '../types';
import QrScanPreviewCard from './QrScanPreviewCard';
import { googleSignIn } from '../lib/googleAuth';
import type { SyncStatus } from '../lib/cloudSync';

interface SettingsViewProps {
  settings: AppSettings;
  onSaveSettings: (next: AppSettings) => void;
  language?: Language;
  onOpenStudentMode?: () => void;
  students?: Student[];
  assignments?: Assignment[];
  cloudSync?: { uploadAll: () => void; status: SyncStatus; error: string; user: { email?: string | null } | null };
}

export default function SettingsView({
  settings,
  onSaveSettings,
  language = 'th',
  onOpenStudentMode,
  students = [],
  assignments = [],
  cloudSync
}: SettingsViewProps) {
  const [draft, setDraft] = useState<AppSettings>(settings);
  // Pick up changes that arrive from another device via cloud sync
  React.useEffect(() => { setDraft(settings); }, [settings]);
  const [savedNotice, setSavedNotice] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const {
    resolvedBaseOrigin,
    urlStatus,
    checkingStatus,
    recheckStatus,
    customPublicUrl,
    savePublicUrl,
    isExternallyScannable
  } = useResolvedQrOrigin();

  const studentPortalUrl = buildStudentPortalUrl({
    tab: 'tasks',
    baseUrlOverride: resolvedBaseOrigin
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings(draft);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  const handleResetDefaults = () => {
    setDraft(DEFAULT_APP_SETTINGS);
    onSaveSettings(DEFAULT_APP_SETTINGS);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  const handleLogoFileAttach = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDraft((prev) => ({ ...prev, schoolLogoUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCopyStudentUrl = async () => {
    try {
      await navigator.clipboard.writeText(studentPortalUrl);
    } catch {
      const el = document.createElement('textarea');
      el.value = studentPortalUrl;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2400);
  };

  const focusRing =
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A793F5] focus-visible:ring-offset-2';

  return (
    <form onSubmit={handleSave} className="space-y-5" id="settings-bento-root">
      {/* Top Action Bar Card */}
      <div className="bg-white rounded-[28px] p-5 sm:p-6 border border-[#E6E0F8] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg sm:text-xl font-semibold text-[#3B2F63] flex items-center gap-2">
            <Building2 size={20} strokeWidth={1.6} className="text-[#A793F5]" />
            <span>{language === 'th' ? 'ตั้งค่าระบบโรงเรียนและเกณฑ์ประเมิน' : 'School & Classroom Settings'}</span>
          </h2>
          <p className="text-xs text-[#7A6FA0] mt-0.5">
            {language === 'th'
              ? 'กำหนดชื่อโรงเรียน ชื่อครู ตราโรงเรียน เกณฑ์ตัดเกรด และเกณฑ์แจ้งเตือน (จัดเก็บในเบราว์เซอร์เท่านั้น)'
              : 'Configure school details, logo attachment, grade scale, and alert thresholds locally.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {savedNotice && (
            <span className="min-h-[44px] px-4 py-2 rounded-full bg-[#EAF8F1] text-[#246347] text-xs font-medium inline-flex items-center gap-1.5">
              <Check size={14} strokeWidth={1.6} />
              {language === 'th' ? 'บันทึกแล้ว' : 'Saved'}
            </span>
          )}
          <button
            type="button"
            onClick={handleResetDefaults}
            className={`min-h-[44px] px-4 py-2 rounded-full bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${focusRing}`}
          >
            <RotateCcw size={14} strokeWidth={1.6} />
            <span>{language === 'th' ? 'คืนค่าเริ่มต้น' : 'Reset Defaults'}</span>
          </button>
          <button
            type="submit"
            className={`min-h-[44px] px-5 py-2 rounded-full bg-[#A793F5] hover:bg-[#957FEF] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${focusRing}`}
          >
            <Save size={14} strokeWidth={1.6} />
            <span>{language === 'th' ? 'บันทึกการตั้งค่า' : 'Save Settings'}</span>
          </button>
        </div>
      </div>

      {cloudSync && (
        <div className="bg-white rounded-[20px] px-4 py-3 border border-[#E6E0F8] flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm text-[#3B2F63]">
            <span className="font-semibold">{language === 'th' ? 'ซิงก์ข้อมูลข้ามเครื่อง (เว็บ ↔ มือถือ): ' : 'Cross-device sync: '}</span>
            {cloudSync.status === 'synced' && (language === 'th' ? `เชื่อมต่อแล้ว (${cloudSync.user?.email || ''})` : `Connected (${cloudSync.user?.email || ''})`)}
            {cloudSync.status === 'connecting' && (language === 'th' ? 'กำลังเชื่อมต่อ…' : 'Connecting…')}
            {cloudSync.status === 'synced' && (
            <button
              type="button"
              onClick={() => { if (window.confirm(language === 'th' ? 'อัปโหลดข้อมูลของเครื่องนี้ทับข้อมูลบน cloud ?' : 'Overwrite cloud data with this device?')) cloudSync.uploadAll(); }}
              className="px-4 py-2 rounded-[12px] border border-[#E6E0F8] text-[#3B2F63] text-sm font-medium"
            >
              {language === 'th' ? 'อัปโหลดข้อมูลเครื่องนี้ขึ้น cloud' : 'Upload this device to cloud'}
            </button>
          )}
          {cloudSync.status === 'signed-out' && (language === 'th' ? 'ยังไม่ได้ลงชื่อเข้าใช้ — ลงชื่อด้วย Google บนทุกเครื่องเพื่อให้ข้อมูลตรงกัน' : 'Not signed in — sign in with Google on every device')}
            {cloudSync.status === 'error' && (language === 'th' ? `เกิดข้อผิดพลาด: ${cloudSync.error}` : `Error: ${cloudSync.error}`)}
          </div>
          {cloudSync.status === 'signed-out' && (
            <button
              type="button"
              onClick={() => { googleSignIn().catch(() => {}); }}
              className="px-4 py-2 rounded-[12px] bg-[#6BA8E8] text-white text-sm font-medium"
            >
              {language === 'th' ? 'ลงชื่อเข้าใช้ด้วย Google' : 'Sign in with Google'}
            </button>
          )}
        </div>
      )}

      {/* Bento Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Card 1: School, Teacher & Logo Attachment */}
        <div className="lg:col-span-6 h-full bg-white rounded-[28px] p-5 sm:p-6 border border-[#E6E0F8] flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5 border-b border-[#F1EDFC] pb-3">
              <span className="w-10 h-10 rounded-[12px] bg-[#6BA8E8] text-white flex items-center justify-center shrink-0">
                <UserCheck size={18} strokeWidth={1.6} />
              </span>
              <div>
                <h3 className="text-base font-semibold text-[#3B2F63]">
                  {language === 'th' ? 'ข้อมูลโรงเรียนและครูผู้สอน' : 'School & Teacher Info'}
                </h3>
                <p className="text-xs text-[#7A6FA0]">
                  {language === 'th' ? 'แสดงบนหัวรายงานที่พิมพ์ได้' : 'Shown on printable student reports'}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#3B2F63] mb-1">
                  {language === 'th' ? 'ชื่อโรงเรียน' : 'School Name'}
                </label>
                <input
                  type="text"
                  value={draft.schoolName}
                  onChange={(e) => setDraft({ ...draft, schoolName: e.target.value })}
                  placeholder={language === 'th' ? 'ระบุชื่อโรงเรียน...' : 'Enter school name...'}
                  className="w-full min-h-[44px] px-3.5 py-2.5 text-xs bg-[#F6F3FD] border border-[#E6E0F8] rounded-[14px] text-[#3B2F63] placeholder-[#7A6FA0] focus:outline-none focus:border-[#A793F5]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#3B2F63] mb-1">
                  {language === 'th' ? 'ชื่อครูผู้สอน' : 'Teacher Name'}
                </label>
                <input
                  type="text"
                  value={draft.teacherName}
                  onChange={(e) => setDraft({ ...draft, teacherName: e.target.value })}
                  placeholder={language === 'th' ? 'ระบุชื่อครูผู้สอน...' : 'Enter teacher name...'}
                  className="w-full min-h-[44px] px-3.5 py-2.5 text-xs bg-[#F6F3FD] border border-[#E6E0F8] rounded-[14px] text-[#3B2F63] placeholder-[#7A6FA0] focus:outline-none focus:border-[#A793F5]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#3B2F63] mb-1">
                  {language === 'th' ? 'ลิงก์ระบบเช็กชื่อเดิมของโรงเรียน (JVNext · เฉพาะครู)' : 'Legacy Attendance System Link (JVNext · Teacher Only)'}
                </label>
                <input
                  type="url"
                  value={draft.jvNextUrl}
                  onChange={(e) => setDraft({ ...draft, jvNextUrl: e.target.value })}
                  placeholder="https://jvnext.school.ac.th/attendance"
                  className="w-full min-h-[44px] px-3.5 py-2.5 text-xs font-mono bg-[#F6F3FD] border border-[#E6E0F8] rounded-[14px] text-[#3B2F63] placeholder-[#7A6FA0] focus:outline-none focus:border-[#A793F5]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#3B2F63] mb-1">
                  {language === 'th' ? 'ตราโรงเรียน (วางลิงก์รูปภาพ หรือแนบไฟล์จากเครื่อง)' : 'School Emblem (Image URL or File Attachment)'}
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={draft.schoolLogoUrl.startsWith('data:') ? '(แนบไฟล์รูปภาพจากเครื่องแล้ว)' : draft.schoolLogoUrl}
                    onChange={(e) => setDraft({ ...draft, schoolLogoUrl: e.target.value })}
                    readOnly={draft.schoolLogoUrl.startsWith('data:')}
                    placeholder="https://example.com/school-logo.png"
                    className="flex-1 min-h-[44px] px-3.5 py-2.5 text-xs bg-[#F6F3FD] border border-[#E6E0F8] rounded-[14px] text-[#3B2F63] placeholder-[#7A6FA0] focus:outline-none focus:border-[#A793F5]"
                  />
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleLogoFileAttach}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className={`min-h-[44px] px-4 py-2 rounded-full bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-colors ${focusRing}`}
                  >
                    <Upload size={14} strokeWidth={1.6} />
                    <span>{language === 'th' ? 'แนบไฟล์' : 'Attach'}</span>
                  </button>
                  {draft.schoolLogoUrl && (
                    <button
                      type="button"
                      onClick={() => setDraft({ ...draft, schoolLogoUrl: '' })}
                      className={`min-w-[44px] min-h-[44px] px-3 py-2 rounded-full bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] text-xs flex items-center justify-center cursor-pointer shrink-0 transition-colors ${focusRing}`}
                      title={language === 'th' ? 'ลบตราโรงเรียน' : 'Remove logo'}
                      aria-label={language === 'th' ? 'ลบตราโรงเรียน' : 'Remove logo'}
                    >
                      <Trash2 size={14} strokeWidth={1.6} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Preview Box */}
          <div className="p-3.5 rounded-[18px] bg-[#E8F3FE] border border-[#CFE5FC] flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-full bg-white border border-[#E6E0F8] flex items-center justify-center overflow-hidden shrink-0">
              {draft.schoolLogoUrl ? (
                <img src={draft.schoolLogoUrl} alt="School Logo Preview" className="w-full h-full object-cover object-center bg-white" />
              ) : (
                <span className="text-[10px] text-[#7A6FA0] text-center leading-tight px-1">
                  {language === 'th' ? 'ช่องวางตรา' : 'Logo Slot'}
                </span>
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#3B2F63] truncate">
                {draft.schoolName || (language === 'th' ? 'ยังไม่ได้ระบุชื่อโรงเรียน' : 'School name not set')}
              </p>
              <p className="text-[11px] text-[#7A6FA0] truncate">
                {draft.teacherName || (language === 'th' ? 'ยังไม่ได้ระบุชื่อครู' : 'Teacher name not set')}
              </p>
            </div>
          </div>
        </div>

        {/* Card 2: Grade Thresholds */}
        <div className="lg:col-span-6 h-full bg-white rounded-[28px] p-5 sm:p-6 border border-[#E6E0F8] flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5 border-b border-[#F1EDFC] pb-3">
              <span className="w-10 h-10 rounded-[12px] bg-[#A793F5] text-white flex items-center justify-center shrink-0">
                <Award size={18} strokeWidth={1.6} />
              </span>
              <div>
                <h3 className="text-base font-semibold text-[#3B2F63]">
                  {language === 'th' ? 'เกณฑ์การตัดเกรด (ร้อยละขั้นต่ำ)' : 'Grade Thresholds (%)'}
                </h3>
                <p className="text-xs text-[#7A6FA0]">
                  {language === 'th' ? 'ใช้คำนวณเกรดอัตโนมัติทั้งหน้าครูและหน้านักเรียน' : 'Used across teacher reports and student self-check'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {(
                [
                  { key: 'grade4', label: 'เกรด 4 (A)' },
                  { key: 'grade35', label: 'เกรด 3.5 (B+)' },
                  { key: 'grade3', label: 'เกรด 3 (B)' },
                  { key: 'grade25', label: 'เกรด 2.5 (C+)' },
                  { key: 'grade2', label: 'เกรด 2 (C)' },
                  { key: 'grade15', label: 'เกรด 1.5 (D+)' },
                  { key: 'grade1', label: 'เกรด 1 (D)' }
                ] as const
              ).map((item) => (
                <div key={item.key} className="bg-[#F6F3FD] rounded-[16px] p-3 border border-[#E6E0F8]">
                  <label className="block text-[11px] font-medium text-[#3B2F63] mb-1">{item.label}</label>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={draft.gradeThresholds[item.key]}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          gradeThresholds: {
                            ...draft.gradeThresholds,
                            [item.key]: Math.max(0, Math.min(100, Number(e.target.value) || 0))
                          }
                        })
                      }
                      className="w-full min-h-[36px] px-2 py-1 text-xs font-mono font-semibold text-[#3B2F63] bg-white rounded-[10px] border border-[#E6E0F8] tabular-nums outline-none"
                    />
                    <span className="text-xs text-[#7A6FA0]">%</span>
                  </div>
                </div>
              ))}

              <div className="bg-[#F1EDFC] rounded-[16px] p-3 border border-[#E6E0F8] flex flex-col justify-center">
                <span className="text-[11px] font-medium text-[#7A6FA0]">เกรด 0 (F)</span>
                <span className="text-xs font-mono font-semibold text-[#3B2F63] mt-1 tabular-nums">
                  &lt; {draft.gradeThresholds.grade1}%
                </span>
              </div>
            </div>
          </div>

          <p className="text-[11px] text-[#7A6FA0] bg-[#F6F3FD] rounded-[14px] px-3.5 py-2.5 border border-[#E6E0F8]">
            {language === 'th'
              ? 'ค่าเริ่มต้นตามเกณฑ์มาตรฐานกระทรวงศึกษาธิการ (80 / 75 / 70 / 65 / 60 / 55 / 50)'
              : 'Default standard scale: 80 / 75 / 70 / 65 / 60 / 55 / 50'}
          </p>
        </div>

        {/* Card 3: Alert Thresholds */}
        <div className="lg:col-span-6 h-full bg-white rounded-[28px] p-5 sm:p-6 border border-[#E6E0F8] flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5 border-b border-[#F1EDFC] pb-3">
              <span className="w-10 h-10 rounded-[12px] bg-[#63C39A] text-white flex items-center justify-center shrink-0">
                <Bell size={18} strokeWidth={1.6} />
              </span>
              <div>
                <h3 className="text-base font-semibold text-[#3B2F63]">
                  {language === 'th' ? 'เกณฑ์การแจ้งเตือนและติดตาม' : 'Alert Thresholds'}
                </h3>
                <p className="text-xs text-[#7A6FA0]">
                  {language === 'th' ? 'กำหนดเงื่อนไขการแจ้งเตือนงานค้างและอัตราเข้าเรียน' : 'Controls missing-work alerts and deadline reminders'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-[#F6F3FD] rounded-[18px] p-3.5 border border-[#E6E0F8]">
                <label className="block text-xs font-medium text-[#3B2F63] mb-1">
                  {language === 'th' ? 'เกณฑ์งานค้าง' : 'Missing Limit'}
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={draft.alertThresholds.missingLimit}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        alertThresholds: {
                          ...draft.alertThresholds,
                          missingLimit: Math.max(0, Number(e.target.value) || 0)
                        }
                      })
                    }
                    className="w-full min-h-[36px] px-2.5 py-1.5 text-sm font-mono font-semibold bg-white border border-[#E6E0F8] rounded-[12px] text-[#3B2F63] tabular-nums"
                  />
                  <span className="text-xs text-[#7A6FA0] whitespace-nowrap">{language === 'th' ? 'ชิ้น' : 'tasks'}</span>
                </div>
              </div>

              <div className="bg-[#F6F3FD] rounded-[18px] p-3.5 border border-[#E6E0F8]">
                <label className="block text-xs font-medium text-[#3B2F63] mb-1">
                  {language === 'th' ? 'เกณฑ์เข้าเรียนขั้นต่ำ' : 'Min Attendance'}
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={draft.alertThresholds.minAttendanceRate}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        alertThresholds: {
                          ...draft.alertThresholds,
                          minAttendanceRate: Math.max(0, Math.min(100, Number(e.target.value) || 0))
                        }
                      })
                    }
                    className="w-full min-h-[36px] px-2.5 py-1.5 text-sm font-mono font-semibold bg-white border border-[#E6E0F8] rounded-[12px] text-[#3B2F63] tabular-nums"
                  />
                  <span className="text-xs text-[#7A6FA0]">%</span>
                </div>
              </div>

              <div className="bg-[#F6F3FD] rounded-[18px] p-3.5 border border-[#E6E0F8]">
                <label className="block text-xs font-medium text-[#3B2F63] mb-1">
                  {language === 'th' ? 'เตือนก่อนกำหนดส่ง' : 'Deadline Notice'}
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={draft.alertThresholds.upcomingDays}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        alertThresholds: {
                          ...draft.alertThresholds,
                          upcomingDays: Math.max(1, Number(e.target.value) || 7)
                        }
                      })
                    }
                    className="w-full min-h-[36px] px-2.5 py-1.5 text-sm font-mono font-semibold bg-white border border-[#E6E0F8] rounded-[12px] text-[#3B2F63] tabular-nums"
                  />
                  <span className="text-xs text-[#7A6FA0] whitespace-nowrap">{language === 'th' ? 'วัน' : 'days'}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="text-[11px] text-[#3B2F63] bg-[#F1EDFC] rounded-[14px] px-3.5 py-2.5 flex items-center gap-2">
            <ShieldCheck size={14} strokeWidth={1.6} className="shrink-0 text-[#A793F5]" />
            <span>
              {language === 'th'
                ? 'ค่าเริ่มต้น: ค้างเกิน 2 ชิ้น · เข้าเรียนต่ำกว่า 80% · เตือนล่วงหน้า 7 วัน'
                : 'Defaults: > 2 missing · < 80% attendance · 7 days notice'}
            </span>
          </div>
        </div>

        {/* Card 4: Student Portal Link & QR Code */}
        <div className="lg:col-span-6 h-full bg-white rounded-[28px] p-5 sm:p-6 border border-[#E6E0F8] flex flex-col justify-between space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F1EDFC] pb-3">
            <div className="flex items-center gap-2.5">
              <span className="w-10 h-10 rounded-[12px] bg-[#F5AF64] text-white flex items-center justify-center shrink-0">
                <QrCode size={18} strokeWidth={1.6} />
              </span>
              <div>
                <h3 className="text-base font-semibold text-[#3B2F63]">
                  {language === 'th' ? 'ลิงก์และ QR เช็คงานนักเรียน' : 'Student Task-Check Link & QR'}
                </h3>
                <p className="text-xs text-[#7A6FA0]">
                  {language === 'th' ? 'ให้นักเรียนสแกนเพื่อเช็กสถานะงาน ส่งงาน และขอลาออนไลน์' : 'For students to check tasks, submit work, and request leave'}
                </p>
              </div>
            </div>
          </div>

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

          <div className="flex flex-col sm:flex-row items-center gap-5">
            <div className="p-3 bg-[#F6F3FD] border border-[#E6E0F8] rounded-[20px] shrink-0">
              <QRCodeSVG value={studentPortalUrl} size={124} level="M" bgColor="#F6F3FD" fgColor="#3B2F63" />
            </div>

            <div className="flex-1 min-w-0 space-y-3 w-full">
              <div className="p-2.5 bg-[#F6F3FD] border border-[#E6E0F8] rounded-[14px] flex items-center gap-2">
                <Link2 size={14} strokeWidth={1.6} className="text-[#7A6FA0] shrink-0" />
                <span className="text-[11px] font-mono text-[#3B2F63] truncate select-all">
                  {studentPortalUrl}
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleCopyStudentUrl}
                  className={`min-h-[44px] px-4 py-2 rounded-full bg-[#A793F5] hover:bg-[#957FEF] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${focusRing}`}
                >
                  {copiedUrl ? <Check size={14} strokeWidth={1.6} /> : <Copy size={14} strokeWidth={1.6} />}
                  <span>{copiedUrl ? (language === 'th' ? 'คัดลอกลิงก์แล้ว' : 'Link Copied') : (language === 'th' ? 'คัดลอกลิงก์' : 'Copy Link')}</span>
                </button>

                {onOpenStudentMode && (
                  <button
                    type="button"
                    onClick={onOpenStudentMode}
                    className={`min-h-[44px] px-4 py-2 rounded-full bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] text-xs font-medium cursor-pointer transition-colors ${focusRing}`}
                  >
                    {language === 'th' ? 'เปิดดูหน้านักเรียน' : 'Open Student View'}
                  </button>
                )}
              </div>
            </div>
          </div>

          <QrScanPreviewCard
            mode="tasks"
            students={students}
            assignments={assignments}
            language={language}
            onTryRealScan={onOpenStudentMode}
            compact
          />
        </div>
      </div>
    </form>
  );
}
