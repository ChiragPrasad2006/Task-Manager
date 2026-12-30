# Task Manager

I built this task manager as a full stack portfolio project to practice Django, PostgreSQL, Django REST Framework, and plain JavaScript without pulling in a frontend framework. You can create projects and tags, organize tasks by priority and due date, leave comments on tasks, and filter or search everything from one dashboard without full page reloads.

## Live demo

- App URL: https://web-production-d2c4cb35.up.railway.app
- API docs (Swagger): https://web-production-d2c4cb35.up.railway.app/api/docs/
- ReDoc: https://web-production-d2c4cb35.up.railway.app/api/redoc/
- Demo login: `demo` / `demo12345`

## What it does

Users register with Django's built in auth and get a private workspace backed by session cookies (nothing stored in `localStorage`). On the dashboard, stats update after every change from a single aggregated SQL query, and the sidebar lets you add or filter by projects and tags. Tasks support three statuses (`todo`, `in_progress`, `done`), integer priorities so sorting works properly in SQL, due dates with automatic overdue detection, and a comments modal.

Every query is scoped to the signed in user, and the task serializer rejects project or tag IDs that belong to someone else.

## Tech stack

- Backend: Django 5.2, Django REST Framework, `django-filter`, `drf-spectacular`
- Database: PostgreSQL (via `psycopg` v3 and `dj-database-url`)
- Frontend: Django templates, vanilla JavaScript (`fetch` with CSRF token header), plain CSS
- Static files and serving: WhiteNoise and Gunicorn

## Database schema

```mermaid
erDiagram
    USER ||--|| USER_PROFILE : has
    USER ||--o{ PROJECT : owns
    USER ||--o{ TAG : owns
    USER ||--o{ TASK : owns
    USER ||--o{ TASK_COMMENT : writes
    PROJECT ||--o{ TASK : groups
    TASK ||--o{ TASK_COMMENT : has
    TASK }o--o{ TAG : labeled_with

    USER_PROFILE {
        int id PK
        int user_id FK
        string display_name
        text bio
        string timezone
        datetime created_at
    }
    PROJECT {
        int id PK
        int owner_id FK
        string name
        text description
        string color
        datetime created_at
    }
    TAG {
        int id PK
        int owner_id FK
        string name
        string color
    }
    TASK {
        int id PK
        int owner_id FK
        int project_id FK
        string title
        text description
        string status
        int priority
        date due_date
        datetime created_at
        datetime updated_at
        datetime completed_at
    }
    TASK_COMMENT {
        int id PK
        int task_id FK
        int author_id FK
        text body
        datetime created_at
    }
```

`Project` and `Tag` both enforce a unique `(owner, name)` pair, so two different users can have a project with the same name while one user cannot duplicate theirs. `Task` stores only `status` as the source of truth and computes `is_overdue` as a property instead of keeping a redundant boolean column.

## Running it locally

Make sure PostgreSQL is running first, then create a database and user for the project:

```sql
CREATE DATABASE taskmanager_db;
CREATE USER taskuser WITH PASSWORD 'your_password' CREATEDB;
GRANT ALL PRIVILEGES ON DATABASE taskmanager_db TO taskuser;
\c taskmanager_db
GRANT ALL ON SCHEMA public TO taskuser;
ALTER DATABASE taskmanager_db OWNER TO taskuser;
```

Next, clone the repo, set up a virtual environment, and install the dependencies:

```powershell
git clone https://github.com/your-username/Task-Manager.git
cd Task-Manager
python -m venv venv
.\venv\Scripts\activate
pip install -r requirements.txt
```

Copy `.env.example` to `.env` and fill in your `SECRET_KEY` and `DATABASE_URL`:

```env
DEBUG=True
SECRET_KEY=replace-with-random-secret
ALLOWED_HOSTS=127.0.0.1,localhost
DATABASE_URL=postgresql://taskuser:your_password@127.0.0.1:5432/taskmanager_db
CSRF_TRUSTED_ORIGINS=http://127.0.0.1:8000
```

Run migrations, seed the sample account, and start the dev server:

```powershell
python manage.py migrate
python manage.py seed_demo
python manage.py runserver
```

`seed_demo` uses `get_or_create`, so running it again will not duplicate rows.

## API endpoints

All endpoints under `/api/` require an authenticated session cookie.

| Endpoint | Methods | Purpose |
| --- | --- | --- |
| `/api/tasks/` | GET, POST | List tasks (filtered, searched, ordered, paginated) or create a task |
| `/api/tasks/{id}/` | GET, PUT, PATCH, DELETE | Read, update, or delete one task |
| `/api/tasks/{id}/comments/` | GET, POST | List or add comments on a task |
| `/api/projects/` and `/{id}/` | GET, POST, PATCH, DELETE | Manage projects with task counts |
| `/api/tags/` and `/{id}/` | GET, POST, DELETE | Manage user tags |
| `/api/stats/` | GET | Aggregated counts for the dashboard |
| `/api/profile/` | GET, PATCH | Read or update the signed in user profile |
| `/api/schema/` | GET | OpenAPI 3 schema |
| `/api/docs/` | GET | Swagger UI |
| `/api/redoc/` | GET | ReDoc |

Example queries:

```text
GET /api/tasks/?status=todo&priority=3
GET /api/tasks/?overdue=true
GET /api/tasks/?project=1&tags=2
GET /api/tasks/?due_after=2026-12-01&due_before=2026-12-31
GET /api/tasks/?search=deploy&ordering=due_date&page=1
```

## Running the tests

Tests cover models (profile signal, unique constraints, `completed_at`, `is_overdue`), auth and ownership checks, API CRUD, filtering, comments, stats, and an `assertNumQueries` check to make sure the task list avoids N+1 queries.

```powershell
python manage.py test tasks
```

Latest run on PostgreSQL 19: `Ran 15 tests in 16.591s (OK)`.

## Screenshots

Add dashboard and Swagger UI screenshots here after deployment.
