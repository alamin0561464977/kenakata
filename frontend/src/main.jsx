import React, { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider, useDispatch } from 'react-redux';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from './App.jsx';
import LoginPage from './auth/LoginPage.jsx';
import SignupPage from './auth/SignupPage.jsx';
import { AuthProvider, useAuth } from './auth/AuthContext.jsx';
import PrivacyPolicyPage from './PrivacyPolicyPage.jsx';
import { setSession, store } from './store';
import './styles.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function RootApp() {
  const dispatch = useDispatch();
  const location = useLocation();
  const navigate = useNavigate();
  const { error: authError, clearError } = useAuth();
  const routePath = location.pathname.replace(/\/+$/, '') || '/';

  useEffect(() => {
    document.documentElement.lang = ['/login', '/signup', '/privacy-policy', '/policies/privacy'].includes(routePath) ? 'bn' : 'en';
    if (routePath === '/login') document.title = 'সাইন ইন | BazarMax';
    else if (routePath === '/signup') document.title = 'অ্যাকাউন্ট তৈরি | BazarMax';
    const robots = document.querySelector('meta[name="robots"]');
    if (robots) robots.content = ['/login', '/signup'].includes(routePath) ? 'noindex, follow' : 'index, follow';
  }, [routePath]);

  const onAuthenticated = ({ token, user }) => {
    dispatch(setSession({ token, user }));
    const requestedPath = new URLSearchParams(location.search).get('redirect');
    let returnTo = '/';
    if (requestedPath?.startsWith('/')) {
      const target = new URL(requestedPath, window.location.origin);
      if (target.origin === window.location.origin
        && !target.pathname.startsWith('/login')
        && !target.pathname.startsWith('/signup')) {
        returnTo = `${target.pathname}${target.search}${target.hash}`;
      }
    }
    navigate(returnTo, { replace: true });
  };

  const isAuthRoute = routePath === '/login' || routePath === '/signup';
  return <>
    {authError && !isAuthRoute && <div className="toast auth-session-error" role="alert">
      {authError}
      <button type="button" onClick={clearError} aria-label="Dismiss authentication error">×</button>
    </div>}
    <Routes>
      <Route path="/login" element={<LoginPage onAuthenticated={onAuthenticated} />} />
      <Route path="/signup" element={<SignupPage onAuthenticated={onAuthenticated} />} />
      <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
      <Route path="/policies/privacy" element={<Navigate to="/privacy-policy" replace />} />
      <Route path="*" element={<App />} />
    </Routes>
  </>;
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <AuthProvider>
            <RootApp />
          </AuthProvider>
        </BrowserRouter>
      </QueryClientProvider>
    </Provider>
  </React.StrictMode>,
);
