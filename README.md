# coachOS

A coaching institute management platform built with React, TypeScript, Tailwind CSS, and Supabase.

## Features

- **Dashboard** — overview of students, batches, fees, and attendance
- **Students** — manage student profiles and enrollment
- **Batches** — create and organise class batches
- **Attendance** — track daily attendance per batch
- **Fees** — fee plans, payment tracking, and overdue alerts
- **Parents** — parent profiles and WhatsApp opt-in
- **Notifications** — send notifications to parents/students
- **Staff** — manage teaching staff
- **Parent Portal** — shareable link for parents to view their child's progress
- **Import** — bulk import students via Excel
- **Onboarding** — first-run setup for a new institute

## Tech Stack

- **React 19** + TypeScript
- **Vite 7** for bundling
- **Tailwind CSS v4** + shadcn/ui components
- **Supabase** for auth and database
- **Wouter** for client-side routing
- **TanStack Query** for data fetching
- **Recharts** for charts
- **Framer Motion** for animations

## Getting Started

### Prerequisites

- Node.js 18+
- A [Supabase](https://supabase.com) project

### Setup

1. Clone the repo:
   ```bash
   git clone https://github.com/your-username/coachos.git
   cd coachos
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Configure environment variables:
   ```bash
   cp .env.example .env
   ```
   Fill in your Supabase project URL and anon key.

4. Start the dev server:
   ```bash
   npm run dev
   ```
   Open [http://localhost:5173](http://localhost:5173).

### Build for Production

```bash
npm run build
```

Output will be in the `dist/` folder — ready to deploy to Vercel, Netlify, or any static host.

## Environment Variables

| Variable | Description |
|---|---|
| `VITE_SUPABASE_URL` | Your Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Your Supabase anonymous/public key |

## Project Structure

```
src/
├── components/
│   ├── layout/       # Sidebar, bottom nav, page layout
│   └── ui/           # shadcn/ui component library
├── context/          # React context (institute, theme)
├── hooks/            # Custom hooks (students, batches, fees, …)
├── lib/              # Supabase client, utilities, Excel export
├── pages/            # One file per route/page
├── App.tsx           # Router and auth wrapper
├── main.tsx          # Entry point
└── index.css         # Global styles + Tailwind config
```
