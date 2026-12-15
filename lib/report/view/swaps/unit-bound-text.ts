import { formatUsd } from "@/lib/shared/format";
import { toDecimalString } from "../../../shared/money";
import { assumedUnitBoundUsd } from "../../math/unit-bound";

type BoundRow = Parameters<typeof assumedUnitBoundUsd>[0];

/** The bound on a swap's cost when the unit of a scaled token's amounts is an assumption, or null when it is settled. */
export function assumedUnitText(row: BoundRow): string | null {
  const bound = assumedUnitBoundUsd(row);
  return bound.gt(0) ? `Unit assumed: the cost can be off by up to ${formatUsd(toDecimalString(bound))}.` : null;
}
