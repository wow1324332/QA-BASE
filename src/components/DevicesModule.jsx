import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { 
  Smartphone, CreditCard, Activity, CheckCircle2, AlertCircle, 
  ChevronUp, Equal, ChevronDown as ChevronDownIcon,
  ChevronLeft, ChevronRight, LayoutDashboard, Server, Kanban, LogOut, Power, User, Plus, MonitorSmartphone, X, Edit, Filter, Search, ExternalLink, Cpu, Grid, List, PanelLeft, Rows3, Copy, Check, Trash2, BarChart3
} from 'lucide-react';
import { initializeApp, getApps, getApp } from "firebase/app";
import { getFirestore, collection, onSnapshot, doc, updateDoc, addDoc, deleteDoc, writeBatch } from "firebase/firestore";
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

const INITIAL_DEVICES = [
  { name: 'Galaxy Z Fold 5', type: 'Fold', os: 'Android', status: '보관중', renter: '', manufacturer: 'Samsung', serial: 'SM-F946N', customFields: [] },
  { name: 'iPhone 15 Pro', type: 'Bar', os: 'iOS', status: '사용중', renter: '홍길동', manufacturer: 'Apple', serial: 'A3102', customFields: [] },
  { name: 'Galaxy S24 Ultra', type: 'Bar', os: 'Android', status: '대여중', renter: '김철수', manufacturer: 'Samsung', serial: 'SM-S928N', customFields: [] },
  { name: 'Galaxy Z Flip 4', type: 'Flip', os: 'Android', status: '보관중', renter: '', manufacturer: 'Samsung', serial: 'SM-F721N', customFields: [] },
  { name: 'iPhone 13 Mini', type: 'Bar', os: 'iOS', status: '보관중', renter: '', manufacturer: 'Apple', serial: 'A2628', customFields: [] },
];

