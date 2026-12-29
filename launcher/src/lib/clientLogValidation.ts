export const CLIENT_LOG_MAX_TITLE_LENGTH = 100;
export const CLIENT_LOG_MAX_DESCRIPTION_LENGTH = 500;
export const CLIENT_LOG_RATE_LIMIT_SECONDS = 300;
export const CLIENT_LOG_MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

export interface ClientLogFormValues {
  title: string;
  description: string;
}

export interface ClientLogValidationResult {
  valid: boolean;
  titleError: string | null;
  descriptionError: string | null;
  cleanTitle: string;
  cleanDescription: string;
  titleCount: number;
  descriptionCount: number;
}

export function validateClientLogForm(values: ClientLogFormValues): ClientLogValidationResult {
  const cleanTitle = values.title.trim();
  const cleanDescription = values.description.trim();
  const titleCount = values.title.length;
  const descriptionCount = values.description.length;

  let titleError: string | null = null;
  if (!cleanTitle) {
    titleError = 'Informe um título para o problema.';
  } else if (titleCount > CLIENT_LOG_MAX_TITLE_LENGTH || cleanTitle.length > CLIENT_LOG_MAX_TITLE_LENGTH) {
    titleError = `Máximo de ${CLIENT_LOG_MAX_TITLE_LENGTH} caracteres.`;
  }

  let descriptionError: string | null = null;
  if (!cleanDescription) {
    descriptionError = 'Descreva o que aconteceu para ajudar a equipe.';
  } else if (
    descriptionCount > CLIENT_LOG_MAX_DESCRIPTION_LENGTH ||
    cleanDescription.length > CLIENT_LOG_MAX_DESCRIPTION_LENGTH
  ) {
    descriptionError = `Máximo de ${CLIENT_LOG_MAX_DESCRIPTION_LENGTH} caracteres.`;
  }

  return {
    valid: !titleError && !descriptionError,
    titleError,
    descriptionError,
    cleanTitle,
    cleanDescription,
    titleCount,
    descriptionCount,
  };
}

export function formatBytesCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}

export function formatCooldownMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function shouldCompressClientLog(sizeBytes: number, maxUploadBytes = CLIENT_LOG_MAX_UPLOAD_BYTES): boolean {
  return Number.isFinite(sizeBytes) && sizeBytes > maxUploadBytes;
}

