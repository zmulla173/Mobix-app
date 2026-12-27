import { createRoot } from 'react-dom/client';
import { FirebaseErrorBoundary } from './components/auth/FirebaseErrorBoundary.tsx';
import { FirebaseProvider } from './components/auth/FirebaseProvider.tsx';
import { ThemeProvider } from './hooks/useTheme.tsx';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <ThemeProvider>
    <FirebaseErrorBoundary>
      <FirebaseProvider>
        <App />
      </FirebaseProvider>
    </FirebaseErrorBoundary>
  </ThemeProvider>
);
