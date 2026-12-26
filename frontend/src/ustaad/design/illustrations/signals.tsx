// Signal and sensor illustrations: sound, analog dial, PWM, servo arm, temperature/light, sonar, smart home.
import { C, Frame, type IllustrationProps } from './frame';

function Note({ x, y, color }: { x: number; y: number; color: string }) {
  return (
    <g stroke={color}>
      <ellipse cx={x} cy={y} rx="3.6" ry="2.7" fill={color} stroke="none" transform={`rotate(-20 ${x} ${y})`} />
      <path d={`M${x + 3.2} ${y - 1}V${y - 14}q4 1 5 6`} />
    </g>
  );
}

export function SoundWaveIllustration(props: IllustrationProps) {
  return (
    <Frame {...props}>
      <circle cx="25" cy="52" r="17" fill={C.fill} />
      <circle cx="25" cy="52" r="10" />
      <circle cx="25" cy="52" r="3" fill={C.line} stroke="none" />
      <path d="M17 70v8M33 70v8" />
      <path d="M17 78v3M33 78v3" stroke={C.danger} />
      <path d="M45.5 44A12 12 0 0 1 45.5 60" stroke={C.accent} />
      <path d="M52 38A20 20 0 0 1 52 66" stroke={C.accent} strokeOpacity="0.8" />
      <path d="M58.5 32A28 28 0 0 1 58.5 72" stroke={C.accent} strokeOpacity="0.6" />
      <Note x={66} y={24} color={C.xp} />
      <Note x={82} y={40} color={C.primary} />
      <path d="M62 82q4-8 8 0t8 0 8 0" stroke={C.accent} strokeOpacity="0.7" />
    </Frame>
  );
}

export function AnalogDialIllustration(props: IllustrationProps) {
  return (
    <Frame {...props}>
      <path d="M12 58A36 36 0 0 1 84 58" strokeWidth="2.2" />
      <path d="M12 58A36 36 0 0 1 36 24" stroke={C.success} strokeWidth="3.5" />
      <path d="M36 24A36 36 0 0 1 60 24" stroke={C.xp} strokeWidth="3.5" />
      <path d="M60 24A36 36 0 0 1 84 58" stroke={C.danger} strokeWidth="3.5" />
      <path d="M48 58L63 30" stroke={C.text} strokeWidth="2.4" />
      <circle cx="48" cy="58" r="4.5" fill={C.primary} />
      <path d="M13.5 52l4 1.4M22 36l3.4 2.6M48 26v4M74 36l-3.4 2.6M82.5 52l-4 1.4" />
      <path d="M12 70H84" strokeOpacity="0.5" />
      <path d="M12 86L30 82 48 78l18-3 18-6" stroke={C.accent} strokeWidth="2" />
      <circle cx="12" cy="86" r="2" fill={C.accent} stroke="none" />
      <circle cx="84" cy="69" r="2" fill={C.accent} stroke="none" />
    </Frame>
  );
}

export function PwmWaveIllustration(props: IllustrationProps) {
  return (
    <Frame {...props}>
      <path d="M8 38V16H14V38H32V16H44V38H56V16H74V38H88" stroke={C.accent} strokeWidth="2" />
      <path d="M8 44V8M32 44V8M56 44V8" strokeDasharray="1.5 3" strokeOpacity="0.5" />
      {[20, 48, 76].map((x, i) => {
        const o = [0.2, 0.5, 0.9][i];
        return (
          <g key={x}>
            <circle cx={x} cy="68" r="14" fill={C.danger} fillOpacity={o * 0.2} stroke="none" />
            <circle cx={x} cy="68" r="8" fill={C.danger} fillOpacity={o} />
            <path d={`M${x - 8} ${86}h${6 + i * 5}`} stroke={C.xp} strokeWidth="3" />
          </g>
        );
      })}
    </Frame>
  );
}

