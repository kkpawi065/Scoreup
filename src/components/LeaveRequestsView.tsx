import React, { useMemo, useState } from 'react';
import {
  CalendarOff,
  Check,
  X,
  Search,
  Clock,
  CheckCircle2,
  XCircle
} from 'lucide-react';
import { LeaveRequest } from '../types';
import { Language } from '../lib/translations';

interface LeaveRequestsViewProps {
  leaveRequests: LeaveRequest[];
  onApproveLeave: (leaveId: string) => void;
  onRejectLeave: (leaveId: string) => void;
  language?: Language;
}

type StatusFilter = 'all' | 'pending' | 'approved' | 'rejected';

export default function LeaveRequestsView({
  leaveRequests,
  onApproveLeave,
  onRejectLeave,
  language = 'th'
}: LeaveRequestsViewProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const counts = useMemo(() => {
    const pending = leaveRequests.filter((l) => l.status === 'pending').length;
    const approved = leaveRequests.filter((l) => l.status === 'approved').length;
    const rejected = leaveRequests.filter((l) => l.status === 'rejected').length;
    const sick = leaveRequests.filter((l) => l.leaveType === 'sick').length;
    const personal = leaveRequests.filter((l) => l.leaveType === 'personal').length;
    return {
      total: leaveRequests.length,
      pending,
      approved,
      rejected,
      sick,
      personal
    };
  }, [leaveRequests]);

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return leaveRequests.filter((req) => {
      if (statusFilter !== 'all' && req.status !== statusFilter) return false;
      if (!q) return true;
      return (
        req.studentName.toLowerCase().includes(q) ||
        req.studentCode.toLowerCase().includes(q) ||
        req.className.toLowerCase().includes(q) ||
        req.reason.toLowerCase().includes(q) ||
        req.date.includes(q)
      );
    });
  }, [leaveRequests, statusFilter, searchQuery]);

  const formatSubmittedAt = (iso: string) => {
    try {
      const d = new Date(iso);
      if (isNaN(d.getTime())) return iso;
      return d.toLocaleString(language === 'th' ? 'th-TH' : 'en-US', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return iso;
    }
  };

  return (
    <div className="space-y-5" id="leave-requests-view">
      {/* Summary Bento Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-[24px] p-5 border border-[#E6E0F8]">
          <span className="text-xs text-[#7A6FA0]">
            {language === 'th' ? 'คำขอลาทั้งหมด' : 'Total Requests'}
          </span>
          <p className="text-2xl font-semibold text-[#3B2F63] mt-1.5 tabular-nums">
            {counts.total}
          </p>
          <span className="text-[11px] text-[#7A6FA0] mt-1 block">
            {language === 'th'
              ? `ลาป่วย ${counts.sick} · ลากิจ ${counts.personal}`
              : `Sick ${counts.sick} · Personal ${counts.personal}`}
          </span>
        </div>

        <div className="bg-[#F1EDFC] rounded-[24px] p-5 border border-[#E6E0F8]">
          <span className="text-xs text-[#3B2F63] flex items-center gap-1.5">
            <Clock size={14} strokeWidth={1.6} className="text-[#A793F5]" />
            <span>{language === 'th' ? 'รออนุมัติ' : 'Pending'}</span>
          </span>
          <p className="text-2xl font-semibold text-[#3B2F63] mt-1.5 tabular-nums">
            {counts.pending}
          </p>
          <span className="text-[11px] text-[#7A6FA0] mt-1 block">
            {language === 'th' ? 'รอครูตรวจสอบ' : 'Awaiting review'}
          </span>
        </div>

        <div className="bg-white rounded-[24px] p-5 border border-[#E6E0F8]">
          <span className="text-xs text-[#246347] flex items-center gap-1.5">
            <CheckCircle2 size={14} strokeWidth={1.6} />
            <span>{language === 'th' ? 'อนุมัติแล้ว' : 'Approved'}</span>
          </span>
          <p className="text-2xl font-semibold text-[#246347] mt-1.5 tabular-nums">
            {counts.approved}
          </p>
          <span className="text-[11px] text-[#7A6FA0] mt-1 block">
            {language === 'th' ? 'บันทึกเป็นวันลาอัตโนมัติ' : 'Synced to attendance'}
          </span>
        </div>

        <div className="bg-white rounded-[24px] p-5 border border-[#E6E0F8]">
          <span className="text-xs text-[#A23B3B] flex items-center gap-1.5">
            <XCircle size={14} strokeWidth={1.6} />
            <span>{language === 'th' ? 'ไม่อนุมัติ' : 'Rejected'}</span>
          </span>
          <p className="text-2xl font-semibold text-[#A23B3B] mt-1.5 tabular-nums">
            {counts.rejected}
          </p>
          <span className="text-[11px] text-[#7A6FA0] mt-1 block">
            {language === 'th' ? 'ไม่ปรับสถานะเช็คชื่อ' : 'Attendance unchanged'}
          </span>
        </div>
      </div>

      {/* Filter & List Card */}
      <div className="bg-white rounded-[24px] p-5 sm:p-6 border border-[#E6E0F8] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: language === 'th' ? `ทั้งหมด (${counts.total})` : `All (${counts.total})` },
                { id: 'pending', label: language === 'th' ? `รออนุมัติ (${counts.pending})` : `Pending (${counts.pending})` },
                { id: 'approved', label: language === 'th' ? `อนุมัติแล้ว (${counts.approved})` : `Approved (${counts.approved})` },
                { id: 'rejected', label: language === 'th' ? `ไม่อนุมัติ (${counts.rejected})` : `Rejected (${counts.rejected})` }
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`min-h-[44px] px-4 py-2 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === tab.id
                    ? 'bg-[#A793F5] text-white'
                    : 'bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative min-w-[200px] sm:w-64">
            <Search size={14} strokeWidth={1.6} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#7A6FA0]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={language === 'th' ? 'ค้นหาชื่อ รหัส หรือเหตุผล...' : 'Search student or reason...'}
              className="w-full min-h-[44px] pl-9 pr-3.5 py-2 text-xs rounded-full bg-[#F6F3FD] border border-[#E6E0F8] text-[#3B2F63] placeholder-[#7A6FA0] focus:outline-none focus:border-[#A793F5]"
            />
          </div>
        </div>

        {filteredRequests.length === 0 ? (
          <div className="py-12 px-4 text-center rounded-[20px] bg-[#F6F3FD] border border-[#E6E0F8] space-y-2">
            <CalendarOff size={24} strokeWidth={1.6} className="mx-auto text-[#A793F5]" />
            <p className="text-sm font-medium text-[#3B2F63]">
              {language === 'th' ? 'ไม่มีรายการใบลาในตัวกรองนี้' : 'No leave requests in this view'}
            </p>
            <p className="text-xs text-[#7A6FA0]">
              {language === 'th'
                ? 'เมื่อนักเรียนส่งคำขอลาออนไลน์ รายการจะแสดงที่นี่ทันที'
                : 'Student online leave requests will appear here automatically.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredRequests.map((req) => (
              <div
                key={req.id}
                className="p-4 rounded-[20px] bg-[#F6F3FD] border border-[#E6E0F8] flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#3B2F63] truncate">
                        {req.studentName}
                      </p>
                      <p className="text-xs text-[#7A6FA0] tabular-nums">
                        {req.studentCode} · {req.className} · {req.leaveType === 'sick' ? (language === 'th' ? 'ลาป่วย' : 'Sick') : (language === 'th' ? 'ลากิจ' : 'Personal')} · {req.date}
                      </p>
                    </div>
                    <span
                      className={`text-[11px] font-medium whitespace-nowrap shrink-0 px-2.5 py-1 rounded-full ${
                        req.status === 'approved'
                          ? 'bg-[#EAF8F1] text-[#246347]'
                          : req.status === 'rejected'
                            ? 'bg-[#FCEAEA] text-[#A23B3B]'
                            : 'bg-[#F1EDFC] text-[#3B2F63]'
                      }`}
                    >
                      {req.status === 'approved'
                        ? language === 'th'
                          ? 'อนุมัติแล้ว'
                          : 'Approved'
                        : req.status === 'rejected'
                          ? language === 'th'
                            ? 'ไม่อนุมัติ'
                            : 'Rejected'
                          : language === 'th'
                            ? 'รออนุมัติ'
                            : 'Pending'}
                    </span>
                  </div>

                  <p className="text-xs text-[#3B2F63] bg-white rounded-[14px] p-3 border border-[#E6E0F8] leading-relaxed">
                    {req.reason}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-[#7A6FA0] tabular-nums">
                    {language === 'th' ? 'ส่งเมื่อ' : 'Sent'} {formatSubmittedAt(req.submittedAt)}
                  </span>

                  {req.status === 'pending' && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onRejectLeave(req.id)}
                        className="min-h-[44px] px-4 py-2 rounded-full bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <X size={13} strokeWidth={1.6} />
                        <span>{language === 'th' ? 'ปฏิเสธ' : 'Reject'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onApproveLeave(req.id)}
                        className="min-h-[44px] px-4 py-2 rounded-full bg-[#A793F5] hover:bg-[#957FEF] text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <Check size={13} strokeWidth={1.6} />
                        <span>{language === 'th' ? 'อนุมัติ' : 'Approve'}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
