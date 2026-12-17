/** Search filters, one per top-level section. The values are the sections' first URL segment. */
export const SEARCH_TAGS = [
  {name: 'Docs', value: 'docs', section: 'Documentation'},
  {name: 'Recipes', value: 'recipes', section: 'Recipes'},
  {name: 'API', value: 'api-reference', section: 'API reference'},
  {name: 'Self-hosting', value: 'self-hosting', section: 'Self-hosting'},
];

/** Pages outside the other sections live at the root, in the main docs. */
export function searchTag(slugs: string[]) {
  return SEARCH_TAGS.find(tag => tag.value !== 'docs' && tag.value === slugs[0]) ?? SEARCH_TAGS[0]!;
}
