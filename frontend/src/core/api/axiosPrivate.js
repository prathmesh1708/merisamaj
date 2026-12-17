import axios from 'axios';
import { getApiUrl } from './axiosConfig';
import { shrinkRequestImages } from '../utils/shrinkImages';

const BASE_URL = getApiUrl();

export const axiosPrivate = axios.create({
  baseURL: BASE_URL,
  headers: {
    'Content-Type': 'application/json'
  },
  withCredentials: true // Important for refresh tokens stored in HTTP-only cookies
});

// ─── Default token interceptor ────────────────────────────────────────────────
// Automatically attach the stored token from localStorage on every request.
// This ensures service files that import axiosPrivate directly (outside of React
// components, so they can't use the useAxiosPrivate hook) always send the correct
// Authorization header — especially important on page refresh before the React
// auth context fully re-initializes.
axiosPrivate.interceptors.request.use(
  async (config) => {
    // Photos too big for the live server are made smaller first
    config.data = await shrinkRequestImages(config.data);

    // If sending FormData, delete 'Content-Type' so the browser/Axios automatically sets multipart/form-data with proper boundary
    if (config.data instanceof FormData) {
      if (config.headers) {
        delete config.headers['Content-Type'];
        delete config.headers['content-type'];
        if (typeof config.headers.delete === 'function') {
          config.headers.delete('Content-Type');
          config.headers.delete('content-type');
        }
      }
    }

    // Safely check for Authorization header
    const hasAuth = config.headers.has ? config.headers.has('Authorization') : !!config.headers['Authorization'];
    
    if (!hasAuth) {
      const isHeadPanel = typeof window !== 'undefined' && window.location.pathname.startsWith('/head');
      const isAdminPanel = typeof window !== 'undefined' && (window.location.pathname.startsWith('/admin') || (config.url && config.url.includes('/admin')));
      const isHeadEndpoint = typeof config.url === 'string' && (config.url.startsWith('/head') || config.url.includes('/head/'));
      
      const adminToken = localStorage.getItem('admin_auth_token') || localStorage.getItem('merisamaj_admin_token');
      const headToken = localStorage.getItem('head_auth_token');
      const memberToken = localStorage.getItem('merisamaj_token');

      let token;
      if (isAdminPanel) {
        token = adminToken || headToken || memberToken;
      } else if (isHeadPanel || isHeadEndpoint) {
        token = headToken || memberToken || adminToken;
      } else {
        token = memberToken || headToken || adminToken;
      }

      if (token) {
        if (config.headers.set) {
          config.headers.set('Authorization', `Bearer ${token}`);
        } else {
          config.headers['Authorization'] = `Bearer ${token}`;
        }
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Still too big (a video, a PDF…): nginx answers with an HTML page, so the screens had no
// reason to show and said only "Failed to save"
axiosPrivate.interceptors.response.use(undefined, (error) => {
  if (error?.response?.status === 413 && !error.response.data?.message) {
    error.response.data = { success: false, status: 'error', message: 'This file is too large to upload. Please choose a smaller one.' };
  }
  return Promise.reject(error);
});

