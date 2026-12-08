export const HTTP_BAD_REQUEST = 400;
export const HTTP_UNAUTHORIZED = 401;
export const HTTP_FORBIDDEN = 403;
export const HTTP_NOT_FOUND = 404;
export const HTTP_CONFLICT = 409;
export const HTTP_UNPROCESSABLE_ENTITY = 422;
export const HTTP_TOO_MANY_REQUESTS = 429;
export const HTTP_INTERNAL_SERVER_ERROR = 500;
/**
 * The status of every answer for a failed upstream (timeout, 5xx, network). Cloudflare replaces an origin 502 or 504
 * with its own page and keeps neither our JSON body nor its text. It does not apply its Error Pages to 500, 501, 503
 * and 505: https://developers.cloudflare.com/rules/custom-errors/ (section "Error Pages"). 503 is the one of those
 * four that says "try again later", which is what a failed upstream is.
 */
export const HTTP_SERVICE_UNAVAILABLE = 503;
