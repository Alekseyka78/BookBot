import {
  validateFileSize,
  validateBookFormat
} from "./security.js";

export function validateBookFile(file, env) {
  const maxSizeMB = Number(env.MAX_FILE_SIZE_MB ?? 20);
  const maxSizeBytes = maxSizeMB * 1024 * 1024;

  if (!Number.isSafeInteger(maxSizeBytes) || maxSizeBytes <= 0) {
    return {
      valid: false,
      error: "INVALID_MAX_FILE_SIZE"
    };
  }

  if (!validateBookFormat(file.format)) {
    return {
      valid: false,
      error: "UNSUPPORTED_FORMAT"
    };
  }

  if (!validateFileSize(file.size_bytes, maxSizeBytes)) {
    return {
      valid: false,
      error: "INVALID_FILE_SIZE"
    };
  }

  return {
    valid: true
  };
}
