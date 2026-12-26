# University Hostels, Ujjain

Hostel management for Samrat Vikramaditya University (formerly Vikram University), with roommate matching built in. Students check eligibility, apply, describe how they live and see who they match with. Wardens run rooms, fees and requests, and place a whole intake in one step. Each hostel is a separate tenant, so the same install can run many hostels.

## Run it

You need Node 22+ and Python 3.11+.

```bash
npm run setup   # installs the API, the website and the AI service
npm run dev     # http://localhost:3000
```

No database setup is needed. Without `MONGODB_URI`, the API downloads and runs its own MongoDB on first start (about 700 MB on Windows), keeps the data in `backend/.data`, and fills it with demo residents. The first start also downloads the 90 MB language model.

| Demo login (password `hostel-demo`) | What you see |
| :-- | :-- |
| `student@demo.hostel` | approved, looking at matches |
| `resident@demo.hostel` | living in a room |
| `warden.sandipini@demo.hostel` | the warden console |
| `admin@demo.hostel` | every hostel |

Delete `backend/.data` to start over. `npm test` runs all three test suites.

## How it fits together

```mermaid
graph LR
  A[Website<br/>React, Vite] -->|session cookie| B[API<br/>Express]
  B --> C[(MongoDB)]
  B -->|internal key, no names or emails| D[AI service<br/>FastAPI]
```

| Folder | What it does |
| :-- | :-- |
| `frontend/` | Public site and the student, warden and chief warden portals |
| `backend/` | Sign-in, roles, tenant isolation, applications, rooms, fees, requests. MongoDB filters out dealbreakers here |
| `ai-service/` | Scoring, room ranking, whole-intake allocation, resident groups, conflict model, bio reading |
| `api/` | Entry point that runs the backend as a Vercel function |

### Matching

1. **Dealbreakers.** Smoking and drinking are stored as a habit and a tolerance, checked both ways. The database query, the scorer and every room move enforce them, and a move only goes through if the room still holds exactly the people that were checked. Answers lock on approval, so nobody can change theirs to work out someone else's. A warden can reopen them once; a clash this creates is flagged on the overview.
2. **Score.** Weighted Manhattan distance over sleep, shift, daily hours, tidiness and noise, and Jaccard distance over hobbies.
3. **Bios** are never scored. `all-MiniLM-L6-v2` compares topics, so "quiet person, silent room" and "loud person, noisy room" come out 99% alike. Instead it places one bio on a quiet-to-lively scale and suggests an answer to the noise question, which the student accepts or ignores.
4. **Rooms** are ranked by their weakest pair, not the average.
5. **Whole intake.** Rounds of optimal assignment (`scipy`) followed by local search. It is reported next to two simpler methods run on the same students and beds. For two-seaters the tests compare it with the exact optimum and require at least 97% of it.
6. **Learning.** Complaints, room changes and bad ratings count as trouble; two months together without any counts as peace. A logistic regression suggests new weights once there are 60 such pairs. Those exact weights are tested on held-out pairs and only offered if they clearly beat the current ones.

If the AI service is down, matches and room rankings use the same formula inside the API (both are tested against `ai-service/tests/parity.json`), and bios get no suggestion. Whole-intake allocation and insights say they are unavailable.

### A hostel's year

- **Start:** the chief warden corrects fees, contacts and rules under Edit. The warden corrects rooms, then pastes the current register under Residents, Add current residents.
- **Intake:** students apply with two photos, which are deleted once the warden decides. Approval promises a bed and sends the fee and deposit bills.
- **Fees:** nobody is billed twice under the same name. Bills can be sent back, cancelled or refunded with a reason the student sees, and each change is kept in the bill's history.
- **Changes:** move someone to a free bed, or trade two people's beds when the hostel is full.
- **End:** Residents, End the year checks out everyone who is not staying and lists what they owe and which deposits to return.

Passwords are reset in person: a warden for their residents, the chief warden for anyone else. There is no email service.

## Deploy

**AI service** (Render, Railway or any Docker host): build `ai-service/Dockerfile` and set `AI_INTERNAL_KEY`.

**Website and API** (Vercel): import the repository; `vercel.json` does the rest. Set:

| Variable | |
| :-- | :-- |
| `MONGODB_URI` | MongoDB Atlas connection string |
| `JWT_SECRET` | long random string, for example from `openssl rand -hex 32` |
| `AI_SERVICE_URL`, `AI_INTERNAL_KEY` | the AI service address and the same key |
| `WEB_ORIGIN` | only if the website is on a different domain from the API. Build the website with `VITE_API_URL` pointing at the API |

Then fill the empty database from your machine, with `MONGODB_URI` set in `backend/.env`:

```bash
cd backend
npm run seed                                   # hostels and rooms. No made-up people
ADMIN_PASSWORD='...' npm run create-admin -- you@example.com "Your Name"
```

The chief warden then creates hostels and warden accounts from the website. Room layouts in `backend/src/data/hostels.json` are generated from each hostel's bed count, so check them against the real buildings first.

## Not built

- No email or SMS. Students see decisions, bills and room changes when they sign in.
- No online payment. Students enter a reference and the warden checks it.
- Basic and Pro only switch features on; nothing charges for them.
- Sign-in limits are counted in memory, so on Vercel each running copy counts separately.
