import React, { useState, useEffect, useRef } from 'react';
import { MonitorSmartphone, ShieldCheck, ChevronDown, CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';

export const AppLogo = ({ className }) => {
  const [imgError, setImgError] = useState(false);
  if (imgError) {
    return <MonitorSmartphone className={`text-gray-800 ${className}`} strokeWidth={1.5} />;
  }
  return (
    <img 
      src="/icon-192x192.png" 
      alt="QA Base" 
      className={`object-contain ${className}`} 
      onError={() => setImgError(true)} 
    />
  );
};

export const Toast = ({ message, onClose }) => {
  useEffect(() => {
    const timer = setTimeout(onClose, 3000);
    return () => clearTimeout(timer);
  }, [onClose]);
  return (
    <div className="fixed bottom-6 right-6 z-50 animate-fade-in bg-white/90 backdrop-blur-md px-6 py-3 rounded-full shadow-lg border border-gray-100 flex items-center space-x-3">
      <ShieldCheck className="w-5 h-5 text-gray-700" />
      <span className="text-sm font-medium text-gray-800">{message}</span>
    </div>
  );
};

export const CustomSelect = ({ value, onChange, options, className }) => {
  const [isOpen, setIsOpen] = useState(false);
  const selectRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (selectRef.current && !selectRef.current.contains(event.target)) setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="relative" ref={selectRef}>
      <div
        className={`flex items-center justify-between cursor-pointer select-none ${className}`}
        onClick={() => setIsOpen(!isOpen)}
      >
        <span>{options.find(o => o.value === value)?.label || value}</span>
        <ChevronDown className={`w-4 h-4 ml-2 text-gray-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </div>
      {isOpen && (
        <div className="absolute z-[60] w-full mt-2 bg-white/95 backdrop-blur-xl border border-gray-100 rounded-xl shadow-[0_10px_40px_rgba(0,0,0,0.08)] py-1.5 animate-fast-fade overflow-hidden left-0 min-w-max">
          {options.map(opt => (
            <div
              key={opt.value}
              className="px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 cursor-pointer transition-colors"
              onClick={() => { onChange(opt.value); setIsOpen(false); }}
            >
              {opt.label}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const CustomDatePicker = ({ value, onChange, disabled, alignRight }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [viewDate, setViewDate] = useState(value ? new Date(value) : new Date());
  const selectRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => { if (selectRef.current && !selectRef.current.contains(e.target)) setIsOpen(false); };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDay = new Date(year, month, 1).getDay();
  const days = Array(firstDay).fill(null).concat(Array.from({length: daysInMonth}, (_, i) => i + 1));

  return (
    <div className="relative" ref={selectRef}>
      <div 
        className={`flex items-center justify-between cursor-pointer select-none ${disabled ? 'opacity-50 cursor-not-allowed bg-gray-100 text-gray-400' : 'bg-gray-50 border border-gray-200 hover:border-gray-300 text-gray-800'} text-sm rounded-lg px-3 py-2 shadow-sm transition-colors`} 
        onClick={() => !disabled && setIsOpen(!isOpen)}
      >
        <span>{value || '날짜 선택'}</span>
        <CalendarDays className="w-4 h-4 text-gray-400" />
      </div>
      {isOpen && !disabled && (
        <div className={`absolute z-[70] mt-2 bg-white/95 backdrop-blur-xl border border-gray-100 rounded-xl shadow-[0_10px_40px_rgba(0,0,0,0.08)] p-3 animate-fast-fade w-64 ${alignRight ? 'right-0' : 'left-0'}`}>
          <div className="flex justify-between items-center mb-2">
            <button type="button" onClick={() => setViewDate(new Date(year, month - 1, 1))} className="p-1 hover:bg-gray-100 rounded text-gray-500"><ChevronLeft className="w-4 h-4"/></button>
            <span className="text-sm font-bold text-gray-700">{year}년 {month + 1}월</span>
            <button type="button" onClick={() => setViewDate(new Date(year, month + 1, 1))} className="p-1 hover:bg-gray-100 rounded text-gray-500"><ChevronRight className="w-4 h-4"/></button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-gray-400 mb-1">
            {['일','월','화','수','목','금','토'].map(d => <div key={d}>{d}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {days.map((d, i) => {
              if (!d) return <div key={`empty-${i}`} />;
              const dateStr = `${year}-${String(month+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
              const isSelected = value === dateStr;
              return (
                <button
                  key={i} type="button"
                  onClick={() => { onChange(dateStr); setIsOpen(false); }}
                  className={`h-8 w-full rounded-md text-xs font-medium transition-colors ${isSelected ? 'bg-gray-800 text-white shadow-sm' : 'text-gray-700 hover:bg-gray-100'}`}
                >
                  {d}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export const SplashScreen = ({ onComplete }) => {
  const [progress, setProgress] = useState(0);
  const [isExiting, setIsExiting] = useState(false);

  useEffect(() => {
    const progressTimer = setTimeout(() => setProgress(100), 100);
    // ✨ 2.4초부터 퇴장(가라앉으며 흐려짐) 시작
    const exitTimer = setTimeout(() => setIsExiting(true), 2400);
    const completeTimer = setTimeout(onComplete, 3000);
    return () => {
      clearTimeout(progressTimer);
      clearTimeout(exitTimer);
      clearTimeout(completeTimer);
    };
  }, [onComplete]);

  return (
    <div className="fixed inset-0 w-full h-[100dvh] bg-[url('/login-bg.webp')] bg-cover bg-center flex items-center justify-center px-4 lg:justify-end lg:pl-0 lg:pr-24 overflow-hidden">      
      {/* ✨ 퇴장 애니메이션: opacity-0, translate-y-4(아래로 이동), blur-sm(흐려짐) */}
      <div className={`relative w-full max-w-[320px] z-10 flex flex-col items-center justify-center transition-all duration-700 ease-out ${isExiting ? 'opacity-0 translate-y-4 blur-sm' : 'opacity-100 translate-y-0 blur-0'}`}>
        
        <AppLogo className="w-28 h-28 mb-6 drop-shadow-[0_0_15px_rgba(255,255,255,0.2)]" />
        <h1 className="text-3xl font-bold tracking-widest text-white mb-2 drop-shadow-md">QA BASE</h1>
        <p className="text-[10px] text-blue-200 tracking-widest font-medium opacity-80 uppercase">Quality Assurance Command Center</p>
        
        <div className="w-full max-w-[200px] h-1 bg-white/10 rounded-full mt-12 overflow-hidden shadow-inner relative border border-white/5">
          <div 
            className="absolute top-0 left-0 h-full bg-blue-500 rounded-full shadow-[0_0_12px_rgba(59,130,246,0.9)] transition-all ease-out"
            style={{ width: `${progress}%`, transitionDuration: '2800ms' }}
          ></div>
        </div>
        
      </div>
    </div>
  );
};

export const TransitionLoading = ({ title, onComplete }) => {
  const [progress, setProgress] = useState(0);
  const [isExiting, setIsExiting] = useState(false);

  useEffect(() => {
    const progressTimer = setTimeout(() => setProgress(100), 50);
    const exitTimer = setTimeout(() => setIsExiting(true), 2000);
    const completeTimer = setTimeout(onComplete, 2400);

    return () => {
      clearTimeout(progressTimer);
      clearTimeout(exitTimer);
      clearTimeout(completeTimer);
    };
  }, [onComplete]);

  // ✨ 넘어가는 목적지(title)에 따라 타이틀과 설명 문구를 다르게 반환하는 함수
// ✨ 넘어가는 목적지(title)에 따라 타이틀과 설명 문구를 다르게 반환하는 함수
  const getScreenContent = () => {
    switch (title) {
      case 'Devices Dashboard':
      case 'devices':
        return {
          mainTitle: 'DEVICES',
          description: (
            <>복잡한 디바이스 관리. <br />한눈에 파악하고 한눈에 정리하세요. <br />쉽고 빠르게 기록하고 관리하자!</>
          )
        };
      case 'Schedule Manager':
      case 'schedule':
        return {
          mainTitle: 'SCHEDULE',
          description: (
            <>QA 스케쥴 관리를 한눈에 파악하자. <br />빠르고 간단한 일정 관리. <br />QA Base에서 일정 관리하세요!</>
          )
        };
      case 'Projects Board':
      case 'projects':
        return {
          mainTitle: 'PROJECTS',
          description: (
            <>JIRA api 연동으로 이슈를 실시간 관리 하세요! <br />대량의 이슈 처리도 한눈에 편리하게! <br />지금 프로젝트를 만들고 관리해보세요!.</>
          )
        };
      case 'Accounts Vault':
      case 'accounts':
        return {
          mainTitle: 'ACCOUNTS',
          description: (
            <>엉성한 계정 관리는 이제 그만! <br />철저한 보안으로 계정을 관리하세요. <br />QA Base로 쉽고 간편하게 계정을 관리하자!</>
          )
        };
      // ✅ 추가된 보드 기능 (짧은 ID와 긴 이름 모두 방어)
      case 'Knowledge Base':
      case 'knowledge':
        return {
          mainTitle: 'BOARD',
          description: (
            <>팀의 지식과 가이드를 체계적으로 관리하세요. <br />다양한 카테고리로 문서를 분류하고 <br />팀원들과 핵심 정보를 공유해보세요!</>
          )
        };
      // ✅ 추가된 메모 기능 (짧은 ID와 긴 이름 모두 방어)
      case 'Quick Memos':
      case 'memo':
        return {
          mainTitle: 'MEMO',
          description: (
            <>번뜩이는 아이디어와 중요 사항을 기록하세요. <br />언제 어디서든 쉽고 빠르게 메모하고 <br />업무 효율을 극대화해보세요!</>
          )
        };
      case 'Functional Board':
      default:
        // ✅ 못 찾는 이름이 들어오면 무조건 이 기본값이 뜹니다 (반드시 맨 아래 위치)
        return {
          mainTitle: 'QA BASE',
          description: (
            <>QA Base로 검증을 업그레이드 해보자!. <br />다중 플랫폼의 고충을 덜어내, <br />검증 진행의 속도도 Up! 효율도 Up!.</>
          )
        };
    }
  };

  const { mainTitle, description } = getScreenContent();

  return (
    <div className="w-screen h-screen bg-[url('/board-loading-bg.jpg')] bg-cover bg-center fixed inset-0 z-[100] overflow-hidden animate-fade-in opacity-100">

      <div className={`absolute inset-0 z-20 transition-all duration-400 ease-out flex ${isExiting ? 'opacity-0 -translate-y-4 blur-sm' : 'opacity-100 translate-y-0 blur-0'}`}>
        
        <div className="absolute inset-x-0 mx-auto w-fit max-w-[90vw] lg:inset-x-auto lg:mx-0 lg:left-[30%] top-[46%] lg:top-1/2 -translate-y-1/2 flex flex-col items-start lg:w-full lg:max-w-2xl px-6 lg:px-8">
          {/* ✨ 동적으로 변하는 메인 타이틀 */}
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-[0.15em] lg:tracking-[0.2em] text-white/90 drop-shadow-md mb-4 flex items-end">
            {mainTitle}
            <span className="animate-pulse text-2xl lg:text-3xl ml-1">...</span>
          </h1>
          {/* ✨ 동적으로 변하는 설명 문구 */}
          <p className="text-xs lg:text-sm text-gray-300 tracking-wider lg:tracking-widest font-light leading-relaxed border-l-2 border-white/20 pl-4 py-1">
            {description}
          </p>
          <p className="mt-6 lg:mt-8 text-[10px] lg:text-xs text-gray-400/80 tracking-[0.25em] lg:tracking-[0.3em] uppercase animate-pulse">
            {title} / Initializing...
          </p>
        </div>

        <div className="absolute bottom-[26%] lg:bottom-[35%] left-0 w-full px-10 lg:px-[20%] flex flex-col items-center">
          <div className="w-3/4 max-w-[320px] lg:max-w-none lg:w-1/2 h-1 bg-black/40 relative overflow-hidden shadow-inner backdrop-blur-sm border-b border-white/5 rounded-full">
            <div 
              className="absolute top-0 left-0 h-full bg-gradient-to-r from-gray-500 via-white to-gray-200 shadow-[0_0_12px_rgba(255,255,255,0.8)] rounded-full"
              style={{ 
                width: `${progress}%`, 
                transition: 'width 2.0s cubic-bezier(0.25, 1, 0.5, 1)' 
              }}
            ></div>
          </div>
        </div>
        
      </div>
    </div>
  );
};
