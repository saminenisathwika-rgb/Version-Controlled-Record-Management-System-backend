# Version-Controlled Record Management System — Backend

**FSD-43 | T.I.M.E. Placement Training**

## 1. Project Overview
REST API that stores records with full version history. Every update creates a **new version**; older versions become **read-only** and can never be modified or deleted. Only the latest version of a record is editable. All data lives in **MongoDB**, access is protected with **JWT** and **role-based access control**.

## 2. Tech Stack
- Node.js (>= 18), Express 4
- MongoDB + Mongoose 8
- JSON Web Tokens (`jsonwebtoken`), `bcryptjs` for password hashing
- `dotenv` for environment variables, `cors`, `morgan`

## 3. User Roles & Permissions
| Action | EDITOR | VIEWER |
|---|:-:|:-:|
| Register / Login | ✅ | ✅ |
| Create record | ✅ | ❌ |
| Update record (creates new version) | ✅ | ❌ |
| View records | ✅ | ✅ |
| View version history | ✅ | ✅ |

## 4. How Versioning Works
- `Record` stores only `latestVersion` (a pointer). Content of every version is a separate document in `recordversions`.
- `PUT /api/records/:id` never edits data in place: it inserts version `n+1` and moves the pointer.
- **Immutability is enforced in the model** (`RecordVersion` pre-hooks reject `save` on existing docs, all update/replace/delete queries) and at the API level (`PUT/PATCH/DELETE /versions/:n` always return 403/405).
- Unique index on `(record, versionNumber)` prevents duplicate versions under concurrent updates.
- Optional `baseVersion` in the update body: if it isn't the latest, API returns **409**.
- Every version response contains `isLatest` and `editable` flags.

## 5. API Endpoints
Base URL: `/api`. All endpoints except register/login/health need header `Authorization: Bearer <token>`.

### Auth
| Method | Endpoint | Body | Access |
|---|---|---|---|
| POST | `/auth/register` | `name, email, password, role (EDITOR/VIEWER)` | Public |
| POST | `/auth/login` | `email, password` | Public |
| GET | `/auth/me` | – | Any logged-in user |

### Records
| Method | Endpoint | Description | Access |
|---|---|---|---|
| POST | `/records` | Create record (version 1). Body: `title, description, category` | EDITOR |
| GET | `/records` | List all records (latest version of each) | EDITOR, VIEWER |
| GET | `/records/:id` | Get latest version | EDITOR, VIEWER |
| PUT | `/records/:id` | Update → creates new version. Body: any of `title, description, category`, optional `changeNote`, `baseVersion` | EDITOR |
| GET | `/records/:id/versions` | Version history, ordered v1 → vN | EDITOR, VIEWER |
| GET | `/records/:id/versions/:n` | One specific version | EDITOR, VIEWER |
| PUT / PATCH / DELETE | `/records/:id/versions/:n` | Always rejected (old version → 403, latest → 405 "use PUT /records/:id") | EDITOR |

### Misc
`GET /api/health` → server + database status.

## 6. Database Schema (MongoDB collections)
**users**
```
{ _id, name, email (unique), password (bcrypt hash), role: "EDITOR" | "VIEWER", createdAt, updatedAt }
```
**records**
```
{ _id, latestVersion: Number, createdBy: ObjectId(User), createdAt, updatedAt }
```
**recordversions**
```
{ _id, record: ObjectId(Record), versionNumber: Number, title, description, category,
  changeNote, createdBy: ObjectId(User), createdAt (= version timestamp) }
unique index: { record: 1, versionNumber: 1 }
```

## 7. Run Locally
```bash
git clone <your-repo-url>
cd fsd43-backend
npm install
cp .env.example .env      # then edit values (Windows: copy .env.example .env)
npm run dev               # or: npm start
```
`.env` values:
```
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/version_records   # or MongoDB Atlas URI
JWT_SECRET=some_long_random_string
JWT_EXPIRES_IN=1d
CLIENT_ORIGIN=http://localhost:5173
```
Check: open `http://localhost:5000/api/health` → `"database": "connected"`.

### Quick test (curl)
```bash
# register editor + login
curl -X POST localhost:5000/api/auth/register -H "Content-Type: application/json" \
  -d '{"name":"Editor","email":"editor@test.com","password":"123456","role":"EDITOR"}'

# create record (use token from above)
curl -X POST localhost:5000/api/records -H "Content-Type: application/json" -H "Authorization: Bearer TOKEN" \
  -d '{"title":"Policy Doc","description":"first draft","category":"Legal"}'

# update -> creates v2
curl -X PUT localhost:5000/api/records/RECORD_ID -H "Content-Type: application/json" -H "Authorization: Bearer TOKEN" \
  -d '{"description":"second draft","changeNote":"edited description"}'

# history
curl localhost:5000/api/records/RECORD_ID/versions -H "Authorization: Bearer TOKEN"

# try to edit old version -> 403
curl -X PUT localhost:5000/api/records/RECORD_ID/versions/1 -H "Content-Type: application/json" -H "Authorization: Bearer TOKEN" -d '{"title":"hack"}'
```

## 8. Deployment (Render + MongoDB Atlas)
1. MongoDB Atlas → create free cluster → Database Access user → Network Access allow `0.0.0.0/0` → copy connection string.
2. Push code to GitHub.
3. Render → New **Web Service** → select repo → Build: `npm install` → Start: `npm start`.
4. Add environment variables: `MONGO_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `CLIENT_ORIGIN` (your frontend URL).

## 9. Live Links
- Frontend: _add link_
- Backend: _add link_
- GitHub: _add link_

_Prepared for FSD-43 — Version-Controlled Record Management System._

## Live Links
- Backend: https://version-controlled-record-management.onrender.com