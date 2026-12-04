import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import LoginPage from './auth/LoginPage.jsx';
import SignupPage from './auth/SignupPage.jsx';
import { useStore } from './store';
import './styles.css';

function RootApp() {
  const [pathname, setPathname] = useState(window.location.pathname);
  const setSession = useStore((state) => state.setSession);
  const routePath = pathname.replace(/\/+$/, '') || '/';

  useEffect(() => {
    const syncPath = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', syncPath);
    return () => window.removeEventListener('popstate', syncPath);
  }, []);

  useEffect(() => {
    if (routePath === '/login') document.title = 'সাইন ইন | BazarMax';
    else if (routePath === '/signup') document.title = 'অ্যাকাউন্ট তৈরি | BazarMax';
  }, [routePath]);

  const onAuthenticated = ({ token, user }) => {
    setSession(token, user);
    const requestedPath = new URLSearchParams(window.location.search).get('redirect');
    let returnTo = '/';
    if (requestedPath?.startsWith('/')) {
      const target = new URL(requestedPath, window.location.origin);
      if (target.origin === window.location.origin
        && !target.pathname.startsWith('/login')
        && !target.pathname.startsWith('/signup')) {
        returnTo = `${target.pathname}${target.search}${target.hash}`;
      }
    }
    window.history.replaceState({}, '', returnTo);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  if (routePath === '/login') return <LoginPage onAuthenticated={onAuthenticated} />;
  if (routePath === '/signup') return <SignupPage onAuthenticated={onAuthenticated} />;
  return <App />;
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <RootApp />
  </React.StrictMode>,
);
