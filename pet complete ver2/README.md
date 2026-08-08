## Personal Expense Tracker

Full‑stack app:
- Frontend: React + Tailwind CSS + Chart.js
- Backend: Node.js + Express.js
- Database: PostgreSQL with Prisma ORM

### Features
- Authentication: Sign up and log in (JWT)
- Add daily expenses via a simple form
- Set a monthly spending limit
- Automatic alert on the frontend when the limit is exceeded
- Category-wise distribution of spendings (Pie chart)

### Prerequisites
- Node.js 18+
- PostgreSQL 13+

### Setup
1) Create a PostgreSQL database:
```
createdb expense_tracker
```

2) Configure backend environment variables by creating `backend/.env`:
```
DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/expense_tracker?schema=public"
JWT_SECRET="your_jwt_secret_here_change_me"
PORT=4000
```

3) Install backend dependencies and set up Prisma:
```
cd backend
npm install
npx prisma generate
npx prisma migrate dev --name init
npm run seed
npm run dev
```
The server will run at `http://localhost:4000`.

4) Configure frontend:
Create `frontend/.env` (optional) to point to the API (defaults to `http://localhost:4000/api`):
```
VITE_API_URL=http://localhost:4000/api
```

5) Install and run frontend:
```
cd ../frontend
npm install
npm run dev
```
The app will run at `http://localhost:5173`.

### Notes
- Amounts are stored in cents to avoid floating-point issues.
- Default categories include FOOD, TRANSPORT, RENT, ENTERTAINMENT, UTILITIES, HEALTH, SHOPPING, OTHER.
- The alert for exceeding the monthly limit is triggered after creating an expense when the new monthly total surpasses the configured limit.



