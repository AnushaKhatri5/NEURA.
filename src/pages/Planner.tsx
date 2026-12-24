import { useState } from "react";

type Session = {
  date: string; concept_id: number | null; concept: string;
  duration_min: number; technique: string; reason: string;
};

export default function Planner() {
  const [mode, setMode] = useState("normal");
  const [examDate, setExamDate] = useState("");
  const [plan, setPlan] = useState<Session[]>([]);
  const [status, setStatus] = useState("");

  async function generate() {
    if (mode === "exam" && !examDate) return setStatus("Pick an exam date first.");
    setPlan([]);
    setStatus("Loading...");
    try {
      const res = await fetch("http://localhost:8000/planner/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: 1, course_id: 1, mode,
          exam_date: examDate || null, minutes_per_day: 120,
        }),
      });
      if (!res.ok) throw new Error(`Server returned ${res.status}`);
      const data: Session[] = await res.json();
      setPlan(data);
      setStatus(data.length ? "" : "No sessions. Check that course 1 has concepts.");
    } catch (e) {
      setStatus(String(e));
    }
  }

  return (
    <div>
      <h1>Study planner</h1>
      <select value={mode} onChange={e => setMode(e.target.value)}>
        <option value="normal">Normal</option>
        <option value="exam">Exam</option>
      </select>
      {mode === "exam" && (
        <input type="date" value={examDate} onChange={e => setExamDate(e.target.value)} />
      )}
      <button onClick={generate}>Generate plan</button>
      <p>{status}</p>
      <ul>
        {plan.map((s, i) => (
          <li key={i}>
            <b>{s.date}</b>: {s.concept}, {s.duration_min} min, {s.technique}. {s.reason}
          </li>
        ))}
      </ul>
    </div>
  );
}