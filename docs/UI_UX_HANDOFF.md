# FAMILIAR (Memocare) — Complete Page & UI/UX Handoff Spec

**For:** UI/UX Designer / UI-UX AI Agent  
**Tech Stack:** Next.js (App Router, Static Export), React 19, TypeScript, Tailwind CSS v4  
**Goal:** Design a warm, calm, high-trust, accessible interface for **every screen, tab, modal, and state** below so it can be integrated directly into `apps/web/src/`.

---

## 1. Design Philosophy & Non-Negotiable Safety Rules

FAMILIAR serves two very different users inside one responsive web app (PWA):
1. **Patient Mode** — Someone living with Alzheimer's disease. Needs **calm, uncluttered layouts, large touch targets (`>= 48px`), high contrast light theme, plain short sentences, zero anxiety-inducing wording, and English + Hindi (`en` / `hi`) support**.
2. **Caregiver Portal** — A family caregiver managing people, voice recordings, reminders, and privacy. Needs **clarity, fast workflows, and confidence that patient privacy & boundaries are locked down**.

### Rules the UI/UX MUST Preserve (Do Not Simplify Away)
1. **Never remove recognition uncertainty:** `WhoIsThisScanner` has **5 distinct states**: `MATCH`, `UNKNOWN`, `UNCERTAIN`, `NO_FACE`, `POOR_QUALITY`. For `UNKNOWN` / `UNCERTAIN`, show neutral wording (*"I'm not sure who this is."*). Never force a guess.
2. **Gentle language only:** Never say *"You remember Rahul, right?"* or imply the patient forgot. Say *"This is Rahul, your son."*
3. **Recordings are clearly labelled:** Every audio clip & Drop-In overlay must show **"Recorded voice message"** so it is never mistaken for a live phone call.
4. **Always-accessible audio stop:** When TTS speech or audio is playing in Patient Mode, **Stop Speaking** / **Pause** / **Stop** controls must be immediately visible.
5. **Reminder acknowledgement ≠ medication taken:** Always keep the subtle disclaimer that tapping **"Got it"** confirms the prompt was seen, not that medicine was swallowed.
6. **Help requires confirmation:** Tapping **"I Need Help"** must open a confirmation modal before revealing `tel:` dial links, and note FAMILIAR is not an emergency 112/911 service.
7. **Hard mode isolation:** Patient Mode has **no** edit/delete buttons for profiles, voices, or reminders. Exiting Patient Mode requires the **Caregiver Unlock** modal (PIN, WebAuthn Biometrics, or Password).

---

## 2. Complete Page & Route Map

| Route | Role | Purpose |
|---|---|---|
| `/` | Public / Entry | Welcoming entry screen (`public/welcome-hero.png`), system health badge, feature overview, quick entry into Onboarding / Login / paired modes, and link to `/how-to-use`. |
| `/onboarding` | Public / Setup | 4-step Stitch guided onboarding survey (who is this for, preferred name + quick chips, English/Hindi language, primary focus + live preview) forwarding selections to `/login?signup=1`. |
| `/login` | Caregiver / Pairing | Caregiver Sign-In, Caregiver Sign-Up (with consent checkbox), Forgot Password confirmation, and **Patient Device Login** with multi-patient picker. |
| `/how-to-use` | Public / Guide | Step-by-step plain-language guide for Caregiver Setup, Pairing a Patient Device, Daily Patient Use, and safety commitments. |
| `/patient` | Patient Mode | Main patient workspace (Day Clock banner, top-sliding alert banner, Offline safe mode, Home grid + Calm Reassurance card, `WhoIsThisScanner`, Trusted People offline cards, Memory Moments cards, Familiar Voices + sticky audio bar, Voice Assistant dock, permanent `RemindersSidebar`, full-screen Voice Drop-In overlay, 2-step Help modal, Caregiver Unlock modal). |
| `/patient/voices` | Alias | Redirects cleanly to `/patient?section=voices`. |
| `/patient/reminders` | Alias | Redirects cleanly to `/patient`. |
| `/caregiver` | Caregiver Portal | Full caregiver workspace with patient switcher, Daily Digest summary strip, and 7 tabs (`People`, `Voices`, `Moments`, `Reminders`, `Contacts`, `Audit`, `Settings & Digest`). |
| `/caregiver/people` | Alias | Redirects cleanly to `/caregiver?tab=people`. |

---

## 3. Page-by-Page Functional Breakdown

