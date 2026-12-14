import React, { useState, useEffect } from 'react';
import { globalStyles } from './constants';
import { Toast, SplashScreen } from './components/SharedUI';
import { LoginScreen, ProfileModal, AdminModal } from './components/Auth';
import { FunctionalBoard } from './components/FunctionalBoard';
import { DevicesDashboard } from './components/DevicesModule';
import { ScheduleDashboard } from './components/ScheduleModule';
import { ProjectsDashboard } from './components/ProjectsModule';
import { AccountsDashboard } from './components/AccountsModule';
import { MemoDashboard } from './components/MemoModule';
import { BoardDashboard } from './components/BoardDashboard';
import { ReportDashboard } from './components/ReportModule';
import { AIAgentDashboard } from './components/AIAgentModule';
import { MobileLayoutInspector } from './components/MobileLayoutInspector';
import { InspectorBridge } from './components/InspectorBridge';

export default function App() {
  const [screen, setScreen] = useState(() => {
    // ✅ [공유 기능 1] 링크로 접속 시 초기 화면을 강제로 고정
    const params = new URLSearchParams(window.location.search);
    if (params.get('boardPost')) return 'knowledge'; 
    if (params.get('scheduleId')) return 'schedule'; // 🌟 스케쥴 링크 접속 시 스케쥴 화면으로!
    return sessionStorage.getItem('qa_base_current_screen') || 'splash';
  });
  
  const [user, setUser] = useState(() => {
    const savedUser = sessionStorage.getItem('qa_base_current_user');
    // ✅ [공유 기능 2] 링크로 접속했는데 로그인이 안 되어 있다면 '게스트 모드'로 자동 로그인!
    const params = new URLSearchParams(window.location.search);
    if ((params.get('boardPost') || params.get('scheduleId')) && !savedUser) {
      return { id: 'guest', name: 'Guest User', email: 'guest@qabase.com', role: 'viewer', profileImage: '' };
    }
    return savedUser ? JSON.parse(savedUser) : null;
  });

  const [toastMessage, setToastMessage] = useState('');
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isLoginWiping, setIsLoginWiping] = useState(false);
  const [sharedLayoutKey, setSharedLayoutKey] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('shared-layout') === '1' ? (params.get('ts') || '1') : null;
  });

  useEffect(() => {
    const syncSharedParam = () => {
      const params = new URLSearchParams(window.location.search);
      if (params.get('shared-layout') === '1') {
        setSharedLayoutKey(params.get('ts') || String(Date.now()));
      }
    };
    window.addEventListener('popstate', syncSharedParam);
    return () => window.removeEventListener('popstate', syncSharedParam);
  }, []);

  const handleCloseSharedInspector = () => {
    setSharedLayoutKey(null);
    const url = new URL(window.location.href);
    url.searchParams.delete('shared-layout');
    url.searchParams.delete('ts');
    window.history.replaceState({}, '', url.pathname + url.search);
  };

  useEffect(() => {
    if (!isLoginWiping) return;
    const timer = setTimeout(() => setIsLoginWiping(false), 780);
    return () => clearTimeout(timer);
  }, [isLoginWiping]);

  useEffect(() => {
    sessionStorage.setItem('qa_base_current_screen', screen);
  }, [screen]);

  useEffect(() => {
    if (user) {
      sessionStorage.setItem('qa_base_current_user', JSON.stringify(user));
    } else {
      sessionStorage.removeItem('qa_base_current_user');
    }
  }, [user]);

  useEffect(() => {
    const styleSheet = document.createElement("style");
    styleSheet.type = "text/css";
    styleSheet.innerText = globalStyles + `
      @keyframes qaPptWipeRight {
        0% {
          -webkit-mask-position: 100% 0;
          mask-position: 100% 0;
        }
        100% {
          -webkit-mask-position: 0% 0;
          mask-position: 0% 0;
        }
      }
      .qa-ppt-wipe-right {
        -webkit-mask-image: linear-gradient(to right, #000 0%, #000 47%, transparent 53%, transparent 100%);
        mask-image: linear-gradient(to right, #000 0%, #000 47%, transparent 53%, transparent 100%);
        -webkit-mask-size: 216% 100%;
        mask-size: 216% 100%;
        -webkit-mask-repeat: no-repeat;
        mask-repeat: no-repeat;
        animation: qaPptWipeRight 0.75s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        will-change: mask-position, -webkit-mask-position;
      }
    `;
    document.head.appendChild(styleSheet);
    return () => { document.head.removeChild(styleSheet); };
  }, []);

  useEffect(() => {
    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  }, []);

  const handleLogin = (userData) => {
    setUser(userData);
    setIsLoginWiping(true);
    setScreen('board');
  };

  const showToast = (msg) => setToastMessage(msg);

  const handleInstallApp = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setDeferredPrompt(null);
      }
    } else {
      showToast('기기가 PWA 설치를 지원하지 않거나 이미 설치되어 있습니다.');
    }
  };

  if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('inspector-bridge') === '1') {
    return <InspectorBridge />;
  }

  if (sharedLayoutKey) {
    return (
      <MobileLayoutInspector
        shareKey={sharedLayoutKey}
        onClose={handleCloseSharedInspector}
      />
    );
  }

