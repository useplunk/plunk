import {Button, IconSpinner} from '@plunk/ui';
import {Check} from 'lucide-react';

import {
  CardIntro,
  InlineError,
  RecipientPage,
  ResultState,
  RichText,
} from '../../components/list-management/ListManagement';

export default function Subscribe() {
  return (
    <RecipientPage page="subscribe">
      {({contact, translator, pending, error, subscribe}) => {
        const values = {projectName: contact.projectName, email: contact.email};

        if (contact.subscribed) {
          return (
            <ResultState icon={Check} title={translator.t('pages.subscribe.successTitle')}>
              <RichText template={translator.t('pages.subscribe.successDescription')} values={values} />
            </ResultState>
          );
        }

        return (
          <div className="flex flex-col gap-6 p-6 sm:p-8">
            <CardIntro title={translator.t('pages.subscribe.title')}>
              <RichText template={translator.t('pages.subscribe.description')} values={values} />
            </CardIntro>

            <InlineError message={error} />

            <Button
              size="lg"
              className="w-full"
              disabled={pending !== null}
              aria-busy={pending !== null || undefined}
              onClick={() => void subscribe()}
            >
              {pending && <IconSpinner size="sm" />}
              {translator.t(pending ? 'pages.subscribe.buttonLoading' : 'pages.subscribe.button')}
            </Button>
          </div>
        );
      }}
    </RecipientPage>
  );
}
