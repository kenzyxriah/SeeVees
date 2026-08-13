import React, { createContext, useState, useEffect, useContext } from 'react';
import api, { tokenStore } from '../utils/api';
import { getErrorMessage } from '../utils/errors';

const AuthContext = createContext(null);

const createBackendError = (message) => {
  const error = new Error(message);
  error.fromBackend = true;
  return error;
};

const decodeJWT = (token) => {
  try {
    const base64Url = token.split('.')[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(jsonPayload);
  } catch {
    return null;
  }
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const login = async (email, password) => {
    try {
      const response = await api.post('/auth/login', { email, password });
      if (response.data.succeeded) {
        const token = response.data.entity.access_token;
        tokenStore.setToken(token);
        const decoded = decodeJWT(token);
        setUser(decoded);
        return decoded;
      }
      throw new Error(response.data.message);
    } catch (error) {
      const serverMessage = getErrorMessage(error);
      throw createBackendError(serverMessage);
    }
  };

  const register = async (email, password, firstName, lastName, role) => {
    try {
      const response = await api.post('/auth/register', {
        email,
        password,
        first_name: firstName,
        last_name: lastName,
        role
      });
      if (response.data.succeeded) {
        const token = response.data.entity.access_token;
        tokenStore.setToken(token);
        const decoded = decodeJWT(token);
        setUser(decoded);
        return decoded;
      }
      throw new Error(response.data.message);
    } catch (error) {
      const serverMessage = getErrorMessage(error);
      throw createBackendError(serverMessage);
    }
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch (e) {
      console.error('Logout request failed', e);
    } finally {
      tokenStore.setToken(null);
      setUser(null);
    }
  };

  const checkAuth = async () => {
    try {
      const response = await api.post('/auth/refresh');
      if (response.status === 200 && response.data.succeeded) {
        const token = response.data.entity.access_token;
        tokenStore.setToken(token);
        const decoded = decodeJWT(token);
        setUser(decoded);
      }
    } catch {
      tokenStore.setToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    checkAuth();

    const handleAuthExpired = () => {
      setUser(null);
    };

    window.addEventListener('auth_expired', handleAuthExpired);
    return () => {
      window.removeEventListener('auth_expired', handleAuthExpired);
    };
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

// oxlint-disable-next-line react/only-export-components
export const useAuth = () => useContext(AuthContext);
