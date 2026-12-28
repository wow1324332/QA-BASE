import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { 
  Bug, Activity, CheckCircle2, AlertCircle, 
  ChevronUp, Equal, ChevronDown as ChevronDownIcon,
  ChevronLeft, ChevronRight, LayoutDashboard, Server, Kanban, LogOut, Power, User, Plus, MonitorSmartphone, X, Edit, Filter, Search, ExternalLink, Minus, KeyRound, Calendar, Heart, Grid, List, PanelLeft,
  Settings2, Trash2, Archive, ArchiveRestore, Eye, EyeOff, RefreshCw, Copy, Check, Users, BarChart3
} from 'lucide-react';

const HIDE_SCROLLBAR_CLS = "no-scrollbar [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden";
const DEFAULT_ISSUE_TYPES = [
  '아파트너 버그',
  '솔루션 버그',
  '오피스너 버그',
  '아파트렌드 버그',
  '아파트스토리 버그',
  '피터팬 버그'
];
import { initializeApp, getApps, getApp } from "firebase/app";
import { getFirestore, collection, onSnapshot, doc, updateDoc, addDoc, deleteDoc, setDoc, getDoc } from "firebase/firestore";
import { SidebarFavorites } from './SidebarFavorites';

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

const AppLogo = ({ className }) => {
  const [imgError, setImgError] = useState(false);
  if (imgError) return <MonitorSmartphone className={`text-gray-800 ${className}`} strokeWidth={1.5} />;
  return <img src="/icon-192x192.png" alt="QA Base" className={`object-contain ${className}`} onError={() => setImgError(true)} />;
};

