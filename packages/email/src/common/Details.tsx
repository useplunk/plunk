import {Column, Row, Section} from '@react-email/components';
import * as React from 'react';

export interface DetailRow {
  label: string;
  value: React.ReactNode;
}

/** Facts as label/value rows between hairlines, with no fill or card around them. */
export function Details({rows}: {rows: DetailRow[]}) {
  return (
    <Section className="mb-8" style={{borderTop: '1px solid #e5e7eb'}}>
      {rows.map(row => (
        <Row key={row.label} style={{borderBottom: '1px solid #e5e7eb'}}>
          <Column className="py-3 pr-4 align-top text-sm text-gray-500" style={{width: '45%'}}>
            {row.label}
          </Column>
          <Column className="py-3 text-right align-top text-sm font-medium text-gray-900">{row.value}</Column>
        </Row>
      ))}
    </Section>
  );
}
