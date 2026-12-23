import { Link } from "@tanstack/react-router";
import logo from "@/assets/dentbridge-logo.png.asset.json";

export function BrandMark({ size = 40 }: { size?: number }) {
  return (
    <img
      src={logo.url}
      alt=""
      width={Math.round(size * (5 / 3))}
      height={size}
      className="brand-mark shrink-0 object-contain"
    />
  );
}

export function Brand({ to = "/" as "/" | "/dashboard" }: { to?: "/" | "/dashboard" }) {
  return (
    <Link to={to} className="brand" aria-label="DENTBRIDGE">
      <img src={logo.url} alt="" width={186} height={114} className="brand-logo" />
      <span className="brand-wording">
        DENTBRIDGE
        <span className="brand-light">Learn · Practice · Diagnose · Improve</span>
      </span>
    </Link>
  );
}
