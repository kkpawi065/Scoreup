import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Mic,
  MicOff,
  Volume2,
  ShieldCheck,
  AlertTriangle,
  SlidersHorizontal,
  Bell
} from 'lucide-react';

interface SavedSoundSettings {
  quietMax: number;
  loudThreshold: number;
  alertBeepEnabled: boolean;
}

const STORAGE_KEY = 'scoreup_teacher_sound_v1';
const CONTINUOUS_LOUD_ALERT_MS = 3000;

function loadSoundSettings(): SavedSoundSettings {
  const defaults: SavedSoundSettings = {
    quietMax: 35,
    loudThreshold: 68,
    alertBeepEnabled: true
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    const quietMax =
      typeof parsed.quietMax === 'number' && parsed.quietMax >= 10 && parsed.quietMax <= 75
        ? Math.round(parsed.quietMax)
        : defaults.quietMax;
    const loudThreshold =
      typeof parsed.loudThreshold === 'number' && parsed.loudThreshold >= quietMax + 10 && parsed.loudThreshold <= 95
        ? Math.round(parsed.loudThreshold)
        : Math.max(quietMax + 15, defaults.loudThreshold);
    return {
      quietMax,
      loudThreshold,
      alertBeepEnabled: typeof parsed.alertBeepEnabled === 'boolean' ? parsed.alertBeepEnabled : true
    };
  } catch {
    return defaults;
  }
}

function saveSoundSettings(settings: SavedSoundSettings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

function playGentleWarningTone() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(523.25, ctx.currentTime);
    osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.32);
    setTimeout(() => {
      try {
        ctx.close();
      } catch {}
    }, 500);
  } catch {
    // Ignore audio context issues
  }
}

