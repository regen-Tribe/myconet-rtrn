# Home

One home per role (the design review): a **visitor** gets the Welcome at `/`, a **signed-in person** the Dashboard
(`/dashboard`, M00). `/home` only sends each to theirs.

The old Home (the long module-by-module tour, `HomeClient`), the old landing page (`LandingClient`) and the calm
v4 Home (`HomeV4`) were removed in the old look cleanup, part 2: with the design review on, none of them was reachable
except by typing `/home?tour=1`.

## Routes

| Route | File | What it does |
|-------|------|--------------|
| `/` | `app/page.tsx` | Signed in → `/dashboard`. Visitor → `/join` when `JOIN_AT_ONCE` (decision #107), otherwise `WelcomeV4` |
| `/home` | `app/home/page.tsx` → `HomePage.tsx` | Signed in → `/dashboard`, visitor → `/` |

## Files

| File | Purpose |
|------|---------|
| `WelcomeV4.tsx` + `welcome-v4.css` | The Welcome: what the portal is for, Create account (Sonia, 24 Nov) |
| `HomePage.tsx` | The `/home` redirect |
