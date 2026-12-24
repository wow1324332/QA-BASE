import React, { useState, useEffect, useRef } from 'react';
import { 
  Folder, FileText, Plus, Search, ChevronRight, LayoutDashboard, 
  LogOut, Power, Bold, Italic, Underline, Trash2, Edit3, X, ChevronDown, Save, Users, Menu, ChevronLeft, Type, Palette, Minus, AlertCircle, ImagePlus, Share2, PanelLeft, Download, Check, Calendar, User, MoreHorizontal
} from 'lucide-react';
import { collection, onSnapshot, doc, updateDoc, addDoc, deleteDoc, query, where, serverTimestamp, getDoc } from "firebase/firestore";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { db, storage } from '../firebaseConfig'; // 🔥 경로 확인
import { SidebarFavorites } from './SidebarFavorites';

const extractPostPreview = (html = '') => {
  if (!html) return { snippet: '', imgCount: 0 };
  const imgMatches = html.match(/<img\b[^>]*>/gi);
  const imgCount = imgMatches ? imgMatches.length : 0;
  const plain = html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/p>/gi, ' ')
    .replace(/<\/div>/gi, ' ')
    .replace(/<\/h[1-6]>/gi, ' ')
    .replace(/<\/li>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
  return { snippet: plain.slice(0, 115), imgCount };
};

const formatPdfDate = (ts) => {
  if (!ts) return '';
  try {
    const d = ts?.toDate ? ts.toDate() : ts?.seconds ? new Date(ts.seconds * 1000) : new Date(ts);
    if (isNaN(d.getTime())) return '';
    return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
  } catch {
    return '';
  }
};

