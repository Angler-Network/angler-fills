/** The Angler mark as the brand files draw it: the light one on the dark theme, the dark one on the light theme. */
export function BrandMark({ size }: { size: number }) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- a 2 kB vector, nothing for the image optimiser to do */}
      <img
        src="/brand/angler-mark-light.svg"
        alt=""
        width={size}
        height={size}
        className="shrink-0 light-scheme:hidden"
      />
      {/* eslint-disable-next-line @next/next/no-img-element -- as above */}
      <img
        src="/brand/angler-mark-dark.svg"
        alt=""
        width={size}
        height={size}
        className="hidden shrink-0 light-scheme:block"
      />
    </>
  );
}
