import { Card } from "@/components/ui/card";
import { SourceChip } from "@/components/ui/source-chip";
import { formatTokenAmount } from "@/lib/shared/format";
import { shortAddress } from "@/lib/solana/tokens";
import type { Provenance } from "@/lib/shared/provenance";
import type { TxReport, TxSwapOutcome } from "@/lib/report/tx/tx-report-schema";
import { ExpectedRealizedLine } from "../swaps/expected-realized-row";
import { StatTile } from "../../ui/stat-tile";

type TxLegsProps = {
  signature: string;
  /** The fee the transaction paid, in lamports. */
  feeLamports: number;
  outcome: TxSwapOutcome;
  symbols: TxReport["tokenSymbols"];
  feePayer: string;
  provenance: Provenance;
};

const symbolOf = (address: string, symbols: TxReport["tokenSymbols"]) => symbols[address] ?? shortAddress(address);

/** What the signer paid and received, from the balance changes of the transaction. */
export function TxLegs({ signature, feeLamports, outcome, symbols, feePayer, provenance }: TxLegsProps) {
  return (
    <Card title="What the signer swapped" titleId="tx-legs-title">
      <dl className="grid gap-3 sm:grid-cols-2">
        <StatTile
          label="Paid"
          value={formatTokenAmount(outcome.sold.amount, symbolOf(outcome.sold.address, symbols))}
          hint={`Mint ${shortAddress(outcome.sold.address)}`}
        />
        <StatTile
          label="Received"
          value={formatTokenAmount(outcome.bought.amount, symbolOf(outcome.bought.address, symbols))}
          hint={`Mint ${shortAddress(outcome.bought.address)}`}
        />
      </dl>
      <p className="text-caption text-app-muted">
        Signer <span className="break-all font-mono">{outcome.signer}</span>
        {outcome.signerPaidFee ? (
          ", who paid the network fee."
        ) : (
          <>
            . The network fee was paid by <span className="break-all font-mono">{feePayer}</span>.
          </>
        )}{" "}
        The amounts are the signer&apos;s token balance changes; SOL counts its own lamports and its token accounts
        once, so wrapped and native SOL are not added twice, and the network fee is not in them. When SOL is a side, SOL
        the signer paid to others in the same transaction (a tip, a relayer) is in it, and so in the cost.
      </p>
      <ExpectedRealizedLine
        symbol={symbolOf(outcome.bought.address, symbols)}
        signature={signature}
        sold={outcome.sold}
        bought={outcome.bought}
        feeLamports={feeLamports}
      />
      {outcome.otherSol !== null && (
        <p className="text-caption text-app-muted">
          Beside the swap the signer&apos;s SOL changed by {outcome.otherSol} SOL (a tip or the rent of an account). It
          is not in the amounts or the cost.
        </p>
      )}
      <div>
        <SourceChip subject="Amounts and network fee" provider={{ name: "Solana" }} provenance={provenance} />
      </div>
    </Card>
  );
}
