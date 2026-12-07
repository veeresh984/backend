# Appointment Booking System

Backend API for a user-owned appointment booking system using Node.js, Express, TypeScript, MongoDB, and Mongoose.

## Requirements

- Node.js 20 or newer
- MongoDB connection string (local or hosted)

## Configure and run the backend

From the project root in Windows PowerShell:

```powershell
npm install
```

Create or update `.env` in the project root:

```dotenv
PORT=8000
MONGO_URI=<your MongoDB connection string>
JWT_SECRET=<a long, random secret>
```

Keep `.env` private and do not share or commit its values.

Start the development server:

```powershell
npm run dev
```

The API listens at `http://localhost:8000`. Check `http://localhost:8000/health` for the backend health response.

Build and run the compiled backend:

```powershell
npm run build
npm start
```

## Frontend

The React, TypeScript, Vite, Tailwind CSS, and Axios client lives in `frontend/`. Keep the backend running in one terminal. In a second PowerShell terminal from the project root, copy the frontend API URL example if you do not already have a frontend `.env`:

```powershell
if (-not (Test-Path .\frontend\.env)) {
    Copy-Item .\frontend\.env.example .\frontend\.env
}
Set-Location .\frontend
npm install
npm run dev
```

Vite prints the local frontend URL when it starts. `VITE_API_BASE_URL` points the client to the backend (default `http://localhost:8000`). The client includes the landing page, registration and login, a protected dashboard, live appointment availability and booking, appointment search/status/date filters and pagination, appointment details, editing and cancellation, and a read-only profile page. JWTs are kept in browser session storage and cleared on sign-out or token expiry.

To create a production frontend bundle, run from the project root:

```powershell
Set-Location .\frontend
npm run build
```

## Authentication

Register with `POST /api/auth/register` to create an account and receive a JWT immediately. Existing users can log in with `POST /api/auth/login`. Send the JWT on protected requests:

```http
Authorization: Bearer <token>
```

| Method | Endpoint | Purpose | Auth |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | Register a user and receive a JWT | No |
| POST | `/api/auth/login` | Log in and receive a JWT | No |
| GET | `/api/auth/profile` | Get the logged-in user's profile | Yes |

Passwords must be at least eight characters. Registration normalizes email addresses and hashes passwords before storing them.

## Appointment API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | `/api/appointments` | Book an appointment |
| GET | `/api/appointments` | List the logged-in user's appointments |
| GET | `/api/appointments/available-slots?date=YYYY-MM-DD` | Get available slots for a date |
| GET | `/api/appointments/:id` | Get one appointment owned by the user |
| PUT | `/api/appointments/:id` | Update an active appointment |
| PATCH | `/api/appointments/:id/cancel` | Cancel an active appointment |

All appointment endpoints require a JWT. Booking and update requests require:

```json
{
  "title": "Consultation",
  "date": "YYYY-MM-DD",
  "time": "HH:mm"
}
```

The configured schedule is Monday to Friday, 09:00–17:00, in the `Asia/Kolkata` timezone. Slots are 30 minutes long; the closing time is exclusive. Date values are calendar dates, and times are interpreted in the configured timezone.

Appointment list filters are optional:

```text
GET /api/appointments?search=consultation&status=pending&date=YYYY-MM-DD&page=1&limit=10
```

- `search`: case-insensitive title search (also accepted as `q`)
- `status`: `pending`, `confirmed`, `cancelled`, or `completed`
- `date`: exact calendar date in `YYYY-MM-DD` format
- `page`: positive page number (default `1`)
- `limit`: page size from `1` to `100` (default `10`)

List responses contain `appointments` and pagination metadata. Error responses include `success: false` and a human-readable `message`.

The database enforces a unique index on date and time for active (`pending` or `confirmed`) appointments. This prevents simultaneous requests from claiming the same slot. Cancelled appointments release their slots.

## API testing with Postman

1. Start the backend and confirm `http://localhost:8000/health` responds.
2. In Postman, choose **Import** and select `postman/AppointmentBooking.postman_collection.json`.
3. Before running the collection, set fresh unique values for `email` and `secondEmail`, plus suitable passwords. The sample values are placeholders.
4. Run requests in collection order. The login requests save tokens, the available-slots request chooses a slot, and the booking request saves the appointment ID for later requests.
5. To rerun it, use new email addresses and clear `appointmentDate`, `appointmentTime`, `appointmentId`, `token`, and `secondToken` so the collection initializes fresh values.
6. Use a test database: running the collection creates user accounts and appointments, and there is no delete endpoint to remove them automatically.

The collection includes registration/login, profile, available slots, appointment CRUD/cancellation, filtering and pagination, duplicate-slot rejection, past/invalid booking rejection, authentication, and ownership checks.
