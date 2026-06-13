# FoodExpress Admin Dashboard

A modern, responsive Admin Dashboard for the WhatsApp Ordering Platform built using Next.js 15, Tailwind CSS, and shadcn/ui.

## Tech Stack
* **Framework:** Next.js (App Router)
* **Language:** TypeScript
* **Styling:** Tailwind CSS + shadcn/ui
* **Charts:** Recharts
* **Icons:** Lucide React
* **State Management:** React Hooks + `api` client

## Setup Instructions

1. Ensure the backend server (`localhost:3000`) is running.
2. In this directory (`admin-dashboard`), install dependencies:
   ```bash
   npm install
   ```
3. Run the development server:
   ```bash
   npm run dev
   ```
4. Access the dashboard at `http://localhost:3001` (if the backend is on 3000).

## Environment Variables
Ensure you have an `.env.local` file with the following variables:
```env
NEXT_PUBLIC_API_URL=http://localhost:3000
NEXT_PUBLIC_ADMIN_API_KEY=your-admin-api-key-from-backend
```
