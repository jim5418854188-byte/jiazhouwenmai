import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import Layout from './components/Layout'
import './styles/p1.css'
import { AuthProvider } from './context/AuthContext'
import EntranceGate from './components/EntranceGate'
import Home from './pages/Home'
import MapPage from './pages/MapPage'
import CountyPage from './pages/CountyPage'
import DetailPage from './pages/DetailPage'
import AIPage from './pages/AIPage'
import TimelinePage from './pages/TimelinePage'
import Fengwu from './pages/Fengwu'
import TravelPage from './pages/TravelPage'
import StudyPage from './pages/StudyPage'
import SearchPage from './pages/SearchPage'
import LibraryPage from './pages/LibraryPage'
import FiguresPage from './pages/FiguresPage'
import ContributePage from './pages/ContributePage'
import ReviewPage from './pages/ReviewPage'
import AdminPage from './pages/AdminPage'
import AdminGate from './components/AdminGate'
import ProfilePage from './pages/ProfilePage'
import CirclePage from './pages/CirclePage'

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <EntranceGate />
        <Layout>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/fengwu" element={<Fengwu />} />
            <Route path="/travel" element={<TravelPage />} />
            <Route path="/map" element={<MapPage />} />
            <Route path="/study" element={<StudyPage />} />
            <Route path="/search" element={<SearchPage />} />
            <Route path="/library" element={<LibraryPage />} />
            <Route path="/figures" element={<FiguresPage />} />
            <Route path="/contribute" element={<ContributePage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/circle" element={<CirclePage />} />
            <Route path="/admin" element={<AdminGate title="管理后台"><AdminPage /></AdminGate>} />
            <Route path="/admin/review" element={<AdminGate title="线索审核"><ReviewPage /></AdminGate>} />
            {/* 旧链接 /review 统一跳到后台内的审核台（需鉴权） */}
            <Route path="/review" element={<Navigate to="/admin/review" replace />} />
            <Route path="/timeline" element={<TimelinePage />} />
            <Route path="/ai" element={<AIPage />} />
            <Route path="/county/:id" element={<CountyPage />} />
            <Route path="/detail/:type/:id" element={<DetailPage />} />
          </Routes>
        </Layout>
      </AuthProvider>
    </BrowserRouter>
  )
}
