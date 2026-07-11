/* ═══════════════════════════════════════════════════════════════
   Rider Screens — Dashboard, Motorcycles, Appointments, History
   ═══════════════════════════════════════════════════════════════ */

const RiderScreens = {

  // ─── Dashboard ─────────────────────────────────────────────
  async renderDashboard() {
    const data = await API.rider.dashboard();
    const user = App.user;
    const greeting = new Date().getHours() < 12 ? 'Good morning' : new Date().getHours() < 18 ? 'Good afternoon' : 'Good evening';

    let motoCards = '';
    data.motorcycles.forEach(m => {
      const statusTag = m.overallStatus === 'overdue'
        ? '<span class="tag tag-danger">Overdue</span>'
        : m.overallStatus === 'due_soon'
        ? '<span class="tag tag-warn">Due soon</span>'
        : '<span class="tag tag-ok">Good</span>';

      const topServices = m.services.slice(0, 2);
      let servicesHtml = topServices.map(s => {
        const color = s.status === 'overdue' ? 'var(--red)' : s.status === 'due_soon' ? 'var(--amber)' : 'var(--green)';
        const label = s.kmLeft <= 0 ? `${Math.abs(s.kmLeft)} km overdue` : `${s.kmLeft.toLocaleString()} km left`;
        const labelStyle = s.status !== 'ok' ? `color:${color};font-weight:500` : '';
        return `
          <div class="prog-label"><span>${s.name}</span><span style="${labelStyle}">${label}</span></div>
          <div class="prog-bar"><div class="prog-fill" style="width:${s.progress}%;background:${color}"></div></div>
        `;
      }).join('');

      motoCards += `
        <div class="card" style="margin-bottom:14px">
          <div style="display:flex;align-items:flex-start;gap:12px">
            <div class="moto-icon" style="background:var(--rider-light);color:var(--rider-brand)"><i class="ti ti-motorbike"></i></div>
            <div style="flex:1">
              <div style="display:flex;justify-content:space-between;align-items:flex-start">
                <div>
                  <div style="font-size:14px;font-weight:600;color:var(--text-primary)">${m.brand} ${m.model}</div>
                  <div style="font-size:11px;color:var(--text-secondary);margin-bottom:10px">${m.plate_number} · ${m.year} · ${m.type}</div>
                </div>
                ${statusTag}
              </div>
              ${servicesHtml}
              ${m.overallStatus === 'overdue' ? `<button class="btn btn-rider btn-sm" style="margin-top:10px" onclick="RiderScreens.bookFor(${m.id})">Book service now</button>` : ''}
            </div>
          </div>
        </div>
      `;
    });

    // Notifications
    let alertsHtml = data.alerts.length === 0
      ? '<div class="empty-state" style="padding:20px"><p>No alerts — all good! 🎉</p></div>'
      : data.alerts.map(a => {
        const icon = a.alert_type === 'overdue'
          ? '<div style="width:30px;height:30px;border-radius:8px;background:var(--red-light);color:var(--red);display:flex;align-items:center;justify-content:center;flex-shrink:0"><i class="ti ti-alert-triangle" style="font-size:15px"></i></div>'
          : '<div style="width:30px;height:30px;border-radius:8px;background:var(--amber-light);color:var(--amber);display:flex;align-items:center;justify-content:center;flex-shrink:0"><i class="ti ti-clock" style="font-size:15px"></i></div>';
        return `
          <div style="display:flex;align-items:flex-start;gap:10px;padding:11px 0;border-bottom:1px solid var(--border-light)">
            ${icon}
            <div style="flex:1">
              <div style="font-size:13px;font-weight:500;color:var(--text-primary)">${a.alert_message.split('—')[0].trim()}</div>
              <div style="font-size:11px;color:var(--text-secondary);margin-top:2px">${a.alert_message.split('—').slice(1).join('—').trim() || a.motor_brand + ' ' + a.motor_model}</div>
            </div>
          </div>
        `;
      }).join('');

    // Upcoming appointments
    let apptHtml = data.upcomingAppointments.length === 0
      ? '<div class="empty-state" style="padding:20px"><p>No upcoming appointments</p></div>'
      : data.upcomingAppointments.map(a => {
        const d = new Date(a.appointment_date + 'T00:00:00');
        const months = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
        return `
          <div class="appt-item">
            <div class="appt-date-box" style="background:var(--rider-light)">
              <div class="appt-day" style="color:var(--rider-brand)">${d.getDate()}</div>
              <div class="appt-mon" style="color:var(--rider-brand)">${months[d.getMonth()]}</div>
            </div>
            <div style="flex:1">
              <div style="font-size:13px;font-weight:500;color:var(--text-primary)">${a.service_name} — ${a.motor_brand} ${a.motor_model}</div>
              <div style="font-size:11px;color:var(--text-secondary);margin-top:2px">${a.appointment_time}${a.mechanic_name ? ' · Mech. ' + a.mechanic_name : ''}</div>
            </div>
            <span class="tag tag-${a.status === 'confirmed' ? 'ok' : 'warn'}">${a.status === 'confirmed' ? 'Confirmed' : 'Pending'}</span>
          </div>
        `;
      }).join('');

    // ─── Mileage overview — real data from the rider's motorcycles ──
    const bikes = data.motorcycles || [];
    const totalMileage = bikes.reduce((sum, m) => sum + (m.current_mileage || 0), 0);

    let mileageChartHtml;
    if (bikes.length === 0) {
      // New rider with no motorcycles yet
      mileageChartHtml = `
        <div class="section-title">Mileage overview</div>
        <div class="card" style="margin-bottom:14px">
          <div class="empty-state">
            <i class="ti ti-gauge"></i>
            <p style="margin-bottom:14px">No mileage to show yet. Add a motorcycle and update its mileage to see your overview here.</p>
            <button class="btn btn-rider btn-sm" onclick="App.showScreen('motorcycles')"><i class="ti ti-plus" style="font-size:13px"></i> Add motorcycle</button>
          </div>
        </div>
      `;
    } else {
      const maxMileage = Math.max(...bikes.map(m => m.current_mileage || 0), 1);
      const chartBars = bikes.map(m => {
        const val = m.current_mileage || 0;
        const height = Math.max(4, Math.round((val / maxMileage) * 100)); // min sliver so 0 km is still visible
        return `
          <div class="chart-col" title="${m.brand} ${m.model}: ${val.toLocaleString()} km">
            <div class="chart-val" style="color:var(--rider-brand)">${val.toLocaleString()}</div>
            <div class="chart-bar" style="height:${height}%;background:${height > 70 ? 'var(--rider-brand)' : 'var(--rider-light)'};${height <= 70 ? 'border:1.5px solid var(--rider-mid)' : ''}"></div>
            <div class="chart-label">${m.plate_number}</div>
          </div>
        `;
      }).join('');

      mileageChartHtml = `
        <div class="section-title">Mileage overview</div>
        <div class="card" style="margin-bottom:14px">
          <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:16px">
            <div>
              <div style="font-size:14px;font-weight:600;color:var(--text-primary)">Current mileage by motorcycle</div>
              <div style="font-size:11px;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.05em;margin-top:2px">KM ON ODOMETER</div>
            </div>
            <div style="font-size:12px;font-weight:600;color:var(--rider-brand);display:flex;align-items:center;gap:4px">
              <span style="color:var(--text-secondary);font-weight:500;margin-right:2px">Total</span> ${totalMileage.toLocaleString()} km
            </div>
          </div>
          <div class="chart-bar-wrap" style="height:130px;padding-top:10px;border-bottom:none">
            ${chartBars}
          </div>
        </div>
      `;
    }

    return `
      <div class="topbar">
        <div>
          <div class="page-title">${greeting}, ${user.name.split(' ')[0]} 👋</div>
          <div class="page-sub">${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div>
        </div>
        <div class="topbar-right">
          <div class="bell-wrap" onclick="App.showScreen('notifications')">
            <i class="ti ti-bell" style="font-size:17px"></i>
            ${data.alertCount > 0 ? `<div class="badge">${data.alertCount}</div>` : ''}
          </div>
          <div class="avatar" style="background:var(--rider-brand)">${getInitials(user.name)}</div>
        </div>
      </div>

      <div class="stats-grid">
        <div class="stat-card"><div class="stat-accent" style="background:var(--rider-brand)"></div><div class="stat-label">Motorcycles</div><div class="stat-val">${data.motorcycleCount}</div><div class="stat-sub">registered</div></div>
        <div class="stat-card"><div class="stat-accent" style="background:var(--red)"></div><div class="stat-label">Next service</div><div class="stat-val" style="color:${data.motorcycles.some(m => m.overallStatus === 'overdue') ? 'var(--red)' : 'var(--green)'}; font-size:18px">${data.motorcycles.some(m => m.overallStatus === 'overdue') ? 'Overdue' : 'On track'}</div><div class="stat-sub">${data.motorcycles[0] ? data.motorcycles[0].brand + ' ' + data.motorcycles[0].model : '—'}</div></div>
        <div class="stat-card"><div class="stat-accent" style="background:var(--rider-mid)"></div><div class="stat-label">Appointments</div><div class="stat-val">${data.upcomingAppointments.length}</div><div class="stat-sub">upcoming</div></div>
        <div class="stat-card"><div class="stat-accent" style="background:var(--amber)"></div><div class="stat-label">Active alerts</div><div class="stat-val" style="color:${data.alertCount > 0 ? 'var(--amber)' : 'var(--text-primary)'}">${data.alertCount}</div><div class="stat-sub">unread</div></div>
      </div>

      <div class="cards-row">
        <div>
          <div class="section-title">My motorcycles</div>
          ${motoCards || '<div class="card"><div class="empty-state"><i class="ti ti-motorbike"></i><p>No motorcycles yet</p></div></div>'}
        </div>
        <div>
          ${mileageChartHtml}
          
          <div class="section-title">Notifications</div>
          <div class="card" style="margin-bottom:14px;max-height:220px;overflow-y:auto;padding-right:12px">
            ${alertsHtml}
          </div>
          
          <div class="section-title">Upcoming appointments</div>
          <div class="card">
            <div style="max-height:220px;overflow-y:auto;padding-right:12px;margin-bottom:12px">
              ${apptHtml}
            </div>
            <button class="btn btn-rider btn-block" onclick="App.showScreen('appointments')">Book new appointment</button>
          </div>
        </div>
      </div>
    `;
  },

  // ─── My Motorcycles ────────────────────────────────────────
  async renderMotorcycles() {
    const data = await API.rider.motorcycles();

    let cards = data.motorcycles.map(m => {
      const statusTag = m.overallStatus === 'overdue'
        ? '<span class="tag tag-danger">Overdue</span>'
        : m.overallStatus === 'due_soon'
        ? '<span class="tag tag-warn">Due soon</span>'
        : '<span class="tag tag-ok" title="Please ensure your current mileage is up to date!">Serviced / Up to date</span>';

      const brandColor = m.overallStatus === 'overdue' ? 'var(--rider-brand)' : 'var(--mech-brand)';

      const servicesHtml = m.services.map(s => {
        const color = s.status === 'overdue' ? 'var(--red)' : s.status === 'due_soon' ? 'var(--amber)' : 'var(--green)';
        const label = s.kmLeft <= 0 ? `${Math.abs(s.kmLeft)} km overdue` : `${s.kmLeft.toLocaleString()} km left`;
        const labelStyle = s.status !== 'ok' ? `color:${color};font-weight:500` : '';
        return `
          <div class="prog-label"><span>${s.name}</span><span style="${labelStyle}">${label}</span></div>
          <div class="prog-bar"><div class="prog-fill" style="width:${s.progress}%;background:${color}"></div></div>
        `;
      }).join('');

      // Find last service mileage
      const lastLog = m.services.reduce((max, s) => s.lastMileage > max ? s.lastMileage : max, 0);

      return `
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:14px">
            <div class="moto-icon" style="background:var(--rider-light);color:var(--rider-brand)"><i class="ti ti-motorbike"></i></div>
            ${statusTag}
          </div>
          <div style="font-size:16px;font-weight:600;color:var(--text-primary)">${m.brand} ${m.model}</div>
          <div style="font-size:12px;color:var(--text-secondary);margin-bottom:14px">${m.plate_number} · ${m.year} · ${m.type}</div>

          <div class="mileage-grid">
            <div class="mileage-box" style="background:var(--rider-light)">
              <div class="mileage-label" style="color:var(--rider-brand)">CURRENT MILEAGE</div>
              <div class="mileage-val">${m.current_mileage.toLocaleString()} km</div>
            </div>
            <div class="mileage-box" style="background:var(--bg)">
              <div class="mileage-label" style="color:var(--text-secondary)">LAST SERVICE</div>
              <div class="mileage-val">${lastLog.toLocaleString()} km</div>
            </div>
          </div>

          ${servicesHtml}

          <div style="display:flex;gap:8px;margin-top:14px">
            <button class="btn btn-outline btn-sm" style="flex:1" onclick="RiderScreens.showUpdateMileage(${m.id}, ${m.current_mileage})"><i class="ti ti-pencil" style="font-size:12px"></i> Update mileage</button>
            <button class="btn btn-rider btn-sm" style="flex:1" onclick="RiderScreens.bookFor(${m.id})">Book service</button>
          </div>
          ${m.overallStatus === 'ok' ? '<div style="font-size:11px;color:var(--green);text-align:center;margin-top:10px;"><i class="ti ti-check"></i> Motor is in good condition! Remember to keep your mileage updated.</div>' : ''}
        </div>
      `;
    }).join('');

    return `
      <div class="topbar">
        <div>
          <div class="page-title">My motorcycles</div>
          <div class="page-sub">Track all your bikes</div>
        </div>
        <button class="btn btn-rider" onclick="RiderScreens.showAddMotorcycle()"><i class="ti ti-plus" style="font-size:13px"></i> Add motorcycle</button>
      </div>

      <div class="cards-row">
        ${cards || '<div class="card card-full"><div class="empty-state"><i class="ti ti-motorbike"></i><p>No motorcycles registered yet. Add your first bike!</p></div></div>'}
      </div>
    `;
  },

  showAddMotorcycle() {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal-card">
        <div class="modal-title">Add motorcycle</div>
        <form id="add-moto-form">
          <div class="field-row">
            <div class="field"><label>Brand</label><input type="text" id="moto-brand" placeholder="e.g. Honda" required></div>
            <div class="field"><label>Model</label><input type="text" id="moto-model" placeholder="e.g. CBR 600RR" required></div>
          </div>
          <div class="field-row">
            <div class="field"><label>Year</label><input type="number" id="moto-year" placeholder="2024" required></div>
            <div class="field"><label>Type</label>
              <select id="moto-type">
                <option>Sport</option><option>Underbone</option><option>Naked</option><option>Standard</option><option>Scooter</option><option>Adventure</option>
              </select>
            </div>
          </div>
          <div class="field"><label>Plate number</label><input type="text" id="moto-plate" placeholder="WXY 1234" required></div>
          <div class="field"><label>Current mileage (km)</label><input type="number" id="moto-mileage" placeholder="0" value="0"></div>
          <div class="modal-actions">
            <button type="button" class="btn btn-outline" onclick="this.closest('.modal-overlay').remove()">Cancel</button>
            <button type="submit" class="btn btn-rider">Add motorcycle</button>
          </div>
        </form>
      </div>
    `;
    document.body.appendChild(overlay);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });

    document.getElementById('add-moto-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await API.rider.addMotorcycle({
          brand: document.getElementById('moto-brand').value,
          model: document.getElementById('moto-model').value,
          year: document.getElementById('moto-year').value,
          type: document.getElementById('moto-type').value,
          plate_number: document.getElementById('moto-plate').value,
          current_mileage: document.getElementById('moto-mileage').value || 0
        });
        overlay.remove();
        showToast('Motorcycle added successfully!', 'success');
        App.showScreen('motorcycles');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  },

  showUpdateMileage(motorId, currentMileage) {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal-card">
        <div class="modal-title">Update mileage</div>
        <form id="update-mileage-form">
          <div class="field">
            <label>Current mileage (km)</label>
            <input type="number" id="new-mileage" value="${currentMileage}" min="${currentMileage}" required>
          </div>
          <div style="font-size:11px;color:var(--text-muted);margin-bottom:14px">
            <i class="ti ti-info-circle" style="font-size:13px"></i> Alerts will be auto-generated if services are due or overdue.
          </div>
          <div class="modal-actions">
            <button type="button" class="btn btn-outline" onclick="this.closest('.modal-overlay').remove()">Cancel</button>
            <button type="submit" class="btn btn-rider">Update</button>
          </div>
        </form>
      </div>
    `;
    document.body.appendChild(overlay);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });

    document.getElementById('update-mileage-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await API.rider.updateMileage(motorId, document.getElementById('new-mileage').value);
        overlay.remove();
        showToast('Mileage updated!', 'success');
        App.showScreen('motorcycles');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  },

  // ─── Book Appointment ──────────────────────────────────────
  async renderAppointments() {
    const [motoData, serviceData] = await Promise.all([
      API.rider.motorcycles(),
      API.rider.serviceTypes()
    ]);

    const motorcycles = motoData.motorcycles;
    const serviceTypes = serviceData.serviceTypes;

    // If rider has no motorcycles, show empty state
    if (motorcycles.length === 0) {
      return `
        <div class="topbar">
          <div>
            <div class="page-title">Book an appointment</div>
            <div class="page-sub">Select your service and preferred time</div>
          </div>
        </div>
        <div class="card">
          <div class="empty-state">
            <i class="ti ti-motorbike"></i>
            <p style="margin-bottom:14px">You need to register a motorcycle first before booking an appointment.</p>
            <button class="btn btn-rider" onclick="App.showScreen('motorcycles')"><i class="ti ti-plus" style="font-size:13px"></i> Add motorcycle</button>
          </div>
        </div>
      `;
    }

    RiderScreens.motorcyclesData = motorcycles; // Store globally for dynamic updates

    // Preselect the motorcycle the rider clicked "Book service" on (if any)
    const preselectId = RiderScreens.preselectMotorcycleId;
    RiderScreens.preselectMotorcycleId = null; // consume it — only applies once

    const motoOptions = motorcycles.map(m =>
      `<option value="${m.id}" ${m.id === preselectId ? 'selected' : ''}>${m.brand} ${m.model} — ${m.plate_number}</option>`
    ).join('');

    // Build checkbox grid for service types
    const serviceCheckboxes = serviceTypes.map(s => `
      <label class="service-checkbox" data-id="${s.id}">
        <input type="checkbox" name="services" value="${s.id}" style="display:none" onchange="RiderScreens.handleServiceChange(this)">
        <div class="service-check-box">
          <div class="service-check-icon"><i class="ti ti-check"></i></div>
          <div style="flex:1">
            <div style="font-size:13px;font-weight:500;color:var(--text-primary)">${s.name}</div>
            <div style="font-size:11px;color:var(--text-muted)">Every ${s.km_interval.toLocaleString()} km</div>
          </div>
        </div>
      </label>
    `).join('');

    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const dateVal = tomorrow.toISOString().split('T')[0];

    const timeSlots = ['9:00 AM', '10:00 AM', '11:00 AM', '12:00 PM', '2:00 PM', '3:00 PM'];

    return `
      <div class="topbar">
        <div>
          <div class="page-title">Book an appointment</div>
          <div class="page-sub">Select your service and preferred time</div>
        </div>
      </div>

      <div class="cards-row">
        <div class="card">
          <div style="font-size:14px;font-weight:600;margin-bottom:16px;color:var(--text-primary)">Appointment details</div>

          <div class="field"><label>Motorcycle</label><select id="appt-motorcycle">${motoOptions}</select></div>

          <div class="field">
            <label>Service types <span style="font-weight:400;color:var(--text-muted)">(select one or more)</span></label>
            <div class="service-checkboxes" id="service-checkboxes">
              ${serviceCheckboxes}
            </div>
          </div>

          <div class="field"><label>Preferred date</label><input type="date" id="appt-date" value="${dateVal}" min="${dateVal}"></div>

          <div style="margin-bottom:18px">
            <div style="font-size:11px;font-weight:600;color:var(--text-secondary);margin-bottom:8px;text-transform:uppercase;letter-spacing:.05em">Time slot</div>
            <div class="time-slots" id="time-slots">
              ${timeSlots.map((t, i) =>
                `<div class="time-slot ${i === 0 ? 'selected' : ''}" data-time="${t}" onclick="RiderScreens.selectTime(this)">${t}</div>`
              ).join('')}
            </div>
          </div>

          <button class="btn btn-rider btn-block btn-lg" onclick="RiderScreens.bookAppointment()">Confirm booking</button>

          <div class="card" style="margin-top:14px">
            <div style="font-size:14px;font-weight:600;margin-bottom:14px;color:var(--text-primary)">Auto-assigned mechanic</div>
            <div style="display:flex;align-items:center;gap:12px;padding:12px;background:var(--mech-light);border-radius:12px;border:1px solid #BAE6FD">
              <div class="avatar avatar-lg" style="background:var(--mech-brand)">?</div>
              <div>
                <div style="font-size:14px;font-weight:500;color:var(--text-primary)">Auto-assigned</div>
                <div style="font-size:11px;color:#666;margin-bottom:5px">Based on availability</div>
                <span class="tag tag-ok" style="font-size:10px"><span class="status-dot" style="background:var(--green)"></span>Available</span>
              </div>
            </div>
            <div style="font-size:11px;color:var(--text-muted);margin-top:10px;display:flex;gap:5px">
              <i class="ti ti-info-circle" style="font-size:13px;flex-shrink:0;margin-top:1px"></i>
              One mechanic will handle all selected services in a single visit
            </div>
          </div>
        </div>

        <div>
          <div id="moto-details-container"></div>

          <div class="card">
            <div style="font-size:14px;font-weight:600;margin-bottom:14px;color:var(--text-primary)">Booking summary</div>
            <div id="booking-summary">
              <div class="summary-row"><span class="summary-label">Motorcycle</span><span class="summary-value" id="sum-moto">—</span></div>
              <div class="summary-row"><span class="summary-label">Services</span><span class="summary-value" id="sum-service" style="text-align:right">—</span></div>
              <div class="summary-row"><span class="summary-label">Date</span><span class="summary-value" id="sum-date">—</span></div>
              <div class="summary-row"><span class="summary-label">Time</span><span class="summary-value" id="sum-time">—</span></div>
              <div class="summary-row"><span class="summary-label">Status</span><span class="tag tag-warn">Pending</span></div>
            </div>
          </div>
        </div>
      </div>
    `;
  },

  selectedTime: '9:00 AM',

  // Remembers which motorcycle the rider tapped "Book service" on, so the
  // booking form opens with that bike preselected instead of the first one.
  preselectMotorcycleId: null,

  bookFor(motorcycleId) {
    RiderScreens.preselectMotorcycleId = motorcycleId;
    App.showScreen('appointments');
  },

  selectTime(el) {
    document.querySelectorAll('.time-slot').forEach(s => s.classList.remove('selected'));
    el.classList.add('selected');
    RiderScreens.selectedTime = el.dataset.time;
    RiderScreens.updateSummary();
  },

  handleServiceChange(checkbox) {
    const label = checkbox.closest('.service-checkbox');
    label.classList.toggle('checked', checkbox.checked);
    RiderScreens.updateSummary();
  },

  getSelectedServiceIds() {
    const checked = document.querySelectorAll('#service-checkboxes input[type="checkbox"]:checked');
    return Array.from(checked).map(cb => cb.value);
  },

  renderMotoDetails(m) {
    if (!m) return '';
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

    return `
      <div class="card" style="margin-bottom:14px">
        <div style="display:flex;justify-content:space-between;align-items:flex-start">
          <div>
            <div style="font-size:14px;font-weight:600;color:var(--text-primary)">${m.brand} ${m.model}</div>
            <div style="font-size:11px;color:var(--text-secondary);margin-bottom:14px">${m.plate_number} · ${m.year} · ${m.type}</div>
          </div>
          ${statusTag}
        </div>
        
        <div style="display:flex;gap:12px;margin-bottom:16px">
          <div style="flex:1;background:var(--rider-light);padding:10px 12px;border-radius:8px">
            <div style="font-size:10px;font-weight:700;color:var(--rider-brand);text-transform:uppercase;letter-spacing:0.05em;margin-bottom:2px">Current Mileage</div>
            <div style="font-size:16px;font-weight:600;color:var(--text-primary)">${m.current_mileage.toLocaleString()} km</div>
          </div>
        </div>

        <div style="font-size:12px;font-weight:600;margin-bottom:10px;color:var(--text-primary)">Service Intervals</div>
        ${servicesHtml}
      </div>
    `;
  },

  updateMotorcycleDetails() {
    const motoEl = document.getElementById('appt-motorcycle');
    if (!motoEl || !RiderScreens.motorcyclesData) return;
    const selectedId = parseInt(motoEl.value);
    const moto = RiderScreens.motorcyclesData.find(m => m.id === selectedId);
    
    const container = document.getElementById('moto-details-container');
    if (container) {
      container.innerHTML = RiderScreens.renderMotoDetails(moto);
    }
  },

  updateSummary() {
    const motoEl = document.getElementById('appt-motorcycle');
    const dateEl = document.getElementById('appt-date');

    if (motoEl) document.getElementById('sum-moto').textContent = motoEl.options[motoEl.selectedIndex]?.text.split('—')[0].trim() || '—';

    // Show selected service names
    const checkedLabels = document.querySelectorAll('#service-checkboxes .service-checkbox.checked');
    if (checkedLabels.length > 0) {
      const names = Array.from(checkedLabels).map(l => l.querySelector('.service-check-box div div').textContent.trim());
      document.getElementById('sum-service').textContent = names.join(', ');
    } else {
      document.getElementById('sum-service').textContent = '—';
    }

    if (dateEl) document.getElementById('sum-date').textContent = formatDate(dateEl.value);
    document.getElementById('sum-time').textContent = RiderScreens.selectedTime;
  },

  initAppointments() {
    RiderScreens.selectedTime = '9:00 AM';
    const motoEl = document.getElementById('appt-motorcycle');
    const dateEl = document.getElementById('appt-date');

    if (motoEl) motoEl.addEventListener('change', () => {
      RiderScreens.updateSummary();
      RiderScreens.updateMotorcycleDetails();
    });
    if (dateEl) dateEl.addEventListener('change', () => RiderScreens.updateSummary());

    setTimeout(() => {
      RiderScreens.updateSummary();
      RiderScreens.updateMotorcycleDetails();
    }, 100);
  },

  async bookAppointment() {
    const motorcycle_id = document.getElementById('appt-motorcycle').value;
    const service_type_ids = RiderScreens.getSelectedServiceIds();
    const appointment_date = document.getElementById('appt-date').value;
    const appointment_time = RiderScreens.selectedTime;

    if (service_type_ids.length === 0) {
      showToast('Please select at least one service type', 'error');
      return;
    }

    try {
      const res = await API.rider.bookAppointment({ motorcycle_id, service_type_ids, appointment_date, appointment_time });
      showToast(`Appointment booked! ${res.services} — Assigned to ${res.mechanic.name}`, 'success');
      App.showScreen('rider-dashboard');
    } catch (err) {
      showToast(err.message, 'error');
    }
  },

  // ─── Service History ───────────────────────────────────────
  historyLogs: [],

  async renderHistory() {
    const [histData, motoData] = await Promise.all([
      API.rider.history(),
      API.rider.motorcycles()
    ]);
    RiderScreens.historyLogs = histData.logs || [];

    const motoOptions = motoData.motorcycles.map(m =>
      `<option value="${m.id}">${m.brand} ${m.model}</option>`
    ).join('');

    const rows = RiderScreens.historyLogs.map(l => `
      <div class="table-row" style="grid-template-columns:90px 1fr 90px 80px 80px">
        <span style="color:var(--text-secondary);font-size:12px">${formatDate(l.service_date)}</span>
        <div>
          <div style="font-weight:500">${l.service_name}</div>
          <div style="font-size:11px;color:var(--text-muted)">${l.mechanic_name ? 'Mech. ' + l.mechanic_name : ''} ${l.notes ? '· ' + l.notes.substring(0, 40) + '...' : ''}</div>
        </div>
        <span>${l.mileage_at_service.toLocaleString()} km</span>
        <span class="tag tag-${l.condition === 'good' ? 'ok' : l.condition === 'monitor' ? 'warn' : 'danger'}">${l.condition === 'good' ? 'Completed' : l.condition === 'monitor' ? 'Monitor' : 'Urgent'}</span>
        <button class="btn btn-outline btn-sm" onclick="RiderScreens.showServiceDetails(${l.id})">Details</button>
      </div>
    `).join('');

    return `
      <div class="topbar">
        <div>
          <div class="page-title">Service history</div>
          <div class="page-sub">Full maintenance record</div>
        </div>
        <select id="history-filter" onchange="RiderScreens.filterHistory(this.value)" style="font-size:12px;padding:8px 14px;border-radius:var(--radius-sm);border:1px solid #E5E5E5;background:var(--surface)">
          <option value="">All motorcycles</option>
          ${motoOptions}
        </select>
      </div>

      <div class="card">
        <div class="table-scroll">
          <div class="table-head" style="grid-template-columns:90px 1fr 90px 80px 80px">
            <span>Date</span><span>Service performed</span><span>Mileage</span><span>Status</span><span>Action</span>
          </div>
          <div id="history-rows">
            ${rows || '<div class="empty-state"><i class="ti ti-file-text"></i><p>No service history yet</p></div>'}
          </div>
        </div>
      </div>
    `;
  },

  async filterHistory(motorcycleId) {
    try {
      const data = await API.rider.history(motorcycleId || undefined);
      RiderScreens.historyLogs = data.logs || [];
      const rows = RiderScreens.historyLogs.map(l => `
        <div class="table-row" style="grid-template-columns:90px 1fr 90px 80px 80px">
          <span style="color:var(--text-secondary);font-size:12px">${formatDate(l.service_date)}</span>
          <div>
            <div style="font-weight:500">${l.service_name}</div>
            <div style="font-size:11px;color:var(--text-muted)">${l.mechanic_name ? 'Mech. ' + l.mechanic_name : ''} ${l.notes ? '· ' + l.notes.substring(0, 40) + '...' : ''}</div>
          </div>
          <span>${l.mileage_at_service.toLocaleString()} km</span>
          <span class="tag tag-${l.condition === 'good' ? 'ok' : l.condition === 'monitor' ? 'warn' : 'danger'}">${l.condition === 'good' ? 'Completed' : l.condition === 'monitor' ? 'Monitor' : 'Urgent'}</span>
          <button class="btn btn-outline btn-sm" onclick="RiderScreens.showServiceDetails(${l.id})">Details</button>
        </div>
      `).join('');
      document.getElementById('history-rows').innerHTML = rows || '<div class="empty-state"><p>No records found</p></div>';
    } catch (err) {
      showToast(err.message, 'error');
    }
  },

  showServiceDetails(logId) {
    const log = RiderScreens.historyLogs.find(l => l.id === logId);
    if (!log) return;
    
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal-card" style="max-width:500px">
        <div class="modal-title">Service Details</div>
        
        <div style="margin-bottom:16px;background:var(--bg);padding:12px;border-radius:var(--radius-sm)">
          <div style="display:flex;justify-content:space-between;margin-bottom:8px">
            <span style="color:var(--text-secondary);font-size:12px">Date</span>
            <span style="font-weight:500">${formatDate(log.service_date)}</span>
          </div>
          <div style="display:flex;justify-content:space-between;margin-bottom:8px">
            <span style="color:var(--text-secondary);font-size:12px">Mechanic</span>
            <span style="font-weight:500">${log.mechanic_name || 'N/A'}</span>
          </div>
          <div style="display:flex;justify-content:space-between">
            <span style="color:var(--text-secondary);font-size:12px">Mileage at service</span>
            <span style="font-weight:500">${log.mileage_at_service.toLocaleString()} km</span>
          </div>
        </div>

        <div style="margin-bottom:12px">
          <div style="font-size:11px;font-weight:600;color:var(--text-secondary);margin-bottom:4px;text-transform:uppercase">Service Performed</div>
          <div style="font-weight:500;font-size:15px">${log.service_name}</div>
        </div>

        <div style="margin-bottom:12px">
          <div style="font-size:11px;font-weight:600;color:var(--text-secondary);margin-bottom:4px;text-transform:uppercase">Mechanic Notes</div>
          <div style="background:var(--bg);padding:12px;border-radius:6px;font-size:13px;line-height:1.5;border:1px solid #eee">${log.notes || '<i style="color:#aaa">No notes provided</i>'}</div>
        </div>
        
        <div style="margin-bottom:12px">
          <div style="font-size:11px;font-weight:600;color:var(--text-secondary);margin-bottom:4px;text-transform:uppercase">Parts Inspected</div>
          <div style="font-size:13px">${log.parts_inspected || '-'}</div>
        </div>

        <div style="margin-bottom:24px">
          <div style="font-size:11px;font-weight:600;color:var(--text-secondary);margin-bottom:4px;text-transform:uppercase">Recommendations</div>
          <div style="font-size:13px;color:var(--amber);font-weight:500">${log.recommendation || '-'}</div>
        </div>

        <button class="btn btn-rider btn-block" onclick="this.closest('.modal-overlay').remove()">Close details</button>
      </div>
    `;
    document.body.appendChild(overlay);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });
  },

  // ─── Notification Settings ─────────────────────────────────
  async renderSettings() {
    const s = await API.rider.notificationSettings();

    const telegramCard = s.telegram_configured
      ? (s.telegram_linked
          ? `<div style="display:flex;align-items:center;gap:10px;margin-bottom:14px">
               <span class="tag tag-ok">Connected</span>
               <span style="font-size:13px;color:var(--text-secondary)">You'll receive reminders on Telegram.</span>
             </div>
             <button class="btn btn-outline btn-sm" onclick="RiderScreens.unlinkTelegram()">Disconnect Telegram</button>`
          : `<div id="tg-connect-area">
               <p style="font-size:13px;color:var(--text-secondary);margin-bottom:12px">
                 Link your Telegram to get instant reminders before every appointment.
               </p>
               <button class="btn btn-rider btn-sm" onclick="RiderScreens.connectTelegram()">
                 <i class="ti ti-brand-telegram" style="font-size:14px"></i> Connect Telegram
               </button>
             </div>`)
      : `<div style="font-size:13px;color:var(--text-secondary);background:var(--bg);padding:12px;border-radius:8px">
           <i class="ti ti-info-circle"></i> Telegram bot is not set up on the server yet.
           Ask the admin to configure <code>TELEGRAM_BOT_TOKEN</code>.
         </div>`;

    return `
      <div class="topbar">
        <div>
          <div class="page-title">Notifications</div>
          <div class="page-sub">Choose how MotoTrack reaches you about appointments</div>
        </div>
      </div>

      <div class="card" style="margin-bottom:14px">
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:6px">
          <i class="ti ti-mail" style="font-size:20px;color:var(--rider-brand)"></i>
          <div style="font-size:15px;font-weight:600;color:var(--text-primary)">Email notifications</div>
        </div>
        <p style="font-size:13px;color:var(--text-secondary);margin-bottom:14px">
          Booking confirmations, status updates and reminders sent to
          <b>${s.email}</b>.
        </p>
        <label style="display:flex;align-items:center;gap:10px;cursor:pointer;font-size:14px">
          <input type="checkbox" id="notify-email-toggle" ${s.notify_email ? 'checked' : ''}
                 onchange="RiderScreens.toggleEmailNotif(this.checked)"
                 style="width:18px;height:18px;accent-color:var(--rider-brand);cursor:pointer">
          Receive email notifications
        </label>
      </div>

      <div class="card" style="margin-bottom:14px">
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:6px">
          <i class="ti ti-brand-telegram" style="font-size:20px;color:#229ED9"></i>
          <div style="font-size:15px;font-weight:600;color:var(--text-primary)">Telegram reminders</div>
        </div>
        <div style="margin-top:12px">${telegramCard}</div>
      </div>

      <div class="card">
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:6px">
          <i class="ti ti-send" style="font-size:20px;color:var(--rider-brand)"></i>
          <div style="font-size:15px;font-weight:600;color:var(--text-primary)">Test your reminders</div>
        </div>
        <p style="font-size:13px;color:var(--text-secondary);margin-bottom:14px">
          Sends a reminder <b>right now</b> for your next upcoming appointment, using your
          current email/Telegram settings. Great for checking everything works.
        </p>
        <button class="btn btn-rider btn-sm" id="test-reminder-btn" onclick="RiderScreens.sendTestReminder()">
          <i class="ti ti-send" style="font-size:14px"></i> Send test reminder now
        </button>
      </div>
    `;
  },

  async sendTestReminder() {
    const btn = document.getElementById('test-reminder-btn');
    const original = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = 'Sending...';
    try {
      const r = await API.rider.sendTestReminder();
      const channels = [];
      if (r.emailed) channels.push(`email (${r.email})`);
      if (r.telegrammed) channels.push('Telegram');
      const where = channels.length ? channels.join(' + ') : 'no channel (enable email or link Telegram)';
      showToast(`Reminder sent via ${where} for ${r.appointment.services}`, channels.length ? 'success' : 'info');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = original;
    }
  },

  async toggleEmailNotif(enabled) {
    try {
      await API.rider.updateNotificationSettings({ notify_email: enabled });
      showToast(enabled ? 'Email notifications enabled' : 'Email notifications disabled', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  },

  async connectTelegram() {
    try {
      const { code, deepLink } = await API.rider.telegramLinkCode();
      const area = document.getElementById('tg-connect-area');
      area.innerHTML = `
        <div style="background:var(--bg);border:1px dashed #229ED9;border-radius:10px;padding:16px">
          <div style="font-size:13px;color:var(--text-secondary);margin-bottom:10px">
            Open our Telegram bot and send the code below (it auto-fills if you tap the button):
          </div>
          <div style="font-size:26px;font-weight:800;letter-spacing:4px;color:#229ED9;text-align:center;margin-bottom:12px">${code}</div>
          ${deepLink
            ? `<a href="${deepLink}" target="_blank" class="btn btn-rider btn-block btn-sm" style="text-decoration:none">
                 <i class="ti ti-brand-telegram" style="font-size:14px"></i> Open Telegram &amp; link automatically
               </a>`
            : `<div style="font-size:12px;color:var(--text-secondary);text-align:center">Send <code>/start ${code}</code> to the bot.</div>`}
          <button class="btn btn-outline btn-block btn-sm" style="margin-top:8px" onclick="App.showScreen('settings')">
            I've linked it — refresh
          </button>
        </div>`;
    } catch (err) {
      showToast(err.message, 'error');
    }
  },

  async unlinkTelegram() {
    if (!confirm('Disconnect Telegram? You will stop receiving Telegram reminders.')) return;
    try {
      await API.rider.updateNotificationSettings({ unlink_telegram: true });
      showToast('Telegram disconnected', 'info');
      App.showScreen('settings');
    } catch (err) {
      showToast(err.message, 'error');
    }
  }
};
