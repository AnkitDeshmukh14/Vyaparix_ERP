# Vyaparix Mobile ERP (Root Monorepo)

Unified multi-shop Wholesale & Retail Mobile Parts + Repairing Business Management Software.

## Folder Structure

- `backend/` — Common **Node.js + Express + MySQL 8.0** REST API (`/api/v1`) shared by both Website and Mobile App.
- `web/` — **React + Vite + Redux Toolkit + Tailwind CSS** Desktop/Web Application.
- `mobile/` — **React Native (Expo)** Mobile App starter wired to the same `/api/v1` Backend.

## Quick Commands (from Root Folder)

```bash
# 1. Initialize & Seed MySQL Database (vyaparix_erp)
npm run init:db

# 2. Start Common Backend Server (http://localhost:5000)
npm run dev:backend

# 3. Start Web App (http://localhost:5173)
npm run dev:web

# 4. Build Web Production Bundle
npm run build:web
```

## Mobile App Setup (`mobile/`)

```bash
cd mobile
npm install
# Copy .env.example to .env and set your PC LAN IP (e.g. http://192.168.1.5:5000/api/v1)
npx expo start
```
Scan the QR code using the **Expo Go** app on Android or iOS.