export function ServoArmIllustration(props: IllustrationProps) {
  return (
    <Frame {...props}>
      <path d="M10 60A38 38 0 0 1 86 60" strokeDasharray="2 4" />
      <path d="M13 44l4 2M23 28l3 3M38 17l1.5 3.5M58 17l-1.5 3.5M73 28l-3 3M83 44l-4 2" />
      <path d="M48 60L16 60M48 60L80 60" strokeOpacity="0.45" strokeDasharray="2 3" />
      <path d="M48 60L66 30" stroke={C.primary} strokeWidth="6" />
      <circle cx="66" cy="30" r="2" fill={C.text} stroke="none" />
      <path d="M62 60A14 14 0 0 0 58 51" stroke={C.accent} />
      <rect x="28" y="60" width="40" height="26" rx="5" fill={C.fill} />
      <circle cx="48" cy="60" r="6" fill={C.surface} />
      <circle cx="48" cy="60" r="2" fill={C.text} stroke="none" />
      <path d="M28 70H18M28 75H18M28 80H18" />
      <path d="M18 70h0" stroke={C.xp} strokeWidth="3" />
      <path d="M18 80h0" stroke={C.danger} strokeWidth="3" />
    </Frame>
  );
}

export function TempLightSensorIllustration(props: IllustrationProps) {
  return (
    <Frame {...props}>
      <rect x="14" y="8" width="14" height="52" rx="7" fill={C.fill} />
      <circle cx="21" cy="68" r="12" fill={C.danger} fillOpacity="0.55" stroke={C.danger} />
      <path d="M21 68V30" stroke={C.danger} strokeWidth="4" />
      <path d="M32 18h6M32 28h4M32 38h6M32 48h4" />
      <circle cx="67" cy="26" r="9" fill={C.xp} fillOpacity="0.5" stroke={C.xp} />
      <path d="M67 8v4M67 40v4M49 26h4M81 26h4M54 13l3 3M80 13l-3 3M54 39l3-3M80 39l-3-3" stroke={C.xp} />
      <circle cx="67" cy="70" r="14" fill={C.fill} />
      <path d="M57 70h4l2-6 4 12 4-12 2 6h4" stroke={C.accent} />
      <path d="M60 52l-3 4M67 50v4M74 52l3 4" stroke={C.xp} strokeOpacity="0.8" />
    </Frame>
  );
}

export function SonarIllustration(props: IllustrationProps) {
  return (
    <Frame {...props}>
      <rect x="4" y="26" width="34" height="38" rx="4" fill={C.fill} />
      {[14, 28].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy="42" r="8" fill={C.surface} />
          <circle cx={cx} cy="42" r="3.4" />
        </g>
      ))}
      <path d="M10 64V72M16 64V72M22 64V72M28 64V72" />
      <path d="M10 72h0M16 72h0M22 72h0M28 72h0" stroke={C.xp} strokeWidth="3" />
      <path d="M46 33A13 13 0 0 1 46 51" stroke={C.accent} />
      <path d="M53 28A21 21 0 0 1 53 56" stroke={C.accent} strokeOpacity="0.75" />
      <path d="M60 22A29 29 0 0 1 60 62" stroke={C.accent} strokeOpacity="0.5" />
      <rect x="72" y="24" width="18" height="36" rx="3" fill={C.primary} fillOpacity="0.3" />
      <path d="M72 38h18" strokeOpacity="0.5" />
      <path d="M68 74H36M41 70l-5 4 5 4" stroke={C.success} strokeDasharray="3 3" />
      <path d="M36 84H80M36 82v4M80 82v4" stroke={C.xp} strokeOpacity="0.9" />
    </Frame>
  );
}

export function SmartHomeIllustration(props: IllustrationProps) {
  return (
    <Frame {...props}>
      <path d="M36.7 6.7A16 16 0 0 1 59.3 6.7" stroke={C.accent} strokeOpacity="0.55" />
      <path d="M40.2 10.2A11 11 0 0 1 55.8 10.2" stroke={C.accent} strokeOpacity="0.8" />
      <path d="M43.8 13.8A6 6 0 0 1 52.2 13.8" stroke={C.accent} />
      <path d="M8 46L48 19L88 46" strokeWidth="2.2" />
      <rect x="14" y="46" width="68" height="42" rx="3" fill={C.fill} />
      <rect x="22" y="56" width="20" height="16" rx="2" fill={C.xp} fillOpacity="0.4" stroke={C.xp} />
      <path d="M32 56V72M22 64H42" stroke={C.xp} strokeOpacity="0.7" />
      <path d="M52 88V66a7 7 0 0 1 14 0V88" fill={C.surface} />
      <circle cx="62" cy="78" r="1.2" fill={C.text} stroke="none" />
      <circle cx="74" cy="54" r="2.6" fill={C.success} stroke="none" />
      <path d="M69 59A8 8 0 0 0 79 59" stroke={C.success} strokeOpacity="0.8" />
      <path d="M26 48V52M44 48V52" stroke={C.accent} strokeOpacity="0.7" />
    </Frame>
  );
}
