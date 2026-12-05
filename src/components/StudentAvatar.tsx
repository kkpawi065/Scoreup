import React from 'react';
import { Student } from '../types';

interface StudentAvatarProps {
  student: Student;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

export const StudentAvatar: React.FC<StudentAvatarProps> = ({ student, size = 'md', className = '' }) => {
  const isFemale = student.gender === 'Female';
  
  // Size layout classes mapping
  const sizeClasses = {
    sm: 'w-8 h-8 text-[9px] border-2',
    md: 'w-11 h-11 text-xs border-[3px]',
    lg: 'w-16 h-16 text-lg border-[4px]',
    xl: 'w-24 h-24 text-2xl border-[5px]'
  };

  const borderCol = isFemale ? 'border-pink-300 shadow-[0_4px_10px_rgba(244,114,182,0.3)]' : 'border-blue-300 shadow-[0_4px_10px_rgba(96,165,250,0.3)]';
  const bgCol = isFemale ? 'bg-[#FFF0F4]' : 'bg-[#EBF5FF]';

  return (
    <div 
      className={`relative rounded-full flex items-center justify-center select-none overflow-hidden shrink-0 ${sizeClasses[size]} ${borderCol} ${bgCol} ${className}`}
      style={{
        boxShadow: isFemale 
          ? '0 6px 15px -3px rgba(244,114,182,0.3), inset 0 2px 4px rgba(255, 255, 255, 0.8), 0 2px 4px -1px rgba(244,114,182,0.15)' 
          : '0 6px 15px -3px rgba(96,165,250,0.3), inset 0 2px 4px rgba(255, 255, 255, 0.8), 0 2px 4px -1px rgba(96,165,250,0.15)',
        transition: 'all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275)'
      }}
    >
      {/* 3D Glass Gleam Highlight */}
      <div className="absolute top-0.5 left-1/2 -translate-x-1/2 w-4/5 h-[35%] bg-white/45 rounded-full filter blur-[0.5px] pointer-events-none z-10" />

      {/* Beautiful High-Quality Detailed SVGs matching the kids in mockups */}
      {isFemale ? (
        // Cute girl with blonde hair, pink ribbons or twin braids, blushing cheeks, eyes, smiling mouth
        <svg viewBox="0 0 64 64" className="w-full h-full p-0.5 z-2">
          {/* Hair back braids/bun */}
          <circle cx="16" cy="38" r="7" fill="#FFAE00" />
          <circle cx="48" cy="38" r="7" fill="#FFAE00" />
          <circle cx="16" cy="38" r="4" fill="#FF5E8C" /> {/* Pink Ribbon */}
          <circle cx="48" cy="38" r="4" fill="#FF5E8C" /> {/* Pink Ribbon */}

          {/* Neck */}
          <rect x="29" y="44" width="6" height="8" rx="2" fill="#FFE0BD" />

          {/* Face */}
          <circle cx="32" cy="30" r="17" fill="#FFE0BD" />

          {/* Rosy blush cheeks */}
          <circle cx="21" cy="33" r="3" fill="#FFA3B1" opacity="0.8" />
          <circle cx="43" cy="33" r="3" fill="#FFA3B1" opacity="0.8" />

          {/* Blonde Hair Front Bangs */}
          <path d="M15 26C15 17 21 13 32 13C43 13 49 17 49 26C49 21 41 17 32 17C23 17 15 21 15 26Z" fill="#FFD000" />
          <path d="M15 24C16 19 22 17 27 19C25 16 19 16 15 24Z" fill="#FFAE00" />
          <path d="M49 24C48 19 42 17 37 19C39 16 45 16 49 24Z" fill="#FFAE00" />

          {/* Eyes */}
          <ellipse cx="26" cy="29" rx="2.2" ry="3" fill="#2D2D2D" />
          <ellipse cx="38" cy="29" rx="2.2" ry="3" fill="#2D2D2D" />
          {/* Eye Sparkle */}
          <circle cx="27" cy="28" r="0.8" fill="#FFFFFF" />
          <circle cx="39" cy="28" r="0.8" fill="#FFFFFF" />

          {/* Smiling Mouth */}
          <path d="M28 35Q32 39 36 35" stroke="#9E1A3C" strokeWidth="2.5" strokeLinecap="round" fill="none" />

          {/* Cute Nose */}
          <circle cx="32" cy="31.5" r="1.2" fill="#FFAA8F" />
        </svg>
      ) : (
        // Cute boy with combed blonde hair, smiling face
        <svg viewBox="0 0 64 64" className="w-full h-full p-0.5 z-2">
          {/* Neck */}
          <rect x="29" y="44" width="6" height="8" rx="2" fill="#FFE0BD" />

          {/* Face */}
          <circle cx="32" cy="30" r="17" fill="#FFE0BD" />

          {/* Rosy blushing cheeks */}
          <circle cx="21" cy="33" r="3.2" fill="#FFCCD2" opacity="0.7" />
          <circle cx="43" cy="33" r="3.2" fill="#FFCCD2" opacity="0.7" />

          {/* Blonde Spiky/Combed Boy Hair */}
          <path d="M15 24C15 15 22 11 32 11C42 11 49 15 49 24C49 19 43 14 32 14C21 14 15 19 15 24Z" fill="#FFD000" />
          <path d="M22 15C19 12 28 8 31 13C25 10 21 12 22 15Z" fill="#FFAE00" />
          <path d="M42 15C45 12 36 8 33 13C39 10 43 12 42 15Z" fill="#FFAE00" />

          {/* Eyes */}
          <ellipse cx="26" cy="29" rx="2.2" ry="3" fill="#2D2D2D" />
          <ellipse cx="38" cy="29" rx="2.2" ry="3" fill="#2D2D2D" />
          {/* Eye Sparkle */}
          <circle cx="27" cy="28" r="0.8" fill="#FFFFFF" />
          <circle cx="39" cy="28" r="0.8" fill="#FFFFFF" />

          {/* Smiling Mouth */}
          <path d="M28 35A4 4 0 0 0 36 35" stroke="#9E1A3C" strokeWidth="2.5" strokeLinecap="round" fill="none" />

          {/* Cute Nose */}
          <circle cx="32" cy="31.5" r="1.2" fill="#FFAA8F" />
        </svg>
      )}

      {/* Small floating roll badge overlay so context is never lost */}
      <span className={`absolute -bottom-0.5 right-0 font-mono text-[8px] font-extrabold px-1 rounded-md border text-white ${
        isFemale ? 'bg-pink-500 border-pink-300' : 'bg-blue-600 border-blue-400'
      } shadow-[0_2px_4px_rgba(0,0,0,0.1)] scale-90`}>
        {student.rollNo ?? '-'}
      </span>
    </div>
  );
};