export default function SoundMeterTool() {
  const initial = useRef<SavedSoundSettings>(loadSoundSettings()).current;

  const [quietMax, setQuietMax] = useState<number>(initial.quietMax);
  const [loudThreshold, setLoudThreshold] = useState<number>(initial.loudThreshold);
  const [alertBeepEnabled, setAlertBeepEnabled] = useState<boolean>(initial.alertBeepEnabled);

  const [isListening, setIsListening] = useState<boolean>(false);
  const [level, setLevel] = useState<number>(0);
  const [peakLevel, setPeakLevel] = useState<number>(0);
  const [loudStreakMs, setLoudStreakMs] = useState<number>(0);
  const [isSustainedAlert, setIsSustainedAlert] = useState<boolean>(false);
  const [alertCount, setAlertCount] = useState<number>(0);
  const [micError, setMicError] = useState<string>('');

  // Audio processing refs (in-memory only, never recorded or uploaded)
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const rafRef = useRef<number | null>(null);

  // Refs to read fresh thresholds inside animation loop
  const loudThresholdRef = useRef<number>(loudThreshold);
  const alertBeepEnabledRef = useRef<boolean>(alertBeepEnabled);
  const loudStartTimeRef = useRef<number | null>(null);
  const alertFiredForCurrentStreakRef = useRef<boolean>(false);
  const smoothedLevelRef = useRef<number>(0);

  useEffect(() => {
    loudThresholdRef.current = loudThreshold;
  }, [loudThreshold]);

  useEffect(() => {
    alertBeepEnabledRef.current = alertBeepEnabled;
  }, [alertBeepEnabled]);

  useEffect(() => {
    saveSoundSettings({ quietMax, loudThreshold, alertBeepEnabled });
  }, [quietMax, loudThreshold, alertBeepEnabled]);

  const stopMicrophone = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (sourceRef.current) {
      try {
        sourceRef.current.disconnect();
      } catch {}
      sourceRef.current = null;
    }
    if (analyserRef.current) {
      try {
        analyserRef.current.disconnect();
      } catch {}
      analyserRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {}
      });
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      try {
        audioCtxRef.current.close();
      } catch {}
      audioCtxRef.current = null;
    }
    loudStartTimeRef.current = null;
    alertFiredForCurrentStreakRef.current = false;
    smoothedLevelRef.current = 0;
    setIsListening(false);
    setLevel(0);
    setLoudStreakMs(0);
    setIsSustainedAlert(false);
  }, []);

  // Always release microphone when leaving page / unmounting component
  useEffect(() => {
    const handlePageHide = () => {
      stopMicrophone();
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      stopMicrophone();
    };
  }, [stopMicrophone]);

  const startMicrophone = async () => {
    setMicError('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMicError('เบราว์เซอร์นี้ไม่รองรับการเข้าถึงไมโครโฟน กรุณาใช้งานผ่านเบราว์เซอร์รุ่นใหม่บน HTTPS');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false
        },
        video: false
      });

      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.78;

      const source = ctx.createMediaStreamSource(stream);
      source.connect(analyser);

      streamRef.current = stream;
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      sourceRef.current = source;

      setIsListening(true);
      setPeakLevel(0);
      loudStartTimeRef.current = null;
      alertFiredForCurrentStreakRef.current = false;

      const timeData = new Float32Array(analyser.fftSize);

      const tick = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getFloatTimeDomainData(timeData);

        let sumSquares = 0;
        for (let i = 0; i < timeData.length; i++) {
          sumSquares += timeData[i] * timeData[i];
        }
        const rms = Math.sqrt(sumSquares / timeData.length);
        // Convert RMS to readable 0–100 classroom noise index (roughly mapped from -60 dBFS..0 dBFS)
        const db = rms > 0.00001 ? 20 * Math.log10(rms) : -60;
        const normalized = Math.max(0, Math.min(100, Math.round(((db + 58) / 52) * 100)));

        smoothedLevelRef.current = smoothedLevelRef.current * 0.7 + normalized * 0.3;
        const displayVal = Math.round(smoothedLevelRef.current);

        setLevel(displayVal);
        setPeakLevel((prev) => (displayVal > prev ? displayVal : prev));

        const now = performance.now();
        if (displayVal >= loudThresholdRef.current) {
          if (loudStartTimeRef.current === null) {
            loudStartTimeRef.current = now;
          }
          const streak = now - loudStartTimeRef.current;
          setLoudStreakMs(Math.min(CONTINUOUS_LOUD_ALERT_MS, Math.round(streak)));
          if (streak >= CONTINUOUS_LOUD_ALERT_MS) {
            setIsSustainedAlert(true);
            if (!alertFiredForCurrentStreakRef.current) {
              alertFiredForCurrentStreakRef.current = true;
              setAlertCount((c) => c + 1);
              if (alertBeepEnabledRef.current) {
                playGentleWarningTone();
              }
            }
          }
        } else {
          loudStartTimeRef.current = null;
          alertFiredForCurrentStreakRef.current = false;
          setLoudStreakMs(0);
          setIsSustainedAlert(false);
        }

        rafRef.current = requestAnimationFrame(tick);
      };

      rafRef.current = requestAnimationFrame(tick);
    } catch (err: unknown) {
      stopMicrophone();
      const errName = err instanceof Error ? err.name : '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setMicError('ไม่ได้รับอนุญาตให้ใช้ไมโครโฟน กรุณากดอนุญาตการใช้ไมค์ที่แถบที่อยู่ของเบราว์เซอร์แล้วลองใหม่');
      } else if (errName === 'NotFoundError') {
        setMicError('ไม่พบอุปกรณ์ไมโครโฟนในเครื่องนี้');
      } else {
        setMicError('ไม่สามารถเปิดไมโครโฟนได้ กรุณาตรวจสอบสิทธิ์การใช้ไมค์ของเบราว์เซอร์');
      }
    }
  };

  const zone: 'quiet' | 'moderate' | 'loud' =
    level >= loudThreshold ? 'loud' : level >= quietMax ? 'moderate' : 'quiet';

  const zoneMeta = {
    quiet: {
      label: 'เงียบ',
      sub: 'บรรยากาศเหมาะกับการตั้งใจเรียน',
      cardBg: 'bg-[#C9F0DE] border-[#A7E2C5]',
      text: 'text-[#2E6B50]',
      bar: 'bg-[#2E6B50]'
    },
    moderate: {
      label: 'พอใช้',
      sub: 'มีเสียงสนทนาในระดับที่ควบคุมได้',
      cardBg: 'bg-[#FFF0D4] border-[#FFC978]',
      text: 'text-[#7D5314]',
      bar: 'bg-[#E59A28]'
    },
    loud: {
      label: 'ดังเกินไป',
      sub: 'ระดับเสียงเกินเกณฑ์ที่ครูตั้งไว้',
      cardBg: 'bg-[#FFE6DF] border-[#FF7A59]',
      text: 'text-[#C44827]',
      bar: 'bg-[#FF7A59]'
    }
  }[zone];

  const barSegments = 24;

  return (
    <div className="space-y-5" id="teacher-sound-meter-root">
      {/* Header Bento Card */}
      <div className="bg-white rounded-[28px] p-4 sm:p-5 border border-[#E5DDF7] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-[16px] bg-[#F1EDFC] text-[#3B2F63] flex items-center justify-center shrink-0">
            <Volume2 size={20} strokeWidth={1.6} />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-semibold text-[#3B2F63]">
              เครื่องวัดระดับเสียงในห้องเรียน
            </h2>
            <p className="text-xs text-[#7A6FA0]">
              วัดระดับเสียงสดด้วย Web Audio API และแจ้งเตือนเมื่อดังเกินเกณฑ์ต่อเนื่องเกิน 3 วินาที
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#F1EDFC] text-[#3B2F63] text-[11px] font-medium border border-[#E5DDF7]">
          <ShieldCheck size={14} strokeWidth={1.6} />
          ประมวลผลในหน่วยความจำเท่านั้น ไม่บันทึกหรืออัปโหลดเสียง
        </span>
      </div>

      {/* Sustained Loudness Alert (>3s) */}
      {isSustainedAlert && (
        <div
          id="sound-meter-sustained-alert"
          className="bg-[#FF7A59] text-white rounded-[24px] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 animate-pulse"
        >
          <div className="flex items-center gap-3">
            <AlertTriangle size={22} strokeWidth={1.7} className="shrink-0" />
            <div>
              <p className="text-sm sm:text-base font-semibold">
                เตือน! เสียงในห้องดังเกินเกณฑ์ต่อเนื่องเกิน 3 วินาทีแล้ว
              </p>
              <p className="text-xs text-white/90">
                กรุณาลดระดับเสียงลงต่ำกว่า {loudThreshold} dB เพื่อให้ห้องเรียนกลับมาสงบ
              </p>
            </div>
          </div>
          <span className="px-3.5 py-1.5 rounded-full bg-white/20 text-xs font-mono font-semibold">
            {level} dB
          </span>
        </div>
      )}

      {micError && (
        <div className="bg-[#FFE6DF] border border-[#FFBFB0] text-[#C44827] rounded-[20px] p-4 text-xs font-medium flex items-start gap-2.5">
          <AlertTriangle size={16} strokeWidth={1.55} className="shrink-0 mt-0.5" />
          <span>{micError}</span>
        </div>
      )}

      {/* Main Live Meter Bento Card */}
      <div
        className={`rounded-[32px] p-6 sm:p-8 border-2 transition-colors duration-300 space-y-6 ${
          isListening ? zoneMeta.cardBg : 'bg-white border-[#E5DDF7]'
        }`}
      >
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-center sm:text-left">
            <span
              className={`inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-medium bg-[#F1EDFC] ${
                isListening ? zoneMeta.text : 'text-[#7A6FA0]'
              }`}
            >
              {isListening ? `สถานะ: ${zoneMeta.label}` : 'ยังไม่เปิดไมโครโฟน'}
            </span>
            <p className={`text-xs mt-1.5 ${isListening ? zoneMeta.text : 'text-[#7A6FA0]'}`}>
              {isListening
                ? zoneMeta.sub
                : 'กดปุ่ม "เริ่มวัดเสียง" เพื่อขออนุญาตใช้งานไมโครโฟนแบบเรียลไทม์'}
            </p>
          </div>

          {/* Start / Stop Microphone Button */}
          <button
            type="button"
            id="sound-meter-toggle-btn"
            onClick={isListening ? stopMicrophone : startMicrophone}
            className={`min-h-[44px] px-6 py-3 rounded-full text-sm font-medium flex items-center gap-2 transition-colors cursor-pointer ${
              isListening
                ? 'bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63]'
                : 'bg-[#A793F5] hover:bg-[#957FEF] text-white'
            }`}
          >
            {isListening ? <MicOff size={17} strokeWidth={1.6} /> : <Mic size={17} strokeWidth={1.6} />}
            <span>{isListening ? 'หยุดและปิดไมค์' : 'เริ่มวัดเสียง'}</span>
          </button>
        </div>

        {/* Big Numeric Value + Segmented Live Bar */}
        <div className="flex flex-col items-center gap-4">
          <div className="flex items-baseline gap-2">
            <span
              id="sound-meter-value"
              className={`font-mono font-bold leading-none select-none ${
                isListening ? zoneMeta.text : 'text-[#3B2F63]'
              }`}
              style={{ fontSize: 'clamp(4rem, 12vw, 7.5rem)' }}
            >
              {level}
            </span>
            <span className="text-base sm:text-xl font-medium text-[#7A6FA0]">dB</span>
          </div>

          {/* Segmented Visual Equalizer Bar */}
          <div className="w-full max-w-2xl bg-white/75 rounded-[20px] p-3 sm:p-4 border border-white/80 space-y-2">
            <div className="grid grid-cols-[repeat(24,minmax(0,1fr))] gap-1 sm:gap-1.5 h-12 sm:h-16 items-end">
              {Array.from({ length: barSegments }).map((_, idx) => {
                const segThreshold = ((idx + 1) / barSegments) * 100;
                const active = isListening && level >= segThreshold - 3;
                const segColor =
                  segThreshold >= loudThreshold
                    ? 'bg-[#FF7A59]'
                    : segThreshold >= quietMax
                    ? 'bg-[#FFC978]'
                    : 'bg-[#2E6B50]';
                return (
                  <div
                    key={idx}
                    className={`rounded-full transition-all duration-75 ${
                      active ? segColor : 'bg-[#EAE2DA]/70'
                    }`}
                    style={{
                      height: `${35 + Math.round(((idx + 1) / barSegments) * 65)}%`
                    }}
                  />
                );
              })}
            </div>

            {/* Threshold Scale Markers */}
            <div className="relative h-5 text-[10px] font-mono text-[#948C99]">
              <span className="absolute left-0">0</span>
              <span
                className="absolute -translate-x-1/2 text-[#2E6B50] font-semibold"
                style={{ left: `${quietMax}%` }}
              >
                เงียบ {quietMax}
              </span>
              <span
                className="absolute -translate-x-1/2 text-[#C44827] font-semibold"
                style={{ left: `${loudThreshold}%` }}
              >
                ดัง {loudThreshold}
              </span>
              <span className="absolute right-0">100</span>
            </div>
          </div>

          {/* 3-Second Loud Streak Indicator */}
          {isListening && loudStreakMs > 0 && !isSustainedAlert && (
            <div className="w-full max-w-md bg-white/85 rounded-full px-4 py-2 flex items-center justify-between gap-3 text-xs text-[#C44827] font-medium">
              <span>เสียงดังเกินเกณฑ์ต่อเนื่อง...</span>
              <span className="font-mono font-semibold">
                {(loudStreakMs / 1000).toFixed(1)} / 3.0 วินาที
              </span>
            </div>
          )}
        </div>

        {/* Summary Mini Bento Row */}
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3 pt-1">
          <div className="bg-[#F6F3FD] rounded-[18px] p-3 text-center border border-[#E5DDF7]">
            <span className="block text-[11px] text-[#7A6FA0]">ค่าสูงสุดรอบนี้</span>
            <span className="font-mono text-base sm:text-lg font-semibold text-[#3B2F63]">
              {peakLevel} dB
            </span>
          </div>
          <div className="bg-[#F6F3FD] rounded-[18px] p-3 text-center border border-[#E5DDF7]">
            <span className="block text-[11px] text-[#7A6FA0]">เตือนเกิน 3 วิ</span>
            <span className="font-mono text-base sm:text-lg font-semibold text-[#C44827]">
              {alertCount} ครั้ง
            </span>
          </div>
          <div className="bg-[#F6F3FD] rounded-[18px] p-3 text-center border border-[#E5DDF7]">
            <span className="block text-[11px] text-[#7A6FA0]">สถานะไมค์</span>
            <span className={`text-xs sm:text-sm font-semibold ${isListening ? 'text-[#2E6B50]' : 'text-[#7A6FA0]'}`}>
              {isListening ? 'กำลังฟังสด' : 'ปิดแล้ว'}
            </span>
          </div>
        </div>
      </div>

      {/* Threshold Sliders Bento Card */}
      <div className="bg-white rounded-[28px] p-5 sm:p-6 border border-[#E5DDF7] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[#3B2F63] flex items-center gap-2">
            <SlidersHorizontal size={16} strokeWidth={1.6} className="text-[#A793F5]" />
            <span>ตั้งเกณฑ์ระดับเสียง (เงียบ / พอใช้ / ดังเกินไป)</span>
          </h3>
          <button
            type="button"
            onClick={() => setAlertBeepEnabled((v) => !v)}
            className={`min-h-[44px] px-4 py-2 rounded-full text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
              alertBeepEnabled
                ? 'bg-[#A793F5] text-white'
                : 'bg-[#F1EDFC] hover:bg-[#E7E0FA] text-[#3B2F63]'
            }`}
          >
            <Bell size={13} strokeWidth={1.6} />
            <span>{alertBeepEnabled ? 'ส่งเสียงเตือนเมื่อดังเกิน 3 วิ' : 'เตือนเฉพาะสี (ไม่ส่งเสียง)'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Quiet -> Moderate Slider */}
          <div className="bg-[#F6F3FD] rounded-[20px] p-4 border border-[#E5DDF7] space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#2E6B50]">เกณฑ์ เงียบ → พอใช้</span>
              <span className="font-mono font-semibold text-[#3B2F63]">{quietMax} dB</span>
            </div>
            <input
              type="range"
              min={10}
              max={75}
              value={quietMax}
              onChange={(e) => {
                const next = Number(e.target.value);
                setQuietMax(next);
                if (loudThreshold < next + 10) {
                  setLoudThreshold(Math.min(95, next + 10));
                }
              }}
              className="w-full accent-[#2E6B50] cursor-pointer"
            />
            <p className="text-[11px] text-[#7A6FA0]">
              ต่ำกว่า {quietMax} dB = เงียบ · ระหว่าง {quietMax}–{loudThreshold - 1} dB = พอใช้
            </p>
          </div>

          {/* Moderate -> Loud Slider */}
          <div className="bg-[#F6F3FD] rounded-[20px] p-4 border border-[#E5DDF7] space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#C44827]">เกณฑ์ พอใช้ → ดังเกินไป</span>
              <span className="font-mono font-semibold text-[#3B2F63]">{loudThreshold} dB</span>
            </div>
            <input
              type="range"
              min={Math.min(85, quietMax + 10)}
              max={95}
              value={loudThreshold}
              onChange={(e) => setLoudThreshold(Number(e.target.value))}
              className="w-full accent-[#FF7A59] cursor-pointer"
            />
            <p className="text-[11px] text-[#7A6FA0]">
              ตั้งแต่ {loudThreshold} dB ขึ้นไป = ดังเกินไป (เตือนหากต่อเนื่องเกิน 3 วินาที)
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