### Page 1: `/` — Entry & Landing (`src/app/page.tsx`)
- **Serves:** First-time visitors, caregivers opening the app, or paired patient devices.
- **Elements Required:**
  - Brand header: FAMILIAR logo (`/logo.png`), tagline (*"Help familiar people and daily routines feel easier to access."*), safety subtitle (*"Not a diagnostic or emergency service."*), and **"How to Use →"** link (`/how-to-use`).
  - Live system status pill: Backend connected / waiting, Storage mode (`supabase` / `local`).
  - Two large primary cards:
    1. **Patient Mode** — Opens `/patient` if paired, or `/login?mode=patient` if not paired.
    2. **Caregiver Portal** — Opens `/caregiver` if signed in, or `/login` if not signed in.

---

### Page 2: `/login` — Auth & Patient Device Pairing (`src/app/login/page.tsx`)
- **Serves:** Caregivers signing in/up or pairing a patient's phone/tablet.
- **Elements Required:**
  - Role toggle tabs: **Caregiver** vs **Patient Device (Login Only)**.
  - **Caregiver Tab — 3 sub-states:**
    1. *Sign In:* Email, Password, **"Forgot password?"** link, Sign In button, switch to Sign Up.
    2. *Create Account:* First Patient's Name, Patient Language (`English` / `Hindi`), Email, Password, **Consent & Non-Medical Safety Checkbox** (required), Create Account button.
    3. *Forgot Password:* Email input → **"Send Password Reset Link"** → generic confirmation notice + back to Sign In.
  - **Patient Device Tab (Login Only):**
    - Explains clearly: *Patients cannot create accounts; caregiver signs in to pair this device.*
    - Caregiver Email + Password → if caregiver has 1 patient, pairs immediately and opens `/patient`; if >1 patients, shows **Select Patient for This Device** picker cards.
  - States: loading button state, error banner, email-confirmation notice banner.

---

### Page 3: `/how-to-use` — Plain-Language Guide (`src/app/how-to-use/page.tsx`)
- **Serves:** First-time caregivers, family members, and demo evaluators.
- **Elements Required:**
  - Clear 3-step visual walkthrough:
    1. *Accounts & Device Pairing Concept* (Caregiver creates account; Patient device is paired login-only).
    2. *Step 1 — Caregiver Setup* (Sign up, set Quick PIN, add Trusted People + `private_notes` preview, record Familiar Voices, set Reminders & Trusted Contacts).
    3. *Step 2 — Pairing Patient Device* (Switch on same device vs pair separate tablet).
    4. *Step 3 — Daily Patient Use* (Trusted People, Familiar Voices, Reminders, Who is this?, I Need Help).

---

