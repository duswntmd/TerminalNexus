import { Suspense, useEffect } from "react";
import { lazyMuiPage, lazyPage } from "./util/lazyPage";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { HelmetProvider, Helmet } from "react-helmet-async";
import { isHiddenPath } from "./nav";
import { pullAndMerge } from "./lib/learnSync";
import OfflineBar from "./components/OfflineBar";

const JoinPage = lazyMuiPage(() => import("./pages/member/JoinPage"));
const LoginPage = lazyMuiPage(() => import("./pages/member/LoginPage"));
const CookiePage = lazyPage(() => import("./pages/CookiePage"));
const UserPage = lazyMuiPage(() => import("./pages/member/UserPage"));
import MainPage from "./pages/MainPage";
const GuidePage = lazyMuiPage(() => import("./pages/GuidePage"));
const SearchPage = lazyPage(() => import("./pages/SearchPage"));
const MyLearnPage = lazyPage(() => import("./pages/my/MyLearnPage"));
const PathsPage = lazyPage(() => import("./pages/paths/PathsPage"));
const FreeBoardList = lazyMuiPage(() => import("./pages/freeboard/FreeBoardList"));
const FreeBoardRegister = lazyMuiPage(() => import("./pages/freeboard/FreeBoardRegister"));
const FreeBoardRead = lazyMuiPage(() => import("./pages/freeboard/FreeBoardRead"));
const AdminUserManagePage = lazyPage(() => import("./pages/admin/AdminUserManagePage"));
const AdminPage = lazyPage(() => import("./pages/AdminPage"));
const FruitAIPage = lazyMuiPage(() => import("./pages/FruitAIPage"));
const ChatPage = lazyMuiPage(() => import("./pages/ChatPage"));
const ForgePage = lazyPage(() => import("./pages/forge/ForgePage"));
const DonationPage = lazyPage(() => import("./pages/donation/DonationPage"));
const DonationSuccessPage = lazyPage(() => import("./pages/donation/DonationSuccessPage"));
const DonationHistoryPage = lazyPage(() => import("./pages/donation/DonationHistoryPage"));
const DonationCompletePage = lazyPage(() => import("./pages/donation/DonationCompletePage"));
import NotFoundPage from "./pages/NotFoundPage";
const TypeRacerPage = lazyPage(() => import("./pages/play/TypeRacerPage"));
const LyricQuizPage = lazyPage(() => import("./pages/play/lyrics/LyricQuizPage"));
const HackerModePage = lazyPage(() => import("./pages/play/HackerModePage"));
const TerminalHackPage = lazyPage(() => import("./pages/play/TerminalHackPage"));
const StockPage = lazyPage(() => import("./pages/play/stock/StockPage"));
const JanggiPage = lazyPage(() => import("./pages/play/janggi/JanggiPage"));
const ChessPage = lazyPage(() => import("./pages/play/chess/ChessPage"));
const GostopPage = lazyPage(() => import("./pages/play/gostop/GostopPage"));
const SeotdaPage = lazyPage(() => import("./pages/play/seotda/SeotdaPage"));
const OmokPage = lazyPage(() => import("./pages/play/omok/OmokPage"));
const ReversiPage = lazyPage(() => import("./pages/play/reversi/ReversiPage"));
const SudokuPage = lazyPage(() => import("./pages/play/sudoku/SudokuPage"));
const CheckersPage = lazyPage(() => import("./pages/play/checkers/CheckersPage"));
const RockyLinuxPage = lazyPage(() => import("./pages/play/RockyLinuxPage"));
const LottoPage = lazyMuiPage(() => import("./pages/lotto/LottoPage"));
const ToolsPage = lazyPage(() => import("./pages/tools/ToolsPage"));
const LearnPage = lazyPage(() => import("./pages/learn/LearnPage"));
const PlaybookPage = lazyPage(() => import("./pages/playbook/PlaybookPage"));
const DrillPage = lazyPage(() => import("./pages/drill/DrillPage"));
const IncidentPage = lazyPage(() => import("./pages/incident/IncidentPage"));
const CommandsPage = lazyPage(() => import("./pages/commands/CommandsPage"));
const ErrorsPage = lazyPage(() => import("./pages/errors/ErrorsPage"));
const RulesPage = lazyPage(() => import("./pages/rules/RulesPage"));
const AboutPage = lazyPage(() => import("./pages/AboutPage"));
const PartnerPage = lazyPage(() => import("./pages/PartnerPage"));
const ArcRaidersPage = lazyPage(() => import("./pages/games/ArcRaidersPage"));
const LolPage = lazyPage(() => import("./pages/games/lol/LolPage"));
const CertPage = lazyPage(() => import("./pages/cert/CertPage"));
const CertPractice = lazyPage(() => import("./pages/cert/CertPractice"));
const CertMock = lazyPage(() => import("./pages/cert/CertMock"));
const CertResult = lazyPage(() => import("./pages/cert/CertResult"));
const PrivacyPolicyPage = lazyMuiPage(() => import("./pages/PrivacyPolicyPage"));
const TermsOfServicePage = lazyMuiPage(() => import("./pages/TermsOfServicePage"));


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
import ErrorBoundary from './components/ErrorBoundary';
import './App.css'

