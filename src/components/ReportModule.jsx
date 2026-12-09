import React, { useState, useEffect } from 'react';
import {
  FileBarChart2, Sparkles, Search, LayoutDashboard, LogOut, Power,
  CheckCircle2, AlertTriangle, Layers, Flame, Copy, Check, Trash2,
  ExternalLink, Clock, BookOpen, X, Folder, ChevronDown, PanelLeft
} from 'lucide-react';
import {
  collection, onSnapshot, addDoc, deleteDoc, doc, serverTimestamp, query, orderBy
} from 'firebase/firestore';
import { db } from '../firebaseConfig';
import { SidebarFavorites } from './SidebarFavorites';

export const ReportDashboard = ({ user, onNavigate, onLogout, onQuit }) => {
  const [sidebarOpen, setSidebarOpen] = useState(() => typeof window !== 'undefined' ? window.innerWidth >= 768 : true);
  const [epicInput, setEpicInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [savedReports, setSavedReports] = useState([]);
  const [activeReport, setActiveReport] = useState(null);
  const [copied, setCopied] = useState(false);

  // QA Board 내보내기 모달 상태
  const [showExportModal, setShowExportModal] = useState(false);
  const [largeCats, setLargeCats] = useState([]);
  const [selectedLargeId, setSelectedLargeId] = useState('');
  const [exportSuccess, setExportSuccess] = useState(false);

  const isViewer = user?.role === 'viewer';

  // 저장된 종료 보고서 이력 구독
  useEffect(() => {
    const q = query(collection(db, 'qa_reports'));
    const unsub = onSnapshot(q, (snap) => {
      const list = snap.docs
        .map(d => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (b.generatedAt || '').localeCompare(a.generatedAt || ''));
      setSavedReports(list);
    });
    return () => unsub();
  }, []);

  // QA Board 대분류 목록 구독 (내보내기용)
  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'boardLargeCategories'), (snap) => {
      const cats = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setLargeCats(cats);
      if (cats.length > 0 && !selectedLargeId) setSelectedLargeId(cats[0].id);
    });
    return () => unsub();
  }, []);

  const handleAnalyze = async (e) => {
    e.preventDefault();
    if (!epicInput.trim() || loading) return;

    setLoading(true);
    setErrorMsg('');

    try {
      const res = await fetch('/api/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ epicInput: epicInput.trim() })
      });
      const data = await res.json();

      if (!res.ok) {
        setErrorMsg(data.error || '분석 중 오류가 발생했습니다.');
        setLoading(false);
        return;
      }

      const reportPayload = {
        ...data,
        authorName: user?.name || 'QA Analyst',
        authorId: user?.id || user?.email || 'user',
        createdAt: serverTimestamp()
      };

      if (!isViewer) {
        const docRef = await addDoc(collection(db, 'qa_reports'), reportPayload);
        setActiveReport({ id: docRef.id, ...reportPayload });
      } else {
        setActiveReport(reportPayload);
      }
      setEpicInput('');
    } catch (err) {
      console.error(err);
      setErrorMsg('서버 통신 중 오류가 발생했습니다. 네트워크 또는 환경변수를 확인해주세요.');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteReport = async (e, id) => {
    e.stopPropagation();
    if (isViewer || !id) return;
    await deleteDoc(doc(db, 'qa_reports', id));
    if (activeReport?.id === id) setActiveReport(null);
  };

  // 슬랙 / 위키 공유용 깔끔한 텍스트 포맷 변환
  const buildPlainTextReport = (rep) => {
    if (!rep) return '';
    const { epicKey, epicSummary, metrics, aiAnalysis, unresolvedIssues } = rep;
    const lines = [
      `■ [${epicKey}] ${epicSummary} - QA 검증 종료 보고서`,
      `• 판정 등급: ${aiAnalysis?.signOffGrade || '-'}`,
      `• 전체 이슈: 총 ${metrics?.totalCount}건 (조치 완료 ${metrics?.resolvedCount}건 / 미해결·이월 ${metrics?.unresolvedCount}건 / 조치율 ${metrics?.resolutionRate}%)`,
      ``,
      `[1. 최종 검증 총평]`,
      `${aiAnalysis?.executiveSummary || '-'}`,
      ``,
      `[2. 플랫폼 유형별 발생량 및 경향 분석]`
    ];

    (metrics?.platformStats || []).forEach(ps => {
      const trend = (aiAnalysis?.platformAnalysis || []).find(p => p.platform === ps.platform);
      lines.push(`• ${ps.platform}: ${ps.total}건 (비중 ${ps.sharePercent}%, 조치율 ${ps.resolutionRate}%)`);
      if (trend) {
        lines.push(`  - 핵심 경향: ${trend.trendHeadline}`);
        lines.push(`  - 상세 분석: ${trend.trendDetail}`);
      }
    });

    if (aiAnalysis?.defectHotspots?.length) {
      lines.push(``, `[3. 주요 결함 집중 영역 (Hotspots)]`);
      aiAnalysis.defectHotspots.forEach((h, idx) => {
        lines.push(`${idx + 1}. ${h.area} (${h.issueCountEstimate || ''}): ${h.description}`);
      });
    }

    lines.push(``, `[4. 미해결 / 이월 이슈 결산 (Known Issues)]`);
    lines.push(`${aiAnalysis?.knownIssuesSummary || '-'}`);
    if (unresolvedIssues?.length > 0) {
      unresolvedIssues.forEach(u => {
        lines.push(`  - [${u.key}][${u.platform}][${u.priority}][${u.status}] ${u.summary}`);
      });
    }
    return lines.join('\n');
  };

  const handleCopyReport = () => {
    if (!activeReport) return;
    navigator.clipboard.writeText(buildPlainTextReport(activeReport)).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  // QA Board 게시글(HTML)로 즉시 발행
  const handleExportToBoard = async () => {
    if (!activeReport || !selectedLargeId) return;
    const { epicKey, epicSummary, metrics, aiAnalysis, unresolvedIssues } = activeReport;

    const htmlContent = `
      <h2>1. 최종 검증 요약 (${aiAnalysis?.signOffGrade || ''})</h2>
      <p><b>대상 에픽:</b> [${epicKey}] ${epicSummary}</p>
      <p><b>최종 결산:</b> 총 <b>${metrics?.totalCount}건</b> 등록 / 조치 완료 <b>${metrics?.resolvedCount}건</b> / 잔여(이월) <b>${metrics?.unresolvedCount}건</b> (최종 조치율 <b>${metrics?.resolutionRate}%</b>)</p>
      <p>${aiAnalysis?.executiveSummary || ''}</p>
      <hr/>
      <h2>2. 플랫폼 유형별 이슈 등록량 및 경향성</h2>
      <ul>
        ${(metrics?.platformStats || []).map(ps => {
          const trend = (aiAnalysis?.platformAnalysis || []).find(p => p.platform === ps.platform);
          return `<li><b>${ps.platform}</b> — 총 ${ps.total}건 (비중 ${ps.sharePercent}%, 완료 ${ps.resolved}건, 조치율 ${ps.resolutionRate}%)<br/>${trend ? `<b>[${trend.trendHeadline}]</b> ${trend.trendDetail}` : ''}</li>`;
        }).join('')}
      </ul>
      <hr/>
      <h2>3. 주요 결함 집중 영역 (Hotspots)</h2>
      <ul>
        ${(aiAnalysis?.defectHotspots || []).map(h => `<li><b>${h.area} (${h.issueCountEstimate || ''})</b>: ${h.description}</li>`).join('')}
      </ul>
      <hr/>
      <h2>4. 잔여 및 이월 이슈 결산 (Known Issues)</h2>
      <p>${aiAnalysis?.knownIssuesSummary || ''}</p>
      <ul>
        ${(unresolvedIssues || []).map(u => `<li>[${u.key}] [${u.platform}] [${u.priority}] (${u.status}) ${u.summary}</li>`).join('')}
      </ul>
    `;

    await addDoc(collection(db, 'boardPosts'), {
      largeId: selectedLargeId,
      mediumId: 'Uncategorized',
      title: `[검증종료보고서] [${epicKey}] ${epicSummary}`,
      content: htmlContent,
      authorId: user?.id || user?.email || 'user',
      authorName: user?.name || 'User',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });

    setExportSuccess(true);
    setTimeout(() => {
      setExportSuccess(false);
      setShowExportModal(false);
    }, 1200);
  };

  const getGradeBadgeStyle = (grade = '') => {
    if (grade.includes('안정')) return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (grade.includes('주의') || grade.includes('위험')) return 'bg-red-50 text-red-700 border-red-200';
    return 'bg-amber-50 text-amber-700 border-amber-200';
  };

  return (
    <div className="w-screen h-[100dvh] bg-[#f8f9fa] flex flex-col overflow-hidden animate-simple-fade">
      {/* 공통 상단 헤더: 모바일에서는 이미지를 가리지 않도록 비움 */}
      <header className="h-14 md:h-20 px-4 md:px-8 flex justify-between items-center bg-[url('/header-bg.jpg')] bg-cover bg-[length:100%_100%] shrink-0 relative z-50 shadow-[0_12px_25px_-5px_rgba(0,0,0,0.4)] md:shadow-[0_15px_30px_-5px_rgba(0,0,0,0.5)]">
        <div className="flex items-center space-x-3"></div>
        <div className="hidden md:flex items-center space-x-4">
          <div className="flex items-center space-x-2 bg-gray-50 px-3 py-1.5 rounded-full border border-gray-200 shadow-sm cursor-default">
            <div className="w-6 h-6 rounded-full bg-gray-800 flex items-center justify-center text-white text-[10px] font-medium overflow-hidden">
              {user?.profileImage ? <img src={user.profileImage} alt="profile" className="w-full h-full object-cover" /> : user?.name?.charAt(0) || 'U'}
            </div>
            <span className="text-xs font-medium text-gray-700">{user?.name || 'User'}</span>
          </div>
          <div className="h-4 w-px bg-gray-200"></div>
          <button onClick={onLogout} className="text-gray-400 hover:text-gray-800 transition-colors p-1.5 hover-breath rounded-md"><LogOut className="w-4 h-4" /></button>
          <button onClick={onQuit} className="text-gray-400 hover:text-red-500 transition-colors p-1.5 hover-breath rounded-md"><Power className="w-4 h-4" /></button>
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
          <button onClick={onQuit} className="p-1.5 bg-white border border-gray-200 rounded-lg text-gray-500 hover:text-red-500 shadow-sm"><Power className="w-3.5 h-3.5" /></button>
        </div>
      </div>

      <div
        className="flex flex-1 overflow-hidden relative bg-[#f0f2f5] bg-cover bg-center bg-no-repeat"
        style={{ backgroundImage: "url('/project-bg.webp')" }}
      >
        {/* 모바일에서 사이드바 열렸을 때 배경 어둡게 처리 (터치 시 닫힘) */}
        {sidebarOpen && (
          <div
            onClick={() => setSidebarOpen(false)}
            className="md:hidden fixed inset-0 bg-black/30 backdrop-blur-[1px] z-30 animate-fast-fade"
          />
        )}

        {/* 좌측 사이드바: 상단 그림자 침범 방지를 위해 pt-6 md:pt-8 여백 확보 */}
        <aside className={`fixed md:relative top-[104px] md:top-0 bottom-0 left-0 bg-white/95 md:bg-white/60 backdrop-blur-xl rounded-r-2xl shadow-2xl md:shadow-[-5px_0_30px_rgba(0,0,0,0.02)] transition-all duration-300 ease-in-out flex flex-col justify-between z-40 md:z-10 overflow-hidden whitespace-nowrap ${sidebarOpen ? 'w-64' : 'w-0'}`}>
          <div className="px-4 pb-4 pt-6 md:pt-8 flex-1 flex flex-col overflow-hidden w-64">
            <div className="text-xs font-semibold text-gray-400 tracking-wider mb-3 px-3">MENU</div>
            <button onClick={() => onNavigate('board')} className="w-full flex items-center space-x-3 px-3 py-2.5 rounded-xl text-gray-500 hover:bg-gray-50 hover:text-gray-900 transition-colors">
              <LayoutDashboard className="w-4 h-4" /><span className="text-sm font-medium">Functional Board</span>
            </button>
            <button onClick={() => setActiveReport(null)} className={`w-full flex items-center space-x-3 px-3 py-2.5 rounded-xl mt-1 transition-colors ${!activeReport ? 'bg-blue-50/70 text-blue-700 font-bold border border-blue-100 shadow-sm' : 'text-gray-600 hover:bg-gray-50'}`}>
              <Sparkles className="w-4 h-4" /><span className="text-sm">새 종료 보고서 분석</span>
            </button>

            <div className="h-px bg-gray-200/60 my-4 mx-3"></div>
            <div className="text-[10px] font-bold text-gray-400 tracking-wider mb-2 px-3 uppercase flex items-center justify-between">
              <span>Report Archive</span>
              <span>{savedReports.length}</span>
            </div>

            <div className="flex-1 overflow-y-auto no-scrollbar space-y-1 pr-1">
              {savedReports.length === 0 ? (
                <div className="px-3 py-6 text-xs text-gray-400 text-center whitespace-normal leading-relaxed">
                  아직 생성된 종료 보고서가 없습니다.
                </div>
              ) : (
                savedReports.map(rep => (
                  <div
                    key={rep.id}
                    onClick={() => setActiveReport(rep)}
                    className={`group w-full px-3 py-2.5 rounded-xl cursor-pointer transition-all flex items-center justify-between ${activeReport?.id === rep.id ? 'bg-white text-gray-900 shadow-sm border border-gray-200 font-bold' : 'text-gray-600 hover:bg-white/60'}`}
                  >
                    <div className="min-w-0 flex-1 pr-2">
                      <div className="flex items-center space-x-1.5 mb-0.5">
                        <span className="text-[10px] font-extrabold text-blue-600">{rep.epicKey}</span>
                        <span className="text-[9px] text-gray-400">{rep.generatedAt ? new Date(rep.generatedAt).toLocaleDateString('ko-KR') : ''}</span>
                      </div>
                      <div className="text-xs truncate" title={rep.epicSummary}>{rep.epicSummary}</div>
                    </div>
                    {!isViewer && (
                      <button
                        onClick={(e) => handleDeleteReport(e, rep.id)}
                        className="opacity-0 group-hover:opacity-100 p-1 text-gray-300 hover:text-red-500 rounded transition-all shrink-0"
                        title="보고서 삭제"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          <SidebarFavorites db={db} user={user} onNavigate={onNavigate} sidebarOpen={sidebarOpen} currentModule="report" />
        </aside>

        {/* 미니멀 사이드바 폴딩 핸들 (PC 전용) */}
        <button
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className={`hidden md:flex absolute top-1/2 -translate-y-1/2 z-30 items-center justify-center transition-all duration-300 ease-in-out group outline-none w-3 h-14 rounded-r-lg backdrop-blur-md shadow-[3px_0_10px_-3px_rgba(0,0,0,0.05)] bg-white/30 hover:bg-white/50 ${sidebarOpen ? 'left-[256px]' : 'left-0'}`}
        >
          <div className="w-[1.5px] h-5 bg-gray-400/40 rounded-full group-hover:bg-gray-500/60"></div>
        </button>

        {/* 메인 영역 */}
        <main className={`flex-1 overflow-y-auto no-scrollbar p-4 md:p-8 transition-all duration-300 ${!sidebarOpen ? 'md:ml-12' : ''}`}>
          <div className="max-w-5xl mx-auto w-full pb-16">
            {/* 상단 타이틀 & 검색 입력 바 */}
            <div className="mb-6">
              <div className="flex items-center space-x-2.5 mb-1">
                <h1 className="text-2xl font-bold text-gray-800">QA Sign-off Report</h1>
                <span className="text-[10px] bg-gray-900 text-white px-2.5 py-0.5 rounded-full font-bold tracking-wider uppercase shadow-sm">JIRA × Gemini AI</span>
              </div>
              <p className="text-sm text-gray-500 font-medium">에픽(상위항목) 링크, 에픽 키 또는 에픽명을 입력하면 플랫폼별 결함 발생량과 경향성을 분석해 검증 종료 보고서를 작성합니다.</p>
            </div>

            <form onSubmit={handleAnalyze} className="bg-white/90 backdrop-blur-xl p-3 rounded-2xl shadow-md border border-gray-200/80 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:space-x-3 mb-6 md:mb-8">
              <div className="flex items-center flex-1 min-w-0">
                <div className="pl-2 md:pl-3 pr-2 text-gray-400 shrink-0"><Search className="w-5 h-5" /></div>
                <input
                  type="text"
                  value={epicInput}
                  onChange={(e) => setEpicInput(e.target.value)}
                  disabled={loading}
                  placeholder="에픽 링크, 에픽 키(EPIC-1204) 또는 에픽명 입력"
                  className="flex-1 min-w-0 bg-transparent text-sm font-medium text-gray-800 outline-none placeholder:text-gray-400 py-2"
                />
                {epicInput && !loading && (
                  <button type="button" onClick={() => setEpicInput('')} className="p-1 text-gray-400 hover:text-gray-600 shrink-0">
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                disabled={loading || !epicInput.trim()}
                className={`w-full sm:w-auto justify-center px-6 py-3 rounded-xl text-sm font-bold text-white flex items-center space-x-2 transition-all shadow-md shrink-0 ${loading || !epicInput.trim() ? 'bg-gray-400 cursor-not-allowed' : 'bg-gray-900 hover:bg-black hover-breath'}`}
              >
                <Sparkles className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                <span>{loading ? 'JIRA 이슈 분석 중...' : '종료 보고서 생성'}</span>
              </button>
            </form>

            {errorMsg && (
              <div className="mb-6 bg-red-50/90 border border-red-200 text-red-700 px-5 py-4 rounded-2xl text-sm font-medium flex items-center shadow-sm animate-fast-fade">
                <AlertTriangle className="w-5 h-5 mr-3 shrink-0 text-red-500" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* 로딩 애니메이션 상태 */}
            {loading && (
              <div className="bg-white/90 backdrop-blur-xl rounded-3xl border border-gray-200/80 shadow-lg p-16 flex flex-col items-center justify-center text-center animate-fade-in">
                <div className="relative w-20 h-20 mb-6 flex items-center justify-center">
                  <div className="absolute inset-0 rounded-full border-4 border-gray-100"></div>
                  <div className="absolute inset-0 rounded-full border-4 border-gray-900 border-t-transparent animate-spin"></div>
                  <FileBarChart2 className="w-8 h-8 text-gray-800 animate-pulse" />
                </div>
                <h3 className="text-lg font-bold text-gray-800 mb-2">JIRA 하위 결함 수집 및 플랫폼별 경향성 분석 중</h3>
                <p className="text-xs text-gray-500 leading-relaxed max-w-md">
                  에픽에 연결된 모든 이슈의 플랫폼 유형, 현상분류, 상세 본문을 정밀 판독하여 검증 종료 보고서를 조립하고 있습니다 (약 5~12초 소요)...
                </p>
              </div>
            )}

            {/* 빈 대기 화면 */}
            {!loading && !activeReport && (
              <div className="bg-white/70 backdrop-blur-md rounded-3xl border border-dashed border-gray-300 p-16 text-center animate-fade-in">
                <div className="w-16 h-16 bg-white rounded-2xl shadow-sm border border-gray-100 flex items-center justify-center mx-auto mb-4">
                  <FileBarChart2 className="w-8 h-8 text-gray-400" />
                </div>
                <h3 className="text-base font-bold text-gray-700 mb-1">분석할 에픽 정보를 입력하거나 좌측 보관함에서 보고서를 선택하세요</h3>
                <p className="text-xs text-gray-500">JIRA 링크를 그대로 붙여넣어도 에픽 키를 자동으로 추출합니다.</p>
              </div>
            )}

            {/* 생성된 검증 종료 보고서 본문 뷰어 */}
            {!loading && activeReport && (
              <div className="bg-white rounded-3xl shadow-[0_20px_50px_rgba(0,0,0,0.08)] border border-gray-200/80 overflow-hidden animate-fade-in">
                {/* 보고서 문서 헤더 */}
                <div className="px-5 py-5 md:px-8 md:py-6 border-b border-gray-200 flex flex-wrap justify-between items-start gap-4">
                  <div>
                    <div className="flex items-center space-x-2.5 mb-2">
                      <span
                        onClick={() => activeReport.domain && window.open(`https://${activeReport.domain}/browse/${activeReport.epicKey}`, '_blank')}
                        className="text-xs font-extrabold bg-blue-600 text-white px-2.5 py-1 rounded-md cursor-pointer hover:bg-blue-700 transition-colors inline-flex items-center"
                      >
                        {activeReport.epicKey} <ExternalLink className="w-3 h-3 ml-1" />
                      </span>
                      <span className={`text-xs font-bold px-3 py-1 rounded-full border ${getGradeBadgeStyle(activeReport.aiAnalysis?.signOffGrade)}`}>
                        {activeReport.aiAnalysis?.signOffGrade || '검증 완료'}
                      </span>
                      <span className="text-xs text-gray-400 flex items-center">
                        <Clock className="w-3.5 h-3.5 mr-1" />
                        {activeReport.generatedAt ? new Date(activeReport.generatedAt).toLocaleString('ko-KR') : ''}
                      </span>
                    </div>
                    <h2 className="text-2xl font-extrabold text-gray-900 tracking-tight">
                      {activeReport.epicSummary} <span className="text-gray-400 font-semibold text-lg">— 검증 종료 보고서</span>
                    </h2>
                  </div>

                  {/* 액션 버튼: 복사 & QA Board 발행 */}
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={handleCopyReport}
                      className="px-3.5 py-2 rounded-xl bg-white border border-gray-200 text-xs font-bold text-gray-700 hover:bg-gray-100 transition-colors shadow-sm flex items-center"
                    >
                      {copied ? <Check className="w-4 h-4 mr-1.5 text-emerald-600" /> : <Copy className="w-4 h-4 mr-1.5 text-gray-500" />}
                      {copied ? '복사 완료!' : '보고서 텍스트 복사'}
                    </button>
                    {!isViewer && (
                      <button
                        onClick={() => setShowExportModal(true)}
                        className="px-3.5 py-2 rounded-xl bg-gray-900 text-white text-xs font-bold hover:bg-black transition-colors shadow-sm flex items-center"
                      >
                        <BookOpen className="w-4 h-4 mr-1.5" /> QA Board로 발행
                      </button>
                    )}
                  </div>
                </div>

                <div className="p-5 md:p-8 space-y-6 md:space-y-8">
                  {/* 섹션 1: 핵심 KPI 숫자 요약 & 총평 */}
                  <section>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4 mb-5">
                      <div className="bg-gray-50 rounded-2xl p-4 border border-gray-100">
                        <span className="text-[11px] font-bold text-gray-400 uppercase">총 등록 결함</span>
                        <div className="text-2xl font-black text-gray-900 mt-1">{activeReport.metrics?.totalCount || 0}<span className="text-xs font-semibold text-gray-500 ml-1">건</span></div>
                      </div>
                      <div className="bg-emerald-50/60 rounded-2xl p-4 border border-emerald-100">
                        <span className="text-[11px] font-bold text-emerald-600 uppercase">조치 완료 (Closed)</span>
                        <div className="text-2xl font-black text-emerald-700 mt-1">{activeReport.metrics?.resolvedCount || 0}<span className="text-xs font-semibold ml-1">건</span></div>
                      </div>
                      <div className="bg-amber-50/60 rounded-2xl p-4 border border-amber-100">
                        <span className="text-[11px] font-bold text-amber-600 uppercase">잔여 / 이월 이슈</span>
                        <div className="text-2xl font-black text-amber-700 mt-1">{activeReport.metrics?.unresolvedCount || 0}<span className="text-xs font-semibold ml-1">건</span></div>
                      </div>
                      <div className="bg-blue-50/60 rounded-2xl p-4 border border-blue-100">
                        <span className="text-[11px] font-bold text-blue-600 uppercase">최종 결함 조치율</span>
                        <div className="text-2xl font-black text-blue-700 mt-1">{activeReport.metrics?.resolutionRate || 0}<span className="text-sm font-bold ml-0.5">%</span></div>
                      </div>
                    </div>

                    <div className="bg-gray-900 text-white rounded-2xl p-6 shadow-md">
                      <div className="text-[11px] font-bold text-blue-300 uppercase tracking-wider mb-2 flex items-center">
                        <CheckCircle2 className="w-4 h-4 mr-1.5" /> 1. 최종 검증 총평 (Executive Sign-off Summary)
                      </div>
                      <p className="text-sm leading-relaxed text-gray-100 font-medium whitespace-pre-line">
                        {activeReport.aiAnalysis?.executiveSummary}
                      </p>
                    </div>
                  </section>

                  {/* 섹션 2: 플랫폼 유형별 정량 비교 + 정성 경향 분석 */}
                  <section>
                    <h3 className="text-base font-extrabold text-gray-800 mb-4 flex items-center">
                      <Layers className="w-5 h-5 mr-2 text-blue-600" /> 2. 플랫폼 유형별 이슈 등록량 및 경향성 분석
                    </h3>

                    {/* 플랫폼 정량 비교 테이블 바 */}
                    <div className="bg-gray-50 rounded-2xl p-5 border border-gray-200/70 mb-5 space-y-3">
{(activeReport.metrics?.platformStats || []).map(ps => (
  <div key={ps.platform} className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-4">
    <div className="flex justify-between sm:block sm:w-28 shrink-0">
      <span className="font-bold text-xs text-gray-800 truncate" title={ps.platform}>{ps.platform}</span>
      <span className="sm:hidden text-[11px] font-semibold text-gray-600">
        <strong className="text-gray-900 font-extrabold">{ps.total}건</strong> ({ps.sharePercent}%) · <span className="text-emerald-600 font-bold">{ps.resolutionRate}%</span>
      </span>
    </div>
    <div className="flex-1 bg-gray-200/80 h-2.5 rounded-full overflow-hidden">
      <div className="bg-blue-600 h-full rounded-full transition-all duration-700" style={{ width: `${ps.sharePercent}%` }}></div>
    </div>
<div className="hidden sm:block w-48 shrink-0 text-right text-xs font-semibold text-gray-600">
      <strong className="text-gray-900 font-extrabold">{ps.total}건</strong> ({ps.sharePercent}%) · 완료율 <span className="text-emerald-600 font-bold">{ps.resolutionRate}%</span>
    </div>
  </div>
))}
                    </div>

                    {/* 플랫폼별 AI 경향성 브리핑 카드 */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {(activeReport.aiAnalysis?.platformAnalysis || []).map((pa, idx) => {
                        const stat = (activeReport.metrics?.platformStats || []).find(s => s.platform === pa.platform);
                        return (
                          <div key={idx} className="bg-white rounded-2xl p-5 border border-gray-200 shadow-sm flex flex-col justify-between">
                            <div>
                              <div className="flex items-center justify-between mb-2.5">
                                <span className="text-xs font-extrabold bg-gray-900 text-white px-2.5 py-1 rounded-md">{pa.platform}</span>
                                {stat && (
                                  <span className="text-[11px] font-bold text-gray-500">
                                    등록 {stat.total}건 / 미해결 {stat.unresolved}건
                                  </span>
                                )}
                              </div>
                              <h4 className="text-sm font-extrabold text-gray-800 mb-2">{pa.trendHeadline}</h4>
                              <p className="text-xs text-gray-600 leading-relaxed mb-3">{pa.trendDetail}</p>
                            </div>
                            {pa.mainDefectTypes?.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 pt-2 border-t border-gray-100">
                                {pa.mainDefectTypes.map((kw, kIdx) => (
                                  <span key={kIdx} className="text-[10px] font-bold bg-blue-50 text-blue-700 px-2 py-0.5 rounded border border-blue-100">
                                    #{kw}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>

                  {/* 섹션 3: 결함 집중 영역 (Defect Hotspots) */}
                  {activeReport.aiAnalysis?.defectHotspots?.length > 0 && (
                    <section>
                      <h3 className="text-base font-extrabold text-gray-800 mb-4 flex items-center">
                        <Flame className="w-5 h-5 mr-2 text-orange-500" /> 3. 주요 결함 집중 영역 (Defect Hotspots)
                      </h3>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {activeReport.aiAnalysis.defectHotspots.map((spot, idx) => (
                          <div key={idx} className="bg-orange-50/40 border border-orange-200/70 rounded-2xl p-4">
                            <div className="flex items-center justify-between mb-1.5">
                              <span className="text-xs font-extrabold text-orange-700">TOP {idx + 1}. {spot.area}</span>
                              {spot.issueCountEstimate && (
                                <span className="text-[10px] font-bold bg-white text-orange-600 px-2 py-0.5 rounded-full border border-orange-200">{spot.issueCountEstimate}</span>
                              )}
                            </div>
                            <p className="text-xs text-gray-700 leading-relaxed">{spot.description}</p>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* 섹션 4: 미해결 / 이월 이슈 결산 (Known Issues) */}
                  <section>
                    <h3 className="text-base font-extrabold text-gray-800 mb-3 flex items-center">
                      <AlertTriangle className="w-5 h-5 mr-2 text-amber-500" /> 4. 미해결 / 이월 이슈 결산 (Known Issues)
                    </h3>
                    <div className="bg-amber-50/50 border border-amber-200/70 rounded-2xl p-4 mb-4 text-xs text-gray-700 font-medium leading-relaxed">
                      {activeReport.aiAnalysis?.knownIssuesSummary || '전량 조치 완료되었습니다.'}
                    </div>

                    {activeReport.unresolvedIssues?.length > 0 && (
<div className="border border-gray-200 rounded-xl overflow-x-auto">
  <table className="w-full min-w-[540px] text-left border-collapse">
                          <thead className="bg-gray-50 text-[10px] font-bold text-gray-500 uppercase">
                            <tr>
                              <th className="px-4 py-2.5 w-28">Key</th>
                              <th className="px-4 py-2.5 w-28">플랫폼</th>
                              <th className="px-4 py-2.5 w-24">우선순위</th>
                              <th className="px-4 py-2.5 w-24">현재 상태</th>
                              <th className="px-4 py-2.5">이슈 요약</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100 text-xs">
                            {activeReport.unresolvedIssues.map(u => (
                              <tr key={u.key} className="hover:bg-gray-50">
                                <td
                                  onClick={() => activeReport.domain && window.open(`https://${activeReport.domain}/browse/${u.key}`, '_blank')}
                                  className="px-4 py-2.5 font-bold text-blue-600 cursor-pointer hover:underline"
                                >
                                  {u.key}
                                </td>
                                <td className="px-4 py-2.5 font-semibold text-gray-700">{u.platform}</td>
                                <td className="px-4 py-2.5 font-medium text-gray-600">{u.priority}</td>
                                <td className="px-4 py-2.5">
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">{u.status}</span>
                                </td>
                                <td className="px-4 py-2.5 text-gray-800 font-medium truncate max-w-md" title={u.summary}>{u.summary}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>

      {/* QA Board 내보내기 모달 */}
      {showExportModal && (
        <div className="fixed inset-0 bg-gray-900/40 backdrop-blur-sm z-[120] flex items-center justify-center p-4 animate-fast-fade">
          <div className="bg-white rounded-3xl shadow-2xl p-6 w-full max-w-sm border border-gray-100">
            <h3 className="text-lg font-bold text-gray-800 mb-1 flex items-center">
              <BookOpen className="w-5 h-5 mr-2 text-blue-600" /> QA Board로 보고서 발행
            </h3>
            <p className="text-xs text-gray-500 mb-5">이 검증 종료 보고서를 저장할 대상 보드를 선택하세요.</p>

            {largeCats.length === 0 ? (
              <p className="text-xs text-red-500 mb-5">생성된 QA Board 대분류가 없습니다. 먼저 Board 메뉴에서 보드를 생성해주세요.</p>
            ) : (
              <div className="mb-6">
                <label className="text-xs font-bold text-gray-500 mb-1.5 block">대상 보드 선택</label>
                <select
                  value={selectedLargeId}
                  onChange={(e) => setSelectedLargeId(e.target.value)}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-sm font-medium text-gray-800 outline-none focus:border-gray-400"
                >
                  {largeCats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
            )}

            <div className="flex space-x-2">
              <button onClick={() => setShowExportModal(false)} className="flex-1 py-2.5 rounded-xl bg-gray-100 text-gray-600 text-sm font-bold hover:bg-gray-200 transition-colors">취소</button>
              <button
                disabled={largeCats.length === 0 || exportSuccess}
                onClick={handleExportToBoard}
                className="flex-1 py-2.5 rounded-xl bg-gray-900 text-white text-sm font-bold hover:bg-black transition-colors shadow-md disabled:opacity-50"
              >
                {exportSuccess ? '발행 완료!' : '발행하기'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};