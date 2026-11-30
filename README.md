# Bus Timetable

A static React app that shows the next bus departures for two routes, with a live Hong Kong clock and a minute countdown. It is the browser version of the Gradio app in `../gradio_app`, and it deploys to Vercel as a static site. No server and no environment variables are required.

## How it works

The page shows:

- The current time in `Asia/Hong_Kong`.
- A route choice, **Phase 1** or **Phase 2**. Opening `?phase=2` selects Phase 2. Changing the route updates that query parameter.
- A slider for how many upcoming departures to list (1–20, default 3).
- A badge for the schedule in use: `Phase N · Weekday` or `Phase N · Weekend/Holiday`.
- Each departure as `HH:MM` plus `in N minutes`. The countdown updates every second. The list of departures itself refreshes every 60 seconds, and immediately when you change the route, change the count, or press **Get times**.

### Choosing the timetable

Each phase has two files in `src/data/`:

| File | Used when |
|---|---|
| `p1_wd.txt`, `p2_wd.txt` | Weekday service |
| `p1_we.txt`, `p2_we.txt` | Saturday, Sunday, or a public holiday |

Times are one `HH:MM` per line. Blank lines and lines starting with `#` are ignored. Keep times in order. A time that is earlier than the previous line (for example `23:48` followed by `00:00`) is the next calendar day, so overnight buses stay on the same service day.

Public holidays are ISO dates (`YYYY-MM-DD`), one per line, in `src/data/holidays/`. Every `.txt` file in that folder is included. A holiday uses the weekend timetable even when it falls on a Monday–Friday.

The **service day** is not always today’s calendar date. If the Hong Kong time is earlier than the first departure of either timetable for that phase, the app is still on the previous service day. That is how buses after midnight stay attached to the evening they started. The line `Service day: YYYY-MM-DD` is that date, and it decides weekday versus weekend.

Upcoming buses are the next times on that service day’s timetable. If fewer than the requested count remain, the list continues with the same timetable shifted forward by 24 hours.

## Edit the times

Change the `.txt` files and redeploy. You do not need to change the React code unless you add another phase.

```text
src/data/p1_wd.txt          Phase 1 weekdays
src/data/p1_we.txt          Phase 1 weekends and holidays
src/data/p2_wd.txt          Phase 2 weekdays
src/data/p2_we.txt          Phase 2 weekends and holidays
src/data/holidays/2026.txt  one YYYY-MM-DD per line
```

## Run locally

```bash
cd react_app
npm install
npm run dev
```

Open the URL Vite prints (usually http://localhost:5173). `npm run build` typechecks and writes the static site to `dist/`. `npm run preview` serves that build.

## Deploy on Vercel

The app is a [Vite](https://vite.dev/) single-page app. Vercel builds it and hosts the `dist` folder. `vercel.json` sends every path back to `index.html` so a refresh still loads the page.

### From the Vercel dashboard

1. Push this project to GitHub, GitLab, or Bitbucket.
2. Go to [vercel.com/new](https://vercel.com/new) and import that repository.
3. If the repository is the whole `bus_timetable` folder, set **Root Directory** to `react_app`. If you import only this `react_app` folder, leave the root as `.`.
4. Framework preset: **Vite**.
5. Build command: `npm run build`.
6. Output directory: `dist`.
7. Deploy. No environment variables are required. The clock is always `Asia/Hong_Kong`.

Later pushes to the connected branch deploy automatically.

### From the command line

Install the [Vercel CLI](https://vercel.com/docs/cli), then from this folder:

```bash
npx vercel
```

Answer the prompts, and set the root to this directory if you run the command from somewhere else. `npx vercel --prod` publishes the production deployment. The CLI prints the live URL when it finishes.
