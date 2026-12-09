import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { 
  Bug, Activity, CheckCircle2, AlertCircle, 
  ChevronUp, Equal, ChevronDown as ChevronDownIcon,
  ChevronLeft, ChevronRight, LayoutDashboard, Server, Kanban, LogOut, Power, User, Plus, MonitorSmartphone, X, Edit, Filter, Search, ExternalLink, Minus, KeyRound, Calendar, Heart, Grid, List, PanelLeft
} from 'lucide-react';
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
  return (
    <div className={`relative ${className} p-0 cursor-pointer`} tabIndex={0} onBlur={(e) => { if(!e.currentTarget.contains(e.relatedTarget)) setIsOpen(false); }}>
      <div className="flex justify-between items-center w-full h-full px-3 py-1.5" onClick={() => setIsOpen(!isOpen)}>
        <span className="truncate">{options.find(o => o.value === value)?.label || value}</span>
        <ChevronDownIcon className={`w-3.5 h-3.5 ml-2 text-gray-400 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
      </div>
      {isOpen && (
        <div className="absolute top-full left-0 mt-1 w-full bg-white border border-gray-100 rounded-lg shadow-xl z-50 py-1 max-h-48 overflow-y-auto animate-fast-fade">
          {options.map(opt => (
            <div key={opt.value} className={`px-3 py-2 text-xs hover:bg-blue-50 transition-colors ${value === opt.value ? 'bg-blue-50 text-blue-600 font-bold' : 'text-gray-700'}`} onClick={() => { onChange(opt.value); setIsOpen(false); }}>
              {opt.label}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const DetailedStatCard = ({ title, icon: Icon, total, data, colorMap, defaultColor }) => {
  const entries = Object.entries(data).sort((a,b)=>b[1]-a[1]);
  const displayEntries = entries.slice(0, 6);

  return (
    <div className="bg-white rounded-2xl p-4 border border-gray-200 shadow-md flex flex-col hover-breath transition-all duration-300 h-full min-h-[12rem]">
      <div className="flex justify-between items-center mb-3 shrink-0 border-b border-gray-50 pb-2">
        <div className="flex items-center space-x-2">
          <div className="p-1.5 bg-gray-50 rounded-lg border border-gray-100">
            <Icon className="w-4 h-4 text-gray-600" />
          </div>
          <span className="text-sm font-bold text-gray-800">{title}</span>
        </div>
        <div className="flex items-center space-x-2">
          <span className="text-[10px] font-bold text-gray-500 bg-gray-50 px-2 py-0.5 rounded-full border border-gray-100">{total} Issues</span>
        </div>
      </div>
      <div className="flex flex-col space-y-2 pr-1 overflow-visible">
        {displayEntries.map(([label, count]) => {
          const colorClass = colorMap[label] || defaultColor;
          return (
            <div key={label} className="flex items-center justify-between group">
              <span className="text-[11px] font-medium text-gray-600 w-20 truncate group-hover:text-gray-900 transition-colors" title={label}>{label}</span>
              <div className="flex-1 mx-3 bg-gray-100 rounded-full h-1.5 overflow-hidden">
                <div className={`h-full rounded-full transition-all duration-1000 ${colorClass}`} style={{ width: `${total > 0 ? (count / total) * 100 : 0}%` }}></div>
              </div>
              <span className="text-[11px] font-bold text-gray-800 w-6 text-right">{count}</span>
            </div>
          );
        })}
        {entries.length === 0 && <div className="text-xs text-gray-400 text-center py-4">데이터 없음</div>}
      </div>
    </div>
  );
};

const JiraBadge = ({ children, className }) => (
  <span className={`text-[10px] px-2 py-0.5 rounded-md font-bold shadow-sm border whitespace-nowrap ${className}`}>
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
          <span key={i} className="bg-yellow-200 text-gray-900 px-0.5 rounded-sm">{part}</span>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </>
  );
};

const SpaceModal = ({ isOpen, onClose, formData, setFormData, onSubmit, isEdit, onDelete }) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-gray-900/30 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fast-fade">
      <div className="bg-white rounded-2xl shadow-2xl p-5 md:p-6 w-full max-w-[400px] border border-gray-100 relative">
        <button onClick={onClose} className="absolute top-4 right-4 text-gray-400 hover:text-gray-600"><X className="w-5 h-5"/></button>
        <h3 className="text-lg font-medium text-gray-800 mb-4 flex items-center shrink-0"><Server className="w-5 h-5 mr-2 text-gray-600"/> 스페이스 {isEdit ? '수정' : '생성'}</h3>
        <form id="spaceForm" onSubmit={(e) => { e.preventDefault(); onSubmit(formData); }} className="space-y-4">
          <div>
            <label className="text-xs font-medium text-gray-500 mb-1 block">스페이스 타입</label>
            <CustomSelect 
              value={formData.spaceType || 'Type 1'} 
              onChange={val=>setFormData({...formData, spaceType: val})} 
              options={[
                {value:'Type 1', label:'타입1 (에픽 + 개발결함)'}, 
                {value:'Type 2', label:'타입2 (에픽 + 버그)'},
                {value:'Type 3', label:'타입3 (다중 이슈 타입 선택)'}
              ]}
              className="w-full bg-gray-50 border border-gray-200 text-sm rounded-lg shadow-sm transition-colors focus-within:border-gray-400"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-gray-500 mb-1 block">스페이스 명</label>
            <input required value={formData.name} onChange={e=>setFormData({...formData, name: e.target.value})} className="w-full bg-gray-50 border border-gray-200 text-sm rounded-lg px-3 py-2 outline-none focus:border-gray-400 shadow-sm transition-colors" placeholder="예: v1.5 메인화면 개편" />
          </div>
          <div>
            <label className="text-xs font-medium text-gray-500 mb-1 block">에픽 키 (JIRA)</label>
            <input required value={formData.epicKey} onChange={e=>setFormData({...formData, epicKey: e.target.value})} className="w-full bg-gray-50 border border-gray-200 text-sm rounded-lg px-3 py-2 outline-none focus:border-gray-400 shadow-sm transition-colors" placeholder="예: EPIC-1204" />
          </div>
          <div>
            <label className="text-xs font-medium text-gray-500 mb-1 block">담당 부서</label>
            <input required value={formData.department} onChange={e=>setFormData({...formData, department: e.target.value})} className="w-full bg-gray-50 border border-gray-200 text-sm rounded-lg px-3 py-2 outline-none focus:border-gray-400 shadow-sm transition-colors" placeholder="예: QA 1팀" />
          </div>
        </form>
        <div className="flex space-x-2 pt-4 border-t border-gray-100 mt-4">
          <button type="button" onClick={onClose} className="flex-1 bg-gray-100 text-gray-600 text-sm font-medium py-2.5 rounded-xl hover:bg-gray-200 transition-colors border border-gray-200 shadow-sm">취소</button>
          {isEdit && <button type="button" onClick={() => onDelete(formData.id)} className="flex-1 bg-red-50 text-red-600 text-sm font-medium py-2.5 rounded-xl hover:bg-red-100 transition-colors border border-red-100 shadow-sm">삭제</button>}
          <button type="submit" form="spaceForm" className="flex-1 bg-gray-800 text-white text-sm font-medium py-2.5 rounded-xl hover:bg-gray-900 transition-colors shadow-md">{isEdit ? '수정' : '생성'}</button>
        </div>
      </div>
    </div>
  );
};

const EpicModal = ({ isOpen, onClose, formData, setFormData, onSubmit, isEdit, onDelete, spaceType }) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-gray-900/30 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fast-fade">
      <div className="bg-white rounded-2xl shadow-2xl p-5 md:p-6 w-full max-w-[400px] border border-gray-100 relative">
        <button onClick={onClose} className="absolute top-4 right-4 text-gray-400 hover:text-gray-600"><X className="w-5 h-5"/></button>
        <h3 className="text-lg font-medium text-gray-800 mb-4 flex items-center shrink-0"><Kanban className="w-5 h-5 mr-2 text-gray-600"/> 프로젝트 {isEdit ? '수정' : '추가'}</h3>
        <form id="epicForm" onSubmit={(e) => { e.preventDefault(); onSubmit(formData); }} className="space-y-4">
          <div>
            <label className="text-xs font-medium text-gray-500 mb-1 block">프로젝트 명</label>
            <input required value={formData.name} onChange={e=>setFormData({...formData, name: e.target.value})} className="w-full bg-gray-50 border border-gray-200 text-sm rounded-lg px-3 py-2 outline-none focus:border-gray-400 shadow-sm transition-colors" placeholder="예: 결제 모듈 개편" />
          </div>
          <div>
            <label className="text-xs font-medium text-gray-500 mb-1 block">에픽 키 (JIRA)</label>
            <input required value={formData.epicKey} onChange={e=>setFormData({...formData, epicKey: e.target.value})} className="w-full bg-gray-50 border border-gray-200 text-sm rounded-lg px-3 py-2 outline-none focus:border-gray-400 shadow-sm transition-colors" placeholder="예: EPIC-1205" />
          </div>
          {spaceType === 'Type 3' ? (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-medium text-gray-500 mb-1 block">이슈 타입</label>
                <CustomSelect 
                  value={formData.issueType || '아파트너 버그'} 
                  onChange={val=>setFormData({...formData, issueType: val})} 
                  options={[
                    {value:'아파트너 버그', label:'아파트너 버그'},
                    {value:'솔루션 버그', label:'솔루션 버그'},
                    {value:'오피스너 버그', label:'오피스너 버그'},
                    {value:'아파트렌드 버그', label:'아파트렌드 버그'},
                    {value:'아파트스토리 버그', label:'아파트스토리 버그'},
                    {value:'피터팬 버그', label:'피터팬 버그'}
                  ]}
                  className="w-full bg-gray-50 border border-gray-200 text-sm rounded-lg shadow-sm transition-colors focus-within:border-gray-400"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-500 mb-1 block">상태</label>
                <CustomSelect 
                  value={formData.status} 
                  onChange={val=>setFormData({...formData, status: val})} 
                  options={[
                    {value:'예정', label:'예정'}, {value:'진행중', label:'진행중'}, 
                    {value:'HOLD', label:'HOLD'}, {value:'완료', label:'완료'}
                  ]}
                  className="w-full bg-gray-50 border border-gray-200 text-sm rounded-lg shadow-sm transition-colors focus-within:border-gray-400"
                />
              </div>
            </div>
          ) : (
            <div>
              <label className="text-xs font-medium text-gray-500 mb-1 block">상태</label>
              <CustomSelect 
                value={formData.status} 
                onChange={val=>setFormData({...formData, status: val})} 
                options={[
                  {value:'예정', label:'예정'}, {value:'진행중', label:'진행중'}, 
                  {value:'HOLD', label:'HOLD'}, {value:'완료', label:'완료'}
                ]}
                className="w-full bg-gray-50 border border-gray-200 text-sm rounded-lg shadow-sm transition-colors focus-within:border-gray-400"
              />
            </div>
          )}
        </form>
        <div className="flex space-x-2 pt-4 border-t border-gray-100 mt-4">
          <button type="button" onClick={onClose} className="flex-1 bg-gray-100 text-gray-600 text-sm font-medium py-2.5 rounded-xl hover:bg-gray-200 transition-colors border border-gray-200 shadow-sm">취소</button>
          {isEdit && <button type="button" onClick={() => onDelete(formData.id)} className="flex-1 bg-red-50 text-red-600 text-sm font-medium py-2.5 rounded-xl hover:bg-red-100 transition-colors border border-red-100 shadow-sm">삭제</button>}
          <button type="submit" form="epicForm" className="flex-1 bg-gray-800 text-white text-sm font-medium py-2.5 rounded-xl hover:bg-gray-900 transition-colors shadow-md">{isEdit ? '수정' : '추가'}</button>
        </div>
      </div>
    </div>
  );
};

// 공통 순수 함수들 추출 (React.memo 효율 극대화)
const getPriorityIcon = (priority) => {
  switch(priority) {
    case 'Critical': return <ChevronUp className="w-3 h-3 text-red-600 inline mr-1" strokeWidth={3} />;
    case 'High': return <ChevronUp className="w-3 h-3 text-orange-500 inline mr-1" strokeWidth={3} />;
    case 'Medium': return <Equal className="w-3 h-3 text-yellow-500 inline mr-1" strokeWidth={3} />;
    case 'Low': return <ChevronDownIcon className="w-3 h-3 text-blue-500 inline mr-1" strokeWidth={3} />;
    default: return null;
  }
};

const getStatusBadgeClass = (status) => {
  if (status.includes('완료') || status === 'Closed') return 'bg-green-50 text-green-600 border-green-200';
  if (status.includes('REOPEN') || status === '정지') return 'bg-red-50 text-red-600 border-red-200';
  if (status.includes('진행중') || status.includes('수정중')) return 'bg-blue-50 text-blue-600 border-blue-200';
  return 'bg-gray-100 text-gray-600 border-gray-200';
};

// [Virtualization] 각 행을 렌더링하는 컴포넌트를 React.memo로 감싸서 불필요한 재렌더링 차단
const IssueRow = React.memo(({ issue, isType2, isType3, searchSummary, onSelect, onOpenJira, onTooltipEnter, onTooltipLeave }) => {
  return (
    <tr 
      className="hover:bg-blue-50/30 transition-colors group cursor-pointer" 
      onClick={() => onSelect(issue)}
      style={{ height: '56px' }}
    >
      {isType2 ? (
        <>
          <td className="pl-3.5 pr-2 md:px-5 py-3.5 whitespace-nowrap align-middle">
            <span 
              className="text-xs font-bold text-blue-600 hover:underline underline-offset-2 inline-flex items-center cursor-pointer"
              onClick={(e) => { e.stopPropagation(); onOpenJira(issue.key); }}
            >
              {issue.key} <ExternalLink className="w-3 h-3 ml-1 text-gray-400 group-hover:text-blue-500 transition-colors shrink-0" />
            </span>
          </td>
          <td className="hidden md:table-cell px-4 py-3.5 text-xs text-gray-400 font-medium whitespace-nowrap align-middle">{issue.date}</td>
          <td 
            className="px-2 md:px-5 py-3.5 text-xs md:text-sm font-bold text-gray-800 align-middle max-w-[1px] md:max-w-none w-full"
            onMouseEnter={(e) => onTooltipEnter(e, issue.summary)}
            onMouseMove={(e) => onTooltipEnter(e, issue.summary)}
            onMouseLeave={onTooltipLeave}
          >
            <div className="truncate-summary truncate md:max-w-[240px] xl:max-w-md"><HighlightText text={issue.summary} highlight={searchSummary} /></div>
          </td>
          <td className="hidden md:table-cell px-4 py-3.5 text-xs font-medium text-gray-700 whitespace-nowrap align-middle">
            <div className="flex items-center whitespace-nowrap">{getPriorityIcon(issue.priority)} {issue.priority}</div>
          </td>
          <td className="pl-2 pr-3.5 md:px-5 py-3.5 whitespace-nowrap align-middle text-right md:text-left">
            <JiraBadge className={getStatusBadgeClass(issue.status)}>{issue.status}</JiraBadge>
          </td>
          {isType3 && (
            <td className="hidden md:table-cell px-4 py-3.5 whitespace-nowrap align-middle">
              <span className={`text-[10px] px-1.5 py-0.5 rounded border font-bold whitespace-nowrap ${issue.platform === 'iOS' ? 'bg-gray-100 text-gray-700 border-gray-200' : issue.platform === 'Android' ? 'bg-blue-50 text-blue-600 border-blue-200' : 'bg-orange-50 text-orange-600 border-orange-200'}`}>{issue.component}</span>
            </td>
          )}
          <td className="hidden md:table-cell pl-4 pr-6 py-3.5 whitespace-nowrap align-middle">
            <span className="text-xs font-medium text-gray-700 inline-flex items-center whitespace-nowrap"><User className="w-3 h-3 mr-1 text-gray-400 shrink-0"/> {issue.reporter}</span>
          </td>
        </>
      ) : (
        <>
          <td className="pl-3.5 pr-2 md:px-5 py-3.5 whitespace-nowrap align-middle">
            <span 
              className="text-xs font-bold text-blue-600 hover:underline underline-offset-2 inline-flex items-center cursor-pointer"
              onClick={(e) => { e.stopPropagation(); onOpenJira(issue.key); }}
            >
              {issue.key} <ExternalLink className="w-3 h-3 ml-1 text-gray-400 group-hover:text-blue-500 transition-colors shrink-0" />
            </span>
          </td>
          <td className="px-2 md:px-4 py-3.5 whitespace-nowrap align-middle">
            <JiraBadge className={getStatusBadgeClass(issue.status)}>{issue.status}</JiraBadge>
          </td>
          <td className="hidden md:table-cell px-4 py-3.5 text-xs font-medium text-gray-700 whitespace-nowrap align-middle">
            <div className="flex items-center whitespace-nowrap">{getPriorityIcon(issue.priority)} {issue.priority}</div>
          </td>
          <td className="hidden md:table-cell px-4 py-3.5 whitespace-nowrap align-middle">
            <span className="text-[10px] px-1.5 py-0.5 rounded border bg-purple-50 text-purple-600 border-purple-200 font-bold whitespace-nowrap">{issue.phenomenon || '-'}</span>
          </td>
          <td 
            className="pl-2 pr-3.5 md:px-5 py-3.5 text-xs md:text-sm font-bold text-gray-800 align-middle max-w-[1px] md:max-w-none w-full"
            onMouseEnter={(e) => onTooltipEnter(e, issue.summary)}
            onMouseMove={(e) => onTooltipEnter(e, issue.summary)}
            onMouseLeave={onTooltipLeave}
          >
            <div className="truncate-summary truncate md:max-w-[240px] xl:max-w-md"><HighlightText text={issue.summary} highlight={searchSummary} /></div>
          </td>
          <td className="hidden md:table-cell px-4 py-3.5 whitespace-nowrap align-middle">
            <span className={`text-[10px] px-1.5 py-0.5 rounded border font-bold whitespace-nowrap ${issue.platform === 'iOS' ? 'bg-gray-100 text-gray-700 border-gray-200' : issue.platform === 'Android' ? 'bg-blue-50 text-blue-600 border-blue-200' : 'bg-orange-50 text-orange-600 border-orange-200'}`}>{issue.component}</span>
          </td>
          <td className="hidden md:table-cell px-4 py-3.5 whitespace-nowrap align-middle">
            <span className="text-xs font-medium text-gray-700 inline-flex items-center whitespace-nowrap"><User className="w-3 h-3 mr-1 text-gray-400 shrink-0"/> {issue.reporter}</span>
          </td>
          <td className="hidden md:table-cell pl-4 pr-7 py-3.5 text-xs text-gray-400 font-medium whitespace-nowrap align-middle">{issue.date}</td>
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
  
  const [isStatsExpanded, setIsStatsExpanded] = useState(() => typeof window !== 'undefined' ? window.innerWidth >= 768 : false);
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

    // 1. 사이드바에서 날아온 "OPEN_EPIC" 및 "RESET_PROJECTS" 신호 수신
    useEffect(() => {
    // ✨ 마운트 시점에 sessionStorage에 대기 중인 에픽이 있는지 확인
    const storedEpic = sessionStorage.getItem('qa_base_pending_epic');
    if (storedEpic) {
      setPendingEpicKey(storedEpic);
      sessionStorage.removeItem('qa_base_pending_epic');
    }

    // 특정 에픽으로 직행하는 신호
    const handleOpenEpic = (e) => {
      setPendingEpicKey(e.detail);
    };

    // 전체 프로젝트 보드로 초기화하는 신호
    const handleResetProjects = () => {
      setActiveSpace(null);
      setActiveEpic(null);
      setActiveMenu('space');
      setView('spaces');
      setPendingEpicKey(null); // 혹시 모를 대기열도 비움
    };

    window.addEventListener('OPEN_EPIC', handleOpenEpic);
    window.addEventListener('RESET_PROJECTS', handleResetProjects);

    return () => {
      window.removeEventListener('OPEN_EPIC', handleOpenEpic);
      window.removeEventListener('RESET_PROJECTS', handleResetProjects);
    };
  }, []);

  // 2. 대기열에 목적지가 있고 & 파이어베이스 데이터(epics) 로딩이 완료되면 즉시 화면 전환!
  useEffect(() => {
    if (pendingEpicKey && epics.length > 0) {
      // ✨ 중복 오류 방지: DB 고유값(id)으로 정확한 프로젝트를 찾아냅니다.
      const targetEpic = epics.find(ep => ep.id === pendingEpicKey || ep.epicKey === pendingEpicKey);
      if (targetEpic) {
        setActiveSpace(targetEpic.spaceKey);
        setActiveMenu('epic');
        setView('issues');
        setActiveEpic(targetEpic.epicKey); // JIRA API를 위해 키값 유지
        setPendingEpicKey(null); // 안전하게 이동 후 대기열 비우기
      }
    }
  }, [pendingEpicKey, epics]);

  const currentSpaceData = spaces.find(s => s.epicKey === activeSpace);
  const isRealType2 = currentSpaceData?.spaceType === 'Type 2';
  const isType3 = currentSpaceData?.spaceType === 'Type 3';
  
  // UI(목록, 필터, 상세화면)에서는 타입 2와 타입 3을 완전히 동일하게 취급합니다.
  const isType2 = isRealType2 || isType3;

  // ✨ JIRA에 요청할 이슈 타입을 안전하게 미리 계산 (의존성 무한루프 방지)
  const targetIssueType = useMemo(() => {
    const epic = epics.find(e => e.epicKey === activeEpic);
    return epic?.issueType || (isType3 ? '아파트너 버그' : (isRealType2 ? '솔루션 버그' : '개발결함'));
  }, [epics, activeEpic, isType3, isRealType2]);

  // [Virtualization] 가상 스크롤 상태 및 참조 설정
  const scrollContainerRef = useRef(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(600);
  const ROW_HEIGHT = 56; // IssueRow에 고정된 높이(px)
  const OVERSCAN = 10; // 위아래로 미리 렌더링할 여분 행 개수 (부드러운 스크롤 목적)

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchSummary(searchInput);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const spacesRef = collection(db, 'jira_spaces');
    const unsubscribeSpaces = onSnapshot(spacesRef, (snapshot) => {
      setSpaces(snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id })));
    });

    const epicsRef = collection(db, 'jira_epics');
    const unsubscribeEpics = onSnapshot(epicsRef, (snapshot) => {
      setEpics(snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id })));
    });

    return () => {
      unsubscribeSpaces();
      unsubscribeEpics();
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

      const currentEpic = epics.find(e => e.epicKey === activeEpic);
      if (currentEpic && currentEpic.progress !== calcProgress) {
        updateDoc(doc(db, 'jira_epics', currentEpic.id), { progress: calcProgress })
          .catch(err => console.error("Error updating epic progress:", err));
      }
    }
  }, [issues, activeEpic, loading, epics, isType2]);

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

  const handleSpaceSubmit = async (data) => {
    try {
      const { id, ...saveData } = data;
      if (!saveData.spaceType) saveData.spaceType = 'Type 1'; 
      if (spaceModal.isEdit) await updateDoc(doc(db, 'jira_spaces', id), saveData);
      else await addDoc(collection(db, 'jira_spaces'), saveData);
      setSpaceModal({ isOpen: false, isEdit: false });
    } catch(err) { console.error("Error saving space", err); }
  };
  
  const handleSpaceDelete = async (id) => {
    try {
      await deleteDoc(doc(db, 'jira_spaces', id));
      setSpaceModal({ isOpen: false, isEdit: false });
    } catch(err) { console.error("Error deleting space", err); }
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
  
  const handleEpicDelete = async (id) => {
    try {
      await deleteDoc(doc(db, 'jira_epics', id));
      setEpicModal({ isOpen: false, isEdit: false });
    } catch(err) { console.error("Error deleting epic", err); }
  };

  const filteredEpics = epics.filter(epic => {
    if (epic.spaceKey !== activeSpace) return false;
    if (epicStatusFilter !== 'All' && epic.status !== epicStatusFilter) return false;
    return true;
  });

  const totalIssues = issues.length;
  const statusCounts = useMemo(() => issues.reduce((acc, cur) => { acc[cur.status] = (acc[cur.status] || 0) + 1; return acc; }, {}), [issues]);
  const platformCounts = useMemo(() => issues.reduce((acc, cur) => { acc[cur.component] = (acc[cur.component] || 0) + 1; return acc; }, {}), [issues]);
  const reporterCounts = useMemo(() => issues.reduce((acc, cur) => { acc[cur.reporter] = (acc[cur.reporter] || 0) + 1; return acc; }, {}), [issues]);
  const priorityCounts = useMemo(() => issues.reduce((acc, cur) => { acc[cur.priority] = (acc[cur.priority] || 0) + 1; return acc; }, {}), [issues]);

  const statusColorMap = {
    'QA 완료': 'bg-green-500', 'Closed': 'bg-green-500', '완료': 'bg-green-500', 'Resolved': 'bg-green-500',
    '진행중': 'bg-blue-500', '수정중': 'bg-blue-500', 'In Progress': 'bg-blue-500',
    'REOPEN': 'bg-red-500', '정지': 'bg-red-500', 'Block': 'bg-red-500',
    '작업 예정': 'bg-gray-400', 'QA 대기': 'bg-gray-400', 'Open': 'bg-gray-400'
  };
  
  const platformColorMap = { 'Android': 'bg-green-400', 'iOS': 'bg-gray-800', 'Backend': 'bg-orange-500', 'Web': 'bg-blue-400' };
  const priorityColorMap = { 'Critical': 'bg-red-600', 'High': 'bg-orange-500', 'Medium': 'bg-yellow-500', 'Low': 'bg-blue-400' };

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
      
      if (!isType2 || isType3) {
        if (filterPlatform !== 'All' && issue.component !== filterPlatform) return false;
      }
      if (!isType2) {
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
  }, [issues, filterStatus, filterPriority, filterReporter, filterPlatform, filterPhenomenon, isType2, searchSummary]);

  const statusOptions = useMemo(() => [{value: 'All', label: '상태 전체'}, ...Array.from(new Set(issues.map(i => i.status))).filter(Boolean).map(s => ({value: s, label: s}))], [issues]);
  const platformOptions = useMemo(() => [{value: 'All', label: '플랫폼 전체'}, ...Array.from(new Set(issues.map(i => i.component))).filter(Boolean).map(p => ({value: p, label: p}))], [issues]);
  const reporterOptions = useMemo(() => [{value: 'All', label: '보고자 전체'}, ...Array.from(new Set(issues.map(i => i.reporter))).filter(Boolean).map(p => ({value: p, label: p}))], [issues]);
  const priorityOptions = useMemo(() => [{value: 'All', label: '우선순위 전체'}, ...Array.from(new Set(issues.map(i => i.priority))).filter(Boolean).map(p => ({value: p, label: p}))], [issues]);
  const phenomenonOptions = useMemo(() => [{value: 'All', label: '현상분류 전체'}, ...Array.from(new Set(issues.map(i => i.phenomenon))).filter(Boolean).map(p => ({value: p, label: p}))], [issues]); // ✅ 신규: 현상분류 드롭다운 목록 생성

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

  const renderTooltip = () => {
    if (!tooltipInfo.visible) return null;
    let x = tooltipInfo.x + 15;
    let y = tooltipInfo.y + 15;
    
    if (x + 350 > window.innerWidth) x = tooltipInfo.x - 350;
    if (y + 80 > window.innerHeight) y = tooltipInfo.y - 80;
    
    return createPortal(
      <div 
        className="fixed z-[99999] px-4 py-3 bg-gray-900/95 backdrop-blur-sm text-white rounded-xl shadow-[0_10px_40px_rgba(0,0,0,0.2)] pointer-events-none animate-fast-fade border border-gray-700/50 max-w-sm"
        style={{ left: x, top: y }}
      >
        <p className="text-xs font-medium leading-relaxed whitespace-pre-wrap"><HighlightText text={tooltipInfo.text} highlight={searchSummary} /></p>
      </div>,
      document.body
    );
  };

const hasFilters = filterStatus !== 'All' || filterPriority !== 'All' || filterReporter !== 'All' || searchInput || (!isType2 && (filterPlatform !== 'All' || filterPhenomenon !== 'All')) || (isType3 && filterPlatform !== 'All');

  return (
    <div className="w-screen h-[100dvh] bg-[#f8f9fa] flex flex-col overflow-hidden animate-simple-fade">
      {/* 상단 헤더: 모바일에서는 아트워크를 가리지 않도록 비움 */}
      <header className="h-14 md:h-20 px-4 md:px-8 flex justify-between items-center bg-[url('/header-bg.jpg')] bg-cover bg-[length:100%_100%] shrink-0 relative z-50 shadow-[0_12px_25px_-5px_rgba(0,0,0,0.4)] md:shadow-[0_15px_30px_-5px_rgba(0,0,0,0.5)]">
        <div className="flex items-center space-x-3"></div>
        <div className="hidden md:flex items-center space-x-4">
          <div className="flex items-center space-x-2 bg-gray-50 px-3 py-1.5 rounded-full border border-gray-200 shadow-sm hover-breath cursor-default">
            <div className="w-6 h-6 rounded-full bg-gray-800 flex items-center justify-center text-white text-[10px] font-medium overflow-hidden">
              {user?.profileImage ? <img src={user.profileImage} alt="profile" className="w-full h-full object-cover" /> : user?.name?.charAt(0) || 'U'}
            </div>
            <span className="text-xs font-medium text-gray-700">{user?.name || 'User'}</span>
          </div>
          <div className="h-4 w-px bg-gray-200"></div>
          <button onClick={onLogout} className="text-gray-400 hover:text-gray-800 transition-colors p-1.5 hover-breath rounded-md"><LogOut className="w-4 h-4" /></button>
          <button onClick={onQuit || (() => window.close())} className="text-gray-400 hover:text-red-500 transition-colors p-1.5 hover-breath rounded-md">
            <Power className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* 모바일 전용 헤더 하단 컨트롤 바 */}
      <div className="md:hidden flex items-center justify-between px-4 pt-3.5 pb-2 bg-[#f0f2f5]/90 backdrop-blur-md border-b border-gray-200/70 shrink-0 relative z-40">
        <button
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className="flex items-center space-x-1.5 px-2.5 py-1.5 rounded-xl bg-white text-gray-700 shadow-sm border border-gray-200/80 active:scale-95 transition-all"
        >
          <PanelLeft className="w-4 h-4 text-gray-600" />
          <span className="text-xs font-semibold">메뉴</span>
        </button>
        <div className="flex items-center space-x-2">
          <div className="flex items-center space-x-1.5 bg-white px-2.5 py-1 rounded-full border border-gray-200 shadow-sm">
            <div className="w-5 h-5 rounded-full bg-gray-800 flex items-center justify-center text-white text-[9px] font-medium overflow-hidden">
              {user?.profileImage ? <img src={user.profileImage} alt="profile" className="w-full h-full object-cover" /> : user?.name?.charAt(0) || 'U'}
            </div>
            <span className="text-[11px] font-semibold text-gray-700">{user?.name || 'User'}</span>
          </div>
          <button onClick={onLogout} className="p-1.5 bg-white border border-gray-200 rounded-lg text-gray-500 shadow-sm"><LogOut className="w-3.5 h-3.5" /></button>
          <button onClick={onQuit || (() => window.close())} className="p-1.5 bg-white border border-gray-200 rounded-lg text-gray-500 hover:text-red-500 shadow-sm"><Power className="w-3.5 h-3.5" /></button>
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
          
          {/* 상단 메인 메뉴 */}
          <div className="px-4 pb-4 pt-6 md:pt-8 space-y-1 w-64 flex-1 overflow-y-auto no-scrollbar">
            <div className="text-xs font-semibold text-gray-400 tracking-wider mb-3 px-3">MENU</div>
            <button onClick={() => onNavigate('board')} className="w-full flex items-center space-x-3 px-3 py-2.5 rounded-xl text-gray-500 hover:bg-gray-50 hover:text-gray-900 transition-colors"><LayoutDashboard className="w-4 h-4" /><span className="text-sm font-medium">Functional Board</span></button>
            <div className="h-px bg-gray-100 my-2 mx-3"></div>
            <button onClick={() => { setActiveMenu('space'); setView('spaces'); setActiveSpace(null); setActiveEpic(null); setMobileHeaderCollapsed(false); if (window.innerWidth < 768) setSidebarOpen(false); }} className={`w-full flex items-center space-x-3 px-3 py-2.5 rounded-xl transition-colors ${activeMenu === 'space' && view === 'spaces' ? 'bg-blue-50/50 text-blue-700 font-medium border border-blue-100 shadow-sm' : 'text-gray-500 hover:bg-gray-50 hover:text-gray-900'}`}><Server className={`w-4 h-4 ${activeMenu === 'space' && view === 'spaces' ? 'text-blue-600' : ''}`} /><span className="text-sm">Space Board</span></button>
            
            {/* 스페이스-프로젝트 계층형 폴더 트리 */}
            <div className="pt-2 space-y-1">
              {spaces.map(space => {
                const isSpaceActive = activeSpace === space.epicKey;
                const spaceEpics = epics.filter(e => e.spaceKey === space.epicKey);

                return (
                  <div key={space.id} className="mb-1">
                    <button 
                      onClick={() => { setActiveSpace(space.epicKey); setView('epics'); setActiveMenu('epic'); setMobileHeaderCollapsed(false); }} 
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl transition-colors ${isSpaceActive ? 'bg-white text-gray-900 font-bold border border-gray-200 shadow-sm' : 'text-gray-500 hover:bg-gray-50 hover:text-gray-900'}`}
                    >
                      <div className="flex items-center overflow-hidden">
                        <Kanban className={`w-4 h-4 mr-3 shrink-0 ${isSpaceActive ? 'text-gray-700' : 'text-gray-400'}`} />
                        <span className="text-sm truncate" title={space.name}>{space.name}</span>
                      </div>
                      <ChevronDownIcon className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${isSpaceActive ? 'rotate-180 text-gray-600' : 'text-gray-400'}`} />
                    </button>

                    {isSpaceActive && spaceEpics.length > 0 && (
                      <div className="mt-1.5 ml-4 pl-3 border-l-2 border-gray-100 space-y-1 animate-fast-fade overflow-hidden">
                        {spaceEpics.map(epic => {
                          const isEpicActive = activeEpic === epic.epicKey && view === 'issues';
                          return (
                            <button
                              key={epic.id}
                              onClick={() => { setActiveEpic(epic.epicKey); setView('issues'); setActiveMenu('epic'); setMobileHeaderCollapsed(false); if (window.innerWidth < 768) setSidebarOpen(false); }}
                              className={`w-full flex items-center px-3 py-2 rounded-lg text-xs transition-colors group ${isEpicActive ? 'bg-blue-50 text-blue-700 font-bold shadow-inner' : 'text-gray-500 hover:bg-gray-50 hover:text-gray-800'}`}
                              title={epic.name}
                            >
                              <div className={`w-1.5 h-1.5 rounded-full mr-2.5 shrink-0 transition-all ${epic.status === '완료' ? 'bg-green-400' : epic.status === '진행중' ? 'bg-blue-400' : 'bg-gray-300'}`}></div>
                              <span className="truncate group-hover:translate-x-0.5 transition-transform">{epic.name}</span>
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
          <div className="w-[1.5px] h-5 bg-gray-400/40 rounded-full transition-colors duration-300 group-hover:bg-gray-500/60"></div>
        </button>

        <main className={`flex-1 overflow-hidden flex flex-col p-4 md:p-8 transition-all duration-300 ${!sidebarOpen ? 'md:ml-12' : ''}`}>
          
            {view === 'spaces' && (
            <div className="animate-fade-in h-full flex flex-col">
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-end gap-3 mb-5 md:mb-8 shrink-0">
                <div>
                  <div className="flex items-center space-x-3 mb-1">
                    <h1 className="text-xl md:text-2xl font-bold text-gray-800">Space Board</h1>
                  </div>
                  <p className="text-xs md:text-sm text-gray-500 font-medium">결함을 추적할 스페이스를 선택하거나 새로 생성하세요.</p>
                </div>
                <button onClick={() => { setSpaceFormData({ id: '', name: '', epicKey: '', department: '', spaceType: 'Type 1' }); setSpaceModal({isOpen: true, isEdit: false}); }} className="self-end sm:self-auto bg-gray-800 text-white text-xs md:text-sm font-semibold px-3.5 md:px-4 py-2 rounded-lg hover:bg-gray-900 transition-colors shadow-md flex items-center whitespace-nowrap">
                  <Plus className="w-4 h-4 mr-1.5" /> 스페이스 생성
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6 overflow-y-auto no-scrollbar pb-6">
                {spaces.length > 0 ? spaces.map(space => (
                  <div key={space.id} onClick={() => { setActiveSpace(space.epicKey); setView('epics'); setActiveMenu('epic'); }} className="bg-white rounded-3xl p-5 md:p-6 border border-gray-200 shadow-md cursor-pointer hover-breath group relative">
                    <div className="absolute top-5 right-5 flex space-x-2 md:opacity-0 md:group-hover:opacity-100 transition-opacity z-10">
                      <button onClick={(e) => { e.stopPropagation(); setSpaceFormData(space); setSpaceModal({isOpen: true, isEdit: true}); }} className="p-1.5 bg-gray-50 text-gray-600 rounded-lg hover:bg-gray-200 transition-colors border border-gray-200 shadow-sm"><Edit className="w-4 h-4"/></button>
                    </div>
                    <div className="w-11 h-11 md:w-12 md:h-12 bg-blue-50 rounded-2xl flex items-center justify-center mb-4 md:mb-5 group-hover:bg-blue-600 transition-colors duration-500 shadow-sm border border-blue-100">
                      <Server className="w-5 h-5 text-blue-600 group-hover:text-white transition-colors duration-500" strokeWidth={2} />
                    </div>
                    <div className="flex justify-between items-start mb-2 pr-10">
                      <div className="flex items-center space-x-1">
                        <span className="text-[10px] bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full border border-gray-200 font-bold">{space.epicKey}</span>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full border font-bold ${space.spaceType === 'Type 3' ? 'bg-amber-50 text-amber-600 border-amber-200' : space.spaceType === 'Type 2' ? 'bg-indigo-50 text-indigo-600 border-indigo-200' : 'bg-teal-50 text-teal-600 border-teal-200'}`}>
                          {space.spaceType === 'Type 3' ? '타입3' : space.spaceType === 'Type 2' ? '타입2' : '타입1'}
                        </span>
                      </div>
                      <span className="text-xs font-bold text-gray-400">{space.department}</span>
                    </div>
                    <h3 className="text-lg md:text-xl font-bold text-gray-800 group-hover:text-blue-600 transition-colors pr-8 truncate" title={space.name}>{space.name}</h3>
                  </div>
                )) : (
                  <div className="col-span-full text-center py-16 text-gray-400 font-medium bg-white rounded-2xl border border-dashed border-gray-200 shadow-sm">등록된 스페이스가 없습니다.</div>
                )}
              </div>
            </div>
          )}

            {view === 'epics' && (
            <div className="animate-fade-in h-full flex flex-col">
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-end gap-3 mb-5 md:mb-8 shrink-0">
                <div>
                  <div className="flex items-center space-x-2.5 mb-1">
                    <button onClick={() => { setView('spaces'); setActiveSpace(null); setActiveMenu('space'); }} className="md:hidden p-1 bg-white border border-gray-200 rounded-md text-gray-500 shadow-sm"><ChevronLeft className="w-4 h-4"/></button>
                    <span className="bg-blue-100 text-blue-700 text-xs font-bold px-2 py-0.5 rounded border border-blue-200">{activeSpace}</span>
                    <h1 className="text-xl md:text-2xl font-bold text-gray-800">Project Board</h1>
                  </div>
                  <p className="text-xs md:text-sm text-gray-500 font-medium">추적할 프로젝트(에픽)를 선택하거나 새로 등록하세요.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2 md:space-x-4">
                  <div className="relative">
                    <div 
                      onClick={() => setIsFilterOpen(!isFilterOpen)}
                      className="flex items-center space-x-2 bg-white border border-gray-200 rounded-lg px-2.5 md:px-3 py-1.5 shadow-sm cursor-pointer hover:bg-gray-50 transition-colors"
                    >
                      <Filter className="w-4 h-4 text-gray-400" />
                      <span className="text-xs md:text-sm font-medium text-gray-700 select-none min-w-[50px] text-center">
                        {epicStatusFilter === 'All' ? '상태 전체' : epicStatusFilter}
                      </span>
                      <ChevronDownIcon className={`w-3.5 h-3.5 text-gray-400 transition-transform duration-200 ${isFilterOpen ? 'rotate-180' : ''}`} />
                    </div>
                    
                    {isFilterOpen && (
                      <>
                        <div className="fixed inset-0 z-40" onClick={() => setIsFilterOpen(false)}></div>
                        <div className="absolute top-full left-0 mt-1.5 w-full min-w-[110px] bg-white/95 backdrop-blur-xl border border-gray-100 rounded-xl shadow-[0_10px_40px_rgba(0,0,0,0.08)] py-1.5 z-50 animate-fast-fade overflow-hidden">
                          {[{value: 'All', label: '전체'}, {value: '예정', label: '예정'}, {value: '진행중', label: '진행중'}, {value: 'HOLD', label: 'HOLD'}, {value: '완료', label: '완료'}].map(opt => (
                            <div 
                              key={opt.value}
                              onClick={() => { setEpicStatusFilter(opt.value); setIsFilterOpen(false); }}
                              className={`px-4 py-2 text-xs md:text-sm cursor-pointer transition-colors ${epicStatusFilter === opt.value ? 'bg-blue-50 text-blue-600 font-bold' : 'text-gray-700 hover:bg-gray-50'}`}
                            >
                              {opt.label}
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </div>

                  <div className="bg-white border border-gray-200 rounded-lg p-1 flex shadow-sm">
                    <button onClick={() => setEpicViewType('grid')} className={`p-1.5 rounded-md transition-colors ${epicViewType === 'grid' ? 'bg-gray-100 text-gray-800 shadow-sm font-semibold' : 'text-gray-400 hover:text-gray-600'}`} title="카드 뷰"><Grid className="w-4 h-4" /></button>
                    <button onClick={() => setEpicViewType('list')} className={`p-1.5 rounded-md transition-colors ${epicViewType === 'list' ? 'bg-gray-100 text-gray-800 shadow-sm font-semibold' : 'text-gray-400 hover:text-gray-600'}`} title="리스트 뷰"><List className="w-4 h-4" /></button>
                  </div>
                  <button onClick={() => { setEpicFormData({ id: '', spaceKey: activeSpace, name: '', epicKey: '', status: '예정', progress: 0, issueType: isType3 ? '아파트너 버그' : '개발결함' }); setEpicModal({isOpen: true, isEdit: false}); }} className="ml-auto sm:ml-0 bg-gray-800 text-white text-xs md:text-sm font-semibold px-3.5 md:px-4 py-2 rounded-lg hover:bg-gray-900 transition-colors shadow-md flex items-center whitespace-nowrap">
                    <Plus className="w-4 h-4 mr-1" /> 프로젝트 추가
                  </button>
                </div>
              </div>

              {epicViewType === 'grid' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6 overflow-y-auto no-scrollbar pb-6">
                  {filteredEpics.length > 0 ? filteredEpics.map(epic => (
                    <div key={epic.id} onClick={() => { setActiveEpic(epic.epicKey); setView('issues'); setMobileHeaderCollapsed(false); }} className="bg-white rounded-2xl p-5 md:p-6 border border-gray-200 shadow-md cursor-pointer hover-breath group relative">
                      <div className="absolute top-5 right-5 flex space-x-2 md:opacity-0 md:group-hover:opacity-100 transition-opacity z-10">
                        <button onClick={(e) => { e.stopPropagation(); setEpicFormData(epic); setEpicModal({isOpen: true, isEdit: true}); }} className="p-1.5 bg-gray-50 text-gray-600 rounded-lg hover:bg-gray-200 transition-colors border border-gray-200 shadow-sm">
                          <Edit className="w-4 h-4"/>
                        </button>
                      </div>

                      <div className="flex justify-between items-start mb-4 pr-10">
                        <span className={`text-[10px] px-2 py-1 rounded-md border font-bold ${epic.status === '완료' ? 'bg-green-50 text-green-600 border-green-100' : epic.status === '진행중' ? 'bg-blue-50 text-blue-600 border-blue-100' : epic.status === 'HOLD' ? 'bg-orange-50 text-orange-600 border-orange-100' : 'bg-gray-50 text-gray-600 border-gray-100'}`}>{epic.status}</span>
                        <span className="text-xs font-bold text-gray-400">{epic.epicKey}</span>
                      </div>
                      
                      <div className="flex items-center mb-2">
                        <h3 className="text-lg font-bold text-gray-800 group-hover:text-blue-600 transition-colors truncate" title={epic.name}>{epic.name}</h3>
                        <button onClick={(e) => { e.stopPropagation(); toggleFavoriteEpic(epic.id); }} className="ml-2 flex items-center justify-center transition-transform hover:scale-110 active:scale-95 focus:outline-none shrink-0">
                          <CheckCircle2 
                            className={`w-[18px] h-[18px] transition-all duration-300 ${(favoriteEpics || []).includes(epic.id) || (favoriteEpics || []).includes(epic.epicKey) ? 'text-blue-600 fill-blue-50 drop-shadow-sm' : 'text-gray-300 hover:text-blue-400'}`} 
                            strokeWidth={2.5} 
                          />
                        </button>
                      </div>
                      <div className="w-full bg-gray-100 rounded-full h-1.5 mb-2 mt-4"><div className="bg-blue-500 h-1.5 rounded-full transition-all duration-1000" style={{width: `${epic.progress || 0}%`}}></div></div>
                      <div className="flex justify-between text-xs font-medium text-gray-500">
                        <span>결함 추적 중</span><span>{epic.progress || 0}% 완료</span>
                      </div>
                    </div>
                  )) : (
                    <div className="col-span-full text-center py-16 text-gray-400 font-medium bg-white rounded-2xl border border-dashed border-gray-200 shadow-sm">등록된 프로젝트(에픽)가 없습니다.</div>
                  )}
                </div>
              ) : (
                <div className="flex flex-col space-y-3 overflow-y-auto no-scrollbar pb-6 max-w-6xl w-full">
                  {filteredEpics.length > 0 ? filteredEpics.map(epic => (
                    <div key={epic.id} onClick={() => { setActiveEpic(epic.epicKey); setView('issues'); setMobileHeaderCollapsed(false); }} className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm hover:shadow-md cursor-pointer transition-all duration-300 group relative flex flex-col md:flex-row md:items-center md:justify-between gap-2.5 md:gap-0 hover:-translate-y-0.5 hover:border-blue-300">
                      
                      {/* 1. 좌측: 상태 뱃지와 에픽 키 (+ 모바일 전용 우측 수정 버튼) */}
                      <div className="flex items-center justify-between md:justify-start md:space-x-4 md:w-48 shrink-0">
                        <div className="flex items-center space-x-2.5 md:space-x-4">
                          <span className={`text-[10px] px-2.5 py-1 rounded-md border font-bold ${epic.status === '완료' ? 'bg-green-50 text-green-600 border-green-100' : epic.status === '진행중' ? 'bg-blue-50 text-blue-600 border-blue-100' : epic.status === 'HOLD' ? 'bg-orange-50 text-orange-600 border-orange-100' : 'bg-gray-50 text-gray-600 border-gray-100'}`}>{epic.status}</span>
                          <span className="text-xs font-bold text-gray-400">{epic.epicKey}</span>
                        </div>
                        <button onClick={(e) => { e.stopPropagation(); setEpicFormData(epic); setEpicModal({isOpen: true, isEdit: true}); }} className="md:hidden p-1 text-gray-400 hover:text-blue-600 rounded">
                          <Edit className="w-4 h-4"/>
                        </button>
                      </div>

                      {/* 2. 중앙: 프로젝트 명과 즐겨찾기 체크 */}
                      <div className="flex items-center flex-1 min-w-0 md:px-4">
                        <h3 className="text-sm md:text-base font-bold text-gray-800 group-hover:text-blue-600 transition-colors truncate mr-2.5" title={epic.name}>{epic.name}</h3>
                        <button onClick={(e) => { e.stopPropagation(); toggleFavoriteEpic(epic.id); }} className="flex items-center justify-center transition-transform hover:scale-110 active:scale-95 focus:outline-none shrink-0">
                          <CheckCircle2 className={`w-[18px] h-[18px] transition-all duration-300 ${(favoriteEpics || []).includes(epic.id) || (favoriteEpics || []).includes(epic.epicKey) ? 'text-blue-600 fill-blue-50 drop-shadow-sm' : 'text-gray-300 hover:text-blue-400'}`} strokeWidth={2.5} />
                        </button>
                      </div>

                      {/* 3. 우측: 진행률 바와 PC 수정(Edit) 버튼 */}
                      <div className="flex items-center justify-end md:space-x-6 md:w-64 shrink-0">
                        <div className="flex flex-col w-full md:w-32">
                          <div className="flex justify-between text-[10px] font-bold text-gray-500 mb-1">
                            <span>진행률</span><span>{epic.progress || 0}%</span>
                          </div>
                          <div className="w-full bg-gray-100 rounded-full h-1.5"><div className="bg-blue-500 h-1.5 rounded-full transition-all duration-1000" style={{width: `${epic.progress || 0}%`}}></div></div>
                        </div>
                        <div className="hidden md:flex w-8 justify-end">
                          <button onClick={(e) => { e.stopPropagation(); setEpicFormData(epic); setEpicModal({isOpen: true, isEdit: true}); }} className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors opacity-0 group-hover:opacity-100 shadow-sm border border-transparent group-hover:border-blue-100">
                            <Edit className="w-4 h-4"/>
                          </button>
                        </div>
                      </div>
                    </div>
                  )) : (
                    <div className="text-center py-16 text-gray-400 font-medium bg-white rounded-2xl border border-dashed border-gray-200 shadow-sm">등록된 프로젝트(에픽)가 없습니다.</div>
                  )}
                </div>
              )}
            </div>
          )}

            {view === 'issues' && (
            <div className="animate-fade-in h-full flex flex-col">
              {/* 모바일 스크롤 시 나타나는 초슬림 요약/펼치기 바 */}
              <div className={`md:hidden grid transition-[grid-template-rows,opacity,margin] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] shrink-0 ${mobileHeaderCollapsed ? 'grid-rows-[1fr] opacity-100 mb-2.5' : 'grid-rows-[0fr] opacity-0 mb-0 pointer-events-none'}`}>
                <div className="overflow-hidden">
                  <div
                    onClick={() => toggleMobileHeader(false)}
                    className="flex items-center justify-between bg-white/95 backdrop-blur-md px-3 py-2 rounded-xl border border-gray-200 shadow-sm cursor-pointer"
                  >
                    <div className="flex items-center space-x-2 min-w-0 pr-2">
                      <button
                        onClick={(e) => { e.stopPropagation(); setView('epics'); setMobileHeaderCollapsed(false); }}
                        className="p-1 bg-gray-50 border border-gray-200 rounded text-gray-600 shrink-0"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-[11px] font-extrabold text-blue-600 shrink-0">{activeEpic}</span>
                      <span className="text-gray-300">|</span>
                      <span className="text-[11px] font-bold text-gray-700 shrink-0">{filteredIssues.length}건</span>
                      <span className="text-[11px] font-bold text-emerald-600 shrink-0">완료 {displayProgress}%</span>
                    </div>
                    <span className="text-[11px] font-semibold text-gray-500 flex items-center shrink-0">
                      통계/필터 <ChevronDownIcon className="w-3.5 h-3.5 ml-1" />
                    </span>
                  </div>
                </div>
              </div>

              {/* 모바일 스크롤 시 접히는 에픽 타이틀 영역 (PC는 항상 표시) */}
              <div className={`grid md:block transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] shrink-0 will-change-[grid-template-rows] ${mobileHeaderCollapsed ? 'grid-rows-[0fr] opacity-0 pointer-events-none md:opacity-100 md:pointer-events-auto' : 'grid-rows-[1fr] opacity-100'}`}>
                <div className="overflow-hidden md:overflow-visible">
                  <div className="flex flex-col md:flex-row md:justify-between md:items-end gap-3 mb-4 md:mb-6 shrink-0">
                    <div className="min-w-0">
                      <div className="flex items-center space-x-2 md:space-x-3 mb-2">
                        <button onClick={() => setView('epics')} className="p-1 hover:bg-gray-200 rounded-md text-gray-500 transition-colors bg-white border border-gray-200 shadow-sm shrink-0"><ChevronLeft className="w-4 h-4"/></button>
                        <span className="bg-blue-100 text-blue-700 text-[11px] md:text-xs font-bold px-2 py-0.5 rounded border border-blue-200 shrink-0">{activeEpic || activeSpace}</span>
                        <h1 className="text-lg md:text-2xl font-bold text-gray-800 truncate">
                          {epics.find(e => e.epicKey === activeEpic)?.name || (isType2 ? '솔루션 버그 추적 보드' : '개발결함 추적 보드')}
                        </h1>
                      </div>
                      <div className="flex items-center space-x-2">
                        <div className="flex-1 max-w-[200px] md:max-w-none md:w-64 bg-white rounded-full h-2 shadow-inner border border-gray-100 overflow-hidden relative">
                          <div className="bg-green-500 h-full rounded-full transition-all duration-1000" style={{ width: `${displayProgress}%` }}></div>
                        </div>
                        <span className="text-xs font-bold text-gray-500 shrink-0">QA 완료율 {displayProgress}%</span>
                      </div>
                    </div>
                    {!isType2 && (
                      <div className="flex space-x-2 shrink-0">
                        <div className="bg-white border border-gray-200 rounded-lg p-1.5 flex shadow-sm items-center px-3 space-x-2.5">
                          <span className="flex items-center text-[10px] font-bold text-gray-600 whitespace-nowrap"><div className="w-2 h-2 rounded-full bg-blue-500 mr-1"></div>Android ({issues.filter(i=>i.platform==='Android').length})</span>
                          <span className="flex items-center text-[10px] font-bold text-gray-600 whitespace-nowrap"><div className="w-2 h-2 rounded-full bg-gray-800 mr-1"></div>iOS ({issues.filter(i=>i.platform==='iOS').length})</span>
                          <span className="flex items-center text-[10px] font-bold text-gray-600 whitespace-nowrap"><div className="w-2 h-2 rounded-full bg-orange-500 mr-1"></div>Backend ({issues.filter(i=>i.platform==='Backend').length})</span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {loading ? (
                <div className="flex-1 bg-white rounded-2xl border border-gray-200 shadow-md flex flex-col items-center justify-center p-6 text-center animate-fade-in relative overflow-hidden">
                  <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-blue-50/50 via-white to-white opacity-60"></div>
                  <div className="relative z-10 flex flex-col items-center">
                    <div className="relative mb-6 md:mb-8 flex items-center justify-center w-20 h-20 md:w-24 md:h-24">
                      <div className="absolute inset-0 border-4 border-gray-100 rounded-full shadow-inner"></div>
                      <div className="absolute inset-0 border-4 border-blue-500 rounded-full border-t-transparent animate-spin"></div>
                      <Server className="w-7 h-7 md:w-8 md:h-8 text-blue-500 animate-pulse" />
                    </div>
                    <h3 className="text-lg md:text-xl font-bold text-gray-800 mb-2 md:mb-3 tracking-tight">JIRA 실시간 동기화 중</h3>
                    <p className="text-xs md:text-sm text-gray-500 font-medium">해당 프로젝트의 모든 하위 결함 데이터를 불러오고 있습니다...</p>
                    <div className="w-48 h-1.5 bg-gray-100 rounded-full mt-6 overflow-hidden">
                      <div className="h-full bg-blue-600 rounded-full w-full origin-left animate-[scaleX_1s_ease-in-out_infinite_alternate]"></div>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {/* 모바일 스크롤 시 함께 접히는 통계 + 다중 필터 바 래퍼 (PC는 항상 표시) */}
                  <div className={`grid md:block transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] shrink-0 relative z-30 will-change-[grid-template-rows] ${mobileHeaderCollapsed ? 'grid-rows-[0fr] opacity-0 pointer-events-none md:opacity-100 md:pointer-events-auto' : 'grid-rows-[1fr] opacity-100'}`}>
                    <div className={mobileHeaderCollapsed ? 'overflow-hidden md:overflow-visible' : 'overflow-visible'}>
                      <div className="shrink-0 flex flex-col">
                        <div className={`flex justify-between items-end px-1 ${isStatsExpanded ? 'mb-2' : 'mb-3 md:mb-6'} transition-all duration-500`}>
                          <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Dashboard Statistics</span>
                          <div className="flex items-center space-x-3">
                            <button 
                              onClick={() => setRefreshTrigger(prev => prev + 1)}
                              disabled={loading}
                              className={`font-black italic uppercase text-xs md:text-[15px] tracking-tighter text-gray-900 drop-shadow-[0_2px_1px_rgba(0,0,0,0.3)] transition-all duration-300 px-2 ${loading ? 'opacity-50 cursor-not-allowed animate-pulse' : 'hover:scale-110 hover:brightness-125 active:scale-95'}`}
                              title="최신 데이터로 새로고침"
                            >
                              REFRESH
                            </button>
                            <button onClick={() => setIsStatsExpanded(!isStatsExpanded)} className="flex items-center justify-center text-gray-500 hover:text-gray-800 transition-colors bg-white p-1.5 rounded-lg shadow-sm border border-gray-200">
                              {isStatsExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDownIcon className="w-4 h-4" />}
                            </button>
                          </div>
                        </div>
                        <div className={`grid transition-all duration-500 ease-in-out ${isStatsExpanded ? 'grid-rows-[1fr] opacity-100 mb-4 md:mb-6' : 'grid-rows-[0fr] opacity-0 mb-0'}`}>
                          <div className="overflow-hidden">
                            {/* 모바일에서는 가로 스와이프 카드로, PC에서는 기존 3등분 가로 배치 */}
                            <div className="flex gap-3 md:gap-6 overflow-x-auto md:overflow-visible no-scrollbar snap-x snap-mandatory md:snap-none items-stretch pb-1">
                              <div className="min-w-[265px] md:min-w-0 flex-1 snap-center">
                                <DetailedStatCard title="상태별 통계" icon={Activity} total={totalIssues} data={statusCounts} colorMap={statusColorMap} defaultColor="bg-blue-400" />
                              </div>
                              <div className="min-w-[265px] md:min-w-0 flex-1 snap-center">
                                {isRealType2 ? (
                                  <DetailedStatCard title="보고자별 통계" icon={User} total={totalIssues} data={reporterCounts} colorMap={{}} defaultColor="bg-indigo-400" />
                                ) : isType3 ? (
                                  <DetailedStatCard title="플랫폼 유형별 통계" icon={Server} total={totalIssues} data={platformCounts} colorMap={platformColorMap} defaultColor="bg-purple-400" />
                                ) : (
                                  <DetailedStatCard title="플랫폼별 통계" icon={Server} total={totalIssues} data={platformCounts} colorMap={platformColorMap} defaultColor="bg-purple-400" />
                                )}
                              </div>
                              <div className="min-w-[265px] md:min-w-0 flex-1 snap-center">
                                <DetailedStatCard title="우선순위별 통계" icon={AlertCircle} total={totalIssues} data={priorityCounts} colorMap={priorityColorMap} defaultColor="bg-gray-400" />
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* 다중 필터 바: 모바일에서는 2열 그리드 + 검색창 풀사이즈, PC에서는 기존 1줄 */}
                      <div className="flex flex-wrap lg:flex-nowrap items-center gap-2 lg:gap-0 lg:space-x-3 bg-white p-3 md:px-5 rounded-t-2xl shadow-sm border border-gray-200 border-b-0 shrink-0 relative z-20">
                        <Filter className="hidden lg:block w-4 h-4 text-gray-400 shrink-0" />
                        <div className="hidden lg:block w-px h-4 bg-gray-200 mx-1"></div>
                        <CustomSelect value={filterStatus} onChange={setFilterStatus} options={statusOptions} className="bg-gray-50 lg:bg-transparent border lg:border-0 border-gray-200 text-xs font-medium text-gray-700 outline-none flex-1 min-w-[105px] lg:flex-none lg:w-32 hover:bg-gray-50 rounded-md transition-colors" />
                        <div className="hidden lg:block w-px h-4 bg-gray-200 mx-1"></div>
                        {isType3 && (
                          <>
                            <CustomSelect value={filterPlatform} onChange={setFilterPlatform} options={platformOptions} className="bg-gray-50 lg:bg-transparent border lg:border-0 border-gray-200 text-xs font-medium text-gray-700 outline-none flex-1 min-w-[105px] lg:flex-none lg:w-32 hover:bg-gray-50 rounded-md transition-colors" />
                            <div className="hidden lg:block w-px h-4 bg-gray-200 mx-1"></div>
                          </>
                        )}
                        {!isType2 && (
                          <>
                            <CustomSelect value={filterPlatform} onChange={setFilterPlatform} options={platformOptions} className="bg-gray-50 lg:bg-transparent border lg:border-0 border-gray-200 text-xs font-medium text-gray-700 outline-none flex-1 min-w-[105px] lg:flex-none lg:w-32 hover:bg-gray-50 rounded-md transition-colors" />
                            <div className="hidden lg:block w-px h-4 bg-gray-200 mx-1"></div>
                            <CustomSelect value={filterPhenomenon} onChange={setFilterPhenomenon} options={phenomenonOptions} className="bg-gray-50 lg:bg-transparent border lg:border-0 border-gray-200 text-xs font-medium text-gray-700 outline-none flex-1 min-w-[105px] lg:flex-none lg:w-32 hover:bg-gray-50 rounded-md transition-colors" />
                            <div className="hidden lg:block w-px h-4 bg-gray-200 mx-1"></div>
                          </>
                        )}
                        <CustomSelect value={filterReporter} onChange={setFilterReporter} options={reporterOptions} className="bg-gray-50 lg:bg-transparent border lg:border-0 border-gray-200 text-xs font-medium text-gray-700 outline-none flex-1 min-w-[105px] lg:flex-none lg:w-32 hover:bg-gray-50 rounded-md transition-colors" />
                        <div className="hidden lg:block w-px h-4 bg-gray-200 mx-1"></div>
                        <CustomSelect value={filterPriority} onChange={setFilterPriority} options={priorityOptions} className="bg-gray-50 lg:bg-transparent border lg:border-0 border-gray-200 text-xs font-medium text-gray-700 outline-none flex-1 min-w-[105px] lg:flex-none lg:w-32 hover:bg-gray-50 rounded-md transition-colors" />
                        <div className="hidden lg:block w-px h-4 bg-gray-200 mx-1"></div>
                        <div className="flex items-center bg-gray-50 border border-gray-200 rounded-md px-3 py-1.5 transition-colors focus-within:border-gray-400 relative w-full sm:w-auto flex-1 lg:flex-none">
                          <Search className="w-3.5 h-3.5 text-gray-400 mr-2 shrink-0" />
                          <input
                            type="text"
                            placeholder="요약/설명 검색..."
                            value={searchInput}
                            onChange={e=>setSearchInput(e.target.value)}
                            onFocus={(e) => {
                              if (typeof window !== 'undefined' && window.innerWidth < 768) {
                                if (isStatsExpanded) setIsStatsExpanded(false);
                                setTimeout(() => e.target.scrollIntoView({ behavior: 'smooth', block: 'center' }), 250);
                              }
                            }}
                            className="text-xs bg-transparent outline-none w-full lg:w-48 placeholder:text-gray-400 text-gray-700 pr-6"
                          />                          {searchInput && (
                            <button onClick={() => { setSearchInput(''); setSearchSummary(''); }} className="absolute right-2 p-0.5 text-gray-400 hover:text-gray-600 hover:bg-gray-200 rounded-full transition-colors flex items-center justify-center">
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                        {(hasFilters) && (
                          <button onClick={() => { setFilterStatus('All'); setFilterPlatform('All'); setFilterPhenomenon('All'); setFilterReporter('All'); setFilterPriority('All'); setSearchInput(''); setSearchSummary(''); }} className="text-[10px] text-gray-500 hover:text-gray-800 underline ml-1 font-medium whitespace-nowrap">초기화</button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className={`flex-1 bg-white ${mobileHeaderCollapsed ? 'rounded-2xl md:rounded-t-none md:rounded-b-2xl' : 'rounded-b-2xl'} border border-gray-200 shadow-md overflow-hidden flex flex-col relative z-10`}>
                    {/* [Virtualization] 모바일은 순수 수직 스크롤만 허용(대각 스크롤 차단), PC는 가로+세로 허용 */}
                    <div 
                      className="overflow-y-auto overflow-x-hidden md:overflow-x-auto no-scrollbar flex-1 relative touch-pan-y"
                      ref={scrollContainerRef}
                      onScroll={handleScroll}
                    >
                      <table className="w-full md:min-w-[860px] text-left border-collapse relative table-auto">
                        <thead className="sticky top-0 bg-gray-50/95 backdrop-blur z-10 shadow-sm">
                          <tr>
                            {isType2 ? (
                              <>
                                <th className="pl-3.5 pr-2 md:px-5 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-wider whitespace-nowrap">Key</th>
                                <th className="hidden md:table-cell px-4 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-wider whitespace-nowrap">생성일</th>
                                <th className="px-2 md:px-5 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-wider w-full md:w-1/3">요약 (Summary)</th>
                                <th className="hidden md:table-cell px-4 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-wider whitespace-nowrap">우선순위</th>
                                <th className="pl-2 pr-3.5 md:px-5 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-wider whitespace-nowrap text-right md:text-left">상태</th>
                                {isType3 && <th className="hidden md:table-cell px-4 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-wider whitespace-nowrap">플랫폼 유형</th>}
                                <th className="hidden md:table-cell pl-4 pr-6 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-wider whitespace-nowrap">보고자</th>
                              </>
                            ) : (
                              <>
                                <th className="pl-3.5 pr-2 md:px-5 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-wider whitespace-nowrap">Key</th>
                                <th className="px-2 md:px-4 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-wider whitespace-nowrap">상태</th>
                                <th className="hidden md:table-cell px-4 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-wider whitespace-nowrap">우선순위</th>
                                <th className="hidden md:table-cell px-4 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-wider whitespace-nowrap">현상분류</th>
                                <th className="pl-2 pr-3.5 md:px-5 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-wider w-full md:w-1/3">요약 (Summary)</th>
                                <th className="hidden md:table-cell px-4 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-wider whitespace-nowrap">플랫폼</th>
                                <th className="hidden md:table-cell px-4 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-wider whitespace-nowrap">보고자</th>
                                <th className="hidden md:table-cell pl-4 pr-7 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-wider whitespace-nowrap">생성일</th>
                              </>
                            )}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 relative">
                          {filteredIssues.length === 0 ? (
                            <tr>
                              <td colSpan={isType2 ? (isType3 ? 7 : 6) : 8} className="px-5 py-10 text-center text-sm text-gray-500 font-medium">
                                등록/검색된 개발결함 내역이 없습니다.
                              </td>
                            </tr>
                          ) : (
                            <>
                              {paddingTop > 0 && <tr style={{ height: paddingTop }} className="border-0"><td colSpan={isType2 ? (isType3 ? 7 : 6) : 8} className="p-0 border-0"></td></tr>}
                              
                              {visibleIssues.map(issue => (
                                <IssueRow 
                                  key={issue.id}
                                  issue={issue}
                                  isType2={isType2}
                                  isType3={isType3}
                                  searchSummary={searchSummary}
                                  onSelect={(iss) => { setTooltipInfo({ visible: false, x: 0, y: 0, text: '' }); setSelectedIssue(iss); }}
                                  onOpenJira={handleOpenJiraIssue}
                                  onTooltipEnter={handleTooltip}
                                  onTooltipLeave={handleTooltipLeave}
                                />
                              ))}

                              {paddingBottom > 0 && <tr style={{ height: paddingBottom }} className="border-0"><td colSpan={isType2 ? (isType3 ? 7 : 6) : 8} className="p-0 border-0"></td></tr>}
                            </>
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* PC 전용 우측 슬라이드 상세 드로어 (기존 디자인 100% 유지) */}
                    {selectedIssue && (
                      <div className="hidden md:flex absolute inset-y-0 right-0 w-[420px] bg-white shadow-[-20px_0_40px_rgba(0,0,0,0.08)] border-l border-gray-200 z-50 flex-col animate-fast-fade">
                        <div className="flex justify-between items-center px-6 py-5 border-b border-gray-100 bg-gray-50/50 shrink-0">
                          <h3 className="text-lg font-bold text-gray-800 flex items-center">이슈 상세 정보</h3>
                          <button onClick={() => setSelectedIssue(null)} className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-200 rounded-md transition-colors"><X className="w-5 h-5"/></button>
                        </div>
                        <div className="flex-1 overflow-y-auto p-6 space-y-6 no-scrollbar">
                          <div>
                            <span className="text-[10px] font-bold text-gray-400 mb-1.5 block uppercase tracking-wider">Key & Status</span>
                            <div className="flex items-center space-x-3">
                              <span className="text-sm font-bold text-blue-600 flex items-center cursor-pointer hover:underline" onClick={() => handleOpenJiraIssue(selectedIssue.key)}>
                                {selectedIssue.key} <ExternalLink className="w-3 h-3 ml-1" />
                              </span>
                              <JiraBadge className={getStatusBadgeClass(selectedIssue.status)}>{selectedIssue.status}</JiraBadge>
                            </div>
                          </div>
                          <div>
                            <span className="text-[10px] font-bold text-gray-400 mb-1.5 block uppercase tracking-wider">Summary</span>
                            <div className="text-sm font-bold text-gray-800 leading-relaxed">
                              <HighlightText text={selectedIssue.summary} highlight={searchSummary} />
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-5">
                            <div>
                              <span className="text-[10px] font-bold text-gray-400 mb-1.5 block uppercase tracking-wider">Priority</span>
                              <div className="text-sm font-medium text-gray-700 flex items-center mt-1">{getPriorityIcon(selectedIssue.priority)} {selectedIssue.priority}</div>
                            </div>
                            <div>
                              <span className="text-[10px] font-bold text-gray-400 mb-1.5 block uppercase tracking-wider">Reporter</span>
                              <div className="text-sm font-medium text-gray-700 flex items-center mt-1"><User className="w-3 h-3 mr-1 text-gray-400"/>{selectedIssue.reporter}</div>
                            </div>
                            {isType3 && (
                              <div>
                                <span className="text-[10px] font-bold text-gray-400 mb-1.5 block uppercase tracking-wider">Platform Type</span>
                                <div className="text-sm font-medium text-gray-700 mt-1">
                                  <span className={`text-[10px] px-1.5 py-0.5 rounded border font-bold ${selectedIssue.platform === 'iOS' ? 'bg-gray-100 text-gray-700 border-gray-200' : selectedIssue.platform === 'Android' ? 'bg-blue-50 text-blue-600 border-blue-200' : 'bg-orange-50 text-orange-600 border-orange-200'}`}>{selectedIssue.component}</span>
                                </div>
                              </div>
                            )}
                            {!isType2 && (
                              <>
                                <div>
                                  <span className="text-[10px] font-bold text-gray-400 mb-1.5 block uppercase tracking-wider">Platform</span>
                                  <div className="text-sm font-medium text-gray-700 mt-1">
                                    <span className={`text-[10px] px-1.5 py-0.5 rounded border font-bold ${selectedIssue.platform === 'iOS' ? 'bg-gray-100 text-gray-700 border-gray-200' : selectedIssue.platform === 'Android' ? 'bg-blue-50 text-blue-600 border-blue-200' : 'bg-orange-50 text-orange-600 border-orange-200'}`}>{selectedIssue.component}</span>
                                  </div>
                                </div>
                                <div>
                                  <span className="text-[10px] font-bold text-gray-400 mb-1.5 block uppercase tracking-wider">Phenomenon</span>
                                  <div className="text-sm font-medium text-gray-700 mt-1">
                                    <span className="text-[10px] px-1.5 py-0.5 rounded border bg-purple-50 text-purple-600 border-purple-200 font-bold whitespace-nowrap">{selectedIssue.phenomenon || '-'}</span>
                                  </div>
                                </div>
                                <div>
                                  <span className="text-[10px] font-bold text-gray-400 mb-1.5 block uppercase tracking-wider">Assignee</span>
                                  <div className="text-sm font-medium text-gray-700 flex items-center mt-1"><User className="w-3 h-3 mr-1 text-gray-400"/>{selectedIssue.assignee}</div>
                                </div>
                              </>
                            )}
                          </div>
                          <div className="border-t border-gray-100 pt-6">
                            <span className="text-[10px] font-bold text-gray-400 mb-3 block uppercase tracking-wider">{(isType2 || isType3) ? '이슈 내용' : 'Description'}</span>
                            <div className="text-xs text-gray-700 whitespace-pre-wrap leading-relaxed bg-gray-50 p-4 rounded-xl border border-gray-100 min-h-[150px]">
                              <HighlightText text={isType2 ? selectedIssue.issueContent : selectedIssue.description} highlight={searchSummary} />
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* 모바일 전용 라운딩 플로팅 상세 모달 (Portal로 필터/헤더 겹침 100% 원천 차단) */}
                    {selectedIssue && createPortal(
                      <div
                        onClick={() => setSelectedIssue(null)}
                        className="md:hidden fixed inset-0 bg-gray-900/45 backdrop-blur-sm z-[9990] flex items-center justify-center p-4 animate-fast-fade"
                      >
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="bg-white w-full max-w-md max-h-[85dvh] rounded-3xl shadow-2xl border border-gray-100 overflow-hidden flex flex-col"
                        >
                          <div className="flex justify-between items-center px-5 py-4 border-b border-gray-100 bg-gray-50/70 shrink-0">
                            <div className="flex items-center space-x-2.5">
                              <span
                                className="text-xs font-extrabold text-blue-600 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-100 flex items-center cursor-pointer"
                                onClick={() => handleOpenJiraIssue(selectedIssue.key)}
                              >
                                {selectedIssue.key} <ExternalLink className="w-3 h-3 ml-1" />
                              </span>
                              <JiraBadge className={getStatusBadgeClass(selectedIssue.status)}>{selectedIssue.status}</JiraBadge>
                            </div>
                            <button onClick={() => setSelectedIssue(null)} className="p-1.5 text-gray-400 hover:text-gray-700 bg-white rounded-full border border-gray-200 shadow-sm">
                              <X className="w-4 h-4" />
                            </button>
                          </div>

                          <div className="flex-1 overflow-y-auto p-5 space-y-5 no-scrollbar">
                            <div>
                              <span className="text-[10px] font-bold text-gray-400 mb-1 block uppercase tracking-wider">Summary</span>
                              <div className="text-sm font-bold text-gray-900 leading-snug">
                                <HighlightText text={selectedIssue.summary} highlight={searchSummary} />
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-3.5 bg-gray-50/80 p-3.5 rounded-2xl border border-gray-100">
                              <div>
                                <span className="text-[10px] font-bold text-gray-400 block uppercase">Priority</span>
                                <div className="text-xs font-semibold text-gray-800 flex items-center mt-1">{getPriorityIcon(selectedIssue.priority)} {selectedIssue.priority}</div>
                              </div>
                              <div>
                                <span className="text-[10px] font-bold text-gray-400 block uppercase">Created</span>
                                <div className="text-xs font-semibold text-gray-700 mt-1">{selectedIssue.date || '-'}</div>
                              </div>
                              <div>
                                <span className="text-[10px] font-bold text-gray-400 block uppercase">Reporter</span>
                                <div className="text-xs font-semibold text-gray-700 flex items-center mt-1"><User className="w-3 h-3 mr-1 text-gray-400 shrink-0"/>{selectedIssue.reporter}</div>
                              </div>
                              {(isType3 || !isType2) && (
                                <div>
                                  <span className="text-[10px] font-bold text-gray-400 block uppercase">Platform</span>
                                  <div className="mt-1">
                                    <span className={`text-[10px] px-1.5 py-0.5 rounded border font-bold ${selectedIssue.platform === 'iOS' ? 'bg-gray-100 text-gray-700 border-gray-200' : selectedIssue.platform === 'Android' ? 'bg-blue-50 text-blue-600 border-blue-200' : 'bg-orange-50 text-orange-600 border-orange-200'}`}>{selectedIssue.component}</span>
                                  </div>
                                </div>
                              )}
                              {!isType2 && (
                                <>
                                  <div>
                                    <span className="text-[10px] font-bold text-gray-400 block uppercase">Phenomenon</span>
                                    <div className="mt-1">
                                      <span className="text-[10px] px-1.5 py-0.5 rounded border bg-purple-50 text-purple-600 border-purple-200 font-bold">{selectedIssue.phenomenon || '-'}</span>
                                    </div>
                                  </div>
                                  <div>
                                    <span className="text-[10px] font-bold text-gray-400 block uppercase">Assignee</span>
                                    <div className="text-xs font-semibold text-gray-700 flex items-center mt-1"><User className="w-3 h-3 mr-1 text-gray-400 shrink-0"/>{selectedIssue.assignee || '-'}</div>
                                  </div>
                                </>
                              )}
                            </div>

                            <div>
                              <span className="text-[10px] font-bold text-gray-400 mb-2 block uppercase tracking-wider">{(isType2 || isType3) ? '이슈 내용' : 'Description'}</span>
                              <div className="text-xs text-gray-700 whitespace-pre-wrap break-words leading-relaxed bg-gray-50 p-4 rounded-2xl border border-gray-100 min-h-[120px]">
                                <HighlightText text={isType2 ? selectedIssue.issueContent : selectedIssue.description} highlight={searchSummary} />
                              </div>
                            </div>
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
        // ✨ DB에 스페이스 키가 중복되어 잘못된 스페이스를 찾더라도, 에픽에 이슈타입이 저장되어 있다면 무조건 Type 3으로 띄웁니다!
        spaceType={currentSpaceData?.spaceType || (epicFormData.issueType ? 'Type 3' : 'Type 1')}
      />
    </div>
  );
};
