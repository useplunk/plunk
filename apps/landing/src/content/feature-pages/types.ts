import type {FAQ} from '../../components/FAQSection';
import type {Feature} from '../features';

/**
 * The words of one feature page. The page renders them with its pictures, and its Markdown
 * version is built from them, so the two say the same thing.
 */
export interface FeaturePageContent {
  slug: Feature['slug'];
  seo: {title: string; description: string; image: {title: string; alt: string}};
  hero: {title: string; subtitle: string; docs: {path: string; label: string}};
  tilesLabel: string;
  tiles: readonly {
    /** Names the picture the page puts on this tile. */
    key: string;
    title: string;
    copy: string;
    /** The tile's copy in the Markdown version, which also has to say what the picture shows. */
    markdownCopy?: string;
    /** `third` (the default) for the first row; `half` or `full` for the standout row under it. */
    span?: 'third' | 'half' | 'full';
    /** Run the picture past the tile's bottom edge, so the tile crops it like a longer screen. */
    bleed?: boolean;
    /** Centre the picture in the space under the copy; for type, which has no edge to pin. */
    center?: boolean;
  }[];
  proof: {title: string; body: string};
  faqs: readonly FAQ[];
  cta: {title: string; body: string};
  markdown: {
    /** The `# Title — Plunk` heading. */
    title: string;
    /** What the hero picture shows, in words, before the tiles. */
    beforeTiles?: string;
  };
}
