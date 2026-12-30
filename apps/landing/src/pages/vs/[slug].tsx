import type {GetStaticPaths, GetStaticProps} from 'next';
import React from 'react';

import {ComparisonPage} from '../../components';
import {COMPARISONS, getComparison, type Comparison} from '../../content/comparisons';

export default function VsPage({comparison}: {comparison: Comparison}) {
  return <ComparisonPage comparison={comparison} />;
}

export const getStaticPaths: GetStaticPaths = () => ({
  paths: COMPARISONS.map(({slug}) => ({params: {slug}})),
  fallback: false,
});

export const getStaticProps: GetStaticProps<{comparison: Comparison}> = ({params}) => ({
  props: {comparison: getComparison(String(params?.slug))!},
});
