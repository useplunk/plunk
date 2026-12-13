import {Button, FormDialogBody, Input, Label} from '@plunk/ui';
import {Image, Upload, X} from 'lucide-react';
import {useRef, useState} from 'react';
import {toast} from 'sonner';

import {errorText, network} from '../../lib/network';

/** Inserts an image by its address, or uploads one first. */
export function ImageDialog({onInsert}: {onInsert: (src: string) => void}) {
  const [url, setUrl] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const insert = async () => {
    if (!file) {
      onInsert(url);
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('image', file);
      const uploaded = await network.upload<{url: string}>('POST', '/uploads/image', formData);
      onInsert(uploaded.url);
    } catch (error) {
      toast.error(errorText(error, 'Couldn’t upload the image. Try again.'));
      setUploading(false);
    }
  };

  return (
    <FormDialogBody
      icon={Image}
      title="Insert image"
      description="Link to an image that is already online, or upload one."
      canSubmit={Boolean(url || file)}
      busy={uploading}
      busyText="Uploading…"
      onSubmit={insert}
      submitText="Insert"
    >
      <div className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="image-url">Image URL</Label>
          <Input
            id="image-url"
            type="url"
            value={url}
            onChange={e => {
              setUrl(e.target.value);
              setFile(null);
            }}
            placeholder="https://example.com/image.jpg"
          />
        </div>
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          onChange={e => {
            const chosen = e.target.files?.[0];
            // So that choosing the same file again after removing it counts as a change
            e.target.value = '';
            if (!chosen) return;
            setFile(chosen);
            setUrl('');
          }}
          className="hidden"
        />
        {file ? (
          <div className="flex items-center justify-between gap-2 rounded border border-neutral-200 bg-neutral-50 p-2">
            <span className="truncate text-sm text-neutral-700">{file.name}</span>
            <Button type="button" variant="ghost" size="sm" aria-label="Remove file" onClick={() => setFile(null)}>
              <X />
            </Button>
          </div>
        ) : (
          <Button type="button" variant="outline" onClick={() => fileInput.current?.click()} className="w-full">
            <Upload />
            Choose file
          </Button>
        )}
      </div>
    </FormDialogBody>
  );
}
