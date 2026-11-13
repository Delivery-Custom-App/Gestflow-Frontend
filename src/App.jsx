import { AnimatePresence } from 'framer-motion'
import { Toaster } from 'sonner'
import LoadingPage from './components/LoadingPage'
import LoginPage from './components/LoginPage'
import SinConexionPage from './components/SinConexionPage'
import AuthenticatedApp from './routes/AuthenticatedRoutes'
import NetworkErrorModal from './components/NetworkErrorModal'
import { AppAuthProvider, useAuth } from './context/AuthContext'
import { ThemeProvider, useTheme } from './context/ThemeContext'

function AppContent() {
  const { appLoading, user, sinConexion } = useAuth()

  return (
    <AnimatePresence mode="wait">
      {appLoading ? (
        <LoadingPage key="loading" />
      ) : sinConexion && !user ? (
        <SinConexionPage key="sin-conexion" />
      ) : !user ? (
        <LoginPage key="login" />
      ) : (
        <AuthenticatedApp key="app" />
      )}
    </AnimatePresence>
  )
}

function AppToaster() {
  const { darkMode } = useTheme()
  // C-04: la etiqueta del botón de cierre en castellano (por defecto, «Close toast»).
  return <Toaster theme={darkMode ? 'dark' : 'light'} position="top-right" richColors closeButton
    toastOptions={{ closeButtonAriaLabel: 'Cerrar aviso' }} />
}

function App() {
  return (
    <ThemeProvider>
      <AppAuthProvider>
        <AppContent />
        <NetworkErrorModal />
        <AppToaster />
      </AppAuthProvider>
    </ThemeProvider>
  )
}

export default App
