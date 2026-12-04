import { BrowserRouter, Routes, Route, Navigate, useSearchParams } from 'react-router-dom'
import Layout from './components/Layout'
import './styles/p1.css'
import { AuthProvider } from './context/AuthContext'
import EntranceGate from './components/EntranceGate'
import Home from './pages/Home'
import MapPage from './pages/MapPage'
import CountyPage from './pages/CountyPage'
import DetailPage from './pages/DetailPage'
import SpotDetailPage from './pages/SpotDetailPage'
import HistoryDetailPage from './pages/HistoryDetailPage'
import AIPage from './pages/AIPage'
import TimelinePage from './pages/TimelinePage'
import Fengwu from './pages/Fengwu'
import StudyPage from './pages/StudyPage'
import SearchPage from './pages/SearchPage'
import LibraryPage from './pages/LibraryPage'
import ContributePage from './pages/ContributePage'
import ReviewPage from './pages/ReviewPage'
import DiscoveryReviewPage from './pages/DiscoveryReviewPage'
import AdminPage from './pages/AdminPage'
import AdminGate from './components/AdminGate'
import ProfilePage from './pages/ProfilePage'
import CirclePage from './pages/CirclePage'
import ShopDirectoryPage from './pages/ShopDirectoryPage'
import PlanPage from './pages/PlanPage'

// 名人谱已并入资源库「历史人物」类目；老链接按意图重定向，不丢深链
function FiguresRedirect() {
  const [params] = useSearchParams()
  const p = params.get('p')
  const county = params.get('county')
  if (p) return <Navigate to={`/spot/figures/${p}`} replace />
  return <Navigate to={`/library?type=figures${county ? `&county=${county}` : ''}`} replace />
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <EntranceGate />
        <Layout>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/fengwu" element={<Fengwu />} />
            {/* 嘉州畅游已并入资源库的景点/美食类目，老链接转到这里避免死链 */}
            <Route path="/travel" element={<Navigate to="/library?type=scenic" replace />} />
            <Route path="/map" element={<MapPage />} />
            <Route path="/study" element={<StudyPage />} />
            <Route path="/plan" element={<PlanPage />} />
            <Route path="/search" element={<SearchPage />} />
            <Route path="/library" element={<LibraryPage />} />
            <Route path="/figures" element={<FiguresRedirect />} />
            <Route path="/contribute" element={<ContributePage />} />
            {/* 文创构想页与商家入驻页已合并为「嘉州好店」真实店铺名录，老链接保留重定向 */}
            <Route path="/shops" element={<ShopDirectoryPage />} />
            <Route path="/shop-join" element={<Navigate to="/shops" replace />} />
            <Route path="/creative" element={<Navigate to="/shops" replace />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/circle" element={<CirclePage />} />
            <Route path="/admin" element={<AdminGate title="管理后台"><AdminPage /></AdminGate>} />
            <Route path="/admin/review" element={<AdminGate title="线索审核"><ReviewPage /></AdminGate>} />
            <Route path="/admin/discoveries" element={<AdminGate title="新发现审核"><DiscoveryReviewPage /></AdminGate>} />
            {/* 旧链接 /review 统一跳到后台内的审核台（需鉴权） */}
            <Route path="/review" element={<Navigate to="/admin/review" replace />} />
            <Route path="/timeline" element={<TimelinePage />} />
            <Route path="/ai" element={<AIPage />} />
            <Route path="/county/:id" element={<CountyPage />} />
            <Route path="/detail/:type/:id" element={<DetailPage />} />
            <Route path="/spot/:type/:id" element={<SpotDetailPage />} />
            <Route path="/history/:id" element={<HistoryDetailPage />} />
          </Routes>
        </Layout>
      </AuthProvider>
    </BrowserRouter>
  )
}