// ★ AuthContext 초기화 완료 전 빈 화면 방지: loading 동안 스피너를 표시
// 숨긴 페이지(nav.js HIDDEN_PATHS)는 검색엔진에 올리지 않는다
const HiddenNoIndex = () => {
  const { pathname } = useLocation();
  return isHiddenPath(pathname) ? <Helmet><meta name="robots" content="noindex, follow" /></Helmet> : null;
};

// 로그인 상태가 확인되면 한 번, 이 기기 학습 기록을 계정 기록과 합친다
const LearnSync = () => {
  const { user } = useAuth();
  const id = user?.username;
  useEffect(() => { if (id) pullAndMerge(id).catch(() => {}); }, [id]);
  return null;
};

const AppContent = () => {
  const { loading } = useAuth();
  const { pathname } = useLocation();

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
      <HiddenNoIndex />
      <LearnSync />
      <OfflineBar />
      <VisitTracker />
      <AdminBar />
      <Header />
      <NoticeBar />
      <KoOnlyNotice />
      <main className="main-content" id="main" tabIndex={-1}>
        <ErrorBoundary resetKey={pathname}>
        <Suspense fallback={<div className="route-loading" role="status" aria-busy="true" aria-label="Loading" />}>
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
          <Route path="/donation/complete" element={<DonationCompletePage />} />
          <Route path="/play/typeracer" element={<><NavMeta id="typeracer" path="/play/typeracer" /><TypeRacerPage /></>} />
          <Route path="/play/lyrics" element={<LyricQuizPage />} />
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
          <Route path="/play/sudoku" element={<SudokuPage />} />
          <Route path="/play/linux" element={<><NavMeta id="linux" path="/play/linux" /><RockyLinuxPage /></>} />
          <Route path="/lotto" element={<LottoPage />} />
          <Route path="/tools" element={<ToolsPage />} />
          <Route path="/tools/:id" element={<ToolsPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/partner" element={<PartnerPage />} />
          <Route path="/games/arc-raiders" element={<ArcRaidersPage />} />
          <Route path="/games/arc-raiders/:section" element={<ArcRaidersPage />} />
          <Route path="/games/arc-raiders/:section/:slug" element={<ArcRaidersPage />} />
          <Route path="/games/lol" element={<LolPage />} />
          <Route path="/games/lol/:section" element={<LolPage />} />
          <Route path="/games/lol/:section/:champ" element={<LolPage />} />
          <Route path="/games/lol/:section/:platform/:riotId" element={<LolPage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/my" element={<MyLearnPage />} />
          <Route path="/paths" element={<PathsPage />} />
          <Route path="/learn" element={<LearnPage />} />
          <Route path="/learn/:slug" element={<LearnPage />} />
          <Route path="/playbook" element={<PlaybookPage />} />
          <Route path="/playbook/:slug" element={<PlaybookPage />} />
          <Route path="/drill" element={<DrillPage />} />
          <Route path="/incident" element={<IncidentPage />} />
          <Route path="/drill/:slug" element={<DrillPage />} />
          <Route path="/commands" element={<CommandsPage />} />
          <Route path="/commands/:name" element={<CommandsPage />} />
          <Route path="/errors" element={<ErrorsPage />} />
          <Route path="/errors/:slug" element={<ErrorsPage />} />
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
        </Suspense>
        </ErrorBoundary>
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