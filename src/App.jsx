import { BrowserRouter, Routes, Route } from 'react-router-dom'
import Layout from './components/Layout'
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

export default function App() {
  return (
    <BrowserRouter>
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
          <Route path="/review" element={<ReviewPage />} />
          <Route path="/timeline" element={<TimelinePage />} />
          <Route path="/ai" element={<AIPage />} />
          <Route path="/county/:id" element={<CountyPage />} />
          <Route path="/detail/:type/:id" element={<DetailPage />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  )
}
