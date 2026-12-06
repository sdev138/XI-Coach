import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import LandingScreen from '@/screens/Landing/LandingScreen'
import SessionScreen from '@/screens/Session/SessionScreen'
import ResultsScreen from '@/screens/Results/ResultsScreen'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingScreen />} />
        <Route path="/session/:patientId" element={<SessionScreen />} />
        <Route path="/results/:sessionId" element={<ResultsScreen />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
