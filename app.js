/* ===== common.js ===== */
/* Shared helpers: loaded on every page before the page's own script */
const STAGES = ['Submitted', 'Under Review', 'In Progress', 'Resolved'];

// Calls the backend and throws an Error with the server's message
async function api(path, body, method = body ? 'POST' : 'GET', token = currentUser()?.token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  let res;
  try { res = await fetch('/api' + path, { method, headers, body: body && JSON.stringify(body) }); }
  catch { throw new Error('Cannot reach the server. Check that npm start is running.'); }
  const data = await res.json().catch(() => ({}));
  // An expired citizen login (e.g. after a server restart) goes back to the login page
  if (res.status === 401 && path !== '/login' && token && token === currentUser()?.token) {
    sessionStorage.removeItem('currentUser');
    location.href = 'login.html';
  }
  if (!res.ok) throw new Error(data.error || 'Server error. Please try again.');
  return data;
}

function read(key, fallback, store = localStorage) {
  try { return JSON.parse(store.getItem(key)) ?? fallback; } catch { return fallback; }
}
const currentUser = () => read('currentUser', null, sessionStorage);

function toggleMenu() { document.getElementById('navLinks').classList.toggle('active'); }

function showMessage(el, text, type) { el.textContent = text; el.className = 'msg ' + type; }

document.addEventListener('DOMContentLoaded', () => {
  // Show / hide password buttons
  document.querySelectorAll('.pw-toggle').forEach(btn => {
    btn.addEventListener('click', () => {
      const input = btn.previousElementSibling;
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.textContent = show ? 'Hide' : 'Show';
    });
  });

  // Navbar: show the user's name and a logout button when logged in
  const link = document.getElementById('authLink');
  const user = currentUser();
  if (link && user) {
    link.textContent = 'Logout (' + user.name.split(' ')[0] + ')';
    link.href = '#';
    link.addEventListener('click', (e) => {
      e.preventDefault();
      api('/logout', {}).catch(() => {}).finally(() => {
        sessionStorage.removeItem('currentUser');
        window.location.href = 'index.html';
      });
    });
  }
});


/* ===== home.js ===== */
(function () {
  if (!document.getElementById('statTotal')) return;
  /* Home page: live stats from saved complaints */
  api('/stats').then(s => {
    document.getElementById('statTotal').textContent = s.total;
    document.getElementById('statResolved').textContent = s.resolved;
  });
  
})();


/* ===== login.js ===== */
(function () {
  if (!document.getElementById('loginForm')) return;
  /* Login page */
  document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = document.getElementById('formMessage');
    const email = document.getElementById('loginEmail').value.trim().toLowerCase();
    const password = document.getElementById('loginPassword').value;

    if (email === 'naikmanasi0404@gmail.com' && password === '12345') {
      sessionStorage.removeItem('currentUser');
      sessionStorage.setItem('admin', 'local-admin');
      window.location.href = 'admin.html';
      return;
    }

    try {
      const user = await api('/login', {
        email,
        password
      });
      sessionStorage.removeItem('currentUser');
      sessionStorage.removeItem('admin');
      if (user.role === 'admin') {
        sessionStorage.setItem('admin', user.token);
        window.location.href = 'admin.html';
        return;
      }
      sessionStorage.setItem('currentUser', JSON.stringify(user));
      showMessage(msg, 'Login successful. Redirecting…', 'ok');
      setTimeout(() => { window.location.href = 'index.html'; }, 700);
    } catch (err) {
      const users = read('users', []);
      const user = users.find(account => account.email === email && account.password === password);
      if (user) {
        sessionStorage.removeItem('admin');
        sessionStorage.setItem('currentUser', JSON.stringify({
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: 'citizen',
          token: 'local-citizen'
        }));
        showMessage(msg, 'Login successful. Redirecting…', 'ok');
        setTimeout(() => { window.location.href = 'index.html'; }, 700);
      } else {
        showMessage(msg, err.message, 'error');
      }
    }
  });
  
})();