const escapePdfHtml = (str = '') =>
  String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const exportPostsToPdf = ({ postsToExport = [], boardName = 'QA Board', sectionLabel = '', mediumCats = [], onReady }) => {
  if (!postsToExport.length) {
    if (onReady) onReady();
    return;
  }

  const isBulk = postsToExport.length > 1;
  const todayStr = formatPdfDate(new Date()) || new Date().toISOString().slice(0, 10);
  const rawTitle = isBulk
    ? `[${boardName}]_${sectionLabel || '전체문서'}_${postsToExport.length}건_${todayStr}`
    : `[${boardName}]_${postsToExport[0].title || '문서'}`;
  const safeFileTitle = rawTitle.replace(/[\\/:*?"<>|]+/g, '_').replace(/\s+/g, '_');

  const getFolderName = (mediumId) => {
    if (!mediumId || mediumId === 'Uncategorized') return '미분류';
    return mediumCats.find((c) => c.id === mediumId)?.name || '미분류';
  };

  const safeSection = sectionLabel ? sectionLabel : '전체 게시글';
  const coverHtml = isBulk
    ? `<section class="pdf-cover">
        <div class="cover-badge">QA BASE KNOWLEDGE ARCHIVE</div>
        <h1 class="cover-title">${escapePdfHtml(boardName)}</h1>
        <p class="cover-sub">${escapePdfHtml(safeSection)} · 총 ${postsToExport.length}개 문서</p>
        <div class="cover-meta">추출일: ${escapePdfHtml(todayStr)}</div>
        <div class="toc-box">
          <div class="toc-head">수록 문서 목차 (CONTENTS)</div>
          <ol class="toc-list">
            ${postsToExport.map((p, idx) => {
              const itemTitle = p.title ? p.title : '제목 없음';
              return `<li><span class="toc-num">${String(idx + 1).padStart(2, '0')}</span><span class="toc-cat">[${escapePdfHtml(getFolderName(p.mediumId))}]</span><span class="toc-name">${escapePdfHtml(itemTitle)}</span></li>`;
            }).join('')}
          </ol>
        </div>
      </section>`
    : '';

  const articlesHtml = postsToExport
    .map((p, idx) => {
      const folderName = getFolderName(p.mediumId);
      const rawStamp = p.updatedAt ? p.updatedAt : p.createdAt;
      const dateTxt = formatPdfDate(rawStamp);
      const postTitle = p.title ? p.title : '제목 없음';
      const postAuthor = p.authorName ? p.authorName : 'QA';
      const needBreak = isBulk ? true : idx > 0;
      return `<article class="pdf-article ${needBreak ? 'page-break' : ''}">
        <header class="art-header">
          <div class="art-top"><span class="art-folder">${escapePdfHtml(boardName)} / ${escapePdfHtml(folderName)}</span>${isBulk ? `<span class="art-seq">${idx + 1} / ${postsToExport.length}</span>` : ''}</div>
          <h1 class="art-title">${escapePdfHtml(postTitle)}</h1>
          <div class="art-meta">작성자: ${escapePdfHtml(postAuthor)}${dateTxt ? ` · 업데이트: ${escapePdfHtml(dateTxt)}` : ''}</div>
        </header>
        <div class="art-body">${p.content && p.content.trim() ? p.content : '<p style="color:#94a3b8;">(작성된 본문 내용이 없습니다.)</p>'}</div>
      </article>`;
    })
    .join('');

  const html = `<!DOCTYPE html><html lang="ko"><head><meta charset="UTF-8"/><title>${escapePdfHtml(safeFileTitle)}</title>
  <style>
    @page { size: A4; margin: 0mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    html, body { margin: 0; padding: 0; width: 100%; font-family: 'Pretendard', -apple-system, BlinkMacSystemFont, 'Malgun Gothic', sans-serif; color: #0f172a; font-size: 13.5px; line-height: 1.75; word-break: break-word; }
    .print-frame { width: 100%; border-collapse: collapse; border: 0; }
    .print-frame thead td, .print-frame tfoot td { height: 16mm; padding: 0; border: 0; }
    .print-frame tbody td { padding: 0 15mm; border: 0; vertical-align: top; }
    .page-break { page-break-before: always; break-before: page; }
    .pdf-cover { padding: 12px 4px 12px; }
    .cover-badge { display: inline-block; font-size: 10px; font-weight: 800; letter-spacing: 0.12em; background: #f1f5f9; border: 1px solid #cbd5e1; padding: 4px 10px; border-radius: 999px; margin-bottom: 12px; }
    .cover-title { font-size: 28px; font-weight: 900; margin: 0 0 6px; }
    .cover-sub { font-size: 14px; font-weight: 600; color: #475569; margin: 0 0 6px; }
    .cover-meta { font-size: 11.5px; color: #64748b; margin-bottom: 24px; padding-bottom: 16px; border-bottom: 2px solid #0f172a; }
    .toc-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px 20px; }
    .toc-head { font-size: 11px; font-weight: 800; color: #475569; margin-bottom: 10px; }
    .toc-list { list-style: none; margin: 0; padding: 0; }
    .toc-list li { display: flex; gap: 8px; padding: 6px 0; border-bottom: 1px dashed #e2e8f0; font-size: 12.5px; }
    .toc-list li:last-child { border-bottom: 0; }
    .toc-num { font-family: monospace; font-weight: 800; color: #64748b; width: 22px; flex-shrink: 0; }
    .toc-cat { font-weight: 700; color: #475569; flex-shrink: 0; }
    .toc-name { font-weight: 700; color: #0f172a; }
    .art-header { border-bottom: 1.5px solid #e2e8f0; padding-bottom: 12px; margin-bottom: 20px; }
    .art-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
    .art-folder { font-size: 11px; font-weight: 800; color: #334155; background: #f1f5f9; border: 1px solid #cbd5e1; padding: 2px 8px; border-radius: 6px; }
    .art-seq { font-family: monospace; font-size: 11px; font-weight: 700; color: #64748b; }
    .art-title { font-size: 22px; font-weight: 900; line-height: 1.35; margin: 0 0 8px; }
    .art-meta { font-size: 11.5px; font-weight: 600; color: #64748b; }
    .art-body img { max-width: 100% !important; height: auto !important; border-radius: 8px; page-break-inside: avoid; break-inside: avoid; opacity: 1 !important; }
    .art-body div[style*="display: flex"] { page-break-inside: avoid; break-inside: avoid; }
  </style></head><body><table class="print-frame"><thead><tr><td></td></tr></thead><tbody><tr><td>${coverHtml}${articlesHtml}</td></tr></tbody><tfoot><tr><td></td></tr></tfoot></table></body></html>`;

  const prev = document.getElementById('__qa_board_pdf_frame');
  if (prev) prev.remove();

  const iframe = document.createElement('iframe');
  iframe.id = '__qa_board_pdf_frame';
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;pointer-events:none;';
  document.body.appendChild(iframe);

  const idoc = iframe.contentWindow?.document || iframe.contentDocument;
  if (!idoc) {
    iframe.remove();
    if (onReady) onReady();
    return;
  }

  idoc.open();
  idoc.write(html);
  idoc.close();

  const imgs = Array.from(idoc.images || []);
  Promise.all(
    imgs.map((im) => new Promise((res) => {
      if (im.complete) return res();
      const t = setTimeout(res, 6500);
      im.onload = () => { clearTimeout(t); res(); };
      im.onerror = () => { clearTimeout(t); res(); };
    }))
  ).then(() => {
    setTimeout(() => {
      const origTitle = document.title;
      document.title = safeFileTitle;
      if (onReady) onReady();
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch (err) {
        console.error('PDF 인쇄 실패:', err);
      }
      setTimeout(() => { document.title = origTitle; }, 1500);
      setTimeout(() => { if (iframe.parentNode) iframe.remove(); }, 60000);
    }, 180);
  });
};

export const BoardDashboard = ({ user, onNavigate, onLogout, onQuit }) => {
  // --- 상태 관리 ---
  const [viewState, setViewState] = useState('large_grid'); // 'large_grid' | 'detail'
  const [activeLargeId, setActiveLargeId] = useState(null);

  const [sidebarOpen, setSidebarOpen] = useState(() => typeof window !== 'undefined' ? window.innerWidth >= 768 : true);
  
  const [largeCats, setLargeCats] = useState([]);
  const [mediumCats, setMediumCats] = useState([]);
  const [posts, setPosts] = useState([]);
  
  const [activeMediumId, setActiveMediumId] = useState('All'); // 'All' 또는 특정 미디엄 카테고리 ID
  const [activePost, setActivePost] = useState(null);

  const [expandedFolders, setExpandedFolders] = useState([]); // 열려있는 폴더 ID 목록
  
  const toggleFolder = (e, folderId) => {
    e.stopPropagation(); // 클릭이 부모로 퍼져나가는 것을 막아 화면 이동을 방지합니다.
    setExpandedFolders(prev => 
      prev.includes(folderId) ? prev.filter(id => id !== folderId) : [...prev, folderId]
    );
  };

  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [pendingLeaveAction, setPendingLeaveAction] = useState(null); // 사용자가 가려고 했던 다음 행동(함수)을 임시 보관
  
  const [isEditing, setIsEditing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [exportingPdfKey, setExportingPdfKey] = useState('');
  const [openFolderMenuId, setOpenFolderMenuId] = useState(null);
  
  // 모달 및 입력 상태
  const [showModal, setShowModal] = useState({ type: null, targetId: null }); // type: 'large', 'medium', 'post_add'
  const [inputText, setInputText] = useState('');

// ✅ 새 글 작성 모달 내 카테고리 선택/생성을 위한 상태 추가
  const [selectedMediumId, setSelectedMediumId] = useState('');
  const [isCreatingNewCat, setIsCreatingNewCat] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');

  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  // ✅ 1. 여기에 롱프레스를 위한 상태 및 타이머를 추가합니다!
  const [activeCardId, setActiveCardId] = useState(null);
  const pressTimer = useRef(null);

  // ✅ 버그 방지: 모달 열릴 때 카테고리 선택 상태 초기화
  useEffect(() => {
    if (showModal.type === 'post_add') {
      setSelectedMediumId(showModal.targetId || mediumCats[0]?.id || '');
      setIsCreatingNewCat(false);
      setNewCategoryName('');
    }
  }, [showModal, mediumCats]);
  
  // ✅ [공유 기능 3] URL을 분석하여 공유된 게시글 ID가 있으면 자동으로 화면에 띄워줍니다.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const targetPostId = params.get('boardPost');
    const targetLargeId = params.get('largeId');

    if (targetPostId && targetLargeId) {
      setActiveLargeId(targetLargeId);
      setViewState('detail');
      
      // DB에서 직접 해당 게시글 문서를 가져와 화면에 세팅합니다.
      getDoc(doc(db, 'boardPosts', targetPostId)).then(snap => {
        if (snap.exists()) {
          setActivePost({ id: snap.id, ...snap.data() });
          // 링크 복원이 끝났으므로 URL에서 파라미터를 지워줍니다. (새로고침 무한반복 방지)
          window.history.replaceState({}, document.title, window.location.pathname);
        } else {
          alert("삭제되었거나 존재하지 않는 게시글입니다.");
          window.history.replaceState({}, document.title, window.location.pathname);
        }
      }).catch(err => console.error("공유된 게시글 로드 실패:", err));
    }
  }, []);

  // --- 데이터 구독 ---
  useEffect(() => {
    if (!user) return;
    // 1. 라지 카테고리
    const qLarge = query(collection(db, 'boardLargeCategories'));
    const unsubLarge = onSnapshot(qLarge, (snap) => {
      setLargeCats(snap.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) })).sort((a, b) => a.createdAt - b.createdAt));
    });
    return () => unsubLarge();
  }, [user]);

  useEffect(() => {
    if (!activeLargeId) return;
    // 2. 미디엄 카테고리 (현재 선택된 라지 기준)
    const qMedium = query(collection(db, 'boardMediumCategories'), where('largeId', '==', activeLargeId));
    const unsubMedium = onSnapshot(qMedium, (snap) => {
      setMediumCats(snap.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) })).sort((a, b) => a.createdAt - b.createdAt));
    });
    // 3. 게시글 (현재 선택된 라지 기준)
    const qPosts = query(collection(db, 'boardPosts'), where('largeId', '==', activeLargeId));
    const unsubPosts = onSnapshot(qPosts, (snap) => {
      setPosts(snap.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) })).sort((a, b) => b.createdAt - a.createdAt));
    });
    return () => { unsubMedium(); unsubPosts(); };
  }, [activeLargeId]);

  // --- CRUD 로직 ---
  
  // ✅ 2. handleCreateSubmit 함수를 이걸로 통째로 덮어씌워 주세요 (보드 이름 수정 로직이 추가되었습니다)
  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!inputText.trim()) return;

    if (showModal.type === 'large') {
      await addDoc(collection(db, 'boardLargeCategories'), { name: inputText, createdAt: serverTimestamp(), authorId: user.id || user.email });
    } else if (showModal.type === 'edit_large') {
      await updateDoc(doc(db, 'boardLargeCategories', showModal.targetId), { name: inputText, updatedAt: serverTimestamp() });
    } else if (showModal.type === 'medium') {
      await addDoc(collection(db, 'boardMediumCategories'), { largeId: activeLargeId, name: inputText, createdAt: serverTimestamp(), authorId: user.id || user.email });
    } else if (showModal.type === 'edit_medium') {
      await updateDoc(doc(db, 'boardMediumCategories', showModal.targetId), { name: inputText, updatedAt: serverTimestamp() });
    } else if (showModal.type === 'post_add') {
      
      // ✅ [카테고리 동적 처리] 새 카테고리를 직접 입력해 생성하는 경우 처리
      let targetMediumId = selectedMediumId;
      if (isCreatingNewCat && newCategoryName.trim()) {
        const newCatRef = await addDoc(collection(db, 'boardMediumCategories'), {
          largeId: activeLargeId,
          name: newCategoryName.trim(),
          createdAt: serverTimestamp(),
          authorId: user.id || user.email
        });
        targetMediumId = newCatRef.id; // 신규 생성된 카테고리 ID 할당
      }

      if (!targetMediumId) targetMediumId = 'Uncategorized';

      // 게시글 생성
      const newPostRef = await addDoc(collection(db, 'boardPosts'), {
        largeId: activeLargeId,
        mediumId: targetMediumId, // ✅ 동적으로 매핑된 카테고리 ID 주입
        title: inputText,
        content: '',
        authorId: user.id || user.email,
        authorName: user.name || 'User',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      const newPost = { id: newPostRef.id, largeId: activeLargeId, mediumId: targetMediumId, title: inputText, content: '', authorId: user.id || user.email };
      setActivePost(newPost);
      setIsEditing(true);
    }
    
    setInputText('');
    setNewCategoryName('');
    setShowModal({ type: null, targetId: null });
  };

  // ✅ 3. 그리고 그 바로 밑에 이 함수들(삭제 및 롱프레스 이벤트)을 새로 붙여넣어 주세요!
  const [deleteTargetId, setDeleteTargetId] = useState(null);

  const confirmDeleteLarge = (id, e) => {
    e.stopPropagation();
    setDeleteTargetId(id); // 기본 알림창 대신 우리의 예쁜 팝업을 띄웁니다!
  };

  const executeDeleteLarge = async () => {
    if (!deleteTargetId) return;
    await deleteDoc(doc(db, 'boardLargeCategories', deleteTargetId));
    setDeleteTargetId(null);
    setActiveCardId(null);
  };

  // ✅ 폴더(중분류) 삭제 상태 및 함수 추가
  const [deleteMediumTargetId, setDeleteMediumTargetId] = useState(null);

  const executeDeleteMedium = async () => {
    if (!deleteMediumTargetId) return;
    // 1. 폴더 삭제 시 해당 폴더의 게시글들을 '미분류(Uncategorized)'로 이동
    const targetPosts = posts.filter(p => p.mediumId === deleteMediumTargetId);
    for (const p of targetPosts) {
      await updateDoc(doc(db, 'boardPosts', p.id), { mediumId: 'Uncategorized' });
    }
    // 2. 폴더 삭제
    await deleteDoc(doc(db, 'boardMediumCategories', deleteMediumTargetId));
    setDeleteMediumTargetId(null);
    if (activeMediumId === deleteMediumTargetId) setActiveMediumId('All');
  };

  const handlePressStart = (id) => {
    pressTimer.current = setTimeout(() => setActiveCardId(id), 500); // 0.5초 길게 누르면 발동
  };
  
  const handlePressEnd = () => {
    if (pressTimer.current) clearTimeout(pressTimer.current);
  };

  const [postDeleteTargetId, setPostDeleteTargetId] = useState(null);

  const handleDeletePost = (postId) => {
    setPostDeleteTargetId(postId);
  };

  const executeDeletePost = async () => {
    if (!postDeleteTargetId) return;
    await deleteDoc(doc(db, 'boardPosts', postDeleteTargetId));
    setPostDeleteTargetId(null);
    setActivePost(null);
  };

  const checkPendingLeave = (action) => {
    if (isEditing) {
      setPendingLeaveAction(() => action); // 가려던 행동을 보관
      setShowLeaveConfirm(true);           // 시네마틱 경고 팝업 오픈
    } else {
      action(); // 편집 중이 아니라면 바로 이동
    }
  };

  // --- UI 렌더링 헬퍼 ---
  const knownMediumIds = new Set(mediumCats.map(m => m.id));
  const isPostUncategorized = (p) => {
    if (!p.mediumId) return true;
    if (p.mediumId === 'Uncategorized') return true;
    return !knownMediumIds.has(p.mediumId);
  };
  const uncategorizedPosts = posts.filter(isPostUncategorized);

  const filteredPosts = posts.filter(p => {
    const matchCategory =
      activeMediumId === 'All'
        ? true
        : activeMediumId === 'Uncategorized'
        ? isPostUncategorized(p)
        : p.mediumId === activeMediumId;
    const q = searchQuery.toLowerCase();
    const titleStr = p.title ? p.title.toLowerCase() : '';
    const contentStr = p.content ? p.content.toLowerCase() : '';
    const matchSearch = titleStr.includes(q) ? true : contentStr.includes(q);
    return matchCategory && matchSearch;
  });

  const foundLargeCat = largeCats.find(c => c.id === activeLargeId);
  const activeLargeName = foundLargeCat ? foundLargeCat.name : 'Board';

  const handleExportBulkPdf = () => {
    if (!filteredPosts.length) return;
    if (exportingPdfKey) return;
    const foundMed = mediumCats.find(m => m.id === activeMediumId);
    const sectionName =
      activeMediumId === 'All'
        ? '전체 문서'
        : activeMediumId === 'Uncategorized'
        ? '미분류'
        : foundMed
        ? foundMed.name
        : '미분류';
    setExportingPdfKey('bulk');
    exportPostsToPdf({
      postsToExport: filteredPosts,
      boardName: activeLargeName,
      sectionLabel: sectionName,
      mediumCats,
      onReady: () => setExportingPdfKey('')
    });
  };

  const handleExportSinglePdf = (postObj, e) => {
    if (e) e.stopPropagation();
    if (!postObj || exportingPdfKey) return;
    setExportingPdfKey(postObj.id);
    exportPostsToPdf({
      postsToExport: [postObj],
      boardName: activeLargeName,
      sectionLabel: mediumCats.find(m => m.id === postObj.mediumId)?.name || '미분류',
      mediumCats,
      onReady: () => setExportingPdfKey('')
    });
  };
  // =========================================================================
  // VIEW 1: 대분류 (Large Category) 선택 보드 (사이드바 없음)
  // =========================================================================
  if (viewState === 'large_grid') {
    return (
      <div 
        className="w-screen h-[100dvh] flex flex-col overflow-hidden animate-simple-fade bg-cover bg-center bg-no-repeat relative"
        style={{ backgroundImage: "url('/project-bg.webp')" }}
      >
        {/* 공통 헤더: 모바일에서는 아트워크를 가리지 않도록 비움 */}
        <header className="h-14 md:h-20 px-4 md:px-8 flex justify-between items-center bg-[url('/header-bg.jpg')] bg-cover bg-[length:100%_100%] shrink-0 relative z-50 shadow-[0_12px_25px_-5px_rgba(0,0,0,0.4)] md:shadow-[0_15px_30px_-5px_rgba(0,0,0,0.5)]">
          <div className="flex items-center space-x-3"></div>
          
          <div className="hidden md:flex items-center space-x-4">
            <div className="flex items-center space-x-2 bg-white px-3 py-1.5 rounded-full border border-gray-200 shadow-md cursor-default">
              <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse"></div>
              <Users className="w-4 h-4 text-gray-600" />
              <span className="text-xs font-medium text-gray-700">1명 접속중</span>
            </div>

            <div className="flex items-center space-x-3 bg-white p-1 pr-3 rounded-full border border-gray-200 shadow-md">
              <div className="w-8 h-8 rounded-full bg-gray-800 flex items-center justify-center text-white text-xs font-medium overflow-hidden">
                {user?.profileImage ? <img src={user.profileImage} alt="profile" className="w-full h-full object-cover" /> : user?.name?.charAt(0) || 'U'}
              </div>
              <span className="text-sm font-medium text-gray-700">{user?.name || 'User'}</span>
            </div>

            <button onClick={onLogout} className="p-2 bg-white rounded-full text-gray-400 hover:text-red-500 shadow-sm border border-gray-100 transition-colors" title="로그아웃"><LogOut className="w-4 h-4" /></button>
            <button onClick={onQuit} className="p-2 bg-white rounded-full text-gray-400 hover:text-red-500 shadow-sm border border-gray-100 transition-colors" title="종료"><Power className="w-4 h-4" /></button>
          </div>
        </header>

        {/* 모바일 전용 헤더 하단 컨트롤 바 */}
        <div className="md:hidden flex items-center justify-between px-4 pt-3.5 pb-2 bg-[#f0f2f5]/90 backdrop-blur-md border-b border-gray-200/70 shrink-0 relative z-40">
          <button
            onClick={() => onNavigate('board')}
            className="flex items-center space-x-1 px-2.5 py-1.5 rounded-xl bg-white text-gray-700 shadow-sm border border-gray-200/80 active:scale-95 transition-all"
          >
            <ChevronLeft className="w-4 h-4 text-gray-600" />
            <span className="text-xs font-semibold">메인 보드</span>
          </button>
          <div className="flex items-center space-x-2">
            <div className="flex items-center space-x-1.5 bg-white px-2.5 py-1 rounded-full border border-gray-200 shadow-sm">
              <div className="w-5 h-5 rounded-full bg-gray-800 flex items-center justify-center text-white text-[9px] font-medium overflow-hidden">
                {user?.profileImage ? <img src={user.profileImage} alt="profile" className="w-full h-full object-cover" /> : user?.name?.charAt(0) || 'U'}
              </div>
              <span className="text-[11px] font-semibold text-gray-700">{user?.name || 'User'}</span>
            </div>
            <button onClick={onLogout} className="p-1.5 bg-white border border-gray-200 rounded-lg text-gray-500 shadow-sm"><LogOut className="w-3.5 h-3.5" /></button>
            <button onClick={onQuit} className="p-1.5 bg-white border border-gray-200 rounded-lg text-gray-500 hover:text-red-500 shadow-sm"><Power className="w-3.5 h-3.5" /></button>
          </div>
        </div>

        {/* 서브 네비게이션 바 (PC 전용 - 모바일은 위 컨트롤 바에 통합) */}
        <div className="hidden md:flex h-14 px-8 items-center bg-white/60 backdrop-blur-md shrink-0 z-40">
          <div className="flex items-center space-x-2 text-sm font-semibold text-gray-500">
            <button onClick={() => onNavigate('board')} className="hover:text-blue-600 transition-colors">Functional Board</button>
            <ChevronRight className="w-4 h-4" />
            <span className="text-gray-900">QA Board</span>
          </div>
        </div>

        {/* 메인 영역 */}
        <main className="flex-1 overflow-y-auto no-scrollbar bg-transparent p-4 md:p-10">
          <div className="w-full max-w-[1600px] mx-auto">
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-end gap-3 mb-5 md:mb-8">
              <div>
                <h1 className="text-xl md:text-3xl font-bold text-gray-800 mb-1 md:mb-2">QA Board</h1>
                <p className="text-xs md:text-base text-gray-600 font-medium">팀의 지식과 가이드를 체계적으로 관리하세요.</p>
              </div>
              {user?.role !== 'viewer' && (
                <button 
                  onClick={() => { setInputText(''); setShowModal({ type: 'large', targetId: null }); }}
                  className="self-end sm:self-auto bg-gray-800 text-white px-3.5 md:px-5 py-2 md:py-2.5 rounded-xl text-xs md:text-sm font-semibold hover:bg-gray-900 transition-all shadow-md flex items-center hover-breath whitespace-nowrap"
                >
                  <Plus className="w-4 h-4 mr-1.5 md:mr-2" /> 새 보드 생성
                </button>
              )}
            </div>

            {/* ✅ 카드 영역 (기능 보드와 동일한 시네마틱 디자인 적용) */}
            {activeCardId && (
              <div className="fixed inset-0 z-10" onClick={() => setActiveCardId(null)}></div>
            )}
            
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-6 relative z-20">
              {largeCats.map(cat => (
                <div 
                  key={cat.id} 
                  onMouseDown={() => { if (user?.role !== 'viewer') handlePressStart(cat.id); }}
                  onMouseUp={handlePressEnd}
                  onMouseLeave={handlePressEnd}
                  onTouchStart={() => { if (user?.role !== 'viewer') handlePressStart(cat.id); }}
                  onTouchEnd={handlePressEnd}
                  onClick={() => {
                    checkPendingLeave(() => { 
                      setPosts([]); 
                      setMediumCats([]);
                      setActiveLargeId(cat.id); 
                      setViewState('detail'); 
                      setActivePost(null); 
                      setActiveMediumId('All'); 
                    });
                  }}
                  style={{ zIndex: activeCardId === cat.id ? 30 : 1 }}
                  className="relative overflow-hidden bg-white/60 backdrop-blur-md rounded-2xl p-6 cursor-pointer shadow-[0_15px_35px_rgba(0,0,0,0.08)] hover:shadow-[0_25px_50px_rgba(0,0,0,0.15)] hover:-translate-y-1 transition-all duration-300 group select-none"
                >
                  <div className="absolute inset-0 bg-[url('/Functioncard.jpg')] bg-cover bg-center opacity-[0.4] mix-blend-multiply transition-opacity duration-500 group-hover:opacity-[0.6] pointer-events-none"></div>
                  
                  <div className="relative z-10 flex items-center">
                    <div className="w-12 h-12 shrink-0 bg-white/90 backdrop-blur-sm rounded-xl flex items-center justify-center mr-4 group-hover:bg-gray-800 transition-colors duration-500 shadow-sm border border-white/50">
                      <Folder className="w-5 h-5 text-gray-700 group-hover:text-white transition-colors duration-500" strokeWidth={1.5} />
                    </div>
                    <h3 className="text-lg font-bold text-gray-800 group-hover:text-gray-900 transition-colors tracking-tight truncate pr-4">
                      {cat.name}
                    </h3>
                  </div>

                  {/* 🌟 수정/삭제 우측 상단 미니 오버레이 (닫기 버튼 제거) */}
                  <div className={`absolute top-3 right-3 bg-white/90 backdrop-blur-md flex items-center space-x-1 px-2 py-1.5 rounded-full shadow-[0_5px_15px_rgba(0,0,0,0.12)] border border-white transition-all duration-300 z-30 ${activeCardId === cat.id ? 'opacity-100 visible scale-100' : 'opacity-0 invisible scale-95 pointer-events-none'}`}>
                    <button 
                      onClick={(e) => { e.stopPropagation(); setShowModal({type: 'edit_large', targetId: cat.id}); setInputText(cat.name); setActiveCardId(null); }} 
                      className="p-1 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded-full transition-colors" title="수정"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <div className="w-px h-3 bg-gray-300"></div>
                    <button 
                      onClick={(e) => confirmDeleteLarge(cat.id, e)} 
                      className="p-1 text-gray-500 hover:text-red-500 hover:bg-red-50 rounded-full transition-colors" title="삭제"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </main>

        {/* ✅ 보드 삭제 확인 시네마틱 모달 (경고를 위한 붉은 톤 그라데이션) */}
        {deleteTargetId && (
          <div className="fixed inset-0 bg-gray-900/40 backdrop-blur-md z-[130] flex items-center justify-center animate-fast-fade p-4">
            <div className="bg-white/60 backdrop-blur-2xl rounded-3xl shadow-[0_30px_60px_-15px_rgba(0,0,0,0.3)] p-8 w-full max-w-[380px] border border-white/60 relative overflow-hidden flex flex-col animate-scale-up text-center">
              
              {/* 경고 느낌을 주는 빨간색 빛망울 효과 */}
              <div className="absolute -top-24 -right-24 w-48 h-48 bg-red-500/20 rounded-full blur-3xl pointer-events-none"></div>
              
              <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto mb-5 shadow-sm border border-red-100 backdrop-blur-sm relative z-10">
                <Trash2 className="w-8 h-8"/>
              </div>
              
              <h3 className="text-xl font-bold text-gray-800 mb-2 relative z-10 tracking-tight">보드 삭제</h3>
              <p className="text-sm text-gray-500 mb-8 relative z-10 font-medium leading-relaxed">
                이 보드를 정말 삭제하시겠습니까?<br/>내부의 모든 문서가 함께 삭제됩니다.
              </p>
              
              <div className="flex space-x-3 relative z-10">
                <button onClick={() => setDeleteTargetId(null)} className="flex-1 bg-white/70 backdrop-blur-sm text-gray-600 text-sm font-bold py-3.5 rounded-2xl hover:bg-white hover:text-gray-800 transition-colors border border-white/60 shadow-sm">취소</button>
                <button onClick={executeDeleteLarge} className="flex-1 bg-red-500/90 backdrop-blur-sm text-white text-sm font-bold py-3.5 rounded-2xl hover:bg-red-600 transition-colors shadow-md border border-red-500 hover:shadow-lg">삭제</button>
              </div>
            </div>
          </div>
        )}
        
{/* ✅ 업그레이드 된 카테고리 설정 분기형 글래스모피즘 모달 */}
        {showModal.type && (
          <div className="fixed inset-0 bg-gray-900/40 backdrop-blur-md z-[120] flex items-center justify-center animate-fast-fade p-4">
            <div className="bg-white/60 backdrop-blur-2xl rounded-3xl shadow-[0_30px_60px_-15px_rgba(0,0,0,0.3)] p-8 w-full max-w-[420px] relative flex flex-col animate-scale-up">
              
              <div className="absolute -top-24 -right-24 w-48 h-48 bg-blue-500/20 rounded-full blur-3xl pointer-events-none"></div>
              
              <div className="flex items-center mb-6 relative z-10">
                <div className="w-12 h-12 bg-white/80 text-gray-700 rounded-2xl flex items-center justify-center mr-4 shadow-sm border border-white/50 backdrop-blur-sm">
                  {showModal.type === 'large' || showModal.type === 'edit_large' ? <LayoutDashboard className="w-6 h-6"/> : showModal.type === 'medium' ? <Folder className="w-6 h-6"/> : <FileText className="w-6 h-6"/>}
                </div>
                <div>
                  <h3 className="text-xl font-bold text-gray-800 tracking-tight">
                    {showModal.type === 'large' ? '새 보드 생성' : showModal.type === 'edit_large' ? '보드 이름 수정' : showModal.type === 'medium' ? '새 폴더 생성' : '새 게시글 작성'}
                  </h3>
                  <p className="text-xs text-gray-500 mt-1 font-medium">분류 및 정보를 입력해 주세요.</p>
                </div>
              </div>
              
              <form id="boardCreateForm" onSubmit={handleCreateSubmit} className="relative z-10 space-y-4">
                {showModal.type === 'post_add' ? (
                  <>
                    {/* 게시글 제목 */}
                    <div>
                      <label className="text-xs font-bold text-gray-500 mb-1.5 block">게시글 제목</label>
                      <input 
                        type="text" autoFocus value={inputText} onChange={(e) => setInputText(e.target.value)}
                        placeholder="제목을 입력하세요..."
                        className="w-full bg-white/50 border border-white/60 text-gray-800 text-sm font-medium rounded-2xl px-4 py-3.5 outline-none focus:bg-white/80 focus:border-blue-400 focus:ring-4 focus:ring-blue-400/20 caret-blue-600 transition-all duration-300 shadow-inner placeholder:text-gray-400"
                      />
                    </div>

                    {/* ✅ 커스텀 시네마틱 드롭다운 */}
                    <div className="relative z-20">
                      <label className="text-xs font-bold text-gray-500 mb-1.5 block">카테고리 선택</label>
                      <div className="flex items-center space-x-2 mb-2">
                        
                        <div className="relative flex-1">
                          {/* 투명 백드롭 */}
                          {isDropdownOpen && !isCreatingNewCat && (
                            <div className="fixed inset-0 z-40" onClick={() => setIsDropdownOpen(false)}></div>
                          )}
                          
                          <button
                            type="button"
                            disabled={isCreatingNewCat}
                            onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                            className={`w-full flex items-center justify-between bg-white/50 border border-white/60 text-gray-800 text-sm font-medium rounded-2xl px-4 py-3.5 outline-none transition-all ${isCreatingNewCat ? 'opacity-50 cursor-not-allowed' : 'hover:bg-white/80 focus:border-blue-400 focus:ring-4 focus:ring-blue-400/20 shadow-inner'}`}
                          >
                            <span className="truncate pr-2">
                              {mediumCats.length === 0 ? '지정 가능한 폴더 없음' : (mediumCats.find(c => c.id === selectedMediumId)?.name || '카테고리 선택')}
                            </span>
                            <ChevronDown className={`w-4 h-4 text-gray-500 transition-transform duration-300 shrink-0 ${isDropdownOpen ? 'rotate-180' : ''}`} />
                          </button>

                          {/* 드롭다운 메뉴 리스트 */}
                          <div className={`absolute left-0 right-0 top-full mt-2 bg-white/80 backdrop-blur-xl border border-white/60 rounded-2xl shadow-[0_15px_40px_-10px_rgba(0,0,0,0.15)] overflow-hidden transition-all duration-300 z-50 origin-top ${isDropdownOpen && !isCreatingNewCat ? 'opacity-100 scale-100 visible' : 'opacity-0 scale-95 invisible pointer-events-none'}`}>
                            <div className="max-h-48 overflow-y-auto no-scrollbar py-2">
                              {mediumCats.map(cat => (
                                <div
                                  key={cat.id}
                                  onClick={() => { setSelectedMediumId(cat.id); setIsDropdownOpen(false); }}
                                  className={`px-4 py-2.5 text-sm cursor-pointer transition-colors flex items-center space-x-2 ${selectedMediumId === cat.id ? 'bg-blue-50/80 text-blue-700 font-bold' : 'text-gray-700 hover:bg-white hover:text-gray-900 font-medium'}`}
                                >
                                  <Folder className={`w-4 h-4 ${selectedMediumId === cat.id ? 'text-blue-500' : 'text-gray-400'}`} />
                                  <span className="truncate">{cat.name}</span>
                                </div>
                              ))}
                              {mediumCats.length === 0 && (
                                <div className="px-4 py-3 text-sm text-gray-500 font-medium text-center">폴더가 없습니다.</div>
                              )}
                            </div>
                          </div>
                        </div>

                        <button type="button" onClick={() => setIsCreatingNewCat(!isCreatingNewCat)} className={`px-4 py-3.5 text-xs font-bold rounded-2xl border transition-all shrink-0 ${isCreatingNewCat ? 'bg-blue-600 text-white border-blue-600 shadow-sm' : 'bg-white/70 text-gray-600 border-white/60 hover:bg-white'}`}> {isCreatingNewCat ? '기존 폴더' : '직접 생성'} </button>
                      </div>
                      
                      {isCreatingNewCat && (
                        <input type="text" value={newCategoryName} onChange={(e) => setNewCategoryName(e.target.value)} maxLength={15} placeholder="새 폴더 이름 입력..." className="w-full bg-white/50 border border-white/60 text-gray-800 text-sm font-medium rounded-2xl px-4 py-3 outline-none focus:bg-white/80 focus:border-blue-400 focus:ring-4 focus:ring-blue-400/20 caret-blue-600 shadow-inner placeholder:text-gray-400 animate-fast-fade" />
                      )}
                    </div>
                  </>
                ) : (
                  <input type="text" autoFocus value={inputText} onChange={(e) => setInputText(e.target.value)} maxLength={15} placeholder="이름을 입력하세요..." className="w-full bg-white/50 border border-white/60 text-gray-800 text-sm font-medium rounded-2xl px-4 py-4 outline-none focus:bg-white/80 focus:border-blue-400 focus:ring-4 focus:ring-blue-400/20 caret-blue-600 transition-all duration-300 shadow-inner placeholder:text-gray-400" />
                )}
                <div className="flex space-x-3 mt-8">
                  <button type="button" onClick={() => { setInputText(''); setNewCategoryName(''); setIsDropdownOpen(false); setShowModal({ type: null, targetId: null }); }} className="flex-1 bg-white/70 backdrop-blur-sm text-gray-600 text-sm font-bold py-3.5 rounded-2xl hover:bg-white hover:text-gray-800 transition-colors border border-white/60 shadow-sm">취소</button>
                  <button 
                    type="submit" 
                    disabled={showModal.type === 'post_add' ? (!inputText.trim() || (isCreatingNewCat && !newCategoryName.trim())) : !inputText.trim()}
                    className={`flex-1 text-sm font-bold py-3.5 rounded-2xl transition-all shadow-md border ${(showModal.type === 'post_add' ? (!inputText.trim() || (isCreatingNewCat && !newCategoryName.trim())) : !inputText.trim()) ? 'bg-gray-400/50 text-gray-200 border-gray-400/30 cursor-not-allowed opacity-60' : 'bg-gray-900/90 backdrop-blur-sm text-white border-gray-800 hover:bg-black hover:shadow-lg'}`}
                  >
                    확인
                  </button>
                </div>
              </form>
              
            </div>
          </div>
        )}
      </div>
    );
  }
  // =========================================================================
  // VIEW 2: 대분류 상세 보드 (사이드바 + 게시글 목록/에디터)
  // =========================================================================
  return (
    <div className="w-screen h-[100dvh] bg-[#f5f6f8] flex flex-col overflow-hidden animate-simple-fade">
      
      {/* 1. 앱 공통 메인 헤더: 모바일에서는 아트워크를 가리지 않도록 비움 */}
      <header className="h-14 md:h-20 px-4 md:px-8 flex justify-between items-center bg-[url('/header-bg.jpg')] bg-cover bg-[length:100%_100%] shrink-0 relative z-50 shadow-[0_12px_25px_-5px_rgba(0,0,0,0.4)] md:shadow-[0_15px_30px_-5px_rgba(0,0,0,0.5)]">
        <div className="flex items-center space-x-3"></div>
        <div className="hidden md:flex items-center space-x-4">
          <div className="flex items-center space-x-2 bg-white px-3 py-1.5 rounded-full border border-gray-200 shadow-md cursor-default">
            <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse"></div>
            <Users className="w-4 h-4 text-gray-600" />
            <span className="text-xs font-medium text-gray-700">1명 접속중</span>
          </div>
          <div className="flex items-center space-x-3 bg-white p-1 pr-3 rounded-full border border-gray-200 shadow-md">
            <div className="w-8 h-8 rounded-full bg-gray-800 flex items-center justify-center text-white text-xs font-medium overflow-hidden">
              {user?.profileImage ? <img src={user.profileImage} alt="profile" className="w-full h-full object-cover" /> : user?.name?.charAt(0) || 'U'}
            </div>
            <span className="text-sm font-medium text-gray-700">{user?.name || 'User'}</span>
          </div>
          <button onClick={onLogout} className="p-2 bg-white rounded-full text-gray-400 hover:text-red-500 shadow-sm border border-gray-100 transition-colors" title="로그아웃"><LogOut className="w-4 h-4" /></button>
          <button onClick={onQuit} className="p-2 bg-white rounded-full text-gray-400 hover:text-red-500 shadow-sm border border-gray-100 transition-colors" title="종료"><Power className="w-4 h-4" /></button>
        </div>
      </header>

      {/* 모바일 전용 헤더 하단 컨트롤 바 */}
      <div className="md:hidden flex items-center justify-between px-4 pt-3.5 pb-2 bg-[#f0f2f5]/90 backdrop-blur-md border-b border-gray-200/70 shrink-0 relative z-40">
        <button
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className="flex items-center space-x-1.5 px-2.5 py-1.5 rounded-xl bg-white text-gray-700 shadow-sm border border-gray-200/80 active:scale-95 transition-all"
        >
          <PanelLeft className="w-4 h-4 text-gray-600" />
          <span className="text-xs font-semibold">폴더</span>
        </button>
        <div className="flex items-center space-x-2">
          <div className="flex items-center space-x-1.5 bg-white px-2.5 py-1 rounded-full border border-gray-200 shadow-sm">
            <div className="w-5 h-5 rounded-full bg-gray-800 flex items-center justify-center text-white text-[9px] font-medium overflow-hidden">
              {user?.profileImage ? <img src={user.profileImage} alt="profile" className="w-full h-full object-cover" /> : user?.name?.charAt(0) || 'U'}
            </div>
            <span className="text-[11px] font-semibold text-gray-700">{user?.name || 'User'}</span>
          </div>
          <button onClick={onLogout} className="p-1.5 bg-white border border-gray-200 rounded-lg text-gray-500 shadow-sm"><LogOut className="w-3.5 h-3.5" /></button>
          <button onClick={onQuit} className="p-1.5 bg-white border border-gray-200 rounded-lg text-gray-500 hover:text-red-500 shadow-sm"><Power className="w-3.5 h-3.5" /></button>
        </div>
      </div>

      {/* 2. 서브 네비게이션 바 (경로 표시 + 우측 검색창) */}
      <div className="min-h-[48px] md:h-14 px-4 md:px-8 py-2 md:py-0 flex justify-between items-center gap-2 bg-white/70 backdrop-blur-xl shrink-0 z-30 border-b border-slate-200/60">
        <div className="flex items-center space-x-1.5 md:space-x-2 text-xs md:text-sm font-semibold text-slate-500 min-w-0 overflow-hidden">
          <button onClick={() => onNavigate('board')} className="hidden sm:inline hover:text-slate-900 transition-colors shrink-0">Functional Board</button>
          <ChevronRight className="hidden sm:inline w-4 h-4 text-slate-400 shrink-0" />
          <button onClick={() => checkPendingLeave(() => { setViewState('large_grid'); setActiveLargeId(null); })} className="hover:text-slate-900 transition-colors shrink-0">QA Board</button>
          <ChevronRight className="w-3.5 h-3.5 md:w-4 md:h-4 text-slate-400 shrink-0" />
          <span className="text-slate-900 font-extrabold tracking-tight truncate">{activeLargeName}</span>
        </div>
        
        <div className="relative shrink-0 flex items-center">
          <Search className="w-3.5 h-3.5 md:w-4 md:h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input 
            type="text" placeholder="문서 제목, 내용 검색..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-8 md:pl-9 pr-7 py-1.5 bg-white/85 border border-slate-200/90 rounded-xl text-xs outline-none focus:bg-white focus:border-slate-400 shadow-2xs transition-all w-36 sm:w-52 md:w-64 text-slate-800 placeholder:text-slate-400 font-medium"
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
        
        {/* --- 좌측 사이드바 --- */}
        <aside className={`fixed md:relative top-[104px] md:top-0 bottom-0 left-0 bg-white/95 md:bg-white/60 backdrop-blur-xl rounded-r-2xl shadow-2xl md:shadow-[-5px_0_30px_rgba(0,0,0,0.02)] transition-all duration-300 ease-in-out flex flex-col justify-between z-40 md:z-10 overflow-hidden whitespace-nowrap ${sidebarOpen ? 'w-64' : 'w-0'}`}>
          
          {/* 상단: 카테고리 트리 */}
          <div className="px-5 pb-5 pt-6 md:pt-5 overflow-y-auto no-scrollbar w-64 flex-1 flex flex-col">
            <div className="md:hidden mb-3 pb-2 border-b border-gray-100">
              <button onClick={() => onNavigate('board')} className="w-full flex items-center space-x-2.5 px-3 py-2 rounded-xl text-gray-500 hover:bg-gray-50 text-xs font-semibold">
                <LayoutDashboard className="w-3.5 h-3.5" />
                <span>Functional Board로 이동</span>
              </button>
            </div>

            <div className="flex items-center justify-between mb-3 px-1">
              <span className="text-[11px] font-extrabold text-slate-400 tracking-wider">FOLDERS</span>
              {user?.role !== 'viewer' && (
                <button onClick={() => setShowModal({ type: 'medium', targetId: null })} className="text-slate-400 hover:text-slate-900 hover:bg-white/70 rounded-lg transition-colors p-1" title="새 폴더 추가"><Plus className="w-4 h-4" /></button>
              )}
            </div>
            
            {/* 전체 게시글 버튼 */}
            <button 
              onClick={() => checkPendingLeave(() => { setActiveMediumId('All'); setActivePost(null); if (window.innerWidth < 768) setSidebarOpen(false); })}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl transition-all select-none mb-3 ${
                activeMediumId === 'All' && !activePost
                  ? 'bg-slate-900 text-white font-semibold shadow-sm'
                  : 'text-slate-600 hover:bg-white/70 hover:text-slate-900 font-medium'
              }`}
            >
              <div className="flex items-center space-x-2.5">
                <LayoutDashboard className={`w-4 h-4 ${activeMediumId === 'All' && !activePost ? 'text-slate-300' : 'text-slate-400'}`} />
                <span className="text-sm">All Posts</span>
              </div>
              <span className={`text-[11px] px-2 py-0.5 rounded-full font-bold tabular-nums ${
                activeMediumId === 'All' && !activePost ? 'bg-white/15 text-white' : 'bg-slate-900/[0.05] text-slate-500'
              }`}>
                {posts.length}
              </span>
            </button>

            {/* 미디엄 카테고리 트리 */}
            <div className="space-y-1 flex-1 overflow-y-auto no-scrollbar pb-4">
              {mediumCats.map(mCat => {
                const catPosts = posts.filter(p => p.mediumId === mCat.id);
                const isActive = activeMediumId === mCat.id;
                const isExpanded = expandedFolders.includes(mCat.id);
                const isMenuOpen = openFolderMenuId === mCat.id;
                
                return (
                  <div key={mCat.id} className="mb-1 select-none relative">
                    <div className={`relative w-full flex items-center justify-between px-3 py-2 rounded-xl transition-all group ${
                      isActive && !activePost
                        ? 'bg-slate-900 text-white font-semibold shadow-sm'
                        : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'
                    }`}>
                      
                      {/* 1. 카테고리명 영역 (버튼이 덮지 않아 이름 전체가 온전히 노출됨) */}
                      <div 
                        onClick={() => checkPendingLeave(() => { setOpenFolderMenuId(null); setActiveMediumId(mCat.id); setActivePost(null); if (!expandedFolders.includes(mCat.id)) setExpandedFolders(prev => [...prev, mCat.id]); if (window.innerWidth < 768) setSidebarOpen(false); })}
                        className="flex items-center space-x-2 min-w-0 flex-1 cursor-pointer pr-1.5"
                        title={mCat.name}
                      >
                        <Folder className={`w-4 h-4 shrink-0 ${isActive && !activePost ? 'text-slate-300' : 'text-slate-400'}`} />
                        <span className="text-sm truncate">{mCat.name}</span>
                        <span className={`text-[10px] font-bold tabular-nums shrink-0 ${isActive && !activePost ? 'text-slate-300' : 'text-slate-400'}`}>
                          {catPosts.length}
                        </span>
                      </div>

                      {/* 2. 우측 고정 액션 영역: 명시적 클릭형 [···] 버튼 + 폴더 접기 화살표 */}
                      <div className="flex items-center space-x-0.5 shrink-0">
                        {user?.role !== 'viewer' && (
                          <div className="relative">
                            {isMenuOpen && (
                              <div
                                className="fixed inset-0 z-40"
                                onClick={(e) => { e.stopPropagation(); setOpenFolderMenuId(null); }}
                              />
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenFolderMenuId(isMenuOpen ? null : mCat.id);
                              }}
                              className={`p-1 rounded-md transition-all relative z-10 ${
                                isMenuOpen
                                  ? (isActive && !activePost ? 'bg-white/20 text-white opacity-100' : 'bg-slate-200/80 text-slate-900 opacity-100')
                                  : (isActive && !activePost
                                      ? 'text-slate-300 hover:text-white hover:bg-white/15 md:opacity-0 md:group-hover:opacity-100'
                                      : 'text-slate-400 hover:text-slate-900 hover:bg-slate-200/60 md:opacity-0 md:group-hover:opacity-100')
                              }`}
                              title="폴더 관리"
                            >
                              <MoreHorizontal className="w-3.5 h-3.5" />
                            </button>

                            {isMenuOpen && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="absolute right-0 top-full mt-1 w-36 bg-white/95 backdrop-blur-xl rounded-xl shadow-[0_12px_28px_rgba(15,23,42,0.16)] border border-slate-200/90 py-1 z-50 animate-fast-fade text-slate-700 font-medium"
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenFolderMenuId(null);
                                    setShowModal({ type: 'post_add', targetId: mCat.id });
                                    if (window.innerWidth < 768) setSidebarOpen(false);
                                  }}
                                  className="w-full px-3 py-2 text-xs text-left hover:bg-slate-100/90 flex items-center space-x-2 text-slate-700 font-semibold transition-colors"
                                >
                                  <Plus className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                  <span>이 폴더에 글쓰기</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenFolderMenuId(null);
                                    setShowModal({ type: 'edit_medium', targetId: mCat.id });
                                    setInputText(mCat.name);
                                  }}
                                  className="w-full px-3 py-2 text-xs text-left hover:bg-slate-100/90 flex items-center space-x-2 text-slate-700 font-semibold transition-colors"
                                >
                                  <Edit3 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                  <span>폴더 이름 수정</span>
                                </button>
                                <div className="h-px bg-slate-100 my-0.5" />
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenFolderMenuId(null);
                                    setDeleteMediumTargetId(mCat.id);
                                  }}
                                  className="w-full px-3 py-2 text-xs text-left hover:bg-red-50 flex items-center space-x-2 text-red-600 font-semibold transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5 text-red-500 shrink-0" />
                                  <span>폴더 삭제</span>
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                        
                        <div onClick={(e) => toggleFolder(e, mCat.id)} className={`p-1 cursor-pointer rounded-md transition-all relative z-0 ${isActive && !activePost ? 'text-slate-300 hover:text-white hover:bg-white/10' : 'text-slate-400 hover:text-slate-800 hover:bg-slate-200/50'}`}>
                          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                        </div>
                      </div>
                    </div>
                    
                    {/* 하위 게시글 목록 */}
                    <div className={`overflow-hidden transition-all duration-300 ease-in-out ${isExpanded ? 'max-h-[800px] opacity-100 mt-1' : 'max-h-0 opacity-0 mt-0'}`}>
                      <div className="ml-4 pl-3 border-l border-slate-300/60 space-y-1 pb-1">
                        {catPosts.length === 0 ? (
                          <div className="px-3 py-2 text-xs text-slate-400 font-medium">게시글이 없습니다.</div>
                        ) : (
                          catPosts.map(post => (
                            <button key={post.id} onClick={() => { setActivePost(post); setIsEditing(false); if (window.innerWidth < 768) setSidebarOpen(false); }} className={`w-full flex items-center space-x-2 px-3 py-2 rounded-lg text-xs text-left transition-all truncate ${activePost?.id === post.id ? 'bg-white text-slate-900 font-bold shadow-xs border border-slate-200/80' : 'text-slate-500 hover:text-slate-900 hover:bg-white/60 font-medium'}`}>
                              <FileText className={`w-3.5 h-3.5 shrink-0 ${activePost?.id === post.id ? 'text-slate-800' : 'text-slate-400'}`} /><span className="truncate">{post.title}</span>
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* 미분류(Uncategorized) 게시글이 1건 이상 있을 때 자동 노출되는 슬롯 */}
              {uncategorizedPosts.length > 0 && (
                <div className="pt-2 mt-2 border-t border-slate-200/50 select-none">
                  <button
                    type="button"
                    onClick={() => checkPendingLeave(() => { setActiveMediumId('Uncategorized'); setActivePost(null); if (window.innerWidth < 768) setSidebarOpen(false); })}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl transition-all ${
                      activeMediumId === 'Uncategorized' && !activePost
                        ? 'bg-slate-900 text-white font-semibold shadow-sm'
                        : 'text-slate-500 hover:bg-white/70 hover:text-slate-900 font-medium'
                    }`}
                  >
                    <div className="flex items-center space-x-2 truncate">
                      <Folder className={`w-4 h-4 shrink-0 ${activeMediumId === 'Uncategorized' && !activePost ? 'text-slate-300' : 'text-slate-400'}`} />
                      <span className="text-sm truncate">미분류</span>
                    </div>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold tabular-nums ${
                      activeMediumId === 'Uncategorized' && !activePost ? 'bg-white/15 text-white' : 'bg-slate-900/[0.05] text-slate-500'
                    }`}>
                      {uncategorizedPosts.length}
                    </span>
                  </button>
                </div>
              )}
            </div>

            {/* 새 글 작성 버튼 */}
            {user?.role !== 'viewer' && (
              <div className="pt-3 border-t border-slate-200/60">
                <button 
                  onClick={() => { setShowModal({ type: 'post_add', targetId: (activeMediumId === 'All' ? null : (activeMediumId === 'Uncategorized' ? null : activeMediumId)) }); if (window.innerWidth < 768) setSidebarOpen(false); }} 
                  className="w-full flex items-center justify-center space-x-2 bg-slate-900 text-white px-4 py-2.5 rounded-xl text-sm font-semibold hover:bg-slate-800 transition-all shadow-md"
                >
                  <Edit3 className="w-4 h-4" /> <span>Create Post</span>
                </button>
              </div>
            )}
          </div>
          
          <SidebarFavorites db={db} user={user} onNavigate={onNavigate} sidebarOpen={sidebarOpen} currentModule="board" />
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

        {/* --- 우측 메인 콘텐츠 영역 --- */}
        <main className={`flex-1 relative overflow-hidden flex flex-col transition-all duration-300 ${!sidebarOpen ? 'md:ml-12' : ''}`}>
          
          {/* 상태 A: 아무 글도 선택하지 않고, 전체 게시글이나 특정 폴더를 보고 있을 때 */}
          {!activePost && (
            <div className="p-4 md:p-8 lg:p-10 overflow-y-auto no-scrollbar w-full h-full">
              <div className="w-full max-w-4xl mx-auto">
                {/* 상단 섹션 헤더 독 — 매트 다크 티타늄 패널로 하단 문서 카드들과 확실히 분리 */}
                <div className="relative overflow-hidden flex flex-wrap items-end justify-between gap-4 mb-6 md:mb-7 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-white px-5 py-5 md:px-7 md:py-6 rounded-2xl border border-slate-700/80 shadow-[0_16px_36px_-10px_rgba(15,23,42,0.28)]">
                  {/* 미세한 상단 메탈릭 헤어라인 광택 */}
                  <div className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent" />

                  <div className="min-w-0">
                    <div className="flex items-center space-x-2 mb-2">
                      <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold bg-white/10 text-slate-200 border border-white/15 px-2.5 py-0.5 rounded-full tracking-wider uppercase">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.7)]" />
                        ARCHIVE
                      </span>
                      <span className="text-xs font-semibold text-slate-400 truncate">{activeLargeName}</span>
                    </div>
                    <div className="flex items-baseline space-x-2.5">
                      <h2 className="text-xl md:text-2xl font-extrabold text-white tracking-tight truncate">
                        {activeMediumId === 'All'
                          ? 'All Posts'
                          : activeMediumId === 'Uncategorized'
                          ? '미분류'
                          : (mediumCats.find(m => m.id === activeMediumId)?.name ? mediumCats.find(m => m.id === activeMediumId).name : '폴더')}
                      </h2>
                      <span className="text-xs md:text-sm font-bold text-slate-300 bg-white/10 px-2.5 py-0.5 rounded-full border border-white/10 tabular-nums shrink-0">
                        {filteredPosts.length}건
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center space-x-2 shrink-0">
                    {filteredPosts.length > 0 && (
                      <button
                        type="button"
                        disabled={Boolean(exportingPdfKey)}
                        onClick={handleExportBulkPdf}
                        className="bg-white hover:bg-slate-100 text-slate-900 text-xs font-bold px-3.5 py-2.5 rounded-xl shadow-sm flex items-center transition-all disabled:opacity-50"
                        title="현재 목록의 모든 문서를 표지·목차가 포함된 하나의 PDF 핸드북으로 저장합니다"
                      >
                        <Download className="w-3.5 h-3.5 mr-1.5 text-slate-700" />
                        <span>{exportingPdfKey === 'bulk' ? 'PDF 준비중...' : `전체 PDF 저장 (${filteredPosts.length})`}</span>
                      </button>
                    )}
                    {user?.role !== 'viewer' && (
                      <button
                        onClick={() => setShowModal({ type: 'post_add', targetId: (activeMediumId === 'All' ? null : (activeMediumId === 'Uncategorized' ? null : activeMediumId)) })}
                        className="md:hidden bg-white/15 hover:bg-white/25 text-white border border-white/20 text-xs font-bold px-3 py-2.5 rounded-xl flex items-center shrink-0 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5 mr-1" /> 글쓰기
                      </button>
                    )}
                  </div>
                </div>

                {/* 게시글 카드 리스트 */}
                {filteredPosts.length === 0 ? (
                  <div className="bg-white/75 backdrop-blur-xl border border-white/90 rounded-2xl py-16 px-6 text-center shadow-[0_8px_24px_rgba(15,23,42,0.03)]">
                    <FileText className="w-9 h-9 text-slate-300 mx-auto mb-3" strokeWidth={1.5} />
                    <p className="text-sm font-bold text-slate-600 mb-1">표시할 문서가 없습니다.</p>
                    <p className="text-xs text-slate-400 font-medium">새 게시글을 작성하거나 검색어를 변경해 보세요.</p>
                  </div>
                ) : (
                  <div className="flex flex-col space-y-3 pb-8">
                    {filteredPosts.map(post => {
                      const foundFolder = mediumCats.find(m => m.id === post.mediumId);
                      const parentFolder = foundFolder ? foundFolder.name : '미분류';
                      const { snippet, imgCount } = extractPostPreview(post.content);
                      const dateLabel = formatPdfDate(post.updatedAt ? post.updatedAt : post.createdAt);
                      const authorLabel = post.authorName ? post.authorName : '';

                      return (
                        <div 
                          key={post.id}
                          onClick={() => { setActivePost(post); setIsEditing(false); }}
                          className="bg-white/95 backdrop-blur-md px-5 py-4 md:px-6 md:py-4.5 rounded-2xl border border-slate-200/90 shadow-[0_2px_10px_rgba(15,23,42,0.03)] hover:bg-white hover:border-slate-300 hover:shadow-[0_12px_28px_rgba(15,23,42,0.07)] hover:-translate-y-0.5 transition-all duration-200 cursor-pointer group flex items-center justify-between gap-4"
                        >
                          <div className="flex flex-col min-w-0 flex-1">
                            {/* 상단 메타 칩 라인 */}
                            <div className="flex flex-wrap items-center gap-1.5 mb-2">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200/80 text-[10.5px] font-bold text-slate-600">
                                <Folder className="w-2.5 h-2.5 mr-1 text-slate-400 shrink-0" />
                                <span className="truncate max-w-[140px]">{parentFolder}</span>
                              </span>

                              {imgCount > 0 && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200/70 text-[10.5px] font-semibold text-slate-500 tabular-nums">
                                  <ImagePlus className="w-2.5 h-2.5 mr-1 text-slate-400 shrink-0" />
                                  사진 {imgCount}
                                </span>
                              )}

                              {(authorLabel ? true : Boolean(dateLabel)) && (
                                <span className="text-[11px] font-normal text-slate-400 flex items-center gap-1.5 ml-1">
                                  {authorLabel && (
                                    <span className="inline-flex items-center gap-0.5">
                                      <User className="w-2.5 h-2.5 text-slate-300" />
                                      {authorLabel}
                                    </span>
                                  )}
                                  {authorLabel && dateLabel && <span className="text-slate-300">·</span>}
                                  {dateLabel && (
                                    <span className="inline-flex items-center gap-0.5 font-mono text-[10.5px]">
                                      <Calendar className="w-2.5 h-2.5 text-slate-300" />
                                      {dateLabel}
                                    </span>
                                  )}
                                </span>
                              )}
                            </div>

                            {/* 제목 — 큼직하고 묵직하게 시선 고정 (16~17px, Extrabold, 딥 슬레이트) */}
                            <h3 className="text-base md:text-[17px] font-extrabold text-slate-900 leading-snug tracking-tight truncate group-hover:text-black">
                              {post.title}
                            </h3>

                            {/* 본문 첫 줄 미리보기 — 크기를 낮추고 색을 연하게 빼서 제목과 확실히 위계 분리 */}
                            {snippet && (
                              <p className="text-xs text-slate-400 font-normal leading-relaxed truncate mt-1.5">
                                {snippet}
                              </p>
                            )}
                          </div>

                          {/* 우측 단건 PDF 버튼 & 화살표 */}
                          <div className="flex items-center space-x-2 shrink-0">
                            <button
                              type="button"
                              disabled={Boolean(exportingPdfKey)}
                              onClick={(e) => handleExportSinglePdf(post, e)}
                              className="md:opacity-0 md:group-hover:opacity-100 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-900 text-slate-600 hover:text-white border border-slate-200/90 hover:border-slate-900 text-[11px] font-bold flex items-center transition-all"
                              title="이 문서만 PDF로 저장"
                            >
                              <Download className="w-3 h-3 mr-1" />
                              <span>{exportingPdfKey === post.id ? '...' : 'PDF'}</span>
                            </button>
                            <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-slate-800 group-hover:translate-x-0.5 transition-all shrink-0" />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 상태 B: 특정 게시글을 선택해서 읽거나 편집할 때 (리더 / 에디터 뷰) */}
          {activePost && (
            <PostEditorViewer 
              key={activePost.id}
              post={activePost}
              isEditing={isEditing} 
              setIsEditing={setIsEditing} 
              onClose={() => checkPendingLeave(() => setActivePost(null))}
              onDelete={() => handleDeletePost(activePost.id)}
              onExportPdf={(p) => handleExportSinglePdf(p)}
              isExportingPdf={exportingPdfKey === activePost.id}
              currentUser={user}
              db={db}
              mediumCats={mediumCats}
            />
          )}
        </main>
      </div>

      {/* ✅ 보드 삭제 확인 모달 */}
      {deleteTargetId && (
        <div className="fixed inset-0 bg-gray-900/40 backdrop-blur-md z-[130] flex items-center justify-center animate-fast-fade p-4">
          <div className="bg-white/60 backdrop-blur-2xl rounded-3xl shadow-[0_30px_60px_-15px_rgba(0,0,0,0.3)] p-8 w-full max-w-[380px] border border-white/60 relative overflow-hidden flex flex-col animate-scale-up text-center">
            <div className="absolute -top-24 -right-24 w-48 h-48 bg-red-500/20 rounded-full blur-3xl pointer-events-none"></div>
            <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto mb-5 shadow-sm border border-red-100 backdrop-blur-sm relative z-10">
              <Trash2 className="w-8 h-8"/>
            </div>
            <h3 className="text-xl font-bold text-gray-800 mb-2 relative z-10 tracking-tight">보드 삭제</h3>
            <p className="text-sm text-gray-500 mb-8 relative z-10 font-medium leading-relaxed">이 보드를 정말 삭제하시겠습니까?<br/>내부의 모든 문서가 함께 삭제됩니다.</p>
            <div className="flex space-x-3 relative z-10">
              <button onClick={() => setDeleteTargetId(null)} className="flex-1 bg-white/70 backdrop-blur-sm text-gray-600 text-sm font-bold py-3.5 rounded-2xl hover:bg-white transition-colors border border-white/60 shadow-sm">취소</button>
              <button onClick={executeDeleteLarge} className="flex-1 bg-red-500/90 backdrop-blur-sm text-white text-sm font-bold py-3.5 rounded-2xl hover:bg-red-600 transition-colors shadow-md border border-red-500 hover:shadow-lg">삭제</button>
            </div>
          </div>
        </div>
      )}

      {/* ✅ 신설된 게시글(문서) 전용 삭제 확인 시네마틱 모달 */}
      {postDeleteTargetId && (
        <div className="fixed inset-0 bg-gray-900/40 backdrop-blur-md z-[140] flex items-center justify-center animate-fast-fade p-4">
          <div className="bg-white/60 backdrop-blur-2xl rounded-3xl shadow-[0_30px_60px_-15px_rgba(0,0,0,0.3)] p-8 w-full max-w-[380px] flex flex-col relative text-center animate-scale-up">
            <div className="absolute -top-24 -right-24 w-48 h-48 bg-red-500/10 rounded-full blur-3xl pointer-events-none"></div>
            <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto mb-5 shadow-sm border border-red-100/50 backdrop-blur-sm relative z-10">
              <Trash2 className="w-7 h-7"/>
            </div>
            <h3 className="text-xl font-bold text-gray-800 mb-2 relative z-10 tracking-tight">게시글 삭제</h3>
            <p className="text-sm text-gray-500 mb-8 relative z-10 font-medium leading-relaxed">이 문서를 정말 삭제하시겠습니까?<br/>삭제된 데이터는 복구할 수 없습니다.</p>
            <div className="flex space-x-3 relative z-10">
              <button type="button" onClick={() => setPostDeleteTargetId(null)} className="flex-1 bg-white/70 backdrop-blur-sm text-gray-600 text-sm font-bold py-3.5 rounded-2xl hover:bg-white transition-colors border border-white/60 shadow-sm">취소</button>
              <button type="button" onClick={executeDeletePost} className="flex-1 bg-red-500/90 backdrop-blur-sm text-white text-sm font-bold py-3.5 rounded-2xl hover:bg-red-600 transition-colors shadow-md border border-red-500 hover:shadow-lg">삭제</button>
            </div>
          </div>
        </div>
      )}
      
      {/* ✅ 폴더 삭제 확인 시네마틱 모달 */}
      {deleteMediumTargetId && (
        <div className="fixed inset-0 bg-gray-900/40 backdrop-blur-md z-[130] flex items-center justify-center animate-fast-fade p-4">
          <div className="bg-white/60 backdrop-blur-2xl rounded-3xl shadow-[0_30px_60px_-15px_rgba(0,0,0,0.3)] p-8 w-full max-w-[380px] flex flex-col relative text-center animate-scale-up">
            <div className="absolute -top-24 -right-24 w-48 h-48 bg-red-500/10 rounded-full blur-3xl pointer-events-none"></div>
            <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto mb-5 shadow-sm border border-red-100/50 backdrop-blur-sm relative z-10">
              <Trash2 className="w-7 h-7"/>
            </div>
            <h3 className="text-xl font-bold text-gray-800 mb-2 relative z-10 tracking-tight">폴더 삭제</h3>
            <p className="text-sm text-gray-500 mb-8 relative z-10 font-medium leading-relaxed">이 폴더를 정말 삭제하시겠습니까?<br/>내부의 게시글은 '미분류'로 이동됩니다.</p>
            <div className="flex space-x-3 relative z-10">
              <button type="button" onClick={() => setDeleteMediumTargetId(null)} className="flex-1 bg-white/70 backdrop-blur-sm text-gray-600 text-sm font-bold py-3.5 rounded-2xl hover:bg-white transition-colors border border-white/60 shadow-sm">취소</button>
              <button type="button" onClick={executeDeleteMedium} className="flex-1 bg-red-500/90 backdrop-blur-sm text-white text-sm font-bold py-3.5 rounded-2xl hover:bg-red-600 transition-colors shadow-md border border-red-500 hover:shadow-lg">삭제</button>
            </div>
          </div>
        </div>
      )}
      
      {/* ✅ 생성/수정/글쓰기 모달 */}
      {showModal.type && (
        <div className="fixed inset-0 bg-gray-900/40 backdrop-blur-md z-[120] flex items-center justify-center animate-fast-fade p-4">
          <div className="bg-white/60 backdrop-blur-2xl rounded-3xl shadow-[0_30px_60px_-15px_rgba(0,0,0,0.3)] p-8 w-full max-w-[420px] relative flex flex-col animate-scale-up">
            <div className="absolute -top-24 -right-24 w-48 h-48 bg-blue-500/20 rounded-full blur-3xl pointer-events-none"></div>
            <div className="flex items-center mb-6 relative z-10">
              <div className="w-12 h-12 bg-white/80 text-gray-700 rounded-2xl flex items-center justify-center mr-4 shadow-sm border border-white/50 backdrop-blur-sm">
                {showModal.type === 'large' || showModal.type === 'edit_large' ? <LayoutDashboard className="w-6 h-6"/> : showModal.type === 'medium' || showModal.type === 'edit_medium' ? <Folder className="w-6 h-6"/> : <FileText className="w-6 h-6"/>}
              </div>
              <div>
                <h3 className="text-xl font-bold text-gray-800 tracking-tight">
                  {showModal.type === 'large' ? '새 보드 생성' : showModal.type === 'edit_large' ? '보드 이름 수정' : showModal.type === 'medium' ? '새 폴더 생성' : showModal.type === 'edit_medium' ? '폴더 이름 수정' : '새 게시글 작성'}
                </h3>
                <p className="text-xs text-gray-500 mt-1 font-medium">분류 및 정보를 입력해 주세요.</p>
              </div>
            </div>
              <form id="boardCreateForm" onSubmit={handleCreateSubmit} className="relative z-10 space-y-4">
                {showModal.type === 'post_add' ? (
                  <>
                    {/* 게시글 제목 */}
                    <div>
                      <label className="text-xs font-bold text-gray-500 mb-1.5 block">게시글 제목</label>
                      <input 
                        type="text" autoFocus value={inputText} onChange={(e) => setInputText(e.target.value)}
                        placeholder="제목을 입력하세요..."
                        className="w-full bg-white/50 border border-white/60 text-gray-800 text-sm font-medium rounded-2xl px-4 py-3.5 outline-none focus:bg-white/80 focus:border-blue-400 focus:ring-4 focus:ring-blue-400/20 caret-blue-600 transition-all duration-300 shadow-inner placeholder:text-gray-400"
                      />
                    </div>

                    {/* ✅ 커스텀 시네마틱 드롭다운 */}
                    <div className="relative z-20">
                      <label className="text-xs font-bold text-gray-500 mb-1.5 block">카테고리 선택</label>
                      <div className="flex items-center space-x-2 mb-2">
                        
                        <div className="relative flex-1">
                          {/* 투명 백드롭 */}
                          {isDropdownOpen && !isCreatingNewCat && (
                            <div className="fixed inset-0 z-40" onClick={() => setIsDropdownOpen(false)}></div>
                          )}
                          
                          <button
                            type="button"
                            disabled={isCreatingNewCat}
                            onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                            className={`w-full flex items-center justify-between bg-white/50 border border-white/60 text-gray-800 text-sm font-medium rounded-2xl px-4 py-3.5 outline-none transition-all ${isCreatingNewCat ? 'opacity-50 cursor-not-allowed' : 'hover:bg-white/80 focus:border-blue-400 focus:ring-4 focus:ring-blue-400/20 shadow-inner'}`}
                          >
                            <span className="truncate pr-2">
                              {mediumCats.length === 0 ? '지정 가능한 폴더 없음' : (mediumCats.find(c => c.id === selectedMediumId)?.name || '카테고리 선택')}
                            </span>
                            <ChevronDown className={`w-4 h-4 text-gray-500 transition-transform duration-300 shrink-0 ${isDropdownOpen ? 'rotate-180' : ''}`} />
                          </button>

                          {/* 드롭다운 메뉴 리스트 */}
                          <div className={`absolute left-0 right-0 top-full mt-2 bg-white/80 backdrop-blur-xl border border-white/60 rounded-2xl shadow-[0_15px_40px_-10px_rgba(0,0,0,0.15)] overflow-hidden transition-all duration-300 z-50 origin-top ${isDropdownOpen && !isCreatingNewCat ? 'opacity-100 scale-100 visible' : 'opacity-0 scale-95 invisible pointer-events-none'}`}>
                            <div className="max-h-48 overflow-y-auto no-scrollbar py-2">
                              {mediumCats.map(cat => (
                                <div
                                  key={cat.id}
                                  onClick={() => { setSelectedMediumId(cat.id); setIsDropdownOpen(false); }}
                                  className={`px-4 py-2.5 text-sm cursor-pointer transition-colors flex items-center space-x-2 ${selectedMediumId === cat.id ? 'bg-blue-50/80 text-blue-700 font-bold' : 'text-gray-700 hover:bg-white hover:text-gray-900 font-medium'}`}
                                >
                                  <Folder className={`w-4 h-4 ${selectedMediumId === cat.id ? 'text-blue-500' : 'text-gray-400'}`} />
                                  <span className="truncate">{cat.name}</span>
                                </div>
                              ))}
                              {mediumCats.length === 0 && (
                                <div className="px-4 py-3 text-sm text-gray-500 font-medium text-center">폴더가 없습니다.</div>
                              )}
                            </div>
                          </div>
                        </div>

                        <button type="button" onClick={() => setIsCreatingNewCat(!isCreatingNewCat)} className={`px-4 py-3.5 text-xs font-bold rounded-2xl border transition-all shrink-0 ${isCreatingNewCat ? 'bg-blue-600 text-white border-blue-600 shadow-sm' : 'bg-white/70 text-gray-600 border-white/60 hover:bg-white'}`}> {isCreatingNewCat ? '기존 폴더' : '직접 생성'} </button>
                      </div>
                      
                      {isCreatingNewCat && (
                        <input type="text" value={newCategoryName} onChange={(e) => setNewCategoryName(e.target.value)} maxLength={15} placeholder="새 폴더 이름 입력..." className="w-full bg-white/50 border border-white/60 text-gray-800 text-sm font-medium rounded-2xl px-4 py-3 outline-none focus:bg-white/80 focus:border-blue-400 focus:ring-4 focus:ring-blue-400/20 caret-blue-600 shadow-inner placeholder:text-gray-400 animate-fast-fade" />
                      )}
                    </div>
                  </>
                ) : (
                  <input type="text" autoFocus value={inputText} onChange={(e) => setInputText(e.target.value)} maxLength={15} placeholder="이름을 입력하세요..." className="w-full bg-white/50 border border-white/60 text-gray-800 text-sm font-medium rounded-2xl px-4 py-4 outline-none focus:bg-white/80 focus:border-blue-400 focus:ring-4 focus:ring-blue-400/20 caret-blue-600 transition-all duration-300 shadow-inner placeholder:text-gray-400" />
                )}
                <div className="flex space-x-3 mt-8">
                  <button type="button" onClick={() => { setInputText(''); setNewCategoryName(''); setIsDropdownOpen(false); setShowModal({ type: null, targetId: null }); }} className="flex-1 bg-white/70 backdrop-blur-sm text-gray-600 text-sm font-bold py-3.5 rounded-2xl hover:bg-white hover:text-gray-800 transition-colors border border-white/60 shadow-sm">취소</button>
                  <button 
                    type="submit" 
                    disabled={showModal.type === 'post_add' ? (!inputText.trim() || (isCreatingNewCat && !newCategoryName.trim())) : !inputText.trim()}
                    className={`flex-1 text-sm font-bold py-3.5 rounded-2xl transition-all shadow-md border ${(showModal.type === 'post_add' ? (!inputText.trim() || (isCreatingNewCat && !newCategoryName.trim())) : !inputText.trim()) ? 'bg-gray-400/50 text-gray-200 border-gray-400/30 cursor-not-allowed opacity-60' : 'bg-gray-900/90 backdrop-blur-sm text-white border-gray-800 hover:bg-black hover:shadow-lg'}`}
                  >
                    확인
                  </button>
                </div>
              </form>
          </div>
        </div>
      )}

      {/* ✅ [신설] 저장하지 않고 이탈 시 발생하는 미니 시네마틱 경고 모달 */}
      {showLeaveConfirm && (
        <div className="fixed inset-0 bg-gray-900/40 backdrop-blur-md z-[200] flex items-center justify-center animate-fast-fade p-4">
          <div className="bg-white/60 backdrop-blur-2xl rounded-3xl shadow-[0_25px_50px_-12px_rgba(0,0,0,0.25)] p-6 w-full max-w-[340px] flex flex-col relative text-center animate-scale-up">
            <div className="w-12 h-12 bg-amber-50 text-amber-500 rounded-full flex items-center justify-center mx-auto mb-4 border border-amber-100/50 backdrop-blur-sm shadow-sm">
              <AlertCircle className="w-6 h-6"/>
            </div>
            <h3 className="text-lg font-bold text-gray-800 mb-1 tracking-tight">변경사항 저장 안 됨</h3>
            <p className="text-xs text-gray-500 mb-6 font-medium leading-relaxed">수정한 내용이 저장되지 않았습니다.<br/>정말 편집을 취소하고 이동하시겠습니까?</p>
            <div className="flex space-x-2.5">
              <button type="button" onClick={() => { setShowLeaveConfirm(false); setPendingLeaveAction(null); }} className="flex-1 bg-white/70 text-gray-600 text-xs font-bold py-2.5 rounded-xl hover:bg-white transition-colors border border-white/60 shadow-sm">계속 편집</button>
              <button type="button" onClick={() => { setIsEditing(false); setShowLeaveConfirm(false); if (pendingLeaveAction) pendingLeaveAction(); setPendingLeaveAction(null); }} className="flex-1 bg-amber-500 text-white text-xs font-bold py-2.5 rounded-xl hover:bg-amber-600 transition-colors shadow-md border border-amber-500">저장 안함</button>
            </div>
          </div>
        </div>
      )}
      
    </div>
  );
};

  // --- 서브 컴포넌트: 게시글 읽기 및 플로팅 에디터 ---
  const PostEditorViewer = ({ post, isEditing, setIsEditing, onClose, onDelete, onExportPdf, isExportingPdf, currentUser, db, mediumCats }) => {
  const contentRef = useRef(null);
  const [localTitle, setLocalTitle] = useState(post.title);
  const [localMediumId, setLocalMediumId] = useState(post.mediumId || 'Uncategorized');
  const [isFolderDropdownOpen, setIsFolderDropdownOpen] = useState(false);
  const isAuthor = currentUser?.role !== 'viewer' && (currentUser?.id === post.authorId || currentUser?.email === post.authorId);

  // ✅ [추가됨] 폰트, 색상 등 드롭다운 메뉴가 열려있는지 기억하는 상태값
  const [activeMenu, setActiveMenu] = useState(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // ✅ [시네마틱 뷰어 1] 클릭한 이미지의 URL을 담는 상태 및 ESC 키로 닫는 이벤트 추가
  const [viewingImage, setViewingImage] = useState(null);

  useEffect(() => {
    const handleKeyDown = (e) => { if (e.key === 'Escape') setViewingImage(null); };
    if (viewingImage) window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [viewingImage]);

  // ✅ [이미지 로딩 최적화] 기존에 작성된 무거운 사진들이 뚝뚝 끊기며 뜨는 것을 방지하고, 로딩 완료 시 부드럽게 나타나도록 처리합니다.
  useEffect(() => {
    if (contentRef.current && !isEditing) {
      const images = contentRef.current.querySelectorAll('img');
      images.forEach(img => {
        if (!img.complete) {
          img.style.opacity = '0';
          img.style.transition = 'opacity 0.5s ease-in-out';
          img.onload = () => { img.style.opacity = '1'; };
        }
      });
    }
  }, [post.content, isEditing]);

  // 로딩 상태, 파일 선택기(ref), 모바일 포커스 유실 방어용 커서 저장소(savedRangeRef)
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef(null);
  const savedRangeRef = useRef(null);

  const saveEditorSelection = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && contentRef.current && contentRef.current.contains(sel.anchorNode)) {
      savedRangeRef.current = sel.getRangeAt(0).cloneRange();
    }
  };

  const handleImageUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setIsUploading(true);
    const isMultiple = files.length > 1;

    // 1. 사진 비율 계산 + Canvas 자동 압축 (모바일 HEIC/특수 포맷 디코딩 실패 시 원본 파일 안전 폴백)
    const getImageRatioAndUrl = (file, idx) => new Promise((resolve) => {
      const safeBaseName = (file.name || `photo_${idx}`).replace(/[^a-zA-Z0-9._-]/g, '_');
      const uniqueId = `img_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 9)}`;
      const localUrl = URL.createObjectURL(file);
      const img = new Image();

      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          const MAX_WIDTH = 1200;
          let width = img.naturalWidth || 800;
          let height = img.naturalHeight || 600;

          if (width > MAX_WIDTH) {
            height = Math.round((height * MAX_WIDTH) / width);
            width = MAX_WIDTH;
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);

          canvas.toBlob((blob) => {
            if (!blob) {
              // toBlob이 null을 반환하면 원본 파일 그대로 사용
              resolve({ file, safeName: safeBaseName, id: uniqueId, localUrl, ratio: width / height });
              return;
            }
            const jpgName = safeBaseName.replace(/\.[^/.]+$/, "") + ".jpg";
            let compressedFile;
            try {
              compressedFile = new File([blob], jpgName, { type: 'image/jpeg', lastModified: Date.now() });
            } catch {
              // 일부 구형 모바일 WebView에서 File 생성자 미지원 시 Blob에 name 부여
              compressedFile = blob;
              compressedFile.name = jpgName;
            }
            const compressedUrl = URL.createObjectURL(compressedFile);
            URL.revokeObjectURL(localUrl);

            resolve({
              file: compressedFile,
              safeName: jpgName,
              id: uniqueId,
              localUrl: compressedUrl,
              ratio: width / height
            });
          }, 'image/jpeg', 0.8);
        } catch {
          resolve({ file, safeName: safeBaseName, id: uniqueId, localUrl, ratio: 1 });
        }
      };

      img.onerror = () => {
        // 모바일 브라우저가 캔버스로 그릴 수 없는 포맷(HEIC 등)일 때도 멈추지 않고 원본 업로드
        resolve({ file, safeName: safeBaseName, id: uniqueId, localUrl, ratio: 1 });
      };

      img.src = localUrl;
    });

    const tempImages = await Promise.all(files.map((f, idx) => getImageRatioAndUrl(f, idx)));

    // 2. 에디터에 삽입할 HTML 조립
    let imgHtml = '';
    if (isMultiple) {
      imgHtml = `<div style="display: flex; flex-direction: row; gap: 8px; margin: 10px 0; width: 100%;">`;
      tempImages.forEach(img => {
        imgHtml += `<div style="flex: ${img.ratio} 1 0%; min-width: 0; display: flex; flex-direction: column; justify-content: center;">
          <img id="${img.id}" src="${img.localUrl}" style="width: 100%; height: auto; display: block; border-radius: 8px; opacity: 0.5; transition: opacity 0.3s ease-in-out;" alt="업로드 중..." />
        </div>`;
      });
      imgHtml += `</div><p><br></p>`;
    } else {
      imgHtml = `<img id="${tempImages[0].id}" src="${tempImages[0].localUrl}" style="max-width: 100%; height: auto; border-radius: 8px; margin: 10px 0; opacity: 0.5; transition: opacity 0.3s ease-in-out;" alt="업로드 중..." /><p><br></p>`;
    }

    // 3. 모바일 갤러리 복귀 후 포커스가 풀려도 100% 에디터 내부에 삽입하는 DOM Range 직접 주입 로직
    if (contentRef.current) {
      contentRef.current.focus();
      const tempWrapper = document.createElement('div');
      tempWrapper.innerHTML = imgHtml;
      const frag = document.createDocumentFragment();
      let lastInsertedNode = null;
      while (tempWrapper.firstChild) {
        lastInsertedNode = tempWrapper.firstChild;
        frag.appendChild(lastInsertedNode);
      }

      const sel = window.getSelection();
      let targetRange = null;

      if (savedRangeRef.current && contentRef.current.contains(savedRangeRef.current.commonAncestorContainer)) {
        targetRange = savedRangeRef.current;
      } else if (sel && sel.rangeCount > 0 && contentRef.current.contains(sel.anchorNode)) {
        targetRange = sel.getRangeAt(0);
      }

      if (targetRange) {
        targetRange.deleteContents();
        targetRange.insertNode(frag);
        if (lastInsertedNode && sel) {
          const newRange = document.createRange();
          newRange.setStartAfter(lastInsertedNode);
          newRange.collapse(true);
          sel.removeAllRanges();
          sel.addRange(newRange);
          savedRangeRef.current = newRange.cloneRange();
        }
      } else {
        // 커서가 아예 없던 상태에서 바로 사진부터 첨부한 경우 에디터 맨 끝에 안전하게 추가
        contentRef.current.appendChild(frag);
      }
    }

    try {
      // 4. Firebase Storage 병렬 업로드 (특수문자/한글 인코딩 충돌 없는 안전한 파일명 + contentType 명시)
      await Promise.all(tempImages.map(async (img, idx) => {
        const fileName = `board_images/${Date.now()}_${idx}_${img.safeName}`;
        const imageRef = ref(storage, fileName);
        const metadata = { contentType: img.file.type || 'image/jpeg' };
        await uploadBytes(imageRef, img.file, metadata);
        const imageUrl = await getDownloadURL(imageRef);

        const uploadedImg = contentRef.current?.querySelector(`#${img.id}`);
        if (uploadedImg) {
          uploadedImg.src = imageUrl;
          uploadedImg.style.opacity = '1';
          uploadedImg.removeAttribute('id');
        }
      }));
    } catch (error) {
      console.error("이미지 업로드 실패 상세 원인:", error);
      alert(`일부 이미지 업로드에 실패했습니다. (${error?.code || error?.message || '알 수 없는 오류'})`);
      tempImages.forEach(img => {
        const failedImg = contentRef.current?.querySelector(`#${img.id}`);
        if (failedImg) {
          if (isMultiple && failedImg.parentElement) failedImg.parentElement.remove();
          else failedImg.remove();
        }
      });
    } finally {
      setIsUploading(false);
      tempImages.forEach(img => URL.revokeObjectURL(img.localUrl));
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // ✅ [변경됨] 버튼을 누르면 기능이 실행되고, 열려있던 드롭다운 메뉴를 자동으로 닫아줍니다.
  const execCmd = (cmd, arg = null) => {
    document.execCommand(cmd, false, arg);
    contentRef.current?.focus();
    setActiveMenu(null); 
  };

  const handleSave = async () => {
    if (!isAuthor) return;
    const finalContent = contentRef.current ? contentRef.current.innerHTML : post.content;
    await updateDoc(doc(db, 'boardPosts', post.id), { title: localTitle, content: finalContent, mediumId: localMediumId, updatedAt: serverTimestamp() });
    setIsEditing(false);
  };

  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden bg-transparent">
      
      {/* 실제 스크롤되는 영역 */}
      <div className="flex-1 overflow-y-auto no-scrollbar p-3 sm:p-6 lg:p-12 pb-24 md:pb-12 flex flex-col items-center">
        
        {/* A4 용지 페이퍼 영역 */}
        <div className="w-full max-w-[850px] bg-white rounded-2xl md:rounded-3xl shadow-[0_20px_50px_rgba(0,0,0,0.08)] border border-gray-200/60 flex flex-col shrink-0 min-h-[calc(100dvh-180px)] md:min-h-[calc(100vh-160px)]">
          
          {/* 시네마틱 헤더 */}
          <div className="min-h-[56px] md:h-16 px-3.5 md:px-6 py-2 md:py-0 flex justify-between items-center gap-2 bg-slate-50/90 backdrop-blur-md border-b border-slate-200/80 shrink-0 rounded-t-2xl md:rounded-t-3xl relative z-10">
            <div className="flex items-center space-x-2 md:space-x-3.5 min-w-0">
              <button onClick={onClose} className="flex items-center text-slate-500 hover:text-slate-900 font-bold transition-colors group px-1.5 md:px-2.5 py-1.5 rounded-xl hover:bg-slate-200/60 shrink-0">
                <ChevronLeft className="w-4 h-4 md:w-5 md:h-5 mr-0.5 transition-transform group-hover:-translate-x-0.5"/> 
                <span className="text-xs md:text-sm whitespace-nowrap">목록</span>
              </button>
              
              {/* 게시글 폴더(카테고리) 이동 드롭다운 */}
              {isEditing ? (
                <div className="relative min-w-0">
                  {isFolderDropdownOpen && <div className="fixed inset-0 z-40" onClick={() => setIsFolderDropdownOpen(false)}></div>}
                  <button onClick={() => setIsFolderDropdownOpen(!isFolderDropdownOpen)} className="flex items-center space-x-1.5 md:space-x-2 bg-white border border-slate-200/90 px-2.5 md:px-3 py-1.5 rounded-xl text-xs font-bold text-slate-800 hover:bg-slate-50 transition-colors shadow-2xs relative z-50">
                    <Folder className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span className="max-w-[80px] md:max-w-[110px] truncate">{mediumCats.find(c => c.id === localMediumId)?.name ? mediumCats.find(c => c.id === localMediumId).name : '미분류'}</span>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </button>
                  {isFolderDropdownOpen && (
                    <div className="absolute top-full mt-1.5 left-0 w-44 md:w-48 bg-white/95 backdrop-blur-xl border border-slate-200/90 rounded-xl shadow-[0_12px_32px_rgba(15,23,42,0.12)] py-1.5 z-50 animate-fast-fade">
                      <div className="max-h-48 overflow-y-auto no-scrollbar">
                        <div onClick={() => { setLocalMediumId('Uncategorized'); setIsFolderDropdownOpen(false); }} className={`px-4 py-2 text-xs cursor-pointer transition-colors flex items-center space-x-2 ${localMediumId === 'Uncategorized' ? 'bg-slate-900/[0.06] text-slate-900 font-bold' : 'text-slate-600 hover:bg-slate-50 font-medium'}`}>
                          <Folder className="w-3.5 h-3.5 text-slate-400" /><span className="truncate">미분류</span>
                        </div>
                        {mediumCats.map(cat => (
                          <div key={cat.id} onClick={() => { setLocalMediumId(cat.id); setIsFolderDropdownOpen(false); }} className={`px-4 py-2 text-xs cursor-pointer transition-colors flex items-center space-x-2 ${localMediumId === cat.id ? 'bg-slate-900/[0.06] text-slate-900 font-bold' : 'text-slate-600 hover:bg-slate-50 font-medium'}`}>
                            <Folder className={`w-3.5 h-3.5 ${localMediumId === cat.id ? 'text-slate-800' : 'text-slate-400'}`} /><span className="truncate">{cat.name}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex items-center space-x-1.5 text-[11px] md:text-xs font-bold text-slate-700 bg-slate-900/[0.05] px-2.5 py-1 rounded-lg border border-slate-200/90 min-w-0">
                  <Folder className="w-3 h-3 md:w-3.5 md:h-3.5 text-slate-500 shrink-0" />
                  <span className="truncate max-w-[85px] sm:max-w-[160px]">{mediumCats.find(c => c.id === post.mediumId)?.name ? mediumCats.find(c => c.id === post.mediumId).name : '미분류'}</span>
                </div>
              )}
            </div>

            <div className="flex items-center space-x-1.5 md:space-x-2 shrink-0">
              {!isEditing && (
                <>
                  <button
                    type="button"
                    disabled={isExportingPdf}
                    onClick={() => onExportPdf && onExportPdf({ ...post, title: localTitle, mediumId: localMediumId, content: contentRef.current ? contentRef.current.innerHTML : post.content })}
                    className="text-slate-700 hover:text-white bg-white hover:bg-slate-900 border border-slate-200/90 hover:border-slate-900 px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center transition-all shadow-2xs whitespace-nowrap disabled:opacity-50"
                    title="PDF로 저장"
                  >
                    <Download className="w-3.5 h-3.5 md:mr-1.5" />
                    <span>{isExportingPdf ? '준비중...' : 'PDF'}</span>
                  </button>
                  <button 
                    type="button"
                    onClick={() => {
                      const shareUrl = `${window.location.origin}?boardPost=${post.id}&largeId=${post.largeId}`;
                      navigator.clipboard.writeText(shareUrl).then(() => {
                        setCopiedLink(true);
                        setTimeout(() => setCopiedLink(false), 2000);
                      });
                    }} 
                    className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center transition-all whitespace-nowrap ${
                      copiedLink
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200 shadow-2xs'
                        : 'bg-white hover:bg-slate-100 text-slate-600 hover:text-slate-900 border-slate-200/90 shadow-2xs'
                    }`}
                    title="게스트 열람 가능한 공유 링크 복사"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5 md:mr-1 text-emerald-600"/> : <Share2 className="w-3.5 h-3.5 md:mr-1.5"/>}
                    <span className="hidden sm:inline">{copiedLink ? '복사됨' : '링크 복사'}</span>
                  </button>
                </>
              )}

              {isAuthor && !isEditing && (
                <>
                  <div className="w-px h-3.5 bg-slate-200 mx-0.5 md:mx-1"></div>
                  <button onClick={() => setIsEditing(true)} className="text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 px-2 py-1.5 rounded-xl text-xs font-bold flex items-center transition-colors whitespace-nowrap"><Edit3 className="w-3.5 h-3.5 mr-1"/> 편집</button>
                  <button onClick={onDelete} className="text-slate-400 hover:text-red-600 hover:bg-red-50 px-2 py-1.5 rounded-xl text-xs font-bold flex items-center transition-colors whitespace-nowrap"><Trash2 className="w-3.5 h-3.5 mr-1"/> 삭제</button>
                </>
              )}
              {isAuthor && isEditing && (
                <button onClick={handleSave} className="bg-slate-900 text-white px-3.5 md:px-4 py-1.5 rounded-xl text-xs md:text-sm font-semibold hover:bg-slate-800 shadow-sm flex items-center transition-colors whitespace-nowrap"><Save className="w-3.5 h-3.5 md:w-4 md:h-4 mr-1.5"/> 저장</button>
              )}
              {!isAuthor && <span className="text-[11px] md:text-xs font-semibold text-slate-500 bg-slate-100 border border-slate-200/80 px-2.5 md:px-3 py-1 rounded-full whitespace-nowrap">읽기 전용 <span className="hidden sm:inline">({post.authorName})</span></span>}
            </div>
          </div>

          {/* 본문 영역 */}
          <div className="flex-1 px-5 py-6 sm:px-8 sm:py-10 md:px-10 md:py-12">
            {isEditing ? (
              <input type="text" value={localTitle} onChange={(e) => setLocalTitle(e.target.value)} className="w-full bg-transparent outline-none font-black text-2xl sm:text-3xl md:text-4xl text-gray-900 mb-5 md:mb-8 border-b border-dashed border-gray-300 pb-3 md:pb-4 focus:border-blue-500" placeholder="제목을 입력하세요" />
            ) : (
              <h1 className="font-black text-2xl sm:text-3xl md:text-4xl text-gray-900 mb-5 md:mb-8 pb-3 md:pb-4 border-b border-gray-100 break-words">{post.title}</h1>
            )}
            <div 
              ref={contentRef} 
              contentEditable={isEditing} 
              suppressContentEditableWarning 
              spellCheck={false} 
              onKeyUp={saveEditorSelection}
              onMouseUp={saveEditorSelection}
              onTouchEnd={saveEditorSelection}
              onBlur={saveEditorSelection}
              onClick={(e) => {
                if (!isEditing && e.target.tagName === 'IMG') {
                  setViewingImage(e.target.src);
                }
              }}
              data-placeholder={isEditing ? "내용을 작성하세요..." : ""} 
              className={`outline-none text-sm md:text-base leading-relaxed md:leading-loose min-h-[360px] md:min-h-[500px] text-gray-800 break-words ${isEditing ? 'cursor-text empty:before:content-[attr(data-placeholder)] empty:before:text-gray-300' : 'cursor-default'}`} 
              dangerouslySetInnerHTML={{ __html: post.content || '' }} 
            />
          </div>
        </div>
      </div>

      {/* ✅ 3. 에디터 툴바 (스크롤 영역 바깥에 absolute로 띄워서, 페이퍼 중앙 하단에 완벽 고정) */}
      {isEditing && (
        <div className="absolute bottom-4 md:bottom-8 left-1/2 -translate-x-1/2 z-50 pointer-events-auto max-w-[calc(100vw-16px)]">
          <div className="flex items-center space-x-0.5 sm:space-x-1 bg-white/85 md:bg-white/70 backdrop-blur-2xl px-2.5 sm:px-4 py-2 sm:py-2.5 rounded-full shadow-[0_15px_40px_rgba(0,0,0,0.15)] border border-white/60 animate-scale-up">            
            {/* 1. 폰트 글씨체 */}
            <div className="relative">
              <button type="button" onClick={() => setActiveMenu(activeMenu === 'font' ? null : 'font')} className={`p-1.5 rounded-xl transition-colors flex items-center ${activeMenu === 'font' ? 'bg-blue-100/70 text-blue-600' : 'hover:bg-white/60 text-gray-700'}`} title="글꼴">
                <span className="font-bold text-xs leading-none px-1">가</span><ChevronDown className="w-3 h-3 ml-0.5" />
              </button>
              {activeMenu === 'font' && (
                <div className="absolute bottom-full mb-3 left-0 w-32 bg-white/90 backdrop-blur-xl rounded-2xl shadow-xl border border-white/50 p-1.5 flex flex-col space-y-1 animate-scale-up origin-bottom">
                  <button type="button" onMouseDown={(e) => { e.preventDefault(); execCmd('fontName', 'Pretendard'); }} className="px-2 py-1.5 text-xs text-left hover:bg-blue-50 rounded-xl font-sans">기본 고딕</button>
                  <button type="button" onMouseDown={(e) => { e.preventDefault(); execCmd('fontName', 'serif'); }} className="px-2 py-1.5 text-xs text-left hover:bg-blue-50 rounded-xl font-serif">명조체</button>
                  <button type="button" onMouseDown={(e) => { e.preventDefault(); execCmd('fontName', 'monospace'); }} className="px-2 py-1.5 text-xs text-left hover:bg-blue-50 rounded-xl font-mono">고정폭</button>
                </div>
              )}
            </div>

            {/* 2. 폰트 크기 */}
            <div className="relative">
              <button type="button" onClick={() => setActiveMenu(activeMenu === 'size' ? null : 'size')} className={`p-1.5 rounded-xl transition-colors flex items-center ${activeMenu === 'size' ? 'bg-blue-100/70 text-blue-600' : 'hover:bg-white/60 text-gray-700'}`} title="크기">
                <Type className="w-3.5 h-3.5" /><ChevronDown className="w-3 h-3 ml-0.5" />
              </button>
              {activeMenu === 'size' && (
                <div className="absolute bottom-full mb-3 left-0 w-28 bg-white/90 backdrop-blur-xl rounded-2xl shadow-xl border border-white/50 p-1.5 flex flex-col space-y-1 animate-scale-up origin-bottom">
                  {[
                    { val: '1', label: '10px' }, { val: '2', label: '11px' }, { val: '3', label: '13px' },
                    { val: '4', label: '16px' }, { val: '5', label: '18px' }, { val: '6', label: '24px' }, { val: '7', label: '32px' }
                  ].map(s => (
                    <button type="button" key={s.val} onMouseDown={(e) => { e.preventDefault(); execCmd('fontSize', s.val); }} className="px-2 py-1.5 text-xs text-left hover:bg-blue-50 rounded-xl">{s.label}</button>
                  ))}
                </div>
              )}
            </div>

            {/* 3. 폰트 색상 */}
            <div className="relative">
              <button type="button" onClick={() => setActiveMenu(activeMenu === 'color' ? null : 'color')} className={`p-1.5 rounded-xl transition-colors flex items-center ${activeMenu === 'color' ? 'bg-blue-100/70 text-blue-600' : 'hover:bg-white/60 text-gray-700'}`} title="색상">
                <Palette className="w-3.5 h-3.5" /><ChevronDown className="w-3 h-3 ml-0.5" />
              </button>
              {activeMenu === 'color' && (
                <div className="absolute bottom-full mb-3 left-0 w-44 bg-white/90 backdrop-blur-xl rounded-2xl shadow-xl border border-white/50 p-2 grid grid-cols-4 gap-1.5 animate-scale-up origin-bottom">
                  {['#000000', '#4B5563', '#EF4444', '#F97316', '#F59E0B', '#10B981', '#3B82F6', '#8B5CF6', '#EC4899', '#6366F1', '#14B8A6', '#84CC16'].map(c => (
                    <button type="button" key={c} onMouseDown={(e) => { e.preventDefault(); execCmd('foreColor', c); }} className="w-6 h-6 rounded-full border border-gray-200/50 hover:scale-110 transition-transform shadow-sm" style={{ backgroundColor: c }}></button>
                  ))}
                </div>
              )}
            </div>

            <div className="w-px h-5 bg-gray-300/50 mx-1.5"></div>

            <button type="button" onMouseDown={(e) => { e.preventDefault(); execCmd('bold'); }} className="p-1.5 rounded-xl hover:bg-white/60 text-gray-700 transition-colors" title="굵게"><Bold className="w-3.5 h-3.5" /></button>
            <button type="button" onMouseDown={(e) => { e.preventDefault(); execCmd('italic'); }} className="p-1.5 rounded-xl hover:bg-white/60 text-gray-700 transition-colors" title="기울임"><Italic className="w-3.5 h-3.5" /></button>
            <button type="button" onMouseDown={(e) => { e.preventDefault(); execCmd('underline'); }} className="p-1.5 rounded-xl hover:bg-white/60 text-gray-700 transition-colors" title="밑줄"><Underline className="w-3.5 h-3.5" /></button>
            
            <div className="w-px h-5 bg-gray-300/50 mx-1.5"></div>

            <button type="button" onMouseDown={(e) => { e.preventDefault(); execCmd('formatBlock', '<h2>'); }} className="p-1.5 rounded-xl hover:bg-white/60 text-gray-700 transition-colors font-bold text-xs" title="소제목">H2</button>
            <button type="button" onMouseDown={(e) => { e.preventDefault(); execCmd('insertUnorderedList'); }} className="p-1.5 rounded-xl hover:bg-white/60 text-gray-700 transition-colors font-bold text-xs" title="글머리 기호">•</button>
            <button type="button" onMouseDown={(e) => { e.preventDefault(); execCmd('insertHorizontalRule'); }} className="p-1.5 rounded-xl hover:bg-white/60 text-gray-700 transition-colors" title="구분선 삽입"><Minus className="w-3.5 h-3.5" /></button>
            
            <div className="w-px h-5 bg-gray-300/50 mx-1.5"></div>

            {/* ✅ [이미지 업로드 3] 다중 선택(multiple)이 가능해진 파일 선택 창 */}
            <input 
              type="file" 
              accept="image/*" 
              multiple 
              ref={fileInputRef} 
              onChange={handleImageUpload} 
              className="hidden" 
            />
            <button 
              type="button" 
              onMouseDown={() => saveEditorSelection()}
              onTouchStart={() => saveEditorSelection()}
              onClick={() => fileInputRef.current?.click()} 
              className={`p-1.5 rounded-xl hover:bg-white/60 transition-colors ${isUploading ? 'text-blue-500 animate-pulse' : 'text-gray-700'}`} 
              title="이미지 첨부"
              disabled={isUploading}
            >
              <ImagePlus className="w-3.5 h-3.5" />
            </button>

</div>
        </div>
      )}

      {/* ✅ [시네마틱 뷰어 3] 이미지를 클릭했을 때 화면 전체를 덮는 다크 글래스모피즘 뷰어 */}
      {viewingImage && (
        <div 
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-md animate-fast-fade p-4 md:p-10 cursor-zoom-out"
          onClick={() => setViewingImage(null)}
        >
          {/* 우측 상단 닫기 버튼 */}
          <button 
            className="absolute top-6 right-6 md:top-10 md:right-10 p-2.5 bg-white/10 hover:bg-white/20 text-white rounded-full transition-all duration-300 backdrop-blur-lg hover:rotate-90 shadow-lg"
            title="닫기 (ESC)"
          >
            <X className="w-6 h-6" />
          </button>
          
          {/* 중앙 확대된 이미지 */}
          <img 
            src={viewingImage} 
            alt="Enlarged Viewer" 
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-full object-contain rounded-2xl shadow-[0_30px_60px_rgba(0,0,0,0.8)] animate-fast-fade cursor-default"
          />
        </div>
      )}

    </div>
  );
};
