import { isIP } from "node:net";

const UNKNOWN_CLIENT = "unknown";
const IPV6_GROUPS = 8;
const IPV6_PREFIX_GROUPS = 4;
const IPV4_MAPPED = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i;

/** A /64 is what one subscriber gets, so one IPv6 client could otherwise open a new bucket on every call. */
function ipv6Prefix(address: string): string {
  const [head = "", tail] = address.split("::");
  const front = head === "" ? [] : head.split(":");
  const back = tail === undefined || tail === "" ? [] : tail.split(":");
  const zeros = tail === undefined ? [] : Array<string>(IPV6_GROUPS - front.length - back.length).fill("0");
  const groups = [...front, ...zeros, ...back].slice(0, IPV6_PREFIX_GROUPS);
  return `${groups.map((group) => parseInt(group, 16).toString(16)).join(":")}::/64`;
}

function bucketOf(address: string): string {
  const withoutZone = address.split("%")[0] ?? address;
  const mapped = IPV4_MAPPED.exec(withoutZone)?.[1];
  if (mapped !== undefined) return mapped;
  return isIP(withoutZone) === 6 ? ipv6Prefix(withoutZone) : withoutZone;
}

/**
 * The header the proxy sets, when one is configured. A configured header that is missing gives the shared `unknown`
 * client and never the caller's own `x-forwarded-for`, which would give it a new client on every call.
 * With no header configured: Next.js gives a proxy no socket. It copies the socket address into `x-forwarded-for` only
 * when the request has none, and a proxy in front appends the address it saw at the end, so the last entry is the
 * one the nearest hop vouches for. A caller who reaches the port directly can still write it.
 */
export function clientIp(headers: Headers, trustedHeader: string | undefined): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",").at(-1);
  const address = (trustedHeader === undefined ? forwarded : headers.get(trustedHeader))?.trim();
  return address ? bucketOf(address) : UNKNOWN_CLIENT;
}
