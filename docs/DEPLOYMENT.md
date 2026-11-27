# InFind Production Deployment Guide

## 1. Architecture Infrastructure Separation

InFind consists of two server components:
1. **Next.js Web Application (HTTP):** Hosts the frontend UI, authentication API endpoints, and database CRUD. Can run on any Node.js host or platform (Vercel, AWS Amplify, Docker).
2. **Real-time Signaling Service (WebSocket):** Requires a persistent Node.js runtime process (such as a Docker container on Fly.io, Railway, Render, or AWS ECS/Fargate) to keep persistent WebSocket connections open.

---

## 2. Production Database (PostgreSQL)

1. Provision a PostgreSQL 15+ database instance (e.g. Supabase, Neon, AWS RDS).
2. Set `DATABASE_URL` in your production environment:
   ```env
   DATABASE_URL="postgresql://user:password@db-host:5432/infind?sslmode=require&schema=public"
   ```
3. Copy `prisma/schema.postgresql.prisma` to `prisma/schema.prisma` and apply migrations:
   ```bash
   npx prisma migrate deploy
   ```

---

## 3. Distributed Coordination with Redis

When scaling the real-time service across multiple instances:
1. Provision a Redis 6+ instance (e.g. Upstash, AWS ElastiCache, Redis Cloud).
2. Provide `REDIS_URL` to the real-time service:
   ```env
   REDIS_URL="rediss://default:password@redis-host:6379"
   ```
   InFind's `MatchStore` will automatically route queues and active match lookups to Redis rather than local in-memory stores.

---

## 4. Vercel Deployment Guide (Frontend & APIs)

### Why Vercel + Persistent WebSocket Host?
- **Vercel** is optimized for Next.js, hosting all UI pages, SSR, and API route handlers serverlessly with edge caching.
- However, Vercel Serverless Functions have execution timeouts and **do not support persistent WebSocket connections**.
- Therefore, InFind uses a modern two-tier architecture:
  1. **Next.js Web Application:** Hosted on **Vercel**.
  2. **Real-time Matchmaking & Signaling:** Hosted on a persistent container (e.g. **Render**, **Railway**, **Fly.io**, or VPS).
  3. **Database:** Hosted PostgreSQL (e.g. **Neon**, **Supabase**, or **Vercel Postgres**).

---

### Step 1: Provision Cloud PostgreSQL
1. Create a free PostgreSQL database on [Neon](https://neon.tech) or [Supabase](https://supabase.com).
2. Copy `prisma/schema.postgresql.prisma` to `prisma/schema.prisma` (or set `provider = "postgresql"` in `prisma/schema.prisma`).
3. Push the schema and seed initial data:
   ```bash
   npx prisma db push
   npm run prisma:seed
   ```

---

### Step 2: Deploy Real-time Signaling Server (e.g., Render / Railway)
1. In [Render](https://render.com) or [Railway](https://railway.app), create a new **Web Service** linked to this Git repository.
2. Configure settings:
   - **Runtime:** Node.js 18+ / 20+
   - **Build Command:** `npm install && npx prisma generate`
   - **Start Command:** `npm run realtime`
3. Set environment variables on the signaling host:
   - `DATABASE_URL`: Your PostgreSQL connection string.
   - `SESSION_SECRET`: 64-character secret (`openssl rand -hex 32`).
   - `NEXT_PUBLIC_APP_URL`: Your Vercel frontend URL (e.g. `https://your-infind.vercel.app`).
   - `WS_PORT`: Port assigned by host (e.g. `10000` or leave default for Render).
4. Deploy the service and note your HTTPS/WSS URL (e.g. `https://infind-realtime.onrender.com`).

---

### Step 3: Deploy Next.js to Vercel
1. Log in to [vercel.com](https://vercel.com) and click **"Add New Project"**.
2. Select your repository (`infind`).
3. Set the Framework Preset to **Next.js**.
4. In **Environment Variables**, add:
   | Key | Value / Example | Notes |
   | :--- | :--- | :--- |
   | `DATABASE_URL` | `postgresql://user:pass@host/infind?sslmode=require` | Hosted PostgreSQL |
   | `NEXT_PUBLIC_APP_URL` | `https://your-infind.vercel.app` | Production frontend domain |
   | `NEXT_PUBLIC_WS_URL` | `https://infind-realtime.onrender.com` | Signaling server from Step 2 |
   | `SESSION_SECRET` | `your-64-char-hex-secret` | Same secret as signaling server |
   | `COOKIE_SECURE` | `true` | Enforces HTTPS session cookies |
   | `STUN_SERVERS` | `stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302` | Default Google STUN |
   | `INITIAL_ADMIN_USERNAME`| `admin` | Initial admin account |
   | `INITIAL_ADMIN_PASSWORD`| `YourSecureAdminPassword123!` | Admin password |
   | `ADMIN_SECRET_KEY` | `your_admin_secret_key` | Secret key for admin ops |
5. Click **Deploy**. Vercel will build and launch your application globally!

---

## 5. Docker Deployment for Real-Time Signaling Server (Alternative)

Create a `Dockerfile.realtime` or run via standard container:

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
RUN npx prisma generate
EXPOSE 4000
CMD ["npm", "run", "realtime"]
```

---

## 6. Production Readiness Verification Checklist

- [x] Passwords hashed with Argon2id using recommended parameters.
- [x] Unique normalized usernames enforced by database constraint.
- [x] Session tokens generated with 256-bit entropy and stored as SHA-256 hashes.
- [x] WebRTC signaling restricted to active match participants.
- [x] Database blocks strictly prevent rematches in the matchmaking queue.
- [x] Admin endpoints protected by server-side role validation (`ADMIN`/`MODERATOR`).
- [x] STUN and TURN credentials configured with short-lived tokens.
- [x] Security headers (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`) enabled.
- [x] Automated test suite (Vitest) passes completely.
- [x] Next.js production build succeeds with zero compiler errors.
