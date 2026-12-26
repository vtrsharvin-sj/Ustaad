import type { IllustrationId } from '../../core/types';
import { Illustration } from '../../design/illustrations';

const PINS = [64, 96, 128, 160];

/**
 * Composed circuit scene for the hero: a board on the left, wires routed to a framed
 * plate that shows the current topic's illustration, and an output node on the right.
 * Decorative, static, themed through tokens.
 */
export function HeroScene({ illustration }: { illustration: IllustrationId }) {
  return (
    <div className="u-scene" data-illustration={illustration}>
      <svg className="u-scene__svg" viewBox="0 0 360 240" fill="none" aria-hidden="true" focusable="false">
        {/* board */}
        <rect x="6" y="28" width="44" height="184" rx="8" className="u-scene__board" />
        <rect x="14" y="40" width="16" height="22" rx="3" className="u-scene__part" />
        <rect x="16" y="86" width="20" height="30" rx="3" className="u-scene__chip" />
        <path d="M20 126h12M20 134h12M20 142h8" className="u-scene__trace" strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="26" cy="192" r="4" className="u-scene__led" />
        <circle cx="26" cy="192" r="9" className="u-scene__glow" />
        {/* wires board -> plate */}
        <g className="u-scene__trace" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M44 64H76l16-16h22" />
          <path d="M44 96H88l12 12" />
          <path d="M44 128H90l10-10" />
          <path d="M44 160H76l16 16h22" />
        </g>
        {/* wires plate -> output */}
        <g className="u-scene__trace" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M286 56H312l14 14h26" />
          <path d="M286 120H340" />
          <path d="M286 176H312l14-14h26" />
          <path d="M200 24V10H300" />
          <path d="M200 200v16H260" />
        </g>
        <g className="u-scene__pad">
          {PINS.map((y) => (
            <circle key={y} cx="44" cy={y} r="3.5" />
          ))}
          <circle cx="114" cy="48" r="3.5" />
          <circle cx="114" cy="176" r="3.5" />
          <circle cx="100" cy="108" r="3.5" />
          <circle cx="100" cy="118" r="3.5" />
          <circle cx="352" cy="70" r="3.5" />
          <circle cx="340" cy="120" r="3.5" />
          <circle cx="352" cy="162" r="3.5" />
          <circle cx="300" cy="10" r="3.5" />
          <circle cx="260" cy="216" r="3.5" />
        </g>
      </svg>
      <div className="u-scene__plate">
        <Illustration id={illustration} size={148} />
      </div>
    </div>
  );
}
