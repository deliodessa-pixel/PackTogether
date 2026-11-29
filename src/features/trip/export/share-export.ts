import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

import { buildContents, type ExportFormat, type ExportInput, FORMATS, toHtml } from './build-export';

const safeName = (s: string) => s.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Packing list';

/** Writes the export to the cache with a readable name and opens the system share sheet. */
export async function shareExport(format: ExportFormat, input: ExportInput) {
  const meta = FORMATS[format];
  const target = new File(Paths.cache, `${safeName(input.title)}.${meta.ext}`);
  if (target.exists) target.delete();

  if (format === 'pdf') {
    const { uri } = await Print.printToFileAsync({ html: toHtml(input) });
    await new File(uri).copy(target);
  } else {
    target.create();
    target.write(buildContents(format, input));
  }

  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device.');
  await Sharing.shareAsync(target.uri, { mimeType: meta.mime, UTI: meta.uti, dialogTitle: input.title });
}
