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

**Base URL:** `https://version-controlled-record-management.onrender.com`

Protected endpoints need the header `Authorization: Bearer <token>`. Bodies are JSON.

| # | Method | Endpoint | Access | Purpose | Success |
|---|---|---|---|---|---|
| 1 | GET | `/api/health` | Public | Server and database status | 200 |
| 2 | POST | `/api/auth/register` | Public | Register a user | 201 |
| 3 | POST | `/api/auth/login` | Public | Log in, get JWT | 200 |
| 4 | GET | `/api/auth/me` | Logged in | Current user | 200 |
| 5 | POST | `/api/records` | EDITOR | Create record (version 1) | 201 |
| 6 | GET | `/api/records` | EDITOR, VIEWER | List records (latest version of each) | 200 |
| 7 | GET | `/api/records/:id` | EDITOR, VIEWER | Latest version of one record | 200 |
| 8 | PUT | `/api/records/:id` | EDITOR | Update (creates a new version) | 200 |
| 9 | GET | `/api/records/:id/versions` | EDITOR, VIEWER | Version history, v1 to latest | 200 |
| 10 | GET | `/api/records/:id/versions/:versionNumber` | EDITOR, VIEWER | One specific version | 200 |
| 11 | PUT | `/api/records/:id/versions/:versionNumber` | EDITOR | Always rejected | 403 / 405 |
| 12 | PATCH | `/api/records/:id/versions/:versionNumber` | EDITOR | Always rejected | 403 / 405 |
| 13 | DELETE | `/api/records/:id/versions/:versionNumber` | EDITOR | Always rejected | 403 |

For 11 and 12, an old version returns 403 and the latest version returns 405 (use endpoint 8).

### Request bodies

**Register** (`role` is `EDITOR` or `VIEWER`, default `VIEWER`; password needs 6+ characters)
```json
{ "name": "Editor One", "email": "editor@test.com", "password": "123456", "role": "EDITOR" }
```

**Login**
```json
{ "email": "editor@test.com", "password": "123456" }
```

**Create record** (`title` is required, `changeNote` is optional)
```json
{ "title": "Policy Document", "description": "First draft", "category": "Legal" }
```

**Update record** (send only the fields to change; `changeNote` and `baseVersion` are optional)
```json
{ "description": "Second draft", "changeNote": "Edited description", "baseVersion": 1 }
```

### Sample responses

Register and login
```json
{ "success": true, "token": "<jwt>", "user": { "id": "...", "name": "Editor One", "email": "editor@test.com", "role": "EDITOR" } }
```

Create record
```json
{ "success": true, "record": { "recordId": "...", "versionNumber": 1, "title": "Policy Document", "description": "First draft", "category": "Legal", "changeNote": "Initial version", "createdBy": "...", "timestamp": "...", "isLatest": true, "editable": true, "totalVersions": 1 } }
```

Editing an old version
```json
{ "success": false, "message": "Version 1 is read-only. Only the latest version (v2) can be edited." }
```

### Error codes

| Code | Meaning |
|---|---|
| 400 | Missing or invalid input, or no changes in an update |
| 401 | Token missing, invalid or expired; wrong login details |
| 403 | Role not allowed, or old version is read-only |
| 404 | Record, version or route not found |
| 405 | Direct overwrite of the latest stored version |
| 409 | Email already registered, or `baseVersion` is not the latest |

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
git clone https://github.com/saminenisathwika-rgb/Version-Controlled-Record-Management-System-backend.git
cd Version-Controlled-Record-Management-System-backend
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
- Backend: https://version-controlled-record-management.onrender.com
- Frontend: https://version-controlled-record-management-wi0t.onrender.com
