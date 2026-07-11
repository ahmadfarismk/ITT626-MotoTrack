/* ═══════════════════════════════════════════════════════════════
   Mechanic Screens — Dashboard, Appointments, Service Log, History
   ═══════════════════════════════════════════════════════════════ */

const MechanicScreens = {

  // ─── Dashboard ─────────────────────────────────────────────
  async renderDashboard() {
    const data = await API.mechanic.dashboard();
    const user = App.user;

    const jobsHtml = data.todaysJobs.length === 0
      ? '<div class="empty-state" style="padding:20px"><p>No jobs scheduled for today</p></div>'
      : data.todaysJobs.map(j => {
        const statusMap = {
          completed: { tag: 'tag-ok', label: 'Completed', bg: 'var(--green-light)' },
          in_progress: { tag: 'tag-mech', label: 'In progress', bg: 'var(--mech-light)' },
          confirmed: { tag: 'tag-warn', label: 'Upcoming', bg: 'var(--amber-light)' },
          pending: { tag: 'tag-warn', label: 'Pending', bg: 'var(--amber-light)' }
        };
        const s = statusMap[j.status] || statusMap.pending;
        const isActive = j.status === 'in_progress';

        let actions = '';
        if (j.status === 'in_progress') {
          actions = `<button class="btn btn-mech btn-sm" onclick="MechanicScreens.openServiceLog(${j.id}, ${j.motorcycle_id}, ${j.service_type_id}, ${j.current_mileage})">Mark complete</button>`;
        } else if (j.status === 'confirmed' || j.status === 'pending') {
          actions = `<button class="btn btn-outline btn-sm" onclick="MechanicScreens.startJob(${j.id})">Start</button>`;
        } else {
          actions = `<button class="btn btn-outline btn-sm" onclick="App.showScreen('mech-history')">View log</button>`;
        }

        return `
          <div class="appt-item${isActive ? ' highlight-mech' : ''}">
            <div class="appt-date-box" style="background:${s.bg}">
              <div class="appt-day" style="color:${isActive ? 'var(--mech-brand)' : j.status === 'completed' ? 'var(--green)' : 'var(--amber)'}">
                ${j.appointment_time.split(':')[0]}
              </div>
              <div class="appt-mon" style="color:${isActive ? 'var(--mech-brand)' : j.status === 'completed' ? 'var(--green)' : 'var(--amber)'}">
                ${j.appointment_time.includes('PM') ? 'PM' : 'AM'}
              </div>
            </div>
            <div style="flex:1">
              <div style="font-size:13px;font-weight:500;color:var(--text-primary)">${j.service_name} — ${j.motor_brand} ${j.motor_model}</div>
              <div style="font-size:11px;color:var(--text-secondary);margin-top:2px">${j.appointment_time} · ${j.rider_name} · ${j.current_mileage.toLocaleString()} km</div>
            </div>
            <div style="display:flex;gap:8px;align-items:center">
              <span class="tag ${s.tag}">${s.label}</span>
              ${actions}
            </div>
          </div>
        `;
      }).join('');

    const availTag = data.availability === 'available'
      ? '<span class="tag tag-ok" style="font-size:12px;padding:6px 14px"><span class="status-dot" style="background:var(--green)"></span>Available</span>'
      : data.availability === 'busy'
      ? '<span class="tag tag-mech" style="font-size:12px;padding:6px 14px"><span class="status-dot" style="background:var(--mech-brand)"></span>Busy</span>'
      : '<span class="tag tag-gray" style="font-size:12px;padding:6px 14px">Offline</span>';

    return `
      <div class="topbar">
        <div>
          <div class="page-title">Mechanic dashboard</div>
          <div class="page-sub">${user.name} · ${user.specialisation || 'General'}</div>
        </div>
        <div class="topbar-right">
          ${availTag}
          <div class="avatar" style="background:var(--mech-brand)">${getInitials(user.name)}</div>
        </div>
      </div>

      <div class="stats-grid">
        <div class="stat-card"><div class="stat-accent" style="background:var(--mech-brand)"></div><div class="stat-label">Today's jobs</div><div class="stat-val">${data.todayStats.total}</div></div>
        <div class="stat-card"><div class="stat-accent" style="background:var(--amber)"></div><div class="stat-label">In progress</div><div class="stat-val" style="color:var(--amber)">${data.todayStats.inProgress}</div></div>
        <div class="stat-card"><div class="stat-accent" style="background:var(--green)"></div><div class="stat-label">Completed</div><div class="stat-val" style="color:var(--green)">${data.todayStats.completed}</div></div>
        <div class="stat-card"><div class="stat-accent" style="background:var(--mech-mid)"></div><div class="stat-label">This month</div><div class="stat-val">${data.monthCompleted}</div></div>
      </div>

      <div class="section-title">Today's appointments</div>
      <div class="card">${jobsHtml}</div>
    `;
  },

  async startJob(appointmentId) {
    try {
      await API.mechanic.updateStatus(appointmentId, 'in_progress');
      showToast('Job started!', 'success');
      App.showScreen('mech-dashboard');
    } catch (err) {
      showToast(err.message, 'error');
    }
  },

  // ─── My Appointments ───────────────────────────────────────
  async renderAppointments() {
    const data = await API.mechanic.appointments();

    // Group by date
    const grouped = {};
    data.appointments.forEach(a => {
      const key = a.appointment_date;
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(a);
    });

    let content = '';
    Object.entries(grouped).forEach(([date, appts]) => {
      const isToday = date === new Date().toISOString().split('T')[0];
      const label = isToday ? 'Today — ' + formatDate(date) : formatDate(date);

      content += `
        <div class="card" style="margin-bottom:14px">
          <div style="font-size:12px;font-weight:600;color:${isToday ? 'var(--mech-brand)' : 'var(--text-secondary)'};margin-bottom:10px;text-transform:uppercase;letter-spacing:.05em">${label}</div>
          ${appts.map(a => {
            const statusMap = {
              completed: { tag: 'tag-ok', label: 'Completed' },
              in_progress: { tag: 'tag-mech', label: 'In progress' },
              confirmed: { tag: 'tag-warn', label: 'Upcoming' },
              pending: { tag: 'tag-warn', label: 'Pending' },
              cancelled: { tag: 'tag-gray', label: 'Cancelled' }
            };
            const s = statusMap[a.status] || statusMap.pending;
            const isActive = a.status === 'in_progress';

            let actions = '';
            if (a.status === 'in_progress') {
              actions = `<button class="btn btn-mech btn-sm" onclick="MechanicScreens.openServiceLog(${a.id}, ${a.motorcycle_id}, '${a.service_type_ids || a.service_type_id || ''}', ${a.current_mileage})">Submit log ↗</button>`;
            } else if (['confirmed','pending'].includes(a.status)) {
              actions = `<button class="btn btn-outline btn-sm" onclick="MechanicScreens.startJob(${a.id}).then(()=>App.showScreen('mech-appointments'))">Start</button>`;
            } else if (a.status === 'completed') {
              actions = `<button class="btn btn-outline btn-sm" onclick="App.showScreen('mech-history')">View log</button>`;
            }

            return `
              <div class="appt-item${isActive ? ' highlight-mech' : ''}">
                <div class="appt-date-box" style="background:${isActive ? 'var(--mech-light)' : a.status === 'completed' ? 'var(--green-light)' : 'var(--amber-light)'}">
                  <div class="appt-day" style="color:${isActive ? 'var(--mech-brand)' : a.status === 'completed' ? 'var(--green)' : 'var(--amber)'}">
                    ${a.appointment_time.split(':')[0]}
                  </div>
                  <div class="appt-mon" style="color:${isActive ? 'var(--mech-brand)' : a.status === 'completed' ? 'var(--green)' : 'var(--amber)'}">
                    ${a.appointment_time.includes('PM') ? 'PM' : 'AM'}
                  </div>
                </div>
                <div style="flex:1">
                  <div style="font-size:13px;font-weight:500;color:var(--text-primary)">${a.service_name} — ${a.motor_brand} ${a.motor_model} (${a.plate_number})</div>
                  <div style="font-size:11px;color:var(--text-secondary);margin-top:2px">Rider: ${a.rider_name} · ${a.rider_phone} · ${a.current_mileage.toLocaleString()} km</div>
                </div>
                <div style="display:flex;gap:8px;align-items:center">
                  <span class="tag ${s.tag}">${s.label}</span>
                  ${actions}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    });

    return `
      <div class="topbar">
        <div>
          <div class="page-title">My appointments</div>
          <div class="page-sub">All scheduled and upcoming jobs</div>
        </div>
      </div>
      ${content || '<div class="card"><div class="empty-state"><i class="ti ti-calendar-event"></i><p>No appointments found</p></div></div>'}
    `;
  },

  // ─── Service Log ───────────────────────────────────────────
  openServiceLog(appointmentId, motorcycleId, serviceTypeIds, currentMileage) {
    App.tempData = { appointmentId, motorcycleId, serviceTypeIds, currentMileage };
    App.showScreen('mech-log');
  },

  async renderServiceLog() {
    const td = App.tempData || {};
    const today = new Date().toISOString().split('T')[0];

    // Fetch motorcycle details
    let motoHtml = '';
    let mechCheckboxes = '';
    
    if (td.motorcycleId) {
      try {
        const m = await API.mechanic.getMotorcycleDetails(td.motorcycleId);
        const statusTag = m.overallStatus === 'overdue'
          ? '<span class="tag tag-danger">Overdue</span>'
          : m.overallStatus === 'due_soon'
          ? '<span class="tag tag-warn">Due soon</span>'
          : '<span class="tag tag-ok">Good</span>';

        let servicesHtml = m.services.map(s => {
          const color = s.status === 'overdue' ? 'var(--red)' : s.status === 'due_soon' ? 'var(--amber)' : 'var(--green)';
          const label = s.kmLeft <= 0 ? `${Math.abs(s.kmLeft)} km overdue` : `${s.kmLeft.toLocaleString()} km left`;
          const labelStyle = s.status !== 'ok' ? `color:${color};font-weight:500` : '';
          return `
            <div class="prog-label"><span>${s.name}</span><span style="${labelStyle}">${label}</span></div>
            <div class="prog-bar"><div class="prog-fill" style="width:${s.progress}%;background:${color}"></div></div>
          `;
        }).join('');

        motoHtml = `
          <div class="card" style="margin-bottom:14px">
            <div style="font-size:14px;font-weight:600;margin-bottom:14px;color:var(--text-primary)">Motorcycle details</div>
            <div style="display:flex;justify-content:space-between;align-items:flex-start">
              <div>
                <div style="font-size:14px;font-weight:600;color:var(--text-primary)">${m.brand} ${m.model}</div>
                <div style="font-size:11px;color:var(--text-secondary);margin-bottom:4px">${m.plate_number} · ${m.year} · ${m.type}</div>
                <div style="font-size:11px;color:var(--text-secondary);margin-bottom:14px">Rider: ${m.rider_name} · ${m.rider_phone}</div>
              </div>
              ${statusTag}
            </div>
            
            <div style="display:flex;gap:12px;margin-bottom:16px">
              <div style="flex:1;background:var(--mech-light);padding:10px 12px;border-radius:8px">
                <div style="font-size:10px;font-weight:700;color:var(--mech-brand);text-transform:uppercase;letter-spacing:0.05em;margin-bottom:2px">Current Mileage</div>
                <div style="font-size:16px;font-weight:600;color:var(--text-primary)">${m.current_mileage.toLocaleString()} km</div>
              </div>
            </div>

            <div style="font-size:12px;font-weight:600;margin-bottom:10px;color:var(--text-primary)">Service Intervals</div>
            ${servicesHtml}
          </div>
        `;

        const bookedIds = td.serviceTypeIds ? String(td.serviceTypeIds).split(',').map(id => id.trim()) : [];
        mechCheckboxes = m.services.map(s => {
          const isChecked = bookedIds.includes(String(s.id));
          return `
            <label class="service-checkbox ${isChecked ? 'checked' : ''}" data-id="${s.id}" onclick="MechanicScreens.toggleService(this)">
              <input type="checkbox" name="services" value="${s.id}" style="display:none" ${isChecked ? 'checked' : ''}>
              <div class="service-check-box">
                <div class="service-check-icon"><i class="ti ti-check"></i></div>
                <div style="flex:1">
                  <div style="font-size:13px;font-weight:500;color:var(--text-primary)">${s.name}</div>
                </div>
              </div>
            </label>
          `;
        }).join('');

      } catch (err) {
        console.error("Failed to fetch motorcycle details", err);
      }
    }

    return `
      <div class="topbar">
        <div>
          <div class="page-title">Submit service log</div>
          <div class="page-sub">Record the completed service details</div>
        </div>
      </div>

      <div class="cards-row">
        <div class="card">
          <div style="font-size:14px;font-weight:600;margin-bottom:16px;color:var(--text-primary)">Service details</div>

          <div class="field"><label>Service types performed <span style="font-weight:400;color:var(--text-muted)">(select all that apply)</span></label>
            <div class="service-checkboxes" id="mech-service-checkboxes">
              ${mechCheckboxes}
            </div>
          </div>

          <div class="field"><label>Mileage at service</label>
            <input type="number" id="log-mileage" value="${td.currentMileage || 0}" style="border-color:#BAE6FD">
          </div>

          <div class="field"><label>Service date</label>
            <input type="date" id="log-date" value="${today}" style="border-color:#BAE6FD">
          </div>

          <div class="field"><label>Parts inspected</label>
            <input type="text" id="log-parts" placeholder="e.g. Chain, Sprocket, Oil filter" style="border-color:#BAE6FD">
          </div>
        </div>

        <div>
          ${motoHtml}
          <div class="card">
            <div style="font-size:14px;font-weight:600;margin-bottom:16px;color:var(--text-primary)">Mechanic notes</div>

          <div class="field"><label>Service notes</label>
            <textarea id="log-notes" style="border-color:#BAE6FD;min-height:90px" placeholder="e.g. Chain cleaned and lubricated. Sprocket in good condition."></textarea>
          </div>

          <div class="field"><label>Recommended next action</label>
            <input type="text" id="log-recommendation" style="border-color:#BAE6FD" placeholder="e.g. Re-lubricate chain at 5,200 km">
          </div>

          <div class="field"><label>Overall condition</label>
            <div class="condition-grid" id="condition-grid">
              <div class="condition-option selected-good" data-condition="good" onclick="MechanicScreens.selectCondition(this, 'good')">
                <div class="condition-emoji">✅</div>
                <div class="condition-label" style="color:var(--green)">Good</div>
              </div>
              <div class="condition-option" data-condition="monitor" onclick="MechanicScreens.selectCondition(this, 'monitor')">
                <div class="condition-emoji">⚠️</div>
                <div class="condition-label" style="color:var(--text-secondary)">Monitor</div>
              </div>
              <div class="condition-option" data-condition="urgent" onclick="MechanicScreens.selectCondition(this, 'urgent')">
                <div class="condition-emoji">🔴</div>
                <div class="condition-label" style="color:var(--text-secondary)">Urgent</div>
              </div>
            </div>
          </div>

          <button class="btn btn-mech btn-block btn-lg" style="margin-top:8px" onclick="MechanicScreens.submitServiceLog()">
            Submit service log & mark complete
          </button>
        </div>
      </div>
    `;
  },

  selectedCondition: 'good',

  toggleService(label) {
    const checkbox = label.querySelector('input[type="checkbox"]');
    checkbox.checked = !checkbox.checked;
    label.classList.toggle('checked', checkbox.checked);
  },

  selectCondition(el, condition) {
    MechanicScreens.selectedCondition = condition;
    document.querySelectorAll('.condition-option').forEach(c => {
      c.className = 'condition-option';
    });
    el.classList.add(`selected-${condition}`);
  },

  async submitServiceLog() {
    const td = App.tempData || {};

    const checked = document.querySelectorAll('#mech-service-checkboxes input[type="checkbox"]:checked');
    const service_type_ids = Array.from(checked).map(cb => cb.value);

    if (service_type_ids.length === 0) {
      showToast('Please select at least one service type performed.', 'error');
      return;
    }

    try {
      await API.mechanic.submitLog({
        appointment_id: td.appointmentId || null,
        motorcycle_id: td.motorcycleId,
        service_type_ids: service_type_ids,
        service_date: document.getElementById('log-date').value,
        mileage_at_service: document.getElementById('log-mileage').value,
        notes: document.getElementById('log-notes').value,
        parts_inspected: document.getElementById('log-parts').value,
        condition: MechanicScreens.selectedCondition,
        recommendation: document.getElementById('log-recommendation').value
      });

      showToast('Service log submitted successfully!', 'success');
      App.tempData = null;
      App.showScreen('mech-dashboard');
    } catch (err) {
      showToast(err.message, 'error');
    }
  },

  // ─── Job History ───────────────────────────────────────────
  async renderHistory() {
    const data = await API.mechanic.history();

    const rows = data.logs.map(l => `
      <div class="table-row" style="grid-template-columns:90px 1.5fr 1fr 80px 2fr 80px; gap:12px; padding:12px 0;">
        <span style="color:var(--text-secondary);font-size:12px">${formatDate(l.service_date)}</span>
        <div>
          <div style="font-weight:500; font-size:13px">${l.service_name}</div>
          <div style="font-size:11px;color:var(--text-muted); margin-top:2px">${l.motor_brand} ${l.motor_model}</div>
        </div>
        <span style="font-size:12px">${l.rider_name}</span>
        <span style="font-size:12px">${l.mileage_at_service.toLocaleString()} km</span>
        <div style="font-size:11px; color:var(--text-secondary); display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden;" title="${l.notes || 'No notes provided'}">
          ${l.notes || '<span style="color:var(--text-muted);font-style:italic">No notes</span>'}
        </div>
        <span class="tag tag-${l.condition === 'good' ? 'ok' : l.condition === 'monitor' ? 'warn' : 'danger'}" style="font-size:10px">${l.condition === 'good' ? 'Good' : l.condition === 'monitor' ? 'Monitor' : 'Replaced'}</span>
      </div>
    `).join('');

    return `
      <div class="topbar">
        <div>
          <div class="page-title">Job history</div>
          <div class="page-sub">All completed services by ${App.user.name}</div>
        </div>
      </div>

      <div class="stats-grid">
        <div class="stat-card"><div class="stat-accent" style="background:var(--mech-brand)"></div><div class="stat-label">Total jobs done</div><div class="stat-val">${data.stats.totalJobs}</div></div>
        <div class="stat-card"><div class="stat-accent" style="background:var(--green)"></div><div class="stat-label">This month</div><div class="stat-val">${data.stats.thisMonth}</div></div>
        <div class="stat-card"><div class="stat-accent" style="background:var(--amber)"></div><div class="stat-label">Most common</div><div class="stat-val" style="font-size:14px;margin-top:4px">${data.stats.mostCommon}</div></div>
        <div class="stat-card"><div class="stat-accent" style="background:var(--mech-mid)"></div><div class="stat-label">Avg. per day</div><div class="stat-val">${data.stats.avgPerDay}</div></div>
      </div>

      <div class="card">
        <div style="font-size:14px;font-weight:600;margin-bottom:14px;color:var(--text-primary)">Completed jobs</div>
        <div class="table-scroll">
          <div class="table-head" style="grid-template-columns:90px 1.5fr 1fr 80px 2fr 80px; gap:12px;">
            <span>Date</span><span>Motorcycle & service</span><span>Rider</span><span>Mileage</span><span>Mechanic Notes</span><span>Condition</span>
          </div>
          ${rows || '<div class="empty-state"><p>No completed jobs yet</p></div>'}
        </div>
      </div>
    `;
  }
};