### Page 4: `/patient` — Patient Mode (`src/app/patient/page.tsx`)
- **Serves:** The patient (Alzheimer's companion experience). Supports English (`en`) & Hindi (`hi`), plus `font_scale` (`normal` / `large` / `xlarge`).
- **Layout:** Responsive 2-column on desktop (`Main Workspace + 360px Sticky Reminders Sidebar`), single-column stacked on mobile.

#### Top Bar & Banners
- Brand + Patient greeting (*"Hello, <Name>"*), **Day Clock Orientation line** (*"Thursday Evening · Safe at home"* in `en`/`hi`), Mode tag (`Patient Mode`), Sync badge (`Live Sync` / `Offline Mode`).
- **Always-visible `Stop Speaking` button** (rose/red, appears whenever TTS is speaking).
- Small secondary links in top-right: **How to Use**, **Caregiver Unlock**.
- **Offline Warning Banner** (shown automatically when `!isOnline`): calmly explains saved people, voices, moments, and reminders still work and confirmations will sync later.

#### Persistent Voice / Text Assistant Bar
- Large **Tap/Hold Mic** button (`isListening` pulsing state / `Transcribing...`), disabled cleanly offline.
- Text input fallback + **Ask** submit button.
- **3 Quick-Tap Suggestion Chips:** *"Next reminder?"*, *"Who is this?"*, *"I need help"*.
- **Spoken Reply Card:** Displays short, calm 1–2 sentence answer from backend.

#### Sticky Audio Playback Bar (Visible when any recording is playing)
- Explicit badge: **"Recorded voice message"**, Recording title, **Volume slider**, **Pause / Resume** button, **Stop** button.

#### Main Navigation Views (`section`: `home` | `people` | `voices` | `moments`)
1. **`home` (Default — Large Action Cards):**
   - **Who is this? / Trusted People** (Hero teal card — shows saved count; opens `people` view).
   - **Familiar Voices** (Card — shows recording count; opens `voices` view).
   - **I Need Help** (Warm amber card — shows primary contact name & relationship; opens Help modal).
   - **Memory Moments** (Optional card when moments exist — opens declarative `moments` view).
   - **1-Tap Calm Reassurance Card** (Optional Soft Sage card when caregiver pinned a reassurance recording — plays immediately with Pause/Stop bar).
2. **`people` (Back button + Face Scanner + People Cards):**
   - **`WhoIsThisScanner` Component:**
     - Live camera `<video>` preview + **Start Camera** / **Stop Camera** + **Check Who This Is** (single-frame capture) + **"Or Choose Photo"** file picker fallback.
     - Disabled gracefully offline with calm hint.
     - **Result Card** showing state badge (`MATCH` / `UNKNOWN` / `UNCERTAIN` / `NO_FACE` / `POOR_QUALITY`), avatar (only on `MATCH`), main message, **Read Aloud** button, `introduction`, `conversation_prompt`, and quick **Play Recorded Message** buttons.
   - **Approved Trusted People List:** Cards with avatar/initials, display name, relationship, `introduction`, `conversation_prompt`, **Read Aloud** button, and linked voice message buttons. *(Never shows `private_notes`.)*
3. **`voices` (Back button + Familiar Voices List):**
   - Each card has **"Recorded voice message"** badge, title, sender name & relationship, and **Play / Pause / Resume / Stop** controls.
4. **`moments` (Back button + Memory Moments Digital Life Story):**
   - Warm photo, title, person featured, declarative story text (never a quiz), **Read Aloud** button, and optional linked **Play Recorded Message** button.

#### Permanent `RemindersSidebar` (`src/components/patient/RemindersSidebar.tsx`)
- Header with title, count badge, and **Enable Alerts** (`Notification` permission opt-in button / `Alerts On` badge).
- List of today's occurrences with **4 visual urgency states**:
  1. **Urgent Due (`is_due && !done && !snoozed`):** Pulsing red border/background + **"Due Now"** badge + gentle chime + OS notification (if permitted).
  2. **Snoozed (10 min local snooze):** Amber border + **"Snoozed until HH:MM"** badge.
  3. **Upcoming (`!is_due && !done`):** Soft amber border + **"Upcoming"** badge.
  4. **Done (`acknowledged` / `dismissed`):** Calm green/muted card + **"Done"** badge.
- Action buttons per active item: **Got it** (`acknowledged`), **Snooze 10m** (when due), **Dismiss**, **Read Aloud**.
- Footer disclaimer: *"Confirming a reminder shows it was seen, not that medication was taken."*

#### Overlays & Modals in Patient Mode
1. **Caregiver Unlock Drawer/Modal:** 4–6 digit numeric PIN input + **Unlock** + **Use Biometrics (Passkey)** button (if WebAuthn supported & online) + **Use Password** link (`/login`).
2. **Full-Screen Voice Drop-In Overlay** (pushed instantly via SSE when caregiver sends a Drop-In):
   - High-contrast full-screen card, **"Recorded voice message"** badge, *"Voice message from `<Name>`"*, recording title, giant **▶ Play** button (switches to Pause/Resume/Done), and subtle **ignore** dismiss link.
3. **Explicit Help Confirmation Modal:**
   - Shows primary contact name & relationship + *"FAMILIAR is not an emergency service"* note.
   - Step 1: **Confirm & Show Number** vs **Cancel**.
   - Step 2 (after confirmation): Giant **`tel:` Call Now** button (`Call Now · <Name>: <Phone>`) + Close button.

---

### Page 5: `/caregiver` — Caregiver Portal (`src/app/caregiver/page.tsx`)
- **Serves:** Primary caregivers and invited co-caregivers.

#### Top Header & Global Controls
- Brand + Active patient name + Online/Offline status pill.
- **Patient Selector Dropdown** + **+ Add Patient** inline form + **Edit Patient Settings** inline form (`display_name`, `language`, `timezone`, `font_scale`, `tts_rate`, `auto_read_match` toggle).
- Actions: **Switch to Patient Mode →**, **How to Use**, **Sign Out**.

#### Management Cards (Above Tabs)
1. **Quick-Unlock (PIN & Biometrics):** Set 4–6 digit PIN + **Register Device Biometrics** (WebAuthn passkey) button + status indicators.
2. **Daily Digest (Last 24h):** 3 KPI tiles (`Acknowledged`, `Remaining`, `Urgent Due`), recent Help Requests alert box, and recent Voice Assistant queries.
3. **Paired Patient Devices:** Active Patient Mode sessions list (`device_label`, paired/expiry dates) + **Revoke** button.
4. **Co-Caregivers:** List of authorised caregivers (email, role) + **Add Caregiver by Email** form + **Revoke** button (`primary_caregiver` only).
5. **Privacy, Consent & Data Deletion:** Plain summary of zero raw frame/audio retention + typed-name confirmation **"Delete Patient Data"** (`primary_caregiver` only).

#### 6 Caregiver Workspace Tabs
1. **People (`PeoplePanel.tsx`):**
   - Add / Edit / Deactivate / Reactivate person profile (`display_name`, `relationship`, `introduction`, `conversation_prompt`, `phonetic_aliases`, caregiver-only `private_notes`).
   - **Face Enrolment Section per Person:** Upload 1–3 photos OR **Open Webcam & Snap Photo**, optional *Save cropped avatar thumbnail* toggle, list of enrolled face samples (detector score + date) with individual **Revoke Sample** buttons.
   - **Preview Patient View** toggle showing exact patient card (without `private_notes`).
2. **Familiar Voices (`VoicesPanel.tsx`):**
   - **Record with Mic** (`MediaRecorder` live timer + audio preview) OR **Upload Audio File**, Title, optional linked person, optional sender name, **"Send immediately as live Drop-In"** checkbox, and **"Pin as 1-tap Calm Reassurance"** toggle.
   - Saved recordings list with inline `<audio controls>` player, **Pin as Reassurance**, **Send Drop-In Now**, and **Delete** buttons.
3. **Memory Moments (`MomentsPanel.tsx`):**
   - Add positive photo + declarative story caption + optional person & linked voice clip + list/delete.
4. **Reminders (`RemindersAndContactsPanel.tsx`):**
   - Create reminder (`title`, `time_of_day`, `person_profile_id` optional portrait, `recurrence_rule` `daily`/`once`/`weekdays`/`weekends`/`weekly` with Mon–Sun day chips, optional `instruction`).
   - Active/Paused list with **Pause / Resume** and **Delete** buttons + Recent Patient Acknowledgement History list.
4. **Trusted Contacts (`RemindersAndContactsPanel.tsx`):**
   - Add contact (`name`, `relationship`, `phone_number`, `is_primary` toggle) + list with **Make Primary** and **Deactivate** buttons.
5. **Audit & Telemetry (`AuditPanel.tsx`):**
   - Recognition evaluation summary pills (`Total Scans`, `Avg Latency ms`, counts per state `MATCH`/`UNKNOWN`/`UNCERTAIN`/`NO_FACE`/`POOR_QUALITY`).
   - Chronological **Caregiver Audit Log** (`resource_type`, `action`, `change_summary` JSON, timestamp).

---

## 4. Technical Guidelines for the UI/UX Agent

- **Target Deliverable:** Provide clean React/Tailwind v4 UI components, layout structure, color tokens, typography scale, and responsive breakpoints (or updated JSX/CSS) mapped directly to the routes & component names above.
- **Static Export Constraint:** `apps/web` uses Next.js `output: "export"` (for Cloudflare Workers). Keep all pages `"use client"` where interactive, avoid server-only runtime APIs, and keep standard `<img>` tags (or unoptimized images) for dynamic signed storage URLs.
- **React 19 Lint Rule:** Do not call `setState` synchronously inside `useEffect`; use [clientHooks.ts](file:///r:/Memocare/apps/web/src/lib/clientHooks.ts) (`useIsOnline`, `useClientSnapshot`) or `queueMicrotask`.
- **Keep Props & API Contracts Intact:** Preserve existing API payloads in [types.ts](file:///r:/Memocare/apps/web/src/lib/types.ts) and [api.ts](file:///r:/Memocare/apps/web/src/lib/api.ts) so redesigned components plug straight in without backend rewrites.

---

## 5. Brand Color Palette (Strict Design Tokens)

| Token | Pantone Reference | Hex | Intended Usage |
|---|---|---|---|
| **Deep Teal** | `PANTONE 5467 C` | `#174C45` | Primary brand actions, Patient hero card, Caregiver primary CTAs, active nav, Voice Drop-In overlay background |
| **Warm Ivory** | `PANTONE 7527 C` | `#F7F5EF` | Global page background canvas (calm, non-glare light theme) & primary text on dark teal/charcoal |
| **Soft Sage** | `PANTONE 5575 C` | `#A9BDAA` | Verified `MATCH` highlight tint, completed/acknowledged reminder accents, calm secondary badges |
| **Warm Sand** | `PANTONE 4655 C` | `#D9C6A5` | Card borders, subtle warm surface dividers, upcoming reminder tint, secondary pill backgrounds |
| **Muted Amber** | `PANTONE 7563 C` | `#C58D50` | **"I Need Help"** card/CTA, snoozed/attention badges, offline safe-mode banner accent |
| **Charcoal** | `PANTONE 426 C` | `#292F2D` | Primary high-contrast body & heading text, secondary dark buttons (Unlock, Stop audio) |

*(Use crisp `#FFFFFF` elevated cards with `#D9C6A5` 1px borders on top of `#F7F5EF` Warm Ivory canvas, and keep a muted terracotta/crimson like `#B84A39` strictly for urgent due-now reminder alerts, `Stop Speaking`, and destructive delete warnings.)*
