# app/services/graph_service.py (Graph service for managing graph data and operations)

import networkx as nx
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.db.models import Concept, ConceptRelation 

def load_graph(db: Session, course_id) -> nx.DiGraph:
    g = nx.Digraph()
    concepts = db.scalars(select(Concept).where(Concept.course_id == course_id)).all()
    for c in concepts:
        g.add_node(c.id, title=c.title, topic=c.topic)
        ids = [c.id for c in concepts]
        rels = db.scalars(select(ConceptRelation).where(ConceptRelation.source_id.in_(ids))).all()
    for r in rels:
        g.add_edge(r.source_id, r.target_id) #prerequisite -> dependent
    return g

def prerequisites_of(g:nx.DiGraph, concept_id:int) -> list[int]:
    return list(g.predecessors(concept_id)) #direct prerequisites

def all_upstream(g: nx.Digraph, concept_id: int) -> set[int]:
    return nx.ancestors(g, concept_id) #everything it depends on

def study_order(g: nx.DiGraph) -> list[int]:
    return list(nx.topological_sort(g)) #raises if there is a cycle, otherwise returns a valid order of study

def validate_graph(g : nx.Digraph) -> dict:
    self_links =[n for n in g.nodes if g.has_edge(n,n)]
    cycles = [c for c in nx.simple_cycles(g) if len(c)>1]
    orphans = [n for n in g.nodes if g.degree(n)==0]
    return{
        "cycle_check": "passed" if not cycles and not self_links else i
    }


