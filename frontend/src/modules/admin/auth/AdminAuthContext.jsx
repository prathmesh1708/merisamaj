import React, { createContext, useState, useEffect } from 'react';
import axios from 'axios';
import { getApiUrl } from '../../../core/api/axiosConfig';

export const AdminAuthContext = createContext({});

const STORAGE_KEYS = {
  USER: 'admin_auth_user',
  TOKEN: 'admin_auth_token',
  SESSION: 'admin_has_session',
};

// localStorage can fill up from unrelated large payloads on this origin (e.g.
// base64 image previews cached by other screens) and start throwing
// QuotaExceededError on every setItem — which must never be allowed to block
// login, since the backend login itself already succeeded by this point.
const safeSetItem = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch (err) {
    console.warn(`[AdminAuth] localStorage quota exceeded writing "${key}" — clearing known large caches and retrying.`, err);
    try {
      Object.keys(localStorage).forEach(k => {
        if (k.startsWith('community_settings_') || k === 'merisamaj_global_homepage_content') {
          localStorage.removeItem(k);
        }
      });
      localStorage.setItem(key, value);
    } catch (retryErr) {
      console.warn(`[AdminAuth] Still unable to persist "${key}" after cleanup — continuing without persisted session storage.`, retryErr);
    }
  }
};

export const AdminAuthProvider = ({ children }) => {
  const [adminAuth, setAdminAuth] = useState({
    adminUser: null,
    isAuthenticated: false,
    isInitialized: false,
  });

  // Restore persisted session on mount
  useEffect(() => {
    const savedUser = localStorage.getItem(STORAGE_KEYS.USER);
    const savedToken = localStorage.getItem(STORAGE_KEYS.TOKEN);

    if (savedUser && savedToken) {
      try {
        const parsed = JSON.parse(savedUser);
        const isAdminRole = parsed.role === 'admin' || parsed.role === 'admin_sub_head' || (parsed.role === 'sub_head' && parsed.subHeadType === 'admin');
        if (isAdminRole) {
          setAdminAuth({
            adminUser: parsed,
            isAuthenticated: true,
            isInitialized: true,
          });
        } else {
          localStorage.removeItem(STORAGE_KEYS.USER);
          localStorage.removeItem(STORAGE_KEYS.TOKEN);
          localStorage.removeItem(STORAGE_KEYS.SESSION);
          setAdminAuth({ adminUser: null, isAuthenticated: false, isInitialized: true });
        }
      } catch {
        // Clear corrupt state
        localStorage.removeItem(STORAGE_KEYS.USER);
        localStorage.removeItem(STORAGE_KEYS.TOKEN);
        localStorage.removeItem(STORAGE_KEYS.SESSION);
        setAdminAuth({ adminUser: null, isAuthenticated: false, isInitialized: true });
      }
    } else {
      setAdminAuth(prev => ({ ...prev, isInitialized: true }));
    }
  }, []);

  const persistAdminSession = (user, accessToken) => {
    const isAdminRole = user.role === 'admin' || user.role === 'admin_sub_head' || (user.role === 'sub_head' && user.subHeadType === 'admin');
    if (!isAdminRole) {
      throw new Error('Access denied. You do not have Admin permissions.');
    }

    safeSetItem(STORAGE_KEYS.USER, JSON.stringify(user));
    safeSetItem(STORAGE_KEYS.TOKEN, accessToken);
    safeSetItem(STORAGE_KEYS.SESSION, '1');

    setAdminAuth({
      adminUser: user,
      isAuthenticated: true,
      isInitialized: true,
    });

    return { success: true, user };
  };

  const adminLogin = async (identifier, password) => {
    const API_URL = getApiUrl();

    try {
      const response = await axios.post(`${API_URL}/auth/admin/login`, {
        identifier: identifier.trim(),
        password: password
      }, { withCredentials: true });

      // Step 2 required: OTP was sent to the admin's saved phone number
      if (response.data?.requiresOtp) {
        return {
          requiresOtp: true,
          otpToken: response.data.otpToken,
          maskedPhone: response.data.maskedPhone,
          message: response.data.message,
          devOtp: response.data.devOtp
        };
      }

      const { user, accessToken } = response.data;
      return persistAdminSession(user, accessToken);
    } catch (err) {
      if (err.response && err.response.data && err.response.data.message) {
        throw new Error(err.response.data.message);
      }
      throw err;
    }
  };

  const verifyAdminLoginOtp = async (otpToken, otp) => {
    const API_URL = getApiUrl();

    try {
      const response = await axios.post(`${API_URL}/auth/admin/login/verify-otp`, {
        otpToken,
        otp: String(otp || '').trim()
      }, { withCredentials: true });

      const { user, accessToken } = response.data;
      return persistAdminSession(user, accessToken);
    } catch (err) {
      if (err.response && err.response.data && err.response.data.message) {
        throw new Error(err.response.data.message);
      }
      throw err;
    }
  };

  const resendAdminLoginOtp = async (otpToken) => {
    const API_URL = getApiUrl();

    try {
      const response = await axios.post(`${API_URL}/auth/admin/login/resend-otp`, {
        otpToken
      }, { withCredentials: true });

      return response.data;
    } catch (err) {
      if (err.response && err.response.data && err.response.data.message) {
        throw new Error(err.response.data.message);
      }
      throw err;
    }
  };

  const adminLogout = async () => {
    const API_URL = getApiUrl();
    try {
      await axios.post(`${API_URL}/auth/logout/admin`, {}, { withCredentials: true });
    } catch (err) {
      console.error('Admin logout endpoint error', err);
    } finally {
      localStorage.removeItem(STORAGE_KEYS.USER);
      localStorage.removeItem(STORAGE_KEYS.TOKEN);
      localStorage.removeItem(STORAGE_KEYS.SESSION);

      setAdminAuth({
        adminUser: null,
        isAuthenticated: false,
        isInitialized: true,
      });
    }
  };

  const updateAdminUser = (updatedUserFields) => {
    setAdminAuth(prev => {
      const merged = { ...(prev.adminUser || {}), ...updatedUserFields };
      safeSetItem(STORAGE_KEYS.USER, JSON.stringify(merged));
      return {
        ...prev,
        adminUser: merged
      };
    });
  };

  return (
    <AdminAuthContext.Provider value={{
      adminAuth,
      setAdminAuth,
      adminLogin,
      verifyAdminLoginOtp,
      resendAdminLoginOtp,
      adminLogout,
      updateAdminUser
    }}>
      {children}
    </AdminAuthContext.Provider>
  );
};
