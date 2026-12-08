import { Notice } from "@/components/ui/notice";

export default function NotAWallet() {
  return (
    <Notice tone="error" boxed>
      This is not a Solana address. Check the address in the link.
    </Notice>
  );
}
