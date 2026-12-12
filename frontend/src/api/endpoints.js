import api from './client';

const body = (res) => res.data;

export const authApi = {
  login: (credentials) => api.post('/auth/login', credentials).then(body),
  register: (data) => api.post('/auth/register', data).then(body),
  logout: () => api.post('/auth/logout', null, { silent: true }),
  me: () => api.get('/auth/me', { silent: true }).then(body),
  updateProfile: (data) => api.patch('/auth/me', data).then(body),
  changePassword: (data) => api.post('/auth/change-password', data).then(body),
};

export const reportsApi = {
  list: (params) => api.get('/reports', { params }).then(body),
  get: (id) => api.get(`/reports/${id}`).then(body),
  create: (data) => api.post('/reports', data).then(body),
  update: (id, data) => api.patch(`/reports/${id}`, data).then(body),
  updateStatus: (id, data) => api.patch(`/reports/${id}/status`, data).then(body),
  remove: (id) => api.delete(`/reports/${id}`),
  matches: (id) => api.get(`/reports/${id}/matches`).then(body),
  uploadEvidence: (id, file, onProgress) => {
    const form = new FormData();
    form.append('file', file);
    return api
      .post(`/reports/${id}/evidence`, form, {
        onUploadProgress: (e) => onProgress?.(e.total ? Math.round((e.loaded / e.total) * 100) : 0),
      })
      .then(body);
  },
  downloadEvidence: (id, evidenceId) =>
    api.get(`/reports/${id}/evidence/${evidenceId}`, { responseType: 'blob' }).then(body),
};

export const casesApi = {
  list: (params) => api.get('/cases', { params }).then(body),
  get: (id) => api.get(`/cases/${id}`).then(body),
  create: (data) => api.post('/cases', data).then(body),
  update: (id, data) => api.patch(`/cases/${id}`, data).then(body),
  remove: (id) => api.delete(`/cases/${id}`),
  linkReport: (id, reportId) => api.post(`/cases/${id}/reports`, { reportId }).then(body),
  unlinkReport: (id, reportId) => api.delete(`/cases/${id}/reports/${reportId}`),
  addAction: (id, data) => api.post(`/cases/${id}/actions`, data).then(body),
  updateAction: (actionId, data) => api.patch(`/actions/${actionId}`, data).then(body),
};

export const scamTypesApi = {
  list: (params) => api.get('/scam-types', { params }).then(body),
  create: (data) => api.post('/scam-types', data).then(body),
  update: (id, data) => api.patch(`/scam-types/${id}`, data).then(body),
  remove: (id) => api.delete(`/scam-types/${id}`),
};

export const auditApi = {
  list: (params) => api.get('/audit-logs', { params }).then(body),
};

export const dashboardApi = {
  summary: () => api.get('/dashboard/summary').then(body),
  hotspots: (params) => api.get('/dashboard/hotspots', { params }).then(body),
};

export const usersApi = {
  officers: () => api.get('/users/officers').then(body),
};
