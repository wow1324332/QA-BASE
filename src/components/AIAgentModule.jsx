import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Sparkles, LayoutDashboard, LogOut, Power, PanelLeft, Folder, FileText,
  Plus, Trash2, Upload, Check, Copy, X, AlertTriangle, CheckCircle2,
  Search, ChevronRight, ChevronLeft, Clock, ImagePlus, MonitorSmartphone,
  Layers, MessageSquare, Send, Camera, Eye, RefreshCw
} from 'lucide-react';
import {
  collection, onSnapshot, addDoc, updateDoc, deleteDoc, doc,
  getDocs, writeBatch, serverTimestamp, query, where
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from '../firebaseConfig';
import { SidebarFavorites } from './SidebarFavorites';

// 외부 파서 스크립트(PDF.js / JSZip) 온디맨드 로더 (Vite 번들 충돌 0%)
const scriptCache = {};
const loadExternalScript = (src) => {
  if (scriptCache[src]) return scriptCache[src];
  scriptCache[src] = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      resolve();
      return;
    }
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`스크립트 로드 실패: ${src}`));
    document.head.appendChild(s);
  });
  return scriptCache[src];
};

const ensurePdfJs = async () => {
  await loadExternalScript('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js');
  if (window.pdfjsLib) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  }
  return window.pdfjsLib;
};

const ensureJsZip = async () => {
  await loadExternalScript('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js');
  return window.JSZip;
};

// 스샷 이미지를 API 전송용 경량 DataURL(최대 1600px JPEG)로 압축
const compressImageFileToDataUrl = (fileOrBlob) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(fileOrBlob);
    const img = new Image();
    img.onload = () => {
      const MAX_W = 1600;
      let w = img.naturalWidth || 1280;
      let h = img.naturalHeight || 720;
      if (w > MAX_W) {
        h = Math.round((h * MAX_W) / w);
        w = MAX_W;
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
      URL.revokeObjectURL(url);
      resolve(dataUrl);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });

