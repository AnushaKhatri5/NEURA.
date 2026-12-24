import { useEffect, useMemo, useRef, useState } from "react";
import cytoscape from "cytoscape";

/* ---------- types ---------- */

export type Relation = "prerequisite" | "related";
export type Verdict = "useful" | "not_useful";

export type Concept = {
  id: string;
  label: string;
  topic: string;
  mastery: number; // 0-100
  attempts: number; // how many times the student has been tested on it
  examWeight: number; // 0-1, share of exam importance
  summary?: string;
};

export type Link = { from: string; to: string; relation: Relation };

type Props = {
  title?: string;
  rootLabel?: string; // text in the centre of the mind map
  concepts?: Concept[];
  links?: Link[];
  initialSelected?: string;
  onFeedback?: (conceptId: string, verdict: Verdict) => void;
};

type CyStyle = cytoscape.StylesheetJsonBlock[];
type Status = "good" | "review" | "low";

/* ---------- sample data (replace with your API) ---------- */

const SAMPLE_CONCEPTS: Concept[] = [
  {
    id: "rm",
    label: "Relational Model",
    topic: "Foundations",
    mastery: 20,
    attempts: 3,
    examWeight: 0.6,
  },
  {
    id: "keys",
    label: "Keys & Constraints",
    topic: "Foundations",
    mastery: 93,
    attempts: 6,
    examWeight: 0.7,
  },
  {
    id: "er",
    label: "Entity-Relationship",
    topic: "Modelling",
    mastery: 30,
    attempts: 1,
    examWeight: 0.5,
  },
  {
    id: "fd",
    label: "Functional Dependencies",
    topic: "Design theory",
    mastery: 35,
    attempts: 2,
    examWeight: 0.8,
    summary: "Attribute relationships that determine normalization decisions.",
  },
  {
    id: "1nf",
    label: "First Normal Form",
    topic: "Design theory",
    mastery: 71,
    attempts: 4,
    examWeight: 0.6,
  },
  {
    id: "2nf",
    label: "Second Normal Form",
    topic: "Design theory",
    mastery: 71,
    attempts: 4,
    examWeight: 0.7,
  },
  {
    id: "3nf",
    label: "Third Normal Form",
    topic: "Design theory",
    mastery: 71,
    attempts: 4,
    examWeight: 0.9,
  },
  {
    id: "decomp",
    label: "Decomposition",
    topic: "Design theory",
    mastery: 30,
    attempts: 1,
    examWeight: 0.7,
  },
  {
    id: "sql",
    label: "SQL Queries",
    topic: "Querying",
    mastery: 30,
    attempts: 1,
    examWeight: 0.9,
  },
  {
    id: "acid",
    label: "Transactions & ACID",
    topic: "Systems",
    mastery: 30,
    attempts: 0,
    examWeight: 0.8,
  },
  {
    id: "idx",
    label: "Indexing",
    topic: "Systems",
    mastery: 30,
    attempts: 1,
    examWeight: 0.5,
  },
];

const SAMPLE_LINKS: Link[] = [
  { from: "rm", to: "keys", relation: "prerequisite" },
  { from: "rm", to: "er", relation: "prerequisite" },
  { from: "rm", to: "sql", relation: "prerequisite" },
  { from: "keys", to: "fd", relation: "prerequisite" },
  { from: "keys", to: "1nf", relation: "prerequisite" },
  { from: "fd", to: "2nf", relation: "prerequisite" },
  { from: "1nf", to: "2nf", relation: "prerequisite" },
  { from: "2nf", to: "3nf", relation: "prerequisite" },
  { from: "3nf", to: "decomp", relation: "prerequisite" },
  { from: "fd", to: "decomp", relation: "prerequisite" },
  { from: "sql", to: "acid", relation: "prerequisite" },
  { from: "sql", to: "idx", relation: "prerequisite" },
  { from: "er", to: "keys", relation: "related" },
  { from: "decomp", to: "sql", relation: "related" },
  { from: "acid", to: "idx", relation: "related" },
];

/* ---------- helpers ---------- */

const MASTERED = 70; // green at or above this
const LOW_EVIDENCE = 2; // fewer attempts than this = dashed "low evidence"
const READY = 60; // prerequisites must be at least this to suggest a concept

