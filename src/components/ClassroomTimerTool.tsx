import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Timer,
  Play,
  Pause,
  RotateCcw,
  Maximize2,
  Minimize2,
  Volume2,
  VolumeX,
  Bell,
  Clock
} from 'lucide-react';

type TimerMode = 'countdown' | 'stopwatch';

interface SavedTimerSettings {
  mode: TimerMode;
  durationSeconds: number;
  customMinutes: number;
  customSeconds: number;
  soundEnabled: boolean;
}

const STORAGE_KEY = 'scoreup_teacher_timer_v1';
const PRESET_MINUTES = [1, 3, 5, 10, 15];

function loadTimerSettings(): SavedTimerSettings {
  const defaults: SavedTimerSettings = {
    mode: 'countdown',
    durationSeconds: 300,
    customMinutes: 5,
    customSeconds: 0,
    soundEnabled: true
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      mode: parsed.mode === 'stopwatch' ? 'stopwatch' : 'countdown',
      durationSeconds:
        typeof parsed.durationSeconds === 'number' && parsed.durationSeconds >= 1 && parsed.durationSeconds <= 35999
          ? Math.round(parsed.durationSeconds)
          : defaults.durationSeconds,
      customMinutes:
        typeof parsed.customMinutes === 'number' && parsed.customMinutes >= 0 && parsed.customMinutes <= 599
          ? Math.round(parsed.customMinutes)
          : defaults.customMinutes,
      customSeconds:
        typeof parsed.customSeconds === 'number' && parsed.customSeconds >= 0 && parsed.customSeconds <= 59
          ? Math.round(parsed.customSeconds)
          : defaults.customSeconds,
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true
    };
  } catch {
    return defaults;
  }
}

function saveTimerSettings(settings: SavedTimerSettings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota or private mode errors
  }
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

function playFinishBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [880, 1046.5, 1318.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.22);
      gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.22);
      gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + idx * 0.22 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.22 + 0.19);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.22);
      osc.stop(ctx.currentTime + idx * 0.22 + 0.2);
    });
    setTimeout(() => {
      try {
        ctx.close();
      } catch {}
    }, 1000);
  } catch {
    // Audio playback unavailable
  }
}

