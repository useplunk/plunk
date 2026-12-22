import {
  EditorCopyPicture,
  EditorHeroPicture,
  EditorHtmlPicture,
  EditorPreviewPicture,
  EditorVersionsPicture,
  FAQSection,
  FeatureCTA,
  FeatureHero,
  FeatureProof,
  FeatureTiles,
  Footer,
  MoreFeatures,
  Navbar,
} from '../../components';
import type {FAQ, FeatureTile} from '../../components';
import {WIKI_URI} from '../../lib/constants';
import React from 'react';
import {NextSeo} from 'next-seo';

/*
 * Leads with what visitors come to check (visual and HTML, their own markup,
 * who can edit, what the recipient sees), not with the editor's internals.
 * Every claim matches apps/web/src/components/EmailEditor.
 */

const tiles: FeatureTile[] = [
  {
    title: 'Bring your own HTML.',
    copy: 'Paste what React Email, MJML or your designer made. The HTML mode keeps it exactly as you wrote it.',
    picture: <EditorHtmlPicture />,
    bleed: true,
  },
  {
    title: 'Copy changes without a deploy.',
    copy: 'Your code sends the template. The words live in Plunk, where whoever writes your emails can change them.',
    picture: <EditorCopyPicture />,
    center: true,
  },
  {
    title: 'See it as they will.',
    copy: 'Preview the email as any contact, at phone, tablet or desktop width.',
    picture: <EditorPreviewPicture />,
    bleed: true,
  },
  {
    title: 'Different content for different contacts.',
    copy: 'Show a block only to some people, pick a version per plan, or repeat a section for each item in a list.',
    picture: <EditorVersionsPicture />,
    span: 'full',
  },
];

const faqs: FAQ[] = [
  {
    question: 'Can I use HTML from React Email or MJML?',
    answer:
      'Yes. Paste the rendered HTML into the HTML mode and it stays as you wrote it. If you switch to the visual mode, the editor warns you first, because the visual mode only keeps simple formatting.',
  },
  {
    question: 'Is there a drag-and-drop layout builder?',
    answer:
      'No. The visual mode is for writing: headings, text, lists, links and images. For columns and custom layouts, write the HTML yourself or bring it from a tool like React Email.',
  },
  {
    question: 'Can different contacts see different content?',
    answer:
      'Yes. Type {{ to insert a contact field, with a fallback for when it is empty. Type {% to show a block only to some contacts, pick a version per plan, or repeat a section for each item in a list.',
  },
  {
    question: 'What does it cost?',
    answer: 'The editor is included for everyone. You pay €0.001 per email you send, with unlimited contacts.',
  },
];

const description =
  'Write emails in a visual editor or paste your own HTML. Personalise them with contact data, preview them as any contact, and change the copy without a deploy.';

export default function EmailEditorFeature() {
  return (
    <>
      <NextSeo
        title="Email Editor: Visual and HTML Email Templates | Plunk"
        description={description}
        canonical="https://www.useplunk.com/features/email-editor"
        openGraph={{
          title: 'Email Editor: Visual and HTML Email Templates | Plunk',
          description,
          url: 'https://www.useplunk.com/features/email-editor',
          images: [
            {
              url: 'https://www.useplunk.com/api/og?title=Email+Editor&tag=Feature',
              alt: 'Plunk Email Editor',
              width: 1200,
              height: 630,
            },
          ],
        }}
      />

      <Navbar />

      <main className={'text-neutral-800'}>
        <FeatureHero
          title={'Write it visually, or paste your HTML.'}
          subtitle={
            'Templates and campaigns share one editor. Personalise with your contact data and see what each person gets before it sends.'
          }
          docsHref={`${WIKI_URI}/template-language`}
          docsLabel={'Template docs'}
          artifact={<EditorHeroPicture />}
        />

        <FeatureTiles label={'What the editor does'} tiles={tiles} />

        <FeatureProof
          title={'One editor for every email.'}
          body={
            'Receipts from your API, steps in a workflow and campaigns to your list are all written here, with the same contact fields. Plunk is open source, and 2,500+ products send with it.'
          }
        />

        <FAQSection faqs={faqs} schemaId={'faq-email-editor'} />

        <FeatureCTA
          title={'Write your first email.'}
          body={'Create a free account, paste your HTML or start in the visual mode, and send yourself a test.'}
        />

        <MoreFeatures current={'/features/email-editor'} />
      </main>

      <Footer />
    </>
  );
}
