import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";

import JoinPage from "./pages/member/JoinPage";
import LoginPage from "./pages/member/LoginPage";
import CookiePage from "./pages/CookiePage";
import UserPage from "./pages/member/UserPage";
import MainPage from "./pages/MainPage";
import GuidePage from "./pages/GuidePage";
import SearchPage from "./pages/SearchPage";
import FreeBoardList from "./pages/freeboard/FreeBoardList";
import FreeBoardRegister from "./pages/freeboard/FreeBoardRegister";
import FreeBoardRead from "./pages/freeboard/FreeBoardRead";
import AdminUserManagePage from "./pages/admin/AdminUserManagePage";
import AdminPage from "./pages/AdminPage";
import FruitAIPage from "./pages/FruitAIPage";
import ChatPage from "./pages/ChatPage";
import ForgePage from "./pages/forge/ForgePage";
import DonationPage from "./pages/donation/DonationPage";
import DonationSuccessPage from "./pages/donation/DonationSuccessPage";
import DonationHistoryPage from "./pages/donation/DonationHistoryPage";
import NotFoundPage from "./pages/NotFoundPage";
import TypeRacerPage from "./pages/play/TypeRacerPage";
import HackerModePage from "./pages/play/HackerModePage";
import TerminalHackPage from "./pages/play/TerminalHackPage";
import StockPage from "./pages/play/stock/StockPage";
import JanggiPage from "./pages/play/janggi/JanggiPage";
import ChessPage from "./pages/play/chess/ChessPage";
import GostopPage from "./pages/play/gostop/GostopPage";
import SeotdaPage from "./pages/play/seotda/SeotdaPage";
import OmokPage from "./pages/play/omok/OmokPage";
import ReversiPage from "./pages/play/reversi/ReversiPage";
import CheckersPage from "./pages/play/checkers/CheckersPage";
import RockyLinuxPage from "./pages/play/RockyLinuxPage";
import LottoPage from "./pages/lotto/LottoPage";
import ToolsPage from "./pages/tools/ToolsPage";
import LearnPage from "./pages/learn/LearnPage";
import RulesPage from "./pages/rules/RulesPage";
import AboutPage from "./pages/AboutPage";
import ArcRaidersPage from "./pages/games/ArcRaidersPage";
import LolPage from "./pages/games/lol/LolPage";
import CertPage from "./pages/cert/CertPage";
import CertPractice from "./pages/cert/CertPractice";
import CertMock from "./pages/cert/CertMock";
import CertResult from "./pages/cert/CertResult";
import PrivacyPolicyPage from "./pages/PrivacyPolicyPage";
import TermsOfServicePage from "./pages/TermsOfServicePage";


import Header from "./components/Header";
import Footer from "./components/Footer";
import { AuthProvider, useAuth } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import NavMeta from "./components/NavMeta";

import ScrollToTop from './components/ScrollToTop';
import VisitTracker from './components/VisitTracker';
import AdminBar from './components/AdminBar';
import NoticeBar from './components/NoticeBar';
import KoOnlyNotice from './components/KoOnlyNotice';
import './App.css'

