require('dotenv').config();
const express = require('express');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const app = express();
const port = process.env.PORT || 3000;
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabase = supabaseUrl && supabaseServiceKey
  ? createClient(supabaseUrl, supabaseServiceKey, { auth: { autoRefreshToken: false, persistSession: false } })
  : null;
const today = new Date();
const day = offset => { const value = new Date(today); value.setDate(value.getDate() + offset); return value.toISOString().slice(0, 10); };
let demoId = 5;
const demoTasks = [
  { id: 1, title: 'Read chapter 4 and make notes', course: 'Biology', due_date: day(2), priority: 'High', done: false },
  { id: 2, title: 'Finish quadratic equations worksheet', course: 'Mathematics', due_date: day(4), priority: 'Medium', done: false },
  { id: 3, title: 'Prepare presentation outline', course: 'History', due_date: day(9), priority: 'Low', done: false },
  { id: 4, title: 'Review vocabulary set 8', course: 'English', due_date: day(0), priority: 'Medium', done: true }
];
app.use(express.json({ limit: '32kb' }));
app.use(express.static(path.join(__dirname, 'public')));

function record(row) {
  return { id: row.id, title: row.title, course: row.course, dueDate: row.due_date, priority: row.priority, done: row.done, createdAt: row.created_at };
}
function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}
function dbError(res, error) {
  console.error('Supabase request failed:', error.message);
  return res.status(500).json({ error: 'Could not save your assignments. Check the Supabase table setup and try again.' });
}

app.get('/api/status', (req, res) => res.json({ storage: supabase ? 'supabase' : 'demo' }));
app.get('/api/tasks', async (req, res) => {
  if (!supabase) return res.json(demoTasks.map(record).sort((a, b) => Number(a.done) - Number(b.done) || a.dueDate.localeCompare(b.dueDate)));
  const { data, error } = await supabase.from('tasks').select('*').order('done', { ascending: true }).order('due_date', { ascending: true }).order('id', { ascending: false });
  if (error) return dbError(res, error);
  res.json(data.map(record));
});
app.post('/api/tasks', async (req, res) => {
  const { title, course, dueDate, priority = 'Medium' } = req.body || {};
  if (typeof title !== 'string' || !title.trim() || title.length > 120) return res.status(400).json({ error: 'Add a title (up to 120 characters).' });
  if (typeof course !== 'string' || !course.trim() || course.length > 60) return res.status(400).json({ error: 'Add a course name (up to 60 characters).' });
  if (!validDate(dueDate)) return res.status(400).json({ error: 'Choose a valid due date.' });
  if (!['Low', 'Medium', 'High'].includes(priority)) return res.status(400).json({ error: 'Choose a valid priority.' });
  if (!supabase) {
    const task = { id: demoId++, title: title.trim(), course: course.trim(), due_date: dueDate, priority, done: false, created_at: new Date().toISOString() };
    demoTasks.push(task);
    return res.status(201).json(record(task));
  }
  const { data, error } = await supabase.from('tasks').insert({ title: title.trim(), course: course.trim(), due_date: dueDate, priority }).select('*').single();
  if (error) return dbError(res, error);
  res.status(201).json(record(data));
});
app.patch('/api/tasks/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid task id.' });
  if (typeof req.body.done !== 'boolean') return res.status(400).json({ error: 'A done status is required.' });
  if (!supabase) {
    const task = demoTasks.find(item => item.id === id);
    if (!task) return res.status(404).json({ error: 'Task not found.' });
    task.done = req.body.done;
    return res.json(record(task));
  }
  const { data, error } = await supabase.from('tasks').update({ done: req.body.done }).eq('id', id).select('*').maybeSingle();
  if (error) return dbError(res, error);
  if (!data) return res.status(404).json({ error: 'Task not found.' });
  res.json(record(data));
});
app.delete('/api/tasks/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid task id.' });
  if (!supabase) {
    const index = demoTasks.findIndex(item => item.id === id);
    if (index < 0) return res.status(404).json({ error: 'Task not found.' });
    demoTasks.splice(index, 1);
    return res.status(204).end();
  }
  const { data, error } = await supabase.from('tasks').delete().eq('id', id).select('id').maybeSingle();
  if (error) return dbError(res, error);
  if (!data) return res.status(404).json({ error: 'Task not found.' });
  res.status(204).end();
});
app.post('/api/chat', async (req, res) => {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) return res.status(503).json({ error: 'The study assistant needs an OpenRouter API key. Add OPENROUTER_API_KEY to the server environment.' });
  const message = typeof req.body.message === 'string' ? req.body.message.trim() : '';
  if (!message || message.length > 2000) return res.status(400).json({ error: 'Enter a message up to 2,000 characters.' });
  const history = Array.isArray(req.body.history) ? req.body.history.slice(-8).filter(m => m && ['user', 'assistant'].includes(m.role) && typeof m.content === 'string').map(m => ({ role: m.role, content: m.content.slice(0, 2000) })) : [];
  try {
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST', headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', 'HTTP-Referer': process.env.APP_URL || `http://localhost:${port}`, 'X-Title': 'StudyFlow' },
      body: JSON.stringify({ model: process.env.OPENROUTER_MODEL || 'openai/gpt-4o-mini', messages: [{ role: 'system', content: 'You are StudyFlow, a friendly study coach. Help students understand ideas, plan work, and learn step by step. Be concise, encouraging, and age appropriate. Never do harmful or dishonest work.' }, ...history, { role: 'user', content: message }], temperature: 0.65, max_tokens: 500 })
    });
    const payload = await response.json();
    if (!response.ok) return res.status(502).json({ error: payload.error?.message || 'The AI service could not answer right now.' });
    res.json({ reply: payload.choices?.[0]?.message?.content || 'I could not form a reply. Please try again.' });
  } catch { res.status(502).json({ error: 'Could not connect to the AI service. Try again in a moment.' }); }
});
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.listen(port, () => console.log(`StudyFlow is running on port ${port}`));
