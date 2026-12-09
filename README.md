# CampusHiram

CampusHiram is a web-based rental platform exclusively designed for Rizal Technological
University (RTU) students. It provides a convenient way to borrow and lend items within the
campus instead of purchasing things they may only need temporarily. Through the website,
students can browse item categories, search for available items, view rental prices, and book
items for their preferred rental period. They can also offer their own belongings for rent by
uploading item details and setting their preferred prices. The system also includes notifications
and messaging features to provide booking updates and help students arrange meetups inside
the campus.

## Requirements

- Node.js 20 or newer
- MariaDB 10.5 or newer

## Local setup

1. Install the project dependencies:

   ```powershell
   npm install
   ```

2. Copy `.env.example` to `.env`. For this local school project, use your
   existing MariaDB administrator credentials (commonly `root`) for
   `DB_USER` and `DB_PASSWORD`; no separate application account is needed.
   Set a unique `JWT_SECRET` of at least 32 characters. For development, the
   API returns verification codes in the registration/resend response. To send
   email, configure all required SMTP settings.

3. Start the server:

   ```powershell
   npm start
   ```

   The site is available at `http://localhost:3000`. Use this URL instead of
   opening the HTML files directly so pages and uploaded images share the API's
   origin.

The server checks its MariaDB connection and JWT secret before listening.
`GET /api/health` reports API/database readiness.

## Tests

Run the database-independent validation tests with:

```powershell
npm test
```

Route integration tests require a running MariaDB database initialized with
`backend/schema.sql`.

## API overview

- `POST /api/auth/register`, `POST /api/auth/login`,
  `POST /api/auth/verify-email-code`, `POST /api/auth/resend-verification`,
  `GET /api/auth/me`
- `GET /api/items`, `GET /api/items/:id`, `POST /api/items/:id/reviews`
- `GET|POST /api/bookings`, `GET /api/bookings/my`,
  `PATCH /api/bookings/:reference/cancel`
- `GET|POST|PUT|PATCH|DELETE /api/lender/items`
- `GET /api/lender/bookings`, `PATCH /api/lender/bookings/:reference/status`,
  `POST /api/lender/bookings/:reference/issue`
- `POST /api/users/verification/registration-form`,
  `GET /api/lender/profile`, `GET /api/lender/overview`,
  `GET /api/lender/notifications`,
`PATCH /api/lender/notifications/:id/read`,
  `PATCH /api/lender/notifications/read-all`
- `GET /api/messages`, `POST /api/messages/:id`,
  `GET /api/lender/conversations`,
  `POST /api/lender/conversations/:id/messages`

Protected API routes require a bearer access token. Booking, listing, and
review actions also require a verified RTU email and a submitted registration
form. Messaging requires a verified RTU email.

## Uploaded files

Item images are stored under `assets/uploads/items` and served publicly.
Registration documents are stored under `backend/storage/verification` and are
not served as static files. Back up these directories along with the MariaDB
database as appropriate for the deployment.
