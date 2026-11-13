import { AnimatePresence } from 'framer-motion'
import { Toaster } from 'sonner'
import LoadingPage from './components/LoadingPage'
import LoginPage from './components/LoginPage'
import AuthenticatedApp from './routes/AuthenticatedRoutes'
import NetworkErrorModal from './components/NetworkErrorModal'
import { AppAuthProvider, useAuth } from './context/AuthContext'
import { ThemeProvider, useTheme } from './context/ThemeContext'

function AppContent() {
  const { appLoading, user } = useAuth()

  return (
    <AnimatePresence mode="wait">
      {appLoading ? (
        <LoadingPage key="loading" />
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
  return <Toaster theme={darkMode ? 'dark' : 'light'} position="top-right" richColors closeButton />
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