export const AIAgentDashboard = ({ user, onNavigate, onLogout, onQuit }) => {
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const isViewer = user?.role === 'viewer';

  // --- 프로젝트 & 학습 문서 상태 ---
  const [projects, setProjects] = useState([]);
  const [activeProjectId, setActiveProjectId] = useState('');
  const [showProjectModal, setShowProjectModal] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');

  const [docs, setDocs] = useState([]);
  const [projectPages, setProjectPages] = useState([]); // 활성 문서들의 페이지 인덱스 캐시
  const [loadingPages, setLoadingPages] = useState(false);

  // 문서 업로드 상태
  const [uploadDocType, setUploadDocType] = useState('figma'); // 'figma' | 'confluence' | 'jira'
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [uploadStatusText, setUploadStatusText] = useState('');
  const docInputRef = useRef(null);

  // --- 메인 스샷 비교 스테이지 상태 ---
  const [screenshotDataUrl, setScreenshotDataUrl] = useState('');
  const [hintText, setHintText] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const screenshotInputRef = useRef(null);

  // 실시간 검증 탭 연결 (Screen Capture API)
  const [isTabConnected, setIsTabConnected] = useState(false);
  const captureVideoRef = useRef(null);
  const mediaStreamRef = useRef(null);

  // 분석 결과 & 히스토리 & 상세 모달 상태
  const [analyses, setAnalyses] = useState([]);
  const [activeAnalysis, setActiveAnalysis] = useState(null);
  const [selectedIssue, setSelectedIssue] = useState(null);
  const [copiedKey, setCopiedKey] = useState('');
  const [zoomImage, setZoomImage] = useState(null);

  // --- 우하단 플로팅 QA Agent 채팅 상태 ---
  const [agentOpen, setAgentOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const chatEndRef = useRef(null);

  // 1. 프로젝트 목록 구독
  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'aiAgentProjects'), (snap) => {
      const list = snap.docs
        .map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }))
        .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
      setProjects(list);
      if (list.length > 0 && !activeProjectId) {
        setActiveProjectId(list[0].id);
      }
    });
    return () => unsub();
  }, [activeProjectId]);

  // 2. 선택된 프로젝트의 문서 목록 및 이전 스샷 분석 이력 구독
  useEffect(() => {
    if (!activeProjectId) {
      setDocs([]);
      setAnalyses([]);
      setActiveAnalysis(null);
      return;
    }

    const qDocs = query(collection(db, 'aiAgentDocs'), where('projectId', '==', activeProjectId));
    const unsubDocs = onSnapshot(qDocs, (snap) => {
      const list = snap.docs
        .map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }))
        .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
      setDocs(list);
    });

    const qAnalyses = query(collection(db, 'aiAgentAnalyses'), where('projectId', '==', activeProjectId));
    const unsubAnalyses = onSnapshot(qAnalyses, (snap) => {
      const list = snap.docs
        .map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }))
        .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
      setAnalyses(list);
    });

    setChatMessages([]);
    setActiveAnalysis(null);

    return () => {
      unsubDocs();
      unsubAnalyses();
    };
  }, [activeProjectId]);

  // 3. 활성화된(enabled !== false) 문서들의 파싱된 페이지 데이터 로드
  useEffect(() => {
    let cancelled = false;
    const loadActiveDocPages = async () => {
      const enabledDocs = docs.filter(d => d.enabled !== false);
      if (enabledDocs.length === 0) {
        setProjectPages([]);
        return;
      }
      setLoadingPages(true);
      try {
        const gathered = [];
        for (const d of enabledDocs) {
          const chunksSnap = await getDocs(collection(db, 'aiAgentDocs', d.id, 'chunks'));
          const chunkList = chunksSnap.docs
            .map(c => c.data())
            .sort((a, b) => (a.chunkIndex || 0) - (b.chunkIndex || 0));
          chunkList.forEach(ch => {
            (ch.pages || []).forEach(p => {
              gathered.push({
                docId: d.id,
                docName: d.name,
                docType: d.docType,
                pageNum: p.pageNum,
                text: p.text || '',
                imageUrl: p.imageUrl || ''
              });
            });
          });
        }
        if (!cancelled) setProjectPages(gathered);
      } catch (err) {
        console.error('문서 청크 로드 오류:', err);
      } finally {
        if (!cancelled) setLoadingPages(false);
      }
    };
    loadActiveDocPages();
    return () => {
      cancelled = true;
    };
  }, [docs]);

  // 4. 전역 Ctrl + V 클립보드 스샷 즉시 붙여넣기
  useEffect(() => {
    const handleGlobalPaste = async (e) => {
      const items = Array.from(e.clipboardData?.items || []);
      const imgItem = items.find(it => it.type.startsWith('image/'));
      if (!imgItem) return;
      e.preventDefault();
      const blob = imgItem.getAsFile();
      if (!blob) return;
      try {
        const compressed = await compressImageFileToDataUrl(blob);
        setScreenshotDataUrl(compressed);
        setErrorMsg('');
      } catch (err) {
        console.error('클립보드 이미지 처리 실패:', err);
      }
    };
    window.addEventListener('paste', handleGlobalPaste);
    return () => window.removeEventListener('paste', handleGlobalPaste);
  }, []);

  // 5. ESC 키로 확대 이미지 또는 상세 모달 닫기
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (zoomImage) setZoomImage(null);
        else if (selectedIssue) setSelectedIssue(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoomImage, selectedIssue]);

  // 6. 검증 탭 실시간 캡처 스트림 정리
  const disconnectCaptureTab = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(t => t.stop());
      mediaStreamRef.current = null;
    }
    if (captureVideoRef.current) {
      captureVideoRef.current.srcObject = null;
    }
    setIsTabConnected(false);
  }, []);

  useEffect(() => {
    return () => disconnectCaptureTab();
  }, [disconnectCaptureTab]);

  // 채팅 스크롤 하단 유지
  useEffect(() => {
    if (agentOpen) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages, agentOpen]);

  // --- 프로젝트 생성 / 삭제 ---
  const handleCreateProject = async (e) => {
    e.preventDefault();
    if (!newProjectName.trim() || isViewer) return;
    const refDoc = await addDoc(collection(db, 'aiAgentProjects'), {
      name: newProjectName.trim(),
      authorId: user?.id || user?.email || 'user',
      authorName: user?.name || 'User',
      createdAt: serverTimestamp()
    });
    setActiveProjectId(refDoc.id);
    setNewProjectName('');
    setShowProjectModal(false);
  };

  const handleDeleteProject = async (projId, e) => {
    e.stopPropagation();
    if (isViewer || !window.confirm('이 검증 프로젝트와 연결된 분석 이력을 삭제하시겠습니까?')) return;
    await deleteDoc(doc(db, 'aiAgentProjects', projId));
    if (activeProjectId === projId) {
      const remain = projects.filter(p => p.id !== projId);
      setActiveProjectId(remain[0]?.id || '');
    }
  };

  // --- 문서 파싱 유틸리티 (PDF & 지라 Word .doc/.docx) ---
  const parseWordFile = async (file) => {
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf.slice(0, 4));
    const isZipDocx = bytes[0] === 0x50 && bytes[1] === 0x4b;

    let fullText = '';

    if (isZipDocx) {
      // 표준 .docx (XML 추출)
      const JSZip = await ensureJsZip();
      const zip = await JSZip.loadAsync(buf);
      const docXml = await zip.file('word/document.xml')?.async('string');
      const commentsXml = await zip.file('word/comments.xml')?.async('string');

      const extractXmlText = (xmlStr) => {
        if (!xmlStr) return '';
        const xmlDoc = new DOMParser().parseFromString(xmlStr, 'application/xml');
        const paragraphs = Array.from(xmlDoc.getElementsByTagName('w:p'));
        return paragraphs
          .map(p => Array.from(p.getElementsByTagName('w:t')).map(t => t.textContent).join(''))
          .filter(line => line.trim())
          .join('\n');
      };

      fullText = extractXmlText(docXml);
      const commentText = extractXmlText(commentsXml);
      if (commentText) {
        fullText += `\n\n[문서 코멘트/변경 이력]\n${commentText}`;
      }
    } else {
      // 지라(Jira) 내보내기 .doc (HTML 테이블 기반 문서)
      const rawHtml = new TextDecoder('utf-8').decode(buf);
      const htmlDoc = new DOMParser().parseFromString(rawHtml, 'text/html');
      htmlDoc.querySelectorAll('script, style, meta, link').forEach(el => el.remove());

      const lines = [];
      htmlDoc.querySelectorAll('h1, h2, h3, tr, p, li, div.action-body').forEach(el => {
        if (el.tagName === 'TR') {
          const cells = Array.from(el.querySelectorAll('th, td'))
            .map(c => c.innerText?.replace(/\s+/g, ' ').trim())
            .filter(Boolean);
          if (cells.length > 0) lines.push(cells.join(' | '));
        } else if (!el.closest('tr')) {
          const txt = el.innerText?.replace(/\s+/g, ' ').trim();
          if (txt) lines.push(txt);
        }
      });
      fullText = lines.length > 0 ? Array.from(new Set(lines)).join('\n') : (htmlDoc.body?.innerText || rawHtml);
    }

    // 2500자 단위로 논리 섹션 분할
    const sections = [];
    const CHUNK_LEN = 2500;
    for (let i = 0; i < fullText.length; i += CHUNK_LEN) {
      sections.push({
        pageNum: sections.length + 1,
        text: fullText.slice(i, i + CHUNK_LEN),
        imageUrl: ''
      });
    }
    return sections.length > 0 ? sections : [{ pageNum: 1, text: fullText || '(내용 없음)', imageUrl: '' }];
  };

  const parsePdfFile = async (file, docType, storageBasePath) => {
    const pdfjsLib = await ensurePdfJs();
    const arrayBuf = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuf }).promise;
    const total = pdf.numPages;
    const extracted = new Array(total);

    const renderAndExtractPage = async (pageNum) => {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      let lastY = null;
      let pageText = '';
      for (const item of textContent.items) {
        const y = item.transform ? Math.round(item.transform[5]) : null;
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
          pageText += '\n';
        } else if (pageText && !pageText.endsWith('\n') && !pageText.endsWith(' ')) {
          pageText += ' ';
        }
        pageText += item.str || '';
        if (y !== null) lastY = y;
      }

      let imageUrl = '';
      // 피그마 문서일 경우 시각 대조용 페이지 이미지를 렌더링해 Storage에 업로드
      if (docType === 'figma') {
        const baseVp = page.getViewport({ scale: 1 });
        const targetWidth = 960;
        const scale = Math.min(2, Math.max(0.6, targetWidth / Math.max(baseVp.width, 320)));
        const vp = page.getViewport({ scale });

        const canvas = document.createElement('canvas');
        canvas.width = Math.round(vp.width);
        canvas.height = Math.round(vp.height);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: vp }).promise;

        const blob = await new Promise(res => canvas.toBlob(b => res(b), 'image/jpeg', 0.8));
        if (blob) {
          const imgRef = ref(storage, `${storageBasePath}/p_${String(pageNum).padStart(4, '0')}.jpg`);
          await uploadBytes(imgRef, blob, { contentType: 'image/jpeg' });
          imageUrl = await getDownloadURL(imgRef);
        }
      }

      extracted[pageNum - 1] = {
        pageNum,
        text: pageText.trim(),
        imageUrl
      };
    };

    // 브라우저 멈춤 방지를 위해 5페이지씩 병렬 배치 처리
    const BATCH = docType === 'figma' ? 5 : 15;
    for (let start = 1; start <= total; start += BATCH) {
      const jobs = [];
      for (let p = start; p < start + BATCH && p <= total; p++) {
        jobs.push(renderAndExtractPage(p));
      }
      await Promise.all(jobs);
      const done = Math.min(start + BATCH - 1, total);
      setUploadStatusText(
        docType === 'figma'
          ? `피그마 시안 이미지 & 기획 텍스트 인덱싱 중... (${done} / ${total}p)`
          : `컨플루언스 PDF 텍스트 추출 중... (${done} / ${total}p)`
      );
    }

    return extracted;
  };

  // --- 문서 업로드 실행 ---
  const handleDocFileChange = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0 || !activeProjectId || isViewer) return;

    setUploadingDoc(true);
    setErrorMsg('');

    try {
      for (const file of files) {
        const lower = file.name.toLowerCase();
        const isWord = lower.endsWith('.doc') || lower.endsWith('.docx');
        const effectiveType = isWord ? 'jira' : uploadDocType;
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const storageBasePath = `ai_agent_docs/${activeProjectId}/${Date.now()}_${safeName}`;

        setUploadStatusText(`원본 파일 보관 중... (${file.name})`);
        const origRef = ref(storage, `${storageBasePath}/original_${safeName}`);
        await uploadBytes(origRef, file);
        const fileUrl = await getDownloadURL(origRef);

        let parsedPages = [];
        if (isWord) {
          setUploadStatusText(`지라 Word 문서 표·댓글 구조 파싱 중... (${file.name})`);
          parsedPages = await parseWordFile(file);
        } else if (lower.endsWith('.pdf')) {
          parsedPages = await parsePdfFile(file, effectiveType, storageBasePath);
        } else {
          const txt = await file.text();
          parsedPages = [{ pageNum: 1, text: txt.slice(0, 50000), imageUrl: '' }];
        }

        // Firestore 메타 문서 저장
        const docRef = await addDoc(collection(db, 'aiAgentDocs'), {
          projectId: activeProjectId,
          name: file.name,
          docType: effectiveType, // 'figma' | 'confluence' | 'jira'
          pageCount: parsedPages.length,
          fileUrl,
          enabled: true,
          authorName: user?.name || 'User',
          createdAt: serverTimestamp()
        });

        // Firestore 1MB 제한을 절대 넘지 않도록 35페이지 단위로 청크 분할 저장
        const PAGES_PER_CHUNK = 35;
        let batch = writeBatch(db);
        let opCount = 0;
        let chunkIdx = 0;

        for (let i = 0; i < parsedPages.length; i += PAGES_PER_CHUNK) {
          const slice = parsedPages.slice(i, i + PAGES_PER_CHUNK);
          const chunkDocRef = doc(collection(db, 'aiAgentDocs', docRef.id, 'chunks'));
          batch.set(chunkDocRef, {
            chunkIndex: chunkIdx++,
            pages: slice
          });
          opCount++;
          if (opCount >= 400) {
            await batch.commit();
            batch = writeBatch(db);
            opCount = 0;
          }
        }
        if (opCount > 0) await batch.commit();
      }
    } catch (err) {
      console.error('문서 학습 실패:', err);
      setErrorMsg(`문서 처리 중 오류가 발생했습니다: ${err.message}`);
    } finally {
      setUploadingDoc(false);
      setUploadStatusText('');
      if (docInputRef.current) docInputRef.current.value = '';
    }
  };

  const toggleDocEnabled = async (d) => {
    if (isViewer) return;
    await updateDoc(doc(db, 'aiAgentDocs', d.id), { enabled: d.enabled === false });
  };

  const handleDeleteDoc = async (d, e) => {
    e.stopPropagation();
    if (isViewer || !window.confirm(`'${d.name}' 문서를 보관함에서 삭제하시겠습니까?`)) return;
    await deleteDoc(doc(db, 'aiAgentDocs', d.id));
  };

  // --- 검증 탭 실시간 연결 & 원클릭 화면 캡처 ---
  const handleConnectTab = async () => {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { cursor: 'always' },
        audio: false
      });
      mediaStreamRef.current = stream;
      if (captureVideoRef.current) {
        captureVideoRef.current.srcObject = stream;
        await captureVideoRef.current.play();
      }
      stream.getVideoTracks()[0].onended = () => {
        disconnectCaptureTab();
      };
      setIsTabConnected(true);
      setErrorMsg('');
    } catch (err) {
      if (err?.name !== 'NotAllowedError') {
        setErrorMsg('브라우저 탭 화면 공유를 시작할 수 없습니다. (PC Chrome/Edge 권장)');
      }
    }
  };

  const handleSnapConnectedTab = () => {
    const video = captureVideoRef.current;
    if (!video || !video.videoWidth) return;
    const MAX_W = 1600;
    let w = video.videoWidth;
    let h = video.videoHeight;
    if (w > MAX_W) {
      h = Math.round((h * MAX_W) / w);
      w = MAX_W;
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, w, h);
    setScreenshotDataUrl(canvas.toDataURL('image/jpeg', 0.88));
  };

  const handleScreenshotSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const compressed = await compressImageFileToDataUrl(file);
    setScreenshotDataUrl(compressed);
    setErrorMsg('');
    if (screenshotInputRef.current) screenshotInputRef.current.value = '';
  };

  const handleDropScreenshot = async (e) => {
    e.preventDefault();
    const file = Array.from(e.dataTransfer?.files || []).find(f => f.type.startsWith('image/'));
    if (!file) return;
    const compressed = await compressImageFileToDataUrl(file);
    setScreenshotDataUrl(compressed);
    setErrorMsg('');
  };

  // --- 메인 AI 스샷 비교 분석 실행 ---
  const handleRunComparison = async () => {
    if (!screenshotDataUrl || analyzing) return;
    if (!activeProjectId) {
      setErrorMsg('먼저 좌측에서 검증 프로젝트를 생성하거나 선택해주세요.');
      return;
    }

    setAnalyzing(true);
    setErrorMsg('');

    try {
      // 비교 대상 스크린샷도 Storage에 업로드해 이력 조회 시 영구 보존
      const resBlob = await (await fetch(screenshotDataUrl)).blob();
      const shotRef = ref(storage, `ai_agent_shots/${activeProjectId}/${Date.now()}.jpg`);
      await uploadBytes(shotRef, resBlob, { contentType: 'image/jpeg' });
      const savedShotUrl = await getDownloadURL(shotRef);

      const apiRes = await fetch('/api/ai-agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'compare',
          screenshotDataUrl,
          hint: hintText.trim(),
          pages: projectPages
        })
      });

      const data = await apiRes.json();
      if (!apiRes.ok) {
        throw new Error(data.error || '비교 분석 요청에 실패했습니다.');
      }

      const payload = {
        projectId: activeProjectId,
        screenTitle: data.screenTitle || hintText.trim() || '검증 화면 분석',
        overview: data.overview || '',
        screenshotUrl: savedShotUrl,
        matchedRefs: data.matchedRefs || [],
        issues: data.issues || [],
        authorName: user?.name || 'QA',
        generatedAt: new Date().toISOString(),
        createdAt: serverTimestamp()
      };

      if (!isViewer) {
        const saved = await addDoc(collection(db, 'aiAgentAnalyses'), payload);
        setActiveAnalysis({ id: saved.id, ...payload });
      } else {
        setActiveAnalysis(payload);
      }
    } catch (err) {
      console.error(err);
      setErrorMsg(err.message || '분석 중 오류가 발생했습니다.');
    } finally {
      setAnalyzing(false);
    }
  };

  // --- 지라 양식 포맷 빌더 & 복사 ---
  const buildJiraBodyText = (issue) => {
    if (!issue) return '';
    return `[재현경로]\n${issue.reproSteps || '-'}\n\n[예상결과]\n${issue.expectedResult || '-'}`;
  };

  const buildJiraFullText = (issue) => {
    if (!issue) return '';
    return `이슈 서머리 : ${issue.summary || '-'}\n\n이슈 내용 :\n${buildJiraBodyText(issue)}`;
  };

  const copyToClipboard = (text, key) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 1800);
    });
  };

  // --- 우하단 플로팅 QA Agent 정책 질의 전송 ---
  const handleSendChat = async (e) => {
    e.preventDefault();
    if (!chatInput.trim() || chatLoading) return;

    const q = chatInput.trim();
    const userMsg = { role: 'user', content: q };
    setChatMessages(prev => [...prev, userMsg]);
    setChatInput('');
    setChatLoading(true);

    try {
      const res = await fetch('/api/ai-agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'chat',
          question: q,
          history: chatMessages,
          pages: projectPages
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '답변 생성 실패');

      // 참조된 페이지에 피그마 시안 이미지가 있으면 매칭
      const enrichedRefs = (data.references || []).map(r => {
        const found = projectPages.find(
          p => p.pageNum === Number(r.pageNum) && (p.docName === r.docName || p.docName.includes(r.docName))
        ) || projectPages.find(p => p.pageNum === Number(r.pageNum) && p.imageUrl);
        return {
          docName: found?.docName || r.docName,
          pageNum: r.pageNum,
          imageUrl: found?.imageUrl || ''
        };
      });

      setChatMessages(prev => [
        ...prev,
        { role: 'assistant', content: data.answer, references: enrichedRefs }
      ]);
    } catch (err) {
      setChatMessages(prev => [
        ...prev,
        { role: 'assistant', content: `오류: ${err.message}`, isError: true }
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const getDocBadge = (type) => {
    if (type === 'figma') return { label: 'FIGMA', cls: 'bg-purple-50 text-purple-700 border-purple-200' };
    if (type === 'jira') return { label: 'JIRA', cls: 'bg-blue-50 text-blue-700 border-blue-200' };
    return { label: 'POLICY', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
  };

  const getSeverityStyle = (sev = '') => {
    if (sev === 'Major') return 'bg-red-50 text-red-700 border-red-200';
    if (sev === 'Trivial') return 'bg-gray-100 text-gray-600 border-gray-200';
    return 'bg-amber-50 text-amber-700 border-amber-200';
  };

  const activeProject = projects.find(p => p.id === activeProjectId);

  return (
    <div className="w-screen h-[100dvh] bg-[#f8f9fa] flex flex-col overflow-hidden animate-simple-fade">
      {/* 숨김 처리된 실시간 탭 캡처용 비디오 스트림 */}
      <video ref={captureVideoRef} muted playsInline className="hidden" />

      {/* 공통 상단 헤더 */}
      <header className="h-14 md:h-20 px-4 md:px-8 flex justify-between items-center bg-[url('/header-bg.jpg')] bg-cover bg-[length:100%_100%] shrink-0 relative z-50 shadow-[0_12px_25px_-5px_rgba(0,0,0,0.4)] md:shadow-[0_15px_30px_-5px_rgba(0,0,0,0.5)]">
        <div className="flex items-center space-x-3"></div>
        <div className="hidden md:flex items-center space-x-4">
          <div className="flex items-center space-x-2 bg-white px-3 py-1.5 rounded-full border border-gray-200 shadow-sm cursor-default">
            <div className="w-6 h-6 rounded-full bg-gray-800 flex items-center justify-center text-white text-[10px] font-medium overflow-hidden">
              {user?.profileImage ? <img src={user.profileImage} alt="profile" className="w-full h-full object-cover" /> : user?.name?.charAt(0) || 'U'}
            </div>
            <span className="text-xs font-medium text-gray-700">{user?.name || 'User'}</span>
          </div>
          <div className="h-4 w-px bg-gray-200"></div>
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
          <span className="text-xs font-semibold">문서함</span>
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

      <div
        className="flex flex-1 overflow-hidden relative bg-[#f0f2f5] bg-cover bg-center bg-no-repeat"
        style={{ backgroundImage: "url('/project-bg.webp')" }}
      >
        {/* 모바일 사이드바 오버레이 */}
        {sidebarOpen && (
          <div
            onClick={() => setSidebarOpen(false)}
            className="md:hidden fixed inset-0 bg-black/30 backdrop-blur-[1px] z-30 animate-fast-fade"
          />
        )}

        {/* 좌측 사이드바: 프로젝트 & 학습 문서함 + 분석 히스토리 */}
        <aside className={`fixed md:relative top-[104px] md:top-0 bottom-0 left-0 bg-white/95 md:bg-white/65 backdrop-blur-xl rounded-r-2xl shadow-2xl md:shadow-[-5px_0_30px_rgba(0,0,0,0.02)] transition-all duration-300 ease-in-out flex flex-col justify-between z-40 md:z-10 overflow-hidden whitespace-nowrap ${sidebarOpen ? 'w-72' : 'w-0'}`}>
          <div className="px-4 pb-4 pt-6 md:pt-7 flex-1 flex flex-col overflow-hidden w-72">
            <button
              onClick={() => onNavigate('board')}
              className="w-full flex items-center space-x-2.5 px-3 py-2 rounded-xl text-gray-500 hover:bg-white/70 hover:text-gray-900 transition-colors mb-3"
            >
              <LayoutDashboard className="w-4 h-4" />
              <span className="text-xs font-bold">Functional Board</span>
            </button>

            {/* 1. 프로젝트 선택 영역 */}
            <div className="flex items-center justify-between px-2 mb-1.5">
              <span className="text-[10px] font-extrabold text-gray-400 tracking-wider uppercase">1. 검증 프로젝트</span>
              {!isViewer && (
                <button
                  onClick={() => { setNewProjectName(''); setShowProjectModal(true); }}
                  className="text-gray-500 hover:text-gray-900 p-1 rounded-lg hover:bg-white/70 transition-colors"
                  title="새 프로젝트 생성"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="max-h-32 overflow-y-auto no-scrollbar space-y-1 mb-4 pr-0.5">
              {projects.length === 0 ? (
                <div className="px-3 py-3 text-[11px] text-gray-400 bg-white/50 rounded-xl text-center whitespace-normal">
                  우측 + 버튼으로 검증 프로젝트를 먼저 생성하세요.
                </div>
              ) : (
                projects.map(p => (
                  <div
                    key={p.id}
                    onClick={() => setActiveProjectId(p.id)}
                    className={`group px-3 py-2 rounded-xl cursor-pointer flex items-center justify-between transition-all ${activeProjectId === p.id ? 'bg-gray-900 text-white font-bold shadow-sm' : 'text-gray-700 hover:bg-white/70 font-medium'}`}
                  >
                    <div className="flex items-center space-x-2 min-w-0 pr-2">
                      <Folder className={`w-3.5 h-3.5 shrink-0 ${activeProjectId === p.id ? 'text-blue-300' : 'text-gray-400'}`} />
                      <span className="text-xs truncate">{p.name}</span>
                    </div>
                    {!isViewer && (
                      <button
                        onClick={(e) => handleDeleteProject(p.id, e)}
                        className={`opacity-0 group-hover:opacity-100 p-0.5 rounded transition-opacity ${activeProjectId === p.id ? 'text-gray-400 hover:text-red-300' : 'text-gray-300 hover:text-red-500'}`}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* 2. 기준 문서 보관함 (피그마 / 컨플루언스 / 지라 Word) */}
            <div className="flex items-center justify-between px-2 mb-1.5">
              <span className="text-[10px] font-extrabold text-gray-400 tracking-wider uppercase">
                2. 학습된 기획·시안 ({docs.filter(d => d.enabled !== false).length}/{docs.length})
              </span>
              {loadingPages && <RefreshCw className="w-3 h-3 text-blue-500 animate-spin" />}
            </div>

            {!isViewer && activeProjectId && (
              <div className="bg-white/70 border border-white/80 rounded-2xl p-2.5 mb-2.5 shadow-sm">
                <div className="grid grid-cols-3 gap-1 mb-2">
                  {[
                    { id: 'figma', label: '피그마 PDF' },
                    { id: 'confluence', label: '정책서 PDF' },
                    { id: 'jira', label: '지라 Word' }
                  ].map(t => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setUploadDocType(t.id)}
                      className={`py-1 rounded-lg text-[10px] font-bold transition-all ${uploadDocType === t.id ? 'bg-gray-900 text-white shadow-sm' : 'bg-gray-100/80 text-gray-500 hover:bg-gray-200/70'}`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                <input
                  ref={docInputRef}
                  type="file"
                  multiple
                  accept=".pdf,.doc,.docx"
                  onChange={handleDocFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingDoc}
                  onClick={() => docInputRef.current?.click()}
                  className="w-full py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-xs font-bold flex items-center justify-center space-x-1.5 transition-all shadow-sm"
                >
                  <Upload className={`w-3.5 h-3.5 ${uploadingDoc ? 'animate-bounce' : ''}`} />
                  <span>{uploadingDoc ? '문서 인덱싱 중...' : '문서 업로드 (.pdf / .doc)'}</span>
                </button>
                {uploadingDoc && uploadStatusText && (
                  <p className="text-[10px] text-blue-700 font-semibold mt-1.5 whitespace-normal leading-snug text-center animate-pulse">
                    {uploadStatusText}
                  </p>
                )}
              </div>
            )}

            <div className="flex-1 overflow-y-auto no-scrollbar space-y-1.5 pr-0.5">
              {docs.length === 0 ? (
                <div className="px-3 py-5 text-[11px] text-gray-400 text-center whitespace-normal leading-relaxed">
                  피그마 PDF, 컨플루언스 PDF 또는 지라 Word 파일을 올려두면 스샷 비교와 정책 질문에 즉시 활용됩니다.
                </div>
              ) : (
                docs.map(d => {
                  const badge = getDocBadge(d.docType);
                  const isOn = d.enabled !== false;
                  return (
                    <div
                      key={d.id}
                      onClick={() => toggleDocEnabled(d)}
                      className={`group px-2.5 py-2 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${isOn ? 'bg-white/90 border-gray-200/80 shadow-sm' : 'bg-gray-100/50 border-transparent opacity-55'}`}
                    >
                      <div className="flex items-center space-x-2 min-w-0 pr-1">
                        <div className={`w-4 h-4 rounded-md flex items-center justify-center shrink-0 border ${isOn ? 'bg-gray-900 border-gray-900 text-white' : 'bg-white border-gray-300'}`}>
                          {isOn && <Check className="w-2.5 h-2.5" />}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center space-x-1 mb-0.5">
                            <span className={`text-[9px] font-extrabold px-1.5 py-0.2 rounded border ${badge.cls}`}>{badge.label}</span>
                            <span className="text-[9px] text-gray-400 font-semibold">{d.pageCount}p</span>
                          </div>
                          <div className="text-[11px] font-semibold text-gray-800 truncate" title={d.name}>{d.name}</div>
                        </div>
                      </div>
                      {!isViewer && (
                        <button
                          onClick={(e) => handleDeleteDoc(d, e)}
                          className="opacity-0 group-hover:opacity-100 p-1 text-gray-300 hover:text-red-500 rounded transition-all shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })
              )}

              {/* 이전 분석 히스토리 */}
              {analyses.length > 0 && (
                <div className="pt-3 mt-3 border-t border-gray-200/70">
                  <div className="text-[10px] font-extrabold text-gray-400 tracking-wider uppercase px-1 mb-1.5">
                    최근 스샷 비교 이력 ({analyses.length})
                  </div>
                  <div className="space-y-1">
                    {analyses.slice(0, 12).map(a => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => {
                          setActiveAnalysis(a);
                          if (window.innerWidth < 1024) setSidebarOpen(false);
                        }}
                        className={`w-full text-left px-2.5 py-2 rounded-xl text-xs transition-all flex items-center justify-between ${activeAnalysis?.id === a.id ? 'bg-blue-50/90 text-blue-700 font-bold border border-blue-200/70' : 'text-gray-600 hover:bg-white/70 font-medium'}`}
                      >
                        <span className="truncate pr-2">{a.screenTitle}</span>
                        <span className="text-[10px] bg-white px-1.5 py-0.5 rounded-md border border-gray-200 text-gray-600 font-bold shrink-0">
                          {a.issues?.length || 0}건
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <SidebarFavorites db={db} user={user} onNavigate={onNavigate} sidebarOpen={sidebarOpen} currentModule="aiAgent" />
        </aside>

        {/* 미니멀 사이드바 폴딩 핸들 (PC 전용) */}
        <button
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className={`hidden md:flex absolute top-1/2 -translate-y-1/2 z-30 items-center justify-center transition-all duration-300 ease-in-out group outline-none w-3 h-14 rounded-r-lg backdrop-blur-md shadow-[3px_0_10px_-3px_rgba(0,0,0,0.05)] bg-white/30 hover:bg-white/50 ${sidebarOpen ? 'left-[288px]' : 'left-0'}`}
        >
          <div className="w-[1.5px] h-5 bg-gray-400/40 rounded-full group-hover:bg-gray-500/60"></div>
        </button>

        {/* 메인 워크스페이스: 스샷 투입 스테이지 + 추천 이슈 카드 그리드 */}
        <main className={`flex-1 overflow-y-auto no-scrollbar p-4 md:p-8 pb-28 transition-all duration-300 ${!sidebarOpen ? 'md:ml-10' : ''}`}>
          <div className="max-w-5xl mx-auto w-full">
            {/* 상단 타이틀 & 실시간 탭 캡처 컨트롤 */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
              <div>
                <div className="flex items-center space-x-2.5 mb-1">
                  <h1 className="text-xl md:text-2xl font-bold text-gray-800">AI Visual & Spec Inspector</h1>
                  <span className="text-[10px] bg-gray-900 text-white px-2.5 py-0.5 rounded-full font-bold tracking-wider uppercase shadow-sm">
                    {activeProject ? activeProject.name : 'No Project'}
                  </span>
                </div>
                <p className="text-xs md:text-sm text-gray-500 font-medium">
                  검증 화면 캡처 후 <strong className="text-gray-800">Ctrl + V</strong>로 바로 붙여넣거나, 테스트 탭을 연결해 원클릭으로 시안·정책 위배 사항을 추출하세요.
                </p>
              </div>

              {/* PC 전용: 검증 브라우저 탭 실시간 연결 & 즉시 캡처 */}
              <div className="hidden md:flex items-center space-x-2 shrink-0">
                {!isTabConnected ? (
                  <button
                    type="button"
                    onClick={handleConnectTab}
                    className="px-3.5 py-2 rounded-xl bg-white/85 backdrop-blur-md border border-gray-200/90 text-xs font-bold text-gray-700 hover:bg-white hover:border-gray-300 shadow-sm flex items-center space-x-1.5 transition-all"
                  >
                    <MonitorSmartphone className="w-4 h-4 text-blue-600" />
                    <span>검증 브라우저 탭 연결</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handleSnapConnectedTab}
                      className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md flex items-center space-x-1.5 transition-all animate-fast-fade"
                    >
                      <Camera className="w-4 h-4" />
                      <span>현재 탭 화면 즉시 캡처</span>
                    </button>
                    <button
                      type="button"
                      onClick={disconnectCaptureTab}
                      className="p-2 rounded-xl bg-white/80 border border-gray-200 text-gray-500 hover:text-red-500 shadow-sm transition-colors"
                      title="탭 연결 해제"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            </div>

            {errorMsg && (
              <div className="mb-5 bg-red-50/90 border border-red-200 text-red-700 px-4 py-3.5 rounded-2xl text-xs md:text-sm font-semibold flex items-center justify-between shadow-sm animate-fast-fade">
                <div className="flex items-center">
                  <AlertTriangle className="w-4 h-4 mr-2.5 shrink-0 text-red-500" />
                  <span>{errorMsg}</span>
                </div>
                <button onClick={() => setErrorMsg('')} className="text-red-400 hover:text-red-600 ml-3"><X className="w-4 h-4" /></button>
              </div>
            )}

            {/* 메인 캡처 스테이지 카드 */}
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDropScreenshot}
              className="bg-white/80 backdrop-blur-2xl rounded-3xl shadow-[0_15px_45px_rgba(0,0,0,0.06)] border border-white/80 p-4 md:p-6 mb-8"
            >
              <input
                ref={screenshotInputRef}
                type="file"
                accept="image/*"
                onChange={handleScreenshotSelect}
                className="hidden"
              />

              {!screenshotDataUrl ? (
                <div
                  onClick={() => screenshotInputRef.current?.click()}
                  className="border-2 border-dashed border-gray-300/80 hover:border-blue-400 bg-gray-50/50 hover:bg-blue-50/20 rounded-2xl py-12 px-4 flex flex-col items-center justify-center text-center cursor-pointer transition-all group"
                >
                  <div className="w-14 h-14 rounded-2xl bg-white shadow-sm border border-gray-100 flex items-center justify-center mb-3.5 group-hover:scale-105 transition-transform">
                    <ImagePlus className="w-6 h-6 text-gray-600 group-hover:text-blue-600 transition-colors" />
                  </div>
                  <h3 className="text-sm md:text-base font-bold text-gray-800 mb-1">
                    화면을 캡처한 뒤 바로 <span className="text-blue-600">Ctrl + V</span> 로 붙여넣으세요
                  </h3>
                  <p className="text-xs text-gray-400 font-medium">
                    또는 여기를 클릭·드래그하여 스크린샷 첨부 (현재 학습된 페이지 인덱스: <strong className="text-gray-600">{projectPages.length}p</strong>)
                  </p>
                </div>
              ) : (
                <div className="relative bg-gray-900/5 rounded-2xl p-3 border border-gray-200/70 mb-4 flex flex-col items-center">
                  <div className="absolute top-3 right-3 flex items-center space-x-1.5 z-10">
                    <button
                      type="button"
                      onClick={() => setZoomImage(screenshotDataUrl)}
                      className="p-2 rounded-xl bg-gray-900/75 hover:bg-black text-white backdrop-blur-md shadow-sm transition-colors"
                      title="전체화면 확대"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setScreenshotDataUrl('')}
                      className="p-2 rounded-xl bg-gray-900/75 hover:bg-red-600 text-white backdrop-blur-md shadow-sm transition-colors"
                      title="스샷 제거"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <img
                    src={screenshotDataUrl}
                    alt="검증 대상 스크린샷"
                    onClick={() => setZoomImage(screenshotDataUrl)}
                    className="max-h-[320px] object-contain rounded-xl shadow-sm cursor-zoom-in"
                  />
                </div>
              )}

              {/* 하단 화면 힌트 입력 + 분석 실행 버튼 */}
              <div className="mt-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <div className="flex-1 flex items-center bg-white border border-gray-200/90 rounded-xl px-3.5 py-2.5 shadow-inner">
                  <Search className="w-4 h-4 text-gray-400 mr-2.5 shrink-0" />
                  <input
                    type="text"
                    value={hintText}
                    onChange={(e) => setHintText(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') handleRunComparison(); }}
                    placeholder="검증 화면 힌트 (선택 입력: 예 - 어드민 로그인, 상점등록 2단계 영업시간)"
                    className="w-full bg-transparent text-xs md:text-sm font-medium text-gray-800 outline-none placeholder:text-gray-400"
                  />
                  {hintText && (
                    <button type="button" onClick={() => setHintText('')} className="text-gray-400 hover:text-gray-600 ml-1">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  disabled={!screenshotDataUrl || analyzing}
                  onClick={handleRunComparison}
                  className={`px-6 py-3 rounded-xl text-xs md:text-sm font-bold text-white flex items-center justify-center space-x-2 shadow-md transition-all shrink-0 ${!screenshotDataUrl || analyzing ? 'bg-gray-400 cursor-not-allowed' : 'bg-gray-900 hover:bg-black hover-breath'}`}
                >
                  <Sparkles className={`w-4 h-4 ${analyzing ? 'animate-spin' : ''}`} />
                  <span>{analyzing ? '피그마·정책 대조 분석 중...' : '비교 분석 시작'}</span>
                </button>
              </div>
            </div>

            {/* 분석 진행 시네마틱 로더 */}
            {analyzing && (
              <div className="bg-white/85 backdrop-blur-xl rounded-3xl border border-white p-12 text-center shadow-lg mb-8 animate-fade-in">
                <div className="relative w-16 h-16 mx-auto mb-5 flex items-center justify-center">
                  <div className="absolute inset-0 rounded-full border-4 border-gray-100"></div>
                  <div className="absolute inset-0 rounded-full border-4 border-gray-900 border-t-transparent animate-spin"></div>
                  <Sparkles className="w-6 h-6 text-gray-800 animate-pulse" />
                </div>
                <h3 className="text-base md:text-lg font-bold text-gray-800 mb-1.5">
                  매칭되는 피그마 시안 원본 추출 및 1:1 픽셀·정책 대조 중
                </h3>
                <p className="text-xs text-gray-500">
                  아이콘 상태, 텍스트 위계, 여백, 기획 정책 위배 여부를 검사하여 지라 등록 카드를 조립하고 있습니다...
                </p>
              </div>
            )}

            {/* 분석 결과: 추천 이슈 카드 그리드 */}
            {!analyzing && activeAnalysis && (
              <div className="animate-fade-in">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4 px-1">
                  <div>
                    <div className="flex items-center space-x-2">
                      <h2 className="text-lg md:text-xl font-extrabold text-gray-900">{activeAnalysis.screenTitle}</h2>
                      <span className="text-xs font-extrabold bg-blue-600 text-white px-2.5 py-0.5 rounded-full">
                        추천 이슈 {activeAnalysis.issues?.length || 0}건
                      </span>
                    </div>
                    {activeAnalysis.overview && (
                      <p className="text-xs text-gray-500 font-medium mt-0.5">{activeAnalysis.overview}</p>
                    )}
                  </div>

                  {/* 매칭된 피그마 근거 페이지 칩 */}
                  {activeAnalysis.matchedRefs?.length > 0 && (
                    <div className="flex items-center flex-wrap gap-1.5">
                      {activeAnalysis.matchedRefs.map((refItem, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => refItem.imageUrl && setZoomImage(refItem.imageUrl)}
                          className="px-2.5 py-1 rounded-full bg-white/90 border border-purple-200 text-[11px] font-bold text-purple-700 hover:bg-purple-50 shadow-sm flex items-center space-x-1 transition-colors"
                        >
                          <Eye className="w-3 h-3" />
                          <span>시안 p.{refItem.pageNum} 보기</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {(!activeAnalysis.issues || activeAnalysis.issues.length === 0) ? (
                  <div className="bg-emerald-50/80 backdrop-blur-md border border-emerald-200 rounded-3xl p-10 text-center">
                    <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto mb-3" />
                    <h3 className="text-base font-bold text-emerald-900 mb-1">시안 및 정책과 완벽히 일치합니다!</h3>
                    <p className="text-xs text-emerald-700">감지된 UI 불일치나 기획 정책 위반 사항이 없습니다.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {activeAnalysis.issues.map((issue, idx) => (
                      <div
                        key={idx}
                        onClick={() => setSelectedIssue({ ...issue, index: idx + 1 })}
                        className="group bg-white/85 hover:bg-white backdrop-blur-xl rounded-2xl p-5 border border-gray-200/80 hover:border-gray-400 shadow-[0_8px_25px_rgba(0,0,0,0.04)] hover:shadow-[0_18px_40px_rgba(0,0,0,0.1)] hover:-translate-y-0.5 transition-all cursor-pointer flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-3">
                            <div className="flex items-center space-x-1.5">
                              <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-gray-900 text-white">
                                #{idx + 1} {issue.category || 'UI 불일치'}
                              </span>
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${getSeverityStyle(issue.severity)}`}>
                                {issue.severity || 'Minor'}
                              </span>
                            </div>
                            {issue.sourceRef && (
                              <span className="text-[10px] font-semibold text-gray-400 truncate max-w-[150px]">
                                {issue.sourceRef}
                              </span>
                            )}
                          </div>

                          <h3 className="text-sm md:text-[15px] font-bold text-gray-900 leading-snug group-hover:text-blue-600 transition-colors mb-3">
                            {issue.summary}
                          </h3>
                        </div>

                        <div className="pt-3 border-t border-gray-100 flex items-center justify-between">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              copyToClipboard(buildJiraFullText(issue), `card_${idx}`);
                            }}
                            className="text-[11px] font-bold text-gray-500 hover:text-gray-900 flex items-center space-x-1 px-2 py-1 rounded-lg hover:bg-gray-100 transition-colors"
                          >
                            {copiedKey === `card_${idx}` ? (
                              <><Check className="w-3.5 h-3.5 text-emerald-600" /><span className="text-emerald-600">지라 양식 복사됨</span></>
                            ) : (
                              <><Copy className="w-3.5 h-3.5" /><span>즉시 복사</span></>
                            )}
                          </button>
                          <span className="text-xs font-bold text-blue-600 flex items-center">
                            상세 보기 <ChevronRight className="w-3.5 h-3.5 ml-0.5 group-hover:translate-x-0.5 transition-transform" />
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </main>
      </div>

      {/* ===================================================================== */}
      {/* 추천 이슈 상세 모달 (3단 구성: 이슈 써머리 / 이슈 내용 / 자세한 설명) */}
      {/* ===================================================================== */}
      {selectedIssue && (
        <div
          onClick={() => setSelectedIssue(null)}
          className="fixed inset-0 bg-gray-900/45 backdrop-blur-md z-[130] flex items-center justify-center p-3 md:p-6 animate-fast-fade"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white/95 backdrop-blur-2xl rounded-3xl shadow-[0_30px_70px_rgba(0,0,0,0.3)] border border-white w-full max-w-3xl max-h-[90dvh] flex flex-col overflow-hidden animate-scale-up"
          >
            {/* 모달 헤더 */}
            <div className="px-5 py-4 md:px-7 md:py-5 border-b border-gray-200/80 flex items-center justify-between bg-gray-50/80 shrink-0">
              <div className="flex items-center space-x-2 min-w-0">
                <span className="text-xs font-extrabold px-2.5 py-1 rounded-lg bg-gray-900 text-white">
                  ISSUE #{selectedIssue.index}
                </span>
                <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-200">
                  {selectedIssue.category || 'UI 불일치'}
                </span>
                <span className={`text-xs font-bold px-2.5 py-1 rounded-lg border ${getSeverityStyle(selectedIssue.severity)}`}>
                  {selectedIssue.severity || 'Minor'}
                </span>
              </div>
              <div className="flex items-center space-x-2 shrink-0">
                <button
                  type="button"
                  onClick={() => copyToClipboard(buildJiraFullText(selectedIssue), 'modal_all')}
                  className="px-3 py-1.5 rounded-xl bg-gray-900 hover:bg-black text-white text-xs font-bold flex items-center space-x-1.5 shadow-sm transition-colors"
                >
                  {copiedKey === 'modal_all' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey === 'modal_all' ? '전체 복사 완료' : '지라 전체 복사'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIssue(null)}
                  className="p-1.5 rounded-xl text-gray-400 hover:text-gray-800 hover:bg-gray-200/60 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* 모달 스크롤 본문 */}
            <div className="p-5 md:p-7 overflow-y-auto no-scrollbar space-y-5">
              {/* 시각 비교 프리뷰 (검증 스샷 vs 매칭된 피그마 시안) */}
              {(activeAnalysis?.screenshotUrl || activeAnalysis?.matchedRefs?.length > 0) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {activeAnalysis?.screenshotUrl && (
                    <div className="bg-gray-50 rounded-2xl p-2.5 border border-gray-200/80">
                      <div className="text-[10px] font-extrabold text-gray-500 uppercase mb-1.5 px-1">실제 개발 화면 (검증 스샷)</div>
                      <img
                        src={activeAnalysis.screenshotUrl}
                        alt="개발 화면"
                        onClick={() => setZoomImage(activeAnalysis.screenshotUrl)}
                        className="w-full h-36 object-contain rounded-xl bg-white cursor-zoom-in border border-gray-100"
                      />
                    </div>
                  )}
                  {activeAnalysis?.matchedRefs?.[0]?.imageUrl && (
                    <div className="bg-purple-50/40 rounded-2xl p-2.5 border border-purple-200/70">
                      <div className="text-[10px] font-extrabold text-purple-700 uppercase mb-1.5 px-1">
                        피그마 기준 시안 (p.{activeAnalysis.matchedRefs[0].pageNum})
                      </div>
                      <img
                        src={activeAnalysis.matchedRefs[0].imageUrl}
                        alt="피그마 기준 시안"
                        onClick={() => setZoomImage(activeAnalysis.matchedRefs[0].imageUrl)}
                        className="w-full h-36 object-contain rounded-xl bg-white cursor-zoom-in border border-purple-100"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* 1. 이슈 써머리 */}
              <div className="bg-gray-50/90 rounded-2xl p-4 border border-gray-200/80">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-extrabold text-gray-500">1. 이슈 써머리</span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(selectedIssue.summary || '', 'modal_sum')}
                    className="text-[11px] font-bold text-blue-600 hover:text-blue-800 flex items-center space-x-1"
                  >
                    {copiedKey === 'modal_sum' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedKey === 'modal_sum' ? '복사됨' : '써머리 복사'}</span>
                  </button>
                </div>
                <p className="text-sm md:text-base font-bold text-gray-900 leading-snug">
                  {selectedIssue.summary}
                </p>
              </div>

              {/* 2. 이슈 내용 ([재현경로] / [예상결과]) */}
              <div className="bg-gray-50/90 rounded-2xl p-4 border border-gray-200/80">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-extrabold text-gray-500">2. 이슈 내용 (Jira 본문 양식)</span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(buildJiraBodyText(selectedIssue), 'modal_body')}
                    className="text-[11px] font-bold text-blue-600 hover:text-blue-800 flex items-center space-x-1"
                  >
                    {copiedKey === 'modal_body' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedKey === 'modal_body' ? '복사됨' : '이슈 내용 복사'}</span>
                  </button>
                </div>
                <pre className="text-xs md:text-sm font-semibold text-gray-800 whitespace-pre-wrap font-sans leading-relaxed bg-white rounded-xl p-3.5 border border-gray-200/70">
                  {buildJiraBodyText(selectedIssue)}
                </pre>
              </div>

              {/* 3. 이슈에 대한 자세한 설명 */}
              <div className="bg-blue-50/50 rounded-2xl p-4 border border-blue-200/70">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-extrabold text-blue-800">3. 이슈에 대한 자세한 설명 (기획·시안 근거)</span>
                  {selectedIssue.sourceRef && (
                    <span className="text-[11px] font-bold bg-white text-blue-700 px-2.5 py-0.5 rounded-full border border-blue-200">
                      근거: {selectedIssue.sourceRef}
                    </span>
                  )}
                </div>
                <p className="text-xs md:text-sm text-gray-800 leading-relaxed whitespace-pre-line font-medium">
                  {selectedIssue.detailedExplanation}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 우하단 플로팅 'QA Agent' 버튼 & 폴딩/언폴딩 정책 질의 대화창            */}
      {/* ===================================================================== */}
      <div className="fixed bottom-5 right-5 z-[110] flex flex-col items-end">
        {/* 언폴딩 대화창 */}
        {agentOpen && (
          <div className="mb-3 w-[calc(100vw-32px)] sm:w-[390px] h-[520px] max-h-[calc(100dvh-110px)] bg-white/90 backdrop-blur-2xl rounded-3xl shadow-[0_25px_60px_rgba(0,0,0,0.22)] border border-white flex flex-col overflow-hidden animate-scale-up origin-bottom-right">
            {/* 헤더 */}
            <div className="px-5 py-3.5 bg-gray-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center space-x-2.5 min-w-0">
                <div className="w-7 h-7 rounded-xl bg-blue-500/20 border border-blue-400/40 flex items-center justify-center shrink-0">
                  <Sparkles className="w-3.5 h-3.5 text-blue-300" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold tracking-wide flex items-center space-x-1.5">
                    <span>QA Agent</span>
                    <span className="text-[9px] bg-blue-500/30 text-blue-200 px-1.5 py-0.2 rounded-full">정책·스펙 Q&A</span>
                  </div>
                  <div className="text-[10px] text-gray-400 truncate">
                    {activeProject ? `${activeProject.name} (${projectPages.length}p 학습됨)` : '프로젝트를 선택하세요'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAgentOpen(false)}
                className="p-1.5 rounded-xl text-gray-400 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 메시지 영역 */}
            <div className="flex-1 overflow-y-auto no-scrollbar p-4 space-y-3 bg-gray-50/60">
              {chatMessages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center px-4">
                  <div className="w-11 h-11 rounded-2xl bg-white shadow-sm border border-gray-100 flex items-center justify-center mb-3">
                    <MessageSquare className="w-5 h-5 text-gray-500" />
                  </div>
                  <p className="text-xs font-bold text-gray-700 mb-1">기획 정책이나 정상 동작 여부를 물어보세요</p>
                  <p className="text-[11px] text-gray-400 leading-relaxed">
                    예: &ldquo;2차 인증 5회 틀리면 토스트야 다이얼로그야?&rdquo;<br />
                    &ldquo;상점 등록 중 나가면 전화번호 임시 저장 돼?&rdquo;
                  </p>
                </div>
              ) : (
                chatMessages.map((m, i) => (
                  <div key={i} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                    <div
                      className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line shadow-sm ${
                        m.role === 'user'
                          ? 'bg-gray-900 text-white font-medium rounded-br-md'
                          : m.isError
                          ? 'bg-red-50 text-red-700 border border-red-200'
                          : 'bg-white text-gray-800 border border-gray-200/80 font-medium rounded-bl-md'
                      }`}
                    >
                      {m.content}
                    </div>

                    {/* 근거 시안 페이지 클릭 칩 */}
                    {m.references?.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1.5 max-w-[88%]">
                        {m.references.map((r, rIdx) => (
                          <button
                            key={rIdx}
                            type="button"
                            onClick={() => r.imageUrl && setZoomImage(r.imageUrl)}
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border flex items-center space-x-1 ${
                              r.imageUrl
                                ? 'bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100 cursor-pointer'
                                : 'bg-gray-100 text-gray-600 border-gray-200 cursor-default'
                            }`}
                          >
                            {r.imageUrl && <Eye className="w-2.5 h-2.5" />}
                            <span className="truncate max-w-[160px]">{r.docName} p.{r.pageNum}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}

              {chatLoading && (
                <div className="flex items-start">
                  <div className="bg-white border border-gray-200/80 rounded-2xl rounded-bl-md px-4 py-2.5 text-xs text-gray-500 font-semibold shadow-sm animate-pulse">
                    정책 문서 대조 중...
                  </div>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {/* 입력창 */}
            <form onSubmit={handleSendChat} className="p-3 bg-white border-t border-gray-200/80 flex items-center space-x-2 shrink-0">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                disabled={chatLoading}
                placeholder="정책이나 스펙에 대해 질문하세요..."
                className="flex-1 bg-gray-100/90 rounded-xl px-3.5 py-2.5 text-xs font-medium text-gray-800 outline-none focus:bg-white focus:ring-2 focus:ring-gray-900/10 transition-all"
              />
              <button
                type="submit"
                disabled={!chatInput.trim() || chatLoading}
                className="p-2.5 rounded-xl bg-gray-900 hover:bg-black disabled:bg-gray-300 text-white transition-colors shadow-sm shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        )}

        {/* 플로팅 폴딩/언폴딩 트리거 버튼 */}
        <button
          type="button"
          onClick={() => setAgentOpen(!agentOpen)}
          className="group relative flex items-center space-x-2.5 bg-gray-900 hover:bg-black text-white pl-4 pr-5 py-3.5 rounded-full shadow-[0_12px_35px_rgba(0,0,0,0.3)] border border-white/15 transition-all duration-300 hover:scale-105 active:scale-95"
        >
          <span className="w-2 h-2 rounded-full bg-blue-400 animate-pulse"></span>
          <Sparkles className="w-4 h-4 text-blue-300" />
          <span className="text-xs font-extrabold tracking-wide">QA Agent</span>
        </button>
      </div>

      {/* 새 검증 프로젝트 생성 모달 */}
      {showProjectModal && (
        <div className="fixed inset-0 bg-gray-900/40 backdrop-blur-md z-[130] flex items-center justify-center p-4 animate-fast-fade">
          <div className="bg-white/85 backdrop-blur-2xl rounded-3xl shadow-2xl p-7 w-full max-w-[380px] border border-white animate-scale-up">
            <h3 className="text-lg font-bold text-gray-900 mb-1">새 검증 프로젝트 생성</h3>
            <p className="text-xs text-gray-500 mb-5">피그마 시안과 정책서를 묶어 관리할 단위 프로젝트명을 입력하세요.</p>
            <form onSubmit={handleCreateProject} className="space-y-4">
              <input
                type="text"
                autoFocus
                value={newProjectName}
                onChange={(e) => setNewProjectName(e.target.value)}
                placeholder="예: 동네상점 Phase.2"
                className="w-full bg-white border border-gray-200 rounded-2xl px-4 py-3 text-sm font-semibold text-gray-800 outline-none focus:border-blue-500 shadow-inner"
              />
              <div className="flex space-x-2.5">
                <button
                  type="button"
                  onClick={() => setShowProjectModal(false)}
                  className="flex-1 py-3 rounded-2xl bg-gray-100 text-gray-600 text-xs font-bold hover:bg-gray-200 transition-colors"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={!newProjectName.trim()}
                  className="flex-1 py-3 rounded-2xl bg-gray-900 text-white text-xs font-bold hover:bg-black disabled:opacity-40 transition-colors shadow-md"
                >
                  생성하기
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 전체화면 다크 글래스모피즘 이미지 뷰어 (스샷 & 피그마 시안 줌인용) */}
      {zoomImage && (
        <div
          onClick={() => setZoomImage(null)}
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/85 backdrop-blur-md p-4 md:p-10 cursor-zoom-out animate-fast-fade"
        >
          <button
            type="button"
            className="absolute top-6 right-6 p-2.5 bg-white/10 hover:bg-white/20 text-white rounded-full transition-all"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={zoomImage}
            alt="Zoomed Preview"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-full object-contain rounded-2xl shadow-[0_30px_60px_rgba(0,0,0,0.8)] cursor-default"
          />
        </div>
      )}
    </div>
  );
};