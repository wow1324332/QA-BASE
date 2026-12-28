import React, { useState, useEffect, useRef } from 'react';
import { 
  StickyNote, Plus, X, Maximize2, Minimize2, Bold, Italic, Underline, 
  Palette, Folder, LayoutDashboard, LogOut, Power, ChevronDown, Trash2, Copy, Check, PanelLeft,
  Search, Pin, MoreHorizontal, Edit3, Users, GripVertical
} from 'lucide-react';
import { collection, onSnapshot, doc, updateDoc, addDoc, deleteDoc, query, where, serverTimestamp, writeBatch } from "firebase/firestore";
import { db } from '../firebaseConfig'; // 🔥 경로가 다르면 프로젝트에 맞게 수정해 주세요.
import { SidebarFavorites } from './SidebarFavorites';

// 매트 하드웨어 & 스모키 글래스 틴트 테마
const MEMO_COLORS = [
  { id: 'gray', bg: 'bg-white/85', border: 'border-slate-200/90', text: 'text-slate-800', dot: 'bg-slate-400', swatch: 'bg-slate-300', modalHeader: 'bg-slate-100/95 border-b border-slate-200/80', modalText: 'text-slate-900' },
  { id: 'blue', bg: 'bg-sky-50/85', border: 'border-sky-200/90', text: 'text-sky-950', dot: 'bg-sky-500', swatch: 'bg-sky-400', modalHeader: 'bg-sky-100/80 border-b border-sky-200/80', modalText: 'text-sky-950' },
  { id: 'rose', bg: 'bg-rose-50/85', border: 'border-rose-200/90', text: 'text-rose-950', dot: 'bg-rose-500', swatch: 'bg-rose-400', modalHeader: 'bg-rose-100/80 border-b border-rose-200/80', modalText: 'text-rose-950' },
  { id: 'emerald', bg: 'bg-emerald-50/85', border: 'border-emerald-200/90', text: 'text-emerald-950', dot: 'bg-emerald-500', swatch: 'bg-emerald-400', modalHeader: 'bg-emerald-100/80 border-b border-emerald-200/80', modalText: 'text-emerald-950' },
  { id: 'amber', bg: 'bg-amber-50/85', border: 'border-amber-200/90', text: 'text-amber-950', dot: 'bg-amber-500', swatch: 'bg-amber-400', modalHeader: 'bg-amber-100/80 border-b border-amber-200/80', modalText: 'text-amber-950' },
];

const stripMemoHtml = (html = '') =>
  String(html)
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .toLowerCase();

// ✅ [신규] 텍스트 속의 URL을 찾아 클릭 가능한 링크로 변환해주는 마법 함수
const applyAutoLink = (html) => {
  if (!html) return '';
  const temp = document.createElement('div');
  temp.innerHTML = html;
  
  const walker = document.createTreeWalker(temp, NodeFilter.SHOW_TEXT, null, false);
  const nodesToReplace = [];
  
  let node;
  while ((node = walker.nextNode())) {
    // 이미 링크(a 태그)로 바뀐 곳은 두 번 처리하지 않도록 건너뜀
    if (node.parentNode && node.parentNode.tagName === 'A') continue;
    const urlRegex = /(https?:\/\/[^\s<]+)/g;
    if (urlRegex.test(node.nodeValue)) {
      nodesToReplace.push(node);
    }
  }
  
  nodesToReplace.forEach(n => {
    const span = document.createElement('span');
    // contenteditable="false"를 추가하여 편집기와 커서가 꼬이지 않게 보호합니다.
    span.innerHTML = n.nodeValue.replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer" class="text-blue-500 hover:text-blue-700 underline cursor-pointer" contenteditable="false">$1</a>');
    n.parentNode.replaceChild(span, n);
    
    // 임시 껍데기(span) 제거
    const parent = span.parentNode;
    while(span.firstChild) parent.insertBefore(span.firstChild, span);
    parent.removeChild(span);
  });
  
  return temp.innerHTML;
};