const CustomSelect = ({ value, onChange, options, className }) => {
  const [isOpen, setIsOpen] = useState(false);
  const foundOpt = options.find(o => o.value === value);
  const selectedLabel = foundOpt ? foundOpt.label : value;

  return (
    <div className={`relative ${className} p-0 cursor-pointer hover:border-slate-300`} tabIndex={0} onBlur={(e) => { if(!e.currentTarget.contains(e.relatedTarget)) setIsOpen(false); }}>
      <div className="flex justify-between items-center w-full h-full px-3 py-1.5" onClick={() => setIsOpen(!isOpen)}>
        <span className="truncate text-slate-700">{selectedLabel}</span>
        <ChevronDownIcon className={`w-3.5 h-3.5 ml-2 shrink-0 text-slate-400 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
      </div>
      {isOpen && (
        <div className={`absolute top-full left-0 mt-1.5 min-w-full w-max max-w-[240px] bg-white/95 backdrop-blur-2xl border border-slate-200/90 rounded-xl shadow-[0_14px_32px_rgba(15,23,42,0.14)] z-[80] py-1 max-h-52 overflow-y-auto animate-fast-fade ${HIDE_SCROLLBAR_CLS}`}>
          {options.map(opt => (
            <div key={opt.value} className={`px-3 py-2 text-xs hover:bg-slate-100/90 transition-colors truncate ${value === opt.value ? 'bg-slate-900/[0.06] text-slate-900 font-bold' : 'text-slate-700 font-medium'}`} onClick={() => { onChange(opt.value); setIsOpen(false); }}>
              {opt.label}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const DetailedStatCard = ({ title, icon: Icon, total, data, colorMap, defaultColor }) => {
  const [barReady, setBarReady] = useState(false);
  const entries = Object.entries(data).sort((a,b)=>b[1]-a[1]);
  const displayEntries = entries.slice(0, 7);

  useEffect(() => {
    setBarReady(false);
    let raf2;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setBarReady(true));
    });
    return () => {
      cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
    };
  }, []);

  return (
    <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/85 shadow-[0_10px_28px_rgba(15,23,42,0.04)] flex flex-col transition-all duration-200 h-full min-h-[16.5rem]">
      <div className="flex justify-between items-center mb-4 shrink-0 border-b border-slate-100 pb-3.5">
        <div className="flex items-center space-x-2.5">
          <div className="p-2 bg-slate-900 text-white rounded-xl shadow-2xs">
            <Icon className="w-4 h-4" />
          </div>
          <span className="text-[15px] font-extrabold text-slate-900 tracking-tight">{title}</span>
        </div>
        <span className="text-[11px] font-bold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-full border border-slate-200/80 tabular-nums">
          총 {total}건
        </span>
      </div>

      <div className="flex flex-col space-y-3.5 flex-1 justify-center">
        {displayEntries.map(([label, count], idx) => {
          const colorClass = colorMap[label] ? colorMap[label] : defaultColor;
          const exactWidth = total > 0 ? (count / total) * 100 : 0;
          const pct = Math.round(exactWidth);
          return (
            <div key={label} className="space-y-1.5 group">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-700 truncate pr-3 group-hover:text-slate-950 transition-colors" title={label}>
                  {label}
                </span>
                <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                  <span className="font-extrabold text-slate-900">{count}건</span>
                  <span className="text-[11px] font-semibold text-slate-400 w-9 text-right">({pct}%)</span>
                </div>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden shadow-inner">
                <div
                  className={`h-full rounded-full transition-[width] duration-[850ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[width] ${colorClass}`}
                  style={{
                    width: barReady ? `${exactWidth}%` : '0%',
                    transitionDelay: `${60 + idx * 45}ms`
                  }}
                />
              </div>
            </div>
          );
        })}
        {entries.length === 0 && (
          <div className="text-xs text-slate-400 text-center py-10 font-semibold">집계된 데이터가 없습니다</div>
        )}
      </div>
    </div>
  );
};

const JiraBadge = ({ children, className }) => (
  <span className={`text-[10px] px-2 py-0.5 rounded-md font-bold border whitespace-nowrap ${className}`}>
    {children}
  </span>
);

const HighlightText = ({ text, highlight }) => {
  if (!highlight ? true : (!highlight.trim() ? true : !text)) return <>{text}</>;
  const escapedHighlight = highlight.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escapedHighlight})`, 'gi');
  const parts = String(text).split(regex);
  return (
    <>
      {parts.map((part, i) => 
        part.toLowerCase() === highlight.toLowerCase() ? (
          <span key={i} className="bg-amber-200/90 text-slate-900 px-0.5 rounded-xs font-bold">{part}</span>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </>
  );
};

// 스페이스 모달: 신규 생성 시 Type 1~2 선택을 제거하고 Type 3 표준으로 자동 고정 (기존 Type 1~2 수정 시에만 레거시 배지 표시 및 타입 보존)
const SpaceModal = ({ isOpen, onClose, formData, setFormData, onSubmit, isEdit, onDelete }) => {
  if (!isOpen) return null;
  const isLegacySpace = isEdit && (formData.spaceType === 'Type 1' ? true : formData.spaceType === 'Type 2');

  return (
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fast-fade">
      <div className="bg-white/95 backdrop-blur-2xl rounded-2xl shadow-[0_24px_60px_rgba(15,23,42,0.22)] p-5 md:p-6 w-full max-w-[420px] border border-white/90 relative">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-extrabold text-slate-900 flex items-center tracking-tight">
            <Server className="w-4 h-4 mr-2 text-slate-600"/> 스페이스 {isEdit ? '정보 수정' : '생성'}
          </h3>
          {isLegacySpace && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200/80">
              LEGACY · {formData.spaceType} 보존됨
            </span>
          )}
        </div>

        <form
          id="spaceForm"
          onSubmit={(e) => {
            e.preventDefault();
            const safeType = isEdit && formData.spaceType ? formData.spaceType : 'Type 3';
            onSubmit({ ...formData, spaceType: safeType });
          }}
          className="space-y-3.5"
        >
          <div>
            <label className="text-xs font-semibold text-slate-500 mb-1 block">스페이스 명</label>
            <input required value={formData.name} onChange={e=>setFormData({...formData, name: e.target.value})} className="w-full bg-slate-50/90 border border-slate-200/90 text-xs font-semibold text-slate-800 rounded-xl px-3.5 py-2.5 outline-none focus:bg-white focus:border-slate-400 shadow-inner transition-colors" placeholder="예: QA 통합 스페이스" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-500 mb-1 block">스페이스 식별 키 (JIRA 코드)</label>
            <input required disabled={isEdit} value={formData.epicKey} onChange={e=>setFormData({...formData, epicKey: e.target.value})} className="w-full bg-slate-50/90 border border-slate-200/90 text-xs font-semibold font-mono text-slate-800 rounded-xl px-3.5 py-2.5 outline-none focus:bg-white focus:border-slate-400 shadow-inner transition-colors disabled:opacity-60 disabled:cursor-not-allowed" placeholder="예: QA" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-500 mb-1 block">담당 부서</label>
            <input required value={formData.department} onChange={e=>setFormData({...formData, department: e.target.value})} className="w-full bg-slate-50/90 border border-slate-200/90 text-xs font-semibold text-slate-800 rounded-xl px-3.5 py-2.5 outline-none focus:bg-white focus:border-slate-400 shadow-inner transition-colors" placeholder="예: QA 파트" />
          </div>
        </form>

        <div className="flex space-x-2 pt-4 border-t border-slate-100 mt-5">
          <button type="button" onClick={onClose} className="flex-1 bg-slate-100 text-slate-600 text-xs font-bold py-2.5 rounded-xl hover:bg-slate-200/70 transition-colors border border-slate-200/80">취소</button>
          {isEdit && <button type="button" onClick={() => onDelete(formData.id, formData.name)} className="flex-1 bg-red-50/80 text-red-600 text-xs font-bold py-2.5 rounded-xl hover:bg-red-100/80 transition-colors border border-red-200/60">삭제</button>}
          <button type="submit" form="spaceForm" className="flex-1 bg-slate-900 text-white text-xs font-bold py-2.5 rounded-xl hover:bg-slate-800 transition-colors shadow-md">{isEdit ? '저장' : '생성'}</button>
        </div>
      </div>
    </div>
  );
};

// 에픽(프로젝트) 모달: 동적 사업부(이슈 타입) 목록 연동 + 항목 관리 바로가기
const EpicModal = ({ isOpen, onClose, formData, setFormData, onSubmit, isEdit, onDelete, spaceType, issueTypeList = DEFAULT_ISSUE_TYPES, onOpenIssueTypeManager }) => {
  if (!isOpen) return null;

  const mergedIssueTypes = Array.from(new Set([...issueTypeList, ...(formData.issueType ? [formData.issueType] : [])])).filter(Boolean);
  const issueTypeOptions = mergedIssueTypes.map(t => ({ value: t, label: t }));
  const fallbackType = mergedIssueTypes[0] ? mergedIssueTypes[0] : '아파트너 버그';

  return (
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fast-fade">
      <div className="bg-white/95 backdrop-blur-2xl rounded-2xl shadow-[0_24px_60px_rgba(15,23,42,0.22)] p-5 md:p-6 w-full max-w-[430px] border border-white/90 relative">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-extrabold text-slate-900 flex items-center tracking-tight">
            <Kanban className="w-4 h-4 mr-2 text-slate-600"/> 프로젝트 {isEdit ? '수정' : '추가'}
          </h3>
          {spaceType === 'Type 3' && onOpenIssueTypeManager && (
            <button
              type="button"
              onClick={onOpenIssueTypeManager}
              className="h-7 px-2.5 rounded-lg border border-slate-200/80 bg-slate-50 hover:bg-slate-100 text-slate-600 hover:text-slate-900 text-[11px] font-bold flex items-center gap-1 transition-colors"
            >
              <Settings2 className="w-3.5 h-3.5 text-slate-500" />
              <span>사업부/타입 관리</span>
            </button>
          )}
        </div>

        <form id="epicForm" onSubmit={(e) => { e.preventDefault(); onSubmit(formData); }} className="space-y-3.5">
          <div>
            <label className="text-xs font-semibold text-slate-500 mb-1 block">프로젝트 명</label>
            <input required value={formData.name} onChange={e=>setFormData({...formData, name: e.target.value})} className="w-full bg-slate-50/90 border border-slate-200/90 text-xs font-semibold text-slate-800 rounded-xl px-3.5 py-2.5 outline-none focus:bg-white focus:border-slate-400 shadow-inner transition-colors" placeholder="예: 전자투표 v2.4 개편 검증" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-500 mb-1 block">에픽 키 (JIRA)</label>
            <input required value={formData.epicKey} onChange={e=>setFormData({...formData, epicKey: e.target.value.trim()})} className="w-full bg-slate-50/90 border border-slate-200/90 text-xs font-semibold font-mono text-slate-800 rounded-xl px-3.5 py-2.5 outline-none focus:bg-white focus:border-slate-400 shadow-inner transition-colors" placeholder="예: QA-1205" />
          </div>
          {spaceType === 'Type 3' ? (
            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-1 block">사업부 (이슈 타입)</label>
                <CustomSelect 
                  value={formData.issueType ? formData.issueType : fallbackType} 
                  onChange={val=>setFormData({...formData, issueType: val})} 
                  options={issueTypeOptions}
                  className="w-full bg-slate-50/90 border border-slate-200/90 text-xs font-semibold rounded-xl shadow-inner min-h-[38px] flex items-center"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-1 block">상태</label>
                <CustomSelect 
                  value={formData.status} 
                  onChange={val=>setFormData({...formData, status: val})} 
                  options={[
                    {value:'예정', label:'예정'}, {value:'진행중', label:'진행중'}, 
                    {value:'HOLD', label:'HOLD'}, {value:'완료', label:'완료'}
                  ]}
                  className="w-full bg-slate-50/90 border border-slate-200/90 text-xs font-semibold rounded-xl shadow-inner min-h-[38px] flex items-center"
                />
              </div>
            </div>
          ) : (
            <div>
              <label className="text-xs font-semibold text-slate-500 mb-1 block">상태</label>
              <CustomSelect 
                value={formData.status} 
                onChange={val=>setFormData({...formData, status: val})} 
                options={[
                  {value:'예정', label:'예정'}, {value:'진행중', label:'진행중'}, 
                  {value:'HOLD', label:'HOLD'}, {value:'완료', label:'완료'}
                ]}
                className="w-full bg-slate-50/90 border border-slate-200/90 text-xs font-semibold rounded-xl shadow-inner min-h-[38px] flex items-center"
              />
            </div>
          )}
        </form>

        <div className="flex space-x-2 pt-4 border-t border-slate-100 mt-5">
          <button type="button" onClick={onClose} className="flex-1 bg-slate-100 text-slate-600 text-xs font-bold py-2.5 rounded-xl hover:bg-slate-200/70 transition-colors border border-slate-200/80">취소</button>
          {isEdit && <button type="button" onClick={() => onDelete(formData.id, formData.name)} className="flex-1 bg-red-50/80 text-red-600 text-xs font-bold py-2.5 rounded-xl hover:bg-red-100/80 transition-colors border border-red-200/60">삭제</button>}
          <button type="submit" form="epicForm" className="flex-1 bg-slate-900 text-white text-xs font-bold py-2.5 rounded-xl hover:bg-slate-800 transition-colors shadow-md">{isEdit ? '저장' : '추가'}</button>
        </div>
      </div>
    </div>
  );
};

// 사업부(JIRA 이슈 타입) 직접 추가·관리 모달
const IssueTypeManagerModal = ({ isOpen, onClose, issueTypes = [], epics = [], onAddType, onDeleteType }) => {
  const [newTypeName, setNewTypeName] = useState('');
  if (!isOpen) return null;

  const handleAdd = (e) => {
    e.preventDefault();
    const trimmed = newTypeName.trim();
    if (!trimmed) return;
    if (!issueTypes.includes(trimmed)) onAddType(trimmed);
    setNewTypeName('');
  };

  return (
    <div className="fixed inset-0 bg-slate-900/45 backdrop-blur-sm z-[90] flex items-center justify-center p-4 animate-fast-fade">
      <div className="bg-white/95 backdrop-blur-2xl rounded-2xl shadow-[0_24px_60px_rgba(15,23,42,0.25)] p-5 md:p-6 w-full max-w-[430px] border border-white/90 relative max-h-[85dvh] flex flex-col">
        <div className="mb-4 shrink-0">
          <div className="flex items-center space-x-2 mb-1">
            <span className="text-[10px] font-extrabold bg-slate-900 text-white px-2 py-0.5 rounded-full tracking-wider uppercase">JIRA ISSUE TYPES</span>
            <h3 className="text-base font-extrabold text-slate-900 tracking-tight">사업부 (이슈 타입) 관리</h3>
          </div>
          <p className="text-xs text-slate-500 font-medium">JIRA에 등록된 이슈 타입명과 정확히 일치하도록 추가해 주세요.</p>
        </div>

        <form onSubmit={handleAdd} className="flex gap-2 mb-3.5 shrink-0">
          <input
            type="text"
            value={newTypeName}
            onChange={(e) => setNewTypeName(e.target.value)}
            placeholder="새 이슈 타입 입력 (예: 신규사업 버그)..."
            className="flex-1 bg-slate-50/90 border border-slate-200/90 text-xs font-semibold text-slate-800 rounded-xl px-3.5 py-2.5 outline-none focus:bg-white focus:border-slate-400 shadow-inner transition-colors"
          />
          <button type="submit" disabled={!newTypeName.trim()} className="bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-bold px-3.5 py-2.5 rounded-xl transition-colors shadow-xs flex items-center shrink-0">
            <Plus className="w-3.5 h-3.5 mr-1" /> 추가
          </button>
        </form>

        <div className={`flex-1 overflow-y-auto space-y-1.5 pr-0.5 min-h-[180px] max-h-[300px] ${HIDE_SCROLLBAR_CLS}`}>
          {issueTypes.map((tName) => {
            const usedCount = epics.filter(ep => ep.issueType === tName).length;
            return (
              <div key={tName} className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50/80 hover:bg-white border border-slate-200/80 transition-colors">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-500 shrink-0" />
                  <span className="text-xs font-bold text-slate-800 truncate">{tName}</span>
                  {usedCount > 0 && (
                    <span className="text-[10px] font-semibold text-slate-500 bg-white px-2 py-0.5 rounded-full border border-slate-200/80 tabular-nums shrink-0">
                      프로젝트 {usedCount}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteType(tName)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors shrink-0"
                  title="신규 선택 목록에서 제외 (기존 프로젝트 기록은 보존됨)"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>

        <div className="pt-3.5 mt-4 border-t border-slate-100 flex items-center justify-between gap-2 shrink-0">
          <span className="text-[10.5px] text-slate-400 font-medium">목록에서 제거해도 기존 프로젝트의 이슈 타입은 보존됩니다.</span>
          <button type="button" onClick={onClose} className="px-4 py-2 bg-slate-900 text-white text-xs font-bold rounded-xl hover:bg-slate-800 transition-colors shadow-xs shrink-0">
            닫기
          </button>
        </div>
      </div>
    </div>
  );
};

// 스페이스 / 프로젝트 삭제 실수 방지 확인 모달
const ConfirmDeleteModal = ({ target, onCancel, onConfirm }) => {
  if (!target) return null;
  const isSpace = target.type === 'space';

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 animate-fast-fade">
      <div className="absolute inset-0 bg-slate-900/45 backdrop-blur-sm" onClick={onCancel}></div>
      <div className="relative w-full max-w-[370px] bg-white/95 backdrop-blur-2xl rounded-3xl shadow-[0_28px_60px_rgba(15,23,42,0.25)] p-7 border border-white/90 animate-scale-up text-center">
        <div className="w-14 h-14 mx-auto bg-red-50 border border-red-100 rounded-full flex items-center justify-center mb-4">
          <Trash2 className="w-6 h-6 text-red-500" />
        </div>
        <h3 className="text-lg font-extrabold text-slate-900 tracking-tight mb-1.5">
          {isSpace ? '스페이스를 삭제할까요?' : '프로젝트를 삭제할까요?'}
        </h3>
        <p className="text-xs text-slate-500 mb-6 leading-relaxed font-medium">
          <span className="font-bold text-slate-800">'{target.name ? target.name : '선택 항목'}'</span> 항목이 QA Base 목록에서 영구 삭제됩니다.<br/>
          {isSpace ? '(이력을 남기려면 삭제 대신 보관함 이동을 권장합니다)' : '(JIRA 원본 티켓은 삭제되지 않습니다)'}
        </p>
        <div className="flex space-x-2.5">
          <button type="button" onClick={onCancel} className="flex-1 bg-slate-100 text-slate-600 text-xs font-bold py-3 rounded-xl hover:bg-slate-200/70 transition-colors border border-slate-200/80">
            취소
          </button>
          <button type="button" onClick={onConfirm} className="flex-1 bg-red-500 text-white text-xs font-bold py-3 rounded-xl hover:bg-red-600 transition-colors shadow-md">
            삭제하기
          </button>
        </div>
      </div>
    </div>
  );
};

// 공통 순수 함수들 (Null 안전 가드 추가)
const getPriorityIcon = (priority) => {
  switch(priority) {
    case 'Critical': return <ChevronUp className="w-3 h-3 text-rose-600 inline mr-1" strokeWidth={3} />;
    case 'High': return <ChevronUp className="w-3 h-3 text-amber-500 inline mr-1" strokeWidth={3} />;
    case 'Medium': return <Equal className="w-3 h-3 text-yellow-500 inline mr-1" strokeWidth={3} />;
    case 'Low': return <ChevronDownIcon className="w-3 h-3 text-sky-500 inline mr-1" strokeWidth={3} />;
    default: return null;
  }
};

const getStatusBadgeClass = (status) => {
  const s = status ? String(status) : '';
  if (s.includes('완료') ? true : (s.includes('종료') ? true : s === 'Closed')) return 'bg-emerald-50 text-emerald-700 border-emerald-200/90';
  if (s.includes('REOPEN') ? true : s === '정지') return 'bg-rose-50 text-rose-700 border-rose-200/90';
  if (s.includes('진행중') ? true : s.includes('수정중')) return 'bg-sky-50 text-sky-700 border-sky-200/90';
  return 'bg-slate-100 text-slate-600 border-slate-200/90';
};

// [Virtualization] ROW_HEIGHT 56px 절대 고정 유지 + 요약(Summary) 가용 폭 100% 풀사이즈 확장
const IssueRow = React.memo(({ issue, isSelected = false, isType2, isType3, searchSummary, onSelect, onOpenJira, onTooltipEnter, onTooltipLeave }) => {
  const phenomenonText = issue.phenomenon ? issue.phenomenon : '-';
  return (
    <tr 
      className={`transition-colors group cursor-pointer ${
        isSelected ? 'bg-slate-900/[0.055]' : 'hover:bg-slate-900/[0.025]'
      }`} 
      onClick={() => onSelect(issue)}
      style={{ height: '56px' }}
    >
      {isType2 ? (
        <>
          <td className="w-px pl-3.5 pr-2 md:px-5 py-3.5 whitespace-nowrap align-middle">
            <span 
              className="text-xs font-bold font-mono text-slate-800 hover:text-sky-600 hover:underline underline-offset-2 inline-flex items-center cursor-pointer"
              onClick={(e) => { e.stopPropagation(); onOpenJira(issue.key); }}
            >
              {issue.key} <ExternalLink className="w-3 h-3 ml-1 text-slate-400 group-hover:text-slate-700 transition-colors shrink-0" />
            </span>
          </td>
          <td className="hidden md:table-cell w-px px-4 py-3.5 text-xs text-slate-400 font-mono font-medium whitespace-nowrap align-middle">{issue.date}</td>
          <td 
            className="px-2 md:px-5 py-3.5 text-xs md:text-sm font-bold text-slate-800 align-middle max-w-0 w-full"
            onMouseEnter={(e) => onTooltipEnter(e, issue.summary)}
            onMouseMove={(e) => onTooltipEnter(e, issue.summary)}
            onMouseLeave={onTooltipLeave}
          >
            <div className="truncate-summary truncate w-full"><HighlightText text={issue.summary} highlight={searchSummary} /></div>
          </td>
          <td className="hidden md:table-cell w-px px-4 py-3.5 text-xs font-semibold text-slate-700 whitespace-nowrap align-middle">
            <div className="flex items-center whitespace-nowrap">{getPriorityIcon(issue.priority)} {issue.priority}</div>
          </td>
          <td className="w-px pl-2 pr-3.5 md:px-5 py-3.5 whitespace-nowrap align-middle text-right md:text-left">
            <JiraBadge className={getStatusBadgeClass(issue.status)}>{issue.status}</JiraBadge>
          </td>
          {isType3 && (
            <>
              <td className="hidden md:table-cell w-px px-4 py-3.5 whitespace-nowrap align-middle">
                <span className="text-[10px] px-2 py-0.5 rounded-md border bg-slate-100 text-slate-700 border-slate-200/90 font-bold whitespace-nowrap">{phenomenonText}</span>
              </td>
              <td className="hidden md:table-cell w-px px-4 py-3.5 whitespace-nowrap align-middle">
                <span className={`text-[10px] px-2 py-0.5 rounded-md border font-bold whitespace-nowrap ${issue.platform === 'iOS' ? 'bg-slate-100 text-slate-700 border-slate-200' : issue.platform === 'Android' ? 'bg-sky-50 text-sky-700 border-sky-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>{issue.component}</span>
              </td>
            </>
          )}
          <td className="hidden md:table-cell w-px pl-4 pr-6 py-3.5 whitespace-nowrap align-middle">
            <span className="text-xs font-semibold text-slate-700 inline-flex items-center whitespace-nowrap"><User className="w-3 h-3 mr-1 text-slate-400 shrink-0"/> {issue.reporter}</span>
          </td>
        </>
      ) : (
        <>
          <td className="w-px pl-3.5 pr-2 md:px-5 py-3.5 whitespace-nowrap align-middle">
            <span 
              className="text-xs font-bold font-mono text-slate-800 hover:text-sky-600 hover:underline underline-offset-2 inline-flex items-center cursor-pointer"
              onClick={(e) => { e.stopPropagation(); onOpenJira(issue.key); }}
            >
              {issue.key} <ExternalLink className="w-3 h-3 ml-1 text-slate-400 group-hover:text-slate-700 transition-colors shrink-0" />
            </span>
          </td>
          <td className="w-px px-2 md:px-4 py-3.5 whitespace-nowrap align-middle">
            <JiraBadge className={getStatusBadgeClass(issue.status)}>{issue.status}</JiraBadge>
          </td>
          <td className="hidden md:table-cell w-px px-4 py-3.5 text-xs font-semibold text-slate-700 whitespace-nowrap align-middle">
            <div className="flex items-center whitespace-nowrap">{getPriorityIcon(issue.priority)} {issue.priority}</div>
          </td>
          <td className="hidden md:table-cell w-px px-4 py-3.5 whitespace-nowrap align-middle">
            <span className="text-[10px] px-2 py-0.5 rounded-md border bg-slate-100 text-slate-700 border-slate-200 font-bold whitespace-nowrap">{phenomenonText}</span>
          </td>
          <td 
            className="pl-2 pr-3.5 md:px-5 py-3.5 text-xs md:text-sm font-bold text-slate-800 align-middle max-w-0 w-full"
            onMouseEnter={(e) => onTooltipEnter(e, issue.summary)}
            onMouseMove={(e) => onTooltipEnter(e, issue.summary)}
            onMouseLeave={onTooltipLeave}
          >
            <div className="truncate-summary truncate w-full"><HighlightText text={issue.summary} highlight={searchSummary} /></div>
          </td>
          <td className="hidden md:table-cell w-px px-4 py-3.5 whitespace-nowrap align-middle">
            <span className={`text-[10px] px-2 py-0.5 rounded-md border font-bold whitespace-nowrap ${issue.platform === 'iOS' ? 'bg-slate-100 text-slate-700 border-slate-200' : issue.platform === 'Android' ? 'bg-sky-50 text-sky-700 border-sky-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>{issue.component}</span>
          </td>
          <td className="hidden md:table-cell w-px px-4 py-3.5 whitespace-nowrap align-middle">
            <span className="text-xs font-semibold text-slate-700 inline-flex items-center whitespace-nowrap"><User className="w-3 h-3 mr-1 text-slate-400 shrink-0"/> {issue.reporter}</span>
          </td>
          <td className="hidden md:table-cell w-px pl-4 pr-7 py-3.5 text-xs text-slate-400 font-mono font-medium whitespace-nowrap align-middle">{issue.date}</td>
        </>
      )}
    </tr>
  );
});

export const ProjectsDashboard = ({ user, onNavigate, onLogout, onQuit }) => {
  const [sidebarOpen, setSidebarOpen] = useState(() => typeof window !== 'undefined' ? window.innerWidth >= 768 : true);
  const [mobileHeaderCollapsed, setMobileHeaderCollapsed] = useState(false);
  const foldCooldownRef = useRef(false);

  const toggleMobileHeader = useCallback((collapsed) => {
    if (foldCooldownRef.current) return;
    foldCooldownRef.current = true;
    setMobileHeaderCollapsed(collapsed);
    setTimeout(() => { foldCooldownRef.current = false; }, 320);
  }, []);
  const [activeMenu, setActiveMenu] = useState('space'); 
  const [view, setView] = useState('spaces'); 
  
  const [activeSpace, setActiveSpace] = useState(null);
  const [activeEpic, setActiveEpic] = useState(null);
  const [epicViewType, setEpicViewType] = useState('list');
  const [epicStatusFilter, setEpicStatusFilter] = useState('All');
  const [epicIssueTypeFilter, setEpicIssueTypeFilter] = useState('All');
  const [epicSearchQuery, setEpicSearchQuery] = useState('');
  const [hideCompletedEpics, setHideCompletedEpics] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem('qa_projects_hide_done_epics') === '1';
  });
  const [spaceTab, setSpaceTab] = useState('active'); // 'active' | 'archived'
  const [presetIssueTypes, setPresetIssueTypes] = useState(DEFAULT_ISSUE_TYPES);
  const [showIssueTypeModal, setShowIssueTypeModal] = useState(false);
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState(null); // { type: 'space' | 'epic', id, name }
  const [copiedIssueKey, setCopiedIssueKey] = useState(false);
  const [autoRoutedOnce, setAutoRoutedOnce] = useState(false);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [favoriteEpics, setFavoriteEpics] = useState([]);
  
  const userDocId = user?.email || user?.uid || user?.id || user?.name || 'anonymous_user';

  // 하트(에픽 즐겨찾기) 토글 함수
  const toggleFavoriteEpic = async (epicKey) => {
    let newFavs = [...(favoriteEpics || [])]; // 방어 로직 추가
    if (newFavs.includes(epicKey)) newFavs = newFavs.filter(k => k !== epicKey);
    else newFavs.push(epicKey);

    setFavoriteEpics(newFavs);
    if (!user || userDocId === 'anonymous_user') return;
    try { await setDoc(doc(db, 'user_preferences', userDocId), { favorite_epics: newFavs }, { merge: true }); } 
    catch (error) { console.error(error); }
  };

  // 실시간 하트 데이터 불러오기
  useEffect(() => {
    if (!user || userDocId === 'anonymous_user') return;
    const unsubscribe = onSnapshot(doc(db, 'user_preferences', userDocId), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        // 파이어베이스 데이터가 배열이 아닐 경우(undefined 등) 무조건 빈 배열[]로 초기화
        setFavoriteEpics(Array.isArray(data.favorite_epics) ? data.favorite_epics : []);
      }
    });
    return () => unsubscribe();
  }, [userDocId, user]);
  
  const [issues, setIssues] = useState([]);
  const [loading, setLoading] = useState(false);
  const [jiraDomain, setJiraDomain] = useState(''); 

  const [filterStatus, setFilterStatus] = useState('All');
  const [filterPlatform, setFilterPlatform] = useState('All');
  const [filterReporter, setFilterReporter] = useState('All');
  const [filterPriority, setFilterPriority] = useState('All');
  const [filterPhenomenon, setFilterPhenomenon] = useState('All'); // ✅ 신규: 현상분류 필터 상태 추가
  
  const [searchInput, setSearchInput] = useState(''); 
  const [searchSummary, setSearchSummary] = useState(''); 
  
  const [isStatsExpanded, setIsStatsExpanded] = useState(false);
  const [isStatsModalOpen, setIsStatsModalOpen] = useState(false);
  const [statsGaugeReady, setStatsGaugeReady] = useState(false);

  useEffect(() => {
    if (!isStatsModalOpen) {
      setStatsGaugeReady(false);
      return;
    }
    let raf2;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setStatsGaugeReady(true));
    });
    return () => {
      cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
    };
  }, [isStatsModalOpen]);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const [tooltipInfo, setTooltipInfo] = useState({ visible: false, x: 0, y: 0, text: '' });
  const [selectedIssue, setSelectedIssue] = useState(null);

  const [spaces, setSpaces] = useState([]);
  const [spaceModal, setSpaceModal] = useState({ isOpen: false, isEdit: false });
  const [spaceFormData, setSpaceFormData] = useState({ id: '', name: '', epicKey: '', department: '', spaceType: 'Type 1' });

  const [epics, setEpics] = useState([]);
  const [epicModal, setEpicModal] = useState({ isOpen: false, isEdit: false });
  const [epicFormData, setEpicFormData] = useState({ id: '', spaceKey: '', name: '', epicKey: '', status: '예정', progress: 0 });

const [pendingEpicKey, setPendingEpicKey] = useState(null);

  // 1. 사이드바 즐겨찾기에서 날아온 "OPEN_EPIC" 및 "RESET_PROJECTS" 신호 수신
  useEffect(() => {
    const storedEpic = sessionStorage.getItem('qa_base_pending_epic');
    if (storedEpic) {
      setPendingEpicKey(storedEpic);
      sessionStorage.removeItem('qa_base_pending_epic');
    }

    const handleOpenEpic = (e) => {
      setPendingEpicKey(e.detail);
    };

    const handleResetProjects = () => {
      setActiveSpace(null);
      setActiveEpic(null);
      setActiveMenu('space');
      setView('spaces');
      setPendingEpicKey(null);
    };

    window.addEventListener('OPEN_EPIC', handleOpenEpic);
    window.addEventListener('RESET_PROJECTS', handleResetProjects);

    return () => {
      window.removeEventListener('OPEN_EPIC', handleOpenEpic);
      window.removeEventListener('RESET_PROJECTS', handleResetProjects);
    };
  }, []);

  // 2. 대기열 에픽 직행 처리
  useEffect(() => {
    if (pendingEpicKey && epics.length > 0) {
      const targetEpic = epics.find(ep => (ep.id === pendingEpicKey ? true : ep.epicKey === pendingEpicKey));
      if (targetEpic) {
        setActiveSpace(targetEpic.spaceKey);
        setActiveMenu('epic');
        setView('issues');
        setActiveEpic(targetEpic.epicKey);
        setAutoRoutedOnce(true);
        setPendingEpicKey(null);
      }
    }
  }, [pendingEpicKey, epics]);

  // 3. 최초 진입 시 운영 중인 스페이스가 1개(예: QA 통합 스페이스)뿐이면 즉시 해당 스페이스의 사업부 프로젝트 보드로 자동 진입
  useEffect(() => {
    if (autoRoutedOnce) return;
    if (pendingEpicKey) return;
    if (spaces.length === 0) return;

    const activeSpacesList = spaces.filter(s => !s.isArchived);
    if (activeSpacesList.length === 1 && view === 'spaces' && !activeSpace) {
      setActiveSpace(activeSpacesList[0].epicKey);
      setActiveMenu('epic');
      setView('epics');
    }
    setAutoRoutedOnce(true);
  }, [spaces, autoRoutedOnce, pendingEpicKey, view, activeSpace]);

  const currentSpaceData = spaces.find(s => s.epicKey === activeSpace);
  const isRealType2 = currentSpaceData?.spaceType === 'Type 2';
  const isType3 = currentSpaceData?.spaceType === 'Type 3';
  const isType2 = isRealType2 ? true : isType3;

  // 현재 스페이스 + 에픽 키를 함께 대조하여 중복 에픽키 혼선 방지
  const matchedCurrentEpic = useMemo(() => {
    const exact = epics.find(e => e.spaceKey === activeSpace && e.epicKey === activeEpic);
    return exact ? exact : epics.find(e => e.epicKey === activeEpic);
  }, [epics, activeSpace, activeEpic]);

  const targetIssueType = useMemo(() => {
    if (matchedCurrentEpic?.issueType) return matchedCurrentEpic.issueType;
    return isType3 ? '아파트너 버그' : (isRealType2 ? '솔루션 버그' : '개발결함');
  }, [matchedCurrentEpic, isType3, isRealType2]);

  // [Virtualization] 가상 스크롤 상태 및 참조 설정 (ROW_HEIGHT 56 고정)
  const scrollContainerRef = useRef(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(600);
  const ROW_HEIGHT = 56;
  const OVERSCAN = 10;

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchSummary(searchInput);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // 필터나 검색어가 바뀔 때 가상 스크롤 위치를 최상단(0)으로 안전하게 복귀
  useEffect(() => {
    setScrollTop(0);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [filterStatus, filterPlatform, filterReporter, filterPriority, filterPhenomenon, searchSummary]);

  // 스페이스 · 에픽 · 이슈 타입 프리셋(jira_meta/presets) 실시간 구독
  useEffect(() => {
    const spacesRef = collection(db, 'jira_spaces');
    const unsubscribeSpaces = onSnapshot(spacesRef, (snapshot) => {
      setSpaces(snapshot.docs.map(d => ({ ...d.data(), id: d.id })));
    });

    const epicsRef = collection(db, 'jira_epics');
    const unsubscribeEpics = onSnapshot(epicsRef, (snapshot) => {
      setEpics(snapshot.docs.map(d => ({ ...d.data(), id: d.id })));
    });

    const presetRef = doc(db, 'jira_meta', 'presets');
    const unsubscribePresets = onSnapshot(presetRef, (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        if (Array.isArray(data.issueTypes) && data.issueTypes.length > 0) {
          setPresetIssueTypes(data.issueTypes);
        }
      } else {
        setDoc(presetRef, { issueTypes: DEFAULT_ISSUE_TYPES }, { merge: true }).catch(err => console.error(err));
      }
    });

    return () => {
      unsubscribeSpaces();
      unsubscribeEpics();
      unsubscribePresets();
    };
  }, []);

  useEffect(() => {
    let isCancelled = false; // ✨ 뒤늦은 요청 덮어쓰기 방지 플래그

    // ✨ 조건문과 완벽하게 일치하도록 의존성 배열을 수정했습니다.
    if (view === 'issues' && activeEpic && spaces.length > 0 && epics.length > 0) {
      setSelectedIssue(null); 
      const fetchJiraIssues = async () => {
        setIssues([]); 
        setLoading(true);
        try {
          const issueTypeParam = encodeURIComponent(targetIssueType);
          const res = await fetch(`/api/jira?epicKey=${activeEpic}&issueType=${issueTypeParam}`);
          const data = await res.json();
          if (!isCancelled) {
            if (res.ok) {
              setIssues(data.issues || data); 
              setJiraDomain(data.domain || ''); 
              setScrollTop(0);
              if (scrollContainerRef.current) scrollContainerRef.current.scrollTop = 0;
            } else { 
              console.error("JIRA API 에러:", data.error); 
              setIssues([]); 
            }
          }
        } catch (error) {
          if (!isCancelled) {
            console.error("JIRA 서버 통신 에러:", error);
            setIssues([]);
          }
        } finally {
          if (!isCancelled) setLoading(false);
        }
      };
      fetchJiraIssues();
    }
    return () => { isCancelled = true; };
  }, [view, activeEpic, targetIssueType, refreshTrigger, spaces.length, epics.length]); // ✨ 치명적 버그 원인: 누락되었던 spaces.length와 epics.length 추가 완수!

  useEffect(() => {
    if (view === 'issues' && activeEpic && !loading && issues.length > 0) {
      const total = issues.length;
      const resolved = issues.filter(i => {
        if (isType2) return i.status.includes('종료') || i.status.includes('Closed');
        return i.status.includes('완료') || i.status.includes('Closed');
      }).length;
      const calcProgress = Math.round((resolved / total) * 100);

      if (matchedCurrentEpic && matchedCurrentEpic.progress !== calcProgress) {
        updateDoc(doc(db, 'jira_epics', matchedCurrentEpic.id), { progress: calcProgress })
          .catch(err => console.error("Error updating epic progress:", err));
      }
    }
  }, [issues, activeEpic, loading, matchedCurrentEpic, isType2]);

  // [Virtualization] Resize 및 폴딩 전환 시 viewport 갱신
  useEffect(() => {
    const timer = setTimeout(() => {
      if (scrollContainerRef.current) {
        setViewportHeight(scrollContainerRef.current.clientHeight);
      }
    }, 330);
    const updateViewportHeight = () => {
      if (scrollContainerRef.current) {
        setViewportHeight(scrollContainerRef.current.clientHeight);
      }
    };
    updateViewportHeight();
    window.addEventListener('resize', updateViewportHeight);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', updateViewportHeight);
    };
  }, [view, isStatsExpanded, mobileHeaderCollapsed]);

  const lastScrollTopRef = useRef(0);

  const handleScroll = useCallback((e) => {
    const st = e.target.scrollTop;
    const deltaY = st - lastScrollTopRef.current;
    lastScrollTopRef.current = st;
    setScrollTop(st);

    if (typeof window !== 'undefined' && window.innerWidth < 768 && !foldCooldownRef.current) {
      if (st > 45 && deltaY > 6 && !mobileHeaderCollapsed) {
        toggleMobileHeader(true);
      } else if (st <= 2 && deltaY < 0 && mobileHeaderCollapsed) {
        toggleMobileHeader(false);
      }
    }
  }, [mobileHeaderCollapsed, toggleMobileHeader]);

const toggleHideCompletedEpics = () => {
    setHideCompletedEpics(prev => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('qa_projects_hide_done_epics', next ? '1' : '0');
      }
      return next;
    });
  };

  const handleAddIssueType = async (newType) => {
    const next = Array.from(new Set([...presetIssueTypes, newType]));
    setPresetIssueTypes(next);
    try {
      await setDoc(doc(db, 'jira_meta', 'presets'), { issueTypes: next }, { merge: true });
    } catch (err) { console.error("이슈 타입 추가 실패:", err); }
  };

  const handleDeleteIssueType = async (targetType) => {
    const next = presetIssueTypes.filter(t => t !== targetType);
    setPresetIssueTypes(next);
    if (epicIssueTypeFilter === targetType) setEpicIssueTypeFilter('All');
    try {
      await setDoc(doc(db, 'jira_meta', 'presets'), { issueTypes: next }, { merge: true });
    } catch (err) { console.error("이슈 타입 삭제 실패:", err); }
  };

  const handleToggleSpaceArchive = async (spaceObj) => {
    try {
      await updateDoc(doc(db, 'jira_spaces', spaceObj.id), { isArchived: !spaceObj.isArchived });
    } catch (err) { console.error("스페이스 보관 상태 변경 실패:", err); }
  };

  const handleSpaceSubmit = async (data) => {
    try {
      const { id, ...saveData } = data;
      if (!saveData.spaceType) saveData.spaceType = 'Type 3';
      if (spaceModal.isEdit) await updateDoc(doc(db, 'jira_spaces', id), saveData);
      else await addDoc(collection(db, 'jira_spaces'), { ...saveData, spaceType: 'Type 3', isArchived: false });
      setSpaceModal({ isOpen: false, isEdit: false });
    } catch(err) { console.error("Error saving space", err); }
  };
  
  // 즉시 삭제 대신 확인 모달 오픈
  const handleSpaceDelete = (id, name) => {
    setConfirmDeleteTarget({ type: 'space', id, name: name ? name : spaceFormData.name });
  };

  const handleEpicSubmit = async (data) => {
    try {
      const { id, ...saveData } = data;
      if (epicModal.isEdit) await updateDoc(doc(db, 'jira_epics', id), saveData);
      else {
        saveData.spaceKey = activeSpace;
        saveData.progress = 0;
        await addDoc(collection(db, 'jira_epics'), saveData);
      }
      setEpicModal({ isOpen: false, isEdit: false });
    } catch(err) { console.error("Error saving epic", err); }
  };
  
  const handleEpicDelete = (id, name) => {
    setConfirmDeleteTarget({ type: 'epic', id, name: name ? name : epicFormData.name });
  };

  const executeConfirmedDelete = async () => {
    if (!confirmDeleteTarget) return;
    const target = confirmDeleteTarget;
    setConfirmDeleteTarget(null);

    try {
      if (target.type === 'space') {
        const deletedSpace = spaces.find(s => s.id === target.id);
        await deleteDoc(doc(db, 'jira_spaces', target.id));
        setSpaceModal({ isOpen: false, isEdit: false });
        if (deletedSpace && activeSpace === deletedSpace.epicKey) {
          setActiveSpace(null);
          setActiveEpic(null);
          setView('spaces');
        }
      } else {
        const deletedEpic = epics.find(ep => ep.id === target.id);
        await deleteDoc(doc(db, 'jira_epics', target.id));
        setEpicModal({ isOpen: false, isEdit: false });
        if (deletedEpic && activeEpic === deletedEpic.epicKey) {
          setActiveEpic(null);
          setView('epics');
        }
      }
    } catch (err) { console.error("삭제 처리 실패:", err); }
  };

  // 현재 스페이스 소속 에픽 목록 & 사업부(이슈 타입) 탭 목록 생성
  const currentSpaceEpics = useMemo(() => epics.filter(ep => ep.spaceKey === activeSpace), [epics, activeSpace]);
  const availableSpaceIssueTypes = useMemo(() => {
    const usedInSpace = currentSpaceEpics.map(ep => ep.issueType).filter(Boolean);
    return Array.from(new Set([...presetIssueTypes, ...usedInSpace]));
  }, [presetIssueTypes, currentSpaceEpics]);

  const filteredEpics = currentSpaceEpics.filter(epic => {
    if (hideCompletedEpics && epic.status === '완료' && epicStatusFilter !== '완료') return false;
    if (epicStatusFilter !== 'All' && epic.status !== epicStatusFilter) return false;
    if (isType3 && epicIssueTypeFilter !== 'All') {
      const epType = epic.issueType ? epic.issueType : '아파트너 버그';
      if (epType !== epicIssueTypeFilter) return false;
    }
    if (epicSearchQuery.trim()) {
      const q = epicSearchQuery.trim().toLowerCase();
      const inName = (epic.name ? epic.name : '').toLowerCase().includes(q);
      const inKey = (epic.epicKey ? epic.epicKey : '').toLowerCase().includes(q);
      if (!inName && !inKey) return false;
    }
    return true;
  });

  const totalIssues = issues.length;
  const statusCounts = useMemo(() => issues.reduce((acc, cur) => { acc[cur.status] = (acc[cur.status] || 0) + 1; return acc; }, {}), [issues]);
  const platformCounts = useMemo(() => issues.reduce((acc, cur) => { acc[cur.component] = (acc[cur.component] || 0) + 1; return acc; }, {}), [issues]);
  const reporterCounts = useMemo(() => issues.reduce((acc, cur) => { const k = cur.reporter ? cur.reporter : 'Unknown'; acc[k] = (acc[k] ? acc[k] : 0) + 1; return acc; }, {}), [issues]);
  const priorityCounts = useMemo(() => issues.reduce((acc, cur) => { const k = cur.priority ? cur.priority : 'Medium'; acc[k] = (acc[k] ? acc[k] : 0) + 1; return acc; }, {}), [issues]);
  const phenomenonCounts = useMemo(() => issues.reduce((acc, cur) => { const k = (cur.phenomenon && cur.phenomenon !== '-') ? cur.phenomenon : '미분류'; acc[k] = (acc[k] ? acc[k] : 0) + 1; return acc; }, {}), [issues]);

  const statusColorMap = {
    'QA 완료': 'bg-emerald-500', 'Closed': 'bg-emerald-500', '완료': 'bg-emerald-500', '종료': 'bg-emerald-500', 'Resolved': 'bg-emerald-500',
    '진행중': 'bg-sky-500', '수정중': 'bg-sky-500', 'In Progress': 'bg-sky-500',
    'REOPEN': 'bg-rose-500', '정지': 'bg-rose-500', 'Block': 'bg-rose-500',
    '작업 예정': 'bg-slate-400', 'QA 대기': 'bg-slate-400', 'Open': 'bg-slate-400', 'TBD': 'bg-amber-500'
  };
  
  const platformColorMap = { 'Android': 'bg-sky-500', 'iOS': 'bg-slate-800', 'Backend': 'bg-amber-500', 'Web': 'bg-indigo-400' };
  const priorityColorMap = { 'Critical': 'bg-rose-500', 'High': 'bg-amber-500', 'Medium': 'bg-yellow-400', 'Low': 'bg-slate-400' };

  const resolvedIssues = useMemo(() => issues.filter(i => {
    if (isType2) return i.status.includes('종료') || i.status.includes('Closed');
    return i.status.includes('완료') || i.status.includes('Closed');
  }).length, [issues, isType2]);
  
  const progressPercent = totalIssues === 0 ? 0 : Math.round((resolvedIssues / totalIssues) * 100);

  const currentEpicData = useMemo(() => epics.find(e => e.epicKey === activeEpic), [epics, activeEpic]);
  const displayProgress = loading ? (currentEpicData?.progress || 0) : progressPercent;

  const filteredIssues = useMemo(() => {
    return issues.filter(issue => {
      if (filterStatus !== 'All' && issue.status !== filterStatus) return false;
      if (filterPriority !== 'All' && issue.priority !== filterPriority) return false;
      if (filterReporter !== 'All' && issue.reporter !== filterReporter) return false; 
      
      if (isType3 ? true : !isType2) {
        if (filterPlatform !== 'All' && issue.component !== filterPlatform) return false;
        if (filterPhenomenon !== 'All' && issue.phenomenon !== filterPhenomenon) return false;
      }
      
      if (searchSummary) {
        const term = searchSummary.toLowerCase();
        const inSummary = issue.summary?.toLowerCase().includes(term);
        const targetDesc = isType2 ? issue.issueContent : issue.description;
        const inDesc = targetDesc?.toLowerCase().includes(term);
        if (!inSummary && !inDesc) return false;
      }
      return true;
    });
  }, [issues, filterStatus, filterPriority, filterReporter, filterPlatform, filterPhenomenon, isType2, isType3, searchSummary]);

  const statusOptions = useMemo(() => [{value: 'All', label: '상태 전체'}, ...Array.from(new Set(issues.map(i => i.status))).filter(Boolean).map(s => ({value: s, label: s}))], [issues]);
  const platformOptions = useMemo(() => [{value: 'All', label: '플랫폼 전체'}, ...Array.from(new Set(issues.map(i => i.component))).filter(Boolean).map(p => ({value: p, label: p}))], [issues]);
  const reporterOptions = useMemo(() => [{value: 'All', label: '보고자 전체'}, ...Array.from(new Set(issues.map(i => i.reporter))).filter(Boolean).map(p => ({value: p, label: p}))], [issues]);
  const priorityOptions = useMemo(() => [{value: 'All', label: '우선순위 전체'}, ...Array.from(new Set(issues.map(i => i.priority))).filter(Boolean).map(p => ({value: p, label: p}))], [issues]);
  const phenomenonOptions = useMemo(() => [{value: 'All', label: '현상분류 전체'}, ...Array.from(new Set(issues.map(i => i.phenomenon))).filter(v => Boolean(v) && v !== '-').map(p => ({value: p, label: p}))], [issues]);
  const handleTooltip = useCallback((e, text) => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) return;
    const textSpan = e.currentTarget.querySelector('.truncate-summary');
    if (textSpan && textSpan.scrollWidth > textSpan.clientWidth) {
      setTooltipInfo(prev => {
        if (prev.visible && prev.text === text && Math.abs(prev.x - e.clientX) < 5 && Math.abs(prev.y - e.clientY) < 5) {
          return prev;
        }
        return { visible: true, x: e.clientX, y: e.clientY, text };
      });
    } else {
      setTooltipInfo(prev => prev.visible ? { visible: false, x: 0, y: 0, text: '' } : prev);
    }
  }, []);

  const handleTooltipLeave = useCallback(() => {
    setTooltipInfo(prev => prev.visible ? { visible: false, x: 0, y: 0, text: '' } : prev);
  }, []);

  const handleOpenJiraIssue = useCallback((issueKey) => {
    if (jiraDomain && issueKey) {
      window.open(`https://${jiraDomain}/browse/${issueKey}`, '_blank');
    }
  }, [jiraDomain]);

  // [Virtualization] 가상 스크롤 데이터 계산 (startIndex, endIndex, spacer 높이)
  const totalFilteredCount = filteredIssues.length;
  const startIndex = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const endIndex = Math.min(totalFilteredCount - 1, Math.ceil((scrollTop + viewportHeight) / ROW_HEIGHT) + OVERSCAN);
  
  const visibleIssues = useMemo(() => {
    return filteredIssues.slice(startIndex, endIndex + 1);
  }, [filteredIssues, startIndex, endIndex]);

  const paddingTop = startIndex * ROW_HEIGHT;
  const paddingBottom = Math.max(0, (totalFilteredCount - 1 - endIndex) * ROW_HEIGHT);

  // ESC 키로 통계 모달 또는 이슈 상세 인스펙터 즉시 닫기
  useEffect(() => {
    if (!selectedIssue && !isStatsModalOpen) return;
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (isStatsModalOpen) setIsStatsModalOpen(false);
      else if (selectedIssue) setSelectedIssue(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedIssue, isStatsModalOpen]);

  const renderTooltip = () => {
    if (!tooltipInfo.visible) return null;
    let x = tooltipInfo.x + 15;
    let y = tooltipInfo.y + 15;
    
    if (x + 350 > window.innerWidth) x = tooltipInfo.x - 350;
    if (y + 80 > window.innerHeight) y = tooltipInfo.y - 80;
    
    return createPortal(
      <div 
        className="fixed z-[99999] px-3.5 py-2.5 bg-slate-900/95 backdrop-blur-md text-white rounded-xl shadow-[0_14px_34px_rgba(15,23,42,0.28)] pointer-events-none animate-fast-fade border border-white/10 max-w-sm"
        style={{ left: x, top: y }}
      >
        <p className="text-xs font-medium leading-relaxed whitespace-pre-wrap"><HighlightText text={tooltipInfo.text} highlight={searchSummary} /></p>
      </div>,
      document.body
    );
  };

  const baseFilterActive = filterStatus !== 'All' ? true : (filterPriority !== 'All' ? true : (filterReporter !== 'All' ? true : Boolean(searchInput)));
  const type1ExtraActive = !isType2 && (filterPlatform !== 'All' ? true : filterPhenomenon !== 'All');
  const type3ExtraActive = isType3 && (filterPlatform !== 'All' ? true : filterPhenomenon !== 'All');
  const hasFilters = baseFilterActive ? true : (type1ExtraActive ? true : type3ExtraActive);

  const userInitial = user?.name ? user.name.charAt(0) : 'U';
  const userDisplayName = user?.name ? user.name : 'User';
  const handleQuitSafe = onQuit ? onQuit : () => window.close();

  const activeSpaces = spaces.filter(s => !s.isArchived);
  const archivedSpaces = spaces.filter(s => Boolean(s.isArchived));
  const displayedSpaces = spaceTab === 'archived' ? archivedSpaces : activeSpaces;
  // 사이드바에는 운영 중인 스페이스 + (만약 현재 보관된 스페이스를 열람 중이면 그 스페이스만 임시 표시)
  const sidebarSpaces = spaces.filter(s => (!s.isArchived ? true : activeSpace === s.epicKey));

  return (
    <div className="w-screen h-[100dvh] bg-[#f8f9fa] flex flex-col overflow-hidden animate-simple-fade">
      {/* 상단 헤더 */}
      <header className="h-14 md:h-20 px-4 md:px-8 flex justify-between items-center bg-[url('/header-bg.jpg')] bg-cover bg-[length:100%_100%] shrink-0 relative z-50 shadow-[0_12px_25px_-5px_rgba(0,0,0,0.4)] md:shadow-[0_15px_30px_-5px_rgba(0,0,0,0.5)]">
        <div className="flex items-center space-x-3"></div>
        <div className="hidden md:flex items-center space-x-4">
          <div className="flex items-center space-x-2 bg-white/95 px-3 py-1.5 rounded-full border border-slate-200 shadow-sm cursor-default">
            <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_5px_rgba(16,185,129,0.5)]"></div>
            <Users className="w-4 h-4 text-slate-600" />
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

        {/* 좌측 사이드바: 매트 슬레이트 다크 캡슐 + 폰트 움찔거림 차단 + 사업부 빠른 전환 트리 */}
        <aside className={`fixed md:relative top-[104px] md:top-0 bottom-0 left-0 bg-white/95 md:bg-white/60 backdrop-blur-xl rounded-r-2xl shadow-2xl md:shadow-[-5px_0_30px_rgba(0,0,0,0.02)] transition-all duration-300 ease-in-out flex flex-col justify-between z-40 md:z-10 overflow-hidden whitespace-nowrap ${sidebarOpen ? 'w-64' : 'w-0'}`}>
          <div className={`px-4 pb-4 pt-6 md:pt-8 space-y-1 w-64 flex-1 overflow-y-auto ${HIDE_SCROLLBAR_CLS}`}>
            <div className="text-[11px] font-extrabold text-slate-400 tracking-wider mb-3 px-3">MENU</div>
            <button onClick={() => onNavigate('board')} className="w-full flex items-center space-x-3 px-3 py-2.5 rounded-xl text-slate-500 hover:bg-white/70 hover:text-slate-900 font-medium antialiased transition-colors">
              <LayoutDashboard className="w-4 h-4 shrink-0" /><span className="text-sm">Functional Board</span>
            </button>
            <div className="h-px bg-slate-200/60 my-2 mx-3"></div>
            <button
              onClick={() => { setActiveMenu('space'); setView('spaces'); setActiveSpace(null); setActiveEpic(null); setMobileHeaderCollapsed(false); if (window.innerWidth < 768) setSidebarOpen(false); }}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl font-medium antialiased transition-colors duration-200 ${
                activeMenu === 'space' && view === 'spaces' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'
              }`}
            >
              <div className="flex items-center space-x-3">
                <Server className={`w-4 h-4 shrink-0 ${activeMenu === 'space' && view === 'spaces' ? 'text-slate-300' : 'text-slate-400'}`} />
                <span className="text-sm">Space & Archive</span>
              </div>
              {archivedSpaces.length > 0 && (
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold tabular-nums ${
                  activeMenu === 'space' && view === 'spaces' ? 'bg-white/15 text-white' : 'bg-slate-900/[0.06] text-slate-500'
                }`}>
                  보관 {archivedSpaces.length}
                </span>
              )}
            </button>
            
            {/* 스페이스 -> 사업부(Type 3) 또는 에픽 계층 트리 */}
            <div className="pt-2 space-y-1">
              {sidebarSpaces.map(space => {
                const isSpaceActive = activeSpace === space.epicKey && view !== 'spaces';
                const spaceEpics = epics.filter(e => e.spaceKey === space.epicKey);
                const isSpaceType3 = space.spaceType === 'Type 3';

                return (
                  <div key={space.id} className="mb-1">
                    <button 
                      onClick={() => { setActiveSpace(space.epicKey); setEpicIssueTypeFilter('All'); setView('epics'); setActiveMenu('epic'); setMobileHeaderCollapsed(false); }} 
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl font-medium antialiased transition-colors duration-200 ${
                        isSpaceActive ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'
                      }`}
                    >
                      <div className="flex items-center overflow-hidden">
                        <Kanban className={`w-4 h-4 mr-2.5 shrink-0 ${isSpaceActive ? 'text-slate-300' : 'text-slate-400'}`} />
                        <span className="text-sm truncate" title={space.name}>{space.name}</span>
                      </div>
                      <ChevronDownIcon className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${isSpaceActive ? 'rotate-180 text-slate-300' : 'text-slate-400'}`} />
                    </button>

                    {/* Type 3 통합 스페이스일 때는 사이드바에서도 사업부(이슈 타입)를 바로 클릭해 필터링 가능 */}
                    {isSpaceActive && isSpaceType3 && (
                      <div className="mt-1.5 ml-3.5 pl-3 border-l border-slate-300/70 space-y-0.5 animate-fast-fade overflow-hidden">
                        <button
                          onClick={() => { setEpicIssueTypeFilter('All'); setView('epics'); setMobileHeaderCollapsed(false); if (window.innerWidth < 768) setSidebarOpen(false); }}
                          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium antialiased transition-colors ${
                            view === 'epics' && epicIssueTypeFilter === 'All' ? 'bg-slate-900/[0.08] text-slate-900' : 'text-slate-500 hover:bg-white/70 hover:text-slate-800'
                          }`}
                        >
                          <span className="truncate">전체 사업부</span>
                          <span className="text-[10px] font-bold text-slate-400 tabular-nums">{spaceEpics.length}</span>
                        </button>
                        {availableSpaceIssueTypes.map(iType => {
                          const countByType = spaceEpics.filter(ep => (ep.issueType ? ep.issueType : '아파트너 버그') === iType).length;
                          const isSelectedType = view === 'epics' && epicIssueTypeFilter === iType;
                          return (
                            <button
                              key={iType}
                              onClick={() => { setEpicIssueTypeFilter(iType); setView('epics'); setMobileHeaderCollapsed(false); if (window.innerWidth < 768) setSidebarOpen(false); }}
                              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium antialiased transition-colors ${
                                isSelectedType ? 'bg-slate-900/[0.08] text-slate-900' : 'text-slate-500 hover:bg-white/70 hover:text-slate-800'
                              }`}
                              title={iType}
                            >
                              <div className="flex items-center min-w-0 pr-1">
                                <span className={`w-1.5 h-1.5 rounded-full mr-2 shrink-0 ${isSelectedType ? 'bg-slate-900' : 'bg-slate-400'}`} />
                                <span className="truncate">{iType.replace(' 버그', '')}</span>
                              </div>
                              <span className="text-[10px] font-bold text-slate-400 tabular-nums shrink-0">{countByType}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Legacy(Type 1/2) 스페이스를 열었을 때는 기존 에픽 하위 트리를 그대로 유지 */}
                    {isSpaceActive && !isSpaceType3 && spaceEpics.length > 0 && (
                      <div className="mt-1.5 ml-3.5 pl-3 border-l border-slate-300/70 space-y-0.5 animate-fast-fade overflow-hidden">
                        {spaceEpics.map(epic => {
                          const isEpicActive = activeEpic === epic.epicKey && view === 'issues';
                          return (
                            <button
                              key={epic.id}
                              onClick={() => { setActiveEpic(epic.epicKey); setView('issues'); setActiveMenu('epic'); setMobileHeaderCollapsed(false); if (window.innerWidth < 768) setSidebarOpen(false); }}
                              className={`w-full flex items-center px-2.5 py-1.5 rounded-lg text-xs font-medium antialiased transition-colors ${
                                isEpicActive ? 'bg-slate-900/[0.08] text-slate-900' : 'text-slate-500 hover:bg-white/70 hover:text-slate-800'
                              }`}
                              title={epic.name}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full mr-2 shrink-0 ${epic.status === '완료' ? 'bg-emerald-500' : epic.status === '진행중' ? 'bg-sky-500' : 'bg-slate-400'}`} />
                              <span className="truncate">{epic.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          <SidebarFavorites 
            db={db} 
            user={user} 
            onNavigate={onNavigate} 
            sidebarOpen={sidebarOpen} 
            currentModule="projects" 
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
          
            {view === 'spaces' && (
            <div className="animate-fade-in h-full flex flex-col">
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-end gap-3 mb-5 md:mb-6 shrink-0">
                <div>
                  <div className="flex items-center space-x-2.5 mb-1">
                    <span className="text-[10px] font-extrabold bg-slate-900 text-white px-2.5 py-0.5 rounded-full tracking-wider uppercase">WORKSPACES</span>
                    <h1 className="text-xl md:text-2xl font-extrabold text-slate-900 tracking-tight">Space & Archive</h1>
                  </div>
                  <p className="text-xs md:text-sm text-slate-500 font-medium">현재 운영 중인 통합 QA 스페이스와 과거 프로젝트 이력 보관함을 관리합니다.</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* 운영 중 vs 이력 보관함 탭 스위치 */}
                  <div className="bg-white/85 backdrop-blur-md border border-slate-200/90 rounded-xl p-1 flex shadow-2xs">
                    <button
                      type="button"
                      onClick={() => setSpaceTab('active')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 ${
                        spaceTab === 'active' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      <span>운영 중</span>
                      <span className={`text-[10px] px-1.5 py-0.2 rounded-full tabular-nums ${spaceTab === 'active' ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-600'}`}>
                        {activeSpaces.length}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSpaceTab('archived')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 ${
                        spaceTab === 'archived' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      <Archive className="w-3.5 h-3.5" />
                      <span>이력 보관함</span>
                      <span className={`text-[10px] px-1.5 py-0.2 rounded-full tabular-nums ${spaceTab === 'archived' ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-600'}`}>
                        {archivedSpaces.length}
                      </span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowIssueTypeModal(true)}
                    className="bg-white/85 backdrop-blur-md text-slate-700 hover:bg-white border border-slate-200/90 text-xs md:text-sm font-semibold px-3.5 py-2 rounded-xl transition-colors shadow-2xs flex items-center whitespace-nowrap"
                  >
                    <Settings2 className="w-4 h-4 mr-1.5 text-slate-500" /> 사업부/타입 관리
                  </button>

                  <button
                    type="button"
                    onClick={() => { setSpaceFormData({ id: '', name: '', epicKey: '', department: '', spaceType: 'Type 3' }); setSpaceModal({isOpen: true, isEdit: false}); }}
                    className="bg-slate-900 text-white text-xs md:text-sm font-semibold px-3.5 md:px-4 py-2 rounded-xl hover:bg-slate-800 transition-colors shadow-sm flex items-center whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4 mr-1.5" /> 스페이스 생성
                  </button>
                </div>
              </div>

              <div className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-5 overflow-y-auto pb-6 ${HIDE_SCROLLBAR_CLS}`}>
                {displayedSpaces.length > 0 ? displayedSpaces.map(space => {
                  const isLegacy = space.spaceType === 'Type 1' ? true : space.spaceType === 'Type 2';
                  const spaceEpicCount = epics.filter(ep => ep.spaceKey === space.epicKey).length;

                  return (
                    <div
                      key={space.id}
                      onClick={() => { setActiveSpace(space.epicKey); setEpicIssueTypeFilter('All'); setView('epics'); setActiveMenu('epic'); }}
                      className="bg-white/85 backdrop-blur-2xl rounded-2xl p-5 md:p-6 border border-white/90 shadow-[0_10px_28px_rgba(15,23,42,0.05)] hover:shadow-[0_16px_36px_rgba(15,23,42,0.10)] hover:border-slate-300/80 hover:-translate-y-0.5 transition-all duration-200 cursor-pointer group relative"
                    >
                      <div className="absolute top-5 right-5 flex items-center space-x-1.5 md:opacity-0 md:group-hover:opacity-100 transition-opacity z-10">
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); handleToggleSpaceArchive(space); }}
                          className="p-1.5 bg-slate-50 hover:bg-slate-900 text-slate-500 hover:text-white rounded-lg transition-colors border border-slate-200/80 shadow-2xs"
                          title={space.isArchived ? '운영 중으로 복원' : '이력 보관함으로 이동'}
                        >
                          {space.isArchived ? <ArchiveRestore className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); setSpaceFormData(space); setSpaceModal({isOpen: true, isEdit: true}); }}
                          className="p-1.5 bg-slate-50 hover:bg-slate-200/80 text-slate-600 rounded-lg transition-colors border border-slate-200/80 shadow-2xs"
                          title="스페이스 정보 수정"
                        >
                          <Edit className="w-3.5 h-3.5"/>
                        </button>
                      </div>

                      <div className="w-11 h-11 bg-slate-900 text-white rounded-xl flex items-center justify-center mb-4 shadow-sm">
                        <Server className="w-5 h-5" strokeWidth={1.8} />
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 mb-2 pr-14">
                        <span className="text-[10px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md border border-slate-200/90 font-bold font-mono">{space.epicKey}</span>
                        {isLegacy && (
                          <span className="text-[10px] px-2 py-0.5 rounded-md border font-bold bg-amber-50 text-amber-700 border-amber-200/80">
                            LEGACY · {space.spaceType === 'Type 2' ? '솔루션 버그' : '개발결함'}
                          </span>
                        )}
                        {space.isArchived && (
                          <span className="text-[10px] px-2 py-0.5 rounded-md border font-bold bg-slate-100 text-slate-500 border-slate-200">
                            보관됨
                          </span>
                        )}
                      </div>

                      <h3 className="text-lg font-extrabold text-slate-900 tracking-tight mb-3 pr-4 truncate" title={space.name}>{space.name}</h3>

                      <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs font-semibold text-slate-500">
                        <span>{space.department}</span>
                        <span className="font-bold text-slate-700 tabular-nums">프로젝트 {spaceEpicCount}개</span>
                      </div>
                    </div>
                  );
                }) : (
                  <div className="col-span-full text-center py-16 text-slate-400 text-xs font-semibold bg-white/75 backdrop-blur-xl rounded-2xl border border-dashed border-slate-200">
                    {spaceTab === 'archived' ? '이력 보관함에 이동된 스페이스가 없습니다.' : '운영 중인 스페이스가 없습니다. 우측 상단에서 새 스페이스를 생성해 주세요.'}
                  </div>
                )}
              </div>
            </div>
          )}

            {view === 'epics' && (
            <div className="animate-fade-in h-full flex flex-col">
              {/* 상단 타이틀 & 액션 버튼 (드롭다운이 아래 탭 독 위로 뜨도록 z-30 부여) */}
              <div className="relative z-30 flex flex-col sm:flex-row sm:justify-between sm:items-end gap-3 mb-4 md:mb-5 shrink-0">
                <div>
                  <div className="flex items-center space-x-2.5 mb-1">
                    <button onClick={() => { setView('spaces'); setActiveSpace(null); setActiveMenu('space'); }} className="md:hidden p-1 bg-white border border-slate-200 rounded-lg text-slate-500 shadow-2xs"><ChevronLeft className="w-4 h-4"/></button>
                    <span className="bg-slate-900 text-white text-[10px] font-extrabold font-mono px-2.5 py-0.5 rounded-full tracking-wider uppercase">{activeSpace}</span>
                    {currentSpaceData?.isArchived && (
                      <span className="bg-amber-50 text-amber-700 border border-amber-200/80 text-[10px] font-bold px-2 py-0.5 rounded-md">보관된 스페이스</span>
                    )}
                    <h1 className="text-xl md:text-2xl font-extrabold text-slate-900 tracking-tight">
                      {currentSpaceData?.name ? currentSpaceData.name : 'Project Board'}
                    </h1>
                  </div>
                  <p className="text-xs md:text-sm text-slate-500 font-medium">
                    {isType3 ? '사업부(이슈 타입)를 선택하여 프로젝트를 필터링하거나 새 에픽을 등록하세요.' : '추적할 프로젝트(에픽)를 선택하거나 새로 등록하세요.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* 에픽 검색창 */}
                  <div className="relative flex items-center flex-1 sm:flex-none">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
                    <input
                      type="text"
                      value={epicSearchQuery}
                      onChange={(e) => setEpicSearchQuery(e.target.value)}
                      placeholder="프로젝트, 에픽 키 검색..."
                      className="w-full sm:w-44 md:w-52 pl-8 pr-7 py-2 bg-white/85 backdrop-blur-md border border-slate-200/90 rounded-xl text-xs font-semibold text-slate-800 placeholder:text-slate-400 outline-none focus:bg-white focus:border-slate-400 shadow-2xs transition-colors"
                    />
                    {epicSearchQuery && (
                      <button type="button" onClick={() => setEpicSearchQuery('')} className="absolute right-2 p-0.5 text-slate-400 hover:text-slate-700 rounded-full">
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  {/* 상태 필터 */}
                  <CustomSelect
                    value={epicStatusFilter}
                    onChange={setEpicStatusFilter}
                    options={[
                      { value: 'All', label: '상태 전체' },
                      { value: '예정', label: '예정' },
                      { value: '진행중', label: '진행중' },
                      { value: 'HOLD', label: 'HOLD' },
                      { value: '완료', label: '완료' }
                    ]}
                    className="bg-white/85 backdrop-blur-md border border-slate-200/90 rounded-xl text-xs font-bold text-slate-700 shadow-2xs min-w-[96px] py-0.5"
                  />

                  {/* 완료 숨김 토글 */}
                  <button
                    type="button"
                    onClick={toggleHideCompletedEpics}
                    className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors shadow-2xs flex items-center gap-1.5 whitespace-nowrap ${
                      hideCompletedEpics
                        ? 'bg-slate-900 text-white border-slate-900 hover:bg-slate-800'
                        : 'bg-white/85 backdrop-blur-md text-slate-600 border-slate-200/90 hover:bg-white'
                    }`}
                  >
                    {hideCompletedEpics ? <EyeOff className="w-3.5 h-3.5 text-slate-300" /> : <Eye className="w-3.5 h-3.5 text-slate-400" />}
                    <span>완료 숨김</span>
                  </button>

                  {/* 그리드 / 리스트 뷰 토글 */}
                  <div className="bg-white/85 backdrop-blur-md border border-slate-200/90 rounded-xl p-1 flex shadow-2xs">
                    <button onClick={() => setEpicViewType('grid')} className={`p-1.5 rounded-lg transition-colors ${epicViewType === 'grid' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-400 hover:text-slate-700'}`} title="카드 뷰"><Grid className="w-4 h-4" /></button>
                    <button onClick={() => setEpicViewType('list')} className={`p-1.5 rounded-lg transition-colors ${epicViewType === 'list' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-400 hover:text-slate-700'}`} title="리스트 뷰"><List className="w-4 h-4" /></button>
                  </div>

                  {/* 프로젝트 추가 (현재 선택된 사업부 탭이 있으면 기본값으로 자동 주입) */}
                  <button
                    type="button"
                    onClick={() => {
                      const defaultNewType = isType3
                        ? (epicIssueTypeFilter !== 'All' ? epicIssueTypeFilter : (presetIssueTypes[0] ? presetIssueTypes[0] : '아파트너 버그'))
                        : '개발결함';
                      setEpicFormData({ id: '', spaceKey: activeSpace, name: '', epicKey: '', status: '예정', progress: 0, issueType: defaultNewType });
                      setEpicModal({isOpen: true, isEdit: false});
                    }}
                    className="ml-auto sm:ml-0 bg-slate-900 text-white text-xs md:text-sm font-semibold px-3.5 md:px-4 py-2 rounded-xl hover:bg-slate-800 transition-colors shadow-sm flex items-center whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4 mr-1" /> 프로젝트 추가
                  </button>
                </div>
              </div>

              {/* Type 3 통합 스페이스 전용: 사업부(이슈 타입) 원클릭 선택 탭 독 */}
              {isType3 && (
                <div className={`relative z-10 flex items-center justify-between gap-2 bg-white/75 backdrop-blur-2xl p-2 rounded-2xl border border-white/90 shadow-[0_8px_24px_rgba(15,23,42,0.04)] mb-4 md:mb-5 shrink-0 overflow-x-auto ${HIDE_SCROLLBAR_CLS}`}>                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEpicIssueTypeFilter('All')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                        epicIssueTypeFilter === 'All' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-900/[0.05] hover:text-slate-900'
                      }`}
                    >
                      <span>전체 사업부</span>
                      <span className={`text-[10px] px-1.5 py-0.2 rounded-full tabular-nums ${epicIssueTypeFilter === 'All' ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-600'}`}>
                        {currentSpaceEpics.filter(ep => !(hideCompletedEpics && ep.status === '완료')).length}
                      </span>
                    </button>

                    {availableSpaceIssueTypes.map(iType => {
                      const isTabActive = epicIssueTypeFilter === iType;
                      const tabCount = currentSpaceEpics.filter(ep => {
                        if (hideCompletedEpics && ep.status === '완료') return false;
                        const epType = ep.issueType ? ep.issueType : '아파트너 버그';
                        return epType === iType;
                      }).length;

                      return (
                        <button
                          key={iType}
                          type="button"
                          onClick={() => setEpicIssueTypeFilter(iType)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                            isTabActive ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-900/[0.05] hover:text-slate-900'
                          }`}
                        >
                          <span>{iType.replace(' 버그', '')}</span>
                          <span className={`text-[10px] px-1.5 py-0.2 rounded-full tabular-nums ${isTabActive ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-600'}`}>
                            {tabCount}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowIssueTypeModal(true)}
                    className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors flex items-center gap-1 whitespace-nowrap shrink-0"
                    title="사업부 (이슈 타입) 항목 추가 및 관리"
                  >
                    <Settings2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">사업부 관리</span>
                  </button>
                </div>
              )}

              {epicViewType === 'grid' ? (
                <div className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-5 overflow-y-auto pb-6 ${HIDE_SCROLLBAR_CLS}`}>
                  {filteredEpics.length > 0 ? filteredEpics.map(epic => {
                    const favArr = favoriteEpics ? favoriteEpics : [];
                    const isFav = favArr.includes(epic.id) ? true : favArr.includes(epic.epicKey);
                    const epProgress = epic.progress ? epic.progress : 0;
                    const statusCls = epic.status === '완료'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200/90'
                      : epic.status === '진행중'
                      ? 'bg-sky-50 text-sky-700 border-sky-200/90'
                      : epic.status === 'HOLD'
                      ? 'bg-amber-50 text-amber-700 border-amber-200/90'
                      : 'bg-slate-100 text-slate-600 border-slate-200/90';

                    return (
                      <div key={epic.id} onClick={() => { setActiveEpic(epic.epicKey); setView('issues'); setMobileHeaderCollapsed(false); }} className="bg-white/90 backdrop-blur-xl rounded-2xl p-5 border border-white/90 shadow-[0_8px_24px_rgba(15,23,42,0.04)] hover:shadow-[0_14px_32px_rgba(15,23,42,0.09)] hover:border-slate-300/80 hover:-translate-y-0.5 transition-all duration-200 cursor-pointer group relative">
                        <div className="absolute top-4 right-4 flex space-x-1.5 md:opacity-0 md:group-hover:opacity-100 transition-opacity z-10">
                          <button onClick={(e) => { e.stopPropagation(); setEpicFormData(epic); setEpicModal({isOpen: true, isEdit: true}); }} className="p-1.5 bg-slate-50 text-slate-600 rounded-lg hover:bg-slate-200/80 transition-colors border border-slate-200/80 shadow-2xs">
                            <Edit className="w-3.5 h-3.5"/>
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 mb-3.5 pr-9">
                          <span className={`text-[10px] px-2 py-0.5 rounded-md border font-bold ${statusCls}`}>{epic.status}</span>
                          {isType3 && (
                            <span className="text-[10px] px-2 py-0.5 rounded-md border bg-slate-900/[0.04] text-slate-700 border-slate-200/80 font-bold">
                              {(epic.issueType ? epic.issueType : '아파트너 버그').replace(' 버그', '')}
                            </span>
                          )}
                          <span className="text-[11px] font-bold font-mono text-slate-400">{epic.epicKey}</span>
                        </div>
                        
                        <div className="flex items-center mb-3">
                          <h3 className="text-base font-extrabold text-slate-900 tracking-tight truncate" title={epic.name}>{epic.name}</h3>
                          <button onClick={(e) => { e.stopPropagation(); toggleFavoriteEpic(epic.id); }} className="ml-2 flex items-center justify-center transition-transform hover:scale-110 active:scale-95 focus:outline-none shrink-0" title="사이드바 즐겨찾기 고정">
                            <CheckCircle2 
                              className={`w-[18px] h-[18px] transition-colors ${isFav ? 'text-slate-900 fill-slate-200' : 'text-slate-300 hover:text-slate-500'}`} 
                              strokeWidth={2.3} 
                            />
                          </button>
                        </div>

                        <div className="w-full bg-slate-100 rounded-full h-1.5 mb-2 mt-3 overflow-hidden">
                          <div className={`h-1.5 rounded-full transition-all duration-700 ${epProgress === 100 ? 'bg-emerald-500' : 'bg-slate-900'}`} style={{width: `${epProgress}%`}}></div>
                        </div>
                        <div className="flex justify-between text-[11px] font-semibold text-slate-500 tabular-nums">
                          <span>QA 검증 진행률</span><span className="font-bold text-slate-800">{epProgress}%</span>
                        </div>
                      </div>
                    );
                  }) : (
                    <div className="col-span-full text-center py-16 text-slate-400 text-xs font-semibold bg-white/75 backdrop-blur-xl rounded-2xl border border-dashed border-slate-200">
                      조건에 해당하는 프로젝트(에픽)가 없습니다.
                    </div>
                  )}
                </div>
              ) : (
                <div className={`flex flex-col space-y-2.5 overflow-y-auto pb-6 max-w-6xl w-full ${HIDE_SCROLLBAR_CLS}`}>
                  {filteredEpics.length > 0 ? filteredEpics.map(epic => {
                    const favArr = favoriteEpics ? favoriteEpics : [];
                    const isFav = favArr.includes(epic.id) ? true : favArr.includes(epic.epicKey);
                    const epProgress = epic.progress ? epic.progress : 0;
                    const statusCls = epic.status === '완료'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200/90'
                      : epic.status === '진행중'
                      ? 'bg-sky-50 text-sky-700 border-sky-200/90'
                      : epic.status === 'HOLD'
                      ? 'bg-amber-50 text-amber-700 border-amber-200/90'
                      : 'bg-slate-100 text-slate-600 border-slate-200/90';

                    return (
                      <div key={epic.id} onClick={() => { setActiveEpic(epic.epicKey); setView('issues'); setMobileHeaderCollapsed(false); }} className="bg-white/90 backdrop-blur-xl rounded-2xl px-4 py-3.5 border border-white/90 shadow-[0_4px_14px_rgba(15,23,42,0.03)] hover:shadow-[0_10px_24px_rgba(15,23,42,0.07)] hover:border-slate-300/90 cursor-pointer transition-all duration-200 group relative flex flex-col md:flex-row md:items-center md:justify-between gap-2.5 md:gap-0 hover:-translate-y-0.5">
                        {/* 1. 좌측: 상태 · 사업부 · 에픽 키 */}
                        <div className="flex items-center justify-between md:justify-start md:space-x-2.5 md:w-64 shrink-0">
                          <div className="flex items-center space-x-2">
                            <span className={`text-[10px] px-2 py-0.5 rounded-md border font-bold whitespace-nowrap ${statusCls}`}>{epic.status}</span>
                            {isType3 && (
                              <span className="text-[10px] px-2 py-0.5 rounded-md border bg-slate-900/[0.04] text-slate-700 border-slate-200/80 font-bold whitespace-nowrap">
                                {(epic.issueType ? epic.issueType : '아파트너 버그').replace(' 버그', '')}
                              </span>
                            )}
                            <span className="text-xs font-bold font-mono text-slate-400 whitespace-nowrap">{epic.epicKey}</span>
                          </div>
                          <button onClick={(e) => { e.stopPropagation(); setEpicFormData(epic); setEpicModal({isOpen: true, isEdit: true}); }} className="md:hidden p-1 text-slate-400 hover:text-slate-900 rounded">
                            <Edit className="w-4 h-4"/>
                          </button>
                        </div>

                        {/* 2. 중앙: 프로젝트 명과 즐겨찾기 */}
                        <div className="flex items-center flex-1 min-w-0 md:px-4">
                          <h3 className="text-sm md:text-[15px] font-extrabold text-slate-900 tracking-tight truncate mr-2" title={epic.name}>{epic.name}</h3>
                          <button onClick={(e) => { e.stopPropagation(); toggleFavoriteEpic(epic.id); }} className="flex items-center justify-center transition-transform hover:scale-110 active:scale-95 focus:outline-none shrink-0" title="사이드바 즐겨찾기 고정">
                            <CheckCircle2 className={`w-[18px] h-[18px] transition-colors ${isFav ? 'text-slate-900 fill-slate-200' : 'text-slate-300 hover:text-slate-500'}`} strokeWidth={2.3} />
                          </button>
                        </div>

                        {/* 3. 우측: 진행률 바 & 수정 버튼 */}
                        <div className="flex items-center justify-end md:space-x-5 md:w-56 shrink-0">
                          <div className="flex flex-col w-full md:w-32">
                            <div className="flex justify-between text-[10px] font-bold text-slate-500 mb-1 tabular-nums">
                              <span>진행률</span><span className="text-slate-800">{epProgress}%</span>
                            </div>
                            <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                              <div className={`h-1.5 rounded-full transition-all duration-700 ${epProgress === 100 ? 'bg-emerald-500' : 'bg-slate-900'}`} style={{width: `${epProgress}%`}}></div>
                            </div>
                          </div>
                          <div className="hidden md:flex w-8 justify-end">
                            <button onClick={(e) => { e.stopPropagation(); setEpicFormData(epic); setEpicModal({isOpen: true, isEdit: true}); }} className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors opacity-0 group-hover:opacity-100 border border-transparent group-hover:border-slate-200/80">
                              <Edit className="w-3.5 h-3.5"/>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  }) : (
                    <div className="text-center py-16 text-slate-400 text-xs font-semibold bg-white/75 backdrop-blur-xl rounded-2xl border border-dashed border-slate-200">
                      조건에 해당하는 프로젝트(에픽)가 없습니다.
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

{view === 'issues' && (
            <div className="animate-fade-in h-full flex flex-col">
              {/* 모바일 스크롤 폴딩 시 나타나는 초슬림 요약 바 */}
              <div className={`md:hidden grid transition-[grid-template-rows,opacity,margin] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] shrink-0 ${mobileHeaderCollapsed ? 'grid-rows-[1fr] opacity-100 mb-2.5' : 'grid-rows-[0fr] opacity-0 mb-0 pointer-events-none'}`}>
                <div className="overflow-hidden">
                  <div
                    onClick={() => toggleMobileHeader(false)}
                    className="flex items-center justify-between bg-white/95 backdrop-blur-xl px-3 py-2 rounded-xl border border-white/90 shadow-sm cursor-pointer"
                  >
                    <div className="flex items-center space-x-2 min-w-0 pr-2">
                      <button
                        onClick={(e) => { e.stopPropagation(); setView('epics'); setMobileHeaderCollapsed(false); }}
                        className="p-1 bg-slate-100 border border-slate-200 rounded-lg text-slate-600 shrink-0"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-[11px] font-extrabold font-mono text-slate-900 shrink-0">{activeEpic}</span>
                      <span className="text-slate-300">|</span>
                      <span className="text-[11px] font-bold text-slate-700 tabular-nums shrink-0">{filteredIssues.length}건</span>
                      <span className="text-[11px] font-bold text-emerald-600 tabular-nums shrink-0">완료 {displayProgress}%</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setIsStatsModalOpen(true); }}
                        className="px-2 py-1 rounded-lg bg-slate-900 text-white text-[10.5px] font-bold flex items-center gap-1"
                      >
                        <BarChart3 className="w-3 h-3" /> 통계
                      </button>
                      <ChevronDownIcon className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                  </div>
                </div>
              </div>

              {/* 에픽 타이틀 & 진행률 바 + 우측 시네마틱 통계 브리핑 / 동기화 컨트롤 독 */}
              <div className={`grid md:block transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] shrink-0 will-change-[grid-template-rows] ${mobileHeaderCollapsed ? 'grid-rows-[0fr] opacity-0 pointer-events-none md:opacity-100 md:pointer-events-auto' : 'grid-rows-[1fr] opacity-100'}`}>
                <div className="overflow-hidden md:overflow-visible">
                  <div className="flex flex-col md:flex-row md:justify-between md:items-end gap-3 mb-3.5 md:mb-4 shrink-0">
                    <div className="min-w-0">
                      <div className="flex items-center space-x-2 md:space-x-2.5 mb-2">
                        <button onClick={() => setView('epics')} className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors bg-white/90 border border-slate-200/90 shadow-2xs shrink-0"><ChevronLeft className="w-4 h-4"/></button>
                        <span className="bg-slate-900 text-white text-[10.5px] font-extrabold font-mono px-2.5 py-0.5 rounded-full shrink-0">{activeEpic ? activeEpic : activeSpace}</span>
                        {isType3 && (
                          <span className="bg-white/90 text-slate-700 text-[10.5px] font-bold px-2 py-0.5 rounded-md border border-slate-200/90 shrink-0">
                            {targetIssueType}
                          </span>
                        )}
                        <h1 className="text-lg md:text-2xl font-extrabold text-slate-900 tracking-tight truncate">
                          {matchedCurrentEpic?.name ? matchedCurrentEpic.name : (isType2 ? '솔루션 버그 추적 보드' : '개발결함 추적 보드')}
                        </h1>
                      </div>
                      <div className="flex items-center space-x-2.5">
                        <div className="flex-1 max-w-[200px] md:max-w-none md:w-64 bg-white/90 rounded-full h-2 shadow-inner border border-slate-200/80 overflow-hidden relative">
                          <div className={`h-full rounded-full transition-all duration-700 ${displayProgress === 100 ? 'bg-emerald-500' : 'bg-slate-900'}`} style={{ width: `${displayProgress}%` }}></div>
                        </div>
                        <span className="text-xs font-bold text-slate-600 tabular-nums shrink-0">
                          QA 완료율 {displayProgress}% <span className="text-slate-400 font-semibold ml-1">({resolvedIssues}/{totalIssues})</span>
                        </span>
                      </div>
                    </div>

                    {/* 우측 시네마틱 액션 독: 플랫폼 배지(Type1) + 동기화 + 통계 브리핑 모달 버튼 */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {!isType2 && (
                        <div className="bg-white/85 backdrop-blur-md border border-slate-200/90 rounded-xl py-1.5 px-3 flex shadow-2xs items-center space-x-3">
                          <span className="flex items-center text-[10.5px] font-bold text-slate-700 whitespace-nowrap tabular-nums"><div className="w-2 h-2 rounded-full bg-sky-500 mr-1.5"></div>Android ({issues.filter(i=>i.platform==='Android').length})</span>
                          <span className="flex items-center text-[10.5px] font-bold text-slate-700 whitespace-nowrap tabular-nums"><div className="w-2 h-2 rounded-full bg-slate-800 mr-1.5"></div>iOS ({issues.filter(i=>i.platform==='iOS').length})</span>
                          <span className="flex items-center text-[10.5px] font-bold text-slate-700 whitespace-nowrap tabular-nums"><div className="w-2 h-2 rounded-full bg-amber-500 mr-1.5"></div>Backend ({issues.filter(i=>i.platform==='Backend').length})</span>
                        </div>
                      )}

                      <button 
                        type="button"
                        onClick={() => setRefreshTrigger(prev => prev + 1)}
                        disabled={loading}
                        className="px-3.5 py-2 rounded-xl bg-white/90 hover:bg-white border border-slate-200/90 text-xs font-bold text-slate-700 hover:text-slate-900 shadow-2xs flex items-center gap-1.5 transition-all active:scale-95 disabled:opacity-50"
                        title="JIRA 최신 데이터로 새로고침"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${loading ? 'animate-spin' : ''}`} />
                        <span>동기화</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsStatsModalOpen(true)}
                        disabled={loading}
                        className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-[0_8px_20px_-4px_rgba(15,23,42,0.35)] border border-slate-800 flex items-center gap-2 transition-all hover:-translate-y-0.5 active:translate-y-0 active:scale-95 disabled:opacity-40 cursor-pointer"
                        title="결함 통계 대시보드 열기"
                      >
                        <BarChart3 className="w-3.5 h-3.5 text-emerald-400" />
                        <span>통계 브리핑</span>
                        <span className="px-1.5 py-0.2 rounded-full bg-white/15 text-[10px] font-extrabold font-mono tabular-nums text-slate-200">
                          {totalIssues}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {loading ? (
                <div className="flex-1 bg-white/85 backdrop-blur-2xl rounded-2xl border border-white/90 shadow-[0_12px_36px_rgba(15,23,42,0.06)] flex flex-col items-center justify-center p-6 text-center animate-fade-in relative overflow-hidden">
                  <div className="relative z-10 flex flex-col items-center">
                    <div className="relative mb-6 flex items-center justify-center w-18 h-18 md:w-20 md:h-20">
                      <div className="absolute inset-0 border-[3px] border-slate-200/80 rounded-full"></div>
                      <div className="absolute inset-0 border-[3px] border-slate-900 rounded-full border-t-transparent animate-spin"></div>
                      <Server className="w-6 h-6 md:w-7 md:h-7 text-slate-800 animate-pulse" />
                    </div>
                    <h3 className="text-base md:text-lg font-extrabold text-slate-900 mb-1.5 tracking-tight">JIRA 실시간 동기화 중</h3>
                    <p className="text-xs text-slate-500 font-medium">해당 에픽의 하위 결함 티켓을 불러오고 있습니다...</p>
                  </div>
                </div>
              ) : (
                <>
                  {/* 다중 필터 바 (상단 통계 폴딩 공간을 걷어내어 리스트 가시 영역 극대화) */}
                  <div className={`grid md:block transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] shrink-0 relative z-30 will-change-[grid-template-rows] ${mobileHeaderCollapsed ? 'grid-rows-[0fr] opacity-0 pointer-events-none md:opacity-100 md:pointer-events-auto' : 'grid-rows-[1fr] opacity-100'}`}>
                    <div className={mobileHeaderCollapsed ? 'overflow-hidden md:overflow-visible' : 'overflow-visible'}>
                      <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 bg-white/90 backdrop-blur-xl p-3 md:px-4 rounded-t-2xl border border-slate-200/90 border-b-0 shrink-0 relative z-20">
                        <div className="flex flex-wrap lg:flex-nowrap items-center gap-2 lg:gap-0 lg:space-x-2.5 flex-1 min-w-0">
                          <Filter className="hidden lg:block w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <div className="hidden lg:block w-px h-4 bg-slate-200 mx-1"></div>
                          <CustomSelect value={filterStatus} onChange={setFilterStatus} options={statusOptions} className="bg-slate-50/90 lg:bg-transparent border lg:border-0 border-slate-200/90 text-xs font-semibold text-slate-700 outline-none flex-1 min-w-[105px] lg:flex-none lg:w-32 hover:bg-slate-100/80 rounded-lg transition-colors" />
                          <div className="hidden lg:block w-px h-4 bg-slate-200 mx-1"></div>
                          {(isType3 ? true : !isType2) && (
                            <>
                              <CustomSelect value={filterPlatform} onChange={setFilterPlatform} options={platformOptions} className="bg-slate-50/90 lg:bg-transparent border lg:border-0 border-slate-200/90 text-xs font-semibold text-slate-700 outline-none flex-1 min-w-[105px] lg:flex-none lg:w-32 hover:bg-slate-100/80 rounded-lg transition-colors" />
                              <div className="hidden lg:block w-px h-4 bg-slate-200 mx-1"></div>
                              <CustomSelect value={filterPhenomenon} onChange={setFilterPhenomenon} options={phenomenonOptions} className="bg-slate-50/90 lg:bg-transparent border lg:border-0 border-slate-200/90 text-xs font-semibold text-slate-700 outline-none flex-1 min-w-[105px] lg:flex-none lg:w-34 hover:bg-slate-100/80 rounded-lg transition-colors" />
                              <div className="hidden lg:block w-px h-4 bg-slate-200 mx-1"></div>
                            </>
                          )}
                          <CustomSelect value={filterReporter} onChange={setFilterReporter} options={reporterOptions} className="bg-slate-50/90 lg:bg-transparent border lg:border-0 border-slate-200/90 text-xs font-semibold text-slate-700 outline-none flex-1 min-w-[105px] lg:flex-none lg:w-32 hover:bg-slate-100/80 rounded-lg transition-colors" />
                          <div className="hidden lg:block w-px h-4 bg-slate-200 mx-1"></div>
                          <CustomSelect value={filterPriority} onChange={setFilterPriority} options={priorityOptions} className="bg-slate-50/90 lg:bg-transparent border lg:border-0 border-slate-200/90 text-xs font-semibold text-slate-700 outline-none flex-1 min-w-[105px] lg:flex-none lg:w-32 hover:bg-slate-100/80 rounded-lg transition-colors" />
                          <div className="hidden lg:block w-px h-4 bg-slate-200 mx-1"></div>
                          <div className="flex items-center bg-slate-50/90 border border-slate-200/90 rounded-xl px-3 py-1.5 transition-colors focus-within:bg-white focus-within:border-slate-400 relative w-full sm:w-auto flex-1 lg:flex-none">
                            <Search className="w-3.5 h-3.5 text-slate-400 mr-2 shrink-0" />
                            <input
                              type="text"
                              placeholder="요약/설명 검색..."
                              value={searchInput}
                              onChange={e=>setSearchInput(e.target.value)}
                              onFocus={(e) => {
                                if (typeof window !== 'undefined' && window.innerWidth < 768) {
                                  setTimeout(() => e.target.scrollIntoView({ behavior: 'smooth', block: 'center' }), 250);
                                }
                              }}
                              className="text-xs font-medium bg-transparent outline-none w-full lg:w-52 placeholder:text-slate-400 text-slate-800 pr-6"
                            />
                            {searchInput && (
                              <button onClick={() => { setSearchInput(''); setSearchSummary(''); }} className="absolute right-2 p-0.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 rounded-full transition-colors flex items-center justify-center">
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                          {hasFilters && (
                            <button onClick={() => { setFilterStatus('All'); setFilterPlatform('All'); setFilterPhenomenon('All'); setFilterReporter('All'); setFilterPriority('All'); setSearchInput(''); setSearchSummary(''); }} className="text-[11px] text-slate-500 hover:text-slate-900 underline ml-1 font-semibold whitespace-nowrap">초기화</button>
                          )}
                        </div>

                        <span className="hidden xl:inline-flex items-center text-[11px] font-bold text-slate-400 tabular-nums shrink-0 pl-2">
                          조회 <span className="text-slate-800 mx-1">{filteredIssues.length}</span> / {totalIssues}건
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* 시네마틱 통계 브리핑 모달 (와이드 대시보드 스케일업) */}
                  {isStatsModalOpen && createPortal(
                    <div
                      onClick={() => setIsStatsModalOpen(false)}
                      className="fixed inset-0 z-[9980] bg-slate-900/50 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 md:p-10 animate-fast-fade"
                    >
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="relative w-[95vw] max-w-6xl max-h-[90dvh] bg-white/95 backdrop-blur-2xl rounded-3xl shadow-[0_36px_80px_-12px_rgba(15,23,42,0.38)] border border-white/90 flex flex-col overflow-hidden animate-scale-up"
                      >
                        {/* 모달 상단 헤더 */}
                        <div className="px-6 sm:px-8 py-5 border-b border-slate-200/80 bg-gradient-to-b from-slate-50/95 to-white/80 flex items-center justify-between gap-4 shrink-0">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2.5 mb-1.5">
                              <span className="px-2.5 py-0.5 rounded-full bg-slate-900 text-white text-[11px] font-extrabold font-mono tracking-wider uppercase">
                                {activeEpic ? activeEpic : activeSpace}
                              </span>
                              {isType3 && (
                                <span className="px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200/90 text-[11px] font-bold">
                                  {targetIssueType}
                                </span>
                              )}
                              <span className="hidden sm:inline text-[11px] font-extrabold text-slate-400 uppercase tracking-widest">
                                ANALYTICS BRIEFING
                              </span>
                            </div>
                            <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight truncate">
                              {matchedCurrentEpic?.name ? matchedCurrentEpic.name : '프로젝트 결함 통계 브리핑'}
                            </h3>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className="hidden sm:inline-block text-[10.5px] font-bold font-mono text-slate-400 bg-slate-100 px-2 py-1 rounded-lg border border-slate-200/80">
                              ESC
                            </span>
                            <button
                              type="button"
                              onClick={() => setIsStatsModalOpen(false)}
                              className="p-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-500 hover:text-slate-900 border border-slate-200/90 shadow-2xs transition-colors"
                              title="닫기"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {/* 모달 바디: 4단 빅 넘버 KPI + 3단 와이드 차트 그리드 */}
                        <div className={`p-6 sm:p-8 overflow-y-auto space-y-6 bg-[#f4f6f9] ${HIDE_SCROLLBAR_CLS}`}>
                          {/* 상단 4단 요약 KPI 카드 */}
                          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                            <div className="bg-white rounded-2xl p-5 border border-slate-200/85 shadow-[0_6px_18px_rgba(15,23,42,0.03)]">
                              <span className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider block mb-2">전체 등록 결함</span>
                              <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums tracking-tight">
                                {totalIssues}<span className="text-sm font-bold text-slate-400 ml-1">건</span>
                              </div>
                            </div>

                            <div className="bg-white rounded-2xl p-5 border border-slate-200/85 shadow-[0_6px_18px_rgba(15,23,42,0.03)]">
                              <span className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider block mb-2">조치 / 검증 완료</span>
                              <div className="text-2xl sm:text-3xl font-extrabold text-emerald-600 tabular-nums tracking-tight">
                                {resolvedIssues}<span className="text-sm font-bold text-slate-400 ml-1">건</span>
                              </div>
                            </div>

                            <div className="bg-white rounded-2xl p-5 border border-slate-200/85 shadow-[0_6px_18px_rgba(15,23,42,0.03)]">
                              <span className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider block mb-2">잔여 미해결</span>
                              <div className="text-2xl sm:text-3xl font-extrabold text-rose-600 tabular-nums tracking-tight">
                                {Math.max(0, totalIssues - resolvedIssues)}<span className="text-sm font-bold text-slate-400 ml-1">건</span>
                              </div>
                            </div>

                            <div className="bg-slate-900 text-white rounded-2xl p-5 border border-slate-800 shadow-[0_10px_25px_rgba(15,23,42,0.18)] flex flex-col justify-between">
                              <div className="flex items-center justify-between mb-2">
                                <span className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">QA 완료율</span>
                                <span className="text-xl sm:text-2xl font-extrabold text-white tabular-nums">{displayProgress}%</span>
                              </div>
                              <div className="w-full bg-white/15 rounded-full h-2.5 overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-[width] duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${displayProgress === 100 ? 'bg-emerald-400' : 'bg-sky-400'}`}
                                  style={{ width: statsGaugeReady ? `${displayProgress}%` : '0%' }}
                                />
                              </div>
                            </div>
                          </div>

                          {/* 세부 분포 그리드: 현상분류가 포함된 Type 3 / Type 1에서는 2x2 4단 와이드 그리드로 시원하게 배치 */}
                          <div className={`grid grid-cols-1 ${isRealType2 ? 'lg:grid-cols-3' : 'md:grid-cols-2'} gap-5 items-stretch`}>
                            <DetailedStatCard title="상태별 분포" icon={Activity} total={totalIssues} data={statusCounts} colorMap={statusColorMap} defaultColor="bg-sky-500" />
                            {!isRealType2 && (
                              <DetailedStatCard title="현상분류별 분포" icon={Bug} total={totalIssues} data={phenomenonCounts} colorMap={{ '미분류': 'bg-slate-300' }} defaultColor="bg-slate-800" />
                            )}
                            {isRealType2 ? (
                              <DetailedStatCard title="보고자별 분포" icon={User} total={totalIssues} data={reporterCounts} colorMap={{}} defaultColor="bg-slate-700" />
                            ) : isType3 ? (
                              <DetailedStatCard title="플랫폼 유형별 분포" icon={Server} total={totalIssues} data={platformCounts} colorMap={platformColorMap} defaultColor="bg-slate-600" />
                            ) : (
                              <DetailedStatCard title="플랫폼별 분포" icon={Server} total={totalIssues} data={platformCounts} colorMap={platformColorMap} defaultColor="bg-slate-600" />
                            )}
                            <DetailedStatCard title="우선순위별 분포" icon={AlertCircle} total={totalIssues} data={priorityCounts} colorMap={priorityColorMap} defaultColor="bg-slate-400" />
                          </div>
                        </div>
                      </div>
                    </div>,
                    document.body
                  )}

                  <div className={`flex-1 bg-white/95 backdrop-blur-xl ${mobileHeaderCollapsed ? 'rounded-2xl md:rounded-t-none md:rounded-b-2xl' : 'rounded-b-2xl'} border border-slate-200/90 shadow-[0_12px_32px_rgba(15,23,42,0.05)] overflow-hidden flex flex-col relative z-10`}>
                    <div 
                      className={`overflow-y-auto overflow-x-hidden md:overflow-x-auto flex-1 relative touch-pan-y ${HIDE_SCROLLBAR_CLS}`}
                      ref={scrollContainerRef}
                      onScroll={handleScroll}
                    >
                      <table className="w-full md:min-w-[860px] text-left border-collapse relative table-auto">
                        <thead className="sticky top-0 bg-slate-100/95 backdrop-blur-md z-10 border-b border-slate-200/80">
                          <tr>
                            {isType2 ? (
                              <>
                                <th className="w-px pl-3.5 pr-2 md:px-5 py-3 text-[10.5px] font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap">Key</th>
                                <th className="hidden md:table-cell w-px px-4 py-3 text-[10.5px] font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap">생성일</th>
                                <th className="px-2 md:px-5 py-3 text-[10.5px] font-bold text-slate-500 uppercase tracking-wider w-full">요약 (Summary)</th>
                                <th className="hidden md:table-cell w-px px-4 py-3 text-[10.5px] font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap">우선순위</th>
                                <th className="w-px pl-2 pr-3.5 md:px-5 py-3 text-[10.5px] font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap text-right md:text-left">상태</th>
                                {isType3 && <th className="hidden md:table-cell w-px px-4 py-3 text-[10.5px] font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap">현상분류</th>}
                                {isType3 && <th className="hidden md:table-cell w-px px-4 py-3 text-[10.5px] font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap">플랫폼 유형</th>}
                                <th className="hidden md:table-cell w-px pl-4 pr-6 py-3 text-[10.5px] font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap">보고자</th>
                              </>
                            ) : (
                              <>
                                <th className="w-px pl-3.5 pr-2 md:px-5 py-3 text-[10.5px] font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap">Key</th>
                                <th className="w-px px-2 md:px-4 py-3 text-[10.5px] font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap">상태</th>
                                <th className="hidden md:table-cell w-px px-4 py-3 text-[10.5px] font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap">우선순위</th>
                                <th className="hidden md:table-cell w-px px-4 py-3 text-[10.5px] font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap">현상분류</th>
                                <th className="pl-2 pr-3.5 md:px-5 py-3 text-[10.5px] font-bold text-slate-500 uppercase tracking-wider w-full">요약 (Summary)</th>
                                <th className="hidden md:table-cell w-px px-4 py-3 text-[10.5px] font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap">플랫폼</th>
                                <th className="hidden md:table-cell w-px px-4 py-3 text-[10.5px] font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap">보고자</th>
                                <th className="hidden md:table-cell w-px pl-4 pr-7 py-3 text-[10.5px] font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap">생성일</th>
                              </>
                            )}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 relative">
                          {filteredIssues.length === 0 ? (
                            <tr>
                              <td colSpan={isType2 ? (isType3 ? 8 : 6) : 8} className="px-5 py-12 text-center text-xs text-slate-400 font-semibold">
                                등록되거나 필터 조건에 일치하는 결함 내역이 없습니다.
                              </td>
                            </tr>
                          ) : (
                            <>
                              {paddingTop > 0 && <tr style={{ height: paddingTop }} className="border-0"><td colSpan={isType2 ? (isType3 ? 8 : 6) : 8} className="p-0 border-0"></td></tr>}
                              
                              {visibleIssues.map(issue => (
                                <IssueRow 
                                  key={issue.id}
                                  issue={issue}
                                  isSelected={selectedIssue?.id === issue.id}
                                  isType2={isType2}
                                  isType3={isType3}
                                  searchSummary={searchSummary}
                                  onSelect={(iss) => { setTooltipInfo({ visible: false, x: 0, y: 0, text: '' }); setCopiedIssueKey(false); setSelectedIssue(iss); }}
                                  onOpenJira={handleOpenJiraIssue}
                                  onTooltipEnter={handleTooltip}
                                  onTooltipLeave={handleTooltipLeave}
                                />
                              ))}

                              {paddingBottom > 0 && <tr style={{ height: paddingBottom }} className="border-0"><td colSpan={isType2 ? (isType3 ? 8 : 6) : 8} className="p-0 border-0"></td></tr>}
                            </>
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* PC 전용 플로팅 하드웨어 인스펙터 패널 (스모키 글래스 카드 + 벤토 스펙 그리드 + 하단 액션 독) */}
                    {selectedIssue && (
                      <div className="hidden md:flex absolute top-3 bottom-3 right-3 w-[440px] bg-white/95 backdrop-blur-2xl rounded-2xl shadow-[0_24px_60px_-12px_rgba(15,23,42,0.22),0_0_0_1px_rgba(15,23,42,0.06)] border border-white/90 z-50 flex-col overflow-hidden animate-fast-fade">
                        {/* 1. 상단 컨트롤 헤더: 다크 이슈 키 캡슐 + 상태 배지 + 닫기 */}
                        <div className="flex justify-between items-center px-5 py-3.5 border-b border-slate-200/70 bg-gradient-to-b from-slate-50/90 to-white/60 shrink-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <button
                              type="button"
                              onClick={() => handleOpenJiraIssue(selectedIssue.key)}
                              className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold font-mono tracking-tight flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer shrink-0"
                              title="JIRA 새 탭에서 열기"
                            >
                              <span>{selectedIssue.key}</span>
                              <ExternalLink className="w-3 h-3 text-slate-300" />
                            </button>
                            <JiraBadge className={getStatusBadgeClass(selectedIssue.status)}>{selectedIssue.status}</JiraBadge>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <span className="text-[10px] font-bold font-mono text-slate-400 bg-slate-100/90 px-1.5 py-0.5 rounded border border-slate-200/70 mr-1">ESC</span>
                            <button
                              type="button"
                              onClick={() => setSelectedIssue(null)}
                              className="p-1.5 text-slate-400 hover:text-slate-800 hover:bg-slate-200/60 rounded-lg transition-colors"
                              title="패널 닫기"
                            >
                              <X className="w-4 h-4"/>
                            </button>
                          </div>
                        </div>

                        {/* 2. 인스펙터 스크롤 바디 */}
                        <div className={`flex-1 overflow-y-auto px-5 py-5 space-y-5 ${HIDE_SCROLLBAR_CLS}`}>
                          {/* 이슈 제목 (불필요한 영문 라벨 제거하고 히어로 타이틀로 강조) */}
                          <div>
                            <div className="flex items-center gap-1.5 mb-2">
                              <Bug className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="text-[10px] font-extrabold font-mono text-slate-400 uppercase tracking-widest">
                                {isType3 ? targetIssueType : (isType2 ? 'ISSUE REPORT' : 'DEFECT SUMMARY')}
                              </span>
                            </div>
                            <h4 className="text-[15px] font-extrabold text-slate-900 leading-snug tracking-tight break-words">
                              <HighlightText text={selectedIssue.summary} highlight={searchSummary} />
                            </h4>
                          </div>

                          {/* 2x2 벤토 스펙 타일 그리드 */}
                          <div className="grid grid-cols-2 gap-2.5">
                            <div className="bg-slate-50/90 border border-slate-200/75 rounded-xl px-3.5 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]">
                              <span className="text-[9.5px] font-extrabold text-slate-400 uppercase tracking-wider block mb-1">우선순위</span>
                              <div className="text-xs font-bold text-slate-800 flex items-center">
                                {getPriorityIcon(selectedIssue.priority)}
                                <span>{selectedIssue.priority ? selectedIssue.priority : '-'}</span>
                              </div>
                            </div>

                            <div className="bg-slate-50/90 border border-slate-200/75 rounded-xl px-3.5 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]">
                              <span className="text-[9.5px] font-extrabold text-slate-400 uppercase tracking-wider block mb-1">생성일</span>
                              <div className="text-xs font-bold font-mono text-slate-700 flex items-center gap-1.5">
                                <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
                                <span>{selectedIssue.date ? selectedIssue.date : '-'}</span>
                              </div>
                            </div>

                            <div className="bg-slate-50/90 border border-slate-200/75 rounded-xl px-3.5 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]">
                              <span className="text-[9.5px] font-extrabold text-slate-400 uppercase tracking-wider block mb-1">보고자</span>
                              <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5 truncate">
                                <span className="w-4 h-4 rounded-full bg-slate-800 text-white text-[9px] font-extrabold flex items-center justify-center shrink-0">
                                  {selectedIssue.reporter ? String(selectedIssue.reporter).charAt(0) : 'U'}
                                </span>
                                <span className="truncate">{selectedIssue.reporter ? selectedIssue.reporter : '-'}</span>
                              </div>
                            </div>

                            {(isType3 ? true : !isType2) ? (
                              <div className="bg-slate-50/90 border border-slate-200/75 rounded-xl px-3.5 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]">
                                <span className="text-[9.5px] font-extrabold text-slate-400 uppercase tracking-wider block mb-1">플랫폼 / 컴포넌트</span>
                                <div className="mt-0.5">
                                  <span className={`text-[10.5px] px-2 py-0.5 rounded-md border font-bold inline-block max-w-full truncate ${
                                    selectedIssue.platform === 'iOS'
                                      ? 'bg-slate-200/70 text-slate-800 border-slate-300/80'
                                      : selectedIssue.platform === 'Android'
                                      ? 'bg-sky-50 text-sky-700 border-sky-200/90'
                                      : 'bg-amber-50 text-amber-700 border-amber-200/90'
                                  }`}>
                                    {selectedIssue.component ? selectedIssue.component : '-'}
                                  </span>
                                </div>
                              </div>
                            ) : (
                              <div className="bg-slate-50/90 border border-slate-200/75 rounded-xl px-3.5 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]">
                                <span className="text-[9.5px] font-extrabold text-slate-400 uppercase tracking-wider block mb-1">스페이스 코드</span>
                                <div className="text-xs font-bold font-mono text-slate-700 truncate">{activeEpic ? activeEpic : activeSpace}</div>
                              </div>
                            )}

                            {(isType3 ? true : !isType2) && (
                              <>
                                <div className="bg-slate-50/90 border border-slate-200/75 rounded-xl px-3.5 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]">
                                  <span className="text-[9.5px] font-extrabold text-slate-400 uppercase tracking-wider block mb-1">현상 분류</span>
                                  <span className="text-[10.5px] px-2 py-0.5 rounded-md border bg-white text-slate-700 border-slate-200 font-bold inline-block max-w-full truncate">
                                    {selectedIssue.phenomenon ? selectedIssue.phenomenon : '-'}
                                  </span>
                                </div>
                                <div className="bg-slate-50/90 border border-slate-200/75 rounded-xl px-3.5 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]">
                                  <span className="text-[9.5px] font-extrabold text-slate-400 uppercase tracking-wider block mb-1">담당자</span>
                                  <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5 truncate">
                                    <User className="w-3 h-3 text-slate-400 shrink-0"/>
                                    <span className="truncate">{selectedIssue.assignee ? selectedIssue.assignee : '미지정'}</span>
                                  </div>
                                </div>
                              </>
                            )}
                          </div>

                          {/* 이슈 상세 본문 (도큐먼트 인셋 프레임) */}
                          <div>
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-[10.5px] font-extrabold text-slate-500 uppercase tracking-wider">
                                {(isType2 ? true : isType3) ? '상세 내용 및 재현 경로' : 'Description'}
                              </span>
                            </div>
                            <div className="rounded-2xl border border-slate-200/90 bg-[#f8fafc] shadow-inner overflow-hidden">
                              <div className="px-3.5 py-2 border-b border-slate-200/70 bg-slate-100/70 flex items-center justify-between">
                                <div className="flex items-center space-x-1.5">
                                  <span className="w-2 h-2 rounded-full bg-slate-300" />
                                  <span className="w-2 h-2 rounded-full bg-slate-300" />
                                  <span className="text-[10px] font-bold font-mono text-slate-400 ml-1">JIRA_CONTENT.md</span>
                                </div>
                              </div>
                              <div className="p-4 text-xs text-slate-700 whitespace-pre-wrap break-words leading-[1.7] min-h-[170px] font-medium">
                                {(isType2 ? selectedIssue.issueContent : selectedIssue.description) ? (
                                  <HighlightText text={isType2 ? selectedIssue.issueContent : selectedIssue.description} highlight={searchSummary} />
                                ) : (
                                  <span className="text-slate-400 italic">작성된 상세 본문이 없습니다.</span>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* 3. 하단 고정 하드웨어 액션 독 */}
                        <div className="px-5 py-3.5 border-t border-slate-200/80 bg-slate-50/90 backdrop-blur-md flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              const clipTxt = `[${selectedIssue.key}] ${selectedIssue.summary ? selectedIssue.summary : ''}`;
                              navigator.clipboard.writeText(clipTxt).then(() => {
                                setCopiedIssueKey(true);
                                setTimeout(() => setCopiedIssueKey(false), 1800);
                              });
                            }}
                            className={`flex-1 py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors shadow-2xs ${
                              copiedIssueKey
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200/90'
                            }`}
                          >
                            {copiedIssueKey ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-500" />}
                            <span>{copiedIssueKey ? '클립보드 복사됨' : '키 · 요약 복사'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleOpenJiraIssue(selectedIssue.key)}
                            className="flex-1 py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors shadow-sm"
                          >
                            <span>JIRA에서 열기</span>
                            <ExternalLink className="w-3.5 h-3.5 text-slate-300" />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* 모바일 전용 플로팅 인스펙터 모달 (동일한 패밀리룩 적용) */}
                    {selectedIssue && createPortal(
                      <div
                        onClick={() => setSelectedIssue(null)}
                        className="md:hidden fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[9990] flex items-end sm:items-center justify-center p-3 animate-fast-fade"
                      >
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="bg-white/95 backdrop-blur-2xl w-full max-w-md max-h-[86dvh] rounded-3xl shadow-[0_24px_60px_rgba(15,23,42,0.3)] border border-white/90 overflow-hidden flex flex-col"
                        >
                          <div className="flex justify-between items-center px-5 py-3.5 border-b border-slate-200/70 bg-slate-50/90 shrink-0">
                            <div className="flex items-center gap-2">
                              <span
                                className="text-xs font-extrabold font-mono text-white bg-slate-900 px-2.5 py-1 rounded-lg flex items-center gap-1 cursor-pointer"
                                onClick={() => handleOpenJiraIssue(selectedIssue.key)}
                              >
                                {selectedIssue.key} <ExternalLink className="w-3 h-3 text-slate-300" />
                              </span>
                              <JiraBadge className={getStatusBadgeClass(selectedIssue.status)}>{selectedIssue.status}</JiraBadge>
                            </div>
                            <button onClick={() => setSelectedIssue(null)} className="p-1.5 text-slate-400 hover:text-slate-800 bg-white rounded-full border border-slate-200/90 shadow-2xs">
                              <X className="w-4 h-4" />
                            </button>
                          </div>

                          <div className={`flex-1 overflow-y-auto p-5 space-y-4 ${HIDE_SCROLLBAR_CLS}`}>
                            <div>
                              <span className="text-[10px] font-extrabold font-mono text-slate-400 block uppercase tracking-widest mb-1.5">
                                {isType3 ? targetIssueType : 'ISSUE SUMMARY'}
                              </span>
                              <h4 className="text-[15px] font-extrabold text-slate-900 leading-snug break-words">
                                <HighlightText text={selectedIssue.summary} highlight={searchSummary} />
                              </h4>
                            </div>

                            <div className="grid grid-cols-2 gap-2.5">
                              <div className="bg-slate-50/90 border border-slate-200/80 rounded-xl px-3 py-2.5">
                                <span className="text-[9.5px] font-extrabold text-slate-400 block uppercase mb-1">우선순위</span>
                                <div className="text-xs font-bold text-slate-800 flex items-center">{getPriorityIcon(selectedIssue.priority)} {selectedIssue.priority}</div>
                              </div>
                              <div className="bg-slate-50/90 border border-slate-200/80 rounded-xl px-3 py-2.5">
                                <span className="text-[9.5px] font-extrabold text-slate-400 block uppercase mb-1">생성일</span>
                                <div className="text-xs font-bold font-mono text-slate-700">{selectedIssue.date ? selectedIssue.date : '-'}</div>
                              </div>
                              <div className="bg-slate-50/90 border border-slate-200/80 rounded-xl px-3 py-2.5">
                                <span className="text-[9.5px] font-extrabold text-slate-400 block uppercase mb-1">보고자</span>
                                <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5 truncate">
                                  <User className="w-3 h-3 text-slate-400 shrink-0"/>
                                  <span className="truncate">{selectedIssue.reporter ? selectedIssue.reporter : '-'}</span>
                                </div>
                              </div>
                              {(isType3 ? true : !isType2) && (
                                <div className="bg-slate-50/90 border border-slate-200/80 rounded-xl px-3 py-2.5">
                                  <span className="text-[9.5px] font-extrabold text-slate-400 block uppercase mb-1">플랫폼</span>
                                  <span className={`text-[10px] px-2 py-0.5 rounded-md border font-bold inline-block truncate max-w-full ${selectedIssue.platform === 'iOS' ? 'bg-slate-200/70 text-slate-800 border-slate-300' : selectedIssue.platform === 'Android' ? 'bg-sky-50 text-sky-700 border-sky-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>
                                    {selectedIssue.component ? selectedIssue.component : '-'}
                                  </span>
                                </div>
                              )}
                              {(isType3 ? true : !isType2) && (
                                <>
                                  <div className="bg-slate-50/90 border border-slate-200/80 rounded-xl px-3 py-2.5">
                                    <span className="text-[9.5px] font-extrabold text-slate-400 block uppercase mb-1">현상 분류</span>
                                    <span className="text-[10px] px-2 py-0.5 rounded-md border bg-white text-slate-700 border-slate-200 font-bold inline-block max-w-full truncate">{selectedIssue.phenomenon ? selectedIssue.phenomenon : '-'}</span>
                                  </div>
                                  <div className="bg-slate-50/90 border border-slate-200/80 rounded-xl px-3 py-2.5">
                                    <span className="text-[9.5px] font-extrabold text-slate-400 block uppercase mb-1">담당자</span>
                                    <div className="text-xs font-bold text-slate-700 flex items-center gap-1 truncate"><User className="w-3 h-3 text-slate-400 shrink-0"/>{selectedIssue.assignee ? selectedIssue.assignee : '미지정'}</div>
                                  </div>
                                </>
                              )}
                            </div>

                            <div className="rounded-2xl border border-slate-200/90 bg-[#f8fafc] shadow-inner overflow-hidden">
                              <div className="px-3.5 py-2 border-b border-slate-200/70 bg-slate-100/70 text-[10px] font-extrabold text-slate-500">
                                {(isType2 ? true : isType3) ? '상세 내용 및 재현 경로' : 'Description'}
                              </div>
                              <div className="p-4 text-xs text-slate-700 whitespace-pre-wrap break-words leading-relaxed min-h-[120px]">
                                {(isType2 ? selectedIssue.issueContent : selectedIssue.description) ? (
                                  <HighlightText text={isType2 ? selectedIssue.issueContent : selectedIssue.description} highlight={searchSummary} />
                                ) : (
                                  <span className="text-slate-400 italic">작성된 상세 본문이 없습니다.</span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="px-4 py-3 border-t border-slate-200/80 bg-slate-50/95 flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                const clipTxt = `[${selectedIssue.key}] ${selectedIssue.summary ? selectedIssue.summary : ''}`;
                                navigator.clipboard.writeText(clipTxt).then(() => {
                                  setCopiedIssueKey(true);
                                  setTimeout(() => setCopiedIssueKey(false), 1800);
                                });
                              }}
                              className={`flex-1 py-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 ${
                                copiedIssueKey ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-white text-slate-700 border-slate-200'
                              }`}
                            >
                              {copiedIssueKey ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-500" />}
                              <span>{copiedIssueKey ? '복사됨' : '키·요약 복사'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenJiraIssue(selectedIssue.key)}
                              className="flex-1 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                            >
                              <span>JIRA 열기</span>
                              <ExternalLink className="w-3.5 h-3.5 text-slate-300" />
                            </button>
                          </div>
                        </div>
                      </div>,
                      document.body
                    )}
                  </div>
                </>
              )}
            </div>
          )}
          {renderTooltip()}
        </main>
      </div>

      <SpaceModal 
        isOpen={spaceModal.isOpen} 
        onClose={() => setSpaceModal({ ...spaceModal, isOpen: false })} 
        formData={spaceFormData} 
        setFormData={setSpaceFormData} 
        onSubmit={handleSpaceSubmit} 
        isEdit={spaceModal.isEdit}
        onDelete={handleSpaceDelete}
      />

      <EpicModal 
        isOpen={epicModal.isOpen} 
        onClose={() => setEpicModal({ ...epicModal, isOpen: false })} 
        formData={epicFormData} 
        setFormData={setEpicFormData} 
        onSubmit={handleEpicSubmit} 
        isEdit={epicModal.isEdit}
        onDelete={handleEpicDelete}
        spaceType={currentSpaceData?.spaceType ? currentSpaceData.spaceType : (epicFormData.issueType ? 'Type 3' : 'Type 1')}
        issueTypeList={presetIssueTypes}
        onOpenIssueTypeManager={() => setShowIssueTypeModal(true)}
      />

      <IssueTypeManagerModal
        isOpen={showIssueTypeModal}
        onClose={() => setShowIssueTypeModal(false)}
        issueTypes={presetIssueTypes}
        epics={epics}
        onAddType={handleAddIssueType}
        onDeleteType={handleDeleteIssueType}
      />

      <ConfirmDeleteModal
        target={confirmDeleteTarget}
        onCancel={() => setConfirmDeleteTarget(null)}
        onConfirm={executeConfirmedDelete}
      />
    </div>
  );
};