return (
    <>
      {toastMessage && <Toast message={toastMessage} onClose={() => setToastMessage('')} />}
      {screen === 'splash' && <SplashScreen onComplete={() => setScreen('login')} />}
      {(screen === 'login' || isLoginWiping) && (
        <div className={isLoginWiping ? 'fixed inset-0 z-0 pointer-events-none select-none brightness-90 transition-all duration-700' : ''}>
          <LoginScreen onLogin={handleLogin} onInstallApp={handleInstallApp} />
        </div>
      )}
      
      {/* ✅ 로그인 시에만 왼쪽→오른쪽 소프트 걷어내기 전환, 이후 모듈 이동은 즉시 전환 */}
      {screen === 'board' && (
        <div className={isLoginWiping ? 'qa-ppt-wipe-right fixed inset-0 z-50' : ''}>
          <FunctionalBoard user={user} onNavigate={(target) => setScreen(target)} onLogout={() => { setUser(null); setScreen('login'); }} onShowProfileModal={() => setShowProfileModal(true)} onShowAdminModal={() => setShowAdminModal(true)} />
        </div>
      )}      
      {screen === 'dashboard' && <DevicesDashboard user={user} onNavigate={(target) => setScreen(target)} onLogout={() => { setUser(null); setScreen('login'); }} onQuit={() => { setUser(null); setScreen('splash'); }} />}
      
      {screen === 'schedule' && <ScheduleDashboard user={user} onNavigate={(target) => setScreen(target)} onLogout={() => { setUser(null); setScreen('login'); }} onQuit={() => { setUser(null); setScreen('splash'); }} />}

      {screen === 'projects' && <ProjectsDashboard user={user} onNavigate={(target) => setScreen(target)} onLogout={() => { setUser(null); setScreen('login'); }} onQuit={() => { setUser(null); setScreen('splash'); }} />}

      {screen === 'accounts' && <AccountsDashboard user={user} onNavigate={(target) => setScreen(target)} onLogout={() => { setUser(null); setScreen('login'); }} onQuit={() => { setUser(null); setScreen('splash'); }} />}

      {screen === 'memo' && <MemoDashboard user={user} onNavigate={(target) => setScreen(target)} onLogout={() => { setUser(null); setScreen('login'); }} onQuit={() => { setUser(null); setScreen('splash'); }} />}

      {screen === 'knowledge' && <BoardDashboard user={user} onNavigate={(target) => setScreen(target)} onLogout={() => { setUser(null); setScreen('login'); }} onQuit={() => { setUser(null); setScreen('splash'); }} />}
      
      {screen === 'report' && <ReportDashboard user={user} onNavigate={(target) => setScreen(target)} onLogout={() => { setUser(null); setScreen('login'); }} onQuit={() => { setUser(null); setScreen('splash'); }} />}

      {screen === 'aiAgent' && <AIAgentDashboard user={user} onNavigate={(target) => setScreen(target)} onLogout={() => { setUser(null); setScreen('login'); }} onQuit={() => { setUser(null); setScreen('splash'); }} />}
      {showProfileModal && user && <ProfileModal user={user} onClose={() => setShowProfileModal(false)} onUpdateProfile={(image) => setUser({...user, profileImage: image})} />}
      {showAdminModal && <AdminModal onClose={() => setShowAdminModal(false)} />}
    </>
  );
}
