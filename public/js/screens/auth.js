/* ═══════════════════════════════════════════════════════════════
   Auth Screens — Login & Register
   ═══════════════════════════════════════════════════════════════ */

const AuthScreens = {
  selectedRole: 'rider',

  renderLogin() {
    return `
      <div class="auth-wrap">
        <div class="auth-card">
          <div class="auth-logo">
            <div class="auth-logo-icon"><i class="ti ti-tool"></i></div>
            <span class="auth-logo-text">MotoTrack</span>
          </div>
          <div class="auth-title">Welcome back</div>
          <div class="auth-sub">Sign in to your account to continue</div>

          <div class="auth-error" id="login-error"></div>

          <form id="login-form">
            <div class="field">
              <label>Email address</label>
              <input type="email" id="login-email" placeholder="you@example.com" required>
            </div>
            <div class="field">
              <label>Password</label>
              <input type="password" id="login-password" placeholder="Enter your password" required>
            </div>

            <div style="margin-bottom:18px">
              <div style="font-size:11px;font-weight:600;color:var(--text-secondary);margin-bottom:8px;text-transform:uppercase;letter-spacing:.05em">Sign in as</div>
              <div class="role-grid">
                <div class="role-card selected-rider" data-role="rider" onclick="AuthScreens.selectRole(this, 'rider')">
                  <i class="ti ti-motorbike"></i><span>Rider</span>
                </div>
                <div class="role-card" data-role="mechanic" onclick="AuthScreens.selectRole(this, 'mechanic')">
                  <i class="ti ti-tool"></i><span>Mechanic</span>
                </div>
              </div>
            </div>

            <button type="submit" class="btn btn-rider btn-block btn-lg" id="login-btn">Sign in</button>
          </form>

          <div class="divider">
            <div class="divider-line"></div><span>or</span><div class="divider-line"></div>
          </div>

          <div style="text-align:center;font-size:13px;color:var(--text-secondary)">
            Don't have an account?
            <span style="color:var(--rider-brand);cursor:pointer;font-weight:500" onclick="App.showScreen('register')">Create one</span>
          </div>
        </div>
      </div>
    `;
  },

  renderRegister() {
    return `
      <div class="auth-wrap">
        <div class="auth-card">
          <div class="auth-logo">
            <div class="auth-logo-icon"><i class="ti ti-tool"></i></div>
            <span class="auth-logo-text">MotoTrack</span>
          </div>
          <div class="auth-title">Create an account</div>
          <div class="auth-sub">Join MotoTrack and never miss a service</div>

          <div class="auth-error" id="register-error"></div>

          <form id="register-form">
            <div style="margin-bottom:16px">
              <div style="font-size:11px;font-weight:600;color:var(--text-secondary);margin-bottom:8px;text-transform:uppercase;letter-spacing:.05em">Register as</div>
              <div class="role-grid">
                <div class="role-card selected-rider" data-role="rider" onclick="AuthScreens.selectRole(this, 'rider')">
                  <i class="ti ti-motorbike"></i><span>Rider</span>
                </div>
                <div class="role-card" data-role="mechanic" onclick="AuthScreens.selectRole(this, 'mechanic')">
                  <i class="ti ti-tool"></i><span>Mechanic</span>
                </div>
              </div>
            </div>

            <div class="field-row">
              <div class="field"><label>Full name</label><input type="text" id="reg-name" placeholder="Ahmad Razif" required></div>
              <div class="field"><label>Phone number</label><input type="tel" id="reg-phone" placeholder="+60 12-345 6789"></div>
            </div>

            <div class="field"><label>Email address</label><input type="email" id="reg-email" placeholder="ahmad@example.com" required></div>

            <div id="reg-specialisation-wrap" style="display:none">
              <div class="field"><label>Specialisation</label>
                <select id="reg-specialisation">
                  <option value="General service">General service</option>
                  <option value="Engine & Drivetrain">Engine & Drivetrain</option>
                  <option value="Tyres & Brakes">Tyres & Brakes</option>
                  <option value="Electrical">Electrical</option>
                </select>
              </div>
            </div>

            <div class="field-row">
              <div class="field"><label>Password</label><input type="password" id="reg-password" placeholder="Min. 8 chars" required minlength="6"></div>
              <div class="field"><label>Confirm password</label><input type="password" id="reg-confirm" placeholder="Repeat" required></div>
            </div>

            <div class="info-banner" id="reg-mech-notice" style="display:none;background:var(--rider-light);color:var(--rider-dark)">
              <i class="ti ti-info-circle"></i>
              Mechanic accounts require admin approval before you can log in.
            </div>

            <button type="submit" class="btn btn-rider btn-block btn-lg" id="register-btn">Create account</button>
          </form>

          <div style="text-align:center;font-size:13px;color:var(--text-secondary);margin-top:16px">
            Already have an account?
            <span style="color:var(--rider-brand);cursor:pointer;font-weight:500" onclick="App.showScreen('login')">Sign in</span>
          </div>
        </div>
      </div>
    `;
  },

  selectRole(el, role) {
    AuthScreens.selectedRole = role;

    // Clear all selections
    el.closest('.role-grid').querySelectorAll('.role-card').forEach(c => {
      c.className = 'role-card';
    });

    // Apply selection
    const classMap = { rider: 'selected-rider', mechanic: 'selected-mech', admin: 'selected-admin' };
    el.classList.add(classMap[role]);

    // Show/hide specialisation field (register form)
    const specWrap = document.getElementById('reg-specialisation-wrap');
    const mechNotice = document.getElementById('reg-mech-notice');
    if (specWrap) {
      specWrap.style.display = role === 'mechanic' ? 'block' : 'none';
    }
    if (mechNotice) {
      mechNotice.style.display = role === 'mechanic' ? 'flex' : 'none';
    }
  },

  initLogin() {
    AuthScreens.selectedRole = 'rider';
    const form = document.getElementById('login-form');
    if (!form) return;

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('login-email').value;
      const password = document.getElementById('login-password').value;
      const errorEl = document.getElementById('login-error');
      const btn = document.getElementById('login-btn');

      btn.disabled = true;
      btn.textContent = 'Signing in...';
      errorEl.style.display = 'none';

      try {
        const data = await API.auth.login(email, password, AuthScreens.selectedRole);
        App.user = data.user;
        App.showDashboard();
        showToast(`Welcome back, ${data.user.name}!`, 'success');
      } catch (err) {
        errorEl.textContent = err.message;
        errorEl.style.display = 'block';
      } finally {
        btn.disabled = false;
        btn.textContent = 'Sign in';
      }
    });
  },

  initRegister() {
    AuthScreens.selectedRole = 'rider';
    const form = document.getElementById('register-form');
    if (!form) return;

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = document.getElementById('reg-name').value;
      const email = document.getElementById('reg-email').value;
      const phone = document.getElementById('reg-phone').value;
      const password = document.getElementById('reg-password').value;
      const confirm = document.getElementById('reg-confirm').value;
      const errorEl = document.getElementById('register-error');
      const btn = document.getElementById('register-btn');

      if (password !== confirm) {
        errorEl.textContent = 'Passwords do not match';
        errorEl.style.display = 'block';
        return;
      }

      btn.disabled = true;
      btn.textContent = 'Creating account...';
      errorEl.style.display = 'none';

      try {
        const payload = {
          name, email, password, phone,
          role: AuthScreens.selectedRole,
        };

        if (AuthScreens.selectedRole === 'mechanic') {
          payload.specialisation = document.getElementById('reg-specialisation').value;
        }

        const data = await API.auth.register(payload);

        if (data.message) {
          showToast(data.message, 'info');
          App.showScreen('login');
        } else {
          App.user = data.user;
          App.showDashboard();
          showToast('Account created successfully!', 'success');
        }
      } catch (err) {
        errorEl.textContent = err.message;
        errorEl.style.display = 'block';
      } finally {
        btn.disabled = false;
        btn.textContent = 'Create account';
      }
    });
  }
};