const statusOf = (c: Concept): Status =>
  c.attempts < LOW_EVIDENCE ? "low" : c.mastery >= MASTERED ? "good" : "review";

const reducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function pickNext(
  concepts: Concept[],
  links: Link[],
  dismissed: Set<string>,
  exam: boolean,
) {
  const byId = new Map(concepts.map((c) => [c.id, c]));
  const prereqLinks = links.filter((l) => l.relation === "prerequisite");

  const scored = concepts
    .filter((c) => c.mastery < MASTERED && !dismissed.has(c.id))
    .map((c) => {
      const pre = prereqLinks
        .filter((l) => l.to === c.id)
        .map((l) => byId.get(l.from))
        .filter((p): p is Concept => !!p);
      const dependents = prereqLinks.filter((l) => l.from === c.id).length;
      const ready = pre.every((p) => p.mastery >= READY);
      const gap = (100 - c.mastery) / 100;
      const score =
        gap * (1 + dependents * 0.25) * (exam ? 0.5 + c.examWeight : 1);
      return { c, pre, dependents, ready, score };
    })
    .filter((x) => x.ready)
    .sort((a, b) => b.score - a.score);

  const top = scored[0];
  if (!top) return null;

  const parts = [`${top.c.label} is at ${top.c.mastery}%.`];
  parts.push(
    top.pre.length
      ? `Its prerequisites are in place: ${top.pre
          .map((p) => `${p.label} (${p.mastery}%)`)
          .join(", ")}.`
      : "It has no prerequisites, so you can start right away.",
  );
  if (top.dependents)
    parts.push(
      `Mastering it opens ${top.dependents} more concept${top.dependents > 1 ? "s" : ""}.`,
    );
  if (exam && top.c.examWeight >= 0.7)
    parts.push("It also carries a high exam weight.");
  if (top.c.attempts < LOW_EVIDENCE)
    parts.push(
      "The score rests on few attempts, so a practice round will sharpen it.",
    );

  return { concept: top.c, reason: parts.join(" ") };
}

/*
 * Mind-map layout. The root sits in the middle, topics branch out to the left
 * and right, and each topic's concepts stack in a column beyond it. Topics are
 * split between the two sides so both stay about the same height.
 */
function mindmap(nodes: cytoscape.NodeCollection) {
  const GAP_COL = 44; // horizontal gap between root, topic and concept columns
  const GAP_LEAF = 14; // vertical gap between concepts of one topic
  const GAP_GROUP = 30; // vertical gap between topics on one side

  const root = nodes.filter('[kind = "root"]').first();
  const out: Record<string, { x: number; y: number }> = {};
  if (root.empty()) return out;
  out[root.id()] = { x: 0, y: 0 };
  const rootW = root.data("w") as number;

  type Group = {
    topic: cytoscape.NodeSingular;
    leaves: cytoscape.NodeSingular[];
    leavesH: number;
    height: number;
  };

  const groups: Group[] = nodes
    .filter('[kind = "topic"]')
    .toArray()
    .map((el) => {
      const t = el as cytoscape.NodeSingular;
      const leaves = nodes
        .filter(
          (n) =>
            n.data("kind") === "concept" && n.data("topic") === t.data("topic"),
        )
        .toArray() as cytoscape.NodeSingular[];
      const leavesH =
        leaves.reduce((s, n) => s + (n.data("h") as number), 0) +
        GAP_LEAF * Math.max(leaves.length - 1, 0);
      return {
        topic: t,
        leaves,
        leavesH,
        height: Math.max(leavesH, t.data("h") as number),
      };
    });

  const sides: Record<"right" | "left", Group[]> = { right: [], left: [] };
  const load = { right: 0, left: 0 };
  [...groups]
    .sort((a, b) => b.height - a.height)
    .forEach((g) => {
      const side = load.right <= load.left ? "right" : "left";
      sides[side].push(g);
      load[side] += g.height + GAP_GROUP;
    });

  (["right", "left"] as const).forEach((side) => {
    const sign = side === "right" ? 1 : -1;
    const list = sides[side].sort(
      (a, b) => groups.indexOf(a) - groups.indexOf(b),
    );
    const total =
      list.reduce((s, g) => s + g.height, 0) +
      GAP_GROUP * Math.max(list.length - 1, 0);
    let y = -total / 2;

    list.forEach((g) => {
      const cy = y + g.height / 2;
      const tw = g.topic.data("w") as number;
      out[g.topic.id()] = { x: sign * (rootW / 2 + GAP_COL + tw / 2), y: cy };

      const lw = Math.max(0, ...g.leaves.map((n) => n.data("w") as number));
      const lx = sign * (rootW / 2 + GAP_COL + tw + GAP_COL + lw / 2);
      let ly = cy - g.leavesH / 2;
      g.leaves.forEach((n) => {
        const h = n.data("h") as number;
        out[n.id()] = { x: lx, y: ly + h / 2 };
        ly += h + GAP_LEAF;
      });

      y += g.height + GAP_GROUP;
    });
  });

  return out;
}

