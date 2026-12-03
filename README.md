# NY Academy — Study Platform MVP

NY Academy is a shared learning space for students to create study groups, organise tasks, share notes, schedule study sessions and chat with group members.

## Current features
- Email/password sign-up and login with Supabase Auth
- Student display names
- Discover public study groups
- Create public or private study groups
- Join public groups or private groups using invite codes
- Shared tasks and notes
- Real-time group chat
- Schedule study sessions
- Report messages to group admins
- Responsive mobile and desktop layout

## Technology
- HTML, CSS and JavaScript
- Supabase Auth, Postgres, Row Level Security and Realtime
- Supabase JavaScript client loaded from esm.sh

## GitHub Pages deployment
1. Open **Settings → Pages** in this repository.
2. Select **Deploy from a branch**.
3. Select branch **main** and folder **/(root)**, then save.
4. Wait for GitHub Pages to publish the site.
5. The project-site address is expected to be: https://cyusanixon-bit.github.io/-nyacademy/

## Supabase URL configuration
In Supabase, open **Authentication → URL Configuration** and add this redirect URL:

`https://cyusanixon-bit.github.io/-nyacademy/**`

After the site is live, set the Site URL to the published GitHub Pages address. Keep any other redirect URLs you still use.

The browser app contains only the Supabase project URL and publishable key. Never put a Supabase service-role key or secret key in frontend code or this public repository.

## Safety and testing
- This is an early MVP, not a fully tested public service.
- Do not post student phone numbers, home addresses, passwords or other private details.
- Private group invite codes should only be shared with intended members.
- There is no direct messaging, video calling, file upload or password-reset screen yet.
- Before inviting more learners, test registration, login, group access, tasks, notes, sessions, reports and real-time chat with two separate accounts on different devices.
- Live end-to-end browser testing has not yet been completed.
- Enable Supabase leaked-password protection before wider use.
