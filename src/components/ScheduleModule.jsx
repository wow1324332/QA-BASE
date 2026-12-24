import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { 
  Plus, X, CalendarDays, Filter, LayoutDashboard, 
  Calendar, List, Kanban, Grid, ChevronLeft, ChevronRight, 
  User, LogOut, Power, ChevronDown, MonitorSmartphone, Share2, PanelLeft, Check,
  Settings2, EyeOff, Eye, Edit3, Trash2
} from 'lucide-react';
import { initializeApp, getApps, getApp } from "firebase/app";
import { getFirestore, collection, onSnapshot, doc, writeBatch, updateDoc, addDoc, deleteDoc, getDoc, setDoc } from "firebase/firestore";
import { SidebarFavorites } from './SidebarFavorites';

const HIDE_SCROLLBAR_CLS = "no-scrollbar [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden";

// Firebase 초기화
const firebaseConfig = {
  apiKey: "AIzaSyBIsBcW0eBceMAJdhGsKmdNew7vvMPbwB4",
  authDomain: "qa-base-prd.firebaseapp.com",
  projectId: "qa-base-prd",
  storageBucket: "qa-base-prd.firebasestorage.app",
  messagingSenderId: "138324755275",
  appId: "1:138324755275:web:ead26c4202fad8c0885ece"
};
const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
const db = getFirestore(app);

// 상수 정의
const PROJECT_COLORS = ['bg-blue-500', 'bg-red-500', 'bg-green-500', 'bg-yellow-500', 'bg-purple-500', 'bg-pink-500', 'bg-indigo-500', 'bg-teal-500', 'bg-cyan-500', 'bg-orange-500', 'bg-gray-800'];
const HOLIDAYS = [
  '2024-01-01', '2024-02-09', '2024-02-10', '2024-02-11', '2024-02-12', '2024-03-01', '2024-05-05', '2024-05-15', '2024-06-06', '2024-08-15', '2024-09-16', '2024-09-17', '2024-09-18', '2024-10-03', '2024-10-09', '2024-12-25',
  '2025-01-01', '2025-01-28', '2025-01-29', '2025-01-30', '2025-03-01', '2025-05-05', '2025-05-06', '2025-06-06', '2025-08-15', '2025-10-03', '2025-10-05', '2025-10-06', '2025-10-07', '2025-10-08', '2025-10-09', '2025-12-25',
  '2026-01-01', '2026-02-16', '2026-02-17', '2026-02-18', '2026-03-01', '2026-05-05', '2026-05-24', '2026-06-06', '2026-08-15', '2026-09-24', '2026-09-25', '2026-09-26', '2026-10-03', '2026-10-09', '2026-12-25'
];
const INITIAL_SCHEDULES = [
  { id: 'sch_1', name: 'v1.0 앱 리뉴얼 QA', startDate: '2026-05-10', endDate: '2026-05-20', assignees: ['홍진의', '김철수'], department: 'QA 1팀', status: '진행중', color: 'bg-blue-500', progressStage: '검증 중', description: '앱 전체 리뉴얼에 따른 통합 테스트 진행' },
  { id: 'sch_2', name: '결제 모듈 업데이트', startDate: '2026-05-15', endDate: '2026-05-25', assignees: ['이영희'], department: 'QA 2팀', status: '예정', color: 'bg-green-500', progressStage: '대기 중', description: '신규 PG사 연동 테스트' }
];

// 공통 컴포넌트
const AppLogo = ({ className }) => {
  const [imgError, setImgError] = useState(false);
  if (imgError) return <MonitorSmartphone className={`text-gray-800 ${className}`} strokeWidth={1.5} />;
  return <img src="/icon-192x192.png" alt="QA Base" className={`object-contain ${className}`} onError={() => setImgError(true)} />;
};

