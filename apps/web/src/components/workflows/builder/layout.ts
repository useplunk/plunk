import type {Edge, Node} from '@xyflow/react';
import dagre from 'dagre';

/** Step nodes are drawn at this width; the height is the tallest common one, so rows line up. */
export const STEP_WIDTH = 280;
const STEP_HEIGHT = 120;
export const ADD_BUTTON_WIDTH = 64;

/** Places the nodes top to bottom along their edges. */
export function layoutNodes(nodes: Node[], edges: Edge[]): Node[] {
  const graph = new dagre.graphlib.Graph();
  graph.setDefaultEdgeLabel(() => ({}));
  graph.setGraph({rankdir: 'TB', nodesep: 100, ranksep: 150, marginx: 50, marginy: 50});
  nodes.forEach(node => graph.setNode(node.id, {width: STEP_WIDTH, height: STEP_HEIGHT}));
  edges.forEach(edge => graph.setEdge(edge.source, edge.target));
  dagre.layout(graph);

  const addButtons = new Set(nodes.filter(node => node.type === 'addStep').map(node => node.id));

  return nodes.map(node => {
    const {x, y} = graph.node(node.id);
    const position = {x: x - STEP_WIDTH / 2, y: y - STEP_HEIGHT / 2};

    // Add buttons are narrower than steps, so a lone one is centred under its step. Several under
    // one condition keep the spread dagre gives them.
    const parent = addButtons.has(node.id) && edges.find(edge => edge.target === node.id)?.source;
    if (parent) {
      const siblings = edges.filter(edge => edge.source === parent && addButtons.has(edge.target));
      if (siblings.length === 1) position.x = graph.node(parent).x - ADD_BUTTON_WIDTH / 2;
    }

    return {...node, position};
  });
}
