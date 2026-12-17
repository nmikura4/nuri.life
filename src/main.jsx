import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import './look-classic.css'
import App from './App.jsx'
import { ConfirmProvider } from './hooks/ConfirmProvider.jsx'
import { AlertProvider } from './hooks/AlertProvider.jsx'
import ErrorBoundary from './components/UI/ErrorBoundary.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <AlertProvider>
          <ConfirmProvider>
            <App />
          </ConfirmProvider>
        </AlertProvider>
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
)
