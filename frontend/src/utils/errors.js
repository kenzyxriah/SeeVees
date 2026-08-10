export function getErrorMessage(error) {
  const data = error?.response?.data;

  if (typeof data?.message === 'string' && data.message.trim()) {
    return data.message;
  }

  if (typeof data?.detail === 'string' && data.detail.trim()) {
    return data.detail;
  }

  if (Array.isArray(data?.detail)) {
    const first = data.detail[0];
    if (first && typeof first === 'object' && typeof first.msg === 'string') {
      return first.msg;
    }
  }

  return undefined;
}
