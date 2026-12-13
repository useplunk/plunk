/** Saves `content` as a plain text file through the browser's download. */
export function downloadText(filename: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], {type: 'text/plain'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
