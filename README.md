# Local Skill Development and Employment Portal

Employment listings, skill programs, role-based dashboards, and application workflows built with HTML, CSS, vanilla JavaScript, Bootstrap 5, Node.js, and Express. Supabase PostgreSQL stores portal data through the official `@supabase/supabase-js` server client. JWTs remain in secure httpOnly cookies and passwords are bcrypt-hashed.

## Windows / VS Code setup

1. Install Node.js 18 or newer and create a Supabase project at [supabase.com](https://supabase.com).
2. In the Supabase dashboard, open **SQL Editor**, paste and run [`supabase/schema.sql`](./supabase/schema.sql).
3. Copy `.env.example` to `.env`. Set:
   - `SUPABASE_URL` to the project URL.
   - `SUPABASE_SERVICE_ROLE_KEY` to the project's server-side service-role key.
   - `JWT_SECRET` to a long random secret. Generate one with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.
4. Keep `SUPABASE_SERVICE_ROLE_KEY` private: it belongs only in the backend `.env`. Never put it in `frontend/`, browser JavaScript, or a public repository. The frontend calls the Express API and never connects directly to Supabase.
5. In VS Code, open **Terminal > New Terminal**, then run:

   ```powershell
   npm install
   npm run seed          # optional sample listings and accounts
   npm run create-admin  # create the first administrator
   npm run dev
   ```

6. Open <http://localhost:5000>.

The seed script only replaces accounts with `@seed.example` emails. Set `SEED_PASSWORD` in `.env` to choose their password; otherwise it generates and prints one.

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Start Express with automatic restart |
| `npm start` | Start Express |
| `npm run seed` | Add or replace the sample accounts and portal content |
| `npm run create-admin` | Create or promote an administrator |
| `npm test` | Run API integration tests against a dedicated Supabase test project |

### Integration tests

Create a separate Supabase project for tests, run `supabase/schema.sql` there, then set `TEST_SUPABASE_URL` and `TEST_SUPABASE_SERVICE_ROLE_KEY` in `.env`. `npm test` clears the application tables in that test project before and after the API tests. Never point these test variables at a project containing data you need.

Without those two test-only variables, the integration suite is skipped. `npm run start` and `npm run dev` use `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.

## Roles and security

Student, Company CEO, HR Manager (invited by a CEO), Training Institute, and Admin. Admin accounts cannot self-register. The backend uses the server-only Supabase service-role key and enforces authorization in Express; row-level security is enabled on the tables with no public policies. Passwords are bcrypt-hashed, JWTs use httpOnly SameSite cookies, and resume downloads remain authorization-checked and private.