export default function ClassroomTimerTool() {
  const initial = useRef<SavedTimerSettings>(loadTimerSettings()).current;

  const [mode, setMode] = useState<TimerMode>(initial.mode);
  const [durationSeconds, setDurationSeconds] = useState<number>(initial.durationSeconds);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(initial.durationSeconds);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [customMinutes, setCustomMinutes] = useState<number>(initial.customMinutes);
  const [customSeconds, setCustomSeconds] = useState<number>(initial.customSeconds);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(initial.soundEnabled);

  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [isFinished, setIsFinished] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const endTimestampRef = useRef<number | null>(null);
  const startTimestampRef = useRef<number | null>(null);

  // Persist teacher settings
  useEffect(() => {
    saveTimerSettings({
      mode,
      durationSeconds,
      customMinutes,
      customSeconds,
      soundEnabled
    });
  }, [mode, durationSeconds, customMinutes, customSeconds, soundEnabled]);

  // Listen for native fullscreen exit (e.g., Escape key)
  useEffect(() => {
    const handleFsChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreen) {
        setIsFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isFullscreen]);

  // Accurate clock tick loop
  useEffect(() => {
    if (!isRunning) return;

    if (mode === 'countdown') {
      endTimestampRef.current = Date.now() + remainingSeconds * 1000;
    } else {
      startTimestampRef.current = Date.now() - elapsedSeconds * 1000;
    }

    const interval = window.setInterval(() => {
      if (mode === 'countdown') {
        const targetEnd = endTimestampRef.current;
        if (!targetEnd) return;
        const diffSec = Math.ceil((targetEnd - Date.now()) / 1000);
        if (diffSec <= 0) {
          setRemainingSeconds(0);
          setIsRunning(false);
          setIsFinished(true);
          if (soundEnabled) {
            playFinishBeep();
          }
          window.clearInterval(interval);
        } else {
          setRemainingSeconds(diffSec);
        }
      } else {
        const startedAt = startTimestampRef.current;
        if (!startedAt) return;
        const nextElapsed = Math.floor((Date.now() - startedAt) / 1000);
        setElapsedSeconds(nextElapsed);
      }
    }, 200);

    return () => window.clearInterval(interval);
  }, [isRunning, mode, soundEnabled]);

  const handleSelectMode = (nextMode: TimerMode) => {
    setIsRunning(false);
    setIsFinished(false);
    setMode(nextMode);
    if (nextMode === 'countdown') {
      setRemainingSeconds(durationSeconds);
    } else {
      setElapsedSeconds(0);
    }
  };

  const handleApplyPreset = (minutes: number) => {
    const totalSec = minutes * 60;
    setIsRunning(false);
    setIsFinished(false);
    setMode('countdown');
    setDurationSeconds(totalSec);
    setRemainingSeconds(totalSec);
    setCustomMinutes(minutes);
    setCustomSeconds(0);
  };

  const handleApplyCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const safeMin = Math.max(0, Math.min(599, Math.floor(Number(customMinutes) || 0)));
    const safeSec = Math.max(0, Math.min(59, Math.floor(Number(customSeconds) || 0)));
    const total = safeMin * 60 + safeSec;
    if (total <= 0) return;
    setIsRunning(false);
    setIsFinished(false);
    setMode('countdown');
    setCustomMinutes(safeMin);
    setCustomSeconds(safeSec);
    setDurationSeconds(total);
    setRemainingSeconds(total);
  };

  const handleStartPause = () => {
    if (mode === 'countdown' && remainingSeconds <= 0) {
      setRemainingSeconds(durationSeconds);
      setIsFinished(false);
      setIsRunning(true);
      return;
    }
    setIsFinished(false);
    setIsRunning((prev) => !prev);
  };

  const handleReset = () => {
    setIsRunning(false);
    setIsFinished(false);
    if (mode === 'countdown') {
      setRemainingSeconds(durationSeconds);
    } else {
      setElapsedSeconds(0);
    }
  };

  const toggleFullscreen = useCallback(async () => {
    if (!isFullscreen) {
      setIsFullscreen(true);
      try {
        if (containerRef.current?.requestFullscreen) {
          await containerRef.current.requestFullscreen();
        }
      } catch {
        // Fallback full-viewport overlay remains active
      }
    } else {
      setIsFullscreen(false);
      try {
        if (document.fullscreenElement && document.exitFullscreen) {
          await document.exitFullscreen();
        }
      } catch {
        // Ignore
      }
    }
  }, [isFullscreen]);

  const displayedSeconds = mode === 'countdown' ? remainingSeconds : elapsedSeconds;
  const progressPercent =
    mode === 'countdown' && durationSeconds > 0
      ? Math.max(0, Math.min(100, (remainingSeconds / durationSeconds) * 100))
      : 100;

  const isLowTime = mode === 'countdown' && isRunning && remainingSeconds > 0 && remainingSeconds <= 10;

  const displayCardClass = isFinished
    ? 'bg-[#FFE6DF] border-[#FF7A59] text-[#B8492C]'
    : isLowTime
    ? 'bg-[#FFF0D4] border-[#FFC978] text-[#7D5314]'
    : mode === 'stopwatch'
    ? 'bg-[#C9F0DE] border-[#A7E2C5] text-[#2E6B50]'
    : 'bg-[#F1EDFC] border-[#E5DDF7] text-[#3B2F63]';

  return (
    <div
      ref={containerRef}
      id="teacher-timer-tool-root"
      className={
        isFullscreen
          ? `fixed inset-0 z-[100] p-4 sm:p-8 flex flex-col justify-between transition-colors duration-300 overflow-y-auto ${
              isFinished ? 'bg-[#FFE6DF]' : isLowTime ? 'bg-[#FFF0D4]' : 'bg-[#F6F3FD]'
            }`
          : 'space-y-5'
      }
    >
      {/* Header Bento Bar */}
      <div className="bg-white rounded-[28px] p-4 sm:p-5 border border-[#E5DDF7] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-[16px] bg-[#F1EDFC] text-[#3B2F63] flex items-center justify-center shrink-0">
            <Timer size={20} strokeWidth={1.6} />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-semibold text-[#3B2F63]">
              นาฬิกาจับเวลาในชั้นเรียน
            </h2>
            <p className="text-xs text-[#7A6FA0]">
              นับถอยหลังและนับขึ้น แสดงตัวเลขขนาดใหญ่อ่านชัดจากหลังห้อง ทำงานในเครื่องทั้งหมด
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Mode Switch */}
          <div className="flex bg-[#F1EDFC] p-1 rounded-full">
            <button
              type="button"
              onClick={() => handleSelectMode('countdown')}
              className={`min-h-[44px] px-4 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                mode === 'countdown'
                  ? 'bg-[#A793F5] text-white'
                  : 'text-[#3B2F63] hover:bg-[#E7E0FA]'
              }`}
            >
              นับถอยหลัง
            </button>
            <button
              type="button"
              onClick={() => handleSelectMode('stopwatch')}
              className={`min-h-[44px] px-4 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                mode === 'stopwatch'
                  ? 'bg-[#A793F5] text-white'
                  : 'text-[#3B2F63] hover:bg-[#E7E0FA]'
              }`}
            >
              นับขึ้น
            </button>
          </div>

          {/* Sound Toggle */}
          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            className="min-h-[44px] px-4 py-2 rounded-full text-xs font-medium flex items-center gap-1.5 bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] transition-colors cursor-pointer"
            title={soundEnabled ? 'เปิดเสียงเตือนเมื่อหมดเวลา' : 'ปิดเสียงเตือน'}
          >
            {soundEnabled ? <Volume2 size={15} strokeWidth={1.6} /> : <VolumeX size={15} strokeWidth={1.6} />}
            <span>{soundEnabled ? 'มีเสียงเตือน' : 'ปิดเสียง'}</span>
          </button>

          {/* Fullscreen Toggle */}
          <button
            type="button"
            onClick={toggleFullscreen}
            id="timer-fullscreen-toggle-btn"
            className="min-h-[44px] px-4 py-2 rounded-full text-xs font-medium bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63] flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            {isFullscreen ? <Minimize2 size={15} strokeWidth={1.6} /> : <Maximize2 size={15} strokeWidth={1.6} />}
            <span>{isFullscreen ? 'ออกจากเต็มจอ' : 'เต็มจอ'}</span>
          </button>
        </div>
      </div>

      {/* Main Giant Clock Display Bento Card */}
      <div
        className={`rounded-[32px] border-2 transition-colors duration-300 flex flex-col items-center justify-center text-center relative overflow-hidden ${
          isFullscreen ? 'flex-1 p-6 sm:p-12 my-4' : 'p-6 sm:p-10'
        } ${displayCardClass}`}
      >
        {/* Status Label */}
        <div className="mb-3 flex items-center gap-2">
          {isFinished ? (
            <span className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#FF7A59] text-white text-xs sm:text-sm font-semibold animate-pulse">
              <Bell size={15} strokeWidth={1.55} />
              หมดเวลาแล้ว!
            </span>
          ) : isLowTime ? (
            <span className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#FFC978] text-[#3B2F63] text-xs sm:text-sm font-medium">
              <Clock size={15} strokeWidth={1.55} />
              ใกล้หมดเวลาแล้ว
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-white text-[#3B2F63] text-xs font-medium">
              <Clock size={14} strokeWidth={1.55} />
              {mode === 'countdown'
                ? isRunning
                  ? 'กำลังนับถอยหลัง'
                  : 'โหมดนับถอยหลัง'
                : isRunning
                ? 'กำลังนับเวลาขึ้น'
                : 'โหมดนับขึ้น'}
            </span>
          )}
        </div>

        {/* Giant Readable Clock Digits */}
        <div
          id="classroom-timer-display"
          className="font-mono font-bold tracking-tight leading-none select-none my-2 sm:my-4"
          style={{
            fontSize: isFullscreen
              ? 'clamp(5.2rem, 22vw, 17rem)'
              : 'clamp(4.2rem, 15vw, 10.5rem)'
          }}
        >
          {formatClock(displayedSeconds)}
        </div>

        {/* Countdown Progress Bar */}
        {mode === 'countdown' && (
          <div className="w-full max-w-xl h-3 bg-white/80 rounded-full overflow-hidden mt-3 mb-6">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                isFinished
                  ? 'bg-[#FF7A59]'
                  : isLowTime
                  ? 'bg-[#F59E0B]'
                  : 'bg-[#A793F5]'
              }`}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        )}

        {/* Primary Action Controls */}
        <div className="flex flex-wrap items-center justify-center gap-3 mt-2">
          <button
            type="button"
            onClick={handleStartPause}
            id="timer-start-pause-btn"
            className="min-h-[44px] px-7 py-3 rounded-full text-sm sm:text-base font-medium flex items-center gap-2 bg-[#A793F5] hover:bg-[#957FEF] text-white transition-colors cursor-pointer"
          >
            {isRunning ? <Pause size={18} strokeWidth={1.6} /> : <Play size={18} strokeWidth={1.6} />}
            <span>
              {isRunning
                ? 'หยุดชั่วคราว'
                : isFinished
                ? 'เริ่มใหม่'
                : 'เริ่มจับเวลา'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleReset}
            id="timer-reset-btn"
            className="min-h-[44px] px-6 py-3 rounded-full bg-white hover:bg-[#F6F3FD] text-[#3B2F63] border border-[#E5DDF7] text-sm sm:text-base font-medium flex items-center gap-2 transition-colors cursor-pointer"
          >
            <RotateCcw size={17} strokeWidth={1.6} />
            <span>รีเซ็ต</span>
          </button>
        </div>
      </div>

      {/* Bottom Bento Grid: Quick Presets & Custom Time */}
      {mode === 'countdown' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Presets Bento Card */}
          <div className="bg-white rounded-[28px] p-5 border border-[#E5DDF7] space-y-3">
            <h3 className="text-sm font-semibold text-[#3B2F63]">ปุ่มลัดตั้งเวลานับถอยหลัง</h3>
            <div className="flex flex-wrap gap-2">
              {PRESET_MINUTES.map((mins) => {
                const isSelected = durationSeconds === mins * 60;
                return (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => handleApplyPreset(mins)}
                    className={`min-h-[44px] px-4 py-2 rounded-full text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#A793F5] text-white'
                        : 'bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63]'
                    }`}
                  >
                    {mins} นาที
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-[#7A6FA0]">
              เลือกเวลาแล้วกดเริ่มได้ทันที เมื่อนับถึง 00:00 จะมีเสียงเตือนสั้น ๆ และเปลี่ยนสีแจ้งเตือน
            </p>
          </div>

          {/* Custom Time Bento Card */}
          <form
            onSubmit={handleApplyCustom}
            className="bg-white rounded-[28px] p-5 border border-[#E5DDF7] space-y-3"
          >
            <h3 className="text-sm font-semibold text-[#3B2F63]">กำหนดเวลาเอง</h3>
            <div className="flex flex-wrap items-end gap-2.5">
              <div className="flex-1 min-w-[90px]">
                <label className="block text-[11px] text-[#7A6FA0] mb-1">นาที</label>
                <input
                  type="number"
                  min={0}
                  max={599}
                  value={customMinutes}
                  onChange={(e) => setCustomMinutes(Math.max(0, Math.min(599, parseInt(e.target.value, 10) || 0)))}
                  className="w-full min-h-[44px] px-3.5 py-2.5 text-sm font-mono bg-[#F6F3FD] border border-[#E5DDF7] rounded-[16px] text-[#3B2F63] focus:outline-none focus:border-[#A793F5]"
                />
              </div>
              <div className="flex-1 min-w-[90px]">
                <label className="block text-[11px] text-[#7A6FA0] mb-1">วินาที</label>
                <input
                  type="number"
                  min={0}
                  max={59}
                  value={customSeconds}
                  onChange={(e) => setCustomSeconds(Math.max(0, Math.min(59, parseInt(e.target.value, 10) || 0)))}
                  className="w-full min-h-[44px] px-3.5 py-2.5 text-sm font-mono bg-[#F6F3FD] border border-[#E5DDF7] rounded-[16px] text-[#3B2F63] focus:outline-none focus:border-[#A793F5]"
                />
              </div>
              <button
                type="submit"
                className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#A793F5] hover:bg-[#957FEF] text-white text-xs sm:text-sm font-medium transition-colors cursor-pointer shrink-0"
              >
                ตั้งเวลานี้
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
