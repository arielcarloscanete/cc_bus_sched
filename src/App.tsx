import { useEffect, useMemo, useState } from "react";
import { DEFAULT_PHASE, TZ, nextDepartures, type Phase } from "./schedule.ts";
import "./App.css";

const PHASES: Phase[] = [1, 2];

function readPhase(): Phase {
  const raw = new URLSearchParams(window.location.search).get("phase");
  const phase = Number(raw);
  if (phase === 1 || phase === 2) return phase;
  return DEFAULT_PHASE;
}

function minutesLabel(departure: Date, now: Date): string {
  const minutes = Math.max(0, Math.floor((departure.getTime() - now.getTime()) / 60000));
  return minutes === 1 ? "in 1 minute" : `in ${minutes} minutes`;
}

export default function App() {
  const [phase, setPhase] = useState<Phase>(readPhase);
  const [count, setCount] = useState(3);
  const [clockNow, setClockNow] = useState(() => new Date());
  const [listNow, setListNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setClockNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setListNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set("phase", String(phase));
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }, [phase]);

  const payload = useMemo(() => nextDepartures(listNow, count, phase), [listNow, count, phase]);
  const weekend = payload.scheduleFile.endsWith("_we.txt");

  const clockTime = new Intl.DateTimeFormat("en-HK", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone: TZ,
  }).format(clockNow);
  const clockDate = new Intl.DateTimeFormat("en-HK", {
    weekday: "short",
    month: "short",
    day: "2-digit",
    timeZone: TZ,
    timeZoneName: "short",
  }).format(clockNow);

  function selectPhase(next: Phase) {
    setPhase(next);
    setListNow(new Date());
  }

  function selectCount(next: number) {
    setCount(next);
    setListNow(new Date());
  }

  return (
    <main className="page">
      <header className="topbar" id="topbar">
        <div>
          <h1 id="title">Next bus times</h1>
          <p id="subtitle">Fast, simple, and phone-friendly.</p>
        </div>
        <div className="right-stack">
          <div className={weekend ? "badge badge-weekend" : "badge badge-weekday"}>
            Phase {phase} · {weekend ? "Weekend/Holiday" : "Weekday"}
          </div>
          <div className="clock" id="bus-clock">
            <div className="clock-label">Current time (HKT)</div>
            <div className="clock-time" id="bus-clock-time">
              {clockTime}
            </div>
            <div className="clock-tz" id="bus-clock-tz">
              {clockDate}
            </div>
          </div>
        </div>
      </header>

      <fieldset className="control">
        <legend>Route</legend>
        <div className="phases" role="radiogroup" aria-label="Route">
          {PHASES.map((value) => (
            <label key={value} className={value === phase ? "phase phase-on" : "phase"}>
              <input
                type="radio"
                name="phase"
                value={value}
                checked={phase === value}
                onChange={() => selectPhase(value)}
              />
              Phase {value}
            </label>
          ))}
        </div>
      </fieldset>

      <label className="control count-control">
        <span className="control-label">
          How many departures? <strong>{count}</strong>
        </span>
        <input
          type="range"
          min={1}
          max={20}
          step={1}
          value={count}
          aria-label="How many departures?"
          onChange={(event) => selectCount(Number(event.target.value))}
        />
      </label>

      <button type="button" className="go" onClick={() => setListNow(new Date())}>
        Get times
      </button>

      <p className="meta">Service day: {payload.serviceDate}</p>

      <div className="time-list" id="bus-departures" aria-label="Upcoming departures">
        {payload.departures.map((departure) => (
          <div className="time-row" key={departure.time}>
            <div className="time-left">
              <span className="time-pill">{departure.hhmm}</span>
            </div>
            <div className="time-right">
              <span className="minutes-left">{minutesLabel(departure.at, clockNow)}</span>
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
