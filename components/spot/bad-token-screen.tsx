"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { useTokenSearch } from "@/hooks/spot/use-token-search";
import type { PoolView } from "@/lib/spot/api";
import { SpotIntro } from "./spot-intro";
import { TokenSearch } from "./token-search";

type BadTokenScreenProps = {
  /** Why the link's token cannot be shown. */
  message: string;
  demoMode: boolean;
  quoteAssets: readonly string[];
};

/** The spot screen without a token: the search box stays, the message says what is wrong, and a button opens the default pair. */
export function BadTokenScreen({ message, demoMode, quoteAssets }: BadTokenScreenProps) {
  const router = useRouter();
  const search = useTokenSearch();

  function open(result: PoolView) {
    search.setText("");
    router.push(`/swap?${new URLSearchParams({ token: result.baseToken.address, pool: result.address })}`);
  }

  return (
    <div className="flex flex-col gap-4">
      <SpotIntro demoMode={demoMode} />
      <TokenSearch
        text={search.text}
        onTextChange={search.setText}
        results={search.results}
        quoteAssets={quoteAssets}
        onSelect={open}
      />
      <Notice tone="error" boxed>
        {message}
      </Notice>
      <div>
        <Button type="button" variant="secondary" onClick={() => router.push("/swap")}>
          Open the default pair
        </Button>
      </div>
    </div>
  );
}
