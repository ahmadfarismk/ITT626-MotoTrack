/* ═══════════════════════════════════════════════════════════════
   MotoTrack — Main Application Controller
   ═══════════════════════════════════════════════════════════════ */

const App = {
  user: null,
  currentScreen: 'login',
  tempData: null,

  async init() {
    // Try to restore session
    try {
      const data = await API.auth.me();
      App.user = data.user;
      App.showDashboard();
    } catch {
      App.showScreen('login');
    }
  },

  showDashboard() {
    const role = App.user.role;
    if (role === 'rider') App.showScreen('rider-dashboard');
    else if (role === 'mechanic') App.showScreen('mech-dashboard');
    else if (role === 'admin') App.showScreen('admin-dashboard');
  },

  async showScreen(screen) {
    App.currentScreen = screen;
    const appEl = document.getElementById('app');

    // Auth screens (no sidebar)
    if (screen === 'login') {
      appEl.innerHTML = AuthScreens.renderLogin();
      AuthScreens.initLogin();
      return;
    }

    if (screen === 'register') {
      appEl.innerHTML = AuthScreens.renderRegister();
      AuthScreens.initRegister();
      return;
    }

    // Determine role & build layout
    const role = App.user?.role;
    if (!role) return App.showScreen('login');

    // Show loading
    const mainContentId = 'main-content';
    const existing = document.getElementById(mainContentId);
    if (existing) {
      existing.innerHTML = '<div class="spinner"></div>';
    } else {
      appEl.innerHTML = App.buildLayout(role, screen);
    }

    // Render content
    let content = '';
    try {
      switch (screen) {
        // Rider
        case 'rider-dashboard': content = await RiderScreens.renderDashboard(); break;
        case 'motorcycles': content = await RiderScreens.renderMotorcycles(); break;
        case 'appointments': content = await RiderScreens.renderAppointments(); break;
        case 'history': content = await RiderScreens.renderHistory(); break;
        case 'settings': content = await RiderScreens.renderSettings(); break;

        // Mechanic
        case 'mech-dashboard': content = await MechanicScreens.renderDashboard(); break;
        case 'mech-appointments': content = await MechanicScreens.renderAppointments(); break;
        case 'mech-log': content = await MechanicScreens.renderServiceLog(); break;
        case 'mech-history': content = await MechanicScreens.renderHistory(); break;

        // Admin
        case 'admin-dashboard': content = await AdminScreens.renderDashboard(); break;
        case 'admin-riders': content = await AdminScreens.renderRiders(); break;
        case 'admin-mechanics': content = await AdminScreens.renderMechanics(); break;
        case 'admin-reports': content = await AdminScreens.renderReports(); break;

        default: content = '<div class="empty-state"><p>Screen not found</p></div>';
      }
    } catch (err) {
      content = `<div class="empty-state"><i class="ti ti-alert-circle"></i><p>Error: ${err.message}</p></div>`;
    }

    // Update layout if needed
    const mainEl = document.getElementById(mainContentId);
    if (mainEl) {
      mainEl.innerHTML = content;
    } else {
      appEl.innerHTML = App.buildLayout(role, screen);
      document.getElementById(mainContentId).innerHTML = content;
    }

    // Update active nav
    App.updateNav(screen);

    // Post-render hooks
    if (screen === 'appointments') {
      RiderScreens.initAppointments();
    }

    // Close mobile sidebar
    App.closeMobileSidebar();
  },

  buildLayout(role, activeScreen) {
    const sidebar = App.buildSidebar(role, activeScreen);
    const roleClass = role === 'rider' ? 'rider' : role === 'mechanic' ? 'mech' : 'admin';

    return `
      <button class="mobile-nav-toggle ${roleClass}" onclick="App.toggleMobileSidebar()">
        <i class="ti ti-menu-2"></i>
      </button>
      <div class="sidebar-overlay" id="sidebar-overlay" onclick="App.closeMobileSidebar()"></div>
      <div class="app-layout">
        ${sidebar}
        <div class="main-content" id="main-content">
          <div class="spinner"></div>
        </div>
      </div>
    `;
  },

  buildSidebar(role, activeScreen) {
    const roleClass = role === 'rider' ? 'rider' : role === 'mechanic' ? 'mech' : 'admin';
    const activeClass = `active-${roleClass}`;

    const logoIcon = role === 'rider' ? 'ti-tool' : role === 'mechanic' ? 'ti-tool' : 'ti-shield';

    let navItems = '';

    if (role === 'rider') {
      navItems = `
        <div class="nav-section">Main</div>
        <div class="nav-item ${activeScreen === 'rider-dashboard' ? activeClass : ''}" onclick="App.showScreen('rider-dashboard')" data-screen="rider-dashboard"><i class="ti ti-home"></i>Dashboard</div>
        <div class="nav-item ${activeScreen === 'motorcycles' ? activeClass : ''}" onclick="App.showScreen('motorcycles')" data-screen="motorcycles"><i class="ti ti-motorbike"></i>My motorcycles</div>
        <div class="nav-item ${activeScreen === 'appointments' ? activeClass : ''}" onclick="App.showScreen('appointments')" data-screen="appointments"><i class="ti ti-calendar"></i>Appointments</div>
        <div class="nav-item ${activeScreen === 'history' ? activeClass : ''}" onclick="App.showScreen('history')" data-screen="history"><i class="ti ti-file-text"></i>Service history</div>
        <div class="nav-section">Account</div>
        <div class="nav-item ${activeScreen === 'settings' ? activeClass : ''}" onclick="App.showScreen('settings')" data-screen="settings"><i class="ti ti-bell"></i>Notifications</div>
        <div class="nav-item" onclick="App.logout()"><i class="ti ti-logout"></i>Sign out</div>
      `;
    } else if (role === 'mechanic') {
      navItems = `
        <div class="nav-section">Mechanic</div>
        <div class="nav-item ${activeScreen === 'mech-dashboard' ? activeClass : ''}" onclick="App.showScreen('mech-dashboard')" data-screen="mech-dashboard"><i class="ti ti-layout-dashboard"></i>Dashboard</div>
        <div class="nav-item ${activeScreen === 'mech-appointments' ? activeClass : ''}" onclick="App.showScreen('mech-appointments')" data-screen="mech-appointments"><i class="ti ti-calendar-event"></i>My appointments</div>
        <div class="nav-item ${activeScreen === 'mech-log' ? activeClass : ''}" onclick="App.showScreen('mech-log')" data-screen="mech-log"><i class="ti ti-clipboard-check"></i>Service log</div>
        <div class="nav-item ${activeScreen === 'mech-history' ? activeClass : ''}" onclick="App.showScreen('mech-history')" data-screen="mech-history"><i class="ti ti-history"></i>Job history</div>
        <div class="nav-section">Account</div>
        <div class="nav-item" onclick="App.logout()"><i class="ti ti-logout"></i>Sign out</div>
      `;
    } else {
      navItems = `
        <div class="nav-section">Admin</div>
        <div class="nav-item ${activeScreen === 'admin-dashboard' ? activeClass : ''}" onclick="App.showScreen('admin-dashboard')" data-screen="admin-dashboard"><i class="ti ti-layout-dashboard"></i>Dashboard</div>
        <div class="nav-item ${activeScreen === 'admin-riders' ? activeClass : ''}" onclick="App.showScreen('admin-riders')" data-screen="admin-riders"><i class="ti ti-users"></i>Manage riders</div>
        <div class="nav-item ${activeScreen === 'admin-mechanics' ? activeClass : ''}" onclick="App.showScreen('admin-mechanics')" data-screen="admin-mechanics"><i class="ti ti-tool"></i>Manage mechanics</div>
        <div class="nav-item ${activeScreen === 'admin-reports' ? activeClass : ''}" onclick="App.showScreen('admin-reports')" data-screen="admin-reports"><i class="ti ti-chart-bar"></i>Reports</div>
        <div class="nav-section">System</div>
        <div class="nav-item" onclick="App.logout()"><i class="ti ti-logout"></i>Sign out</div>
      `;
    }

    // Sidebar widget
    let widget = '';
    if (role === 'rider') {
      widget = `
        <div class="sidebar-widget sidebar-widget-rider">
          <div class="sidebar-widget-label" style="color:var(--rider-mid)">LOGGED IN AS</div>
          <div class="sidebar-widget-title">${App.user.name}</div>
          <div class="sidebar-widget-sub">Rider</div>
        </div>
      `;
    } else if (role === 'mechanic') {
      widget = `
        <div class="sidebar-widget sidebar-widget-mech">
          <div class="sidebar-widget-label" style="color:var(--mech-mid)">YOUR STATUS</div>
          <div class="sidebar-widget-title">${App.user.availability || 'Available'}</div>
          <div class="sidebar-widget-sub">${App.user.specialisation || ''}</div>
        </div>
      `;
    } else {
      widget = `
        <div class="sidebar-widget sidebar-widget-admin">
          <div class="sidebar-widget-label" style="color:var(--admin-mid)">SYSTEM STATUS</div>
          <div class="sidebar-widget-title">All systems normal</div>
          <div class="sidebar-widget-sub">MotoTrack Admin</div>
        </div>
      `;
    }

    return `
      <div class="sidebar sidebar-${roleClass}" id="sidebar">
        <div class="sidebar-logo">
          <div class="sidebar-logo-icon ${roleClass}"><i class="ti ${logoIcon}" style="font-size:15px"></i></div>
          MotoTrack
        </div>
        ${navItems}
        ${widget}
      </div>
    `;
  },

  updateNav(screen) {
    document.querySelectorAll('.nav-item').forEach(item => {
      const role = App.user?.role;
      const roleClass = role === 'rider' ? 'rider' : role === 'mechanic' ? 'mech' : 'admin';
      const activeClass = `active-${roleClass}`;

      item.classList.remove('active-rider', 'active-mech', 'active-admin');
      if (item.dataset.screen === screen) {
        item.classList.add(activeClass);
      }
    });
  },

  toggleMobileSidebar() {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebar-overlay');
    if (sidebar) sidebar.classList.toggle('open');
    if (overlay) overlay.classList.toggle('open');
  },

  closeMobileSidebar() {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebar-overlay');
    if (sidebar) sidebar.classList.remove('open');
    if (overlay) overlay.classList.remove('open');
  },

  async logout() {
    if (!confirm('Are you sure you want to sign out?')) {
      return;
    }
    try {
      await API.auth.logout();
    } catch { /* ignore */ }
    App.user = null;
    App.showScreen('login');
    showToast('Signed out successfully', 'info');
  }
};

// ─── Boot ──────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => App.init());
