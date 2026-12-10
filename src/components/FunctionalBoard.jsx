import React, { useState } from 'react';
import { Users, Settings, User, LogOut, Server, Calendar, Bug, KeyRound, MonitorSmartphone, StickyNote, BookOpen, FileBarChart2, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
const AppLogo = ({ className }) => {
  const [imgError, setImgError] = useState(false);
  if (imgError) return <MonitorSmartphone className={`text-gray-800 ${className}`} strokeWidth={1.5} />;
  return <img src="/icon-192x192.png" alt="QA Base" className={`object-contain ${className}`} onError={() => setImgError(true)} />;
};

export const FunctionalBoard = ({ user, onNavigate, onLogout, onShowProfileModal, onShowAdminModal }) => {
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [page, setPage] = useState(0); // ✅ 0: 1페이지, 1: 2페이지 (PC 전용)
  const onlineUsersCount = 1;

  return (
    <div 
      className="w-screen h-[100dvh] bg-[#f8f9fa] flex flex-col animate-simple-fade bg-cover bg-center bg-no-repeat overflow-hidden"
      style={{ backgroundImage: "url('/bg-functional.webp')" }}
    >
      {/* 상단 헤더: 모바일에서는 아트워크를 가리지 않도록 비움 */}
      <header className="h-14 md:h-20 px-4 md:px-8 flex justify-between items-center bg-[url('/header-bg.jpg')] bg-cover bg-[length:100%_100%] shrink-0 relative z-50 shadow-[0_12px_25px_-5px_rgba(0,0,0,0.4)] md:shadow-[0_15px_30px_-5px_rgba(0,0,0,0.5)]">
        <div className="flex items-center space-x-3"></div>
        
        {/* 데스크톱(PC) 전용 우측 컨트롤 */}
        <div className="hidden md:flex items-center space-x-6">
          <div className="flex items-center space-x-2 bg-white px-3 py-1.5 rounded-full border border-gray-200 shadow-md hover-breath cursor-default">
            <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse"></div>
            <Users className="w-4 h-4 text-gray-600" />
            <span className="text-xs font-medium text-gray-700">{onlineUsersCount}명 접속중</span>
          </div>

          {user?.role === 'admin' && (
            <button 
              onClick={onShowAdminModal}
              className="p-2 text-gray-400 hover:text-gray-800 transition-colors hover-breath rounded-full bg-white shadow-sm border border-gray-100"
            >
              <Settings className="w-5 h-5" />
            </button>
          )}

          <div className="relative">
            <div 
              className="flex items-center space-x-3 cursor-pointer hover-breath p-1 pr-3 bg-white rounded-full border border-gray-200 shadow-md"
              onClick={() => setShowProfileMenu(!showProfileMenu)}
            >
              <div className="w-8 h-8 rounded-full bg-gray-800 flex items-center justify-center text-white text-xs font-medium overflow-hidden">
                {user?.profileImage ? <img src={user.profileImage} alt="profile" className="w-full h-full object-cover" /> : user?.name?.charAt(0) || 'U'}
              </div>
              <span className="text-sm font-medium text-gray-700">{user?.name || 'User'}</span>
            </div>

            {showProfileMenu && (
              <div className="absolute right-0 mt-3 w-48 bg-white/90 backdrop-blur-xl rounded-2xl shadow-[0_10px_40px_rgba(0,0,0,0.08)] border border-gray-100 py-2 animate-fast-fade z-50">
                <button 
                  onClick={() => { setShowProfileMenu(false); onShowProfileModal(); }}
                  className="w-full text-left px-4 py-2 text-sm text-gray-600 hover:bg-gray-50 transition-colors flex items-center"
                >
                  <User className="w-4 h-4 mr-3" /> 프로필 수정
                </button>
                <div className="h-px bg-gray-100 my-1"></div>
                <button 
                  onClick={onLogout}
                  className="w-full text-left px-4 py-2 text-sm text-red-500 hover:bg-red-50 transition-colors flex items-center"
                >
                  <LogOut className="w-4 h-4 mr-3" /> 로그아웃
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* 모바일 전용 헤더 하단 컨트롤 바 (좌: 접속중 배지 / 우: 관리자 설정 & 프로필 메뉴) */}
      <div className="md:hidden flex items-center justify-between px-4 pt-3.5 pb-2 bg-white/50 backdrop-blur-md border-b border-white/60 shrink-0 relative z-40">
        <div className="flex items-center space-x-1.5 bg-white px-2.5 py-1 rounded-full border border-gray-200 shadow-sm">
          <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse"></div>
          <Users className="w-3.5 h-3.5 text-gray-600" />
          <span className="text-[11px] font-medium text-gray-700">{onlineUsersCount}명 접속중</span>
        </div>

        <div className="flex items-center space-x-2">
          {user?.role === 'admin' && (
            <button 
              onClick={onShowAdminModal}
              className="p-1.5 text-gray-500 hover:text-gray-800 rounded-full bg-white shadow-sm border border-gray-200"
            >
              <Settings className="w-4 h-4" />
            </button>
          )}

          <div className="relative">
            <div 
              className="flex items-center space-x-2 cursor-pointer p-0.5 pr-2.5 bg-white rounded-full border border-gray-200 shadow-sm"
              onClick={() => setShowProfileMenu(!showProfileMenu)}
            >
              <div className="w-6 h-6 rounded-full bg-gray-800 flex items-center justify-center text-white text-[10px] font-medium overflow-hidden">
                {user?.profileImage ? <img src={user.profileImage} alt="profile" className="w-full h-full object-cover" /> : user?.name?.charAt(0) || 'U'}
              </div>
              <span className="text-[11px] font-semibold text-gray-700">{user?.name || 'User'}</span>
            </div>

            {showProfileMenu && (
              <div className="absolute right-0 mt-2 w-44 bg-white/95 backdrop-blur-xl rounded-2xl shadow-[0_10px_40px_rgba(0,0,0,0.12)] border border-gray-100 py-1.5 animate-fast-fade z-50">
                <button 
                  onClick={() => { setShowProfileMenu(false); onShowProfileModal(); }}
                  className="w-full text-left px-3.5 py-2 text-xs text-gray-600 hover:bg-gray-50 transition-colors flex items-center"
                >
                  <User className="w-3.5 h-3.5 mr-2.5" /> 프로필 수정
                </button>
                <div className="h-px bg-gray-100 my-1"></div>
                <button 
                  onClick={onLogout}
                  className="w-full text-left px-3.5 py-2 text-xs text-red-500 hover:bg-red-50 transition-colors flex items-center"
                >
                  <LogOut className="w-3.5 h-3.5 mr-2.5" /> 로그아웃
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <main className="flex-1 overflow-y-auto px-4 py-6 md:p-12 flex flex-col items-center">
        <div className="w-full max-w-5xl">
          <div className="flex justify-between items-end mb-6 md:mb-10 px-2 md:px-6">
            <div>
              <h2 className="text-2xl md:text-3xl font-bold text-gray-600 mb-1 md:mb-2">Functional Board</h2>
              <p className="text-xs md:text-sm text-gray-500">사용할 QA 기능을 선택하세요.</p>
            </div>
            {/* 우측 상단 페이지 도트 인디케이터 (PC 전용) */}
            <div className="hidden md:flex items-center space-x-2 bg-white/60 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/60 shadow-sm shrink-0">
              <button onClick={() => setPage(0)} className={`h-2 rounded-full transition-all duration-500 ${page === 0 ? 'w-7 bg-gray-800' : 'w-2 bg-gray-400/50 hover:bg-gray-500'}`} />
              <button onClick={() => setPage(1)} className={`h-2 rounded-full transition-all duration-500 ${page === 1 ? 'w-7 bg-gray-800' : 'w-2 bg-gray-400/50 hover:bg-gray-500'}`} />
            </div>
          </div>

          {/* ✅ 모바일은 세로 쭉 나열 / PC(md 이상)만 2페이지 좌우 슬라이드 */}
          <div className="relative">
            {/* 좌측 '<' 시네마틱 화살표 (PC 전용) */}
            <button
              onClick={() => setPage(0)}
              aria-label="이전 페이지"
              className={`hidden md:block absolute -left-5 top-1/2 -translate-y-1/2 z-30 p-2 text-gray-400/80 hover:text-gray-800 transition-all duration-500 outline-none group ${page === 1 ? 'opacity-100 translate-x-0 pointer-events-auto' : 'opacity-0 -translate-x-3 pointer-events-none'}`}
            >
              <ChevronLeft className="w-9 h-9 drop-shadow-[0_2px_8px_rgba(0,0,0,0.08)] transition-transform duration-300 group-hover:-translate-x-1 group-hover:scale-110" strokeWidth={1.3} />
            </button>

            {/* 우측 '>' 시네마틱 화살표 (PC 전용) */}
            <button
              onClick={() => setPage(1)}
              aria-label="다음 페이지"
              className={`hidden md:block absolute -right-5 top-1/2 -translate-y-1/2 z-30 p-2 text-gray-400/80 hover:text-gray-800 transition-all duration-500 outline-none group ${page === 0 ? 'opacity-100 translate-x-0 pointer-events-auto' : 'opacity-0 translate-x-3 pointer-events-none'}`}
            >
              <ChevronRight className="w-9 h-9 drop-shadow-[0_2px_8px_rgba(0,0,0,0.08)] transition-transform duration-300 group-hover:translate-x-1 group-hover:scale-110" strokeWidth={1.3} />
            </button>

            {/* 슬라이드 뷰포트: PC에서만 overflow-hidden 및 양끝 페이드 마스크 작동 */}
            <div className="md:overflow-hidden py-2 md:py-4 md:-my-4 md:[mask-image:linear-gradient(to_right,transparent_0px,black_20px,black_calc(100%-20px),transparent_100%)] md:[-webkit-mask-image:linear-gradient(to_right,transparent_0px,black_20px,black_calc(100%-20px),transparent_100%)]">
              <div
                className={`flex flex-col gap-4 md:gap-0 md:flex-row md:w-[200%] transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${page === 1 ? 'md:-translate-x-1/2' : 'md:translate-x-0'}`}
              >
                {/* 1페이지 영역 시작 (모바일: w-full / PC: w-1/2) */}
                <div className="w-full md:w-1/2 shrink-0 px-2 md:px-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 md:gap-6">
            
            {/* 1. Devices 카드 */}
            <div 
              onClick={() => onNavigate('dashboard')}
              className="relative overflow-hidden bg-white/80 backdrop-blur-sm rounded-3xl p-8 cursor-pointer shadow-md hover-breath group"
            >
              <div className="absolute inset-0 bg-[url('/Functioncard.jpg')] bg-cover bg-center opacity-[0.2] mix-blend-multiply transition-opacity duration-500 group-hover:opacity-[0.3] pointer-events-none"></div>
              
              <div className="relative z-10">
                {/* 👇 아이콘 박스의 border 관련 속성을 제거했습니다. */}
                <div className="w-14 h-14 bg-white rounded-2xl flex items-center justify-center mb-6 group-hover:bg-gray-800 transition-colors duration-500 shadow-sm">
                  <Server className="w-6 h-6 text-gray-600 group-hover:text-white transition-colors duration-500" strokeWidth={1.5} />
                </div>
                <h3 className="text-xl font-medium text-gray-800 mb-2">Devices</h3>
                <p className="text-sm text-gray-500 leading-relaxed">
                  검증용 시료 보유 현황을 조회하고<br/>상태 및 대여 현황을 관리하세요.
                </p>
              </div>
            </div>
            
            {/* 2. Schedule 카드 */}
            <div 
              onClick={() => onNavigate('schedule')}
              className="relative overflow-hidden bg-white/80 backdrop-blur-sm rounded-3xl p-8 cursor-pointer shadow-md hover-breath group"
            >
              <div className="absolute inset-0 bg-[url('/Functioncard.jpg')] bg-cover bg-center opacity-[0.2] mix-blend-multiply transition-opacity duration-500 group-hover:opacity-[0.3] pointer-events-none"></div>
              
              <div className="relative z-10">
                {/* 👇 아이콘 박스 테두리 제거 */}
                <div className="w-14 h-14 bg-white rounded-2xl flex items-center justify-center mb-6 group-hover:bg-gray-800 transition-colors duration-500 shadow-sm">
                  <Calendar className="w-6 h-6 text-gray-600 group-hover:text-white transition-colors duration-500" strokeWidth={1.5} />
                </div>
                <h3 className="text-xl font-medium text-gray-800 mb-2">Schedule</h3>
                <p className="text-sm text-gray-500 leading-relaxed">
                  검증 일정을 캘린더로 확인하고<br/>칸반 보드로 진행 현황을 관리하세요.
                </p>
              </div>
            </div>

            {/* 3. Projects 카드 */}
            <div 
              onClick={() => onNavigate('projects')}
              className="relative overflow-hidden bg-white/80 backdrop-blur-sm rounded-3xl p-8 cursor-pointer shadow-md hover-breath group"
            >
              <div className="absolute inset-0 bg-[url('/Functioncard.jpg')] bg-cover bg-center opacity-[0.2] mix-blend-multiply transition-opacity duration-500 group-hover:opacity-[0.3] pointer-events-none"></div>
              
              <div className="relative z-10">
                {/* 👇 아이콘 박스 테두리 제거 */}
                <div className="w-14 h-14 bg-white rounded-2xl flex items-center justify-center mb-6 group-hover:bg-gray-800 transition-colors duration-500 shadow-sm">
                  <Bug className="w-6 h-6 text-gray-600 group-hover:text-white transition-colors duration-500" strokeWidth={1.5} />
                </div>
                <h3 className="text-xl font-medium text-gray-800 mb-2 flex items-center">
                  Projects <span className="ml-2 text-[10px] bg-blue-100 text-blue-600 px-2 py-0.5 rounded-full font-bold tracking-wider border border-blue-200 shadow-sm">JIRA</span>
                </h3>
                <p className="text-sm text-gray-500 leading-relaxed">
                  JIRA 스페이스와 연동하여<br/>개발결함 추적 및 통계를 관리하세요.
                </p>
              </div>
            </div>

            {/* 4. Accounts 카드 */}
            <div 
              onClick={() => onNavigate('accounts')}
              className="relative overflow-hidden bg-white/80 backdrop-blur-sm rounded-3xl p-8 cursor-pointer shadow-md hover-breath group"
            >
              <div className="absolute inset-0 bg-[url('/Functioncard.jpg')] bg-cover bg-center opacity-[0.2] mix-blend-multiply transition-opacity duration-500 group-hover:opacity-[0.3] pointer-events-none"></div>
              
              <div className="relative z-10">
                {/* 👇 아이콘 박스 테두리 제거 */}
                <div className="w-14 h-14 bg-white rounded-2xl flex items-center justify-center mb-6 group-hover:bg-gray-800 transition-colors duration-500 shadow-sm">
                  <KeyRound className="w-6 h-6 text-gray-600 group-hover:text-white transition-colors duration-500" strokeWidth={1.5} />
                </div>
                <h3 className="text-xl font-medium text-gray-800 mb-2">Accounts</h3>
                <p className="text-sm text-gray-500 leading-relaxed">
                  강력한 보안의 테스트용 계정들을<br/>빠르고 안전하게 관리하세요.
                </p>
              </div>
            </div>

            {/* 5. Quick Memos 카드 (신규) */}
            <div 
              onClick={() => onNavigate('memo')}
              className="relative overflow-hidden bg-white/80 backdrop-blur-sm rounded-3xl p-8 cursor-pointer shadow-md hover-breath group"
            >
              <div className="absolute inset-0 bg-[url('/Functioncard.jpg')] bg-cover bg-center opacity-[0.3] mix-blend-multiply transition-opacity duration-500 group-hover:opacity-[0.3] pointer-events-none"></div>
  
              <div className="relative z-10">
                <div className="w-14 h-14 bg-white rounded-2xl flex items-center justify-center mb-6 group-hover:bg-gray-800 transition-colors duration-500 shadow-sm">
                  <StickyNote className="w-6 h-6 text-gray-600 group-hover:text-white transition-colors duration-500" strokeWidth={1.5} />
                </div>
                <h3 className="text-xl font-medium text-gray-800 mb-2">Memos</h3>
                <p className="text-sm text-gray-500 leading-relaxed">
                  테스트 임시 데이터와 개인적인<br/>아이디어들을 가볍게 메모하세요.
                </p>
              </div>
            </div>

            {/* ✅ 6. Knowledge Base (게시판) 카드 신규 추가 */}
            <div 
              onClick={() => onNavigate('knowledge')}
              className="relative overflow-hidden bg-white/80 backdrop-blur-sm rounded-3xl p-8 cursor-pointer shadow-md hover-breath group"
            >
              <div className="absolute inset-0 bg-[url('/Functioncard.jpg')] bg-cover bg-center opacity-[0.2] mix-blend-multiply transition-opacity duration-500 group-hover:opacity-[0.3] pointer-events-none"></div>
  
              <div className="relative z-10">
                <div className="w-14 h-14 bg-white rounded-2xl flex items-center justify-center mb-6 group-hover:bg-gray-800 transition-colors duration-500 shadow-sm">
                  <BookOpen className="w-6 h-6 text-gray-600 group-hover:text-white transition-colors duration-500" strokeWidth={1.5} />
                </div>
                <h3 className="text-xl font-medium text-gray-800 mb-2">Board</h3>
                <p className="text-sm text-gray-500 leading-relaxed">
                  사내 지식 자산, QA 가이드 및<br/>기술 문서를 체계적으로 관리하세요.
                </p>
              </div>
            </div>
            
              </div>
                </div>

                {/* 2페이지 영역: 7. QA Report 카드 (모바일에서는 6번 카드 바로 아래 자연스럽게 이어짐) */}
                <div className="w-full md:w-1/2 shrink-0 px-2 md:px-6 pb-6 md:pb-0">
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 md:gap-6">
                    <div 
                      onClick={() => onNavigate('report')}
                      className="relative overflow-hidden bg-white/80 backdrop-blur-sm rounded-3xl p-8 cursor-pointer shadow-md hover-breath group"
                    >
                      <div className="absolute inset-0 bg-[url('/Functioncard.jpg')] bg-cover bg-center opacity-[0.2] mix-blend-multiply transition-opacity duration-500 group-hover:opacity-[0.3] pointer-events-none"></div>
                      
                      <div className="relative z-10">
                        <div className="w-14 h-14 bg-white rounded-2xl flex items-center justify-center mb-6 group-hover:bg-gray-800 transition-colors duration-500 shadow-sm">
                          <FileBarChart2 className="w-6 h-6 text-gray-600 group-hover:text-white transition-colors duration-500" strokeWidth={1.5} />
                        </div>
                        <h3 className="text-xl font-medium text-gray-800 mb-2 flex items-center">
                          QA Report <span className="ml-2 text-[10px] bg-blue-100 text-blue-600 px-2 py-0.5 rounded-full font-bold tracking-wider border border-blue-200 shadow-sm">AI</span>
                        </h3>
                        <p className="text-sm text-gray-500 leading-relaxed">
                          JIRA 에픽 이슈를 플랫폼별로 분석해<br/>검증 종료 보고서를 자동 작성하세요.
                        </p>
                      </div>
                    </div>

                    {/* 8. AI Agent 카드 */}
                    <div 
                      onClick={() => onNavigate('aiAgent')}
                      className="relative overflow-hidden bg-white/80 backdrop-blur-sm rounded-3xl p-8 cursor-pointer shadow-md hover-breath group"
                    >
                      <div className="absolute inset-0 bg-[url('/Functioncard.jpg')] bg-cover bg-center opacity-[0.2] mix-blend-multiply transition-opacity duration-500 group-hover:opacity-[0.3] pointer-events-none"></div>
                      
                      <div className="relative z-10">
                        <div className="w-14 h-14 bg-white rounded-2xl flex items-center justify-center mb-6 group-hover:bg-gray-800 transition-colors duration-500 shadow-sm">
                          <Sparkles className="w-6 h-6 text-gray-600 group-hover:text-white transition-colors duration-500" strokeWidth={1.5} />
                        </div>
                        <h3 className="text-xl font-medium text-gray-800 mb-2 flex items-center">
                          AI Agent <span className="ml-2 text-[10px] bg-blue-100 text-blue-600 px-2 py-0.5 rounded-full font-bold tracking-wider border border-blue-200 shadow-sm">AI</span>
                        </h3>
                        <p className="text-sm text-gray-500 leading-relaxed">
                          피그마 시안·정책서와 개발 스샷을 대조해<br/>결함 도출 및 기획 질의를 수행하세요.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
export default FunctionalBoard;
