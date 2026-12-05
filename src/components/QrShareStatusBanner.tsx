import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Globe,
  Trash2
} from 'lucide-react';
import { QrUrlStatusInfo } from '../lib/appSettings';
import { Language } from '../lib/translations';

interface QrShareStatusBannerProps {
  urlStatus: QrUrlStatusInfo;
  checkingStatus: boolean;
  onRecheck: () => void;
  customPublicUrl: string;
  onSavePublicUrl: (url: string) => boolean;
  isExternallyScannable: boolean;
  language?: Language;
  compact?: boolean;
}

export default function QrShareStatusBanner({
  urlStatus,
  checkingStatus,
  onRecheck,
  customPublicUrl,
  onSavePublicUrl,
  isExternallyScannable,
  language = 'th',
  compact = false
}: QrShareStatusBannerProps) {
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [urlDraft, setUrlDraft] = useState(customPublicUrl);
  const [urlError, setUrlError] = useState('');

  useEffect(() => {
    setUrlDraft(customPublicUrl);
  }, [customPublicUrl]);

  const handleSave = () => {
    setUrlError('');
    const ok = onSavePublicUrl(urlDraft);
    if (!ok) {
      setUrlError(
        language === 'th'
          ? 'กรุณาใส่ลิงก์ที่ขึ้นต้นด้วย https:// (เช่น https://your-app.run.app)'
          : 'Enter a valid URL starting with https://'
      );
      return;
    }
    setShowCustomInput(false);
  };

  // Already public / live shared URL
  if (isExternallyScannable) {
    return (
      <div
        className={`w-full rounded-[16px] bg-[#EAF8F1] border border-[#CBEBD9] ${
          compact ? 'px-3 py-2' : 'px-3.5 py-2.5'
        } flex flex-wrap items-center justify-between gap-2 text-left`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <CheckCircle2 size={15} strokeWidth={1.7} className="text-[#246347] shrink-0" />
          <span className="text-[11px] font-medium text-[#246347] truncate">
            {customPublicUrl
              ? language === 'th'
                ? `ใช้ลิงก์สาธารณะที่กำหนดเองแล้ว · สแกนจากมือถือได้จริง`
                : 'Using custom public URL · Ready for mobile scan'
              : language === 'th'
                ? 'ลิงก์สาธารณะพร้อมใช้งาน · นักเรียนสแกนจากมือถือได้จริง'
                : 'Public URL live · Students can scan from any phone'}
          </span>
        </div>
        {customPublicUrl && (
          <button
            type="button"
            onClick={() => {
              onSavePublicUrl('');
              setUrlDraft('');
            }}
            className="min-h-[32px] px-2.5 py-1 rounded-full bg-white text-[#246347] hover:bg-[#F6F3FD] text-[10px] font-medium inline-flex items-center gap-1 cursor-pointer border border-[#CBEBD9]"
          >
            <Trash2 size={11} />
            <span>{language === 'th' ? 'ล้างลิงก์กำหนดเอง' : 'Clear'}</span>
          </button>
        )}
      </div>
    );
  }

  // Dev preview & shared ais-pre is still returning 404
  if (!urlStatus.isDevHost) {
    return null;
  }

  return (
    <div
      className={`w-full rounded-[18px] bg-[#FFF4E0] border border-[#F5D6A0] ${
        compact ? 'p-3 space-y-2' : 'p-3.5 space-y-2.5'
      } text-left`}
    >
      <div className="flex items-start gap-2">
        <AlertTriangle size={16} strokeWidth={1.7} className="text-[#9E5D11] shrink-0 mt-0.5" />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-xs font-semibold text-[#7D470A]">
            {language === 'th'
              ? 'กำลังใช้ลิงก์โหมดทดสอบ (มือถือเครื่องอื่นจะยังติดหน้าล็อกอินหรือ 404)'
              : 'Dev preview active — external phones cannot scan yet'}
          </p>
          <p className="text-[11px] text-[#8A5310] leading-relaxed">
            {language === 'th'
              ? 'หากต้องการสแกนด้วยมือถือจริง ให้กด Share / Deploy แอปนี้ก่อน แล้วกด "ตรวจสถานะลิงก์แชร์" (หรือวางลิงก์เว็บสาธารณะ) ตอนนี้ใช้ปุ่ม "เปิดลองสแกนจริงตอนนี้" เพื่อทดสอบได้ทันที'
              : 'Click Share / Deploy at the top of AI Studio first, then click Re-check (or paste a deployed URL). Use "Try Live Student View" to test right here.'}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={onRecheck}
          disabled={checkingStatus}
          className="min-h-[36px] px-3 py-1.5 rounded-full bg-white hover:bg-[#FFFDF8] border border-[#ECC88C] text-[#7D470A] text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60"
        >
          <RefreshCw size={12} className={checkingStatus ? 'animate-spin' : ''} />
          <span>
            {checkingStatus
              ? language === 'th'
                ? 'กำลังตรวจ...'
                : 'Checking...'
              : language === 'th'
                ? 'ตรวจสถานะลิงก์แชร์อีกครั้ง'
                : 'Re-check Share URL'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setShowCustomInput((v) => !v);
            setUrlError('');
          }}
          className="min-h-[36px] px-3 py-1.5 rounded-full bg-[#3B2F63] hover:bg-[#4C3D7D] text-white text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <Globe size={12} />
          <span>{language === 'th' ? 'วางลิงก์ที่ Deploy แล้ว' : 'Set Public URL'}</span>
        </button>
      </div>

      {showCustomInput && (
        <div className="pt-1 space-y-1.5">
          <div className="flex flex-col sm:flex-row gap-1.5">
            <input
              type="url"
              value={urlDraft}
              onChange={(e) => setUrlDraft(e.target.value)}
              placeholder="https://your-deployed-app.run.app"
              className="flex-1 min-h-[38px] px-3 py-1.5 rounded-[12px] bg-white border border-[#E6E0F8] text-xs font-mono text-[#3B2F63] focus:outline-none focus:border-[#A793F5]"
            />
            <button
              type="button"
              onClick={handleSave}
              className="min-h-[38px] px-4 py-1.5 rounded-full bg-[#A793F5] hover:bg-[#957FEF] text-white text-xs font-medium cursor-pointer shrink-0"
            >
              {language === 'th' ? 'ใช้ลิงก์นี้' : 'Apply'}
            </button>
          </div>
          {urlError && <p className="text-[11px] text-[#A23B3B] font-medium">{urlError}</p>}
        </div>
      )}
    </div>
  );
}
