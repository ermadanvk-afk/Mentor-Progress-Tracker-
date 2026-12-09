# Polestar Progress Tracker

Cross-platform web & mobile app (**React Native / Expo**) + **Python FastAPI** backend + **Neon PostgreSQL** database for managing the Polestar mentorship program (1 Coordinator, 10 Polestars, ~50 mentees).

## Project Structure

- `backend/` — Python FastAPI REST API, SQLAlchemy async models, Google OAuth + JWT auth, automated pytest suite.
- `frontend/` — React Native (Expo Router + React Native Web) app for both mobile (Android/iOS) and web browsers.

---

## 1. Local Development

### Backend (FastAPI)
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```
Run backend tests:
```bash
python -m pytest -v
```

### Frontend (Expo Web + Mobile)
```bash
cd frontend
npm install
cp .env.example .env
npx expo start --web
```
Scan the QR code with **Expo Go** on Android/iOS to test on your phone, or open the web URL in your browser.

---

## 2. Free-Tier Persistent Hosting Setup

### Database: Neon (Serverless PostgreSQL)
1. Create a free project at [neon.tech](https://neon.tech) (0.5 GB storage, never pauses permanently).
2. Copy the connection string and set `DATABASE_URL` in your backend environment:
   ```
   postgresql+asyncpg://<user>:<password>@<host>/<db>?ssl=require
   ```

### Backend: Koyeb (Free Always-On Nano Service) or Vercel
1. Push `polestar-tracker/backend` to GitHub.
2. On [koyeb.com](https://www.koyeb.com), create a Web Service from GitHub using `backend/Dockerfile` (port `8000`).
3. Set environment variables:
   - `DATABASE_URL` (Neon URL)
   - `ADMIN_EMAIL` (your Coordinator Gmail)
   - `GOOGLE_CLIENT_IDS` (your Google OAuth Client ID)
   - `JWT_SECRET` (random 32+ char secret)
   - `CORS_ORIGINS` (your deployed frontend URL, e.g. `https://polestar-tracker.pages.dev`)
   - `DEV_AUTH_BYPASS=false`

### Frontend: Cloudflare Pages or Vercel (Static Expo Web)
1. Build static web bundle:
   ```bash
   cd frontend
   npm run build:web
   ```
2. Deploy `frontend/dist` to **Cloudflare Pages** or **Vercel** with:
   - `EXPO_PUBLIC_API_URL=https://your-backend.koyeb.app`
   - `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=your-client-id.apps.googleusercontent.com`
   - `EXPO_PUBLIC_DEV_AUTH=false`

### Google OAuth Setup
1. In [Google Cloud Console](https://console.cloud.google.com), create OAuth 2.0 Client IDs (Web Application, and optionally Android/iOS).
2. Add your deployed frontend URL and `http://localhost:8081` to **Authorized JavaScript origins** and **Authorized redirect URIs**.
