/* ═══════════════════════════════════════════════════════════════
   Admin Screens — Dashboard, Riders, Mechanics, Reports
   ═══════════════════════════════════════════════════════════════ */

const AdminScreens = {

  // ─── Dashboard ─────────────────────────────────────────────
  async renderDashboard() {
    const data = await API.admin.dashboard();

    // Recent activity feed
    const activityHtml = [
      ...data.recentAppointments.map(a => ({
        dot: a.status === 'completed' ? 'var(--green)' : a.status === 'in_progress' ? 'var(--mech-brand)' : 'var(--amber)',
        title: `Appointment #A${String(a.id).padStart(3, '0')} ${a.status}`,
        sub: `${a.service_name} — ${a.motor_brand} ${a.motor_model}`,
        time: timeAgo(a.created_at)
      })),
      ...data.recentRegistrations.slice(0, 2).map(r => ({
        dot: r.role === 'rider' ? 'var(--rider-brand)' : 'var(--admin-brand)',
        title: r.status === 'pending' ? 'Mechanic account pending' : `New ${r.role} registered`,
        sub: r.name,
        time: timeAgo(r.created_at)
      }))
    ].slice(0, 5).map(item => `
      <div class="activity-item">
        <div class="activity-dot" style="background:${item.dot}"></div>
        <div style="flex:1">
          <div style="font-weight:500;color:var(--text-primary)">${item.title}</div>
          <div style="font-size:11px;color:var(--text-muted)">${item.sub}</div>
        </div>
        <span class="activity-time">${item.time}</span>
      </div>
    `).join('');

    // Pending mechanics
    const pendingHtml = data.pendingMechanics.length === 0
      ? '<div style="font-size:13px;color:var(--text-muted);padding:12px 0">No pending approvals</div>'
      : data.pendingMechanics.map(m => `
        <div style="display:flex;align-items:center;gap:12px;padding:12px;background:var(--admin-light);border-radius:12px;border:1px solid #DDD6FE;margin-bottom:10px">
          <div class="avatar" style="background:var(--admin-brand)">${getInitials(m.name)}</div>
          <div style="flex:1">
            <div style="font-size:13px;font-weight:500;color:var(--text-primary)">${m.name}</div>
            <div style="font-size:11px;color:#666">Specialisation: ${m.specialisation} · Registered ${timeAgo(m.created_at)}</div>
          </div>
          <div style="display:flex;gap:6px">
            <button class="btn btn-admin btn-sm" onclick="AdminScreens.approveMechanic(${m.id}, 'approve')">Approve</button>
            <button class="btn btn-danger btn-sm" onclick="AdminScreens.approveMechanic(${m.id}, 'reject')">Reject</button>
          </div>
        </div>
      `).join('');

    return `
      <div class="topbar">
        <div>
          <div class="page-title">Admin dashboard</div>
          <div class="page-sub">System overview</div>
        </div>
        <div class="topbar-right">
          <div class="bell-wrap"><i class="ti ti-bell" style="font-size:17px"></i>${data.stats.pendingApprovals > 0 ? `<div class="badge">${data.stats.pendingApprovals}</div>` : ''}</div>
          <div class="avatar" style="background:var(--admin-brand)">AD</div>
        </div>
      </div>

      <div class="stats-grid">
        <div class="stat-card"><div class="stat-accent" style="background:var(--rider-brand)"></div><div class="stat-label">Total riders</div><div class="stat-val">${data.stats.totalRiders}</div><div class="stat-sub">registered</div></div>
        <div class="stat-card"><div class="stat-accent" style="background:var(--mech-brand)"></div><div class="stat-label">Mechanics</div><div class="stat-val">${data.stats.activeMechanics}</div><div class="stat-sub">active</div></div>
        <div class="stat-card"><div class="stat-accent" style="background:var(--green)"></div><div class="stat-label">Appointments today</div><div class="stat-val">${data.stats.todayAppointments}</div><div class="stat-sub">scheduled</div></div>
        <div class="stat-card"><div class="stat-accent" style="background:var(--admin-brand)"></div><div class="stat-label">Pending approvals</div><div class="stat-val" style="color:var(--admin-brand)">${data.stats.pendingApprovals}</div><div class="stat-sub">mechanic accounts</div></div>
      </div>

      <div class="cards-row">
        <div class="card">
          <div style="font-size:14px;font-weight:600;margin-bottom:12px;color:var(--text-primary)">Recent activity</div>
          ${activityHtml || '<div style="color:var(--text-muted);font-size:13px">No recent activity</div>'}
        </div>
        <div class="card">
          <div style="font-size:14px;font-weight:600;margin-bottom:12px;color:var(--text-primary)">Pending mechanic approvals</div>
          ${pendingHtml}
        </div>
      </div>
    `;
  },

  async approveMechanic(id, action) {
    try {
      await API.admin.approveMechanic(id, action);
      showToast(`Mechanic ${action === 'approve' ? 'approved' : 'rejected'} successfully!`, 'success');
      App.showScreen(App.currentScreen);
    } catch (err) {
      showToast(err.message, 'error');
    }
  },

  // ─── Manage Riders ─────────────────────────────────────────
  async renderRiders() {
    const data = await API.admin.riders();

    const rows = data.riders.map(r => {
      const colors = ['var(--rider-brand)', 'var(--mech-brand)', 'var(--green)', 'var(--amber)', 'var(--admin-brand)'];
      const color = r.status === 'inactive' ? '#ccc' : colors[r.id % colors.length];

      return `
        <div class="table-row" style="grid-template-columns:36px 1fr 130px 60px 60px 120px">
          <div class="avatar avatar-sm" style="background:${color}">${getInitials(r.name)}</div>
          <div>
            <div style="font-weight:500;${r.status === 'inactive' ? 'color:var(--text-muted)' : ''}">${r.name}</div>
            <div style="font-size:11px;color:${r.status === 'inactive' ? '#ccc' : 'var(--text-muted)'}">${r.email}</div>
          </div>
          <span style="font-size:12px;color:${r.status === 'inactive' ? '#bbb' : 'var(--text-secondary)'}">${r.phone || '—'}</span>
          <span style="${r.status === 'inactive' ? 'color:#bbb' : ''}">${r.bikeCount}</span>
          <span class="tag tag-${r.alertCount > 0 ? (r.alertCount > 1 ? 'danger' : 'warn') : 'ok'}" style="font-size:10px">${r.alertCount}</span>
          <div style="display:flex;gap:5px">
            ${r.status === 'active'
              ? `<button class="btn btn-outline-danger btn-sm" onclick="AdminScreens.toggleRiderStatus(${r.id}, 'inactive')">Deactivate</button>`
              : `<button class="btn btn-admin btn-sm" onclick="AdminScreens.toggleRiderStatus(${r.id}, 'active')">Activate</button>`
            }
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="topbar">
        <div>
          <div class="page-title">Manage riders</div>
          <div class="page-sub">${data.riders.length} registered riders</div>
        </div>
      </div>

      <div class="search-bar">
        <input type="text" id="rider-search" placeholder="Search by name, email or phone..." oninput="AdminScreens.searchRiders()">
        <select id="rider-filter" onchange="AdminScreens.searchRiders()">
          <option value="">All riders</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      <div class="card">
        <div class="table-scroll">
          <div class="table-head" style="grid-template-columns:36px 1fr 130px 60px 60px 120px">
            <span></span><span>Rider</span><span>Phone</span><span>Bikes</span><span>Alerts</span><span>Action</span>
          </div>
          <div id="riders-table">${rows}</div>
        </div>
      </div>
    `;
  },

  async searchRiders() {
    const search = document.getElementById('rider-search').value;
    const status = document.getElementById('rider-filter').value;

    try {
      const data = await API.admin.riders(search, status);
      const colors = ['var(--rider-brand)', 'var(--mech-brand)', 'var(--green)', 'var(--amber)', 'var(--admin-brand)'];

      const rows = data.riders.map(r => {
        const color = r.status === 'inactive' ? '#ccc' : colors[r.id % colors.length];
        return `
          <div class="table-row" style="grid-template-columns:36px 1fr 130px 60px 60px 120px">
            <div class="avatar avatar-sm" style="background:${color}">${getInitials(r.name)}</div>
            <div>
              <div style="font-weight:500;${r.status === 'inactive' ? 'color:var(--text-muted)' : ''}">${r.name}</div>
              <div style="font-size:11px;color:${r.status === 'inactive' ? '#ccc' : 'var(--text-muted)'}">${r.email}</div>
            </div>
            <span style="font-size:12px;color:var(--text-secondary)">${r.phone || '—'}</span>
            <span>${r.bikeCount}</span>
            <span class="tag tag-${r.alertCount > 0 ? 'danger' : 'ok'}" style="font-size:10px">${r.alertCount}</span>
            <div style="display:flex;gap:5px">
              ${r.status === 'active'
                ? `<button class="btn btn-outline-danger btn-sm" onclick="AdminScreens.toggleRiderStatus(${r.id}, 'inactive')">Deactivate</button>`
                : `<button class="btn btn-admin btn-sm" onclick="AdminScreens.toggleRiderStatus(${r.id}, 'active')">Activate</button>`
              }
            </div>
          </div>
        `;
      }).join('');

      document.getElementById('riders-table').innerHTML = rows || '<div class="empty-state"><p>No riders found</p></div>';
    } catch (err) {
      showToast(err.message, 'error');
    }
  },

  async toggleRiderStatus(id, status) {
    try {
      await API.admin.updateRiderStatus(id, status);
      showToast(`Rider ${status === 'active' ? 'activated' : 'deactivated'}!`, 'success');
      App.showScreen('admin-riders');
    } catch (err) {
      showToast(err.message, 'error');
    }
  },

  // ─── Manage Mechanics ──────────────────────────────────────
  async renderMechanics() {
    const data = await API.admin.mechanics();

    const active = data.mechanics.filter(m => m.status === 'active');
    const pending = data.mechanics.filter(m => m.status === 'pending');

    const activeRows = active.map(m => {
      const availTag = m.availability === 'available'
        ? '<span class="tag tag-ok" style="font-size:10px"><span class="status-dot" style="background:var(--green)"></span>Available</span>'
        : m.availability === 'busy'
        ? '<span class="tag tag-mech" style="font-size:10px"><span class="status-dot" style="background:var(--mech-brand)"></span>Busy</span>'
        : '<span class="tag tag-gray" style="font-size:10px">Offline</span>';

      return `
        <div class="table-row" style="grid-template-columns:36px 1fr 130px 110px 60px 120px">
          <div class="avatar avatar-sm" style="background:var(--mech-brand)">${getInitials(m.name)}</div>
          <div>
            <div style="font-weight:500">${m.name}</div>
            <div style="font-size:11px;color:var(--text-muted)">${m.email}</div>
          </div>
          <span style="font-size:12px">${m.specialisation}</span>
          ${availTag}
          <span>${m.todayJobs}</span>
          <div style="display:flex;gap:5px">
            <button class="btn btn-outline-danger btn-sm" onclick="AdminScreens.removeMechanic(${m.id})">Remove</button>
          </div>
        </div>
      `;
    }).join('');

    const pendingHtml = pending.length === 0
      ? '<div style="font-size:13px;color:var(--text-muted);padding:12px 0">No pending approvals</div>'
      : pending.map(m => `
        <div style="display:flex;align-items:center;gap:12px;padding:12px;background:var(--admin-light);border-radius:12px;border:1px solid #DDD6FE;margin-bottom:10px">
          <div class="avatar" style="background:var(--admin-brand)">${getInitials(m.name)}</div>
          <div style="flex:1">
            <div style="font-size:13px;font-weight:500;color:var(--text-primary)">${m.name}</div>
            <div style="font-size:11px;color:#666">Specialisation: ${m.specialisation} · Registered ${timeAgo(m.created_at)}</div>
          </div>
          <div style="display:flex;gap:6px">
            <button class="btn btn-admin btn-sm" onclick="AdminScreens.approveMechanic(${m.id}, 'approve')">Approve</button>
            <button class="btn btn-danger btn-sm" onclick="AdminScreens.approveMechanic(${m.id}, 'reject')">Reject</button>
          </div>
        </div>
      `).join('');

    const availableCount = active.filter(m => m.availability === 'available').length;
    const busyCount = active.filter(m => m.availability === 'busy').length;

    return `
      <div class="topbar">
        <div>
          <div class="page-title">Manage mechanics</div>
          <div class="page-sub">${active.length} active mechanics</div>
        </div>
      </div>

      <div class="stats-grid">
        <div class="stat-card"><div class="stat-accent" style="background:var(--mech-brand)"></div><div class="stat-label">Total mechanics</div><div class="stat-val">${active.length}</div></div>
        <div class="stat-card"><div class="stat-accent" style="background:var(--green)"></div><div class="stat-label">Available now</div><div class="stat-val" style="color:var(--green)">${availableCount}</div></div>
        <div class="stat-card"><div class="stat-accent" style="background:var(--amber)"></div><div class="stat-label">Busy</div><div class="stat-val" style="color:var(--amber)">${busyCount}</div></div>
        <div class="stat-card"><div class="stat-accent" style="background:var(--admin-brand)"></div><div class="stat-label">Pending approval</div><div class="stat-val" style="color:var(--admin-brand)">${pending.length}</div></div>
      </div>

      <div class="card" style="margin-bottom:14px">
        <div style="font-size:14px;font-weight:600;margin-bottom:14px;color:var(--text-primary)">Active mechanics</div>
        <div class="table-scroll">
          <div class="table-head" style="grid-template-columns:36px 1fr 130px 110px 60px 120px">
            <span></span><span>Mechanic</span><span>Specialisation</span><span>Status</span><span>Jobs</span><span>Action</span>
          </div>
          ${activeRows || '<div class="empty-state"><p>No active mechanics</p></div>'}
        </div>
      </div>

      <div class="card">
        <div style="font-size:14px;font-weight:600;margin-bottom:14px;color:var(--text-primary)">Pending approval</div>
        ${pendingHtml}
      </div>
    `;
  },

  async removeMechanic(id) {
    if (!confirm('Remove this mechanic? This action cannot be undone.')) return;
    try {
      await API.admin.removeMechanic(id);
      showToast('Mechanic removed', 'success');
      App.showScreen('admin-mechanics');
    } catch (err) {
      showToast(err.message, 'error');
    }
  },

  // ─── Reports ───────────────────────────────────────────────
  async renderReports() {
    const data = await API.admin.reports();

    // Build chart bars
    const maxCount = Math.max(...(data.chartData || []).map(d => d.count), 1);
    const chartBars = (data.chartData || []).map(d => {
      const height = Math.round((d.count / maxCount) * 100);
      const dateObj = new Date(d.date + 'T00:00:00');
      const formattedDate = dateObj.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
      const tooltip = `${d.count} appointments\n\nRiders:\n${d.riders || 'None'}`;
      
      return `
        <div class="chart-col" title="${tooltip}">
          <div class="chart-val" style="color:var(--admin-brand)">${d.count}</div>
          <div class="chart-bar" style="height:${height}%;background:${height > 70 ? 'var(--admin-brand)' : 'var(--admin-light)'};${height <= 70 ? 'border:1.5px solid var(--admin-mid)' : ''}"></div>
          <div class="chart-label">${formattedDate}</div>
        </div>
      `;
    }).join('');

    // Service type distribution
    const maxServiceCount = Math.max(...data.serviceTypeStats.map(s => s.count), 1);
    const serviceColors = ['var(--rider-brand)', 'var(--mech-brand)', 'var(--green)', 'var(--admin-brand)', 'var(--amber)'];
    const serviceHtml = data.serviceTypeStats.map((s, i) => `
      <div style="margin-bottom:12px">
        <div style="display:flex;justify-content:space-between;margin-bottom:5px">
          <span style="font-weight:500">${s.name}</span>
          <span style="color:var(--text-secondary)">${s.count} jobs</span>
        </div>
        <div class="prog-bar" style="height:8px">
          <div class="prog-fill" style="width:${Math.round((s.count / maxServiceCount) * 100)}%;background:${serviceColors[i % serviceColors.length]}"></div>
        </div>
      </div>
    `).join('');

    // Mechanic performance
    const mechRows = data.mechanicPerformance.map(m => {
      const rate = m.total > 0 ? Math.round((m.completed / m.total) * 100) : 0;
      return `
        <div class="table-row" style="grid-template-columns:1fr 80px 80px 100px">
          <div style="display:flex;align-items:center;gap:8px">
            <div class="avatar avatar-sm" style="background:var(--mech-brand)">${getInitials(m.name)}</div>
            ${m.name}
          </div>
          <span style="font-weight:500">${m.completed}</span>
          <span class="tag tag-${rate >= 90 ? 'ok' : rate >= 70 ? 'warn' : 'danger'}" style="font-size:10px">${rate}%</span>
          <span style="font-size:12px;color:var(--text-secondary)">${m.most_common || 'N/A'}</span>
        </div>
      `;
    }).join('');

    return `
      <div class="topbar">
        <div>
          <div class="page-title">Reports</div>
          <div class="page-sub">System-wide activity overview</div>
        </div>
        <select id="report-period" onchange="AdminScreens.refreshReports()" style="font-size:12px;padding:8px 14px;border-radius:var(--radius-sm);border:1px solid #E5E5E5;background:var(--surface)">
          <option value="">Last 30 days</option>
          <option value="7days">Last 7 days</option>
          <option value="3months">Last 3 months</option>
        </select>
      </div>

      <div class="stats-grid">
        <div class="stat-card"><div class="stat-accent" style="background:var(--admin-brand)"></div><div class="stat-label">Total appointments</div><div class="stat-val">${data.stats.totalAppointments}</div><div class="stat-sub">this period</div></div>
        <div class="stat-card"><div class="stat-accent" style="background:var(--green)"></div><div class="stat-label">Completed</div><div class="stat-val" style="color:var(--green)">${data.stats.completedAppointments}</div><div class="stat-sub">${data.stats.completionRate}%</div></div>
        <div class="stat-card"><div class="stat-accent" style="background:var(--red)"></div><div class="stat-label">Alerts sent</div><div class="stat-val">${data.stats.alertsSent}</div><div class="stat-sub">this month</div></div>
        <div class="stat-card"><div class="stat-accent" style="background:var(--amber)"></div><div class="stat-label">New registrations</div><div class="stat-val">${data.stats.newRegistrations}</div><div class="stat-sub">riders this month</div></div>
      </div>

      <div class="cards-row">
        <div class="card">
          <div id="chart-title" style="font-size:14px;font-weight:600;margin-bottom:16px;color:var(--text-primary)">${data.chartLabel || 'Appointments'}</div>
          <div class="chart-bar-wrap" id="chart-container">
            ${chartBars || '<div class="empty-state"><p>No data available</p></div>'}
          </div>
        </div>
        <div class="card">
          <div style="font-size:14px;font-weight:600;margin-bottom:16px;color:var(--text-primary)">Most common service types</div>
          <div style="font-size:13px">${serviceHtml || '<div style="color:var(--text-muted)">No data</div>'}</div>
        </div>
      </div>

      <div class="card">
        <div style="font-size:14px;font-weight:600;margin-bottom:14px;color:var(--text-primary)">Mechanic performance this month</div>
        <div class="table-scroll">
          <div class="table-head" style="grid-template-columns:1fr 80px 80px 100px">
            <span>Mechanic</span><span>Jobs done</span><span>Completed</span><span>Most common</span>
          </div>
          ${mechRows || '<div class="empty-state"><p>No data</p></div>'}
        </div>
      </div>
    `;
  },

  async refreshReports() {
    const period = document.getElementById('report-period').value;
    try {
      const data = await API.admin.reports(period);
      
      const maxCount = Math.max(...(data.chartData || []).map(d => d.count), 1);
      const chartBars = (data.chartData || []).map(d => {
        const height = Math.round((d.count / maxCount) * 100);
        const dateObj = new Date(d.date + 'T00:00:00');
        const formattedDate = dateObj.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
        const tooltip = `${d.count} appointments\n\nRiders:\n${d.riders || 'None'}`;
        
        return `
          <div class="chart-col" title="${tooltip}">
            <div class="chart-val" style="color:var(--admin-brand)">${d.count}</div>
            <div class="chart-bar" style="height:${height}%;background:${height > 70 ? 'var(--admin-brand)' : 'var(--admin-light)'};${height <= 70 ? 'border:1.5px solid var(--admin-mid)' : ''}"></div>
            <div class="chart-label">${formattedDate}</div>
          </div>
        `;
      }).join('');
      
      document.getElementById('chart-container').innerHTML = chartBars || '<div class="empty-state"><p>No data available</p></div>';
      document.getElementById('chart-title').innerText = data.chartLabel || 'Appointments';
    } catch (err) {
      showToast(err.message, 'error');
    }
  }
};
