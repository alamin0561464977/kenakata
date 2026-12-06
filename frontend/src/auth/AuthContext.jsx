import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { authErrorMessage } from './useAuthError';
import { clearSession, setSession } from '../store';
import {
  exchangeFirebaseSession,
  isFirebaseConfigured,
  subscribeToFirebaseUser,
} from './firebase';

const AuthContext = createContext({
  firebaseUser: null,
  loading: true,
  error: '',
  clearError: () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }) {
  const dispatch = useDispatch();
  const token = useSelector((state) => state.commerce.token);
  const tokenRef = useRef(token);
  const [firebaseUser, setFirebaseUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    tokenRef.current = token;
  }, [token]);

  useEffect(() => {
    if (!isFirebaseConfigured()) {
      setLoading(false);
      return undefined;
    }

    let active = true;
    const unsubscribe = subscribeToFirebaseUser(
      (nextFirebaseUser) => {
        if (!active) return;
        setFirebaseUser(nextFirebaseUser);
        setError('');

        if (!nextFirebaseUser) {
          tokenRef.current = null;
          dispatch(clearSession());
          setLoading(false);
          return;
        }

        if (!nextFirebaseUser.emailVerified) {
          tokenRef.current = null;
          dispatch(clearSession());
          setLoading(false);
          return;
        }

        if (tokenRef.current) {
          setLoading(false);
          return;
        }

        exchangeFirebaseSession(nextFirebaseUser)
          .then((session) => {
            if (!active) return;
            tokenRef.current = session.token;
            dispatch(setSession(session));
          })
          .catch((reason) => {
            if (active) setError(authErrorMessage(reason));
          })
          .finally(() => {
            if (active) setLoading(false);
          });
      },
      (reason) => {
        if (!active) return;
        setError(authErrorMessage(reason));
        setLoading(false);
      },
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [dispatch]);

  return <AuthContext.Provider value={{
    firebaseUser,
    loading,
    error,
    clearError: () => setError(''),
  }}>
    {children}
  </AuthContext.Provider>;
}
