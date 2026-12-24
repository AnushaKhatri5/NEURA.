# app/services/graph_service.py (Graph service for managing graph data and operations)
# The graph engine (NetworkX) builds the graph from the database and answers questions about it.

import networkx as nx
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.db.models import Concept, ConceptRelation 

# creates an empty directed graph, adds one node per concept, one edge per prerequisite link. Edge direction is prerequisite -> dependent.
def load_graph(db: Session, course_id) -> nx.DiGraph:
    g = nx.DiGraph()
    concepts = db.scalars(select(Concept).where(Concept.course_id == course_id)).all()
    for c in concepts:
        g.add_node(c.id, title=c.title, topic=c.topic)
        ids = [c.id for c in concepts]
        rels = db.scalars(select(ConceptRelation).where(ConceptRelation.source_id.in_(ids))).all()
    for r in rels:
        g.add_edge(r.source_id, r.target_id) #prerequisite -> dependent
    return g

#direct prerequisites
def prerequisites_of(g:nx.DiGraph, concept_id:int) -> list[int]:
    return list(g.predecessors(concept_id)) 

#everything a concept depends on directly or indirectly
def all_upstream(g: nx.DiGraph, concept_id: int) -> set[int]:
    return nx.ancestors(g, concept_id) 

#fails if there is a cycle, otherwise returns a valid order of study
def study_order(g: nx.DiGraph) -> list[int]:
    return list(nx.topological_sort(g)) 

# finds self-links, loops (cycles) and orphans (concepts with no links) and gives a passed/failed summary for the Educator screen
def validate_graph(g : nx.DiGraph) -> dict:
    self_links =[n for n in g.nodes if g.has_edge(n,n)]
    cycles = [c for c in nx.simple_cycles(g) if len(c)>1]
    orphans = [n for n in g.nodes if g.degree(n)==0]
    return{
        "cycle_check": "passed" if not cycles and not self_links else "failed",
        "cycles": cycles,
        "self_links": self_links,
        "orphans": orphans,
    }

# before saving a new link A -> B, checks whether B already leads back to A. If it does, the link would close a loop and is refused
def would_create_cycle(g: nx.DiGraph, source:int, target:int) -> bool:
    return source == target or (source in g and target in g and nx.has_path(g, target, source))


