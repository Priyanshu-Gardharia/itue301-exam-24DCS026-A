import { createContext, useContext, useState } from 'react';

const AuthContext = createContext(null);

/**
 * Provides global authentication state (user, token, role) and actions (login, logout).
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [role, setRole] = useState(null);

  /**
   * Stores authenticated user details and JWT received from the backend API.
   */
  function login(userData, authToken, explicitRole) {
    setUser(userData ?? null);
    setToken(authToken ?? null);
    setRole(explicitRole ?? userData?.role ?? null);
  }

  function logout() {
    setUser(null);
    setToken(null);
    setRole(null);
  }

  return (
    <AuthContext.Provider value={{ user, token, role, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

/**
 * Custom hook to access AuthContext values safely.
 */
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

export default AuthContext;
