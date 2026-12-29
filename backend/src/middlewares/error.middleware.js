import { sendError } from '../utils/response.js';

export const errorHandler = (err, _req, res, _next) => {
  console.error('[API Error]', err);
  if (err.code === 'ER_DUP_ENTRY') {
    return sendError(res, 'Duplicate record: unique field already exists.', 409);
  }
  const status = err.statusCode || 500;
  return sendError(res, err.message || 'Internal server error', status);
};