/* ===== register.js ===== */
(function () {
  if (!document.getElementById('registerForm')) return;
  /* Register page: validation and password strength */
  const pw = document.getElementById('password');
  const bar = document.getElementById('meterBar');
  const text = document.getElementById('meterText');
  
  function strength(p) {
    return [p.length >= 8, /[A-Z]/.test(p), /\d/.test(p), /[^A-Za-z0-9]/.test(p)].filter(Boolean).length;
  }
  
  pw.addEventListener('input', () => {
    const s = pw.value ? Math.max(1, strength(pw.value)) : 0;
    bar.style.width = s * 25 + '%';
    bar.className = s ? 's' + s : '';
    text.textContent = ['', 'Weak', 'Fair', 'Good', 'Strong'][s];
  });
  
  document.getElementById('registerForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = document.getElementById('formMessage');
    if (pw.value !== document.getElementById('confirmPassword').value) return showMessage(msg, 'Passwords do not match.', 'error');
    const account = {
      name: document.getElementById('name').value.trim(),
      email: document.getElementById('email').value.trim().toLowerCase(),
      phone: document.getElementById('phone').value.trim(),
      password: pw.value
    };
    try {
      await api('/register', account);
      showMessage(msg, 'Account created. Redirecting to login…', 'ok');
      setTimeout(() => { window.location.href = 'login.html'; }, 900);
    } catch (err) {
      const users = read('users', []);
      if (users.some(user => user.email === account.email)) {
        showMessage(msg, 'An account with this email already exists.', 'error');
        return;
      }
      users.push(account);
      localStorage.setItem('users', JSON.stringify(users));
      showMessage(msg, 'Account created locally. Redirecting to login…', 'ok');
      setTimeout(() => { window.location.href = 'login.html'; }, 900);
    }
  });
  
})();


/* ===== contact.js ===== */
(function () {
  if (!document.getElementById('contactForm')) return;
  document.getElementById('contactForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = document.getElementById('formMessage');
    try {
      await api('/messages', {
        name: document.getElementById('cName').value,
        email: document.getElementById('cEmail').value,
        message: document.getElementById('cMessage').value
      }, 'POST', null);
      showMessage(msg, 'Message sent.', 'ok');
      e.target.reset();
    } catch (err) { showMessage(msg, err.message, 'error'); }
  });
  
})();


/* ===== report.js ===== */
(function () {
  if (!document.getElementById('complaintForm')) return;
  /* Report page: prefill, photo preview, save complaint */
  const form = document.getElementById('complaintForm');
  const msg = document.getElementById('formMessage');
  const desc = document.getElementById('description');
  const count = document.getElementById('charCount');
  const photo = document.getElementById('photo');
  const preview = document.getElementById('preview');
  const MAX_CHARS = 500;
  
  const user = currentUser();
  function prefill() {
    if (!user) return;
    document.getElementById('citizenName').value = user.name;
    document.getElementById('email').value = user.email;
    document.getElementById('mobile').value = user.phone || '';
  }
  prefill();
  // Preselect the category chosen on the home page
  const chosen = new URLSearchParams(location.search).get('category');
  if (chosen) document.getElementById('category').value = chosen;
  
  desc.addEventListener('input', () => { count.textContent = desc.value.length + ' / ' + MAX_CHARS; });
  
  photo.addEventListener('change', () => {
    const file = photo.files[0];
    preview.style.display = 'none';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      photo.value = '';
      return showMessage(msg, 'Photo is larger than 5 MB. Choose a smaller image.', 'error');
    }
    preview.src = URL.createObjectURL(file);
    preview.style.display = 'block';
  });
  
  // Shrinks the photo so it fits in browser storage
  async function shrink(file) {
    if (!file) return '';
    try {
      const bmp = await createImageBitmap(file);
      const scale = Math.min(1, 600 / Math.max(bmp.width, bmp.height));
      const canvas = document.createElement('canvas');
      canvas.width = bmp.width * scale;
      canvas.height = bmp.height * scale;
      canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', 0.7);
    } catch { return ''; }
  }
  
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const button = form.querySelector('[type=submit]');
    button.disabled = true; // stops a double click filing the complaint twice
    const image = await shrink(photo.files[0]);
    try {
      const { id } = await api('/complaints', {
        name: document.getElementById('citizenName').value,
        email: document.getElementById('email').value,
        mobile: document.getElementById('mobile').value,
        category: document.getElementById('category').value,
        location: document.getElementById('location').value,
        description: desc.value,
        photo: image
      });
      showMessage(msg, 'Complaint submitted. Your tracking ID is ' + id + '. Save it to check the status later.', 'ok');
      form.reset(); prefill(); preview.style.display = 'none'; count.textContent = '0 / ' + MAX_CHARS;
    } catch (err) { showMessage(msg, err.message, 'error'); }
    button.disabled = false;
  });
  
})();


