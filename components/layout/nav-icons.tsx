/** The navigation icons, drawn from the sprite of `nav-icon-sprite.tsx` (Solar, CC BY 4.0). */

export type NavIconProps = {
  className?: string;
  /** The open page: bold duotone instead of linear. */
  active?: boolean;
};

export type NavIcon = (props: NavIconProps) => React.JSX.Element;

function solar(id: string): NavIcon {
  return function SolarIcon({ className, active = false }: NavIconProps) {
    return (
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden className={className}>
        <use href={`#ni-${id}${active ? "-on" : ""}`} />
      </svg>
    );
  };
}

/** Headline Orders: trades on news (solar:document-text). */
export const NewsIcon = solar("news");
/** Swap (solar:dollar). */
export const SwapIcon = solar("swap");
/** My fills: the wallet's report (solar:wallet). */
export const PortfolioIcon = solar("portfolio");
