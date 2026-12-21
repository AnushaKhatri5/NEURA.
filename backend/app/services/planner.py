from dataclasses import dataclass, field
from datetime import date, timedelta

@dataclass
class ConceptState:
    id: int
    name: str
    exam_weight: float
    course_priority: int
    p: float
    evidence: int
    last_practiced: date | None
    prereq_ids: list[int] = field(default_factory=list)

def pick_technique(c: ConceptState) -> tuple[str, str]:
    if c.evidence < 3:
        return "diagnostic quiz", "Not enough answers yet to know your level"
    if c.p < 0.35:
        return "learn then easy practice", f"Mastery {c.p:.0%}: learn the idea first"
    if c.p < 0.7:
        return "active_recall", f"Mastery {c.p:.0%}: practice without notes"
    return "timed review", f"Mastery {c.p:.0%}: keep it sharp with timed questions"

def priority(c, mode, today, total_weight):
    gap = 1 - c.p
    if mode == "exam":
        return (c.exam_weight / total_weight) * gap
    idle = (today - c.last_practiced).days if c.last_practiced else 30
    return gap + 0.01 * c.course_priority + min(idle, 30) / 100

def order_with_prereqs(ranked, by_id):
    out, seen = [], set()
    def visit(c):
        if c.id in seen:
            return
        seen.add(c.id)
        for pid in c.prereq_ids:
            pre = by_id.get(pid)
            if pre and pre.p < 0.5:
                visit(pre)
        out.append(c)
    for c in ranked:
        visit(c)
    return out

def build_plan(concepts, mode, today, exam_date=None,
               minutes_per_day=120, horizon_days=7):
    if mode == "exam":
        n = max((exam_date - today).days, 1)
        days = [today + timedelta(d) for d in range(n)]
        mock_days = days[-2:] if n > 7 else []
        study_days = days[:len(days) - len(mock_days)]
    else:
        study_days = [today + timedelta(d) for d in range(horizon_days)]
        mock_days = []

    total_w = sum(c.exam_weight for c in concepts) or 1
    pri = {c.id: priority(c, mode, today, total_w) for c in concepts}
    ranked = sorted(concepts, key=lambda c: pri[c.id], reverse=True)
    by_id = {c.id: c for c in concepts}
    ordered = order_with_prereqs(ranked, by_id)

    budget = len(study_days) * minutes_per_day
    total_p = sum(pri.values()) or 1
    alloc = {c.id: max(20, int(budget * pri[c.id] / total_p // 10 * 10))
             for c in concepts}

    sessions, day_i, used = [], 0, 0
    for c in ordered:
        technique, reason = pick_technique(c)
        remaining = alloc[c.id]
        while remaining > 0 and day_i < len(study_days):
            chunk = min(50, remaining, minutes_per_day - used)
            sessions.append({
                "date": study_days[day_i], "concept_id": c.id,
                "concept": c.name, "duration_min": chunk,
                "technique": technique, "reason": reason,
            })
            remaining -= chunk
            used += chunk
            if used >= minutes_per_day:
                day_i, used = day_i + 1, 0

    for d in mock_days:
        sessions.append({"date": d, "concept_id": None, "concept": "Mock exam",
                         "duration_min": 90, "technique": "mock_exam",
                         "reason": "Timed practice on the highest-weight topics"})
    return sessions 