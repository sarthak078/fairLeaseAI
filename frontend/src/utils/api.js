import axios from 'axios';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'https://bdzcy4vy56.execute-api.us-east-1.amazonaws.com/prod';

// Create axios instance with default config
const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60000, // 60 seconds for image processing
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor for logging
api.interceptors.request.use(
  (config) => {
    console.log(`[API] ${config.method?.toUpperCase()} ${config.url}`);
    return config;
  },
  (error) => {
    console.error('[API] Request Error:', error);
    return Promise.reject(error);
  }
);

// Response interceptor for error handling
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const message = error.response?.data?.message || error.message || 'An error occurred';
    console.error('[API] Response Error:', message);
    return Promise.reject(error);
  }
);

// API functions

// Upload & comparison APIs
export const getUploadUrl = async (filename, contentType, imageType) => {
  const response = await api.post('/upload-url', { filename, contentType, imageType });
  return response.data;
};

export const uploadToS3 = async (uploadUrl, file, onProgress) => {
  await axios.put(uploadUrl, file, {
    headers: { 'Content-Type': file.type },
    onUploadProgress: (progressEvent) => {
      if (onProgress) {
        const progress = Math.round((progressEvent.loaded * 100) / progressEvent.total);
        onProgress(progress);
      }
    },
  });
};

export const compareImages = async (beforeImageKey, afterImageKey) => {
  const response = await api.post('/compare', { beforeImageKey, afterImageKey });
  return response.data;
};

export const sendChatMessage = async (message, comparisonId, conversationHistory) => {
  const response = await api.post('/chat', { message, comparisonId, conversationHistory });
  return response.data;
};

export const getComparisonResult = async (comparisonId) => {
  const response = await api.get(`/comparison/${comparisonId}`);
  return response.data;
};

// Owner management APIs
export const getOwners = async () => {
  const response = await api.get('/owners');
  return response.data;
};

export const createOwner = async (name, location = '') => {
  const response = await api.post('/owners', { name, location });
  return response.data;
};

export const updateOwner = async (ownerId, name, location) => {
  const response = await api.put(`/owners/${ownerId}`, { name, location });
  return response.data;
};

export const deleteOwner = async (ownerId) => {
  const response = await api.delete(`/owners/${ownerId}`);
  return response.data;
};

export const createFloor = async (ownerId, name) => {
  const response = await api.post(`/owners/${ownerId}/floors`, { name });
  return response.data;
};

export const deleteFloor = async (ownerId, floorId) => {
  const response = await api.delete(`/owners/${ownerId}/floors/${floorId}`);
  return response.data;
};

export const createRoom = async (ownerId, floorId, name, tenantName = '', securityDeposit = 0) => {
  const response = await api.post(`/owners/${ownerId}/floors/${floorId}/rooms`, { name, tenantName, securityDeposit });
  return response.data;
};

export const updateRoom = async (ownerId, floorId, roomId, tenantName, securityDeposit) => {
  const response = await api.put(`/owners/${ownerId}/floors/${floorId}/rooms/${roomId}`, { tenantName, securityDeposit });
  return response.data;
};

export const deleteRoom = async (ownerId, floorId, roomId) => {
  const response = await api.delete(`/owners/${ownerId}/floors/${floorId}/rooms/${roomId}`);
  return response.data;
};

// Get all owners (alias for getOwners)
export const getAllOwners = getOwners;

// Reviews & Analytics APIs
export const getReviews = async (filters = {}) => {
  const params = new URLSearchParams(filters);
  const response = await api.get(`/reviews?${params}`);
  return response.data;
};

export const createReview = async (reviewData) => {
  const response = await api.post('/reviews', reviewData);
  return response.data;
};

export const getReviewById = async (reviewId) => {
  const response = await api.get(`/reviews/${reviewId}`);
  return response.data;
};

export const deleteReview = async (reviewId) => {
  const response = await api.delete(`/reviews/${reviewId}`);
  return response.data;
};

export const getAnalytics = async () => {
  const response = await api.get('/analytics');
  return response.data;
};

export default api;
