import api from './api';
import { getErrorMessage } from './errors';

export async function downloadFile(url, payload, fileType) {
  const response = await api.post(url, payload, {
    responseType: 'blob'
  });

  let filename = '';
  const contentDisposition = response.headers['content-disposition'];
  if (contentDisposition) {
    const starMatch = contentDisposition.match(/filename\*=utf-8''([^;]+)/i);
    if (starMatch && starMatch[1]) {
      filename = decodeURIComponent(starMatch[1].trim());
    } else {
      const filenameMatch = contentDisposition.match(/filename="?([^";]+)"?/i);
      if (filenameMatch && filenameMatch[1]) {
        filename = filenameMatch[1].replace(/^"|"$/g, '').trim();
      }
    }
    filename = filename.replace(/_[a-f0-9]{8}\./i, '.');
  }

  if (!filename) {
    filename = `document.${fileType}`;
  }

  const blob = new Blob([response.data], { type: response.headers['content-type'] });
  const downloadUrl = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = downloadUrl;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  link.parentNode.removeChild(link);
  window.URL.revokeObjectURL(downloadUrl);
}

export async function parseBlobError(err) {
  if (err.response && err.response.data instanceof Blob) {
    try {
      const text = await err.response.data.text();
      const parsed = JSON.parse(text);
      const msg = getErrorMessage({ response: { data: parsed } });
      if (msg) return msg;
    } catch {
    }
  }
  return getErrorMessage(err) || err.message || "An error occurred during file conversion.";
}
