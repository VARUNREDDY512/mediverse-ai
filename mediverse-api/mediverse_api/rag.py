"""LangGraph workflow for source-grounded context extraction."""
from typing import TypedDict


class ContextState(TypedDict):
    patient_id: str
    query: str
    limit: int
    hits: list[dict]
    context: list[str]
    source_ids: list[str]


def build_context_graph(retrieve):
    from langgraph.graph import END, START, StateGraph

    def fetch(state: ContextState):
        return {'hits': retrieve(state['query'], state['limit'], state['patient_id'])}

    def extract(state: ContextState):
        return {'context': [hit['text'] for hit in state['hits']],
                'source_ids': [hit['id'] for hit in state['hits']]}

    graph = StateGraph(ContextState)
    graph.add_node('retrieve', fetch)
    graph.add_node('extract', extract)
    graph.add_edge(START, 'retrieve')
    graph.add_edge('retrieve', 'extract')
    graph.add_edge('extract', END)
    return graph.compile()
