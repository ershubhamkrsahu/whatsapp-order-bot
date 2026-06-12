# 14. Deployment Guide

## Overview
This guide covers deploying the WhatsApp Ordering Bot backend to a production environment. The architecture is designed to be stateless (with state persisted in PostgreSQL and Redis), making it highly suitable for containerized deployments (Docker/Kubernetes) or PaaS platforms (Render, Heroku, Railway).

## Prerequisites

1. **Meta Developer Account:** An active WhatsApp Business API account with an approved phone number.
2. **Neon Cloud PostgreSQL:** A provisioned database URL.
3. **Redis Provider:** A managed Redis instance (e.g., Upstash, AWS ElastiCache, or Render Redis).
4. **Hosting Provider:** A Node.js compatible host.

## Environment Variables

Ensure the following variables are securely injected into your production environment. **Do not commit these to source control.**

```env
# Server Configuration
NODE_ENV=production
PORT=8080

# Security
ADMIN_API_KEY=generate_a_strong_random_string_here

# Database
DATABASE_URL=postgresql://[user]:[password]@[neon-endpoint]/[dbname]?sslmode=require

# Redis
REDIS_URL=rediss://[user]:[password]@[redis-endpoint]:[port]

# WhatsApp / Meta Credentials
WHATSAPP_TOKEN=EAAG...         # Long-lived system user token
WHATSAPP_PHONE_NUMBER_ID=...   # ID from the Meta Dashboard
VERIFY_TOKEN=your_secure_verify_string # Used for webhook setup
```

## Step 1: Database Migration

Before the application boots, the database schema must be pushed to the production database. 

*Note: Never run `prisma db push` in production. Always use migrations.*

1. Generate a migration locally (if not already done):
   ```bash
   npx prisma migrate dev --name init
   ```
2. In your CI/CD pipeline or deployment script, run:
   ```bash
   npx prisma migrate deploy
   ```
3. Generate the Prisma Client for the production environment (usually handled automatically by `npm install`, but ensure it runs in your build step):
   ```bash
   npx prisma generate
   ```

## Step 2: Build the Application

Compile the TypeScript source code into plain JavaScript.

```bash
npm run build
```
This will compile the code from `src/` into the `dist/` folder using `tsc`.

## Step 3: Deployment (Example: Render / Railway / Heroku)

### Build Command:
```bash
npm install && npx prisma generate && npm run build
```

### Start Command:
```bash
npm run start
```
*(Ensure `package.json` maps `"start"` to `"node dist/index.js"`)*

## Step 4: Webhook Configuration (Meta Dashboard)

Once your server is live (e.g., `https://api.yourdomain.com`), you must link it to Meta.

1. Go to the **Meta Developer Dashboard**.
2. Navigate to your App -> **WhatsApp** -> **Configuration**.
3. Under **Webhook**, click Edit.
4. **Callback URL:** Enter `https://api.yourdomain.com/api/webhook`.
5. **Verify Token:** Enter the exact string you used for `VERIFY_TOKEN` in your `.env`.
6. Click **Verify and Save**. Meta will send a GET request to your server. If your server is running, it will echo the challenge and succeed.
7. **Subscribe to Fields:** Click "Manage" under Webhook fields and subscribe to `messages`.

## Step 5: Post-Deployment Verification

1. **Check Logs:** Ensure your Winston logs indicate `Server running on port 8080` and `Database connected`.
2. **Send a Test Message:** Send "Hello" from a WhatsApp account to your Business Phone Number.
3. **Verify Response:** The bot should reply with the main menu.
4. **Verify Database:** Check your Neon database to ensure a `ConversationSession` row was created for your phone number.

## Zero-Downtime Deployments

Because Webhooks can arrive at any millisecond, downtime during deployments will result in dropped messages.
- Ensure your hosting provider supports **rolling updates** (e.g., starting the new container, waiting for health checks to pass, routing traffic to it, and then killing the old container).
- The stateless FSM design ensures that if Request A is handled by Container 1, and Request B is handled by Container 2, the flow will not break because the state is pulled fresh from PostgreSQL on every request.
