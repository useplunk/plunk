import type {Segment} from '@plunk/db';
import type {SegmentSchemas} from '@plunk/shared';
import {Button, Card, CardContent, CardDescription, CardHeader, CardTitle} from '@plunk/ui';
import {Plus} from 'lucide-react';
import {NextSeo} from '../../components/NextSeo';
import Link from 'next/link';
import {useRouter} from 'next/router';
import {type FormEvent, useState} from 'react';
import {toast} from 'sonner';

import {DashboardLayout} from '../../components/DashboardLayout';
import {PageHeader} from '../../components/PageHeader';
import {Segmented} from '../../components/Segmented';
import {ContactPicker} from '../../components/segments/ContactPicker';
import {SegmentFormFields} from '../../components/segments/SegmentFormFields';
import {errorText, network} from '../../lib/network';
import {addSegmentMembers, DEFAULT_CONDITION, type NewMember, type SegmentForm} from '../../lib/segmentForm';

const TYPES = [
  {value: 'DYNAMIC', label: 'Dynamic'},
  {value: 'STATIC', label: 'Static'},
] as const;

export default function NewSegmentPage() {
  const router = useRouter();
  const [type, setType] = useState<Segment['type']>('DYNAMIC');
  const [form, setForm] = useState<SegmentForm>({
    name: '',
    description: '',
    trackMembership: false,
    condition: DEFAULT_CONDITION,
  });
  const [members, setMembers] = useState<NewMember[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isDynamic = type === 'DYNAMIC';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const {condition, ...details} = form;
      const segment = await network.fetch<Segment, typeof SegmentSchemas.create>('POST', '/segments', {
        ...details,
        type,
        condition: isDynamic ? condition : undefined,
      });

      if (isDynamic) {
        toast.success('Segment created');
      } else {
        try {
          const result = members.length > 0 ? `. ${await addSegmentMembers(segment.id, members)}` : '';
          toast.success(`Segment created${result}`);
        } catch {
          toast.warning('Segment created, but some contacts could not be added');
        }
      }

      void router.push('/segments');
    } catch (error) {
      toast.error(errorText(error, 'Couldn’t create the segment. Try again.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <NextSeo title="Create segment" />
      <DashboardLayout>
        <div className="space-y-6">
          <PageHeader
            title="Create segment"
            description={
              isDynamic ? 'Build complex audience filters with AND/OR logic' : 'Manually curate a list of contacts'
            }
            backHref="/segments"
          />

          <Segmented label="Segment type" size="md" value={type} options={TYPES} onChange={setType} />

          <form onSubmit={handleSubmit} className="space-y-6">
            <SegmentFormFields
              form={form}
              set={patch => setForm(current => ({...current, ...patch}))}
              isDynamic={isDynamic}
            />

            {!isDynamic && (
              <Card>
                <CardHeader>
                  <CardTitle>Initial members</CardTitle>
                  <CardDescription>
                    Optionally add contacts now — you can always add or remove members later
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <ContactPicker
                    selected={members}
                    onChange={setMembers}
                    onPaste={pasted => setMembers([...members, ...pasted])}
                  />
                </CardContent>
              </Card>
            )}

            <div className="flex items-center justify-end gap-2">
              <Button asChild variant="outline" disabled={isSubmitting}>
                <Link href="/segments">Cancel</Link>
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                <Plus />
                {isSubmitting ? 'Creating…' : 'Create segment'}
              </Button>
            </div>
          </form>
        </div>
      </DashboardLayout>
    </>
  );
}