export const MemoDashboard = ({ user, onNavigate, onLogout, onQuit }) => {
  const [sidebarOpen, setSidebarOpen] = useState(() => typeof window !== 'undefined' ? window.innerWidth >= 768 : true);
  const [mobileHeaderCollapsed, setMobileHeaderCollapsed] = useState(false);
  const foldCooldownRef = useRef(false);
  const lastScrollTopRef = useRef(0);

  const toggleMobileHeader = (collapsed) => {
    if (foldCooldownRef.current) return;
    foldCooldownRef.current = true;
    setMobileHeaderCollapsed(collapsed);
    setTimeout(() => { foldCooldownRef.current = false; }, 320);
  };

  const handleMainScroll = (e) => {
    if (typeof window !== 'undefined' && window.innerWidth >= 768) return;
    const st = e.currentTarget.scrollTop;
    const deltaY = st - lastScrollTopRef.current;
    lastScrollTopRef.current = st;
    if (foldCooldownRef.current) return;

    if (st > 40 && deltaY > 6 && !mobileHeaderCollapsed) {
      toggleMobileHeader(true);
    } else if (st <= 4 && deltaY < 0 && mobileHeaderCollapsed) {
      toggleMobileHeader(false);
    }
  };
const [memos, setMemos] = useState([]);
  const [categories, setCategories] = useState([]);
  const [activeCategory, setActiveCategory] = useState('All');
  const [focusedMemo, setFocusedMemo] = useState(null);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [editingCategoryId, setEditingCategoryId] = useState(null);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [openCatMenuId, setOpenCatMenuId] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [draggingMemoId, setDraggingMemoId] = useState(null);
  const [dragOverMemoId, setDragOverMemoId] = useState(null);
  
  // 1. 데이터 불러오기 (카테고리 및 메모: 핀 고정 우선 -> 사용자 지정 order 오름차순 -> 최신 생성순)
  useEffect(() => {
    if (!user) return;
    const ownerKey = user.id ? user.id : user.email;

    const qCategories = query(collection(db, 'memoCategories'), where('userId', '==', ownerKey));
    const unsubCat = onSnapshot(qCategories, (snap) => {
      setCategories(snap.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) })).sort((a, b) => a.createdAt - b.createdAt));
    });

    const qMemos = query(collection(db, 'memos'), where('userId', '==', ownerKey));
    const unsubMemo = onSnapshot(qMemos, (snap) => {
      setMemos(
        snap.docs
          .map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }))
          .sort((a, b) => {
            const pinDiff = (b.isPinned ? 1 : 0) - (a.isPinned ? 1 : 0);
            if (pinDiff !== 0) return pinDiff;
            const hasOrderA = typeof a.order === 'number';
            const hasOrderB = typeof b.order === 'number';
            if (hasOrderA && hasOrderB && a.order !== b.order) return a.order - b.order;
            if (hasOrderA && !hasOrderB) return -1;
            if (!hasOrderA && hasOrderB) return 1;
            return b.createdAt - a.createdAt;
          })
      );
    });

    return () => { unsubCat(); unsubMemo(); };
  }, [user]);

  // 2. 카테고리 관리 로직 (추가 + 이름 수정 통합)
  const handleAddCategory = () => {
    setEditingCategoryId(null);
    setNewCategoryName('');
    setShowCategoryModal(true);
  };

  const handleOpenEditCategory = (cat) => {
    setOpenCatMenuId(null);
    setEditingCategoryId(cat.id);
    setNewCategoryName(cat.name);
    setShowCategoryModal(true);
  };

  const submitCategory = async (e) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    const ownerKey = user.id ? user.id : user.email;

    if (editingCategoryId) {
      await updateDoc(doc(db, 'memoCategories', editingCategoryId), {
        name: newCategoryName.trim(),
        updatedAt: serverTimestamp()
      });
    } else {
      await addDoc(collection(db, 'memoCategories'), {
        userId: ownerKey,
        name: newCategoryName.trim(),
        createdAt: serverTimestamp()
      });
    }
    setEditingCategoryId(null);
    setNewCategoryName('');
    setShowCategoryModal(false);
  };

  const handleDeleteCategory = (catId) => {
    setOpenCatMenuId(null);
    setDeleteTarget({ type: 'category', id: catId });
  };

  // 3. 메모 관리 로직 (새 메모 생성 시 최상단 order 부여 및 categoryId 유지)
  const handleAddMemo = async () => {
    const ownerKey = user.id ? user.id : user.email;
    const targetCategoryId = activeCategory === 'All' ? 'Uncategorized' : activeCategory;
    const existingOrders = memos.filter(m => typeof m.order === 'number').map(m => m.order);
    const nextTopOrder = existingOrders.length > 0 ? Math.min(...existingOrders) - 1000 : 0;

    const newDocRef = await addDoc(collection(db, 'memos'), {
      userId: ownerKey,
      categoryId: targetCategoryId,
      title: '',
      content: '',
      colorId: 'gray',
      isFolded: false,
      isPinned: false,
      order: nextTopOrder,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });

    setFocusedMemo({
      id: newDocRef.id,
      categoryId: targetCategoryId,
      title: '',
      content: '',
      colorId: 'gray',
      isFolded: false,
      isPinned: false,
      order: nextTopOrder
    });
  };

  const handleUpdateMemo = async (id, updateData) => {
    const payload = { ...updateData };
    const keys = Object.keys(updateData);
    const isMetaOnlyToggle = keys.length === 1 && ('isFolded' in updateData ? true : 'isPinned' in updateData);

    if (!isMetaOnlyToggle) {
      payload.updatedAt = serverTimestamp();
    }
    
    await updateDoc(doc(db, 'memos', id), payload);
  };

  const handleDeleteMemo = (id) => {
    setDeleteTarget({ type: 'memo', id });
  };

  const executeDelete = async () => {
    if (!deleteTarget) return;
    const currentTarget = deleteTarget;
    setDeleteTarget(null);

    if (currentTarget.type === 'category') {
      const targetMemos = memos.filter(m => m.categoryId === currentTarget.id);
      for (const memo of targetMemos) {
        await updateDoc(doc(db, 'memos', memo.id), { categoryId: 'Uncategorized' });
      }
      await deleteDoc(doc(db, 'memoCategories', currentTarget.id));
      if (activeCategory === currentTarget.id) setActiveCategory('All');
    } else if (currentTarget.type === 'memo') {
      await deleteDoc(doc(db, 'memos', currentTarget.id));
      if (focusedMemo?.id === currentTarget.id) setFocusedMemo(null);
    }
  };

  // 카테고리 판별 & 검색 필터링
  const knownCatIds = new Set(categories.map(c => c.id));
  const isUncatMemo = (m) => {
    if (!m.categoryId) return true;
    if (m.categoryId === 'Uncategorized') return true;
    return !knownCatIds.has(m.categoryId);
  };

  const uncategorizedCount = memos.filter(isUncatMemo).length;

  const displayedMemos = memos.filter(m => {
    const matchCat =
      activeCategory === 'All'
        ? true
        : activeCategory === 'Uncategorized'
        ? isUncatMemo(m)
        : m.categoryId === activeCategory;
    if (!matchCat) return false;

    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    const titleMatch = (m.title ? m.title : '').toLowerCase().includes(q);
    if (titleMatch) return true;
    return stripMemoHtml(m.content).includes(q);
  });

  const canReorderMemos = searchQuery.trim() === '';
  const draggingMemoObj = draggingMemoId ? memos.find(m => m.id === draggingMemoId) : null;

  const handleMemoDragStart = (e, memoId) => {
    if (!canReorderMemos) {
      e.preventDefault();
      return;
    }
    e.dataTransfer.setData('memoId', memoId);
    e.dataTransfer.effectAllowed = 'move';
    setTimeout(() => setDraggingMemoId(memoId), 0);
  };

  const handleMemoDragOver = (e, targetMemo) => {
    e.preventDefault();
    if (!draggingMemoObj) return;
    if (draggingMemoObj.id === targetMemo.id) return;
    // 핀 고정 메모는 핀 고정끼리, 일반 메모는 일반 메모끼리만 도킹 허용
    if (Boolean(draggingMemoObj.isPinned) !== Boolean(targetMemo.isPinned)) return;
    if (dragOverMemoId !== targetMemo.id) {
      setDragOverMemoId(targetMemo.id);
    }
  };

  const handleMemoDragLeave = (e, targetId) => {
    if (!e.currentTarget.contains(e.relatedTarget) && dragOverMemoId === targetId) {
      setDragOverMemoId(null);
    }
  };

  const handleMemoDragEnd = () => {
    setDraggingMemoId(null);
    setDragOverMemoId(null);
  };

  const handleMemoDrop = async (e, targetMemo) => {
    e.preventDefault();
    const sourceId = draggingMemoId ? draggingMemoId : e.dataTransfer.getData('memoId');
    setDraggingMemoId(null);
    setDragOverMemoId(null);

    if (!canReorderMemos) return;
    if (!sourceId ? true : sourceId === targetMemo.id) return;

    const sourceMemo = memos.find(m => m.id === sourceId);
    if (!sourceMemo) return;
    if (Boolean(sourceMemo.isPinned) !== Boolean(targetMemo.isPinned)) return;

    // 현재 화면에 표시된 같은 핀 그룹 안에서 순서 이동 계산
    const samePinGroup = displayedMemos.filter(m => Boolean(m.isPinned) === Boolean(sourceMemo.isPinned));
    const fromIdx = samePinGroup.findIndex(m => m.id === sourceId);
    const toIdx = samePinGroup.findIndex(m => m.id === targetMemo.id);
    if (fromIdx === -1 ? true : toIdx === -1) return;

    const reorderedGroup = [...samePinGroup];
    const [movedItem] = reorderedGroup.splice(fromIdx, 1);
    reorderedGroup.splice(toIdx, 0, movedItem);

    // 전체 메모 배열에서도 해당 슬롯들의 위치만 정확히 치환하여 다른 카테고리 메모 순서까지 안전하게 보존
    const groupIdSet = new Set(reorderedGroup.map(m => m.id));
    let cursor = 0;
    const nextAllMemos = memos.map(m => {
      if (groupIdSet.has(m.id)) {
        const replacement = reorderedGroup[cursor];
        cursor += 1;
        return replacement;
      }
      return m;
    });

    // 낙관적 UI 즉시 반영 후 Firestore Batch 저장 (updatedAt은 건드리지 않음)
    const optimisticMemos = nextAllMemos.map((m, idx) => ({ ...m, order: (idx + 1) * 1000 }));
    setMemos(optimisticMemos);

    try {
      const batch = writeBatch(db);
      optimisticMemos.forEach((m) => {
        batch.update(doc(db, 'memos', m.id), { order: m.order });
      });
      await batch.commit();
    } catch (err) {
      console.error('메모 순서 저장 실패:', err);
    }
  };

  const userInitial = user?.name ? user.name.charAt(0) : 'U';
  const userDisplayName = user?.name ? user.name : 'User';
  const foundActiveCat = categories.find(c => c.id === activeCategory);
  const activeSectionLabel =
    activeCategory === 'All'
      ? 'All Items'
      : activeCategory === 'Uncategorized'
      ? 'Non Category'
      : (foundActiveCat ? foundActiveCat.name : 'Memos');
  const pinnedCount = displayedMemos.filter(m => m.isPinned).length;
  const liveFocusedMemo = focusedMemo ? (memos.find(m => m.id === focusedMemo.id) ? memos.find(m => m.id === focusedMemo.id) : focusedMemo) : null;

  return (
    <div className="w-screen h-[100dvh] bg-[#f8f9fa] flex flex-col overflow-hidden animate-simple-fade">
      {/* --- 공통 헤더 --- */}
      <header className="h-14 md:h-20 px-4 md:px-8 flex justify-between items-center bg-[url('/header-bg.jpg')] bg-cover bg-[length:100%_100%] shrink-0 relative z-50 shadow-[0_12px_25px_-5px_rgba(0,0,0,0.4)] md:shadow-[0_15px_30px_-5px_rgba(0,0,0,0.5)]">
        <div className="flex items-center space-x-3"></div>
        <div className="hidden md:flex items-center space-x-4">
          <div className="flex items-center space-x-2 bg-white/95 px-3 py-1.5 rounded-full border border-slate-200 shadow-sm cursor-default">
            <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_5px_rgba(16,185,129,0.5)]"></div>
            <Users className="w-4 h-4 text-slate-600" />
            <span className="text-xs font-medium text-slate-700">1명 접속중</span>
          </div>
          <div className="flex items-center space-x-2 bg-white/95 px-3 py-1.5 rounded-full border border-slate-200 shadow-sm cursor-default">
            <div className="w-6 h-6 rounded-full bg-slate-800 flex items-center justify-center text-white text-[10px] font-medium overflow-hidden">
              {user?.profileImage ? <img src={user.profileImage} alt="profile" className="w-full h-full object-cover" /> : userInitial}
            </div>
            <span className="text-xs font-medium text-slate-700">{userDisplayName}</span>
          </div>
          <div className="h-4 w-px bg-slate-200"></div>
          <button onClick={onLogout} className="p-2 bg-white/95 rounded-full text-slate-400 hover:text-red-500 shadow-sm border border-slate-100 transition-colors" title="로그아웃"><LogOut className="w-4 h-4" /></button>
          <button onClick={onQuit} className="p-2 bg-white/95 rounded-full text-slate-400 hover:text-red-500 shadow-sm border border-slate-100 transition-colors" title="종료"><Power className="w-4 h-4" /></button>
        </div>
      </header>

      {/* --- 모바일 전용 헤더 하단 컨트롤 바 --- */}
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
          <button onClick={onQuit} className="p-1.5 bg-white border border-slate-200 rounded-lg text-slate-500 hover:text-red-500 shadow-sm"><Power className="w-3.5 h-3.5" /></button>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden relative bg-[#f0f2f5] bg-cover bg-center bg-no-repeat" style={{ backgroundImage: "url('/project-bg.webp')" }}>
        {sidebarOpen && (
          <div
            onClick={() => setSidebarOpen(false)}
            className="md:hidden fixed inset-0 bg-black/30 backdrop-blur-[1px] z-30 animate-fast-fade"
          />
        )}
        
        {/* --- 좌측 사이드바 (매트 슬레이트 다크 캡슐 + 폰트 움찔거림 방지) --- */}
        <aside className={`fixed md:relative top-[104px] md:top-0 bottom-0 left-0 bg-white/95 md:bg-white/60 backdrop-blur-xl rounded-r-2xl shadow-2xl md:shadow-[-5px_0_30px_rgba(0,0,0,0.02)] transition-all duration-300 ease-in-out flex flex-col justify-between z-40 md:z-10 overflow-hidden whitespace-nowrap ${sidebarOpen ? 'w-64' : 'w-0'}`}>
          <div className="px-4 pb-4 pt-6 md:pt-8 space-y-1 w-64 flex-1 overflow-y-auto no-scrollbar">
            <div className="text-[11px] font-extrabold text-slate-400 tracking-wider mb-3 px-3">MENU</div>
            <button onClick={() => onNavigate('board')} className="w-full flex items-center space-x-3 px-3 py-2.5 rounded-xl text-slate-500 hover:bg-white/70 hover:text-slate-900 transition-colors font-medium antialiased">
              <LayoutDashboard className="w-4 h-4 shrink-0" /><span className="text-sm">Functional Board</span>
            </button>
            <div className="h-px bg-slate-200/60 my-2 mx-3"></div>
            
            <div className="flex items-center justify-between px-3 mb-2.5 mt-5">
              <span className="text-[11px] font-extrabold text-slate-400 tracking-wider">CATEGORIES</span>
              <button
                type="button"
                onClick={handleAddCategory}
                className="p-1 text-slate-400 hover:text-slate-900 hover:bg-white/70 rounded-lg transition-colors"
                title="새 카테고리 추가"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
            
            <button
              onClick={() => { setOpenCatMenuId(null); setActiveCategory('All'); if (window.innerWidth < 768) setSidebarOpen(false); }}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl font-medium antialiased transition-colors duration-200 ${
                activeCategory === 'All' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'
              }`}
            >
              <div className="flex items-center space-x-2.5">
                <StickyNote className={`w-4 h-4 shrink-0 ${activeCategory === 'All' ? 'text-slate-300' : 'text-slate-400'}`} />
                <span className="text-sm">All Items</span>
              </div>
              <span className={`text-[10.5px] px-2 py-0.5 rounded-full font-bold tabular-nums ${
                activeCategory === 'All' ? 'bg-white/15 text-white' : 'bg-slate-900/[0.05] text-slate-500'
              }`}>
                {memos.length}
              </span>
            </button>

            <button
              onClick={() => { setOpenCatMenuId(null); setActiveCategory('Uncategorized'); if (window.innerWidth < 768) setSidebarOpen(false); }}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl font-medium antialiased transition-colors duration-200 ${
                activeCategory === 'Uncategorized' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'
              }`}
            >
              <div className="flex items-center space-x-2.5">
                <Folder className={`w-4 h-4 shrink-0 ${activeCategory === 'Uncategorized' ? 'text-slate-300' : 'text-slate-400'}`} />
                <span className="text-sm">Non Category</span>
              </div>
              <span className={`text-[10.5px] px-2 py-0.5 rounded-full font-bold tabular-nums ${
                activeCategory === 'Uncategorized' ? 'bg-white/15 text-white' : 'bg-slate-900/[0.05] text-slate-500'
              }`}>
                {uncategorizedCount}
              </span>
            </button>
            
            <div className="space-y-1 pt-1">
              {categories.map(cat => {
                const isActive = activeCategory === cat.id;
                const isMenuOpen = openCatMenuId === cat.id;
                const catCount = memos.filter(m => m.categoryId === cat.id).length;

                return (
                  <div key={cat.id} className="relative">
                    <div
                      onClick={() => { setOpenCatMenuId(null); setActiveCategory(cat.id); if (window.innerWidth < 768) setSidebarOpen(false); }}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-xl font-medium antialiased transition-colors duration-200 group cursor-pointer ${
                        isActive ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'
                      }`}
                    >
                      <div className="flex items-center space-x-2.5 min-w-0 flex-1 pr-1.5" title={cat.name}>
                        <Folder className={`w-4 h-4 shrink-0 ${isActive ? 'text-slate-300' : 'text-slate-400'}`} />
                        <span className="text-sm truncate">{cat.name}</span>
                        <span className={`text-[10px] font-bold tabular-nums shrink-0 ${isActive ? 'text-slate-300' : 'text-slate-400'}`}>
                          {catCount}
                        </span>
                      </div>

                      {/* 클릭형 [···] 카테고리 관리 메뉴 (이름 가림 및 오클릭 방지) */}
                      <div className="relative shrink-0">
                        {isMenuOpen && (
                          <div
                            className="fixed inset-0 z-40"
                            onClick={(e) => { e.stopPropagation(); setOpenCatMenuId(null); }}
                          />
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenCatMenuId(isMenuOpen ? null : cat.id);
                          }}
                          className={`p-1 rounded-md transition-all relative z-10 ${
                            isMenuOpen
                              ? (isActive ? 'bg-white/20 text-white opacity-100' : 'bg-slate-200/80 text-slate-900 opacity-100')
                              : (isActive
                                  ? 'text-slate-300 hover:text-white hover:bg-white/15 md:opacity-0 md:group-hover:opacity-100'
                                  : 'text-slate-400 hover:text-slate-900 hover:bg-slate-200/60 md:opacity-0 md:group-hover:opacity-100')
                          }`}
                          title="카테고리 관리"
                        >
                          <MoreHorizontal className="w-3.5 h-3.5" />
                        </button>

                        {isMenuOpen && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="absolute right-0 top-full mt-1 w-36 bg-white/95 backdrop-blur-xl rounded-xl shadow-[0_12px_28px_rgba(15,23,42,0.16)] border border-slate-200/90 py-1 z-50 animate-fast-fade text-slate-700"
                          >
                            <button
                              type="button"
                              onClick={() => handleOpenEditCategory(cat)}
                              className="w-full px-3 py-2 text-xs text-left hover:bg-slate-100/90 flex items-center space-x-2 text-slate-700 font-semibold transition-colors"
                            >
                              <Edit3 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                              <span>이름 수정</span>
                            </button>
                            <div className="h-px bg-slate-100 my-0.5" />
                            <button
                              type="button"
                              onClick={() => handleDeleteCategory(cat.id)}
                              className="w-full px-3 py-2 text-xs text-left hover:bg-red-50 flex items-center space-x-2 text-red-600 font-semibold transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5 text-red-500 shrink-0" />
                              <span>카테고리 삭제</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <button 
              onClick={handleAddCategory} 
              className="w-full flex items-center space-x-2.5 px-3 py-2.5 mt-3 rounded-xl text-slate-400 hover:bg-white/70 hover:text-slate-900 transition-colors font-medium group"
            >
              <Plus className="w-4 h-4 shrink-0 transition-transform duration-200 group-hover:scale-110" />
              <span className="text-sm">Add Category</span>
            </button>
          </div>
          <SidebarFavorites db={db} user={user} onNavigate={onNavigate} sidebarOpen={sidebarOpen} currentModule="memo" />
        </aside>

        {/* --- 사이드바 토글 핸들 (PC 전용) --- */}
        <button 
          onClick={() => setSidebarOpen(!sidebarOpen)} 
          className={`hidden md:flex absolute top-1/2 -translate-y-1/2 z-30 items-center justify-center transition-all duration-300 ease-in-out group outline-none w-3 h-14 rounded-r-lg backdrop-blur-md shadow-[3px_0_10px_-3px_rgba(0,0,0,0.05)] bg-white/30 hover:bg-white/50 hover:shadow-[4px_0_16px_-4px_rgba(0,0,0,0.1)] ${sidebarOpen ? 'left-[256px]' : 'left-0'}`}
        >
          <div className="w-[1.5px] h-5 bg-slate-400/40 rounded-full transition-colors duration-300 group-hover:bg-slate-500/60"></div>
        </button>

        {/* --- 메인 보드 (그리드 레이아웃) --- */}
        <main onScroll={handleMainScroll} className={`flex-1 overflow-y-auto no-scrollbar p-4 md:p-8 transition-all duration-300 ${!sidebarOpen ? 'md:ml-12' : ''}`}>
          {/* 모바일 스크롤 시 상단에 고정되는 초슬림 요약/추가 바 */}
          <div className={`md:hidden sticky top-0 z-[75] grid transition-[grid-template-rows,opacity,margin] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${mobileHeaderCollapsed ? 'grid-rows-[1fr] opacity-100 mb-3' : 'grid-rows-[0fr] opacity-0 mb-0 pointer-events-none'}`}>
            <div className="overflow-hidden">
              <div
                onClick={() => toggleMobileHeader(false)}
                className="flex items-center justify-between bg-white/95 backdrop-blur-xl px-3.5 py-2 rounded-xl border border-white/90 shadow-sm cursor-pointer"
              >
                <div className="flex items-center space-x-2 text-xs">
                  <span className="font-extrabold text-slate-900">{activeSectionLabel}</span>
                  <span className="text-slate-300">|</span>
                  <span className="text-[11px] font-bold text-slate-600 tabular-nums">{displayedMemos.length}개</span>
                </div>
                <button
                  onClick={(e) => { e.stopPropagation(); handleAddMemo(); }}
                  className="bg-slate-900 text-white text-[11px] font-bold px-2.5 py-1 rounded-lg flex items-center shadow-xs"
                >
                  <Plus className="w-3 h-3 mr-1" /> 메모 추가
                </button>
              </div>
            </div>
          </div>

          {/* 상단 타이틀 + 실시간 검색 + 메모 추가 바 */}
          <div className={`grid md:block transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] max-w-7xl mx-auto will-change-[grid-template-rows] ${mobileHeaderCollapsed ? 'grid-rows-[0fr] opacity-0 pointer-events-none md:opacity-100 md:pointer-events-auto' : 'grid-rows-[1fr] opacity-100'}`}>
            <div className="overflow-hidden md:overflow-visible">
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-end gap-3 mb-5 md:mb-7 shrink-0">
                <div>
                  <div className="flex items-center space-x-2.5 mb-1">
                    <span className="text-[10px] font-extrabold bg-slate-900 text-white px-2.5 py-0.5 rounded-full tracking-wider uppercase">QUICK SCRATCHPAD</span>
                    <span className="text-xs font-bold text-slate-500 tabular-nums">
                      {activeSectionLabel} · {displayedMemos.length}개{pinnedCount > 0 ? ` (고정 ${pinnedCount})` : ''}
                    </span>
                  </div>
                  <h1 className="text-xl md:text-2xl font-extrabold text-slate-900 tracking-tight mb-0.5">Memos</h1>
                  <p className="text-xs md:text-sm text-slate-500 font-medium">검증 계정, 테스트 URL, 임시 스니펫을 빠르게 기록하고 고정하세요.</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="relative flex-1 sm:flex-none flex items-center">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="메모 제목, 내용 검색..."
                      className="w-full sm:w-56 md:w-64 pl-8 pr-7 py-2 bg-white/85 backdrop-blur-md border border-slate-200/90 rounded-xl text-xs font-medium text-slate-800 placeholder:text-slate-400 outline-none focus:bg-white focus:border-slate-400 shadow-2xs transition-colors"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="absolute right-2 p-0.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-full transition-colors"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  <button onClick={handleAddMemo} className="bg-slate-900 text-white text-xs md:text-sm font-semibold px-3.5 md:px-4 py-2 rounded-xl hover:bg-slate-800 transition-colors shadow-sm hover-breath flex items-center shrink-0 whitespace-nowrap">
                    <Plus className="w-4 h-4 mr-1" /> Add Memo
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* 메모 그리드 레이아웃 */}
          {displayedMemos.length === 0 ? (
            <div className="max-w-7xl mx-auto bg-white/70 backdrop-blur-xl border border-white/90 rounded-2xl py-16 px-6 text-center shadow-[0_8px_24px_rgba(15,23,42,0.03)]">
              <StickyNote className="w-9 h-9 text-slate-300 mx-auto mb-3" strokeWidth={1.5} />
              <p className="text-sm font-bold text-slate-600 mb-1">
                {searchQuery ? '검색 조건과 일치하는 메모가 없습니다.' : '작성된 메모가 없습니다.'}
              </p>
              <p className="text-xs text-slate-400 font-medium">우측 상단의 Add Memo 버튼을 눌러 첫 메모를 남겨보세요.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 md:gap-5 max-w-7xl mx-auto items-start pb-[24vh]">
              {displayedMemos.map(memo => {
                const isSamePinGroup = draggingMemoObj ? Boolean(draggingMemoObj.isPinned) === Boolean(memo.isPinned) : false;
                return (
                  <MemoCard 
                    key={memo.id} 
                    memo={memo} 
                    canReorder={canReorderMemos}
                    isBeingDragged={draggingMemoId === memo.id}
                    isDockTarget={dragOverMemoId === memo.id && draggingMemoId !== memo.id && isSamePinGroup}
                    isDimmed={Boolean(draggingMemoId) && draggingMemoId !== memo.id && !isSamePinGroup}
                    onDragStart={(e) => handleMemoDragStart(e, memo.id)}
                    onDragOver={(e) => handleMemoDragOver(e, memo)}
                    onDragLeave={(e) => handleMemoDragLeave(e, memo.id)}
                    onDrop={(e) => handleMemoDrop(e, memo)}
                    onDragEnd={handleMemoDragEnd}
                    onUpdate={(data) => handleUpdateMemo(memo.id, data)}
                    onDelete={() => handleDeleteMemo(memo.id)}
                    onFocus={() => setFocusedMemo(memo)}
                  />
                );
              })}
            </div>
          )}
        </main>
      </div>

      {/* 카테고리 생성 & 이름 수정 통합 모달 */}
      {showCategoryModal && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 sm:p-8 animate-fast-fade">
          <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => setShowCategoryModal(false)}></div>
          
          <div className="relative w-full max-w-[380px] bg-white/95 backdrop-blur-2xl rounded-3xl shadow-[0_28px_60px_rgba(15,23,42,0.25)] p-7 border border-white/90 animate-scale-up text-center">
            <div className="w-13 h-13 mx-auto bg-slate-900 text-white rounded-2xl flex items-center justify-center mb-4 shadow-sm">
              <Folder className="w-6 h-6" />
            </div>
            
            <h3 className="text-lg font-extrabold text-slate-900 tracking-tight mb-1">
              {editingCategoryId ? '카테고리 이름 수정' : '새 카테고리 추가'}
            </h3>
            <p className="text-xs text-slate-500 mb-6 font-medium">
              {editingCategoryId ? '변경할 카테고리 이름을 입력해 주세요.' : '메모를 깔끔하게 분류할 새 폴더를 생성합니다.'}
            </p>
            
            <form onSubmit={submitCategory}>
              <input 
                type="text" 
                autoFocus
                value={newCategoryName} 
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="카테고리 이름 입력..."
                className="w-full bg-slate-50/90 border border-slate-200/90 text-sm font-semibold text-slate-800 rounded-xl px-4 py-3 outline-none focus:border-slate-400 focus:bg-white transition-colors mb-5 shadow-inner placeholder:text-slate-400"
              />
              <div className="flex space-x-2.5">
                <button type="button" onClick={() => setShowCategoryModal(false)} className="flex-1 bg-slate-100 text-slate-600 text-xs font-bold py-3 rounded-xl hover:bg-slate-200/70 transition-colors border border-slate-200/80">취소</button>
                <button type="submit" disabled={!newCategoryName.trim()} className="flex-1 bg-slate-900 disabled:opacity-40 text-white text-xs font-bold py-3 rounded-xl hover:bg-slate-800 transition-colors shadow-md">
                  {editingCategoryId ? '저장하기' : '추가하기'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      
      {/* --- 포커스 모드 (더블클릭 또는 확장 아이콘 클릭 시 팝업) --- */}
      {liveFocusedMemo && (
        <FocusMemoModal 
          memo={liveFocusedMemo} 
          onUpdate={(data) => handleUpdateMemo(liveFocusedMemo.id, data)} 
          onClose={() => setFocusedMemo(null)}
          onDelete={() => handleDeleteMemo(liveFocusedMemo.id)}
          categories={categories}
        />
      )}

      {/* 삭제 확인 모달 */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 sm:p-8 animate-fast-fade">
          <div 
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" 
            onClick={() => setDeleteTarget(null)}
          ></div>
          
          <div className="relative w-full max-w-[370px] bg-white/95 backdrop-blur-2xl rounded-3xl shadow-[0_28px_60px_rgba(15,23,42,0.25)] p-7 border border-white/90 animate-scale-up text-center">
            <div className="w-14 h-14 mx-auto bg-red-50 border border-red-100 rounded-full flex items-center justify-center mb-4">
              <Trash2 className="w-6 h-6 text-red-500" />
            </div>
            
            <h3 className="text-lg font-extrabold text-slate-900 tracking-tight mb-1.5">
              {deleteTarget.type === 'category' ? '카테고리 삭제' : '메모 삭제'}
            </h3>
            <p className="text-xs text-slate-500 mb-6 leading-relaxed font-medium whitespace-pre-line">
              {deleteTarget.type === 'category' 
                ? '이 카테고리를 삭제하시겠습니까?\n내부 메모는 "Non Category"로 안전하게 이동됩니다.' 
                : '이 메모를 정말 삭제하시겠습니까?\n삭제된 메모는 복구할 수 없습니다.'}
            </p>
            
            <div className="flex space-x-2.5">
              <button 
                onClick={() => setDeleteTarget(null)} 
                className="flex-1 bg-slate-100 text-slate-600 text-xs font-bold py-3 rounded-xl hover:bg-slate-200/70 transition-colors border border-slate-200/80"
              >
                취소
              </button>
              <button 
                onClick={executeDelete} 
                className="flex-1 bg-red-500 text-white text-xs font-bold py-3 rounded-xl hover:bg-red-600 transition-colors shadow-md"
              >
                삭제하기
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// --- 서브 컴포넌트: 개별 메모 카드 (그리드 내 표시) ---
const MemoCard = ({
  memo,
  canReorder = true,
  isBeingDragged = false,
  isDockTarget = false,
  isDimmed = false,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
  onUpdate,
  onDelete,
  onFocus
}) => {
  const foundTheme = MEMO_COLORS.find(c => c.id === memo.colorId);
  const theme = foundTheme ? foundTheme : MEMO_COLORS[0];
  const [isGripArmed, setIsGripArmed] = useState(false);
  
  const cardRef = useRef(null);
  const contentRef = useRef(null);
  const titleTimerRef = useRef(null);

  const [localTitle, setLocalTitle] = useState(memo.title ? memo.title : '');
  const [isTitleFocused, setIsTitleFocused] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [isContentFocused, setIsContentFocused] = useState(false);

  // 외부(포커스 모달 등)에서 제목 변경 시 동기화
  useEffect(() => {
    if (!isTitleFocused) {
      setLocalTitle(memo.title ? memo.title : '');
    }
  }, [memo.title, isTitleFocused]);

  // 외부(포커스 모달 등)에서 본문 변경 시 비편집 중이면 즉시 DOM 갱신
  useEffect(() => {
    if (!isContentFocused && contentRef.current) {
      const nextHtml = memo.content ? memo.content : '';
      if (contentRef.current.innerHTML !== nextHtml) {
        contentRef.current.innerHTML = nextHtml;
      }
    }
  }, [memo.content, isContentFocused]);

  useEffect(() => {
    return () => {
      if (titleTimerRef.current) clearTimeout(titleTimerRef.current);
    };
  }, []);

  const handleTitleChange = (val) => {
    setLocalTitle(val);
    if (titleTimerRef.current) clearTimeout(titleTimerRef.current);
    titleTimerRef.current = setTimeout(() => {
      onUpdate({ title: val });
    }, 450);
  };

  const handleTitleBlur = () => {
    setIsTitleFocused(false);
    if (titleTimerRef.current) {
      clearTimeout(titleTimerRef.current);
      titleTimerRef.current = null;
    }
    const origTitle = memo.title ? memo.title : '';
    if (localTitle !== origTitle) {
      onUpdate({ title: localTitle });
    }
  };

  const handleCopy = (e) => {
    e.stopPropagation();
    const textToCopy = contentRef.current?.innerText ? contentRef.current.innerText : '';
    navigator.clipboard.writeText(textToCopy).then(() => {
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    });
  };

  const clickTimeout = useRef(null);
  const pressTimer = useRef(null);
  const isLongPressActive = useRef(false); 
  const [showDelete, setShowDelete] = useState(false);

  useEffect(() => {
    if (!showDelete) return;
    const handleClickOutside = (e) => {
      if (cardRef.current && !cardRef.current.contains(e.target)) {
        setShowDelete(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showDelete]);

  const handlePressStart = () => {
    if (!memo.isFolded) return;
    isLongPressActive.current = false;
    pressTimer.current = setTimeout(() => {
      isLongPressActive.current = true;
      setShowDelete(true);
    }, 500); 
  };

  const handlePressEnd = () => {
    if (pressTimer.current) clearTimeout(pressTimer.current);
  };

  const handleTitleClick = (e) => {
    if (isLongPressActive.current) {
      isLongPressActive.current = false;
      return; 
    }
    if (showDelete) {
      setShowDelete(false);
      return;
    }
    const target = e.currentTarget.closest('.group');
    if (clickTimeout.current) clearTimeout(clickTimeout.current);
    
    clickTimeout.current = setTimeout(() => {
      onUpdate({ isFolded: !memo.isFolded });
      target?.focus();
    }, 200); 
  };

  const handleTitleDoubleClick = (e) => {
    e.stopPropagation();
    if (showDelete) return;
    if (clickTimeout.current) {
      clearTimeout(clickTimeout.current);
      clickTimeout.current = null;
    }
    onFocus();
  };

  const displayMeasureTitle = localTitle ? localTitle : '제목 없음';
  const safeContentHtml = memo.content ? memo.content : '';

  return (
    <div 
      ref={cardRef} 
      tabIndex={-1}
      className={`relative w-full group outline-none focus:outline-none ${
        showDelete ? 'z-[90]' : memo.isFolded ? 'z-10' : 'z-[60] focus-within:z-[80]'
      }`}
    >
  return (
    <div 
      ref={cardRef} 
      tabIndex={-1}
      draggable={canReorder && isGripArmed}
      onDragStart={(e) => {
        if (!isGripArmed) {
          e.preventDefault();
          return;
        }
        if (onDragStart) onDragStart(e);
      }}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onDragEnd={(e) => {
        setIsGripArmed(false);
        if (onDragEnd) onDragEnd(e);
      }}
      className={`relative w-full group outline-none focus:outline-none transition-all duration-200 ${
        showDelete ? 'z-[90]' : (memo.isFolded ? 'z-10' : (isBeingDragged ? 'z-10' : 'z-[60] focus-within:z-[80]'))
      } ${isDimmed ? 'opacity-45 scale-[0.99]' : ''}`}
    >
      {/* 롱프레스 삭제 배지 */}
      {showDelete && !isBeingDragged && (
        <div className="absolute -top-2.5 -right-2.5 z-[100] animate-fast-fade">
          <button 
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
              setShowDelete(false);
            }}
            className="p-2 bg-red-500 text-white rounded-full shadow-[0_8px_20px_rgba(239,68,68,0.45)] hover:bg-red-600 hover:scale-105 transition-all"
            title="메모 삭제"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* --- 상단 제목 헤더 캡 --- */}
      <div 
        onClick={handleTitleClick}
        onDoubleClick={handleTitleDoubleClick}
        onMouseDown={handlePressStart}
        onMouseUp={handlePressEnd}
        onMouseLeave={handlePressEnd}
        onTouchStart={handlePressStart}
        onTouchEnd={handlePressEnd}
        className={`relative z-10 px-3.5 py-3.5 md:px-4 md:py-4 backdrop-blur-xl border transition-all duration-200 select-none flex items-center justify-between gap-2 cursor-pointer overflow-hidden ${
          isBeingDragged
            ? 'rounded-2xl bg-slate-900/[0.055] border-slate-300/90 shadow-[inset_0_3px_8px_rgba(15,23,42,0.12),inset_0_1px_2px_rgba(15,23,42,0.08)] scale-[0.985]'
            : isDockTarget
            ? `rounded-2xl ${theme.bg} border-slate-900 ring-2 ring-slate-900/15 shadow-[0_14px_32px_rgba(15,23,42,0.14)] -translate-y-0.5 scale-[1.01]`
            : `${theme.bg} ${theme.border} ${
                memo.isFolded
                  ? 'rounded-2xl shadow-[0_4px_14px_rgba(15,23,42,0.04)] hover:shadow-[0_10px_24px_rgba(15,23,42,0.08)] hover:border-slate-300/90'
                  : 'rounded-t-2xl border-b-slate-200/70 shadow-xs'
              }`
        }`}
      >
        {/* 타겟 도킹 상단 라이트 빔 */}
        {isDockTarget && (
          <div className="pointer-events-none absolute inset-x-6 top-0 h-[2.5px] rounded-full bg-gradient-to-r from-transparent via-slate-900 to-transparent" />
        )}

        {/* 드래그 중 원래 자리에 나타나는 CNC 알루미늄 오목 빈 슬롯 */}
        {isBeingDragged && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center select-none">
            <span className="absolute top-1.5 left-2 w-2 h-2 border-t-[1.5px] border-l-[1.5px] border-slate-400/60 rounded-tl-[2px]" />
            <span className="absolute top-1.5 right-2 w-2 h-2 border-t-[1.5px] border-r-[1.5px] border-slate-400/60 rounded-tr-[2px]" />
            <span className="absolute bottom-1.5 left-2 w-2 h-2 border-b-[1.5px] border-l-[1.5px] border-slate-400/60 rounded-bl-[2px]" />
            <span className="absolute bottom-1.5 right-2 w-2 h-2 border-b-[1.5px] border-r-[1.5px] border-slate-400/60 rounded-br-[2px]" />
            <span className="px-2 py-0.5 rounded bg-slate-900/[0.04] border border-slate-400/30 text-[9.5px] font-extrabold font-mono tracking-[0.18em] text-slate-400 uppercase">
              UNDOCKED
            </span>
          </div>
        )}

        {/* 좌측 전용 드래그 그립(⋮⋮) + 컬러 LED 도트 + 제목 입력 */}
        <div className={`flex items-center gap-2 flex-1 min-w-0 ${isBeingDragged ? 'invisible' : ''}`}>
          {canReorder && (
            <div
              onMouseEnter={() => setIsGripArmed(true)}
              onMouseLeave={() => { if (!isBeingDragged) setIsGripArmed(false); }}
              onMouseDown={(e) => { e.stopPropagation(); setIsGripArmed(true); }}
              onClick={(e) => e.stopPropagation()}
              onDoubleClick={(e) => e.stopPropagation()}
              className="hidden sm:flex items-center justify-center -ml-1 p-1 rounded-md text-slate-400/70 hover:text-slate-700 hover:bg-black/5 cursor-grab active:cursor-grabbing transition-colors shrink-0"
              title="드래그하여 순서 변경"
            >
              <GripVertical className="w-3.5 h-3.5" />
            </div>
          )}

          <span className={`w-2 h-2 rounded-full shrink-0 ${theme.dot}`} />
          <div 
            className="flex-1 min-w-0 block overflow-hidden"
            style={{
              WebkitMaskImage: 'linear-gradient(to right, rgba(0,0,0,1) 0%, rgba(0,0,0,1) calc(100% - 18px), rgba(0,0,0,0) 100%)',
              maskImage: 'linear-gradient(to right, rgba(0,0,0,1) 0%, rgba(0,0,0,1) calc(100% - 18px), rgba(0,0,0,0) 100%)',
              WebkitMaskSize: '100% 100%',
              WebkitMaskRepeat: 'no-repeat',
              maskRepeat: 'no-repeat'
            }}
          >
            <div className="inline-grid max-w-full align-middle overflow-x-auto outline-none focus:outline-none [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
              <span className="invisible whitespace-pre col-start-1 row-start-1 font-extrabold text-[13.5px] pointer-events-none">
                {displayMeasureTitle}
              </span>
              <input 
                type="text" 
                size={1} 
                value={localTitle} 
                onFocus={() => setIsTitleFocused(true)}
                onBlur={handleTitleBlur}
                onChange={(e) => handleTitleChange(e.target.value)}
                placeholder="제목 없음"
                readOnly={memo.isFolded} 
                className={`col-start-1 row-start-1 w-full min-w-0 bg-transparent outline-none focus:outline-none focus:ring-0 font-extrabold text-[13.5px] tracking-tight placeholder:text-slate-400 ${theme.text} ${memo.isFolded ? 'pointer-events-none' : ''}`}
                onClick={(e) => e.stopPropagation()} 
              />
            </div>
          </div>
        </div>

        {/* 우측 컨트롤: 핀 고정 + 포커스 모달 열기 + 접기 상태 화살표 */}
        <div className={`flex items-center gap-0.5 shrink-0 ${isBeingDragged ? 'invisible' : ''}`} onDoubleClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onUpdate({ isPinned: !memo.isPinned }); }}
            className={`p-1.5 rounded-lg transition-all ${
              memo.isPinned
                ? 'text-slate-900 bg-slate-900/[0.08] opacity-100'
                : 'text-slate-400 hover:text-slate-800 hover:bg-black/5 md:opacity-0 md:group-hover:opacity-100'
            }`}
            title={memo.isPinned ? '고정 해제' : '상단 고정'}
          >
            <Pin className={`w-3.5 h-3.5 ${memo.isPinned ? 'fill-slate-900' : ''}`} />
          </button>

          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onFocus(); }}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-black/5 md:opacity-0 md:group-hover:opacity-100 active:scale-95 transition-all"
            title="포커스 편집기 열기"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>

          <ChevronDown className={`w-3.5 h-3.5 text-slate-400 ml-0.5 transition-transform duration-200 ${memo.isFolded ? '' : 'rotate-180'}`} />
        </div>
      </div>

      {/* --- 하단 플로팅 내용 영역 (드래그 중일 때는 깔끔하게 접어서 레이아웃 간섭 차단) --- */}
      <div 
        className={`relative sm:absolute sm:top-full left-0 w-full rounded-b-2xl bg-white/95 backdrop-blur-2xl border border-t-0 ${theme.border} overflow-hidden transition-all duration-300 ease-out origin-top ${
          (memo.isFolded ? true : isBeingDragged)
            ? 'opacity-0 -translate-y-2 pointer-events-none invisible max-h-0 shadow-none border-transparent' 
            : 'opacity-100 translate-y-0 visible max-h-[35vh] shadow-md sm:shadow-[0_22px_45px_-12px_rgba(15,23,42,0.18)]'
        }`}
      >
        <div className="relative group/content max-h-[35vh] overflow-y-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] text-slate-700">
          {!isContentFocused && (
            <button
              onClick={handleCopy}
              className={`absolute top-2.5 right-2.5 px-2 py-1 rounded-lg backdrop-blur-sm border text-[10.5px] font-bold flex items-center gap-1 opacity-95 md:opacity-0 md:group-hover/content:opacity-100 transition-all duration-200 z-20 shadow-2xs ${
                isCopied
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-slate-100/90 hover:bg-slate-900 text-slate-600 hover:text-white border-slate-200/80 hover:border-slate-900'
              }`}
              title="순수 텍스트 복사"
            >
              {isCopied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
              <span>{isCopied ? '복사됨' : '복사'}</span>
            </button>
          )}

          <div 
            ref={contentRef} 
            contentEditable={!memo.isFolded} 
            suppressContentEditableWarning={true}
            spellCheck={false} 
            onFocus={() => setIsContentFocused(true)} 
            onBlur={(e) => {
              setIsContentFocused(false); 
              const linkedContent = applyAutoLink(e.currentTarget.innerHTML);
              onUpdate({ content: linkedContent });
            }}
            onClick={(e) => {
              if (e.target.tagName === 'A') {
                e.preventDefault();
                window.open(e.target.href, '_blank');
              }
            }}
            dangerouslySetInnerHTML={{ __html: safeContentHtml }}
            data-placeholder="내용이 없습니다. 클릭하여 메모를 작성하세요."
            className="w-full min-h-[105px] p-4 md:p-4.5 pt-3 outline-none focus:outline-none focus:ring-0 text-xs leading-relaxed break-words whitespace-pre-wrap cursor-text empty:before:content-[attr(data-placeholder)] empty:before:text-slate-400 empty:before:pointer-events-none"
          />
        </div>
      </div>
    </div>
  );
};

// --- 서브 컴포넌트: 포커스 모드 모달 (커스텀 에디터 포함) ---
const FocusMemoModal = ({ memo, onUpdate, onClose, onDelete, categories = [] }) => {
  const contentRef = useRef(null);
  
  const [localTitle, setLocalTitle] = useState(memo.title ? memo.title : '');
  const [localColorId, setLocalColorId] = useState(memo.colorId ? memo.colorId : 'gray');
  const [localCategoryId, setLocalCategoryId] = useState(memo.categoryId ? memo.categoryId : 'Uncategorized');
  const [localPinned, setLocalPinned] = useState(Boolean(memo.isPinned));
  const [showCategoryDropdown, setShowCategoryDropdown] = useState(false);

  const foundModalTheme = MEMO_COLORS.find(c => c.id === localColorId);
  const activeModalTheme = foundModalTheme ? foundModalTheme : MEMO_COLORS[0];

  const foundCat = categories.find(c => c.id === localCategoryId);
  const currentCategoryName = localCategoryId === 'Uncategorized' 
    ? 'Non Category' 
    : (foundCat ? foundCat.name : 'Non Category');

  const handleCloseAndSave = () => {
    const rawContent = contentRef.current ? contentRef.current.innerHTML : memo.content;
    const finalContent = applyAutoLink(rawContent);
    
    onUpdate({
      title: localTitle,
      colorId: localColorId,
      content: finalContent,
      categoryId: localCategoryId,
      isPinned: localPinned
    });
    onClose();
  };

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') handleCloseAndSave();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const execCmd = (cmd, arg = null) => {
    document.execCommand(cmd, false, arg);
    contentRef.current?.focus();
  };

  const initialHtml = memo.content ? memo.content : '';

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-8 animate-fast-fade">
      <div className="absolute inset-0 bg-slate-900/35 backdrop-blur-[2px]" onClick={handleCloseAndSave}></div>
      
      <div 
        onClick={() => setShowCategoryDropdown(false)}
        className="relative w-full max-w-2xl h-[82dvh] sm:h-[72vh] flex flex-col rounded-2xl shadow-[0_28px_65px_-15px_rgba(15,23,42,0.3)] border border-white/90 bg-white animate-scale-up overflow-hidden"
      >
        {/* 상단 제목 헤더 (+ 상단 고정 토글 & 완료 버튼) */}
        <div className={`px-5 sm:px-7 py-3.5 sm:py-4 shrink-0 transition-colors duration-300 flex items-center justify-between gap-2.5 ${activeModalTheme.modalHeader}`}>
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${activeModalTheme.dot}`} />
            <input 
              type="text" 
              value={localTitle} 
              onChange={(e) => setLocalTitle(e.target.value)} 
              placeholder="제목을 입력하세요..."
              className={`flex-1 min-w-0 bg-transparent outline-none font-extrabold text-base tracking-tight placeholder:text-slate-400 ${activeModalTheme.modalText}`}
            />
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setLocalPinned(!localPinned)}
              className={`p-1.5 rounded-lg border transition-colors ${
                localPinned
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white/75 text-slate-500 hover:text-slate-900 border-slate-200/80'
              }`}
              title={localPinned ? '고정 해제' : '상단 고정'}
            >
              <Pin className={`w-3.5 h-3.5 ${localPinned ? 'fill-white' : ''}`} />
            </button>

            <button
              type="button"
              onClick={handleCloseAndSave}
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-xs flex items-center shrink-0 transition-colors"
            >
              <Check className="w-3.5 h-3.5 mr-1 text-emerald-400" /> 저장 · 닫기
            </button>
          </div>
        </div>

        {/* 본문 에디터 영역 */}
        <div className="px-5 sm:px-8 py-5 sm:py-6 overflow-y-auto flex-1 no-scrollbar [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden bg-[#f8fafc] pb-24 transition-colors duration-300">
          <div 
            ref={contentRef}
            contentEditable
            suppressContentEditableWarning
            spellCheck={false}
            onClick={(e) => {
              if (e.target.tagName === 'A') {
                e.preventDefault();
                window.open(e.target.href, '_blank');
              }
            }}
            data-placeholder="내용이 없습니다. 클릭하여 메모를 작성하세요 (URL 입력 시 저장할 때 자동 링크 변환)."
            className="outline-none text-sm leading-relaxed min-h-[240px] sm:min-h-[300px] cursor-text empty:before:content-[attr(data-placeholder)] empty:before:text-slate-400 empty:before:pointer-events-none text-slate-800 break-words whitespace-pre-wrap"
            dangerouslySetInnerHTML={{ __html: initialHtml }}
          />
        </div>

        {/* 하단 플로팅 서식 툴바 & 카테고리 선택기 */}
        <div className="sm:contents absolute bottom-3 left-3 right-3 flex items-center justify-between gap-1.5 z-30">
          <div className="sm:absolute sm:bottom-6 sm:left-1/2 sm:-translate-x-1/2 flex items-center space-x-0.5 sm:space-x-1 bg-white/95 backdrop-blur-xl px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-full shadow-[0_12px_28px_rgba(15,23,42,0.12)] border border-slate-200/90 overflow-x-auto no-scrollbar">
            <button type="button" onMouseDown={(e) => { e.preventDefault(); execCmd('bold'); }} className="p-1.5 rounded-full hover:bg-slate-100 text-slate-700 transition-colors shrink-0" title="굵게"><Bold className="w-3.5 h-3.5" /></button>
            <button type="button" onMouseDown={(e) => { e.preventDefault(); execCmd('italic'); }} className="p-1.5 rounded-full hover:bg-slate-100 text-slate-700 transition-colors shrink-0" title="기울임"><Italic className="w-3.5 h-3.5" /></button>
            <button type="button" onMouseDown={(e) => { e.preventDefault(); execCmd('underline'); }} className="p-1.5 rounded-full hover:bg-slate-100 text-slate-700 transition-colors shrink-0" title="밑줄"><Underline className="w-3.5 h-3.5" /></button>
            
            <div className="w-px h-4 bg-slate-200 mx-1 sm:mx-1.5 shrink-0"></div>
            
            <div className="flex items-center space-x-1.5 px-0.5 sm:px-1 shrink-0">
              <Palette className="hidden sm:block w-3.5 h-3.5 text-slate-400 mr-0.5" />
              {MEMO_COLORS.map(c => (
                <button 
                  type="button"
                  key={c.id} 
                  onClick={() => setLocalColorId(c.id)} 
                  className={`rounded-full ${c.swatch} ${localColorId === c.id ? 'ring-2 ring-offset-2 ring-slate-900 scale-110' : 'opacity-75 hover:opacity-100 hover:scale-110'} transition-all shrink-0`}
                  style={{ width: '15px', height: '15px' }}
                />
              ))}
            </div>

            <div className="w-px h-4 bg-slate-200 mx-1 sm:mx-1.5 shrink-0"></div>
            
            <button 
              type="button"
              onClick={() => { onDelete(); onClose(); }} 
              className="p-1.5 rounded-full text-slate-400 hover:bg-red-50 hover:text-red-500 transition-colors shrink-0" 
              title="삭제"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* 우측 하단 카테고리 변경 드롭다운 */}
          <div className="relative sm:absolute sm:bottom-6 sm:right-7 flex flex-col items-end shrink-0">
            {showCategoryDropdown && (
              <div className="absolute bottom-full right-0 mb-2 w-44 bg-white/95 backdrop-blur-2xl border border-slate-200/90 rounded-2xl shadow-[0_14px_32px_rgba(15,23,42,0.14)] overflow-hidden animate-fast-fade z-50">
                <div className="max-h-44 overflow-y-auto no-scrollbar [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden py-1.5">
                  <button 
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setLocalCategoryId('Uncategorized'); setShowCategoryDropdown(false); }}
                    className={`w-full text-left px-3.5 py-2 text-xs transition-colors ${localCategoryId === 'Uncategorized' ? 'bg-slate-900/[0.06] text-slate-900 font-bold' : 'text-slate-600 hover:bg-slate-100/80 font-medium'}`}
                  >
                    Non Category
                  </button>
                  {categories.map(cat => (
                    <button 
                      type="button"
                      key={cat.id}
                      onClick={(e) => { e.stopPropagation(); setLocalCategoryId(cat.id); setShowCategoryDropdown(false); }}
                      className={`w-full text-left px-3.5 py-2 text-xs truncate transition-colors ${localCategoryId === cat.id ? 'bg-slate-900/[0.06] text-slate-900 font-bold' : 'text-slate-600 hover:bg-slate-100/80 font-medium'}`}
                    >
                      {cat.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <button 
              type="button"
              onClick={(e) => { e.stopPropagation(); setShowCategoryDropdown(!showCategoryDropdown); }}
              className={`flex items-center space-x-1.5 px-3 py-2 rounded-full bg-white/95 backdrop-blur-xl border shadow-[0_8px_20px_rgba(15,23,42,0.08)] transition-colors ${
                showCategoryDropdown ? 'border-slate-400 text-slate-900' : 'border-slate-200/90 text-slate-600 hover:text-slate-900 hover:bg-white'
              }`}
            >
              <Folder className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span className="text-[11px] sm:text-xs font-bold truncate max-w-[70px] sm:max-w-[95px]">{currentCategoryName}</span>
              <ChevronDown className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-200 ${showCategoryDropdown ? 'rotate-180' : ''}`} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};