// ★ AuthContext 초기화 완료 전 빈 화면 방지: loading 동안 스피너를 표시
const AppContent = () => {
  const { loading } = useAuth();

  // 인증 상태 확인이 끝날 때까지 최소한의 로딩 화면 표시
  if (loading) {
    return (
      <div style={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        minHeight: '100vh',
        backgroundColor: 'var(--tn-bg)'
      }}>
        <div style={{
          width: '32px',
          height: '32px',
          border: '3px solid var(--tn-line)',
          borderTop: '3px solid var(--tn-tape)',
          borderRadius: '50%',
          animation: 'spin 0.8s linear infinite'
        }} />
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  return (
    <div className="app-container">
      <ScrollToTop />
      <VisitTracker />
      <AdminBar />
      <Header />
      <NoticeBar />
      <KoOnlyNotice />
      <main className="main-content" id="main" tabIndex={-1}>
        <Routes>
          <Route path="/" element={<MainPage />} />
          <Route path="/join" element={<JoinPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/guide" element={<GuidePage />} />
          <Route
            path="/fruit-ai"
            element={
              <ProtectedRoute>
                <FruitAIPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/chat"
            element={
              <ProtectedRoute>
                <ChatPage />
              </ProtectedRoute>
            }
          />
          <Route path="/cookie" element={<CookiePage />} />
          <Route
            path="/user"
            element={
              <ProtectedRoute>
                <UserPage />
              </ProtectedRoute>
            }
          />
          <Route path="/freeboard" element={<FreeBoardList />} />
          <Route
            path="/freeboard/register"
            element={
              <ProtectedRoute>
                <FreeBoardRegister />
              </ProtectedRoute>
            }
          />
          <Route
            path="/freeboard/edit/:id"
            element={
              <ProtectedRoute>
                <FreeBoardRegister />
              </ProtectedRoute>
            }
          />
          <Route path="/freeboard/:id" element={<FreeBoardRead />} />
          <Route
            path="/admin"
            element={
              <ProtectedRoute>
                <AdminPage />
              </ProtectedRoute>
            }
          />
          <Route path="/admin/users"
            element={
              <ProtectedRoute>
                <AdminUserManagePage />
              </ProtectedRoute>
            }
          />
          {/* 강화 게임 */}
          <Route
            path="/forge"
            element={
              <ProtectedRoute>
                <ForgePage />
              </ProtectedRoute>
            }
          />
          {/* 후원 */}
          <Route path="/donation" element={<DonationPage />} />
          <Route path="/donation/success" element={<DonationSuccessPage />} />
          <Route path="/donation/history" element={<DonationHistoryPage />} />
          <Route path="/play/typeracer" element={<><NavMeta id="typeracer" path="/play/typeracer" /><TypeRacerPage /></>} />
          <Route path="/play/hackermode" element={<><NavMeta id="hackermode" path="/play/hackermode" /><HackerModePage /></>} />
          <Route path="/play/terminalhack" element={<><NavMeta id="terminalhack" path="/play/terminalhack" /><TerminalHackPage /></>} />
          <Route path="/play/stock" element={<StockPage />} />
          <Route path="/play/janggi" element={<JanggiPage />} />
          <Route path="/play/chess" element={<ChessPage />} />
          <Route path="/play/gostop" element={<GostopPage />} />
          <Route path="/play/seotda" element={<SeotdaPage />} />
          <Route path="/play/omok" element={<OmokPage />} />
          <Route path="/play/reversi" element={<ReversiPage />} />
          <Route path="/play/checkers" element={<CheckersPage />} />
          <Route path="/play/linux" element={<><NavMeta id="linux" path="/play/linux" /><RockyLinuxPage /></>} />
          <Route path="/lotto" element={<LottoPage />} />
          <Route path="/tools" element={<ToolsPage />} />
          <Route path="/tools/:id" element={<ToolsPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/games/arc-raiders" element={<ArcRaidersPage />} />
          <Route path="/games/arc-raiders/:section" element={<ArcRaidersPage />} />
          <Route path="/games/arc-raiders/:section/:slug" element={<ArcRaidersPage />} />
          <Route path="/games/lol" element={<LolPage />} />
          <Route path="/games/lol/:section" element={<LolPage />} />
          <Route path="/games/lol/:section/:champ" element={<LolPage />} />
          <Route path="/games/lol/:section/:platform/:riotId" element={<LolPage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/learn" element={<LearnPage />} />
          <Route path="/learn/:slug" element={<LearnPage />} />
          <Route path="/rules" element={<RulesPage />} />
          <Route path="/rules/:slug" element={<RulesPage />} />
          <Route path="/cert" element={<CertPage />} />
          <Route path="/cert/practice" element={<CertPractice />} />
          <Route path="/cert/wrong" element={<ProtectedRoute><CertPractice wrong /></ProtectedRoute>} />
          <Route path="/cert/mock" element={<ProtectedRoute><CertMock /></ProtectedRoute>} />
          <Route path="/cert/result/:id" element={<ProtectedRoute><CertResult /></ProtectedRoute>} />
          {/* 예전 온라인 장기 주소 → 장기 페이지 온라인 탭 */}
          <Route path="/play/janggi-online" element={<Navigate to="/play/janggi?mode=online" replace />} />
          <Route path="/privacy" element={<PrivacyPolicyPage />} />
          <Route path="/terms" element={<TermsOfServicePage />} />
          {/* 404 캐치올 — 모든 미등록 경로 */}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
      <Footer />
    </div>
  );
};

function App() {

  return (
    <HelmetProvider>
      <BrowserRouter>
        <AuthProvider>
          <AppContent />
        </AuthProvider>
      </BrowserRouter>
    </HelmetProvider>
  );
}

export default App