const buildStyle = (
  v: (name: string) => string,
  font: string,
  reduce: boolean,
): CyStyle => [
  {
    selector: "node",
    style: {
      shape: "round-rectangle",
      width: "data(w)",
      height: "data(h)",
      label: "data(name)",
      "font-family": font,
      "font-size": 11,
      "font-weight": 600,
      color: v("--kg-ink"),
      "text-wrap": "wrap",
      "text-max-width": "data(textW)",
      "text-valign": "center",
      "text-halign": "center",
      "border-width": 2,
      "background-color": v("--kg-canvas"),
      "border-color": v("--kg-low"),
      "transition-property": "width, height",
      "transition-duration": reduce ? 0 : 300,
      "overlay-opacity": 0,
    },
  },
  {
    selector: 'node[status = "good"]',
    style: {
      "background-color": v("--kg-good-tint"),
      "border-color": v("--kg-good"),
    },
  },
  {
    selector: 'node[status = "review"]',
    style: {
      "background-color": v("--kg-review-tint"),
      "border-color": v("--kg-accent"),
    },
  },
  {
    selector: 'node[status = "low"]',
    style: {
      "background-opacity": 0,
      "border-style": "dashed",
      "border-color": v("--kg-low"),
    },
  },
  {
    selector: 'node[kind = "root"]',
    style: {
      "background-color": v("--kg-ink"),
      "border-width": 0,
      color: v("--card"),
      "font-size": 15,
      "font-weight": 700,
    },
  },
  {
    selector: 'node[kind = "topic"]',
    style: {
      "background-color": v("--kg-panel"),
      "border-color": v("--kg-ink"),
      "border-width": 2.5,
      "font-size": 12,
      "font-weight": 700,
    },
  },
  {
    selector: "node.sel",
    style: {
      "background-opacity": 1,
      "background-color": v("--kg-accent-ink"),
      "border-style": "solid",
      "border-color": v("--kg-accent-ink"),
      color: v("--on"),
      "overlay-color": v("--kg-accent"),
      "overlay-opacity": 0.16,
      "overlay-padding": 10,
    },
  },
  {
    selector: "edge",
    style: {
      width: 1.75,
      "line-color": v("--kg-edge"),
      "curve-style": "bezier",
    },
  },
  /* mind-map branches: root -> topic -> concept */
  {
    selector: 'edge[relation = "branch"]',
    style: {
      width: 2.5,
      "line-color": v("--kg-ink"),
      "target-arrow-shape": "triangle",
      "target-arrow-color": v("--kg-ink"),
    },
  },
  {
    selector: 'edge[level = "root"]',
    style: { width: 3.5, "curve-style": "straight" },
  },
  {
    selector: 'edge[level = "leaf"]',
    style: {
      "curve-style": "taxi",
      "taxi-direction": "horizontal",
      "taxi-turn": "50%",
      "taxi-turn-min-distance": 8,
    },
  },
  /* learning relations drawn over the mind map */
  {
    selector: 'edge[relation = "prerequisite"]',
    style: {
      width: 1.5,
      "line-color": v("--kg-accent"),
      "line-style": "dashed",
      "line-dash-pattern": [6, 5],
      "target-arrow-shape": "triangle",
      "target-arrow-color": v("--kg-accent"),
      opacity: 0.8,
    },
  },
  {
    selector: 'edge[relation = "related"]',
    style: { "line-style": "dotted", opacity: 0.8 },
  },
  {
    selector: "edge.hl",
    style: {
      width: 2.6,
      "line-color": v("--kg-accent-ink"),
      "target-arrow-color": v("--kg-accent-ink"),
      opacity: 1,
    },
  },
  { selector: ".off-topic, .off-relation", style: { display: "none" } },
];

