
import { appendFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const SERVICE_NAME = 'nesser-hotel-booking';

const LOG_DIRECTORY = path.resolve(process.cwd(), 'logs');
const LOG_FILE = path.join(LOG_DIRECTORY, 'nesser.log');

// Ensure the log directory exists.
mkdirSync(LOG_DIRECTORY, { recursive: true });

type LogLevel = 'INFO' | 'WARN' | 'ERROR' | 'DEBUG';

function writeLog(
  level: LogLevel,
  message: string,
  metadata: Record<string, unknown> = {}
) {
  const logEntry = {
    timestamp: new Date().toISOString(),
    level,
    service: SERVICE_NAME,
    message,
    ...metadata,
  };

  const output = JSON.stringify(logEntry);

  // Write one JSON event per line using UTF-8 without BOM.
  try {
    appendFileSync(LOG_FILE, `${output}\n`, {
      encoding: 'utf8',
    });
  } catch (error) {
    console.error(
      'Failed to write application log file:',
      error
    );
  }

  // Keep console output for development visibility.
  if (level === 'ERROR') {
    console.error(output);
  } else {
    console.log(output);
  }
}

export const logger = {
  info: (message: string, metadata?: Record<string, unknown>) =>
    writeLog('INFO', message, metadata),

  warn: (message: string, metadata?: Record<string, unknown>) =>
    writeLog('WARN', message, metadata),

  error: (message: string, metadata?: Record<string, unknown>) =>
    writeLog('ERROR', message, metadata),

  debug: (message: string, metadata?: Record<string, unknown>) =>
    writeLog('DEBUG', message, metadata),
};
