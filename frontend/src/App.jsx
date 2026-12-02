import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from './lib/auth'
import { Loading, useOnline } from './components/ui'
import Login from './pages/Login'
import Trips from './pages/Trips'
import Join from './pages/Join'
import Profile from './pages/Profile'
import TripLayout from './pages/trip/TripLayout'
import Overview from './pages/trip/Overview'
import Itinerary from './pages/trip/Itinerary'
import MapView from './pages/trip/MapView'
import Ideas from './pages/trip/Ideas'
import Expenses from './pages/trip/Expenses'
import Lists from './pages/trip/Lists'
import Docs from './pages/trip/Docs'
import InfoPage from './pages/trip/Info'
import Group from './pages/trip/Group'
import CookieBanner from './components/CookieBanner'
import MetaTracker from './components/MetaTracker'

function Private({ children }) {
  const { user, loading } = useAuth()
  const loc = useLocation()
  if (loading) return <Loading />
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent('/app' + loc.pathname + loc.search)}`} replace />
  return children
}

export default function App() {
  const online = useOnline()
  return (
    <>
      {!online && <div className="offline-bar">Sin conexión · ves lo último que se guardó</div>}
      <MetaTracker />
      <CookieBanner />
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/unirse/:code" element={<Private><Join /></Private>} />
        <Route path="/" element={<Private><Trips /></Private>} />
        <Route path="/perfil" element={<Private><Profile /></Private>} />
        <Route path="/viaje/:tripId" element={<Private><TripLayout /></Private>}>
          <Route index element={<Overview />} />
          <Route path="itinerario" element={<Itinerary />} />
          <Route path="mapa" element={<MapView />} />
          <Route path="ideas" element={<Ideas />} />
          <Route path="gastos" element={<Expenses />} />
          <Route path="listas" element={<Lists />} />
          <Route path="documentos" element={<Docs />} />
          <Route path="info" element={<InfoPage />} />
          <Route path="grupo" element={<Group />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  )
}