/* ---------- styles ---------- */
/* Colours alias the app tokens from the base CSS (:root and .dark). */

const styles = `
.kg{
  --kg-page:var(--bg); --kg-panel:var(--card);
  --kg-canvas:var(--bg); --kg-dot:var(--bd);
  --kg-ink:var(--tx); --kg-mute:var(--mu); --kg-line:var(--bd); --kg-edge:var(--mu);
  --kg-accent:var(--or); --kg-accent-ink:var(--ot);
  --kg-good:var(--good); --kg-good-tint:var(--good-tint); --kg-review-tint:var(--ol); --kg-low:var(--mu);
  font-family:inherit;color:var(--tx);box-sizing:border-box;
}
.kg *{box-sizing:border-box}
.kg-wrap{display:grid;grid-template-columns:minmax(0,2fr) minmax(300px,1fr);gap:24px;max-width:1240px;margin:0 auto;align-items:start}
.kg-panel{background:var(--kg-panel);border:1px solid var(--kg-line);border-radius:4px;padding:28px}
.kg-side{display:grid;gap:24px}
.kg-label{font-family:ui-monospace,"JetBrains Mono",Menlo,monospace;font-size:.7rem;letter-spacing:.14em;text-transform:uppercase;color:var(--kg-accent-ink);margin:0}
.kg-label.mute{color:var(--kg-mute)}
.kg h1{margin:6px 0 20px;font-size:2rem;line-height:1.15;font-weight:700}
.kg h2{margin:6px 0 12px;font-size:1.6rem;line-height:1.2;font-weight:700}
.kg h3{margin:6px 0 10px;font-size:1.2rem;line-height:1.25;font-weight:700}
.kg p{margin:0}
.kg-muted{color:var(--kg-mute);line-height:1.6}

.kg-controls{display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin-bottom:16px}
.kg-field,.kg-switch,.kg-chip{font:inherit;font-size:.85rem;color:var(--kg-ink);background:var(--kg-canvas);border:1px solid var(--kg-line);border-radius:4px;padding:9px 12px}
.kg-switch{display:flex;align-items:center;gap:10px;cursor:pointer}
.kg-track{width:38px;height:22px;border-radius:11px;background:var(--kg-edge);position:relative;transition:background .2s}
.kg-track::after{content:"";position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#fff;transition:transform .2s}
.kg-switch[aria-checked="true"] .kg-track{background:var(--kg-accent-ink)}
.kg-switch[aria-checked="true"] .kg-track::after{transform:translateX(16px)}
.kg-chip{cursor:pointer}
.kg-chip[aria-pressed="true"]{background:var(--kg-ink);border-color:var(--kg-ink);color:var(--card)}
.kg-group{display:flex;gap:6px;align-items:center}

.kg-canvas{height:580px;border:1px solid var(--kg-line);background-color:var(--kg-canvas);background-image:radial-gradient(var(--kg-dot) 1px,transparent 1.2px);background-size:22px 22px}
.kg-legend{display:flex;flex-wrap:wrap;gap:22px;margin-top:16px;font-family:ui-monospace,Menlo,monospace;font-size:.75rem;color:var(--kg-mute)}
.kg-legend span{display:flex;align-items:center;gap:8px}
.kg-dot{width:16px;height:12px;border-radius:4px;border:2px solid;display:inline-block}
.kg-dot.good{background:var(--kg-good-tint);border-color:var(--kg-good)}
.kg-dot.review{background:var(--kg-review-tint);border-color:var(--kg-accent)}
.kg-dot.low{border:2px dashed var(--kg-low)}

.kg-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:16px 0}
.kg-stat{background:var(--kg-page);padding:12px 14px}
.kg-stat b{display:block;font-size:1.6rem;margin-top:6px}
.kg-note{font-size:.85rem;color:var(--kg-mute);margin-top:12px}
.kg-list{display:grid;gap:8px;margin-top:10px}
.kg-row{display:flex;justify-content:space-between;gap:12px;width:100%;font:inherit;text-align:left;color:var(--kg-ink);background:var(--kg-panel);border:1px solid var(--kg-line);border-radius:4px;padding:12px 14px;cursor:pointer}
.kg-row:hover{border-color:var(--kg-edge)}
.kg-empty{color:var(--kg-mute);line-height:1.6}

.kg-actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:16px}
.kg-btn{font:inherit;font-size:.9rem;font-weight:600;color:var(--kg-ink);background:var(--kg-panel);border:1px solid var(--kg-ink);border-radius:4px;padding:10px 16px;cursor:pointer}
.kg-btn[aria-pressed="true"]{background:var(--kg-ink);color:var(--card)}
.kg-link{font:inherit;font-size:.85rem;color:var(--kg-accent-ink);background:none;border:0;padding:0;margin-top:12px;cursor:pointer;text-decoration:underline}

.kg button:focus-visible,.kg select:focus-visible{outline:2px solid var(--kg-accent-ink);outline-offset:2px}
@media(max-width:960px){
  .kg-wrap{grid-template-columns:1fr}
  .kg-canvas{height:480px}
  .kg-panel{padding:20px}
}
@media(prefers-reduced-motion:reduce){.kg-track,.kg-track::after{transition:none}}
`;

