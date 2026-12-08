const rawApiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';

/**
 * Base URL for MediSlot backend API requests, configurable via VITE_API_URL.
 */
export const API_BASE_URL = rawApiUrl.replace(/\/+$/, '');

/**
 * Builds a full API endpoint URL for a given path (e.g., '/appointments/my').
 */
export function buildApiUrl(path) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
}