const CustomSelect = ({ value, onChange, options, className, disabled, placeholder = '선택' }) => {
  const [isOpen, setIsOpen] = useState(false);
  const foundOpt = options.find(o => o.value === value);
  const selectedLabel = foundOpt ? foundOpt.label : (value ? value : placeholder);
  const isPlaceholder = !foundOpt && !value;

  return (
    <div className={`relative ${className} p-0 ${disabled ? 'cursor-not-allowed opacity-60 bg-slate-100' : 'cursor-pointer hover:border-slate-300'}`} tabIndex={disabled ? -1 : 0} onBlur={(e) => { if(!e.currentTarget.contains(e.relatedTarget)) setIsOpen(false); }}>
      <div className="flex justify-between items-center w-full h-full px-3 py-1.5" onClick={() => !disabled && setIsOpen(!isOpen)}>
        <span className={`truncate ${disabled ? 'text-slate-400' : (isPlaceholder ? 'text-slate-400 font-medium' : 'text-slate-700')}`}>{selectedLabel}</span>
        <ChevronDown className={`w-3.5 h-3.5 ml-2 shrink-0 text-slate-400 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
      </div>
      {isOpen && !disabled && (
        <div className={`absolute top-full left-0 mt-1.5 min-w-full w-max max-w-[240px] bg-white/95 backdrop-blur-2xl border border-slate-200/90 rounded-xl shadow-[0_14px_32px_rgba(15,23,42,0.14)] z-[80] py-1 max-h-52 overflow-y-auto animate-fast-fade ${HIDE_SCROLLBAR_CLS}`}>
          {options.length === 0 ? (
            <div className="px-3 py-2.5 text-xs text-slate-400">등록된 항목이 없습니다</div>
          ) : (
            options.map(opt => (
              <div key={opt.value} className={`px-3 py-2 text-xs hover:bg-slate-100/90 transition-colors truncate ${value === opt.value ? 'bg-slate-900/[0.06] text-slate-900 font-bold' : 'text-slate-700 font-medium'}`} onClick={() => { onChange(opt.value); setIsOpen(false); }}>
                {opt.label}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};

// 스케줄 컴포넌트(담당자 / 유관부서) 통합 관리 모달
const ScheduleComponentManagerModal = ({
  isOpen,
  onClose,
  assignees,
  departments,
  schedules,
  onAddPreset,
  onRenamePreset,
  onDeletePreset,
  isViewer
}) => {
  const [activeTab, setActiveTab] = useState('assignees'); // 'assignees' | 'departments'
  const [newItemText, setNewItemText] = useState('');
  const [editingItem, setEditingItem] = useState(null); // 원본 이름
  const [editingValue, setEditingValue] = useState('');

  useEffect(() => {
    if (isOpen) {
      setNewItemText('');
      setEditingItem(null);
      setEditingValue('');
    }
  }, [isOpen, activeTab]);

  if (!isOpen) return null;

  const isAssigneeTab = activeTab === 'assignees';
  const currentList = isAssigneeTab ? assignees : departments;

  const getUsageCount = (itemName) => {
    if (isAssigneeTab) {
      return schedules.filter(s => {
        const arr = s.assignees ? s.assignees : (s.assignee ? [s.assignee] : []);
        return arr.includes(itemName);
      }).length;
    }
    return schedules.filter(s => s.department === itemName).length;
  };

  const handleAdd = (e) => {
    e.preventDefault();
    const trimmed = newItemText.trim();
    if (!trimmed) return;
    if (currentList.includes(trimmed)) {
      setNewItemText('');
      return;
    }
    onAddPreset(activeTab, trimmed);
    setNewItemText('');
  };

  const handleSaveRename = (oldName) => {
    const trimmed = editingValue.trim();
    if (!trimmed) {
      setEditingItem(null);
      return;
    }
    if (trimmed !== oldName) {
      onRenamePreset(activeTab, oldName, trimmed);
    }
    setEditingItem(null);
    setEditingValue('');
  };

  return (
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[90] flex items-center justify-center p-4 animate-fast-fade">
      <div className="bg-white/95 backdrop-blur-2xl rounded-2xl shadow-[0_24px_60px_rgba(15,23,42,0.24)] p-5 md:p-6 w-full max-w-[440px] border border-white/90 relative max-h-[88dvh] flex flex-col">
        <button onClick={onClose} className="absolute top-4 right-4 text-slate-400 hover:text-slate-700 transition-colors">
          <X className="w-5 h-5" />
        </button>

        <div className="mb-4 shrink-0">
          <div className="flex items-center space-x-2 mb-1">
            <span className="text-[10px] font-extrabold bg-slate-900 text-white px-2 py-0.5 rounded-full tracking-wider uppercase">PRESETS</span>
            <h3 className="text-base font-extrabold text-slate-900 tracking-tight">스케줄 항목 관리</h3>
          </div>
          <p className="text-xs text-slate-500 font-medium">프로젝트 등록 및 필터에 사용할 담당자와 유관부서를 정돈합니다.</p>
        </div>

        {/* 탭 스위치 */}
        <div className="grid grid-cols-2 gap-1.5 bg-slate-100/90 p-1 rounded-xl border border-slate-200/80 mb-4 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('assignees')}
            className={`py-2 rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-1.5 ${
              isAssigneeTab ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>담당자</span>
            <span className={`text-[10px] px-1.5 py-0.2 rounded-full tabular-nums ${isAssigneeTab ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-600'}`}>
              {assignees.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('departments')}
            className={`py-2 rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-1.5 ${
              !isAssigneeTab ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>유관부서</span>
            <span className={`text-[10px] px-1.5 py-0.2 rounded-full tabular-nums ${!isAssigneeTab ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-600'}`}>
              {departments.length}
            </span>
          </button>
        </div>

        {/* 신규 추가 입력 바 */}
        {!isViewer && (
          <form onSubmit={handleAdd} className="flex gap-2 mb-3.5 shrink-0">
            <input
              type="text"
              value={newItemText}
              onChange={(e) => setNewItemText(e.target.value)}
              placeholder={isAssigneeTab ? '새 담당자 이름 입력...' : '새 유관부서명 입력 (예: QA 1팀)...'}
              className="flex-1 bg-slate-50/90 border border-slate-200/90 text-xs font-medium text-slate-800 rounded-xl px-3.5 py-2.5 outline-none focus:bg-white focus:border-slate-400 shadow-inner transition-colors"
            />
            <button
              type="submit"
              disabled={!newItemText.trim()}
              className="bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-bold px-3.5 py-2.5 rounded-xl transition-colors shadow-xs flex items-center shrink-0"
            >
              <Plus className="w-3.5 h-3.5 mr-1" /> 추가
            </button>
          </form>
        )}

        {/* 등록된 항목 리스트 */}
        <div className={`flex-1 overflow-y-auto space-y-1.5 pr-0.5 min-h-[180px] max-h-[320px] ${HIDE_SCROLLBAR_CLS}`}>
          {currentList.length === 0 ? (
            <div className="py-12 text-center bg-slate-50/70 rounded-xl border border-dashed border-slate-200 text-xs text-slate-400 font-medium">
              등록된 {isAssigneeTab ? '담당자가' : '유관부서가'} 없습니다.
            </div>
          ) : (
            currentList.map((item) => {
              const usedCount = getUsageCount(item);
              const isEditingThis = editingItem === item;

              return (
                <div
                  key={item}
                  className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50/80 hover:bg-white border border-slate-200/80 transition-colors group"
                >
                  {isEditingThis ? (
                    <div className="flex items-center gap-1.5 flex-1 min-w-0">
                      <input
                        autoFocus
                        type="text"
                        value={editingValue}
                        onChange={(e) => setEditingValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') { e.preventDefault(); handleSaveRename(item); }
                          if (e.key === 'Escape') setEditingItem(null);
                        }}
                        className="flex-1 bg-white border border-slate-400 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-900 outline-none min-w-0"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveRename(item)}
                        className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold hover:bg-slate-800 shrink-0"
                      >
                        저장
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingItem(null)}
                        className="px-2 py-1 rounded-lg bg-slate-200/70 text-slate-600 text-[11px] font-bold hover:bg-slate-200 shrink-0"
                      >
                        취소
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-400 shrink-0" />
                        <span className="text-xs font-bold text-slate-800 truncate">{item}</span>
                        {usedCount > 0 && (
                          <span className="text-[10px] font-semibold text-slate-500 bg-white px-2 py-0.5 rounded-full border border-slate-200/80 tabular-nums shrink-0">
                            일정 {usedCount}건
                          </span>
                        )}
                      </div>

                      {!isViewer && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => { setEditingItem(item); setEditingValue(item); }}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                            title="이름 변경 (연결된 일정에도 자동 반영)"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeletePreset(activeTab, item)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                            title="신규 선택 목록에서 제외 (기존·완료된 일정의 기록은 그대로 보존됩니다)"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="pt-3.5 mt-4 border-t border-slate-100 flex items-center justify-between gap-2 shrink-0">
          <div className="text-[10.5px] text-slate-400 font-medium leading-snug">
            <div>· 이름 수정 시 기존 일정에도 자동 반영됩니다.</div>
            <div>· 삭제해도 과거·완료 일정의 담당 기록은 보존됩니다.</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-900 text-white text-xs font-bold rounded-xl hover:bg-slate-800 transition-colors shadow-xs shrink-0"
          >
            닫기
          </button>
        </div>
      </div>
    </div>
  );
};

// ▼▼▼▼▼ [수정된 부분] CustomDatePicker 컴포넌트 전체 변경 ▼▼▼▼▼
// Helper function to format Date object to YYYY-MM-DD
const formatDateToString = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const CustomDatePicker = ({ value, onChange, disabled, alignRight }) => {
  const [isOpen, setIsOpen] = useState(false);
  // displayDate determines which month is shown in the calendar view
  const [displayDate, setDisplayDate] = useState(value ? new Date(value) : new Date());
  const pickerRef = useRef(null);

  useEffect(() => {
    // value가 변경되면 displayDate도 맞춰줍니다 (모달이 다시 열릴 때 등)
    if (value) setDisplayDate(new Date(value));
  }, [value]);

  useEffect(() => {
    // 외부 클릭 시 닫기 로직
    const handleClickOutside = (e) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target)) setIsOpen(false);
    };
    if (isOpen) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const year = displayDate.getFullYear();
  const month = displayDate.getMonth();

  const handlePrevMonth = (e) => {
    e.stopPropagation();
    setDisplayDate(new Date(year, month - 1, 1));
  };

  const handleNextMonth = (e) => {
    e.stopPropagation();
    setDisplayDate(new Date(year, month + 1, 1));
  };

  const handleSelectDate = (dateStr) => {
    if (disabled) return;
    onChange(dateStr);
    setIsOpen(false);
  };

  // 캘린더 그리드 생성 로직 (ScheduleCalendar 로직의 축소판)
  const generateDaysArray = () => {
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstDayOfWeek = new Date(year, month, 1).getDay(); // 0 (Sun) to 6 (Sat)
    const days = [];
    
    // Prefix empty slots for days from previous month
    for (let i = 0; i < firstDayOfWeek; i++) {
      days.push(null);
    }
    
    // Current month days
    for (let i = 1; i <= daysInMonth; i++) {
      const date = new Date(year, month, i);
      const dateStr = formatDateToString(date);
      const isSun = date.getDay() === 0;
      const isSat = date.getDay() === 6;
      days.push({
        day: i,
        dateStr,
        isToday: dateStr === formatDateToString(new Date()),
        isSelected: dateStr === value,
        isHoliday: HOLIDAYS.includes(dateStr),
        isSun,
        isSat
      });
    }
    return days;
  };

  // Input area display text format (MM/DD/YYYY or similar minimal style)
const displayText = value ? value : '날짜 선택';

  const daysArray = generateDaysArray();

return (
    <div ref={pickerRef} className="relative w-full">
      {/* Trigger Area */}
      <div 
        className={`w-full bg-slate-50/90 border border-slate-200/90 text-xs rounded-xl px-3 py-2 min-h-[38px] outline-none focus:border-slate-400 shadow-inner flex items-center justify-between transition-colors ${disabled ? 'cursor-not-allowed opacity-60 bg-slate-100' : 'cursor-pointer hover:border-slate-300 hover:bg-white'}`}
        onClick={() => !disabled && setIsOpen(!isOpen)}
      >
        <span className={`${value ? 'text-slate-800 font-mono text-xs' : 'text-slate-400 text-xs'} font-semibold`}>{displayText}</span>
        <CalendarDays className="w-4 h-4 text-slate-400 shrink-0 ml-2" strokeWidth={1.6} />
      </div>

      {/* Custom Calendar Popover */}
      {isOpen && !disabled && (
        <div className={`absolute top-full mt-2 w-[280px] bg-white/95 backdrop-blur-2xl rounded-2xl shadow-[0_18px_45px_rgba(15,23,42,0.16)] border border-slate-200/90 p-4 z-[100] animate-fast-fade ${alignRight ? 'right-0' : 'left-0'}`}>
          <div className="flex items-center justify-between mb-3 px-1">
            <span className="text-xs font-extrabold text-slate-900 tracking-tight">{year}년 {month + 1}월</span>
            <div className="flex space-x-0.5">
              <button type="button" onClick={handlePrevMonth} className="p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-800 rounded-lg transition-colors"><ChevronLeft className="w-4 h-4"/></button>
              <button type="button" onClick={handleNextMonth} className="p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-800 rounded-lg transition-colors"><ChevronRight className="w-4 h-4"/></button>
            </div>
          </div>

          <div className="grid grid-cols-7 mb-1 gap-px text-center">
            {['일', '월', '화', '수', '목', '금', '토'].map((d, i) => (
              <span key={i} className={`text-[10px] font-extrabold uppercase tracking-widest ${i === 0 ? 'text-rose-400' : i === 6 ? 'text-sky-500' : 'text-slate-400'}`}>{d}</span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-px text-center">
            {daysArray.map((dayObj, i) => {
              if (!dayObj) return <div key={`empty-${i}`} className="h-8"></div>;

              const { day, dateStr, isToday, isSelected, isHoliday, isSun, isSat } = dayObj;
              const isRedDay = isSun ? true : isHoliday;
              
              let baseClass = "text-xs h-8 flex items-center justify-center cursor-pointer rounded-lg transition-colors font-semibold relative tabular-nums";
              let textClass = "text-slate-700 hover:bg-slate-100";

              if (isSelected) {
                baseClass += " bg-slate-900 text-white shadow-sm font-bold";
                textClass = "";
              } else if (isToday) {
                baseClass += " bg-slate-100 text-slate-900 font-extrabold";
              } else if (isRedDay) {
                textClass = "text-rose-500 hover:bg-rose-50";
              } else if (isSat) {
                textClass = "text-sky-600 hover:bg-sky-50";
              }

              return (
                <div 
                  key={dateStr} 
                  className={`${baseClass} ${textClass}`}
                  onClick={(e) => { e.stopPropagation(); handleSelectDate(dateStr); }}
                >
                  {day}
                  {isToday && !isSelected && <div className="absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-slate-900"></div>}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
// ▲▲▲▲▲ [수정 완료] ▲▲▲▲▲

// 메인 모듈 로직
// 메인 모듈 로직
const ProjectModal = ({
  isOpen,
  onClose,
  formData,
  setFormData,
  onSubmit,
  isViewer,
  isEdit,
  onDelete,
  allAssigneesList,
  allDepartmentsList,
  onOpenPresetManager
}) => {
  const [isAssigneeOpen, setIsAssigneeOpen] = useState(false);
  const [copiedModalLink, setCopiedModalLink] = useState(false);
  const [validationMsg, setValidationMsg] = useState('');
  const assigneeRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => { if (assigneeRef.current && !assigneeRef.current.contains(e.target)) setIsAssigneeOpen(false); };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (isOpen) setValidationMsg('');
  }, [isOpen]);

  if (!isOpen) return null;

  const currentAssignees = formData.assignees ? formData.assignees : (formData.assignee ? [formData.assignee] : []);
  const stageDisplay = formData.progressStage ? formData.progressStage : '없음';

  // 기존 일정에 프리셋에서 삭제된 과거 담당자/부서가 남아있을 경우에도 깨지지 않도록 옵션에 병합
  const mergedAssignees = Array.from(new Set([...allAssigneesList, ...currentAssignees])).filter(Boolean);
  const mergedDepartments = Array.from(new Set([...allDepartmentsList, ...(formData.department ? [formData.department] : [])])).filter(Boolean);
  const departmentOptions = mergedDepartments.map(d => ({ value: d, label: d }));

  const toggleAssignee = (name) => {
    let newAssignees;
    if (currentAssignees.includes(name)) {
      newAssignees = currentAssignees.filter(n => n !== name);
    } else {
      if (currentAssignees.length < 3) newAssignees = [...currentAssignees, name];
      else newAssignees = currentAssignees;
    }
    setValidationMsg('');
    setFormData({ ...formData, assignees: newAssignees });
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    if (isViewer) return;
    if (currentAssignees.length === 0) {
      setValidationMsg('담당자를 최소 1명 선택해 주세요.');
      return;
    }
    if (!formData.department) {
      setValidationMsg('유관부서를 선택해 주세요.');
      return;
    }
    if (!formData.startDate ? true : !formData.endDate) {
      setValidationMsg('시작일과 종료일을 모두 선택해 주세요.');
      return;
    }
    onSubmit(formData);
  };

  return (
    <div className="fixed inset-0 bg-slate-900/35 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fast-fade">
      <div className="bg-white/95 backdrop-blur-2xl rounded-2xl shadow-[0_24px_60px_rgba(15,23,42,0.22)] p-5 md:p-6 w-full max-w-[460px] border border-white/90 relative max-h-[90dvh] flex flex-col">
        {/* 상단 헤더: 좌측 타이틀 / 우측 액션 버튼(항목 관리 · 공유) 수평 칼정렬 */}
        <div className="flex items-center justify-between gap-2 mb-4 shrink-0">
          <h3 className="text-base font-extrabold text-slate-900 flex items-center tracking-tight min-w-0">
            <CalendarDays className="w-4 h-4 mr-2 text-slate-600 shrink-0"/> 
            <span className="truncate">{isEdit ? '프로젝트 상세 정보' : '새 프로젝트 등록'}</span>
          </h3>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isViewer && onOpenPresetManager && (
              <button
                type="button"
                onClick={onOpenPresetManager}
                className="h-7 px-2.5 rounded-lg border border-slate-200/80 bg-slate-50 hover:bg-slate-100 text-slate-600 hover:text-slate-900 text-[11px] font-bold flex items-center gap-1 transition-colors"
                title="담당자 및 유관부서 항목 편집"
              >
                <Settings2 className="w-3.5 h-3.5 text-slate-500" />
                <span>항목 관리</span>
              </button>
            )}

            {formData.id && (
              <button 
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const shareUrl = `${window.location.origin}?scheduleId=${formData.id}`;
                  navigator.clipboard.writeText(shareUrl).then(() => {
                    setCopiedModalLink(true);
                    setTimeout(() => setCopiedModalLink(false), 2000);
                  });
                }} 
                className={`h-7 px-2.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 transition-colors ${
                  copiedModalLink
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-slate-50 text-slate-600 hover:text-slate-900 hover:bg-slate-100 border-slate-200/80'
                }`}
                title="게스트 열람 가능한 일정 링크 복사"
              >
                {copiedModalLink ? <Check className="w-3.5 h-3.5 text-emerald-600"/> : <Share2 className="w-3.5 h-3.5 text-slate-500"/>}
                <span>{copiedModalLink ? '복사됨' : '공유'}</span>
              </button>
            )}
          </div>
        </div>

        <div className={`overflow-y-auto md:overflow-visible flex-1 pb-2 pr-0.5 ${HIDE_SCROLLBAR_CLS}`}>
          <form id="projectForm" onSubmit={handleFormSubmit} className="space-y-4 relative">
            <div><label className="text-xs font-semibold text-slate-500 mb-1 block">프로젝트명</label><input required disabled={isViewer} value={formData.name} onChange={e=>setFormData({...formData, name: e.target.value})} className="w-full bg-slate-50/90 border border-slate-200/90 text-sm rounded-xl px-3 py-2 outline-none focus:bg-white focus:border-slate-400 shadow-inner transition-colors disabled:bg-slate-100 disabled:text-slate-500" /></div>
            <div className="grid grid-cols-2 gap-3.5 relative z-50">
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-1 block">시작일</label>
                <CustomDatePicker disabled={isViewer} value={formData.startDate} onChange={val=>{ setValidationMsg(''); setFormData({...formData, startDate: val}); }} />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-1 block">종료일</label>
                <CustomDatePicker alignRight disabled={isViewer} value={formData.endDate} onChange={val=>{ setValidationMsg(''); setFormData({...formData, endDate: val}); }} />
              </div>
            </div>
            
            <div className="grid grid-cols-2 gap-3.5 relative z-40">
              {/* 담당자 다중 선택 드롭다운 (스크롤바 제거 + 프리셋 연동) */}
              <div ref={assigneeRef} className="relative">
                <label className="text-xs font-semibold text-slate-500 mb-1 block">담당자</label>
                <div 
                  className={`w-full bg-slate-50/90 border border-slate-200/90 text-sm rounded-xl px-3 py-2 shadow-inner flex items-center justify-between transition-colors min-h-[38px] ${isViewer ? 'bg-slate-100 text-slate-500' : 'cursor-pointer hover:border-slate-300 hover:bg-white'}`}
                  onClick={() => !isViewer && setIsAssigneeOpen(!isAssigneeOpen)}
                >
                  <div className="flex gap-1 overflow-hidden">
                    {currentAssignees.length > 0 ? currentAssignees.map(a => (
                      <span key={a} className="bg-slate-800 text-white px-2 py-0.5 rounded-md text-[11px] font-semibold truncate max-w-[65px]">{a}</span>
                    )) : <span className="text-slate-400 text-xs font-medium">선택 (최대 3명)</span>}
                  </div>
                  {!isViewer && <ChevronDown className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-200 ${isAssigneeOpen ? 'rotate-180' : ''}`}/>}
                </div>
                {isAssigneeOpen && !isViewer && (
                  <div className="absolute z-[70] w-full mt-1.5 bg-white/95 backdrop-blur-2xl border border-slate-200/90 rounded-xl shadow-[0_14px_36px_rgba(15,23,42,0.14)] py-1.5 flex flex-col animate-fast-fade">
                    <div className={`max-h-44 overflow-y-auto ${HIDE_SCROLLBAR_CLS}`}>
                      {mergedAssignees.length > 0 ? mergedAssignees.map(a => {
                        const isRetiredOrRemoved = !allAssigneesList.includes(a);
                        return (
                          <div
                            key={a}
                            className="px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100/80 cursor-pointer flex items-center justify-between gap-1.5"
                            onClick={() => toggleAssignee(a)}
                          >
                            <div className="flex items-center min-w-0">
                              <input type="checkbox" checked={currentAssignees.includes(a)} readOnly className="mr-2 rounded border-slate-300 text-slate-900 focus:ring-slate-900 shrink-0" />
                              <span className={`truncate ${isRetiredOrRemoved ? 'text-slate-400' : ''}`}>{a}</span>
                            </div>
                            {isRetiredOrRemoved && (
                              <span className="text-[9.5px] font-bold text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200/80 shrink-0">
                                제외됨
                              </span>
                            )}
                          </div>
                        );
                      }) : <div className="px-3.5 py-2.5 text-xs text-slate-400">등록된 담당자가 없습니다.</div>}
                    </div>
                    {onOpenPresetManager && (
                      <button
                        type="button"
                        onClick={() => { setIsAssigneeOpen(false); onOpenPresetManager(); }}
                        className="border-t border-slate-100 mt-1 pt-2 pb-1 px-3.5 text-[11px] font-bold text-slate-500 hover:text-slate-900 flex items-center justify-between transition-colors"
                      >
                        <span>담당자 목록 편집</span>
                        <Settings2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* 유관부서 드롭다운 셀렉터 */}
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-1 block">유관부서</label>
                {isViewer ? (
                  <div className="w-full bg-slate-100 border border-slate-200 text-sm rounded-xl px-3 py-2 text-slate-500 truncate min-h-[38px]" title={formData.department}>{formData.department}</div>
                ) : (
                  <CustomSelect
                    value={formData.department}
                    placeholder="부서 선택"
                    onChange={val => { setValidationMsg(''); setFormData({ ...formData, department: val }); }}
                    options={departmentOptions}
                    className="w-full bg-slate-50/90 border border-slate-200/90 text-xs font-semibold rounded-xl shadow-inner min-h-[38px] flex items-center"
                  />
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3.5 relative z-30">
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-1 block">상태</label>
                {isViewer ? (
                  <div className="w-full bg-slate-100 border border-slate-200 text-xs font-semibold rounded-xl px-3 py-2 text-slate-500 truncate min-h-[38px] flex items-center" title={formData.status}>{formData.status}</div>
                ) : (
                  <CustomSelect 
                    value={formData.status} onChange={val=>setFormData({...formData, status: val})} 
                    options={[{value:'예정', label:'예정'}, {value:'진행중', label:'진행중'}, {value:'HOLD', label:'HOLD'}, {value:'완료', label:'완료'}]}
                    className="w-full bg-slate-50/90 border border-slate-200/90 text-xs font-semibold rounded-xl shadow-inner min-h-[38px] flex items-center"
                  />
                )}
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-1 block">진행 단계</label>
                {isViewer ? (
                  <div className="w-full bg-slate-100 border border-slate-200 text-xs font-semibold rounded-xl px-3 py-2 text-slate-500 truncate min-h-[38px] flex items-center" title={stageDisplay}>{stageDisplay}</div>
                ) : (
                  <CustomSelect 
                    value={stageDisplay} onChange={val=>setFormData({...formData, progressStage: val})} 
                    options={[{value:'없음', label:'없음'}, {value:'분석 중', label:'분석 중'}, {value:'설계 중', label:'설계 중'}, {value:'대기 중', label:'대기 중'}, {value:'검증 중', label:'검증 중'}, {value:'완료 됨', label:'완료 됨'}]}
                    className="w-full bg-slate-50/90 border border-slate-200/90 text-xs font-semibold rounded-xl shadow-inner min-h-[38px] flex items-center"
                  />
                )}
              </div>
            </div>
            
            {!isViewer && (
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-2 block">프로젝트 라벨 색상</label>
                <div className="flex flex-wrap gap-2">
                  {PROJECT_COLORS.map(c => (
                    <button 
                      key={c} type="button" 
                      onClick={() => setFormData({...formData, color: c})} 
                      className={`w-6 h-6 rounded-full transition-all ${c} ${formData.color === c ? 'ring-2 ring-offset-2 ring-slate-900 scale-110 shadow-md' : 'hover:scale-110 shadow-xs opacity-80 hover:opacity-100'}`} 
                    />
                  ))}
                </div>
              </div>
            )}

            <div><label className="text-xs font-semibold text-slate-500 mb-1 block">프로젝트 설명</label><textarea required disabled={isViewer} value={formData.description} onChange={e=>setFormData({...formData, description: e.target.value})} rows={3} className="w-full bg-slate-50/90 border border-slate-200/90 text-xs font-medium leading-relaxed rounded-xl px-3 py-2.5 outline-none focus:bg-white focus:border-slate-400 shadow-inner transition-colors resize-none disabled:bg-slate-100 disabled:text-slate-500" /></div>

            {validationMsg && (
              <div className="text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200/80 px-3 py-2 rounded-xl">
                {validationMsg}
              </div>
            )}
          </form>
        </div>
        {isViewer ? (
          <div className="flex pt-4 border-t border-slate-100 shrink-0 mt-2">
            <button type="button" onClick={onClose} className="w-full bg-slate-900 text-white text-xs font-bold py-2.5 rounded-xl shadow-sm hover:bg-slate-800 transition-colors">닫기</button>
          </div>
        ) : (
          <div className="flex space-x-2 pt-4 border-t border-slate-100 shrink-0 mt-2">
            <button type="button" onClick={onClose} className="flex-1 bg-slate-100 text-slate-600 text-xs font-bold py-2.5 rounded-xl border border-slate-200/80 hover:bg-slate-200/70 transition-colors">취소</button>
            {isEdit && (
              <button type="button" onClick={() => onDelete(formData.id)} className="flex-1 bg-red-50/80 text-red-600 text-xs font-bold py-2.5 rounded-xl border border-red-200/60 hover:bg-red-100/80 transition-colors">삭제</button>
            )}
            <button type="submit" form="projectForm" className="flex-1 bg-slate-900 text-white text-xs font-bold py-2.5 rounded-xl shadow-md hover:bg-slate-800 transition-colors">저장</button>
          </div>
        )}
      </div>
    </div>
  );
};

  const ScheduleCalendar = ({ schedules, presetAssignees = [], hideCompleted, onToggleHideCompleted, onShowDetails, user, onUpdateEndDate, onUpdateStartDate, onCellClick, onListScroll }) => {
  const [currentDate, setCurrentDate] = useState(new Date(new Date().getFullYear(), new Date().getMonth(), 1)); 
  const [showWeekend, setShowWeekend] = useState(true);
  
  const [assigneeFilter, setAssigneeFilter] = useState('All');
  const [tooltipInfo, setTooltipInfo] = useState({ visible: false, x: 0, y: 0, text: '', assignee: '' });
  const [isDragging, setIsDragging] = useState(false);
  const calendarRef = useRef(null);

  const scheduleAssignees = schedules.flatMap(s => (s.assignees ? s.assignees : (s.assignee ? [s.assignee] : [])));
  const uniqueAssignees = Array.from(new Set([...presetAssignees, ...scheduleAssignees])).filter(Boolean);
  const assigneeOptions = [{ value: 'All', label: '담당자 전체' }, ...uniqueAssignees.map(a => ({ value: a, label: a }))];

  const visibleBaseSchedules = hideCompleted ? schedules.filter(s => s.status !== '완료') : schedules;
  const filteredSchedules = assigneeFilter === 'All' ? visibleBaseSchedules : visibleBaseSchedules.filter(s => {
    const assignees = s.assignees ? s.assignees : (s.assignee ? [s.assignee] : []);
    return assignees.includes(assigneeFilter);
  });

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const handlePrev = () => setCurrentDate(new Date(year, month - 1, 1));
  const handleNext = () => setCurrentDate(new Date(year, month + 1, 1));

  const getDaysArray = (y, m) => {
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const firstDay = new Date(y, m, 1).getDay();
    let days = [];
    
    // Prev month filling
    const prevMonthDays = new Date(y, m, 0).getDate();
    for (let i = firstDay - 1; i >= 0; i--) {
      days.push({ date: new Date(y, m - 1, prevMonthDays - i), isCurrentMonth: false });
    }
    
    // Current month
    for (let i = 1; i <= daysInMonth; i++) {
      days.push({ date: new Date(y, m, i), isCurrentMonth: true });
    }
    
    // Next month filling to complete the grid (usually 42 cells total for 6 rows)
    const totalCellsNeeded = Math.ceil(days.length / 7) * 7;
    let nextMonthDay = 1;
    while (days.length < totalCellsNeeded) {
      days.push({ date: new Date(y, m + 1, nextMonthDay++), isCurrentMonth: false });
    }
    
    return days.map(day => {
      const d = day.date;
      const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return { ...day, dateStr };
    });
  };

  const renderMonthGrid = (y, m) => {
    const daysArray = getDaysArray(y, m);
    const dayNames = ['일', '월', '화', '수', '목', '금', '토'];
    const filteredDayNames = showWeekend ? dayNames : dayNames.slice(1, 6);

    const rows = [];
    let currentRow = [];
    daysArray.forEach(day => {
      const isWeekend = day.date.getDay() === 0 || day.date.getDay() === 6;
      if (!showWeekend && isWeekend) return;
      
      currentRow.push(day);
      if (currentRow.length === (showWeekend ? 7 : 5)) {
        rows.push(currentRow);
        currentRow = [];
      }
    });
    if (currentRow.length > 0) rows.push(currentRow);

    return (
      <div 
        className="flex-1 rounded-2xl border border-slate-200/90 bg-slate-200/75 flex flex-col relative z-0 shadow-inner" 
        style={{ overflow: 'hidden', isolation: 'isolate', maskImage: 'radial-gradient(white, black)', WebkitMaskImage: '-webkit-radial-gradient(white, black)' }}
      >
        <div className={`grid ${showWeekend ? 'grid-cols-7' : 'grid-cols-5'} bg-slate-100/95 border-b border-slate-200/90 shrink-0`}>
          {filteredDayNames.map((day, i) => {
            const isSunHeader = showWeekend && i === 0;
            const isSatHeader = showWeekend && i === 6;
            const dayHeaderColor = isSunHeader ? 'text-rose-500' : isSatHeader ? 'text-sky-600' : 'text-slate-600';
            return (
              <div key={i} className={`py-2.5 md:py-3 text-center text-[11px] md:text-xs font-extrabold tracking-widest uppercase ${dayHeaderColor}`}>{day}</div>
            );
          })}
        </div>
        <div onScroll={onListScroll} className="flex-1 overflow-y-auto no-scrollbar flex flex-col gap-[1px] bg-slate-200/75">
          {rows.map((row, rowIdx) => {
            const rowStartDate = row[0].dateStr;
            const rowEndDate = row[row.length - 1].dateStr;
            const rowProjects = filteredSchedules.filter(s => s.startDate <= rowEndDate && s.endDate >= rowStartDate)
              .sort((a, b) => new Date(a.startDate) - new Date(b.startDate) || new Date(b.endDate) - new Date(a.endDate));
            
            const slots = []; 
            const rowScheduleToSlot = {};
            rowProjects.forEach(s => {
              let assignedSlot = 0;
              while (true) {
                if (!slots[assignedSlot]) {
                  slots[assignedSlot] = [s];
                  rowScheduleToSlot[s.id] = assignedSlot;
                  break;
                }
                const overlaps = slots[assignedSlot].some(existing => (s.startDate <= existing.endDate && s.endDate >= existing.startDate));
                if (!overlaps) {
                  slots[assignedSlot].push(s);
                  rowScheduleToSlot[s.id] = assignedSlot;
                  break;
                }
                assignedSlot++;
              }
            });
            const maxRowSlot = slots.length;

            return (
              <div 
                key={rowIdx} 
                className={`grid ${showWeekend ? 'grid-cols-7' : 'grid-cols-5'} auto-rows-[minmax(88px,max-content)] md:auto-rows-[minmax(120px,max-content)] gap-[1px] bg-gray-200 shrink-0`}
              >
                {row.map((dayObj, colIndex) => {
                  const { date, isCurrentMonth, dateStr } = dayObj;
                  const isToday = date.toDateString() === new Date().toDateString();
                  const isHoliday = HOLIDAYS.includes(dateStr);
                  const isSun = date.getDay() === 0;
                  const isSat = date.getDay() === 6;

                  let dateNumColor = 'text-gray-800';
                  if (!isCurrentMonth) dateNumColor = 'text-gray-300';
                  else if (isSun || isHoliday) dateNumColor = 'text-red-500';
                  else if (isSat) dateNumColor = 'text-blue-500';
                  
                  const dayProjects = [];
                  for (let i = 0; i < maxRowSlot; i++) {
                    const proj = rowProjects.find(s => s.startDate <= dateStr && s.endDate >= dateStr && rowScheduleToSlot[s.id] === i);
                    dayProjects.push(proj || null);
                  }

                  const cellBgCls = isToday
                    ? 'bg-sky-50/55'
                    : (!isCurrentMonth ? 'bg-slate-50/85' : 'bg-white');

                  return (
                    <div 
                      key={dateStr} 
                      className={`group flex flex-col ${cellBgCls} h-full relative cursor-pointer transition-colors duration-200`}
                      style={{ zIndex: 50 - colIndex }}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        const resizeProjectId = e.dataTransfer.getData('resizeProjectId');
                        if (resizeProjectId && onUpdateEndDate) {
                          onUpdateEndDate(resizeProjectId, dateStr);
                        }
                        const resizeStartProjectId = e.dataTransfer.getData('resizeStartProjectId');
                        if (resizeStartProjectId && onUpdateStartDate) {
                          onUpdateStartDate(resizeStartProjectId, dateStr);
                        }
                      }}
                    >
                      {/* 오늘(Today) 칸 상단 2px 스튜디오 포커스 바 */}
                      {isToday && (
                        <div className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] bg-slate-900 z-20" />
                      )}

                      {/* 빈공간 클릭 배경 층 */}
                      <div 
                        className="absolute inset-0 z-0 flex flex-col pointer-events-auto"
                        onClick={() => onCellClick && onCellClick(dateStr)}
                      >
                        <div className="absolute inset-0 bg-transparent hover:bg-slate-900/[0.02] transition-colors pointer-events-none"></div>
                      </div>

                      {/* 날짜 숫자 */}
                      <div className="h-6 md:h-8 pt-1 md:pt-1.5 px-1.5 md:px-2 flex items-center justify-between shrink-0 z-10 pointer-events-none">
                        <span className={`text-[10px] md:text-xs font-bold w-5 h-5 md:w-6 md:h-6 flex items-center justify-center rounded-full tabular-nums ${isToday ? 'bg-slate-900 text-white shadow-sm' : dateNumColor}`}>
                          {date.getDate()}
                        </span>
                        {isToday && (
                          <span className="hidden md:inline text-[9px] font-extrabold tracking-wider text-slate-500 uppercase">TODAY</span>
                        )}
                      </div>
                      
                      {/* 프로젝트 밴드 층 */}
                      <div className="flex flex-col space-y-[3px] py-1 pb-2 flex-1 z-20 pointer-events-none overflow-visible">
                        {dayProjects.map((s, sIdx) => {
                          if (!s) return <div key={`empty-${sIdx}`} className="h-[24px] shrink-0 pointer-events-none"></div>;
                          
                          const isActualStart = s.startDate === dateStr;
                          const isRowStart = colIndex === 0;
                          const isStart = isActualStart ? true : isRowStart;

                          if (!isStart) {
                            return <div key={s.id} className="h-[24px] shrink-0 pointer-events-none"></div>;
                          }

                          let segmentDuration = 0;
                          for (let i = colIndex; i < row.length; i++) {
                            if (row[i].dateStr <= s.endDate) segmentDuration++;
                            else break;
                          }

                          const baseColor = s.color ? s.color : 'bg-blue-500';
                          const isHoldStatus = s.status === 'HOLD';
                          let bandBg = baseColor;
                          if (s.status === '완료') bandBg = 'bg-slate-400 opacity-60'; 
                          else if (s.status === '예정') bandBg = `${baseColor} opacity-45`;
                          else if (isHoldStatus) bandBg = `${baseColor} opacity-80`;

                          const isProjectEnd = s.endDate === row[colIndex + segmentDuration - 1].dateStr;
                          const isRowEnd = (colIndex + segmentDuration) === row.length;
                          
                          let deduct = 0;
                          let leftClass = 'left-0';
                          let roundedClasses = '';

                          if (isActualStart ? true : isRowStart) {
                            deduct += 4;
                            leftClass = 'left-1';
                            roundedClasses += 'rounded-l-md ';
                          }
                          
                          if (isProjectEnd ? true : isRowEnd) {
                            deduct += 4;
                            roundedClasses += 'rounded-r-md ';
                          }

                          const widthStyle = `calc(${segmentDuration * 100}% + ${segmentDuration - 1}px - ${deduct}px)`;
                          const holdStripeStyle = isHoldStatus
                            ? { backgroundImage: 'repeating-linear-gradient(135deg, rgba(255,255,255,0.22) 0px, rgba(255,255,255,0.22) 5px, transparent 5px, transparent 10px)' }
                            : {};

                          const assignees = s.assignees ? s.assignees : (s.assignee ? [s.assignee] : []);
                          const mainAssignee = assignees[0];
                          const extraCount = assignees.length - 1;

                          const handleTooltip = (e, projItem) => {
                            if (!calendarRef.current) return;
                            const container = e.currentTarget.querySelector('.project-content-container');
                            const textSpan = e.currentTarget.querySelector('.project-name-text');
                            
                            let isTruncated = false;
                            if (textSpan && textSpan.scrollWidth > textSpan.clientWidth) isTruncated = true;
                            if (container && container.scrollWidth > container.clientWidth) isTruncated = true;

                            const assigneesArr = projItem.assignees ? projItem.assignees : (projItem.assignee ? [projItem.assignee] : []);
                            const assigneesText = assigneesArr.join(', ');

                            if (isTruncated) {
                              setTooltipInfo({ visible: true, x: e.clientX, y: e.clientY, text: projItem.name, assignee: assigneesText });
                            } else {
                              setTooltipInfo(prev => prev.visible ? { visible: false, x: 0, y: 0, text: '', assignee: '' } : prev);
                            }
                          };

                          return (
                            <div key={s.id} className="h-[24px] shrink-0 relative w-full z-20 pointer-events-auto">
                              <div 
                                onClick={(e) => { e.stopPropagation(); onShowDetails(s); }}
                                onMouseEnter={(e) => handleTooltip(e, s)}
                                onMouseMove={(e) => handleTooltip(e, s)}
                                onMouseLeave={() => setTooltipInfo({ visible: false, x: 0, y: 0, text: '', assignee: '' })}
                                className={`group/band absolute top-0 bottom-0 flex items-center cursor-pointer transition-all hover:brightness-105 ${bandBg} text-white shadow-[0_1px_3px_rgba(15,23,42,0.14),inset_0_1px_0_rgba(255,255,255,0.25)] text-[11px] font-bold tracking-wide ${leftClass} ${roundedClasses} ${isDragging ? 'pointer-events-none' : 'pointer-events-auto'}`}
                                style={{ width: widthStyle, ...holdStripeStyle }}
                              >
                                {/* 좌측 시작일 리사이즈 하드웨어 그립 */}
                                {isActualStart && user?.role !== 'viewer' && (
                                  <div 
                                    draggable
                                    onDragStart={(e) => {
                                      e.stopPropagation();
                                      e.dataTransfer.setData('resizeStartProjectId', s.id);
                                      setTimeout(() => setIsDragging(true), 0);
                                    }}
                                    onDragEnd={() => setIsDragging(false)}
                                    className="absolute left-0 top-0 bottom-0 w-3 cursor-ew-resize hover:bg-black/15 z-30 rounded-l-md transition-colors pointer-events-auto flex items-center justify-center"
                                    title="드래그하여 시작일 변경"
                                  >
                                    <span className="w-[2px] h-2.5 rounded-full bg-white/75 opacity-0 group-hover/band:opacity-100 transition-opacity" />
                                  </div>
                                )}

                                <span className="project-content-container w-full flex items-center pr-2 pl-2.5 h-full pointer-events-none min-w-0">
                                  {isHoldStatus && (
                                    <span className="mr-1 px-1 h-[15px] bg-black/30 text-amber-200 rounded inline-flex items-center justify-center text-[8.5px] font-extrabold leading-none pt-[1px] tracking-wider shrink-0 uppercase">
                                      HOLD
                                    </span>
                                  )}
                                  <span className="truncate project-name-text shrink leading-none pt-[0.5px]">{s.name}</span>
                                  {mainAssignee && (
                                    <span className="ml-1.5 px-1.5 h-[16px] bg-black/20 text-white rounded inline-flex items-center justify-center text-[9.5px] font-bold leading-none pt-[1px] tracking-wide shrink-0 border border-white/20">
                                      {mainAssignee}{extraCount > 0 ? ` +${extraCount}` : ''}
                                    </span>
                                  )}
                                  {!isHoldStatus && s.progressStage && s.progressStage !== '없음' && s.progressStage !== '완료 됨' && (
                                    <span className="ml-1.5 text-[9px] font-semibold leading-none pt-[0.5px] text-white/90 whitespace-nowrap tracking-wide shrink-0">
                                      · {s.progressStage}
                                    </span>
                                  )}
                                </span>
                                
                                {/* 우측 종료일 리사이즈 하드웨어 그립 */}
                                {isProjectEnd && user?.role !== 'viewer' && (
                                  <div 
                                    draggable
                                    onDragStart={(e) => {
                                      e.stopPropagation();
                                      e.dataTransfer.setData('resizeProjectId', s.id);
                                      setTimeout(() => setIsDragging(true), 0);
                                    }}
                                    onDragEnd={() => setIsDragging(false)}
                                    className="absolute right-0 top-0 bottom-0 w-3 cursor-ew-resize hover:bg-black/15 z-30 rounded-r-md transition-colors pointer-events-auto flex items-center justify-center"
                                    title="드래그하여 종료일 변경"
                                  >
                                    <span className="w-[2px] h-2.5 rounded-full bg-white/75 opacity-0 group-hover/band:opacity-100 transition-opacity" />
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderTooltip = () => {
    if (!tooltipInfo.visible) return null;
    let x = tooltipInfo.x + 15;
    let y = tooltipInfo.y + 15;
    
    // 브라우저 뷰포트 크기를 벗어나지 않도록 방어 로직
    if (x + 160 > window.innerWidth) x = tooltipInfo.x - 160;
    if (y + 60 > window.innerHeight) y = tooltipInfo.y - 60;
    
    // React Portal을 사용하여 모든 레이아웃 간섭을 피하고 최상위에 툴팁 렌더링
    return createPortal(
      <div 
        className="fixed z-[99999] px-3 py-2 bg-gray-900/95 backdrop-blur-sm text-white rounded-xl shadow-[0_10px_40px_rgba(0,0,0,0.2)] pointer-events-none animate-fast-fade border border-gray-700/50 flex flex-col gap-1 whitespace-nowrap"
        style={{ left: x, top: y }}
      >
        <span className="text-xs font-bold">{tooltipInfo.text}</span>
        {tooltipInfo.assignee && (
          <div className="flex items-center text-[10px] text-gray-300 font-medium">
            <User className="w-3 h-3 mr-1" /> {tooltipInfo.assignee}
          </div>
        )}
      </div>,
      document.body
    );
  };

  return (
    <div ref={calendarRef} className="h-full flex flex-col bg-white/85 backdrop-blur-2xl rounded-2xl md:rounded-3xl shadow-[0_14px_40px_rgba(15,23,42,0.06)] border border-white/90 overflow-hidden animate-fade-in p-3 md:p-5 isolate relative">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2.5 mb-3 md:mb-4 px-1 md:px-2 shrink-0">
        <div className="flex items-center justify-between sm:justify-start sm:space-x-3">
          <h2 className="text-lg md:text-2xl font-extrabold text-slate-900 tracking-tight tabular-nums">{year}년 {month + 1}월</h2>
          <div className="flex items-center space-x-1 bg-slate-900/[0.04] p-1 rounded-xl border border-slate-200/80">
            <button onClick={handlePrev} className="p-1 hover:bg-white rounded-lg text-slate-500 hover:text-slate-900 transition-all"><ChevronLeft className="w-4 h-4"/></button>
            <button
              type="button"
              onClick={() => setCurrentDate(new Date(new Date().getFullYear(), new Date().getMonth(), 1))}
              className="px-2 py-0.5 text-[11px] font-bold text-slate-600 hover:text-slate-900 hover:bg-white rounded-md transition-all"
            >
              오늘
            </button>
            <button onClick={handleNext} className="p-1 hover:bg-white rounded-lg text-slate-500 hover:text-slate-900 transition-all"><ChevronRight className="w-4 h-4"/></button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 md:space-x-1">
          <CustomSelect 
            value={assigneeFilter} 
            onChange={setAssigneeFilter} 
            options={assigneeOptions}
            className="flex-1 sm:flex-none bg-white/90 border border-slate-200/90 text-xs font-bold text-slate-700 rounded-xl shadow-2xs hover:bg-white transition-colors min-w-[115px]"
          />
          <button
            type="button"
            onClick={onToggleHideCompleted}
            className={`text-xs font-bold px-3 py-1.5 md:py-2 rounded-xl border transition-colors shadow-2xs whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
              hideCompleted
                ? 'bg-slate-900 text-white border-slate-900 hover:bg-slate-800'
                : 'bg-white/90 text-slate-600 border-slate-200/90 hover:bg-white'
            }`}
            title="완료된 프로젝트를 캘린더와 보드에서 감춥니다"
          >
            {hideCompleted ? <EyeOff className="w-3.5 h-3.5 text-slate-300" /> : <Eye className="w-3.5 h-3.5 text-slate-400" />}
            <span>완료 숨김</span>
          </button>
          <button onClick={() => setShowWeekend(!showWeekend)} className={`text-xs font-bold px-3 md:px-3.5 py-1.5 md:py-2 rounded-xl border transition-colors shadow-2xs whitespace-nowrap shrink-0 ${showWeekend ? 'bg-slate-900 text-white border-slate-900 hover:bg-slate-800' : 'bg-white/90 text-slate-600 border-slate-200/90 hover:bg-white'}`}>
            주말 포함
          </button>
        </div>
      </div>
      {renderMonthGrid(year, month)}
      {renderTooltip()}
    </div>
  );
};

  const ProjectKanban = ({ projects, hideCompleted = false, user, onStatusChange, onShowDetails, onListScroll }) => {  const [draggingId, setDraggingId] = useState(null);
  const [dragOverCol, setDragOverCol] = useState(null);
  const [justDockedCol, setJustDockedCol] = useState(null);

  const draggingProject = draggingId ? projects.find(p => p.id === draggingId) : null;

  const columns = [
    {
      id: '예정',
      title: '예정',
      subtitle: 'QUEUED',
      dot: 'bg-slate-400',
      dockRing: 'border-slate-500/80 bg-white/85 shadow-[0_20px_45px_-12px_rgba(15,23,42,0.18),0_0_0_3px_rgba(100,116,139,0.15)]',
      snapRing: 'ring-2 ring-slate-400/60',
      topBeam: 'from-transparent via-slate-500 to-transparent',
      headerActive: 'bg-slate-900 text-white border-slate-800 shadow-sm',
      badgeActive: 'bg-white/15 text-white border-white/20',
      slotCls: 'border-slate-400/70 bg-slate-900/[0.04] text-slate-600'
    },
    {
      id: '진행중',
      title: '진행중',
      subtitle: 'IN PROGRESS',
      dot: 'bg-sky-500 shadow-[0_0_6px_rgba(14,165,233,0.55)]',
      dockRing: 'border-sky-500/80 bg-white/90 shadow-[0_20px_45px_-12px_rgba(14,165,233,0.22),0_0_0_3px_rgba(14,165,233,0.16)]',
      snapRing: 'ring-2 ring-sky-500/60',
      topBeam: 'from-transparent via-sky-500 to-transparent',
      headerActive: 'bg-sky-950 text-white border-sky-800 shadow-sm',
      badgeActive: 'bg-sky-500/25 text-sky-200 border-sky-400/30',
      slotCls: 'border-sky-500/60 bg-sky-500/[0.06] text-sky-700'
    },
    {
      id: 'HOLD',
      title: 'HOLD',
      subtitle: 'PAUSED',
      dot: 'bg-amber-500 shadow-[0_0_6px_rgba(245,158,11,0.55)]',
      dockRing: 'border-amber-500/80 bg-white/90 shadow-[0_20px_45px_-12px_rgba(245,158,11,0.22),0_0_0_3px_rgba(245,158,11,0.16)]',
      snapRing: 'ring-2 ring-amber-500/60',
      topBeam: 'from-transparent via-amber-500 to-transparent',
      headerActive: 'bg-amber-950 text-white border-amber-800 shadow-sm',
      badgeActive: 'bg-amber-500/25 text-amber-200 border-amber-400/30',
      slotCls: 'border-amber-500/60 bg-amber-500/[0.06] text-amber-700'
    },
    {
      id: '완료',
      title: '완료',
      subtitle: 'DONE',
      dot: 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.55)]',
      dockRing: 'border-emerald-500/80 bg-white/90 shadow-[0_20px_45px_-12px_rgba(16,185,129,0.22),0_0_0_3px_rgba(16,185,129,0.16)]',
      snapRing: 'ring-2 ring-emerald-500/60',
      topBeam: 'from-transparent via-emerald-500 to-transparent',
      headerActive: 'bg-emerald-950 text-white border-emerald-800 shadow-sm',
      badgeActive: 'bg-emerald-500/25 text-emerald-200 border-emerald-400/30',
      slotCls: 'border-emerald-500/60 bg-emerald-500/[0.06] text-emerald-700'
    }
  ];

  const handleDragStart = (e, projectId) => {
    e.dataTransfer.setData('projectId', projectId);
    e.dataTransfer.effectAllowed = 'move';
    setTimeout(() => setDraggingId(projectId), 0);
  };

  const handleDragEnd = () => {
    setDraggingId(null);
    setDragOverCol(null);
  };

  const handleDragOver = (e, colId) => {
    e.preventDefault();
    if (user.role !== 'viewer' && dragOverCol !== colId) {
      setDragOverCol(colId);
    }
  };

  const handleDragLeave = (e, colId) => {
    if (!e.currentTarget.contains(e.relatedTarget) && dragOverCol === colId) {
      setDragOverCol(null);
    }
  };

  const handleDrop = (e, targetStatus) => {
    e.preventDefault();
    const sourceProj = draggingProject;
    setDraggingId(null);
    setDragOverCol(null);
    if (user.role === 'viewer') return;
    const projectId = e.dataTransfer.getData('projectId');
    if (!sourceProj ? true : sourceProj.status !== targetStatus) {
      setJustDockedCol(targetStatus);
      setTimeout(() => setJustDockedCol(null), 650);
    }
    onStatusChange(projectId, targetStatus);
  };

  const visibleColumns = hideCompleted ? columns.filter(c => c.id !== '완료') : columns;

  return (
    <div className="flex h-full gap-4 md:gap-5 w-full animate-fade-in pt-2 px-1 pb-4 overflow-x-auto no-scrollbar snap-x snap-mandatory md:snap-none">
      {visibleColumns.map(col => {
        const colProjects = projects.filter(p => p.status === col.id);
        const isSameOriginCol = draggingProject && draggingProject.status === col.id;
        const isDocking = dragOverCol === col.id && !isSameOriginCol;
        const isDimmed = Boolean(draggingId) && dragOverCol !== col.id && !isSameOriginCol;
        const isJustDocked = justDockedCol === col.id;

        return (
          <div
            key={col.id}
            onDragOver={(e) => handleDragOver(e, col.id)}
            onDragLeave={(e) => handleDragLeave(e, col.id)}
            onDrop={(e) => handleDrop(e, col.id)}
            className={`relative overflow-hidden flex-1 min-w-[268px] md:min-w-[275px] snap-center rounded-2xl p-3 md:p-3.5 flex flex-col backdrop-blur-xl border transition-all duration-200 ease-out ${
              isDocking
                ? `${col.dockRing} -translate-y-0.5 scale-[1.006]`
                : isDimmed
                ? 'bg-white/45 border-white/60 opacity-70 scale-[0.995]'
                : 'bg-white/60 border-white/85 shadow-[0_10px_30px_rgba(15,23,42,0.04)]'
            } ${isJustDocked ? col.snapRing : ''}`}
          >
            {/* 도킹 상단 라이트 빔 */}
            <div
              className={`pointer-events-none absolute inset-x-6 top-0 h-[2.5px] rounded-full bg-gradient-to-r ${col.topBeam} transition-opacity duration-200 ${
                isDocking ? 'opacity-100' : (isJustDocked ? 'opacity-100' : 'opacity-0')
              }`}
            />

            {/* 매트 하드웨어 트레이 헤더 캡 */}
            <div
              className={`flex items-center justify-between mb-3 px-3 py-2.5 rounded-xl border shrink-0 transition-all duration-200 ${
                isDocking ? col.headerActive : 'bg-slate-900/[0.045] border-slate-900/[0.06]'
              }`}
            >
              <div className="flex items-center space-x-2 min-w-0">
                <span className={`w-2 h-2 rounded-full shrink-0 ${col.dot} ${isDocking ? 'animate-ping' : ''}`} />
                <h3 className={`text-[13px] font-bold tracking-tight truncate ${isDocking ? 'text-white' : 'text-slate-800'}`}>
                  {col.title}
                </h3>
                <span className={`text-[9px] font-extrabold tracking-widest hidden xl:inline ${isDocking ? 'text-white/75' : 'text-slate-400'}`}>
                  {isDocking ? 'DOCK READY' : col.subtitle}
                </span>
              </div>
              <span
                className={`text-[11px] px-2.5 py-0.5 rounded-full border font-bold tabular-nums transition-colors ${
                  isDocking ? col.badgeActive : 'bg-white/95 shadow-2xs text-slate-700 border-slate-200/80'
                }`}
              >
                {colProjects.length}
              </span>
            </div>

            {/* 상단 매그네틱 도킹 가이드 슬롯 */}
            <div
              className={`grid transition-[grid-template-rows,opacity,margin] duration-200 ease-out shrink-0 ${
                isDocking ? 'grid-rows-[1fr] opacity-100 mb-2.5' : 'grid-rows-[0fr] opacity-0 mb-0 pointer-events-none'
              }`}
            >
              <div className="overflow-hidden">
                <div className={`rounded-xl border-2 border-dashed px-3 py-2.5 flex items-center justify-center gap-2 text-xs font-bold ${col.slotCls}`}>
                  <span className={`w-2 h-2 rounded-full ${col.dot}`} />
                  <span className="truncate">
                    {draggingProject ? `'${draggingProject.name}' 도킹` : `'${col.title}' 상태로 전환`}
                  </span>
                </div>
              </div>
            </div>

            <div onScroll={onListScroll} className="flex-1 overflow-y-auto space-y-2.5 no-scrollbar pb-2 px-0.5">
              {colProjects.map(project => {
                const assignees = project.assignees ? project.assignees : (project.assignee ? [project.assignee] : []);
                const mainAssignee = assignees[0];
                const extraCount = assignees.length - 1;
                const isMyProj = user?.name && assignees.some(a => a && a.trim() === user.name.trim());
                const isBeingDragged = draggingId === project.id;
                const projColor = project.color ? project.color : 'bg-blue-500';

                return (
                  <div
                    key={project.id}
                    draggable={user.role !== 'viewer'}
                    onDragStart={(e) => handleDragStart(e, project.id)}
                    onDragEnd={handleDragEnd}
                    onClick={() => onShowDetails(project)}
                    className={`relative overflow-hidden p-3.5 md:p-4 rounded-xl border transition-all duration-200 group ${
                      isBeingDragged
                        ? 'bg-slate-900/[0.055] border-slate-300/90 shadow-[inset_0_3px_8px_rgba(15,23,42,0.12),inset_0_1px_2px_rgba(15,23,42,0.08)] scale-[0.985]'
                        : isMyProj
                        ? 'bg-white/95 border-slate-400/80 shadow-[0_6px_18px_rgba(15,23,42,0.08)] hover:-translate-y-0.5'
                        : 'bg-white/95 border-slate-200/85 shadow-[0_2px_8px_rgba(15,23,42,0.03)] hover:border-slate-300 hover:shadow-[0_10px_24px_rgba(15,23,42,0.08)] hover:-translate-y-0.5'
                    } ${user.role !== 'viewer' ? 'cursor-grab active:cursor-grabbing active:scale-[1.015] active:-rotate-[0.8deg] active:shadow-[0_16px_32px_rgba(15,23,42,0.14)]' : 'cursor-pointer'}`}
                  >
                    {/* 드래그 중 원래 자리 CNC 오목 빈 베젤 홈 */}
                    {isBeingDragged && (
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center select-none">
                        <span className="absolute top-2 left-2.5 w-2 h-2 border-t-[1.5px] border-l-[1.5px] border-slate-400/60 rounded-tl-[2px]" />
                        <span className="absolute top-2 right-2.5 w-2 h-2 border-t-[1.5px] border-r-[1.5px] border-slate-400/60 rounded-tr-[2px]" />
                        <span className="absolute bottom-2 left-2.5 w-2 h-2 border-b-[1.5px] border-l-[1.5px] border-slate-400/60 rounded-bl-[2px]" />
                        <span className="absolute bottom-2 right-2.5 w-2 h-2 border-b-[1.5px] border-r-[1.5px] border-slate-400/60 rounded-br-[2px]" />
                        <span className="px-2.5 py-1 rounded-md bg-slate-900/[0.04] border border-slate-400/30 text-[10px] font-extrabold font-mono tracking-[0.18em] text-slate-400 uppercase">
                          UNDOCKED
                        </span>
                      </div>
                    )}

                    <div className={isBeingDragged ? 'invisible' : ''}>
                      {/* 좌측 캘린더 라벨 컬러 엣지 바 */}
                      <span className={`absolute left-0 top-3 bottom-3 w-[3.5px] rounded-r-full ${projColor} ${project.status === '완료' ? 'opacity-40' : ''}`} />

                      <div className="pl-1.5">
                        <div className="flex justify-between items-center mb-1.5 gap-2">
                          <span className="text-[10px] font-bold uppercase text-slate-400 tracking-wider truncate max-w-[115px]" title={project.department}>
                            {project.department}
                          </span>
                          <span className="text-[10px] bg-slate-100/90 text-slate-600 px-2 py-0.5 rounded-md border border-slate-200/80 font-bold font-mono tabular-nums whitespace-nowrap shrink-0">
                            {project.startDate ? project.startDate.slice(5) : ''} ~ {project.endDate ? project.endDate.slice(5) : ''}
                          </span>
                        </div>

                        <h4 className="text-sm font-extrabold text-slate-900 tracking-tight mb-2.5 truncate" title={project.name}>
                          {project.name}
                        </h4>

                        <div className="flex justify-between items-center text-xs border-t border-slate-100 pt-2.5 gap-2">
                          {mainAssignee ? (
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border truncate max-w-[140px] ${
                                isMyProj
                                  ? 'bg-slate-800 text-white border-slate-800 shadow-2xs'
                                  : 'bg-slate-100/90 text-slate-700 border-slate-200/90'
                              }`}
                              title={assignees.join(', ')}
                            >
                              <User className={`w-3 h-3 mr-1 shrink-0 ${isMyProj ? 'text-slate-300' : 'text-slate-400'}`} />
                              <span className="truncate">{mainAssignee}{extraCount > 0 ? ` +${extraCount}` : ''}</span>
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-400">미지정</span>
                          )}

                          {project.progressStage && project.progressStage !== '없음' && project.progressStage !== '완료 됨' && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-700 bg-slate-900/[0.05] border border-slate-200/90 px-2 py-0.5 rounded-md whitespace-nowrap shrink-0">
                              <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-pulse" />
                              {project.progressStage}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
};

const ProjectList = ({ projects, onShowDetails }) => {
  return (
    <div className="w-full bg-white/85 backdrop-blur-xl rounded-2xl border border-white/90 shadow-[0_10px_30px_rgba(15,23,42,0.05)] overflow-x-auto no-scrollbar animate-fade-in">
      <table className="w-full min-w-[720px] text-left border-collapse">
        <thead>
          <tr className="bg-slate-100/95 border-b border-slate-200/80">
            <th className="px-5 py-3.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider w-28">상태</th>
            <th className="px-5 py-3.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">진행 단계</th>
            <th className="px-5 py-3.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">프로젝트명</th>
            <th className="px-5 py-3.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">기간</th>
            <th className="px-5 py-3.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">담당자</th>
            <th className="px-5 py-3.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">유관부서</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {projects.map(project => {
            const badgeMap = {
              '예정': { cls: 'bg-slate-100 text-slate-600 border-slate-200', dot: 'bg-slate-400' },
              '진행중': { cls: 'bg-sky-50 text-sky-700 border-sky-200/90', dot: 'bg-sky-500' },
              'HOLD': { cls: 'bg-amber-50 text-amber-700 border-amber-200/90', dot: 'bg-amber-500' },
              '완료': { cls: 'bg-emerald-50 text-emerald-700 border-emerald-200/90', dot: 'bg-emerald-500' }
            };
            const stStyle = badgeMap[project.status] ? badgeMap[project.status] : badgeMap['예정'];
            const assigneesArr = project.assignees ? project.assignees : (project.assignee ? [project.assignee] : []);
            const assigneesText = assigneesArr.join(', ');
            const projColor = project.color ? project.color : 'bg-blue-500';
            const stageTxt = project.progressStage ? project.progressStage : '없음';
            
            return (
              <tr key={project.id} onClick={() => onShowDetails(project)} className="hover:bg-slate-900/[0.025] transition-colors cursor-pointer group">
                <td className="px-5 py-3.5">
                  <span className={`inline-flex items-center gap-1.5 text-[11px] px-2.5 py-0.5 rounded-full font-bold border whitespace-nowrap ${stStyle.cls}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${stStyle.dot}`} />
                    {project.status}
                  </span>
                </td>
                <td className="px-5 py-3.5 text-xs font-semibold text-slate-600 whitespace-nowrap">{stageTxt}</td>
                <td className="px-5 py-3.5 text-sm font-bold text-slate-900">
                  <div className="flex items-center gap-2 truncate max-w-[280px]" title={project.name}>
                    <span className={`w-2 h-2 rounded-full shrink-0 ${projColor}`} />
                    <span className="truncate">{project.name}</span>
                  </div>
                </td>
                <td className="px-5 py-3.5 text-xs font-semibold font-mono text-slate-600 whitespace-nowrap">{project.startDate} ~ {project.endDate}</td>
                <td className="px-5 py-3.5 text-xs font-semibold text-slate-700"><div className="truncate max-w-[150px]" title={assigneesText}>{assigneesText}</div></td>
                <td className="px-5 py-3.5 text-xs font-semibold text-slate-600"><div className="truncate max-w-[150px]" title={project.department}>{project.department}</div></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

export const ScheduleDashboard = ({ user, onNavigate, onLogout, onQuit }) => {
  const [sidebarOpen, setSidebarOpen] = useState(() => typeof window !== 'undefined' ? window.innerWidth >= 768 : true);
  const [mobileHeaderCollapsed, setMobileHeaderCollapsed] = useState(false);
  const foldCooldownRef = useRef(false);

  const toggleMobileHeader = (collapsed) => {
    if (foldCooldownRef.current) return;
    foldCooldownRef.current = true;
    setMobileHeaderCollapsed(collapsed);
    setTimeout(() => { foldCooldownRef.current = false; }, 320);
  };

  const handleMobileListScroll = (e) => {
    if (typeof window !== 'undefined' && window.innerWidth >= 768) return;
    if (foldCooldownRef.current) return;
    const st = e.currentTarget.scrollTop;
    if (st > 36 && !mobileHeaderCollapsed) {
      toggleMobileHeader(true);
    } else if (st <= 2 && mobileHeaderCollapsed) {
      toggleMobileHeader(false);
    }
  };
  const [activeMenu, setActiveMenu] = useState('calendar'); 
  const [projectViewType, setProjectViewType] = useState('kanban');
  const [schedules, setSchedules] = useState([]);
  const [presetAssignees, setPresetAssignees] = useState([]);
  const [presetDepartments, setPresetDepartments] = useState([]);
  const [presetsLoaded, setPresetsLoaded] = useState(false);
  const [presetDocExists, setPresetDocExists] = useState(false);
  const [showPresetModal, setShowPresetModal] = useState(false);

  const [hideCompleted, setHideCompleted] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem('qa_schedule_hide_done') === '1';
  });

  const toggleHideCompleted = () => {
    setHideCompleted(prev => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('qa_schedule_hide_done', next ? '1' : '0');
      }
      return next;
    });
  };
  
  const [showModal, setShowModal] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [formData, setFormData] = useState({ name: '', startDate: '', endDate: '', assignees: [], department: '', description: '', status: '예정', color: 'bg-blue-500', progressStage: '없음' });

  const [filterStatus, setFilterStatus] = useState('All');
  const [filterAssignee, setFilterAssignee] = useState('All');
  const [filterDept, setFilterDept] = useState('All');
  const [copiedBoardLink, setCopiedBoardLink] = useState(false);

  // Firestore 프리셋(담당자 / 유관부서) 실시간 구독
  useEffect(() => {
    const presetRef = doc(db, 'schedules_meta', 'presets');
    const unsubPreset = onSnapshot(presetRef, (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        setPresetAssignees(Array.isArray(data.assignees) ? data.assignees : []);
        setPresetDepartments(Array.isArray(data.departments) ? data.departments : []);
        setPresetDocExists(true);
      } else {
        setPresetDocExists(false);
      }
      setPresetsLoaded(true);
    });
    return () => unsubPreset();
  }, []);

  // 최초 1회: 프리셋 문서가 아직 없으면 기존 일정들에 적혀 있던 담당자·유관부서를 자동 수집해 초기 세팅
  useEffect(() => {
    if (!presetsLoaded) return;
    if (presetDocExists) return;
    if (schedules.length === 0) return;

    const seededAssignees = Array.from(
      new Set(schedules.flatMap(s => (s.assignees ? s.assignees : (s.assignee ? [s.assignee] : []))))
    ).filter(Boolean);
    const seededDepts = Array.from(
      new Set(schedules.map(s => (s.department ? s.department.trim() : '')).filter(Boolean))
    );

    setDoc(doc(db, 'schedules_meta', 'presets'), {
      assignees: seededAssignees,
      departments: seededDepts
    }, { merge: true }).catch(err => console.error('프리셋 초기 생성 실패:', err));
  }, [presetsLoaded, presetDocExists, schedules]);

  const handleAddPreset = async (tab, newItem) => {
    const presetRef = doc(db, 'schedules_meta', 'presets');
    if (tab === 'assignees') {
      const next = Array.from(new Set([...presetAssignees, newItem]));
      await setDoc(presetRef, { assignees: next, departments: presetDepartments }, { merge: true });
    } else {
      const next = Array.from(new Set([...presetDepartments, newItem]));
      await setDoc(presetRef, { assignees: presetAssignees, departments: next }, { merge: true });
    }
  };

  const handleRenamePreset = async (tab, oldName, newName) => {
    const presetRef = doc(db, 'schedules_meta', 'presets');
    const batch = writeBatch(db);

    if (tab === 'assignees') {
      const next = Array.from(new Set(presetAssignees.map(a => (a === oldName ? newName : a))));
      batch.set(presetRef, { assignees: next, departments: presetDepartments }, { merge: true });
      schedules.forEach(s => {
        const arr = s.assignees ? s.assignees : (s.assignee ? [s.assignee] : []);
        if (arr.includes(oldName)) {
          const updatedArr = Array.from(new Set(arr.map(a => (a === oldName ? newName : a))));
          batch.update(doc(db, 'schedules', s.id), { assignees: updatedArr });
        }
      });
      if (filterAssignee === oldName) setFilterAssignee(newName);
    } else {
      const next = Array.from(new Set(presetDepartments.map(d => (d === oldName ? newName : d))));
      batch.set(presetRef, { assignees: presetAssignees, departments: next }, { merge: true });
      schedules.forEach(s => {
        if (s.department === oldName) {
          batch.update(doc(db, 'schedules', s.id), { department: newName });
        }
      });
      if (filterDept === oldName) setFilterDept(newName);
    }
    await batch.commit();
  };

  const handleDeletePreset = async (tab, targetName) => {
    const presetRef = doc(db, 'schedules_meta', 'presets');
    if (tab === 'assignees') {
      const next = presetAssignees.filter(a => a !== targetName);
      await setDoc(presetRef, { assignees: next, departments: presetDepartments }, { merge: true });
      if (filterAssignee === targetName) setFilterAssignee('All');
    } else {
      const next = presetDepartments.filter(d => d !== targetName);
      await setDoc(presetRef, { assignees: presetAssignees, departments: next }, { merge: true });
      if (filterDept === targetName) setFilterDept('All');
    }
  };

  const allAssigneesList = presetDocExists
    ? presetAssignees
    : Array.from(new Set(schedules.flatMap(s => (s.assignees ? s.assignees : (s.assignee ? [s.assignee] : []))))).filter(Boolean);

  const allDepartmentsList = presetDocExists
    ? presetDepartments
    : Array.from(new Set(schedules.map(s => (s.department ? s.department.trim() : '')))).filter(Boolean);

  // 필터 옵션(프리셋 + 현재 일정에 실제로 쓰인 값까지 누락 없이 포함)
  const filterAssigneeOptions = [
    { value: 'All', label: '담당자 전체' },
    ...Array.from(new Set([...allAssigneesList, ...schedules.flatMap(s => (s.assignees ? s.assignees : (s.assignee ? [s.assignee] : [])))])).filter(Boolean).map(a => ({ value: a, label: a }))
  ];
  const filterDeptOptions = [
    { value: 'All', label: '유관부서 전체' },
    ...Array.from(new Set([...allDepartmentsList, ...schedules.map(s => s.department)])).filter(Boolean).map(d => ({ value: d, label: d }))
  ];

  // 칸반 뷰와 리스트 뷰 공통 필터링 목록 (완료 숨김 연동)
  const filteredProjects = schedules.filter(p => {
    if (hideCompleted && p.status === '완료' && filterStatus !== '완료') return false;
    if (filterStatus !== 'All' && p.status !== filterStatus) return false;
    if (filterAssignee !== 'All') {
      const arr = p.assignees ? p.assignees : (p.assignee ? [p.assignee] : []);
      if (!arr.includes(filterAssignee)) return false;
    }
    if (filterDept !== 'All' && p.department !== filterDept) return false;
    return true;
  });

  // ✅ [공유 기능 3] URL을 분석하여 공유된 일정 ID가 있으면 팝업을 띄우거나 전체 보드를 엽니다.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const targetScheduleId = params.get('scheduleId');

    if (targetScheduleId) {
      // 🌟 [추가됨] 전체 보드 공유 링크(?scheduleId=board)인 경우 팝업 없이 화면만 보여주고 끝냅니다!
      if (targetScheduleId === 'board') {
        window.history.replaceState({}, document.title, window.location.pathname);
        return;
      }

      getDoc(doc(db, 'schedules', targetScheduleId)).then(snap => {
        if (snap.exists()) {
          const data = snap.data();
          // 기존 일정이므로 정보를 폼에 채워넣고 뷰어/수정 모드로 엽니다.
          setFormData({ id: snap.id, ...data });
          setIsEditMode(true); 
          setShowModal(true);
          // 새로고침 무한반복 방지를 위해 URL 파라미터 청소
          window.history.replaceState({}, document.title, window.location.pathname);
        } else {
          alert("삭제되었거나 존재하지 않는 일정입니다.");
          window.history.replaceState({}, document.title, window.location.pathname);
        }
      }).catch(err => console.error("공유된 일정 로드 실패:", err));
    }
  }, []);

  useEffect(() => {
    const schedulesRef = collection(db, 'schedules');
    const unsubscribe = onSnapshot(schedulesRef, (snapshot) => {
      if (snapshot.empty) {
        const seedData = async () => {
          const batch = writeBatch(db);
          INITIAL_SCHEDULES.forEach(s => batch.set(doc(schedulesRef), s));
          await batch.commit();
        };
        seedData();
      } else {
        setSchedules(snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id })));
      }
    });
    return () => unsubscribe();
  }, []);

  const handleSaveSubmit = async (dataToSave) => {
    try {
      if (isEditMode) {
        const { id, ...updateData } = dataToSave;
        await updateDoc(doc(db, 'schedules', id), updateData);
      } else {
        await addDoc(collection(db, 'schedules'), dataToSave);
      }
      setShowModal(false);
    } catch(err) { console.error("Error saving schedule", err); }
  };

  const handleStatusChange = async (id, targetStatus) => {
    try { await updateDoc(doc(db, 'schedules', id), { status: targetStatus }); } 
    catch(err) { console.error("Error updating schedule status", err); }
  };

  const handleUpdateEndDate = async (id, newEndDate) => {
    try {
      const schedule = schedules.find(s => s.id === id);
      if (schedule && newEndDate >= schedule.startDate) {
        await updateDoc(doc(db, 'schedules', id), { endDate: newEndDate });
      }
    } catch(err) { console.error("Error updating end date", err); }
  };

  const handleUpdateStartDate = async (id, newStartDate) => {
    try {
      const schedule = schedules.find(s => s.id === id);
      if (schedule && newStartDate <= schedule.endDate) {
        await updateDoc(doc(db, 'schedules', id), { startDate: newStartDate });
      }
    } catch(err) { console.error("Error updating start date", err); }
  };

  const handleDeleteSchedule = async (id) => {
    try { await deleteDoc(doc(db, 'schedules', id)); setShowModal(false); }
    catch(err) { console.error("Error deleting schedule", err); }
  };

  const openAddModal = () => {
    setIsEditMode(false);
    setFormData({ name: '', startDate: '', endDate: '', assignees: [], department: '', description: '', status: '예정', color: 'bg-blue-500', progressStage: '없음' });
    setShowModal(true);
  };

  const openEditModal = (project) => {
    setIsEditMode(true);
    const currentAssignees = project.assignees || (project.assignee ? [project.assignee] : []);
    setFormData({ progressStage: '없음', ...project, assignees: currentAssignees });
    setShowModal(true);
  };

  const handleCellClick = (dateStr) => {
    if (user.role === 'viewer') return;
    setIsEditMode(false);
    setFormData({ name: '', startDate: dateStr, endDate: dateStr, assignees: [], department: '', description: '', status: '예정', color: 'bg-blue-500', progressStage: '없음' });
    setShowModal(true);
  };

  const projectSummary = {
    total: filteredProjects.length,
    queued: filteredProjects.filter(p => p.status === '예정').length,
    inProgress: filteredProjects.filter(p => p.status === '진행중').length,
    hold: filteredProjects.filter(p => p.status === 'HOLD').length,
    done: filteredProjects.filter(p => p.status === '완료').length
  };
const hasProjectFilters = filterStatus !== 'All' ? true : (filterAssignee !== 'All' ? true : filterDept !== 'All');
  const userInitial = user?.name ? user.name.charAt(0) : 'U';
  const userDisplayName = user?.name ? user.name : 'User';
  const handleQuitSafe = onQuit ? onQuit : () => window.close();

  return (
    <div className="w-screen h-[100dvh] bg-[#f8f9fa] flex flex-col overflow-hidden animate-simple-fade">
      {/* 상단 헤더 */}
      <header className="h-14 md:h-20 px-4 md:px-8 flex justify-between items-center bg-[url('/header-bg.jpg')] bg-cover bg-[length:100%_100%] shrink-0 relative z-50 shadow-[0_12px_25px_-5px_rgba(0,0,0,0.4)] md:shadow-[0_15px_30px_-5px_rgba(0,0,0,0.5)]">
        <div className="flex items-center space-x-3"></div>
        <div className="hidden md:flex items-center space-x-4">
          <div className="flex items-center space-x-2 bg-white/95 px-3 py-1.5 rounded-full border border-slate-200 shadow-sm cursor-default">
            <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_5px_rgba(16,185,129,0.5)]"></div>
            <span className="text-xs font-medium text-slate-700">1명 접속중</span>
          </div>
          <div className="flex items-center space-x-2 bg-white/95 px-3 py-1.5 rounded-full border border-slate-200 shadow-sm hover-breath cursor-default">
            <div className="w-6 h-6 rounded-full bg-slate-800 flex items-center justify-center text-white text-[10px] font-medium overflow-hidden">
              {user?.profileImage ? <img src={user.profileImage} alt="profile" className="w-full h-full object-cover" /> : userInitial}
            </div>
            <span className="text-xs font-medium text-slate-700">{userDisplayName}</span>
          </div>
          <div className="h-4 w-px bg-slate-200"></div>
          <button onClick={onLogout} className="p-2 bg-white/95 rounded-full text-slate-400 hover:text-red-500 shadow-sm border border-slate-100 transition-colors" title="로그아웃"><LogOut className="w-4 h-4" /></button>
          <button onClick={handleQuitSafe} className="p-2 bg-white/95 rounded-full text-slate-400 hover:text-red-500 shadow-sm border border-slate-100 transition-colors" title="종료">
            <Power className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* 모바일 전용 헤더 하단 컨트롤 바 */}
      <div className="md:hidden flex items-center justify-between px-4 pt-3.5 pb-2 bg-[#f0f2f5]/90 backdrop-blur-md border-b border-slate-200/70 shrink-0 relative z-40">
        <button
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className="flex items-center space-x-1.5 px-2.5 py-1.5 rounded-xl bg-white text-slate-700 shadow-sm border border-slate-200/80 active:scale-95 transition-all"
        >
          <PanelLeft className="w-4 h-4 text-slate-600" />
          <span className="text-xs font-semibold">메뉴</span>
        </button>
        <div className="flex items-center space-x-2">
          <div className="flex items-center space-x-1.5 bg-white px-2.5 py-1 rounded-full border border-slate-200 shadow-sm">
            <div className="w-5 h-5 rounded-full bg-slate-800 flex items-center justify-center text-white text-[9px] font-medium overflow-hidden">
              {user?.profileImage ? <img src={user.profileImage} alt="profile" className="w-full h-full object-cover" /> : userInitial}
            </div>
            <span className="text-[11px] font-semibold text-slate-700">{userDisplayName}</span>
          </div>
          <button onClick={onLogout} className="p-1.5 bg-white border border-slate-200 rounded-lg text-slate-500 shadow-sm"><LogOut className="w-3.5 h-3.5" /></button>
          <button onClick={handleQuitSafe} className="p-1.5 bg-white border border-slate-200 rounded-lg text-slate-500 hover:text-red-500 shadow-sm"><Power className="w-3.5 h-3.5" /></button>
        </div>
      </div>

      <div 
        className="flex flex-1 overflow-hidden relative bg-[#f0f2f5] bg-cover bg-center bg-no-repeat"
        style={{ backgroundImage: "url('/project-bg.webp')" }}
      >
        {sidebarOpen && (
          <div
            onClick={() => setSidebarOpen(false)}
            className="md:hidden fixed inset-0 bg-black/30 backdrop-blur-[1px] z-30 animate-fast-fade"
          />
        )}

        <aside className={`fixed md:relative top-[104px] md:top-0 bottom-0 left-0 bg-white/95 md:bg-white/60 backdrop-blur-xl rounded-r-2xl shadow-2xl md:shadow-[-5px_0_30px_rgba(0,0,0,0.02)] transition-all duration-300 ease-in-out flex flex-col justify-between z-40 md:z-10 overflow-hidden whitespace-nowrap ${sidebarOpen ? 'w-64' : 'w-0'}`}>
          <div className="px-4 pb-4 pt-6 md:pt-8 space-y-1 w-64">
            <div className="text-[11px] font-extrabold text-slate-400 tracking-wider mb-3 px-3">MENU</div>
            <button onClick={() => onNavigate('board')} className="w-full flex items-center space-x-3 px-3 py-2.5 rounded-xl text-slate-500 hover:bg-white/70 hover:text-slate-900 transition-colors"><LayoutDashboard className="w-4 h-4" /><span className="text-sm font-medium">Functional Board</span></button>
            <div className="h-px bg-slate-200/60 my-2 mx-3"></div>
            <button onClick={() => { setActiveMenu('calendar'); setMobileHeaderCollapsed(false); if (window.innerWidth < 768) setSidebarOpen(false); }} className={`w-full flex items-center space-x-3 px-3 py-2.5 rounded-xl font-medium antialiased transition-colors duration-200 ${activeMenu === 'calendar' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'}`}><CalendarDays className={`w-4 h-4 shrink-0 ${activeMenu === 'calendar' ? 'text-slate-300' : 'text-slate-400'}`} /><span className="text-sm">QA Calendar</span></button>
            <button onClick={() => { setActiveMenu('projects'); setMobileHeaderCollapsed(false); if (window.innerWidth < 768) setSidebarOpen(false); }} className={`w-full flex items-center space-x-3 px-3 py-2.5 rounded-xl font-medium antialiased transition-colors duration-200 ${activeMenu === 'projects' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'}`}><Kanban className={`w-4 h-4 shrink-0 ${activeMenu === 'projects' ? 'text-slate-300' : 'text-slate-400'}`} /><span className="text-sm">Project Board</span></button>
          </div>

          <SidebarFavorites 
            db={db} 
            user={user} 
            onNavigate={onNavigate} 
            sidebarOpen={sidebarOpen} 
            currentModule="schedule" 
          />
        </aside>

        {/* 미니멀 시네마틱 폴딩 핸들 (PC 전용) */}
        <button 
          onClick={() => setSidebarOpen(!sidebarOpen)} 
          className={`hidden md:flex absolute top-1/2 -translate-y-1/2 z-30 items-center justify-center transition-all duration-300 ease-in-out group outline-none w-3 h-14 rounded-r-lg backdrop-blur-md shadow-[3px_0_10px_-3px_rgba(0,0,0,0.05)] bg-white/30 hover:bg-white/50 hover:shadow-[4px_0_16px_-4px_rgba(0,0,0,0.1)] ${
            sidebarOpen ? 'left-[256px]' : 'left-0'
          }`}
        >
          <div className="w-[1.5px] h-5 bg-slate-400/40 rounded-full transition-colors duration-300 group-hover:bg-slate-500/60"></div>
        </button>

        <main className={`flex-1 overflow-hidden flex flex-col p-4 md:p-8 transition-all duration-300 ${!sidebarOpen ? 'md:ml-12' : ''}`}>
          {/* 모바일 스크롤 폴딩 시 나타나는 초슬림 요약 바 */}
          <div className={`md:hidden grid transition-[grid-template-rows,opacity,margin] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] shrink-0 ${mobileHeaderCollapsed ? 'grid-rows-[1fr] opacity-100 mb-2.5' : 'grid-rows-[0fr] opacity-0 mb-0 pointer-events-none'}`}>
            <div className="overflow-hidden">
              <div
                onClick={() => toggleMobileHeader(false)}
                className="flex items-center justify-between bg-white/90 backdrop-blur-xl px-3.5 py-2 rounded-xl border border-white/90 shadow-sm cursor-pointer"
              >
                <div className="flex items-center space-x-2.5 text-xs">
                  <span className="font-extrabold text-slate-900">{activeMenu === 'calendar' ? 'QA Calendar' : 'Project Board'}</span>
                  <span className="text-slate-300">|</span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-700 tabular-nums"><span className="w-1.5 h-1.5 rounded-full bg-sky-500" />진행중 {schedules.filter(s => s.status === '진행중').length}</span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 tabular-nums"><span className="w-1.5 h-1.5 rounded-full bg-slate-400" />예정 {schedules.filter(s => s.status === '예정').length}</span>
                </div>
                <span className="text-[11px] font-semibold text-slate-500 flex items-center">
                  상단 펼치기 <ChevronDown className="w-3.5 h-3.5 ml-1" />
                </span>
              </div>
            </div>
          </div>

          {/* 모바일 스크롤 시 부드럽게 폴딩되는 상단 래퍼 */}
          <div className={`grid md:block transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] shrink-0 will-change-[grid-template-rows] ${mobileHeaderCollapsed ? 'grid-rows-[0fr] opacity-0 pointer-events-none md:opacity-100 md:pointer-events-auto' : 'grid-rows-[1fr] opacity-100'}`}>
            <div className="overflow-hidden md:overflow-visible">
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-end gap-3 mb-4 md:mb-6 shrink-0">
                <div>
                  <div className="flex items-center space-x-2.5 mb-1">
                    <span className="text-[10px] font-extrabold bg-slate-900 text-white px-2.5 py-0.5 rounded-full tracking-wider uppercase">
                      {activeMenu === 'calendar' ? 'SCHEDULE LAB' : 'PIPELINE'}
                    </span>
                    <h1 className="text-xl md:text-2xl font-extrabold text-slate-900 tracking-tight">
                      {activeMenu === 'calendar' ? 'QA Calendar' : 'Project Board'}
                    </h1>
                    {user?.role === 'viewer' && <span className="bg-white/80 text-slate-500 text-[10px] px-2 py-0.5 rounded-md border border-slate-200 font-bold uppercase tracking-wider">Read Only</span>}
                  </div>
                  <p className="text-xs md:text-sm text-slate-500 font-medium">프로젝트 검증 일정 및 진행 파이프라인을 통합 관리합니다.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2 md:space-x-2">
                  {activeMenu === 'projects' && (
                    <div className="bg-white/80 backdrop-blur-md border border-slate-200/90 rounded-xl p-1 flex shadow-2xs">
                      <button 
                        onClick={() => setProjectViewType('kanban')} 
                        className={`p-1.5 rounded-lg transition-colors ${projectViewType === 'kanban' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-400 hover:text-slate-700'}`}
                        title="칸반 보드 뷰"
                      >
                        <Grid className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => setProjectViewType('list')} 
                        className={`p-1.5 rounded-lg transition-colors ${projectViewType === 'list' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-400 hover:text-slate-700'}`}
                        title="리스트 뷰"
                      >
                        <List className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  {user?.role !== 'viewer' && (
                    <button
                      type="button"
                      onClick={() => setShowPresetModal(true)}
                      className="px-3 md:px-3.5 py-2 rounded-xl text-xs md:text-sm font-semibold bg-white/85 backdrop-blur-md text-slate-700 hover:bg-white border border-slate-200/90 transition-colors shadow-2xs flex items-center whitespace-nowrap"
                      title="담당자 및 유관부서 항목 관리"
                    >
                      <Settings2 className="w-3.5 h-3.5 md:w-4 md:h-4 mr-1.5 text-slate-500" />
                      <span>항목 관리</span>
                    </button>
                  )}

                  <button 
                    type="button"
                    onClick={() => {
                      const shareUrl = `${window.location.origin}?scheduleId=board`;
                      navigator.clipboard.writeText(shareUrl).then(() => {
                        setCopiedBoardLink(true);
                        setTimeout(() => setCopiedBoardLink(false), 2000);
                      });
                    }}
                    className={`px-3 md:px-3.5 py-2 rounded-xl text-xs md:text-sm font-semibold transition-colors shadow-2xs border flex items-center whitespace-nowrap ${
                      copiedBoardLink
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-white/85 backdrop-blur-md text-slate-700 hover:bg-white border-slate-200/90'
                    }`}
                  >
                    {copiedBoardLink ? (
                      <Check className="w-3.5 h-3.5 md:w-4 md:h-4 mr-1.5 text-emerald-600" />
                    ) : (
                      <Share2 className="w-3.5 h-3.5 md:w-4 md:h-4 mr-1.5 text-slate-500" />
                    )}
                    <span>{copiedBoardLink ? '링크 복사됨' : '스케쥴 공유'}</span>
                  </button>

                  {user?.role !== 'viewer' && (
                    <button onClick={openAddModal} className="bg-slate-900 text-white text-xs md:text-sm font-semibold px-3.5 md:px-4 py-2 rounded-xl hover:bg-slate-800 transition-colors shadow-sm hover-breath flex items-center whitespace-nowrap ml-auto sm:ml-0">
                      <Plus className="w-4 h-4 mr-1" /> 프로젝트 추가
                    </button>
                  )}
                </div>
              </div>

              {activeMenu === 'projects' && (
                <div className="flex flex-col lg:flex-row lg:justify-between lg:items-center gap-3 bg-white/75 backdrop-blur-2xl p-3.5 md:p-4 rounded-2xl shadow-[0_10px_30px_rgba(15,23,42,0.04)] border border-white/90 mb-4 md:mb-5 shrink-0 animate-fade-in relative z-30">
                  {/* 좌측 마이크로 LED 요약 카운터 */}
                  <div className="flex justify-around sm:justify-start sm:space-x-6 px-1">
                    <div className="flex flex-col">
                      <span className="text-[10px] text-slate-400 uppercase tracking-wider font-extrabold">Total</span>
                      <span className="text-lg md:text-xl font-extrabold text-slate-900 tabular-nums">{projectSummary.total}</span>
                    </div>
                    <div className="w-px bg-slate-200/80 my-1"></div>
                    <div className="flex flex-col">
                      <span className="text-[10px] text-slate-500 uppercase tracking-wider font-bold flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-sky-500 shadow-[0_0_5px_rgba(14,165,233,0.5)]" />진행중
                      </span>
                      <span className="text-lg md:text-xl font-extrabold text-slate-800 tabular-nums">{projectSummary.inProgress}</span>
                    </div>
                    <div className="flex flex-col">
                      <span className="text-[10px] text-slate-500 uppercase tracking-wider font-bold flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />예정
                      </span>
                      <span className="text-lg md:text-xl font-extrabold text-slate-700 tabular-nums">{projectSummary.queued}</span>
                    </div>
                    <div className="flex flex-col">
                      <span className="text-[10px] text-slate-500 uppercase tracking-wider font-bold flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />HOLD
                      </span>
                      <span className="text-lg md:text-xl font-extrabold text-slate-700 tabular-nums">{projectSummary.hold}</span>
                    </div>
                    <div className={`flex flex-col transition-opacity ${hideCompleted ? 'opacity-40' : ''}`}>
                      <span className="text-[10px] text-slate-500 uppercase tracking-wider font-bold flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />완료
                      </span>
                      <span className="text-lg md:text-xl font-extrabold text-slate-600 tabular-nums">
                        {schedules.filter(p => p.status === '완료').length}
                      </span>
                    </div>
                  </div>

                  {/* 우측 드롭다운 필터 바 + 완료 숨김 토글 */}
                  <div className="flex flex-wrap items-center gap-1.5 bg-slate-900/[0.035] p-1.5 rounded-xl border border-slate-200/80">
                    <Filter className="hidden sm:block w-3.5 h-3.5 text-slate-400 ml-2 shrink-0" />
                    <CustomSelect 
                      value={filterStatus} onChange={setFilterStatus} 
                      options={[{value:'All', label:'상태 전체'}, {value:'예정', label:'예정'}, {value:'진행중', label:'진행중'}, {value:'HOLD', label:'HOLD'}, {value:'완료', label:'완료'}]}
                      className="bg-transparent text-xs font-semibold text-slate-700 py-0.5 px-1 outline-none flex-1 sm:flex-none hover:bg-white/80 rounded-lg transition-colors"
                    />
                    <div className="w-px h-3.5 bg-slate-300/80"></div>
                    <CustomSelect 
                      value={filterAssignee} onChange={setFilterAssignee} 
                      options={filterAssigneeOptions}
                      className="bg-transparent text-xs font-semibold text-slate-700 py-0.5 px-1 outline-none flex-1 sm:flex-none hover:bg-white/80 rounded-lg transition-colors"
                    />
                    <div className="w-px h-3.5 bg-slate-300/80"></div>
                    <CustomSelect 
                      value={filterDept} onChange={setFilterDept} 
                      options={filterDeptOptions}
                      className="bg-transparent text-xs font-semibold text-slate-700 py-0.5 px-1 outline-none flex-1 sm:flex-none hover:bg-white/80 rounded-lg transition-colors"
                    />
                    <div className="hidden sm:block w-px h-3.5 bg-slate-300/80 mx-0.5"></div>
                    <button
                      type="button"
                      onClick={toggleHideCompleted}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                        hideCompleted
                          ? 'bg-slate-900 text-white shadow-2xs'
                          : 'bg-white/85 text-slate-600 hover:bg-white border border-slate-200/80'
                      }`}
                      title="완료된 프로젝트 숨기기"
                    >
                      {hideCompleted ? <EyeOff className="w-3.5 h-3.5 text-slate-300" /> : <Eye className="w-3.5 h-3.5 text-slate-400" />}
                      <span>완료 숨김</span>
                    </button>
                    {hasProjectFilters && (
                      <button onClick={() => { setFilterStatus('All'); setFilterAssignee('All'); setFilterDept('All'); }} className="text-[11px] text-slate-500 hover:text-slate-900 underline px-1.5 font-semibold whitespace-nowrap">초기화</button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-hidden">
             {activeMenu === 'calendar' && (
               <div className="w-full max-w-5xl mx-auto h-full overflow-hidden">
                 <ScheduleCalendar
                   schedules={schedules}
                   presetAssignees={allAssigneesList}
                   hideCompleted={hideCompleted}
                   onToggleHideCompleted={toggleHideCompleted}
                   onShowDetails={openEditModal}
                   user={user}
                   onUpdateEndDate={handleUpdateEndDate}
                   onUpdateStartDate={handleUpdateStartDate}
                   onCellClick={handleCellClick}
                   onListScroll={handleMobileListScroll}
                 />
               </div>
             )}
             {activeMenu === 'projects' && (
               projectViewType === 'kanban' ? (
                 <ProjectKanban projects={filteredProjects} hideCompleted={hideCompleted} user={user} onStatusChange={handleStatusChange} onShowDetails={openEditModal} onListScroll={handleMobileListScroll} />
               ) : (
                 <div onScroll={handleMobileListScroll} className={`h-full overflow-auto ${HIDE_SCROLLBAR_CLS}`}>
                   <ProjectList projects={filteredProjects} onShowDetails={openEditModal} />
                 </div>
               )
             )}
          </div>
        </main>
      </div>

      <ProjectModal 
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        formData={formData}
        setFormData={setFormData}
        onSubmit={handleSaveSubmit} 
        isViewer={user.role === 'viewer'}
        isEdit={isEditMode}
        onDelete={handleDeleteSchedule} 
        allAssigneesList={allAssigneesList}
        allDepartmentsList={allDepartmentsList}
        onOpenPresetManager={() => setShowPresetModal(true)}
      />

      <ScheduleComponentManagerModal
        isOpen={showPresetModal}
        onClose={() => setShowPresetModal(false)}
        assignees={allAssigneesList}
        departments={allDepartmentsList}
        schedules={schedules}
        onAddPreset={handleAddPreset}
        onRenamePreset={handleRenamePreset}
        onDeletePreset={handleDeletePreset}
        isViewer={user.role === 'viewer'}
      />
    </div>
  );
};
export default ScheduleDashboard;