/* ---------- component ---------- */

export default function Graph({
  title = "Database Systems map",
  rootLabel = "Database Systems",
  concepts = SAMPLE_CONCEPTS,
  links = SAMPLE_LINKS,
  initialSelected = "fd",
  onFeedback,
}: Props) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const cyRef = useRef<cytoscape.Core | null>(null);
  const firstLayout = useRef(true);

  const [exam, setExam] = useState(false);
  const [topic, setTopic] = useState("all");
  const [rels, setRels] = useState<Set<Relation>>(
    new Set<Relation>(["prerequisite", "related"]),
  );
  const [selectedId, setSelectedId] = useState<string | null>(initialSelected);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [verdicts, setVerdicts] = useState<Record<string, Verdict>>({});

  const byId = useMemo(
    () => new Map(concepts.map((c) => [c.id, c])),
    [concepts],
  );
  const topics = useMemo(
    () => Array.from(new Set(concepts.map((c) => c.topic))),
    [concepts],
  );
  const selected = selectedId ? byId.get(selectedId) : undefined;
  const selectedPrereqs = selected
    ? links
        .filter((l) => l.relation === "prerequisite" && l.to === selected.id)
        .map((l) => byId.get(l.from))
        .filter((c): c is Concept => !!c)
    : [];
  const next = useMemo(
    () => pickNext(concepts, links, dismissed, exam),
    [concepts, links, dismissed, exam],
  );

  /* create the graph */
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const css = getComputedStyle(el);
    const v = (name: string) => css.getPropertyValue(name).trim();

    const cy = cytoscape({
      container: el,
      elements: [
        {
          data: {
            id: "__root",
            kind: "root",
            name: rootLabel,
            w: 150,
            h: 58,
            textW: 130,
          },
        },
        ...topics.map((t) => ({
          data: {
            id: `t:${t}`,
            kind: "topic",
            topic: t,
            name: t,
            w: 112,
            h: 42,
            textW: 96,
          },
        })),
        ...concepts.map((c) => ({
          data: {
            id: c.id,
            kind: "concept",
            name: `${c.label}\n${c.mastery}%`,
            topic: c.topic,
            weight: c.examWeight,
            status: statusOf(c),
            w: 140,
            h: 52,
            textW: 120,
          },
        })),
        ...topics.map((t) => ({
          data: {
            id: `b:${t}`,
            source: "__root",
            target: `t:${t}`,
            relation: "branch",
            level: "root",
          },
        })),
        ...concepts.map((c) => ({
          data: {
            id: `bc:${c.id}`,
            source: `t:${c.topic}`,
            target: c.id,
            relation: "branch",
            level: "leaf",
          },
        })),
        ...links.map((l, i) => ({
          data: {
            id: `e${i}`,
            source: l.from,
            target: l.to,
            relation: l.relation,
          },
        })),
      ],
      style: buildStyle(v, css.fontFamily, reducedMotion()),
      // zooming is switched off for the person; fit() still sizes the map to the box
      userZoomingEnabled: false,
      minZoom: 0.3,
      maxZoom: 1.15,
      boxSelectionEnabled: false,
    });

    cy.on("tap", 'node[kind = "concept"]', (e) => setSelectedId(e.target.id()));
    cy.on(
      "mouseover",
      'node[kind = "concept"]',
      () => (el.style.cursor = "pointer"),
    );
    cy.on("mouseout", 'node[kind = "concept"]', () => (el.style.cursor = ""));

    const ro = new ResizeObserver(() => {
      cy.resize();
      cy.fit(undefined, 28);
    });
    ro.observe(el);

    cyRef.current = cy;
    firstLayout.current = true;
    return () => {
      ro.disconnect();
      cy.destroy();
      cyRef.current = null;
    };
  }, [concepts, links, topics, rootLabel]);

  /* re-colour the graph when the app toggles light/dark */
  useEffect(() => {
    const cy = cyRef.current;
    const el = canvasRef.current;
    if (!cy || !el) return;
    const tokens = [
      "--bg",
      "--card",
      "--or",
      "--ot",
      "--on",
      "--tx",
      "--mu",
      "--bd",
    ];
    const signature = () => {
      const c = getComputedStyle(el);
      return tokens.map((t) => c.getPropertyValue(t)).join("|");
    };
    let last = signature();
    const mo = new MutationObserver(() => {
      const now = signature();
      if (now === last) return;
      last = now;
      const css = getComputedStyle(el);
      cy.style(
        buildStyle(
          (n) => css.getPropertyValue(n).trim(),
          css.fontFamily,
          reducedMotion(),
        ),
      );
    });
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme"],
      subtree: true,
    });
    return () => mo.disconnect();
  }, [concepts, links, topics, rootLabel]);

  /* topic filter + exam mode: resize concept boxes, then re-lay out */
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.batch(() => {
      cy.nodes().forEach((n) => {
        const kind = n.data("kind");
        if (kind === "concept") {
          const s = exam ? 0.45 + n.data("weight") : 1;
          const w = Math.round(140 * s);
          n.data("w", w);
          n.data("h", Math.round(52 * s));
          n.data("textW", w - 20);
        }
        n.toggleClass(
          "off-topic",
          kind !== "root" && topic !== "all" && n.data("topic") !== topic,
        );
      });
    });
    const nodes = cy.nodes().not(".off-topic");
    const positions = mindmap(nodes);
    const animate = !firstLayout.current && !reducedMotion();
    firstLayout.current = false;
    nodes
      .layout({
        name: "preset",
        positions,
        fit: true,
        padding: 28,
        animate,
        animationDuration: 350,
      })
      .run();
  }, [concepts, links, topics, rootLabel, topic, exam]);

  /* relation filter (mind-map branches always stay visible) */
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.batch(() => {
      cy.edges().forEach((e) => {
        const r = e.data("relation");
        e.toggleClass("off-relation", r !== "branch" && !rels.has(r));
      });
    });
  }, [concepts, links, topics, rootLabel, rels]);

  /* selection highlight */
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.batch(() => {
      cy.elements().removeClass("sel hl");
      if (!selectedId) return;
      const n = cy.getElementById(selectedId);
      if (n.nonempty()) {
        n.addClass("sel");
        n.connectedEdges('[relation != "branch"]').addClass("hl");
      }
    });
  }, [selectedId, concepts, links, topics, rootLabel]);

  const toggleRel = (r: Relation) =>
    setRels((prev) => {
      const nextSet = new Set(prev);
      nextSet.has(r) ? nextSet.delete(r) : nextSet.add(r);
      return nextSet;
    });

  const vote = (verdict: Verdict) => {
    if (!next) return;
    const id = next.concept.id;
    onFeedback?.(id, verdict);
    setVerdicts((p) => ({ ...p, [id]: verdict }));
    if (verdict === "not_useful") setDismissed((p) => new Set(p).add(id));
  };

  return (
    <div className="kg">
      <style>{styles}</style>
      <div className="kg-wrap">
        {/* graph */}
        <section className="kg-panel" aria-label="Concept graph">
          <p className="kg-label mute">Interactive curriculum</p>
          <h1>{title}</h1>

          <div className="kg-controls">
            <button
              type="button"
              role="switch"
              aria-checked={exam}
              className="kg-switch"
              onClick={() => setExam(!exam)}
            >
              <span className="kg-label mute">Exam mode</span>
              <span className="kg-track" aria-hidden="true" />
            </button>

            <select
              className="kg-field"
              aria-label="Filter by topic"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
            >
              <option value="all">All topics</option>
              {topics.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>

            <div className="kg-group" role="group" aria-label="Show relations">
              {(["prerequisite", "related"] as Relation[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  className="kg-chip"
                  aria-pressed={rels.has(r)}
                  onClick={() => toggleRel(r)}
                >
                  {r === "prerequisite" ? "Prerequisites" : "Related"}
                </button>
              ))}
            </div>
          </div>

          <div
            ref={canvasRef}
            className="kg-canvas"
            role="group"
            aria-label="Concept mind map. Use the concept menu in the side panel to pick a concept with the keyboard."
          />

          <div className="kg-legend">
            <span>
              <i className="kg-dot good" />
              70%+ mastery
            </span>
            <span>
              <i className="kg-dot review" />
              Needs review
            </span>
            <span>
              <i className="kg-dot low" />
              Low evidence
            </span>
          </div>
        </section>

        {/* side */}
        <div className="kg-side">
          <section className="kg-panel" aria-label="Selected concept">
            <p className="kg-label">Selected concept</p>
            <select
              className="kg-field"
              style={{ marginTop: 12, width: "100%" }}
              aria-label="Concept"
              value={selectedId ?? ""}
              onChange={(e) => setSelectedId(e.target.value || null)}
            >
              <option value="">Choose a concept</option>
              {concepts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>

            {selected ? (
              <>
                <h2 style={{ marginTop: 20 }}>{selected.label}</h2>
                <p className="kg-label">{selected.topic}</p>

                <div className="kg-stats">
                  <div className="kg-stat">
                    <span className="kg-label mute">Mastery</span>
                    <b>{selected.mastery}%</b>
                  </div>
                  <div className="kg-stat">
                    <span className="kg-label mute">Attempts</span>
                    <b>{selected.attempts}</b>
                  </div>
                  <div className="kg-stat">
                    <span className="kg-label mute">Exam weight</span>
                    <b>{Math.round(selected.examWeight * 100)}%</b>
                  </div>
                </div>

                {selected.summary && (
                  <p className="kg-muted">{selected.summary}</p>
                )}
                {selected.attempts < LOW_EVIDENCE && (
                  <p className="kg-note">
                    Low evidence: fewer than {LOW_EVIDENCE} attempts, so this
                    score is a rough estimate.
                  </p>
                )}

                <p className="kg-label" style={{ marginTop: 24 }}>
                  Prerequisites
                </p>
                {selectedPrereqs.length ? (
                  <div className="kg-list">
                    {selectedPrereqs.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className="kg-row"
                        onClick={() => setSelectedId(p.id)}
                      >
                        <span>{p.label}</span>
                        <span>{p.mastery}%</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="kg-note">None. This is a starting concept.</p>
                )}
              </>
            ) : (
              <p className="kg-empty" style={{ marginTop: 20 }}>
                Click a box on the map to see its mastery and attempt count.
              </p>
            )}
          </section>

          <section className="kg-panel" aria-label="Next up" aria-live="polite">
            <p className="kg-label">Next up</p>
            {next ? (
              <>
                <h3>{next.concept.label}</h3>
                <p className="kg-muted">{next.reason}</p>
                <div className="kg-actions">
                  <button
                    type="button"
                    className="kg-btn"
                    aria-pressed={verdicts[next.concept.id] === "useful"}
                    onClick={() => vote("useful")}
                  >
                    Useful
                  </button>
                  <button
                    type="button"
                    className="kg-btn"
                    aria-pressed={verdicts[next.concept.id] === "not_useful"}
                    onClick={() => vote("not_useful")}
                  >
                    Not useful
                  </button>
                </div>
                {verdicts[next.concept.id] === "useful" && (
                  <p className="kg-note">
                    Thanks, we'll keep suggesting concepts like this.
                  </p>
                )}
                <button
                  type="button"
                  className="kg-link"
                  onClick={() => setSelectedId(next.concept.id)}
                >
                  Show on map
                </button>
              </>
            ) : (
              <>
                <p className="kg-muted" style={{ marginTop: 12 }}>
                  {dismissed.size
                    ? "No more suggestions right now."
                    : `Every concept is at ${MASTERED}% or higher.`}
                </p>
                {dismissed.size > 0 && (
                  <button
                    type="button"
                    className="kg-link"
                    onClick={() => setDismissed(new Set())}
                  >
                    Show dismissed suggestions again
                  </button>
                )}
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