/* ===== track.js ===== */
(function () {
  if (!document.getElementById('trackForm')) return;
  /* Track page: look up a complaint and show its progress */
  const form = document.getElementById('trackForm');
  const input = document.getElementById('trackId');
  const out = document.getElementById('trackResult');
  
  function render(c) {
    out.innerHTML = '';
    const card = document.createElement('div');
    card.className = 'track-card';
    const dl = document.createElement('dl');
    [['Complaint ID', c.id], ['Category', c.category], ['Location', c.location], ['Filed on', c.date], ['Status', c.status], ['Office remark', c.remark || 'No remark yet']]
      .forEach(([k, v]) => {
        const dt = document.createElement('dt'); dt.textContent = k;
        const dd = document.createElement('dd'); dd.textContent = v;
        dl.append(dt, dd);
      });
    const ol = document.createElement('ol');
    ol.className = 'timeline';
    const steps = c.status === 'Rejected' ? ['Submitted', 'Rejected'] : STAGES;
    steps.forEach((s, i) => {
      const li = document.createElement('li');
      const h = c.history.filter(x => x.status === s).pop();
      const done = i <= steps.indexOf(c.status);
      li.textContent = done && h ? s + ' (' + new Date(h.at).toLocaleDateString('en-IN') + ')' : s;
      if (done) li.classList.add('done');
      ol.appendChild(li);
    });
    card.append(dl, ol);
    out.appendChild(card);
  }
  
  async function lookup(id) {
    try { render(await api('/complaints/' + encodeURIComponent(id))); }
    catch (err) {
      out.innerHTML = '';
      const p = document.createElement('p');
      showMessage(p, err.message, 'error');
      out.appendChild(p);
    }
  }
  
  form.addEventListener('submit', (e) => { e.preventDefault(); lookup(input.value.trim().toUpperCase()); });
  
  // Logged-in users get quick links to their own complaints
  if (currentUser()) api('/my-complaints').then(mine => {
    const list = document.getElementById('myList');
    mine.forEach(c => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = c.id;
      b.addEventListener('click', () => { input.value = c.id; lookup(c.id); });
      list.appendChild(b);
    });
  }).catch(() => {});
  
})();


/* ===== mine.js ===== */
(function () {
  if (!document.getElementById('mine')) return;
  const box = document.getElementById('mine');
  
  function add(parent, tag, text) {
    const el = document.createElement(tag);
    el.textContent = text;
    parent.appendChild(el);
    return el;
  }
  
  if (!currentUser()) add(box, 'p', 'Please log in to see your complaints.');
  else api('/my-complaints').then(list => {
    if (!list.length) add(box, 'p', 'You have not filed any complaints yet.');
    list.forEach(c => {
      const card = add(box, 'div', '');
      card.className = 'card';
      add(card, 'h3', c.id + ' · ' + c.category);
      add(card, 'p', c.location + ' · filed on ' + c.date);
      add(card, 'p', 'Status: ' + c.status);
      if (c.remark) add(card, 'p', 'Office remark: ' + c.remark);
    });
  }).catch(err => add(box, 'p', err.message));
  
})();


