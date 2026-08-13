import api from './api';

export async function downloadFile(url, payload, fileType) {
  const response = await api.post(url, payload, {
    responseType: 'blob'
  });

  const contentDisposition = response.headers['content-disposition'];
  let filename = `document.${fileType}`;
  if (contentDisposition) {
    const filenameMatch = contentDisposition.match(/filename="?([^";]+)"?/);
    if (filenameMatch && filenameMatch[1]) {
      filename = filenameMatch[1];
    }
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
      if (parsed) {
        return parsed.message || parsed.detail || "An error occurred during file conversion.";
      }
    } catch (parseErr) {
    }
  }
  if (err.response && err.response.data && err.response.data.message) {
    return err.response.data.message;
  }
  return err.message || "An error occurred during file conversion.";
}
