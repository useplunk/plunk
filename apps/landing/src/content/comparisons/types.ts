import type {FAQ} from '../../components/FAQSection';
import type {ComparisonRow} from '../../components/ComparisonTable';
import type {Difference} from '../../components/snippets/DifferenceSnippets';

/** One "Plunk vs X" page. Plain data, so it can be passed to the page as props. */
export interface Comparison {
  /** The /vs/<slug> path, and the key the alternatives pages link by. */
  slug: string;
  /** The competitor, as they write their own name. */
  name: string;
  /** Its old name, when people still search for it. */
  formerly?: string;
  /** What the tool is, in a few words, for the lists of comparisons. */
  category: string;
  seo: {
    title: string;
    description: string;
    ogDescription: string;
    ogImageTitle: string;
  };
  /** Two short lines; names the competitor so the page answers the search. */
  headline: [string, string];
  /** One sentence: the single biggest difference. */
  summary: string;
  /** Most important first. */
  differences: [Difference, Difference, Difference];
  /** Who should pick which. Three short lines each, written to be fair. */
  choosePlunk: string[];
  chooseThem: string[];
  table: ComparisonRow[];
  faqs: FAQ[];
  cta: {title: string};
}