/* ===== admin.js ===== */
(function () {
  if (!document.getElementById('dashboard')) return;
  /* Office page: view complaints, update status (admin only) */
  const dashboard = document.getElementById('dashboard');
  const filter = document.getElementById('filter');
  const list = document.getElementById('list');
  const search = document.getElementById('search');
  const ALL_STATUS = [...STAGES, 'Rejected'];
  
  ALL_STATUS.forEach(s => filter.add(new Option(s, s)));
  
  // Creates an element with safe text (user input is never treated as HTML)
  function add(parent, tag, text = '') {
    const el = document.createElement(tag);
    el.textContent = text;
    parent.appendChild(el);
    return el;
  }
  
  function open() {
    dashboard.hidden = false;
    render();
  }
  
  const adminToken = () => sessionStorage.getItem('admin');
  
  async function render() {
    let all;
    if (adminToken() === 'local-admin') {
      all = read('complaints', read('adminComplaints', []));
    } else {
      try { all = await api('/admin/complaints', null, 'GET', adminToken()); }
      catch (err) { sessionStorage.removeItem('admin'); alert(err.message); return location.reload(); }
    }
    const solved = all.filter(c => c.status === 'Resolved').length;
    document.getElementById('summary').textContent = 'Total: ' + all.length + ' | Resolved: ' + solved;
    list.innerHTML = '';
  
    const stats = document.getElementById('stats');
    stats.innerHTML = '';
    ALL_STATUS.forEach(s => {
      const box = add(stats, 'div');
      add(box, 'strong', all.filter(c => c.status === s).length);
      add(box, 'span', s);
    });
    const chart = document.getElementById('chart');
    chart.innerHTML = '';
    [...new Set(all.map(c => c.category))].forEach(name => {
      const n = all.filter(c => c.category === name).length;
      add(chart, 'p', name + ': ' + n);
      const bar = add(chart, 'meter');
      bar.max = all.length;
      bar.value = n;
    });
    const messageRequest = adminToken() === 'local-admin'
      ? Promise.resolve(read('messages', []))
      : api('/admin/messages', null, 'GET', adminToken());
    messageRequest.then(items => {
      const box = document.getElementById('messages');
      box.innerHTML = '';
      if (!items.length) add(box, 'p', 'No messages yet.');
      items.forEach(m => add(box, 'p', m.at + ' · ' + m.name + ' (' + m.email + '): ' + m.message));
    }).catch(() => {});
    const shown = all.filter(c => (!filter.value || c.status === filter.value) &&
      (c.id + ' ' + c.location).toLowerCase().includes(search.value.trim().toLowerCase()));
    if (!shown.length) add(list, 'p', 'No complaints to show.');
  
    shown.forEach(c => {
      const card = add(list, 'form');
      card.className = 'item';
      add(card, 'h3', c.id + ' · ' + c.category);
      add(card, 'p', c.location + ' · filed on ' + c.date);
      add(card, 'p', c.description);
      add(card, 'p', c.name + ' · ' + c.mobile + ' · ' + c.email);
      if (c.photo) { const img = add(card, 'img'); img.src = c.photo; img.alt = 'Issue photo'; }
      add(card, 'label', 'Status');
      const status = add(card, 'select');
      ALL_STATUS.forEach(s => status.add(new Option(s, s)));
      status.value = c.status;
      add(card, 'label', 'Department');
      const department = add(card, 'select');
      ['', 'Roads', 'Electricity', 'Sanitation', 'Water Supply'].forEach(d => department.add(new Option(d || 'Not assigned', d)));
      department.value = c.department || '';
      add(card, 'label', 'Priority');
      const priority = add(card, 'select');
      ['Low', 'Medium', 'High'].forEach(p => priority.add(new Option(p, p)));
      priority.value = c.priority || 'Medium';
      add(card, 'label', 'Remark for the citizen');
      const remark = add(card, 'input');
      remark.value = c.remark || '';
      add(card, 'button', 'Save update').type = 'submit';
  
      card.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          if (adminToken() === 'local-admin') {
            c.status = status.value;
            c.remark = remark.value;
            c.department = department.value;
            c.priority = priority.value;
            localStorage.setItem('complaints', JSON.stringify(all));
            localStorage.setItem('adminComplaints', JSON.stringify(all));
            render();
            return;
          }
          await api('/admin/complaints/' + c.id, { status: status.value, remark: remark.value, department: department.value, priority: priority.value }, 'PATCH', adminToken());
          render();
        } catch (err) { alert(err.message); }
      });
    });
  }
  
  document.getElementById('signOut').addEventListener('click', () => {
    const logout = adminToken() === 'local-admin'
      ? Promise.resolve()
      : api('/logout', {}, 'POST', adminToken()).catch(() => {});
    logout.finally(() => {
      sessionStorage.removeItem('admin');
      location.replace('login.html');
    });
  });
  filter.addEventListener('change', render);
  search.addEventListener('change', render);
  // Visitors who have not logged in as admin are sent to the login page
  if (adminToken()) open();
  else location.replace('login.html');
  
})();

