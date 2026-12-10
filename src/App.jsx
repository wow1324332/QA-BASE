import React, { useState, useEffect } from 'react';
import { globalStyles } from './constants';
import { Toast, SplashScreen, TransitionLoading } from './components/SharedUI';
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
    styleSheet.innerText = globalStyles;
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
    setScreen('loadingBoard');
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

return (
    <>
      {toastMessage && <Toast message={toastMessage} onClose={() => setToastMessage('')} />}
      {screen === 'splash' && <SplashScreen onComplete={() => setScreen('login')} />}
      {screen === 'login' && <LoginScreen onLogin={handleLogin} onInstallApp={handleInstallApp} />}
      
      {/* ✅ 로그인 직후에만 나타나는 로딩 화면 유지 */}
      {screen === 'loadingBoard' && <TransitionLoading title="Functional Board" onComplete={() => setScreen('board')} />}
      
      {/* ✅ 기능 진입 및 기능 보드 복귀 시 로딩 없이 즉시 전환 */}
      {screen === 'board' && <FunctionalBoard user={user} onNavigate={(target) => setScreen(target)} onLogout={() => { setUser(null); setScreen('login'); }} onShowProfileModal={() => setShowProfileModal(true)} onShowAdminModal={() => setShowAdminModal(true)} />}
      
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
