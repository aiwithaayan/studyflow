const state = { tasks: [], filter: 'all', sortDescending: false, history: [], busy: false };
const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const today = new Date();
today.setHours(0, 0, 0, 0);
const dateKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fmtDate = value => new Date(`${value}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const escapeHtml = text => String(text).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
let toastTimer;
function toast(message) { const el = $('#toast'); el.textContent = message; el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2600); }
async function api(url, options = {}) {
  const response = await fetch(url, { ...options, headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers } });
  if (!response.ok) { const data = await response.json().catch(() => ({})); throw new Error(data.error || 'Something went wrong. Please try again.'); }
  return response.status === 204 ? null : response.json();
}
function dueText(task) {
  if (task.done) return 'Completed';
  const due = new Date(`${task.dueDate}T00:00:00`); const delta = Math.round((due - today) / 86400000);
  if (delta < 0) return `${Math.abs(delta)}d overdue`;
  if (delta === 0) return 'Due today';
  if (delta === 1) return 'Due tomorrow';
  return `Due ${fmtDate(task.dueDate)}`;
}
function render() {
  const active = state.tasks.filter(t => !t.done); const completed = state.tasks.filter(t => t.done);
  $('#totalStat').textContent = active.length; $('#doneStat').textContent = completed.length; $('#navCount').textContent = active.length;
  const end = new Date(today); end.setDate(end.getDate() + 7);
  const upcoming = active.filter(t => { const due = new Date(`${t.dueDate}T00:00:00`); return due >= today && due <= end; });
  $('#upcomingStat').textContent = upcoming.length;
  $('#allCount').textContent = state.tasks.length; $('#activeCount').textContent = active.length; $('#doneCount').textContent = completed.length;
  const weekTasks = state.tasks.filter(t => { const due = new Date(`${t.dueDate}T00:00:00`); return due >= today && due <= end; });
  const weekDone = weekTasks.filter(t => t.done).length; const percent = weekTasks.length ? Math.round(weekDone / weekTasks.length * 100) : 0;
  $('#weekPercent').textContent = `${percent}%`; $('#weekProgress').style.background = `conic-gradient(#729278 ${percent * 3.6}deg,#eef0e9 0deg)`;
  $('#weekBarFill').style.width = `${percent}%`; $('#weekDone').textContent = `${weekDone} done`; $('#weekTotal').textContent = `${weekTasks.length} due this week`;
  $('#weekTitle').textContent = weekTasks.length ? (weekDone === weekTasks.length ? 'Look at you go!' : `${weekTasks.length - weekDone} to take on`) : 'Fresh start';
  $('#weekCopy').textContent = weekTasks.length ? (weekDone === weekTasks.length ? 'You have cleared your week.' : 'A little at a time is plenty.') : 'Your week is a blank page.';
  let list = state.tasks.filter(t => state.filter === 'all' || (state.filter === 'active' ? !t.done : t.done));
  list.sort((a, b) => a.dueDate.localeCompare(b.dueDate) * (state.sortDescending ? -1 : 1));
  const container = $('#taskList');
  if (!list.length) {
    const msg = state.filter === 'done' ? ['Nothing completed just yet', 'Finish an assignment and it will show up here.'] : ['Your list is clear', 'Add an assignment when you have something to work on.'];
    container.innerHTML = `<div class="empty-state"><div class="empty-icon">✳</div><strong>${msg[0]}</strong><p>${msg[1]}</p></div>`;
    return;
  }
  container.innerHTML = list.map(task => `<div class="task-row ${task.done ? 'completed' : ''}"><button class="check-button" data-toggle="${task.id}" aria-label="Mark ${escapeHtml(task.title)} ${task.done ? 'to do' : 'done'}">${task.done ? '✓' : ''}</button><div class="task-main"><div class="task-title">${escapeHtml(task.title)}</div><div class="task-meta"><span class="course-tag">${escapeHtml(task.course)}</span><span class="due-label">◷ ${dueText(task)}</span></div></div><div class="task-tail"><span class="priority ${task.priority.toLowerCase()}">${task.priority}</span><button class="delete-task" data-delete="${task.id}" aria-label="Delete ${escapeHtml(task.title)}">×</button></div></div>`).join('');
}
async function loadTasks() { try { state.tasks = await api('/api/tasks'); render(); } catch (err) { toast(err.message); } }
function showView(view) {
  const assistant = view === 'assistant'; $('#overviewPage').classList.toggle('hidden', assistant); $('#assistantPage').classList.toggle('hidden', !assistant);
  $('#breadcrumbPage').textContent = assistant ? 'Study assistant' : (view === 'assignments' ? 'Assignments' : 'Overview');
  $$('.nav-link').forEach(link => link.classList.toggle('active', link.dataset.view === view || (!assistant && view !== 'assignments' && link.dataset.view === 'overview')));
  $('#sidebar').classList.remove('open'); if (assistant) $('#chatInput').focus();
}
function addMessage(role, text, extra = false) {
  const messages = $('#messages'); const item = document.createElement('div'); item.className = `message ${role === 'user' ? 'user-message' : 'assistant-message'}`;
  const avatar = role === 'user' ? 'S' : '✳';
  item.innerHTML = `<div class="message-avatar">${avatar}</div><div class="bubble">${escapeHtml(text).replace(/\n/g, '<br>')}${extra ? '<div class="suggestion-row"><button class="suggestion">Help me make a study plan</button><button class="suggestion">Explain a tricky topic</button></div>' : ''}</div>`;
  messages.append(item); messages.scrollTop = messages.scrollHeight; return item;
}
async function sendChat(text) {
  if (state.busy || !text.trim()) return;
  state.busy = true; addMessage('user', text); const pending = addMessage('assistant', ''); pending.querySelector('.bubble').innerHTML = '<span class="typing"><i></i><i></i><i></i></span>';
  $('#chatInput').value = ''; $('#sendButton')?.setAttribute('disabled', '');
  try {
    const result = await api('/api/chat', { method: 'POST', body: JSON.stringify({ message: text, history: state.history }) });
    pending.querySelector('.bubble').textContent = result.reply; state.history.push({ role: 'user', content: text }, { role: 'assistant', content: result.reply }); state.history = state.history.slice(-8);
  } catch (err) { pending.querySelector('.bubble').textContent = err.message; }
  state.busy = false; $('#sendButton')?.removeAttribute('disabled'); $('#chatInput').focus(); $('#messages').scrollTop = $('#messages').scrollHeight;
}
$('#todayLabel').textContent = today.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
$('#dateDisplay').textContent = today.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
api('/api/status').then(status => {
  if (status.storage === 'demo') {
    $('#todayLabel').textContent = 'Demo preview';
    $('.today-pill').title = 'Assignments are temporary until Supabase credentials are configured.';
    $('#footerMessage').textContent = 'Demo preview · assignments reset when the server restarts.';
  }
}).catch(() => {});
$$('.nav-link').forEach(link => link.addEventListener('click', event => { event.preventDefault(); showView(link.dataset.view); }));
$('#openAssistant').addEventListener('click', () => showView('assistant'));
$('#backOverview').addEventListener('click', () => showView('overview'));
$('#focusBtn').addEventListener('click', () => { const task = state.tasks.find(t => !t.done); if (task) toast(`Start small: ${task.title}`); else { $('#taskDialog').showModal(); $('#taskTitle').focus(); } });
$('#menuBtn').addEventListener('click', () => $('#sidebar').classList.toggle('open'));
$('#addButton').addEventListener('click', () => { $('#taskForm').reset(); $('#taskDue').value = dateKey(today); $('#taskDialog').showModal(); $('#taskTitle').focus(); });
$('#cancelDialog').addEventListener('click', () => $('#taskDialog').close());
$('#taskForm').addEventListener('submit', async event => {
  event.preventDefault(); const form = new FormData(event.currentTarget);
  try { await api('/api/tasks', { method: 'POST', body: JSON.stringify(Object.fromEntries(form)) }); $('#taskDialog').close(); toast('Assignment added. You’ve got this.'); await loadTasks(); }
  catch (err) { toast(err.message); }
});
$$('.filter-tab').forEach(btn => btn.addEventListener('click', () => { state.filter = btn.dataset.filter; $$('.filter-tab').forEach(tab => tab.classList.toggle('selected', tab === btn)); render(); }));
$('#sortButton').addEventListener('click', event => { state.sortDescending = !state.sortDescending; event.currentTarget.innerHTML = `${state.sortDescending ? 'Latest first' : 'Due date'} <span>⌄</span>`; render(); });
$('#taskList').addEventListener('click', async event => {
  const toggle = event.target.closest('[data-toggle]'); const remove = event.target.closest('[data-delete]');
  try {
    if (toggle) { const task = state.tasks.find(t => t.id === Number(toggle.dataset.toggle)); await api(`/api/tasks/${task.id}`, { method: 'PATCH', body: JSON.stringify({ done: !task.done }) }); await loadTasks(); }
    if (remove) { await api(`/api/tasks/${remove.dataset.delete}`, { method: 'DELETE' }); toast('Assignment removed.'); await loadTasks(); }
  } catch (err) { toast(err.message); }
});
$('#chatForm').addEventListener('submit', event => { event.preventDefault(); sendChat($('#chatInput').value); });
$('#chatInput').addEventListener('keydown', event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); $('#chatForm').requestSubmit(); } });
$('#messages').addEventListener('click', event => { const suggestion = event.target.closest('.suggestion'); if (suggestion) sendChat(suggestion.textContent); });
$('#clearChat').addEventListener('click', () => { state.history = []; $('#messages').innerHTML = '<div class="message assistant-message"><div class="message-avatar">✳</div><div class="bubble">Hey there! What are you working on today? We can break a big task into smaller steps, review a topic, or make a study plan together.<div class="suggestion-row"><button class="suggestion">Help me make a study plan</button><button class="suggestion">Explain a tricky topic</button></div></div></div>'; });
loadTasks();
