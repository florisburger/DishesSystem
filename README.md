# Dishes System

A simple web-based dish management system for restaurants with Kitchen and Bar departments.

## Features

- **Backoffice** (PIN protected): Manage folders and dishes for both Kitchen and Bar
- **Kitchen view** (`/kitchen`): iPad-friendly interface for kitchen staff
- **Bar view** (`/bar`): iPad-friendly interface for bar staff

## Quick Start with Docker

1. **Set your admin PIN** in `docker-compose.yml`:
   ```yaml
   environment:
     - ADMIN_PIN=your-secure-pin
     - SESSION_SECRET=your-secret-key
   ```

2. **Build and run**:
   ```bash
   docker-compose up -d --build
   ```

3. **Access the system**:
   - Backoffice: `http://your-server:3000/backoffice`
   - Kitchen iPad: `http://your-server:3000/kitchen`
   - Bar iPad: `http://your-server:3000/bar`

## Manual Setup (without Docker)

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Set environment variables** (optional):
   ```bash
   export ADMIN_PIN=1234
   export PORT=3000
   ```

3. **Start the server**:
   ```bash
   npm start
   ```

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | 3000 | Server port |
| `ADMIN_PIN` | 1234 | PIN for backoffice access |
| `SESSION_SECRET` | auto | Secret for session encryption |
| `DB_PATH` | ./data/dishes.db | SQLite database path |

## URLs

- `/backoffice` - Admin panel (requires PIN)
- `/kitchen` - Kitchen staff view (read-only)
- `/bar` - Bar staff view (read-only)

## Data Persistence

- **Database**: Stored in `./data/dishes.db` (or Docker volume)
- **Images**: Stored in `./public/uploads/` (or Docker volume)

## iPad Setup

For the best experience on iPad:

1. Open Safari and navigate to `/kitchen` or `/bar`
2. Tap the Share button → "Add to Home Screen"
3. This creates a full-screen app-like experience
