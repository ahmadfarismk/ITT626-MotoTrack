/* ═══════════════════════════════════════════════════════════════
   MotoTrack API Client
   ═══════════════════════════════════════════════════════════════ */

const API = {
  async request(url, options = {}) {
    const config = {
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      ...options
    };

    if (config.body && typeof config.body === 'object') {
      config.body = JSON.stringify(config.body);
    }

    try {
      const res = await fetch(url, config);
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Something went wrong');
      }

      return data;
    } catch (err) {
      if (err.message === 'Unauthorized — please log in' || err.message === 'Unauthorized') {
        App.showScreen('login');
      }
      throw err;
    }
  },

  // ─── Auth ──────────────────────────────────────────────────
  auth: {
    login: (email, password, role) =>
      API.request('/api/auth/login', { method: 'POST', body: { email, password, role } }),
    register: (data) =>
      API.request('/api/auth/register', { method: 'POST', body: data }),
    me: () =>
      API.request('/api/auth/me'),
    logout: () =>
      API.request('/api/auth/logout', { method: 'POST' })
  },

  // ─── Rider ─────────────────────────────────────────────────
  rider: {
    dashboard: () =>
      API.request('/api/rider/dashboard'),
    motorcycles: () =>
      API.request('/api/rider/motorcycles'),
    addMotorcycle: (data) =>
      API.request('/api/rider/motorcycles', { method: 'POST', body: data }),
    deleteMotorcycle: (id) =>
      API.request(`/api/rider/motorcycles/${id}`, { method: 'DELETE' }),
    updateMileage: (id, mileage) =>
      API.request(`/api/rider/motorcycles/${id}/mileage`, { method: 'PUT', body: { mileage } }),
    serviceTypes: () =>
      API.request('/api/rider/service-types'),
    bookAppointment: (data) =>
      API.request('/api/rider/appointments', { method: 'POST', body: data }),
    appointments: () =>
      API.request('/api/rider/appointments'),
    history: (motorcycleId) =>
      API.request(`/api/rider/history${motorcycleId ? '?motorcycle_id=' + motorcycleId : ''}`),
    notifications: () =>
      API.request('/api/rider/notifications'),
    markRead: (id) =>
      API.request(`/api/rider/notifications/${id}/read`, { method: 'PUT' }),
    notificationSettings: () =>
      API.request('/api/rider/notification-settings'),
    updateNotificationSettings: (data) =>
      API.request('/api/rider/notification-settings', { method: 'PUT', body: data }),
    telegramLinkCode: () =>
      API.request('/api/rider/telegram/link-code', { method: 'POST' }),
    sendTestReminder: () =>
      API.request('/api/rider/reminders/test', { method: 'POST' })
  },

  // ─── Mechanic ──────────────────────────────────────────────
  mechanic: {
    dashboard: () =>
      API.request('/api/mechanic/dashboard'),
    appointments: (status, date) => {
      let q = [];
      if (status) q.push(`status=${status}`);
      if (date) q.push(`date=${date}`);
      const qs = q.length > 0 ? '?' + q.join('&') : '';
      return API.request(`/api/mechanic/appointments${qs}`);
    },
    updateStatus: (id, status) =>
      API.request(`/api/mechanic/appointments/${id}/status`, { method: 'PUT', body: { status } }),
    submitLog: (data) =>
      API.request('/api/mechanic/service-log', { method: 'POST', body: data }),
    history: (period) =>
      API.request(`/api/mechanic/history${period ? '?period=' + period : ''}`),
    updateAvailability: (availability) =>
      API.request('/api/mechanic/availability', { method: 'PUT', body: { availability } }),
    getMotorcycleDetails: (id) =>
      API.request(`/api/mechanic/motorcycle/${id}`)
  },

  // ─── Admin ─────────────────────────────────────────────────
  admin: {
    dashboard: () =>
      API.request('/api/admin/dashboard'),
    riders: (search, status) => {
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (status) params.set('status', status);
      return API.request(`/api/admin/riders?${params}`);
    },
    updateRiderStatus: (id, status) =>
      API.request(`/api/admin/riders/${id}/status`, { method: 'PUT', body: { status } }),
    mechanics: () =>
      API.request('/api/admin/mechanics'),
    approveMechanic: (id, action) =>
      API.request(`/api/admin/mechanics/${id}/approve`, { method: 'PUT', body: { action } }),
    removeMechanic: (id) =>
      API.request(`/api/admin/mechanics/${id}`, { method: 'DELETE' }),
    reports: (period) =>
      API.request(`/api/admin/reports${period ? '?period=' + period : ''}`)
  }
};

// ─── Toast Notifications ──────────────────────────────────────
function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(100%)';
    toast.style.transition = 'all 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// ─── Helper: Get initials ─────────────────────────────────────
function getInitials(name) {
  return name.split(' ').map(w => w[0]).join('').substring(0, 2).toUpperCase();
}

// ─── Helper: Format date ──────────────────────────────────────
function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00');
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

// ─── Helper: Time ago ─────────────────────────────────────────
function timeAgo(dateStr) {
  const now = new Date();
  const d = new Date(dateStr);
  const diff = Math.floor((now - d) / 1000);
  if (diff < 60) return 'just now';
  if (diff < 3600) return Math.floor(diff / 60) + 'm ago';
  if (diff < 86400) return Math.floor(diff / 3600) + 'h ago';
  return Math.floor(diff / 86400) + 'd ago';
}