// --- 순수 시각용 헬퍼: 폼팩터 미니 하드웨어 실루엣 아이콘 ---
const FormFactorGlyph = ({ type, className = "w-3 h-3" }) => {
  if (type === 'Fold') {
    return (
      <svg viewBox="0 0 16 16" fill="none" className={className} stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="2.5" width="5.5" height="11" rx="1.2" />
        <rect x="8.5" y="2.5" width="5.5" height="11" rx="1.2" />
      </svg>
    );
  }
  if (type === 'Flip') {
    return (
      <svg viewBox="0 0 16 16" fill="none" className={className} stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
        <rect x="4" y="1.8" width="8" height="5.6" rx="1.2" />
        <rect x="4" y="8.6" width="8" height="5.6" rx="1.2" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4.2" y="1.8" width="7.6" height="12.4" rx="1.5" />
      <line x1="7" y1="3.4" x2="9" y2="3.4" />
    </svg>
  );
};

// --- 순수 시각용 헬퍼: 장착 USIM 실용 라벨 포맷터 (유심번호 4자리 · 전번 뒷 4자리) ---
const formatSimTag = (usim) => {
  if (!usim) return null;
  const rawNo = String(usim.usimNo || '').trim();
  const shortNo = rawNo.length > 4 ? rawNo.slice(-4) : (rawNo || 'SIM');
  const digits = String(usim.phone || '').replace(/\D/g, '');
  const last4 = digits.slice(-4);
  return {
    shortNo,
    last4,
    label: last4 ? `${shortNo} · ${last4}` : shortNo,
    isAuth: usim.authEnabled === '활성화',
    fullTooltip: `USIM ${rawNo || '-'}${usim.phone ? ` (${usim.phone})` : ''}${usim.authEnabled === '활성화' ? ' · 본인인증 가능' : ''}`
  };
};

const SimMicroChip = ({ usims = [] }) => {
  if (!usims || usims.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1">
      {usims.map((u) => {
        const info = formatSimTag(u);
        if (!info) return null;
        return (
          <span
            key={u.id || info.label}
            title={info.fullTooltip}
            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-900/[0.05] border border-slate-300/80 text-[10px] font-bold text-slate-700 tracking-tight font-mono shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] whitespace-nowrap"
          >
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                info.isAuth ? 'bg-emerald-500 shadow-[0_0_4px_rgba(16,185,129,0.55)]' : 'bg-slate-400'
              }`}
            />
            <span>{info.label}</span>
          </span>
        );
      })}
    </div>
  );
};

const AppLogo = ({ className }) => {
  const [imgError, setImgError] = useState(false);
  if (imgError) return <MonitorSmartphone className={`text-slate-800 ${className}`} strokeWidth={1.5} />;
  return <img src="/icon-192x192.png" alt="QA Base" className={`object-contain ${className}`} onError={() => setImgError(true)} />;
};

const CustomSelect = ({ value, onChange, options, className, disabled }) => {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <div className={`relative ${className} p-0 ${disabled ? 'cursor-not-allowed opacity-60 bg-slate-100' : 'cursor-pointer hover:border-slate-300'}`} tabIndex={disabled ? -1 : 0} onBlur={(e) => { if(!e.currentTarget.contains(e.relatedTarget)) setIsOpen(false); }}>
      <div className="flex justify-between items-center w-full h-full px-3 py-1.5" onClick={() => !disabled && setIsOpen(!isOpen)}>
        <span className={`whitespace-nowrap ${disabled ? 'text-slate-400 font-normal' : 'text-slate-700'}`}>{options.find(o => o.value === value)?.label || value || '선택'}</span>
        <ChevronDownIcon className={`w-3.5 h-3.5 ml-2 shrink-0 ${disabled ? 'text-slate-300' : 'text-slate-400'} transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
      </div>
      {isOpen && !disabled && (
        <div className="absolute top-full left-0 mt-1.5 min-w-full w-max bg-white/95 backdrop-blur-xl border border-slate-200/90 rounded-xl shadow-[0_14px_32px_rgba(15,23,42,0.12)] z-50 py-1.5 max-h-52 overflow-y-auto no-scrollbar animate-fast-fade">
          {options.map(opt => (
            <div key={opt.value} className={`px-3.5 py-2 text-xs transition-colors whitespace-nowrap ${value === opt.value ? 'bg-slate-900/[0.06] text-slate-900 font-bold' : 'text-slate-600 font-semibold hover:bg-slate-100/80 hover:text-slate-900'}`} onClick={() => { onChange(opt.value); setIsOpen(false); }}>
              {opt.label}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const DeviceInventoryModal = ({ isOpen, onClose, devices = [], usimsByDevice = {}, onSelectDevice }) => {
  const [drilldown, setDrilldown] = useState(null);

  useEffect(() => {
    if (!isOpen) {
      setDrilldown(null);
      return;
    }
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (drilldown) setDrilldown(null);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, drilldown, onClose]);

  if (!isOpen) return null;

  const total = devices.length;
  const pct = (n) => (total > 0 ? Math.round((n / total) * 100) : 0);

  // 상태 정렬 우선순위 (보관중 -> 사용중 -> 대여중 순 또는 보기 편한 그룹 정렬)
  const openDrilldown = (category, title, filterFn) => {
    const statusWeight = { '사용중': 0, '대여중': 1, '보관중': 2 };
    const items = devices
      .filter(filterFn)
      .sort((a, b) => (statusWeight[a.status] ?? 9) - (statusWeight[b.status] ?? 9) || String(a.name || '').localeCompare(String(b.name || '')));
    setDrilldown({ category, title, items });
  };

  // 1. 상태별 집계
  const inUseCount = devices.filter(d => d.status === '사용중').length;
  const rentedCount = devices.filter(d => d.status === '대여중').length;
  const standbyCount = devices.filter(d => d.status === '보관중').length;

  // 2. OS별 집계
  const osList = ['Android', 'iOS'];
  const extraOs = Array.from(new Set(devices.map(d => d.os).filter(Boolean))).filter(o => !osList.includes(o));
  const osStats = [...osList, ...extraOs].map(osName => {
    const matched = devices.filter(d => d.os === osName);
    const available = matched.filter(d => d.status === '보관중').length;
    return { label: osName, count: matched.length, available };
  }).filter(item => item.count > 0 || osList.includes(item.label));

  // 3. 폼팩터 형태별 집계
  const typeOrder = ['Bar', 'Fold', 'Flip'];
  const extraTypes = Array.from(new Set(devices.map(d => d.type).filter(Boolean))).filter(t => !typeOrder.includes(t));
  const typeStats = [...typeOrder, ...extraTypes].map(t => {
    const matched = devices.filter(d => d.type === t);
    const available = matched.filter(d => d.status === '보관중').length;
    return { label: t, count: matched.length, available };
  }).filter(item => item.count > 0 || typeOrder.includes(item.label));

  // 4. 제조사별 집계
  const manufacturerMap = devices.reduce((acc, d) => {
    const key = (d.manufacturer || '미지정').trim() || '미지정';
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
  const manufacturerStats = Object.entries(manufacturerMap)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([label, count]) => ({ label, count }));

  // 5. USIM 장착 & 대여자 요약
  const simMountedDevices = devices.filter(d => (usimsByDevice[d.name] || []).length > 0);
  const authReadyDevices = devices.filter(d => (usimsByDevice[d.name] || []).some(u => u.authEnabled === '활성화'));
  const renterMap = devices.reduce((acc, d) => {
    const r = d.renter?.trim();
    if (r && d.status !== '보관중') acc[r] = (acc[r] || 0) + 1;
    return acc;
  }, {});
  const topRenters = Object.entries(renterMap).sort((a, b) => b[1] - a[1]).slice(0, 6);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 sm:p-6 animate-fast-fade"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white/95 backdrop-blur-2xl rounded-3xl shadow-[0_32px_80px_-12px_rgba(15,23,42,0.35)] w-[95vw] max-w-[920px] border border-white/90 relative max-h-[92dvh] flex flex-col overflow-hidden"
      >
        {/* 상단 와이드 헤더 */}
        <div className="px-6 sm:px-7 py-5 sm:py-6 border-b border-slate-200/75 bg-gradient-to-b from-slate-50/95 to-white/75 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center shadow-[0_6px_14px_rgba(15,23,42,0.16)] shrink-0">
              <BarChart3 className="w-4 h-4 text-slate-200" />
            </div>
            <div>
              <span className="text-[10px] font-extrabold font-mono text-slate-400 uppercase tracking-widest block mb-0.5">
                INVENTORY ANALYTICS · CLICK ANY ITEM TO INSPECT
              </span>
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">
                디바이스 보유 현황
              </h3>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openDrilldown('ALL DEVICES', '전체 보유 디바이스', () => true)}
              className="text-xs font-extrabold bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-1.5 rounded-full tabular-nums shadow-2xs transition-colors"
              title="클릭하여 전체 디바이스 목록 보기"
            >
              총 {total}대 보유
            </button>
            <span className="text-[10px] font-bold font-mono text-slate-400 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200/80 hidden sm:inline">
              ESC
            </span>
          </div>
        </div>

        {/* 본문: 상단 1줄 가동률 바 + 하단 4열 가로 와이드 벤토 그리드 */}
        <div className="flex-1 overflow-y-auto no-scrollbar px-6 sm:px-7 py-5 space-y-4">
          {/* 1. 상단 가로 슬림 가동·보관 요약 바 */}
          <div className="bg-slate-50/90 border border-slate-200/80 rounded-2xl px-5 py-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] flex flex-col lg:flex-row lg:items-center gap-3.5">
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">전체 가동 · 보관 비율</span>
                <span className="text-xs font-extrabold text-slate-700 tabular-nums">
                  즉시 사용 가능 <span className="text-slate-950">{standbyCount}대</span> ({pct(standbyCount)}%)
                </span>
              </div>
              <div className="w-full h-2.5 bg-slate-200/70 rounded-full overflow-hidden flex p-0.5 gap-0.5">
                {inUseCount > 0 && (
                  <div className="h-full bg-emerald-500 rounded-full transition-all duration-500" style={{ width: `${(inUseCount / total) * 100}%` }} title={`사용중 ${inUseCount}대`} />
                )}
                {rentedCount > 0 && (
                  <div className="h-full bg-sky-500 rounded-full transition-all duration-500" style={{ width: `${(rentedCount / total) * 100}%` }} title={`대여중 ${rentedCount}대`} />
                )}
                {standbyCount > 0 && (
                  <div className="h-full bg-slate-400 rounded-full transition-all duration-500" style={{ width: `${(standbyCount / total) * 100}%` }} title={`보관중 ${standbyCount}대`} />
                )}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 lg:w-[375px] shrink-0">
              <button
                type="button"
                onClick={() => openDrilldown('STATUS FILTER', '사용중 디바이스', d => d.status === '사용중')}
                className="bg-white hover:bg-emerald-50/60 hover:border-emerald-300 rounded-xl px-3 py-2 border border-slate-200/70 flex items-center justify-between transition-all active:scale-[0.98] cursor-pointer text-left"
              >
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />사용중
                </span>
                <span className="text-xs font-extrabold text-slate-900 tabular-nums">{inUseCount}</span>
              </button>
              <button
                type="button"
                onClick={() => openDrilldown('STATUS FILTER', '대여중 디바이스', d => d.status === '대여중')}
                className="bg-white hover:bg-sky-50/60 hover:border-sky-300 rounded-xl px-3 py-2 border border-slate-200/70 flex items-center justify-between transition-all active:scale-[0.98] cursor-pointer text-left"
              >
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
                  <span className="w-2 h-2 rounded-full bg-sky-500" />대여중
                </span>
                <span className="text-xs font-extrabold text-slate-900 tabular-nums">{rentedCount}</span>
              </button>
              <button
                type="button"
                onClick={() => openDrilldown('STATUS FILTER', '보관중 (즉시 가용)', d => d.status === '보관중')}
                className="bg-white hover:bg-slate-100 hover:border-slate-300 rounded-xl px-3 py-2 border border-slate-200/70 flex items-center justify-between transition-all active:scale-[0.98] cursor-pointer text-left"
              >
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
                  <span className="w-2 h-2 rounded-full bg-slate-400" />보관중
                </span>
                <span className="text-xs font-extrabold text-slate-900 tabular-nums">{standbyCount}</span>
              </button>
            </div>
          </div>

          {/* 2. 가로 4열 벤토 그리드 (항목 클릭 시 드릴다운 리스트 모달 오픈) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 items-stretch">
            {/* 열 1: OS 별 보유량 */}
            <div className="bg-slate-50/90 border border-slate-200/80 rounded-2xl p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] flex flex-col">
              <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider flex items-center gap-1.5 mb-3">
                <Cpu className="w-3.5 h-3.5 text-slate-400" />
                <span>OS 별 보유량</span>
              </span>
              <div className="space-y-2.5 flex-1">
                {osStats.map(item => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => openDrilldown('OS FILTER', `${item.label} 디바이스`, d => d.os === item.label)}
                    className="w-full text-left bg-white hover:border-slate-400 hover:shadow-xs rounded-xl p-3 border border-slate-200/70 transition-all active:scale-[0.985] cursor-pointer group"
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className={`text-[10.5px] font-extrabold px-2 py-0.5 rounded-md border ${
                        item.label === 'iOS' ? 'bg-slate-900 text-white border-slate-900' : 'bg-slate-100 text-slate-800 border-slate-200'
                      }`}>
                        {item.label}
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-sm font-extrabold text-slate-900 tabular-nums">
                        <span>{item.count}대</span>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-slate-700 group-hover:translate-x-0.5 transition-all" />
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mb-1.5">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${item.label === 'iOS' ? 'bg-slate-900' : 'bg-emerald-500'}`}
                        style={{ width: `${pct(item.count)}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[10px] font-semibold text-slate-400 tabular-nums">
                      <span>보관 가용 {item.available}대</span>
                      <span>{pct(item.count)}%</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* 열 2: 디바이스 형태별 */}
            <div className="bg-slate-50/90 border border-slate-200/80 rounded-2xl p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] flex flex-col">
              <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider flex items-center gap-1.5 mb-3">
                <Smartphone className="w-3.5 h-3.5 text-slate-400" />
                <span>디바이스 형태별</span>
              </span>
              <div className="space-y-2 flex-1">
                {typeStats.map(item => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => openDrilldown('FORM FACTOR', `${item.label} 형태 디바이스`, d => d.type === item.label)}
                    className="w-full text-left bg-white hover:border-slate-400 hover:shadow-xs rounded-xl px-3 py-2.5 border border-slate-200/70 transition-all active:scale-[0.985] cursor-pointer group"
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                        <FormFactorGlyph type={item.label} className="w-3.5 h-3.5 text-slate-500" />
                        <span>{item.label}</span>
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-xs font-extrabold text-slate-900 tabular-nums">
                        <span>{item.count}대</span>
                        <span className="text-[10px] font-semibold text-slate-400 ml-0.5">({item.available} 가용)</span>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-slate-700 group-hover:translate-x-0.5 transition-all" />
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-slate-700 rounded-full transition-all duration-500"
                        style={{ width: `${pct(item.count)}%` }}
                      />
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* 열 3: 제조사별 분포 */}
            <div className="bg-slate-50/90 border border-slate-200/80 rounded-2xl p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] flex flex-col">
              <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider flex items-center gap-1.5 mb-3">
                <Server className="w-3.5 h-3.5 text-slate-400" />
                <span>제조사별 분포</span>
              </span>
              {manufacturerStats.length > 0 ? (
                <div className="space-y-2.5 flex-1">
                  {manufacturerStats.map(item => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => openDrilldown('MANUFACTURER', `${item.label} 제조 단말기`, d => ((d.manufacturer || '미지정').trim() || '미지정') === item.label)}
                      className="w-full text-left bg-white hover:border-slate-400 hover:shadow-xs rounded-xl px-3 py-2.5 border border-slate-200/70 transition-all active:scale-[0.985] cursor-pointer group"
                    >
                      <div className="flex items-center justify-between mb-1.5 gap-2">
                        <span className="text-xs font-bold text-slate-700 truncate" title={item.label}>
                          {item.label}
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-xs font-extrabold text-slate-900 tabular-nums shrink-0">
                          <span>{item.count}대</span>
                          <span className="text-[10px] font-semibold text-slate-400 ml-0.5">({pct(item.count)}%)</span>
                          <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-slate-700 group-hover:translate-x-0.5 transition-all" />
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-slate-800 rounded-full transition-all duration-500"
                          style={{ width: `${pct(item.count)}%` }}
                        />
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-slate-400 text-center py-6">등록된 단말기 없음</div>
              )}
            </div>

            {/* 열 4: USIM 연동 & 점유자 현황 */}
            <div className="bg-slate-50/90 border border-slate-200/80 rounded-2xl p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] flex flex-col justify-between gap-3">
              <div>
                <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider flex items-center gap-1.5 mb-3">
                  <CreditCard className="w-3.5 h-3.5 text-slate-400" />
                  <span>회선 & 점유 현황</span>
                </span>
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => openDrilldown('USIM MOUNTED', 'USIM 장착 디바이스', d => (usimsByDevice[d.name] || []).length > 0)}
                    className="w-full bg-white hover:border-slate-400 hover:shadow-xs rounded-xl px-3 py-2.5 border border-slate-200/70 flex items-center justify-between transition-all active:scale-[0.985] cursor-pointer group"
                  >
                    <span className="text-xs font-bold text-slate-600">USIM 장착</span>
                    <span className="inline-flex items-center gap-0.5 text-xs font-extrabold text-slate-900 tabular-nums">
                      <span>{simMountedDevices.length}대</span>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-slate-700 group-hover:translate-x-0.5 transition-all" />
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openDrilldown('AUTH READY', '본인인증 가능 디바이스', d => (usimsByDevice[d.name] || []).some(u => u.authEnabled === '활성화'))}
                    className="w-full bg-white hover:border-emerald-400 hover:bg-emerald-50/40 rounded-xl px-3 py-2.5 border border-slate-200/70 flex items-center justify-between transition-all active:scale-[0.985] cursor-pointer group"
                  >
                    <span className="text-xs font-bold text-slate-600">본인인증 가능</span>
                    <span className="inline-flex items-center gap-0.5 text-xs font-extrabold text-emerald-700 tabular-nums">
                      <span>{authReadyDevices.length}대</span>
                      <ChevronRight className="w-3.5 h-3.5 text-emerald-300 group-hover:text-emerald-700 group-hover:translate-x-0.5 transition-all" />
                    </span>
                  </button>
                </div>
              </div>

              <div className="pt-2.5 border-t border-slate-200/70">
                <span className="text-[10.5px] font-bold text-slate-400 block mb-2">현재 사용 · 대여자</span>
                {topRenters.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {topRenters.map(([name, cnt]) => (
                      <button
                        key={name}
                        type="button"
                        onClick={() => openDrilldown('RENTER / USER', `${name} 점유 디바이스`, d => d.renter?.trim() === name && d.status !== '보관중')}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white hover:bg-slate-900 hover:text-white hover:border-slate-900 border border-slate-200/80 text-[11px] font-bold text-slate-700 transition-colors cursor-pointer group"
                      >
                        <User className="w-3 h-3 text-slate-400 group-hover:text-slate-300 shrink-0" />
                        <span className="truncate max-w-[68px]">{name}</span>
                        <span className="text-slate-900 group-hover:text-white font-extrabold tabular-nums">{cnt}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="text-[11px] font-medium text-slate-400">대여/사용 인원 없음</div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 3. 선택 항목 드릴다운 심플 리스트 서브 모달 (디바이스명 · 상태 · 대여자 요약) */}
      {drilldown && (
        <div
          onClick={(e) => { e.stopPropagation(); setDrilldown(null); }}
          className="fixed inset-0 bg-slate-950/35 backdrop-blur-[2px] z-[60] flex items-center justify-center p-4 animate-fast-fade"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white/95 backdrop-blur-2xl rounded-3xl shadow-[0_32px_80px_-10px_rgba(15,23,42,0.42)] w-full max-w-[440px] border border-white relative max-h-[78dvh] flex flex-col overflow-hidden"
          >
            {/* 서브 모달 헤더 */}
            <div className="px-5 py-4 border-b border-slate-200/80 bg-gradient-to-b from-slate-50/95 to-white/80 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setDrilldown(null)}
                  className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-600 hover:text-slate-900 flex items-center justify-center border border-slate-200/80 transition-colors shrink-0"
                  title="통계로 돌아가기"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="min-w-0">
                  <span className="text-[9.5px] font-extrabold font-mono text-slate-400 uppercase tracking-widest block">
                    {drilldown.category}
                  </span>
                  <h4 className="text-sm sm:text-[15px] font-extrabold text-slate-900 tracking-tight truncate">
                    {drilldown.title}
                  </h4>
                </div>
              </div>
              <span className="text-xs font-extrabold bg-slate-900 text-white px-2.5 py-1 rounded-full tabular-nums shrink-0">
                {drilldown.items.length}대
              </span>
            </div>

            {/* 심플 디바이스 리스트 (디바이스명 / 상태 / 대여·사용자) */}
            <div className="flex-1 overflow-y-auto no-scrollbar p-3.5 space-y-2">
              {drilldown.items.length === 0 ? (
                <div className="py-10 text-center text-xs font-semibold text-slate-400 bg-slate-50/70 rounded-2xl border border-dashed border-slate-200">
                  해당 조건의 디바이스가 없습니다.
                </div>
              ) : (
                drilldown.items.map((d) => {
                  const isStandby = d.status === '보관중';
                  const isInUse = d.status === '사용중';
                  const statusBadgeCls = isStandby
                    ? 'bg-slate-100 text-slate-600 border-slate-200'
                    : isInUse
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200/90'
                    : 'bg-sky-50 text-sky-700 border-sky-200/90';
                  const statusDotCls = isStandby
                    ? 'bg-slate-400'
                    : isInUse
                    ? 'bg-emerald-500'
                    : 'bg-sky-500';

                  return (
                    <div
                      key={d.id}
                      onClick={() => {
                        if (onSelectDevice) {
                          setDrilldown(null);
                          onClose();
                          onSelectDevice(d);
                        }
                      }}
                      className="px-3.5 py-3 rounded-2xl bg-slate-50/80 hover:bg-white border border-slate-200/75 hover:border-slate-300 hover:shadow-[0_6px_16px_rgba(15,23,42,0.06)] flex items-center justify-between gap-2.5 transition-all cursor-pointer group"
                    >
                      {/* 좌측: 폼팩터 미니 아이콘 + 디바이스명 */}
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-7 h-7 rounded-lg bg-white border border-slate-200/90 flex items-center justify-center shrink-0 group-hover:border-slate-300">
                          <FormFactorGlyph type={d.type} className="w-3.5 h-3.5 text-slate-500" />
                        </div>
                        <span className="text-xs sm:text-[13px] font-extrabold text-slate-900 truncate" title={d.name}>
                          {d.name}
                        </span>
                      </div>

                      {/* 우측: 대여/사용자 캡슐(보관중이 아닐 때만) + 상태 배지 */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        {!isStandby && d.renter && (
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-slate-200/90 text-[11px] font-bold text-slate-700 max-w-[96px]"
                            title={d.renter}
                          >
                            <User className="w-2.5 h-2.5 text-slate-400 shrink-0" />
                            <span className="truncate">{d.renter}</span>
                          </span>
                        )}
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border whitespace-nowrap ${statusBadgeCls}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${statusDotCls}`} />
                          <span>{d.status}</span>
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const CustomBadge = ({ children, className }) => (
  <span className={`text-[10px] px-2 py-0.5 rounded-md font-bold shadow-xs border whitespace-nowrap ${className}`}>
    {children}
  </span>
);

const HighlightText = ({ text, highlight }) => {
  if (!highlight || !highlight.trim() || !text) return <>{text}</>;
  const escapedHighlight = highlight.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escapedHighlight})`, 'gi');
  const parts = String(text).split(regex);
  return (
    <>
      {parts.map((part, i) => 
        part.toLowerCase() === highlight.toLowerCase() ? (
          <span key={i} className="bg-amber-200/80 text-slate-900 px-0.5 rounded-sm">{part}</span>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </>
  );
};

const getElapsedDayBadge = (dateString) => {
  if (!dateString) return '';
  const start = new Date(dateString);
  start.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.floor((today - start) / (1000 * 60 * 60 * 24));
  return diffDays <= 0 ? 'D-Day' : `D+${diffDays}`;
};

const DeviceAddModal = ({ isOpen, onClose, formData, setFormData, onSubmit }) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleAddCustomField = () => {
    const currentFields = formData.customFields ? formData.customFields : [];
    setFormData({ ...formData, customFields: [...currentFields, { key: '', value: '' }] });
  };

  const handleRemoveCustomField = (index) => {
    const currentFields = formData.customFields ? formData.customFields : [];
    setFormData({ ...formData, customFields: currentFields.filter((_, i) => i !== index) });
  };

  const handleUpdateCustomField = (index, field, value) => {
    const currentFields = [...(formData.customFields ? formData.customFields : [])];
    currentFields[index][field] = value;
    setFormData({ ...formData, customFields: currentFields });
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 bg-slate-900/45 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fast-fade"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white/95 backdrop-blur-2xl rounded-3xl shadow-[0_32px_72px_-12px_rgba(15,23,42,0.32)] w-full max-w-[460px] border border-white/90 relative max-h-[90dvh] flex flex-col overflow-hidden"
      >
        <div className="px-6 py-5 border-b border-slate-200/75 bg-gradient-to-b from-slate-50/95 to-white/70 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center shadow-sm shrink-0">
              <Plus className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[10px] font-extrabold font-mono text-slate-400 uppercase tracking-widest block mb-0.5">NEW HARDWARE</span>
              <h3 className="text-base font-extrabold text-slate-900 tracking-tight">테스트 디바이스 등록</h3>
            </div>
          </div>
          <span className="text-[10px] font-bold font-mono text-slate-400 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200/80">ESC</span>
        </div>

        <div className="flex-1 overflow-y-auto no-scrollbar px-6 py-5">
          <form id="deviceAddForm" onSubmit={onSubmit} className="space-y-4">
            <div>
              <label className="text-xs font-bold text-slate-500 mb-1.5 block">디바이스명</label>
              <input required value={formData.name} onChange={e=>setFormData({...formData, name: e.target.value})} placeholder="예: Galaxy S25 Ultra" className="w-full h-[40px] bg-slate-50/90 border border-slate-200/90 text-xs font-semibold text-slate-800 placeholder:text-slate-400 placeholder:font-normal rounded-xl px-3.5 outline-none focus:bg-white focus:border-slate-400 shadow-inner transition-colors" />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-500 mb-1.5 block">제조사</label>
                <input required value={formData.manufacturer} onChange={e=>setFormData({...formData, manufacturer: e.target.value})} placeholder="Samsung / Apple" className="w-full h-[40px] bg-slate-50/90 border border-slate-200/90 text-xs font-semibold text-slate-800 placeholder:text-slate-400 placeholder:font-normal rounded-xl px-3.5 outline-none focus:bg-white focus:border-slate-400 shadow-inner transition-colors" />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-500 mb-1.5 block">OS</label>
                <CustomSelect 
                  value={formData.os} onChange={val=>setFormData({...formData, os: val})} 
                  options={[{value:'Android', label:'Android'}, {value:'iOS', label:'iOS'}]}
                  className="w-full h-[40px] bg-slate-50/90 border border-slate-200/90 text-xs font-semibold rounded-xl flex items-center shadow-inner transition-colors hover:border-slate-300"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-500 mb-1.5 block">형태 (폼팩터)</label>
                <CustomSelect 
                  value={formData.type} onChange={val=>setFormData({...formData, type: val})} 
                  options={[{value:'Bar', label:'Bar'}, {value:'Fold', label:'Fold'}, {value:'Flip', label:'Flip'}]}
                  className="w-full h-[40px] bg-slate-50/90 border border-slate-200/90 text-xs font-semibold rounded-xl flex items-center shadow-inner transition-colors hover:border-slate-300"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-500 mb-1.5 block">상태</label>
                <CustomSelect 
                  value={formData.status} 
                  onChange={val=>{
                    if(val === '보관중') setFormData({...formData, status: val, renter: ''});
                    else setFormData({...formData, status: val});
                  }} 
                  options={[{value:'보관중', label:'보관중'}, {value:'사용중', label:'사용중'}, {value:'대여중', label:'대여중'}]}
                  className="w-full h-[40px] bg-slate-50/90 border border-slate-200/90 text-xs font-semibold rounded-xl flex items-center shadow-inner transition-colors hover:border-slate-300"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-500 mb-1.5 block">시리얼 / 모델 번호</label>
              <input required value={formData.serial} onChange={e=>setFormData({...formData, serial: e.target.value})} placeholder="예: SM-S938N" className="w-full h-[40px] bg-slate-50/90 border border-slate-200/90 text-xs font-semibold text-slate-800 placeholder:text-slate-400 placeholder:font-normal rounded-xl px-3.5 outline-none focus:bg-white focus:border-slate-400 shadow-inner transition-colors" />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-500 mb-1.5 block">사용 · 대여자</label>
              <input 
                value={formData.renter} onChange={e=>setFormData({...formData, renter: e.target.value})} 
                disabled={formData.status === '보관중'}
                placeholder={formData.status === '보관중' ? '보관중에는 입력할 수 없습니다' : '이름을 입력하세요'} 
                className={`w-full h-[40px] text-xs font-semibold placeholder:text-slate-400 placeholder:font-normal rounded-xl px-3.5 outline-none transition-colors shadow-inner ${formData.status === '보관중' ? 'bg-slate-100 border border-slate-200 text-slate-400 cursor-not-allowed' : 'bg-slate-50/90 border border-slate-200/90 focus:bg-white focus:border-slate-400 text-slate-800'}`} 
              />
            </div>
            
            <div className="pt-3.5 border-t border-slate-100">
              <div className="flex justify-between items-center mb-2.5">
                <label className="text-xs font-extrabold text-slate-700">추가 스펙 (커스텀 필드)</label>
                <button type="button" onClick={handleAddCustomField} className="text-[11px] font-bold text-slate-600 hover:text-slate-900 flex items-center bg-slate-100 hover:bg-slate-200/70 px-2.5 py-1 rounded-lg border border-slate-200/80 transition-colors"><Plus className="w-3 h-3 mr-1"/> 항목 추가</button>
              </div>
              <div className="space-y-2">
                {(formData.customFields ? formData.customFields : []).map((f, i) => (
                  <div key={i} className="flex gap-2 items-center animate-fast-fade">
                    <input required placeholder="항목명" value={f.key} onChange={(e) => handleUpdateCustomField(i, 'key', e.target.value)} className="w-[38%] h-[38px] text-xs font-semibold text-slate-800 placeholder:text-slate-400 placeholder:font-normal bg-white border border-slate-200 rounded-xl px-3 outline-none focus:border-slate-400 shadow-2xs transition-colors" />
                    <input placeholder="값 입력 (선택)" value={f.value} onChange={(e) => handleUpdateCustomField(i, 'value', e.target.value)} className="flex-1 min-w-0 h-[38px] text-xs font-semibold text-slate-800 placeholder:text-slate-400 placeholder:font-normal bg-white border border-slate-200 rounded-xl px-3 outline-none focus:border-slate-400 shadow-2xs transition-colors" />
                    <button type="button" onClick={() => handleRemoveCustomField(i)} className="h-[38px] w-[38px] flex items-center justify-center text-slate-400 hover:text-red-500 transition-colors bg-slate-50 hover:bg-red-50 rounded-xl border border-slate-200 hover:border-red-200 shrink-0"><X className="w-3.5 h-3.5"/></button>
                  </div>
                ))}
                {(!formData.customFields ? true : formData.customFields.length === 0) && (
                  <div className="text-center py-4 bg-slate-50/70 border border-dashed border-slate-200 rounded-2xl text-xs font-medium text-slate-400">등록된 추가 스펙 항목이 없습니다.</div>
                )}
              </div>
            </div>
          </form>
        </div>

        <div className="px-6 py-4 border-t border-slate-200/75 bg-slate-50/90 flex items-center gap-2.5 shrink-0">
          <button type="button" onClick={onClose} className="flex-1 bg-white text-slate-600 text-sm font-bold py-2.5 rounded-xl border border-slate-200/90 hover:bg-slate-100 transition-colors">취소</button>
          <button type="submit" form="deviceAddForm" className="flex-[1.5] bg-slate-900 text-white text-sm font-bold py-2.5 rounded-xl hover:bg-slate-800 transition-colors shadow-sm">디바이스 등록</button>
        </div>
      </div>
    </div>
  );
};

const DeviceDetailModal = ({ device, onClose, onUpdate, onDelete, user, customKeys, mountedUsims = [] }) => {
  const [editMode, setEditMode] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [copiedTarget, setCopiedTarget] = useState('');
  const [formData, setFormData] = useState(() => {
    if (!device) return { customFields: [] };
    const fields = [...(device.customFields ? device.customFields : [])];
    customKeys?.forEach(k => {
      if (!fields.some(f => f.key === k)) fields.push({ key: k, value: '' });
    });
    return { ...device, customFields: fields };
  });

  useEffect(() => {
    if (!device) return;
    const onKeyDown = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [device, onClose]);

  useEffect(() => {
    if (device) {
      const fields = [...(device.customFields ? device.customFields : [])];
      customKeys?.forEach(k => {
        if (!fields.some(f => f.key === k)) fields.push({ key: k, value: '' });
      });
      setFormData({ ...device, customFields: fields });
      setEditMode(false);
      setConfirmingDelete(false);
      setCopiedTarget('');
    }
  }, [device?.id]);

  if (!device) return null;
  const isViewer = user?.role === 'viewer';

  const handleCopyText = (text, labelKey) => {
    if (!text) return;
    navigator.clipboard.writeText(String(text)).then(() => {
      setCopiedTarget(labelKey);
      setTimeout(() => setCopiedTarget(''), 1600);
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onUpdate(formData);
    setEditMode(false);
    onClose();
  };

  const handleAddCustomField = () => {
    const currentFields = formData.customFields ? formData.customFields : [];
    setFormData({ ...formData, customFields: [...currentFields, { key: '', value: '' }] });
  };

  const handleRemoveCustomField = (index) => {
    const currentFields = formData.customFields ? formData.customFields : [];
    setFormData({ ...formData, customFields: currentFields.filter((_, i) => i !== index) });
  };

  const handleUpdateCustomField = (index, field, value) => {
    const currentFields = [...(formData.customFields ? formData.customFields : [])];
    currentFields[index][field] = value;
    setFormData({ ...formData, customFields: currentFields });
  };

  const statusPillCls = device.status === '사용중'
    ? 'bg-emerald-50 text-emerald-700 border-emerald-200/90'
    : device.status === '대여중'
    ? 'bg-sky-50 text-sky-700 border-sky-200/90'
    : 'bg-slate-100 text-slate-600 border-slate-200/90';

  const statusDotCls = device.status === '사용중'
    ? 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.55)]'
    : device.status === '대여중'
    ? 'bg-sky-500 shadow-[0_0_6px_rgba(14,165,233,0.55)]'
    : 'bg-slate-400';

  const elapsedBadge = device.status !== '보관중' && device.statusUpdatedAt
    ? getElapsedDayBadge(device.statusUpdatedAt)
    : '';

  const visibleCustomFields = (formData.customFields ? formData.customFields : []).filter(f => f.key && String(f.key).trim() !== '');

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fast-fade"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white/95 backdrop-blur-2xl rounded-3xl shadow-[0_32px_80px_-12px_rgba(15,23,42,0.35)] w-full max-w-[460px] border border-white/90 relative max-h-[88dvh] flex flex-col overflow-hidden"
      >
        {/* 1. 세로형 포트레이트 히어로 헤더 (아이콘 36px 밸런스 조정 + 구분선 하단 여백 pb-5 확보) */}
        <div className="px-6 pt-5 pb-5 border-b border-slate-200/75 bg-gradient-to-b from-slate-50/95 to-white/75 shrink-0">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[10.5px] font-extrabold font-mono uppercase tracking-widest text-slate-400 truncate">
                {editMode ? 'EDIT HARDWARE SPEC' : (device.manufacturer ? device.manufacturer : 'DEVICE SPEC')}
              </span>
              {!editMode && elapsedBadge && (
                <span className="text-[10px] font-extrabold font-mono bg-slate-200/75 text-slate-700 px-1.5 py-0.5 rounded-md tabular-nums shrink-0">
                  {elapsedBadge}
                </span>
              )}
            </div>

            {!editMode ? (
              <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold border shadow-2xs shrink-0 ${statusPillCls}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${statusDotCls}`} />
                <span>{device.status}</span>
              </span>
            ) : (
              <span className="text-[10px] font-bold font-mono text-slate-400 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200/80 shrink-0">
                ESC
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center shadow-[0_6px_14px_rgba(15,23,42,0.16)] shrink-0">
              <FormFactorGlyph type={editMode ? formData.type : device.type} className="w-4 h-4 text-slate-200" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight leading-snug break-words" title={device.name}>
                {editMode ? (formData.name ? formData.name : '디바이스 정보 수정') : device.name}
              </h3>
            </div>
          </div>
        </div>

        {/* 2. 바디 영역: 세로 흐름 중심의 포트레이트 스펙 시트 */}
        <div className="flex-1 overflow-y-auto no-scrollbar px-6 py-5">
          {editMode ? (
            <form id="deviceEditForm" onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-500 mb-1.5 block">디바이스명</label>
                <input required value={formData.name} onChange={e=>setFormData({...formData, name: e.target.value})} placeholder="예: Galaxy S25 Ultra" className="w-full h-[40px] bg-slate-50/90 border border-slate-200/90 text-xs font-semibold text-slate-800 placeholder:text-slate-400 placeholder:font-normal rounded-xl px-3.5 outline-none focus:bg-white focus:border-slate-400 shadow-inner transition-colors" />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-500 mb-1.5 block">제조사</label>
                  <input required value={formData.manufacturer} onChange={e=>setFormData({...formData, manufacturer: e.target.value})} placeholder="Samsung / Apple" className="w-full h-[40px] bg-slate-50/90 border border-slate-200/90 text-xs font-semibold text-slate-800 placeholder:text-slate-400 placeholder:font-normal rounded-xl px-3.5 outline-none focus:bg-white focus:border-slate-400 shadow-inner transition-colors" />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-500 mb-1.5 block">OS</label>
                  <CustomSelect value={formData.os} onChange={val=>setFormData({...formData, os: val})} options={[{value:'Android', label:'Android'}, {value:'iOS', label:'iOS'}]} className="w-full h-[40px] bg-slate-50/90 border border-slate-200/90 text-xs font-semibold rounded-xl flex items-center shadow-inner transition-colors hover:border-slate-300" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-500 mb-1.5 block">형태 (폼팩터)</label>
                  <CustomSelect value={formData.type} onChange={val=>setFormData({...formData, type: val})} options={[{value:'Bar', label:'Bar'}, {value:'Fold', label:'Fold'}, {value:'Flip', label:'Flip'}]} className="w-full h-[40px] bg-slate-50/90 border border-slate-200/90 text-xs font-semibold rounded-xl flex items-center shadow-inner transition-colors hover:border-slate-300" />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-500 mb-1.5 block">상태</label>
                  <CustomSelect 
                    value={formData.status} 
                    onChange={val=>{ if(val === '보관중') setFormData({...formData, status: val, renter: ''}); else setFormData({...formData, status: val}); }} 
                    options={[{value:'보관중', label:'보관중'}, {value:'사용중', label:'사용중'}, {value:'대여중', label:'대여중'}]}
                    className="w-full h-[40px] bg-slate-50/90 border border-slate-200/90 text-xs font-semibold rounded-xl flex items-center shadow-inner transition-colors hover:border-slate-300"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-500 mb-1.5 block">시리얼 / 모델 번호</label>
                <input required value={formData.serial ? formData.serial : ''} onChange={e=>setFormData({...formData, serial: e.target.value})} placeholder="예: SM-S938N" className="w-full h-[40px] bg-slate-50/90 border border-slate-200/90 text-xs font-semibold text-slate-800 placeholder:text-slate-400 placeholder:font-normal rounded-xl px-3.5 outline-none focus:bg-white focus:border-slate-400 shadow-inner transition-colors" />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-500 mb-1.5 block">사용 · 대여자</label>
                <input 
                  value={formData.renter} onChange={e=>setFormData({...formData, renter: e.target.value})} 
                  disabled={formData.status === '보관중'}
                  placeholder={formData.status === '보관중' ? '보관중에는 입력할 수 없습니다' : '이름을 입력하세요'}
                  className={`w-full h-[40px] text-xs font-semibold placeholder:text-slate-400 placeholder:font-normal rounded-xl px-3.5 outline-none transition-colors shadow-inner ${formData.status === '보관중' ? 'bg-slate-100 border border-slate-200 text-slate-400 cursor-not-allowed' : 'bg-slate-50/90 border border-slate-200/90 focus:bg-white focus:border-slate-400 text-slate-800'}`} 
                />
              </div>

              <div className="pt-3.5 border-t border-slate-100">
                <div className="flex justify-between items-center mb-2.5">
                  <label className="text-xs font-extrabold text-slate-700">추가 스펙 (커스텀 필드)</label>
                  <button type="button" onClick={handleAddCustomField} className="text-[11px] font-bold text-slate-600 hover:text-slate-900 flex items-center bg-slate-100 hover:bg-slate-200/70 px-2.5 py-1 rounded-lg border border-slate-200/80 transition-colors"><Plus className="w-3 h-3 mr-1"/> 항목 추가</button>
                </div>
                <div className="space-y-2">
                  {(formData.customFields ? formData.customFields : []).map((f, i) => (
                    <div key={i} className="flex gap-2 items-center animate-fast-fade">
                      <input required placeholder="항목명" value={f.key} onChange={(e) => handleUpdateCustomField(i, 'key', e.target.value)} className="w-[38%] h-[38px] text-xs font-semibold text-slate-800 placeholder:text-slate-400 placeholder:font-normal bg-white border border-slate-200 rounded-xl px-3 outline-none focus:border-slate-400 shadow-2xs transition-colors" />
                      <input placeholder="값 입력 (선택)" value={f.value} onChange={(e) => handleUpdateCustomField(i, 'value', e.target.value)} className="flex-1 min-w-0 h-[38px] text-xs font-semibold text-slate-800 placeholder:text-slate-400 placeholder:font-normal bg-white border border-slate-200 rounded-xl px-3 outline-none focus:border-slate-400 shadow-2xs transition-colors" />
                      <button type="button" onClick={() => handleRemoveCustomField(i)} className="h-[38px] w-[38px] flex items-center justify-center text-slate-400 hover:text-red-500 transition-colors bg-slate-50 hover:bg-red-50 rounded-xl border border-slate-200 hover:border-red-200 shrink-0"><X className="w-3.5 h-3.5"/></button>
                    </div>
                  ))}
                  {(!formData.customFields ? true : formData.customFields.length === 0) && (
                    <div className="text-center py-4 bg-slate-50/70 border border-dashed border-slate-200 rounded-2xl text-xs font-medium text-slate-400">등록된 추가 스펙 항목이 없습니다.</div>
                  )}
                </div>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              {/* 안정적인 2열 + 풀와이드 세로 적층 벤토 타일 */}
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-slate-50/90 border border-slate-200/80 rounded-2xl p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block mb-2">OS · 폼팩터</span>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`text-[11px] font-extrabold px-2 py-0.5 rounded-md border ${
                      device.os === 'iOS' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-800 border-slate-200/90 shadow-2xs'
                    }`}>
                      {device.os}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-extrabold text-slate-700">
                      <FormFactorGlyph type={device.type} className="w-3.5 h-3.5 text-slate-400" />
                      <span>{device.type}</span>
                    </span>
                  </div>
                </div>

                <div className="bg-slate-50/90 border border-slate-200/80 rounded-2xl p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block mb-2">사용 · 대여자</span>
                  {device.renter ? (
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[10px] font-extrabold flex items-center justify-center shrink-0">
                        {String(device.renter).charAt(0)}
                      </span>
                      <span className="text-xs font-extrabold text-slate-900 truncate" title={device.renter}>
                        {device.renter}
                      </span>
                    </div>
                  ) : (
                    <span className="text-xs font-semibold text-slate-400">보관 대기중</span>
                  )}
                </div>

                {/* 시리얼/모델 번호 풀와이드 타일 */}
                <div className="col-span-2 bg-slate-50/90 border border-slate-200/80 rounded-2xl px-4 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block mb-0.5">시리얼 / 모델 번호</span>
                    <div className="text-sm font-extrabold font-mono text-slate-900 tracking-wide truncate" title={device.serial ? device.serial : '-'}>
                      {device.serial ? device.serial : '-'}
                    </div>
                  </div>
                  {device.serial && (
                    <button
                      type="button"
                      onClick={() => handleCopyText(device.serial, 'serial')}
                      className={`px-3 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 shrink-0 transition-colors shadow-2xs ${
                        copiedTarget === 'serial'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200/90'
                      }`}
                      title="시리얼 번호 복사"
                    >
                      {copiedTarget === 'serial' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-400" />}
                      <span>{copiedTarget === 'serial' ? '복사됨' : '복사'}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* 장착 USIM 하드웨어 트레이 슬롯 */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                    <CreditCard className="w-3.5 h-3.5 text-slate-400" />
                    <span>장착 USIM 슬롯</span>
                  </span>
                  {mountedUsims.length > 0 && (
                    <span className="text-[10px] font-extrabold font-mono text-slate-400 tabular-nums">
                      {mountedUsims.length} SIM ACTIVE
                    </span>
                  )}
                </div>

                {mountedUsims.length > 0 ? (
                  <div className="space-y-2">
                    {mountedUsims.map((u, idx) => {
                      const info = formatSimTag(u);
                      const copyKey = `sim-${idx}`;
                      return (
                        <div
                          key={u.id ? u.id : copyKey}
                          className="bg-slate-900 text-white px-4 py-3.5 rounded-2xl border border-slate-800 shadow-[0_10px_22px_rgba(15,23,42,0.14)] flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              <span className={`w-2 h-2 rounded-full shrink-0 ${info?.isAuth ? 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.7)]' : 'bg-slate-500'}`} />
                              <span className="text-[11px] font-extrabold font-mono text-slate-300 truncate">{u.carrier ? u.carrier : 'SIM'} · {u.usimNo ? u.usimNo : info?.shortNo}</span>
                              {info?.isAuth && (
                                <span className="text-[9.5px] font-extrabold text-emerald-300 bg-emerald-500/15 border border-emerald-400/30 px-1.5 py-0.5 rounded-md shrink-0">
                                  인증가능
                                </span>
                              )}
                            </div>
                            <div className="text-sm font-extrabold font-mono text-white tracking-wider pl-4 truncate">
                              {u.phone ? u.phone : '전화번호 미등록'}
                            </div>
                          </div>

                          {u.phone && (
                            <button
                              type="button"
                              onClick={() => handleCopyText(u.phone, copyKey)}
                              className={`px-3 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 shrink-0 transition-colors ${
                                copiedTarget === copyKey
                                  ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
                                  : 'bg-white/10 hover:bg-white/20 text-slate-200 border-white/10'
                              }`}
                              title="전화번호 복사"
                            >
                              {copiedTarget === copyKey ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5 text-slate-300" />}
                              <span>{copiedTarget === copyKey ? '복사됨' : '복사'}</span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-xs font-semibold text-slate-400 bg-slate-50/70 px-4 py-4 rounded-2xl border border-dashed border-slate-200 text-center">
                    현재 장착된 USIM 회선이 없습니다
                  </div>
                )}
              </div>

              {/* 커스텀 스펙 세로 리스트 (세로형 모달에 가장 어울리는 정갈한 1열 스펙 테이블) */}
              {visibleCustomFields.length > 0 && (
                <div>
                  <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider block mb-2">
                    추가 하드웨어 스펙
                  </span>
                  <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 divide-y divide-slate-200/60 overflow-hidden">
                    {visibleCustomFields.map((f, i) => (
                      <div key={i} className="px-4 py-3 flex items-center justify-between gap-4">
                        <span className="text-xs font-bold text-slate-500 shrink-0">{f.key}</span>
                        <span className="text-xs font-extrabold text-slate-900 truncate text-right" title={f.value ? f.value : '-'}>
                          {f.value ? f.value : '-'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
        
        {/* 3. 하단 액션 독 */}
        {editMode ? (
          <div className="px-6 py-4 border-t border-slate-200/75 bg-slate-50/90 flex items-center gap-2.5 shrink-0">
            <button type="button" onClick={() => setEditMode(false)} className="flex-1 bg-white text-slate-600 text-sm font-bold py-2.5 rounded-xl border border-slate-200/90 hover:bg-slate-100 transition-colors">취소</button>
            <button type="submit" form="deviceEditForm" className="flex-[1.5] bg-slate-900 text-white text-sm font-bold py-2.5 rounded-xl shadow-sm hover:bg-slate-800 transition-colors">변경사항 저장</button>
          </div>
        ) : (
          !isViewer && (
            <div className="px-6 py-4 border-t border-slate-200/75 bg-slate-50/90 shrink-0">
              {confirmingDelete ? (
                <div className="flex items-center justify-between gap-2 animate-fast-fade">
                  <span className="text-xs font-extrabold text-red-600 truncate pl-1">이 단말기를 삭제할까요?</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setConfirmingDelete(false)}
                      className="px-3.5 py-2 rounded-xl bg-white text-slate-600 text-xs font-bold border border-slate-200/90 hover:bg-slate-100 transition-colors"
                    >
                      취소
                    </button>
                    <button
                      type="button"
                      onClick={() => { onDelete(device.id); onClose(); }}
                      className="px-3.5 py-2 rounded-xl bg-red-500 text-white text-xs font-bold hover:bg-red-600 transition-colors shadow-xs flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>영구 삭제</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(true)}
                    className="px-3.5 py-2.5 bg-white hover:bg-red-50 text-slate-400 hover:text-red-600 text-sm font-bold rounded-xl transition-colors border border-slate-200/90 hover:border-red-200 flex items-center justify-center shrink-0"
                    title="디바이스 삭제"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditMode(true)}
                    className="flex-1 bg-slate-900 text-white text-sm font-bold py-2.5 rounded-xl hover:bg-slate-800 transition-colors shadow-sm flex items-center justify-center gap-2"
                  >
                    <Edit className="w-3.5 h-3.5 text-slate-300" />
                    <span>스펙 및 상태 수정</span>
                  </button>
                </div>
              )}
            </div>
          )
        )}
      </div>
    </div>
  );
};

const KanbanBoard = ({ devices, usimsByDevice, user, onStatusChange, onShowDetails, onListScroll }) => {
  const [draggingId, setDraggingId] = useState(null);
  const [dragOverCol, setDragOverCol] = useState(null);
  const [justDockedCol, setJustDockedCol] = useState(null);

  const draggingDevice = draggingId ? devices.find(d => d.id === draggingId) : null;

  const columns = [
    {
      id: '보관중',
      title: '보관중',
      subtitle: 'STANDBY',
      dot: 'bg-slate-400',
      dockRing: 'border-slate-500/80 bg-white/85 shadow-[0_20px_45px_-12px_rgba(15,23,42,0.18),0_0_0_3px_rgba(100,116,139,0.15)]',
      snapRing: 'ring-2 ring-slate-400/60',
      topBeam: 'from-transparent via-slate-500 to-transparent',
      headerActive: 'bg-slate-900 text-white border-slate-800 shadow-sm',
      badgeActive: 'bg-white/15 text-white border-white/20',
      slotCls: 'border-slate-400/70 bg-slate-900/[0.04] text-slate-600'
    },
    {
      id: '사용중',
      title: '사용중',
      subtitle: 'ACTIVE',
      dot: 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.5)]',
      dockRing: 'border-emerald-500/80 bg-white/90 shadow-[0_20px_45px_-12px_rgba(16,185,129,0.22),0_0_0_3px_rgba(16,185,129,0.16)]',
      snapRing: 'ring-2 ring-emerald-500/60',
      topBeam: 'from-transparent via-emerald-500 to-transparent',
      headerActive: 'bg-emerald-950 text-white border-emerald-800 shadow-sm',
      badgeActive: 'bg-emerald-500/25 text-emerald-200 border-emerald-400/30',
      slotCls: 'border-emerald-500/60 bg-emerald-500/[0.06] text-emerald-700'
    },
    {
      id: '대여중',
      title: '대여중',
      subtitle: 'CHECKED OUT',
      dot: 'bg-sky-500 shadow-[0_0_6px_rgba(14,165,233,0.5)]',
      dockRing: 'border-sky-500/80 bg-white/90 shadow-[0_20px_45px_-12px_rgba(14,165,233,0.22),0_0_0_3px_rgba(14,165,233,0.16)]',
      snapRing: 'ring-2 ring-sky-500/60',
      topBeam: 'from-transparent via-sky-500 to-transparent',
      headerActive: 'bg-sky-950 text-white border-sky-800 shadow-sm',
      badgeActive: 'bg-sky-500/25 text-sky-200 border-sky-400/30',
      slotCls: 'border-sky-500/60 bg-sky-500/[0.06] text-sky-700'
    }
  ];

  const handleDragStart = (e, deviceId) => {
    e.dataTransfer.setData('deviceId', deviceId);
    e.dataTransfer.effectAllowed = 'move';
    setTimeout(() => setDraggingId(deviceId), 0);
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
    const sourceDevice = draggingDevice;
    setDraggingId(null);
    setDragOverCol(null);
    if (user.role === 'viewer') return;
    const deviceId = e.dataTransfer.getData('deviceId');
    if (!sourceDevice || sourceDevice.status !== targetStatus) {
      setJustDockedCol(targetStatus);
      setTimeout(() => setJustDockedCol(null), 650);
    }
    onStatusChange(deviceId, targetStatus);
  };

  const calculateDDay = (dateString) => {
    if (!dateString) return '';
    const start = new Date(dateString);
    start.setHours(0, 0, 0, 0);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const diffTime = today - start;
    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
    return diffDays === 0 ? 'D-Day' : `D+${diffDays}`;
  };

  return (
    <div className="flex h-full gap-4 md:gap-5 w-full animate-fade-in pt-2 px-1 pb-4 overflow-x-auto no-scrollbar snap-x snap-mandatory md:snap-none">
      {columns.map(col => {
        const colDevices = devices.filter(d => d.status === col.id);
        const isSameOriginCol = draggingDevice && draggingDevice.status === col.id;
        const isDocking = dragOverCol === col.id && !isSameOriginCol;
        const isDimmed = Boolean(draggingId) && dragOverCol !== col.id && !isSameOriginCol;
        const isJustDocked = justDockedCol === col.id;

        return (
          <div
            key={col.id}
            onDragOver={(e) => handleDragOver(e, col.id)}
            onDragLeave={(e) => handleDragLeave(e, col.id)}
            onDrop={(e) => handleDrop(e, col.id)}
            className={`relative overflow-hidden flex-1 min-w-[280px] md:min-w-[305px] snap-center rounded-2xl p-3 md:p-3.5 flex flex-col backdrop-blur-xl border transition-all duration-200 ease-out ${
              isDocking
                ? `${col.dockRing} -translate-y-0.5 scale-[1.006]`
                : isDimmed
                ? 'bg-white/45 border-white/60 opacity-70 scale-[0.995]'
                : 'bg-white/60 border-white/85 shadow-[0_10px_30px_rgba(15,23,42,0.04)]'
            } ${isJustDocked ? col.snapRing : ''}`}
          >
            {/* 도킹 시 상단 엣지 매그네틱 라이트 빔 */}
            <div
              className={`pointer-events-none absolute inset-x-6 top-0 h-[2.5px] rounded-full bg-gradient-to-r ${col.topBeam} transition-opacity duration-200 ${
                isDocking || isJustDocked ? 'opacity-100' : 'opacity-0'
              }`}
            />

            {/* 매트 하드웨어 스타일 도킹 트레이 헤더 캡 */}
            <div
              className={`flex items-center justify-between mb-3 px-3 py-2.5 rounded-xl border shrink-0 transition-all duration-200 ${
                isDocking
                  ? col.headerActive
                  : 'bg-slate-900/[0.045] border-slate-900/[0.06]'
              }`}
            >
              <div className="flex items-center space-x-2.5 min-w-0">
                <span className={`w-2 h-2 rounded-full shrink-0 ${col.dot} ${isDocking ? 'animate-ping' : ''}`} />
                <h3 className={`text-[13px] font-bold tracking-tight truncate ${isDocking ? 'text-white' : 'text-slate-800'}`}>
                  {col.title}
                </h3>
                <span className={`text-[9px] font-extrabold tracking-widest hidden sm:inline ${isDocking ? 'text-white/75' : 'text-slate-400'}`}>
                  {isDocking ? 'DOCK READY' : col.subtitle}
                </span>
              </div>
              <span
                className={`text-[11px] px-2.5 py-0.5 rounded-full border font-bold tabular-nums transition-colors ${
                  isDocking
                    ? col.badgeActive
                    : 'bg-white/95 shadow-2xs text-slate-700 border-slate-200/80'
                }`}
              >
                {colDevices.length}
              </span>
            </div>

            {/* 도킹 대기 슬롯 인디케이터 (상단에 즉시 노출되어 스크롤이 길어도 한눈에 보임) */}
            <div
              className={`grid transition-[grid-template-rows,opacity,margin] duration-200 ease-out shrink-0 ${
                isDocking ? 'grid-rows-[1fr] opacity-100 mb-2.5' : 'grid-rows-[0fr] opacity-0 mb-0 pointer-events-none'
              }`}
            >
              <div className="overflow-hidden">
                <div className={`rounded-xl border-2 border-dashed px-3 py-3 flex items-center justify-center gap-2 text-xs font-bold ${col.slotCls}`}>
                  <span className={`w-2 h-2 rounded-full ${col.dot}`} />
                  <span className="truncate">
                    {draggingDevice ? `'${draggingDevice.name}' 여기에 도킹` : `여기에 놓아 '${col.title}' 전환`}
                  </span>
                </div>
              </div>
            </div>

            <div onScroll={onListScroll} className="flex-1 overflow-y-auto space-y-2.5 no-scrollbar pb-2 px-0.5">
              {colDevices.map(device => {
                const mountedList = usimsByDevice[device.name] || [];
                const isMyDevice = user?.name && device.renter && device.renter.trim() === user.name.trim();
                const isBeingDragged = draggingId === device.id;

                return (
                  <div
                    key={device.id}
                    draggable={user.role !== 'viewer'}
                    onDragStart={(e) => handleDragStart(e, device.id)}
                    onDragEnd={handleDragEnd}
                    onClick={() => onShowDetails(device)}
                    className={`relative overflow-hidden p-3.5 md:p-4 rounded-xl border transition-all duration-200 group ${
                      isBeingDragged
                        ? 'bg-slate-900/[0.055] border-slate-300/90 shadow-[inset_0_3px_8px_rgba(15,23,42,0.12),inset_0_1px_2px_rgba(15,23,42,0.08)] scale-[0.985]'
                        : isMyDevice
                        ? 'bg-white/95 border-slate-400/80 shadow-[0_6px_18px_rgba(15,23,42,0.08)] hover:-translate-y-0.5'
                        : 'bg-white/95 border-slate-200/85 shadow-[0_2px_8px_rgba(15,23,42,0.03)] hover:border-slate-300 hover:shadow-[0_10px_24px_rgba(15,23,42,0.08)] hover:-translate-y-0.5'
                    } ${user.role !== 'viewer' ? 'cursor-grab active:cursor-grabbing active:scale-[1.015] active:-rotate-[0.8deg] active:shadow-[0_16px_32px_rgba(15,23,42,0.14)]' : 'cursor-pointer'}`}
                  >
                    {/* 드래그 중 원래 자리에 나타나는 CNC 알루미늄 오목 빈 베젤 홈 (Recessed Bay) */}
                    {isBeingDragged && (
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center select-none">
                        <span className="absolute top-2 left-2.5 w-2 h-2 border-t-[1.5px] border-l-[1.5px] border-slate-400/60 rounded-tl-[2px]" />
                        <span className="absolute top-2 right-2.5 w-2 h-2 border-t-[1.5px] border-r-[1.5px] border-slate-400/60 rounded-tr-[2px]" />
                        <span className="absolute bottom-2 left-2.5 w-2 h-2 border-b-[1.5px] border-l-[1.5px] border-slate-400/60 rounded-bl-[2px]" />
                        <span className="absolute bottom-2 right-2.5 w-2 h-2 border-b-[1.5px] border-r-[1.5px] border-slate-400/60 rounded-br-[2px]" />
                        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-900/[0.04] border border-slate-400/30">
                          <FormFactorGlyph type={device.type} className="w-3 h-3 text-slate-400" />
                          <span className="text-[10px] font-extrabold font-mono tracking-[0.18em] text-slate-400 uppercase">
                            UNDOCKED
                          </span>
                        </div>
                        {device.serial && (
                          <span className="mt-1 text-[9px] font-bold font-mono tracking-wider text-slate-400/70 truncate max-w-[80%]">
                            {device.serial}
                          </span>
                        )}
                      </div>
                    )}

                    {/* 기존 카드 본문: 드래그 중에는 높이는 유지한 채 깔끔하게 숨김 */}
                    <div className={isBeingDragged ? 'invisible' : ''}>
                      {/* 상단 메타: 제조사 + D-Day + 폼팩터 하드웨어 배지 */}
                      <div className="flex justify-between items-center mb-1.5 gap-2">
                        <span className="text-[10px] font-bold uppercase text-slate-400 tracking-wider truncate max-w-[110px]" title={device.manufacturer}>
                          {device.manufacturer}
                        </span>
                        <div className="flex items-center space-x-1.5 shrink-0">
                          {device.status !== '보관중' && device.statusUpdatedAt && (
                            <span className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md border border-slate-200/90 font-bold font-mono tabular-nums whitespace-nowrap">
                              {calculateDDay(device.statusUpdatedAt)}
                            </span>
                          )}
                          <span
                            className="inline-flex items-center gap-1 text-[10px] bg-slate-50 text-slate-600 px-2 py-0.5 rounded-md border border-slate-200/80 font-semibold truncate"
                            title={device.type}
                          >
                            <FormFactorGlyph type={device.type} className="w-3 h-3 text-slate-500 shrink-0" />
                            <span>{device.type}</span>
                          </span>
                        </div>
                      </div>

                      {/* 기기명 */}
                      <h4 className="text-sm font-extrabold text-slate-900 tracking-tight mb-2.5 truncate group-hover:text-slate-950" title={device.name}>
                        {device.name}
                      </h4>

                      {/* 장착된 USIM 마이크로 칩 (있을 때만 유심번호 4자리 · 뒷번호 4자리 표시) */}
                      {mountedList.length > 0 && (
                        <div className="mb-2.5">
                          <SimMicroChip usims={mountedList} />
                        </div>
                      )}

                      {/* 하단 스펙 바: OS + 대여자 캡슐 */}
                      <div className="flex justify-between items-center text-xs border-t border-slate-100 pt-2.5 gap-2">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md border truncate max-w-[90px] ${
                            device.os === 'iOS'
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-slate-100/90 text-slate-700 border-slate-200/90'
                          }`}
                          title={device.os}
                        >
                          {device.os}
                        </span>

                        {device.renter ? (
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border truncate max-w-[145px] ${
                              isMyDevice
                                ? 'bg-slate-800 text-white border-slate-800 shadow-2xs'
                                : 'bg-slate-100/90 text-slate-700 border-slate-200/90'
                            }`}
                            title={device.renter}
                          >
                            <User className={`w-3 h-3 mr-1 shrink-0 ${isMyDevice ? 'text-slate-300' : 'text-slate-400'}`} />
                            <span className="truncate">{device.renter}</span>
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400 font-medium">대기중</span>
                        )}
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

// --- 가로 행 전용: 60fps requestAnimationFrame 관성 보간(Lerp) 스무스 휠 트랙 ---
const WheelHorizontalTrack = ({ children, className }) => {
  const trackRef = useRef(null);
  const animStateRef = useRef({ target: 0, current: 0, rafId: null, active: false });

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;

    const st = animStateRef.current;
    st.current = el.scrollLeft;
    st.target = el.scrollLeft;

    const step = () => {
      const diff = st.target - st.current;
      if (Math.abs(diff) < 0.5) {
        el.scrollLeft = st.target;
        st.current = st.target;
        st.active = false;
        st.rafId = null;
        return;
      }
      st.current += diff * 0.22;
      el.scrollLeft = st.current;
      st.rafId = requestAnimationFrame(step);
    };

    const onWheel = (e) => {
      // 트랙패드 두 손가락 가로 스와이프는 브라우저 네이티브 관성 그대로 통과
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        if (st.rafId) {
          cancelAnimationFrame(st.rafId);
          st.rafId = null;
          st.active = false;
        }
        return;
      }

      const maxScroll = el.scrollWidth - el.clientWidth;
      if (maxScroll <= 0) return;

      e.preventDefault();

      // deltaMode === 1 (줄 단위 마우스 휠) 보정
      const rawDelta = e.deltaMode === 1 ? e.deltaY * 36 : e.deltaY;

      // 트랙패드의 미세 연속 세로 입력은 지연 없이 즉시 반영하고, 마우스 휠 노치 입력은 부드럽게 관성 보간
      const isFineTrackpad = e.deltaMode === 0 && Math.abs(rawDelta) < 18;
      if (isFineTrackpad && !st.active) {
        el.scrollLeft = Math.max(0, Math.min(maxScroll, el.scrollLeft + rawDelta));
        st.current = el.scrollLeft;
        st.target = el.scrollLeft;
        return;
      }

      if (!st.active) {
        st.current = el.scrollLeft;
        st.target = el.scrollLeft;
      }

      st.target = Math.max(0, Math.min(maxScroll, st.target + rawDelta * 1.35));

      if (!st.active) {
        st.active = true;
        st.rafId = requestAnimationFrame(step);
      }
    };

    const onNativeScroll = () => {
      if (!st.active) {
        st.current = el.scrollLeft;
        st.target = el.scrollLeft;
      }
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('scroll', onNativeScroll, { passive: true });
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('scroll', onNativeScroll);
      if (st.rafId) cancelAnimationFrame(st.rafId);
    };
  }, []);

  return (
    <div ref={trackRef} className={className} style={{ willChange: 'scroll-position' }}>
      {children}
    </div>
  );
};

// --- PC 전용 3행 원스크린 피팅 슬라이드 데크 (좌측 상태 타이틀 레일 + 우측 1줄 카드 트랙) ---
const HorizontalRowBoard = ({ devices, usimsByDevice, user, onStatusChange, onShowDetails }) => {
  const [draggingId, setDraggingId] = useState(null);
  const [dragOverRow, setDragOverRow] = useState(null);
  const [justDockedRow, setJustDockedRow] = useState(null);

  const draggingDevice = draggingId ? devices.find(d => d.id === draggingId) : null;

  const rows = [
    {
      id: '보관중',
      title: '보관중',
      subtitle: 'STANDBY',
      dot: 'bg-slate-400',
      dockRing: 'border-slate-500/80 bg-white/95 shadow-[0_18px_40px_-12px_rgba(15,23,42,0.18),0_0_0_3px_rgba(100,116,139,0.14)]',
      snapRing: 'ring-2 ring-slate-400/60',
      sideBeam: 'from-transparent via-slate-500 to-transparent',
      railActive: 'bg-slate-900 text-white border-slate-800 shadow-sm',
      badgeActive: 'bg-white/15 text-white border-white/20',
      slotCls: 'border-slate-400/70 bg-slate-900/[0.04] text-slate-600'
    },
    {
      id: '사용중',
      title: '사용중',
      subtitle: 'ACTIVE',
      dot: 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.5)]',
      dockRing: 'border-emerald-500/80 bg-white/95 shadow-[0_18px_40px_-12px_rgba(16,185,129,0.22),0_0_0_3px_rgba(16,185,129,0.15)]',
      snapRing: 'ring-2 ring-emerald-500/60',
      sideBeam: 'from-transparent via-emerald-500 to-transparent',
      railActive: 'bg-emerald-950 text-white border-emerald-800 shadow-sm',
      badgeActive: 'bg-emerald-500/25 text-emerald-200 border-emerald-400/30',
      slotCls: 'border-emerald-500/60 bg-emerald-500/[0.06] text-emerald-700'
    },
    {
      id: '대여중',
      title: '대여중',
      subtitle: 'CHECKED OUT',
      dot: 'bg-sky-500 shadow-[0_0_6px_rgba(14,165,233,0.5)]',
      dockRing: 'border-sky-500/80 bg-white/95 shadow-[0_18px_40px_-12px_rgba(14,165,233,0.22),0_0_0_3px_rgba(14,165,233,0.15)]',
      snapRing: 'ring-2 ring-sky-500/60',
      sideBeam: 'from-transparent via-sky-500 to-transparent',
      railActive: 'bg-sky-950 text-white border-sky-800 shadow-sm',
      badgeActive: 'bg-sky-500/25 text-sky-200 border-sky-400/30',
      slotCls: 'border-sky-500/60 bg-sky-500/[0.06] text-sky-700'
    }
  ];

  const handleDragStart = (e, deviceId) => {
    e.dataTransfer.setData('deviceId', deviceId);
    e.dataTransfer.effectAllowed = 'move';
    setTimeout(() => setDraggingId(deviceId), 0);
  };

  const handleDragEnd = () => {
    setDraggingId(null);
    setDragOverRow(null);
  };

  const handleDragOver = (e, rowId) => {
    e.preventDefault();
    if (user.role !== 'viewer' && dragOverRow !== rowId) {
      setDragOverRow(rowId);
    }
  };

  const handleDragLeave = (e, rowId) => {
    if (!e.currentTarget.contains(e.relatedTarget) && dragOverRow === rowId) {
      setDragOverRow(null);
    }
  };

  const handleDrop = (e, targetStatus) => {
    e.preventDefault();
    const sourceDevice = draggingDevice;
    setDraggingId(null);
    setDragOverRow(null);
    if (user.role === 'viewer') return;
    const deviceId = e.dataTransfer.getData('deviceId');
    if (!sourceDevice || sourceDevice.status !== targetStatus) {
      setJustDockedRow(targetStatus);
      setTimeout(() => setJustDockedRow(null), 650);
    }
    onStatusChange(deviceId, targetStatus);
  };

  const calculateDDay = (dateString) => {
    if (!dateString) return '';
    const start = new Date(dateString);
    start.setHours(0, 0, 0, 0);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const diffTime = today - start;
    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
    return diffDays === 0 ? 'D-Day' : `D+${diffDays}`;
  };

  return (
    <div className="flex flex-col h-full gap-2.5 w-full animate-fade-in pb-1 overflow-hidden">
      {rows.map(row => {
        const rowDevices = devices.filter(d => d.status === row.id);
        const isSameOriginRow = draggingDevice && draggingDevice.status === row.id;
        const isDocking = dragOverRow === row.id && !isSameOriginRow;
        const isDimmed = Boolean(draggingId) && dragOverRow !== row.id && !isSameOriginRow;
        const isJustDocked = justDockedRow === row.id;

        return (
          <div
            key={row.id}
            onDragOver={(e) => handleDragOver(e, row.id)}
            onDragLeave={(e) => handleDragLeave(e, row.id)}
            onDrop={(e) => handleDrop(e, row.id)}
            className={`relative flex-1 min-h-0 rounded-2xl p-2.5 flex flex-row items-stretch gap-3 border transition-colors duration-200 ${
              isDocking
                ? row.dockRing
                : isDimmed
                ? 'bg-white/55 border-white/60 opacity-65'
                : 'bg-white/80 border-white/90 shadow-[0_8px_24px_rgba(15,23,42,0.04)]'
            } ${isJustDocked ? row.snapRing : ''}`}
          >
            {/* 도킹 시 좌측 엣지 매그네틱 라이트 빔 */}
            <div
              className={`pointer-events-none absolute inset-y-4 left-0 w-[3px] rounded-full bg-gradient-to-b ${row.sideBeam} transition-opacity duration-200 ${
                isDocking || isJustDocked ? 'opacity-100' : 'opacity-0'
              }`}
            />

            {/* 좌측 고정 상태 타이틀 하드웨어 레일 (빅 넘버 텔레메트리 + 점유율 마이크로 게이지) */}
            <div
              className={`w-[114px] xl:w-[126px] shrink-0 rounded-xl px-3.5 py-3 border flex flex-col justify-between transition-colors duration-200 select-none ${
                isDocking
                  ? row.railActive
                  : 'bg-gradient-to-b from-slate-900/[0.03] to-slate-900/[0.06] border-slate-900/[0.07] shadow-[inset_0_1px_0_rgba(255,255,255,0.75)]'
              }`}
            >
              <div>
                <div className="flex items-center gap-2 mb-0.5">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${row.dot} ${isDocking ? 'animate-ping' : ''}`} />
                  <h3 className={`text-[13px] font-extrabold tracking-tight truncate ${isDocking ? 'text-white' : 'text-slate-900'}`}>
                    {row.title}
                  </h3>
                </div>
                <span className={`text-[9px] font-extrabold font-mono tracking-widest block truncate pl-4 ${isDocking ? 'text-white/75' : 'text-slate-400'}`}>
                  {isDocking ? 'DOCK READY' : row.subtitle}
                </span>
              </div>

              <div className="pt-2">
                <div className="flex items-baseline gap-1 mb-1.5">
                  <span className={`text-2xl font-black font-mono leading-none tracking-tight tabular-nums ${isDocking ? 'text-white' : 'text-slate-900'}`}>
                    {rowDevices.length}
                  </span>
                  <span className={`text-[11px] font-bold font-mono tabular-nums ${isDocking ? 'text-white/50' : 'text-slate-400'}`}>
                    /{devices.length}
                  </span>
                </div>
                <div className={`w-full h-1 rounded-full overflow-hidden ${isDocking ? 'bg-white/20' : 'bg-slate-900/[0.08]'}`}>
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${isDocking ? 'bg-white' : row.dot}`}
                    style={{ width: `${devices.length > 0 ? Math.round((rowDevices.length / devices.length) * 100) : 0}%` }}
                  />
                </div>
              </div>
            </div>

            {/* 우측 1줄 좌우 슬라이드 트랙 (호버 시 상단 테두리 및 하단 그림자 잘림 방지용 -my-1 py-1 여유 공간 확보) */}
            <WheelHorizontalTrack className="flex-1 min-w-0 flex items-stretch gap-2.5 overflow-x-auto overflow-y-hidden no-scrollbar -my-1 py-1 pl-0.5 pr-1">
              {/* 드래그 오버 시 맨 앞에 즉시 나타나는 도킹 슬롯 */}
              {isDocking && (
                <div className={`w-[236px] shrink-0 h-full rounded-xl border-2 border-dashed px-3 py-2 flex flex-col items-center justify-center text-center gap-1.5 text-xs font-bold animate-fast-fade ${row.slotCls}`}>
                  <span className={`w-2 h-2 rounded-full ${row.dot}`} />
                  <span className="truncate w-full">
                    {draggingDevice ? `'${draggingDevice.name}'` : '선택 단말기'}
                  </span>
                  <span className="text-[10px] opacity-80">여기에 도킹</span>
                </div>
              )}

              {rowDevices.length === 0 && !isDocking ? (
                <div className="w-full h-full rounded-xl border border-dashed border-slate-200/90 bg-slate-50/50 flex items-center justify-center text-xs font-semibold text-slate-400">
                  현재 '{row.title}' 상태의 단말기가 없습니다 (카드를 드래그해 이동 가능)
                </div>
              ) : (
                rowDevices.map(device => {
                  const mountedList = usimsByDevice[device.name] || [];
                  const isMyDevice = user?.name && device.renter && device.renter.trim() === user.name.trim();
                  const isBeingDragged = draggingId === device.id;

                  return (
                    <div
                      key={device.id}
                      draggable={user.role !== 'viewer'}
                      onDragStart={(e) => handleDragStart(e, device.id)}
                      onDragEnd={handleDragEnd}
                      onClick={() => onShowDetails(device)}
                      className={`relative w-[238px] xl:w-[248px] shrink-0 h-full overflow-hidden px-3.5 py-2.5 rounded-xl border flex flex-col justify-between transition-transform duration-150 group ${
                        isBeingDragged
                          ? 'bg-slate-900/[0.055] border-slate-300/90 shadow-[inset_0_3px_8px_rgba(15,23,42,0.12),inset_0_1px_2px_rgba(15,23,42,0.08)] scale-[0.985]'
                          : isMyDevice
                          ? 'bg-white border-slate-400/85 shadow-[0_4px_14px_rgba(15,23,42,0.07)] hover:-translate-y-0.5'
                          : 'bg-white border-slate-200/90 shadow-[0_2px_6px_rgba(15,23,42,0.025)] hover:border-slate-300 hover:shadow-[0_8px_18px_rgba(15,23,42,0.07)] hover:-translate-y-0.5'
                      } ${user.role !== 'viewer' ? 'cursor-grab active:cursor-grabbing active:scale-[1.01]' : 'cursor-pointer'}`}
                    >
                      {/* 드래그 중 CNC 알루미늄 오목 빈 베젤 홈 (UNDOCKED) */}
                      {isBeingDragged && (
                        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center select-none">
                          <span className="absolute top-2 left-2.5 w-2 h-2 border-t-[1.5px] border-l-[1.5px] border-slate-400/60 rounded-tl-[2px]" />
                          <span className="absolute top-2 right-2.5 w-2 h-2 border-t-[1.5px] border-r-[1.5px] border-slate-400/60 rounded-tr-[2px]" />
                          <span className="absolute bottom-2 left-2.5 w-2 h-2 border-b-[1.5px] border-l-[1.5px] border-slate-400/60 rounded-bl-[2px]" />
                          <span className="absolute bottom-2 right-2.5 w-2 h-2 border-b-[1.5px] border-r-[1.5px] border-slate-400/60 rounded-br-[2px]" />
                          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-900/[0.04] border border-slate-400/30">
                            <FormFactorGlyph type={device.type} className="w-3 h-3 text-slate-400" />
                            <span className="text-[10px] font-extrabold font-mono tracking-[0.18em] text-slate-400 uppercase">
                              UNDOCKED
                            </span>
                          </div>
                        </div>
                      )}

                      {/* 한 화면 3등분 높이에 딱 맞게 밀도를 정돈한 카드 본문 */}
                      <div className={`flex flex-col h-full justify-between ${isBeingDragged ? 'invisible' : ''}`}>
                        <div className="min-w-0">
                          <div className="flex justify-between items-center mb-1 gap-2">
                            <span className="text-[10px] font-bold uppercase text-slate-400 tracking-wider truncate max-w-[95px]" title={device.manufacturer}>
                              {device.manufacturer}
                            </span>
                            <div className="flex items-center space-x-1 shrink-0">
                              {device.status !== '보관중' && device.statusUpdatedAt && (
                                <span className="text-[9.5px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded-md border border-slate-200/90 font-bold font-mono tabular-nums whitespace-nowrap">
                                  {calculateDDay(device.statusUpdatedAt)}
                                </span>
                              )}
                              <span
                                className="inline-flex items-center gap-1 text-[9.5px] bg-slate-50 text-slate-600 px-1.5 py-0.5 rounded-md border border-slate-200/80 font-semibold truncate"
                                title={device.type}
                              >
                                <FormFactorGlyph type={device.type} className="w-2.5 h-2.5 text-slate-500 shrink-0" />
                                <span>{device.type}</span>
                              </span>
                            </div>
                          </div>

                          <h4 className="text-[13.5px] font-extrabold text-slate-900 tracking-tight truncate group-hover:text-slate-950" title={device.name}>
                            {device.name}
                          </h4>
                        </div>

                        {/* 중간 라인: 장착 USIM 또는 시리얼 번호 */}
                        <div className="my-1 min-w-0">
                          {mountedList.length > 0 ? (
                            <SimMicroChip usims={mountedList} />
                          ) : (
                            <div className="text-[10px] font-mono font-semibold text-slate-400 truncate" title={device.serial || '-'}>
                              {device.serial ? `S/N · ${device.serial}` : 'USIM 미장착'}
                            </div>
                          )}
                        </div>

                        {/* 하단 바: OS + 대여자 */}
                        <div className="flex justify-between items-center text-xs border-t border-slate-100 pt-1.5 gap-2">
                          <span
                            className={`text-[9.5px] font-bold px-2 py-0.5 rounded-md border truncate max-w-[75px] ${
                              device.os === 'iOS'
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-slate-100/90 text-slate-700 border-slate-200/90'
                            }`}
                            title={device.os}
                          >
                            {device.os}
                          </span>

                          {device.renter ? (
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-semibold border truncate max-w-[130px] ${
                                isMyDevice
                                  ? 'bg-slate-800 text-white border-slate-800 shadow-2xs'
                                  : 'bg-slate-100/90 text-slate-700 border-slate-200/90'
                              }`}
                              title={device.renter}
                            >
                              <User className={`w-2.5 h-2.5 mr-1 shrink-0 ${isMyDevice ? 'text-slate-300' : 'text-slate-400'}`} />
                              <span className="truncate">{device.renter}</span>
                            </span>
                          ) : (
                            <span className="text-[10.5px] text-slate-400 font-medium">대기중</span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </WheelHorizontalTrack>
          </div>
        );
      })}
    </div>
  );
};

const ListView = ({ devices, usimsByDevice, onShowDetails, onListScroll }) => {
  const customKeys = Array.from(new Set(devices.flatMap(d => (d.customFields || []).map(f => f.key).filter(Boolean))));

  return (
    <div className="w-full bg-white/85 backdrop-blur-xl rounded-2xl border border-white/90 shadow-[0_10px_30px_rgba(15,23,42,0.05)] overflow-hidden animate-fade-in flex flex-col h-full relative">
      <div onScroll={onListScroll} className="overflow-auto flex-1 relative no-scrollbar">
        <table className="w-full min-w-[780px] text-left border-collapse relative">
          <thead className="sticky top-0 bg-slate-100/95 backdrop-blur-md border-b border-slate-200/80 z-10">
            <tr>
              <th className="px-5 py-3.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider w-24">상태</th>
              <th className="px-5 py-3.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">디바이스명</th>
              <th className="px-5 py-3.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">장착 USIM</th>
              <th className="px-5 py-3.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">제조사</th>
              <th className="px-5 py-3.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">OS</th>
              <th className="px-5 py-3.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">형태</th>
              <th className="px-5 py-3.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">시리얼 번호</th>
              <th className="px-5 py-3.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">사용/대여자</th>
              {customKeys.map(key => (
                <th key={key} className="px-5 py-3.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate max-w-[120px]" title={key}>{key}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {devices.map(device => {
              const mountedList = usimsByDevice[device.name] || [];
              return (
                <tr key={device.id} onClick={() => onShowDetails(device)} className="hover:bg-slate-900/[0.025] transition-colors cursor-pointer group">
                  <td className="px-5 py-3.5">
                    <span className={`inline-flex items-center gap-1.5 text-[11px] px-2.5 py-0.5 rounded-full font-bold border whitespace-nowrap ${
                      device.status === '보관중'
                        ? 'bg-slate-100 text-slate-600 border-slate-200'
                        : device.status === '사용중'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200/90'
                        : 'bg-sky-50 text-sky-700 border-sky-200/90'
                    }`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${device.status === '보관중' ? 'bg-slate-400' : device.status === '사용중' ? 'bg-emerald-500' : 'bg-sky-500'}`} />
                      {device.status}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-sm font-bold text-slate-900"><div className="truncate max-w-[170px]" title={device.name}>{device.name}</div></td>
                  <td className="px-5 py-3.5">
                    {mountedList.length > 0 ? <SimMicroChip usims={mountedList} /> : <span className="text-xs text-slate-300">-</span>}
                  </td>
                  <td className="px-5 py-3.5 text-xs font-semibold text-slate-600"><div className="truncate max-w-[110px]" title={device.manufacturer}>{device.manufacturer}</div></td>
                  <td className="px-5 py-3.5 text-xs font-semibold text-slate-700"><div className="truncate max-w-[90px]" title={device.os}>{device.os}</div></td>
                  <td className="px-5 py-3.5 text-xs font-semibold text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <FormFactorGlyph type={device.type} className="w-3.5 h-3.5 text-slate-400" />
                      <span>{device.type}</span>
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-xs font-medium font-mono text-slate-500"><div className="truncate max-w-[120px]" title={device.serial || '-'}>{device.serial || '-'}</div></td>
                  <td className="px-5 py-3.5 text-xs font-semibold text-slate-700"><div className="truncate max-w-[120px]" title={device.renter || '-'}>{device.renter || <span className="text-slate-300 font-normal">-</span>}</div></td>
                  {customKeys.map(key => {
                    const field = device.customFields?.find(f => f.key === key);
                    return (
                      <td key={key} className="px-5 py-3.5 text-xs font-medium text-slate-600"><div className="truncate max-w-[120px]" title={field && field.value ? field.value : '-'}>{field && field.value ? field.value : '-'}</div></td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const UsimModal = ({ isOpen, onClose, formData, setFormData, onSubmit, isEdit, onDelete, devices }) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isStored = formData.status === '보관중';
  const isAuthDisabled = formData.authEnabled === '비활성화';

  const deviceOptions = [
    { value: '', label: '선택 안함' },
    ...devices.map(d => ({ value: d.name, label: d.name }))
  ];

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 bg-slate-900/35 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fast-fade"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white/95 backdrop-blur-2xl rounded-3xl shadow-[0_32px_72px_-12px_rgba(15,23,42,0.3)] p-6 w-full max-w-[460px] max-h-[88dvh] overflow-y-auto no-scrollbar border border-white/90 relative"
      >
        <h3 className="text-base font-bold text-slate-900 mb-4 flex items-center shrink-0 tracking-tight">
          <CreditCard className="w-4 h-4 mr-2 text-slate-600"/> USIM {isEdit ? '수정' : '등록'}
        </h3>       
        <form id="usimForm" onSubmit={(e) => { e.preventDefault(); onSubmit(formData); }} className="space-y-4">
          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label className="text-xs font-semibold text-slate-500 mb-1 block">유심 번호 (이름)</label>
              <input required value={formData.usimNo} onChange={e=>setFormData({...formData, usimNo: e.target.value})} className="w-full bg-slate-50/90 border border-slate-200/90 text-sm rounded-xl px-3 py-2 outline-none focus:bg-white focus:border-slate-400 shadow-inner transition-colors font-mono" placeholder="예: 562F" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-500 mb-1 block">통신사</label>
              <CustomSelect 
                value={formData.carrier} 
                onChange={val=>setFormData({...formData, carrier: val})} 
                options={[{value:'SKT', label:'SKT'}, {value:'KT', label:'KT'}, {value:'LG', label:'LG'}, {value:'기타', label:'기타'}]}
                className="w-full bg-slate-50/90 border border-slate-200/90 text-sm rounded-xl shadow-inner transition-colors"
              />
            </div>
          </div>
          
          <div>
            <label className="text-xs font-semibold text-slate-500 mb-1 block">전화 번호</label>
            <input required value={formData.phone} onChange={e=>setFormData({...formData, phone: e.target.value})} className="w-full bg-slate-50/90 border border-slate-200/90 text-sm rounded-xl px-3 py-2 outline-none focus:bg-white focus:border-slate-400 shadow-inner transition-colors font-mono" placeholder="예: 010-1234-5678" />
          </div>

          <div className="border-t border-slate-100 pt-4 mt-2">
            <div className="grid grid-cols-2 gap-3.5 mb-4">
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-1 block">상태</label>
                <CustomSelect 
                  value={formData.status} 
                  onChange={(val) => setFormData(prev => ({...prev, status: val, currentUser: val === '보관중' ? '' : prev.currentUser, mountedDevice: val === '보관중' ? '' : prev.mountedDevice}))} 
                  options={[{value:'보관중', label:'보관중'}, {value:'사용중', label:'사용중'}, {value:'대여중', label:'대여중'}]}
                  className="w-full bg-slate-50/90 border border-slate-200/90 text-sm rounded-xl shadow-inner transition-colors"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-1 block">대여/사용자</label>
                <input 
                  disabled={isStored}
                  value={formData.currentUser} 
                  onChange={e=>setFormData({...formData, currentUser: e.target.value})} 
                  className={`w-full border border-slate-200/90 text-sm rounded-xl px-3 py-2 outline-none shadow-inner transition-colors ${isStored ? 'bg-slate-100 cursor-not-allowed opacity-60 text-slate-400' : 'bg-slate-50/90 focus:bg-white focus:border-slate-400'}`} 
                  placeholder={isStored ? "보관중 선택 불가" : "예: 홍길동"} 
                />
              </div>
            </div>
            
            <div>
              <label className="text-xs font-semibold text-slate-500 mb-1 block">장착 시료 (디바이스)</label>
              <CustomSelect 
                disabled={isStored}
                value={formData.mountedDevice} 
                onChange={val=>setFormData({...formData, mountedDevice: val})} 
                options={deviceOptions}
                className={`w-full border border-slate-200/90 text-sm rounded-xl shadow-inner transition-colors ${isStored ? 'bg-slate-100 cursor-not-allowed opacity-60' : 'bg-slate-50/90'}`}
              />
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4 mt-2 grid grid-cols-2 gap-3.5">
            <div>
              <label className="text-xs font-semibold text-slate-500 mb-1 block">본인 인증 가능 여부</label>
              <CustomSelect 
                value={formData.authEnabled} 
                onChange={(val) => setFormData(prev => ({...prev, authEnabled: val, pin: val === '비활성화' ? '' : prev.pin}))} 
                options={[{value:'활성화', label:'활성화'}, {value:'비활성화', label:'비활성화'}]}
                className="w-full bg-slate-50/90 border border-slate-200/90 text-sm rounded-xl shadow-inner transition-colors"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-500 mb-1 block">PIN 번호</label>
              <input 
                disabled={isAuthDisabled}
                value={formData.pin} 
                onChange={e=>setFormData({...formData, pin: e.target.value})} 
                className={`w-full border border-slate-200/90 text-sm rounded-xl px-3 py-2 outline-none shadow-inner transition-colors font-mono ${isAuthDisabled ? 'bg-slate-100 cursor-not-allowed opacity-60 text-slate-400' : 'bg-slate-50/90 focus:bg-white focus:border-slate-400'}`} 
                placeholder={isAuthDisabled ? "비활성시 입력 불가" : "예: 123456"} 
              />
            </div>
          </div>

        </form>
        <div className="flex space-x-2 pt-5 border-t border-slate-100 mt-5">
          <button type="button" onClick={onClose} className="flex-1 bg-slate-100 text-slate-600 text-sm font-semibold py-2.5 rounded-xl hover:bg-slate-200/70 transition-colors border border-slate-200/80">취소</button>
          {isEdit && <button type="button" onClick={() => onDelete(formData.id)} className="flex-1 bg-red-50/80 text-red-600 text-sm font-semibold py-2.5 rounded-xl hover:bg-red-100/80 transition-colors border border-red-200/60">삭제</button>}
          <button type="submit" form="usimForm" className="flex-1 bg-slate-900 text-white text-sm font-semibold py-2.5 rounded-xl hover:bg-slate-800 transition-colors shadow-md">{isEdit ? '수정' : '등록'}</button>
        </div>
      </div>
    </div>
  );
};

export const DevicesDashboard = ({ user, onNavigate, onLogout, onQuit }) => {
  const [sidebarOpen, setSidebarOpen] = useState(() => typeof window !== 'undefined' ? window.innerWidth >= 768 : true);
  const [isMobileViewport, setIsMobileViewport] = useState(() => typeof window !== 'undefined' ? window.innerWidth < 768 : false);
  const [activeMenu, setActiveMenu] = useState('dashboard');
  const [viewType, setViewType] = useState(() => {
    if (typeof window === 'undefined') return 'kanban';
    const saved = window.localStorage.getItem('qa_devices_view_type');
    return (saved === 'kanban' || saved === 'rows' || saved === 'list') ? saved : 'kanban';
  });

  const handleSelectViewType = (nextView) => {
    setViewType(nextView);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('qa_devices_view_type', nextView);
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setIsMobileViewport(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // 모바일에서는 가로 행 모드('rows')가 선택되어 있어도 무조건 기존 세로 열 칸반('kanban')으로 렌더링
  const effectiveViewType = (isMobileViewport && viewType === 'rows') ? 'kanban' : viewType;
  
  const [devices, setDevices] = useState([]);
  const [usims, setUsims] = useState([]);

  const [showAddModal, setShowAddModal] = useState(false);
  const [showInventoryModal, setShowInventoryModal] = useState(false);
  const [deviceFormData, setDeviceFormData] = useState({ name: '', type: 'Bar', os: 'Android', status: '보관중', serial: '', manufacturer: '', renter: '', customFields: [] });
  const [selectedDevice, setSelectedDevice] = useState(null);
  const [rentModal, setRentModal] = useState({ isOpen: false, deviceId: null, targetStatus: '' });
  const [renterName, setRenterName] = useState('');

  const [osFilter, setOsFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All'); 
  const [searchDeviceInput, setSearchDeviceInput] = useState('');

  const [filterCarrier, setFilterCarrier] = useState('All');
  const [filterUsimStatus, setFilterUsimStatus] = useState('All');
  const [filterAuth, setFilterAuth] = useState('All');
  const [searchInput, setSearchInput] = useState(''); 
  const [searchSummary, setSearchSummary] = useState(''); 

  const [isStatsExpanded, setIsStatsExpanded] = useState(true);
  const [mobileHeaderCollapsed, setMobileHeaderCollapsed] = useState(false);
  const foldCooldownRef = useRef(false);

  const toggleMobileHeader = (collapsed) => {
    if (foldCooldownRef.current) return;
    foldCooldownRef.current = true;
    setMobileHeaderCollapsed(collapsed);
    setTimeout(() => { foldCooldownRef.current = false; }, 320);
  };

  // 모바일 목록 스크롤 감지 (반동 떨림 방지 쿨다운 적용)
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

  const [usimModal, setUsimModal] = useState({ isOpen: false, isEdit: false });
  const [usimFormData, setUsimFormData] = useState({ id: '', usimNo: '', carrier: 'SKT', phone: '', status: '보관중', currentUser: '', mountedDevice: '', authEnabled: '비활성화', pin: '' });

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchSummary(searchInput);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const devicesRef = collection(db, 'devices');
    const unsubscribeDevices = onSnapshot(devicesRef, (snapshot) => {
      if (snapshot.empty) {
        const seedData = async () => {
          const batch = writeBatch(db);
          INITIAL_DEVICES.forEach(device => batch.set(doc(devicesRef), device));
          await batch.commit();
        };
        seedData();
      } else {
        setDevices(snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id })));
      }
    });

    const usimsRef = collection(db, 'qa_usims');
    const unsubscribeUsims = onSnapshot(usimsRef, (snapshot) => {
      setUsims(snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id })));
    });

    return () => {
      unsubscribeDevices();
      unsubscribeUsims();
    };
  }, []);

  // 디바이스명 기준 장착 중인 USIM 빠른 조회 맵 (로직 영향 0%, 렌더링 표시 전용)
  const usimsByDevice = usims.reduce((acc, u) => {
    const key = u.mountedDevice?.trim();
    if (key && u.status !== '보관중') {
      if (!acc[key]) acc[key] = [];
      acc[key].push(u);
    }
    return acc;
  }, {});

  const handleDeviceSubmit = async (e) => {
    e.preventDefault();
    try {
      const deviceToSave = { ...deviceFormData, statusUpdatedAt: deviceFormData.status === '보관중' ? null : new Date().toISOString() };
      await addDoc(collection(db, 'devices'), deviceToSave);
      setShowAddModal(false);
      setDeviceFormData({ name: '', type: 'Bar', os: 'Android', status: '보관중', serial: '', manufacturer: '', renter: '', customFields: [] });
    } catch(err) { console.error("Error adding device", err); }
  };

  const handleUpdateDevice = async (updatedData) => {
    try {
      const { id, ...dataToSave } = updatedData;
      const originalDevice = devices.find(d => d.id === id);
      if (originalDevice && originalDevice.status !== dataToSave.status) {
        dataToSave.statusUpdatedAt = dataToSave.status === '보관중' ? null : new Date().toISOString();
      }
      await updateDoc(doc(db, 'devices', id), dataToSave);
    } catch(err) { console.error("Error updating device", err); }
  };

  const handleDeleteDevice = async (id) => {
    try { await deleteDoc(doc(db, 'devices', id)); } catch(err) { console.error("Error deleting device", err); }
  };

  const handleStatusChangeRequest = (deviceId, targetStatus) => {
    const device = devices.find(d => d.id === deviceId);
    if (!device || device.status === targetStatus) return;
    if (targetStatus === '보관중') {
      updateDoc(doc(db, 'devices', deviceId), { status: targetStatus, renter: '', statusUpdatedAt: null }).catch(console.error);
    } else {
      setRentModal({ isOpen: true, deviceId, targetStatus });
    }
  };

  const handleRentSubmit = async (e) => {
    e.preventDefault();
    if (!renterName.trim()) return;
    try { await updateDoc(doc(db, 'devices', rentModal.deviceId), { status: rentModal.targetStatus, renter: renterName, statusUpdatedAt: new Date().toISOString() }); } catch (err) { console.error("Error updating rent", err); }
    setRentModal({ isOpen: false, deviceId: null, targetStatus: '' });
    setRenterName('');
  };

  const handleUsimSubmit = async (data) => {
    try {
      const { id, ...saveData } = data;
      if (usimModal.isEdit) await updateDoc(doc(db, 'qa_usims', id), saveData);
      else await addDoc(collection(db, 'qa_usims'), saveData);
      setUsimModal({ isOpen: false, isEdit: false });
    } catch(err) { console.error("Error saving usim", err); }
  };
  
  const handleUsimDelete = async (id) => {
    try {
      await deleteDoc(doc(db, 'qa_usims', id));
      setUsimModal({ isOpen: false, isEdit: false });
    } catch(err) { console.error("Error deleting usim", err); }
  };

  const filteredDevices = devices.filter(d => {
    if (osFilter !== 'All' && d.os !== osFilter) return false;
    if (typeFilter !== 'All' && d.type !== typeFilter) return false;
    if (statusFilter !== 'All' && d.status !== statusFilter) return false;

    // 통합 검색 로직 적용 (커스텀 필드 키/값 포함)
    if (searchDeviceInput) {
      const term = searchDeviceInput.toLowerCase();
      const inName = d.name?.toLowerCase().includes(term);
      const inManufacturer = d.manufacturer?.toLowerCase().includes(term);
      const inRenter = d.renter?.toLowerCase().includes(term);
      const inType = d.type?.toLowerCase().includes(term);
      const inOs = d.os?.toLowerCase().includes(term);
      const inSerial = d.serial?.toLowerCase().includes(term);
      const inCustom = (d.customFields || []).some(
        f => f.key?.toLowerCase().includes(term) || f.value?.toLowerCase().includes(term)
      );

      if (!inName && !inManufacturer && !inRenter && !inType && !inOs && !inSerial && !inCustom) return false;
    }
    return true;
  });

  const deviceSummary = {
    total: filteredDevices.length,
    storage: filteredDevices.filter(d => d.status === '보관중').length,
    inUse: filteredDevices.filter(d => d.status === '사용중').length,
    rented: filteredDevices.filter(d => d.status === '대여중').length,
  };

  const filteredUsims = usims.filter(usim => {
    if (filterUsimStatus !== 'All' && usim.status !== filterUsimStatus) return false;
    if (filterCarrier !== 'All' && usim.carrier !== filterCarrier) return false;
    if (filterAuth !== 'All' && usim.authEnabled !== filterAuth) return false;
    
    if (searchSummary) {
      const term = searchSummary.toLowerCase();
      const inNo = usim.usimNo?.toLowerCase().includes(term);
      const inPhone = usim.phone?.toLowerCase().includes(term);
      const inUser = usim.currentUser?.toLowerCase().includes(term);
      const inDevice = usim.mountedDevice?.toLowerCase().includes(term);
      if (!inNo && !inPhone && !inUser && !inDevice) return false;
    }
    return true;
  });

  const usimSummary = {
    total: filteredUsims.length,
    storage: filteredUsims.filter(u => u.status === '보관중').length,
    inUse: filteredUsims.filter(u => u.status === '사용중').length,
    rented: filteredUsims.filter(u => u.status === '대여중').length,
  };

  const getCarrierBadgeClass = (carrier) => {
    switch(carrier) {
      case 'SKT': return 'bg-rose-50 text-rose-700 border-rose-200/80';
      case 'KT': return 'bg-cyan-50 text-cyan-700 border-cyan-200/80';
      case 'LG': return 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200/80';
      default: return 'bg-slate-100 text-slate-600 border-slate-200';
    }
  };

  const getUsimStatusBadgeClass = (status) => {
    switch(status) {
      case '보관중': return 'bg-slate-100 text-slate-600 border-slate-200';
      case '사용중': return 'bg-emerald-50 text-emerald-700 border-emerald-200/90';
      case '대여중': return 'bg-sky-50 text-sky-700 border-sky-200/90';
      default: return 'bg-slate-100 text-slate-600 border-slate-200';
    }
  };

  const hasUsimFilters = filterUsimStatus !== 'All' || filterCarrier !== 'All' || filterAuth !== 'All' || searchInput;

  return (
    <div className="w-screen h-[100dvh] bg-[#f8f9fa] flex flex-col overflow-hidden animate-simple-fade">
      {/* 상단 헤더: 모바일에서는 이미지를 가리지 않도록 비움 */}
      <header className="h-14 md:h-20 px-4 md:px-8 flex justify-between items-center bg-[url('/header-bg.jpg')] bg-cover bg-[length:100%_100%] shrink-0 relative z-50 shadow-[0_12px_25px_-5px_rgba(0,0,0,0.4)] md:shadow-[0_15px_30px_-5px_rgba(0,0,0,0.5)]">
        <div className="flex items-center space-x-3"></div>
        <div className="hidden md:flex items-center space-x-4">
          <div className="flex items-center space-x-2 bg-white/95 px-3 py-1.5 rounded-full border border-slate-200 shadow-sm hover-breath cursor-default">
            <div className="w-6 h-6 rounded-full bg-slate-800 flex items-center justify-center text-white text-[10px] font-medium overflow-hidden">
              {user?.profileImage ? <img src={user.profileImage} alt="profile" className="w-full h-full object-cover" /> : user?.name?.charAt(0) || 'U'}
            </div>
            <span className="text-xs font-medium text-slate-700">{user?.name || 'User'}</span>
          </div>
          <div className="h-4 w-px bg-slate-200"></div>
          <button onClick={onLogout} className="p-2 bg-white/95 rounded-full text-slate-400 hover:text-red-500 shadow-sm border border-slate-100 transition-colors" title="로그아웃"><LogOut className="w-4 h-4" /></button>
          <button onClick={onQuit || (() => window.close())} className="p-2 bg-white/95 rounded-full text-slate-400 hover:text-red-500 shadow-sm border border-slate-100 transition-colors" title="종료">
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
              {user?.profileImage ? <img src={user.profileImage} alt="profile" className="w-full h-full object-cover" /> : user?.name?.charAt(0) || 'U'}
            </div>
            <span className="text-[11px] font-semibold text-slate-700">{user?.name || 'User'}</span>
          </div>
          <button onClick={onLogout} className="p-1.5 bg-white border border-slate-200 rounded-lg text-slate-500 shadow-sm"><LogOut className="w-3.5 h-3.5" /></button>
          <button onClick={onQuit || (() => window.close())} className="p-1.5 bg-white border border-slate-200 rounded-lg text-slate-500 hover:text-red-500 shadow-sm"><Power className="w-3.5 h-3.5" /></button>
        </div>
      </div>

      <div 
        className="flex flex-1 overflow-hidden relative bg-[#f0f2f5] bg-cover bg-center bg-no-repeat"
        style={{ backgroundImage: "url('/project-bg.webp')" }}
      >
        {/* 모바일 사이드바 오픈 시 배경 오버레이 */}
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
            
            <button onClick={() => { setActiveMenu('dashboard'); if (window.innerWidth < 768) setSidebarOpen(false); }} className={`w-full flex items-center space-x-3 px-3 py-2.5 rounded-xl transition-all ${activeMenu === 'dashboard' ? 'bg-slate-900 text-white font-semibold shadow-sm' : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'}`}><Server className={`w-4 h-4 ${activeMenu === 'dashboard' ? 'text-slate-300' : 'text-slate-400'}`} /><span className="text-sm">Device Manager</span></button>
            
            <button onClick={() => { setActiveMenu('usims'); if (window.innerWidth < 768) setSidebarOpen(false); }} className={`w-full flex items-center space-x-3 px-3 py-2.5 rounded-xl transition-all ${activeMenu === 'usims' ? 'bg-slate-900 text-white font-semibold shadow-sm' : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'}`}><CreditCard className={`w-4 h-4 ${activeMenu === 'usims' ? 'text-slate-300' : 'text-slate-400'}`} /><span className="text-sm">USIM Manager</span></button>
          </div>

          <SidebarFavorites 
            db={db} 
            user={user} 
            onNavigate={onNavigate} 
            sidebarOpen={sidebarOpen} 
            currentModule="dashboard" 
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
          
          {activeMenu === 'dashboard' && (
            <div className="animate-fade-in h-full flex flex-col">
              {/* 모바일 폴딩 시 나타나는 초슬림 요약/펼치기 바 */}
              <div className={`md:hidden grid transition-[grid-template-rows,opacity,margin] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] shrink-0 ${mobileHeaderCollapsed ? 'grid-rows-[1fr] opacity-100 mb-2.5' : 'grid-rows-[0fr] opacity-0 mb-0 pointer-events-none'}`}>
                <div className="overflow-hidden">
                  <div
                    onClick={() => toggleMobileHeader(false)}
                    className="flex items-center justify-between bg-white/90 backdrop-blur-xl px-3.5 py-2 rounded-xl border border-white/90 shadow-sm cursor-pointer"
                  >
                    <div className="flex items-center space-x-2.5 text-xs">
                      <span className="font-extrabold text-slate-900">Devices</span>
                      <span className="text-slate-300">|</span>
                      <span className="text-[11px] font-bold text-slate-600 tabular-nums">총 {deviceSummary.total}</span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 tabular-nums"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />사용 {deviceSummary.inUse}</span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-700 tabular-nums"><span className="w-1.5 h-1.5 rounded-full bg-sky-500" />대여 {deviceSummary.rented}</span>
                    </div>
                    <span className="text-[11px] font-semibold text-slate-500 flex items-center">
                      검색/필터 <ChevronDownIcon className="w-3.5 h-3.5 ml-1" />
                    </span>
                  </div>
                </div>
              </div>

              {/* 모바일 스크롤 시 버벅임 없이 접히는 grid 1fr/0fr 래퍼 (PC는 md:block으로 항상 표시) */}
              <div className={`grid md:block transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] shrink-0 will-change-[grid-template-rows] ${mobileHeaderCollapsed ? 'grid-rows-[0fr] opacity-0 pointer-events-none md:opacity-100 md:pointer-events-auto' : 'grid-rows-[1fr] opacity-100'}`}>
                <div className="overflow-hidden md:overflow-visible">
                  <div className="flex flex-col lg:flex-row lg:justify-between lg:items-end gap-3 mb-3.5 md:mb-4 shrink-0">
                    <div>
                      <div className="flex items-center space-x-2.5 mb-1">
                        <span className="text-[10px] font-extrabold bg-slate-900 text-white px-2.5 py-0.5 rounded-full tracking-wider uppercase">HARDWARE LAB</span>
                        <h1 className="text-xl md:text-2xl font-extrabold text-slate-900 tracking-tight">Device Board</h1>
                        {user?.role === 'viewer' && <span className="bg-white/80 text-slate-500 text-[10px] px-2 py-0.5 rounded-md border border-slate-200 font-bold uppercase tracking-wider">Read Only</span>}
                      </div>
                      <p className="text-xs md:text-sm text-slate-500 font-medium">테스트 단말기의 상태와 장착 USIM을 한눈에 모니터링합니다.</p>
                    </div>

                    {/* 우상단 컨트롤 라인: 검색 입력 필드 + 뷰 선택 토글 + New Device */}
                    <div className="flex flex-wrap sm:flex-nowrap items-center justify-between lg:justify-end gap-2 md:gap-2.5">
                      <div className="flex items-center bg-white/85 backdrop-blur-md border border-slate-200/90 rounded-xl px-3 py-2 transition-all focus-within:bg-white focus-within:border-slate-400 shadow-2xs relative flex-1 sm:flex-none sm:w-56 xl:w-64">
                        <Search className="w-3.5 h-3.5 text-slate-400 mr-2 shrink-0" />
                        <input 
                          type="text" 
                          placeholder="기기명, 제조사, 대여자, 시리얼..." 
                          value={searchDeviceInput} 
                          onChange={e => setSearchDeviceInput(e.target.value)} 
                          className="text-xs bg-transparent outline-none w-full placeholder:text-slate-400 text-slate-800 font-semibold pr-5" 
                        />
                        {searchDeviceInput && (
                          <button 
                            onClick={() => setSearchDeviceInput('')} 
                            className="absolute right-2 p-0.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-full transition-colors flex items-center justify-center"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowInventoryModal(true)}
                        className="bg-white/85 backdrop-blur-md border border-slate-200/90 text-slate-700 hover:text-slate-950 hover:bg-white hover:border-slate-300 text-xs font-bold px-3.5 py-2 rounded-xl transition-all shadow-2xs flex items-center gap-1.5 shrink-0 whitespace-nowrap"
                        title="기준별 디바이스 보유 현황 통계"
                      >
                        <BarChart3 className="w-3.5 h-3.5 text-slate-600" />
                        <span>보유현황</span>
                      </button>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="bg-white/85 backdrop-blur-md border border-slate-200/90 rounded-xl p-1 flex items-center gap-0.5 shadow-2xs">
                          <button
                            onClick={() => handleSelectViewType('kanban')}
                            className={`p-1.5 rounded-lg transition-all ${effectiveViewType === 'kanban' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-400 hover:text-slate-700'}`}
                            title="세로 열 칸반 뷰"
                          >
                            <Kanban className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleSelectViewType('rows')}
                            className={`hidden md:flex p-1.5 rounded-lg transition-all ${effectiveViewType === 'rows' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-400 hover:text-slate-700'}`}
                            title="가로 행 슬라이드 뷰 (PC 전용)"
                          >
                            <Rows3 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleSelectViewType('list')}
                            className={`p-1.5 rounded-lg transition-all ${effectiveViewType === 'list' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-400 hover:text-slate-700'}`}
                            title="테이블 리스트 뷰"
                          >
                            <List className="w-4 h-4" />
                          </button>
                        </div>

                        {user?.role !== 'viewer' && (
                          <button onClick={() => { const presetOs = osFilter === 'iOS' ? 'iOS' : 'Android'; const existingKeys = Array.from(new Set(devices.flatMap(d => (d.customFields || []).map(f => f.key?.trim()).filter(Boolean)))); setDeviceFormData({ name: '', type: 'Bar', os: presetOs, status: '보관중', serial: '', manufacturer: '', renter: '', customFields: existingKeys.map(k => ({ key: k, value: '' })) }); setShowAddModal(true); }} className="bg-slate-900 text-white text-xs md:text-sm font-semibold px-3.5 md:px-4 py-2 rounded-xl hover:bg-slate-800 transition-colors shadow-sm hover-breath flex items-center whitespace-nowrap">
                            <Plus className="w-4 h-4 mr-1" /> New Device
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 슬림 1줄 요약·필터 독 (검색창이 위로 올라가면서 세로 높이가 절반으로 압축됨) */}
                  <div className="bg-white/75 backdrop-blur-2xl px-4 py-2.5 md:py-3 rounded-2xl shadow-[0_10px_30px_rgba(15,23,42,0.04)] border border-white/90 mb-3.5 md:mb-4 shrink-0 animate-fade-in relative z-30">
                    <div className="flex flex-col lg:flex-row lg:justify-between lg:items-center gap-2.5">
                      <div className="flex justify-around sm:justify-start sm:space-x-7 px-1">
                        <div className="flex items-baseline gap-2">
                          <span className="text-[10px] text-slate-400 uppercase tracking-wider font-extrabold">Total</span>
                          <span className="text-base md:text-lg font-extrabold text-slate-900 tabular-nums">{deviceSummary.total}</span>
                        </div>
                        <div className="w-px bg-slate-200/80 my-0.5"></div>
                        <div className="flex items-baseline gap-2">
                          <span className="text-[10.5px] text-slate-500 font-bold flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_5px_rgba(16,185,129,0.5)]" />사용중
                          </span>
                          <span className="text-base md:text-lg font-extrabold text-slate-800 tabular-nums">{deviceSummary.inUse}</span>
                        </div>
                        <div className="flex items-baseline gap-2">
                          <span className="text-[10.5px] text-slate-500 font-bold flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-sky-500 shadow-[0_0_5px_rgba(14,165,233,0.5)]" />대여중
                          </span>
                          <span className="text-base md:text-lg font-extrabold text-slate-800 tabular-nums">{deviceSummary.rented}</span>
                        </div>
                        <div className="flex items-baseline gap-2">
                          <span className="text-[10.5px] text-slate-500 font-bold flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />보관중
                          </span>
                          <span className="text-base md:text-lg font-extrabold text-slate-600 tabular-nums">{deviceSummary.storage}</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <div className="flex flex-wrap items-center gap-1 md:space-x-1 bg-slate-900/[0.035] p-1 rounded-xl border border-slate-200/80 flex-1 sm:flex-none">
                          <Filter className="hidden sm:block w-3.5 h-3.5 text-slate-400 ml-2 shrink-0" />
                          <CustomSelect value={statusFilter} onChange={setStatusFilter} options={[{value:'All', label:'상태 전체'}, {value:'보관중', label:'보관중'}, {value:'사용중', label:'사용중'}, {value:'대여중', label:'대여중'}]} className="flex-1 sm:flex-none bg-transparent text-xs font-semibold text-slate-700 py-0.5 px-1 outline-none hover:bg-white/80 rounded-lg transition-colors" />
                          <div className="w-px h-3.5 bg-slate-300/80"></div>
                          <CustomSelect value={osFilter} onChange={setOsFilter} options={[{value:'All', label:'OS 전체'}, {value:'Android', label:'Android'}, {value:'iOS', label:'iOS'}]} className="flex-1 sm:flex-none bg-transparent text-xs font-semibold text-slate-700 py-0.5 px-1 outline-none hover:bg-white/80 rounded-lg transition-colors" />
                          <div className="w-px h-3.5 bg-slate-300/80"></div>
                          <CustomSelect value={typeFilter} onChange={setTypeFilter} options={[{value:'All', label:'형태 전체'}, {value:'Fold', label:'폴드'}, {value:'Flip', label:'플립'}, {value:'Bar', label:'바'}]} className="flex-1 sm:flex-none bg-transparent text-xs font-semibold text-slate-700 py-0.5 px-1 outline-none hover:bg-white/80 rounded-lg transition-colors" />
                        </div>

                        {(statusFilter !== 'All' || osFilter !== 'All' || typeFilter !== 'All' || searchDeviceInput) && (
                          <button 
                            onClick={() => { 
                              setStatusFilter('All'); 
                              setOsFilter('All'); 
                              setTypeFilter('All'); 
                              setSearchDeviceInput(''); 
                            }} 
                            className="text-[11px] text-slate-500 hover:text-slate-900 underline px-1.5 font-semibold whitespace-nowrap"
                          >
                            초기화
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex-1 overflow-hidden">
                {effectiveViewType === 'kanban' ? (
                  <KanbanBoard devices={filteredDevices} usimsByDevice={usimsByDevice} user={user} onStatusChange={handleStatusChangeRequest} onShowDetails={setSelectedDevice} onListScroll={handleMobileListScroll} />
                ) : effectiveViewType === 'rows' ? (
                  <HorizontalRowBoard devices={filteredDevices} usimsByDevice={usimsByDevice} user={user} onStatusChange={handleStatusChangeRequest} onShowDetails={setSelectedDevice} />
                ) : (
                  <div className="h-full overflow-hidden"><ListView devices={filteredDevices} usimsByDevice={usimsByDevice} onShowDetails={setSelectedDevice} onListScroll={handleMobileListScroll} /></div>
                )}
              </div>
            </div>
          )}

          {activeMenu === 'usims' && (
            <div className="animate-fade-in h-full flex flex-col">
              <div className={`md:hidden grid transition-[grid-template-rows,opacity,margin] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] shrink-0 ${mobileHeaderCollapsed ? 'grid-rows-[1fr] opacity-100 mb-2.5' : 'grid-rows-[0fr] opacity-0 mb-0 pointer-events-none'}`}>
                <div className="overflow-hidden">
                  <div
                    onClick={() => toggleMobileHeader(false)}
                    className="flex items-center justify-between bg-white/90 backdrop-blur-xl px-3.5 py-2 rounded-xl border border-white/90 shadow-sm cursor-pointer"
                  >
                    <div className="flex items-center space-x-2.5 text-xs">
                      <span className="font-extrabold text-slate-900">USIMs</span>
                      <span className="text-slate-300">|</span>
                      <span className="text-[11px] font-bold text-slate-600 tabular-nums">총 {usimSummary.total}</span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 tabular-nums"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />사용 {usimSummary.inUse}</span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-700 tabular-nums"><span className="w-1.5 h-1.5 rounded-full bg-sky-500" />대여 {usimSummary.rented}</span>
                    </div>
                    <span className="text-[11px] font-semibold text-slate-500 flex items-center">
                      검색/필터 <ChevronDownIcon className="w-3.5 h-3.5 ml-1" />
                    </span>
                  </div>
                </div>
              </div>

              <div className={`grid md:block transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] shrink-0 will-change-[grid-template-rows] ${mobileHeaderCollapsed ? 'grid-rows-[0fr] opacity-0 pointer-events-none md:opacity-100 md:pointer-events-auto' : 'grid-rows-[1fr] opacity-100'}`}>
                <div className="overflow-hidden md:overflow-visible">
                  <div className="flex flex-col sm:flex-row sm:justify-between sm:items-end gap-3 mb-4 md:mb-6 shrink-0">
                    <div>
                      <div className="flex items-center space-x-2.5 mb-1">
                        <span className="text-[10px] font-extrabold bg-slate-900 text-white px-2.5 py-0.5 rounded-full tracking-wider uppercase">SIM INVENTORY</span>
                        <h1 className="text-xl md:text-2xl font-extrabold text-slate-900 tracking-tight">USIM Manager</h1>
                      </div>
                      <p className="text-xs md:text-sm text-slate-500 font-medium">테스트 회선 및 본인인증 가능 여부를 관리합니다.</p>
                    </div>
                    <div className="flex items-center justify-between sm:justify-end space-x-2 md:space-x-3">
                      <div className="bg-white/80 backdrop-blur-md border border-slate-200/90 rounded-xl p-1.5 flex shadow-2xs items-center px-3 md:px-4 space-x-2.5 md:space-x-4 h-9">
                        <span className="flex items-center text-[11px] md:text-xs font-bold text-slate-700 whitespace-nowrap tabular-nums"><div className="w-1.5 h-1.5 rounded-full bg-rose-500 mr-1.5"></div>SKT ({usims.filter(u=>u.carrier==='SKT').length})</span>
                        <span className="flex items-center text-[11px] md:text-xs font-bold text-slate-700 whitespace-nowrap tabular-nums"><div className="w-1.5 h-1.5 rounded-full bg-cyan-500 mr-1.5"></div>KT ({usims.filter(u=>u.carrier==='KT').length})</span>
                        <span className="flex items-center text-[11px] md:text-xs font-bold text-slate-700 whitespace-nowrap tabular-nums"><div className="w-1.5 h-1.5 rounded-full bg-fuchsia-500 mr-1.5"></div>LG ({usims.filter(u=>u.carrier==='LG').length})</span>
                      </div>
                      <button onClick={() => { setUsimFormData({ id: '', usimNo: '', carrier: 'SKT', phone: '', status: '보관중', currentUser: '', mountedDevice: '', authEnabled: '비활성화', pin: '' }); setUsimModal({isOpen: true, isEdit: false}); }} className="bg-slate-900 text-white text-xs md:text-sm font-semibold px-3.5 md:px-4 py-2 rounded-xl hover:bg-slate-800 transition-colors shadow-sm flex items-center h-9 shrink-0 whitespace-nowrap">
                        <Plus className="w-4 h-4 mr-1" /> USIM 등록
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col space-y-3 bg-white/75 backdrop-blur-2xl p-3.5 md:p-4 rounded-2xl shadow-[0_10px_30px_rgba(15,23,42,0.04)] border border-white/90 mb-4 md:mb-5 shrink-0 animate-fade-in relative z-30">
                    <div className="flex flex-col lg:flex-row lg:justify-between lg:items-center gap-3">
                      <div className="flex justify-around sm:justify-start sm:space-x-7 px-1">
                        <div className="flex flex-col">
                          <span className="text-[10px] text-slate-400 uppercase tracking-wider font-extrabold">Total</span>
                          <span className="text-lg md:text-xl font-extrabold text-slate-900 tabular-nums">{usimSummary.total}</span>
                        </div>
                        <div className="w-px bg-slate-200/80 my-1"></div>
                        <div className="flex flex-col">
                          <span className="text-[10px] text-slate-500 uppercase tracking-wider font-bold flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_5px_rgba(16,185,129,0.5)]" />사용중
                          </span>
                          <span className="text-lg md:text-xl font-extrabold text-slate-800 tabular-nums">{usimSummary.inUse}</span>
                        </div>
                        <div className="flex flex-col">
                          <span className="text-[10px] text-slate-500 uppercase tracking-wider font-bold flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-sky-500 shadow-[0_0_5px_rgba(14,165,233,0.5)]" />대여중
                          </span>
                          <span className="text-lg md:text-xl font-extrabold text-slate-800 tabular-nums">{usimSummary.rented}</span>
                        </div>
                        <div className="flex flex-col">
                          <span className="text-[10px] text-slate-500 uppercase tracking-wider font-bold flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />보관중
                          </span>
                          <span className="text-lg md:text-xl font-extrabold text-slate-600 tabular-nums">{usimSummary.storage}</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1 md:space-x-1 bg-slate-900/[0.035] p-1.5 rounded-xl border border-slate-200/80">
                        <Filter className="hidden sm:block w-3.5 h-3.5 text-slate-400 ml-2 shrink-0" />
                        <CustomSelect value={filterCarrier} onChange={setFilterCarrier} options={[{value:'All',label:'통신사 전체'},{value:'SKT',label:'SKT'},{value:'KT',label:'KT'},{value:'LG',label:'LG'},{value:'기타',label:'기타'}]} className="flex-1 sm:flex-none bg-transparent text-xs font-semibold text-slate-700 py-0.5 px-1 outline-none hover:bg-white/80 rounded-lg transition-colors" />
                        <div className="w-px h-3.5 bg-slate-300/80"></div>
                        <CustomSelect value={filterUsimStatus} onChange={setFilterUsimStatus} options={[{value:'All',label:'상태 전체'},{value:'보관중',label:'보관중'},{value:'사용중',label:'사용중'},{value:'대여중',label:'대여중'}]} className="flex-1 sm:flex-none bg-transparent text-xs font-semibold text-slate-700 py-0.5 px-1 outline-none hover:bg-white/80 rounded-lg transition-colors" />
                        <div className="w-px h-3.5 bg-slate-300/80"></div>
                        <CustomSelect value={filterAuth} onChange={setFilterAuth} options={[{value:'All',label:'본인인증 전체'},{value:'활성화',label:'활성화'},{value:'비활성화',label:'비활성화'}]} className="flex-1 sm:flex-none bg-transparent text-xs font-semibold text-slate-700 py-0.5 px-1 outline-none hover:bg-white/80 rounded-lg transition-colors" />
                      </div>
                    </div>

                    <div className="flex items-center space-x-3 pt-3 border-t border-slate-200/60">
                      <div className="flex items-center bg-white/90 border border-slate-200/90 rounded-xl px-3 py-1.5 transition-all focus-within:bg-white focus-within:border-slate-400 shadow-2xs relative flex-1 max-w-sm">
                        <Search className="w-3.5 h-3.5 text-slate-400 mr-2 shrink-0" />
                        <input type="text" placeholder="번호, 사용자, 시료 검색..." value={searchInput} onChange={e=>setSearchInput(e.target.value)} className="text-xs bg-transparent outline-none w-full placeholder:text-slate-400 text-slate-800 font-medium pr-6" />
                        {searchInput && (
                          <button onClick={() => { setSearchInput(''); setSearchSummary(''); }} className="absolute right-2 p-0.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-full transition-colors flex items-center justify-center">
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                      {(hasUsimFilters) && (
                        <button onClick={() => { setFilterCarrier('All'); setFilterUsimStatus('All'); setFilterAuth('All'); setSearchInput(''); setSearchSummary(''); }} className="text-[11px] text-slate-500 hover:text-slate-900 underline ml-2 font-semibold whitespace-nowrap">초기화</button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex-1 bg-white/85 backdrop-blur-xl rounded-2xl border border-white/90 shadow-[0_10px_30px_rgba(15,23,42,0.05)] overflow-hidden flex flex-col relative z-0">
                <div onScroll={handleMobileListScroll} className="overflow-auto no-scrollbar flex-1 relative">
                  <table className="w-full min-w-[760px] text-left border-collapse relative">
                    <thead className="sticky top-0 bg-slate-100/95 backdrop-blur-md border-b border-slate-200/80 z-10">
                      <tr>
                        <th className="px-6 py-3.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">유심 번호</th>
                        <th className="px-6 py-3.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">통신사</th>
                        <th className="px-6 py-3.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">전화 번호</th>
                        <th className="px-6 py-3.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">상태</th>
                        <th className="px-6 py-3.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">대여/사용자</th>
                        <th className="px-6 py-3.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">장착 시료</th>
                        <th className="px-6 py-3.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">본인 인증</th>
                        <th className="px-6 py-3.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">PIN 번호</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredUsims.length === 0 ? (
                        <tr>
                          <td colSpan="8" className="px-6 py-10 text-center text-sm text-slate-400 font-medium">
                            등록/검색된 USIM 내역이 없습니다.
                          </td>
                        </tr>
                      ) : (
                        filteredUsims.map(usim => (
                          <tr key={usim.id} className="hover:bg-slate-900/[0.025] transition-colors group cursor-pointer" onClick={() => { setUsimFormData(usim); setUsimModal({isOpen: true, isEdit: true}); }}>
                            <td className="px-6 py-3.5 text-sm font-bold font-mono text-slate-900"><HighlightText text={usim.usimNo} highlight={searchSummary} /></td>
                            <td className="px-6 py-3.5"><CustomBadge className={getCarrierBadgeClass(usim.carrier)}>{usim.carrier}</CustomBadge></td>
                            <td className="px-6 py-3.5 text-xs font-bold font-mono text-slate-700 tracking-wider"><HighlightText text={usim.phone} highlight={searchSummary} /></td>
                            <td className="px-6 py-3.5"><CustomBadge className={getUsimStatusBadgeClass(usim.status)}>{usim.status}</CustomBadge></td>
                            <td className="px-6 py-3.5 text-xs font-semibold text-slate-700">
                              {usim.currentUser ? <span className="flex items-center"><User className="w-3 h-3 mr-1.5 text-slate-400"/><HighlightText text={usim.currentUser} highlight={searchSummary} /></span> : <span className="text-slate-300">-</span>}
                            </td>
                            <td className="px-6 py-3.5 text-xs font-semibold text-slate-700">
                              {usim.mountedDevice ? <span className="flex items-center"><Smartphone className="w-3 h-3 mr-1.5 text-slate-400"/><HighlightText text={usim.mountedDevice} highlight={searchSummary} /></span> : <span className="text-slate-300">-</span>}
                            </td>
                            <td className="px-6 py-3.5">
                              <span className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md border font-bold ${usim.authEnabled === '활성화' ? 'bg-emerald-50 text-emerald-700 border-emerald-200/90' : 'bg-slate-50 text-slate-400 border-slate-200'}`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${usim.authEnabled === '활성화' ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                                {usim.authEnabled}
                              </span>
                            </td>
                            <td className="px-6 py-3.5 text-xs font-bold font-mono text-slate-600 tracking-wider">
                              {usim.pin || <span className="text-slate-300 font-sans font-normal">-</span>}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {rentModal.isOpen && (
        <div className="fixed inset-0 bg-slate-900/35 backdrop-blur-sm z-50 flex items-center justify-center animate-fast-fade">
          <div className="bg-white/95 backdrop-blur-2xl rounded-2xl shadow-[0_24px_60px_rgba(15,23,42,0.22)] p-6 w-[320px] transform transition-all border border-white/90">
            <h3 className="text-base font-bold text-slate-900 mb-1.5 tracking-tight">{rentModal.targetStatus === '사용중' ? '사용자 정보 입력' : '대여자 정보 입력'}</h3>
            <p className="text-xs text-slate-500 mb-5">상태를 변경하려면 이름을 입력해주세요.</p>
            <form onSubmit={handleRentSubmit}>
              <input autoFocus type="text" placeholder="이름 (예: 홍길동)" value={renterName} onChange={(e) => setRenterName(e.target.value)} className="w-full bg-slate-50/90 border border-slate-200/90 text-slate-900 text-sm rounded-xl px-3.5 py-2.5 outline-none focus:border-slate-400 focus:bg-white transition-all mb-5 shadow-inner" />
              <div className="flex space-x-2.5">
                <button type="button" onClick={() => setRentModal({ isOpen: false, deviceId: null, targetStatus: '' })} className="flex-1 px-4 py-2.5 bg-slate-100 text-slate-600 text-sm font-semibold rounded-xl hover:bg-slate-200/70 transition-colors border border-slate-200/80">취소</button>
                <button type="submit" className="flex-1 px-4 py-2.5 bg-slate-900 text-white text-sm font-semibold rounded-xl hover:bg-slate-800 transition-colors shadow-md">확인</button>
              </div>
            </form>
          </div>
        </div>
      )}
      
      <DeviceAddModal isOpen={showAddModal} onClose={()=>setShowAddModal(false)} formData={deviceFormData} setFormData={setDeviceFormData} onSubmit={handleDeviceSubmit} />

      <DeviceInventoryModal
        isOpen={showInventoryModal}
        onClose={() => setShowInventoryModal(false)}
        devices={devices}
        usimsByDevice={usimsByDevice}
        onSelectDevice={setSelectedDevice}
      />    
      <DeviceDetailModal 
        device={selectedDevice} 
        onClose={()=>setSelectedDevice(null)} 
        onUpdate={handleUpdateDevice} 
        onDelete={handleDeleteDevice} 
        user={user} 
        customKeys={Array.from(new Set(devices.flatMap(d => (d.customFields || []).map(f => f.key).filter(Boolean))))}
        mountedUsims={selectedDevice ? (usimsByDevice[selectedDevice.name] || []) : []}
      />
      
      <UsimModal 
        isOpen={usimModal.isOpen} 
        onClose={() => setUsimModal({ ...usimModal, isOpen: false })} 
        formData={usimFormData} 
        setFormData={setUsimFormData} 
        onSubmit={handleUsimSubmit} 
        isEdit={usimModal.isEdit}
        onDelete={handleUsimDelete}
        devices={devices}
      />
    </div>
  );
};