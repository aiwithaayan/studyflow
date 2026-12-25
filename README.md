# StudyFlow

StudyFlow is a responsive assignment planner with an AI study companion. Students can organize schoolwork by subject, due date, and priority, track completed work, and ask the assistant for help planning or understanding a topic.

## Features

- Overview with assignment counts and a seven-day progress summary.
- Create, complete, filter, sort, and delete assignments.
- Supabase Postgres stores assignment data.
- OpenRouter-powered study assistant with short conversation context. Its key stays server-side.
- Responsive layout for desktop and mobile.

## Stack and architecture

- **Frontend:** semantic HTML, CSS, and browser JavaScript served by Express.
- **Backend:** Node.js and Express REST endpoints at `/api/tasks` and `/api/chat`.
- **Database:** Supabase Postgres through `@supabase/supabase-js`.
- **AI:** OpenRouter chat completions API, called only by the backend.

The browser calls the same-origin API. The backend validates and manages task records in the Supabase `public.tasks` table. Supabase row level security is enabled; the server uses the service role key, which must stay private. The chat endpoint sends a short recent conversation to OpenRouter. This MVP has no user login, so everyone using one deployment sees the same task list.

## Supabase setup

1. Create a Supabase project.
2. Run [`supabase/schema.sql`](supabase/schema.sql) in the Supabase SQL Editor.
3. Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in the server environment. Find the project URL and service role key in the Supabase project API settings. Never expose the service role key in browser code or commit it.

## Run locally

Requires Node.js 20 or newer.

```sh
npm install
npm start
```

Set the environment variables first. In PowerShell:

```powershell
$env:SUPABASE_URL = "https://your-project.supabase.co"
$env:SUPABASE_SERVICE_ROLE_KEY = "your-server-only-key"
$env:OPENROUTER_API_KEY = "your-openrouter-key"
$env:APP_URL = "http://localhost:3000"
npm start
```

`OPENROUTER_MODEL` is optional and defaults to `openai/gpt-4o-mini`.

## Deploy

The included `render.yaml` configures a Render Node web service. Create the Supabase table first, then set `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `OPENROUTER_API_KEY`, and `APP_URL` as host environment variables. Supabase stores persistent task data, so the web service does not need a local disk.

## API

- `GET /api/tasks` — list assignments.
- `POST /api/tasks` — create assignment (`title`, `course`, `dueDate` as `YYYY-MM-DD`, optional `priority`).
- `PATCH /api/tasks/:id` — update completion (`done` boolean).
- `DELETE /api/tasks/:id` — delete assignment.
- `POST /api/chat` — send `{ "message": "...", "history": [] }` to the study assistant.
