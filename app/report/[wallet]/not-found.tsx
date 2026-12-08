export default function NotAWallet() {
  return (
    <p role="alert" className="rounded-card bg-app-card p-4 text-body text-app-down">
      This is not a Solana address. Check the address in the link.
    </p>
  );
}
