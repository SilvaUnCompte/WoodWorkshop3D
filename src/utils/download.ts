export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { href: url, download: filename });
  link.click();
  URL.revokeObjectURL(url);
}

/** Opens the file picker and resolves with the chosen file's text. */
export function pickTextFile(accept: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept });
    input.onchange = () => {
      const file = input.files?.[0];
      if (file) file.text().then(resolve, reject);
    };
    input.click();
  });
}
